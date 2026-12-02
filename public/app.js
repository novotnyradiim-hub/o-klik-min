import { prompts, workTips } from './content.js';
import { createProduct } from './product.js';
import { articlePlatforms, createMagazine, firstSentence, newsPeriods } from './magazine.js';
import { pagesApi } from './pages-data.js';
import { availabilityLabel, availabilitySummary } from './availability.js';
import { match } from './search-text.js';

const glyphs = {
  pulse: 'M2 12h5l3-7 4 14 3-7h5', home: 'm3 10 9-7 9 7v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z M9 21v-7h6v7',
  news: 'M5 5h14v14H5z M8 9h8 M8 13h8 M8 16h4', work: 'M3 8h18v13H3z M8 8V5h8v3 M3 13a27 27 0 0 0 18 0 M10 13h4',
  prompt: 'M4 5h16v13H8l-4 3z M8 9l2 2-2 2m4 0h4', radar: 'M12 12 20 4 M20 9a9 9 0 1 1-5-5 M16 12a4 4 0 1 1-4-4 M12 12h.01',
  bookmark: 'M6 4h12v17l-6-4-6 4z', search: 'M21 21l-5-5 M18 10.5A7.5 7.5 0 1 1 3 10.5a7.5 7.5 0 0 1 15 0',
  sun: 'M12 2v2m0 16v2m10-10h-2M4 12H2m17-7-2 2M7 17l-2 2m0-14 2 2m10 10 2 2 M17 12a5 5 0 1 1-10 0 5 5 0 0 1 10 0',
  moon: 'M20 14a8 8 0 0 1-10-10A8.5 8.5 0 1 0 20 14Z', monitor: 'M3 4h18v13H3z M8 21h8m-4-4v4',
  refresh: 'M20 10a8 8 0 1 0-.8 7 M20 4v6h-6', clock: 'M12 7v5l3 2 M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0',
  settings: 'M4 6h16M4 12h16M4 18h16 M8 4v4m8 2v4m-6 2v4', chevron: 'm9 6 6 6-6 6', down: 'm6 9 6 6 6-6', x: 'm6 6 12 12M18 6 6 18',
  spark: 'M12 2c1 6 4 9 10 10-6 1-9 4-10 10-1-6-4-9-10-10 6-1 9-4 10-10Z', layers: 'm12 3 9 5-9 5-9-5z M3 12l9 5 9-5 M3 16l9 5 9-5',
  video: 'M4 6h16v12H4z M10 9l5 3-5 3z', copy: 'M8 8h12v12H8z M5 16H4V4h12v1', check: 'm5 12 5 5L20 7',
  share: 'M12 15V3m-4 4 4-4 4 4 M7 11H4v10h16V11h-3', vote: 'M8 21H4V10h4z M8 11l4-8c2 0 3 1 3 3l-1 4h5a1 1 0 0 1 1 2l-2 7a2 2 0 0 1-2 2H8',
  link: 'M10 13a4 4 0 0 0 6 0l4-4a4 4 0 0 0-5.7-5.7l-2.2 2.2 M14 11a4 4 0 0 0-6 0l-4 4a4 4 0 0 0 5.7 5.7l2.2-2.2',
  feed: 'M4 11a9 9 0 0 1 9 9 M4 4a16 16 0 0 1 16 16 M4 20h.01', filter: 'M4 6h16l-6 7v6l-4 2v-8z',
  plus: 'M12 4v16M4 12h16', eye: 'M2 12s4-7 10-7 10 7 10 7-4 7-10 7-10-7-10-7z M15 12a3 3 0 1 1-6 0 3 3 0 0 1 6 0',
  grid: 'M4 4h6v6H4z M14 4h6v6h-6z M4 14h6v6H4z M14 14h6v6h-6z', lock: 'M6 10h12v11H6z M8 10V7a4 4 0 0 1 8 0v3',
  globe: 'M3 12h18 M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0 M12 3c-4 4-4 14 0 18 4-4 4-14 0-18', chatgpt: 'M12 2c2 4 6 6 9 7-1 6-4 10-9 13-5-3-8-7-9-13 3-1 7-3 9-7z M12 8v8m-4-4h8', claude: 'M12 3v18M4 8l16 8m-16 0 16-8M7 4l10 16M7 20 17 4',
  medal: 'm8 3 4 5 4-5 M12 21a7 7 0 1 1 0-14 7 7 0 0 1 0 14z M12 11l1 2 2 .3-1.5 1.5.4 2.2-1.9-1-1.9 1 .4-2.2L9 13.3l2-.3z', book: 'M12 6c-3-2-6-2-9-1v14c3-1 6-1 9 1 3-2 6-2 9-1V5c-3-1-6-1-9 1Zm0 0v14', compass: 'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0z M16 8l-2 6-6 2 2-6z', calendar: 'M3 5h18v16H3z M7 3v4m10-4v4M3 10h18', chart: 'M4 19h16 M6 16v-4m6 4V8m6 8V4',
};

const icon = (name, className = '') => `<svg class="icon ${className}" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${glyphs[name] || glyphs.spark}"></path></svg>`;
const categories = ['TOP novinky', 'ChatGPT a OpenAI', 'Claude a Anthropic', 'Gemini a Google', 'Microsoft Copilot', 'AI agenti', 'Prompty', 'Automatizace', 'AI programování', 'Obrázky a grafika', 'Video a hudba', 'Produktivita', 'Excel a kancelářské aplikace', 'Revit, AutoCAD, BIM a stavebnictví', 'Obchod a marketing', 'AI výzkum', 'Nové AI nástroje', 'AI zdarma', 'Zajímavosti a experimenty'];
const dimensions = { practical: 'Praktická využitelnost', innovation: 'Inovativnost a WOW efekt', time: 'Potenciální úspora času', work: 'Relevance pro práci', freshness: 'Aktuálnost' };
const defaultWeights = { practical: 30, innovation: 25, time: 20, work: 15, freshness: 10 };
const sorts = { score: 'Skóre přínosu', newest: 'Nejnovější', innovation: 'WOW efekt', practical: 'Praktická využitelnost', time: 'Potenciální úspora času' };
const statuses = { released: 'Vydáno', rolling_out: 'Postupné zavádění', announced: 'Oznámeno', experimental: 'Experiment', rumor: 'Neověřený únik', leak: 'Neověřený únik', speculation: 'Spekulace', unknown: 'Stav se ověřuje' };
const kinds = { news: 'Novinka', video: 'Video', tool: 'Nástroj', feature: 'Funkce' };
const nav = [['prehled', 'Novinky'], ['tipy', 'Tipy a triky'], ['rozsireni', 'Rozšíření'], ['github', 'GitHub'], ['videa', 'Video návody']];
const mainViews = { home: 'home', prehled: 'news', tipy: 'tips', rozsireni: 'extensions', github: 'github', videa: 'videos', novinka: 'article', tyden: 'article' };
const magazinePlatforms = ['all', 'chatgpt', 'claude'];
const publicPages = document.querySelector('meta[name="public-pages"]') !== null;
const workProfiles = {
  'Technický specialista': ['Revit, AutoCAD, BIM a stavebnictví', 'Excel a kancelářské aplikace', 'Automatizace'],
  Projektant: ['Revit, AutoCAD, BIM a stavebnictví', 'Obrázky a grafika', 'Automatizace'],
  Obchodník: ['Obchod a marketing', 'Produktivita', 'Microsoft Copilot'], Marketing: ['Obchod a marketing', 'Obrázky a grafika', 'Video a hudba'],
  Administrativa: ['Excel a kancelářské aplikace', 'Automatizace', 'Produktivita'], Manažer: ['Produktivita', 'Microsoft Copilot', 'AI agenti'],
  'IT a vývojář': ['AI programování', 'AI agenti', 'Automatizace'], 'AI nadšenec': ['AI výzkum', 'Zajímavosti a experimenty', 'Nové AI nástroje'],
};

const part = (value) => encodeURIComponent(String(value));
const escape = (value) => String(value ?? '').replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]));
const list = (value) => Array.isArray(value) ? value : [];
const cap = (text) => text.charAt(0).toLocaleUpperCase('cs') + text.slice(1);
const isDate = (value) => value && Number.isFinite(new Date(value).valueOf());
const date = (value, options = {}) => isDate(value) ? new Intl.DateTimeFormat('cs-CZ', { dateStyle: 'medium', timeZone: 'Europe/Prague', ...options }).format(new Date(value)) : '—';
const time = (value) => isDate(value) ? new Intl.DateTimeFormat('cs-CZ', { hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Prague' }).format(new Date(value)) : '—';
const searchable = (query, values) => match(query).trim().split(/\s+/).every((word) => match(values.join(' ')).includes(word));
const safeUrl = (value) => {
  try { const url = new URL(value); return ['http:', 'https:'].includes(url.protocol) && !url.username && !url.password ? url.href : ''; }
  catch { return ''; }
};
const safeHttpsUrl = (value) => { const url = safeUrl(value); return url.startsWith('https://') ? url : ''; };

function fromStorage(key, fallback) {
  try { return JSON.parse(localStorage.getItem(`ai-pulse:${key}`)) ?? fallback; } catch { return fallback; }
}

function save(key, value) {
  try { localStorage.setItem(`ai-pulse:${key}`, JSON.stringify(value)); } catch { /* Device storage may be disabled. */ }
}

const state = {
  publicPages,
  digest: null, community: { votes: {}, weekly: [] }, error: '', loading: true, refreshing: false, route: 'home', routeId: '',
  search: '', category: '', kind: '', sort: fromStorage('sort', 'score'), promptSearch: '', promptCategory: '', workCategory: '',
  magazinePlatform: fromStorage('magazine-platform', 'all'), magazineNewsPlatform: fromStorage('magazine-news-platform', fromStorage('magazine-platform', 'all')),
  magazineSort: fromStorage('magazine-sort', publicPages ? 'newest' : 'score') === 'newest' ? 'newest' : 'score', magazinePeriod: 'all', magazineLimit: 12,
  tips: null, tipsLoading: false, tipsError: false, tipsOther: fromStorage('tips-other', false) === true,
  githubTrends: null, githubTrendsLoading: false, githubTrendsError: false,
  weekly: null, weeklyLoading: false, weeklyError: false,
  videoGuides: null, videosLoading: false, videosError: false, videosSort: 'newest',
  articleReturn: null, theme: fromStorage('theme', 'dark'), weights: { ...defaultWeights, ...fromStorage('weights', {}) }, followed: list(fromStorage('followed', [])),
  workProfile: fromStorage('workProfile', ''),
  saved: new Set(list(fromStorage('saved', []))), read: new Set(list(fromStorage('read', []))), promptSaved: new Set(list(fromStorage('prompt-saved', []))),
  voted: new Set(list(fromStorage('voted', []))), cachedArticles: new Map(), pendingDetails: new Set(), missingDetails: new Set(),
  sources: null, adminKey: '', adminSources: null, adminReports: null, adminError: '', selectedSource: '', promptValues: {}, darkMedia: matchMedia('(prefers-color-scheme: dark)'),
};
if (!magazinePlatforms.includes(state.magazinePlatform)) state.magazinePlatform = 'all';
if (![...magazinePlatforms, 'other'].includes(state.magazineNewsPlatform)) state.magazineNewsPlatform = 'all';

const toolbar = document.querySelector('#topbar');
const main = document.querySelector('#obsah');
const footer = document.querySelector('#footer');
const modal = document.querySelector('#modal');
const toast = document.querySelector('#toast');
let toastTimeout;

async function api(path, options = {}) {
  if (publicPages) return pagesApi(path, options);
  const { body, ...rest } = options;
  const response = await fetch(`/api/${path}`, { ...rest, headers: { Accept: 'application/json', ...(body ? { 'Content-Type': 'application/json' } : {}), ...rest.headers }, ...(body ? { body: JSON.stringify(body) } : {}) });
  const data = await response.json().catch(() => null);
  if (!response.ok || !data) {
    const error = new Error(typeof data?.message === 'string' ? data.message : typeof data?.error === 'string' ? data.error : 'Požadavek se nepodařilo dokončit.');
    error.status = response.status;
    error.retryAfter = Number(response.headers.get('Retry-After')) || 0;
    throw error;
  }
  return data;
}

function theme() {
  if (!['auto', 'light', 'dark'].includes(state.theme)) state.theme = 'dark';
  document.documentElement.dataset.theme = state.theme;
  const dark = state.theme === 'dark' || state.theme === 'auto' && state.darkMedia.matches;
  document.querySelector('meta[name="theme-color"]').content = dark ? '#101019' : '#f6f5f1';
}

function toastMessage(message) {
  clearTimeout(toastTimeout);
  toast.textContent = message;
  toast.hidden = false;
  toastTimeout = setTimeout(() => { toast.hidden = true; }, 4300);
}

function go(route, id = '') {
  const hash = `#${route}${id ? `/${part(id)}` : ''}`;
  if (location.hash === hash) return routeChanged();
  location.hash = hash;
}

function routeChanged(focus = true) {
  if (location.hash === '#obsah') { main.focus(); return; }
  const [route, encoded] = (location.hash === '#novinky-vydani' ? '#prehled' : location.hash).slice(1).split('/');
  const previous = state.route;
  const previousId = state.routeId;
  state.route = Object.hasOwn(pages, route) || Object.hasOwn(product.pages, route) ? route : 'home';
  try { state.routeId = decodeURIComponent(encoded || ''); } catch { state.routeId = ''; }
  const changed = state.route !== previous || previousId !== state.routeId;
  if (changed && state.route === 'novinka' && state.routeId && previous !== 'novinka') {
    state.articleReturn = { id: state.routeId, route: previous, routeId: previousId, scroll: window.scrollY };
  }
  const back = state.articleReturn;
  const returning = changed && previous === 'novinka' && back?.id === previousId && back.route === state.route && back.routeId === state.routeId;
  if (changed && modal.open) modal.close();
  render();
  if (changed) window.scrollTo({ top: returning ? back.scroll : 0, behavior: 'instant' });
  if (focus) {
    const restoredLink = returning && [...main.querySelectorAll('a[href]')].find((item) => item.hash === storyLink({ id: previousId }));
    (restoredLink || main).focus({ preventScroll: true });
  }
  if (state.route === 'novinka' && state.routeId) void loadArticle(state.routeId);
  if (publicPages && ['home', 'tyden'].includes(state.route) && !state.weekly) void loadWeekly();
  if (state.route === 'zdroje' && !state.sources) void loadSources();
  if ((state.route === 'tipy' && (changed || !state.tips)) || (state.route === 'home' && !state.tips)) void loadTips();
  if (state.route === 'github' && !state.routeId && !state.githubTrends) void loadGitHubTrends();
  if (['videa', 'home'].includes(state.route) && !state.videoGuides) void loadVideos();
  product.route();
}

function renderShell() {
  const activeSection = ['prehled', 'novinka', 'novinky', 'obdobi', 'pet-minut', 'tyden'].includes(state.route) ? 'prehled'
    : ['tipy', 'prompty', 'prace'].includes(state.route) ? 'tipy'
    : ['rozsireni', 'radar'].includes(state.route) ? 'rozsireni'
    : ['github', 'videa'].includes(state.route) ? state.route : '';
  document.body.dataset.page = state.route;
  if (!toolbar.firstElementChild) {
    toolbar.innerHTML = `<div class="brand-header-inner" id="home"><a class="brand-wordmark" href="#home" aria-label="O klik míň, úvod"><img class="brand-mark" src="./icon.svg" width="32" height="32" alt=""><span>O klik míň</span></a>
      <nav class="brand-nav" aria-label="Hlavní navigace">${nav.map(([key, label]) => `<a href="#${key}">${label}</a>`).join('')}</nav>
      <div class="brand-header-actions"><button class="icon-button bare" type="button" data-action="site-search" aria-haspopup="dialog" aria-label="Hledat na webu" title="Hledat na webu">${icon('search')}</button><a class="icon-button bare" href="#ulozene" aria-label="Oblíbené" title="Oblíbené">${icon('bookmark')}</a></div></div>`;
  }
  toolbar.querySelectorAll('.brand-nav a').forEach((link) => {
    if (link.hash === `#${activeSection}`) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
  });
  const savedLink = toolbar.querySelector('.brand-header-actions a');
  if (state.route === 'ulozene') savedLink.setAttribute('aria-current', 'page');
  else savedLink.removeAttribute('aria-current');
  const themeLabel = { auto: 'Podle systému', light: 'Světlý režim', dark: 'Tmavý režim' }[state.theme];
  footer.innerHTML = `<div class="brand-footer-inner"><a class="brand-footer-name" href="#home">O klik míň</a><nav aria-label="Další možnosti"><a href="#novinky">Archiv</a><a href="#ulozene">Oblíbené</a><a href="#zdroje">Zdroje</a>${publicPages ? '' : '<a href="#sprava">Správa zdrojů</a>'}<button class="text-button" type="button" data-action="preferences">Nastavení</button><button class="text-button" type="button" data-action="theme" title="${themeLabel}" aria-label="Změnit vzhled. ${themeLabel}">Vzhled</button></nav></div>`;
}

function revealActive(container, active) {
  if (!container || !active) return;
  const outer = container.getBoundingClientRect();
  const inner = active.getBoundingClientRect();
  if (inner.left < outer.left) container.scrollLeft += inner.left - outer.left - 4;
  else if (inner.right > outer.right) container.scrollLeft += inner.right - outer.right + 4;
}

const modern = () => list(state.digest?.items);
const canonicalArticleId = (id) => {
  const aliases = state.digest?.articleAliases;
  return aliases && Object.hasOwn(aliases, id) ? aliases[id] : id;
};
const lookup = (id) => state.cachedArticles.get(id) || modern().find(item => item.id === canonicalArticleId(id));
const savedArticleKeys = (id) => [...state.saved].filter(key => canonicalArticleId(key) === canonicalArticleId(id));
const articleSaved = (id) => savedArticleKeys(id).length > 0;

const hasCustomWeights = () => Object.keys(dimensions).some((key) => Number(state.weights[key]) !== defaultWeights[key]);

function maximumScore(item) {
  const statusCap = ['leak', 'speculation'].includes(item.status) ? 39 : item.status === 'unknown' ? 72 : 100;
  const trustCap = item.trust < 45 ? 49 : item.trust < 65 ? 69 : 100;
  return Math.min(statusCap, trustCap);
}

function score(item) {
  const base = Number(item.score) || 0;
  if (!hasCustomWeights() || !item.dimensions) return base;
  const allKeys = Object.keys(dimensions);
  const totalWeight = allKeys.reduce((total, key) => total + Number(state.weights[key] || 0), 0);
  if (!totalWeight) return base;
  const personalRaw = allKeys.reduce((total, key) => total + (Number(item.dimensions[key]) || 0) * Number(state.weights[key] || 0), 0) / totalWeight;
  return Math.min(Math.round(personalRaw), maximumScore(item));
}

const hasStoryScore = (item) => !publicPages || Number.isFinite(item.score);
const storyScore = (item) => hasStoryScore(item)
  ? `<span class="score" aria-label="Skóre přínosu ${score(item)} ze 100">${score(item)}</span>`
  : '<span class="meta">Bez hodnocení</span>';

function ranked(items, sort = 'score') {
  const dateOrder = (a, b) => (Date.parse(b.publishedAt) || 0) - (Date.parse(a.publishedAt) || 0);
  const profileTopics = workProfiles[state.workProfile] || [];
  const relevant = (item) => list(item.categories).reduce((total, key) => total + Number(state.followed.includes(key)) + Number(profileTopics.includes(key)) + Number(categories.slice(1, 3).includes(key)) * .5, 0);
  const rankScore = (item) => hasStoryScore(item) ? Math.min(score(item) + Math.min(5, relevant(item) * 2), maximumScore(item)) : -1;
  const dimensionScore = (item) => Math.min(Number(item.dimensions?.[sort]) || 0, maximumScore(item));
  return [...items].sort((a, b) => {
    if (sort === 'newest') return dateOrder(a, b);
    if (sort !== 'score') return dimensionScore(b) - dimensionScore(a) || score(b) - score(a) || dateOrder(a, b);
    return rankScore(b) - rankScore(a) || dateOrder(a, b);
  });
}

const daily = () => {
  const now = Date.now();
  return ranked(modern().filter((item) => item.origin !== 'editorial' && Date.parse(item.publishedAt) >= now - 86400000 && Date.parse(item.publishedAt) <= now));
};
const top = () => daily().slice(0, 5);
const sourceName = (item) => list(item.sources)[0]?.name || 'O klik míň';

function cardHeading(title, caption = '', href = '', hrefLabel = 'Zobrazit vše') {
  return `<div class="section-heading"><div><h2>${escape(title)}</h2>${caption ? `<p>${escape(caption)}</p>` : ''}</div>${href ? `<a class="text-link" href="${href}">${hrefLabel}</a>` : ''}</div>`;
}

function titleBlock(kicker, title, description = '', action = '') {
  return `<div class="page-heading"><div>${kicker ? `<div class="eyebrow">${escape(kicker)}</div>` : ''}<h1>${escape(title)}</h1>${description ? `<p>${escape(description)}</p>` : ''}</div>${action}</div>`;
}

function empty(title, detail, action = '', glyph = 'news') {
  return `<div class="empty"> <span class="tile-icon neutral">${icon(glyph)}</span><div><h3>${escape(title)}</h3><p>${escape(detail)}</p>${action}</div></div>`;
}

const storyLink = (item) => `#novinka/${part(item.id)}`;

function storyRow(item, index = null) {
  return `<li class="story-row ${state.read.has(item.id) ? 'is-read' : ''}">${index === null ? '' : `<span class="row-index">${String(index + 1).padStart(2, '0')}</span>`}<div class="story-row-content"><a href="${storyLink(item)}">${escape(item.title)}</a><div class="meta">${escape(sourceName(item))}<span>·</span>${escape(date(item.publishedAt))}${state.read.has(item.id) ? '<span>· Přečteno</span>' : ''}</div></div>${storyScore(item)}</li>`;
}

function notice() {
  if (state.error) return `<div class="notice" role="status">${icon('refresh')} <span>${escape(state.error)}</span><button class="text-button" data-action="retry">Zkusit znovu</button></div>`;
  const health = state.digest?.sourceHealth;
  if (!publicPages && state.digest?.editorReady === false && modern().length) return `<div class="notice" role="status">${icon('news')} <span>Čtete redakční archiv. Automatické české vydání čeká na připojení AI editora.</span><a class="text-link" href="#zdroje">Stav zdrojů</a></div>`;
  if (health?.total && Number(health.ok) < Number(health.total) && ['partial', 'error'].includes(state.digest?.lastRunStatus)) return `<div class="notice" role="status">${icon('feed')} <span>Dostupné zdroje ${escape(health.ok)} z ${escape(health.total)}. Zobrazujeme poslední uložené vydání.</span><a class="text-link" href="#zdroje">Stav zdrojů</a></div>`;
  if (state.digest?.mode === 'editorial' && modern().length) return `<div class="notice" role="status">${icon('news')} <span>Archiv obsahuje redakčně zpracované zprávy z originálních zdrojů. Automatické vydání čeká na první sběr.</span><a class="text-link" href="#novinky">Otevřít archiv</a></div>`;
  return '';
}

function compact() {
  const todays = top();
  const fallback = () => publicPages ? ranked(modern(), 'newest') : ranked(modern().filter((item) => item.origin === 'editorial'));
  const items = todays.length ? todays : fallback().slice(0, 5);
  const brief = todays.length ? product.todayBrief : null;
  const label = todays.length ? 'Denní briefing' : publicPages ? 'Poslední dostupné novinky' : 'Redakční archiv';
  const caption = todays.length ? 'Výběr až pěti novinek za posledních 24 hodin.'
    : publicPages ? 'Pět nejnovějších zpráv z archivu.' : 'Krátký výběr zpráv z posledního redakčního vydání.';
  return `${titleBlock(label, 'Mám jen 5 minut', caption)}${brief ? `<section class="panel period-brief"><div class="mini-label">Souhrn AI editora</div><h2>${escape(brief.title)}</h2><p>${escape(brief.summary)}</p>${brief.recommendation ? `<div class="example"><strong>Co zkusit</strong><p>${escape(brief.recommendation)}</p></div>` : ''}</section>` : ''}<section class="panel compact">${items.length ? items.map((item) => `<article class="compact-story">${storyScore(item)}<div><h2><a href="${storyLink(item)}">${escape(item.title)}</a></h2><p>${escape(item.summary)}</p>${item.importance ? `<p class="compact-why">${escape(item.importance)}</p>` : ''}<div class="meta">${escape(sourceName(item))} · ${escape(date(item.publishedAt))}</div></div></article>`).join('') : empty('Na dnešním vydání pracujeme', 'Po aktualizaci se tady objeví krátký přehled dne.', '<a class="text-link" href="#prompty">Tipy v knihovně promptů</a>')}</section>`;
}

function storyCard(item) {
  const rawImage = typeof item.image === 'string' ? item.image : item.image?.url;
  const image = safeUrl(rawImage);
  const label = kinds[item.kind] || 'Novinka';
  return `<article class="panel news-card">
    ${image ? `<img class="article-image" src="${escape(image)}" alt="" decoding="async" loading="lazy" referrerpolicy="no-referrer">` : ''}
    <div class="news-card-top"><span class="tag">${escape(list(item.categories)[0] || label)}</span><button class="icon-button bare" data-action="save" data-id="${escape(item.id)}" aria-label="${articleSaved(item.id) ? 'Odebrat z uložených' : 'Uložit novinku'}" aria-pressed="${articleSaved(item.id)}">${icon('bookmark')}</button></div>
    <h2><a href="${storyLink(item)}">${escape(item.title)}</a></h2><p>${escape(firstSentence(item.importance || item.summary || item.application))}</p>
    ${availabilityLabel(item) ? `<span class="mag-availability-tag">${escape(availabilityLabel(item))}</span>` : ''}
    <div class="news-card-bottom"><div class="meta">${escape(sourceName(item))}<span>·</span>${escape(date(item.publishedAt))}${state.read.has(item.id) ? '<span>· Přečteno</span>' : ''}</div>${storyScore(item)}</div></article>`;
}

function filters(id, label, query, placeholder, selectors) {
  return `<div class="filters"><label class="search-field">${icon('search')}<span class="sr-only">${label}</span><input type="search" id="${id}" value="${escape(query)}" placeholder="${escape(placeholder)}" autocomplete="off"></label>${selectors.map(([key, title, first, values, active]) => `<label class="select-field"><span class="sr-only">${escape(title)}</span><select id="${key}" aria-label="${escape(title)}">${first ? `<option value="">${escape(first)}</option>` : ''}${values.map(([value, name]) => `<option value="${escape(value)}" ${value === active ? 'selected' : ''}>${escape(name)}</option>`).join('')}</select>${icon('down')}</label>`).join('')}</div>`;
}

function archiveResults() {
  const kind = state.routeId === 'video' ? 'video' : state.kind;
  const items = ranked(modern().filter((item) => {
    if (kind && item.kind !== kind || state.category && !list(item.categories).includes(state.category)) return false;
    return searchable(state.search, [item.title, item.summary, item.detail, item.application, ...list(item.categories), ...list(item.sources).map((source) => source.name)]);
  }), sorts[state.sort] ? state.sort : 'score');
  return items.length ? `<p class="result-count" role="status">${items.length} položek</p><div class="card-grid">${items.map(storyCard).join('')}</div>` : `<div class="panel">${empty(state.search || state.category || kind ? 'Žádné odpovídající novinky' : 'Archiv se plní', state.search || state.category || kind ? 'Upravte hledání nebo výběr kategorie.' : 'Zpracované zprávy se v archivu objeví po aktualizaci.', '', 'search')}</div>`;
}

function archive() {
  const video = state.routeId === 'video';
  return `${titleBlock('Archiv', video ? 'AI videa' : 'Všechny novinky', 'Hledejte v českých souhrnech, kategoriích a zdrojích.')}
    ${notice()}${filters('archive-search', 'Hledat novinky', state.search, 'Hledat v novinkách', [
      ['archive-category', 'Kategorie novinek', 'Všechny kategorie', categories.map((item) => [item, item]), state.category],
      ['archive-kind', 'Typ obsahu', 'Všechny typy', Object.entries(kinds), video ? 'video' : state.kind], ['archive-sort', 'Seřadit podle', '', Object.entries(sorts), state.sort],
    ])}<div id="results">${archiveResults()}</div>`;
}

const weeklyLink = (edition) => `#tyden/${part(edition.from)}`;
const weeklyRange = (edition) => `${date(edition.from)} – ${date(edition.to)}`;
const currentEdition = () => state.routeId
  ? state.weekly?.items.find(edition => edition.from === state.routeId)
  : state.weekly?.items[0];
const weeklyEntries = (edition) => [
  ...edition.news.map(item => ({ ...item, href: storyLink(item) })),
  ...(edition.tip ? [{ ...edition.tip, href: `#tipy/${part(edition.tip.id)}`, tip: true }] : []),
];

function weeklyPage() {
  const back = `<a class="text-link back-link mag-back" href="#home">${icon('chevron')} Zpět na úvod</a>`;
  const edition = currentEdition();
  const heading = '<h1>Týden za 3 minuty</h1>';
  if (!edition) {
    const message = publicPages && !state.weekly && !state.weeklyError ? 'Načítám týdenní vydání…'
      : state.weeklyError ? 'Vydání se nepodařilo načíst. <button class="text-button" type="button" data-action="retry-weekly">Zkusit znovu</button>'
      : state.routeId ? 'Týdenní vydání se nepodařilo najít.' : 'První týdenní vydání zatím není k dispozici.';
    return `<article class="mag-detail">${back}<header class="mag-detail-head">${heading}</header>
      <p class="mag-empty" role="status">${message}</p>
      ${state.weekly?.items.length ? '<a class="text-link" href="#tyden">Otevřít nejnovější vydání</a>' : ''}</article>`;
  }
  const earlier = state.weekly.items.filter(item => item !== edition);
  return `<article class="mag-detail mag-weekly">${back}
    <header class="mag-detail-head">${heading}<p>${escape(weeklyRange(edition))}</p>
      <p class="meta">Vydáno <time datetime="${escape(edition.publishedAt)}">${escape(date(edition.publishedAt))}</time></p>
      ${edition.intro ? `<p>${escape(edition.intro)}</p>` : ''}</header>
    <div class="mag-detail-actions"><button class="button mag-secondary" type="button" data-action="copy-weekly">${icon('copy')} Zkopírovat souhrn</button></div>
    ${weeklyEntries(edition).map(item => `<section class="mag-detail-section">
      ${item.tip ? '<p class="meta">Praktický tip</p>' : ''}
      <h2><a href="${item.href}">${escape(item.title)}</a></h2><p>${escape(item.why)}</p></section>`).join('')}
    ${earlier.length ? `<details class="mag-steps"><summary>Další vydání ${icon('down')}</summary>
      <ul class="source-links">${earlier.map(item => `<li><a class="text-link" href="${weeklyLink(item)}">${escape(weeklyRange(item))}</a></li>`).join('')}</ul></details>` : ''}
  </article>`;
}

async function copyWeekly() {
  const edition = currentEdition();
  if (!edition) return;
  const absolute = (hash) => new URL(hash, location.href).href;
  const sections = [
    `Týden za 3 minuty · ${weeklyRange(edition)}
Vydáno ${date(edition.publishedAt)}
${absolute(weeklyLink(edition))}`,
    edition.intro,
    ...weeklyEntries(edition).map(item => `${item.tip ? 'Praktický tip · ' : ''}${item.title}
${item.why}
${absolute(item.href)}`),
  ].filter(Boolean);
  const summary = sections.join('\n\n');
  if (await copyText(summary)) toastMessage('Souhrn je zkopírovaný.');
  else showDialog('Zkopírovat souhrn', `<label>Text souhrnu<textarea rows="9" readonly>${escape(summary)}</textarea></label>`);
}

function exerciseBlock(exercise, articleId) {
  const links = [exercise.source, exercise.input].filter(link => safeHttpsUrl(link?.url));
  const related = exercise.related;
  const relatedRoute = related?.type === 'work' ? 'prace' : related?.type === 'tip' ? 'tipy' : '';
  return `<section class="mag-detail-section mag-exercise">
    <h2>Vyzkoušej za ${escape(exercise.minutes)} minut</h2>
    <p>${escape(exercise.task)}</p>
    <p><strong>Co potřebuješ</strong> · ${escape(exercise.needs)}</p>
    <ol class="steps">${exercise.steps.map(step => `<li>${escape(step)}</li>`).join('')}</ol>
    ${exercise.prompt ? `<details class="mag-steps"><summary>Zobrazit prompt ${icon('down')}</summary><pre class="mag-tip-prompt">${escape(exercise.prompt)}</pre></details>
      <button class="button mag-secondary" type="button" data-action="copy-exercise" data-id="${escape(articleId)}">${icon('copy')} Zkopírovat prompt</button>` : ''}
    <p><strong>Co zkontrolovat</strong> · ${escape(exercise.check)}</p>
    <ul class="source-links">${links.map(link => `<li><a class="text-link" href="${escape(safeHttpsUrl(link.url))}" target="_blank" rel="noopener noreferrer">${escape(link.label)}</a></li>`).join('')}
      ${relatedRoute ? `<li><a class="text-link" href="#${relatedRoute}/${part(related.id)}">Navazující postup</a></li>` : ''}</ul>
  </section>`;
}

function articleAvailability(item) {
  const info = item.availabilityInfo;
  const summary = availabilitySummary(item);
  const fields = [
    ['Oznámeno', info?.announcedAt], ['Zpřístupněno', info?.releasedAt], ['Zavádění od', info?.rolloutAt],
  ].filter(([, value]) => isDate(value));
  const source = safeHttpsUrl(info?.sourceUrl);
  return `<div class="mag-article-availability">
    <p><strong>Dostupnost</strong> · ${escape(summary)}
      ${source ? `<a class="text-link" href="${escape(source)}" target="_blank" rel="noopener noreferrer">Ověřit u zdroje</a>` : ''}</p>
    ${fields.length ? `<dl>${fields.map(([label, day]) => `<div><dt>${label}</dt><dd><time datetime="${escape(day)}">${escape(date(day))}</time></dd></div>`).join('')}</dl>` : ''}
  </div>`;
}

function article() {
  const item = lookup(state.routeId);
  const returning = state.articleReturn?.id === state.routeId ? state.articleReturn : null;
  const backHref = returning ? `#${returning.route}${returning.routeId ? `/${part(returning.routeId)}` : ''}` : '#prehled';
  const back = `<a class="text-link back-link mag-back" href="${escape(backHref)}">${icon('chevron')} ${returning ? 'Zpět na přehled' : 'Všechny novinky'}</a>`;
  if (!item) {
    const loading = state.pendingDetails.has(state.routeId) || !state.missingDetails.has(state.routeId) && Boolean(state.routeId);
    return `${back}${loading ? skeleton() : `<div class="panel">${empty('Novinku se nepodařilo načíst', 'Zkontrolujte odkaz nebo ji vyhledejte v archivu.', '<a class="text-link" href="#novinky">Otevřít archiv</a>')}</div>`}`;
  }
  const image = safeUrl(typeof item.image === 'string' ? item.image : item.image?.url);
  const sources = list(item.sources).filter((source) => safeUrl(source.url))
    .sort((first, second) => Number(Boolean(second.official)) - Number(Boolean(first.official)));
  const docs = safeUrl(item.feature?.docUrl || item.feature?.documentationUrl || item.feature?.officialUrl);
  const votes = magazine.votesFor(item.id);
  const scoreCopy = hasStoryScore(item) ? item.scoreReason || 'Hodnocení zohledňuje praktickou hodnotu, inovativnost, úsporu času, přínos pro práci a aktuálnost.' : '';
  const sourceType = item.sourceType === 'community' ? 'Komunitní tip'
    : item.sourceType === 'official' || sources.some((source) => source.official) ? 'Oficiální oznámení' : 'Komunitní zdroj';
  const changeCopy = (item.summary || item.novelty || item.detail || item.importance || '').trim();
  const change = firstSentence(changeCopy);
  const details = [
    ['Publikováno', date(item.publishedAt)], ['Datum události', isDate(item.eventDate) && date(item.eventDate) !== date(item.publishedAt) ? date(item.eventDate) : ''],
    ['Stav', statuses[item.status] || 'Stav se ověřuje'], ['Podmínky dostupnosti', item.availabilityInfo?.summary && item.availability !== item.availabilityInfo.summary ? item.availability : ''], ['Cena nebo tarif', item.feature?.tariff || item.pricing || 'Neověřeno'],
    ['Důvěryhodnost', typeof item.trust === 'number' ? `${item.trust} / 100` : item.trust || 'Neověřeno'], ['Míra ověření', item.verification || 'Neověřeno'],
  ];
  const exercise = item.tryIt?.steps?.length && safeHttpsUrl(item.tryIt.source?.url) ? item.tryIt : null;
  const sections = [
    ['K čemu se to hodí', item.importance],
    ['Příklad z praxe', !exercise && (item.application || item.feature?.howTo)],
    ['Jak to vyzkoušet', !exercise && item.application && item.feature?.howTo !== item.application ? item.feature?.howTo : ''],
  ].filter(([, copy]) => typeof copy === 'string' && copy.trim() && copy !== changeCopy);
  const extra = [...new Set([changeCopy.slice(change.length).trim(), item.novelty, item.detail])]
    .filter((copy) => copy && copy !== changeCopy && !sections.some(([, shown]) => shown === copy));
  return `<article class="mag-detail">${back}
    <header class="mag-detail-head"><div class="mag-card-meta">${magazine.storyLabels(item)}<time datetime="${escape(item.publishedAt)}">${escape(date(item.publishedAt))}</time><span class="mag-card-status">${sourceType}</span></div><h1>${escape(item.title)}</h1>${change ? `<p>${escape(change)}</p>` : ''}${articleAvailability(item)}</header>
    <div class="mag-detail-actions"><button class="button mag-secondary" type="button" data-action="vote" data-id="${escape(item.id)}" ${publicPages ? 'aria-describedby="local-vote-note"' : ''} aria-pressed="${state.voted.has(item.id)}">${icon('vote')} Užitečné ${publicPages ? '' : `<span class="small-count">${votes}</span>`}</button><button class="button mag-secondary" type="button" data-action="save" data-id="${escape(item.id)}" aria-pressed="${articleSaved(item.id)}">${icon('bookmark')} ${articleSaved(item.id) ? 'Uloženo' : 'Uložit'}</button><button class="button mag-secondary" type="button" data-action="share" data-id="${escape(item.id)}">${icon('share')} Sdílet</button>${publicPages ? '<span class="meta" id="local-vote-note">Hodnocení se ukládá v tomto prohlížeči.</span>' : ''}</div>
    ${image ? `<img class="article-image detail-image" src="${escape(image)}" alt="" referrerpolicy="no-referrer">` : ''}
    <div class="mag-detail-grid">
      <div class="mag-detail-content">${sections.map(([heading, copy]) => `<section class="mag-detail-section"><h2>${heading}</h2><p>${escape(copy)}</p></section>`).join('')}
        ${exercise ? exerciseBlock(exercise, item.id) : ''}
        ${extra.length ? `<details class="mag-steps"><summary>Další podrobnosti ${icon('down')}</summary>${extra.map((copy) => `<p>${escape(copy)}</p>`).join('')}</details>` : ''}
        ${sources.length || docs ? `<section class="mag-detail-section mag-detail-sources"><h2>Původní zdroje</h2><ul class="source-links">${sources.map((source) => `<li><a class="text-link mag-source-link" href="${escape(safeUrl(source.url))}" target="_blank" rel="noopener noreferrer">${icon('link')} ${escape(source.name || new URL(source.url).hostname)}</a>${source.official ? '<span class="tag">Oficiální zdroj</span>' : ''}</li>`).join('')}${docs && !sources.some((source) => safeUrl(source.url) === docs) ? `<li><a class="text-link mag-source-link" href="${escape(docs)}" target="_blank" rel="noopener noreferrer">${icon('link')} Oficiální dokumentace</a></li>` : ''}</ul></section>` : ''}
      </div>
      <aside class="mag-detail-aside"><section class="mag-detail-section mag-detail-score">${magazine.scoreMarkup(item)}${scoreCopy ? `<p>${escape(scoreCopy)}</p>` : ''}${hasStoryScore(item) && hasCustomWeights() ? '<p class="meta">Skóre používá vaše nastavené váhy.</p>' : ''}${item.dimensions ? `<dl class="score-breakdown">${Object.entries(dimensions).map(([key, label]) => `<div><dt>${label}</dt><dd>${Number(item.dimensions[key]) || 0}</dd></div>`).join('')}</dl>` : ''}</section><section class="mag-detail-section"><h2>Fakta a ověření</h2><dl class="facts">${details.filter(([, value]) => value).map(([label, value]) => `<div><dt>${label}</dt><dd>${escape(value)}</dd></div>`).join('')}</dl><button class="text-button" type="button" data-action="read" data-id="${escape(item.id)}" aria-pressed="${state.read.has(item.id)}">${icon(state.read.has(item.id) ? 'check' : 'eye')} ${state.read.has(item.id) ? 'Přečteno' : 'Označit jako přečtené'}</button></section></aside>
    </div></article>`;
}

function promptCards(items) {
  if (!items.length) return `<div class="panel">${empty('Žádné odpovídající prompty', 'Upravte hledání nebo výběr kategorie.', '', 'prompt')}</div>`;
  return `<p class="result-count" role="status">${items.length} promptů</p><div class="card-grid">${items.map((item) => `<article class="panel library-card"><div class="news-card-top"><span class="tile-icon purple">${icon('prompt')}</span><button class="icon-button bare" data-action="save-prompt" data-id="${escape(item.id)}" aria-pressed="${state.promptSaved.has(item.id)}" aria-label="${state.promptSaved.has(item.id) ? 'Odebrat prompt z uložených' : 'Uložit prompt'}">${icon('bookmark')}</button></div><span class="mini-label">${escape(item.category)} · ${escape(item.difficulty)}</span><h2><a href="#prompty/${part(item.id)}">${escape(item.title)}</a></h2><p>${escape(item.description)}</p><a class="text-link" href="#prompty/${part(item.id)}">Upravit a zkopírovat</a></article>`).join('')}</div>`;
}

function promptResults() {
  return promptCards(prompts.filter((item) => (!state.promptCategory || item.category === state.promptCategory) && searchable(state.promptSearch, [item.title, item.description, item.text, item.category])));
}

const labels = (items) => [...new Set(items.map((item) => item.category))].sort((a, b) => a.localeCompare(b, 'cs')).map((category) => [category, category]);

function promptText(item) {
  const values = state.promptValues[item.id] || {};
  return item.text.replace(/\{\{\s*([^{}]+?)\s*\}\}/g, (template, key) => values[key]?.trim() || template);
}

function promptDetail(item) {
  const keys = [...new Set([...item.text.matchAll(/\{\{\s*([^{}]+?)\s*\}\}/g)].map((match) => match[1]))];
  const variables = keys.map((key) => list(item.variables).find((variable) => variable.key === key) || { key, label: cap(key.replace(/[_-]/g, ' ')), placeholder: '' });
  return `<a class="text-link back-link" href="#prompty">Knihovna promptů</a>${titleBlock(item.category, item.title, item.description)}
    <div class="detail-columns"><section class="panel prompt-main"><div class="section-heading"><div><h2>Text promptu</h2><p>${escape(item.model)} · ${escape(item.difficulty)}</p></div><button class="button primary" data-action="copy-prompt" data-id="${escape(item.id)}">${icon('copy')} Zkopírovat</button></div>
    ${variables.length ? `<div class="variables"><h3>Doplňte vlastní hodnoty</h3>${variables.map((variable) => `<label>${escape(variable.label)}<input type="text" data-variable="${escape(variable.key)}" data-prompt="${escape(item.id)}" value="${escape(state.promptValues[item.id]?.[variable.key] || '')}" placeholder="${escape(variable.placeholder)}" maxlength="2500"></label>`).join('')}</div>` : ''}
    <pre id="prompt-preview">${escape(promptText(item))}</pre><button class="button" data-action="save-prompt" data-id="${escape(item.id)}" aria-pressed="${state.promptSaved.has(item.id)}">${icon('bookmark')} ${state.promptSaved.has(item.id) ? 'Uloženo' : 'Uložit prompt'}</button></section>
    <aside class="panel prompt-examples"><h2>Příklad použití</h2><h3>Vstup</h3><div class="example">${escape(item.exampleInput)}</div><h3>Očekávaný výstup</h3><div class="example">${escape(item.exampleOutput)}</div></aside></div>`;
}

function library() {
  const item = prompts.find((prompt) => prompt.id === state.routeId);
  if (item) return promptDetail(item);
  return `${titleBlock('', 'Prompty', 'Uprav si proměnné a zkopíruj hotové zadání do svého AI nástroje.')}${magazine.tipNavigation()}${filters('prompt-search', 'Hledat prompty', state.promptSearch, 'Hledat v promptech', [['prompt-category', 'Kategorie promptů', 'Všechny kategorie', labels(prompts), state.promptCategory]])}<div id="results">${promptResults()}</div>`;
}

function workResults() {
  const items = workTips.filter((item) => !state.workCategory || item.category === state.workCategory);
  return `<div class="card-grid">${items.map((item) => `<article class="panel library-card"><span class="tile-icon green">${icon('work')}</span><span class="mini-label">${escape(item.category)}</span><h2><a href="#prace/${part(item.id)}">${escape(item.title)}</a></h2><p>${escape(item.description)}</p><a class="text-link" href="#prace/${part(item.id)}">Zobrazit postup</a></article>`).join('')}</div>`;
}

function work() {
  const item = workTips.find((tip) => tip.id === state.routeId);
  if (item) return `<a class="text-link back-link" href="#prace">Všechny postupy</a>${titleBlock(item.category, item.title, item.description)}<div class="detail-columns"><section class="panel article-prose"><h2>Jak postupovat</h2><ol class="steps">${list(item.steps).map((step) => `<li>${escape(step)}</li>`).join('')}</ol>${item.promptId ? `<a class="text-link" href="#prompty/${part(item.promptId)}">Související prompt</a>` : ''}</section><aside class="panel prompt-examples"><h2>Konkrétní příklad</h2><div class="example">${escape(item.example)}</div>${item.check ? `<h3>Co zkontrolovat</h3><p>${escape(item.check)}</p>` : ''}</aside></div>`;
  return `${titleBlock('', 'Pracovní postupy', 'Návody krok za krokem pro projekci, dokumentaci, obchod i běžnou kancelář.')}${magazine.tipNavigation()}<div class="filters stand-alone"><label class="select-field"><span class="sr-only">Oblast práce</span><select id="work-category"><option value="">Všechny oblasti</option>${labels(workTips).map(([value]) => `<option ${state.workCategory === value ? 'selected' : ''}>${escape(value)}</option>`).join('')}</select>${icon('down')}</label></div><div id="results">${workResults()}</div>`;
}

function radar() {
  const items = ranked(modern().filter((item) => item.feature || ['tool', 'feature'].includes(item.kind)), 'newest');
  return `${titleBlock('Novinky produktů', 'Radar funkcí', 'Aktualizace AI služeb, jejich dostupnost, tarify a postupy použití.')}${notice()}
    ${items.length ? `<div class="card-grid">${items.map((item) => {
      const feature = item.feature || {};
      const doc = safeUrl(feature.docUrl || feature.documentationUrl || feature.officialUrl) || safeUrl(list(item.sources).find((source) => source.official)?.url);
      return `<article class="panel library-card radar-card"><div class="news-card-top"><span class="tile-icon coral">${icon('radar')}</span><span class="tag">${escape(statuses[item.status] || 'Stav se ověřuje')}</span></div><span class="mini-label">${escape(feature.service || sourceName(item))}</span><h2><a href="${storyLink(item)}">${escape(feature.name || item.title)}</a></h2><p>${escape(item.summary)}</p><dl class="facts"><div><dt>Představení</dt><dd>${escape(date(feature.releasedAt || item.eventDate || item.publishedAt))}</dd></div><div><dt>Dostupnost</dt><dd>${escape(item.availability || 'Neověřeno')}</dd></div><div><dt>Tarif</dt><dd>${escape(feature.tariff || item.pricing || 'Neověřeno')}</dd></div></dl><div class="card-actions"><a class="text-link" href="${storyLink(item)}">Detail a použití</a>${doc ? `<a class="text-link" href="${escape(doc)}" target="_blank" rel="noopener noreferrer">Oficiální informace</a>` : ''}</div></article>`;
    }).join('')}</div>` : `<div class="panel">${empty('Zatím žádné zpracované funkce', 'Po aktualizaci tady najdete vlastnosti nástrojů a ověřené odkazy.', '<a class="text-link" href="#zdroje">Zkontrolovat zdroje</a>', 'radar')}</div>`}`;
}

function savedPage() {
  const articles = [...new Set([...state.saved].map(lookup).filter(Boolean))];
  const pending = [...state.saved].filter((id) => !lookup(id) && !state.missingDetails.has(id));
  pending.forEach((id) => { if (!state.pendingDetails.has(id)) void loadArticle(id); });
  const savedPrompts = prompts.filter((item) => state.promptSaved.has(item.id));
  return `${titleBlock('Na tomto zařízení', 'Oblíbené', 'Uložené novinky, prompty a funkce najdete na jednom místě.')}${product.favoriteFeatures()}${cardHeading('Novinky')}${articles.length ? `<div class="card-grid">${articles.map(storyCard).join('')}</div>` : `<div class="panel">${empty(pending.length ? 'Načítám uložené novinky' : 'Žádné uložené novinky', 'Uložení najdete u novinky i v jejím detailu.', '<a class="text-link" href="#novinky">Procházet novinky</a>', 'bookmark')}</div>`}
    ${pending.length ? '' : [...state.saved].filter((id) => state.missingDetails.has(id) && !lookup(id)).map((id) => `<div class="notice"><span>Uloženou novinku se nepodařilo načíst.</span><button class="text-button" data-action="save" data-id="${escape(id)}">Odebrat z uložených</button></div>`).join('')}
    <section class="section-space">${cardHeading('Prompty')}${savedPrompts.length ? promptCards(savedPrompts) : `<div class="panel">${empty('Žádné uložené prompty', 'Uložte si šablonu z knihovny promptů.', '<a class="text-link" href="#prompty">Otevřít knihovnu</a>', 'prompt')}</div>`}</section>`;
}

function sourceList() {
  const items = state.sources;
  const hint = publicPages ? 'Kontrola zdrojů je naplánovaná každý den na 06:17 českého času.'
    : state.digest?.scheduleEnabled === false ? 'Časový plán se zapne po připojení cloudového plánovače.' : 'Hlavní vydání je naplánované na 6:00 českého času.';
  const sourceActions = publicPages ? '' : `<div class="toolbar-actions"><button class="button" type="button" data-action="refresh" ${state.refreshing ? 'disabled' : ''}>${icon('refresh', state.refreshing ? 'spin' : '')} ${state.refreshing ? 'Aktualizuji' : 'Aktualizovat'}</button><button class="button" type="button" data-action="suggest">${icon('plus')} Navrhnout zdroj</button></div>`;
  const updated = state.digest?.updatedAt;
  const nextRefresh = state.digest?.nextRefreshAt;
  const newestStory = state.digest?.lastPublishedAt;
  const sourceTime = (value) => value ? `${escape(date(value))}, ${escape(time(value))}` : 'Zatím neproběhla';
  const method = publicPages
    ? 'Automatické položky vycházejí z původních zdrojů. Česká vysvětlení a hodnocení přínosu doplňuje redakce podle dostupných podkladů.'
    : 'Příspěvky ze sociálních sítí lze doporučit odkazem. Automatický sběr využívá dostupné oficiální kanály a veřejné zdroje s povoleným přístupem.';
  return `${titleBlock('Transparentnost', 'Zdroje a ověření', 'Ověřitelné odkazy vedou přímo na původní publikaci.')}
    <div class="panel source-panel"><div class="section-heading"><div><h2>Sběr a zpracování</h2><p>${hint}</p></div>${sourceActions}</div><dl class="facts"><div><dt>${publicPages ? 'Poslední úspěšná kontrola zdrojů' : 'Poslední úspěšná aktualizace'}</dt><dd>${sourceTime(updated)}</dd></div>${publicPages && newestStory ? `<div><dt>Datum nejnovější zprávy</dt><dd>${escape(date(newestStory))}</dd></div>` : ''}${nextRefresh ? `<div><dt>Nejbližší ruční aktualizace</dt><dd>${sourceTime(nextRefresh)}</dd></div>` : ''}</dl><p>O klik míň upřednostňuje oficiální zdroje, RSS a Atom. Shodná hlášení seskupuje a v detailu uvádí míru ověření. U novinek bez doložené dostupnosti nebo tarifu zůstává stav neověřený.</p><p>${method}</p></div>
    <section class="panel source-panel">${cardHeading('Katalog zdrojů')}${items === null ? '<p>Načítám zdroje…</p>' : items === false ? '<p>Katalog zdrojů se nepodařilo načíst. <button class="text-button" data-action="sources">Zkusit znovu</button></p>' : items.length ? `<ul class="source-list">${items.map((source) => `<li><div><strong>${escape(source.name)}</strong><div class="meta">${source.official ? 'Oficiální zdroj' : 'Oborové médium'}${source.lastSuccessAt ? ` · Naposledy dostupný ${escape(date(source.lastSuccessAt))}, ${escape(time(source.lastSuccessAt))}` : ' · Čeká na první sběr'}</div></div>${source.lastError ? '<span class="tag issue">Výpadek</span>' : source.lastSuccessAt ? '<span class="tag">Dostupný</span>' : ''}</li>`).join('')}</ul>` : '<p>Zatím tu nejsou aktivní zdroje.</p>'}</section>`;
}

function administration() {
  if (publicPages) return `${titleBlock('Pro správce', 'Správa zdrojů', 'Zdroje veřejného webu se upravují v repozitáři.')}<a class="text-link" href="#zdroje">Zobrazit katalog zdrojů</a>`;
  const heading = titleBlock('Pro správce', 'Správa zdrojů', 'Přidejte feed nebo upravte aktivitu, typ obsahu a prioritu.');
  if (!state.adminKey || !state.adminSources) return `${heading}<form class="panel form-panel" id="admin-login"><h2>Přístup správce</h2><p>Klíč zůstane v paměti po dobu této návštěvy.</p>${state.adminError ? `<p class="error-text" role="alert">${escape(state.adminError)}</p>` : ''}<label>Klíč správce<input type="password" name="key" required maxlength="512" autocomplete="off"></label><button class="button primary">Přihlásit se</button></form>`;
  const selected = state.adminSources.find((source) => String(source.id) === state.selectedSource);
  return `${heading}<div class="detail-columns"><section class="panel source-panel"><div class="section-heading"><h2>Spravované zdroje</h2><button class="button" data-action="admin-logout">Odhlásit se</button></div><button class="button primary" data-action="new-source">${icon('plus')} Přidat zdroj</button><ul class="source-list admin-sources">${state.adminSources.map((source) => `<li><button class="text-button" data-action="edit-source" data-id="${escape(source.id)}">${escape(source.name)}</button><div class="meta">${source.enabled ? 'Aktivní' : 'Neaktivní'} · Priorita ${Number(source.priority) || 0}</div></li>`).join('')}</ul></section>
    <form class="panel form-panel" id="admin-source"><h2>${selected ? 'Upravit zdroj' : 'Nový zdroj'}</h2>${state.adminError ? `<p class="error-text" role="alert">${escape(state.adminError)}</p>` : ''}<label>Název<input name="name" value="${escape(selected?.name)}" required minlength="2" maxlength="90"></label><label>HTTPS adresa RSS nebo Atom feedu z povolené domény<input name="url" type="url" value="${escape(selected?.url)}" required maxlength="1000"></label><label>Priorita<input name="priority" type="number" min="1" max="100" value="${Number(selected?.priority) || 50}" required></label><label>Typ obsahu<select name="kind">${Object.entries(kinds).filter(([key]) => key !== 'feature').map(([key, label]) => `<option value="${key}" ${selected?.kind === key ? 'selected' : ''}>${label}</option>`).join('')}</select></label><label class="check-label"><input type="checkbox" name="enabled" ${selected?.enabled !== false && selected?.enabled !== 0 ? 'checked' : ''}> Aktivní</label><label class="check-label"><input type="checkbox" name="official" ${selected?.official ? 'checked' : ''}> Oficiální zdroj</label><button class="button primary">${selected ? 'Uložit změny' : 'Přidat zdroj'}</button></form></div>
    ${adminReports()}`;
}

const runLabels = { manual: 'Ruční aktualizace', scheduled: 'Plánovaná aktualizace', ok: 'Dokončeno', partial: 'Částečně dokončeno', running: 'Probíhá', paused: 'Pozastaveno', error: 'Chyba' };

function adminReports() {
  const reports = state.adminReports;
  const runs = list(reports?.runs?.runs);
  const usage = list(reports?.runs?.usage);
  const suggestions = list(reports?.suggestions?.suggestions);
  return `<div class="detail-columns section-space"><section class="panel source-panel">${cardHeading('Návrhy od kolegů')}${suggestions.length ? `<ul class="source-list">${suggestions.map((item) => `<li><div class="suggestion-row"><a class="text-link" href="${escape(safeHttpsUrl(item.url))}" target="_blank" rel="noopener noreferrer">${escape(item.url)}</a>${item.note ? `<p>${escape(item.note)}</p>` : ''}<span class="meta">${escape(date(item.at))}, ${escape(time(item.at))}</span></div></li>`).join('')}</ul>` : '<p>Zatím bez návrhů.</p>'}</section>
    <section class="panel source-panel">${cardHeading('Aktualizace a provoz', '', '')}<ul class="source-list">${runs.slice(0, 6).map((run) => `<li><div><strong>${escape(runLabels[run.reason] || run.reason)}</strong><div class="meta">${escape(date(run.started_at))}, ${escape(time(run.started_at))}</div></div><span class="tag">${escape(runLabels[run.status] || run.status)}</span></li>`).join('')}</ul>${runs.length ? '' : '<p>Žádné zaznamenané běhy.</p>'}<dl class="facts">${usage.map((row) => `<div><dt>${escape(row.model)} · ${Number(row.calls) || 0} volání</dt><dd>${Number(row.estimated_neurons) || 0} odhadovaných neuronů</dd></div>`).join('')}</dl></section></div>`;
}

function skeleton() {
  return '<div class="loading" aria-label="Načítám obsah" role="status"><div class="skeleton loading-title"></div><div class="skeleton loading-hero"></div><div class="skeleton loading-card"></div></div>';
}

const pages = { home: () => magazine.home(), prehled: () => magazine.feed(),
  tipy: () => state.routeId ? magazine.tipDetail(state.routeId) : magazine.tipsPage(),
  rozsireni: () => state.routeId ? magazine.extensionDetail(state.routeId) : magazine.extensionsPage(),
  github: () => state.routeId ? magazine.githubDetail(state.routeId) : magazine.githubPage(),
  videa: () => magazine.videoPage(),
  novinky: archive, novinka: article, tyden: weeklyPage, prompty: library, prace: work, radar, ulozene: savedPage, 'pet-minut': compact, zdroje: sourceList, sprava: administration };

function render() {
  renderShell();
  const waiting = state.loading && ['novinky', 'radar', 'pet-minut'].includes(state.route);
  main.setAttribute('aria-busy', String(waiting || state.route === 'home' && state.loading));
  main.dataset.view = mainViews[state.route] || 'legacy';
  main.innerHTML = waiting ? skeleton() : (pages[state.route] || product.pages[state.route] || pages.home)();
  const periods = main.querySelector('.period-tabs');
  revealActive(periods, periods?.querySelector('[aria-current="page"], [aria-pressed="true"]'));
  const title = main.querySelector('h1')?.textContent;
  document.title = state.route === 'home' || !title ? 'O klik míň · Novinky pro ChatGPT a Claude' : `${title} · O klik míň`;
}

function replaceResults() {
  const results = document.querySelector('#results');
  const builders = { novinky: archiveResults, prompty: promptResults, prace: workResults };
  if (results && builders[state.route]) results.innerHTML = builders[state.route]();
}

function replaceHomeClicks() {
  const section = main.querySelector('[data-mag-clicks]');
  if (!section) return;
  const focused = section.querySelector('a:focus')?.getAttribute('href');
  section.outerHTML = magazine.clicks();
  if (focused) {
    [...main.querySelectorAll('[data-mag-clicks] a')].find((item) => item.getAttribute('href') === focused)?.focus({ preventScroll: true });
  }
}

async function loadDigest() {
  try {
    const data = await api('digest');
    state.digest = data;
    state.error = '';
  } catch {
    state.error = state.digest ? 'Aktualizaci se nepodařilo načíst. Zobrazujeme poslední dostupná data.' : 'Novinky se nepodařilo načíst. Praktické postupy a prompty jsou dostupné.';
  } finally {
    state.loading = false;
    if (!['tipy', 'rozsireni', 'github', 'videa', 'tyden'].includes(state.route)) render();
    if (state.route === 'pet-minut') void product.loadToday();
  }
}

async function loadTips() {
  if (state.tipsLoading) return;
  state.tipsLoading = true;
  state.tipsError = false;
  if (state.route === 'tipy' && !state.tips) render();
  try {
    const data = await api('tips');
    if (!Array.isArray(data.items)) throw new Error('Odpověď neobsahuje tipy.');
    state.tips = data;
  } catch { state.tipsError = true; }
  finally {
    state.tipsLoading = false;
    if (state.route === 'tipy') {
      const focusedPlatform = main.querySelector('.mag-platform:focus-visible')?.dataset.platform;
      render();
      if (focusedPlatform) main.querySelector(`.mag-platform[data-platform="${focusedPlatform}"]`)?.focus({ preventScroll: true });
    } else if (state.route === 'home') replaceHomeClicks();
  }
}

async function loadGitHubTrends() {
  if (state.githubTrendsLoading) return;
  state.githubTrendsLoading = true;
  state.githubTrendsError = false;
  try {
    const data = await pagesApi('github-trends');
    if (!Array.isArray(data.projects)) throw new Error('Přehled neobsahuje projekty.');
    state.githubTrends = data;
  } catch {
    state.githubTrendsError = true;
  } finally {
    state.githubTrendsLoading = false;
    const block = main.querySelector('[data-github-trends]');
    if (block) block.outerHTML = magazine.githubTrends();
  }
}

async function loadWeekly() {
  if (state.weeklyLoading) return;
  state.weeklyLoading = true;
  state.weeklyError = false;
  try {
    const data = await pagesApi('weekly');
    if (data.version !== 1 || !Array.isArray(data.items)) throw new Error('Chybí týdenní vydání.');
    state.weekly = data;
  } catch {
    state.weeklyError = true;
  } finally {
    state.weeklyLoading = false;
    if (state.route === 'home') replaceHomeClicks();
    if (state.route === 'tyden') render();
  }
}

async function loadVideos() {
  if (state.videosLoading) return;
  state.videosLoading = true;
  state.videosError = false;
  try {
    const data = await pagesApi('video-guides');
    if (!Array.isArray(data.items)) throw new Error('Přehled neobsahuje videa.');
    state.videoGuides = data;
  } catch {
    state.videosError = true;
  } finally {
    state.videosLoading = false;
    if (state.route === 'home') replaceHomeClicks();
    const results = main.querySelector('[data-video-results]');
    if (results) results.outerHTML = magazine.videoResults();
  }
}

async function loadArticle(id) {
  if (lookup(id) || state.pendingDetails.has(id) || state.missingDetails.has(id)) return;
  state.pendingDetails.add(id);
  try {
    const data = await api(`articles/${part(id)}`);
    state.cachedArticles.set(id, data.item || data.article || data);
  } catch { state.missingDetails.add(id); }
  finally {
    state.pendingDetails.delete(id);
    if (['novinka', 'ulozene'].includes(state.route)) render();
  }
}

async function loadSources() {
  try {
    const data = await api('sources');
    state.sources = list(data.sources || data);
  } catch { state.sources = false; }
  if (state.route === 'zdroje') render();
}

async function loadCommunity() {
  try {
    state.community = await api('community');
    if (state.route === 'prehled' || state.route === 'novinka') render();
  } catch { /* The edition can be read if voting is unavailable. */ }
}

function toggle(set, storeKey, id) {
  if (set.has(id)) set.delete(id);
  else set.add(id);
  save(storeKey, [...set]);
  return set.has(id);
}

function focusAction(action, id) {
  const button = [...document.querySelectorAll(`button[data-action="${action}"]`)].find((element) => element.dataset.id === id);
  button?.focus({ preventScroll: true });
}

async function refresh() {
  if (state.refreshing) return;
  state.refreshing = true;
  render();
  try {
    const data = await api('refresh', { method: 'POST' });
    if (data.nextRefreshAt && state.digest) state.digest.nextRefreshAt = data.nextRefreshAt;
    if (data.queued) {
      toastMessage('Sběr byl spuštěn. Zpracování může chvíli trvat.');
      const previousUpdate = state.digest?.updatedAt;
      for (let attempt = 0; attempt < 8; attempt++) {
        await new Promise((resolve) => setTimeout(resolve, 6000));
        if (document.hidden && attempt > 2) break;
        const progress = await api('digest');
        state.digest = progress;
        if (!['running', 'queued'].includes(progress.lastRunStatus)) {
          if (progress.lastRunStatus === 'paused') toastMessage(progress.editorReady === false ? 'Sběr zdrojů proběhl. České zpracování čeká na připojení AI editora.' : 'Zpracování je pozastavené kvůli provoznímu limitu.');
          else if (progress.lastRunStatus === 'error') toastMessage('Sběr se nezdařil. Podrobnosti najdete ve zdrojích.');
          else if (progress.updatedAt !== previousUpdate) toastMessage('Denní přehled byl aktualizován.');
          break;
        }
      }
      if (state.route === 'pet-minut') void product.loadToday();
    } else await loadDigest();
    state.error = '';
    state.sources = null;
  } catch (error) {
    const wait = error.retryAfter ? ` Zkuste to za ${Math.max(1, Math.ceil(error.retryAfter / 60))} min.` : '';
    toastMessage(`${error.status === 429 ? 'Další aktualizace zatím není k dispozici.' : error.message}${wait}`);
  } finally {
    state.refreshing = false;
    render();
    main.querySelector('[data-action="refresh"]')?.focus({ preventScroll: true });
    if (state.route === 'zdroje' && state.sources === null) void loadSources();
  }
}

async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.className = 'clipboard-helper';
    document.body.append(textarea);
    try { textarea.select(); return document.execCommand('copy'); }
    catch { return false; }
    finally { textarea.remove(); }
  }
}

async function copyPrompt(text) {
  if (await copyText(text)) toastMessage('Prompt je zkopírovaný.');
  else showDialog('Zkopírovat prompt', `<label>Text promptu<textarea rows="9" readonly>${escape(text)}</textarea></label>`);
}

function showDialog(title, body) {
  modal.innerHTML = `<div class="dialog-heading"><h2 id="modal-title">${escape(title)}</h2><button class="icon-button bare" data-action="close-modal" aria-label="Zavřít">${icon('x')}</button></div>${body}`;
  if (!modal.open) modal.showModal();
}

let siteSearch;

function openSearch() {
  showDialog('Hledat na webu', `<label class="sr-only" for="site-search">Hledaný výraz</label>
    <input id="site-search" type="search" autocomplete="off" placeholder="Např. Claude, Excel nebo přepis">
    <p class="meta" id="site-search-status" role="status"></p><div id="site-search-results"></div>`);
  const input = modal.querySelector('#site-search');
  input.focus();
  void loadSiteSearch(input);
}

async function loadSiteSearch(input) {
  if (!input) return;
  siteSearch = { input, loading: true };
  renderSearch(input);
  const [module, stories, tips, videos] = await Promise.allSettled([
    import('./content-search.js'),
    state.digest ?? api('digest'),
    state.tips ?? api('tips'),
    state.videoGuides ?? pagesApi('video-guides'),
  ]);
  if (!modal.open || modal.querySelector('#site-search') !== input) return;
  const data = result => list(result.value?.items);
  const incomplete = [stories, tips, videos].some(result => !Array.isArray(result.value?.items));
  const index = module.value?.buildSearchIndex({
    stories: data(stories), tips: data(tips).filter(item => item.source?.author && safeHttpsUrl(item.source.url)),
    work: workTips, prompts, videos: data(videos).filter(item => safeHttpsUrl(item.url)),
  });
  siteSearch = { input, index, search: module.value?.searchContent, incomplete };
  renderSearch(input);
}

function renderSearch(input) {
  if (siteSearch?.input !== input) return;
  const status = modal.querySelector('#site-search-status');
  const results = modal.querySelector('#site-search-results');
  let message = '';
  let body = '';
  const query = input.value.trim();
  if (siteSearch.loading) message = 'Načítám hledání…';
  else if (!siteSearch.index) message = 'Hledání se nepodařilo načíst.';
  else if (!query) message = 'Zadej název, nástroj nebo téma.';
  else {
    const groups = siteSearch.search(siteSearch.index, query);
    const count = groups.reduce((sum, group) => sum + group.items.length, 0);
    message = count ? `Počet výsledků: ${count}` : 'Žádné výsledky. Zkus jiný název, nástroj nebo téma.';
    body = groups.map(group => `<section class="site-search-group"><h3>${escape(group.label)}</h3><ul>
      ${group.items.map(item => `<li><a href="${escape(item.href)}">${escape(item.title)}</a>
        <p>${escape(firstSentence(item.summary) || item.tools || item.topics)}</p></li>`).join('')}
    </ul></section>`).join('');
  }
  if (siteSearch.incomplete) message += ' Část zdrojů je nedostupná.';
  status.textContent = message;
  results.innerHTML = (siteSearch.incomplete || !siteSearch.loading && !siteSearch.index
    ? '<button class="text-button" type="button" data-action="retry-search">Zkusit znovu</button>' : '') + body;
}

function preferences() {
  const total = Object.keys(dimensions).reduce((sum, key) => sum + Number(state.weights[key] || 0), 0);
  showDialog('Moje preference', `<form id="preferences-form"><p>Váhy se přepočítají poměrně. Nastavení se uloží na tomto zařízení.</p><label>Pracovní profil<select name="workProfile"><option value="">Bez pracovního profilu</option>${Object.keys(workProfiles).map((profile) => `<option ${state.workProfile === profile ? 'selected' : ''}>${escape(profile)}</option>`).join('')}</select></label><div class="weights">${Object.entries(dimensions).map(([key, label]) => `<label>${label}<output id="out-${key}">${Number(state.weights[key]) || 0}</output><input type="range" name="${key}" min="0" max="100" value="${Number(state.weights[key]) || 0}"></label>`).join('')}</div><p class="meta" id="weights-total">Součet vah ${total}</p><fieldset><legend>Sledované nástroje a témata</legend><div class="follow-options">${categories.filter((key) => key !== 'TOP novinky').map((category) => `<label class="check-label"><input type="checkbox" name="followed" value="${escape(category)}" ${state.followed.includes(category) ? 'checked' : ''}>${escape(category)}</label>`).join('')}</div></fieldset><p class="error-text" data-form-error hidden></p><div class="dialog-actions"><button class="button" type="button" data-action="reset-weights">Výchozí váhy</button><button class="button primary">Uložit preference</button></div></form>`);
}

function suggest() {
  showDialog('Navrhnout zdroj nebo novinku', `<form id="suggest-form"><p>Pošlete odkaz na veřejně dostupný článek, video nebo feed.</p><label>Odkaz<input type="url" name="url" maxlength="1000" required placeholder="https://…"></label><label>Poznámka<textarea name="note" rows="3" maxlength="500" placeholder="Co bychom měli při výběru zvážit?"></textarea></label><p class="error-text" data-form-error hidden></p><button class="button primary">Odeslat návrh</button></form>`);
}

async function shareArticle(id) {
  const url = new URL(location.pathname, location.origin);
  url.hash = storyLink({ id });
  try {
    if (navigator.share) {
      await navigator.share({ title: lookup(id)?.title || 'O klik míň', url: url.href });
      return;
    }
  } catch (error) { if (error.name === 'AbortError') return; }
  if (await copyText(url.href)) toastMessage('Odkaz na novinku je zkopírovaný.');
  else showDialog('Sdílet novinku', `<label>Odkaz<input readonly value="${escape(url.href)}"></label>`);
}

async function vote(button, id) {
  if (publicPages) {
    toggle(state.voted, 'voted', id);
    render();
    focusAction('vote', id);
    return;
  }
  button.disabled = true;
  const useful = !state.voted.has(id);
  try {
    const data = await api('vote', { method: 'POST', body: { id, useful } });
    if (state.voted.has(id) !== useful) toggle(state.voted, 'voted', id);
    state.community.votes ||= {};
    const count = data.count ?? data.votes;
    if (typeof count === 'number') state.community.votes[id] = count;
    else {
      const updated = await api('community').catch(() => null);
      if (updated) state.community = updated;
    }
    render();
    focusAction('vote', id);
  } catch (error) { button.disabled = false; toastMessage(error.message); }
}

const actions = {
  'video-sort': (button) => {
    const sort = button.dataset.sort;
    if (!['newest', 'popular'].includes(sort) || sort === state.videosSort) return;
    state.videosSort = sort;
    render();
    main.querySelector(`[data-action="video-sort"][data-sort="${sort}"]`)?.focus({ preventScroll: true });
  },
  'retry-videos': loadVideos,
  'retry-weekly': loadWeekly,
  'site-search': openSearch,
  'retry-search': () => {
    const input = modal.querySelector('#site-search');
    input.focus();
    void loadSiteSearch(input);
  },
  'copy-weekly': () => void copyWeekly(),
  'copy-exercise': (_button, id) => {
    const prompt = lookup(id)?.tryIt?.prompt;
    if (prompt) void copyPrompt(prompt);
  },
  'mag-platform': (button) => {
    const platform = button.dataset.platform;
    const tips = state.route === 'tipy';
    const news = state.route === 'prehled';
    const selected = news ? state.magazineNewsPlatform : tips && state.tipsOther ? 'other' : state.magazinePlatform;
    if (selected === platform || (!magazinePlatforms.includes(platform) && !((tips || news) && platform === 'other'))) return;
    if (news) {
      state.magazineNewsPlatform = platform;
      state.magazineLimit = 12;
      save('magazine-news-platform', platform);
    } else if (tips) {
      state.tipsOther = platform === 'other';
      save('tips-other', state.tipsOther);
    }
    if (!news && platform !== 'other') {
      state.magazinePlatform = platform;
      save('magazine-platform', platform);
    }
    render();
    main.querySelector(`[data-platform="${platform}"]`)?.focus({ preventScroll: true });
  },
  'mag-period': (button) => {
    const period = button.dataset.period;
    if (!Object.hasOwn(newsPeriods, period) || period === state.magazinePeriod) return;
    state.magazinePeriod = period;
    state.magazineLimit = 12;
    render();
    main.querySelector(`.mag-periods [data-period="${period}"]`)?.focus({ preventScroll: true });
  },
  'mag-more': () => {
    const previousCount = state.magazineLimit;
    state.magazineLimit += 12;
    render();
    main.querySelectorAll('.mag-story h2 a')[previousCount]?.focus();
  },
  'mag-reset-news': () => {
    state.magazinePeriod = 'all';
    state.magazineLimit = 12;
    if (state.magazineNewsPlatform !== 'all'
      && !modern().some((item) => articlePlatforms(item).includes(state.magazineNewsPlatform))) {
      state.magazineNewsPlatform = 'all';
      save('magazine-news-platform', 'all');
    }
    render();
    main.querySelector('.mag-periods [data-period="all"]')?.focus({ preventScroll: true });
  },
  theme: () => {
    const themes = ['dark', 'light', 'auto'];
    state.theme = themes[(themes.indexOf(state.theme) + 1) % themes.length];
    save('theme', state.theme);
    theme();
    renderShell();
    footer.querySelector('[data-action="theme"]')?.focus({ preventScroll: true });
  },
  refresh, retry: loadDigest, 'retry-tips': loadTips, sources: loadSources, preferences, suggest,
  'close-modal': () => modal.close(),
  save: (_button, id) => {
    const keys = savedArticleKeys(id);
    if (keys.length) keys.forEach(key => state.saved.delete(key));
    else state.saved.add(canonicalArticleId(id));
    save('saved', [...state.saved]);
    toastMessage(keys.length ? 'Novinka byla odebrána z uložených.' : 'Novinka byla uložena.');
    render();
    focusAction('save', id);
  },
  read: (_button, id) => { toggle(state.read, 'read', id); render(); focusAction('read', id); },
  share: (_button, id) => shareArticle(id), vote,
  'save-prompt': (_button, id) => { toastMessage(toggle(state.promptSaved, 'prompt-saved', id) ? 'Prompt byl uložen.' : 'Prompt byl odebrán z uložených.'); render(); focusAction('save-prompt', id); },
  'copy-prompt': (_button, id) => {
    const item = prompts.find((prompt) => prompt.id === id);
    if (item) void copyPrompt(promptText(item));
  },
  'copy-tip-prompt': (_button, id) => {
    const prompt = state.tips?.items.find((item) => item.id === id)?.prompt;
    if (typeof prompt === 'string' && prompt.trim()) void copyPrompt(prompt);
  },
  'reset-weights': () => {
    const controls = modal.querySelector('#preferences-form').elements;
    Object.entries(defaultWeights).forEach(([key, value]) => { controls[key].value = value; });
    syncWeights(controls);
  },
  'admin-logout': () => { state.adminKey = ''; state.adminSources = null; state.adminReports = null; state.adminError = ''; state.selectedSource = ''; render(); },
  'new-source': () => { state.selectedSource = ''; state.adminError = ''; render(); },
  'edit-source': (_button, id) => { state.selectedSource = id; state.adminError = ''; render(); document.querySelector('#admin-source input[name="name"]')?.focus(); },
};

function syncWeights(controls) {
  const total = Object.keys(dimensions).reduce((sum, key) => {
    const value = Number(controls[key].value);
    document.querySelector(`#out-${key}`).value = value;
    return sum + value;
  }, 0);
  document.querySelector('#weights-total').textContent = `Součet vah ${total}`;
}

function displayError(form, copy) {
  const target = form.querySelector('[data-form-error]');
  if (!target) return;
  target.textContent = copy;
  target.hidden = !copy;
}

const adminHeaders = () => ({ Authorization: `Bearer ${state.adminKey}` });

async function submitForm(form) {
  const data = new FormData(form);
  const submitter = form.querySelector('button:not([type]),button[type="submit"]');
  if (submitter) submitter.disabled = true;
  try {
    if (form.id === 'preferences-form') {
      const weights = Object.fromEntries(Object.keys(dimensions).map((key) => [key, Number(data.get(key))]));
      if (Object.values(weights).every((weight) => weight === 0)) return displayError(form, 'Nastavte alespoň jednu váhu vyšší než nula.');
      state.weights = weights;
      state.followed = data.getAll('followed');
      state.workProfile = data.get('workProfile');
      save('weights', state.weights);
      save('followed', state.followed);
      save('workProfile', state.workProfile);
      modal.close();
      render();
      toastMessage('Preference byly uloženy.');
    }
    if (form.id === 'suggest-form') {
      const url = safeHttpsUrl(data.get('url'));
      if (!url) return displayError(form, 'Zadejte veřejný odkaz začínající https.');
      await api('suggestions', { method: 'POST', body: { url, note: data.get('note') } });
      modal.close();
      toastMessage('Návrh byl odeslán ke zpracování.');
    }
    if (form.id === 'admin-login') {
      state.adminKey = String(data.get('key')).trim();
      const headers = adminHeaders();
      const [result, runs, suggestions] = await Promise.all([
        api('admin/sources', { headers }), api('admin/runs', { headers }).catch(() => null), api('admin/suggestions', { headers }).catch(() => null),
      ]);
      state.adminSources = list(result.sources || result);
      state.adminReports = { runs, suggestions };
      state.adminError = '';
      render();
    }
    if (form.id === 'admin-source') {
      const url = safeHttpsUrl(data.get('url'));
      if (!url) throw new Error('Zadejte veřejnou adresu feedu začínající https.');
      const body = { name: data.get('name'), url, priority: Number(data.get('priority')), kind: data.get('kind'), official: data.has('official'), enabled: data.has('enabled') };
      await api(`admin/sources${state.selectedSource ? `/${part(state.selectedSource)}` : ''}`, { method: state.selectedSource ? 'PUT' : 'POST', headers: adminHeaders(), body });
      const result = await api('admin/sources', { headers: adminHeaders() });
      state.adminSources = list(result.sources || result);
      state.sources = null;
      state.adminError = '';
      render();
      toastMessage('Zdroj byl uložen.');
    }
  } catch (error) {
    if (form.id === 'admin-login' || form.id === 'admin-source') {
      if (form.id === 'admin-login' || error.status === 401) state.adminKey = '';
      state.adminError = error.message;
      render();
    } else displayError(form, error.message);
  } finally { if (submitter) submitter.disabled = false; }
}

const product = createProduct({ state, api, escape, list, icon, safeUrl, date, time, ranked, storyLink, storyCard, storyRow, titleBlock, cardHeading, empty, fromStorage, save, toastMessage, render, go, modern, prompts, workTips });
const magazine = createMagazine({ state, escape, date, time, ranked, score, storyLink, icon, safeHttpsUrl, modern, weeklyLink, weeklyRange });

document.addEventListener('click', (event) => {
  const button = event.target.closest('button[data-action]');
  if (button && !button.disabled) (actions[button.dataset.action] || product.actions[button.dataset.action])?.(button, button.dataset.id);
  if (event.target.closest('#site-search-results a')) modal.close();
  const skip = event.target.closest('.skip-link');
  if (skip) { event.preventDefault(); main.focus(); }
  const link = event.target.closest('a[href="#novinky"]');
  if (link && state.route !== 'novinky' && !link.matches('.back-link')) { state.kind = ''; }
});

document.addEventListener('input', ({ target }) => {
  product.input(target);
  if (target.id === 'site-search') renderSearch(target);
  if (target.id === 'archive-search') { state.search = target.value; replaceResults(); }
  if (target.id === 'prompt-search') { state.promptSearch = target.value; replaceResults(); }
  if (target.dataset.variable) {
    const id = target.dataset.prompt;
    const item = prompts.find((prompt) => prompt.id === id);
    if (!item) return;
    state.promptValues[id] ||= {};
    state.promptValues[id][target.dataset.variable] = target.value;
    document.querySelector('#prompt-preview').textContent = promptText(item);
  }
  if (target.type === 'range' && target.form?.id === 'preferences-form') syncWeights(target.form.elements);
});

document.addEventListener('change', ({ target }) => {
  product.change(target);
  if (target.id === 'mag-sort') {
    state.magazineSort = target.value === 'newest' ? 'newest' : 'score';
    state.magazineLimit = 12;
    save('magazine-sort', state.magazineSort);
    render();
    document.querySelector('#mag-sort')?.focus({ preventScroll: true });
    return;
  }
  const filters = { 'archive-category': 'category', 'archive-kind': 'kind', 'archive-sort': 'sort', 'prompt-category': 'promptCategory', 'work-category': 'workCategory' };
  if (!filters[target.id]) return;
  state[filters[target.id]] = target.value;
  if (target.id === 'archive-sort') save('sort', state.sort);
  if (target.id === 'archive-kind' && state.routeId === 'video' && target.value !== 'video') go('novinky');
  else replaceResults();
});

document.addEventListener('submit', (event) => { event.preventDefault(); if (!product.submit(event.target)) void submitForm(event.target); });
document.addEventListener('error', (event) => {
  if (event.target.matches?.('.article-image, .mag-video-image')) event.target.hidden = true;
}, true);
window.addEventListener('hashchange', () => routeChanged());
state.darkMedia.addEventListener('change', theme);
if ('scrollRestoration' in history) history.scrollRestoration = 'manual';
theme();
routeChanged(false);
void loadDigest();
if (!publicPages) void loadCommunity();
