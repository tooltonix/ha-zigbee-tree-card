import { env } from 'node:process';
import { defineConfig } from '@playwright/test';

const executablePath = env.CHROMIUM_PATH;
const url = 'http://127.0.0.1:4181';

/** Accessibility checks on the demo page. No Home Assistant needed: run `npm run build:demo` first. */
export default defineConfig({
  testDir: 'a11y',
  workers: env.CI ? 4 : 2,
  fullyParallel: true,
  forbidOnly: Boolean(env.CI),
  timeout: 30_000,
  reporter: 'list',
  snapshotPathTemplate: '{testDir}/trees/{arg}{ext}',
  use: {
    baseURL: url,
    locale: 'en-GB',
    timezoneId: 'UTC',
    viewport: { width: 390, height: 844 },
    actionTimeout: 5_000,
    ...(executablePath ? { launchOptions: { executablePath, args: ['--disable-gpu'] } } : {}),
  },
  webServer: {
    command:
      'npx vite preview --config vite.demo.config.ts --host 127.0.0.1 --port 4181 --strictPort',
    url,
    reuseExistingServer: !env.CI,
  },
});
