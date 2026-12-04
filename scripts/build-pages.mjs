import { copyFile, cp, lstat, mkdir, readFile, realpath, rm, writeFile } from 'node:fs/promises';
import { relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { dailyProvider } from '../public/daily.js';
import { seedTips } from '../src/tip-seeds.mjs';
import { readGitHubTrends } from './github-trends.mjs';
import { readPublicNews, readPublicSources } from './public-news.mjs';
import { readVideoGuides } from './video-guides.mjs';

const root = await realpath(fileURLToPath(new URL('../', import.meta.url)));
const publicDir = resolve(root, 'public');
const output = resolve(root, 'dist');
const outputData = resolve(output, 'data');
const promoFile = 'o-klik-min-promo-original.mp4';
const readDaily = name => readFile(resolve(root, 'data', name), 'utf8').then(JSON.parse).catch(error => {
  if (error.code === 'ENOENT') return null;
  throw error;
});
const [digest, sources, trends, videos, html, daily, status] = await Promise.all([
  readPublicNews(), readPublicSources(), readGitHubTrends(), readVideoGuides(), readFile(resolve(publicDir, 'index.html'), 'utf8'),
  readDaily('daily-editorial.json'), readDaily('daily-status.json'),
]);
const tips = (daily?.tips ?? []).map(item => ({
  id: item.id, title: item.title, summary: item.summary, benefit: item.summary, steps: item.steps,
  tools: [dailyProvider(item.platform)], verification: 'docs',
  source: { platform: 'guide', author: item.source || dailyProvider(item.platform), url: item.url, publishedAt: item.publishedAt },
}));
const dailyTipIds = new Set(tips.map(item => item.id));
const tipItems = [...tips, ...seedTips.filter(item => !dailyTipIds.has(item.id))];
const pagesHtml = html.replace('<head>', '<head>\n    <meta name="public-pages" content="true">');
if (pagesHtml === html) throw new Error('Public template must contain a head element.');

const existing = await lstat(output).catch((error) => {
  if (error.code !== 'ENOENT') throw error;
});
if (relative(root, output) !== 'dist' || existing && (!existing.isDirectory() || existing.isSymbolicLink())) {
  throw new Error('Expected dist to be a directory inside the project.');
}
await rm(output, { force: true, recursive: true });

await cp(publicDir, output, {
  recursive: true,
  filter: async (source) => {
    if (relative(publicDir, source).split(sep).some((part) => part.startsWith('.'))) return false;
    const info = await lstat(source);
    if (info.isSymbolicLink()) throw new Error(`Public assets cannot be symbolic links: ${source}`);
    return true;
  },
});
await mkdir(outputData, { recursive: true });

const writeJson = (name, value) => writeFile(resolve(outputData, name), JSON.stringify(value) + '\n');
await Promise.all([
  copyFile(resolve(root, 'media', promoFile), resolve(output, 'media', promoFile)),
  writeFile(resolve(output, 'index.html'), pagesHtml),
  writeFile(resolve(output, '.nojekyll'), ''),
  writeJson('digest.json', digest),
  writeJson('tips.json', { items: tipItems }),
  writeJson('sources.json', sources),
  writeJson('github-trends.json', trends),
  writeJson('video-guides.json', videos),
  writeJson('daily-editorial.json', daily ?? {}),
  writeJson('daily-status.json', status ?? {}),
]);

console.log(`Pages build generated dist/ with ${digest.items.length} articles and ${tipItems.length} tips.`);
