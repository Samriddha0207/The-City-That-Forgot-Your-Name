CREATE TABLE IF NOT EXISTS scores (
  id UUID PRIMARY KEY,
  name VARCHAR(16) NOT NULL,
  score INTEGER NOT NULL CHECK(score BETWEEN 0 AND 100000),
  time_seconds NUMERIC(5,2) NOT NULL CHECK(time_seconds BETWEEN 0 AND 60),
  facts_json JSONB NOT NULL,
  daily_date DATE NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS scores_daily_idx
  ON scores(daily_date, score DESC, created_at ASC);
