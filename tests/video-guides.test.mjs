import assert from 'node:assert/strict';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { collectVideoGuides, parseVideoFeed, readVideoGuides } from '../scripts/video-guides.mjs';
import { videoSeeds } from '../src/video-seeds.mjs';

const now = new Date('2026-12-01T22:00:00Z');
const source = { id: 'openai', name: 'OpenAI', url: 'https://www.youtube.com/feeds/videos.xml?channel_id=UCXZCJLdBC09xxGZ6gcdrc6A' };
const feed = (...entries) => `<?xml version="1.0"?><feed xmlns="http://www.w3.org/2005/Atom" xmlns:yt="http://www.youtube.com/xml/schemas/2015" xmlns:media="http://search.yahoo.com/mrss/">${entries.join('')}</feed>`;

function entry(id, {
  title = 'Jak zpracovat tabulku v ChatGPT', date = '2026-11-24T10:00:00Z',
  views = 1200, shorts = false, imageHost = 'i3.ytimg.com', sourceHost = 'www.youtube.com',
} = {}) {
  const url = `https://${sourceHost}/${shorts ? 'shorts/' : 'watch?v='}${id}`;
  return `<entry><yt:videoId>${id}</yt:videoId><title>${title}</title><link rel="alternate" href="${url}"/>
    ${date ? `<published>${date}</published>` : ''}<updated>2026-11-30T06:00:00Z</updated>
    <media:group><media:thumbnail url="https://${imageHost}/vi/${id}/hqdefault.jpg"/>
      ${views === null ? '' : `<media:community><media:statistics views="${views}"/></media:community>`}
    </media:group></entry>`;
}

test('YouTube MediaRSS provides canonical tutorial videos and optional verified views', () => {
  const items = parseVideoFeed(feed(
    entry('a2345678901', { shorts: true }),
    entry('b2345678901', { views: null }),
    entry('c2345678901', { title: 'Hoří můj zájem o ChatGPT' }),
    entry('d2345678901', { imageHost: 'external.example' }),
    entry('e2345678901', { sourceHost: 'external.example' }),
    entry('f2345678901', { date: null }),
    entry('g2345678901', { date: '2026-10-15T10:00:00Z' }),
  ), source, now);
  assert.deepEqual(items.map(({ id }) => id), ['yt-a2345678901', 'yt-b2345678901']);
  assert.equal(items[0].views, 1200);
  assert.equal(items[0].viewsCheckedAt, now.toISOString());
  assert.equal(items[0].platform, 'shorts');
  assert.equal(items[0].url, 'https://www.youtube.com/shorts/a2345678901');
  assert.equal(items[0].publishedAt, '2026-11-24T10:00:00.000Z');
  assert.match(items[0].summary, /ChatGPT.*tabulkami/);
  assert.equal(items[1].views, undefined);
  assert.equal(items[1].viewsCheckedAt, undefined);
});

test('failed feeds preserve previous observations and a total outage leaves the archive unchanged', async () => {
  const older = new Date('2026-11-29T10:00:00Z');
  const previous = await collectVideoGuides({ version: 1, checkedAt: null, sources: {} }, {
    now: older, log: () => {}, fetcher: async () => new Response(feed(entry('a2345678901'))),
  });
  const partial = await collectVideoGuides(previous, {
    now, log: () => {}, fetcher: async (url) => new URL(url).searchParams.get('channel_id') === 'UCXZCJLdBC09xxGZ6gcdrc6A'
      ? new Response(feed(entry('a2345678901', { views: null }), entry('b2345678901', { views: 100 })))
      : new Response(null, { status: 503 }),
  });
  assert.equal(partial.checkedAt, now.toISOString());
  assert.deepEqual(partial.sources.claude, previous.sources.claude);
  assert.equal(partial.sources.openai.items[0].views, 1200);
  assert.equal(partial.sources.openai.items[0].viewsCheckedAt, older.toISOString());
  assert.equal(partial.sources.openai.items[1].views, 100);
  await assert.rejects(collectVideoGuides(previous, {
    now, log: () => {}, fetcher: async () => new Response(null, { status: 503 }),
  }), /Kontrola všech kanálů YouTube selhala/);
  assert.equal(previous.checkedAt, older.toISOString());
});

test('editorial videos keep authored copy and receive the latest observed view count', async (t) => {
  const directory = await mkdtemp(join(tmpdir(), 'oklikmin-videos-'));
  t.after(() => rm(directory, { recursive: true, force: true }));
  const archivePath = join(directory, 'video-guides.json');
  const editorial = videoSeeds.find((item) => item.url.startsWith('https://www.youtube.com/watch?v='));
  const upstreamId = new URL(editorial.url).searchParams.get('v');
  const archive = await collectVideoGuides({ version: 1, checkedAt: null, sources: {} }, {
    now, log: () => {}, fetcher: async () => new Response(feed(entry(upstreamId, { views: 4321 }))),
  });
  await writeFile(archivePath, JSON.stringify(archive));
  const result = await readVideoGuides({ archivePath, now });
  const matches = result.items.filter(({ url }) => url === editorial.url);
  assert.equal(matches.length, 1);
  assert.deepEqual(matches[0], { ...editorial, views: 4321, viewsCheckedAt: now.toISOString() });
});

test('public edition includes both recent low-view tutorials and popular older videos', async (t) => {
  const directory = await mkdtemp(join(tmpdir(), 'oklikmin-video-order-'));
  t.after(() => rm(directory, { recursive: true, force: true }));
  const archivePath = join(directory, 'video-guides.json');
  const id = (index) => `guide${String(index).padStart(6, '0')}`;
  const entries = Array.from({ length: 24 }, (_, index) => entry(id(index), {
    date: new Date(Date.parse('2026-11-18T00:00:00Z') + index * 6 * 3_600_000).toISOString(),
    views: 2000 - index,
  }));
  const items = [entries.slice(0, 12), entries.slice(12)].flatMap((chunk) => parseVideoFeed(feed(...chunk), source, now));
  const archive = {
    version: 1, checkedAt: now.toISOString(),
    sources: { openai: { checkedAt: now.toISOString(), items } },
  };
  await writeFile(archivePath, JSON.stringify(archive));
  const result = await readVideoGuides({ archivePath, now });
  const ids = result.items.filter((item) => item.id.startsWith('yt-guide')).map((item) => item.id);
  assert.equal(ids.length, 20);
  assert.ok(ids.includes(`yt-${id(0)}`));
  assert.ok(ids.includes(`yt-${id(23)}`));
  assert.ok(!ids.includes(`yt-${id(12)}`));
});
