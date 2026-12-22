# Svensk röstchatt

Een eenvoudige Zweedse spraakchat met Claude. Je praat Zweeds in Chrome, Claude antwoordt in het Zweeds en de stem van
je apparaat leest het voor. Zeg je iets niet helemaal goed, dan herhaalt Claude je zin in goede vorm en gaat het gesprek
door. Kom je er niet uit, zeg het dan in het Nederlands.

**Let op:** zet poort 8091 **niet** open naar internet: iedereen die de pagina kan bereiken (ook in je eigen netwerk),
gebruikt jouw API-sleutel. Stel in de Claude Console een bestedingslimiet in.

## Starten op Windows

Je hebt Docker Desktop, Chrome en een API-sleutel van de Claude Console (console.anthropic.com) nodig.

1. Pak de zip uit, open PowerShell in die map en vul je sleutel in:
   ```
   copy .env.example .env
   notepad .env
   ```
2. `docker compose up -d --build`
3. Open **http://localhost:8091** in Chrome, geef toestemming voor de microfoon en druk op de knop of de spatiebalk.

Stoppen: `docker compose down`.

De rest staat in de [Engelse README](README.md): gebruik op je telefoon (HTTPS), een Zweedse stem installeren, betere
spraakherkenning, alle instellingen en ontwikkelen.
