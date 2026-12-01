import { randomUUID } from 'node:crypto';
import { rename, rm, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';
import { collectSources, groupCandidates, withFreshness } from '../src/pipeline.mjs';
import { archivePath, checkArchive, isoDate, readArchive, storyUrl } from './public-news.mjs';
import { newsSources } from './news-sources.mjs';

const releaseSizeLimit = 12 * 1024 * 1024;
const pr = /(?:[.-](?:rc|beta|alpha|dev|nightly|preview)(?:[.-]?\d+)?)(?:$|[.-])/iu;
const productName = /\b(?:chatgpt|codex|gpt[-– ]?\d|gpt images?|gpt-realtime)\b/iu;
const productUse = /\b(?:apps?|cod(?:e|ing)|desktop|docs?|documents?|excel|models?|projects?|release|research|skills?|updates?|workflows?)\b/iu;
const documentary = /\b(?:adoption|backstage|conference|conversation with|funding|highlights|interview|livestream|meetup|partnership|policy|sponsorship|summit|testimonial)\b/iu;

const workTopics = [
  {
    match: /\b(?:excel|spreadsheets?|workbooks?)\b/iu,
    importance: 'V oznámení si ověříš, jaké práce s tabulkami se změna týká.',
    application: 'Pokud se změna týká způsobu, jakým pracuješ s tabulkami, zkus postup na kopii sešitu a porovnej výpočty a výsledky.',
  },
  {
    match: /\bpdfs?\b/iu,
    importance: 'V oznámení si ověříš, co se mění při práci s PDF.',
    application: 'Zkus popsanou změnu na veřejném technickém listu. Podle typu úlohy porovnej přečtený text, údaje v tabulce nebo výsledný soubor s originálem.',
  },
  {
    match: /\b(?:documents?|google docs|word documents?)\b/iu,
    importance: 'V oznámení si ověříš, jestli změnu využiješ u svých dokumentů.',
    application: 'Najdi ve zdroji postup, který odpovídá tvé práci. Vyzkoušej ho na kopii krátkého dokumentu a zkontroluj výsledek.',
  },
  {
    match: /\b(?:writing|drafting|drafts?|editing text)\b/iu,
    importance: 'V oznámení si ověříš, co změna znamená pro psaní a úpravy textu.',
    application: 'Pokud máš popsanou možnost k dispozici, vyzkoušej ji při úpravě krátkého textu a porovnej výsledek s původním zněním.',
  },
  {
    match: /\b(?:build(?:ing)? (?:an? )?apps?|develop(?:ing)? (?:an? )?apps?|app (?:builder|building|development)|code generation)\b/iu,
    importance: 'V oznámení si ověříš, který krok tvorby aplikace můžeš zkusit jinak.',
    application: 'Najdi v originálu změnu, kterou můžeš využít při tvorbě aplikace, a vyzkoušej ji na malém testovacím projektu.',
  },
  {
    match: /\b(?:automati[oz](?:e|ed|ing|ation)|workflows?|scheduled tasks?)\b/iu,
    importance: 'V oznámení si ověříš, jestli změna pomůže s některým z tvých opakovaných úkolů.',
    application: 'Vyber jeden ruční krok, kterého se změna podle zdroje týká. Vyzkoušej ho na vzorových datech a zkontroluj výsledek před zapojením do automatizace.',
  },
];

const releaseCopy = {
  importance: 'V poznámkách k vydání si ověříš, které změny se týkají tvého způsobu práce.',
  application: 'Vyber v poznámkách jednu změnu, která se hodí pro tvůj projekt, a vyzkoušej ji na jeho testovací kopii.',
};

const announcementCopy = {
  importance: 'V oficiálním zdroji si ověříš, co se mění a koho se to týká.',
  application: 'Najdi ve zdroji jednu změnu, kterou máš k dispozici, a vyzkoušej ji na zkušebním zadání.',
};

function usefulTopic(candidate) {
  const { title, description, sourceId, kind } = candidate;
  if (documentary.test(title) && !productUse.test(title)) return false;
  if (kind === 'video' && (!productUse.test(title + ' ' + description) || /\b(?:shorts?|livestream|livestreamed)\b/iu.test(title))) return false;
  if (sourceId === 'openai' || sourceId === 'openai-youtube') {
    return productName.test(title) || productName.test(description) && productUse.test(title);
  }
  return true;
}

function healthProblem(id, error) {
  const lastError = error?.name === 'TimeoutError' || error?.name === 'AbortError'
    ? 'Zdroj neodpověděl včas.'
    : (error?.message || 'Zdroj je momentálně nedostupný.').slice(0, 130);
  return { id, ok: false, lastError, count: 0 };
}

async function releaseCandidates(source, fetcher, now) {
  try {
    const response = await fetcher(source.url, {
      redirect: 'error', signal: AbortSignal.timeout(12_000),
      headers: { accept: 'application/vnd.github+json', 'user-agent': 'o-klik-min-news' },
    });
    if (!response.ok) throw new Error('HTTP ' + response.status);
    if (!response.body) throw new Error('Prázdná odpověď GitHub Releases');
    let length = 0;
    const chunks = [];
    for await (const chunk of response.body) {
      length += chunk.byteLength;
      if (length > releaseSizeLimit) throw new Error('GitHub Releases překročil velikostní limit');
      chunks.push(chunk);
    }
    const releases = JSON.parse(Buffer.concat(chunks).toString('utf8'));
    if (!Array.isArray(releases) || releases.some(release => !release || typeof release.tag_name !== 'string')) {
      throw new Error('Neočekávaný formát GitHub Releases');
    }
    const candidates = releases.flatMap((release) => {
      if (release.draft !== false || release.prerelease !== false || pr.test(release.tag_name) || !isoDate(release.published_at)) return [];
      const timestamp = Date.parse(release.published_at);
      if (timestamp > +now) return [];
      const url = storyUrl(release.html_url);
      if (!url || !url.startsWith(`https://github.com/${source.repository}/releases/tag/`)) return [];
      const title = String(release.name || release.tag_name).replace(/[\p{Cc}\p{Cf}]/gu, ' ').trim().slice(0, 240);
      if (!title) return [];
      return [{
        title, url, publishedAt: new Date(timestamp).toISOString(),
        description: (typeof release.body === 'string' ? release.body : '').slice(0, 1700),
        sourceId: source.id, sourceName: source.name, official: true,
        kind: source.kind, priority: source.priority, version: release.tag_name,
      }];
    });
    return { candidates, health: { id: source.id, ok: true, count: candidates.length, lastError: null } };
  } catch (error) {
    return { candidates: [], health: healthProblem(source.id, error) };
  }
}

function itemFor(group, config, now) {
  const primary = group.candidates[0];
  const relevantWork = workTopics.find(({ match }) => match.test(primary.title) || match.test(primary.description));
  const headlineWork = Boolean(relevantWork?.match.test(primary.title));
  const source = config.get(primary.sourceId);
  const status = primary.version ? 'released' : 'unknown';
  const trust = group.sources.some(link => link.official) ? 86 : 55;
  const everydayValue = relevantWork ? (headlineWork ? 93 : 80) : primary.kind === 'video' ? 45 : 59;
  const dimensions = { practical: everydayValue, innovation: relevantWork ? 68 : 52, time: relevantWork ? 72 : 40, work: everydayValue, freshness: 100 };
  const { importance, application } = relevantWork ?? (primary.version ? releaseCopy : announcementCopy);
  const textSource = headlineWork ? 'titulek' : 'popis';
  const toolLabel = source.toolLabel || (/\bcodex\b/iu.test(primary.title) ? 'Codex' : /\bclaude code\b/iu.test(primary.title) ? 'Claude Code' : null);
  return withFreshness({
    id: group.id, title: primary.title, publishedAt: primary.publishedAt,
    summary: null, detail: null, novelty: null, importance, application,
    origin: 'official', sourceType: 'official', status, trust, dimensions, kind: primary.kind,
    scoreReason: relevantWork ? `Hodnocení zohledňuje téma pro práci. Opírá se o ${textSource} zdroje.` : 'Hodnocení vychází z tématu a stáří zdroje.',
    verification: 'Oficiální zdroj vydavatele',
    eventDate: null, pricing: null, availability: null, region: null, tariff: null,
    categories: [source.platform === 'claude' ? 'Claude a Anthropic' : 'ChatGPT a OpenAI'],
    platforms: [...new Set(group.candidates.map(item => config.get(item.sourceId).platform))],
    toolLabel, sources: group.sources.filter(link => link.official),
    fingerprints: [...new Set(group.candidates.map(item => item.title))].slice(0, 8),
  }, now);
}

export async function collectNews(previous, { fetcher = globalThis.fetch, now = new Date(), config = newsSources, log = console.log } = {}) {
  checkArchive(previous);
  const [feeds, ...repositories] = await Promise.all([
    collectSources(config.filter(source => source.format === 'feed'), { now, fetcher, maxItemsPerSource: 20 }),
    ...config.filter(source => source.format === 'github-releases').map(source => releaseCandidates(source, fetcher, now)),
  ]);
  const internal = new Map(config.map(source => [source.id, source]));
  const allResults = [feeds, ...repositories];
  const results = [...feeds.health, ...repositories.map(result => result.health)];
  for (const source of results) {
    log(source.ok ? `${source.id}: OK (${source.count} položek)` : `${source.id}: ${source.lastError}`);
  }
  if (!results.some(source => source.ok)) throw new Error('Kontrola všech zdrojů selhala. Poslední archiv je k dispozici.');
  const checkedAt = now.toISOString();
  if (previous.lastCheckedAt && Date.parse(previous.lastCheckedAt) > +now) {
    throw new Error('Archiv již obsahuje novější kontrolu zdrojů.');
  }
  const previousChecks = new Map(previous.sources.map(source => [source.id, source]));
  const sources = results.map((source) => {
    const entry = internal.get(source.id);
    return {
      ...source, name: entry.name, url: entry.publicUrl ?? entry.url, lastAttemptAt: checkedAt,
      lastSuccessAt: source.ok ? checkedAt : previousChecks.get(source.id)?.lastSuccessAt ?? null,
    };
  });
  const candidates = allResults.flatMap(result => result.candidates).filter(candidate => (
    candidate.official && Date.parse(candidate.publishedAt) <= +now && usefulTopic(candidate)
  )).map(candidate => ({ ...candidate, url: storyUrl(candidate.url) }));
  const platforms = new Set(config.map(source => source.platform));
  const groups = [...platforms].flatMap(platform => groupCandidates(
    candidates.filter(candidate => internal.get(candidate.sourceId).platform === platform),
    previous.items.filter(item => item.platforms.includes(platform)),
  ));
  const items = new Map(previous.items.map(item => [item.id, item]));
  for (const group of groups) {
    const existing = group.existing;
    if (!existing) {
      items.set(group.id, itemFor(group, internal, now));
    } else if (group.hasNewSources) {
      items.set(group.id, {
        ...existing, sources: group.sources,
        fingerprints: [...new Set([...(existing.fingerprints ?? [existing.title]), ...group.candidates.map(item => item.title)])].slice(0, 8),
      });
    }
  }
  const ordered = [...items.values()].sort((left, right) => Date.parse(right.publishedAt) - Date.parse(left.publishedAt) || left.id.localeCompare(right.id, 'en'));
  log(`Přidáno ${items.size - previous.items.length}. Celkem v archivu ${items.size}.`);
  return checkArchive({ version: 1, items: ordered, lastCheckedAt: checkedAt, lastPublishedAt: ordered[0]?.publishedAt ?? null, sources });
}

async function updateNews() {
  const probe = process.argv[2] === '--probe';
  if (process.argv.length > (probe ? 3 : 2)) throw new Error('Použití: node scripts/update-news.mjs [--probe]');
  const archive = await collectNews(await readArchive());
  if (probe) return;
  const archiveFile = fileURLToPath(archivePath);
  const tempFile = archiveFile + '.' + randomUUID() + '.tmp';
  try {
    await writeFile(tempFile, JSON.stringify(archive, null, 2) + '\n', { flag: 'wx' });
    await rename(tempFile, archiveFile);
  } finally {
    await rm(tempFile, { force: true });
  }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) {
  updateNews().catch(error => {
    console.error(error.message);
    process.exitCode = 1;
  });
}
