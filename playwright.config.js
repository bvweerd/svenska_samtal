// UI tests in a real browser (ui-test/): npm run test:ui. Each worker starts its own server with a fake API.
const { defineConfig } = require('@playwright/test');

const launchOptions = { args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream'] };

module.exports = defineConfig({
  testDir: 'ui-test',
  fullyParallel: true,
  workers: 4,
  forbidOnly: !!process.env.CI,
  reporter: 'list',
  outputDir: 'node_modules/.ui-results',
  use: { launchOptions },
  projects: [
    { name: 'phone', use: { viewport: { width: 375, height: 812 }, isMobile: true, hasTouch: true } },
    { name: 'phone dark', use: { viewport: { width: 375, height: 812 }, isMobile: true, hasTouch: true, colorScheme: 'dark' } },
    { name: 'desktop', use: { viewport: { width: 1440, height: 900 } } },
  ],
});
