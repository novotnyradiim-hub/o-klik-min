CREATE TABLE IF NOT EXISTS period_briefs (
  key TEXT PRIMARY KEY,
  data TEXT NOT NULL,
  fingerprint TEXT NOT NULL,
  generated_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS period_requests (
  key TEXT PRIMARY KEY,
  spec TEXT NOT NULL,
  priority INTEGER NOT NULL,
  requested_at INTEGER NOT NULL,
  next_at INTEGER NOT NULL,
  attempts INTEGER NOT NULL DEFAULT 0,
  lease_id TEXT,
  lease_until INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS requests_next_idx ON period_requests(next_at, priority DESC, requested_at);
