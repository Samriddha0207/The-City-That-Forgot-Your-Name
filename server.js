const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { DatabaseSync } = require('node:sqlite');

const ROOT = __dirname;
const DATA_DIR = path.join(ROOT, 'data');
const DB_FILE = path.join(DATA_DIR, 'leaderboard.sqlite');
const PORT = Number(process.env.PORT) || 8787;
const PUBLIC_ORIGIN = process.env.PUBLIC_ORIGIN || '';
const MAX_BODY = 4096;
const RATE_WINDOW_MS = 60_000;
const RATE_LIMIT = 30;
const rateBuckets = new Map();

fs.mkdirSync(DATA_DIR, { recursive: true });
const db = new DatabaseSync(DB_FILE);
db.exec(`
  PRAGMA journal_mode = WAL;
  PRAGMA busy_timeout = 5000;
  CREATE TABLE IF NOT EXISTS scores (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    score INTEGER NOT NULL CHECK(score BETWEEN 0 AND 100000),
    time_seconds REAL NOT NULL CHECK(time_seconds BETWEEN 0 AND 60),
    facts_json TEXT NOT NULL,
    daily_date TEXT NOT NULL,
    created_at TEXT NOT NULL
  );
  CREATE INDEX IF NOT EXISTS scores_daily_idx ON scores(daily_date, score DESC, created_at ASC);
`);

const insertScore = db.prepare('INSERT INTO scores (id,name,score,time_seconds,facts_json,daily_date,created_at) VALUES (?,?,?,?,?,?,?)');
const listScores = db.prepare('SELECT name, score, time_seconds AS timeSeconds, daily_date AS dailyDate, created_at AS createdAt FROM scores WHERE daily_date = ? ORDER BY score DESC, created_at ASC LIMIT ?');

function send(res, status, body, extra = {}) {
  const payload = JSON.stringify(body);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
    'Content-Security-Policy': "default-src 'none'; frame-ancestors 'none'",
    ...corsHeaders(),
    ...extra,
  });
  res.end(payload);
}

function corsHeaders() {
  return PUBLIC_ORIGIN ? { 'Access-Control-Allow-Origin': PUBLIC_ORIGIN, Vary: 'Origin' } : {};
}

function validDate(value) {
  return typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value);
}

function cleanName(value) {
  return typeof value === 'string' ? value.replace(/[^a-zA-Z0-9 _-]/g, '').trim().slice(0, 16).toUpperCase() : '';
}

function cleanFacts(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return {};
  const allowed = {
    color: new Set(['red', 'blue']),
    route: new Set(['below', 'east']),
    pace: new Set(['slow', 'unstoppable']),
    shadow: new Set(['shadowless', 'trailing']),
  };
  const result = {};
  for (const key of Object.keys(allowed)) if (allowed[key].has(value[key])) result[key] = value[key];
  return result;
}

function calculateScore(timeSeconds, facts) {
  const perfect = facts.color === 'red' && facts.route === 'east' && facts.pace === 'unstoppable';
  const daily = facts._daily === true;
  return Math.max(100, Math.round(6000 - timeSeconds * 55 + (perfect ? 1500 : 0) + (facts.shadow === 'shadowless' ? 400 : 0) + (daily ? 600 : 0)));
}

function allowedRequest(req) {
  const ip = req.socket.remoteAddress || 'unknown';
  const now = Date.now();
  const bucket = rateBuckets.get(ip) || { started: now, count: 0 };
  if (now - bucket.started >= RATE_WINDOW_MS) { bucket.started = now; bucket.count = 0; }
  bucket.count += 1;
  rateBuckets.set(ip, bucket);
  return bucket.count <= RATE_LIMIT;
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let data = '';
    req.setEncoding('utf8');
    req.on('data', chunk => { data += chunk; if (data.length > MAX_BODY) { reject(new Error('body-too-large')); req.destroy(); } });
    req.on('end', () => resolve(data));
    req.on('error', reject);
  });
}

function serveStatic(req, res, pathname) {
  const requested = pathname === '/' ? '/index.html' : pathname;
  const file = path.resolve(ROOT, `.${requested}`);
  if (!file.startsWith(`${ROOT}${path.sep}`) || !fs.existsSync(file) || !fs.statSync(file).isFile()) return send(res, 404, { error: 'not-found' });
  const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.md': 'text/plain; charset=utf-8' };
  res.writeHead(200, { 'Content-Type': types[path.extname(file)] || 'application/octet-stream', 'X-Content-Type-Options': 'nosniff', 'Cache-Control': 'no-cache' });
  fs.createReadStream(file).pipe(res);
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
  if (req.method === 'OPTIONS') { res.writeHead(204, { ...corsHeaders(), 'Access-Control-Allow-Methods': 'GET,POST,OPTIONS', 'Access-Control-Allow-Headers': 'Content-Type' }); return res.end(); }
  if (!allowedRequest(req)) return send(res, 429, { error: 'rate-limit' }, { 'Retry-After': '60' });
  if (req.method === 'GET' && url.pathname === '/health') return send(res, 200, { ok: true });
  if (req.method === 'GET' && url.pathname === '/api/leaderboard') {
    const dailyDate = url.searchParams.get('date') || new Date().toISOString().slice(0, 10);
    const limit = Math.min(50, Math.max(1, Number(url.searchParams.get('limit')) || 10));
    if (!validDate(dailyDate)) return send(res, 400, { error: 'invalid-date' });
    return send(res, 200, { date: dailyDate, scores: listScores.all(dailyDate, limit) });
  }
  if (req.method === 'POST' && url.pathname === '/api/scores') {
    try {
      const input = JSON.parse(await readBody(req));
      const name = cleanName(input.name);
      const timeSeconds = Number(input.timeSeconds);
      const facts = cleanFacts(input.facts);
      const dailyDate = validDate(input.dailyDate) ? input.dailyDate : new Date().toISOString().slice(0, 10);
      if (!name || !Number.isFinite(timeSeconds) || timeSeconds < 0 || timeSeconds > 60 || Object.keys(facts).length < 3) return send(res, 400, { error: 'invalid-score' });
      if (input.dailyComplete === true) facts._daily = true;
      const score = calculateScore(timeSeconds, facts);
      insertScore.run(crypto.randomUUID(), name, score, Math.round(timeSeconds * 100) / 100, JSON.stringify(facts), dailyDate, new Date().toISOString());
      return send(res, 201, { ok: true, score });
    } catch (error) {
      return send(res, error.message === 'body-too-large' ? 413 : 400, { error: 'invalid-request' });
    }
  }
  if (req.method === 'GET') return serveStatic(req, res, url.pathname);
  return send(res, 405, { error: 'method-not-allowed' }, { Allow: 'GET,POST,OPTIONS' });
});

server.listen(PORT, '127.0.0.1', () => console.log(`The City server listening at http://127.0.0.1:${PORT}`));
process.on('SIGINT', () => { db.close(); server.close(() => process.exit(0)); });
