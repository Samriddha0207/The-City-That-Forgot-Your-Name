const { getDb } = require('./_db');
const { json, allowed, validDate } = require('./_shared');

module.exports = async function handler(req, res) {
  if (req.method !== 'GET') return json(res, 405, { error: 'method-not-allowed' });
  if (!allowed(req)) return json(res, 429, { error: 'rate-limit' });
  const date = validDate(req.query?.date) ? req.query.date : new Date().toISOString().slice(0, 10);
  const limit = Math.min(50, Math.max(1, Number(req.query?.limit) || 10));
  try {
    const sql = await getDb();
    const rows = await sql`SELECT name, score, time_seconds AS "timeSeconds", daily_date AS "dailyDate", created_at AS "createdAt" FROM scores WHERE daily_date = ${date} ORDER BY score DESC, created_at ASC LIMIT ${limit}`;
    return json(res, 200, { date, scores: rows });
  } catch { return json(res, 500, { error: 'database-unavailable' }); }
};
