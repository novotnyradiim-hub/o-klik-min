import { readFile } from 'node:fs/promises';
import { canonicalArticleUrl, STATUSES, withFreshness } from '../src/pipeline.mjs';
import { workTips } from '../public/content.js';
import { seedTips } from '../src/tip-seeds.mjs';
import { newsSources } from './news-sources.mjs';

export const archivePath = new URL('../data/news.json', import.meta.url);
const editorialPath = new URL('../data/editorial.json', import.meta.url);

const platforms = new Set(['chatgpt', 'claude', 'other']);
const kinds = new Set(['news', 'feature', 'tool', 'video']);
const editorialTextFields = [
  'title', 'summary', 'detail', 'novelty', 'importance', 'application',
  'scoreReason', 'availability', 'pricing', 'region', 'tariff', 'toolLabel',
];
const editorialFields = new Set([...editorialTextFields, 'hidden', 'platforms', 'status', 'eventDate', 'score', 'dimensions', 'feature', 'tryIt', 'availabilityInfo', 'editionKey']);

const object = value => Boolean(value && typeof value === 'object' && !Array.isArray(value));
const text = (value, limit = 2000) => typeof value === 'string' && value.trim().length > 0 && value.length <= limit;
const score = value => Number.isInteger(value) && value >= 0 && value <= 100;
const id = value => typeof value === 'string' && /^[a-z0-9][a-z0-9-]{0,99}$/u.test(value);
const sorted = (left, right) => Date.parse(right.publishedAt) - Date.parse(left.publishedAt) || left.id.localeCompare(right.id, 'en');
const relatedIds = {
  work: new Set(workTips.map(item => item.id)),
  tip: new Set(seedTips.map(item => item.id)),
};
const https = value => Boolean(canonicalArticleUrl(value)?.startsWith('https://'));
const exerciseLink = value => object(value) && text(value.label, 150) && https(value.url);
const validPlatforms = value => Array.isArray(value) && value.length > 0 && new Set(value).size === value.length && value.every(platform => platforms.has(platform));

export function isoDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d\d-\d\d(?:T\d\d:\d\d:\d\d(?:\.\d{3})?Z)?$/u.test(value)) return false;
  const timestamp = Date.parse(value);
  if (!Number.isFinite(timestamp)) return false;
  const exact = new Date(timestamp).toISOString();
  return value === exact || value === exact.slice(0, 10) || value === exact.replace('.000Z', 'Z');
}

function assert(condition, location) {
  if (!condition) throw new Error(`Neplatná data novinek: ${location}.`);
}

function checkItem(item, location) {
  assert(object(item) && id(item.id) && text(item.title, 240), location + '.id/title');
  assert(isoDate(item.publishedAt), location + '.publishedAt');
  assert(validPlatforms(item.platforms), location + '.platforms');
  assert(kinds.has(item.kind) && STATUSES.includes(item.status), location + '.kind/status');
  assert(score(item.score) && score(item.trust), location + '.score/trust');
  assert(Array.isArray(item.categories) && item.categories.every(value => text(value, 150)), location + '.categories');
  assert(object(item.dimensions) && ['work', 'time', 'practical', 'innovation', 'freshness'].every(key => score(item.dimensions[key])), location + '.dimensions');
  assert(Array.isArray(item.sources) && item.sources.length > 0 && item.sources.every(source => (
    object(source) && text(source.name, 150) && canonicalArticleUrl(source.url) && typeof source.official === 'boolean'
  )), location + '.sources');
  assert(['official', 'community'].includes(item.sourceType) && (item.sourceType !== 'official' || item.sources.some(source => source.official)), location + '.sourceType');
  for (const field of editorialTextFields) {
    assert(item[field] == null || text(item[field], 2000), location + '.' + field);
  }
  assert(item.eventDate == null || isoDate(item.eventDate), location + '.eventDate');
  assert(item.verification == null || text(item.verification, 400), location + '.verification');
  assert(item.feature == null || (object(item.feature) && ['service', 'name', 'howTo'].every(key => item.feature[key] == null || text(item.feature[key], 2000))), location + '.feature');
  const availability = item.availabilityInfo;
  if (availability != null) {
    assert(object(availability) && text(availability.summary, 500) && https(availability.sourceUrl), location + '.availabilityInfo');
    assert(availability.label == null || text(availability.label, 32) && !availability.uncertain, location + '.availabilityInfo.label');
    assert(availability.uncertain == null || typeof availability.uncertain === 'boolean', location + '.availabilityInfo.uncertain');
    assert(['announcedAt', 'releasedAt', 'rolloutAt'].every(key => availability[key] == null || isoDate(availability[key])), location + '.availabilityInfo dates');
  }
  const exercise = item.tryIt;
  if (exercise != null) {
    assert(object(exercise) && Number.isInteger(exercise.minutes) && exercise.minutes > 0 && exercise.minutes <= 30, location + '.tryIt.minutes');
    assert(['task', 'needs', 'check'].every(key => text(exercise[key], 500)), location + '.tryIt text');
    assert(Array.isArray(exercise.steps) && exercise.steps.length > 0 && exercise.steps.length <= 3 && exercise.steps.every(step => text(step, 350)), location + '.tryIt.steps');
    assert(exerciseLink(exercise.source) && (exercise.input == null || exerciseLink(exercise.input)), location + '.tryIt links');
    assert(exercise.prompt == null || text(exercise.prompt), location + '.tryIt.prompt');
    const related = exercise.related;
    assert(related == null || object(related) && Object.hasOwn(relatedIds, related.type) && relatedIds[related.type].has(related.id), location + '.tryIt.related');
  }
  assert(item.editionKey == null || id(item.editionKey), location + '.editionKey');
  assert(item.fingerprints == null || (Array.isArray(item.fingerprints) && item.fingerprints.length <= 8 && item.fingerprints.every(value => text(value, 240))), location + '.fingerprints');
}

function checkItems(items, location, editorial) {
  assert(Array.isArray(items), location);
  const ids = new Set();
  const urls = new Set();
  for (const [index, item] of items.entries()) {
    checkItem(item, location + '[' + index + ']');
    assert(!ids.has(item.id), location + ' duplicitní identifikátor ' + item.id);
    ids.add(item.id);
    const url = storyUrl(item.sources[0].url);
    assert(!urls.has(url), location + ' duplicitní původní odkaz ' + item.id);
    urls.add(url);
    assert(item.origin === (editorial ? 'editorial' : item.sourceType), location + '.origin ' + item.id);
  }
}

export function checkArchive(archive) {
  assert(object(archive) && archive.version === 1, 'news.json verze');
  assert(archive.lastCheckedAt === null || isoDate(archive.lastCheckedAt) && archive.lastCheckedAt.includes('T'), 'news.json.lastCheckedAt');
  assert(archive.lastPublishedAt === null || isoDate(archive.lastPublishedAt), 'news.json.lastPublishedAt');
  checkItems(archive.items, 'news.json.items', false);
  assert(archive.lastPublishedAt === (archive.items.toSorted(sorted)[0]?.publishedAt ?? null), 'news.json.lastPublishedAt neodpovídá položkám');
  assert(Array.isArray(archive.sources), 'news.json.sources');
  const ids = new Set();
  for (const source of archive.sources) {
    assert(object(source) && id(source.id) && !ids.has(source.id) && text(source.name, 150) && canonicalArticleUrl(source.url), 'news.json.sources identita');
    assert(typeof source.ok === 'boolean' && isoDate(source.lastAttemptAt) && source.lastAttemptAt === archive.lastCheckedAt, 'news.json.sources kontrola ' + source.id);
    assert((source.lastSuccessAt === null && !source.ok) || isoDate(source.lastSuccessAt) && (source.ok ? source.lastSuccessAt === source.lastAttemptAt : source.lastSuccessAt <= source.lastAttemptAt), 'news.json.sources poslední úspěch ' + source.id);
    assert(Number.isInteger(source.count) && source.count >= 0 && (source.lastError === null || text(source.lastError, 200)), 'news.json.sources stav ' + source.id);
    ids.add(source.id);
  }
  assert(archive.lastCheckedAt === null ? archive.sources.length === 0 && archive.items.length === 0 : archive.sources.some(source => source.ok), 'news.json poslední úspěšná kontrola');
  return archive;
}

function checkEditorial(editorial) {
  assert(object(editorial) && object(editorial.overrides), 'editorial.json');
  checkItems(editorial.articles, 'editorial.json.articles', true);
  for (const [key, override] of Object.entries(editorial.overrides)) {
    assert(id(key) && object(override), 'editorial.json.overrides');
    for (const field of Object.keys(override)) {
      assert(editorialFields.has(field), 'editorial.json.overrides.' + key + '.' + field);
      if (editorialTextFields.includes(field)) assert(override[field] === null && field !== 'title' || text(override[field], field === 'title' ? 240 : 2000), 'editorial.json.overrides.' + key + '.' + field);
    }
    if ('hidden' in override) assert(typeof override.hidden === 'boolean', 'editorial.json.overrides.' + key + '.hidden');
  }
  return editorial;
}

const readJson = async filename => JSON.parse(await readFile(filename, 'utf8'));
export const readArchive = async (filename = archivePath) => checkArchive(await readJson(filename));

export function storyUrl(url) {
  const canonical = canonicalArticleUrl(url, undefined, { preserveFragment: true });
  if (!canonical) return null;
  const equivalent = new URL(canonical);
  if (['www.openai.com', 'www.claude.com', 'www.anthropic.com', 'www.youtube.com'].includes(equivalent.hostname)) {
    equivalent.hostname = equivalent.hostname.slice(4);
  }
  if (equivalent.hostname === 'youtu.be') return 'https://youtube.com/watch?v=' + equivalent.pathname.slice(1);
  if (equivalent.hostname === 'youtube.com' && equivalent.pathname === '/watch' && equivalent.searchParams.has('v')) {
    return 'https://youtube.com/watch?v=' + equivalent.searchParams.get('v');
  }
  if (equivalent.hostname === 'workspaceupdates.googleblog.com' && equivalent.searchParams.get('hl') === 'en') {
    equivalent.searchParams.delete('hl');
  }
  equivalent.pathname = equivalent.pathname.replace(/\/+$/u, '') || '/';
  return equivalent.href;
}

function mergeNews(archive, editorial, now) {
  const curated = new Map(editorial.articles.map(item => [storyUrl(item.sources[0].url), item]));
  const activeEditorial = new Map(editorial.articles.map(item => [item.id, item]));
  const aliases = new Map();
  const items = [];
  for (const automatic of archive.items) {
    const reviewed = automatic.sources.map(source => curated.get(storyUrl(source.url))).find(Boolean);
    if (!reviewed) {
      items.push(automatic);
      continue;
    }
    const existing = activeEditorial.get(reviewed.id);
    const sources = new Map(existing.sources.map(source => [storyUrl(source.url), source]));
    for (const source of automatic.sources) {
      const url = storyUrl(source.url);
      if (!sources.has(url)) sources.set(url, source);
    }
    activeEditorial.set(reviewed.id, { ...existing, sources: [...sources.values()] });
    if (automatic.id !== reviewed.id) aliases.set(automatic.id, reviewed.id);
  }
  items.push(...activeEditorial.values());
  const published = items.flatMap((item) => {
    const { hidden, ...override } = editorial.overrides[item.id] ?? {};
    if (hidden) return [];
    const edited = { ...item, ...override };
    if (edited.origin !== 'editorial' && !edited.summary) edited.archiveOnly = true;
    checkItem(edited, 'editorial.json změna ' + item.id);
    const refreshed = withFreshness(edited, now);
    if (override.score != null) refreshed.score = override.score;
    return refreshed;
  }).sort(sorted);
  const visible = new Set(published.map(item => item.id));
  const articleAliases = Object.fromEntries([...aliases].filter(([oldId, id]) => !visible.has(oldId) && visible.has(id)));
  return { items: published, articleAliases };
}

const sourceInfo = (archive) => {
  const health = new Map(archive.sources.map(source => [source.id, source]));
  return newsSources.map(source => ({
    id: source.id, name: source.name, url: source.publicUrl ?? source.url, kind: source.kind, official: source.official,
    enabled: true, ok: null, lastAttemptAt: null, lastSuccessAt: null, lastError: null, count: 0,
    ...health.get(source.id),
  }));
};

const pragueDate = new Intl.DateTimeFormat('sv-SE', {
  timeZone: 'Europe/Prague', year: 'numeric', month: '2-digit', day: '2-digit',
});

export async function readPublicNews({ archiveFile = archivePath, editorialFile = editorialPath, now = new Date() } = {}) {
  const [archive, editorial] = await Promise.all([readArchive(archiveFile), readJson(editorialFile).then(checkEditorial)]);
  const { items, articleAliases } = mergeNews(archive, editorial, now);
  assert(items.length > 0, 'veřejný přehled je prázdný');
  const current = items.filter(item => !item.archiveOnly);
  const total = newsSources.length;
  const ok = sourceInfo(archive).filter(source => source.ok).length;
  const today = pragueDate.format(now);
  return {
    items, articleAliases, updatedAt: archive.lastCheckedAt, lastPublishedAt: current[0]?.publishedAt ?? null,
    sourceHealth: { total, ok }, lastRunStatus: archive.lastCheckedAt && (ok === total ? 'ok' : 'partial'),
    dailyCount: current.filter(item => (item.publishedAt.includes('T') ? pragueDate.format(new Date(item.publishedAt)) : item.publishedAt) === today).length,
    editorReady: false, mode: 'pages', scheduleEnabled: true,
  };
}

export async function readPublicSources() {
  return { sources: sourceInfo(await readArchive()) };
}

