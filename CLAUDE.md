# Werkafspraken voor agents

Zweedse spraakchat met Claude voor Nederlandstaligen: één Node-server zonder dependencies (`server.js`) die de
pagina serveert en vragen doorstuurt naar de Claude API, en één pagina (`public/index.html`) met spraakherkenning
en tekst-naar-spraak van de browser in het Zweeds. Draait in Docker op de pc van de eigenaar (Windows). Hoe het
werkt en hoe je het start: README. De eigenaar schrijft Nederlands; interface Zweeds, uitleg en README
Nederlands, commitberichten Engels.

Verwante repo's: [svenska_ovningar](https://github.com/bvweerd/svenska_ovningar) (A1–A2),
[svenska_ovningar_b](https://github.com/bvweerd/svenska_ovningar_b) (B1–B2) en
[svenska_sprak_igenkanning](https://github.com/bvweerd/svenska_sprak_igenkanning) (proef uitspraakcontrole).
De spelregels van de oefensites (geen AI, geen spreken) gelden hier niet: dit project ís de AI-gesprekspartner.

## Spelregels

- **Geen dependencies** in de server: alleen Node-ingebouwde modules en `fetch`. Playwright alleen in CI.
- **De API-sleutel blijft op de server**: nooit in de pagina, in logs of in git (`.env` staat in `.gitignore`).
- **Kosten laag houden**: standaard `claude-haiku-5-5`, korte antwoorden (`MAX_TOKENS`) en een begrensde
  geschiedenis (`MAX_HISTORY`). Verander die standaarden alleen in overleg.
- **Twijfel → eigenaar.**

## Controleren en opleveren

1. `npm test` (server, met nep-API) en `npm run test:ui` (pagina in Chromium, telefoon en pc, licht en donker).
2. Docker gewijzigd: `docker compose up -d --build` met een nepsleutel in `.env` (CI doet hetzelfde).
3. Werk op een eigen branch. **Controleer vóór elke commit met `git branch --show-current` in welke branch je
   zit.** Alleen naar `main` pushen als de eigenaar dat vraagt.
