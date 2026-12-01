import { DEFAULT_AI_MODEL } from './pipeline.mjs';
import { createPeriodEditor } from './period-editor.mjs';
import { newsPeriod } from '../public/news-dates.js';
import { features } from '../public/product-content.js';
import { intSetting } from './refresh.mjs';
import { seedArticles, store } from './store.mjs';

const minute = 60_000;
const day = 86_400_000;
const clock = new Intl.DateTimeFormat('sv-SE', {
  timeZone: 'Europe/Prague', year: 'numeric', month: '2-digit', day: '2-digit',
  hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23',
});
const periodValues = new Set(['today', 'week', '7d', '30d', 'month', 'year', 'custom', 'all', 'missed']);
const calendarPattern = /^\d{4}-\d{2}-\d{2}$/;
const encoder = new TextEncoder();
const starterJson = JSON.stringify(seedArticles);

function calendar(date) {
  return clock.format(date).slice(0, 10);
}

function shift(date, distance) {
  return new Date(Date.parse(`${date}T00:00:00Z`) + distance * day).toISOString().slice(0, 10);
}

function dateValid(value) {
  if (typeof value !== 'string' || !calendarPattern.test(value)) return false;
  const parsed = Date.parse(`${value}T00:00:00Z`);
  return Number.isFinite(parsed) && new Date(parsed).toISOString().slice(0, 10) === value;
}

function localMidnight(date) {
  const epoch = Date.parse(`${date}T00:00:00Z`);
  const wall = clock.format(epoch).replace(' ', 'T') + 'Z';
  return epoch - (Date.parse(wall) - epoch);
}

export function rangeFor(input, now = Date.now()) {
  const period = input.period ?? 'today';
  if (!periodValues.has(period)) return null;
  const today = calendar(now);
  let from = today;
  let to = today;
  let since = null;
  if (period === 'week') from = newsPeriod(period, now).from;
  if (period === '7d') from = shift(today, -6);
  if (period === '30d') from = shift(today, -29);
  if (period === 'month') from = `${today.slice(0, 7)}-01`;
  if (period === 'year') from = `${today.slice(0, 4)}-01-01`;
  if (period === 'all') from = null;
  if (period === 'custom' || period === 'missed') {
    from = input.from;
    to = period === 'custom' ? input.to : today;
    if (!dateValid(from) || !dateValid(to) || from > to || from < '1990-01-01' || to > today) return null;
    if (period === 'missed' && input.since) {
      const time = Date.parse(input.since);
      if (!Number.isFinite(time) || time > now || calendar(time) !== from) return null;
      since = new Date(Math.floor(time / minute) * minute).toISOString();
    }
  }
  const start = since ?? (from ? new Date(localMidnight(from)).toISOString() : '1990-01-01T00:00:00.000Z');
  const end = new Date(localMidnight(shift(to, 1))).toISOString();
  return { period, from, to, start, end, key: `${period}:${since ?? from ?? ''}:${to}` };
}

function rangeQuery() {
  return `WITH entries AS (
    SELECT id, published_at, data FROM articles WHERE published_at >= ? AND published_at < ?
    UNION ALL SELECT json_extract(s.value,'$.id'),
      CASE length(json_extract(s.value,'$.publishedAt')) WHEN 10 THEN json_extract(s.value,'$.publishedAt')||'T00:00:00.000Z'
        ELSE json_extract(s.value,'$.publishedAt') END, s.value FROM json_each(?) s
      WHERE NOT EXISTS (SELECT 1 FROM articles a WHERE a.id=json_extract(s.value,'$.id'))
        AND NOT EXISTS (SELECT 1 FROM json_each(s.value,'$.sources') ss
          JOIN article_urls u ON u.url=json_extract(ss.value,'$.url'))
  )`;
}

async function articlesInRange(db, range, limit, offset = 0, order = 'published_at DESC, id') {
  const rows = await db.all(`${rangeQuery()}
    SELECT data FROM entries WHERE published_at >= ? AND published_at < ? ORDER BY ${order} LIMIT ? OFFSET ?`,
  range.start, range.end, starterJson, range.start, range.end, limit, offset);
  return rows.map(row => JSON.parse(row.data));
}

async function articleCount(db, range) {
  const row = await db.one(`${rangeQuery()} SELECT COUNT(*) AS count FROM entries WHERE published_at >= ? AND published_at < ?`,
    range.start, range.end, starterJson, range.start, range.end);
  return row.count;
}

export const periodEditorReady = env => env.AI_ENABLED !== 'false' && !['off', 'disabled'].includes(env.AI_MODE) && typeof env.AI?.run === 'function';

export async function periodView(db, env, range, offset) {
  const limit = 60;
  const [items, total, brief, queued] = await Promise.all([
    articlesInRange(db, range, limit, offset), articleCount(db, range),
    db.one('SELECT data, generated_at FROM period_briefs WHERE key=?', range.key),
    db.one('SELECT key FROM period_requests WHERE key=?', range.key),
  ]);
  return {
    period: range.period, from: range.from, to: range.to, items, total, nextOffset: offset + limit < total ? offset + limit : null,
    brief: brief ? JSON.parse(brief.data) : null, generatedAt: brief ? new Date(brief.generated_at).toISOString() : null,
    pending: Boolean(queued),
    mode: brief ? 'ai' : queued ? 'pending' : !total ? 'empty' : periodEditorReady(env) ? 'available' : 'unconfigured',
  };
}

export async function enqueuePeriod(db, range, at, priority = 1) {
  return db.execute(`INSERT INTO period_requests (key,spec,priority,requested_at,next_at) VALUES (?,?,?,?,?)
    ON CONFLICT(key) DO UPDATE SET priority=MAX(priority,excluded.priority)`, range.key, JSON.stringify(range), priority, at, at);
}

export async function enqueueCorePeriods(env, at) {
  if (!periodEditorReady(env)) return;
  const db = store(env.DB);
  await Promise.all(['today', '7d', '30d'].map((period, index) => enqueuePeriod(db, rangeFor({ period }, at), at, 10 - index)));
}

async function fingerprint(items) {
  const input = items.map(({ id, title, summary, importance, application, score, trust, status, sources }) =>
    [id, title, summary, importance, application, score, trust, status, sources.map(source => source.url)]);
  const digest = await crypto.subtle.digest('SHA-256', encoder.encode(JSON.stringify(input)));
  return Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, '0')).join('');
}

function timed(promise) {
  let timer;
  const timeout = new Promise((_, reject) => { timer = setTimeout(() => reject(new Error('Časový limit souhrnu.')), 28_000); });
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer));
}

export async function processPeriodQueue(env, at = Date.now()) {
  if (!periodEditorReady(env)) return;
  const editor = createPeriodEditor(env);
  if (!editor) return;
  const db = store(env.DB);
  const queued = await db.one(`SELECT key,spec,attempts FROM period_requests
    WHERE next_at <= ? AND lease_until <= ? ORDER BY priority DESC,requested_at LIMIT 1`, at, Date.now());
  if (!queued) return;
  const id = crypto.randomUUID();
  const started = Date.now();
  if (!await db.changes('UPDATE period_requests SET lease_id=?,lease_until=? WHERE key=? AND lease_until <= ?', id, started + 3 * minute, queued.key, started)) return;
  let outcome = 'ok';
  let reserved = false;
  let retry = false;

  try {
    const range = JSON.parse(queued.spec);
    const items = await articlesInRange(db, range, 26, 0, `CAST(json_extract(data,'$.score') AS INTEGER) DESC,published_at DESC,id`);
    if (!items.length) return;
    const hash = await fingerprint(items);
    const stored = await db.one('SELECT fingerprint FROM period_briefs WHERE key=?', range.key);
    if (stored?.fingerprint === hash) return;
    const now = new Date(at);
    reserved = Boolean(await db.reserveBudget({
      id, now: at, model: env.AI_MODEL ?? DEFAULT_AI_MODEL, neurons: intSetting(env.AI_NEURONS_PER_CALL, 350, 1, 10_000),
      dayStart: Math.floor(at / day) * day, monthStart: Date.UTC(now.getUTCFullYear(), now.getUTCMonth()),
      maxDay: intSetting(env.AI_MAX_PER_DAY, 24, 0, 100), maxMonth: intSetting(env.AI_MAX_PER_MONTH, 600, 0, 3_000),
      maxNeurons: intSetting(env.AI_NEURONS_PER_DAY, 8_400, 0, 1_000_000),
    }));
    if (!reserved) { retry = true; return; }
    const shelf = features.filter(feature => feature.toolId === 'chatgpt' || feature.toolId === 'claude')
      .sort((a, b) => b.score - a.score).slice(0, 4);
    const brief = await timed(editor({ period: range.period, from: range.from, to: range.to, items, features: shelf }));
    if (brief) {
      await db.execute(`INSERT INTO period_briefs (key,data,fingerprint,generated_at) VALUES (?,?,?,?)
        ON CONFLICT(key) DO UPDATE SET data=excluded.data,fingerprint=excluded.fingerprint,generated_at=excluded.generated_at`,
      range.key, JSON.stringify(brief), hash, Date.now());
    } else outcome = 'rejected';
  } catch (error) {
    console.error('AI Pulse period synthesis failed', error?.name);
    outcome = 'error';
    retry = queued.attempts < 2;
  } finally {
    if (reserved) await db.execute('UPDATE ai_usage SET outcome=? WHERE id=?', `brief:${outcome}`, id);
    if (retry) await db.execute(`UPDATE period_requests SET attempts=attempts+1,next_at=?,lease_id=NULL,lease_until=0 WHERE key=? AND lease_id=?`,
      at + (reserved ? 30 * minute : 6 * 60 * minute), queued.key, id);
    else await db.execute('DELETE FROM period_requests WHERE key=? AND lease_id=?', queued.key, id);
    await db.batch([['DELETE FROM period_briefs WHERE generated_at < ?', at - 90 * day],
      ['DELETE FROM period_requests WHERE requested_at < ? AND lease_until <= ?', at - 3 * day, started]]);
  }
}
