import { randomUUID } from 'node:crypto';
import { rename, rm, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';
import { setTimeout as wait } from 'node:timers/promises';
import { isAllowedFeedUrl } from '../src/catalog.mjs';
import { collectSources, groupCandidates, withFreshness } from '../src/pipeline.mjs';
import { archivePath, checkArchive, isoDate, readArchive, storyUrl } from './public-news.mjs';
import { newsSources } from './news-sources.mjs';
import { newsDecision } from './news-editor.mjs';

const releaseSizeLimit = 12 * 1024 * 1024;
const reviewedFields = ['title', 'summary', 'importance', 'application', 'status', 'availability'];
const lookback = 14 * 86_400_000;
const dailyLimit = 15;
const publisherHosts = [
  'help.openai.com', 'developers.openai.com', 'chatgpt.com', 'www.anthropic.com', 'anthropic.com',
  'code.claude.com', 'support.claude.com', 'support.anthropic.com',
];
const pr = /(?:[.-](?:rc|beta|alpha|dev|nightly|preview)(?:[.-]?\d+)?)(?:$|[.-])/iu;
const defaultCategories = { chatgpt: 'ChatGPT a OpenAI', claude: 'Claude a Anthropic', other: 'Nové AI nástroje' };
function healthProblem(id, error) {
  const lastError = error?.name === 'TimeoutError' || error?.name === 'AbortError'
    ? 'Zdroj neodpověděl včas.'
    : (error?.message || 'Zdroj je momentálně nedostupný.').slice(0, 130);
  return { id, ok: false, lastError, count: 0 };
}

async function releaseResponse(source, fetcher, token) {
  const endpoint = new URL(source.url);
  if (endpoint.origin !== 'https://api.github.com' || endpoint.pathname !== `/repos/${source.repository}/releases`) {
    throw new Error('Neplatný zdroj GitHub Releases.');
  }
  const request = async () => fetcher(endpoint.href, {
    redirect: 'error', signal: AbortSignal.timeout(12_000),
    headers: {
      accept: 'application/vnd.github+json', 'user-agent': 'o-klik-min-news',
      ...(token ? { authorization: `Bearer ${token}` } : {}),
    },
  });
  let response = await request().catch(() => null);
  if (!response || response.status >= 500) {
    await response?.body?.cancel();
    await wait(300);
    response = await request();
  }
  return response;
}

async function releaseCandidates(source, fetcher, now, token) {
  try {
    const response = await releaseResponse(source, fetcher, token);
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
      if (source.releaseTagPattern && !source.releaseTagPattern.test(release.tag_name)) return [];
      const body = typeof release.body === 'string' ? release.body : '';
      if (source.releaseBodyPattern && !source.releaseBodyPattern.test(body)) return [];
      const timestamp = Date.parse(release.published_at);
      if (timestamp > +now) return [];
      const url = storyUrl(release.html_url);
      if (!url || !url.startsWith(`https://github.com/${source.repository}/releases/tag/`)) return [];
      const title = String(release.name || release.tag_name).replace(/[\p{Cc}\p{Cf}]/gu, ' ').trim().slice(0, 240);
      if (!title) return [];
      return [{
        title, url, publishedAt: new Date(timestamp).toISOString(),
        description: body.slice(0, 10_000),
        sourceId: source.id, sourceName: source.name, official: true,
        kind: source.kind, priority: source.priority, version: release.tag_name,
      }];
    });
    return { candidates, health: { id: source.id, ok: true, count: candidates.length, lastError: null } };
  } catch (error) {
    return { candidates: [], health: healthProblem(source.id, error) };
  }
}

async function checkPublisherLink(input, fetcher) {
  let url = new URL(input);
  let method = 'HEAD';
  const signal = AbortSignal.timeout(8_000);
  try {
    for (let hop = 0; hop < 6; hop += 1) {
      if (!isAllowedFeedUrl(url.origin + '/', publisherHosts)) return false;
      const requestUrl = url.href;
      const response = await fetcher(requestUrl, {
        method, signal, redirect: 'manual',
        headers: method === 'GET' ? { range: 'bytes=0-2047' } : {},
      });
      await response.body?.cancel();
      if (response.ok) return true;
      if ([301, 302, 303, 307, 308].includes(response.status)) {
        const location = response.headers.get('location');
        const target = location && storyUrl(new URL(location, requestUrl).href);
        if (!target) return false;
        url = new URL(target);
      } else if (method === 'HEAD' && [403, 405, 501].includes(response.status)) {
        method = 'GET';
      } else {
        return false;
      }
    }
  } catch {
    return false;
  }
  return false;
}

async function selectGroups(groups, fetcher, log) {
  const selected = groups.filter(group => group.existing);
  const fresh = groups.filter(group => !group.existing);
  let added = 0;
  for (let start = 0; start < fresh.length && added < dailyLimit; start += 8) {
    const batch = fresh.slice(start, start + 8);
    const verified = await Promise.all(batch.map(async group => {
      if (!fetcher) return group;
      const results = await Promise.all(group.candidates.map(async candidate => ({
        candidate, available: await checkPublisherLink(candidate.url, fetcher),
      })));
      const candidates = results.filter(result => result.available).map(result => result.candidate);
      if (!candidates.length) {
        log(`Vynecháno, odkaz vydavatele nešlo ověřit: ${group.candidates[0].url}`);
        return null;
      }
      const links = new Set(candidates.map(candidate => candidate.url));
      const publishedAt = candidates.map(candidate => candidate.publishedAt).sort()[0];
      return { ...group, candidates, publishedAt, sources: group.sources.filter(source => links.has(source.url)) };
    }));
    for (const group of verified.filter(Boolean)) {
      if (added >= dailyLimit) break;
      selected.push(group);
      added += 1;
    }
  }
  return selected;
}

function itemFor(group, config, now) {
  const primary = group.candidates[0];
  const source = config.get(primary.sourceId);
  const { workflow, status, availability } = primary.decision;
  const { value, summary, title, importance, application, topic } = workflow;
  const toolLabel = source.toolLabel || (/\bcodex\b/iu.test(primary.title) ? 'Codex' : /\bclaude code\b/iu.test(primary.title)
    ? 'Claude Code' : source.platform === 'claude' ? 'Claude' : source.platform === 'chatgpt' ? 'ChatGPT' : null);
  return withFreshness({
    id: group.id, title, publishedAt: group.publishedAt,
    summary, detail: null, novelty: null, importance, application,
    origin: 'official', sourceType: 'official', status, trust: 86, kind: primary.kind,
    dimensions: { practical: value, innovation: 45, time: value, work: value, freshness: 100 },
    scoreReason: 'Hodnocení vychází z konkrétního pracovního postupu doloženého vydavatelem.',
    verification: 'Oficiální zdroj vydavatele',
    eventDate: null, pricing: null, availability, region: null, tariff: null,
    categories: [...new Set([source.category ?? defaultCategories[source.platform], topic])],
    platforms: [...new Set(group.candidates.map(item => config.get(item.sourceId).platform))],
    toolLabel, sources: group.sources.filter(link => link.official),
    fingerprints: [...new Set(group.candidates.map(item => item.title))].slice(0, 8),
  }, now);
}

export async function collectNews(previous, {
  fetcher = globalThis.fetch, now = new Date(), config = newsSources, log = console.log, report, token, verifyLinks = false,
} = {}) {
  checkArchive(previous);
  const [feeds, ...repositories] = await Promise.all([
    collectSources(config.filter(source => source.format === 'feed'), {
      now, fetcher, maxItemsPerSource: 20, richText: true, preserveFragment: true,
    }),
    ...config.filter(source => source.format === 'github-releases').map(source => releaseCandidates(source, fetcher, now, token)),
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
  const candidates = allResults.flatMap(result => result.candidates).flatMap(candidate => {
    const timestamp = Date.parse(candidate.publishedAt);
    const url = storyUrl(candidate.url);
    if (!url || timestamp > +now || timestamp < +now - lookback) return [];
    const source = internal.get(candidate.sourceId);
    const decision = newsDecision(candidate, source);
    report?.({ source: source.id, date: candidate.publishedAt, title: candidate.title, url, ...decision });
    return decision.workflow ? [{ ...candidate, url, decision }] : [];
  });
  const groups = groupCandidates(candidates, previous.items, {
    identifyUrl: storyUrl,
    scopeFor: (item) => {
      const source = internal.get(item.sourceId);
      const platform = source?.platform ?? item.platforms?.[0];
      return platform === 'other' ? source?.toolLabel ?? item.toolLabel : platform;
    },
  });
  const items = new Map(previous.items.map(item => [item.id, item]));
  const selected = await selectGroups(groups, verifyLinks ? fetcher : null, log);
  for (const group of selected) {
    const existing = group.existing;
    const item = itemFor(group, internal, now);
    const exactPrimary = existing && group.candidates[0].url === storyUrl(existing.sources[0].url);
    if (!existing?.summary || exactPrimary && reviewedFields.some(field => item[field] !== existing[field])) {
      if (existing) {
        item.publishedAt = existing.publishedAt;
        item.platforms = [...new Set([...existing.platforms, ...item.platforms])];
        item.fingerprints = [...new Set([...(existing.fingerprints ?? [existing.title]), ...item.fingerprints])].slice(0, 8);
      }
      items.set(group.id, item);
    } else {
      const platforms = [...new Set([...existing.platforms, ...group.candidates.map(item => internal.get(item.sourceId).platform)])];
      if (!group.hasNewSources && platforms.length === existing.platforms.length) continue;
      items.set(group.id, {
        ...existing, sources: group.sources, platforms,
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
  const archive = await collectNews(await readArchive(), {
    token: process.env.GITHUB_TOKEN,
    verifyLinks: !probe,
    report: probe ? ({ date, source, title, url, workflow, reason }) => {
      console.log(`${date.slice(0, 10)} ${source} ${workflow ? 'PŘIJATO' : 'VYŘAZENO'} · ${title} · ${workflow?.title ?? reason} · ${url}`);
    } : undefined,
  });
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
