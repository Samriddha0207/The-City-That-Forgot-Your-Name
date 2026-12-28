const { getDb } = require('./_db');
const { json, allowed, cleanName, cleanFacts, calculateScore, requestId, validDate } = require('./_shared');

module.exports = async function handler(req, res) {
  if (req.method !== 'POST') return json(res, 405, { error: 'method-not-allowed' });
  if (!allowed(req)) return json(res, 429, { error: 'rate-limit' });
  const input = req.body || {};
  const name = cleanName(input.name);
  const timeSeconds = Number(input.timeSeconds);
  const facts = cleanFacts(input.facts);
  const dailyDate = validDate(input.dailyDate) ? input.dailyDate : new Date().toISOString().slice(0, 10);
  const dailyComplete = input.dailyComplete === true;
  if (!name || !Number.isFinite(timeSeconds) || timeSeconds < 0 || timeSeconds > 60 || Object.keys(facts).length < 3) return json(res, 400, { error: 'invalid-score' });
  try {
    const sql = await getDb();
    const score = calculateScore(timeSeconds, facts, dailyComplete);
    await sql`INSERT INTO scores (id, name, score, time_seconds, facts_json, daily_date) VALUES (${requestId()}, ${name}, ${score}, ${Math.round(timeSeconds * 100) / 100}, ${JSON.stringify(facts)}::jsonb, ${dailyDate}::date)`;
    return json(res, 201, { ok: true, score });
  } catch { return json(res, 500, { error: 'database-unavailable' }); }
};
