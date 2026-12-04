const openai = 'https://help.openai.com/en/articles/';
const claude = 'https://support.claude.com/en/articles/';

// Original examples based on the publisher's documentation.
export const guideLibrary = [
  {
    id: 'check-ambiguous-brief', platform: 'chatgpt', source: 'OpenAI Help Center',
    url: openai + '10032626-prompt-engineering-best-practices-for-chatgpt',
    prompt: {
      title: 'Nech si odhalit mezery v zadání před zahájením práce',
      summary: 'Z vágního zadání dostaneš otázky, jejichž odpovědi skutečně změní výsledek.',
      body: 'Jsi kolega, který přebírá úkol. Zadání: [VLOŽ ZADÁNÍ]. Cíl: [POPIS CÍLE]. Napiš ve dvou větách, jak úkol chápeš. Pak polož nejvýše čtyři otázky, jejichž odpověď by změnila rozsah, termín nebo způsob předání. U každé vysvětli, co bez ní riskujeme. Nakonec sepiš kritéria, podle kterých mohu převzetí výsledku ověřit. Nerozhodnuté věci označ jako otevřené.',
      usageExample: 'U zadání „udělat přehled zakázek“ vyzkoušej, zda se model zeptá na období, sloupce nebo cílové publikum.',
    },
    tip: {
      title: 'Porovnej dvě verze promptu na stejném zadání',
      summary: 'Malý kontrolní vzorek ukáže, jestli nová formulace zlepšuje odpověď.',
      steps: [
        'Připrav jeden snadný a jeden nejednoznačný vstup se známým správným výsledkem.',
        'Spusť původní a změněný prompt v samostatných chatech. Měň vždy jen jednu instrukci.',
        'Porovnej úplnost, oporu v podkladech a počet ručních oprav. Ulož verzi, která prošla oběma vstupy.',
      ],
    },
  },
  {
    id: 'track-source-context', platform: 'claude', source: 'Claude Help Center',
    url: claude + '9519177-how-can-i-create-and-manage-projects',
    prompt: {
      title: 'Zaveď v projektu přehled platných verzí podkladů',
      summary: 'Rozhodnutí zůstanou dohledatelná i po výměně výkazů nebo zápisů.',
      body: 'Vytvoř přehled verzí z podkladů [NÁZVY NEBO PŘÍLOHY]. U každé verze uveď soubor, datum z dokumentu a použitelný rozsah. Pokud si dvě verze odporují, seřaď je podle doloženého označení revize a cituj obě místa. Má-li přednost určit správce projektu, označ případ jako nerozhodnutý. Nakonec vypiš, které soubory bych měl přejmenovat a jak.',
      usageExample: 'Přilož dva veřejné technické listy a ověř, že se datum stažení nezamění za datum uvedené v listu.',
    },
    tip: {
      title: 'Ověř, že Claude v projektu čte správnou revizi',
      summary: 'Po výměně podkladů zkontroluj aktuální kontext pomocí známého údaje.',
      steps: [
        'Pojmenuj podklad podle data nebo revize a ulož jej do znalostí projektu.',
        'Zeptej se na jeden údaj, který se proti předchozí verzi změnil. Požádej o název souboru a citovaný úryvek.',
        'Při rozporu zdroj otevři, uprav pokyny projektu a zkoušku zopakuj v novém chatu projektu.',
      ],
    },
  },
  {
    id: 'reconcile-input-totals', platform: 'chatgpt', source: 'OpenAI Help Center',
    url: openai + '8437071-data-analysis-with-chatgpt',
    prompt: {
      title: 'Zkontroluj proti kontrolnímu součtu, co se při čištění CSV ztratilo',
      summary: 'Vést evidenci vyřazených řádků pomůže odhalit chyby dřív, než vznikne graf.',
      body: 'Zpracuj [PŘILOŽENÉ CSV] se sloupci [VYPIŠ SLOUPCE]. Před čištěním spočítej řádky a součet sloupce [ČÍSELNÝ SLOUPEC]. Rozděl řádky na použité, chybějící hodnoty a duplicity. U každé skupiny uveď počet a součet. Ukaž, zda se skupiny rovnají původnímu celku, a z čeho případný rozdíl vznikl. Původní data zachovej a uveď postup přepočtu.',
      usageExample: 'Připrav 12 zkušebních řádků, z toho dva shodné, a porovnej počet vyřazených položek se svým očekáváním.',
    },
    tip: {
      title: 'Najdi s ChatGPT převrácené datum a desetinnou čárku',
      summary: 'Na mini CSV ověříš, jak analýza čte místní formáty před importem celého souboru.',
      steps: [
        'Přilož ukázku obsahující 03.04.2026, desetinnou čárku a prázdnou hodnotu.',
        'Požádej o vypsání načtených typů a převod do jednoznačného formátu, včetně zachování původního sloupce.',
        'Ověř problémové řádky ručně a až potom zjednodušený převod přenes na skutečný soubor.',
      ],
    },
  },
  {
    id: 'test-reference-examples', platform: 'claude', source: 'Claude Platform Docs',
    url: 'https://platform.claude.com/docs/en/build-with-claude/prompt-engineering/claude-prompting-best-practices',
    prompt: {
      title: 'Vytvoř testovací případy pro šablonu odpovědi',
      summary: 'Získej vstupy, které prověří požadovaný výstup i zacházení s chybějícími údaji.',
      body: 'Pro šablonu [VLOŽ ŠABLONU] navrhni zkušební sadu. Zahrň běžný vstup, neúplný vstup a vstup se dvěma možnými výklady. Pro každý napiš očekávaný výstup a jedno konkrétní kritérium úspěchu. Použij smyšlená data. Na závěr zkontroluj, zda některý případ projde i s obsahově chybnou odpovědí, a zpřesni kritérium.',
      usageExample: 'Vyzkoušej na šabloně pro výpis úkolů ze zápisu, kde jeden z účastníků není přidělený jako vlastník.',
    },
    tip: {
      title: 'U vzorů pro Claude ukaž i situaci, kdy má pole zůstat prázdné',
      summary: 'Příklad chybějícího údaje stanoví, jak odlišit známou hodnotu od odhadu.',
      steps: [
        'Přidej jeden příklad s úplnými daty a druhý se stejnou strukturou, kde údaj záměrně chybí.',
        'Ve výstupu ukaž, zda se má chybějící hodnota označit, přeskočit, nebo předat ke kontrole.',
        'Ověř, že odpověď dodrží pravidlo i u jiného pole než v ukázce.',
      ],
    },
  },
  {
    id: 'evidence-disagreements', platform: 'claude', source: 'Claude Help Center',
    url: claude + '10684626-enable-and-use-web-search',
    prompt: {
      title: 'Prověř rozpor mezi dvěma webovými zdroji',
      summary: 'Výstup oddělí doložený výrok od toho, který zatím stojí jen na nepřímém popisu.',
      body: 'Prověř tvrzení [VLOŽ TVRZENÍ] v podkladech [VLOŽ ODKAZY NEBO ÚRYVKY]. U každého zdroje uveď, kdo jej vydal, kdy a co přesně dokládá. Pokud se zdroje rozcházejí, popiš rozdíl v období, definici nebo rozsahu. Upřednostni původní dokument. U nedostupného zdroje popiš mezeru a výrok ponech jako neověřený.',
      usageExample: 'Porovnej oficiální dokumentaci s příspěvkem, který stejnou funkci popisuje pro jinou zemi.',
    },
    tip: {
      title: 'Zkontroluj datum a obsah citace z webového hledání v Claude',
      summary: 'Před předáním souhrnu ověříš, že odkaz skutečně podpírá tvrzení.',
      steps: [
        'U časově citlivého dotazu vyžádej datum vydání a krátkou pasáž pro každý klíčový výrok.',
        'Otevři si odkazy v prohlížeči a zkontroluj datum i formulaci. Zvaž, zda odkaz míří na původní zdroj.',
        'Pokud stránka uvádí odlišný stav, oprav shrnutí a nahraď citaci doloženým odkazem.',
      ],
    },
  },
  {
    id: 'client-version', platform: 'chatgpt', source: 'OpenAI Help Center',
    url: openai + '10169521-projects-in-chatgpt',
    prompt: {
      title: 'Připrav klientskou verzi zprávy bez interních podrobností',
      summary: 'Z jednoho zápisu vznikne krátká klientská aktualizace s dohledatelnými rozhodnutími.',
      body: 'Ze zápisu [VLOŽ ZÁPIS] vytvoř česky aktualizaci pro klienta. Uveď schválené práce, otevřené otázky pro klienta a příští termín jen tehdy, pokud je ve vstupu doložený. Interní ceny, osobní údaje a neodsouhlasené varianty přesuň do samostatné poznámky pro mě. Pod aktualizací vypiš údaje, které mám ověřit před odesláním.',
      usageExample: 'Zkus na smyšleném zápisu, kde se liší interní cílový termín a termín slíbený klientovi.',
    },
    tip: {
      title: 'Ulož pravidla výstupu jednou do projektu ChatGPT',
      summary: 'Při opakovaném zpracování stejných typů podkladů udržíš jednotnou terminologii.',
      steps: [
        'Do instrukcí projektu vlož stručný slovník názvů, ukázku výstupu a pravidlo pro neznámé údaje.',
        'Otevři dva samostatné chaty v tomto projektu se dvěma malými zkušebními vstupy.',
        'Porovnej názvy sloupců a způsob značení nejasností. Pokyny uprav podle zjištěného rozdílu.',
      ],
    },
  },
  {
    id: 'file-handoff', platform: 'claude', source: 'Claude Help Center',
    url: claude + '12111783-create-and-edit-files-with-claude',
    prompt: {
      title: 'Převeď seznam požadavků do tabulky pro předání',
      summary: 'Kolega dostane ověřitelný seznam s odpovědností a stavem každého požadavku.',
      body: 'Z podkladu [VLOŽ POŽADAVKY] vytvoř tabulku se sloupci ID, požadavek, zadavatel, odpovědná osoba, termín, stav a místo v podkladu. Ke každému řádku připoj krátkou citaci nebo odkaz na oddíl. Prázdné údaje vyznač ke kontrole. Na konci vypiš sporné či duplicitní záznamy. Pokud lze vytvořit soubor, přidej i verzi XLSX.',
      usageExample: 'Do syntetického zápisu vlož jeden požadavek dvakrát s jiným termínem a ověř, že se rozdíl označí.',
    },
    tip: {
      title: 'Porovnej soubor vytvořený Claude s malou ověřovací tabulkou',
      summary: 'Před předáním ověříš klíčové hodnoty i formát požadovaného výstupu.',
      steps: [
        'Vytvoř anonymní vzorek, pro který znáš počet řádků a kontrolní součet.',
        'Požádej o zkušební soubor s vypsaným počtem řádků a kontrolním součtem odděleně.',
        'Stáhni soubor a otevři jej v cílové aplikaci. Porovnej hodnoty, formát a případné skryté listy.',
      ],
    },
  },
];
