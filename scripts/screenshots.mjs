/** Writes the README screenshots from the built demo: run `npm run build:demo` first. */
import { chromium } from 'playwright';
import { preview } from 'vite';

const OUT = 'docs/images';
const executablePath = process.env.CHROMIUM_PATH;

const server = await preview({ configFile: 'vite.demo.config.ts', preview: { port: 4179 } });
const browser = await chromium.launch({
  ...(executablePath ? { executablePath } : {}),
  // Without a GPU, headless Chromium can spin forever while drawing.
  args: ['--disable-gpu'],
});

try {
  for (const theme of ['light', 'dark']) {
    const page = await browser.newPage({
      // As wide as the demo page: 560 px and 8 px of padding on each side.
      viewport: { width: 576, height: 844 },
      deviceScaleFactor: 2,
      locale: 'en-GB',
      timezoneId: 'UTC',
    });
    // A fixed time keeps the pictures the same from run to run.
    await page.clock.setFixedTime(new Date('2026-01-15T14:00:00Z'));
    await page.goto(`${server.resolvedUrls.local[0]}?bar=0&theme=${theme}`);
    const card = page.locator('zigbee-tree-card');
    // Battery values show that the entity registry has arrived.
    await card.locator('.battery').first().waitFor();
    await card.screenshot({ path: `${OUT}/list-${theme}.png` });
    await page.close();
  }
} finally {
  await browser.close();
  await server.close();
}
