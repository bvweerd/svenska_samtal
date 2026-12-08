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

Stoppen: `docker compose down`. Kosten per beurt bekijken: `docker compose logs -f`.

## Gebruiken op je Android-telefoon

Chrome geeft de microfoon alleen vrij op `localhost` of via HTTPS. Voor gebruik thuis op je wifi is dit de snelste route:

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

## Spraakherkenning op je eigen server (KB-Whisper)

Standaard doet de browser de spraakherkenning: snel, en je ziet je woorden al terwijl je praat, maar alleen goed
in Chrome, en het geluid gaat naar Google. Je kunt de herkenning ook op je eigen pc laten doen met
[KB-Whisper](https://huggingface.co/KBLab), een Whisper-model van de Zweedse Nationale Bibliotheek dat speciaal
voor Zweeds is getraind. Dan:

- staat de taal vast op Zweeds, dus geen Nederlandse uitschrijving van Zweedse zinnen;
- werkt het ook in Firefox, en kies je de microfoon op de pagina zelf;
- blijft het geluid op je eigen pc;
- zie je je tekst pas als je klaar bent met praten, en duurt elke beurt een paar seconden langer.

Aanzetten: haal in `.env` het `#` weg bij deze twee regels en start opnieuw met `docker compose up -d --build`.

```
COMPOSE_PROFILES=whisper
STT_URL=http://stt:8000/transcribe
```

De eerste keer bouwen duurt een paar minuten: het model (ongeveer 150 MB) wordt dan gedownload. Er draait daarna
een tweede container, `stt`, met maximaal 1,5 GB geheugen. Je bent klaar met praten na 1,5 seconde stilte; je kunt
ook op de knop drukken.

| Variabele | Standaard | Betekenis |
|---|---|---|
| `WHISPER_MODEL` | `base` | `small` is nauwkeuriger maar ongeveer drie keer zo traag (rond de 10 seconden per beurt op een gewone processor) |
| `WHISPER_THREADS` | `0` (alle kernen) | Hoeveel processorkernen de herkenning mag gebruiken |

## Instellingen (.env)

| Variabele | Standaard | Betekenis |
|---|---|---|
| `MODEL` | `claude-haiku-5-5` | Welk Claude-model wordt gebruikt |
| `MAX_TOKENS` | `300` | Maximale lengte van één antwoord |
| `MAX_HISTORY` | `40` | Hoeveel berichten van het gesprek worden meegestuurd (houdt de kosten laag) |
| `STT_URL` | leeg | Adres van de Whisper-dienst; leeg = herkenning van de browser (zie hierboven) |
| `SYSTEM_PROMPT` | leraar Zweeds (in `server.js`) | Vervangt de hele instructie, bijvoorbeeld voor een vast onderwerp |

## Let op

- Zet poort 8091 **niet** open naar internet: iedereen die de pagina kan bereiken, gebruikt jouw API-sleutel.
- De gespreksgeschiedenis staat alleen in je browser. "Nytt samtal" begint opnieuw.

## Ontwikkelen

Zonder Docker draaien kan ook, met Node 22 of nieuwer (geen packages nodig):

```bash
ANTHROPIC_API_KEY=sk-ant-... npm start   # server op http://localhost:8091
npm test                                 # server: berichtenfilter en routes, met een nep-API
npm run smoke                            # pagina in Chromium (telefoonformaat, licht en donker); vraagt Playwright
```

Elke pull request en elke push naar `main` draait via GitHub Actions de tests, de rooktest en een start met `docker compose`
(`.github/workflows/test.yml`). Daarvoor is geen API-sleutel nodig.

Zie ook [Svenska övningar](https://github.com/bvweerd/svenska_ovningar) (A1–A2) en
[Svenska övningar B](https://github.com/bvweerd/svenska_ovningar_b) (B1–B2).

## Licentie

De broncode is eigendom van de maker en is gepubliceerd om te lezen; gebruik, kopiëren of hosten mag alleen
met toestemming. Zie [LICENSE](LICENSE).
