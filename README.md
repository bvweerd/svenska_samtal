# Svensk röstchatt

A simple Swedish voice chat with Claude (Haiku 5.5). You speak Swedish in Chrome, the page turns it into text, Claude
answers in Swedish and the voice of your device reads the answer aloud. **Nederlands:** [README.nl.md](README.nl.md)

Claude acts as a teacher of Swedish. If something is not quite right, it repeats your sentence correctly in its answer,
without explaining, and the conversation goes on. It adapts to your level. If you are stuck, say it in Dutch: you get a
short Swedish sentence that you can use.

Speech recognition often already turns what you say into correct Swedish, so a small mistake in pronunciation or grammar
can be gone before Claude sees your sentence.

## Safety and costs

- Do **not** open port 8091 to the internet: everyone who can reach the page uses your API key. The page has no login,
  so this also holds for everyone on your own network. Set a spending limit in the Claude Console.
- To use it outside your network, take for example Tailscale, which keeps the page off the open internet. A Cloudflare
  Tunnel is public by itself: use it only with an access rule (Cloudflare Access).
- The conversation is kept in your browser on this device, also after a reload, until you press "Nytt samtal". On a
  shared computer: press it when you are done.

## Starting on Windows

You need Docker Desktop, Chrome, and an API key from the Claude Console (console.anthropic.com).

1. Unpack the zip, open PowerShell in that folder and make your settings file; put in your API key:
   ```
   copy .env.example .env
   notepad .env
   ```
2. `docker compose up -d --build`
3. Open **http://localhost:8091** in Chrome, allow the microphone and press the button (or the space bar).

Stop: `docker compose down`. Tokens per turn: `docker compose logs -f`.

## On your phone or another computer

Browsers give access to the microphone only on `localhost` or over HTTPS.

**With HTTPS (recommended).** An extra container, `caddy`, serves the page with a certificate of its own. Put the IP
address of your PC (`ipconfig`) in `.env`, run `docker compose up -d` and open `https://192.168.1.20:8444`:

```
COMPOSE_PROFILES=https
SITE_ADDRESSES=https://192.168.1.20:8444, https://localhost:8444
DEFAULT_SNI=192.168.1.20
```

`HTTPS_PORT` changes the port (use the same one in `SITE_ADDRESSES`). The earlier names `SITE_ADRESSEN` and
`HTTPS_POORT` still work.

Your devices do not know the certificate yet. Install `data/caddy/caddy/pki/authorities/local/root.crt` (appears after
the first start) once on every device:

- **Windows:** double-click → *Install Certificate* → *Local Machine* → *Place all certificates in the following store*
  → *Trusted Root Certification Authorities*. Restart the browser. Firefox uses the Windows certificates if
  `security.enterprise_roots.enabled` in `about:config` is on.
- **Android:** Settings → Security → More security settings → Install a certificate → CA certificate.

Keep `data/` safe: with the key in it, someone can make certificates that your devices trust.

**With a Chrome setting,** at home on your own wifi: open `chrome://flags/#unsafely-treat-insecure-origin-as-secure` on
the phone, put in `http://192.168.1.20:8091` (your IP address), choose *Enabled* and restart Chrome. No connection?
Allow port 8091 in the Windows firewall.

## Swedish voice

- **Android:** Settings → Accessibility → Text-to-speech → Speech Services by Google → install *Svenska (Sverige)*.
- **Windows:** Settings → Time & language → Speech → Add voices → Svenska.

Under the button you choose the voice, the speed and how long you may think before your turn ends ("Tänkepaus": 1.5,
3 or 5 seconds, or only when you press the button); your browser remembers them. Windows has for example **Bengt**
(man), Chrome adds **Google svenska** (woman), and Edge has more natural Swedish voices.

## Better speech recognition on the server

By default the browser recognises your speech: fast, and you see the words while you speak. But it works well only in
Chrome, the sound goes to Google, and Swedish with a Dutch accent is often written down wrongly. With recognition on the
server the page records and sends the recording after the pause you chose, or when you press the button. That also
works in Firefox, you can choose the microphone, and the language is fixed to Swedish. You see your text only when you
have finished.

Measured on 29 recordings of a Dutch learner (1261 words):

| | Words wrong | Time per turn | Costs |
|---|---|---|---|
| **OpenAI `whisper-1`** (recommended while it exists, see below) | 10% | about 2 s | $0.006 per minute of speech |
| OpenAI `gpt-transcribe` | 15% | about 1 s | $0.0045 per minute of speech |
| KB-Whisper `base`, on your own PC | 23% | about 3 s | free |
| KB-Whisper `small`, on your own PC | 16% | about 10 s | free |

- `whisper-1` is fixed to Swedish, but OpenAI switches it off on 26 February 2027; after that use `gpt-transcribe` or
  KB-Whisper. In silence Whisper sometimes invents a sentence; the server leaves those out.
- `gpt-transcribe` takes Swedish only as a hint: with a Dutch accent it sometimes writes Dutch.
- KB-Whisper invents other words more often with an accent, and writes numbers and times as digits.

**OpenAI:** make a key on platform.openai.com with a spending limit, put it in `.env`, and run `docker compose up -d`.
Your recordings then go to OpenAI; the key stays on the server.

```
OPENAI_API_KEY=sk-...
STT_MODEL=whisper-1
```

**[KB-Whisper](https://huggingface.co/KBLab)** (from the National Library of Sweden): the sound stays on your PC. Put
this in `.env`, without `OPENAI_API_KEY` (that one goes first), and run `docker compose up -d --build`. The first build
downloads the model (about 150 MB); the container `stt` uses at most 1.5 GB of memory. Together with HTTPS:
`COMPOSE_PROFILES=https,whisper`.

```
COMPOSE_PROFILES=whisper
STT_URL=http://stt:8000/transcribe
```

## Settings (.env)

| Variable | Default | Meaning |
|---|---|---|
| `MODEL` | `claude-haiku-5-5` | Claude model |
| `MAX_TOKENS` | `300` | maximum length of an answer |
| `MAX_HISTORY` | `40` | messages of the conversation that are sent along (keeps costs low) |
| `SYSTEM_PROMPT` | teacher of Swedish (in `server.js`) | replaces the whole instruction |
| `OPENAI_API_KEY` | empty | recognition by OpenAI |
| `STT_MODEL` | `gpt-transcribe` | OpenAI model for recognition |
| `STT_URL` | empty | address of KB-Whisper; empty and no `OPENAI_API_KEY` = recognition by the browser |
| `WHISPER_MODEL` | `base` | `small` is more accurate and about three times as slow |
| `WHISPER_THREADS` | `0` (all cores) | processor cores for KB-Whisper |

## Development

The server needs Node 22 or newer and no packages; the packages are only for the browser tests.

```bash
ANTHROPIC_API_KEY=sk-ant-... npm start   # http://localhost:8091
npm test                                 # server, with a fake API
npm ci && npx playwright install chromium
npm run test:ui                          # page in Chromium: phone and desktop, light and dark, accessibility
```

GitHub Actions runs both on every pull request and every push to `main`, starts everything with `docker compose`, and
sends a silent recording to KB-Whisper. Whether speech is recognised well is not tested: try that after changing `stt/`.

See also [Svenska övningar](https://github.com/bvweerd/svenska_ovningar) (A1–A2) and
[Svenska övningar B](https://github.com/bvweerd/svenska_ovningar_b) (B1–B2).

## Licence

The code belongs to its maker and is published for reading; using, copying or hosting it is only allowed with
permission. See [LICENSE](LICENSE).
