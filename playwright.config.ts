import { env } from 'node:process';
import { defineConfig } from '@playwright/test';

const executablePath = env.CHROMIUM_PATH;

export default defineConfig({
  testDir: 'e2e',
  // One Home Assistant for all tests, so they run one after the other.
  workers: 1,
  fullyParallel: false,
  forbidOnly: Boolean(env.CI),
  timeout: 60_000,
  expect: { timeout: 15_000 },
  reporter: env.CI ? [['list'], ['html', { open: 'never' }]] : 'list',
  use: {
    baseURL: `http://127.0.0.1:${env.E2E_PORT ?? 18123}`,
    locale: 'en-GB',
    timezoneId: 'Europe/Berlin',
    viewport: { width: 390, height: 844 },
    actionTimeout: 10_000,
    trace: 'retain-on-failure',
    ...(executablePath ? { launchOptions: { executablePath, args: ['--disable-gpu'] } } : {}),
  },
  projects: [
    { name: 'setup', testMatch: 'setup.ts', timeout: 300_000 },
    { name: 'e2e', testMatch: '*.spec.ts', dependencies: ['setup'] },
  ],
});
