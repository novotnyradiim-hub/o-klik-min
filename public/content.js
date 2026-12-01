// All examples use invented project data and can be copied without an attachment.
export const prompts = [
  {
    id: 'notes-to-actions',
    title: 'Ze zápisu na ověřitelné úkoly',
    description: 'Odděl rozhodnutí, úkoly a otevřené body z poznámek z porady nebo koordinace stavby.',
    category: 'Projektové řízení',
    difficulty: 'Začátečník',
    model: 'ChatGPT nebo Claude',
    variables: [
      { key: 'podklady', label: 'Anonymizovaný zápis', placeholder: 'Montáž začne až po předání prostoru. Vedoucí montáže ověří přístup do pátku.' },
      { key: 'projekt', label: 'Projekt nebo typ porady', placeholder: 'Koordinace montáže příček, demo projekt' },
    ],
    text: `Zpracuj zápis z porady pro projekt {{projekt}}.

Podklady:
{{podklady}}

V češtině vrať čtyři bloky: stručné shrnutí do tří vět, potvrzená rozhodnutí, úkoly a otevřené otázky. Úkoly dej do tabulky Úkol | Odpovědná role | Termín | Závislost | Doklad ze zápisu. U každého úkolu uveď krátkou citaci z podkladů. Chybějící údaje označ „neuvedeno“. Pokud je termín relativní a datum porady chybí, zachovej původní znění. Návrhy a podmíněná rozhodnutí označ výslovně. Na konci vypiš nejvýše tři otázky, které je potřeba potvrdit před rozesláním zápisu.`,
    exampleInput: 'Projekt Demo. „Montáž začne až po předání prostoru. Vedoucí montáže ověří přístup do pátku.“',
    exampleOutput: 'Úkol: ověřit přístup. Role: vedoucí montáže. Termín: do pátku. Závislost: předání prostoru je podmínkou zahájení montáže. Otevřený bod: kdo potvrdí předání prostoru?',
  },
  {
    id: 'drawing-revision',
    title: 'Porovnání revizí výkresu',
    description: 'Připrav seznam konkrétních rozdílů mezi dvěma výřezy výkresu, se souřadnicemi pro ověření.',
    category: 'BIM a výkresy',
    difficulty: 'Střední',
    model: 'Gemini nebo ChatGPT s analýzou obrázků',
    variables: [
      { key: 'listy', label: 'Označení listu a revizí', placeholder: 'A-201, revize A → B, výřez mezi osami 2–3' },
      { key: 'zamer', label: 'Co zkontrolovat', placeholder: 'Otvory a kóty instalačních os' },
    ],
    text: `Porovnej dva přiložené výřezy stejného listu. Identifikace: {{listy}}. Zaměř se na {{zamer}}.

Nejdřív ověř, zda názvy, revize a referenční osy umožňují srovnání. Vrať tabulku Prvek | Kde na výkrese | Před | Po | Podklad k ověření. U kóty opiš jen přímo čitelnou hodnotu včetně jednotky, pokud je uvedená. Rozdíly ve výřezu či rozlišení odděl od rozdílů v obsahu. Nečitelné detaily označ „nelze ověřit“. Nakonec uveď nejvýše tři místa, která má projektant zkontrolovat v originální CAD/BIM dokumentaci.`,
    exampleInput: 'Dva demo výřezy A-201 v identickém měřítku. Otvor D03 v poli 2/B, čitelná kóta v A je 910 mm, v B 960 mm.',
    exampleOutput: 'D03 | pole 2/B | 910 mm | 960 mm | ověřit, zda kóta označuje stavební otvor, a zkontrolovat návaznost na výkaz dveří.',
  },
  {
    id: 'revit-schedule-check',
    title: 'Kontrola výkazu z Revitu',
    description: 'Z anonymizované tabulky odhal chybějící údaje, opakované značky a možné kolize názvů.',
    category: 'BIM a výkresy',
    difficulty: 'Střední',
    model: 'Claude nebo ChatGPT s analýzou CSV',
    variables: [
      { key: 'pravidla', label: 'Pravidla kontroly', placeholder: 'Značka je jedinečná v rámci podlaží. Šířka je v mm a musí být kladná.' },
      { key: 'export', label: 'Anonymizovaný export', placeholder: 'ID,Podlaží,Značka,Šířka\n101,2NP,D03,900\n102,2NP,D03,' },
    ],
    text: `Proveď předběžnou kontrolu modelového výkazu z Revitu podle těchto kontrolních pravidel:
{{pravidla}}

Data:
{{export}}

Každý nález vrať ve formátu Pravidlo | Stav | Řádek nebo ID | Zjištěná hodnota | Krok ověření v Revitu. Rozliš jisté porušení, podezření a hodnotu, kterou z exportu nelze určit. Jednotky odvozuj výhradně z pravidel nebo hlavičky. Pokud jsou hlavičky nejednoznačné, nejdřív vypiš, které mají být potvrzené. Přidej návrh jednoho deterministického testu do Excelu nebo Dynamo, který lze spustit po každém novém exportu.`,
    exampleInput: 'ID 101 a 102 mají shodnou značku D03 na 2NP. U ID 102 je šířka prázdná.',
    exampleOutput: 'Dva nálezy. D03 se opakuje na 2NP (101, 102). U 102 chybí šířka. V Revitu vyhledej ID obou prvků a ověř, zda značka patří instanci.',
  },
  {
    id: 'pdf-requirements',
    title: 'Požadavky z PDF i s citací stránky',
    description: 'Z technické specifikace vytáhni ověřitelný seznam vstupů pro nabídku, výrobu nebo přejímku.',
    category: 'PDF a dokumentace',
    difficulty: 'Střední',
    model: 'Gemini nebo Claude s analýzou PDF',
    variables: [
      { key: 'rozsah', label: 'Požadavky k vyhledání', placeholder: 'Požadavky na povrch, akustiku a doklady k předání' },
      { key: 'nazev', label: 'Název a revize dokumentu', placeholder: 'Demo specifikace SP-01, revize B' },
    ],
    text: `Z dokumentu {{nazev}} vytěž {{rozsah}}. Vycházej pouze z přiloženého souboru.

Vrať jeden řádek na každý požadavek: Prvek | Požadavek | Hodnota a jednotka | Strana PDF a označení oddílu | Krátká nosná citace | Stav (explicitní / nejasný / v rozporu). Stranu PDF počítej od první stránky. Pokud je viditelné i tištěné číslování a liší se, uveď oba údaje. Vynechej domnělé normové hodnoty. U nečitelného textu napiš „ručně ověřit“. Rozpory mezi přílohami vypiš samostatně a neuplatňuj vlastní pravidlo nadřazenosti dokumentů.`,
    exampleInput: 'Demo list, PDF str. 4, oddíl 2.1: „Povrch rámu RAL 9005, mat.“',
    exampleOutput: 'Rám | povrch | RAL 9005, mat | PDF str. 4, § 2.1 | „Povrch rámu RAL 9005, mat.“ | explicitní.',
  },
  {
    id: 'excel-power-query',
    title: 'Opakovatelný import do Excelu',
    description: 'Připrav postup v Power Query pro měsíční exporty s různým zápisem čísel a prázdnými záznamy.',
    category: 'Excel',
    difficulty: 'Pokročilý',
    model: 'Copilot v Excelu nebo ChatGPT',
    variables: [
      { key: 'tabulka', label: 'Sloupce a ukázkové řádky', placeholder: 'Zakázka, Množství, Jednotka; DEMO-01, „1 200,50“, m²' },
      { key: 'vysledek', label: 'Požadovaný výstup', placeholder: 'Součty množství po zakázkách a jednotkách, zvlášť chybné řádky' },
    ],
    text: `Navrhni opakovatelný import v Power Query pro český Excel.

Vstup: {{tabulka}}
Cíl: {{vysledek}}

Postup sepiš po krocích s názvy transformací. Zachovej původní identifikátor jako text, popiš převod čísel s lokalitou cs-CZ a vytvářej oddělený výstup pro chybné řádky. Přidej příklad M kódu pro převod jednoho sloupce a tři testovací vstupy: platný český formát, prázdná hodnota a neplatný formát. Nesčítej různé jednotky ani explicitně neschválené duplicity. Výstup musí mít kontrolu počtu načtených, přijatých a odmítnutých řádků.`,
    exampleInput: 'Množství je například „1 200,50“, prázdný řetězec nebo „x“. Zakázka DEMO-01 používá m i m².',
    exampleOutput: 'Dva samostatné součty podle zakázky a jednotky. První hodnota 1200,50. Prázdný a neplatný vstup mají dva různé důvody odmítnutí.',
  },
  {
    id: 'quote-draft',
    title: 'Nabídka z poptávky bez domýšlení ceny',
    description: 'Vytvoř kostru nabídky s přehledným rozsahem, předpoklady a otázkami pro zákazníka.',
    category: 'Obchod',
    difficulty: 'Začátečník',
    model: 'ChatGPT nebo Claude',
    variables: [
      { key: 'poptavka', label: 'Anonymizovaná poptávka', placeholder: 'Poptávka na 12 m prosklené příčky a jedny dveře, termín dohodou.' },
      { key: 'hranice', label: 'Potvrzené podmínky', placeholder: 'Cena zatím nebyla stanovena. Zaměření musí proběhnout před výrobou.' },
    ],
    text: `Připrav návrh české obchodní nabídky k interní revizi.

Podklady z poptávky:
{{poptavka}}

Potvrzené podmínky:
{{hranice}}

Struktura: předmět, potvrzený rozsah, otevřené položky, termíny a předpoklady, konkrétní další krok. Kanonické technické názvy ponech. Neuváděj cenu, výkonnostní parametr ani záruku, pokud chybí v podkladech. U nejisté položky vysvětli dopad na kalkulaci a nabídni jednu otázku pro zákazníka. Na závěr připoj interní kontrolní seznam před odesláním, zřetelně oddělený od textu pro klienta.`,
    exampleInput: 'Dvanáct metrů příčky a jedny dveře. Neznámá je výška, způsob kotvení a požadovaná akustika.',
    exampleOutput: 'Rozsah: 12 m příčky, jedny dveře. K potvrzení před kalkulací: světlá výška, podklad pro kotvení a akustický požadavek.',
  },
  {
    id: 'email-technical',
    title: 'Věcný e-mail o technické odchylce',
    description: 'Sepiš čitelný e-mail s datem, dopadem a požadovaným rozhodnutím.',
    category: 'Komunikace',
    difficulty: 'Začátečník',
    model: 'ChatGPT nebo Microsoft Copilot',
    variables: [
      { key: 'situace', label: 'Podklady k odchylce', placeholder: 'Zaměření D03 je 925 mm, schválený list uvádí 900 mm.' },
      { key: 'adresat', label: 'Role adresáta a požadovaná reakce', placeholder: 'Projektant. Potvrdit rozhodující rozměr do pátku.' },
    ],
    text: `Napiš český pracovní e-mail do 120 slov o následující odchylce.

Fakta: {{situace}}
Adresát a požadovaný výsledek: {{adresat}}

Přidej předmět. Popiš očekávaný a zjištěný stav s jednotkami a odkazy, pokud jsou v podkladech. Uveď pouze doložený dopad. Závěr tvoří jedna konkrétní žádost a potvrzený termín, pokud byl uveden. Nevytvářej závazek ani nepřisuzuj vinu. Pokud chybí rozhodující podklad, označ ho mimo finální text.`,
    exampleInput: 'Odpovědný projektant má potvrdit, zda platí údaj 900 mm na listu A-101 nebo poslední měření 925 mm.',
    exampleOutput: 'Předmět: Potvrzení rozměru D03. Dobrý den, list A-101 uvádí 900 mm, poslední zaměření 925 mm. Prosím potvrďte, který údaj má být použit pro navazující dokumentaci.',
  },
  {
    id: 'translate-spec',
    title: 'Překlad s technickým slovníkem',
    description: 'Přelož část manuálu se zachováním označení, jednotek a dohodnuté terminologie.',
    category: 'Komunikace',
    difficulty: 'Střední',
    model: 'Claude nebo ChatGPT',
    variables: [
      { key: 'jazyk', label: 'Cílový jazyk', placeholder: 'angličtina' },
      { key: 'slovnik', label: 'Závazný slovník', placeholder: 'stavební otvor = rough opening; křídlo = door leaf' },
      { key: 'original', label: 'Originální text', placeholder: 'Šířka stavebního otvoru pro křídlo D03 je 960 mm.' },
    ],
    text: `Přelož níže uvedený text do jazyka {{jazyk}} pro technickou dokumentaci.

Závazný slovník:
{{slovnik}}

Originál:
{{original}}

Vrať překlad se stejnou strukturou. Zachovej označení prvků, jednotky, číselné hodnoty a odkazy. Nepřeváděj jednotky. U každého nejasného technického termínu uveď pod překladem původní výraz, použitý překlad a důvod, proč jej má člověk ověřit. Normy a výrobky ponech v původním znění, pokud pro ně slovník neuvádí schválený ekvivalent.`,
    exampleInput: 'Cílový jazyk angličtina. Slovník: stavební otvor → rough opening. „Šířka stavebního otvoru pro křídlo D03 je 960 mm.“',
    exampleOutput: '“The rough opening for door leaf D03 is 960 mm wide.” Kontrola: ověřit překlad slova „křídlo“ ve firemním slovníku.',
  },
  {
    id: 'check-calculation',
    title: 'Kontrola jednotek technického výpočtu',
    description: 'Zpřehledni výpočet a odděl známé hodnoty, předpoklady i chybějící vstupy.',
    category: 'Technické výpočty',
    difficulty: 'Střední',
    model: 'ChatGPT nebo Claude',
    variables: [
      { key: 'vstup', label: 'Hodnoty a vzorec', placeholder: 'Panel 1200 × 2800 mm. Plocha = šířka × výška.' },
      { key: 'pozadavek', label: 'Co ověřit', placeholder: 'Převod mm² na m² a mezivýsledky' },
    ],
    text: `Proveď nezávislou výpočetní kontrolu. Použij pouze uvedený model a hodnoty.

Podklady: {{vstup}}
Kontrola: {{pozadavek}}

Uveď tabulku veličin, hodnot a jednotek. Napiš vzorec, dosaď původní hodnoty, ukaž převod jednotek a zaokrouhli až výsledek. Zkontroluj ho druhým postupem nebo přepočtem v původních jednotkách. Pro chybějící vstupy použij symbol nebo napiš „nelze určit“. Uveď, co má projektant ověřit, než výsledek použije v technické dokumentaci.`,
    exampleInput: 'Zkušební panel 1200 × 2800 mm, bez výřezů.',
    exampleOutput: '1,2 m × 2,8 m = 3,36 m². Kontrola: 3 360 000 mm² ÷ 1 000 000 = 3,36 m². Čistou plochu s výřezy bez dalších údajů nelze určit.',
  },
  {
    id: 'presentation-decision',
    title: 'Pět snímků k jednomu rozhodnutí',
    description: 'Připrav strukturu prezentace, která končí konkrétním rozhodnutím místo obecného shrnutí.',
    category: 'Prezentace',
    difficulty: 'Začátečník',
    model: 'Copilot v PowerPointu nebo ChatGPT',
    variables: [
      { key: 'publikum', label: 'Publikum a rozhodnutí', placeholder: 'Vedení projektu má schválit pilotní test ve dvou vzorových místnostech.' },
      { key: 'fakta', label: 'Podklady', placeholder: 'K dispozici jsou dva vzorky povrchů. Měření akustiky zatím neproběhlo.' },
    ],
    text: `Vytvoř osnovu pro pět pracovních snímků.

Publikum a požadované rozhodnutí: {{publikum}}
Ověřené podklady: {{fakta}}

Vrať pro každý snímek jednu krátkou větu v titulku, nejvýše tři body, návrh jednoduchého vizuálu a krátkou poznámku pro řečníka. Sekvence má pokrýt situaci, možnosti, srovnání, rizika a požadované rozhodnutí. Čísla a přínosy uváděj pouze z podkladů. Vedle otevřených údajů doplň, jak je ověřit. U závěrečného snímku navrhni podmínky, za kterých lze pilot po vyhodnocení uzavřít.`,
    exampleInput: 'Tým vybírá mezi dvěma povrchy příčky a zatím zná pouze dostupnost vzorků.',
    exampleOutput: 'Závěr: Schválit porovnání dvou vzorků na stejném místě. K rozhodnutí po pilotu přiložit výsledky měření, fotodokumentaci a stanovisko provozu.',
  },
  {
    id: 'document-search',
    title: 'Odpověď z dokumentace s citacemi',
    description: 'Ptej se nad schválenými dokumenty s jednoznačnou vazbou na list, verzi a citovaný odstavec.',
    category: 'PDF a dokumentace',
    difficulty: 'Střední',
    model: 'Firemně schválený Copilot nebo dokumentový asistent',
    variables: [
      { key: 'otazka', label: 'Hledaná informace', placeholder: 'Jaký protokol musí být součástí předávací dokumentace?' },
      { key: 'podklady', label: 'Schválené soubory a revize', placeholder: 'Demo pokyny P-10 revize C, Demo smluvní příloha revize A' },
    ],
    text: `Odpověz na otázku „{{otazka}}“ pouze z těchto přiložených nebo vybraných zdrojů: {{podklady}}.

Začni stručnou odpovědí a za každým ověřitelným tvrzením uveď název dokumentu, revizi a místo v dokumentu. Připoj krátké citace, které tvrzení dokládají. Jestliže se zdroje rozcházejí, popiš obě znění a co má vlastník dokumentace rozhodnout. Pokud nic relevantního nenajdeš, napiš „V poskytnutých podkladech neověřeno“ a navrhni, který druh dokumentu bych měl doplnit. Nepoužívej web ani domnělé interní informace.`,
    exampleInput: 'Demo P-10 rev. C § 8: „K předání přiložit protokol o měření.“ Příloha rev. A § 6: „Měření doložit na vyžádání.“',
    exampleOutput: 'Zdrojové dokumenty se rozcházejí v okamžiku doložení protokolu. P-10 ho požaduje k předání, příloha až na vyžádání. Prioritu má potvrdit vlastník dokumentace.',
  },
  {
    id: 'repeatable-automation',
    title: 'Návrh bezpečné rutinní automatizace',
    description: 'Převeď opakovaný kancelářský úkon na ověřitelný postup s řízeným spuštěním.',
    category: 'Automatizace',
    difficulty: 'Pokročilý',
    model: 'Claude nebo ChatGPT',
    variables: [
      { key: 'proces', label: 'Současný postup', placeholder: 'Každý pátek sbíráme anonymní CSV výkazy a vytváříme přehled nesrovnalostí.' },
      { key: 'nastroje', label: 'Povolené nástroje', placeholder: 'Power Query, lokální skript, firemní SharePoint bez odesílání souborů mimo tenant' },
    ],
    text: `Navrhni automatizaci pracovního postupu: {{proces}}.
Povolené nástroje a omezení: {{nastroje}}.

Vrať vstupní kontrakt, pravidla transformace, výstupy a rozhodnutí, která zůstanou člověku. Upřednostni opakovatelné kontroly a přidej suchý běh, obranu proti dvojímu zpracování stejných dat, protokol chyb a způsob návratu k ručnímu postupu. Do testovacích případů zahrň chybějící soubor, nevalidní strukturu a druhý běh nad stejným vstupem. Navrhni nejmenší pilotní variantu proveditelnou na syntetických datech. Nic nespouštěj ani neodesílej.`,
    exampleInput: 'Páteční souhrn anonymních tabulek z jedné složky. Původní soubory musejí zůstat beze změny.',
    exampleOutput: 'Pilot: načíst tabulky jen pro čtení, kontrolovat schéma, vytvořit nový report se seznamem odmítnutých souborů a identifikátorem běhu.',
  },
];

export const workTips = [
  {
    id: 'project-handoff',
    title: 'Předání montáže v jedné tabulce',
    description: 'Z anonymizovaného zápisu vytvoř přehled návazností, odpovědných rolí a rozhodnutí, která ještě chybí.',
    category: 'Projektové řízení',
    steps: [
      'Připrav krátký zkušební zápis s jednou návazností, jedním termínem a jedním otevřeným bodem.',
      'Použij prompt Ze zápisu na ověřitelné úkoly a porovnej každý řádek s původní poznámkou.',
      'Ponech v tabulce jen potvrzené termíny a pošli otevřené otázky odpovědným rolím běžným způsobem.',
    ],
    example: 'Přístup do místnosti má ověřit stavbyvedoucí. Montáž navazuje na potvrzené předání prostoru. Pokud v zápisu chybí den předání, zůstane otevřeným bodem.',
  },
  {
    id: 'bim-export',
    title: 'Najdi prázdné parametry ve výkazu Revitu',
    description: 'Malý výkaz je vhodnější vstup ke kontrole než přístup asistenta k celému BIM modelu.',
    category: 'BIM a výkresy',
    steps: [
      'V kopii demo modelu vytvoř výkaz prvků a exportuj identifikátor, podlaží a dva kontrolované parametry.',
      'Nech AI navrhnout pravidla pro prázdné hodnoty a duplicity. Pravidla přepiš do deterministické kontroly v Excelu nebo v Dynamo.',
      'Zanes odchylku do testovacího exportu. Ověř, že ji kontrola vrátí se správným identifikátorem.',
    ],
    example: 'Testovací výkaz dveří má dvě buňky Značka s hodnotou D03. Kontrola je označí pouze tehdy, když se obě položky nacházejí na stejném podlaží.',
  },
  {
    id: 'cad-revision',
    title: 'Porovnej dvě revize výkresu v AutoCADu',
    description: 'Nástroj pro porovnání výkresů zvýrazní rozdíly. AI z kontrolovaného seznamu připraví zápis pro projektanta.',
    category: 'BIM a výkresy',
    steps: [
      'Porovnej dvě syntetické revize stejného DWG nebo jejich výřezy se stejnou orientací.',
      'Z rozdílů vyber čitelná označení prvků a připoj souřadnice či osy s krátkým popisem.',
      'Nech AI seskupit nalezené rozdíly podle dopadu na výkaz, výrobu a montáž. Potvrď kóty v původním výkresu.',
    ],
    example: 'Změna polohy D03 o 50 mm je uvedena se souřadnicí 2/B a s otázkou, zda se upravil také rozpis dveří.',
  },
  {
    id: 'manufacturing-check',
    title: 'Připrav kontrolu podkladů před výrobou',
    description: 'Spoj relevantní poznámky, seznam listů a údaje ve výrobní tabulce do jednoho kontrolního listu.',
    category: 'PDF a dokumentace',
    steps: [
      'Vezmi syntetický výkaz a seznam výkresů s identifikátorem a revizí každého listu.',
      'Požádej AI o návrh vazeb mezi řádky a o výpis chybějících polí, včetně původu každé hodnoty.',
      'Zkontroluj výsledek oproti originálům a potvrď rozhodující revize před předáním výrobě.',
    ],
    example: 'Ve výrobní tabulce je u dílu X-12 uveden list A-14 rev. A. Seznam listů obsahuje rev. B. Odpovědná role rozhodne, která verze patří k výrobní dávce.',
  },
  {
    id: 'pdf-matrix',
    title: 'Připrav matici požadavků z PDF',
    description: 'Rozděl požadavky na položky se zdrojovou stranou a stavem ověření.',
    category: 'PDF a dokumentace',
    steps: [
      'Vyber jedno ukázkové PDF s čitelnými oddíly a maximálně pět požadavků pro první pokus.',
      'Použij prompt Požadavky z PDF i s citací stránky. Každý požadavek ověř na uvedené stránce.',
      'Odděl přijaté požadavky od položek vyžadujících doplnění a přiřaď role pro ověření.',
    ],
    example: 'Z ukázkové specifikace získáš seznam požadovaných dokladů. Řádek bez citace před převedením do kontrolního listu dohledáš ručně.',
  },
  {
    id: 'excel-reusable',
    title: 'Automatizuj čištění opakovaného exportu',
    description: 'Nauč Power Query, jaký formát vstupu očekávat, a hlídej počet chybných řádků.',
    category: 'Excel',
    steps: [
      'Vytvoř dvě malé ukázkové tabulky se stejnou strukturou a rozdílnými zápisy čísel.',
      'S pomocí AI navrhni filtry, konverzi českých desetinných čísel a oddělený přehled odmítnutých dat.',
      'Záměrně přidej chybnou jednotku a ověř, že se při obnovení načte přehled chyb a že součty sedí.',
    ],
    example: 'Záznam s množstvím „1 200,50“ se načte jako číslo v m². Řádek s neznámou jednotkou zůstane v přehledu k opravě.',
  },
  {
    id: 'calculation-review',
    title: 'Zkontroluj plošný výpočet na dvou sadách jednotek',
    description: 'Porovnej výpočet v původních jednotkách a po převodu, než hodnotu zapíšeš do kontrolního listu.',
    category: 'Technické výpočty',
    steps: [
      'Připrav jednoduchý výpočet obdélníkové plochy bez výřezů se známými rozměry.',
      'Nech AI zobrazit mezivýsledky v mm² i m². Porovnej je s kalkulačkou nebo s ověřeným vzorcem v Excelu.',
      'U složitějšího prvku zaznamenej, které parametry musí prověřit odpovědný projektant.',
    ],
    example: 'Zkušební panel 1200 × 2800 mm má hrubou plochu 3,36 m². Pro čistou plochu doplníš rozměry otvorů.',
  },
  {
    id: 'knowledge-search',
    title: 'Najdi tvrzení ve schválených příručkách',
    description: 'Vyzkoušej otázku, jejíž odpověď znáš, a ověř, zda asistent najde správnou revizi a stránku.',
    category: 'PDF a dokumentace',
    steps: [
      'Vyber dva veřejné nebo firemně schválené ukázkové dokumenty s viditelnými revizemi.',
      'Polož jednu jasnou otázku a vyžádej si citace s dokumentem, revizí a stránkou.',
      'Otevři citované stránky a zkus druhou otázku, jejíž odpověď v dokumentech není.',
    ],
    example: 'Otázka k přejímacímu protokolu najde oddíl 8. Druhá otázka na neurčenou hodnotu vrátí stav „v podkladech neověřeno“.',
  },
  {
    id: 'quote-check',
    title: 'Z poptávky rovnou k doplňujícím otázkám',
    description: 'Připrav otázky, které přímo mění kalkulaci nebo rozsah dodávky.',
    category: 'Obchod',
    steps: [
      'Zapiš do demo poptávky potvrzené množství, nejasný termín a dvě otevřené technické podmínky.',
      'Nech AI připravit návrh nabídky a otázky, u nichž je uvedeno, jaký mají dopad na nacenění.',
      'Před odesláním prověř rozsah i případné termíny s člověkem odpovědným za nabídku.',
    ],
    example: 'Rozsah 12 m příčky zůstává potvrzený. Světlá výška a dokončení podlahy se ověří před kalkulací a zaměřením.',
  },
  {
    id: 'writing-workflow',
    title: 'Připrav česko–anglický technický e-mail',
    description: 'Vytvoř věcnou českou verzi, překlad a kontrolu názvů prvků i číselných hodnot.',
    category: 'Komunikace',
    steps: [
      'Z anonymizované odchylky sepiš, co adresát potřebuje rozhodnout a jaký podklad má použít.',
      'Přelož návrh se schváleným technickým slovníkem. Požádej o vypsání nejasných termínů.',
      'Před odesláním zkontroluj jednotky, formát termínu a revize v obou verzích.',
    ],
    example: 'Překlad ponechá značku D03 a kótu 960 mm. Výraz „stavební otvor“ přeloží podle zvoleného slovníku.',
  },
  {
    id: 'slides-pilot',
    title: 'Vytvoř podklady pro rozhodnutí o pilotu',
    description: 'Přesuň těžiště prezentace ke konkrétním podmínkám a způsobu vyhodnocení.',
    category: 'Prezentace',
    steps: [
      'Sepiš rozhodnutí, které potřebuješ získat, a fakta ověřená v okamžiku přípravy.',
      'Vygeneruj osnovu pěti snímků a zkontroluj, zda každé číslo prokazatelně pochází z podkladů.',
      'Na posledním snímku doplň rozhodující roli, navržený termín a způsob kontroly výsledku.',
    ],
    example: 'Pilot digitálního výkazu vyzkoušíš na jedné ukázkové místnosti. Úspěch ověříš srovnáním se stávajícím ručním výkazem.',
  },
  {
    id: 'weekly-process',
    title: 'Otestuj opakovatelný páteční souhrn',
    description: 'Nechej automatizaci nejprve vytvářet návrh reportu k ručnímu potvrzení.',
    category: 'Automatizace',
    steps: [
      'Připrav tři syntetické exporty a jeden záměrně vlož dvakrát.',
      'Proveď zkušební běh, zkontroluj výpis odmítnutých nebo duplicitních souborů a výsledek ručního přepočtu.',
      'Stejný běh zopakuj a ověř, že protokol nese nový identifikátor a výstup neobsahuje další kopie položek.',
    ],
    example: 'Ze tří platných exportů vzniknou tři souhrnné řádky. Druhá kopie jednoho exportu se zapíše do protokolu jako duplicita.',
  },
];
