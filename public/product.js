import * as catalog from './product-content.js';

const periods = {
  today: 'Dnes', '7d': 'Posledních 7 dní', '30d': 'Posledních 30 dní', month: 'Tento měsíc',
  year: 'Tento rok', custom: 'Vlastní období', all: 'Celá historie', missed: 'Co mi uniklo',
};
const modes = {
  ai: 'Souhrn připravil AI editor ze zpracovaných článků.', pending: 'AI editor zpracovává souhrn.',
  available: 'V tomto období jsou ověřené zprávy. AI souhrn se zatím nevytvořil.',
  unconfigured: 'Ověřené zprávy jsou dostupné. Souhrn vznikne po připojení AI editora.', empty: 'V tomto období zatím nejsou zpracované zprávy.',
};
const rankings = {
  all: 'TOP 20 celkově', chatgpt: 'TOP 10 ChatGPT', claude: 'TOP 10 Claude', week: 'Posledních 7 dní', month: 'Tento měsíc',
  work: 'Pro práci', free: 'Zdarma', technical: 'Pro technické specialisty', beginner: 'Pro začátečníky', hidden: 'Nedoceněné', time: 'Úspora času',
};
const providerTopics = { chatgpt: 'ChatGPT a OpenAI', claude: 'Claude a Anthropic', gemini: 'Gemini a Google', copilot: 'Microsoft Copilot' };
const abbreviations = { chatgpt: 'GPT', claude: 'Cl', gemini: 'Ge', notebooklm: 'GN', copilot: 'Co', perplexity: 'Pe', cursor: 'Cu', n8n: 'n8n' };
const day = 86400000;

export function createProduct(context) {
  const { state, api, escape, list, icon, safeUrl, date, time, ranked, storyLink, storyCard, storyRow, titleBlock, cardHeading, empty, fromStorage, save, toastMessage, render, go, modern, prompts, workTips } = context;
  const tools = list(catalog.tools);
  const features = list(catalog.features);
  const lessons = list(catalog.lessons);
  const discoveries = list(catalog.discoveries);
  const comparisons = list(catalog.comparisons);
  const featureStates = fromStorage('feature-states', {});
  const savedUpdates = fromStorage('feature-updates', {});
  const completeLessons = new Set(list(fromStorage('complete-lessons', [])));
  const featureFavorites = new Set(list(fromStorage('feature-favorites', [])));
  const previousVisit = fromStorage('last-visit', '');
  save('last-visit', new Date().toISOString());

  let selection = 'all';
  let useFilter = '';
  let toolCategory = '';
  let toolSearch = '';
  let levelFilter = '';
  let compareTask = '';
  let range = { from: '', to: '' };
  let periodData = null;
  let periodKey = '';
  let periodError = '';
  let periodLoading = false;
  let generating = false;
  let poll;
  let todayBrief = null;
  let requestedDay = '';

  const lookupTool = (id) => tools.find((tool) => tool.id === id);
  const lookupFeature = (id) => {
    const feature = features.find((feature) => feature.id === id) || dailyFeatures().find((feature) => feature.id === id)
      || productUpdates().find((feature) => feature.id === id) || savedUpdates[id];
    const score = list(state.dailyEditorial?.ranking).find(item => dailyFeatureId(item) === id)?.score;
    return feature && Number.isFinite(score) ? { ...feature, score } : feature;
  };
  const segment = (id) => encodeURIComponent(id);
  const featureLink = (feature) => `#funkce/${segment(feature.id)}`;
  const toolLink = (tool) => ['chatgpt', 'claude'].includes(tool.id) ? `#${tool.id}` : `#nastroje/${segment(tool.id)}`;
  const external = (url, label, style = 'text-link') => safeUrl(url) ? `<a class="${style}" href="${escape(safeUrl(url))}" target="_blank" rel="noopener noreferrer">${escape(label)}</a>` : '';
  const bullets = (values) => list(values).length ? `<ul class="clean-list">${values.map((value) => `<li>${escape(value)}</li>`).join('')}</ul>` : '';
  const numbered = (values) => `<ol class="steps">${list(values).map((value) => `<li>${escape(value)}</li>`).join('')}</ol>`;
  const normalized = (value) => String(value ?? '').normalize('NFD').replace(/\p{Diacritic}/gu, '').toLocaleLowerCase('cs');
  const toolMark = (tool, size = '') => `<span class="tool-mark tool-${escape(tool.id)} ${size}" aria-hidden="true">${tool.logo && safeUrl(tool.logo) ? `<img src="${escape(safeUrl(tool.logo))}" alt="" loading="lazy" referrerpolicy="no-referrer">` : escape(tool.logo || abbreviations[tool.id] || tool.name.slice(0, 2))}</span>`;
  const proof = (checkedAt) => checkedAt ? `<span class="meta">Ověřeno ${escape(date(checkedAt))}</span>` : '';
  const noItems = (title, detail, action = '', glyph = 'grid') => `<div class="panel">${empty(title, detail, action, glyph)}</div>`;

  function periodTabs(active) {
    return `<nav class="period-tabs" aria-label="Období novinek">${Object.entries(periods).map(([key, label]) => `<a href="${key === 'today' ? '#prehled' : `#obdobi/${key}`}" ${key === active ? 'aria-current="page"' : ''}>${key === 'missed' ? icon('clock') : ''}${label}</a>`).join('')}</nav>`;
  }

  function pragueDay(value) {
    const instant = new Date(value);
    if (!Number.isFinite(instant.valueOf())) return '';
    return new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Prague', year: 'numeric', month: '2-digit', day: '2-digit' }).format(instant);
  }

  function currentPeriod() {
    const selected = state.routeId;
    return Object.hasOwn(periods, selected) && selected !== 'today' ? selected : '7d';
  }

  function periodParams() {
    const period = currentPeriod();
    if (period === 'custom') return range.from && range.to ? { period, ...range } : null;
    if (period === 'missed') {
      const from = pragueDay(previousVisit);
      return from ? { period, from, to: pragueDay(new Date()), since: previousVisit } : null;
    }
    return { period };
  }

  function setPolling() {
    clearTimeout(poll);
    if (state.route === 'obdobi' && periodData?.mode === 'pending') poll = setTimeout(() => { if (!document.hidden) void loadPeriod(); }, 12000);
  }

  async function loadPeriod({ more = false } = {}) {
    const params = periodParams();
    if (state.route !== 'obdobi' || !params) return;
    const key = new URLSearchParams(params).toString();
    if (periodLoading && periodKey === key) return;
    if (periodKey !== key) periodData = null;
    periodKey = key;
    periodLoading = true;
    periodError = '';
    if (!periodData || more) render();
    try {
      const offset = more && periodData?.nextOffset != null ? `&offset=${Number(periodData.nextOffset)}` : '';
      const data = await api(`period?${key}${offset}`);
      if (periodKey !== key || state.route !== 'obdobi') return;
      periodData = more ? { ...data, items: [...list(periodData.items), ...list(data.items)] } : data;
    } catch (error) {
      if (periodKey === key) periodError = error.message;
    } finally {
      if (periodKey === key && state.route === 'obdobi') { periodLoading = false; render(); setPolling(); }
    }
  }

  async function loadToday() {
    if (state.digest?.editorReady !== true) return;
    const key = `${pragueDay(new Date())}/${state.digest.updatedAt || ''}`;
    if (key === requestedDay) return;
    requestedDay = key;
    todayBrief = null;
    try {
      const { brief, mode } = await api('period?period=today');
      if (key !== requestedDay) return;
      if (mode === 'ai' && brief) todayBrief = brief;
      else if (mode === 'pending') requestedDay = '';
      if (todayBrief && state.route === 'pet-minut') render();
    } catch { if (key === requestedDay) requestedDay = ''; }
  }

  async function generate() {
    const params = periodParams();
    if (!params || generating) return;
    generating = true;
    render();
    try {
      const data = await api('period', { method: 'POST', body: params });
      toastMessage(data.queued ? 'Souhrn je ve frontě ke zpracování.' : 'Souhrn je připravený.');
      await loadPeriod();
    } catch (error) { toastMessage(error.message); }
    finally { generating = false; if (state.route === 'obdobi') render(); }
  }

  const periodBrief = (data) => {
    if (state.publicPages) {
      const period = currentPeriod();
      const edition = period === '7d' ? state.dailyEditorial?.weekly : period === '30d' ? state.dailyEditorial?.monthly : null;
      if (edition?.from && edition.to) {
        const items = list(edition.items).filter(item => safeUrl(item.url));
        return `<section class="panel period-brief"><h2>${period === '7d' ? 'Týdenní přehled' : 'Měsíční přehled'}</h2><p class="meta">${escape(date(edition.from))} – ${escape(date(edition.to))}</p>
          ${items.length ? `<ul class="clean-list daily-summary">${items.map(item => `<li>${external(item.url, item.title)}${item.summary ? `<p>${escape(item.summary)}</p>` : ''}</li>`).join('')}</ul>` : '<p>Za toto období v dostupných zdrojích nejsou žádné ověřené novinky.</p>'}</section>`;
      }
      return data && !data.items.length ? noItems('V tomto období zatím žádná novinka není', 'V archivu najdete poslední dostupné zprávy.', '<a class="text-link" href="#novinky">Otevřít archiv</a>', 'calendar') : '';
    }
    if (!data) return '';
    const brief = data.brief;
    const latest = data.generatedAt || brief?.generatedAt;
    if (brief) return `<section class="panel period-brief"><div class="mini-label">${icon('spark')} Souhrn AI editora</div><h2>${escape(brief.title || 'Nejdůležitější v období')}</h2><p>${escape(brief.summary)}</p>${list(brief.highlights).length ? `<ul class="clean-list">${brief.highlights.map((highlight) => `<li>${highlight.id ? `<a href="${storyLink(highlight)}">${escape(highlight.text)}</a>` : escape(highlight.text)}</li>`).join('')}</ul>` : ''}${brief.recommendation ? `<div class="example"><strong>Co stojí za vyzkoušení</strong><p>${escape(brief.recommendation)}</p></div>` : ''}<div class="meta">${escape(modes.ai)}${latest ? ` · ${escape(date(latest))}, ${escape(time(latest))}` : ''}</div></section>`;
    const available = ['available', 'pending'].includes(data.mode);
    return `<section class="panel period-brief"><div class="mini-label">${icon('spark')} Souhrn AI editora</div><h2>${data.mode === 'pending' ? 'Přehled se připravuje' : 'Přehled období'}</h2><p>${escape(modes[data.mode] || modes.available)}</p>${available ? `<button class="button" data-action="${data.mode === 'pending' ? 'period-retry' : 'period-generate'}" ${generating || periodLoading ? 'disabled' : ''}>${data.mode === 'pending' ? 'Zkontrolovat stav' : 'Vytvořit AI souhrn'}</button>` : ''}</section>`;
  };

  const periodRows = (title, items) => items.length ? `<section class="panel source-panel">${cardHeading(title)}<ul class="stories">${items.map((item) => storyRow(item)).join('')}</ul></section>` : '';

  function periodPage() {
    const period = currentPeriod();
    const params = periodParams();
    const data = params && periodKey === new URLSearchParams(params).toString() ? periodData : null;
    const allItems = list(data?.items);
    const items = ranked(allItems.filter((item) => period !== 'missed' || Date.parse(item.publishedAt) > Date.parse(previousVisit)));
    const highlights = items.slice(0, 8);
    const featureUpdates = items.filter((item) => ['feature', 'tool'].includes(item.kind)).slice(0, 4);
    const videos = items.filter((item) => item.kind === 'video').slice(0, 4);
    const tech = items.filter((item) => list(item.categories).includes('AI výzkum')).slice(0, 4);
    const rangeText = data?.from && data.to ? `${date(data.from)} – ${date(data.to)}` : '';
    const dated = period === 'missed' && params ? `Výběr od ${date(previousVisit)}, ${time(previousVisit)}` : rangeText;
    const controls = period === 'custom' ? `<form class="period-range panel" id="period-range"><label>Od<input type="date" name="from" value="${escape(range.from)}" max="${pragueDay(new Date())}" required></label><label>Do<input type="date" name="to" value="${escape(range.to)}" max="${pragueDay(new Date())}" required></label><button class="button primary">Zobrazit období</button></form>` : '';
    const error = periodError ? `<div class="notice"><span>${escape(periodError)}</span><button class="text-button" data-action="period-retry">Zkusit znovu</button></div>` : '';
    const more = data?.nextOffset != null ? `<button class="button" data-action="period-more" ${periodLoading ? 'disabled' : ''}>Načíst další</button>` : '';
    const loading = periodLoading && !data ? '<div class="skeleton period-skeleton" aria-label="Načítám přehled období" role="status"></div>' : '';
    const emptyBody = !params && period === 'missed' ? noItems('Vaše první návštěva', 'Při příští návštěvě tu uvidíte zprávy, které od této chvíle přibyly.', '<a class="text-link" href="#obdobi/7d">Zprávy za posledních 7 dní</a>', 'clock') : '';
    return `${titleBlock('Časové přehledy', periods[period], dated)}${periodTabs(period)}${controls}${error}${loading}${emptyBody}${periodBrief(data)}
      ${highlights.length ? `<section class="section-space">${cardHeading('Nejdůležitější události', data?.total ? `${data.total} zpráv v období` : '')}<div class="card-grid">${highlights.map(storyCard).join('')}</div></section><div class="period-streams">${periodRows('Nové funkce a nástroje', featureUpdates)}${periodRows('Videa', videos)}${periodRows('Technologické pokroky', tech)}</div>` : ''}
      ${items.length > 8 ? `<section class="panel source-panel section-space">${cardHeading('Další zprávy z období')}<ul class="stories">${items.slice(8).map((item) => storyRow(item)).join('')}</ul></section>` : ''}${more ? `<div class="section-space">${more}</div>` : ''}
      ${items.length ? `<section class="product-links section-space"><a class="panel" href="#prace">${icon('work')} Praktické postupy</a><a class="panel" href="#prompty">${icon('prompt')} Knihovna promptů</a><a class="panel" href="#funkce">${icon('medal')} Nejlepší funkce</a></section>` : ''}`;
  }

  function toolCard(tool) {
    return `<article class="panel library-card tool-card"><div class="news-card-top">${toolMark(tool)}<span class="score" aria-label="Praktické skóre ${Number(tool.score) || 0}">${Number(tool.score) || '—'}</span></div><span class="mini-label">${escape(tool.category)}</span><h2><a href="${toolLink(tool)}">${escape(tool.name)}</a></h2><p>${escape(tool.description)}</p>${tool.overlap ? `<p class="catalog-overlap">${escape(tool.overlap)}</p>` : ''}<div class="card-actions"><a class="text-link" href="${toolLink(tool)}">Profil nástroje</a>${proof(tool.checkedAt)}</div></article>`;
  }

  function filteredTools() {
    const query = normalized(toolSearch).trim().split(/\s+/);
    const selected = tools.filter((tool) => (!toolCategory || tool.category === toolCategory) && query.every((term) => normalized([tool.name, tool.description, tool.category, tool.example].join(' ')).includes(term)));
    return selected.length ? `<div class="card-grid tool-grid">${selected.map(toolCard).join('')}</div>` : noItems('Žádný odpovídající nástroj', 'Zkuste jiný výraz nebo kategorii.', '', 'search');
  }

  function directory() {
    const tool = lookupTool(state.routeId);
    if (tool) return profile(tool);
    const categories = [...new Set(tools.map((tool) => tool.category))];
    return `${titleBlock('Katalog', 'AI nástroje', 'Co který nástroj umí a kdy se vyplatí zkusit něco nového.', '<a class="button" href="#srovnani">ChatGPT vs. Claude</a>')}
      <div class="filters"><label class="search-field">${icon('search')}<span class="sr-only">Hledat nástroje</span><input id="tool-search" type="search" value="${escape(toolSearch)}" placeholder="Hledat nástroje"></label><label class="select-field"><span class="sr-only">Kategorie nástroje</span><select id="tool-category"><option value="">Všechny kategorie</option>${categories.map((category) => `<option ${category === toolCategory ? 'selected' : ''}>${escape(category)}</option>`).join('')}</select>${icon('down')}</label></div><div id="product-results">${filteredTools()}</div>`;
  }

  const toolFacts = (tool) => `<section class="panel source-panel"><h2>Tarif a dostupnost</h2><dl class="facts">${[['Dostupnost v ČR', tool.availability], ['Ceny a tarify', tool.pricing]].filter(([, value]) => value).map(([label, value]) => `<div><dt>${label}</dt><dd>${escape(value)}</dd></div>`).join('')}</dl>${list(tool.plans).length ? `<ul class="clean-list">${tool.plans.map((plan) => `<li><strong>${escape(plan.name)}</strong> ${escape(plan.description)} ${external(plan.docUrl, 'Podmínky tarifu')}</li>`).join('')}</ul>` : ''}<div class="card-actions">${external(tool.docUrl, 'Oficiální dokumentace')}${external(tool.availabilityUrl, 'Podporované země')}${proof(tool.checkedAt)}</div></section>`;

  function productSuggestions(tool) {
    const selectedPrompts = prompts.filter((item) => list(tool.promptIds).includes(item.id));
    const selectedTips = workTips.filter((item) => list(tool.workTipIds).includes(item.id));
    const selected = [
      ...selectedPrompts.map((item) => ['prompty', item, 'prompt']),
      ...selectedTips.map((item) => ['prace', item, 'work']),
    ];
    return selected.length ? `<section class="section-space">${cardHeading('Prompty a návody do práce')}<div class="card-grid">${selected.map(([route, item, glyph]) => `<article class="panel library-card"><span class="tile-icon ${glyph === 'prompt' ? 'purple' : 'green'}">${icon(glyph)}</span><h2><a href="#${route}/${segment(item.id)}">${escape(item.title)}</a></h2><p>${escape(item.description)}</p><a class="text-link" href="#${route}/${segment(item.id)}">${glyph === 'prompt' ? 'Otevřít prompt' : 'Zobrazit postup'}</a></article>`).join('')}</div></section>` : '';
  }

  function profile(tool) {
    if (!tool) return noItems('Profil se připravuje', 'Další nástroje najdete v katalogu.', '<a class="text-link" href="#nastroje">Zobrazit AI nástroje</a>');
    const topical = (item) => list(item.categories).includes(providerTopics[tool.id]) || [item.title, item.feature?.service].some((value) => normalized(value).includes(normalized(tool.name)));
    const updates = ranked(modern().filter(topical), 'newest');
    const current = updates.filter((item) => item.origin === 'live' && Date.parse(item.publishedAt) >= Date.now() - 7 * day);
    const history = updates.filter((item) => !current.includes(item) && item.kind !== 'video');
    const videos = updates.filter((item) => item.kind === 'video');
    const selected = features.filter((feature) => feature.toolId === tool.id).sort((a, b) => b.score - a.score);
    const primary = ['chatgpt', 'claude'].includes(tool.id);
    return `<section class="tool-hero profile-${escape(tool.id)}"><div>${toolMark(tool, 'large')}<p class="profile-meta">${escape(tool.category)}${tool.checkedAt ? ` · Ověřeno ${escape(date(tool.checkedAt))}` : ''}</p><h1>${escape(tool.name)}</h1><p>${escape(tool.description)}</p><div class="profile-actions">${external(tool.appUrl, `Otevřít ${tool.name}`, 'button profile-button')}${primary ? '<a class="button profile-alt" href="#srovnani">ChatGPT vs. Claude</a>' : '<a class="button profile-alt" href="#nastroje">Katalog nástrojů</a>'}</div></div></section>
      <div class="period-streams">${periodRows('Aktuální novinky', current.slice(0, 5))}${periodRows(current.length ? 'Historie aktualizací' : 'Aktualizace z archivu', history.slice(0, 6))}${periodRows('Videonávody a ukázky', videos.slice(0, 5))}</div>
      ${selected.length ? `<section class="section-space">${cardHeading('Co se vyplatí umět', '', `#funkce/${tool.id}`, 'Všechny funkce')}<div class="card-grid">${selected.slice(0, 3).map((feature) => featureCard(feature)).join('')}</div></section>` : ''}
      ${productSuggestions(tool)}<div class="detail-columns section-space"><section class="panel article-prose"><section><h2>Výhody při práci</h2>${bullets(tool.benefits)}</section>${tool.example ? `<section><h2>Příklad použití</h2><p>${escape(tool.example)}</p></section>` : ''}${list(tool.limitations).length ? `<section><h2>Omezení</h2>${bullets(tool.limitations)}</section>` : ''}${tool.overlap ? `<section><h2>Co už zvládne ChatGPT nebo Claude</h2><p>${escape(tool.overlap)}</p></section>` : ''}</section>${toolFacts(tool)}</div>
      ${list(tool.models).length ? `<section class="section-space">${cardHeading('Přehled modelů', tool.checkedAt ? `Ověřeno ${date(tool.checkedAt)}` : '')}<div class="card-grid">${tool.models.map((model) => `<article class="panel library-card"><h2>${escape(model.name)}</h2><p>${escape(model.purpose)}</p>${external(model.docUrl || tool.docUrl, 'Oficiální zdroj')}</article>`).join('')}</div></section>` : ''}
      ${list(tool.alternatives).length ? `<section class="panel source-panel section-space">${cardHeading('Alternativy')}<div class="tags">${tool.alternatives.map((alternative) => { const alternativeTool = lookupTool(alternative) || tools.find((entry) => entry.name === alternative); return alternativeTool ? `<a class="tag" href="${toolLink(alternativeTool)}">${escape(alternativeTool.name)}</a>` : `<span class="tag">${escape(alternative)}</span>`; }).join('')}</div></section>` : ''}`;
  }

  function featureActions(feature, full = false) {
    const stage = featureStates[feature.id];
    const voteId = feature.articleId || `feature-${feature.id}`;
    const votes = Number(state.community.votes?.[voteId]) || 0;
    return `<div class="feature-actions"><button class="button" data-action="feature-stage" data-id="${escape(feature.id)}" data-stage="try" aria-pressed="${stage === 'try'}">Chci vyzkoušet</button><button class="button" data-action="feature-stage" data-id="${escape(feature.id)}" data-stage="using" aria-pressed="${stage === 'using'}">Již používám</button>${full ? `<button class="button" data-action="vote" data-id="${escape(voteId)}" aria-pressed="${state.voted.has(voteId)}">${icon('vote')} Užitečné ${state.publicPages ? '(v tomto prohlížeči)' : `<span class="small-count">${votes}</span>`}</button>` : ''}</div>`;
  }

  function featureStar(feature) {
    const selected = featureFavorites.has(feature.id);
    return `<button class="icon-button bare" data-action="feature-favorite" data-id="${escape(feature.id)}" aria-label="${selected ? 'Odebrat z oblíbených' : 'Uložit funkci mezi oblíbené'}" aria-pressed="${selected}">${icon('bookmark')}</button>`;
  }

  function featureCard(feature, index) {
    const tool = lookupTool(feature.toolId);
    const teamVotes = Number(state.community.votes?.[feature.articleId || `feature-${feature.id}`]) || 0;
    const scores = [['Skóre přínosu', feature.score], ['WOW', feature.wow], ['Praktické', feature.practical]].filter(([, value]) => Number.isFinite(value));
    const info = [feature.level, feature.tariff, teamVotes ? `${teamVotes} hlasů kolegů` : ''].filter(Boolean).join(' · ');
    return `<article class="panel library-card feature-card"><div class="news-card-top"><div class="feature-badge">${tool ? toolMark(tool) : `<span class="tile-icon coral">${icon('medal')}</span>`}${index ? `<span class="meta">${index}. místo</span>` : ''}</div>${featureStar(feature)}</div><span class="mini-label">${escape(tool?.name || 'AI funkce')}</span><h2><a href="${featureLink(feature)}">${escape(feature.name)}</a></h2><p>${escape(feature.summary)}</p>${scores.length ? `<dl class="feature-scores">${scores.map(([label, value]) => `<div><dt>${label}</dt><dd>${value}</dd></div>`).join('')}</dl>` : ''}${info ? `<div class="meta">${escape(info)}</div>` : ''}${featureActions(feature)}<a class="text-link" href="${featureLink(feature)}">${feature.howTo || feature.example ? 'Příklad a návod' : 'Detail a zdroj'}</a></article>`;
  }

  function featureDetail(feature) {
    const tool = lookupTool(feature.toolId);
    const heading = titleBlock(tool?.name || 'Nejlepší funkce', feature.name, feature.summary, featureStar(feature));
    const workflow = Array.isArray(feature.howTo) ? numbered(feature.howTo) : `<p>${escape(feature.howTo)}</p>`;
    return `<a class="text-link back-link" href="#funkce">Nejlepší funkce</a>${heading}${featureActions(feature, true)}<div class="article-layout section-space"><section class="panel article-prose">${feature.example ? `<section><h2>Konkrétní příklad</h2><p>${escape(feature.example)}</p></section>` : ''}${feature.howTo ? `<section><h2>Jak ji použít</h2>${workflow}</section>` : ''}${feature.limitations ? `<section><h2>Dostupnost a omezení</h2>${Array.isArray(feature.limitations) ? bullets(feature.limitations) : `<p>${escape(feature.limitations)}</p>`}</section>` : ''}${feature.articleId ? `<a class="text-link" href="${storyLink({ id: feature.articleId })}">Ověření a související zdroje</a>` : ''}${external(feature.docUrl, feature.source ? `Zdroj · ${feature.source}` : 'Návod v oficiální dokumentaci')}</section><section class="panel score-panel">${Number.isFinite(feature.score) ? `<div class="score larger">${feature.score}</div><h2>${feature.articleId ? 'Skóre přínosu' : 'Redakční skóre přínosu'}</h2>` : '<h2>Údaje o funkci</h2>'}<dl class="facts">${[['WOW efekt', feature.wow], ['Praktická využitelnost', feature.practical], ['Potenciál úspory času', feature.time], ['Obtížnost', feature.level], ['Tarif', feature.tariff], ['Vydáno', feature.launchedAt ? date(feature.launchedAt) : ''], ['Ověřeno', feature.checkedAt ? date(feature.checkedAt) : '']].filter(([, value]) => value != null && value !== '').map(([label, value]) => `<div><dt>${label}</dt><dd>${escape(value)}</dd></div>`).join('')}</dl>${tool ? `<a class="text-link" href="${toolLink(tool)}">Profil ${escape(tool.name)}</a>` : ''}</section></div>`;
  }

  const dailyFeatureId = item => item.articleId ? `live-${item.articleId}` : item.id;

  function dailyFeatures() {
    return list(state.dailyEditorial?.features).filter(item => safeUrl(item.url)).map(item => ({
      id: dailyFeatureId(item), articleId: item.articleId, toolId: item.platform, name: item.title, summary: item.summary,
      docUrl: item.url, source: item.source, launchedAt: item.publishedAt, tariff: item.pricing, limitations: item.availability,
      howTo: list(item.steps).length ? item.steps : undefined, score: item.score, wow: item.dimensions?.innovation,
      time: item.dimensions?.time, practical: item.dimensions?.practical,
    }));
  }

  function productUpdates() {
    return modern().filter((item) => item.origin === 'live' && item.feature && ['released', 'rolling_out'].includes(item.status)).map((item) => {
      const feature = item.feature;
      const official = list(item.sources).find((source) => source.official);
      const tool = tools.find((tool) => normalized(feature.service).includes(normalized(tool.name)) || list(item.categories).includes(providerTopics[tool.id]));
      return {
        id: `live-${item.id}`, articleId: item.id, toolId: tool?.id, name: feature.name || item.title, summary: item.summary, example: item.application,
        howTo: feature.howTo, score: item.score, wow: item.dimensions?.innovation, time: item.dimensions?.time, practical: item.dimensions?.practical,
        tariff: feature.tariff || item.pricing || 'Neověřeno', launchedAt: feature.releasedAt || item.eventDate || item.publishedAt,
        docUrl: feature.documentationUrl || feature.docUrl || official?.url, limitations: item.availability,
      };
    });
  }

  function rankedFeatures() {
    const now = new Date();
    const currentPeriod = ['week', 'month'].includes(selection);
    const candidates = new Map([...Object.values(savedUpdates), ...(currentPeriod ? productUpdates() : []), ...dailyFeatures(), ...features].map(feature => [feature.id, feature]));
    const snapshot = new Map(list(state.dailyEditorial?.ranking).map((item, index) => [dailyFeatureId(item), { index, score: item.score }]));
    for (const [id, ranked] of snapshot) {
      const feature = candidates.get(id);
      if (feature && Number.isFinite(ranked.score)) candidates.set(id, { ...feature, score: ranked.score });
    }
    const valid = [...candidates.values()].filter((feature) => {
      if (!currentPeriod && !useFilter && savedUpdates[feature.id] === feature) return false;
      if (useFilter === 'saved' && !featureFavorites.has(feature.id) || ['using', 'try'].includes(useFilter) && featureStates[feature.id] !== useFilter) return false;
      if (['claude', 'chatgpt'].includes(selection)) return feature.toolId === selection;
      if (selection === 'week') return Date.parse(feature.launchedAt) >= now.valueOf() - 7 * day;
      if (selection === 'month') return String(feature.launchedAt ?? '').slice(0, 7) === pragueDay(now).slice(0, 7);
      if (selection === 'free') return feature.isFree;
      if (selection === 'beginner') return feature.level === 'Začátečník';
      const tags = { work: 'prace', technical: 'technicke', hidden: 'nedocenene' };
      return !tags[selection] || list(feature.tags).includes(tags[selection]);
    });
    const orderOf = item => snapshot.get(item.id)?.index ?? Number.MAX_SAFE_INTEGER;
    return valid.sort((a, b) => (selection === 'all' && !useFilter ? orderOf(a) - orderOf(b) : 0)
      || (selection === 'time' ? (b.time ?? -1) - (a.time ?? -1) : 0)
      || (b.score ?? -1) - (a.score ?? -1) || orderOf(a) - orderOf(b)).slice(0, ['claude', 'chatgpt'].includes(selection) ? 10 : 20);
  }

  function featurePage() {
    const selected = lookupFeature(state.routeId);
    if (selected) return featureDetail(selected);
    const options = { '': 'Všechny funkce', try: 'Chci vyzkoušet', using: 'Již používám', saved: 'Oblíbené funkce' };
    const items = rankedFeatures();
    return `${titleBlock('Žebříčky schopností', 'Nejlepší funkce', 'Ověřené schopnosti ChatGPT, Claude i dalších nástrojů a konkrétní návody, jak je využít.')}
      <div class="period-tabs ranking-tabs" role="group" aria-label="Typ žebříčku">${Object.entries(rankings).map(([value, name]) => `<button type="button" data-action="feature-rank" data-id="${value}" aria-pressed="${selection === value}">${name}</button>`).join('')}</div><div class="filters stand-alone"><label class="select-field"><span class="sr-only">Moje funkce</span><select id="feature-use">${Object.entries(options).map(([value, label]) => `<option value="${value}" ${useFilter === value ? 'selected' : ''}>${label}</option>`).join('')}</select>${icon('down')}</label></div>
      ${items.length ? `<div class="card-grid feature-grid">${items.map((feature, index) => featureCard(feature, index + 1)).join('')}</div>` : noItems('V tomto výběru zatím nic není', 'Vyberte jiný žebříček nebo odznačte filtr oblíbených funkcí.', '<a class="text-link" href="#radar">Otevřít radar aktualizací</a>', 'medal')}`;
  }

  function favoriteFeatures() {
    const candidates = new Map([...Object.values(savedUpdates), ...dailyFeatures(), ...features].map(feature => [feature.id, feature]));
    const items = [...candidates.values()].filter((feature) => featureFavorites.has(feature.id) || featureStates[feature.id] === 'try');
    if (!items.length) return '';
    return `<section class="favorites-features">${cardHeading('Funkce k vyzkoušení a oblíbené', '', '#funkce', 'Žebříčky funkcí')}<div class="card-grid">${items.map((feature) => featureCard(feature)).join('')}</div></section>`;
  }

  function academy() {
    const item = lessons.find((lesson) => lesson.id === state.routeId);
    if (item) {
      const completed = completeLessons.has(item.id);
      return `<a class="text-link back-link" href="#akademie">AI akademie</a>${titleBlock(`${item.level} · ${item.minutes} min`, item.title, item.description)}
        <div class="detail-columns"><section class="panel article-prose"><h2>Jak postupovat</h2>${numbered(item.steps)}<div><h2>Příklad</h2><p>${escape(item.example)}</p></div></section><aside class="panel prompt-examples"><h2>Úkol k vyzkoušení</h2><div class="example">${escape(item.exercise)}</div>${item.promptId ? `<a class="text-link" href="#prompty/${segment(item.promptId)}">Související prompt</a>` : ''}<button class="button primary section-space" data-action="lesson-done" data-id="${escape(item.id)}" aria-pressed="${completed}">${icon('check')}${completed ? 'Dokončeno' : 'Označit za dokončené'}</button></aside></div>`;
    }
    const levels = [...new Set(lessons.map((lesson) => lesson.level))];
    const selected = lessons.filter((lesson) => !levelFilter || lesson.level === levelFilter);
    const progress = lessons.filter((lesson) => completeLessons.has(lesson.id)).length;
    return `${titleBlock('Praktické lekce', 'AI akademie', 'Procvičte si promptování, práci s dokumenty i vlastní automatizace.')}
      <section class="panel academy-progress"><div><h2>Váš pokrok</h2><p>${progress} z ${lessons.length} lekcí dokončeno</p></div><progress value="${progress}" max="${Math.max(1, lessons.length)}" aria-label="Pokrok v AI akademii"></progress></section>
      <div class="filters stand-alone"><label class="select-field"><span class="sr-only">Úroveň lekcí</span><select id="academy-level"><option value="">Všechny úrovně</option>${levels.map((level) => `<option ${level === levelFilter ? 'selected' : ''}>${escape(level)}</option>`).join('')}</select>${icon('down')}</label></div>
      <div class="card-grid">${selected.map((lesson) => `<article class="panel library-card"><div class="news-card-top"><span class="tile-icon purple">${icon('book')}</span>${completeLessons.has(lesson.id) ? '<span class="tag">Dokončeno</span>' : `<span class="meta">${icon('clock')} ${Number(lesson.minutes)} min</span>`}</div><span class="mini-label">${escape(lesson.level)}</span><h2><a href="#akademie/${segment(lesson.id)}">${escape(lesson.title)}</a></h2><p>${escape(lesson.description)}</p><a class="text-link" href="#akademie/${segment(lesson.id)}">Otevřít lekci</a></article>`).join('')}</div>`;
  }

  function discoveriesPage() {
    const item = discoveries.find((entry) => entry.id === state.routeId);
    if (item) return `<a class="text-link back-link" href="#objevuj">Objevuj</a>${titleBlock('Skryté schopnosti AI', item.title, item.description)}<div class="detail-columns"><section class="panel article-prose"><h2>Jak na to</h2>${numbered(item.steps)}${item.promptId ? `<a class="text-link" href="#prompty/${segment(item.promptId)}">Otevřít související prompt</a>` : ''}${lookupFeature(item.featureId) ? `<a class="text-link" href="#funkce/${segment(item.featureId)}">Detail použité funkce</a>` : ''}</section><aside class="panel prompt-examples"><h2>Konkrétní příklad</h2><div class="example">${escape(item.example)}</div>${external(item.docUrl, 'Ověřit v dokumentaci')}</aside></div>`;
    const research = ranked(modern().filter((entry) => list(entry.categories).includes('AI výzkum'))).slice(0, 4);
    const experimental = ranked(modern().filter((entry) => ['experimental', 'announced'].includes(entry.status) && !research.includes(entry))).slice(0, 4);
    return `${titleBlock('Objevuj', 'Tohle jsem nevěděl, že AI umí', 'Méně známé postupy, které si můžete vyzkoušet na konkrétním úkolu.')}
      <div class="card-grid">${discoveries.map((entry) => `<article class="panel library-card"><span class="tile-icon coral">${icon('spark')}</span><h2><a href="#objevuj/${segment(entry.id)}">${escape(entry.title)}</a></h2><p>${escape(entry.description)}</p><a class="text-link" href="#objevuj/${segment(entry.id)}">Zobrazit postup</a></article>`).join('')}</div>
      <section class="section-space">${cardHeading('AI radar a trendy', '', '#radar', 'Radar funkcí')}<div class="period-streams">${periodRows('Ověřené výsledky výzkumu', research.filter((item) => !['experimental', 'announced', 'leak', 'speculation'].includes(item.status)))}${periodRows('Experimenty a oznámení', [...research.filter((item) => ['experimental', 'announced'].includes(item.status)), ...experimental])}</div><div class="product-links section-space"><a class="panel" href="#nastroje">${icon('grid')} Katalog nástrojů</a><a class="panel" href="#srovnani">${icon('layers')} ChatGPT vs. Claude</a><a class="panel" href="#radar">${icon('radar')} Nové funkce</a></div></section>`;
  }

  function comparison() {
    const tasks = [...new Set(comparisons.map((row) => row.task))];
    const items = comparisons.filter((item) => !compareTask || item.task === compareTask);
    return `${titleBlock('Výběr nástroje', 'ChatGPT vs. Claude', 'Vyberte činnost a podívejte se, čím začít a kde si schopnosti ověřit.')}
      <div class="filters stand-alone"><label class="select-field"><span class="sr-only">Typ úkolu</span><select id="compare-task"><option value="">Všechny činnosti</option>${tasks.map((task) => `<option ${task === compareTask ? 'selected' : ''}>${escape(task)}</option>`).join('')}</select>${icon('down')}</label></div>
      <div class="compare-grid">${items.map((item) => {
        const tool = lookupTool(item.toolId);
        const recommendation = item.recommendation || tool?.name || 'Podle požadavků úkolu';
        return `<article class="panel compare-row"><div><span class="mini-label">${escape(item.task)}</span><h2>${tool ? `<a href="${toolLink(tool)}">${escape(recommendation)}</a>` : escape(recommendation)}</h2></div><div><p>${escape(item.reason)}</p>${item.evidence ? `<p class="compare-proof">${escape(item.evidence)}</p>` : ''}<div class="card-actions">${external(item.docUrl, 'Podklad k doporučení')}${proof(item.checkedAt)}</div></div></article>`;
      }).join('')}</div>`;
  }

  function persistSet(set, key, id) {
    if (set.has(id)) set.delete(id);
    else set.add(id);
    save(key, [...set]);
    return set.has(id);
  }

  function restoreButton(action, id, stage = '') {
    [...document.querySelectorAll(`button[data-action="${action}"]`)].find((button) => button.dataset.id === id && (!stage || button.dataset.stage === stage))?.focus({ preventScroll: true });
  }

  function route() {
    if (state.route !== 'obdobi') {
      clearTimeout(poll);
      periodKey = '';
      periodData = null;
      periodLoading = false;
      if (state.route === 'pet-minut') void loadToday();
      return;
    }
    if (!periodParams()) { periodData = null; periodKey = ''; periodLoading = false; render(); return; }
    void loadPeriod();
  }

  const actions = {
    'period-generate': generate,
    'period-retry': () => loadPeriod(),
    'period-more': () => loadPeriod({ more: true }),
    'feature-rank': (_button, id) => {
      if (Object.hasOwn(rankings, id)) go('funkce', id === 'all' ? '' : id);
    },
    'feature-stage': (button, id) => {
      const feature = lookupFeature(id);
      if (!feature) return;
      const { stage } = button.dataset;
      if (featureStates[id] === stage) delete featureStates[id];
      else featureStates[id] = stage;
      save('feature-states', featureStates);
      saveUpdate(feature);
      render();
      restoreButton('feature-stage', id, stage);
    },
    'feature-favorite': (_button, id) => {
      const feature = lookupFeature(id);
      if (!feature) return;
      toastMessage(persistSet(featureFavorites, 'feature-favorites', id) ? 'Funkce byla uložena.' : 'Funkce byla odebrána z oblíbených.');
      saveUpdate(feature);
      render();
      restoreButton('feature-favorite', id);
    },
    'lesson-done': (_button, id) => {
      if (!lessons.some((item) => item.id === id)) return;
      const completed = persistSet(completeLessons, 'complete-lessons', id);
      toastMessage(completed ? 'Lekce byla označena za dokončenou.' : 'Lekci máte znovu rozpracovanou.');
      render();
      restoreButton('lesson-done', id);
    },
  };

  function saveUpdate(feature) {
    if (!feature.articleId) return;
    if (featureStates[feature.id] || featureFavorites.has(feature.id)) savedUpdates[feature.id] = feature;
    else delete savedUpdates[feature.id];
    save('feature-updates', savedUpdates);
  }

  const pages = {
    chatgpt: () => profile(lookupTool('chatgpt')),
    claude: () => profile(lookupTool('claude')),
    nastroje: directory,
    funkce: () => { selection = Object.hasOwn(rankings, state.routeId) ? state.routeId : 'all'; return featurePage(); },
    akademie: academy,
    objevuj: discoveriesPage,
    srovnani: comparison,
    obdobi: periodPage,
  };

  function input(target) {
    if (target.id !== 'tool-search') return;
    toolSearch = target.value;
    document.querySelector('#product-results').innerHTML = filteredTools();
  }

  function change(target) {
    if (target.id === 'tool-category') { toolCategory = target.value; document.querySelector('#product-results').innerHTML = filteredTools(); return; }
    if (target.id === 'academy-level') levelFilter = target.value;
    else if (target.id === 'compare-task') compareTask = target.value;
    else if (target.id === 'feature-use') useFilter = target.value;
    else return;
    const id = target.id;
    render();
    document.getElementById(id)?.focus({ preventScroll: true });
  }

  function submit(form) {
    if (form.id !== 'period-range') return false;
    const selection = new FormData(form);
    const from = selection.get('from');
    const to = selection.get('to');
    if (typeof from !== 'string' || typeof to !== 'string' || from > to) toastMessage('Začátek období musí předcházet jeho konci.');
    else { range = { from, to }; void loadPeriod(); }
    return true;
  }

  return { pages, route, periodTabs, favoriteFeatures, actions, input, change, submit, loadToday, get todayBrief() { return todayBrief; } };
}
