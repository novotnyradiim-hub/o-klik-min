import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { match } from '../public/search-text.js';
import { articlePlatforms, firstSentence } from '../public/magazine.js';
import { daysFrom, newsPeriod, pragueDay } from '../public/news-dates.js';
import { seedTips } from '../src/tip-seeds.mjs';
import { isoDate, storyUrl } from './public-news.mjs';

const configFile = new URL('../data/weekly-editorial.json', import.meta.url);
const historyFile = new URL('../data/weekly-history.json', import.meta.url);

const dateOnly = value => isoDate(value) && value.length === 10;
const monday = value => dateOnly(value) && new Date(value).getUTCDay() === 1;
const copy = value => typeof value === 'string' && value.trim();
const storyWhy = item => firstSentence(item.importance || item.application || item.summary);
const tipWhy = item => firstSentence(item.benefit || item.summary);
const basis = item => (item.dimensions.practical * 2 + item.dimensions.work + item.dimensions.time) / 4;
const preferred = item => articlePlatforms(item).some(platform => ['chatgpt', 'claude'].includes(platform));
const configHash = value => createHash('sha256').update(JSON.stringify(value)).digest('hex');
const textKey = value => match(value).replace(/[^\p{L}\p{N}]+/gu, ' ').trim();

function assert(condition, location) {
  if (!condition) throw new Error(`Neplatné týdenní vydání: ${location}.`);
}

function newsKeys(item) {
  const titleKeys = [item.title, ...(item.fingerprints || [])].map(textKey).filter(Boolean).map(value => `title:${value}`);
  const source = storyUrl(item.sources?.[0]?.url);
  const feature = item.feature?.service && item.feature?.name && textKey(`${item.feature.service} ${item.feature.name}`);
  return [
    ...titleKeys, ...(source ? [`source:${source}`] : []), ...(feature ? [`feature:${feature}`] : []),
    ...(item.editionKey ? [`editorial:${item.editionKey}`] : []),
  ];
}

function distinctStories(items) {
  const seen = new Set();
  return items.filter(item => {
    const keys = newsKeys(item);
    const duplicate = keys.some(key => seen.has(key));
    keys.forEach(key => seen.add(key));
    return !duplicate;
  });
}

function eligible(item) {
  return !item.archiveOnly && !['leak', 'rumor', 'speculation'].includes(item.status) && storyWhy(item)
    && (item.sourceType === 'official' || item.sources.some(source => source.official));
}

function visibleBy(publishedAt, asOf) {
  return publishedAt.includes('T') && asOf.includes('T')
    ? Date.parse(publishedAt) <= Date.parse(asOf)
    : pragueDay(publishedAt) <= pragueDay(asOf);
}

function automaticRank(item, to) {
  const ageDays = (Date.parse(to) - Date.parse(pragueDay(item.publishedAt))) / 86_400_000;
  return basis(item) * .8 + item.trust * .2 + (preferred(item) ? 3 : 0) - ageDays * .6;
}

function entry(item, why) {
  return { id: item.id, title: item.title, why };
}

function issue(digest, tips, from, publishedAt, asOf, selected = {}) {
  const to = daysFrom(from, 6);
  const datedStories = digest.items.filter(item => eligible(item) && visibleBy(item.publishedAt, asOf)
    && pragueDay(item.publishedAt) >= from && pragueDay(item.publishedAt) <= to);
  let news;
  if (selected.news != null) {
    assert(Array.isArray(selected.news) && selected.news.length <= 3, from + ' počet zpráv');
    const chosen = selected.news.map(selection => {
      const id = digest.articleAliases?.[selection?.id] || selection?.id;
      const item = datedStories.find(article => article.id === id);
      assert(item && copy(selection.why ?? storyWhy(item)), from + ' zpráva ' + id);
      return { item, why: selection.why ?? storyWhy(item) };
    });
    assert(distinctStories(chosen.map(({ item }) => item)).length === chosen.length, from + ' duplicitní zpráva');
    news = chosen.map(({ item, why }) => entry(item, firstSentence(why)));
  } else {
    news = distinctStories(datedStories.filter(item => basis(item) >= 55)
      .sort((a, b) => automaticRank(b, to) - automaticRank(a, to) || a.id.localeCompare(b.id)))
      .slice(0, 3).map(item => entry(item, storyWhy(item)));
  }

  const verifiedTips = tips.filter(item => item.source?.author && item.source.url?.startsWith('https://')
    && ['creator', 'docs', 'tested'].includes(item.verification) && tipWhy(item)
    && (!item.source.publishedAt || visibleBy(item.source.publishedAt, asOf)));
  let tip = null;
  if (selected.tip) {
    const item = verifiedTips.find(candidate => candidate.id === selected.tip.id);
    assert(item && copy(selected.tip.why ?? tipWhy(item)), from + ' tip ' + selected.tip.id);
    tip = entry(item, firstSentence(selected.tip.why ?? tipWhy(item)));
  } else if (!Object.hasOwn(selected, 'tip')) {
    const item = verifiedTips.filter(candidate => pragueDay(candidate.source.publishedAt) >= from && pragueDay(candidate.source.publishedAt) <= to)
      .sort((a, b) => Number(b.tools?.some(tool => /chatgpt|claude/i.test(tool))) - Number(a.tools?.some(tool => /chatgpt|claude/i.test(tool)))
        || Date.parse(b.source.publishedAt) - Date.parse(a.source.publishedAt))[0];
    if (item) tip = entry(item, tipWhy(item));
  }

  if (!news.length && !tip) return null;
  return { from, to, publishedAt, intro: selected.intro || '', news, tip };
}

function validateHistory(history) {
  assert(history?.version === 1 && Array.isArray(history.items), 'archiv');
  const ids = new Set();
  const validEntry = item => copy(item?.id) && copy(item.title) && copy(item.why);
  for (const item of history.items) {
    assert(monday(item?.from) && item.to === daysFrom(item.from, 6) && dateOnly(item.publishedAt)
      && item.publishedAt >= item.from && !ids.has(item.from) && typeof item.intro === 'string', 'datum v archivu');
    assert(Array.isArray(item.news) && item.news.length <= 3 && item.news.every(validEntry)
      && new Set(item.news.map(article => article.id)).size === item.news.length
      && (item.tip === null || validEntry(item.tip)) && (item.news.length || item.tip), item.from + ' položky archivu');
    ids.add(item.from);
  }
  return history.items;
}

export function buildWeeklyEditions(digest, editorial, history, { now = new Date(), tips = seedTips } = {}) {
  const items = new Map(validateHistory(history).map(item => [item.from, item]));
  assert(editorial?.editions && typeof editorial.editions === 'object' && !Array.isArray(editorial.editions), 'redakční konfigurace');
  const today = pragueDay(now);

  for (const [from, selected] of Object.entries(editorial.editions)) {
    assert(monday(from) && selected && typeof selected === 'object', from);
    const previous = items.get(from);
    const revision = configHash(selected);
    if (previous?.editorialRevision === revision) continue;
    const publishedAt = selected.publishedAt || previous?.publishedAt || today;
    assert(dateOnly(publishedAt) && publishedAt >= from && (!previous || previous.publishedAt === publishedAt)
      && (selected.intro == null || typeof selected.intro === 'string'), from + ' publikace');
    if (publishedAt > today) continue;
    const cutoff = publishedAt === today ? now.toISOString() : publishedAt;
    const result = issue(digest, tips, from, publishedAt, cutoff, selected);
    if (result) items.set(from, { ...result, editorialRevision: revision });
  }

  const checkedAt = digest.updatedAt;
  if (isoDate(checkedAt) && Date.parse(checkedAt) <= Number(now)) {
    const asOf = new Date(checkedAt);
    const from = daysFrom(newsPeriod('week', asOf).from, -7);
    if (!items.has(from) && !Object.hasOwn(editorial.editions, from)) {
      const result = issue(digest, tips, from, pragueDay(asOf), checkedAt);
      if (result) items.set(from, result);
    }
  }

  return { version: 1, items: [...items.values()].sort((a, b) => b.from.localeCompare(a.from)) };
}

export async function readWeeklyEditions(digest) {
  const read = async file => JSON.parse(await readFile(file, 'utf8'));
  const [editorial, history] = await Promise.all([read(configFile), read(historyFile).catch(error => {
    if (error.code !== 'ENOENT') throw error;
    return { version: 1, items: [] };
  })]);
  return buildWeeklyEditions(digest, editorial, history);
}
