import { appendFile, readFile, rename, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { readPublicNews } from './public-news.mjs';
import { readVideoGuides, videoFeedCount } from './video-guides.mjs';

const data = 'data';
const baseline = process.env.DAILY_BASELINE_DIR;
const statusPath = join(data, 'daily-status.json');
const schedule = { timeZone: 'Europe/Prague', hour: 6, minute: 15, retryHour: 7, retryMinute: 25, lastRetryHour: 8, lastRetryMinute: 35 };
const areas = [
  ['NEWS_OUTCOME', 'Kontrola zdrojů novinek selhala.'],
  ['VIDEOS_OUTCOME', 'Kontrola videonávodů selhala.'],
  ['TRENDS_OUTCOME', 'Kontrola trendů na GitHubu selhala.'],
  ['EDITORIAL_OUTCOME', 'Redakční zpracování selhalo.'],
];

async function optionalJson(path) {
  try {
    return JSON.parse(await readFile(path, 'utf8'));
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
    return null;
  }
}

function countAdded(before = [], after = []) {
  const known = new Set(before.map(item => item.id));
  return new Set(after.filter(item => !known.has(item.id)).map(item => item.id)).size;
}

async function updateStatus() {
  if (!baseline) throw new Error('Chybí výchozí podklady pro výpočet výsledku běhu.');
  const checkedAt = new Date().toISOString();
  const [
    previousStatus, beforeNews, afterNews, beforeVideos, afterVideos,
    beforeEditorial, afterEditorial, sourceArchive, videoArchive,
  ] = await Promise.all([
    optionalJson(statusPath),
    readPublicNews({ archiveFile: join(baseline, 'news.json') }),
    readPublicNews(),
    readVideoGuides({ archivePath: join(baseline, 'video-guides.json') }),
    readVideoGuides(),
    optionalJson(join(baseline, 'daily-editorial.json')),
    optionalJson(join(data, 'daily-editorial.json')),
    optionalJson(join(data, 'news.json')),
    optionalJson(join(data, 'video-guides.json')),
  ]);
  const runUrl = process.env.GITHUB_RUN_ID && process.env.GITHUB_REPOSITORY
    ? `https://github.com/${process.env.GITHUB_REPOSITORY}/actions/runs/${process.env.GITHUB_RUN_ID}` : null;
  const counts = {
    news: countAdded(beforeNews.items, afterNews.items),
    videos: countAdded(beforeVideos.items, afterVideos.items),
    prompts: countAdded(beforeEditorial?.prompts, afterEditorial?.prompts),
    tips: countAdded(beforeEditorial?.tips, afterEditorial?.tips),
    features: countAdded(beforeEditorial?.features, afterEditorial?.features),
    worthClicking: countAdded(beforeEditorial?.picks, afterEditorial?.picks),
  };
  const failures = areas.filter(([key]) => process.env[key] === 'failure').map(([, message]) => message);
  const warnings = [...failures];
  if (process.env.NEWS_OUTCOME === 'success') {
    const failed = sourceArchive.sources.filter(source => !source.ok).length;
    if (failed) warnings.push(`Zdroje novinek s chybou: ${failed} z ${sourceArchive.sources.length}.`);
  }
  if (process.env.VIDEOS_OUTCOME === 'success' && videoArchive?.sources) {
    const checked = Object.values(videoArchive.sources).filter(source => source.checkedAt === videoArchive.checkedAt).length;
    const missed = videoFeedCount - checked;
    if (missed) warnings.push(`Některé kanály YouTube neodpověděly (${missed}).`);
  }
  const outcome = process.env.NEWS_OUTCOME === 'failure' ? 'error'
    : warnings.length ? 'partial' : 'success';
  const lastAttempt = {
    checkedAt, runUrl, outcome, counts, warnings,
    editor: afterEditorial?.editor ?? null, editorReason: afterEditorial?.editorReason ?? null,
  };
  const completed = process.env.NEWS_OUTCOME === 'success' && !failures.length;
  const lastSuccess = completed
    ? { checkedAt, runUrl, counts }
    : previousStatus?.lastSuccess ?? null;
  const status = { lastSuccess, lastAttempt, schedule };
  const temporary = statusPath + '.tmp';
  await writeFile(temporary, JSON.stringify(status, null, 2) + '\n');
  await rename(temporary, statusPath);

  const lines = [
    '### Denní aktualizace O klik míň',
    '',
    `- Novinky: ${counts.news}. Videa: ${counts.videos}. Prompty: ${counts.prompts}. Tipy: ${counts.tips}. Funkce: ${counts.features}. Stojí za klik: ${counts.worthClicking}.`,
    ...warnings.map(warning => '- ' + warning),
  ];
  console.log(lines.join('\n'));
  if (process.env.GITHUB_STEP_SUMMARY) await appendFile(process.env.GITHUB_STEP_SUMMARY, lines.join('\n') + '\n');
}

await updateStatus();
