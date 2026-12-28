const crypto = require('node:crypto');

const buckets = new Map();
const WINDOW_MS = 60_000;
const LIMIT = 30;

function json(res, status, body) {
  res.status(status).setHeader('Cache-Control', 'no-store').setHeader('X-Content-Type-Options', 'nosniff').json(body);
}

function allowed(req) {
  const key = req.headers['x-forwarded-for']?.split(',')[0]?.trim() || 'unknown';
  const now = Date.now();
  const bucket = buckets.get(key) || { start: now, count: 0 };
  if (now - bucket.start >= WINDOW_MS) { bucket.start = now; bucket.count = 0; }
  bucket.count += 1;
  buckets.set(key, bucket);
  return bucket.count <= LIMIT;
}

function validDate(value) { return typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value); }
function cleanName(value) { return typeof value === 'string' ? value.replace(/[^a-zA-Z0-9 _-]/g, '').trim().slice(0, 16).toUpperCase() : ''; }
function cleanFacts(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return {};
  const allowedValues = { color: ['red', 'blue'], route: ['below', 'east'], pace: ['slow', 'unstoppable'], shadow: ['shadowless', 'trailing'] };
  const result = {};
  for (const key of Object.keys(allowedValues)) if (allowedValues[key].includes(value[key])) result[key] = value[key];
  return result;
}
function calculateScore(timeSeconds, facts, dailyComplete) {
  const perfect = facts.color === 'red' && facts.route === 'east' && facts.pace === 'unstoppable';
  return Math.max(100, Math.round(6000 - timeSeconds * 55 + (perfect ? 1500 : 0) + (facts.shadow === 'shadowless' ? 400 : 0) + (dailyComplete ? 600 : 0)));
}
function requestId() { return crypto.randomUUID(); }

module.exports = { json, allowed, validDate, cleanName, cleanFacts, calculateScore, requestId };
