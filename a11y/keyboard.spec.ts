/** Everything by keyboard: order, visibility and return of the focus. */
import { expect, type Locator, type Page, test } from '@playwright/test';
import { change, getMap, setMap } from './card';
import { focused, type Stop } from './measure';
import { enter, type StateName, TEXT } from './states';

const SMALL = { width: 320, height: 256 };

/** Presses Tab from before the card until the focus leaves it again. */
async function tabThrough(page: Page, key: 'Tab' | 'Shift+Tab' = 'Tab'): Promise<Stop[]> {
  await page.evaluate((forward) => {
    for (const place of ['prepend', 'append'] as const) {
      const button = document.createElement('button');
      button.textContent = place;
      document.body[place](button);
    }
    const buttons = document.querySelectorAll<HTMLElement>('body > button');
    buttons[forward ? 0 : buttons.length - 1]?.focus();
  }, key === 'Tab');
  const stops: Stop[] = [];
  for (let i = 0; i < 120; i++) {
    await page.keyboard.press(key);
    const stop = await focused(page);
    if (!stop) return stops;
    stops.push(stop);
  }
  throw new Error('the focus never leaves the card');
}

test('A11Y-1 A11Y-6: Tab follows the visual order and leaves the card', async ({ page }) => {
  await enter(page, 'search');
  const stops = await tabThrough(page);
  expect(stops.slice(0, 5).map(({ name }) => name)).toEqual([
    'open-problems',
    'scan',
    'open-filters',
    't:0x00124b0000000000',
    'm:0x00124b0000000000',
  ]);
  expect(stops.slice(-2).map(({ name }) => name)).toEqual(['next', 'clear']);
  // Row by row, and from left to right within a row. The bar at the bottom is sticky.
  const rows = stops.slice(3, -2);
  for (const [index, stop] of rows.slice(1).entries()) {
    const before = rows[index] as Stop;
    expect(stop.top, stop.name).toBeGreaterThanOrEqual(before.top - 1);
    if (Math.abs(stop.top - before.top) < 1) expect(stop.left).toBeGreaterThan(before.left);
  }
});

for (const [size, viewport] of Object.entries({
  phone: { width: 390, height: 844 },
  'small window': SMALL,
})) {
  for (const key of ['Tab', 'Shift+Tab'] as const) {
    test(`A11Y-7: ${key} never hides the focus (${size})`, async ({ page }) => {
      await page.setViewportSize(viewport);
      for (const name of ['list', 'long names'] as const) {
        await enter(page, name);
        // Home Assistant has a header on top of the scrolling page.
        await page.evaluate(() => {
          const header = document.createElement('div');
          header.style.cssText =
            'position:fixed;inset:0 0 auto;height:56px;z-index:4;background:#fff';
          document.body.append(header);
          document.body.style.paddingTop = '56px';
        });
        const hidden = (await tabThrough(page, key)).filter(({ hidden }) => hidden);
        expect(hidden.map(({ name, hidden }) => `${name}: ${hidden}`)).toEqual([]);
      }
    });
  }
}

const inDialog = (page: Page) =>
  page.evaluate(() => {
    const active = document.querySelector('zigbee-tree-card')?.shadowRoot?.activeElement;
    return active?.closest('dialog[open]') !== null && active !== null && active !== undefined;
  });

test('A11Y-4 A11Y-7 A11Y-9: the focus stays in a panel and is never hidden', async ({ page }) => {
  await page.setViewportSize(SMALL);
  for (const name of ['filter panel', 'problem panel', 'details of a problem'] as const) {
    await enter(page, name);
    const hidden: string[] = [];
    for (let i = 0; i < 16; i++) {
      await page.keyboard.press(i < 12 ? 'Tab' : 'Shift+Tab');
      const stop = await focused(page);
      // The browser may put its own controls between the last and the first one.
      if (!stop) continue;
      expect(await inDialog(page), `${name}: ${stop.name}`).toBe(true);
      if (stop.hidden) hidden.push(`${name}, ${stop.name}: ${stop.hidden}`);
    }
    expect(hidden).toEqual([]);
  }
});

const name = async (page: Page) => (await focused(page))?.name ?? null;
const near = (page: Page) => page.mouse.click(10, 10);

test('A11Y-9: every way to close a dialog leads back to its button', async ({ page }) => {
  const openers = {
    '.open-filters': 'open-filters',
    '.open-problems': 'open-problems',
    'button.main >> nth=2': 'm:0x00124b0000000005',
  };
  const card = await enter(page, 'list');
  const ways: Record<string, (dialog: Locator) => Promise<unknown>> = {
    Esc: () => page.keyboard.press('Escape'),
    'close button': (dialog) => dialog.locator('.close').click(),
    'next to it': () => near(page),
  };
  for (const [opener, back] of Object.entries(openers)) {
    for (const [way, close] of Object.entries(ways)) {
      const button = card.locator(opener);
      await button.focus();
      await page.keyboard.press('Enter');
      const dialog = card.locator('dialog[open]');
      await expect(dialog).toHaveCount(1);
      expect(await inDialog(page), `${opener}: focus moves in`).toBe(true);
      await expect(dialog.getByRole('heading').first()).toBeVisible();
      await close(dialog);
      await expect(dialog).toHaveCount(0);
      expect(await name(page), `${opener}, ${way}`).toBe(back);
    }
  }
});

test('A11Y-9: the page behind a dialog does not scroll', async ({ page }) => {
  await page.setViewportSize({ width: 400, height: 500 });
  const card = await enter(page, 'list');
  const wheel = async () => {
    await page.mouse.move(5, 5);
    await page.mouse.wheel(0, 200);
    await page.waitForTimeout(300);
    return page.evaluate(() => scrollY);
  };
  for (const opener of ['.open-filters', 'button.main >> nth=2']) {
    await page.evaluate(() => scrollTo(0, 0));
    await card.locator(opener).click();
    await expect(card.locator('dialog[open]')).toHaveCount(1);
    const before = await page.evaluate(() => scrollY);
    expect(await wheel(), `${opener}: open`).toBe(before);
    await page.keyboard.press('Escape');
    await expect(card.locator('dialog[open]')).toHaveCount(0);
    expect(await wheel(), `${opener}: closed`).toBeGreaterThan(before);
  }
});

test('A11Y-9: a press that begins inside a dialog does not close it', async ({ page }) => {
  const card = await enter(page, 'details');
  const box = await card.locator('dialog.details').boundingBox();
  if (!box) throw new Error('not visible');
  await page.mouse.move(box.x + 40, box.y + 20);
  await page.mouse.down();
  await page.mouse.move(10, 10);
  await page.mouse.up();
  await expect(card.locator('dialog.details')).toBeVisible();
  await near(page);
  await expect(card.locator('dialog.details')).toBeHidden();
});

test('A11Y-9: closing a panel keeps what was entered', async ({ page }) => {
  const card = await enter(page, 'filter panel');
  await card.locator('input').fill('left');
  await near(page);
  await card.locator('.open-filters').click();
  await expect(card.locator('input')).toHaveValue('left');
  await expect(card.locator('select').first()).toHaveValue('Living');
  await expect(card.locator('[data-focus="f:end_device"]')).toHaveAttribute('aria-pressed', 'true');
});

test.describe('A11Y-6: the focus is never lost', () => {
  const clear = async (page: Page, state: StateName) => {
    const card = await enter(page, state);
    await card.locator('.selection [data-focus=clear]').focus();
    await page.keyboard.press('Enter');
    await expect(card.locator('.selection')).toHaveCount(0);
    return name(page);
  };
  test('Clear with a selected device', async ({ page }) => {
    expect(await clear(page, 'selected')).toBe('m:0x00124b0000000010');
  });
  test('Clear with a filter', async ({ page }) => {
    expect(await clear(page, 'filter')).toBe('open-filters');
  });
  test('Clear with a problem', async ({ page }) => {
    expect(await clear(page, 'problem')).toBe('open-problems');
  });

  test('a filter that becomes empty', async ({ page }) => {
    const card = await enter(page, 'nothing passes the filters');
    await card.locator('.open-filters').click();
    await card.locator('[data-focus="f:weak"]').focus();
    await page.keyboard.press('Enter');
    expect(await inDialog(page)).toBe(true);
  });

  test('a device that a new map no longer contains', async ({ page }) => {
    const card = await enter(page, 'list');
    const row = card.locator('button.main').nth(3);
    const before = await row.evaluate((element) => {
      const stops = [...(element.getRootNode() as ShadowRoot).querySelectorAll('[data-focus]')];
      return stops
        .slice(0, stops.indexOf(element))
        .map((stop) => stop.getAttribute('data-focus'))
        .filter((key) => key?.slice(2) !== element.getAttribute('data-focus')?.slice(2))
        .at(-1);
    });
    await row.focus();
    const { nodes, ...map } = await getMap<{ nodes: { id: string }[] }>(card);
    const id = (await name(page))?.slice(2);
    await setMap(card, { ...map, nodes: nodes.filter((node) => node.id !== id) });
    // The row before it.
    expect(await name(page)).toBe(before);
  });

  test('a device that disappears while its details are open', async ({ page }) => {
    const card = await enter(page, 'list');
    await card.locator('button.main').nth(3).focus();
    const id = (await name(page))?.slice(2);
    await page.keyboard.press('Enter');
    await expect(card.locator('dialog.details')).toBeVisible();
    const { nodes, ...map } = await getMap<{ nodes: { id: string }[] }>(card);
    await setMap(card, { ...map, nodes: nodes.filter((node) => node.id !== id) });
    await expect(card.locator('dialog.details')).toBeHidden();
    expect(await name(page)).toMatch(/^[mt]:/);
  });

  test('Esc in the bar', async ({ page }) => {
    const card = await enter(page, 'filter');
    await card.locator('.selection [data-focus=clear]').focus();
    await page.keyboard.press('Escape');
    await expect(card.locator('.selection')).toHaveCount(0);
    expect(await name(page)).toBe('open-filters');
  });

  test('a scan button that goes away', async ({ page }) => {
    const card = await enter(page, 'list');
    await card.locator('.scan').focus();
    await change(card, (element) => element.setConfig({ show_scan: false }));
    expect(await name(page)).toBe('open-problems');
  });

  test('collapsing the branch from the details', async ({ page }) => {
    const card = await enter(page, 'details');
    await card.locator('.action').last().focus();
    await page.keyboard.press('Enter');
    expect(await name(page)).toBe('m:0x00124b0000000001');
  });
});

test('USE-6: Esc and Clear reset everything at once', async ({ page }) => {
  const card = await enter(page, 'filter');
  await expect(card.locator('.badge').last()).toHaveText('1');
  await card.locator('.open-filters').focus();
  await page.keyboard.press('Escape');
  await expect(card.locator('.selection')).toHaveCount(0);
  await expect(card.locator('li')).toHaveCount(20);
});

test('A11Y-1: a task from start to end by keyboard', async ({ page }) => {
  // "Why is the shed door contact not available?"
  const card = await enter(page, 'list');
  await page.keyboard.press('Tab');
  await expect(card.getByRole('button', { name: TEXT.en.problems })).toBeFocused();
  await page.keyboard.press('Enter');
  await page.keyboard.press('Tab');
  await page.keyboard.press('Tab');
  await page.keyboard.press('Enter');
  await expect(card.locator('.affected')).toContainText('Garden shed socket');
  await expect(card.locator('.affected')).toContainText('It probably has no power.');
  await page.keyboard.press('Tab');
  await page.keyboard.press('Enter');
  expect(await name(page)).toBe('m:0x00124b0000000005');
  await page.keyboard.press('Enter');
  await expect(card.locator('dialog.details')).toContainText('Garden shed socket');
  await page.keyboard.press('Escape');
  await page.keyboard.press('Escape');
  await expect(card.locator('.selection')).toHaveCount(0);
  expect(await name(page)).toBe('m:0x00124b0000000005');
});
