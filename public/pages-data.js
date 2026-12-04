import { inNewsPeriod, newsPeriod } from './news-dates.js';

const pending = new Map();
const urls = {
  digest: new URL('./data/digest.json', import.meta.url),
  tips: new URL('./data/tips.json', import.meta.url),
  sources: new URL('./data/sources.json', import.meta.url),
  'github-trends': new URL('./data/github-trends.json', import.meta.url),
  'video-guides': new URL('./data/video-guides.json', import.meta.url),
  'daily-editorial': new URL('./data/daily-editorial.json', import.meta.url),
  'daily-status': new URL('./data/daily-status.json', import.meta.url),
};

function readData(name) {
  if (!pending.has(name)) {
    pending.set(name, fetch(urls[name], { cache: 'no-cache', headers: { Accept: 'application/json' } })
      .then(async (response) => {
        if (!response.ok) throw new Error('Zveřejněná data se nepodařilo načíst.');
        return response.json();
      })
      .catch((error) => { pending.delete(name); throw error; }));
  }
  return pending.get(name);
}

export async function pagesApi(path, { method = 'GET' } = {}) {
  const [route, query] = path.split('?');
  if (method === 'GET') {
    if (Object.hasOwn(urls, route)) return readData(route);
    if (route.startsWith('articles/')) {
      const { items, articleAliases } = await readData('digest');
      const id = decodeURIComponent(route.slice('articles/'.length));
      const canonical = articleAliases && Object.hasOwn(articleAliases, id) ? articleAliases[id] : id;
      const item = items.find((article) => article.id === canonical);
      if (item) return { item };
      throw Object.assign(new Error('Novinka už v archivu není.'), { status: 404 });
    }
    if (route === 'period') {
      const { items } = await readData('digest');
      const params = new URLSearchParams(query);
      const period = params.get('period') || '7d';
      const explicitRange = period === 'custom' || period === 'missed';
      const range = explicitRange ? { from: params.get('from'), to: params.get('to') } : newsPeriod(period);
      const since = Date.parse(params.get('since'));
      const filtered = items.filter((item) =>
        (period === 'all' || inNewsPeriod(item, range)) && (!Number.isFinite(since) || Date.parse(item.publishedAt) > since));
      const offset = Math.max(0, Number.parseInt(params.get('offset'), 10) || 0);
      const limit = 48;
      return {
        ...range, items: filtered.slice(offset, offset + limit), total: filtered.length,
        mode: filtered.length ? 'pages' : 'empty', nextOffset: offset + limit < filtered.length ? offset + limit : null,
      };
    }
  }
  throw Object.assign(new Error('Tato funkce vyžaduje místní server.'), { status: 404 });
}
