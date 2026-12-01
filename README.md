# O klik míň

České novinky, tipy a rozšíření pro ChatGPT a Claude. [Veřejný web](https://novotnyradiim-hub.github.io/o-klik-min/) · [Repozitář](https://github.com/novotnyradiim-hub/o-klik-min) · [Běhy GitHub Actions](https://github.com/novotnyradiim-hub/o-klik-min/actions/workflows/pages.yml)

## Místní spuštění

Ve Windows dvakrát klikněte na **Spustit AI Pulse.cmd**. Spouštěč vyhledá Node.js 24 nebo novější, spustí místní server a otevře prohlížeč. Výchozí adresa je [http://127.0.0.1:8787](http://127.0.0.1:8787). Port lze nastavit v `.env.local` podle šablony `.env.example`. Lokální server používá soukromou databázi SQLite v `.data/`.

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
| Automatický archiv | Soubor `news.json` ve větvi `news-history`. Běh načítá pracovní kopii do `data/news.json`. |

Při ručním doplnění novinky zachovejte skutečné datum publikace a přímý odkaz na originál. Pro překlad automaticky získané položky upravte redakční data s původním odkazem, aby se obě verze spojily. U samostatného tipu doplňte jméno autora, přímý veřejný odkaz a české shrnutí, které lze ověřit ze zdroje.

## Publikace a sběr

V repozitáři nastavte **Settings → Pages → Build and deployment → Source → GitHub Actions**. Workflow [Publikace a novinky](.github/workflows/pages.yml) sestaví web po pushi do `main`. Sběr spouští denně v **06:17 českého času** (`Europe/Prague`) a jeho výsledek přímo publikuje. U prvního nasazení založí archiv. Při výpadku jednotlivých zdrojů pokračuje s dostupnými kanály. Při výpadku všech zdrojů nebo neplatných datech zůstane nasazená poslední funkční verze. GitHub Pages a sběr používají veřejné zdroje a přístup GitHub Actions bez placeného API.

Ruční sběr spustíte přes **Actions → Publikace a novinky → Run workflow → main → Run workflow**. Úspěch ověřte v běhu a na webu podle času **Poslední úspěšná kontrola zdrojů**. Samostatně se zobrazuje datum poslední přidané zprávy.

Ve stejném chatu v Codexu použijte „Uprav v O klik míň [změna] a publikuj ji.“ Při publikaci načtěte aktuální `origin/main`, zachovejte místní rozpracované změny, ověřte sestavení a testy, commitněte, pushněte a ověřte konkrétní běh i veřejný web. Příkaz „Aktualizuj novinky teď“ znamená ruční sběr a ověření výsledku online.
