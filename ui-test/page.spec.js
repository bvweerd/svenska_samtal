// The page in Chromium, with the real server and a fake Claude and speech service: no key, no costs.
// Real speech recognition and voices do not exist in a headless browser: recognition in the browser is
// replaced by a class that hears fixed sentences; recording for the server uses Chromium's fake microphone.
const { test: base, expect } = require('@playwright/test');
const { AxeBuilder } = require('@axe-core/playwright');
const { createServer } = require('../server.js');

const ok = (body) => ({ ok: true, status: 200, json: async () => body });
const answer = (text) => ok({ content: [{ type: 'text', text }] });

const test = base.extend({
  /** What the fake Claude does; a test can replace `api.chat`. */
  api: async ({}, use) => use({ chat: async () => answer('Hej! Vad roligt att höra.'), sent: [] }),
  sttUrl: ['', { option: true }],
  allowedErrors: [[], { option: true }],
  app: async ({ page, api, sttUrl, allowedErrors }, use) => {
    const server = createServer({
      apiKey: 'test', openaiKey: '', sttUrl,
      fetchImpl: async (url, opts) => {
        if (url === sttUrl) return ok({ text: opts.body.length ? 'Jag bor i Utrecht' : '' });
        api.sent.push(JSON.parse(opts.body).messages.map((m) => m.content));
        return api.chat();
      },
    });
    await new Promise((r) => server.listen(0, '127.0.0.1', r));
    if (!sttUrl) {
      await page.addInitScript(() => {
        const heard = ['Hej, jag heter Anna', 'Jag bor i Utrecht', 'Jag gillar kaffe'];
        // One sentence per turn. `window.endsItself` = the browser stops at every short pause, as Chrome on Android
        // does; what the user says after that pause is in `window.saidLater`.
        window.SpeechRecognition = class {
          start() {
            const text = this.stoppedItself ? window.saidLater?.shift() : heard.shift();
            setTimeout(() => {
              if (text) {
                const result = [{ transcript: text }];
                result.isFinal = true;
                this.onresult({ resultIndex: 0, results: [result] });
              }
              if (window.endsItself && !this.stopped) { this.stoppedItself = true; setTimeout(() => this.stopped || this.onend(), 100); }
            }, 50);
          }
          stop() { if (this.stopped) return; this.stopped = true; setTimeout(() => this.onend(), 10); }
          abort() { this.stop(); }
        };
        if (!localStorage.getItem('pause')) localStorage.setItem('pause', '1.5');
      });
    }
    // No voices: the answer is not read aloud, so the page is ready for the next sentence at once.
    await page.addInitScript(() => { delete window.speechSynthesis; delete Window.prototype.speechSynthesis; });
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
    await page.goto(`http://127.0.0.1:${server.address().port}/`);
    await page.getByRole('checkbox', { name: 'Lyssna automatiskt efter svaret' }).uncheck();
    await use(page);
    expect(errors.filter((e) => !allowedErrors.some((a) => e.includes(a)))).toEqual([]);
    server.closeAllConnections();
    await new Promise((r) => server.close(r));
  },
});

const mic = (page) => page.getByRole('button', { name: 'Prata' });

async function checkPage(page) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
  const { violations } = await new AxeBuilder({ page }).analyze();
  expect(violations.filter((v) => ['serious', 'critical'].includes(v.impact)).map((v) => `${v.id}: ${v.nodes[0].html}`)).toEqual([]);
}

test('a conversation: speak, get an answer, speak again', async ({ app, api }) => {
  await expect(app.getByText('Prata svenska, så svarar Claude')).toBeVisible();
  await checkPage(app);
  await mic(app).click();
  await expect(app.getByRole('log')).toContainText('Hej, jag heter Anna');
  await expect(app.getByRole('log')).toContainText('Hej! Vad roligt att höra.');
  await expect(app.getByText('Prata svenska, så svarar Claude')).toBeHidden();
  await mic(app).click();
  await expect(app.getByRole('log')).toContainText('Jag bor i Utrecht');
  await expect.poll(() => api.sent.length).toBe(2);
  expect(api.sent[1]).toEqual(['Hej, jag heter Anna', 'Hej! Vad roligt att höra.', 'Jag bor i Utrecht']);
  await checkPage(app);
});

test('a new conversation asks first, and starts empty', async ({ app, api }) => {
  await mic(app).click();
  await expect(app.getByRole('log')).toContainText('Vad roligt');
  app.once('dialog', (d) => d.dismiss());
  await app.getByRole('button', { name: 'Nytt samtal' }).click();
  await expect(app.getByRole('log')).toContainText('Vad roligt');
  app.once('dialog', (d) => d.accept());
  await app.getByRole('button', { name: 'Nytt samtal' }).click();
  await expect(app.getByRole('log')).not.toContainText('Vad roligt');
  await expect(app.getByText('Prata svenska, så svarar Claude')).toBeVisible();
  await mic(app).click();
  await expect.poll(() => api.sent.length).toBe(2);
  expect(api.sent[1]).toEqual(['Jag bor i Utrecht']);
});

test('the conversation is still there after a reload, and goes on', async ({ app, api }) => {
  await mic(app).click();
  await expect(app.getByRole('log')).toContainText('Vad roligt');
  await app.reload();
  await app.getByRole('checkbox', { name: 'Lyssna automatiskt efter svaret' }).uncheck();
  await expect(app.getByRole('log')).toContainText('Hej, jag heter Anna');
  await expect(app.getByRole('log')).toContainText('Vad roligt');
  await mic(app).click();
  await expect.poll(() => api.sent.length).toBe(2);
  expect(api.sent[1].length).toBe(3);
  app.once('dialog', (d) => d.accept());
  await app.getByRole('button', { name: 'Nytt samtal' }).click();
  await app.reload();
  await expect(app.getByText('Prata svenska, så svarar Claude')).toBeVisible();
});

test('damaged stored data does not stop the page', async ({ app }) => {
  await app.evaluate(() => localStorage.setItem('talk', '{"x":1'));
  await app.reload();
  await expect(app.getByText('Prata svenska, så svarar Claude')).toBeVisible();
  await app.evaluate(() => localStorage.setItem('talk', '[{"role":"system","content":"x"}]'));
  await app.reload();
  await expect(app.getByText('Prata svenska, så svarar Claude')).toBeVisible();
});

test('thinking in the middle of a sentence does not send half of it', async ({ app, api }) => {
  await app.evaluate(() => { window.endsItself = true; window.saidLater = ['', 'och jag bor här']; });
  await mic(app).click();
  await expect.poll(() => api.sent.length).toBe(1);
  expect(api.sent[0]).toEqual(['Hej, jag heter Anna och jag bor här']);
});

test('with "Jag trycker när jag är klar" only the button ends the turn', async ({ app, api }) => {
  await app.getByRole('combobox', { name: 'Tänkepaus' }).selectOption('0');
  await mic(app).click();
  await expect(app.getByRole('log')).toContainText('Hej, jag heter Anna');
  await app.waitForTimeout(3500);
  expect(api.sent.length).toBe(0);
  await app.getByRole('button', { name: 'Sluta prata' }).click({ force: true }); // the button moves: it pulses
  await expect.poll(() => api.sent.length).toBe(1);
  await app.reload();
  await expect(app.getByRole('combobox', { name: 'Tänkepaus' })).toHaveValue('0');
});

test('an answer that comes after "Nytt samtal" does not end up in the new conversation', async ({ app, api }) => {
  let release;
  api.chat = () => new Promise((r) => { release = () => r(answer('För sent')); });
  await mic(app).click();
  await expect(app.getByRole('status')).toHaveText('Tänker…');
  await expect.poll(() => !!release).toBe(true);
  app.once('dialog', (d) => d.accept());
  await app.getByRole('button', { name: 'Nytt samtal' }).click();
  const response = app.waitForResponse('**/api/chat');
  release();
  await (await response).finished();
  api.chat = async () => answer('Nytt svar');
  await mic(app).click();
  await expect(app.getByRole('log')).toContainText('Nytt svar');
  await expect(app.getByRole('log')).not.toContainText('För sent');
  expect(api.sent[1]).toEqual(['Jag bor i Utrecht']);
});

test.describe('when Claude does not answer', () => {
  test.use({ allowedErrors: ['502'] });
  test('the sentence is kept and can be sent again', async ({ app, api }) => {
    const { chat } = api;
    api.chat = async () => ({ ok: false, status: 529, json: async () => ({ error: { message: 'Overloaded' } }) });
    await mic(app).click();
    await expect(app.getByRole('status')).toContainText('Något gick fel');
    await checkPage(app);
    api.chat = chat;
    await app.getByRole('button', { name: 'Försök igen' }).click();
    await expect(app.getByRole('log')).toContainText('Vad roligt');
    await expect(app.getByRole('button', { name: 'Försök igen' })).toBeHidden();
    expect(api.sent[1]).toEqual(['Hej, jag heter Anna']);
  });
});

test('settings: with the keyboard, and kept after a reload', async ({ app }) => {
  const auto = app.getByRole('checkbox', { name: 'Lyssna automatiskt efter svaret' });
  await app.getByRole('button', { name: 'Nytt samtal' }).focus();
  while (!(await auto.evaluate((el) => el === document.activeElement))) await app.keyboard.press('Tab');
  await app.keyboard.press('Space');
  await expect(auto).toBeChecked();
  await expect(app.getByRole('status')).toContainText('Tryck på mikrofonen'); // Space did not start the microphone
  await app.getByRole('slider', { name: /Tempo/ }).fill('0.8');
  await app.reload();
  await expect(app.getByRole('slider', { name: /Tempo/ })).toHaveValue('0.8');
});

test.describe('recognition on the server', () => {
  test.use({ sttUrl: 'http://stt.test/transcribe', permissions: ['microphone'] });
  test('record with the space bar, send, get an answer', async ({ app }) => {
    await expect(app.getByRole('combobox', { name: 'Mikrofon' })).toBeVisible();
    await app.keyboard.press('Space');
    const stop = app.getByRole('button', { name: 'Sluta prata' });
    await expect(stop).toBeVisible();
    // The button gets a ring as soon as the page hears the fake microphone.
    await stop.evaluate((el) => new Promise((resolve) => {
      const look = () => (Number(/(\d+)px$/.exec(el.style.boxShadow)?.[1] ?? 0) > 3 ? resolve() : requestAnimationFrame(look));
      look();
    }));
    await app.keyboard.press('Space');
    await expect(app.getByRole('log')).toContainText('Jag bor i Utrecht');
    await expect(app.getByRole('log')).toContainText('Vad roligt');
  });
});
