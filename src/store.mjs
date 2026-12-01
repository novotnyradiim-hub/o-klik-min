import { catalog } from './catalog.mjs';
import { starterItems } from './starter-digest.mjs';

export const seedArticles = starterItems.map(item => ({ ...item, origin: 'editorial' }));

export function store(db) {
  const statement = (sql, ...args) => db.prepare(sql).bind(...args);
  const all = async (sql, ...args) => (await statement(sql, ...args).all()).results;
  const one = (sql, ...args) => statement(sql, ...args).first();
  const execute = (sql, ...args) => statement(sql, ...args).run();
  const changes = async (sql, ...args) => (await execute(sql, ...args)).meta.changes;
  const batch = async entries => {
    for (let cursor = 0; cursor < entries.length; cursor += 40) {
      await db.batch(entries.slice(cursor, cursor + 40).map(([sql, ...args]) => statement(sql, ...args)));
    }
  };

  async function sources() {
    const [custom, health] = await Promise.all([all('SELECT data FROM sources'), all('SELECT * FROM source_health')]);
    const current = new Map(catalog.map(source => [source.id, source]));
    const states = new Map(health.map(row => [row.id, row]));
    for (const row of custom) {
      const source = JSON.parse(row.data);
      current.set(source.id, source);
    }
    return [...current.values()].map(source => {
      const state = states.get(source.id);
      return {
        ...source,
        ok: state ? Boolean(state.ok) : null,
        lastAttemptAt: state ? new Date(state.last_attempt).toISOString() : null,
        lastSuccessAt: state?.last_success ?? null,
        lastError: state?.last_error ?? null,
      };
    }).sort((a, b) => b.priority - a.priority || a.name.localeCompare(b.name));
  }

  async function articles(limit = 160) {
    const rows = await all('SELECT data FROM articles ORDER BY published_at DESC LIMIT ?', limit);
    const live = rows.map(row => JSON.parse(row.data));
    const links = new Set(live.flatMap(item => item.sources.map(source => source.url)));
    const liveIds = new Set(live.map(item => item.id));
    return [...live, ...seedArticles.filter(item => !liveIds.has(item.id) && !item.sources.some(source => links.has(source.url)))];
  }

  async function article(id) {
    const row = await one('SELECT data FROM articles WHERE id = ?', id);
    return row ? JSON.parse(row.data) : seedArticles.find(item => item.id === id) ?? null;
  }

  function recordHealth(results, now) {
    return batch(results.map(result => [
      `INSERT INTO source_health (id, ok, last_attempt, last_success, last_error) VALUES (?, ?, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET ok=excluded.ok, last_attempt=excluded.last_attempt,
      last_success=COALESCE(excluded.last_success, source_health.last_success), last_error=excluded.last_error`,
      result.id, Number(result.ok), now, result.ok ? (result.lastSuccessAt ?? new Date(now).toISOString()) : null,
      result.ok ? null : String(result.lastError ?? 'Zdroj neodpověděl.').slice(0, 180),
    ]));
  }

  function recordCandidates(candidates) {
    return batch(candidates.filter(candidate => candidate.url && candidate.publishedAt).map(candidate => [
      `INSERT OR IGNORE INTO candidates (url, published_at, data)
       SELECT ?, ?, ? WHERE NOT EXISTS (SELECT 1 FROM article_urls WHERE url = ?)`,
      candidate.url, candidate.publishedAt, JSON.stringify(candidate), candidate.url,
    ]));
  }

  async function pending(now, after, limit) {
    const rows = await all(
      `SELECT data FROM candidates WHERE next_attempt <= ? AND published_at >= ?
       ORDER BY published_at DESC LIMIT ?`, now, after, limit,
    );
    return rows.map(row => JSON.parse(row.data));
  }

  function recordArticle(item, candidateUrls) {
    const urls = [...new Set([...candidateUrls, ...item.sources.map(source => source.url)])];
    return db.batch([
      statement(`INSERT INTO articles (id, published_at, data) VALUES (?, ?, ?)
        ON CONFLICT(id) DO UPDATE SET published_at=excluded.published_at, data=excluded.data`,
      item.id, new Date(item.publishedAt).toISOString(), JSON.stringify(item)),
      ...urls.map(url => statement('INSERT OR IGNORE INTO article_urls (url, article_id) VALUES (?, ?)', url, item.id)),
      ...candidateUrls.map(url => statement('DELETE FROM candidates WHERE url = ?', url)),
    ]);
  }

  function deferCandidates(urls, now) {
    return batch(urls.map(url => [
      `UPDATE candidates SET attempts=attempts+1,
      next_attempt=?+CASE attempts WHEN 0 THEN 3600000 WHEN 1 THEN 21600000 ELSE 86400000 END WHERE url=?`,
      now, url,
    ]));
  }

  function saveSource(source) {
    return execute(`INSERT INTO sources (id, data) VALUES (?, ?) ON CONFLICT(id) DO UPDATE SET data=excluded.data`,
      source.id, JSON.stringify(source));
  }

  function reserveBudget({ id, now, model, neurons, dayStart, monthStart, maxDay, maxMonth, maxNeurons }) {
    return changes(`INSERT INTO ai_usage (id, at, model, neurons_reserved)
      SELECT ?, ?, ?, ? WHERE
        (SELECT COUNT(*) FROM ai_usage WHERE at >= ?) < ? AND
        (SELECT COUNT(*) FROM ai_usage WHERE at >= ?) < ? AND
        COALESCE((SELECT SUM(neurons_reserved) FROM ai_usage WHERE at >= ?), 0) + ? <= ?`,
    id, now, model, neurons, dayStart, maxDay, monthStart, maxMonth, dayStart, neurons, maxNeurons);
  }

  function limit(scope, actor, now, windowMs, cap) {
    const bucket = Math.floor(now / windowMs) * windowMs;
    return changes(`INSERT INTO rate_limits (scope, actor, bucket, hits) VALUES (?, ?, ?, 1)
      ON CONFLICT(scope, actor, bucket) DO UPDATE SET hits=hits+1 WHERE hits < ?`, scope, actor, bucket, cap);
  }

  return {
    all, one, execute, changes, batch, sources, articles, article, recordHealth, recordCandidates, pending,
    recordArticle, deferCandidates, saveSource, reserveBudget, limit,
    state: () => one('SELECT * FROM refresh_state WHERE id = 1'),
  };
}
