// Rooktest in een browser: laadt de pagina op telefoonformaat, licht en donker, met een nep-API.
// Spraakherkenning en spraak zelf zijn in een headless browser niet te testen; hier gaat het om
// laden zonder fouten, de knoppen en een volledig gespreksrondje met een gesimuleerde zin. Daarna hetzelfde
// met herkenning op de server (STT_URL): opname met de nepmicrofoon van Chromium, nep-Whisper.
// Playwright staat niet in package.json; CI installeert het alleen voor deze stap.
const { chromium, devices } = require('playwright');
const { createServer } = require('../server.js');

async function main() {
  const fakeFetch = async () => ({
    ok: true,
    status: 200,
    json: async () => ({ content: [{ type: 'text', text: 'Hej! Vad roligt att höra.' }] }),
  });
  const server = createServer({ apiKey: 'test', fetchImpl: fakeFetch });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const url = `http://127.0.0.1:${server.address().port}/`;

  // Tweede server met herkenning op de server; de nep-fetch speelt zowel Whisper als Claude.
  const sttServer = createServer({
    apiKey: 'test',
    sttUrl: 'http://stt.test/transcribe',
    openaiKey: '',
    fetchImpl: async (u, opts) =>
      u === 'http://stt.test/transcribe'
        ? { ok: opts.body.length > 0, status: 200, json: async () => ({ text: 'Jag bor i Utrecht' }) }
        : fakeFetch(),
  });
  await new Promise((r) => sttServer.listen(0, '127.0.0.1', r));
  const sttUrl = `http://127.0.0.1:${sttServer.address().port}/`;

  const browser = await chromium.launch({
    args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream'],
  });
  let failed = false;
  try {
    for (const colorScheme of ['light', 'dark']) {
      const context = await browser.newContext({ ...devices['Pixel 7'], colorScheme });
      // Nep-spraakherkenning: geeft meteen één Zweedse zin terug.
      await context.addInitScript(() => {
        class FakeRecognition {
          start() {
            setTimeout(() => {
              const result = [{ transcript: 'Hej, jag heter Anna' }];
              result.isFinal = true;
              this.onresult && this.onresult({ resultIndex: 0, results: [result] });
              this.onend && this.onend();
            }, 50);
          }
          stop() {}
          abort() {}
        }
        window.SpeechRecognition = FakeRecognition;
      });
      const page = await context.newPage();
      const errors = [];
      page.on('pageerror', (e) => errors.push(e.message));
      page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));

      await page.goto(url);
      await page.uncheck('#auto');
      await page.click('#mic');
      await page.waitForSelector('.msg.assistant', { timeout: 5000 });
      const texts = await page.$$eval('.msg', (els) => els.map((e) => e.textContent));
      if (texts[0] !== 'Hej, jag heter Anna' || texts[1] !== 'Hej! Vad roligt att höra.') {
        errors.push('Onverwachte gesprekstekst: ' + JSON.stringify(texts));
      }
      await page.click('#reset');
      if ((await page.$$('.msg')).length !== 0) errors.push('"Nytt samtal" leegt het gesprek niet');

      if (errors.length) {
        failed = true;
        console.error(`✗ ${colorScheme}:\n  ` + errors.join('\n  '));
      } else {
        console.log(`✓ ${colorScheme}: pagina laadt, gespreksrondje werkt`);
      }
      await context.close();
    }

    {
      const context = await browser.newContext({ ...devices['Pixel 7'], permissions: ['microphone'] });
      const page = await context.newPage();
      const errors = [];
      page.on('pageerror', (e) => errors.push(e.message));
      page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));

      await page.goto(sttUrl);
      await page.uncheck('#auto');
      await page.waitForSelector('#miclabel:not([hidden])', { timeout: 5000 });
      // Hier met de spatiebalk in plaats van de knop: starten en stoppen.
      await page.keyboard.press('Space');
      await page.waitForSelector('#mic.listening', { timeout: 5000 });
      await page.waitForTimeout(800);
      await page.keyboard.press('Space'); // klaar met praten
      await page.waitForSelector('.msg.assistant', { timeout: 5000 });
      const texts = await page.$$eval('.msg', (els) => els.map((e) => e.textContent));
      if (texts[0] !== 'Jag bor i Utrecht' || texts[1] !== 'Hej! Vad roligt att höra.') {
        errors.push('Onverwachte gesprekstekst: ' + JSON.stringify(texts));
      }
      if ((await page.$$eval('#micsel option', (o) => o.length)) < 1) errors.push('Geen microfoonkeuze');

      if (errors.length) {
        failed = true;
        console.error('✗ herkenning op de server:\n  ' + errors.join('\n  '));
      } else {
        console.log('✓ herkenning op de server: opnemen met de spatiebalk, versturen, gespreksrondje werkt');
      }
      await context.close();
    }
  } finally {
    await browser.close();
    server.close();
    sttServer.close();
  }
  if (failed) process.exit(1);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
