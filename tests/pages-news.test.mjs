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
const openai = config.find(source => source.id === 'openai');
const codexSource = config.find(source => source.id === 'openai-codex');
const oldDate = 'Wed, 18 Mar 2026 12:00:00 GMT';
const articleLink = 'https://openai.com/index/chatgpt-excel-workbooks/';
const title = 'ChatGPT adds workflows for Excel workbooks';
const rss = (...entries) => new Response('<rss><channel>' + entries.map(
  ([title, link, date = oldDate, description = '']) => `<item><title>${title}</title><link>${link.replaceAll('&', '&amp;')}</link><pubDate>${date}</pubDate><description>${description}</description></item>`,
).join('') + '</channel></rss>');
const release = (tag_name, changes = {}) => ({
  tag_name, name: tag_name, draft: false, prerelease: false,
  body: '### Features\n\nCodex adds support for multiple Git worktrees.',
  published_at: '2026-03-17T14:00:00Z', updated_at: '2026-03-19T09:00:00Z',
  html_url: 'https://github.com/openai/codex/releases/tag/' + tag_name,
  ...changes,
});
const fetchFixture = (url) => new URL(url).hostname === 'api.github.com'
  ? Response.json([release('v2.0.0'), release('v2.1.0-alpha.1', { prerelease: true })])
  : rss([title, articleLink + '?utm_source=test'], [title, 'https://www.openai.com/index/chatgpt-for-excel']);
const run = (previous, fetcher, runAt = now, options = {}) => collectNews(previous, {
  fetcher, config, now: runAt, log: () => {}, ...options,
});

test('collects official links once and uses the actual GitHub release publication date', async () => {
  const archive = await run(empty, fetchFixture);
  assert.equal(archive.items.length, 2);
  const [article, codex] = archive.items;
  assert.equal(article.sources.length, 2);
  assert.equal(article.title, 'Pracovní postupy pro excelové sešity');
  assert.ok(article.importance.includes('tabulkami'));
  assert.match(article.application, /kopii sešitu/u);
  assert.deepEqual(codex.platforms, ['chatgpt']);
  assert.equal(codex.toolLabel, 'Codex');
  assert.equal(codex.status, 'released');
  assert.equal(codex.publishedAt, '2026-03-17T14:00:00.000Z');
  assert.equal(codex.sources[0].url, 'https://github.com/openai/codex/releases/tag/v2.0.0');
  const repeated = await run(archive, fetchFixture, new Date('2026-03-20T10:00:00Z'));
  assert.deepEqual(repeated.items, archive.items);
  assert.equal(repeated.lastPublishedAt, archive.lastPublishedAt);
  assert.ok(repeated.lastCheckedAt > archive.lastCheckedAt);
});

test('a successful source check can leave the edition unchanged when stories lack practical news', async () => {
  const before = await run(empty, fetchFixture);
  const checkedAt = new Date('2026-03-20T10:00:00Z');
  const decisions = [];
  const after = await run(before, url => new URL(url).hostname === 'api.github.com'
    ? Response.json([release('v2.0.2', { body: 'Documentation formatting and internal maintenance.' })])
    : rss(
      ['Customer story: ChatGPT adds workflows for Excel workbooks', 'https://openai.com/index/customer-story'],
      ['How a company uses ChatGPT to edit Excel workbooks', 'https://openai.com/index/customer-example'],
      ['OpenAI introduces a faster model', 'https://openai.com/index/faster-model'],
    ), checkedAt, { report: entry => decisions.push(entry) });
  assert.deepEqual(after.items, before.items);
  assert.equal(after.lastPublishedAt, before.lastPublishedAt);
  assert.equal(after.lastCheckedAt, checkedAt.toISOString());
  assert.ok(after.sources.every(source => source.ok && source.lastSuccessAt === checkedAt.toISOString()));
  assert.equal(decisions.length, 4);
  assert.ok(decisions.every(decision => decision.reason && !decision.workflow));
});

test('distinct release tags keep distinct IDs even when publication titles match', async () => {
  const name = 'Codex adds support for Git worktrees and parallel workflow previews';
  const response = () => Response.json([
    release('v2.0.0', { name }),
    release('v2.0.1', { name, published_at: '2026-03-18T14:00:00Z' }),
    release('v2.0.2-beta.1', { name }),
  ]);
  const archive = await run(empty, response, now, { config: [codexSource] });
  assert.equal(archive.items.length, 2);
  assert.notEqual(archive.items[0].id, archive.items[1].id);
  assert.deepEqual(archive.items.map(item => item.sources[0].url), [
    'https://github.com/openai/codex/releases/tag/v2.0.1',
    'https://github.com/openai/codex/releases/tag/v2.0.0',
  ]);
  const repeated = await run(archive, response, now, { config: [codexSource] });
  assert.deepEqual(repeated.items, archive.items);
});

test('same canonical article across platforms keeps its archive ID and both platform labels', async () => {
  const previous = await run(empty, () => rss([title, articleLink]), now, { config: [openai] });
  const source = { ...openai, id: 'tool-coverage', name: 'Official tool coverage', platform: 'other' };
  const after = await run(previous, () => rss([title, 'https://www.openai.com/index/chatgpt-excel-workbooks?utm_source=feed']),
    now, { config: [openai, source] });
  assert.equal(after.items.length, 1);
  assert.equal(after.items[0].id, previous.items[0].id);
  assert.deepEqual(after.items[0].platforms, ['chatgpt', 'other']);
  assert.equal(after.items[0].sources.length, 1);
});

test('collects a documented tool update only when its official permalink responds', async () => {
  const source = newsSources.find(entry => entry.id === 'openai-release-notes');
  const verified = 'https://openai.com/products/release-notes/chatgpt-memory';
  const unavailable = 'https://openai.com/products/release-notes/codex-voice';
  const requests = [];
  const archive = await run(empty, (url, options) => {
    requests.push(url);
    if (url === source.url) {
      return rss(
        ['ChatGPT memory for shared workspaces', verified, oldDate, 'ChatGPT memory is now available in shared workspaces.'],
        ['Codex voice on mobile', unavailable, oldDate, 'Codex voice is now available on mobile.'],
      );
    }
    if (url === verified) return new Response(null, { status: options.method === 'HEAD' ? 405 : 206 });
    if (url === unavailable) return Response.redirect('https://unlisted-site.com/not-a-publisher');
    throw new Error('Unexpected request: ' + url);
  }, now, { config: [source], verifyLinks: true });
  assert.equal(archive.items.length, 1);
  assert.equal(archive.items[0].sources[0].url, verified);
  assert.equal(archive.items[0].status, 'released');
  assert.ok(!requests.some(url => url.includes('unlisted-site.com')));
});

test('an accepted development keeps official beta and regional limits with the original publication time', async () => {
  const archive = await run(empty, () => rss(
    ['ChatGPT adds ability to edit Excel workbooks', articleLink, oldDate, 'This feature is in public beta and available only in the United States.'],
    ['ChatGPT now lets users edit Google Sheets', 'https://openai.com/index/future-sheets', 'Fri, 20 Mar 2026 10:00:00 GMT'],
    ['ChatGPT now lets users edit Excel workbooks', 'https://openai.com/index/old-excel', 'Sun, 1 Mar 2026 10:00:00 GMT'],
  ), now, { config: [openai] });
  assert.equal(archive.items.length, 1);
  const [article] = archive.items;
  assert.equal(article.status, 'experimental');
  assert.match(article.availability, /pouze v USA/u);
  assert.equal(article.publishedAt, '2026-03-18T12:00:00.000Z');
  assert.equal(archive.lastPublishedAt, article.publishedAt);
  assert.equal(archive.lastCheckedAt, now.toISOString());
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
  const generatedTitle = codex.title;
  const legacy = {
    ...codex, id: 'legacy-codex', title: 'v1.9.9', summary: null, publishedAt: '2026-03-19T13:00:00.000Z',
    sources: [{ ...codex.sources[0], url: 'https://github.com/openai/codex/releases/tag/v1.9.9' }],
  };
  const withLegacy = { ...archive, items: [legacy, ...archive.items], lastPublishedAt: legacy.publishedAt };
  const editor = {
    articles: [{ ...article, id: 'editorial-excel', title: 'Pracovní postupy pro Excel', origin: 'editorial' }],
    overrides: { [codex.id]: { title: 'Nové vydání Codexu', summary: 'Poznámky k vydání jsou na GitHubu.' } },
  };
  const directory = await mkdtemp(join(tmpdir(), 'oklikmin-news-'));
  const archiveFile = join(directory, 'news.json');
  const editorialFile = join(directory, 'editorial.json');
  try {
    await Promise.all([writeFile(archiveFile, JSON.stringify(withLegacy)), writeFile(editorialFile, JSON.stringify(editor))]);
    const result = await readPublicNews({ archiveFile, editorialFile, now });
    assert.deepEqual(result.items.map(item => item.title), ['v1.9.9', 'Pracovní postupy pro Excel', 'Nové vydání Codexu']);
    assert.equal(result.items[0].archiveOnly, true);
    assert.deepEqual(result.articleAliases, { [article.id]: 'editorial-excel' });
    assert.equal(result.updatedAt, now.toISOString());
    assert.equal(result.lastPublishedAt, article.publishedAt);
    assert.equal(archive.items[1].title, generatedTitle);
    assert.notEqual(generatedTitle, 'Nové vydání Codexu');
  } finally {
    await Promise.all([rm(archiveFile, { force: true }), rm(editorialFile, { force: true })]);
    await rmdir(directory);
  }
});
