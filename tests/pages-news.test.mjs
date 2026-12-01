import assert from 'node:assert/strict';
import { mkdtemp, rm, rmdir, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { newsSources } from '../scripts/news-sources.mjs';
import { checkArchive, readPublicNews } from '../scripts/public-news.mjs';
import { collectNews } from '../scripts/update-news.mjs';

const empty = { version: 1, items: [], lastCheckedAt: null, lastPublishedAt: null, sources: [] };
const now = new Date('2026-03-19T10:00:00Z');
const config = newsSources.filter(source => ['openai', 'openai-codex'].includes(source.id));
const oldDate = 'Wed, 18 Mar 2026 12:00:00 GMT';
const articleLink = 'https://openai.com/index/chatgpt-excel-workbooks/';
const title = 'ChatGPT adds workflows for Excel workbooks';
const rss = (...entries) => new Response('<rss><channel>' + entries.map(
  ([title, link, date = oldDate]) => `<item><title>${title}</title><link>${link.replaceAll('&', '&amp;')}</link><pubDate>${date}</pubDate></item>`,
).join('') + '</channel></rss>');
const release = (tag_name, prerelease = false) => ({
  tag_name, name: tag_name, draft: false, prerelease,
  published_at: '2026-03-17T14:00:00Z', updated_at: '2026-03-19T09:00:00Z',
  html_url: 'https://github.com/openai/codex/releases/tag/' + tag_name,
});
const fetchFixture = (url) => new URL(url).hostname === 'api.github.com'
  ? Response.json([release('v2.0.0'), release('v2.1.0-alpha.1', true)])
  : rss([title, articleLink + '?utm_source=test'], [title, 'https://www.openai.com/index/chatgpt-for-excel']);
const run = (previous, fetcher, runAt = now) => collectNews(previous, { fetcher, config, now: runAt, log: () => {} });

test('collects official links once and uses the actual GitHub release publication date', async () => {
  const archive = await run(empty, fetchFixture);
  assert.equal(archive.items.length, 2);
  const [article, codex] = archive.items;
  assert.equal(article.sources.length, 2);
  assert.ok(article.importance.includes('tabulkami'));
  assert.match(article.application, /kopii sešitu/u);
  assert.deepEqual(codex.platforms, ['chatgpt']);
  assert.equal(codex.toolLabel, 'Codex');
  assert.equal(codex.publishedAt, '2026-03-17T14:00:00.000Z');
  assert.equal(codex.sources[0].url, 'https://github.com/openai/codex/releases/tag/v2.0.0');
  const repeated = await run(archive, fetchFixture, new Date('2026-03-20T10:00:00Z'));
  assert.deepEqual(repeated.items, archive.items);
  assert.equal(repeated.lastPublishedAt, archive.lastPublishedAt);
  assert.ok(repeated.lastCheckedAt > archive.lastCheckedAt);
});

test('preserves the archive and each source timestamp through partial and total outages', async () => {
  const before = await run(empty, fetchFixture);
  const checkAt = new Date('2026-03-20T10:00:00Z');
  const after = await run(before, url => new URL(url).hostname === 'api.github.com'
    ? new Response('unavailable', { status: 404 })
    : rss([title, articleLink + '?gclid=test']), checkAt);
  assert.deepEqual(after.items, before.items);
  assert.equal(after.sources.find(source => source.id === 'openai-codex').lastSuccessAt, now.toISOString());
  assert.equal(after.sources.find(source => source.id === 'openai').lastSuccessAt, checkAt.toISOString());
  await assert.rejects(run(after, () => new Response('unavailable', { status: 404 }), checkAt), /Kontrola všech zdrojů selhala/u);
  assert.throws(() => checkArchive({ ...after, lastPublishedAt: '2026-02-31' }), /lastPublishedAt/u);
});

test('keeps verified Czech articles and editorial overrides separate from automation', async () => {
  const archive = await run(empty, fetchFixture);
  const [article, codex] = archive.items;
  const editor = {
    articles: [{ ...article, id: 'editorial-excel', title: 'Pracovní postupy pro Excel', origin: 'editorial' }],
    overrides: { [codex.id]: { title: 'Nové vydání Codexu', summary: 'Poznámky k vydání jsou na GitHubu.' } },
  };
  const directory = await mkdtemp(join(tmpdir(), 'oklikmin-news-'));
  const archiveFile = join(directory, 'news.json');
  const editorialFile = join(directory, 'editorial.json');
  try {
    await Promise.all([writeFile(archiveFile, JSON.stringify(archive)), writeFile(editorialFile, JSON.stringify(editor))]);
    const result = await readPublicNews({ archiveFile, editorialFile, now });
    assert.deepEqual(result.items.map(item => item.title), ['Pracovní postupy pro Excel', 'Nové vydání Codexu']);
    assert.deepEqual(result.articleAliases, { [article.id]: 'editorial-excel' });
    assert.equal(result.updatedAt, now.toISOString());
    assert.equal(result.lastPublishedAt, article.publishedAt);
    assert.equal(archive.items[1].title, 'v2.0.0');
  } finally {
    await Promise.all([rm(archiveFile, { force: true }), rm(editorialFile, { force: true })]);
    await rmdir(directory);
  }
});
