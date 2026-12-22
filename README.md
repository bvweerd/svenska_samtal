# Svensk röstchatt

Een eenvoudige Zweedse spraakchat met Claude (Haiku 5.5). Je praat Zweeds in Chrome, de pagina zet dat om naar tekst, Claude antwoordt in het Zweeds en de stem van je apparaat leest het antwoord voor.

Claude praat als een leraar Zweeds. Zeg je iets niet helemaal goed, dan neemt hij jouw zin in goede vorm over in
zijn antwoord, zonder uitleg, en gaat het gesprek gewoon door. Hij past zich aan je niveau aan: eenvoudig als je
twijfelt, moeilijker als het goed gaat. Kom je er niet uit, zeg het dan in het Nederlands; dan krijg je een korte
Zweedse zin die je kunt gebruiken.

Let op: de spraakherkenning maakt van wat je zegt vaak al correct Zweeds. Een uitspraakfout of een klein
grammaticafoutje kan daardoor al verdwenen zijn voordat Claude je zin ziet.

## Wat je nodig hebt

- Een Windows-computer met **Docker Desktop**
- Een **API-sleutel** van de Claude Console (console.anthropic.com). Stel daar meteen een bestedingslimiet in.
- **Chrome** op je pc of Android-telefoon

## Starten op Windows

1. Pak de zip uit, bijvoorbeeld naar `C:\spraakchat`.
2. Open een terminal (PowerShell) in die map en maak je instellingenbestand:
   ```
   copy .env.example .env
   notepad .env
   ```
   Vul je API-sleutel in en sla op.
3. Start de container:
   ```
   docker compose up -d --build
   ```
4. Open in Chrome op de pc: **http://localhost:8091**, geef toestemming voor de microfoon en druk op de knop.

Op de pc kun je ook de **spatiebalk** gebruiken om de opname te starten en te stoppen, net als de knop.

Stoppen: `docker compose down`. Kosten per beurt bekijken: `docker compose logs -f`.

## Gebruiken op je telefoon of een andere computer

Browsers geven de microfoon alleen vrij op `localhost` of via HTTPS. Op een ander apparaat dan de pc zelf heb je
dus HTTPS nodig (hieronder), of een Chrome-instelling (daaronder).

### Met HTTPS (aangeraden)

Er draait dan een extra container, `caddy`, die de pagina via HTTPS aanbiedt met een eigen certificaat. Zet in
`.env` (met het IP-adres van je pc, zie `ipconfig`):

```
COMPOSE_PROFILES=https
SITE_ADDRESSES=https://192.168.1.20:8444, https://localhost:8444
DEFAULT_SNI=192.168.1.20
```

Gebruik je ook KB-Whisper, zet dan beide profielen: `COMPOSE_PROFILES=https,whisper`. Start opnieuw met
`docker compose up -d` en open `https://192.168.1.20:8444`.

Je apparaten kennen dit certificaat nog niet en geven eerst een waarschuwing. Installeer daarom één keer het
rootcertificaat `data/caddy/caddy/pki/authorities/local/root.crt` (verschijnt na de eerste start) op elk apparaat:

- **Windows:** dubbelklik op `root.crt` → **Certificaat installeren** → **Lokale computer** → **Alle certificaten
  in het onderstaande archief opslaan** → **Vertrouwde basiscertificeringsinstanties**. Herstart de browser.
  Firefox gebruikt de Windows-certificaten als `security.enterprise_roots.enabled` in `about:config` aan staat.
- **Android:** zet `root.crt` op de telefoon en installeer het via **Instellingen → Beveiliging → Meer
  beveiligingsinstellingen → Certificaat installeren → CA-certificaat**.

Bewaar `data/` goed: met de sleutel daarin kan iemand certificaten maken die je apparaten vertrouwen.

### Met een Chrome-instelling

Voor gebruik thuis op je wifi kan het ook zonder HTTPS, alleen in Chrome:

1. Zoek het IP-adres van je pc: typ `ipconfig` in PowerShell en kijk bij **IPv4-adres** (bijv. `192.168.1.20`).
2. Open op je telefoon in Chrome: `chrome://flags/#unsafely-treat-insecure-origin-as-secure`
3. Vul in: `http://192.168.1.20:8091` (met jouw IP), zet de optie op **Enabled** en herstart Chrome.
4. Open `http://192.168.1.20:8091` op je telefoon.

Krijg je geen verbinding, sta dan poort 8091 toe in de Windows Firewall (Docker Desktop vraagt dit meestal zelf).

Wil je het ook buiten je eigen netwerk gebruiken, gebruik dan bijvoorbeeld Tailscale of een Cloudflare Tunnel, zodat je HTTPS hebt en de pagina niet open op internet staat.

## Zweedse stem installeren

Hoor je geen of een verkeerde stem: ga op Android naar **Instellingen → Toegankelijkheid → Tekst-naar-spraak → Spraakservices van Google → Spraakgegevens installeren** en installeer **Svenska (Sverige)**. Op Windows: **Instellingen → Tijd en taal → Spraak → Stemmen toevoegen → Svenska**.

Onder de knop kies je de stem (alle Zweedse stemmen die op je apparaat staan) en het tempo van het voorlezen.
Na het kiezen hoor je een proefzinnetje; je keuze wordt in je browser onthouden. Of het een mannen- of
vrouwenstem is, hangt af van wat er geïnstalleerd is: Windows heeft bijvoorbeeld **Bengt** (man), Chrome voegt
**Google svenska** (vrouw) toe, en Edge heeft meer natuurlijke Zweedse stemmen.

## Betere spraakherkenning op de server

Standaard doet de browser de spraakherkenning: snel, en je ziet je woorden al terwijl je praat. Maar het werkt
alleen goed in Chrome, het geluid gaat naar Google, en Zweeds met een Nederlands accent wordt vaak verkeerd
uitgeschreven. De server kan het ook doen. De pagina neemt dan zelf op en stuurt de opname naar de server. Dat
werkt ook in Firefox, je kiest de microfoon op de pagina, en de taal staat vast op Zweeds. Je bent klaar met
praten na 1,5 seconde stilte, of als je op de knop drukt. Je ziet je tekst wel pas als je klaar bent.

Er zijn twee manieren. Gemeten op 29 opnames van een Nederlandse leerling (1261 woorden):

| | Woorden fout | Tijd per beurt | Kosten |
|---|---|---|---|
| **OpenAI `whisper-1`** (aangeraden, tot 26 februari 2027) | 10% | ongeveer 2 seconden | $0,006 per minuut praten |
| OpenAI `gpt-transcribe` | 15% | ongeveer 1 seconde | $0,0045 per minuut praten |
| KB-Whisper `base`, op je eigen pc | 23% | ongeveer 3 seconden | gratis |
| KB-Whisper `small`, op je eigen pc | 16% | ongeveer 10 seconden | gratis |

`gpt-transcribe` neemt "Zweeds" alleen als hint: met een Nederlands accent maakt het er soms Nederlands van
("Ja, bijvoorbeeld look, vietlook, tomaten" voor "Jag behöver lök, vitlök, tomater"), en niet elke keer
hetzelfde. `whisper-1` zet de taal vast op Zweeds en maakte minder fouten, maar OpenAI zet het op 26 februari 2027
uit; daarna terug naar `gpt-transcribe` of KB-Whisper. Bij stilte verzint Whisper soms een zin ("Tack för att ni
tittade!"); de server laat zulke stukken weg. OpenAI schrijft op wat je zegt (ook "dom" voor "de") en schrijft
getallen als woorden. KB-Whisper verzint bij
een accent vaker andere woorden, en schrijft getallen en tijden als cijfers. Claude zelf kan geen geluid
uitschrijven; het gesprek blijft wel bij Claude.

### OpenAI

Maak een API-sleutel op platform.openai.com, zet er tegoed op en stel een bestedingslimiet in. Zet de sleutel in
`.env` en start opnieuw met `docker compose up -d`:

```
OPENAI_API_KEY=sk-...
STT_MODEL=whisper-1
```

Je opnames gaan dan naar OpenAI. De sleutel blijft op de server, net als die van Claude.

### KB-Whisper op je eigen pc

[KB-Whisper](https://huggingface.co/KBLab) is een Whisper-model van de Zweedse Nationale Bibliotheek. Het geluid
blijft op je eigen pc. Haal in `.env` het `#` weg bij deze twee regels (en zet geen `OPENAI_API_KEY`, want die
gaat voor) en start opnieuw met `docker compose up -d --build`:

```
COMPOSE_PROFILES=whisper
STT_URL=http://stt:8000/transcribe
```

De eerste keer bouwen duurt een paar minuten: het model (ongeveer 150 MB) wordt dan gedownload. Er draait daarna
een tweede container, `stt`, met maximaal 1,5 GB geheugen.

| Variabele | Standaard | Betekenis |
|---|---|---|
| `WHISPER_MODEL` | `base` | `small` is nauwkeuriger maar ongeveer drie keer zo traag |
| `WHISPER_THREADS` | `0` (alle kernen) | Hoeveel processorkernen de herkenning mag gebruiken |

## Instellingen (.env)

| Variabele | Standaard | Betekenis |
|---|---|---|
| `MODEL` | `claude-haiku-5-5` | Welk Claude-model wordt gebruikt |
| `MAX_TOKENS` | `300` | Maximale lengte van één antwoord |
| `MAX_HISTORY` | `40` | Hoeveel berichten van het gesprek worden meegestuurd (houdt de kosten laag) |
| `OPENAI_API_KEY` | leeg | Spraakherkenning via OpenAI (zie hierboven) |
| `STT_MODEL` | `gpt-transcribe` | Welk OpenAI-model de spraak uitschrijft |
| `STT_URL` | leeg | Adres van de KB-Whisper-dienst; leeg en geen `OPENAI_API_KEY` = herkenning van de browser |
| `SYSTEM_PROMPT` | leraar Zweeds (in `server.js`) | Vervangt de hele instructie, bijvoorbeeld voor een vast onderwerp |

## Let op

- Zet poort 8091 **niet** open naar internet: iedereen die de pagina kan bereiken, gebruikt jouw API-sleutel.
- De gespreksgeschiedenis staat alleen in je browser. "Nytt samtal" begint opnieuw.

## Ontwikkelen

Zonder Docker draaien kan ook, met Node 22 of nieuwer (geen packages nodig):

```bash
ANTHROPIC_API_KEY=sk-ant-... npm start   # server op http://localhost:8091
npm test                                 # server: berichtenfilter en routes, met een nep-API
npm run test:ui                          # pagina in Chromium (telefoon en pc, licht en donker); eerst: npm ci en npx playwright install chromium
```

Elke pull request en elke push naar `main` draait via GitHub Actions de tests, de browsertests en een start met `docker compose`
(`.github/workflows/test.yml`). Daarvoor is geen API-sleutel nodig.

Zie ook [Svenska övningar](https://github.com/bvweerd/svenska_ovningar) (A1–A2) en
[Svenska övningar B](https://github.com/bvweerd/svenska_ovningar_b) (B1–B2).

## Licentie

De broncode is eigendom van de maker en is gepubliceerd om te lezen; gebruik, kopiëren of hosten mag alleen
met toestemming. Zie [LICENSE](LICENSE).
