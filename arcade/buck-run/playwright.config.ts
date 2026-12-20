import { defineConfig, devices } from '@playwright/test';

const PORT = Number(process.env.BUCK_RUN_TEST_PORT ?? 4173);
const baseURL = process.env.BUCK_RUN_TEST_URL ?? `http://127.0.0.1:${PORT}/arcade/buck-run/`;
const chromiumLaunch = { args: ['--autoplay-policy=no-user-gesture-required'] };

export default defineConfig({
  testDir: './tests/e2e',
  fullyParallel: false,
  workers: 1,
  timeout: 60_000,
  retries: 0,
  reporter: [['list']],
  use: {
    baseURL,
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  projects: [
    { name: 'chromium-desktop', use: { ...devices['Desktop Chrome'], viewport: { width: 1365, height: 820 }, launchOptions: chromiumLaunch } },
    { name: 'chromium-mobile', use: { ...devices['Pixel 7'], browserName: 'chromium', launchOptions: chromiumLaunch } },
    { name: 'firefox-desktop', use: { ...devices['Desktop Firefox'], viewport: { width: 1365, height: 820 } } },
    { name: 'webkit-desktop', use: { ...devices['Desktop Safari'], viewport: { width: 1365, height: 820 } } },
    { name: 'webkit-mobile', use: { ...devices['iPhone 13'], browserName: 'webkit' } },
  ],
  webServer: process.env.BUCK_RUN_TEST_URL
    ? undefined
    : {
        command: `node node_modules/vite/bin/vite.js preview --host 127.0.0.1 --port ${PORT} --strictPort`,
        url: `http://127.0.0.1:${PORT}/arcade/buck-run/`,
        reuseExistingServer: true,
        timeout: 60_000,
      },
});
