# Working agreements for agents

Swedish voice chat with Claude for speakers of Dutch: one Node server without dependencies (`server.js`) that serves the
page and passes questions on to the Claude API, and one page (`public/index.html`). Optional: `stt/` (KB-Whisper) and
`caddy/` (HTTPS). Runs in Docker on the owner's PC (Windows). Use and settings: `README.md`. The owner writes Dutch.
The page is Swedish; code, comments, documents and commit messages are English (`README.nl.md` is Dutch).

The rules of the practice sites `svenska_ovningar` and `svenska_ovningar_b` (no AI, no speaking) do not apply here: this
project is the AI conversation partner.

## Rules

- **No dependencies** in the server: only Node's own modules and `fetch`. Playwright and axe are only for the tests.
- **The API key stays on the server**: never in the page, in logs or in git (`.env` is ignored).
- **Keep costs low**: `claude-haiku-5-5`, short answers (`MAX_TOKENS`), limited history (`MAX_HISTORY`). Change these
  defaults only after asking the owner. Thinking stays off: it used up the whole answer budget.
- **In doubt → owner.**

## Pitfalls

- The page has one inline `<script>` and one inline `<style>`; the security policy allows them by hash. Style
  attributes, event attributes and external files are blocked.
- Everything asynchronous in the page checks `talk`, the number of the conversation, before it changes anything.
- Settings names in `.env` that users already have must keep working (`docker-compose.yml` has two earlier names).

## Checking and delivering

1. `npm test` and `npm run test:ui`.
2. Docker changed: `docker compose up -d --build` with a fake key in `.env` (CI does the same). `stt/` changed: also
   send real speech to `/transcribe`; CI sends only silence.
3. Work on your own branch. **Check with `git branch --show-current` before every commit.** Push or merge to `main` only
   when the owner asks.
