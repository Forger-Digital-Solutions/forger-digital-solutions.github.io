import { defineConfig, devices } from '@playwright/test';

const PORT = Number(process.env.BUCK_RUN_TEST_PORT ?? 4173);
const baseURL = process.env.BUCK_RUN_TEST_URL ?? `http://127.0.0.1:${PORT}/arcade/buck-run/`;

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
    launchOptions: {
      args: ['--autoplay-policy=no-user-gesture-required'],
    },
  },
  projects: [
    { name: 'chromium-desktop', use: { ...devices['Desktop Chrome'], viewport: { width: 1365, height: 820 } } },
    { name: 'chromium-mobile', use: { ...devices['Pixel 7'], browserName: 'chromium' } },
  ],
  webServer: process.env.BUCK_RUN_TEST_URL
    ? undefined
    : {
        command: 'npm run preview',
        url: `http://127.0.0.1:${PORT}/arcade/buck-run/`,
        reuseExistingServer: true,
        timeout: 60_000,
      },
});
