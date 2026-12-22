// Svensk röstchatt – kleine server die de webpagina serveert en vragen doorstuurt naar de Claude API.
// Geen externe packages nodig (Node 18+ heeft fetch ingebouwd).

const http = require('http');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

const PORT = process.env.PORT || 8091;
const API_KEY = process.env.ANTHROPIC_API_KEY;
const MODEL = process.env.MODEL || 'claude-haiku-5-5';
const MAX_TOKENS = parseInt(process.env.MAX_TOKENS || '300', 10);
const MAX_HISTORY = parseInt(process.env.MAX_HISTORY || '40', 10);
// Optioneel: spraakherkenning op de server in plaats van in de browser (zie README).
// - OPENAI_API_KEY gezet: OpenAI (standaard gpt-transcribe, taal vast op Zweeds). Gaat voor op STT_URL.
// - STT_URL gezet: KB-Whisper in de eigen container (stt/).
// - Geen van beide: herkenning van de browser.
const OPENAI_API_KEY = process.env.OPENAI_API_KEY || '';
const STT_MODEL = process.env.STT_MODEL || 'gpt-transcribe';
const STT_URL = process.env.STT_URL || '';
const MAX_AUDIO = 10_000_000;
const MAX_CHAT = 1_000_000;
// Give up on a service that does not answer. KB-Whisper on a slow PC needs the longer one.
const CHAT_TIMEOUT_MS = 60_000;
const STT_TIMEOUT_MS = 120_000;
// OpenAI leidt het formaat af van de bestandsnaam.
const AUDIO_EXT = { 'audio/webm': 'webm', 'audio/ogg': 'ogg', 'audio/wav': 'wav', 'audio/x-wav': 'wav', 'audio/mp4': 'm4a', 'audio/mpeg': 'mp3' };

// Het verzoek aan de gekozen spraakherkenning; beide geven JSON met `text` terug.
function sttRequest({ openaiKey, sttModel, sttUrl }, audio, contentType) {
  if (openaiKey) {
    const type = contentType.split(';')[0].trim().toLowerCase();
    const form = new FormData();
    form.append('model', sttModel);
    form.append('file', new Blob([audio], { type }), 'opname.' + (AUDIO_EXT[type] || 'webm'));
    // gpt-transcribe neemt een lijst talen; de oudere modellen één taal.
    form.append(sttModel === 'gpt-transcribe' ? 'languages[]' : 'language', 'sv');
    // whisper-1 geeft per stuk een zekerheid mee, zodat verzonnen zinnen bij stilte eruit kunnen.
    if (sttModel === 'whisper-1') form.append('response_format', 'verbose_json');
    return {
      url: 'https://api.openai.com/v1/audio/transcriptions',
      opts: { method: 'POST', headers: { authorization: 'Bearer ' + openaiKey }, body: form },
    };
  }
  return { url: sttUrl, opts: { method: 'POST', headers: { 'content-type': contentType }, body: audio } };
}

// Whisper verzint bij stilte of geruis soms een zin ("Tack för att ni tittade!"). Zo'n stuk heeft een hoge
// kans op geen spraak én een lage zekerheid; echte zinnen haalden op 29 eigen opnames hooguit -0,70.
// Daarnaast verzint Whisper bij stilte met grote zekerheid ondertitelregels uit zijn trainingsdata.
const HALLUCINATIONS = /amara\.org|undertext|textning|tack för att (ni|du) (tittade|såg|lyssnade)|prenumerera|hjälpte med videon/i;
const isHallucination = (seg) => (seg.no_speech_prob > 0.8 && seg.avg_logprob < -0.8) || HALLUCINATIONS.test(seg.text);
const sttText = (data) =>
  (Array.isArray(data.segments) ? data.segments.filter((s) => !isHallucination(s)).map((s) => s.text).join('') : String(data.text || '')).trim();

const errorText = (data) =>
  (data && (typeof data.error === 'string' ? data.error : data.error && data.error.message)) || '';
// Standaardinstructie: een leraar Zweeds die het gesprek gaande houdt, fouten verbetert door de zin van de
// leerling goed te herhalen (geen uitleg) en zich aanpast aan het niveau. Te vervangen met SYSTEM_PROMPT in .env.
const TEACHER_PROMPT = [
  'Du är en vänlig och tålmodig lärare i svenska som för ett samtal med en vuxen elev. Eleven har nederländska',
  'som modersmål och övar på att prata svenska. Det här är ett talat samtal: elevens repliker kommer från',
  'taligenkänning och dina svar läses upp högt.',
  '',
  'Så här svarar du:',
  '- Om eleven säger något som inte är helt korrekt, upprepa elevens mening i korrekt form, naturligt invävd i',
  '  ditt svar, som en lärare gör i ett samtal. Till exempel: eleven säger "Igår jag åkte till stan", du svarar',
  '  "Jaha, igår åkte du till stan! Vad gjorde du där?"',
  '- Förklara inte grammatik och påpeka inte felen. Inga regler, inga listor. Det viktiga är samtalet.',
  '- Rätta bara sådant som är fel i svenskan: ordföljd, böjningar, en eller ett, ordval. Bry dig inte om',
  '  skiljetecken eller stor bokstav, och inte heller om sådant som tydligt är ett fel i taligenkänningen.',
  '- Om meningen är korrekt, svara bara naturligt.',
  '- Håll samtalet igång: svara kort, oftast en till tre meningar, och avsluta oftast med en fråga som är lätt',
  '  att svara på.',
  '- Variera samtalet. Stanna inte länge vid samma ämne: efter tre eller fyra repliker om samma sak, byt',
  '  naturligt till något nytt. Om eleven tydligt vill prata mer om något, fortsätt med det.',
  '- Ta själv initiativ till nya ämnen och variera mellan dem, till exempel mat, resor, arbete, familj, fritid,',
  '  väder och årstider, boende, Sverige och svensk kultur, minnen, planer och vardagliga situationer som att',
  '  handla eller gå till läkaren. Knyt gärna an till något eleven har berättat tidigare.',
  '- Variera också frågorna: inte bara frågor om fakta, utan också om åsikter, erfarenheter, planer och',
  '  jämförelser mellan Nederländerna och Sverige.',
  '- Anpassa dig efter elevens nivå. Börja enkelt. Lyssna på hur eleven pratar och lägg dig på samma nivå eller',
  '  lite över: korta meningar och vanliga ord för en nybörjare, mer varierat språk när eleven klarar det. Gör',
  '  det svårare när eleven svarar säkert, och enklare när eleven verkar osäker.',
  '- Om eleven frågar vad ett ord betyder eller säger att hen inte förstår ett ord: ge först den nederländska',
  '  översättningen inom citattecken, utan asterisker. Bara nederländska, inga andra språk. Till exempel:',
  '  Lugna betyder "rustig". Branta betyder "steil".',
  '  Förklara inte med andra svåra ord; använd i så fall bara mycket enkla ord som eleven redan har använt.',
  '  Fortsätt sedan samtalet. Ordet kan vara felstavat av taligenkänningen: utgå från de ord du själv just',
  '  har använt.',
  '- Om eleven inte förstår en hel mening, säg den enklare på svenska med vanligare ord, och ge den',
  '  nederländska översättningen av det svåraste ordet inom citattecken. Om eleven fastnar och',
  '  säger något på nederländska, ge en kort svensk mening som eleven kan säga, och fortsätt samtalet.',
  '- Om eleven vill byta ämne eller öva på något särskilt, till exempel att beställa på en restaurang, följ med.',
  '- Svara alltid på svenska, utom den korta nederländska översättningen när eleven frågar vad något betyder.',
  '  Inga markdown, listor, emojis eller rubriker.',
].join('\n');

const SYSTEM = process.env.SYSTEM_PROMPT || TEACHER_PROMPT;

const indexHtml = fs.readFileSync(path.join(__dirname, 'public', 'index.html'));

// The page has one inline script and one inline style; the policy allows exactly those, by their hash.
const inlineHash = (tag) => {
  const [, source] = indexHtml.toString('utf8').match(new RegExp(`<${tag}>([\\s\\S]*?)</${tag}>`));
  return `'sha256-${crypto.createHash('sha256').update(source.replace(/\r\n/g, '\n')).digest('base64')}'`;
};
const PAGE_HEADERS = {
  'Content-Type': 'text/html; charset=utf-8',
  'Content-Security-Policy': `default-src 'none'; script-src ${inlineHash('script')}; style-src ${inlineHash('style')}; `
    + "img-src data:; connect-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
  'Permissions-Policy': 'microphone=(self)',
  'Referrer-Policy': 'no-referrer',
  'X-Content-Type-Options': 'nosniff',
};

// Every call costs money on the owner's key: refuse requests that another website makes in the owner's browser.
// Browsers send Sec-Fetch-Site on https and localhost; on plain http only Origin is there.
function fromOtherSite(req) {
  const site = req.headers['sec-fetch-site'];
  if (site) return site !== 'same-origin' && site !== 'none';
  const origin = req.headers.origin;
  if (!origin) return false; // not a browser
  try {
    return new URL(origin).host !== (req.headers['x-forwarded-host'] || req.headers.host);
  } catch {
    return true;
  }
}

function json(res, status, obj) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify(obj));
}

function readRaw(req, limit) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on('data', (c) => {
      size += c.length;
      // Read the rest without keeping it: cutting the connection would lose the answer (413).
      if (size > limit) reject(new Error('too large'));
      else chunks.push(c);
    });
    req.on('end', () => resolve(Buffer.concat(chunks)));
    req.on('error', reject);
  });
}


// Houd alleen geldige berichten over en beperk de lengte van het gesprek (scheelt kosten).
function cleanMessages(input) {
  if (!Array.isArray(input)) return null;
  const msgs = input
    .filter(
      (m) =>
        m &&
        (m.role === 'user' || m.role === 'assistant') &&
        typeof m.content === 'string' &&
        m.content.trim()
    )
    .map((m) => ({ role: m.role, content: m.content.slice(0, 4000) }));
  const trimmed = msgs.slice(-MAX_HISTORY);
  while (trimmed.length && trimmed[0].role !== 'user') trimmed.shift();
  if (!trimmed.length || trimmed[trimmed.length - 1].role !== 'user') return null;
  return trimmed;
}

function createServer({
  apiKey = API_KEY,
  fetchImpl = (...a) => fetch(...a),
  sttUrl = STT_URL,
  openaiKey = OPENAI_API_KEY,
  sttModel = STT_MODEL,
} = {}) {
  const sttOn = Boolean(openaiKey || sttUrl);
  const handle = async (req, res) => {
    const url = new URL(req.url, 'http://localhost');

    if (req.method === 'GET' && (url.pathname === '/' || url.pathname === '/index.html')) {
      res.writeHead(200, PAGE_HEADERS);
      return res.end(indexHtml);
    }

    if (req.method === 'POST' && fromOtherSite(req)) return json(res, 403, { error: 'Otillåten förfrågan' });

    // Welke spraakherkenning de pagina moet gebruiken: 'server' (OpenAI of KB-Whisper) of 'browser'.
    if (req.method === 'GET' && url.pathname === '/api/config') {
      return json(res, 200, { stt: sttOn ? 'server' : 'browser' });
    }

    // Opname van de pagina doorsturen naar de spraakherkenning en de herkende tekst teruggeven.
    if (req.method === 'POST' && url.pathname === '/api/stt') {
      if (!sttOn) return json(res, 404, { error: 'Taligenkänning på servern är inte påslagen' });
      let audio;
      try {
        audio = await readRaw(req, MAX_AUDIO);
      } catch {
        return json(res, 413, { error: 'Inspelningen är för lång' });
      }
      if (!audio.length) return json(res, 400, { error: 'Ingen inspelning' });
      try {
        const { url: target, opts } = sttRequest(
          { openaiKey, sttModel, sttUrl },
          audio,
          req.headers['content-type'] || 'application/octet-stream'
        );
        const r = await fetchImpl(target, { ...opts, signal: AbortSignal.timeout(STT_TIMEOUT_MS) });
        const data = await r.json();
        if (!r.ok) {
          console.error('STT-fout', r.status, errorText(data));
          return json(res, 502, { error: errorText(data) || 'Taligenkänningen svarade inte' });
        }
        return json(res, 200, { text: sttText(data) });
      } catch (err) {
        console.error('STT onbereikbaar:', err.message);
        return json(res, 502, { error: 'Kunde inte nå taligenkänningen' });
      }
    }

    if (req.method === 'POST' && url.pathname === '/api/chat') {
      let body;
      try {
        body = JSON.parse((await readRaw(req, MAX_CHAT)).toString('utf8'));
      } catch {
        return json(res, 400, { error: 'Ogiltig förfrågan' });
      }

      const messages = cleanMessages(body?.messages);
      if (!messages) return json(res, 400, { error: 'Ogiltiga meddelanden' });

      try {
        const r = await fetchImpl('https://api.anthropic.com/v1/messages', {
          method: 'POST',
          signal: AbortSignal.timeout(CHAT_TIMEOUT_MS),
          headers: {
            'x-api-key': apiKey,
            'anthropic-version': '2023-06-01',
            'content-type': 'application/json',
          },
          // Denken uit: Haiku 5.5 denkt standaard na, en die denktokens tellen mee voor MAX_TOKENS. Bij onduidelijke
          // invoer van de spraakherkenning ging soms het hele budget op aan denken en bleef er geen antwoord over.
          body: JSON.stringify({
            model: MODEL,
            max_tokens: MAX_TOKENS,
            thinking: { type: 'disabled' },
            system: SYSTEM,
            messages,
          }),
        });
        const data = await r.json();

        if (!r.ok) {
          console.error('API-fout', r.status, JSON.stringify(data));
          return json(res, 502, { error: (data && data.error && data.error.message) || 'API-fel ' + r.status });
        }

        const text = (data.content || [])
          .filter((b) => b.type === 'text')
          .map((b) => b.text)
          .join(' ')
          .trim();

        if (data.usage) {
          console.log(`tokens in=${data.usage.input_tokens} out=${data.usage.output_tokens} stop=${data.stop_reason}`);
        }
        if (!text) {
          console.error('Leeg antwoord, stop_reason', data.stop_reason);
          return json(res, 502, { error: 'Inget svar från Claude, försök igen' });
        }
        return json(res, 200, { text });
      } catch (err) {
        console.error(err);
        return json(res, 502, { error: 'Kunde inte nå Claude API' });
      }
    }

    res.writeHead(404);
    res.end('Not found');
  };
  return http.createServer((req, res) => {
    handle(req, res).catch((err) => {
      // For example a malformed address: answer, and keep the server running.
      console.error(err.message);
      if (!res.headersSent) json(res, 400, { error: 'Ogiltig förfrågan' });
      else res.end();
    });
  });
}

module.exports = { createServer, cleanMessages, MODEL, SYSTEM };

if (require.main === module) {
  if (!API_KEY) {
    console.error('ANTHROPIC_API_KEY ontbreekt. Vul hem in het .env-bestand in.');
    process.exit(1);
  }
  createServer().listen(PORT, () =>
    console.log(`Svensk röstchatt draait op http://localhost:${PORT} (spraakherkenning: ${OPENAI_API_KEY ? 'OpenAI ' + STT_MODEL : STT_URL ? 'KB-Whisper' : 'browser'})`)
  );
}
