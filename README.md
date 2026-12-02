# O klik míň

České novinky, tipy a rozšíření pro ChatGPT a Claude a výběr praktických projektů z GitHubu. [Veřejný web](https://novotnyradiim-hub.github.io/o-klik-min/) · [Repozitář](https://github.com/novotnyradiim-hub/o-klik-min) · [Běhy GitHub Actions](https://github.com/novotnyradiim-hub/o-klik-min/actions/workflows/pages.yml)

## Místní spuštění

Ve Windows dvakrát klikněte na **Spustit AI Pulse.cmd**. Spouštěč vyhledá Node.js 24 nebo novější, spustí místní server a otevře prohlížeč. Výchozí adresa je [http://127.0.0.1:8787](http://127.0.0.1:8787). Pokud port 8787 používá jiná služba, spouštěč zkusí port 8790. Vlastní port lze nastavit v `.env.local` podle šablony `.env.example`. Lokální server používá soukromou databázi SQLite v `.data/`.

```powershell
node --env-file-if-exists=.env.local src/local.mjs
node --test
node scripts/build-pages.mjs
```

Sestavení vytvoří statický výstup v `dist/` pro GitHub Pages. Veřejný web si pamatuje uložené položky a hlasy v prohlížeči. Společné hlasování, místní administrace a ukládání návrhů na serveru vyžadují původní backend.

## Obsah

| Obsah | Soubor |
| --- | --- |
| Oficiální zdroje novinek | [scripts/news-sources.mjs](scripts/news-sources.mjs) |
| Ověřené a ručně doplněné zprávy, české titulky a vysvětlení | [data/editorial.json](data/editorial.json) |
| Ručně připravené tipy a návody | [src/tip-seeds.mjs](src/tip-seeds.mjs) |
| Sledované zdroje tipů pro místní server | [src/tip-sources.mjs](src/tip-sources.mjs) |
| Rozšíření | [public/extensions.js](public/extensions.js) |
| Výběr projektů z GitHubu a ověřené počty hvězd | [public/github-content.js](public/github-content.js) |
| Automatický sběr pro Teď frčí v AI | [scripts/github-trends.mjs](scripts/github-trends.mjs) |
| Ručně přidané video návody | [src/video-seeds.mjs](src/video-seeds.mjs) |
| Sledované kanály a automatický sběr videí | [scripts/video-guides.mjs](scripts/video-guides.mjs) |
| Automatický archiv | Soubor `news.json` ve větvi `news-history`. Běh načítá pracovní kopii do `data/news.json`. |

Při ručním doplnění novinky zachovejte skutečné datum publikace a přímý odkaz na originál. Pro překlad automaticky získané položky upravte redakční data s původním odkazem, aby se obě verze spojily. U samostatného tipu doplňte jméno autora, přímý veřejný odkaz a české shrnutí, které lze ověřit ze zdroje.

Při úpravě výběru z GitHubu aktualizujte u každého ověřeného projektu přesný počet hvězd a datum ověření. Web projekty automaticky seřadí a počty zobrazí ve zkráceném českém formátu. Redakční tipy a výběr z GitHubu mají vlastní zdrojové soubory a denní sběr novinek je nepřepisuje.

Sekce **Teď frčí v AI** řadí až pět nalezených repozitářů podle čistého přírůstku hvězd proti stejnému dni před týdnem. Denní workflow ukládá měření do `github-trends.json` ve větvi `news-history` a používá veřejná data GitHubu s vestavěným tokenem GitHub Actions. První pořadí vznikne, jakmile se podaří porovnat dva snímky s odstupem sedmi dní. Při výpadku zůstane k dispozici poslední úspěšný přehled s datem měření.

Denní workflow aktualizuje **Video návody** z veřejných kanálů YouTube včetně Shorts. Do řazení podle sledovanosti vstupují videa s doloženým počtem zhlédnutí. Do redakčního výběru lze přidat i veřejný Instagram Reel s ověřeným datem a náhledem od autora.

## Publikace a sběr

V repozitáři nastavte **Settings → Pages → Build and deployment → Source → GitHub Actions**. Workflow [Publikace a novinky](.github/workflows/pages.yml) sestaví web po pushi do `main`. Sběr spouští denně v **06:17 českého času** (`Europe/Prague`) a jeho výsledek přímo publikuje. U prvního nasazení založí archiv. Při výpadku jednotlivých zdrojů pokračuje s dostupnými kanály. Při výpadku všech zdrojů nebo neplatných datech zůstane nasazená poslední funkční verze. GitHub Pages a sběr používají veřejné zdroje a přístup GitHub Actions bez placeného API.

Ruční sběr spustíte přes **Actions → Publikace a novinky → Run workflow → main → Run workflow**. Úspěch ověřte v běhu a na webu podle času **Poslední úspěšná kontrola zdrojů**. Samostatně se zobrazuje datum poslední přidané zprávy.

Ve stejném chatu v Codexu použijte „Uprav v O klik míň [změna] a publikuj ji.“ Při publikaci načtěte aktuální `origin/main`, zachovejte místní rozpracované změny, ověřte sestavení a testy, commitněte, pushněte a ověřte konkrétní běh i veřejný web. Příkaz „Aktualizuj novinky teď“ znamená ruční sběr a ověření výsledku online.

## Praktické ukázky a týdenní vydání

Praktické ukázky patří v `data/editorial.json` pod `tryIt` do konkrétního článku nebo jeho redakčního přepisu v `overrides`. Přidejte odhad v minutách, úkol, vstupy, nejvýše tři kroky, odkaz na ověřený zdroj a způsob kontroly výsledku. Jsou-li potřeba, přidejte `prompt`, odkaz na ukázkový soubor `input` nebo jeden `related` s typem `work` či `tip` a existujícím ID. Krátká dostupnost se zdrojem, volitelným štítkem a daty oznámení, zpřístupnění či zavádění patří pod `availabilityInfo`.

Výběr vydání upravíte v `data/weekly-editorial.json` pod datem pondělí daného týdne. `publishedAt` je skutečné datum vydání. `intro` je volitelná úvodní věta, `news` vybírá nejvýše tři ID článků z daného týdne a `tip` jedno ID existujícího tipu. K položce můžete přidat `why` s vysvětlením přínosu. Chybějící výběr se doplní automaticky z dostupných dat. Pokud se dvě zprávy o stejné změně nespojí podle zdroje, názvu či funkce, přiřaďte jim stejné `editionKey` v redakčních datech.

Automatický výběr používá právě uzavřený český týden podle poslední úspěšné kontroly zdrojů. Pokud pro něj nemá vhodný obsah, zůstane poslední vydání s původním datem. Větev `news-history` uchovává soubor `weekly.json` se zveřejněnými vydáními. Každé má vlastní odkaz ve tvaru `/o-klik-min/#tyden/RRRR-MM-DD`. Náhled veřejného webu s vydáním vytvoří `npm run build:pages`.
