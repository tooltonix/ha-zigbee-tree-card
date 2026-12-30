import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { HomeAssistant, RegistryEntry } from '../../src/ha/types';
import { ZigbeeTreeCard } from '../../src/zigbee-tree-card';

const NOW = Date.parse('2026-12-28T12:00:00Z');
const EVIL = '<img src=x onerror=alert(1)>';

const map = (scanned: number) => ({
  state: new Date(scanned).toISOString(),
  attributes: {
    nodes: [
      { id: '0x00', name: 'Coordinator', type: 'Coordinator' },
      { id: '0x01', name: 'Plug', type: 'Router', failed: ['lqi'], last_seen: NOW },
      { id: '0x02', name: EVIL, type: 'EndDevice', last_seen: NOW - 100 * 3_600_000 },
      { id: '0x03', name: 'Lost', type: 'EndDevice' },
    ],
    links: [
      { source: '0x01', target: '0x00', lqi: 200, relationship: 2 },
      { source: '0x02', target: '0x01', lqi: 20, relationship: 1 },
    ],
  },
});

const BUTTON = 'input_button.zigbee_map_scan';
const SENSOR = 'sensor.zigbee_network_map';

function fakeHass(more: Partial<HomeAssistant> = {}) {
  const callService = vi.fn(async (..._: unknown[]) => {});
  const registry: RegistryEntry[] = [
    {
      entity_id: 'switch.plug',
      device_id: 'd1',
      unique_id: 'u',
      disabled_by: null,
      hidden_by: null,
      entity_category: null,
    },
  ];
  const hass: HomeAssistant = {
    states: {
      [SENSOR]: map(NOW - 60_000),
      [BUTTON]: { state: 'unknown', attributes: {} },
      'switch.plug': { state: 'on', attributes: {} },
    },
    devices: { d1: { id: 'd1', identifiers: [['mqtt', 'zigbee2mqtt_0x01']] } },
    user: { is_admin: false },
    connected: true,
    language: 'en',
    connection: {
      subscribeMessage: vi.fn(async () => () => {}),
      subscribeEvents: vi.fn(async () => () => {}),
    },
    callWS: async <T>() => registry as T,
    callService,
    ...more,
  };
  return { hass, callService };
}

let card: ZigbeeTreeCard;

async function settle(): Promise<void> {
  for (let i = 0; i < 4; i++) {
    await vi.advanceTimersByTimeAsync(0);
    await card.updateComplete;
  }
}

async function mount(hass: HomeAssistant, config = {}): Promise<ShadowRoot> {
  card = document.createElement('zigbee-tree-card') as ZigbeeTreeCard;
  card.setConfig(config);
  card.hass = hass;
  document.body.append(card);
  await settle();
  return card.shadowRoot as ShadowRoot;
}

const query = <T extends Element = HTMLElement>(selector: string): T | null =>
  card.shadowRoot?.querySelector<T>(selector) ?? null;
const content = (): string => card.shadowRoot?.textContent?.replace(/\s+/g, ' ') ?? '';

beforeEach(() => {
  vi.useFakeTimers({
    toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'Date'],
  });
  vi.setSystemTime(NOW);
  localStorage.clear();
});
afterEach(() => {
  card.remove();
  vi.useRealTimers();
});

describe('card', () => {
  it('SAFE-2 renders device names as text', async () => {
    const root = await mount(fakeHass().hass);
    expect(root.querySelector('img')).toBeNull();
    expect(content()).toContain(EVIL);
  });

  it('LAY-1 TREE-1 TREE-4 MAP-1 MAP-5 shows nested rows, hints and unrouted devices', async () => {
    const root = await mount(fakeHass().hass);
    expect(root.querySelector('.tree > li > ul > li > ul > li .label')?.textContent).toBe(EVIL);
    expect(root.querySelector('section .label')?.textContent).toBe('Lost');
    expect(content()).toContain('1 router did not answer');
    expect(content()).toContain('No answer');
    expect(content()).toContain('Scanned');
    expect(content()).toContain('Not seen for a long time');
    expect(content()).toContain('estimated');
  });

  it('INS-1 counts problems and leads to a device, even in a collapsed branch', async () => {
    const root = await mount(fakeHass().hass);
    const entry = (text: string) =>
      [...root.querySelectorAll<HTMLButtonElement>('.problem')].find((button) =>
        button.textContent?.includes(text),
      ) as HTMLButtonElement;
    expect([...root.querySelectorAll('.problem')].map((b) => b.textContent?.trim())).toEqual([
      '1 not seen lately',
      '1 router did not answer',
      '1 no route',
    ]);
    (query('[data-focus="t:0x01"]') as HTMLButtonElement).click();
    await settle();
    query('.open-problems')?.click();
    entry('not seen').click();
    await settle();
    expect(entry('not seen').getAttribute('aria-expanded')).toBe('true');
    const target = root.querySelector('.affected button') as HTMLButtonElement;
    expect(target.textContent).toContain(EVIL);
    // INS-5: a likely cause and a next step
    expect(root.querySelector('.affected p')?.textContent).toContain('Check the power supply');
    target.click();
    await settle();
    expect(query<HTMLDialogElement>('dialog.problems')?.open).toBe(false);
    const row = root.querySelector('.row.selected') as HTMLElement;
    expect(row.textContent).toContain(EVIL);
    expect(row.contains(root.activeElement)).toBe(true);
    entry('not seen').click();
    await settle();
    expect(root.querySelector('.affected')).toBeNull();
    expect(root.querySelector('.selected')).toBeNull();
  });

  it('INS-1 has no button for problems if there are none', async () => {
    const { hass } = fakeHass();
    const healthy = map(NOW);
    healthy.attributes.nodes = healthy.attributes.nodes.slice(0, 2);
    for (const node of healthy.attributes.nodes) node.failed = [];
    hass.states[SENSOR] = healthy;
    await mount(hass);
    expect(query('.open-problems')).toBeNull();
    expect(query('.open-filters')).not.toBeNull();
  });

  it('INS-1 battery_low moves the limit', async () => {
    const { hass } = fakeHass({
      callWS: async <T>() =>
        [
          {
            entity_id: 'sensor.battery',
            device_id: 'd1',
            unique_id: 'b',
            disabled_by: null,
            hidden_by: null,
            entity_category: 'diagnostic',
          },
        ] as T,
    });
    hass.states['sensor.battery'] = {
      state: '30',
      attributes: { device_class: 'battery', unit_of_measurement: '%' },
    };
    await mount(hass);
    expect(content()).not.toContain('low battery');
    card.setConfig({ battery_low: 30 });
    await settle();
    expect(content()).toContain('1 low battery');
  });

  it('MAP-10 names the router that answered only in part', async () => {
    const { hass } = fakeHass();
    const partial = map(NOW);
    for (const node of partial.attributes.nodes) node.failed = [];
    partial.attributes.links.push({ source: '0x02', target: '0x01', lqi: 20, relationship: 1 });
    hass.states[SENSOR] = partial;
    const root = await mount(hass);
    expect(root.querySelector('.partial')?.textContent).toContain('Incomplete answer');
    expect(root.querySelector('section')?.textContent).toContain('Plug answered only in part');
    card.hass = { ...hass, states: { ...hass.states, [SENSOR]: map(NOW) } };
    await settle();
    expect(content()).not.toContain('only in part');
  });

  it('ROW-1 ROW-2 shows the kind of device and colours the battery by its level', async () => {
    const { hass } = fakeHass({
      callWS: async <T>() =>
        ['sensor.temperature', 'sensor.battery'].map((entity_id) => ({
          entity_id,
          device_id: 'd2',
          unique_id: entity_id,
          disabled_by: null,
          hidden_by: null,
          entity_category: entity_id === 'sensor.battery' ? 'diagnostic' : null,
        })) as T,
    });
    hass.devices.d2 = { id: 'd2', identifiers: [['mqtt', 'zigbee2mqtt_0x03']] };
    hass.states['sensor.temperature'] = {
      state: '20',
      attributes: { device_class: 'temperature' },
    };
    hass.states['sensor.battery'] = {
      state: '15',
      attributes: { device_class: 'battery', unit_of_measurement: '%' },
    };
    const root = await mount(hass);
    const icon = root.querySelector('section .icon ha-icon') as HTMLElement & { icon: string };
    expect(icon.icon).toBe('mdi:thermometer');
    expect(root.querySelector('section .battery.poor')?.textContent).toContain('15');
  });

  it('ROW-6 colours the bars by the own link, not by that of the parent router', async () => {
    const poorRouter = map(NOW);
    poorRouter.attributes.links = [
      { source: '0x01', target: '0x00', lqi: 20, relationship: 2 },
      { source: '0x02', target: '0x01', lqi: 60, relationship: 1 },
      { source: '0x03', target: '0x01', lqi: 160, relationship: 1 },
    ];
    const { hass } = fakeHass();
    hass.states[SENSOR] = { ...hass.states[SENSOR], ...poorRouter } as never;
    const card = document.createElement('zigbee-tree-card') as ZigbeeTreeCard;
    card.setConfig({});
    card.hass = hass;
    document.body.append(card);
    await card.updateComplete;
    const colours = ['poor', 'weak', 'good'].map((level) => {
      const bar = card.shadowRoot?.querySelector(`.link.${level} .bars i.on`);
      return bar && getComputedStyle(bar).backgroundColor;
    });
    expect(new Set(colours).size).toBe(3);
  });

  it('SRC-1 receives the map directly if only a leftover of the map sensor exists', async () => {
    const { hass } = fakeHass();
    hass.states[SENSOR] = { state: 'unavailable', attributes: { restored: true } } as never;
    hass.user = { is_admin: true } as never;
    const subscribe = vi.spyOn(hass.connection, 'subscribeMessage');
    const card = document.createElement('zigbee-tree-card') as ZigbeeTreeCard;
    card.setConfig({});
    card.hass = hass;
    document.body.append(card);
    await card.updateComplete;
    expect(subscribe).toHaveBeenCalledOnce();
  });

  it('TREE-3 A11Y-1 collapses a branch and keeps the focus', async () => {
    await mount(fakeHass().hass);
    const button = query('[data-focus="t:0x01"]') as HTMLButtonElement;
    expect(button.getAttribute('aria-label')).toBe('Collapse Plug');
    button.focus();
    button.click();
    await settle();
    expect(button.getAttribute('aria-expanded')).toBe('false');
    expect(card.shadowRoot?.activeElement).toBe(button);
    expect(content()).not.toContain(EVIL);
  });

  it('A11Y-2 has touch targets of at least 44 px and no scrolling at 320 px', async () => {
    document.body.style.width = '320px';
    const root = await mount(fakeHass().hass);
    const check = () => {
      let checked = 0;
      for (const button of root.querySelectorAll('button, select, input')) {
        if (button.closest('dialog:not([open])')) continue;
        const box = button.getBoundingClientRect();
        expect(Math.min(box.width, box.height)).toBeGreaterThanOrEqual(44);
        checked++;
      }
      return checked;
    };
    const closed = check();
    for (const name of ['problems', 'filters']) {
      query(`.open-${name}`)?.click();
      query(`dialog.${name} .problem`)?.click();
      await settle();
      expect(check()).toBeGreaterThan(closed);
      const panel = query(`dialog.${name}`) as HTMLDialogElement;
      expect(panel.querySelector('.body')?.scrollWidth).toBeLessThanOrEqual(panel.clientWidth);
      panel.close();
    }
    expect(query('.affected button')).not.toBeNull();
    query('button.main')?.click();
    await settle();
    expect(query<HTMLDialogElement>('dialog.details')?.open).toBe(true);
    check();
    expect(card.scrollWidth).toBeLessThanOrEqual(320);
    document.body.style.width = '';
  });

  it('LAY-1 stays readable at 320 px with nine levels', async () => {
    document.body.style.width = '320px';
    const deep = map(NOW - 60_000);
    const id = (n: number) => `0x${n + 10}`;
    const name = (n: number) => `Greenhouse ventilation plug number ${n}`;
    const routers = [1, 2, 3, 4, 5, 6, 7, 8];
    deep.attributes.nodes = [
      { id: id(0), name: 'Coordinator', type: 'Coordinator' },
      ...routers.map((n) => ({ id: id(n), name: name(n), type: 'Router', last_seen: NOW })),
      { id: '0x99', name: name(9), type: 'EndDevice', last_seen: NOW - 12 * 60_000 },
    ];
    deep.attributes.links = [
      ...routers.map((n) => ({ source: id(n), target: id(n - 1), lqi: 170, relationship: 2 })),
      { source: '0x99', target: id(8), lqi: 90, relationship: 1 },
    ];
    const { hass } = fakeHass();
    hass.states[SENSOR] = deep;
    const root = await mount(hass);
    const rows = [...root.querySelectorAll('.row')];
    expect(rows).toHaveLength(10);
    for (const row of rows.slice(1)) {
      const box = (selector: string) => row.querySelector(selector)?.getBoundingClientRect();
      const link = box('.link')?.left ?? 0;
      expect(box('.label')?.width).toBeGreaterThan(80);
      for (const part of row.querySelectorAll('.label, .meta > span:not(.sr)')) {
        expect(part.getBoundingClientRect().right).toBeLessThanOrEqual(link);
      }
    }
    // The indent stops after four levels. Screen readers hear how deep it is.
    expect(rows.map((row) => /Level \d/.exec(row.textContent ?? '')?.[0])).toEqual([
      ...Array(5).fill(undefined),
      ...['Level 5', 'Level 6', 'Level 7', 'Level 8', 'Level 9'],
    ]);
    document.body.style.width = '';
  });

  const openDetails = async (id: string): Promise<HTMLDialogElement> => {
    query(`[data-focus="m:${id}"]`)?.click();
    await settle();
    return query('dialog.details') as HTMLDialogElement;
  };
  const action = (dialog: HTMLElement, text: string): HTMLButtonElement | undefined =>
    [...dialog.querySelectorAll('button')].find((button) => button.textContent?.includes(text));

  it('ROW-5 DET-1 shows the details of a device and leads to its entity', async () => {
    const { hass } = fakeHass({ areas: { hall: { name: 'Hall' } } });
    hass.devices.d1 = {
      id: 'd1',
      identifiers: [['mqtt', 'zigbee2mqtt_0x01']],
      manufacturer: 'Acme',
      model: 'Plug',
      area_id: 'hall',
    };
    await mount(hass);
    const dialog = await openDetails('0x01');
    expect(dialog.open).toBe(true);
    const text = dialog.textContent?.replace(/\s+/g, ' ');
    for (const part of ['Hall', 'Acme Plug', 'Coordinator', '200 (good)', 'probably busy']) {
      expect(text).toContain(part);
    }
    // Only administrators can open the device page.
    expect(action(dialog, 'Device page')).toBeUndefined();
    const opened = vi.fn();
    card.addEventListener('hass-more-info', (event) => opened((event as CustomEvent).detail));
    action(dialog, 'More info')?.click();
    await settle();
    expect(opened).toHaveBeenCalledWith({ entityId: 'switch.plug' });
    expect(dialog.open).toBe(false);
  });

  it('DET-1 shows the way as a tree, from the coordinator down to the device', async () => {
    document.body.style.width = '320px';
    await mount(fakeHass().hass);
    const dialog = await openDetails('0x02');
    const stops = [...dialog.querySelectorAll('.way li')];
    const name = (id: string) =>
      query(`[data-focus="m:${id}"] .label`)?.textContent?.trim() ?? 'missing';
    expect(stops.map((stop) => stop.textContent?.trim())).toEqual([
      'Coordinator',
      name('0x01'),
      name('0x02'),
    ]);
    const [first, second] = stops.map((stop) => stop.getBoundingClientRect());
    const left = stops.map((stop) => stop.querySelector('ha-icon')?.getBoundingClientRect().left);
    expect(left.map((x) => (x ?? 0) - (left[0] ?? 0))).toEqual([0, 24, 48]);
    expect(second?.top).toBeGreaterThanOrEqual(first?.bottom ?? Number.NaN);
    // Below its name and not beside it, so that long names have room.
    const title = dialog.querySelector('.wide dt')?.getBoundingClientRect();
    expect(first?.top).toBeGreaterThanOrEqual(title?.bottom ?? Number.NaN);
    document.body.style.width = '';
  });

  it('A11Y-9 stays open if it was reopened right after closing', async () => {
    await mount(fakeHass().hass);
    const dialog = await openDetails('0x01');
    // The browser reports the closing later.
    const closed = new Promise((resolve) =>
      dialog.addEventListener('close', resolve, { once: true }),
    );
    dialog.close();
    query('[data-focus="m:0x01"]')?.click();
    await card.updateComplete;
    await closed;
    await settle();
    expect(dialog.open).toBe(true);
  });

  it('DET-1 opens the device page and collapses the branch', async () => {
    await mount(fakeHass({ user: { is_admin: true } }).hass);
    const before = location.href;
    const changed = vi.fn();
    window.addEventListener('location-changed', changed, { once: true });
    action(await openDetails('0x01'), 'Device page')?.click();
    const path = location.pathname;
    history.replaceState(null, '', before);
    expect(path).toBe('/config/devices/device/d1');
    expect(changed).toHaveBeenCalled();
    await settle();
    action(await openDetails('0x01'), 'Collapse branch')?.click();
    await settle();
    expect(query('[data-focus="m:0x02"]')).toBeNull();
  });

  it('DET-1 shows devices without a route or an entity', async () => {
    await mount(fakeHass().hass);
    const dialog = await openDetails('0x03');
    expect(dialog.textContent).toContain('No route reported');
    expect(action(dialog, 'More info')).toBeUndefined();
    expect(action(dialog, 'branch')).toBeUndefined();
  });

  it('DET-3 shows the last battery level of an unavailable device', async () => {
    const entity = {
      entity_id: 'sensor.battery',
      device_id: 'd1',
      unique_id: 'b',
      disabled_by: null,
      hidden_by: null,
      entity_category: null,
    };
    const states = [
      { s: '8', lu: 1 },
      { s: 'unavailable', lu: NOW / 1000 - 3 * 86_400 },
    ];
    const { hass } = fakeHass({
      callWS: async <T>({ type }: { type: string }) =>
        (type.startsWith('history/') ? { 'sensor.battery': states } : [entity]) as T,
    });
    hass.states['sensor.battery'] = {
      state: 'unavailable',
      attributes: { device_class: 'battery', unit_of_measurement: '%' },
    };
    await mount(hass);
    expect((await openDetails('0x01')).textContent).toMatch(/last 8%, 3 days ago/);
  });

  it('FIND-2 highlights the path until Esc or Clear', async () => {
    const root = await mount(fakeHass().hass);
    const names = (selector: string) =>
      [...root.querySelectorAll(`${selector} .label`)].map((label) => label.textContent);
    const select = async (id: string) => {
      const dialog = await openDetails(id);
      dialog.close();
      // The event arrives after a real task, which fake timers do not cover.
      await vi.waitFor(() => expect(dialog.querySelector('.sheet')).toBeNull());
    };
    await select('0x02');
    expect(names('.row.path')).toEqual(['Coordinator', 'Plug', EVIL]);
    expect(names('.row.selected')).toEqual([EVIL]);
    expect(names('.row.faded')).toEqual(['Lost']);
    // Neither the device nor the nodes above it change their background, also with the focus.
    query('[data-focus="m:0x02"]')?.focus();
    for (const element of root.querySelectorAll('.row, .row button'))
      expect(getComputedStyle(element).backgroundColor).toBe('rgba(0, 0, 0, 0)');
    query('h2')?.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    await settle();
    expect(names('.row.path')).toEqual([]);
    await select('0x03');
    expect(names('.row.path')).toEqual(['Lost']);
    query('[data-focus="clear"]')?.click();
    await settle();
    expect(names('.row.faded')).toEqual([]);
  });

  const labels = (selector = '.row') =>
    [...(card.shadowRoot?.querySelectorAll(`${selector} .label`) ?? [])].map((l) => l.textContent);
  const press = async (selector: string) => {
    query(selector)?.click();
    await settle();
  };

  it('INS-1 FIND-3 FIND-4 an open problem filters the tree', async () => {
    const root = await mount(fakeHass().hass);
    await press('[data-focus="t:0x00"]');
    expect(labels()).toEqual(['Coordinator', 'Lost']);
    await press('[data-focus="s:stale"]');
    // The device and its path, even if the branch was collapsed.
    expect(labels()).toEqual(['Coordinator', 'Plug', EVIL]);
    expect(root.querySelector('.selection')?.textContent).toContain('1 of 3 devices');
    await press('[data-focus="clear"]');
    expect(labels()).toHaveLength(4);
    expect(query('.affected')).toBeNull();
  });

  const panel = () => query('dialog.filters') as HTMLDialogElement;
  const focused = () => card.shadowRoot?.activeElement?.getAttribute('data-focus');
  const type = async (text: string) => {
    const input = query('input') as HTMLInputElement;
    input.value = text;
    input.dispatchEvent(new InputEvent('input'));
    await settle();
  };
  const key = async (target: Element | null, name: string) => {
    target?.dispatchEvent(
      new KeyboardEvent('keydown', { key: name, bubbles: true, cancelable: true }),
    );
    await settle();
  };

  it('FIND-1 FIND-7 searches in the panel and moves on in the bar', async () => {
    await mount(fakeHass({ areas: { hall: { name: 'Hall' } } }).hass);
    await press('.open-filters');
    expect(focused()).toBe('search');
    await type('l');
    expect(labels('.row.match')).toEqual(['Plug', EVIL, 'Lost'].filter((name) => /l/i.test(name)));
    expect(focused()).toBe('search');
    await key(query('input'), 'Enter');
    expect(panel().open).toBe(false);
    // Enter leads to the match that is already selected.
    expect(focused()).toBe('m:0x01');
    expect(query('.count')?.textContent).toMatch(/^1 \/ \d$/);
    const first = labels('.row.selected');
    await press('[data-focus="next"]');
    expect(query('.count')?.textContent).toMatch(/^2 \/ \d$/);
    expect(labels('.row.selected')).not.toEqual(first);
    await press('.open-filters');
    await type('nothing like this');
    expect(query('.filters .result')?.textContent).toBe('0 of 3 devices');
    expect(query('.selection')?.textContent).toContain('No match');
    const show = query('.filters .show') as HTMLElement;
    expect(show.getAttribute('aria-disabled')).toBe('true');
    // A11Y-8: a faded button would fade its focus outline too.
    expect(getComputedStyle(show).opacity).toBe('1');
    await key(query('input'), 'Enter');
    expect(panel().open).toBe(true);
  });

  it('FIND-4 FIND-6 closing the panel keeps search and filters', async () => {
    await mount(fakeHass().hass);
    const close = {
      esc: () => key(query('input'), 'Escape'),
      button: () => press('.filters .close'),
      beside: async () => {
        for (const event of ['pointerdown', 'click'])
          panel().dispatchEvent(new MouseEvent(event, { bubbles: true }));
        await settle();
      },
    };
    for (const how of Object.values(close)) {
      await press('.open-filters');
      expect(panel().open).toBe(true);
      await type('lost');
      if (query('[data-focus="f:end_device"]')?.getAttribute('aria-pressed') !== 'true')
        await press('[data-focus="f:end_device"]');
      await how();
      expect(panel().open).toBe(false);
      expect(focused()).toBe('open-filters');
      expect(query<HTMLInputElement>('input')?.value).toBe('lost');
      expect(query('.open-filters ~ .badge')?.textContent).toBe('2');
      expect(labels()).toEqual(['Coordinator', 'Plug', EVIL, 'Lost']);
      // A later update must not open it again.
      card.hass = { ...(card.hass as HomeAssistant), language: 'de' };
      await settle();
      expect(panel().open).toBe(false);
      card.hass = { ...(card.hass as HomeAssistant), language: 'en' };
      await settle();
    }
    // Without a panel, Esc resets everything.
    await key(query('h2'), 'Escape');
    expect(query('.open-filters ~ .badge')).toBeNull();
    expect(query('.selection')).toBeNull();
  });

  it('FIND-6 a selection of text that ends next to the panel does not close it', async () => {
    await mount(fakeHass().hass);
    await press('.open-filters');
    query('input')?.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true, composed: true }));
    // The browser sends the click to the common ancestor, which is the dialog.
    panel().dispatchEvent(new MouseEvent('click', { bubbles: true }));
    await settle();
    expect(panel().open).toBe(true);
  });

  it('FIND-6 the filter button says how many filters are active', async () => {
    await mount(fakeHass().hass);
    const toggle = query('.open-filters');
    expect(toggle?.getAttribute('aria-label')).toBe('Search and filter');
    expect(toggle?.hasAttribute('aria-describedby')).toBe(false);
    await press('.open-filters');
    await press('[data-focus="f:router"]');
    expect(query('.open-filters ~ .badge')?.textContent).toBe('1');
    expect(query(`#${toggle?.getAttribute('aria-describedby')}`)?.textContent).toBe('1 active');
    query('[data-focus="filters-clear"]')?.focus();
    await press('[data-focus="filters-clear"]');
    expect(query('.open-filters ~ .badge')).toBeNull();
    expect(panel().open).toBe(true);
    expect(focused()).toBe('filters-clear');
  });

  it('FIND-6 has round buttons for problems, scan and filters in this order', async () => {
    const { hass } = fakeHass();
    await mount(hass);
    const names = () =>
      [...(card.shadowRoot?.querySelectorAll('.tools button') ?? [])].map((button) =>
        button.getAttribute('aria-label'),
      );
    expect(names()).toEqual(['Problems', 'Scan', 'Search and filter']);
    expect(query('.tools')?.textContent?.replace(/\s+/g, ' ').trim()).toBe('3 3 problems');
    const boxes = [...(card.shadowRoot?.querySelectorAll('.tools button') ?? [])].map((button) =>
      button.getBoundingClientRect(),
    ) as [DOMRect, DOMRect, DOMRect];
    expect(new Set(boxes.map(({ top }) => top)).size).toBe(1);
    expect(boxes[1].left - boxes[0].right).toBeGreaterThanOrEqual(8);
    const { right } = boxes[2];
    card.setConfig({ show_scan: false });
    await settle();
    expect(names()).toEqual(['Problems', 'Search and filter']);
    expect(query('.open-filters')?.getBoundingClientRect().right).toBeCloseTo(right);
  });

  it('FIND-6 centres the number and the icon in their circles', async () => {
    await mount(fakeHass().hass);
    const centre = ({ left, right, top, bottom }: DOMRect) => [
      (left + right) / 2,
      (top + bottom) / 2,
    ];
    const near = (inner: DOMRect, outer: DOMRect) => {
      const [x = 0, y = 0] = centre(outer);
      const [left = 0, top = 0] = centre(inner);
      // Half a pixel can come from the height of the font.
      expect(Math.abs(left - x)).toBeLessThanOrEqual(0.5);
      expect(Math.abs(top - y)).toBeLessThanOrEqual(0.5);
    };
    const badge = query('.open-problems ~ .badge') as HTMLElement;
    const text = document.createRange();
    text.selectNodeContents(badge);
    near(text.getBoundingClientRect(), badge.getBoundingClientRect());
    // A circle for one digit.
    expect(badge.offsetWidth).toBe(badge.offsetHeight);
    const button = query('.open-problems') as HTMLElement;
    const icon = button.querySelector('ha-icon') as HTMLElement;
    near(icon.getBoundingClientRect(), button.getBoundingClientRect());
  });

  it('FIND-8 a problem and the filters replace each other, and a scan resets both', async () => {
    await mount(fakeHass().hass);
    await press('.open-filters');
    await type('lost');
    await press('[data-focus="f:end_device"]');
    await press('.filters .close');
    await press('.open-problems');
    expect(query('.problems .note')?.textContent).toContain('replaces the search and filters');
    await press('[data-focus="s:stale"]');
    expect(labels()).toEqual(['Coordinator', 'Plug', EVIL]);
    expect(query<HTMLInputElement>('input')?.value).toBe('');
    expect(query('[data-focus="f:end_device"]')?.getAttribute('aria-pressed')).toBe('false');
    expect(query('.problems .note')).toBeNull();
    await press('.problems .close');
    expect(focused()).toBe('open-problems');
    expect(query('#problems-count')?.textContent).toBe('3 problems and 1 active');

    await press('.open-filters');
    expect(query('.filters .note')?.textContent).toContain('replaces the chosen problem');
    // The numbers do not count with the problem, because a tap replaces it.
    expect(query('[data-focus="f:router"]')?.textContent?.trim()).toBe('1 router');
    await press('[data-focus="f:router"]');
    expect(query('.affected')).toBeNull();
    expect(labels()).toEqual(['Coordinator', 'Plug']);
    await press('.filters .close');
    await press('.open-problems');
    await press('[data-focus="s:stale"]');
    await press('.problems .close');
    await press('.open-filters');
    await type('lost');
    expect(query('.affected')).toBeNull();
    expect(labels('.row.selected')).toEqual(['Lost']);
    await press('.filters .close');

    await press('.scan');
    expect(query('.selection')).toBeNull();
    expect(labels()).toHaveLength(4);
    expect(query('.time')?.textContent).toContain('Scanning');
  });

  it('FIND-6 the focus finds a place if the last problem is solved meanwhile', async () => {
    const { hass } = fakeHass();
    await mount(hass);
    await press('.open-problems');
    const healthy = map(NOW);
    healthy.attributes.nodes = healthy.attributes.nodes.slice(0, 2);
    for (const node of healthy.attributes.nodes) node.failed = [];
    card.hass = { ...hass, states: { ...hass.states, [SENSOR]: healthy } };
    await settle();
    expect(query('dialog.problems')?.textContent).toContain('No problems found');
    await press('.problems .close');
    expect(focused()).toBe('open-filters');
  });

  it('FIND-7 counts what is left and leads to it', async () => {
    await mount(fakeHass().hass);
    await press('.open-filters');
    expect(query('.filters .result')?.textContent).toBe('3 of 3 devices');
    // Without a filter there is nothing to lead to.
    await press('.filters .show');
    expect(focused()).toBe('open-filters');
    await press('.open-problems');
    await press('[data-focus="s:stale"]');
    await press('[data-focus="t:0x00"]');
    expect(query('.problems .result')?.textContent).toBe('1 of 3 devices');
    expect(query('.problems .show')?.textContent?.trim()).toBe('Show 1 device');
    await press('.problems .show');
    expect(query<HTMLDialogElement>('dialog.problems')?.open).toBe(false);
    expect(focused()).toBe('m:0x02');
    expect(labels('.row.selected')).toEqual([]);
  });

  it('A11Y-4 closes the panel if the card leaves the page', async () => {
    await mount(fakeHass().hass);
    await press('.open-filters');
    const { parentElement } = card;
    card.remove();
    parentElement?.append(card);
    await settle();
    expect(panel().open).toBe(false);
    await openDetails('0x01');
    expect(panel().open).toBe(false);
  });

  it('FIND-3 combines filters and says if nothing is left', async () => {
    await mount(fakeHass().hass);
    await press('.open-filters');
    expect(
      [...(card.shadowRoot?.querySelectorAll('.filter') ?? [])].map((b) => b.textContent?.trim()),
    ).toEqual(['1 router', '2 end devices', '1 weak link', 'Most hops (2)']);
    await press('[data-focus="f:end_device"]');
    expect(query('.selection')?.textContent).toContain('2 of 3 devices');
    await press('[data-focus="f:router"]');
    expect(query('[data-focus="f:end_device"]')?.getAttribute('aria-pressed')).toBe('false');
    expect(labels()).toEqual(['Coordinator', 'Plug']);
    // The only weak link belongs to an end device.
    const weak = query('[data-focus="f:weak"]') as HTMLButtonElement;
    expect(weak.textContent?.trim()).toBe('0 weak links');
    expect(weak.getAttribute('aria-disabled')).toBe('true');
    expect(getComputedStyle(weak).opacity).toBe('1');
    await press('[data-focus="filters-clear"]');
    expect(labels()).toHaveLength(4);
  });

  it('FIND-5 filters by area and kind of device', async () => {
    const { hass } = fakeHass({ areas: { hall: { name: 'Hall' } } });
    hass.devices.d1 = { ...(hass.devices.d1 as { id: string; identifiers: [] }), area_id: 'hall' };
    await mount(hass);
    await press('.open-filters');
    const choose = async (name: string, value: string) => {
      const select = query(`[data-focus="d:${name}"]`) as HTMLSelectElement;
      select.value = value;
      select.dispatchEvent(new Event('change'));
      await settle();
      return [...select.options].map((option) => option.textContent?.trim().replace(/\s+/g, ' '));
    };
    expect(await choose('area', 'Hall')).toEqual(['All areas', 'Hall (1)', 'No area (2)']);
    expect(labels()).toEqual(['Coordinator', 'Plug']);
    expect(await choose('kind', '')).toEqual([
      'All device types',
      'Plugs and switches (1)',
      'Other (0)',
    ]);
    expect(content()).toContain('No device passes these filters');
    await choose('area', '*');
    expect(labels()).toEqual(['Coordinator', 'Plug', EVIL, 'Lost']);
    await choose('kind', 'plug');
    expect(labels()).toEqual(['Coordinator', 'Plug']);
    await press('[data-focus="clear"]');
    expect((query('[data-focus="d:kind"]') as HTMLSelectElement).value).toBe('*');
    expect(labels()).toHaveLength(4);
  });

  it('PERF-1 does not re-render on unrelated state changes', async () => {
    const { hass } = fakeHass();
    await mount(hass);
    const render = vi.spyOn(card as unknown as { render(): unknown }, 'render');
    card.hass = { ...hass, states: { ...hass.states, 'sun.sun': { state: 'x', attributes: {} } } };
    await settle();
    expect(render).not.toHaveBeenCalled();
    card.hass = {
      ...hass,
      states: { ...hass.states, 'switch.plug': { state: 'unavailable', attributes: {} } },
    };
    await settle();
    expect(render).toHaveBeenCalled();
    expect(content()).toContain('Unavailable');
  });

  it('MAP-2 MAP-4 SAFE-1 scans only on request and stops at the new map', async () => {
    const { hass, callService } = fakeHass();
    await mount(hass);
    await vi.advanceTimersByTimeAsync(600_000);
    expect(callService).not.toHaveBeenCalled();
    (query('.scan') as HTMLButtonElement).click();
    (query('.scan') as HTMLButtonElement).click();
    await settle();
    expect(callService.mock.calls).toEqual([['input_button', 'press', { entity_id: BUTTON }]]);
    expect(query('.scan')?.getAttribute('aria-disabled')).toBe('true');
    card.hass = { ...hass, states: { ...hass.states, [SENSOR]: map(NOW + 700_000) } };
    await settle();
    expect(query('.scan')?.getAttribute('aria-disabled')).toBe('false');
    expect(query('[role="status"] p')).toBeNull();
  });

  it('MAP-3 keeps the tree after a timeout', async () => {
    await mount(fakeHass().hass);
    (query('.scan') as HTMLButtonElement).click();
    await vi.advanceTimersByTimeAsync(180_000);
    await settle();
    expect(content()).toContain('No new map arrived');
    expect(content()).toContain('Plug');
  });

  it('SRC-2 shows an error when the call is rejected', async () => {
    const callService = vi.fn().mockRejectedValue(new Error('unauthorized'));
    await mount(fakeHass({ callService }).hass);
    (query('.scan') as HTMLButtonElement).click();
    await settle();
    expect(content()).toContain('could not be started');
  });

  it('MAP-9 reports a lost connection', async () => {
    const { hass } = fakeHass();
    await mount(hass);
    (query('.scan') as HTMLButtonElement).click();
    card.hass = { ...hass, connected: false };
    await settle();
    expect(content()).toContain('connection was lost');
  });

  it('SRC-2 offers no Scan without button and rights, or if switched off', async () => {
    const { hass } = fakeHass();
    const states = { [SENSOR]: hass.states[SENSOR] };
    await mount({ ...hass, states });
    expect(query('.scan')).toBeNull();
    card.remove();
    await mount(hass, { show_scan: false });
    expect(query('.scan')).toBeNull();
  });

  it('SRC-1 SAFE-1 lets administrators scan without the package', async () => {
    let send: (message: { payload: string }) => void = () => {};
    const unsubscribe = vi.fn();
    const { hass, callService } = fakeHass({ states: {}, user: { is_admin: true } });
    hass.connection.subscribeMessage = (async (callback: typeof send) => {
      send = callback;
      return unsubscribe;
    }) as typeof hass.connection.subscribeMessage;
    await mount(hass);
    expect(content()).toContain('No map yet');
    (query('.scan') as HTMLButtonElement).click();
    await settle();
    expect(callService.mock.calls.map((call) => call.slice(0, 2))).toEqual([['mqtt', 'publish']]);
    const value = { nodes: [{ ieeeAddr: '0x00', type: 'Coordinator' }], links: [] };
    send({ payload: JSON.stringify({ status: 'ok', data: { type: 'raw', value } }) });
    await settle();
    expect(content()).toContain('Coordinator');
    expect(query('.scan')?.getAttribute('aria-disabled')).toBe('false');
    card.remove();
    expect(unsubscribe).toHaveBeenCalled();
  });

  it('ROW-4 does not call devices stale only because the map is old', async () => {
    const { hass } = fakeHass();
    const old = map(NOW - 48 * 3_600_000);
    for (const node of old.attributes.nodes) node.last_seen = NOW - 49 * 3_600_000;
    hass.states[SENSOR] = old;
    await mount(hass);
    expect(content()).not.toContain('not seen lately');
    expect(content()).not.toContain('Not seen for a long time');
  });

  it('DET-1 stays closed after collapsing the branch', async () => {
    await mount(fakeHass().hass);
    const dialog = await openDetails('0x01');
    action(dialog, 'Collapse branch')?.click();
    await settle();
    expect(dialog.open).toBe(false);
  });

  it('DET-1 closes the details if the card leaves the page', async () => {
    await mount(fakeHass().hass);
    await openDetails('0x01');
    card.remove();
    document.body.append(card);
    await settle();
    expect(query<HTMLDialogElement>('dialog.details')?.open).toBe(false);
  });

  it('DET-1 closes the details of a device that a new map no longer contains', async () => {
    const { hass } = fakeHass();
    await mount(hass);
    const dialog = await openDetails('0x03');
    const next = map(NOW);
    next.attributes.nodes = next.attributes.nodes.filter(({ id }) => id !== '0x03');
    card.hass = { ...hass, states: { ...hass.states, [SENSOR]: next } };
    await settle();
    expect(dialog.open).toBe(false);
    expect(query('.selection')).toBeNull();
  });

  it('TREE-5 MAP-6 offers a scan if the map stored in the browser is damaged', async () => {
    for (const nodes of [[null], [{ id: '0x00', type: 'coordinator' }], [{ name: 'x' }]]) {
      card?.remove();
      localStorage.setItem(
        'zigbee-tree-card:map:zigbee2mqtt',
        JSON.stringify({ scannedAt: NOW, nodes, links: [] }),
      );
      const { hass } = fakeHass({ user: { is_admin: true } });
      hass.states = {};
      await mount(hass);
      expect(content()).toContain('No map yet');
    }
  });

  it('TREE-5 DET-1 shows the details despite an impossible time', async () => {
    const { hass } = fakeHass();
    const broken = map(NOW);
    (broken.attributes.nodes[1] as { last_seen: number }).last_seen = 1e20;
    hass.states[SENSOR] = broken;
    await mount(hass);
    query('[data-focus="m:0x01"]')?.click();
    await settle();
    expect(query('.details h2')?.textContent).toBe('Plug');
  });

  it('SRC-1 withdraws the MQTT warning once a scan could subscribe', async () => {
    const { hass } = fakeHass({ states: {}, user: { is_admin: true } });
    hass.connection.subscribeMessage = vi
      .fn()
      .mockRejectedValueOnce(new Error('not ready'))
      .mockResolvedValue(() => {});
    await mount(hass);
    expect(content()).toContain('Could not listen');
    await press('.scan');
    expect(content()).not.toContain('Could not listen');
  });

  it('ROW-2 loads the entity registry again after a lost connection', async () => {
    const { hass } = fakeHass();
    const load = vi.fn().mockRejectedValueOnce(new Error('lost')).mockImplementation(hass.callWS);
    await mount({ ...hass, callWS: load });
    expect(load).toHaveBeenCalledOnce();
    card.hass = { ...hass, callWS: load, connected: false };
    await settle();
    expect(load).toHaveBeenCalledOnce();
    card.hass = { ...hass, callWS: load };
    await settle();
    expect(load).toHaveBeenCalledTimes(2);
  });

  it('MAP-6 explains a missing package or entity', async () => {
    await mount(fakeHass({ states: {} }).hass);
    expect(content()).toContain('An administrator can install it');
    card.remove();
    await mount(fakeHass().hass, { entity: 'sensor.nope' });
    expect(content()).toContain('sensor.nope was not found');
  });

  it('MAP-8 I18N-1 flags an old map in German', async () => {
    const { hass } = fakeHass({ language: 'de' });
    hass.states[SENSOR] = map(NOW - 8 * 86_400_000);
    await mount(hass);
    expect(content()).toContain('älter als 7 Tage');
  });

  it('LAY-1 offers the editor form and card metadata', async () => {
    await mount(fakeHass().hass);
    const form = ZigbeeTreeCard.getConfigForm();
    expect(form.computeLabel({ name: 'entity' })).toBe('Map sensor');
    expect(ZigbeeTreeCard.getStubConfig()).toEqual({});
    expect(card.getCardSize()).toBeGreaterThan(3);
    expect(card.getGridOptions().rows).toBe('auto');
    expect(() => card.setConfig({ base_topic: '#' })).toThrow();
  });
});
