import { cp, lstat, mkdir, readFile, realpath, rm, writeFile } from 'node:fs/promises';
import { relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { seedTips } from '../src/tip-seeds.mjs';
import { readGitHubTrends } from './github-trends.mjs';
import { readPublicNews, readPublicSources } from './public-news.mjs';
import { readWeeklyEditions } from './weekly-editions.mjs';
import { readVideoGuides } from './video-guides.mjs';

const root = await realpath(fileURLToPath(new URL('../', import.meta.url)));
const publicDir = resolve(root, 'public');
const output = resolve(root, 'dist');
const outputData = resolve(output, 'data');
const [digest, sources, trends, videos, html] = await Promise.all([
  readPublicNews(), readPublicSources(), readGitHubTrends(), readVideoGuides(), readFile(resolve(publicDir, 'index.html'), 'utf8'),
]);
const weekly = await readWeeklyEditions(digest);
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
  writeFile(resolve(output, 'index.html'), pagesHtml),
  writeFile(resolve(output, '.nojekyll'), ''),
  writeJson('digest.json', digest),
  writeJson('weekly.json', weekly),
  writeJson('tips.json', { items: seedTips }),
  writeJson('sources.json', sources),
  writeJson('github-trends.json', trends),
  writeJson('video-guides.json', videos),
]);

console.log(`Pages build generated dist/ with ${digest.items.length} articles and ${seedTips.length} tips.`);
