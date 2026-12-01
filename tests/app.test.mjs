import assert from 'node:assert/strict';
import test from 'node:test';
import { localDatabase } from '../src/local.mjs';
import { dailySlot, nextRefresh, refresh } from '../src/refresh.mjs';
import { enqueuePeriod, processPeriodQueue, rangeFor } from '../src/periods.mjs';
import { seedArticles, store } from '../src/store.mjs';
import worker from '../src/worker.mjs';

const origin = 'http://localhost:8787';
const secret = 'fixture-token-for-tests-only-abcde';

async function fixture(t, vars = {}) {
  const env = { DB: await localDatabase(), APP_ADMIN_TOKEN: secret, ...vars };
  t.after(() => env.DB.close());
  function call(path, { method = 'GET', data, headers = {}, from = origin } = {}) {
    return worker.fetch(new Request(origin + path, {
      method, headers: { Origin: from, ...(data ? { 'Content-Type': 'application/json' } : {}), ...headers },
      body: data ? JSON.stringify(data) : undefined,
    }), env, { waitUntil: promise => promise.catch(() => {}) });
  }
  return { env, call };
}

test('06:00 v Česku zahrnuje zimní i letní čas', () => {
  assert.equal(dailySlot(Date.parse('2026-12-01T05:00:00Z')), '2026-12-01T06');
  assert.equal(dailySlot(Date.parse('2026-07-01T04:00:00Z')), '2026-07-01T06');
  assert.equal(dailySlot(Date.parse('2026-07-01T05:00:00Z')), null);
  assert.equal(nextRefresh(Date.parse('2026-10-24T18:00:00Z')), '2026-10-24T20:00:00.000Z');
  assert.equal(nextRefresh(Date.parse('2026-10-24T20:00:00Z')), '2026-10-25T05:00:00.000Z');
  assert.equal(nextRefresh(Date.parse('2026-10-24T18:02:00Z'), true), '2026-10-24T18:15:00.000Z');
});

test('část dne vymezuje Praha včetně změny letního času a intervaly jsou inkluzivní', () => {
  const now = Date.parse('2026-03-29T22:30:00Z');
  const range = rangeFor({ period: 'custom', from: '2026-03-29', to: '2026-03-29' }, now);
  assert.equal(range.start, '2026-03-28T23:00:00.000Z');
  assert.equal(range.end, '2026-03-29T22:00:00.000Z');
  assert.equal(rangeFor({ period: 'today' }, now).from, '2026-03-30');
  assert.equal(rangeFor({ period: 'week' }, now).from, '2026-03-30');
  assert.equal(rangeFor({ period: 'week' }, now - 60 * 60 * 1000).from, '2026-03-23');
  assert.equal(rangeFor({ period: 'custom', from: '2026-02-31', to: '2026-03-01' }, now), null);
});

test('archiv načítá ověřené položky za zadané období a AI čeká na poskytovatele', async t => {
  const { call } = await fixture(t);
  const response = await call('/api/period?period=custom&from=2026-11-29&to=2026-11-30');
  assert.equal(response.status, 200);
  const result = await response.json();
  assert.equal(result.mode, 'unconfigured');
  assert.equal(result.items.length, result.total);
  assert.ok(result.items.length >= 3);
  assert.ok(result.items.every(item => item.publishedAt.slice(0, 10) >= '2026-11-29' && item.publishedAt.slice(0, 10) <= '2026-11-30'));
  assert.equal((await call('/api/period?period=custom&from=2026-11-29&to=2026-02-30')).status, 400);
  assert.equal((await call('/api/period', { method: 'POST', data: { period: 'all' } })).status, 503);
});

test('samostatné zpracování období publikuje souhrn, ověří odkazy a šetří opakované volání AI', async t => {
  let calls = 0;
  const AI = { async run(_model, data) {
    calls++;
    const news = JSON.parse(data.messages[1].content).news;
    return { response: { title: 'Nástroje pro práci se soubory', summary: 'Vybrané události ukazují, jak mění nástroje každodenní práci.',
      highlights: [{ id: news[0].id, text: 'Tato událost přináší praktický postup pro tým.' }],
      recommendation: 'Vyzkoušejte postup na vzorovém souboru bez citlivých údajů.' } };
  } };
  const { env, call } = await fixture(t, { AI, SCHEDULE_ENABLED: 'true' });
  const now = Date.now();
  const range = rangeFor({ period: 'custom', from: '2026-11-18', to: '2026-11-30' }, now);
  await enqueuePeriod(store(env.DB), range, now);
  await processPeriodQueue(env, now);
  await enqueuePeriod(store(env.DB), range, now);
  await processPeriodQueue(env, now);
  assert.equal(calls, 1);
  const payload = await (await call('/api/period?period=custom&from=2026-11-18&to=2026-11-30')).json();
  assert.equal(payload.mode, 'ai');
  assert.equal(payload.pending, false);
  assert.ok(payload.items.some(item => item.id === payload.brief.highlights[0].id));
  assert.equal((await store(env.DB).all('SELECT outcome FROM ai_usage')).at(0).outcome, 'brief:ok');
});

test('první čtení rozlišuje ověřený redakční výběr a automatické novinky', async t => {
  const { call } = await fixture(t);
  const response = await call('/api/digest');
  assert.equal(response.status, 200);
  assert.match(response.headers.get('Content-Security-Policy'), /script-src 'self'/);
  const digest = await response.json();
  assert.equal(digest.dailyCount, 0);
  assert.equal(digest.mode, 'editorial');
  assert.equal(digest.updatedAt, null);
  assert.equal(digest.lastPublishedAt, digest.items.map(item => item.publishedAt).sort().at(-1));
  assert.ok(digest.items.length >= 5);
  assert.ok(digest.items.every(item => item.origin === 'editorial' && item.sources.length > 0));
  assert.equal((await call(`/api/articles/${digest.items[0].id}`)).status, 200);
});

test('přehled tipů rozlišuje redakční obsah, seznam zdrojů a skutečné vydání', async t => {
  const { call } = await fixture(t);
  const response = await call('/api/tips');
  assert.equal(response.status, 200);
  const result = await response.json();
  assert.equal(result.updatedAt, null);
  assert.equal(result.lastCollectedAt, null);
  assert.ok(result.items.some(item => item.source.platform === 'youtube' && item.source.language === 'CZ'));
  assert.ok(result.items.some(item => item.source.language === 'EN'));
  assert.ok(result.items.every(item => item.source.url.startsWith('https://')));
  const discoveryOnly = result.sources.creators.find(source => source.platform === 'instagram');
  assert.ok(discoveryOnly);
  assert.ok(result.sources.automatic.every(source => source.creatorId !== discoveryOnly.id));
});

test('fronta ručního sběru je globálně omezená a odolná souběhu', async t => {
  const { call } = await fixture(t, { SCHEDULE_ENABLED: 'true' });
  const request = () => call('/api/refresh', { method: 'POST' });
  const results = await Promise.all([request(), request()]);
  assert.deepEqual(results.map(result => result.status).sort(), [202, 429]);
  assert.ok((await results.find(result => result.status === 202).json()).nextRefreshAt);
  assert.equal((await call('/api/refresh', { method: 'POST', from: 'https://other.invalid' })).status, 403);
  assert.equal((await (await call('/api/digest')).json()).lastRunStatus, 'queued');
});

test('hlas je opakovatelný a řídí se podepsanou anonymní relací', async t => {
  const { call } = await fixture(t);
  const id = seedArticles[0].id;
  const vote = await call('/api/vote', { method: 'POST', data: { id, useful: true } });
  assert.equal(vote.status, 200);
  const cookie = vote.headers.get('Set-Cookie');
  assert.ok(cookie.includes('HttpOnly') && cookie.includes('SameSite=Strict'));
  const headers = { Cookie: cookie.split(';')[0] };
  await call('/api/vote', { method: 'POST', data: { id, useful: true }, headers });
  assert.equal((await (await call('/api/community')).json()).votes[id], 1);
  await call('/api/vote', { method: 'POST', data: { id, useful: false }, headers });
  assert.equal((await (await call('/api/community')).json()).votes[id], undefined);
});

test('užitečnost funkce se eviduje odděleně od týdenních hlasů o článcích', async t => {
  const { call } = await fixture(t);
  const id = 'feature-claude-artifacts';
  assert.equal((await call('/api/vote', { method: 'POST', data: { id, useful: true } })).status, 200);
  assert.equal((await call('/api/vote', { method: 'POST', data: { id: 'feature-nonexistent', useful: true } })).status, 400);
  const result = await (await call('/api/community')).json();
  assert.equal(result.votes[id], 1);
  assert.deepEqual(result.weekly, []);
});

test('správa zdrojů kontroluje token, vstup, URL a uložení změn', async t => {
  const { call } = await fixture(t, { SOURCE_HOSTS: 'research.example.org' });
  const headers = { Authorization: `Bearer ${secret}` };
  const data = { name: 'Research feed', url: 'https://research.example.org/atom.xml', priority: 65, kind: 'news', enabled: true, official: false };
  assert.equal((await call('/api/admin/sources')).status, 401);
  assert.equal((await call('/api/admin/sources', { method: 'POST', data: { ...data, url: 'https://127.0.0.1/feed' }, headers })).status, 400);
  const created = await call('/api/admin/sources', { method: 'POST', data, headers });
  assert.equal(created.status, 201);
  const { source } = await created.json();
  assert.equal((await call(`/api/admin/sources/${source.id}`, { method: 'PUT', data: { ...data, enabled: false }, headers })).status, 200);
  const updated = await (await call('/api/admin/sources', { headers })).json();
  assert.equal(updated.sources.find(entry => entry.id === source.id).enabled, false);
});

test('sběr ukládá kandidáty a zachová poslední úspěch při výpadku RSS', async t => {
  const { env, call } = await fixture(t, { SOURCES_PER_RUN: '1' });
  const db = store(env.DB);
  for (const source of (await db.sources()).slice(1)) await db.saveSource({ ...source, enabled: false });
  const published = new Date(Date.now() - 3_600_000).toUTCString();
  const xml = `<?xml version="1.0"?><rss version="2.0"><channel><title>Test</title><item><title>Feed parser integration case</title><link>https://openai.com/news/feed-test/</link><description>Published a companion test feed item.</description><pubDate>${published}</pubDate></item></channel></rss>`;
  const success = await refresh(env, { fetcher: async () => new Response(xml, { headers: { 'Content-Type': 'application/rss+xml' } }) });
  assert.equal(success.status, 'paused');
  assert.equal(success.discovered, 1);
  assert.equal((await db.all('SELECT url FROM candidates')).length, 1);
  const response = await refresh(env, { fetcher: async () => new Response(null, { status: 404 }) });
  assert.equal(response.status, 'error');
  const digest = await (await call('/api/digest')).json();
  assert.equal(digest.mode, 'editorial');
  assert.ok(digest.updatedAt);
  assert.ok((await db.sources())[0].lastSuccessAt);
});
