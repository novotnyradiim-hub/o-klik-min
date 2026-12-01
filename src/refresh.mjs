import { collectSources, createEditor, groupCandidates, mergeExistingCoverage } from './pipeline.mjs';
import { store } from './store.mjs';

const minute = 60_000;
const day = 1_440 * minute;
const zone = 'Europe/Prague';
const hours = new Set([6, 9, 12, 15, 17, 20, 22]);
const pragueClock = new Intl.DateTimeFormat('en-CA', {
  timeZone: zone, year: 'numeric', month: '2-digit', day: '2-digit',
  hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
});

function pragueParts(date) {
  return Object.fromEntries(pragueClock.formatToParts(date).filter(part => part.type !== 'literal').map(part => [part.type, part.value]));
}

export function dailySlot(at) {
  const { year, month, day, hour, minute } = pragueParts(at);
  return hours.has(Number(hour)) && minute === '00' ? `${year}-${month}-${day}T${hour}` : null;
}

export function nextRefresh(at, queued = false) {
  const period = 15 * minute;
  let step = Math.floor(at / period) * period + period;
  while (!queued && !dailySlot(step)) step += period;
  return new Date(step).toISOString();
}

export function intSetting(value, fallback, min, max) {
  return Number.isInteger(Number(value)) && value !== undefined && value !== ''
    ? Math.max(min, Math.min(max, Number(value))) : fallback;
}

export function collectionHosts(env) {
  return String(env.SOURCE_HOSTS ?? '').toLowerCase().split(',').map(host => host.trim()).filter(Boolean);
}

function afterDelay(promise, milliseconds) {
  let timer;
  return Promise.race([promise, new Promise((_, reject) => {
    timer = setTimeout(() => reject(new Error('Časový limit AI editora.')), milliseconds);
  })]).finally(() => clearTimeout(timer));
}

export async function refresh(env, { reason = 'manual', at = Date.now(), slot = null, fetcher } = {}) {
  const db = store(env.DB);
  const run = crypto.randomUUID();
  const now = new Date(at);
  const wallStart = Date.now();
  const lease = 10 * minute;
  const acquired = await db.changes(`UPDATE refresh_state SET lease_id=?, lease_until=?, queued_at=0,
    last_status='running', daily_slot=COALESCE(?,daily_slot) WHERE id=1 AND lease_until <= ?
    AND (? IS NULL OR daily_slot IS NULL OR daily_slot != ?)`, run, wallStart + lease, slot, wallStart, slot, slot);
  if (!acquired) return { status: 'busy' };

  const stats = { status: 'ok', sourcesOk: 0, sourcesFailed: 0, discovered: 0, published: 0, editorFailures: 0 };
  let failure = null;
  let successfulAt = 0;
  let cursor = 0;
  let attemptedSources = 0;

  try {
    await db.execute('INSERT INTO runs (id, started_at, reason, status) VALUES (?, ?, ?, ?)', run, at, reason, 'running');
    const [sources, state] = await Promise.all([db.sources(), db.state()]);
    const active = sources.filter(source => source.enabled);
    const cap = intSetting(env.SOURCES_PER_RUN, 3, 1, 10);
    cursor = state.source_cursor;
    const collectionOffset = slot?.endsWith('T06') ? 0 : cursor;
    const lookback = new Date(at - 14 * day).toISOString();
    const results = await collectSources(active, {
      offset: collectionOffset, maxSources: cap, maxItemsPerSource: 4, concurrency: 3,
      now, allowHosts: collectionHosts(env), fetcher,
    });
    attemptedSources = results.health.length;
    stats.sourcesOk = results.health.filter(source => source.ok).length;
    stats.sourcesFailed = attemptedSources - stats.sourcesOk;
    if (stats.sourcesOk) successfulAt = Date.now();
    stats.discovered = results.candidates.length;
    await db.recordHealth(results.health, at);
    await db.recordCandidates(results.candidates.filter(candidate => candidate.publishedAt >= lookback));

    const editor = env.AI_ENABLED === 'false' ? null : createEditor(env);
    if (!editor) {
      stats.status = stats.sourcesOk || !attemptedSources ? 'paused' : 'error';
      failure = 'AI editor není připojen nebo je vypnutý.';
      return stats;
    }

    const [queue, recent] = await Promise.all([db.pending(at, lookback, 32), db.articles(42)]);
    const groups = groupCandidates(queue, recent);
    const maxPerRun = intSetting(env.AI_MAX_PER_RUN, 2, 0, 10);
    const neurons = intSetting(env.AI_NEURONS_PER_CALL, 350, 1, 10_000);
    const model = env.AI_MODEL ?? '@cf/meta/llama-3.3-70b-instruct-fp8-fast';
    const monthStart = Date.UTC(now.getUTCFullYear(), now.getUTCMonth());
    const dayStart = Math.floor(at / day) * day;
    const reserve = { now: at, model, neurons, dayStart, monthStart,
      maxDay: intSetting(env.AI_MAX_PER_DAY, 24, 0, 100),
      maxMonth: intSetting(env.AI_MAX_PER_MONTH, 600, 0, 3_000),
      maxNeurons: intSetting(env.AI_NEURONS_PER_DAY, 8_400, 0, 1_000_000) };

    let calls = 0;
    for (const group of groups.slice(0, 12)) {
      if (Date.now() - wallStart > 100_000) break;
      const urls = [...new Set(group.candidates.map(candidate => candidate.url))];
      if (group.existing && !group.hasNewSources) {
        await db.recordArticle(group.existing, urls);
        continue;
      }
      if (group.existing && (group.existing.sources.some(source => source.official)
        || !group.candidates.some(candidate => candidate.official))) {
        await db.recordArticle(mergeExistingCoverage(group, now), urls);
        continue;
      }
      if (calls >= maxPerRun) break;
      const usageId = crypto.randomUUID();
      if (!await db.reserveBudget({ id: usageId, ...reserve })) {
        failure = 'Redakce dosáhla konfigurovaného rozpočtu AI.';
        break;
      }
      calls++;
      let outcome = 'ok';
      try {
        const item = await afterDelay(editor(group, { now }), 28_000);
        if (item) {
          await db.recordArticle({ ...item, origin: 'live' }, urls);
          stats.published++;
        } else {
          outcome = 'rejected';
          await db.deferCandidates(urls, at + 14 * day);
        }
      } catch (error) {
        outcome = 'error';
        stats.editorFailures++;
        failure = String(error?.message ?? 'Chyba AI redakce.').slice(0, 160);
        await db.deferCandidates(urls, at);
      } finally {
        await db.execute('UPDATE ai_usage SET outcome=? WHERE id=?', outcome, usageId);
      }
    }

    if (stats.sourcesFailed || stats.editorFailures || failure) {
      stats.status = stats.sourcesOk || stats.published ? 'partial' : 'error';
    }
    await db.batch([
      ['DELETE FROM candidates WHERE published_at < ?', lookback],
      ['DELETE FROM rate_limits WHERE bucket < ?', at - 2 * day],
      ['DELETE FROM runs WHERE started_at < ?', at - 90 * day],
      ['DELETE FROM ai_usage WHERE at < ?', at - 90 * day],
    ]);
    return stats;
  } catch (error) {
    stats.status = 'error';
    failure = error?.message?.slice(0, 160) || 'Zpracování se nezdařilo.';
    return stats;
  } finally {
    const ended = Date.now();
    await db.batch([
      [`UPDATE runs SET ended_at=?, status=?, sources_ok=?, sources_failed=?, discovered=?, published=?,
        editor_failures=?, failure=? WHERE id=?`, ended, stats.status, stats.sourcesOk, stats.sourcesFailed,
      stats.discovered, stats.published, stats.editorFailures, failure, run],
      [`UPDATE refresh_state SET last_status=?, collected_at=MAX(collected_at,?), source_cursor=?,
        lease_id=NULL, lease_until=0 WHERE id=1 AND lease_id=?`, stats.status, successfulAt, cursor + attemptedSources, run],
    ]);
  }
}
