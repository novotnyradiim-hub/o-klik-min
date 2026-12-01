CREATE TABLE IF NOT EXISTS sources (
  id TEXT PRIMARY KEY,
  data TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS source_health (
  id TEXT PRIMARY KEY,
  ok INTEGER NOT NULL,
  last_attempt INTEGER NOT NULL,
  last_success TEXT,
  last_error TEXT
);

CREATE TABLE IF NOT EXISTS articles (
  id TEXT PRIMARY KEY,
  published_at TEXT NOT NULL,
  data TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS articles_published_idx ON articles(published_at DESC);

CREATE TABLE IF NOT EXISTS candidates (
  url TEXT PRIMARY KEY,
  published_at TEXT NOT NULL,
  data TEXT NOT NULL,
  attempts INTEGER NOT NULL DEFAULT 0,
  next_attempt INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS candidates_published_idx ON candidates(published_at DESC);

CREATE TABLE IF NOT EXISTS article_urls (
  url TEXT PRIMARY KEY,
  article_id TEXT NOT NULL REFERENCES articles(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS refresh_state (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  lease_id TEXT,
  lease_until INTEGER NOT NULL DEFAULT 0,
  queued_at INTEGER NOT NULL DEFAULT 0,
  manual_at INTEGER NOT NULL DEFAULT 0,
  collected_at INTEGER NOT NULL DEFAULT 0,
  daily_slot TEXT,
  source_cursor INTEGER NOT NULL DEFAULT 0,
  last_status TEXT NOT NULL DEFAULT 'idle'
);
INSERT OR IGNORE INTO refresh_state (id) VALUES (1);

CREATE TABLE IF NOT EXISTS runs (
  id TEXT PRIMARY KEY,
  started_at INTEGER NOT NULL,
  ended_at INTEGER,
  reason TEXT NOT NULL,
  status TEXT NOT NULL,
  sources_ok INTEGER NOT NULL DEFAULT 0,
  sources_failed INTEGER NOT NULL DEFAULT 0,
  discovered INTEGER NOT NULL DEFAULT 0,
  published INTEGER NOT NULL DEFAULT 0,
  editor_failures INTEGER NOT NULL DEFAULT 0,
  failure TEXT
);
CREATE INDEX IF NOT EXISTS runs_started_idx ON runs(started_at DESC);

CREATE TABLE IF NOT EXISTS ai_usage (
  id TEXT PRIMARY KEY,
  at INTEGER NOT NULL,
  model TEXT NOT NULL,
  neurons_reserved INTEGER NOT NULL,
  outcome TEXT NOT NULL DEFAULT 'reserved'
);
CREATE INDEX IF NOT EXISTS ai_usage_at_idx ON ai_usage(at);

CREATE TABLE IF NOT EXISTS votes (
  article_id TEXT NOT NULL,
  visitor TEXT NOT NULL,
  useful INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  PRIMARY KEY (article_id, visitor)
);
CREATE INDEX IF NOT EXISTS votes_week_idx ON votes(updated_at);

CREATE TABLE IF NOT EXISTS suggestions (
  id TEXT PRIMARY KEY,
  url TEXT NOT NULL,
  note TEXT NOT NULL,
  at INTEGER NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending'
);

CREATE TABLE IF NOT EXISTS rate_limits (
  scope TEXT NOT NULL,
  actor TEXT NOT NULL,
  bucket INTEGER NOT NULL,
  hits INTEGER NOT NULL,
  PRIMARY KEY (scope, actor, bucket)
);
