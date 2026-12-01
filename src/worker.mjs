import { isAllowedFeedUrl } from './catalog.mjs';
import { withFreshness } from './pipeline.mjs';
import { enqueueCorePeriods, enqueuePeriod, periodEditorReady, periodView, processPeriodQueue, rangeFor } from './periods.mjs';
import { collectionHosts, dailySlot, nextRefresh, refresh } from './refresh.mjs';
import { store } from './store.mjs';
import { readTips, refreshTips } from './tips.mjs';
import { features } from '../public/product-content.js';

const minute = 60_000;
const day = 24 * 60 * minute;
const idPattern = /^[a-z0-9][a-z0-9-]{0,95}$/i;
const featureVoteIds = new Set(features.map(feature => `feature-${feature.id}`));
const encoder = new TextEncoder();
const baseHeaders = {
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'no-referrer',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=()',
  'Content-Security-Policy': "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com; img-src 'self' https: data:; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'; object-src 'none'",
};

function json(data, status = 200, headers = {}) {
  return Response.json(data, { status, headers: { ...baseHeaders, 'Cache-Control': 'no-store', ...headers } });
}

function fail(message, status, headers) {
  return json({ error: message }, status, headers);
}

class InputError extends Error {
  constructor(message, status = 400) {
    super(message);
    this.status = status;
  }
}

async function body(request) {
  if (!request.headers.get('Content-Type')?.toLowerCase().startsWith('application/json')) {
    throw new InputError('Očekáván požadavek ve formátu JSON.', 415);
  }
  const reader = request.body?.getReader();
  if (!reader) throw new InputError('Chybí obsah požadavku.');
  const decoder = new TextDecoder();
  let length = 0;
  let text = '';
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    length += value.byteLength;
    if (length > 4096) {
      await reader.cancel();
      throw new InputError('Příliš velký požadavek.', 413);
    }
    text += decoder.decode(value, { stream: true });
  }
  try {
    const data = JSON.parse(text + decoder.decode());
    if (!data || Array.isArray(data) || typeof data !== 'object') throw new TypeError();
    return data;
  } catch {
    throw new InputError('Neplatný obsah JSON.');
  }
}

function sameOrigin(request, url) {
  return request.headers.get('Origin') === url.origin && request.headers.get('Sec-Fetch-Site') !== 'cross-site';
}

async function signature(secret, text) {
  const key = await crypto.subtle.importKey('raw', encoder.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const bytes = await crypto.subtle.sign('HMAC', key, encoder.encode(text));
  return Array.from(new Uint8Array(bytes), byte => byte.toString(16).padStart(2, '0')).join('');
}

function equal(left, right) {
  if (left.length !== right.length) return false;
  let diff = 0;
  for (let i = 0; i < left.length; i++) diff |= left.charCodeAt(i) ^ right.charCodeAt(i);
  return diff === 0;
}

async function visitor(request, url, env) {
  const secret = env.APP_PRIVACY_KEY ?? env.APP_ADMIN_TOKEN;
  if (!secret || secret.length < 32) throw new InputError('Komunitní funkce čekají na konfiguraci správce.', 503);
  const cookie = (request.headers.get('Cookie') ?? '').match(/(?:^|;\s*)pulse_v=([a-f0-9-]{36})\.([a-f0-9]{64})(?:;|$)/);
  const address = request.headers.get('CF-Connecting-IP') ?? 'local';
  const actor = await signature(secret, `rate:${address}`);
  if (cookie && equal(cookie[2], await signature(secret, `visitor:${cookie[1]}`))) return { id: cookie[1], actor, headers: {} };
  const id = crypto.randomUUID();
  const tag = await signature(secret, `visitor:${id}`);
  return { id, actor, headers: {
    'Set-Cookie': `pulse_v=${id}.${tag}; Path=/api; Max-Age=31536000; HttpOnly; SameSite=Strict${url.protocol === 'https:' ? '; Secure' : ''}`,
  } };
}

function validArticleId(id) {
  return typeof id === 'string' && idPattern.test(id);
}

function safeHttps(raw) {
  if (typeof raw !== 'string' || raw.length > 2000) return null;
  try {
    const url = new URL(raw.trim());
    if (url.protocol === 'https:' && url.hostname.includes('.') && !url.username && !url.password && !url.port) {
      url.hash = '';
      return url.href;
    }
  } catch { /* Invalid URL. */ }
  return null;
}

const isScheduleEnabled = env => env.SCHEDULE_ENABLED === 'true';

async function digest(db, env, now) {
  const [articles, state, sources] = await Promise.all([db.articles(), db.state(), db.sources()]);
  const items = articles.map(item => item.origin === 'live' ? withFreshness(item, now) : item);
  const active = sources.filter(source => source.enabled);
  const live = items.filter(item => item.origin === 'live');
  const dailyCount = live.filter(item => Date.parse(item.publishedAt) >= now - day && Date.parse(item.publishedAt) <= now).length;
  const latest = items.reduce((current, item) => !current || Date.parse(item.publishedAt) > Date.parse(current.publishedAt) ? item : current, null);
  const scheduleEnabled = isScheduleEnabled(env);
  const updatedAt = state.collected_at ? new Date(state.collected_at).toISOString() : null;
  const running = state.lease_until > now;
  return {
    items, updatedAt, lastPublishedAt: latest?.publishedAt ?? null, dailyCount, scheduleEnabled,
    editorReady: periodEditorReady(env),
    nextRefreshAt: scheduleEnabled ? nextRefresh(now, Boolean(state.queued_at)) : null,
    lastRunStatus: running ? 'running' : state.queued_at ? 'queued' : state.last_status === 'running' ? 'error' : state.last_status,
    mode: !live.length ? 'editorial' : live.length === items.length ? 'live' : 'mixed',
    sourceHealth: { total: active.length, ok: active.filter(source => source.ok).length },
  };
}

async function community(db, now) {
  const [allVotes, lastWeek] = await Promise.all([
    db.all('SELECT article_id, SUM(useful) AS votes FROM votes GROUP BY article_id HAVING SUM(useful)>0 ORDER BY votes DESC LIMIT 200'),
    db.all(`SELECT article_id, SUM(useful) AS votes FROM votes WHERE updated_at >= ? AND article_id NOT LIKE 'feature-%'
      GROUP BY article_id HAVING SUM(useful)>0 ORDER BY votes DESC, article_id LIMIT 5`, now - 7 * day),
  ]);
  const weekly = (await Promise.all(lastWeek.map(async row => {
    const item = await db.article(row.article_id);
    return item && { id: item.id, title: item.title, votes: row.votes };
  }))).filter(Boolean);
  return { votes: Object.fromEntries(allVotes.map(row => [row.article_id, row.votes])), weekly };
}

function sourceInput(data, env, previous) {
  const name = typeof data.name === 'string' ? data.name.trim() : '';
  const url = safeHttps(data.url);
  if (name.length < 2 || name.length > 90) throw new InputError('Název zdroje musí mít 2 až 90 znaků.');
  if (!url || !isAllowedFeedUrl(url, collectionHosts(env))) throw new InputError('Vložte HTTPS adresu RSS nebo Atom z povolené domény.');
  if (!Number.isInteger(data.priority) || data.priority < 1 || data.priority > 100) throw new InputError('Priorita musí být celé číslo od 1 do 100.');
  if (!['news', 'tool', 'video'].includes(data.kind) || typeof data.official !== 'boolean' || typeof data.enabled !== 'boolean') {
    throw new InputError('Chybí typ zdroje, stav nebo označení původu.');
  }
  if (data.imagePolicy !== undefined && !['none', 'licensed'].includes(data.imagePolicy)) throw new InputError('Neplatné pravidlo pro obrázky.');
  return { id: previous?.id ?? crypto.randomUUID(), name, url, kind: data.kind,
    priority: data.priority, official: data.official, enabled: data.enabled,
    imagePolicy: data.imagePolicy ?? previous?.imagePolicy ?? 'none' };
}

async function dashboard(request, url, env, db) {
  if (!env.APP_ADMIN_TOKEN || env.APP_ADMIN_TOKEN.length < 32) return fail('Správa zdrojů čeká na konfiguraci správce.', 503);
  const token = request.headers.get('Authorization') ?? '';
  if (!equal(token, `Bearer ${env.APP_ADMIN_TOKEN}`)) return fail('Vyžadován správný přístupový token.', 401);
  if (request.method === 'GET') {
    if (url.pathname === '/api/admin/sources') return json({ sources: await db.sources() });
    if (url.pathname === '/api/admin/suggestions') return json({ suggestions: await db.all('SELECT * FROM suggestions ORDER BY at DESC LIMIT 100') });
    if (url.pathname === '/api/admin/runs') {
      const month = new Date();
      const [runs, usage] = await Promise.all([
        db.all('SELECT * FROM runs ORDER BY started_at DESC LIMIT 30'),
        db.all(`SELECT model, outcome, COUNT(*) AS calls, SUM(neurons_reserved) AS estimated_neurons
          FROM ai_usage WHERE at >= ? GROUP BY model, outcome`, Date.UTC(month.getUTCFullYear(), month.getUTCMonth())),
      ]);
      return json({ runs, usage });
    }
  }
  const match = url.pathname.match(/^\/api\/admin\/sources\/([a-z0-9-]+)$/i);
  const create = request.method === 'POST' && url.pathname === '/api/admin/sources';
  if (create || (request.method === 'PUT' && match)) {
    const sources = await db.sources();
    const previous = match ? sources.find(source => source.id === match[1]) : null;
    if (match && !previous) return fail('Zdroj nebyl nalezen.', 404);
    if (create && sources.length >= 100) return fail('Katalog dosáhl limitu 100 zdrojů.', 409);
    const source = sourceInput(await body(request), env, previous);
    if (sources.some(entry => entry.url === source.url && entry.id !== source.id)) return fail('Tato adresa je již v katalogu.', 409);
    await db.saveSource(source);
    if (previous && source.url !== previous.url) await db.execute('DELETE FROM source_health WHERE id=?', source.id);
    return json({ source }, create ? 201 : 200);
  }
  return fail('Požadovaná akce není dostupná.', 404);
}

async function api(request, url, env, ctx) {
  if (!env.DB) return fail('Úložiště čeká na konfiguraci.', 503);
  const now = Date.now();
  const pathname = url.pathname;
  if (request.method !== 'GET' && !sameOrigin(request, url)) return fail('Požadavek musí pocházet z webu O klik míň.', 403);
  const db = store(env.DB);

  if (pathname.startsWith('/api/admin/')) return dashboard(request, url, env, db);
  if (request.method === 'GET') {
    if (pathname === '/api/digest') return json(await digest(db, env, now));
    if (pathname === '/api/tips') return json(await readTips(env));
    if (pathname === '/api/period') {
      const range = rangeFor(Object.fromEntries(url.searchParams), now);
      const offset = Number(url.searchParams.get('offset') ?? 0);
      if (!range || !Number.isSafeInteger(offset) || offset < 0 || offset > 1_000_000) return fail('Zvolte platné období.', 400);
      return json(await periodView(db, env, range, offset));
    }
    if (pathname === '/api/community') return json(await community(db, now));
    if (pathname === '/api/sources') {
      const sources = (await db.sources()).filter(source => source.enabled).map(source => ({
        id: source.id, name: source.name, official: source.official, ok: source.ok, lastAttemptAt: source.lastAttemptAt,
        lastSuccessAt: source.lastSuccessAt, lastError: source.ok === false ? 'Zdroj při posledním pokusu neodpověděl.' : null,
      }));
      return json({ sources });
    }
    const id = pathname.match(/^\/api\/articles\/([a-z0-9-]+)$/i)?.[1];
    if (id && validArticleId(id)) {
      const item = await db.article(id);
      return item ? json(item.origin === 'live' ? withFreshness(item, now) : item) : fail('Článek nebyl nalezen.', 404);
    }
  }
  if (request.method === 'POST' && pathname === '/api/refresh') {
    const direct = env.LOCAL_MANUAL_REFRESH === 'true';
    if (!direct && !isScheduleEnabled(env)) return fail('Automatické aktualizace čekají na nasazení.', 503);
    const accepted = await db.changes(`UPDATE refresh_state SET queued_at=?, manual_at=?
      WHERE id=1 AND manual_at <= ? AND lease_until <= ? AND queued_at <= ?`, now, now, now - 45 * minute, now, now - 45 * minute);
    if (!accepted) {
      const state = await db.state();
      const delay = Math.max(15, Math.ceil((state.manual_at + 45 * minute - now) / 1000));
      return fail('Aktualizace už probíhá nebo byla nedávno požádána.', 429, { 'Retry-After': String(delay) });
    }
    if (direct) ctx.waitUntil((async () => {
      const result = await refresh(env, { reason: 'manual' });
      if (['ok', 'partial'].includes(result.status)) {
        await enqueueCorePeriods(env, now);
        for (let i = 0; i < 3; i++) await processPeriodQueue(env);
      }
    })());
    if (direct && env.TIP_REFRESH_ENABLED !== 'false') ctx.waitUntil(refreshTips(env, { at: now }));
    return json({ queued: true, nextRefreshAt: direct ? null : nextRefresh(now, true) }, 202);
  }

  if (request.method === 'POST' && pathname === '/api/period') {
    const range = rangeFor(await body(request), now);
    if (!range) return fail('Zvolte platné období.', 400);
    const direct = env.LOCAL_MANUAL_REFRESH === 'true';
    if (!periodEditorReady(env) || (!direct && !isScheduleEnabled(env))) return fail('Souhrny čekají na připojení cloudového AI editora.', 503);
    const view = await periodView(db, env, range, 0);
    if (!view.total) return fail('V období zatím nejsou žádné ověřené články.', 409);
    if (view.pending) return json({ queued: true }, 202);
    if (view.brief) return json({ queued: false, brief: view.brief, generatedAt: view.generatedAt });
    if (!await db.limit('period', 'global-hour', now, 60 * minute, 2)
      || !await db.limit('period', 'global-day', now, day, 6)) {
      return fail('Souhrny mají denní a hodinový limit. Zkuste to později.', 429);
    }
    await enqueuePeriod(db, range, now);
    if (direct) ctx.waitUntil(processPeriodQueue(env));
    return json({ queued: true, nextRefreshAt: direct ? null : nextRefresh(now, true) }, 202);
  }

  if (request.method === 'POST' && ['/api/vote', '/api/suggestions'].includes(pathname)) {
    const data = await body(request);
    const user = await visitor(request, url, env);
    if (pathname === '/api/vote') {
      if (!validArticleId(data.id) || typeof data.useful !== 'boolean'
        || (!featureVoteIds.has(data.id) && !await db.article(data.id))) return fail('Neplatné hodnocení.', 400);
      if (!await db.limit('vote', user.actor, now, 60 * minute, 25)) return fail('Bylo dosaženo hodinového limitu hlasování.', 429);
      await db.execute(`INSERT INTO votes (article_id,visitor,useful,updated_at) VALUES (?,?,?,?)
        ON CONFLICT(article_id,visitor) DO UPDATE SET useful=excluded.useful,updated_at=excluded.updated_at
        WHERE votes.useful != excluded.useful`, data.id, user.id, Number(data.useful), now);
      return json({ ok: true }, 200, user.headers);
    }
    const link = safeHttps(data.url);
    const note = typeof data.note === 'string' ? data.note.trim() : '';
    if (!link || note.length > 500) return fail('Vložte platný HTTPS odkaz a poznámku do 500 znaků.', 400);
    if (!await db.limit('suggestion', user.actor, now, day, 4)) return fail('Byl dosažen denní limit návrhů.', 429);
    await db.execute('INSERT INTO suggestions (id,url,note,at) VALUES (?,?,?,?)', crypto.randomUUID(), link, note, now);
    return json({ ok: true }, 201, user.headers);
  }
  return fail('Požadovaná stránka není dostupná.', 404);
}

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    try {
      if (url.pathname.startsWith('/api/')) return await api(request, url, env, ctx);
      if (!env.ASSETS) return fail('Webové soubory nejsou připojené.', 503);
      const response = await env.ASSETS.fetch(request);
      const headers = new Headers(response.headers);
      for (const [name, value] of Object.entries(baseHeaders)) headers.set(name, value);
      return new Response(response.body, { status: response.status, headers });
    } catch (error) {
      if (error instanceof InputError) return fail(error.message, error.status);
      console.error('O klik míň request failed', url.pathname.split('/').slice(0, 3).join('/'), error?.name);
      return fail('Web O klik míň je dočasně nedostupný. Zkuste to za chvíli.', 503);
    }
  },
  async scheduled(controller, env) {
    if (!isScheduleEnabled(env)) return;
    const state = await store(env.DB).state();
    const slot = dailySlot(controller.scheduledTime);
    const due = slot && state.daily_slot !== slot;
    if (due || state.queued_at) {
      const result = await refresh(env, { reason: due ? 'scheduled' : 'manual', at: controller.scheduledTime, slot: due ? slot : null });
      if ((due && /T(?:06|12|17)$/.test(slot)) || (!due && ['ok', 'partial'].includes(result.status))) {
        await enqueueCorePeriods(env, controller.scheduledTime);
      }
    } else if (env.TIP_REFRESH_ENABLED !== 'false' && new Date(controller.scheduledTime).getUTCMinutes() === 30) {
      await refreshTips(env, { at: controller.scheduledTime });
    } else {
      await processPeriodQueue(env, controller.scheduledTime);
    }
  },
};
