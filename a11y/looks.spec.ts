/** What can only be seen: contrast, text size, narrow windows, forced colours. */
import { expect, type Locator, type Page, test } from '@playwright/test';
import { change, setTheme, still, THEMES, type Theme } from './card';
import { brokenText, contrasts, largeText, wideText } from './measure';
import { enter, row, STATE_NAMES } from './states';

test.describe('A11Y-10 A11Y-11 USE-2 THEME-2: text has a contrast of 4.5:1, graphics 3:1', () => {
  for (const name of STATE_NAMES) {
    test(name, async ({ page }) => {
      const card = await enter(page, name);
      const low: string[] = [];
      for (const theme of Object.keys(THEMES) as Theme[]) {
        await setTheme(page, theme);
        await still(page);
        for (const { what, ratio, least } of await contrasts(card)) {
          if (ratio < least) low.push(`${theme}: ${what} ${ratio}`);
        }
      }
      expect(low).toEqual([]);
    });
  }
});

/** The largest difference of a colour value, 0 to 255, between two screenshots. */
const largestDifference = (page: Page, shots: string[]): Promise<number> =>
  page.evaluate(async (shots) => {
    const [one, two] = await Promise.all(
      shots.map(async (data) => {
        const image = new Image();
        image.src = `data:image/png;base64,${data}`;
        await image.decode();
        const canvas = document.createElement('canvas');
        canvas.width = image.width;
        canvas.height = image.height;
        const pen = canvas.getContext('2d') as CanvasRenderingContext2D;
        pen.drawImage(image, 0, 0);
        return pen.getImageData(0, 0, image.width, image.height).data;
      }),
    );
    if (!one || one.length === 0 || one.length !== two?.length) throw new Error('not comparable');
    return one.reduce((most, value, at) => Math.max(most, Math.abs(value - (two[at] ?? 0))), 0);
  }, shots);

test.describe('THEME-3: nothing shines through with a translucent theme', () => {
  const places = {
    'filter panel': 'dialog[open]',
    'problem panel': 'dialog[open]',
    details: 'dialog[open]',
    selected: '.selection',
    'deep levels': '.level',
    filter: '.badge',
  } as const;
  // Some themes make the background of the page transparent too.
  for (const backdrop of ['of its own colour', 'transparent']) {
    for (const [name, selector] of Object.entries(places)) {
      test(`${name}, page ${backdrop}`, async ({ page }) => {
        const card = await enter(page, name as keyof typeof places, { theme: 'glass' });
        const part = card.locator(selector).last();
        await part.scrollIntoViewIfNeeded();
        // Everything behind the part gets a strong colour. The part itself must not change.
        const shot = async (colour: string) => {
          await page.evaluate(
            ([colour, clear]) => {
              const { style } = document.documentElement;
              if (clear) style.setProperty('--primary-background-color', 'transparent');
              document.body.style.background = colour;
            },
            [colour, backdrop === 'transparent'] as const,
          );
          await still(page);
          const box = await part.boundingBox();
          if (!box) throw new Error('not visible');
          // Without the round corners.
          const x = box.x + box.width / 4;
          const clip = { x, y: box.y + 2, width: box.width / 2, height: box.height - 4 };
          return (await page.screenshot({ clip })).toString('base64');
        };
        const shots = [await shot('#ffffff'), await shot('#c00000')];
        // The browser rounds the edges of letters differently by one step now and then. Even 2 %
        // of the red would be four steps.
        expect(await largestDifference(page, shots)).toBeLessThanOrEqual(2);
        for (const { what, ratio, least } of await contrasts(card)) {
          if (what.includes('badge')) expect(ratio, what).toBeGreaterThanOrEqual(least);
        }
      });
    }
  }
});

test('THEME-4: panels and dialogs take the colour that the theme has for dialogs', async ({
  page,
}) => {
  for (const name of ['filter panel', 'details'] as const) {
    const card = await enter(page, name);
    await page.evaluate(() =>
      document.documentElement.style.setProperty('--ha-dialog-surface-background', '#aabbcc'),
    );
    const image = await card
      .locator('dialog[open]')
      .evaluate((dialog) => getComputedStyle(dialog).backgroundImage);
    expect(image, name).toContain('rgb(170, 187, 204)');
  }
});

test('THEME-5: all text uses the font of the theme', async ({ page }) => {
  for (const name of [
    'deep levels',
    'filter',
    'filter panel',
    'problem panel',
    'details',
  ] as const) {
    const card = await enter(page, name);
    await page.evaluate(() => {
      document.body.style.fontFamily = 'monospace';
    });
    const other = await card.evaluate((host) =>
      [...(host.shadowRoot as ShadowRoot).querySelectorAll('*:not(style)')]
        .filter((element) => getComputedStyle(element).fontFamily !== 'monospace')
        .map(({ localName, className }) => `${localName}.${className}`),
    );
    expect(other, name).toEqual([]);
  }
});

/** How many CSS pixels change by at least 3:1 when a control gets the focus. */
async function focusArea(page: Page, control: Locator): Promise<{ changed: number; edge: number }> {
  await control.scrollIntoViewIfNeeded();
  const box = await control.boundingBox();
  if (!box) throw new Error('not visible');
  const clip = { x: box.x - 6, y: box.y - 6, width: box.width + 12, height: box.height + 12 };
  const shot = async () => (await page.screenshot({ clip })).toString('base64');
  const before = await shot();
  // Shows the focus as after a press of the Tab key.
  await page.keyboard.press('Shift');
  await control.evaluate((element: HTMLElement) =>
    element.focus({ focusVisible: true } as FocusOptions),
  );
  await still(page);
  const after = await shot();
  const changed = await page.evaluate(
    async (shots) => {
      const pixels = await Promise.all(
        shots.map(async (data) => {
          const image = new Image();
          image.src = `data:image/png;base64,${data}`;
          await image.decode();
          const canvas = document.createElement('canvas');
          canvas.width = image.width;
          canvas.height = image.height;
          const pen = canvas.getContext('2d') as CanvasRenderingContext2D;
          pen.drawImage(image, 0, 0);
          return pen.getImageData(0, 0, image.width, image.height).data;
        }),
      );
      const [one, two] = pixels as [Uint8ClampedArray, Uint8ClampedArray];
      const light = (data: Uint8ClampedArray, at: number) => {
        const part = (value = 0) =>
          value / 255 <= 0.04045 ? value / 255 / 12.92 : ((value / 255 + 0.055) / 1.055) ** 2.4;
        return 0.2126 * part(data[at]) + 0.7152 * part(data[at + 1]) + 0.0722 * part(data[at + 2]);
      };
      let count = 0;
      for (let at = 0; at < one.length; at += 4) {
        const [a, b] = [light(one, at) + 0.05, light(two, at) + 0.05];
        if (Math.max(a, b) / Math.min(a, b) >= 3) count++;
      }
      return count;
    },
    [before, after],
  );
  const round = await control.evaluate(
    (element) => getComputedStyle(element).borderRadius === '50%',
  );
  return { changed, edge: round ? Math.PI * box.width : 2 * (box.width + box.height) };
}

test.describe('A11Y-8: the focus is easy to see', () => {
  const places = {
    problem: ['.open-problems', '.scan', '.open-filters', '.chevron', '.main', '.selection button'],
    'filter panel': [
      '.filters .close',
      '.filters input',
      '.filters .dropdown.on select',
      '.filters .filter',
      '.filters .reset',
      '.filters .show',
    ],
    'problem panel': ['.problem[aria-expanded=true]', '.affected button'],
    details: ['.details .close', '.details .action'],
    filter: ['.open-filters'],
  } as const;
  for (const [name, selectors] of Object.entries(places)) {
    test(name, async ({ page }) => {
      const card = await enter(page, name as keyof typeof places);
      const weak: string[] = [];
      for (const theme of Object.keys(THEMES) as Theme[]) {
        await setTheme(page, theme);
        for (const selector of selectors) {
          await card.evaluate((host) => (host.shadowRoot?.activeElement as HTMLElement)?.blur());
          await still(page);
          const { changed, edge } = await focusArea(page, card.locator(selector).first());
          // 2 px around the whole control, less a part for round corners and smooth edges.
          if (changed < edge * 2 * 0.75)
            weak.push(`${theme}: ${selector} ${changed} of ${Math.round(edge * 2)}`);
        }
      }
      expect(weak).toEqual([]);
    });
  }
});

const LAYOUTS: Record<
  string,
  { width: number; height: number; prepare?: (card: Locator) => Promise<void> }
> = {
  'A11Y-14: 320 px': { width: 320, height: 844 },
  'A11Y-14: 320 x 256 px': { width: 320, height: 256 },
  'A11Y-13: text at 200 %': { width: 390, height: 844, prepare: largeText },
  'A11Y-13: text at 200 %, desktop': { width: 1280, height: 800, prepare: largeText },
  'A11Y-15: text spacing': { width: 390, height: 844, prepare: wideText },
};
for (const name of STATE_NAMES) {
  test(`A11Y-13 A11Y-14 A11Y-15 USE-3: nothing is cut off or overlaps in "${name}"`, async ({
    page,
  }) => {
    const card = await enter(page, name, { language: 'de' });
    const found: string[] = [];
    for (const [title, { width, height, prepare }] of Object.entries(LAYOUTS)) {
      await page.setViewportSize({ width, height });
      await prepare?.(card);
      await still(page);
      found.push(...(await brokenText(card)).map((problem) => `${title}: ${problem}`));
      await card.evaluate((host) => {
        const root = host.shadowRoot as ShadowRoot;
        for (const element of root.querySelectorAll<HTMLElement>('[style]')) {
          if (!element.closest('ha-icon')) element.style.fontSize = '';
        }
      });
    }
    expect(found).toEqual([]);
  });
}

test('A11Y-14: panels and dialogs leave room for their content at 320 x 256 px', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 256 });
  const room: Record<string, number> = {};
  for (const name of ['filter panel', 'problem panel'] as const) {
    const card = await enter(page, name);
    room[name] = await card.locator('dialog[open] .body').evaluate((body) => {
      let scroller: Element | null = body;
      while (scroller && getComputedStyle(scroller).overflowY !== 'auto') {
        scroller = scroller.parentElement;
      }
      return scroller?.clientHeight ?? 0;
    });
    // At least two controls of 44 px.
    expect.soft(room[name], name).toBeGreaterThanOrEqual(120);
  }
});

test('A11Y-13: the details show the full name', async ({ page }) => {
  const card = await enter(page, 'long names');
  const label = card.locator('.row.selected .label');
  const name = await label.textContent();
  await card.locator('.row.selected button.main').click();
  const title = card.locator('dialog.details h2');
  await expect(title).toHaveText(name ?? '');
  expect(await title.evaluate((node) => node.scrollHeight <= node.clientHeight + 1)).toBe(true);
});

test('A11Y-21: forced colours keep bars, states and edges', async ({ page }) => {
  await page.emulateMedia({ forcedColors: 'active' });
  const card = await enter(page, 'filter');
  const edges = (selector: string) =>
    card
      .locator(selector)
      .first()
      .evaluate((element) => {
        const { borderTopWidth, borderTopStyle, outlineStyle } = getComputedStyle(element);
        return (borderTopStyle !== 'none' && borderTopWidth !== '0px') || outlineStyle !== 'none';
      });
  // Backgrounds are replaced, so a bar needs a colour that the user chose.
  const bar = (selector: string) =>
    card
      .locator(selector)
      .first()
      .evaluate((element) => getComputedStyle(element).backgroundColor);
  expect.soft(await bar('.bars i.on'), 'bars').not.toBe(await bar('ha-card'));
  for (const selector of ['.tool button', '.badge', '.selection']) {
    expect.soft(await edges(selector), selector).toBe(true);
  }
  // On and off differ by more than a shadow, which forced colours remove.
  const width = (selector: string) =>
    card.locator(selector).evaluate((element) => getComputedStyle(element).borderTopWidth);
  expect.soft(await width('.open-filters'), 'filter on').not.toBe(await width('.scan'));
  await card.locator('.open-filters').click();
  for (const selector of ['dialog.filters', '.filters .show']) {
    expect.soft(await edges(selector), selector).toBe(true);
  }
  // Forced colours replace colours but no images, so the layers of the theme have to go.
  const image = await card
    .locator('dialog.filters')
    .evaluate((element) => getComputedStyle(element).backgroundImage);
  expect.soft(image, 'background of a panel').toBe('none');
  await page.keyboard.press('Escape');
  // The lines of the tree are borders, the focus is an outline. Both survive.
  const line = await card
    .locator('.main')
    .nth(1)
    .evaluate((element) => getComputedStyle(element).outlineStyle);
  expect.soft(line).toBe('none');
  await page.keyboard.press('Tab');
  const outline = await card.evaluate((host) => {
    const { outlineStyle, outlineWidth } = getComputedStyle(
      host.shadowRoot?.activeElement as Element,
    );
    return `${outlineStyle} ${outlineWidth}`;
  });
  expect.soft(outline, 'focus').toBe('solid 2px');
  await card.locator('.open-problems').click();
  expect.soft(await edges('.problem'), '.problem').toBe(true);
  await page.keyboard.press('Escape');
  await card.locator('button.main').nth(1).click();
  for (const selector of ['dialog.details', '.action']) {
    expect.soft(await edges(selector), selector).toBe(true);
  }
});

test('A11Y-3: reduced motion stops all animations', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const card = await enter(page, 'scan running');
  const moving = () =>
    card.evaluate((host) => host.shadowRoot?.getAnimations().map(({ playState }) => playState));
  expect(await moving()).toEqual([]);
  await card.locator('.open-filters').click();
  expect(await moving()).toEqual([]);
});

test('USE-8: the control that was used stays where it is', async ({ page }) => {
  const card = await enter(page, 'list');
  const moved: string[] = [];
  const stays = async (what: string, control: Locator, use: () => Promise<unknown>) => {
    await control.scrollIntoViewIfNeeded();
    const before = await control.boundingBox();
    await use();
    await still(page);
    const after = await control.boundingBox();
    if (Math.abs((before?.y ?? 0) - (after?.y ?? 0)) > 1 || before?.x !== after?.x)
      moved.push(`${what}: ${before?.y} → ${after?.y}`);
  };
  const branch = card.locator('.chevron[aria-expanded]').nth(3);
  await stays('collapse', branch, () => branch.click());
  await stays('expand', branch, () => branch.click());
  const device = row(card, 'Bathroom climate');
  await stays('select', device, async () => {
    await device.click();
    await page.keyboard.press('Escape');
  });
  const filters = card.locator('.open-filters');
  await stays('open and close the panel', filters, async () => {
    await filters.click();
    await page.keyboard.press('Escape');
  });
  await stays('new values', device, () =>
    change(card, (element) => {
      const { states } = element.hass;
      const id = Object.keys(states).find((id) => id.endsWith('_battery')) as string;
      const attributes = states[id]?.attributes ?? {};
      element.hass = { ...element.hass, states: { ...states, [id]: { state: '4', attributes } } };
    }),
  );
  const scan = card.locator('.scan');
  await change(card, (element) => {
    element.hass = { ...element.hass, callService: () => Promise.reject(new Error('no')) };
  });
  await stays('failed scan', scan, () => scan.click());
  expect(moved).toEqual([]);
});
