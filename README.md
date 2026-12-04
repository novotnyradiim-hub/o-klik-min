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
| Denní prompty, tipy, funkce, výběr a přehledy | [scripts/update-daily.mjs](scripts/update-daily.mjs) |
| Automatický archiv | Ověřené novinky, videa, trendy, denní vydání a stav ve větvi `news-history`. |

Při ručním doplnění novinky zachovejte skutečné datum publikace a přímý odkaz na originál. Pro překlad automaticky získané položky upravte redakční data s původním odkazem, aby se obě verze spojily. U samostatného tipu doplňte jméno autora, přímý veřejný odkaz a české shrnutí, které lze ověřit ze zdroje.

Při úpravě výběru z GitHubu aktualizujte u každého ověřeného projektu přesný počet hvězd a datum ověření. Web projekty automaticky seřadí a počty zobrazí ve zkráceném českém formátu. Redakční tipy a výběr z GitHubu mají vlastní zdrojové soubory a denní sběr novinek je nepřepisuje.

Sekce **Teď frčí v AI** řadí až pět nalezených repozitářů podle čistého přírůstku hvězd proti stejnému dni před týdnem. Denní workflow ukládá měření do `github-trends.json` ve větvi `news-history` a používá veřejná data GitHubu s vestavěným tokenem GitHub Actions. První pořadí vznikne, jakmile se podaří porovnat dva snímky s odstupem sedmi dní. Při výpadku zůstane k dispozici poslední úspěšný přehled s datem měření.

Denní workflow aktualizuje **Video návody** z veřejných kanálů YouTube včetně Shorts. Do řazení podle sledovanosti vstupují videa s doloženým počtem zhlédnutí. Do redakčního výběru lze přidat i veřejný Instagram Reel s ověřeným datem a náhledem od autora.

## Publikace a sběr

V repozitáři je pro GitHub Pages nastaven zdroj **GitHub Actions**. Workflow [Publikace a novinky](.github/workflows/pages.yml) sestaví web po pushi do `main`. Denní sběr je naplánován na **06:15 v časovém pásmu Europe/Prague**. Pokud chybí úspěšný denní běh, workflow kontrolu zopakuje v **07:25** a **08:35**. GitHub může čas startu posunout podle dostupnosti běžců. Počítač ani ChatGPT či Codex nemusí běžet.

Workflow kontroluje veřejné primární zdroje, prioritně vydavatele ChatGPT a Claude. Sběr zachovává datum z originálu, ověřuje odkazy a odstraňuje duplicity. Při malém množství doložených změn může vyjít kratší vydání. Web se nasazuje přímo v tomtéž workflow. Archiv se ukládá po úspěšném nasazení a workflow kontroluje, zda živý web obsluhuje jeho konkrétní vydání.

Volitelná redakční úprava pomocí Gemini používá pouze GitHub Actions secret `GEMINI_FREE_TIER_API_KEY` z projektu Google AI Studio s tarifem Free a bez aktivní fakturace. Bez klíče, při překročení limitu nebo neplatném výstupu vydání zpracují pravidla a připravené praktické postupy. Použitý režim uvádí protokol běhu v GitHub Actions. [Ceník Gemini Developer API](https://ai.google.dev/gemini-api/docs/pricing)

Ruční sběr spustíte přes **Actions → Publikace a novinky → Run workflow → main → Run workflow**. Web uvádí poslední úspěšný sběr, počty nově zveřejněných položek, další plánovaný čas a případné výpadky. Při selhání sběru se zobrazí poslední dostupný obsah a stav chyby. Podrobnosti jsou v logu a v přehledu příslušného běhu. GitHub posílá upozornění na neúspěchy podle [nastavení oznámení](https://docs.github.com/en/actions/concepts/workflows-and-actions/notifications-for-workflow-runs).

Ve stejném chatu v Codexu použijte „Uprav v O klik míň [změna] a publikuj ji.“ Při publikaci načtěte aktuální `origin/main`, zachovejte místní rozpracované změny, ověřte sestavení a testy, commitněte, pushněte a ověřte konkrétní běh i veřejný web. Příkaz „Aktualizuj novinky teď“ znamená ruční sběr a ověření výsledku online.
