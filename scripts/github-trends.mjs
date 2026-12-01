import { randomUUID } from 'node:crypto';
import { readFile, rename, rm, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { pragueDay } from '../public/news-dates.js';

const archiveFile = fileURLToPath(new URL('../data/github-trends.json', import.meta.url));
const topics = ['chatgpt', 'claude', 'claude-code', 'llm'];
const searchSize = 20;
const retentionDays = 15;
const repositoryPath = /^[a-z\d-]{1,39}\/(?!\.{1,2}$)[a-z\d._-]{1,100}$/i;

function dayOffset(day, offset) {
  const date = new Date(day);
  date.setUTCDate(date.getUTCDate() + offset);
  return date.toISOString().slice(0, 10);
}

function validRepository(repository) {
  return Number.isSafeInteger(repository?.id) && repository.id > 0
    && typeof repository.fullName === 'string' && repositoryPath.test(repository.fullName)
    && typeof repository.description === 'string' && repository.description.length <= 350
    && Number.isSafeInteger(repository.stars) && repository.stars >= 0;
}

function validateArchive(archive) {
  if (archive?.version !== 1 || !Array.isArray(archive.snapshots) || archive.snapshots.length > retentionDays + 2) {
    throw new Error('Neplatný formát archivu trendů GitHubu.');
  }
  let previousDay = '';
  for (const snapshot of archive.snapshots) {
    if (!snapshot?.day || pragueDay(snapshot.checkedAt) !== snapshot.day || snapshot.day <= previousDay
      || !Array.isArray(snapshot.repositories) || snapshot.repositories.length > topics.length * 2 * searchSize
      || !snapshot.repositories.every(validRepository)
      || new Set(snapshot.repositories.map(({ id }) => id)).size !== snapshot.repositories.length) {
      throw new Error('Neplatný denní záznam v archivu trendů GitHubu.');
    }
    previousDay = snapshot.day;
  }
  return archive;
}

async function readArchive(file = archiveFile) {
  try {
    return validateArchive(JSON.parse(await readFile(file, 'utf8')));
  } catch (error) {
    if (error.code === 'ENOENT') return { version: 1, snapshots: [] };
    throw error;
  }
}

function latestComparison(snapshots) {
  const byDay = new Map(snapshots.map((snapshot) => [snapshot.day, snapshot]));
  const end = snapshots.findLast((snapshot) => byDay.has(dayOffset(snapshot.day, -7)));
  return end ? { start: byDay.get(dayOffset(end.day, -7)), end } : null;
}

export async function readGitHubTrends(file = archiveFile) {
  const { snapshots } = await readArchive(file);
  const comparison = latestComparison(snapshots);
  if (!comparison) {
    const latest = snapshots.at(-1);
    return { checkedAt: latest?.checkedAt ?? null, from: null, to: latest?.day ?? null, projects: [] };
  }

  const { start, end } = comparison;
  const earlierStars = new Map(start.repositories.map(({ id, stars }) => [id, stars]));
  const projects = end.repositories
    .map((repository) => ({ ...repository, gained: repository.stars - earlierStars.get(repository.id) }))
    .filter(({ gained }) => gained > 0)
    .sort((a, b) => b.gained - a.gained || b.stars - a.stars || a.id - b.id)
    .slice(0, 5)
    .map(({ fullName, description, stars, gained }) => {
      const [owner, name] = fullName.split('/');
      return { owner, name, url: `https://github.com/${fullName}`, description, stars, gained };
    });

  return { checkedAt: end.checkedAt, from: start.day, to: end.day, projects };
}

async function searchRepositories(query, { fetcher, token }) {
  const url = new URL('https://api.github.com/search/repositories');
  url.search = new URLSearchParams({ q: query, sort: 'stars', order: 'desc', per_page: String(searchSize) });
  const response = await fetcher(url, {
    redirect: 'error',
    signal: AbortSignal.timeout(10_000),
    headers: {
      Accept: 'application/vnd.github+json',
      'User-Agent': 'o-klik-min-github-trends',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
  });
  if (!response.ok) throw new Error(`Vyhledávání na GitHubu selhalo (HTTP ${response.status}).`);

  const result = await response.json();
  if (result?.incomplete_results !== false || !Array.isArray(result.items) || result.items.length > searchSize) {
    throw new Error('GitHub vrátil neúplná nebo neplatná data o projektech.');
  }

  return result.items.map((item) => {
    const repository = {
      id: item?.id,
      fullName: item?.full_name,
      description: typeof item?.description === 'string'
        ? item.description.replace(/[\p{Cc}\p{Cf}]/gu, ' ').trim().slice(0, 350) : '',
      stars: item?.stargazers_count,
    };
    if (item?.private !== false || item.archived !== false || item.fork !== false || !validRepository(repository)) {
      throw new Error('GitHub vrátil neplatný záznam o veřejném projektu.');
    }
    return repository;
  });
}

export async function collectGitHubTrends(previous, { fetcher = globalThis.fetch, token, now = new Date() } = {}) {
  validateArchive(previous);
  const checkedAt = now.toISOString();
  const day = pragueDay(checkedAt);
  if (Date.parse(previous.snapshots.at(-1)?.checkedAt) > +now) {
    throw new Error('Archiv již obsahuje novější kontrolu GitHubu.');
  }

  const recent = dayOffset(day, -60);
  const active = dayOffset(day, -90);
  const repositories = new Map();
  for (const topic of topics) {
    const base = `topic:${topic} is:public archived:false fork:false pushed:>=${active}`;
    for (const query of [`${base} stars:>=100`, `${base} created:>=${recent} stars:>=5`]) {
      const found = await searchRepositories(query, { fetcher, token });
      for (const repository of found) repositories.set(repository.id, repository);
    }
  }
  if (!repositories.size) throw new Error('GitHub při kontrole trendů nevrátil žádné projekty.');

  const firstDay = dayOffset(day, 1 - retentionDays);
  const snapshots = previous.snapshots.filter((snapshot) => snapshot.day < day);
  snapshots.push({ day, checkedAt, repositories: [...repositories.values()].sort((a, b) => a.id - b.id) });
  const comparison = latestComparison(snapshots);
  const retained = snapshots.filter((snapshot) => snapshot.day >= firstDay || snapshot === comparison?.start || snapshot === comparison?.end);
  return validateArchive({ version: 1, snapshots: retained });
}

async function updateArchive() {
  const archive = await collectGitHubTrends(await readArchive(), { token: process.env.GITHUB_TOKEN });
  const temporary = `${archiveFile}.${randomUUID()}.tmp`;
  try {
    await writeFile(temporary, JSON.stringify(archive, null, 2) + '\n', { flag: 'wx' });
    await rename(temporary, archiveFile);
  } finally {
    await rm(temporary, { force: true });
  }
  const latest = archive.snapshots.at(-1);
  console.log(`Pro trendy GitHubu ověřeno ${latest.repositories.length} projektů (${latest.day}).`);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) {
  updateArchive().catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
  });
}
