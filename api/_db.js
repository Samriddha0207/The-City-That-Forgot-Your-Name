let clientPromise;
let schemaPromise;

async function getSql() {
  if (!process.env.DATABASE_URL) throw new Error('DATABASE_URL is not configured');
  if (!clientPromise) clientPromise = import('@neondatabase/serverless').then(({ neon }) => neon(process.env.DATABASE_URL));
  return clientPromise;
}

async function getDb() {
  const sql = await getSql();
  if (!schemaPromise) schemaPromise = (async () => {
    await sql`CREATE TABLE IF NOT EXISTS scores (id UUID PRIMARY KEY, name VARCHAR(16) NOT NULL, score INTEGER NOT NULL CHECK(score BETWEEN 0 AND 100000), time_seconds NUMERIC(5,2) NOT NULL CHECK(time_seconds BETWEEN 0 AND 60), facts_json JSONB NOT NULL, daily_date DATE NOT NULL, created_at TIMESTAMPTZ NOT NULL DEFAULT NOW())`;
    await sql`CREATE INDEX IF NOT EXISTS scores_daily_idx ON scores(daily_date, score DESC, created_at ASC)`;
  })();
  await schemaPromise;
  return sql;
}

module.exports = { getDb };
