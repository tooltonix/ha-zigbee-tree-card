import AxeBuilder from '@axe-core/playwright';
import { expect, type Locator, type Page, test } from '@playwright/test';
import { HomeAssistant, open } from './home-assistant';

const FIELDS = {
  en: [
    'Title',
    'Map sensor',
    'Show Scan button',
    'Scan button',
    'Zigbee2MQTT base topic',
    'Stale after (hours)',
    'Low battery up to (%)',
    'Good link from',
    'Weak link from',
    'Language',
  ],
  de: [
    'Titel',
    'Sensor mit der Netzwerkkarte',
    '„Scannen“ anzeigen',
    'Taster für den Scan',
    'Zigbee2MQTT-Basis-Topic',
    'Veraltet nach (Stunden)',
    'Batterie schwach bis (%)',
    'Gute Verbindung ab',
    'Schwache Verbindung ab',
    'Sprache',
  ],
};
const ERROR = { en: 'must be lower than', de: 'muss kleiner als' };

let ha: HomeAssistant;
test.beforeAll(({ baseURL }) => {
  ha = new HomeAssistant(baseURL as string);
});

const save = (cards: unknown[]) =>
  ha.command({
    type: 'lovelace/config/save',
    url_path: 'mesh-editor',
    config: { views: [{ title: 'Mesh', type: 'masonry', cards }] },
  });

/** The form of the card in the editor of Home Assistant. */
async function openEditor(page: Page, language: string): Promise<Locator> {
  await open(page, 'admin', '/mesh-editor?edit=1', language);
  // Before the script of the card has arrived, Home Assistant opens the dialog without a form.
  await expect(page.locator('zigbee-tree-card header h2').first()).toBeVisible();
  await page.locator('hui-card-options').getByRole('button').first().click();
  const form = page.locator('hui-dialog-edit-card ha-form').first();
  await expect(form.getByRole('spinbutton').last()).toBeVisible();
  return form;
}

test.beforeEach(() => save([{ type: 'custom:zigbee-tree-card' }]));
// Other tests add the first card themselves.
test.afterAll(() => save([]));

for (const language of ['en', 'de'] as const) {
  test(`A11Y-5 A11Y-20 A11Y-22: the visual editor is accessible (${language})`, async ({
    page,
  }) => {
    const form = await openEditor(page, language);
    const fields = form.locator('input:visible, button:visible, [role="button"]:visible');
    await expect(fields).toHaveCount(FIELDS[language].length);
    for (const name of FIELDS[language]) {
      // The label is visible and part of the name.
      const field = form
        .getByRole('textbox', { name })
        .or(form.getByRole('spinbutton', { name }))
        .or(form.getByRole('switch', { name }))
        .or(form.getByRole('button', { name }));
      await expect(field.first(), name).toBeVisible();
      await expect(form.getByText(name, { exact: true }).first(), name).toBeVisible();
    }
    // Light only. In the dark theme, the labels in the fields of Home Assistant have 4.34:1, which a
    // card cannot change: docs/accessibility.md, known gaps.
    for (const width of [390, 1280]) {
      await page.setViewportSize({ width, height: 844 });
      const { violations } = await new AxeBuilder({ page })
        .include({
          fromShadowDom: [
            'home-assistant',
            'hui-dialog-edit-card',
            'hui-card-element-editor',
            'hui-form-editor',
            'ha-form',
          ],
        })
        .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
        .analyze();
      expect(violations.map(({ id, nodes }) => [id, nodes[0]?.html, nodes[0]?.any])).toEqual([]);
    }
  });

  test(`A11Y-1 I18N-1: a wrong value is explained while typing (${language})`, async ({ page }) => {
    const form = await openEditor(page, language);
    const [good = '', weak = ''] = FIELDS[language].slice(7);
    await form.getByRole('spinbutton', { name: good }).focus();
    await page.keyboard.type('50');
    await page.keyboard.press('Tab');
    await expect(form.getByRole('spinbutton', { name: weak })).toBeFocused();
    await page.keyboard.type('80');
    const dialog = page.locator('hui-dialog-edit-card');
    await expect(dialog).toContainText(ERROR[language]);
    await expect(form.getByRole('spinbutton', { name: weak })).toBeFocused();
    await page.keyboard.press('Backspace');
    await expect(dialog).not.toContainText(ERROR[language]);
  });
}
