/** Every state of the card that a user can see. */
import type { Locator, Page } from '@playwright/test';
import { change, getMap, type Language, MAP, type Options, openCard, setMap, still } from './card';

export const TEXT = {
  en: {
    filter: /^Search and filter/,
    problems: /^Problems/,
    scan: /^Scan/,
    collapse: 'Collapse Laundry plug',
  },
  de: {
    filter: /^Suchen und filtern/,
    problems: /^Probleme/,
    scan: /^Scan/,
    collapse: 'Laundry plug zuklappen',
  },
} satisfies Record<Language, Record<string, RegExp | string>>;

interface Context {
  page: Page;
  card: Locator;
  text: (typeof TEXT)[Language];
}
interface State {
  query?: string;
  run?(context: Context): Promise<unknown>;
}

const press = (card: Locator, name: RegExp | string) => card.getByRole('button', { name }).click();
export const row = (card: Locator, name: string): Locator =>
  card.locator('button.main').filter({ hasText: name }).first();

const search = async ({ page, card, text }: Context, query: string) => {
  await press(card, text.filter);
  await card.locator('input').fill(query);
  // The jump to the first match.
  await page.clock.runFor(500);
};
/** A scan that never ends on its own. */
const scan = async ({ card, text }: Context) => {
  await change(card, (element) => {
    element.hass = { ...element.hass, callService: () => new Promise(() => {}) };
  });
  await press(card, text.scan);
};
const openProblem = async ({ card, text }: Context) => {
  await press(card, text.problems);
  await card.locator('.problem').first().click();
};
type Link = { lqi?: number };
type Node = { name: string };

/** Nine levels, one below the other. */
const deepLevels = (card: Locator) =>
  setMap(card, {
    nodes: Array.from({ length: 9 }, (_, n) => ({
      id: `0x0${n}`,
      name: n ? `Extension socket number ${n}` : 'Coordinator',
      type: n ? 'Router' : 'Coordinator',
    })),
    links: Array.from({ length: 8 }, (_, n) => ({
      source: `0x0${n + 1}`,
      target: `0x0${n}`,
      lqi: 160,
      relationship: 2,
    })),
  });

export const STATES = {
  list: {},
  collapsed: { run: ({ card, text }: Context) => press(card, text.collapse) },
  selected: {
    run: async ({ page, card }: Context) => {
      await row(card, 'Bathroom climate').click();
      await page.keyboard.press('Escape');
    },
  },
  search: {
    run: async (context: Context) => {
      await search(context, 'thermostat');
      await context.page.keyboard.press('Escape');
    },
  },
  filter: {
    run: async ({ page, card, text }: Context) => {
      await press(card, text.filter);
      await card.locator('[data-focus="f:weak"]').click();
      await page.keyboard.press('Escape');
    },
  },
  'filter panel': {
    run: async ({ card, text }: Context) => {
      await press(card, text.filter);
      await card.locator('select').first().selectOption('Living');
      await card.locator('[data-focus="f:end_device"]').click();
    },
  },
  'no match in the panel': { run: (context: Context) => search(context, 'nothing') },
  'no match': {
    run: async (context: Context) => {
      await search(context, 'nothing');
      await context.page.keyboard.press('Escape');
    },
  },
  'nothing passes the filters': {
    run: async ({ page, card, text }: Context) => {
      await press(card, text.filter);
      await card.locator('[data-focus="f:weak"]').click();
      await page.keyboard.press('Escape');
      // The next scan finds better links.
      const { links, ...map } = await getMap<{ links: Link[] }>(card);
      await setMap(card, { ...map, links: links.map((link) => ({ ...link, lqi: 200 })) });
    },
  },
  details: { run: ({ card }: Context) => row(card, 'Living room plug').click() },
  'details of a problem': { run: ({ card }: Context) => row(card, 'Shed door').click() },
  'problem panel': { run: openProblem },
  problem: {
    run: async (context: Context) => {
      await openProblem(context);
      await context.page.keyboard.press('Escape');
    },
  },
  'scan running': { run: scan },
  timeout: {
    run: async (context: Context) => {
      await scan(context);
      await context.page.clock.fastForward(181_000);
    },
  },
  'scan failed': {
    run: async ({ card, text }: Context) => {
      await change(card, (element) => {
        element.hass = { ...element.hass, callService: () => Promise.reject(new Error('no')) };
      });
      await press(card, text.scan);
    },
  },
  'connection lost': {
    run: async (context: Context) => {
      await scan(context);
      await change(context.card, (element) => {
        element.hass = { ...element.hass, connected: false };
      });
    },
  },
  'old map': {
    run: async ({ card }: Context) => setMap(card, await getMap(card), 9 * 24 * 60),
  },
  'no map': { query: '&state=empty' },
  'first scan running': { query: '&state=empty', run: scan },
  'sensor not ready': {
    run: ({ card }: Context) =>
      change(
        card,
        (element, id) => {
          const { states } = element.hass;
          const sensor = { state: 'unavailable', attributes: {} };
          element.hass = { ...element.hass, states: { ...states, [id]: sensor } };
        },
        MAP,
      ),
  },
  'no rights': {
    run: ({ card }: Context) =>
      change(card, (element) => {
        element.hass = { ...element.hass, user: { is_admin: false }, states: {} };
      }),
  },
  'unknown sensor': {
    run: ({ card }: Context) =>
      change(card, (element) => element.setConfig({ entity: 'sensor.other' })),
  },
  'no live results': {
    run: ({ card }: Context) =>
      change(card, (element) => {
        const subscribeMessage = () => Promise.reject(new Error('no'));
        const connection = { ...element.hass.connection, subscribeMessage };
        element.hass = { ...element.hass, states: {}, connection };
      }),
  },
  'deep levels': { run: ({ card }: Context) => deepLevels(card) },
  'deep levels, faded': {
    run: async ({ page, card }: Context) => {
      await deepLevels(card);
      await card.locator('button.main').nth(1).click();
      await page.keyboard.press('Escape');
    },
  },
  'details, deep levels': {
    run: async ({ card }: Context) => {
      await deepLevels(card);
      await card.locator('button.main').last().click();
    },
  },
  'long names': {
    run: async ({ page, card }: Context) => {
      const { nodes, ...map } = await getMap<{ nodes: Node[] }>(card);
      const long = (name: string, n: number) =>
        n % 2
          ? `${name} next to the staircase behind the large wardrobe on the second floor`
          : `${name}_Temperaturfeuchtigkeitsmessgeraet_0x00124b0000000000`;
      await setMap(card, {
        ...map,
        nodes: nodes.map((node, n) => ({ ...node, name: long(node.name, n) })),
      });
      await card.locator('button.main').nth(3).click();
      await page.keyboard.press('Escape');
    },
  },
} satisfies Record<string, State>;

export type StateName = keyof typeof STATES;
export const STATE_NAMES = Object.keys(STATES) as StateName[];

/** Opens the card and brings it into a state. */
export async function enter(page: Page, name: StateName, options: Options = {}): Promise<Locator> {
  const state: State = STATES[name];
  const card = await openCard(page, { ...options, query: state.query ?? '' });
  await state.run?.({ page, card, text: TEXT[options.language ?? 'en'] });
  await still(page);
  return card;
}
