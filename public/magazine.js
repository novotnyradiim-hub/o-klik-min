import { extensions } from './extensions.js';
import { inNewsPeriod, newsPeriod } from './news-dates.js';

const platformNames = { all: 'Vše', chatgpt: 'ChatGPT', claude: 'Claude', other: 'Ostatní' };
export const newsPeriods = { all: 'Poslední novinky', today: 'Dnes', week: 'Tento týden', month: 'Tento měsíc' };
const providerKeys = ['chatgpt', 'claude'];
const tipSourceTypes = {
  youtube: { platform: 'YouTube', action: 'Přehrát na YouTube', icon: 'video' },
  instagram: { platform: 'Instagram', action: 'Otevřít reel', icon: 'video' },
  blog: { platform: 'Blog', action: 'Přečíst článek', icon: 'book' },
  newsletter: { platform: 'Newsletter', action: 'Přečíst článek', icon: 'book' },
  guide: { platform: 'Návod', action: 'Otevřít návod', icon: 'link' },
};
const tipVerification = {
  creator: { label: 'Ukázka od tvůrce', description: 'Shrnutí vychází z přístupného obsahu tvůrce.' },
  docs: { label: 'Ověřeno podle dokumentace', description: 'Hlavní tvrzení potvrzuje oficiální dokumentace.' },
  tested: { label: 'Prakticky otestováno', description: 'Postup byl prakticky ověřen.' },
};

function namedPlatforms(text) {
  const platforms = [];
  if (/\bchatgpt\b|\bopenai codex\b/i.test(text)) platforms.push('chatgpt');
  if (/\bclaude\b/i.test(text)) platforms.push('claude');
  return platforms;
}

export function articlePlatforms(item) {
  const declared = [...providerKeys, 'other'].filter((key) => Array.isArray(item.platforms) && item.platforms.includes(key));
  if (declared.length) return declared;

  const subject = `${item.title || ''} ${item.feature?.service || ''} ${item.feature?.name || ''}`;
  const identified = new Set(namedPlatforms(subject));
  const category = Array.isArray(item.categories) ? item.categories : [];
  if (category.includes('ChatGPT a OpenAI') && /\bcodex\b/i.test(subject)) identified.add('chatgpt');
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
  const tool = typeof item.toolLabel === 'string' ? item.toolLabel.trim() : '';
  const subject = `${tool} ${item.title || ''} ${item.feature?.name || ''}`;
  if (platform === 'chatgpt' && /\bcodex\b/i.test(subject)) return 'Codex';
  if (platform === 'claude' && /\bclaude\s+code\b/i.test(subject)) return 'Claude Code';
  return articlePlatforms(item).length === 1 && tool ? tool : platformNames[platform];
}

export function createMagazine({ state, escape, date, time, ranked, score, statusNames, storyLink, icon, safeHttpsUrl, modern }) {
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

  function hero() {
    return `<section class="mag-hero" aria-labelledby="hero-title"><div class="mag-hero-inner">
      <div class="mag-hero-copy"><h1 id="hero-title">O klik <span>míň</span></h1>
        <p class="mag-hero-summary">Co je nového v ChatGPT a Claude a jak si tím ulehčit práci.</p>
        <a class="mag-cta" href="#novinky-vydani">Přejít na novinky</a>
      </div>
      <div class="hero-globe" data-globe><img class="globe-poster" src="./globe-poster.png" alt="" decoding="async" fetchpriority="high"></div>
    </div></section>`;
  }

  function sourceState(allStories) {
    const digest = state.digest;
    if (state.loading) return 'Načítám novinky…';
    const dateOfEdition = allStories.reduce((latest, item) => Math.max(latest, Date.parse(item.publishedAt) || 0), 0);
    const formattedDate = dateOfEdition ? date(dateOfEdition) : '';
    if (state.publicPages) {
      if (state.error) return 'Zveřejněná data se nepodařilo načíst';
      const checked = digest?.updatedAt ? `Kontrola zdrojů ${date(digest.updatedAt)} v ${time(digest.updatedAt)}` : 'První kontrola zdrojů zatím neproběhla';
      return [checked, formattedDate ? `Nejnovější zpráva z ${formattedDate}` : '', digest?.lastRunStatus === 'partial' ? 'Část zdrojů nedostupná' : ''].filter(Boolean).join(' · ');
    }
    const edition = allStories.some((item) => item.origin === 'live') ? 'Poslední vydání' : 'Redakční výběr';
    if (state.error) return formattedDate ? `${edition} · ${formattedDate} · Aktualizace se nezdařila` : 'Zobrazení novinek se nepodařilo aktualizovat';
    const running = ['running', 'queued'].includes(digest?.lastRunStatus);
    if (running) return 'Probíhá aktualizace';
    if (['error', 'partial'].includes(digest?.lastRunStatus)) {
      return formattedDate ? `${edition} · ${formattedDate} · Omezený sběr` : 'Sběr zdrojů je omezený';
    }
    if (edition === 'Redakční výběr' && formattedDate) return `${edition} · ${formattedDate}`;
    if (digest?.updatedAt) return `Aktualizováno ${date(digest.updatedAt)} v ${time(digest.updatedAt)}`;
    return formattedDate ? `${edition} · ${formattedDate}` : 'Čekáme na ověřené zprávy';
  }

  function scoreMarkup(item) {
    if (state.publicPages && !Number.isFinite(item.score)) return '<div class="mag-card-rating"><span class="mag-score-label">Bez hodnocení</span></div>';
    const count = score(item);
    return `<div class="mag-card-rating" aria-label="Skóre přínosu ${count} ze 100"><span class="mag-score-label">Skóre přínosu</span><strong class="mag-score-value">${count}<span class="mag-score-max">/100</span></strong></div>`;
  }

  function story(item, lead) {
    const votes = votesFor(item.id);
    const source = Array.isArray(item.sources) ? item.sources.find((entry) => safeHttpsUrl(entry?.url)) : null;
    const sourceUrl = safeHttpsUrl(source?.url);
    const sourceType = item.sourceType === 'community' ? 'Komunitní tip' : item.sourceType === 'official' ? 'Oficiální zdroj' : '';
    return `<article class="mag-story${lead ? ' mag-story-lead' : ''}" data-story-id="${escape(item.id)}">
      <div class="mag-card-meta">${storyLabels(item)}<time datetime="${escape(item.publishedAt)}">${escape(date(item.publishedAt))}</time></div>
      <div class="mag-card-copy"><h3><a href="${storyLink(item)}">${escape(item.title)}</a></h3>
        ${item.importance || item.summary ? `<p>${escape(item.importance || item.summary)}</p>` : ''}
        ${statusNames[item.status] ? `<span class="mag-card-status">${escape(statusNames[item.status])}</span>` : ''}
        ${sourceUrl ? `<div class="meta">${sourceType ? `<span>${sourceType} · </span>` : ''}<a class="text-link" href="${escape(sourceUrl)}" target="_blank" rel="noopener noreferrer">${escape(source.name || 'Původní zdroj')}</a></div>` : ''}
      </div>
      ${scoreMarkup(item)}${votes > 0 ? `<span class="mag-card-votes">${icon('vote')} ${state.publicPages ? 'Označeno jako užitečné' : `Užitečné · ${votes}`}</span>` : ''}
    </article>`;
  }

  function feed() {
    const allStories = modern();
    const selected = state.magazineNewsPlatform;
    const providerStories = selected === 'all' ? allStories : allStories.filter((item) => articlePlatforms(item).includes(selected));
    const period = state.magazinePeriod;
    const range = newsPeriod(period);
    const stories = ranked(period === 'all' ? providerStories : providerStories.filter((item) => inNewsPeriod(item, range)), state.magazineSort);
    const skeleton = '<div class="mag-grid mag-skeletons" aria-hidden="true"><div class="skeleton mag-card-skeleton"></div><div class="skeleton mag-card-skeleton"></div></div>';
    let cards = '<p class="mag-empty" role="status">Pro tento výběr zatím žádná novinka není.</p>';
    if (state.loading) cards = skeleton;
    else if (stories.length) cards = `<div class="mag-grid mag-news-grid">${stories.slice(0, state.magazineLimit).map((item, index) => story(item, index === 0)).join('')}</div>`;
    else if (state.error) cards = '<p class="mag-empty" role="status">Zprávy se nepodařilo načíst. <button class="text-button" type="button" data-action="retry">Zkusit znovu</button></p>';
    else if (period !== 'all') cards = '<p class="mag-empty" role="status">V tomto období zatím žádná novinka není. <button class="text-button" type="button" data-action="mag-period" data-period="all">Zobrazit poslední dostupné novinky</button></p>';
    return `<section class="mag-feed" id="novinky-vydani" aria-labelledby="novinky-heading" aria-busy="${state.loading}">
      <div class="mag-section-head"><h2 class="mag-section-title" id="novinky-heading" tabindex="-1">Novinky</h2><p class="mag-source-state" role="status">${escape(sourceState(allStories))}</p></div>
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

  function tipDetails(item) {
    const steps = Array.isArray(item.steps) ? item.steps : [];
    const links = (Array.isArray(item.references) ? item.references : []).map((reference) => ({
      title: reference?.title, url: safeHttpsUrl(reference?.url),
    })).filter((reference) => reference.title && reference.url);
    const facts = [['Cena / tarif', item.price], ['Instalace', item.installation], ['Náročnost', item.difficulty]]
      .filter(([, value]) => typeof value === 'string' && value.trim());
    if (!steps.length && !links.length && !facts.length && !item.prompt) return '';

    const heading = steps.length ? 'Postup' : item.prompt ? 'Použitelný prompt' : 'Podrobnosti a podklady';
    return `<details class="mag-steps"><summary>${heading} ${icon('down')}</summary>
      ${steps.length ? `<ol>${steps.map((step) => `<li>${escape(step)}</li>`).join('')}</ol>` : ''}
      ${item.prompt ? `<pre class="mag-tip-prompt">${escape(item.prompt)}</pre><button class="button mag-secondary" type="button" data-action="copy-tip-prompt" data-id="${escape(item.id)}">${icon('copy')} Zkopírovat prompt</button>` : ''}
      ${facts.length ? `<dl class="facts">${facts.map(([label, value]) => `<div><dt>${label}</dt><dd>${escape(value)}</dd></div>`).join('')}</dl>` : ''}
      ${links.length ? `<ul class="clean-list">${links.map(({ title, url }) => `<li><a href="${escape(url)}" target="_blank" rel="noopener noreferrer">${escape(title)}</a></li>`).join('')}</ul>` : ''}
    </details>`;
  }

  function tipCard(item) {
    const { source } = item;
    const url = safeHttpsUrl(source.url);
    const type = Object.hasOwn(tipSourceTypes, source.platform) ? tipSourceTypes[source.platform] : tipSourceTypes.guide;
    const action = source.platform === 'instagram' && new URL(url).pathname.startsWith('/p/') ? 'Otevřít příspěvek' : type.action;
    const verification = Object.hasOwn(tipVerification, item.verification) ? tipVerification[item.verification] : null;
    const tags = tipTools(item).map((tool) => `<span class="mag-provider" data-provider="${namedPlatforms(tool)[0] || 'other'}">${escape(tool)}</span>`).join('');
    const published = source.publishedAt && Number.isFinite(Date.parse(source.publishedAt))
      ? `<span aria-hidden="true">·</span><time datetime="${escape(source.publishedAt)}">${escape(date(source.publishedAt))}</time>` : '';
    const language = source.language === 'CS' ? 'CZ' : source.language;
    return `<article class="mag-tip" data-tip-id="${escape(item.id)}">
      <div class="mag-card-meta">${tags}${item.topic ? `<span class="mag-card-status">${escape(item.topic)}</span>` : ''}</div>
      <h2>${escape(item.title)}</h2><p>${escape(item.summary)}</p>
      <p class="mag-tip-benefit"><strong>Proč to zkusit</strong> ${escape(item.benefit)}</p>
      ${verification ? `<p class="meta" title="${verification.description}">${escape(verification.label)}</p>` : ''}
      ${tipDetails(item)}
      <div class="mag-tip-footer"><p class="meta"><strong>${escape(source.author)}</strong><span>· ${type.platform}</span>${language ? `<span>· ${escape(language)}</span>` : ''}${published}</p>
        <a class="button" href="${escape(url)}" target="_blank" rel="noopener noreferrer" aria-label="${escape(action + ' – ' + item.title)}">${icon(type.icon)} ${action}</a>
      </div>
    </article>`;
  }

  function tipsPage() {
    const items = (Array.isArray(state.tips?.items) ? state.tips.items : []).filter((item) => item?.source?.author && safeHttpsUrl(item.source.url));
    const visible = items.filter((item) => {
      const tools = tipTools(item);
      if (state.tipsOther) return tools.some((tool) => namedPlatforms(tool).length === 0);
      return state.magazinePlatform === 'all' || namedPlatforms(tools.join(' ')).includes(state.magazinePlatform);
    });
    let cards = `<div class="mag-grid">${visible.map(tipCard).join('')}</div>`;
    if (!state.tips && state.tipsLoading) cards = '<div class="mag-grid mag-skeletons" aria-hidden="true"><div class="skeleton mag-card-skeleton"></div><div class="skeleton mag-card-skeleton"></div></div>';
    else if (!visible.length && !state.tipsError) cards = '<p class="mag-empty" role="status">Pro tento výběr zatím nemáme tip.</p>';
    return `<section class="mag-collection" aria-labelledby="tipy-heading" aria-busy="${state.tipsLoading}">
      <div class="mag-section-head"><h1 class="mag-section-title" id="tipy-heading">Tipy a triky</h1><p class="mag-source-state" role="status">${escape(tipsStatus())}</p></div>
      <div class="mag-controls">${platformControl('tips')}</div>
      ${state.tipsError ? `<p class="mag-tip-notice">${items.length ? 'Zobrazujeme poslední načtené tipy.' : 'Tipy se zatím nepodařilo načíst.'} <button class="text-button" type="button" data-action="retry-tips">Zkusit znovu</button></p>` : ''}
      ${cards}
      <nav class="mag-tip-library" aria-label="Další návody a prompty"><a class="text-link" href="#prace">Pracovní postupy</a><a class="text-link" href="#prompty">Knihovna promptů</a></nav>
    </section>`;
  }

  function extensionsPage() {
    const visible = extensions.filter((item) => platformFit([item.tool]));
    return `<section class="mag-collection" aria-labelledby="rozsireni-heading"><div class="mag-section-head"><h1 class="mag-section-title" id="rozsireni-heading">Rozšíření</h1></div>${sectionFilter()}
      <div class="mag-grid">${visible.map((item) => {
        const url = safeHttpsUrl(item.url);
        return `<article class="mag-extension"><div class="mag-card-meta">${labels([item.tool])}<span class="mag-card-status">${escape(item.type)}</span></div>
          <h2>${escape(item.title)}</h2><p>${escape(item.description)}</p>
          <details class="mag-steps"><summary>Jak zapnout ${icon('down')}</summary>
            <p>${escape(item.where)}</p><ol>${item.steps.map((step) => `<li>${escape(step)}</li>`).join('')}</ol><p><strong>Přístup k datům</strong> ${escape(item.permissions)}</p>
            ${url ? `<a class="text-link mag-source-link" href="${escape(url)}" target="_blank" rel="noopener noreferrer">${icon('link')} Oficiální návod</a>` : ''}
            ${item.checkedAt ? `<p class="mag-verified">Ověřeno ${escape(date(item.checkedAt))}</p>` : ''}
          </details></article>`;
      }).join('')}</div>
      ${visible.length ? '' : '<p class="mag-empty" role="status">Pro tento nástroj zatím nemáme ověřené rozšíření.</p>'}
    </section>`;
  }

  return { news: () => hero() + feed(), feed, tipsPage, extensionsPage, storyLabels, scoreMarkup, votesFor };
}
