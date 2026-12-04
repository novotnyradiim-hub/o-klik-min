const marketing = /\b(?:behind the scenes|case stud(?:y|ies)|community stories|customer stor(?:y|ies)|for investors|funding|how [A-Z][\w -]+ (?:uses|used)|interview|livestream|meetup|monthly recap|podcast|press round-?up|prompt to practice|sponsorship|testimonial|weekly recap|what['’]?s new in .+\b20\d\d)\b/iu;
const consumer = /\b(?:apple watch|gift cards?|movies? (?:and )?showtimes?|shopping assistant|sports scores?|tickets? (?:nearby|for concerts)|wallpapers?)\b/iu;
const change = /\b(?:add(?:s|ed|ing)?|allow(?:s|ed|ing)?|available|enable(?:s|d)?|introduc(?:e[sd]?|ing)|launch(?:es|ed|ing)?|new|now|preview|releas(?:e[sd]?|ing)|roll(?:s|ed|ing)? out|support(?:s|ed)?)\b/iu;

const productUpdates = new Set(['openai-release-notes', 'claude-blog']);
const productTopic = /\b(?:chatgpt|claude|codex|gpt-[\d.]+|desktop app|mobile app|file uploads?|memory|voice|projects?|canvas|search|connectors?|skills|workspaces?|artifacts?|models?|spreadsheets?|attachments?|workflows?)\b/iu;
const releaseFeature = /^\s*(?:[-*+]\s+|\d+\.\s+)?(?:added|introduced|enabled|now supports?)\s+([^\n]{16,220})/imu;
const commercial = /\b(?:acquisitions?|appoints?|partnership|funding|finances|pricing|discounts?|healthcare|clinical|medical|national security|frontier risks?|watermarking|encryption)\b/iu;

const workflows = [
  {
    source: /^google-workspace-/u,
    match: /(?:\b(?:mcp servers?|workspace mcp)\b.{0,90}\bcli\b|\bcli\b.{0,90}\b(?:mcp servers?|workspace mcp)\b)/iu,
    topic: 'Automatizace', value: 91,
    title: 'Google Workspace nabízí přístup pro AI nástroje přes MCP a CLI',
    summary: 'Google zpřístupňuje rozhraní MCP a příkazovou řádku pro připojení AI nástrojů k Workspace.',
    importance: 'Schválený nástroj může dohledat podklady přímo ve Workspace bez vlastní integrace každé služby.',
    application: 'Na testovacím účtu s přístupem povoleným správcem vyhledej známý soubor na Disku a ověř odkaz i oprávnění.',
  },
  {
    source: /^anthropic-code$/u,
    match: /\bfixed PDFs?, images and .{0,160}\bapplication\/octet-stream\b.{0,110}\breading the PDFs\b/iu,
    topic: 'Produktivita', value: 94,
    title: 'Claude Code znovu přečte PDF doručená jako obecný soubor',
    summary: 'Claude Code opravuje načtení PDF z webů a serverů MCP, které soubor označí jako obecná binární data.',
    importance: 'Při dohledávání podkladů přestane vadit konkrétní typ chybného označení PDF na straně úložiště.',
    application: 'Otevři přes stejný zdroj dříve nečitelný technický list a porovnej jeden převzatý údaj s originálem.',
  },
  {
    source: /^microsoft-excel$/u,
    match: /\bnew entity and dot functions are rolling out to Insiders\b/iu,
    topic: 'Excel a kancelářské aplikace', value: 94,
    title: 'Excel spojuje vlastnosti produktu do jedné hodnoty pro vzorce',
    summary: 'Nové funkce entity a dot umožňují v Excelu vytvořit vlastní datový typ a ve vzorcích pracovat s jeho jednotlivými poli.',
    importance: 'Vlastnosti produktu, jako dodavatel a certifikace, můžeš držet společně a číst je z jedné hodnoty.',
    application: 'V betaverzi vytvoř na kopii ceníku z jednoho řádku entitu, získej ve vedlejší buňce pole Dodavatel a porovnej ho se zdrojem.',
    conditions: 'Microsoft funkci zavádí v kanálu Beta programu Microsoft 365 Insider na Windows, Macu a v Excelu pro web.',
  },
  {
    source: /^microsoft-copilot$/u,
    match: /\b(?:copilot.{0,105}without (?:a )?microsoft 365 subscription|without (?:a )?microsoft 365 subscription.{0,80}copilot)\b/iu,
    topic: 'Excel a kancelářské aplikace', value: 82,
    title: 'Microsoft rozšiřuje možnosti pořízení Copilotu',
    summary: 'Microsoft popisuje pořízení Copilotu bez předplatného Microsoft 365.',
    importance: 'Při výběru nástroje do kanceláře lze samostatnou nabídku porovnat s firemní licencí.',
    application: 'Na stránce Microsoftu ověř, zda je nabídka dostupná pro tvůj účet a obsahuje nástroje, které používáš v Excelu nebo Wordu.',
  },
  {
    match: /\bworkflows? (?:for|with|in|using) (?:microsoft )?excel workbooks?\b/iu,
    topic: 'Excel a kancelářské aplikace', value: 92,
    title: 'Pracovní postupy pro excelové sešity',
    summary: 'Vydavatel přidává pracovní postupy pro práci s excelovými sešity.',
    importance: 'Opakovanou práci s tabulkami můžeš ověřit na jednom zkušebním sešitu.',
    application: 'Zkus popsaný postup na kopii sešitu a porovnej vzorce a kontrolní součet s originálem.',
  },
  {
    match: /\b(?:edit|update|modify|change|write to)\w*\b.{0,35}\b(?:excel workbooks?|excel spreadsheets?|google sheets|spreadsheet cells?)\b/iu,
    topic: 'Excel a kancelářské aplikace', value: 95,
    title: 'Úpravy přímo v tabulkách',
    summary: 'Změna přidává nebo rozšiřuje úpravy v tabulkách.',
    importance: 'Pravidelnou aktualizaci tabulky můžeš řešit přímo v sešitu.',
    application: 'Na zkušební kopii změň jednu vstupní hodnotu a ověř, že se správně přepočítají navazující vzorce.',
  },
  {
    match: /\b(?:extract|convert|read)\w*\b.{0,65}\b(?:scanned pdfs?|pdfs?)\b|\bpdfs?\b.{0,45}\b(?:to structured (?:data|output)|text extraction|table extraction)\b/iu,
    topic: 'Produktivita', value: 94,
    title: 'Získávání údajů z PDF',
    summary: 'Změna se týká čtení nebo převodu obsahu PDF.',
    importance: 'Při zpracování podkladů můžeš ověřit, které údaje lze z dokumentu získat strojově.',
    application: 'Použij veřejný technický list. Vybraný údaj porovnej s původní stránkou včetně jednotek.',
  },
  {
    match: /\b(?:create|generate|edit|draft)\w*\b.{0,38}\b(?:word documents?|(?:powerpoint|google slides) presentations?|google docs documents?)\b/iu,
    topic: 'Excel a kancelářské aplikace', value: 91,
    title: 'Práce s dokumenty a prezentacemi',
    summary: 'Vydavatel popisuje změnu v přípravě nebo úpravách kancelářských souborů.',
    importance: 'Nový postup může usnadnit přípravu návrhu z existujících podkladů.',
    application: 'Použij kopii krátkého podkladu a výsledný soubor zkontroluj vedle originálu.',
  },
  {
    match: /\b(?:search|find|look up)\w*\b.{0,65}\b(?:google drive|sharepoint|onedrive|connected (?:files|documents|apps))\b/iu,
    topic: 'Produktivita', value: 92,
    title: 'Vyhledávání ve firemních podkladech',
    summary: 'Změna se týká vyhledávání v propojených pracovních souborech nebo aplikacích.',
    importance: 'Při dohledávání podkladů k zakázce můžeš ověřit, které zdroje nové vyhledávání pokrývá.',
    application: 'Zkus najít jeden známý soubor podle názvu zakázky a ověř jeho verzi přímo v úložišti.',
  },
  {
    match: /\b(?:gemini|claude)\b.{0,65}\b(?:install as (?:an? )?app|(?:install\w*|installable) .{0,35}(?:apps?|from (?:chat|artifacts?)))\b|\binstall as (?:an? )?app\b/iu,
    topic: 'Produktivita', value: 85,
    title: 'Instalace nástroje vytvořeného v chatu',
    summary: 'Vydavatel popisuje možnost nainstalovat výstup z chatu jako aplikaci.',
    importance: 'Jednoduchý interní nástroj si můžeš vyzkoušet jako samostatnou aplikaci.',
    application: 'Vyzkoušej převod na drobném nástroji s anonymními daty a zkontroluj, že po instalaci funguje hlavní úloha.',
  },
  {
    platform: 'claude',
    match: /\b(?:projects? \(beta\)|projects? .{0,30}for (?:team|enterprise) plans|(?:new|parallel) (?:claude )?projects? (?:in|for) (?:claude|teams?))\b/iu,
    topic: 'Produktivita', value: 91,
    title: 'Změna práce v projektech Claude',
    summary: 'Anthropic popisuje novou podobu práce s projekty.',
    importance: 'Tým může ověřit práci se souvisejícími úkoly a podklady k jedné zakázce.',
    application: 'V testovacím projektu zadej dva související úkoly a zkontroluj, které podklady se skutečně přenesly mezi kroky.',
  },
  {
    match: /\b(?:create|share|install|reuse)\w*\b.{0,32}\b(?:agent |custom |workspace )?skills\b/iu,
    topic: 'Prompty', value: 90,
    title: 'Opakovatelné pracovní postupy jako Skills',
    summary: 'Změna se týká vytváření, používání nebo sdílení Skills.',
    importance: 'Opakovaný pracovní postup lze ověřit na jednotném zadání například pro zápisy z porad.',
    application: 'Vyzkoušej jeden anonymizovaný zápis a zkontroluj, že výstup obsahuje rozhodnutí, vlastníky úkolů a termíny.',
  },
  {
    source: /^n8n-/u,
    match: /\benable workflow suggestions and self-healing by default\b/iu,
    topic: 'Automatizace', value: 90,
    title: 'n8n zapíná návrhy a automatické opravy workflow',
    summary: 'Toto vydání n8n ve výchozím nastavení zapíná návrhy workflow a automatické opravy.',
    importance: 'Při ladění opakované automatizace můžeš zkontrolovat, jak se projeví výchozí nastavení.',
    application: 'V testovací kopii vyvolej jednu očekávanou chybu a zkontroluj návrhy i záznam běhu před použitím na ostrých datech.',
  },
  {
    match: /\b(?:schedule|trigger)\w*\b.{0,35}\b(?:recurring tasks?|workflows?|automations?)\b|\b(?:automatically run|scheduled)\b.{0,30}\b(?:agent workflows?|recurring tasks?)\b/iu,
    topic: 'Automatizace', value: 90,
    title: 'Spouštění opakovaných úloh a automatizací',
    summary: 'Změna se týká spouštění nebo plánování opakovaných úloh.',
    importance: 'Jeden pravidelný ruční krok můžeš ověřit jako automatizaci.',
    application: 'Nastav testovací běh bez zápisu do ostrých dat. Porovnej výstup s ručně připraveným výsledkem.',
  },
  {
    match: /\b(?:create|generate|build|edit)\w*\b.{0,35}\b(?:workflows? (?:with|from) (?:ai|prompts?|natural language)|ai workflow builder)\b/iu,
    topic: 'Automatizace', value: 90,
    title: 'Tvorba automatizací s pomocí AI',
    summary: 'Vydavatel popisuje změnu při sestavování automatizací pomocí AI.',
    importance: 'Opakovaný proces si můžeš rozkreslit a ověřit na vzorových datech.',
    application: 'Sestav testovací úlohu, která z formuláře vytvoří záznam. Zkontroluj názvy polí a chování při chybě.',
  },
  {
    match: /\b(?:add(?:s|ed)? support for|now (?:can|supports)|allow(?:s|ed)?)\b.{0,44}\b(?:multiple worktrees?|git worktrees?)\b/iu,
    topic: 'AI programování', value: 92,
    title: 'Práce v samostatných kopiích repozitáře',
    summary: 'Vydání přidává práci s Git worktrees.',
    importance: 'Na úpravě můžeš pracovat odděleně od rozpracované práce v hlavní složce.',
    application: 'Vyzkoušej jednu změnu v testovacím worktree a porovnej stav hlavní složky před a po úpravě.',
  },
];

function sourceStatus(signal, version) {
  if (/\b(?:beta|research preview|early access|public (?:tech )?preview)\b/iu.test(signal)) return 'experimental';
  if (/\b(?:roll(?:ing|s)? out|gradual(?:ly)?|rollout)\b/iu.test(signal)) return 'rolling_out';
  if (/\b(?:coming soon|will (?:be available|launch|roll out)|planned for)\b/iu.test(signal)) return 'announced';
  if (version || /\b(?:now available|is now live|available now|available today|generally available|general availability|rolled out)\b/iu.test(signal)) return 'released';
  return null;
}

function regionAvailability(signal) {
  if (/\b(?:only in (?:the )?(?:u\.?s\.?a?|united states)|(?:u\.?s\.?a?|united states) only)\b/iu.test(signal)) {
    return 'Zdroj uvádí dostupnost pouze v USA.';
  }
  return 'Dostupnost v ČR zatím neověřena.';
}

function documentedUpdate(candidate, source, statements) {
  if (!['chatgpt', 'claude'].includes(source.platform) || commercial.test(candidate.title)) return null;
  const tool = source.toolLabel || (source.platform === 'claude' ? 'Claude' : 'OpenAI');
  if (candidate.version) {
    const feature = String(candidate.description ?? '').match(releaseFeature)?.[1]?.trim();
    if (!feature || commercial.test(feature) || !productTopic.test(feature)) return null;
    return {
      workflow: {
        title: `${tool} ${candidate.version}: ${feature.replace(/[`*]/gu, '').replace(/[.!]$/u, '')}`.slice(0, 235),
        summary: `Poznámky k vydání ${candidate.version} uvádějí novou nebo rozšířenou funkci. Podrobnosti jsou v seznamu změn vydavatele.`,
        topic: 'AI programování', value: 77,
      },
      status: sourceStatus(feature, candidate.version),
      availability: `Vydání ${candidate.version}. ${regionAvailability(feature)}`,
    };
  }
  if (!productUpdates.has(source.id) || !productTopic.test(candidate.title)) return null;
  const evidence = statements.find(statement => change.test(statement) && productTopic.test(statement)
    && !commercial.test(statement) && !/\b(?:could someday|might|no longer|partnering|plans? to explore)\b/iu.test(statement));
  if (!evidence) return null;
  const status = sourceStatus(evidence) ?? sourceStatus(candidate.title);
  if (!status && !/\b(?:announc(?:e[sd]?|ing)|added|introduc(?:e[sd]?|ing)|launch(?:es|ed|ing)?|releas(?:e[sd]?|ing)|new ways to|now supports?)\b/iu.test(evidence)) return null;
  return {
    workflow: {
      title: candidate.title.slice(0, 235),
      summary: `${tool} popisuje produktovou změnu. Přesný popis a podmínky zavádění jsou v oznámení vydavatele.`,
      topic: 'Produktivita', value: 76,
    },
    status: status ?? 'unknown',
    availability: regionAvailability(evidence),
  };
}

export function newsDecision(candidate, source) {
  if (!candidate.official) return { reason: 'Chybí informace přímo od vydavatele.' };
  if (marketing.test(candidate.title) || consumer.test(candidate.title) || /\/customer-stories\//u.test(candidate.url)
    || candidate.kind === 'video' && /(?:\/shorts\/|\blive(?:stream)?\b)/iu.test(candidate.url + ' ' + candidate.title)) {
    return { reason: 'Souhrn, propagace nebo spotřebitelská funkce s okrajovým dopadem na práci.' };
  }
  const statements = [candidate.title, ...String(candidate.description ?? '').split(/\n+|(?<=[.!?])\s+(?=[A-Z])/u)]
    .map(statement => statement.trim()).filter(Boolean);
  for (const [index, statement] of statements.entries()) {
    if ((!change.test(statement) && !candidate.version)
      || /\b(?:cannot|can no longer|is no longer|removed support for|deprecated)\b/iu.test(statement)) continue;
    const workflow = workflows.find((rule) => (!rule.source || rule.source.test(candidate.sourceId))
      && (!rule.platform || source.platform === rule.platform) && rule.match.test(statement));
    if (workflow) {
      const evidence = candidate.version ? statement : [statement, ...statements.slice(index + 1, index + 3)].join(' ');
      const version = candidate.version ? `Vydání ${candidate.version}.` : null;
      return {
        workflow,
        status: sourceStatus(statement, candidate.version) ?? sourceStatus(candidate.title) ?? sourceStatus(evidence) ?? 'unknown',
        availability: [version, workflow.conditions, regionAvailability(candidate.title + ' ' + evidence)].filter(Boolean).join(' '),
      };
    }
  }
  return documentedUpdate(candidate, source, statements)
    ?? { reason: 'Zdroj nedokládá konkrétní změnu pracovního postupu.' };
}
