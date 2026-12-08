// Svensk röstchatt – kleine server die de webpagina serveert en vragen doorstuurt naar de Claude API.
// Geen externe packages nodig (Node 18+ heeft fetch ingebouwd).

const http = require('http');
const fs = require('fs');
const path = require('path');

const PORT = process.env.PORT || 8091;
const API_KEY = process.env.ANTHROPIC_API_KEY;
const MODEL = process.env.MODEL || 'claude-haiku-5-5';
const MAX_TOKENS = parseInt(process.env.MAX_TOKENS || '300', 10);
const MAX_HISTORY = parseInt(process.env.MAX_HISTORY || '40', 10);
const SYSTEM =
  process.env.SYSTEM_PROMPT ||
  'Du är en vänlig och nyfiken samtalspartner. Svara alltid på svenska. ' +
    'Det här är ett talat samtal: svara kort och naturligt, oftast en till tre meningar, ' +
    'utan markdown, listor, emojis eller rubriker.';

const indexHtml = fs.readFileSync(path.join(__dirname, 'public', 'index.html'));

function json(res, status, obj) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify(obj));
}

function readBody(req, limit = 200000) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on('data', (c) => {
      size += c.length;
      if (size > limit) {
        reject(new Error('too large'));
        req.destroy();
      } else {
        chunks.push(c);
      }
    });
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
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

function createServer({ apiKey = API_KEY, fetchImpl = (...a) => fetch(...a) } = {}) {
  return http.createServer(async (req, res) => {
    const url = new URL(req.url, 'http://localhost');

    if (req.method === 'GET' && (url.pathname === '/' || url.pathname === '/index.html')) {
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      return res.end(indexHtml);
    }

    if (req.method === 'POST' && url.pathname === '/api/chat') {
      let body;
      try {
        body = JSON.parse(await readBody(req));
      } catch {
        return json(res, 400, { error: 'Ogiltig förfrågan' });
      }

      const messages = cleanMessages(body.messages);
      if (!messages) return json(res, 400, { error: 'Ogiltiga meddelanden' });

      try {
        const r = await fetchImpl('https://api.anthropic.com/v1/messages', {
          method: 'POST',
          headers: {
            'x-api-key': apiKey,
            'anthropic-version': '2023-06-01',
            'content-type': 'application/json',
          },
          body: JSON.stringify({ model: MODEL, max_tokens: MAX_TOKENS, system: SYSTEM, messages }),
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
          console.log(`tokens in=${data.usage.input_tokens} out=${data.usage.output_tokens}`);
        }
        return json(res, 200, { text });
      } catch (err) {
        console.error(err);
        return json(res, 502, { error: 'Kunde inte nå Claude API' });
      }
    }

    res.writeHead(404);
    res.end('Not found');
  });
}

module.exports = { createServer, cleanMessages, MODEL, SYSTEM };

if (require.main === module) {
  if (!API_KEY) {
    console.error('ANTHROPIC_API_KEY ontbreekt. Vul hem in het .env-bestand in.');
    process.exit(1);
  }
  createServer().listen(PORT, () => console.log(`Svensk röstchatt draait op http://localhost:${PORT}`));
}
