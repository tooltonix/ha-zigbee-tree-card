import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { change, type Language, setTheme, still, type Theme } from './card';
import { enter, STATE_NAMES } from './states';

const SIZES = { phone: { width: 390, height: 844 }, desktop: { width: 1280, height: 800 } };

// Every state in both themes, sizes and languages.
for (const name of STATE_NAMES) {
  test(`A11Y-2 A11Y-5 A11Y-10 USE-2: axe finds nothing in "${name}"`, async ({ page }) => {
    const card = await enter(page, name);
    const found: unknown[] = [];
    const check = async (language: string, theme: string, size: string) => {
      const { violations } = await new AxeBuilder({ page })
        .include('zigbee-tree-card')
        .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
        // Without frames there is no need for the extra page that axe opens otherwise.
        .setLegacyMode()
        .analyze();
      for (const { id, nodes } of violations) {
        found.push([language, theme, size, id, nodes.length, nodes[0]?.html, nodes[0]?.any]);
      }
    };
    for (const language of ['en', 'de'] satisfies Language[]) {
      await change(
        card,
        (element, language) => {
          document.documentElement.lang = language;
          element.hass = { ...element.hass, locale: { language } };
        },
        language,
      );
      for (const theme of ['light', 'dark'] satisfies Theme[]) {
        await setTheme(page, theme);
        for (const [size, viewport] of Object.entries(SIZES)) {
          await page.setViewportSize(viewport);
          await still(page);
          await check(language, theme, size);
        }
      }
    }
    // A theme with its own colours, once per state.
    await setTheme(page, 'custom');
    await check('de', 'custom', 'desktop');
    expect(found).toEqual([]);
  });
}
