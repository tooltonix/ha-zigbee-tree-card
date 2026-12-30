import AxeBuilder from '@axe-core/playwright';
import { expect, type Locator, type Page, test } from '@playwright/test';
import { HomeAssistant, open, type Role } from './home-assistant';

const SENSOR = 'sensor.zigbee_network_map';
const BUTTON = 'input_button.zigbee_map_scan';

let ha: HomeAssistant;
test.beforeAll(({ baseURL }) => {
  ha = new HomeAssistant(baseURL as string);
});
test.beforeEach(() => ha.standIn('normal'));

/** Playwright looks inside shadow roots, so plain selectors work. */
async function openCard(page: Page, role: Role, language = 'en'): Promise<Locator> {
  await open(page, role, '/mesh-map', language);
  const card = page.locator('zigbee-tree-card');
  await expect(card.locator('header h2')).toBeVisible();
  return card;
}
const device = (card: Locator, name: string): Locator =>
  card
    .locator('li')
    .filter({ has: card.page().getByTitle(name, { exact: true }) })
    .last();
const scan = (card: Locator): Locator => card.getByRole('button', { name: /^Scan/ });

/** Axe needs the hosts of all shadow roots around the card. */
const shadowPath = (card: Locator): Promise<[string, string, ...string[]]> =>
  card.evaluate((element) => {
    const path: string[] = [];
    for (let host: Element | undefined = element; host; ) {
      path.unshift(host.localName);
      const root = host.getRootNode();
      host = root instanceof ShadowRoot ? root.host : undefined;
    }
    return path as [string, string, ...string[]];
  });

async function scanNow(): Promise<void> {
  const before = (await ha.state(SENSOR)).state;
  await ha.callService('input_button', 'press', { entity_id: BUTTON });
  await expect.poll(async () => (await ha.state(SENSOR)).state).not.toBe(before);
}

test('MAP-6 MAP-2 TREE-1 TREE-4: first scan leads from an empty card to the tree', async ({
  page,
}) => {
  const card = await openCard(page, 'admin');
  await expect(card).toContainText('No map yet.');
  await scan(card).click();
  await expect(card.getByRole('button', { name: 'Scanning' })).toBeVisible();
  await expect(card.locator('li')).toHaveCount(36);
  // Coordinator → plug → sensor
  await expect(
    device(card, 'Coordinator')
      .locator('li')
      .filter({ has: page.getByTitle('Kitchen counter plug') })
      .locator('li')
      .filter({ has: page.getByTitle('Kitchen climate sensor') }),
  ).toBeVisible();
  await expect(card.locator('section')).toContainText('No route reported');
  await expect(card.locator('section li')).toHaveCount(2);
  // MAP-10: the stand-in sends one page of this router's table twice.
  await expect(card.locator('section')).toContainText('Studio desk plug answered only in part.');
  await expect(scan(card)).toHaveAccessibleName('Scan');
});

test('ROW-1 ROW-2 ROW-3: rows show values of real entities', async ({ page }) => {
  await scanNow();
  const card = await openCard(page, 'admin');
  const plug = device(card, 'Living room plug').locator('.row').first();
  // The live sensor wins over the map.
  await expect(plug.locator('.lqi')).toHaveText('201');
  await expect(plug.locator('.battery')).toHaveCount(0);
  await expect(plug.locator('.seen')).toContainText(/now|minute|second|min\.|sec\./);
  const sensor = device(card, 'Kitchen climate sensor');
  await expect(sensor.locator('.battery')).toContainText('83%');
});

test('SRC-2: a user without administrator rights sees the tree and can scan', async ({ page }) => {
  await scanNow();
  const card = await openCard(page, 'user');
  await expect(card.locator('li')).toHaveCount(36);
  const before = (await ha.state(SENSOR)).state;
  await scan(card).click();
  await expect.poll(async () => (await ha.state(SENSOR)).state).not.toBe(before);
  await expect(card.getByRole('button', { name: 'Scanning' })).toHaveCount(0);
  await expect(card.locator('.warn')).toHaveCount(0);
});

test('SRC-2: a read-only user sees the tree and learns why scanning fails', async ({ page }) => {
  await scanNow();
  const card = await openCard(page, 'viewer');
  await expect(card.locator('li')).toHaveCount(36);
  await scan(card).click();
  await expect(card.getByRole('status')).toContainText('You may not have permission.');
});

test('MAP-3: no answer leads to a message and keeps the old tree', async ({ page }) => {
  await scanNow();
  await page.clock.install();
  const card = await openCard(page, 'admin');
  await expect(card.locator('li')).toHaveCount(36);
  await ha.standIn('silent');
  await scan(card).click();
  await expect(card.getByRole('button', { name: 'Scanning' })).toBeVisible();
  await page.clock.fastForward(181_000);
  await expect(card.getByRole('status').filter({ hasText: 'No new map arrived.' })).toBeVisible();
  await expect(card.locator('li')).toHaveCount(36);
});

test('MAP-5 TREE-4: a router that does not answer is marked', async ({ page }) => {
  await ha.standIn('failed');
  await scanNow();
  const card = await openCard(page, 'admin');
  await expect(card).toContainText('1 router did not answer');
  await expect(device(card, 'Kitchen counter plug').locator('.failed').first()).toHaveText(
    /No answer/,
  );
  await expect(card.locator('section')).toContainText('Kitchen climate sensor');
});

test('INS-6 INS-5: one entry names a dead router as the likely cause', async ({ page }) => {
  await scanNow();
  await ha.standIn('offline');
  const card = await openCard(page, 'admin');
  await card.getByRole('button', { name: 'Problems' }).click();
  const entry = card.getByRole('button', { name: '1 unavailable' });
  await entry.click();
  await expect(card.locator('.affected')).toContainText('Kitchen counter plug');
  await expect(card.locator('.affected')).toContainText('the cause for 2 devices behind it');
  await card.getByRole('button', { name: 'Close' }).click();
  // DET-3: the last battery level comes from the history.
  await device(card, 'Kitchen climate sensor').locator('button.main').click();
  const details = card.getByRole('dialog', { name: 'Kitchen climate sensor' });
  await expect(details).toContainText('last 83%');
});

test('FIND-1 FIND-3 FIND-4: search and filters narrow the tree', async ({ page }) => {
  await scanNow();
  const card = await openCard(page, 'user');
  await expect(card.locator('li')).toHaveCount(36);
  const toggle = card.getByRole('button', { name: 'Search and filter' });
  const panel = card.getByRole('dialog', { name: 'Search and filter' });
  await toggle.click();
  await panel.getByRole('searchbox').fill('invented kitchen');
  await page.keyboard.press('Enter');
  await expect(panel).toBeHidden();
  // Enter leads to the match but does not open its details.
  await expect(card.getByRole('dialog')).toHaveCount(0);
  await expect(card.locator('.count')).toHaveText(/^1 \/ \d+$/);
  await card.getByRole('button', { name: 'Next match' }).click();
  await expect(card.locator('.count')).toHaveText(/^2 \/ \d+$/);
  // The bar at the bottom must not cover the match.
  await expect
    .poll(async () => {
      const row = await card.locator('.row.selected').boundingBox();
      const bar = await card.locator('.selection').boundingBox();
      return row && bar ? row.y >= 0 && row.y + row.height <= bar.y : false;
    })
    .toBe(true);
  // Esc closes only the panel, even from the search field.
  await toggle.click();
  await panel.getByRole('searchbox').focus();
  await page.keyboard.press('Escape');
  await expect(panel).toBeHidden();
  await expect(toggle).toBeFocused();
  await expect(card.locator('.row.match')).not.toHaveCount(0);
  await page.keyboard.press('Escape');
  await expect(card.locator('.row.match')).toHaveCount(0);

  await toggle.click();
  await panel.getByLabel('Device types').selectOption({ label: 'Climate sensors (24)' });
  await expect(panel.getByRole('status')).toHaveText('24 of 35 devices');
  await expect(panel.getByRole('button', { name: '0 routers' })).toBeDisabled();
  await panel.getByRole('button', { name: 'Clear' }).click();
  await panel.getByRole('button', { name: '11 routers' }).click();
  // A tap next to the panel.
  await page.mouse.click(10, 400);
  await expect(panel).toBeHidden();
  await expect(card.locator('.selection')).toContainText('11 of 35 devices');
  await expect(card.getByTitle('Kitchen climate sensor')).toHaveCount(0);
  await card.getByRole('button', { name: 'Clear' }).click();
  await expect(card.locator('.row')).toHaveCount(36);
});

test('ROW-5 DET-1: the details of a device lead to more-info', async ({ page }) => {
  await scanNow();
  const card = await openCard(page, 'admin');
  await device(card, 'Kitchen climate sensor').locator('button.main').click();
  const details = card.getByRole('dialog', { name: 'Kitchen climate sensor' });
  await expect(details).toContainText('Kitchen counter plug');
  await expect(details).toContainText('Invented');
  await expect(details).toContainText('20.5 °C');
  await expect(details.getByRole('button', { name: 'Device page' })).toBeVisible();
  await details.getByRole('button', { name: 'More info' }).click();
  await expect(details).toBeHidden();
  const dialog = page.locator('ha-more-info-dialog');
  await expect(dialog).toContainText('Kitchen climate sensor');
  await expect(dialog).toContainText('20.5');
});

test('LAY-1: the card can be added and configured in the visual editor', async ({ page }) => {
  await scanNow();
  await open(page, 'admin', '/mesh-editor?edit=1');
  await page.getByRole('button', { name: 'Add card' }).first().click();
  await page.getByText('By card', { exact: true }).click();
  await page.getByRole('textbox').first().fill('Zigbee');
  // From 2026.12 a button covers the text. A forced click hits whatever is on top.
  await page.getByText('Zigbee Tree Card', { exact: true }).first().click({ force: true });

  const dialog = page.locator('hui-dialog-edit-card');
  const preview = dialog.locator('zigbee-tree-card');
  await expect(preview.locator('li')).toHaveCount(36);
  await dialog.getByRole('textbox', { name: 'Title' }).fill('My mesh');
  await expect(preview.locator('header h2')).toHaveText('My mesh');

  await dialog.getByRole('button', { name: 'Link quality thresholds' }).click();
  await dialog.getByRole('spinbutton', { name: 'Good from' }).fill('50');
  await dialog.getByRole('spinbutton', { name: 'Weak from' }).fill('80');
  await expect(dialog).toContainText('must be lower than');
  await dialog.getByRole('spinbutton', { name: 'Weak from' }).fill('40');
  await expect(preview.locator('li')).toHaveCount(36);

  await dialog.getByRole('button', { name: 'Save' }).click();
  await expect(dialog.getByRole('dialog')).toBeHidden();
  const config = await ha.command<{ views: { cards: unknown[] }[] }>({
    type: 'lovelace/config',
    url_path: 'mesh-editor',
  });
  expect(config.views[0]?.cards).toEqual([
    { type: 'custom:zigbee-tree-card', title: 'My mesh', thresholds: { good: 50, weak: 40 } },
  ]);
});

test('SRC-1 SAFE-1: an administrator without the map package can scan', async ({ page }) => {
  // As if the package was not installed: the card finds neither its sensor nor its button.
  const rename = (from: string, to: string) =>
    ha.command({ type: 'config/entity_registry/update', entity_id: from, new_entity_id: to });
  await rename(SENSOR, 'sensor.other_map');
  await rename(BUTTON, 'input_button.other_scan');
  try {
    const card = await openCard(page, 'admin');
    await expect(card).toContainText('No map yet.');
    await scan(card).click();
    await expect(card.locator('li')).toHaveCount(36);
    await page.reload();
    await expect(card.locator('li')).toHaveCount(36);
  } finally {
    await rename('sensor.other_map', SENSOR);
    await rename('input_button.other_scan', BUTTON);
  }
});

test('I18N-1: works in German', async ({ page }) => {
  await scanNow();
  const card = await openCard(page, 'admin', 'de');
  await expect(card.getByRole('button', { name: 'Scannen' })).toBeVisible();
  await expect(card).toContainText('Keine Route gemeldet');
  await expect(device(card, 'Kitchen climate sensor').locator('.battery')).toContainText('83');
});

test('A11Y-1: a branch can be collapsed with the keyboard', async ({ page }) => {
  await scanNow();
  const card = await openCard(page, 'admin');
  const toggle = card.getByRole('button', { name: 'Collapse Kitchen counter plug' });
  await toggle.focus();
  await page.keyboard.press('Enter');
  const expand = card.getByRole('button', { name: 'Expand Kitchen counter plug' });
  await expect(expand).toBeFocused();
  await expect(expand).toHaveAttribute('aria-expanded', 'false');
  await expect(card.getByTitle('Kitchen climate sensor')).toHaveCount(0);
});

for (const scheme of ['light', 'dark'] as const) {
  test(`A11Y-2: axe finds no WCAG 2.2 AA violations in the ${scheme} theme`, async ({ page }) => {
    await ha.standIn('failed');
    await scanNow();
    await page.emulateMedia({ colorScheme: scheme });
    const card = await openCard(page, 'admin');
    await expect(card.locator('li')).toHaveCount(36);
    const check = async () => {
      const { violations } = await new AxeBuilder({ page })
        .include({ fromShadowDom: await shadowPath(card) })
        .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
        .analyze();
      expect(
        violations.map(({ id, nodes }) => [id, nodes.length, nodes[0]?.html, nodes[0]?.any]),
      ).toEqual([]);
    };
    // Colours are only right once the panel has stopped moving.
    const still = (name: string) =>
      card
        .locator(`dialog.${name}`)
        .evaluate((panel) =>
          Promise.allSettled(
            panel.getAnimations({ subtree: true }).map(({ finished }) => finished),
          ),
        );
    await check();
    await card.getByRole('button', { name: 'Search and filter' }).click();
    await card.getByRole('button', { name: 'End devices' }).click();
    await still('filters');
    await check();
    await card.getByRole('button', { name: 'Close' }).click();
    await check();
    await card.getByRole('button', { name: 'Problems' }).click();
    await card.locator('.problem').first().click();
    await still('problems');
    await check();
    await card.getByRole('button', { name: 'Close' }).click();
    // The problem leaves only a few rows.
    await card.locator('button.main').nth(1).click();
    await expect(card.locator('dialog.details')).toBeVisible();
    await still('problems');
    await check();
  });
}

test('MAP-7: the map survives a restart', async ({ page }) => {
  test.setTimeout(240_000);
  await scanNow();
  const before = (await ha.state(SENSOR)).state;
  await ha.restart();
  await ha.standIn('silent');
  expect((await ha.state(SENSOR)).state).toBe(before);
  const card = await openCard(page, 'user');
  await expect(card.locator('li')).toHaveCount(36);
});
