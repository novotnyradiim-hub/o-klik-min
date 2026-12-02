import { availabilityLabel } from './availability.js';
import { extensions } from './extensions.js';
import { githubProjects, formatGitHubStars } from './github-content.js';
import { inNewsPeriod, newsPeriod, pragueDay } from './news-dates.js';

const platformNames = { all: 'Vše', chatgpt: 'ChatGPT', claude: 'Claude', other: 'Ostatní' };
export const newsPeriods = { all: 'Poslední novinky', today: 'Dnes', week: 'Tento týden', month: 'Tento měsíc' };
const providerKeys = ['chatgpt', 'claude'];
const videoPlatforms = {
  youtube: { name: 'YouTube', action: 'Přehrát na YouTube' },
  shorts: { name: 'YouTube Shorts', action: 'Přehrát na YouTube' },
  instagram: { name: 'Instagram', action: 'Otevřít na Instagramu' },
};
const tipSourceTypes = {
  youtube: { platform: 'YouTube', action: 'Přehrát na YouTube' },
  instagram: { platform: 'Instagram', action: 'Otevřít reel' },
  blog: { platform: 'Blog', action: 'Přečíst článek' },
  newsletter: { platform: 'Newsletter', action: 'Přečíst článek' },
  guide: { platform: 'Návod', action: 'Otevřít návod' },
};
const tipVerification = {
  creator: { label: 'Ukázka od tvůrce', description: 'Shrnutí vychází z přístupného obsahu tvůrce.' },
  docs: { label: 'Ověřeno podle dokumentace', description: 'Hlavní tvrzení potvrzuje oficiální dokumentace.' },
  tested: { label: 'Prakticky otestováno', description: 'Postup byl prakticky ověřen.' },
};

function namedPlatforms(text) {
  const platforms = [];
  if (/\b(?:chatgpt|codex)\b/i.test(text)) platforms.push('chatgpt');
  if (/\bclaude\b/i.test(text)) platforms.push('claude');
  return platforms;
}

export function articlePlatforms(item) {
  const declared = [...providerKeys, 'other'].filter((key) => Array.isArray(item.platforms) && item.platforms.includes(key));
  if (declared.length) return declared;

  const subject = `${item.toolLabel || ''} ${item.title || ''} ${item.feature?.service || ''} ${item.feature?.name || ''}`;
  const identified = new Set(namedPlatforms(subject));
  const category = Array.isArray(item.categories) ? item.categories : [];
  if (category.includes('ChatGPT a OpenAI') && /\bgpt[\s\u2010-\u2015-]*\d/i.test(subject) && /\bmodel|\bopenai\b/i.test(subject)) identified.add('chatgpt');
  if (identified.size) return [...identified];

  const description = `${item.summary || ''} ${item.novelty || ''}`;
  const mentions = namedPlatforms(description);
  const relevantLabels = { chatgpt: 'ChatGPT a OpenAI', claude: 'Claude a Anthropic' };
  const relevant = mentions.filter((platform) => category.includes(relevantLabels[platform]));
  return relevant.length ? relevant : ['other'];
}

const tipTools = (item) => Array.isArray(item.tools) ? item.tools.filter((name) => typeof name === 'string' && name.trim()) : [];

function articleTool(item, platform) {
  const tool = item.toolLabel?.trim() || item.feature?.service?.trim() || '';
  const subject = `${tool} ${item.title || ''} ${item.feature?.name || ''}`;
  if (platform === 'chatgpt' && /\bcodex\b/i.test(subject)) return 'Codex';
  if (platform === 'claude' && /\bclaude\s+code\b/i.test(subject)) return 'Claude Code';
  return articlePlatforms(item).length === 1 && tool ? tool : platformNames[platform];
}

const publicationOrder = (first, second) => Date.parse(second.publishedAt) - Date.parse(first.publishedAt);
const unverifiedStatus = ['leak', 'rumor', 'speculation'];
const sentenceBoundaries = typeof Intl.Segmenter === 'function' ? new Intl.Segmenter('cs', { granularity: 'sentence' }) : null;

export function firstSentence(copy) {
  const text = copy?.trim() || '';
  if (!sentenceBoundaries) return text;
  const [sentence] = sentenceBoundaries.segment(text);
  return sentence?.segment.trim() || '';
}

const storyBenefit = (item) => firstSentence(item.importance || item.summary || item.application)
  || 'V původním oznámení najdeš podrobnosti a dostupnost.';

export function featuredStory(items, now = new Date()) {
  const range = newsPeriod('7d', now);
  const verified = items.filter((item) => item.sourceType !== 'community'
    && (item.sourceType === 'official' || item.sources?.some((source) => source.official))
    && !unverifiedStatus.includes(item.status)
    && (/^\d{4}-\d{2}-\d{2}$/.test(item.publishedAt)
      ? Boolean(pragueDay(item.publishedAt)) && item.publishedAt <= range.to
      : Date.parse(item.publishedAt) <= now));
  const recent = verified.filter((item) => inNewsPeriod(item, range));
  return recent.toSorted((first, second) => (second.score ?? -1) - (first.score ?? -1) || publicationOrder(first, second))[0]
    || verified.toSorted(publicationOrder)[0];
}

export function createMagazine({ state, escape, date, time, ranked, score, storyLink, icon, safeHttpsUrl, modern, weeklyLink, weeklyRange }) {
  const currentStories = () => modern().filter(item => !item.archiveOnly);
  const platformFit = (platforms) => platforms.length > 0 && (state.magazinePlatform === 'all' || platforms.includes(state.magazinePlatform));
  const labels = (platforms) => platforms.map((platform) => `<span class="mag-provider" data-provider="${platform}">${platformNames[platform]}</span>`).join('');
  const storyLabels = (item) => articlePlatforms(item).map((platform) =>
    `<span class="mag-provider" data-provider="${platform}">${escape(articleTool(item, platform))}</span>`).join('');
  const votesFor = (id) => state.publicPages ? Number(state.voted.has(id)) : Math.max(0, Number(state.community.votes?.[id]) || 0);

  function platformControl(view = '') {
    const options = Object.entries(platformNames).filter(([key]) => view || key !== 'other');
    const selected = view === 'news' ? state.magazineNewsPlatform : view === 'tips' && state.tipsOther ? 'other' : state.magazinePlatform;
    return `<div class="mag-platforms" role="group" aria-label="Vybrat nástroj">${options.map(([key, title]) =>
      `<button class="mag-platform" type="button" data-action="mag-platform" data-platform="${key}" aria-pressed="${selected === key}">${title}</button>`).join('')}</div>`;
  }

  const sectionFilter = () => `<div class="mag-controls">${platformControl()}</div>`;

  function hero(item) {
    const noStory = state.loading ? 'Načítáme hlavní novinku…' : state.error
      ? 'Novinky se nepodařilo načíst.' : 'Novinky, tipy a rozšíření pro ChatGPT a Claude.';
    return `<section class="mag-hero" aria-labelledby="hero-title"><div class="mag-hero-inner">
      <div class="mag-hero-copy">
        ${item ? `<div class="mag-card-meta mag-hero-meta">${storyLabels(item)}<time datetime="${escape(item.publishedAt)}">${escape(date(item.publishedAt))}</time></div>` : ''}
        <h1 id="hero-title">${escape(item?.title || 'O klik míň')}</h1>
        <p class="mag-hero-summary">${escape(item ? storyBenefit(item) : noStory)}</p>
        <div class="mag-hero-actions">${item ? `<a class="mag-cta" href="${storyLink(item)}">Otevřít novinku</a>` : ''}
          <a class="mag-hero-link" href="#prehled">Všechny novinky</a>
        </div>
      </div>
      <div class="hero-globe" data-globe><img class="globe-poster" src="./globe-poster.webp" width="1280" height="1280" alt="" decoding="async" fetchpriority="high"></div>
    </div></section>`;
  }

  function clicks(featured = featuredStory(currentStories())) {
    const story = featuredStory(currentStories().filter((item) => item.id !== featured?.id));
    const tip = tipItems()[0];
    const video = videoItems().sort(publicationOrder)[0];
    const links = [
      story && { label: 'Další novinka', title: story.title, href: storyLink(story), symbol: 'news' },
      tip && { label: 'Tip k vyzkoušení', title: tip.title, href: itemLink('tipy', tip.id), symbol: 'spark' },
      video && { label: 'Video návod', title: video.title, href: safeHttpsUrl(video.url), symbol: 'video' },
    ].filter(Boolean);

    const latest = state.weekly?.items[0];
    if (!links.length && !latest) return '<div data-mag-clicks hidden></div>';
    return `<section class="mag-clicks" data-mag-clicks aria-labelledby="mag-clicks-title">
      <div class="mag-clicks-inner">
        <h2 id="mag-clicks-title">Stojí za klik</h2>
        <div class="mag-clicks-grid">${links.map(({ label, title, href, symbol }) => `
          <a class="mag-click" href="${escape(href)}"${symbol === 'video' ? ' referrerpolicy="no-referrer"' : ''}>
            <span class="mag-click-icon">${icon(symbol)}</span>
            <span class="mag-click-copy">
              <span class="mag-click-type">${label}</span>
              <span class="mag-click-title">${escape(title)}</span>
            </span>
            ${icon('chevron', 'mag-click-arrow')}
          </a>`).join('')}
        </div>
        ${latest ? `<a class="mag-weekly-link" href="${weeklyLink(latest)}">${icon('calendar')}<span>Týden za 3 minuty</span><span class="mag-weekly-range">${escape(weeklyRange(latest))}</span>${icon('chevron')}</a>` : ''}
      </div>
    </section>`;
  }

  function home() {
    const story = featuredStory(currentStories());
    return hero(story) + clicks(story);
  }

  function sourceState(allStories) {
    const digest = state.digest;
    if (state.loading) return 'Načítám novinky…';
    const dateOfEdition = digest?.lastPublishedAt || allStories.reduce((latest, item) => Math.max(latest, Date.parse(item.publishedAt) || 0), 0);
    const formattedDate = dateOfEdition ? date(dateOfEdition) : '';
    const checkedAt = digest && Object.hasOwn(digest, 'lastCheckedAt') ? digest.lastCheckedAt : digest?.updatedAt;
    const checked = checkedAt ? `Poslední úspěšná kontrola zdrojů ${date(checkedAt)} v ${time(checkedAt)}` : 'První úspěšná kontrola zdrojů zatím neproběhla';
    const status = state.error || digest?.lastRunStatus === 'error' ? 'Aktualizace se nezdařila'
      : digest?.lastRunStatus === 'partial' ? 'Část zdrojů byla nedostupná'
      : ['running', 'queued'].includes(digest?.lastRunStatus) ? 'Probíhá aktualizace' : '';
    return [checked, formattedDate ? `Nejnovější zpráva z ${formattedDate}` : '', status].filter(Boolean).join(' · ');
  }

  function scoreMarkup(item) {
    if (state.publicPages && !Number.isFinite(item.score)) return '<div class="mag-card-rating"><span class="mag-score-label">Bez hodnocení</span></div>';
    const count = score(item);
    return `<div class="mag-card-rating" aria-label="Skóre přínosu ${count} ze 100"><span class="mag-score-label">Skóre přínosu</span><strong class="mag-score-value">${count}<span class="mag-score-max">/100</span></strong></div>`;
  }

  function story(item) {
    const votes = votesFor(item.id);
    const source = Array.isArray(item.sources) ? item.sources.find((entry) => safeHttpsUrl(entry?.url)) : null;
    const sourceUrl = safeHttpsUrl(source?.url);
    const sourceType = item.sourceType === 'community' ? 'Komunitní tip' : item.sourceType === 'official' || source?.official ? 'Oficiální zdroj' : '';
    return `<article class="mag-story" data-story-id="${escape(item.id)}">
      <div class="mag-card-copy mag-list-copy">
        <div class="mag-card-meta">${storyLabels(item)}<time datetime="${escape(item.publishedAt)}">${escape(date(item.publishedAt))}</time>${availabilityLabel(item) ? `<span class="mag-availability-tag">${escape(availabilityLabel(item))}</span>` : ''}</div>
        <h2><a href="${storyLink(item)}">${escape(item.title)}</a></h2>
        <p>${escape(storyBenefit(item))}</p>
        ${sourceUrl ? `<div class="meta">${sourceType ? `<span>${sourceType} · </span>` : ''}<a class="text-link" href="${escape(sourceUrl)}" target="_blank" rel="noopener noreferrer">${escape(source.name || 'Původní zdroj')}</a></div>` : ''}
      </div>
      <div class="mag-list-aside">${scoreMarkup(item)}${votes > 0 ? `<span class="mag-card-votes">${icon('vote')} ${state.publicPages ? 'Označeno jako užitečné' : `Užitečné · ${votes}`}</span>` : ''}</div>
    </article>`;
  }

  function feed() {
    const allStories = currentStories();
    const selected = state.magazineNewsPlatform;
    const providerStories = selected === 'all' ? allStories : allStories.filter((item) => articlePlatforms(item).includes(selected));
    const period = state.magazinePeriod;
    const range = newsPeriod(period);
    const filtered = providerStories.filter((item) => inNewsPeriod(item, range));
    const stories = state.magazineSort === 'newest' ? ranked(filtered, 'newest')
      : filtered.toSorted((first, second) => (Number.isFinite(second.score) ? score(second) : -1)
        - (Number.isFinite(first.score) ? score(first) : -1) || publicationOrder(first, second));
    const skeleton = '<div class="mag-grid mag-skeletons" aria-hidden="true"><div class="skeleton mag-card-skeleton"></div><div class="skeleton mag-card-skeleton"></div></div>';
    let cards = '<p class="mag-empty" role="status">Pro tento výběr zatím žádná novinka není.</p>';
    if (state.loading) cards = skeleton;
    else if (stories.length) cards = `<div class="mag-grid mag-news-grid">${stories.slice(0, state.magazineLimit).map(story).join('')}</div>`;
    else if (state.error) cards = '<p class="mag-empty" role="status">Zprávy se nepodařilo načíst. <button class="text-button" type="button" data-action="retry">Zkusit znovu</button></p>';
    else if (allStories.length) cards = '<p class="mag-empty" role="status">Pro tento výběr zatím žádná novinka není. <button class="text-button" type="button" data-action="mag-reset-news">Zobrazit poslední dostupné novinky</button></p>';
    return `<section class="mag-feed" id="novinky-vydani" aria-labelledby="novinky-heading" aria-busy="${state.loading}">
      <div class="mag-section-head"><h1 class="mag-section-title" id="novinky-heading" tabindex="-1">Novinky</h1>
        <p class="mag-intro">Zjisti, co se změnilo v ChatGPT, Claude a dalších nástrojích a jak to využít při práci.</p>
        <p class="mag-source-state" role="status">${escape(sourceState(allStories))}</p></div>
      <div class="mag-controls">${platformControl('news')}<label class="mag-sort"><span class="sr-only">Seřadit novinky</span><select id="mag-sort"><option value="newest" ${state.magazineSort === 'newest' ? 'selected' : ''}>Nejnovější</option><option value="score" ${state.magazineSort === 'score' ? 'selected' : ''}>Největší přínos</option></select></label></div>
      <div class="mag-platforms mag-periods" role="group" aria-label="Období novinek">${Object.entries(newsPeriods).map(([key, title]) => `<button class="mag-platform" type="button" data-action="mag-period" data-period="${key}" aria-pressed="${period === key}">${title}</button>`).join('')}</div>
      ${cards}${stories.length > state.magazineLimit ? '<button class="mag-more button" type="button" data-action="mag-more">Další novinky</button>' : ''}
    </section>`;
  }

  function tipsStatus() {
    const updatedAt = state.tips?.updatedAt;
    const lastCollectedAt = state.tips?.lastCollectedAt;
    const stamp = updatedAt && Number.isFinite(Date.parse(updatedAt))
      ? `Tipy aktualizovány ${date(updatedAt)} v ${time(updatedAt)}` : '';
    const lastCollection = lastCollectedAt && lastCollectedAt !== updatedAt && Number.isFinite(Date.parse(lastCollectedAt))
      ? `Zdroje načteny ${date(lastCollectedAt)} v ${time(lastCollectedAt)}` : '';
    const currentEdition = [stamp || (state.tips?.items?.length ? 'Redakční výběr' : ''), lastCollection];
    if (state.tipsError) return [...currentEdition, 'Načtení se nezdařilo'].filter(Boolean).join(' · ');
    if (state.tipsLoading && !state.tips) return 'Načítám tipy…';
    const status = state.tips?.lastRunStatus;
    if (['error', 'partial'].includes(status)) currentEdition.push('Sběr ze zdrojů je omezený');
    else if (['running', 'busy'].includes(status)) currentEdition.push('Probíhá aktualizace tipů');
    else if (status === 'budget') currentEdition.push('Vydávání čeká na uvolnění limitu zpracování');
    else if (status === 'disabled') currentEdition.push('Automatický sběr je vypnutý');
    else if (state.tips?.editorReady === false) currentEdition.push('Automatické vydávání čeká na AI editora');
    return currentEdition.filter(Boolean).join(' · ');
  }

  const sectionOpening = (id, name, intro, status = '') => `<div class="mag-section-head">
    <h1 class="mag-section-title" id="${id}">${name}</h1>
    <p class="mag-intro">${intro}</p>
    ${status ? `<p class="mag-source-state" role="status">${escape(status)}</p>` : ''}
  </div>`;
  const itemLink = (section, id) => `#${section}/${encodeURIComponent(id)}`;
  const backLink = (section, label) => `<a class="text-link back-link mag-back" href="#${section}">${icon('chevron')} ${label}</a>`;
  const externalLink = (url, label, style = 'text-link mag-source-link') => url
    ? `<a class="${style}" href="${escape(url)}" target="_blank" rel="noopener noreferrer">${escape(label)}</a>` : '';
  const tag = (tool, provider) => `<span class="mag-provider" data-provider="${provider}">${escape(tool)}</span>`;
  const detailSection = (heading, content) => content ? `<section class="mag-detail-section"><h2>${heading}</h2>${content}</section>` : '';
  const paragraph = (copy) => copy ? `<p>${escape(copy)}</p>` : '';
  const stepsList = (steps) => steps?.length ? `<ol>${steps.map((step) => `<li>${escape(step)}</li>`).join('')}</ol>` : '';
  const unavailable = (back, message) => `<div class="mag-detail">${back}<p class="mag-empty" role="status">${message}</p></div>`;
  const detail = ({ back, title, lead, meta, body }) => `<article class="mag-detail">${back}
    <header class="mag-detail-head"><div class="mag-card-meta">${meta}</div><h1>${escape(title)}</h1>${paragraph(lead)}</header>
    <div class="mag-detail-content">${body}</div>
  </article>`;
  const tipTags = (item) => tipTools(item).map((tool) => tag(tool, namedPlatforms(tool)[0] || 'other')).join('');
  const tipItems = () => (Array.isArray(state.tips?.items) ? state.tips.items : [])
    .filter((item) => item?.source?.author && safeHttpsUrl(item.source.url));

  function tipDetail(id) {
    const back = backLink('tipy', 'Všechny tipy a triky');
    const item = tipItems().find((tip) => tip.id === id);
    if (!item) {
      if (state.tipsLoading || !state.tips && !state.tipsError) return unavailable(back, 'Načítám tip…');
      if (state.tipsError) return unavailable(back, 'Tip se nepodařilo načíst. <button class="text-button" type="button" data-action="retry-tips">Zkusit znovu</button>');
      return unavailable(back, 'Tento tip jsme nenašli.');
    }

    const { source } = item;
    const url = safeHttpsUrl(source.url);
    const type = Object.hasOwn(tipSourceTypes, source.platform) ? tipSourceTypes[source.platform] : tipSourceTypes.guide;
    const action = source.platform === 'instagram' && new URL(url).pathname.startsWith('/p/') ? 'Otevřít příspěvek' : type.action;
    const verification = Object.hasOwn(tipVerification, item.verification) ? tipVerification[item.verification] : null;
    const steps = Array.isArray(item.steps) ? item.steps : [];
    const links = (Array.isArray(item.references) ? item.references : []).map((reference) => ({
      title: reference?.title, url: safeHttpsUrl(reference?.url),
    })).filter((reference) => reference.title && reference.url && reference.url !== url);
    const facts = [['Tarif', item.price], ['Instalace', item.installation]]
      .filter(([, value]) => typeof value === 'string' && value.trim());
    const published = Number.isFinite(Date.parse(source.publishedAt))
      ? `<time datetime="${escape(source.publishedAt)}">${escape(date(source.publishedAt))}</time>` : '';
    const language = source.language === 'CS' ? 'CZ' : source.language;
    return detail({
      back, title: item.title, lead: firstSentence(item.benefit || item.summary), meta: tipTags(item),
      body: detailSection(steps.length ? 'Postup' : 'Jak začít', stepsList(steps) || (item.summary !== item.benefit ? paragraph(item.summary) : ''))
        + detailSection('Prompt', item.prompt ? `<pre class="mag-tip-prompt">${escape(item.prompt)}</pre>
          <button class="button mag-secondary" type="button" data-action="copy-tip-prompt" data-id="${escape(item.id)}">${icon('copy')} Zkopírovat prompt</button>` : '')
        + detailSection('Co potřebuješ', facts.length ? `<dl class="facts">${facts.map(([label, value]) => `<div><dt>${label}</dt><dd>${escape(value)}</dd></div>`).join('')}</dl>` : '')
        + detailSection('Původní zdroj', `<p class="meta">${escape([source.author, type.platform, language].filter(Boolean).join(' · '))} ${published}</p>
          ${externalLink(url, action)}
          ${verification ? `<p class="meta" title="${verification.description}">${verification.label}</p>` : ''}
          ${links.length ? `<ul class="source-links">${links.map((link) => `<li>${externalLink(link.url, link.title)}</li>`).join('')}</ul>` : ''}`),
    });
  }

  const row = ({ route, item, meta, summary, aside = '', heading = 'h2' }) => `<article class="mag-list-item"><div class="mag-list-copy">
    ${meta ? `<div class="mag-card-meta">${meta}</div>` : ''}
    <${heading}><a href="${itemLink(route, item.id)}">${escape(item.title || item.name)}</a></${heading}>${paragraph(summary)}
  </div>${aside ? `<div class="mag-list-aside">${aside}</div>` : ''}</article>`;

  function tipNavigation() {
    const tabs = [['tipy', 'Krátké tipy'], ['prace', 'Pracovní postupy'], ['prompty', 'Prompty']];
    return `<nav class="mag-tip-tabs" aria-label="Tipy a triky">${tabs.map(([route, label]) =>
      `<a href="#${route}"${state.route === route ? ' aria-current="page"' : ''}>${label}</a>`).join('')}</nav>`;
  }

  function tipsPage() {
    const items = tipItems();
    const visible = items.filter((item) => {
      const tools = tipTools(item);
      if (state.tipsOther) return tools.some((tool) => namedPlatforms(tool).length === 0);
      return state.magazinePlatform === 'all' || namedPlatforms(tools.join(' ')).includes(state.magazinePlatform);
    });
    let cards = `<div class="mag-list">${visible.map((item) => row({ route: 'tipy', item, meta: tipTags(item), summary: firstSentence(item.benefit || item.summary) })).join('')}</div>`;
    if (!state.tips && state.tipsLoading) cards = '<div class="mag-grid mag-skeletons" aria-hidden="true"><div class="skeleton mag-card-skeleton"></div><div class="skeleton mag-card-skeleton"></div></div>';
    else if (!visible.length && !state.tipsError) cards = '<p class="mag-empty" role="status">Pro tento výběr zatím nemáme tip.</p>';
    return `<section class="mag-collection" aria-labelledby="tipy-heading" aria-busy="${state.tipsLoading}">
      ${sectionOpening('tipy-heading', 'Tipy a triky', 'Krátké návody, které můžeš rovnou vyzkoušet v ChatGPT nebo Claude.')}
      ${tipNavigation()}
      <p class="mag-source-state" role="status">${escape(tipsStatus())}</p>
      <div class="mag-controls">${platformControl('tips')}</div>
      ${state.tipsError ? `<p class="mag-tip-notice">${items.length ? 'Zobrazujeme poslední načtené tipy.' : 'Tipy se zatím nepodařilo načíst.'} <button class="text-button" type="button" data-action="retry-tips">Zkusit znovu</button></p>` : ''}
      ${cards}
    </section>`;
  }

  function extensionsPage() {
    const visible = extensions.filter((item) => platformFit([item.tool]));
    return `<section class="mag-collection" aria-labelledby="rozsireni-heading">
      ${sectionOpening('rozsireni-heading', 'Rozšíření', 'Pluginy sdružují nástroje, Skills popisují opakovatelné postupy a aplikace či konektory propojí ChatGPT nebo Claude s dalšími službami.')}
      ${sectionFilter()}
      <div class="mag-list">${visible.map((item) => row({ route: 'rozsireni', item, meta: extensionTags(item), summary: item.description })).join('')}</div>
      ${visible.length ? '' : '<p class="mag-empty" role="status">Pro tento nástroj zatím nemáme ověřené rozšíření.</p>'}
    </section>`;
  }

  const extensionTags = (item) => `${labels([item.tool])}<span class="mag-provider">${escape(item.type)}</span>`;
  function extensionDetail(id) {
    const back = backLink('rozsireni', 'Všechna rozšíření');
    const item = extensions.find((extension) => extension.id === id);
    if (!item) return unavailable(back, 'Toto rozšíření jsme nenašli.');
    return detail({
      back, title: item.title, lead: item.description, meta: extensionTags(item),
      body: detailSection('Příklad použití', paragraph(item.example))
        + detailSection('Co potřebuješ', paragraph(item.permissions))
        + detailSection('Jak rozšíření zapnout', paragraph(item.where) + stepsList(item.steps))
        + detailSection('Dokumentace', externalLink(safeHttpsUrl(item.url), 'Otevřít oficiální návod')
          + `<p class="mag-verified">Ověřeno ${escape(date(item.checkedAt))}</p>`),
    });
  }

  const githubStars = (item) => `<div class="mag-github-stars"><strong title="${item.stars.toLocaleString('cs-CZ')} hvězd">${escape(formatGitHubStars(item.stars))}</strong>
    <time datetime="${escape(item.verifiedAt)}">Ověřeno ${escape(date(item.verifiedAt))}</time></div>`;
  const repositoryLink = (item) => externalLink(safeHttpsUrl(item.url), 'Otevřít na GitHubu');
  function githubTrends() {
    const edition = state.githubTrends;
    const projects = edition?.projects?.filter((item) => safeHttpsUrl(item.url) && Number.isSafeInteger(item.gained) && item.gained > 0) || [];
    const hasPeriod = edition?.from && edition?.to;
    const status = state.githubTrendsError ? 'Přehled trendů se nepodařilo načíst.'
      : !edition ? 'Načítám přehled trendů…'
      : !hasPeriod ? 'Sběr nejdřív potřebuje sedm dní měření.'
      : !projects.length ? 'Za toto období jsme nezaznamenali růst u žádného sledovaného projektu.' : '';
    return `<section class="mag-github-trends" aria-labelledby="github-trends-heading" data-github-trends>
      <h2 id="github-trends-heading" class="mag-github-heading">Teď frčí v AI</h2>
      <p class="mag-github-subtitle">AI projekty podle přírůstku hvězd na GitHubu za sedm dní.</p>
      ${hasPeriod ? `<p class="mag-source-state"><time datetime="${escape(edition.from)}">${escape(date(edition.from))}</time> až <time datetime="${escape(edition.to)}">${escape(date(edition.to))}</time></p>` : ''}
      ${status ? `<p class="mag-source-state" role="status">${status}</p>` : `<ol class="mag-list mag-trend-list">${projects.map((item) => {
        const gained = item.gained.toLocaleString('cs-CZ');
        return `<li class="mag-list-item"><div class="mag-list-copy">
          <h3>${externalLink(safeHttpsUrl(item.url), item.name, 'mag-trend-link')}</h3>
          <p class="mag-trend-owner">${escape(item.owner)}</p>${paragraph(item.description)}
        </div><div class="mag-list-aside mag-github-stars"><strong aria-label="Přírůstek hvězd za sedm dní ${gained}">+${gained} ★</strong><span>za 7 dní</span></div></li>`;
      }).join('')}</ol>`}
    </section>`;
  }

  function githubPage() {
    return `<section class="mag-collection" aria-labelledby="github-heading">
      ${sectionOpening('github-heading', 'GitHub', 'GitHub je místo, kde lidé sdílejí a vyvíjejí software. Tady najdeš výběr projektů, které se dají prakticky využít.',
        'Počet hvězd ukazuje popularitu projektu na GitHubu.')}
      ${githubTrends()}
      <section aria-labelledby="github-selection-heading"><h2 class="mag-github-heading" id="github-selection-heading">Praktické projekty</h2>
        <div class="mag-list">${githubProjects.map((item) => row({ route: 'github', item, summary: item.summary, aside: githubStars(item) + repositoryLink(item), heading: 'h3' })).join('')}</div>
      </section>
    </section>`;
  }

  function githubDetail(id) {
    const back = backLink('github', 'Všechny projekty');
    const item = githubProjects.find((project) => project.id === id);
    if (!item) return unavailable(back, 'Tento projekt jsme nenašli.');
    return detail({
      back, title: item.name, lead: item.summary, meta: githubStars(item),
      body: detailSection('Pro koho se hodí', paragraph(item.audience))
        + detailSection('S čím funguje', paragraph(item.compatibility))
        + detailSection('Vyzkoušej si', paragraph(item.example) + stepsList(item.steps))
        + detailSection('Návod', externalLink(safeHttpsUrl(item.guideUrl), item.guideLabel || 'Oficiální návod') + `<p>${repositoryLink(item)}</p>`),
    });
  }

  function videoCard(item) {
    const platform = videoPlatforms[item.platform];
    const views = Number.isSafeInteger(item.views)
      ? `<span title="Ověřeno ${escape(date(item.viewsCheckedAt))}">${item.views.toLocaleString('cs-CZ')} zhlédnutí</span>` : '';
    return `<article class="mag-video-card"><a class="mag-video-link" href="${escape(safeHttpsUrl(item.url))}" referrerpolicy="no-referrer">
      <div class="mag-video-thumbnail">
        <img class="mag-video-image" src="${escape(safeHttpsUrl(item.thumbnail))}" alt="" loading="lazy" decoding="async" referrerpolicy="no-referrer">
        <span class="mag-video-play" aria-hidden="true"></span>
      </div>
      <div class="mag-video-copy">
        <div class="mag-card-meta"><span class="mag-provider">${platform.name}</span><time datetime="${escape(item.publishedAt)}">${escape(date(item.publishedAt))}</time>${views}</div>
        <h2>${escape(item.title)}</h2>
        <p>${escape(item.summary)}</p>
        <span class="mag-video-source">${escape(item.author)} · ${platform.action}</span>
      </div>
    </a></article>`;
  }

  function videoItems() {
    return (state.videoGuides?.items || [])
      .filter((item) => Object.hasOwn(videoPlatforms, item.platform) && safeHttpsUrl(item.url) && safeHttpsUrl(item.thumbnail));
  }

  function videoResults() {
    const popular = state.videosSort === 'popular';
    const items = videoItems().filter((item) => !popular || Number.isSafeInteger(item.views))
      .sort((a, b) => (popular ? b.views - a.views : 0) || publicationOrder(a, b));
    let body;
    if (items.length) body = `<div class="mag-video-grid">${items.map(videoCard).join('')}</div>`;
    else if (state.videosError) body = '<p class="mag-empty" role="status">Videa se nepodařilo načíst. <button class="text-button" type="button" data-action="retry-videos">Zkusit znovu</button></p>';
    else if (!state.videoGuides) body = '<p class="mag-empty" role="status">Načítám videa…</p>';
    else body = `<p class="mag-empty" role="status">${popular ? 'U dostupných videí zatím nemáme ověřenou sledovanost.' : 'Na ověřené video návody zatím čekáme.'}</p>`;
    return `<div data-video-results>
      ${popular && items.length ? '<p class="mag-source-state">Pořadí podle dostupného počtu zhlédnutí u videí z tohoto výběru.</p>' : ''}
      ${body}
    </div>`;
  }

  function videoPage() {
    return `<section class="mag-collection" aria-labelledby="video-heading">
      ${sectionOpening('video-heading', 'Video návody', 'Podívej se, jak lidé používají AI při práci, od rychlých tipů po podrobné postupy.')}
      <div class="mag-controls"><div class="mag-platforms" role="group" aria-label="Řazení video návodů">
        ${[['newest', 'Nejnovější'], ['popular', 'Nejsledovanější']].map(([value, name]) =>
          `<button class="mag-platform" type="button" data-action="video-sort" data-sort="${value}" aria-pressed="${state.videosSort === value}">${name}</button>`).join('')}
      </div></div>
      ${videoResults()}
    </section>`;
  }

  return { home, clicks, feed, tipsPage, tipDetail, tipNavigation, extensionsPage, extensionDetail,
    githubPage, githubDetail, githubTrends, videoPage, videoResults, storyLabels, scoreMarkup, votesFor };
}
