import assert from 'node:assert/strict';
import test from 'node:test';
import { buildWeeklyEditions } from '../scripts/weekly-editions.mjs';

const emptyHistory = { version: 1, items: [] };
const automatic = { editions: {} };
const pragueMonday = new Date('2026-03-29T22:30:00Z');
const checkedAt = '2026-03-29T22:15:00Z';
const story = (id, fields = {}) => ({
  id, title: `Titulek ${id}`, publishedAt: '2026-03-29T21:59:00Z',
  importance: 'Zrychlí běžnou práci. Druhá věta do vydání nepatří.',
  status: 'released', sourceType: 'official', trust: 90,
  sources: [{ url: `https://news.example/${id}`, official: true }],
  platforms: ['other'],
  dimensions: { practical: 85, time: 85, work: 85 },
  ...fields,
});

test('uzavřený český týden nabídne kratší vydání a sloučí zprávy o stejné změně', () => {
  const digest = { updatedAt: checkedAt, items: [
    story('original', { editionKey: 'same-change' }),
    story('preferred', { editionKey: 'same-change', platforms: ['claude'] }),
    story('different-week', { publishedAt: '2026-03-29T22:00:00Z' }),
    story('rumor', { status: 'rumor' }),
  ] };
  const result = buildWeeklyEditions(digest, automatic, emptyHistory, { now: pragueMonday, tips: [] });
  assert.equal(result.items.length, 1);
  const [edition] = result.items;
  assert.equal(edition.from, '2026-03-23');
  assert.equal(edition.to, '2026-03-29');
  assert.equal(edition.publishedAt, '2026-03-30');
  assert.deepEqual(edition.news, [{
    id: 'preferred', title: 'Titulek preferred', why: 'Zrychlí běžnou práci.',
  }]);
  assert.equal(edition.tip, null);

  const later = { updatedAt: '2026-04-06T08:00:00Z', items: [] };
  const next = buildWeeklyEditions(later, automatic, result, { now: new Date('2026-04-06T10:00:00Z'), tips: [] });
  assert.deepEqual(next, result);
});

test('ruční výběr použije alias článku a zachová vydání po výpadku podkladů', () => {
  const editorial = { editions: { '2026-03-23': {
    publishedAt: '2026-03-30', intro: 'Zpráva pro praxi.',
    news: [{ id: 'legacy-id', why: 'Ušetří ruční přepis.' }], tip: null,
  } } };
  const digest = { items: [story('actual-id')], articleAliases: { 'legacy-id': 'actual-id' } };
  const opts = { now: pragueMonday, tips: [] };
  const result = buildWeeklyEditions(digest, editorial, emptyHistory, opts);
  assert.equal(result.items[0].news[0].id, 'actual-id');
  assert.equal(result.items[0].intro, 'Zpráva pro praxi.');
  assert.deepEqual(buildWeeklyEditions({ items: [] }, editorial, result, opts), result);

  const duplicate = structuredClone(editorial);
  duplicate.editions['2026-03-23'].news.push({ id: 'actual-id' });
  assert.throws(() => buildWeeklyEditions(digest, duplicate, result, opts), /duplicitní zpráva/);
});
