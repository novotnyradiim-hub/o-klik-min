import assert from 'node:assert/strict';
import test from 'node:test';
import { localDatabase } from '../src/local.mjs';
import { readTips, refreshTips } from '../src/tips.mjs';

const clock = Date.now() - 10_000;
const feedUrl = 'https://author.test-fixtures.cz/feed/';
const otherFeed = 'https://other.test-fixtures.cz/feed/';
const firstPost = 'https://author.test-fixtures.cz/claude-matrix/';
const otherPost = 'https://other.test-fixtures.cz/summarize-documents/';
const manual = 'https://www.instagram.com/reel/CSE8N4SaWxg/';
const creators = [
  { id: 'one', name: 'Testovací autor', url: 'https://author.test-fixtures.cz/', platform: 'blog', language: 'EN' },
  { id: 'two', name: 'Druhý testovací autor', url: 'https://other.test-fixtures.cz/', platform: 'blog', language: 'EN' },
];
const feeds = [
  { id: 'f1', creatorId: 'one', url: feedUrl, priority: 83 },
  { id: 'f2', creatorId: 'two', url: otherFeed, priority: 78 },
];
const evidence = [
  'I use Claude to compare two meeting transcripts side by side.',
  'The output is a comparison matrix with a source extract in each row.',
];
function rss(url, title, description = [...evidence, 'The tutorial shows how to verify every mismatch against the original transcript before writing the follow-up email.'].join(' ')) {
  const date = new Date(clock - 86_400_000).toUTCString();
  return new Response(`<rss version="2.0"><channel><title>Testovací feed</title><item><title>${title}</title><link>${url}</link><pubDate>${date}</pubDate>
    <description>Preview excerpt only</description><content:encoded><![CDATA[<p>${description}</p>]]></content:encoded></item></channel></rss>`);
}

function edited(fields = {}) {
  return { response: {
    publish: true, title: 'Nechte Claude porovnat zápisy z porad',
    summary: ['Autor porovnává dva zápisy pomocí Claude.', 'Výstupem je tabulka s odkazy na odpovídající pasáže.'],
    benefit: 'Odlišnosti lze rychleji dohledat v původních zápisech.',
    topic: 'Práce s dokumenty', topicKey: 'claude-compare-meeting-transcripts', tools: ['Claude'],
    evidence, practical: 85, novelty: 64, ...fields,
  } };
}

test('při vypnutém editoru uloží pouze skutečný sběr s rozlišením od publikace', async t => {
  const env = { DB: await localDatabase() };
  t.after(() => env.DB.close());
  const registry = { creators, feeds, links: [{ url: manual }] };
  await env.DB.prepare("INSERT INTO tip_candidates (source_key,data,submitted_at,source_at) VALUES ('old-test','{}',0,0)").bind().run();
  const attempted = [];
  const success = await refreshTips(env, { at: clock, registry, fetcher: async url => {
    attempted.push(url);
    return rss(firstPost, 'How to use Claude to compare documents');
  } });
  assert.equal(success.status, 'paused');
  assert.equal(success.discovered, 1);
  assert.deepEqual(attempted, [feedUrl]);
  const result = await readTips(env, { registry });
  assert.equal(result.updatedAt, null);
  assert.equal(result.lastCollectedAt, new Date(clock).toISOString());
  assert.equal(result.sources.automatic[0].ok, true);
  assert.equal(result.sources.automatic[1].ok, null);
  assert.deepEqual(result.sources.manual, [{ url: manual, state: 'waiting' }]);
  assert.equal(await env.DB.prepare("SELECT source_key FROM tip_candidates WHERE source_key='old-test'").bind().first(), null);
  const failed = await refreshTips(env, { at: clock + 1, registry, fetcher: async () => new Response(null, { status: 404 }) });
  assert.equal(failed.sourcesFailed, 1);
  assert.equal((await readTips(env, { registry })).lastCollectedAt, result.lastCollectedAt);
});

test('prokazatelný tip přidá jednou a odmítne totéž téma na jiné adrese', async t => {
  const env = { DB: await localDatabase(), AI: { async run() { return edited(); } } };
  t.after(() => env.DB.close());
  const registry = { creators, feeds, links: [{ url: firstPost + '?utm_source=social' }] };
  const fetcher = async url => url === feedUrl ? rss(firstPost, 'How to compare documents with Claude') : rss(otherPost, 'Claude matrix comparison');
  const first = await refreshTips(env, { at: clock, registry, fetcher });
  const second = await refreshTips(env, { at: clock + 1, registry, fetcher });
  const third = await refreshTips(env, { at: clock + 2, registry, fetcher });
  assert.equal(first.published, 1);
  assert.equal(second.published, 0);
  assert.equal(third.published, 0);
  const { items, sources, updatedAt } = await readTips(env, { registry });
  const added = items.filter(tip => tip.topicKey === 'claude-compare-meeting-transcripts');
  assert.equal(added.length, 1);
  assert.equal(added[0].source.url, firstPost);
  assert.equal(added[0].source.author, creators[0].name);
  assert.equal(added[0].verification, 'creator');
  assert.equal(added[0].steps, undefined);
  assert.equal(added[0].prompt, undefined);
  assert.equal(updatedAt, new Date(clock).toISOString());
  assert.equal(sources.manual[0].state, 'published');
});

test('nevydá smyšlený důkaz, nedoložený tarif ani samotný titulek', async t => {
  const env = { DB: await localDatabase(), AI: { async run() { return edited({
    benefit: 'Funguje zdarma na každém tarifu Claude.',
  }); } } };
  t.after(() => env.DB.close());
  const registry = { creators, feeds, links: [] };
  const result = await refreshTips(env, { at: clock, registry, fetcher: async () => rss(firstPost, 'Claude comparison tutorial') });
  assert.equal(result.status, 'partial');
  assert.equal(result.published, 0);
  env.AI.run = async () => edited({ evidence: ['This is made up and not a quote.', evidence[0]] });
  const bogus = await refreshTips(env, { at: clock + 1, registry, fetcher: async () => rss(otherPost, 'Claude matrix comparison') });
  assert.equal(bogus.status, 'partial');
  assert.equal(bogus.published, 0);
  const thin = await refreshTips(env, { at: clock + 2, registry, fetcher: async () => rss(firstPost, 'Claude only has a title', '') });
  assert.equal(thin.discovered, 0);
  assert.equal((await readTips(env, { registry })).updatedAt, null);
});

test('ověří přesměrování feedu proti přesnému hostiteli, nikdy neotevírá ruční odkazy', async t => {
  const env = { DB: await localDatabase() };
  t.after(() => env.DB.close());
  const registry = { creators, feeds, links: [{ url: 'https://openai.com/feed/' }] };
  const visited = [];
  const outcome = await refreshTips(env, { at: clock, registry, fetcher: async url => {
    visited.push(url);
    return new Response(null, { status: 302, headers: { location: 'https://openai.com/feed/' } });
  } });
  assert.equal(outcome.status, 'error');
  assert.deepEqual(visited, [feedUrl]);
  assert.equal((await readTips(env, { registry })).sources.manual[0].state, 'waiting');
});
