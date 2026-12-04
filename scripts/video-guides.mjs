import { randomUUID } from 'node:crypto';
import { readFile, rename, rm, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseFeed } from '../src/pipeline.mjs';
import { videoSeeds } from '../src/video-seeds.mjs';

const defaultArchive = fileURLToPath(new URL('../data/video-guides.json', import.meta.url));
const dayMs = 86_400_000;
const discoveryDays = 45;
const sourceLimit = 40;
const feedSize = 768 * 1024;
const videoId = /^[a-z\d_-]{11}$/iu;
const feeds = [
  { id: 'openai', name: 'OpenAI', channel: 'UCXZCJLdBC09xxGZ6gcdrc6A' },
  { id: 'claude', name: 'Claude', channel: 'UCV03SRZXJEz-hchIAogeJOg' },
  { id: 'ai-v-kostce', name: 'AI v kostce', channel: 'UCbGD49lLTJkCZJal3Doikog' },
  { id: 'pavel-minar', name: 'Pavel Minář', channel: 'UCTli1bRIJXBn9ukrcQdhCcA' },
];
export const videoFeedCount = feeds.length;
const aiTopics = [
  { match: /\bchatgpt\b/iu, label: 'ChatGPT' },
  { match: /\byour dot\b/iu, label: 'dot' },
  { match: /\bcodex\b/iu, label: 'Codex' },
  { match: /\bopenai\b/iu, label: 'nástroje OpenAI' },
  { match: /\b(?:claude|anthropic|cowork)\b/iu, label: 'Claude' },
  { match: /\bnotebooklm\b/iu, label: 'NotebookLM' },
  { match: /\bgemini\b/iu, label: 'Gemini' },
  { match: /\bcopilot\b/iu, label: 'Copilot' },
  { match: /\bn8n\b/iu, label: 'n8n' },
  { match: /\b(?:automatizace pomocí ai|ai systém|ai modely|s pomocí ai)\b/iu, label: 'nástroje AI' },
];
const tutorialTerms = /\b(?:jak|how (?:to|i|you|your|we)|tutorial|walk.?through|step[- ]by[- ]step|hands[- ]on|lessons from building|cooking with codex)\b|návod|postup|praktick|ukázk|automatizac/iu;
const interviews = /\b(?:rozhovor|interview)\b/iu;
const tutorialsAbout = [
  [/\b(?:svg|3d design)\b|vektorov/iu, 'tvorbu grafiky'],
  [/\bexoplanets?\b|exoplanet/iu, 'hledání signálů exoplanet'],
  [/\b(?:excel|spreadsheets?)\b|tabulk/iu, 'práci s tabulkami'],
  [/\b(?:pdf|documents?)\b|dokument/iu, 'práci s dokumenty'],
  [/\b(?:automati[sz]\w*|workflows?|integrations?)\b|automatizac|propojení/iu, 'automatizaci úkolů'],
  [/\b(?:agents?)\b|agent[yi]|agentní/iu, 'práci s AI agenty'],
  [/\b(?:prompt\w*|writing)\b|psaní|zadávání/iu, 'psaní zadání'],
  [/\b(?:coding|build\w*|programming)\b|programován|vybudov|postav|vyvíj/iu, 'tvorbu vlastního řešení'],
];

function safeHttps(input) {
  try {
    const url = new URL(input);
    if (url.protocol === 'https:' && !url.port && !url.username && !url.password) return url;
  } catch {
    // Missing or malformed source URLs cannot be displayed.
  }
  return null;
}

function videoSource(input) {
  const url = safeHttps(input);
  if (!url) return null;
  if (['www.youtube.com', 'youtube.com', 'youtu.be'].includes(url.hostname)) {
    const shorts = url.hostname !== 'youtu.be' && url.pathname.startsWith('/shorts/');
    const id = shorts ? url.pathname.slice(8)
      : url.hostname === 'youtu.be' ? url.pathname.slice(1)
        : url.pathname === '/watch' ? url.searchParams.get('v') : '';
    if (id && videoId.test(id)) {
      return {
        key: `yt-${id}`, platform: shorts ? 'shorts' : 'youtube',
        url: `https://www.youtube.com/${shorts ? 'shorts/' : 'watch?v='}${id}`,
      };
    }
  } else if (['www.instagram.com', 'instagram.com'].includes(url.hostname)) {
    const post = /^\/(p|reels?)\/([a-z\d_-]{3,30})\/?$/iu.exec(url.pathname);
    if (post) {
      const [, path, id] = post;
      return { key: `ig-${id}`, platform: 'instagram', url: `https://www.instagram.com/${path === 'p' ? 'p' : 'reel'}/${id}/` };
    }
  }
  return null;
}

function mediaById(xml) {
  const media = new Map();
  const markup = xml.replace(/<!--[^]*?-->|<!\[CDATA\[[^]*?\]\]>/gu, '');
  for (const [, entry] of markup.matchAll(/<entry(?:\s[^<>]*)?>([^]*?)<\/entry\s*>/gu)) {
    const id = /<yt:videoId>\s*([a-z\d_-]{11})\s*<\/yt:videoId>/iu.exec(entry)?.[1];
    if (!id) continue;
    const published = /<published>\s*([^<>]+?)\s*<\/published>/u.exec(entry)?.[1];
    if (!validDate(published)) continue;
    const thumbnailTag = /<media:thumbnail\b[^<>]*>/u.exec(entry)?.[0] ?? '';
    const thumb = /\surl\s*=\s*["']([^"'<>]+)["']/u.exec(thumbnailTag)?.[1];
    const image = youtubeThumbnail(thumb, id);
    if (!image) continue;
    const statistics = /<media:statistics\b[^<>]*>/u.exec(entry)?.[0] ?? '';
    const knownViews = /\sviews\s*=\s*["'](\d{1,15})["']/u.exec(statistics)?.[1];
    media.set(`yt-${id}`, { publishedAt: new Date(published).toISOString(), thumbnail: image, ...(knownViews !== undefined ? { views: Number(knownViews) } : {}) });
  }
  return media;
}

function youtubeThumbnail(input, id) {
  const image = safeHttps(input);
  return image && /^i\d?\.ytimg\.com$/u.test(image.hostname) && image.pathname.startsWith(`/vi/${id}/`) ? image.href : null;
}

function tutorialSummary(title, description) {
  const context = `${title} ${description.slice(0, 360)}`;
  const tool = aiTopics.find(({ match }) => match.test(title)) ?? aiTopics.find(({ match }) => match.test(context));
  if (!tool || !tutorialTerms.test(context) || interviews.test(title) && !tutorialTerms.test(title)) return '';
  const subject = tutorialsAbout.find(([match]) => match.test(title)) ?? tutorialsAbout.find(([match]) => match.test(context));
  return subject ? `Video ukazuje, jak využít ${tool.label} pro ${subject[1]}.` : `Praktický postup, jak využít ${tool.label}.`;
}

function recent(publishedAt, now) {
  const timestamp = Date.parse(publishedAt);
  return timestamp <= +now && timestamp >= +now - discoveryDays * dayMs;
}

export function parseVideoFeed(xml, { id, name, url }, now = new Date()) {
  if (!/<\/feed\s*>\s*$/u.test(xml)) throw new Error('YouTube vrátil neúplný kanál.');
  const candidates = parseFeed(xml, { id, name, url, kind: 'video' }, { now, maxItemsPerSource: 20 });
  const media = mediaById(xml);
  return candidates.flatMap(({ title, url: input, description }) => {
    const source = videoSource(input);
    const metadata = source?.platform !== 'instagram' ? media.get(source?.key) : null;
    if (!metadata || !recent(metadata.publishedAt, now)) return [];
    const summary = tutorialSummary(title, description);
    if (!summary) return [];
    return [{
      id: source.key, title, summary, platform: source.platform, author: name, url: source.url,
      ...metadata, ...(Number.isInteger(metadata.views) ? { viewsCheckedAt: now.toISOString() } : {}),
    }];
  });
}

async function fetchFeed(feed, fetcher, now) {
  const url = `https://www.youtube.com/feeds/videos.xml?channel_id=${feed.channel}`;
  const response = await fetcher(url, {
    redirect: 'error',
    signal: AbortSignal.timeout(10_000),
    headers: { Accept: 'application/atom+xml, application/xml, text/xml' },
  });
  if (!response.ok || !response.body) throw new Error(`YouTube nevrátil kanál (HTTP ${response.status}).`);

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let xml = '';
  let size = 0;
  try {
    for (let chunk = await reader.read(); !chunk.done; chunk = await reader.read()) {
      size += chunk.value.byteLength;
      if (size > feedSize) throw new Error('Kanál YouTube překročil velikostní limit.');
      xml += decoder.decode(chunk.value, { stream: true });
    }
  } finally {
    await reader.cancel().catch(() => {});
  }
  return parseVideoFeed(xml + decoder.decode(), { ...feed, url }, now);
}

const newest = (a, b) => Date.parse(b.publishedAt) - Date.parse(a.publishedAt);
const mostViewed = (a, b) => (b.views ?? -1) - (a.views ?? -1) || newest(a, b) || a.id.localeCompare(b.id);
const validDate = (date) => typeof date === 'string' && Number.isFinite(Date.parse(date));

function selectVideos(items, perSort) {
  const recentItems = items.toSorted(newest).slice(0, perSort);
  const popularItems = items.toSorted(mostViewed).slice(0, perSort);
  return [...new Map([...recentItems, ...popularItems].map((item) => [item.id, item])).values()].sort(mostViewed);
}

function validateArchive(archive) {
  if (archive?.version !== 1 || archive.checkedAt !== null && !validDate(archive.checkedAt)
    || !archive.sources || typeof archive.sources !== 'object' || Array.isArray(archive.sources)) {
    throw new Error('Neplatný archiv videonávodů.');
  }
  for (const [source, observation] of Object.entries(archive.sources)) {
    if (!feeds.some(({ id }) => id === source) || !validDate(observation?.checkedAt)
      || !Array.isArray(observation.items) || observation.items.length > sourceLimit) {
      throw new Error('Neplatný zdroj v archivu videonávodů.');
    }
    for (const item of observation.items) {
      const source = videoSource(item?.url);
      if (!source || source.platform === 'instagram' || item.id !== source.key || item.platform !== source.platform
        || !validDate(item.publishedAt) || !youtubeThumbnail(item.thumbnail, source.key.slice(3)) || typeof item.title !== 'string'
        || typeof item.summary !== 'string' || typeof item.author !== 'string'
        || item.views !== undefined && (!Number.isSafeInteger(item.views) || item.views < 0 || !validDate(item.viewsCheckedAt))) {
        throw new Error('Neplatný záznam videa v archivu.');
      }
    }
  }
  return archive;
}

async function readArchive(archivePath = defaultArchive) {
  try {
    return validateArchive(JSON.parse(await readFile(archivePath, 'utf8')));
  } catch (error) {
    if (error.code === 'ENOENT') return { version: 1, checkedAt: null, sources: {} };
    throw error;
  }
}

export async function collectVideoGuides(previous, {
  fetcher = globalThis.fetch, now = new Date(), log = console.log, newLimit = Infinity,
} = {}) {
  validateArchive(previous);
  if (previous.checkedAt && Date.parse(previous.checkedAt) > +now) throw new Error('Archiv již obsahuje novější kontrolu videonávodů.');
  const checkedAt = now.toISOString();
  const results = await Promise.allSettled(feeds.map((feed) => fetchFeed(feed, fetcher, now)));
  if (!results.some((result) => result.status === 'fulfilled')) {
    throw new Error('Kontrola všech kanálů YouTube selhala. Poslední archiv je k dispozici.');
  }

  const known = new Set([
    ...Object.values(previous.sources).flatMap(source => source.items.map(item => item.id)),
    ...videoSeeds.map(seed => videoSource(seed.url)?.key),
  ]);
  const discovered = results.flatMap(result => result.status === 'fulfilled' ? result.value : [])
    .filter(item => !known.has(item.id)).sort(newest);
  const selected = new Set([...new Set(discovered.map(item => item.id))].slice(0, newLimit));
  const sources = { ...previous.sources };
  for (const [index, result] of results.entries()) {
    const { id, name } = feeds[index];
    if (result.status !== 'fulfilled') {
      log(`${name}: ${result.reason.message}`);
      continue;
    }
    const observed = new Map((sources[id]?.items ?? []).map((item) => [item.id, item]));
    for (const item of result.value) {
      if (!known.has(item.id) && !selected.has(item.id)) continue;
      const older = observed.get(item.id);
      const counts = item.views === undefined && older?.views !== undefined
        ? { views: older.views, viewsCheckedAt: older.viewsCheckedAt } : {};
      observed.set(item.id, { ...item, ...counts });
    }
    const retained = [...observed.values()].filter((item) => recent(item.publishedAt, now));
    const items = retained.length <= sourceLimit ? retained.sort(mostViewed) : selectVideos(retained, sourceLimit / 2);
    sources[id] = { checkedAt, items };
    log(`${name}: ověřeno ${result.value.length}`);
  }
  return validateArchive({ version: 1, checkedAt, sources });
}

export async function readVideoGuides({ archivePath = defaultArchive, now = new Date() } = {}) {
  const archive = await readArchive(archivePath);
  const combined = new Map();
  for (const { items } of Object.values(archive.sources)) {
    for (const item of items) {
      if (!recent(item.publishedAt, now)) continue;
      const previous = combined.get(item.id);
      if (!previous || (Date.parse(item.viewsCheckedAt) || 0) > (Date.parse(previous.viewsCheckedAt) || 0)) combined.set(item.id, item);
    }
  }
  const editorial = new Map();
  for (const seed of videoSeeds) {
    const source = videoSource(seed.url);
    if (!source || !validDate(seed.publishedAt) || Date.parse(seed.publishedAt) > +now) continue;
    const observed = combined.get(source.key);
    const views = observed?.views !== undefined ? { views: observed.views, viewsCheckedAt: observed.viewsCheckedAt } : {};
    editorial.set(source.key, { ...seed, platform: source.platform, url: source.url, ...views });
    combined.delete(source.key);
  }
  const selected = selectVideos([...combined.values()], 10);
  return { checkedAt: archive.checkedAt ?? null, items: [...editorial.values(), ...selected].sort(mostViewed) };
}

async function updateArchive() {
  const archive = await collectVideoGuides(await readArchive(), { newLimit: 5 });
  const temporary = `${defaultArchive}.${randomUUID()}.tmp`;
  try {
    await writeFile(temporary, JSON.stringify(archive, null, 2) + '\n', { flag: 'wx' });
    await rename(temporary, defaultArchive);
  } finally {
    await rm(temporary, { force: true });
  }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) {
  updateArchive().catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
  });
}
