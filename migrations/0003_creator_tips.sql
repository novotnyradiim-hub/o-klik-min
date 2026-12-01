CREATE TABLE IF NOT EXISTS tip_refresh_state (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  source_cursor INTEGER NOT NULL DEFAULT 0,
  lease_id TEXT,
  lease_until INTEGER NOT NULL DEFAULT 0,
  last_run_status TEXT NOT NULL DEFAULT 'idle',
  last_run_at INTEGER,
  last_collected_at INTEGER,
  updated_at INTEGER
);
INSERT OR IGNORE INTO tip_refresh_state (id) VALUES (1);

CREATE TABLE IF NOT EXISTS tip_source_health (
  id TEXT PRIMARY KEY,
  ok INTEGER NOT NULL,
  last_attempt INTEGER NOT NULL,
  last_success INTEGER,
  last_error TEXT,
  item_count INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS creator_tips (
  id TEXT PRIMARY KEY,
  source_key TEXT NOT NULL UNIQUE,
  topic_key TEXT NOT NULL UNIQUE,
  priority INTEGER NOT NULL,
  published_at INTEGER NOT NULL,
  data TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS creator_tips_rank_idx ON creator_tips(priority DESC, published_at DESC);

CREATE TABLE IF NOT EXISTS tip_candidates (
  source_key TEXT PRIMARY KEY,
  data TEXT NOT NULL,
  submitted_at INTEGER NOT NULL,
  source_at INTEGER NOT NULL,
  priority INTEGER NOT NULL DEFAULT 0,
  manual INTEGER NOT NULL DEFAULT 0,
  state TEXT NOT NULL DEFAULT 'pending',
  attempts INTEGER NOT NULL DEFAULT 0,
  next_attempt INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS tip_candidates_intake_idx
  ON tip_candidates(state, manual DESC, priority DESC, source_at DESC);
