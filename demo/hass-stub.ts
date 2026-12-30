/** A fake Home Assistant with an invented home, for development and screenshots. */
import '../src/zigbee-tree-card';
import type { HassDevice, HassEntity, HomeAssistant, RegistryEntry } from '../src/ha/types';

// Simple shapes instead of the Material Design Icons.
const SHAPES: Record<string, string> = {
  'mdi:usb-flash-drive': 'M9 2h6v6H9zM7 9h10v13H7z',
  'mdi:router-wireless': 'M3 14h18v7H3zM6 6h2v7H6zM16 6h2v7h-2z',
  'mdi:chevron-down': 'M5 8l7 8 7-8z',
  'mdi:chevron-right': 'M8 5l8 7-8 7z',
  'mdi:alert': 'M12 3l10 18H2z',
  'mdi:alert-outline': 'M12 2L1 21h22zm0 4l7.5 13h-15zm-1 4h2v4h-2zm0 5h2v2h-2z',
  'mdi:filter-outline':
    'M3 3h18v2.4L15 12.6V21l-6-3v-5.4L3 5.4zM5.8 5l5.2 6.6v5.2l2 1v-6.2L18.2 5z',
  'mdi:chevron-up': 'M5 16l7-8 7 8z',
  'mdi:checkbox-blank-outline': 'M3 3v18h18V3zm2 2h14v14H5z',
  'mdi:checkbox-marked': 'M3 3v18h18V3zm7 14l-5-5 1.4-1.4 3.6 3.6 7.6-7.6L19 8z',
  'mdi:check-circle-outline': 'M4 12l2-2 4 4 8-8 2 2-10 10z',
  'mdi:close': 'M5 7l2-2 5 5 5-5 2 2-5 5 5 5-2 2-5-5-5 5-2-2 5-5z',
  'mdi:cog': 'M10 3h4v3l3-1 2 3-2 2v4l2 2-2 3-3-1v3h-4v-3l-3 1-2-3 2-2v-4L5 8l2-3 3 1z',
  'mdi:refresh': 'M12 4a8 8 0 1 0 8 8h-3a5 5 0 1 1-5-5v3l6-4.5L12 1z',
  'mdi:help-circle-outline': 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zm-1 4h2v7h-2zm0 8h2v2h-2z',
  'mdi:information-outline': 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zm-1 4h2v2h-2zm0 4h2v6h-2z',
};
Object.assign(SHAPES, {
  'mdi:power-plug': 'M8 3h2v5h4V3h2v5h2v5l-4 4v4h-4v-4l-4-4V8h2z',
  'mdi:thermometer': 'M10 3h4v10.5a5 5 0 1 1-4 0z',
  'mdi:thermostat':
    'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zm0 3a6 6 0 1 1 0 12 6 6 0 0 1 0-12zm-1 1h2v6h-2z',
  'mdi:window-closed-variant': 'M4 3h16v18H4zm2 2v14h5V5zm7 0v14h5V5z',
  'mdi:door': 'M6 3h12v18H6zm8 8v2h2v-2z',
  'mdi:lightbulb': 'M12 2a7 7 0 0 0-4 12.7V17h8v-2.3A7 7 0 0 0 12 2zM9 19h6v2H9z',
});
const BATTERY = 'M9 2h6v2h3v18H6V4h3z';

class StubIcon extends HTMLElement {
  set icon(value: string) {
    const path = SHAPES[value] ?? BATTERY;
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('width', '100%');
    svg.setAttribute('height', '100%');
    // As in Home Assistant: larger text around an icon does not move it.
    svg.style.display = 'block';
    const shape = document.createElementNS(svg.namespaceURI, 'path');
    shape.setAttribute('d', path);
    shape.setAttribute('fill', 'currentColor');
    svg.append(shape);
    this.replaceChildren(svg);
  }

  connectedCallback(): void {
    this.style.display = 'inline-block';
    this.style.width = this.style.height = 'var(--mdc-icon-size, 24px)';
    const name = this.getAttribute('icon');
    if (name) this.icon = name;
  }
}

class StubCard extends HTMLElement {
  connectedCallback(): void {
    this.style.background = 'var(--card-background-color)';
    this.style.borderRadius = '12px';
    this.style.border = '1px solid var(--divider-color)';
  }
}

customElements.define('ha-icon', StubIcon);
customElements.define('ha-card', StubCard);

const params = new URLSearchParams(location.search);
const now = Date.now();
const MINUTE = 60_000;
const ieee = (n: number): string => `0x00124b00000000${n.toString().padStart(2, '0')}`;

interface Device {
  n: number;
  name: string;
  type: 'coordinator' | 'router' | 'end_device';
  parent?: number;
  lqi?: number;
  /** Minutes ago. */
  seen?: number;
  battery?: number;
  failed?: boolean;
}

const r = (n: number, name: string, parent: number, lqi: number, more = {}): Device => ({
  n,
  name,
  type: 'router',
  parent,
  lqi,
  seen: 2,
  ...more,
});
const e = (n: number, name: string, parent: number, lqi: number, battery: number, seen = 12) => ({
  n,
  name,
  type: 'end_device' as const,
  parent,
  lqi,
  battery,
  seen,
});

const HOME: Device[] = [
  { n: 0, name: 'Coordinator', type: 'coordinator' },
  r(1, 'Living room plug', 0, 182),
  r(2, 'Laundry plug', 0, 141),
  r(3, 'Conservatory repeater', 0, 88),
  r(4, 'Office desk plug', 1, 120),
  r(5, 'Garden shed socket', 3, 24, { failed: true }),
  r(6, 'Workshop light', 2, 163),
  e(7, 'Living room thermostat left', 1, 156, 87),
  e(8, 'Living room thermostat right', 1, 74, 64),
  e(9, 'Bedroom window contact', 3, 96, 100),
  e(10, 'Bathroom climate sensor with a very long name', 3, 41, 18, 40),
  e(11, 'Utility room sensor', 2, 19, 55),
  e(12, 'Kitchen window contact', 2, 110, 92),
  e(13, 'Office climate sensor', 4, 133, 71),
  e(14, 'Attic sensor', 4, 52, 9, 4 * 24 * 60),
  e(15, 'Guest room sensor', 5, 45, 80),
  e(16, 'Kitchen thermostat', 6, 170, 58),
  { n: 17, name: 'Basement button', type: 'end_device', battery: 33, seen: 9 * 60 },
  e(18, 'Shed door contact', 5, 63, 47),
  e(19, 'Cellar climate sensor', 3, 35, 66),
];

/** Domain and device class of the main entity. */
function entityFor({ name, type }: Device): [string, string?] {
  if (name.includes('light')) return ['light'];
  if (type === 'router') return ['switch'];
  if (name.includes('thermostat')) return ['climate'];
  if (name.includes('window')) return ['binary_sensor', 'window'];
  if (name.includes('door')) return ['binary_sensor', 'door'];
  if (name.includes('button')) return ['event'];
  return ['sensor', 'temperature'];
}

const attributes = () => ({
  schema: 1,
  nodes: HOME.map((d) => ({
    id: ieee(d.n),
    name: d.name,
    type: d.type === 'coordinator' ? 'Coordinator' : d.type === 'router' ? 'Router' : 'EndDevice',
    last_seen: d.seen === undefined ? null : now - d.seen * MINUTE,
    failed: d.failed ? ['lqi'] : [],
  })),
  links: HOME.filter((d) => d.parent !== undefined).map((d) => ({
    source: ieee(d.n),
    target: ieee(d.parent as number),
    lqi: d.lqi,
    relationship: d.type === 'end_device' ? 1 : 2,
  })),
});

/** The garden shed has lost power: its socket and the two sensors behind it. */
const OFFLINE = [5, 15, 18];

const states: Record<string, HassEntity> = {
  'input_button.zigbee_map_scan': { state: 'unknown', attributes: {} },
  'sensor.zigbee_network_map':
    params.get('state') === 'empty'
      ? { state: 'unknown', attributes: {} }
      : { state: new Date(now - 26 * MINUTE).toISOString(), attributes: attributes() },
};
const devices: Record<string, HassDevice> = {};
/** The first word of a name is its area. */
const areaOf = (d: Device): string => d.name.split(' ')[0] as string;
const registry: RegistryEntry[] = [];

for (const d of HOME.filter((device) => device.type !== 'coordinator')) {
  const id = `device_${d.n}`;
  devices[id] = {
    id,
    identifiers: [['mqtt', `zigbee2mqtt_${ieee(d.n)}`]],
    manufacturer: 'Invented',
    model: d.type === 'router' ? 'Smart plug' : 'Sensor',
    area_id: areaOf(d),
  };
  const add = (entity: string, state: string, attrs = {}, category: string | null = null) => {
    states[entity] = {
      state: OFFLINE.includes(d.n) ? 'unavailable' : state,
      attributes: attrs,
    };
    registry.push({
      entity_id: entity,
      device_id: id,
      unique_id: `${ieee(d.n)}_${entity}`,
      disabled_by: null,
      hidden_by: null,
      entity_category: category,
    });
  };
  const [domain, deviceClass] = entityFor(d);
  add(`${domain}.demo_${d.n}`, 'on', deviceClass ? { device_class: deviceClass } : {});
  if (d.battery !== undefined) {
    add(
      `sensor.demo_${d.n}_battery`,
      String(d.battery),
      { device_class: 'battery', unit_of_measurement: '%' },
      'diagnostic',
    );
  }
}

const theme = params.get('theme') ?? 'light';
const language = params.get('lang') ?? 'en';
document.documentElement.dataset.theme = theme;
document.documentElement.lang = language;

const card = document.createElement('zigbee-tree-card') as HTMLElement & {
  hass: HomeAssistant;
  setConfig(config: unknown): void;
};

const hass: HomeAssistant = {
  states,
  devices,
  areas: Object.fromEntries(HOME.map((d) => [areaOf(d), { name: areaOf(d) }])),
  user: { is_admin: true },
  connected: true,
  locale: { language },
  connection: {
    subscribeMessage: async () => () => {},
    subscribeEvents: async () => () => {},
  },
  callWS: async <T>({ type, entity_ids }: { type: string; entity_ids?: unknown }) => {
    if (type === 'config/entity_registry/list') return registry as T;
    const lost = { s: 'unavailable', lu: (now - 95 * MINUTE) / 1000 };
    return { [String(entity_ids)]: [{ s: '47', lu: 0 }, lost] } as T;
  },
  callService: async (domain, service) => {
    console.log('callService', domain, service);
    setTimeout(() => {
      card.hass = {
        ...hass,
        states: {
          ...states,
          'sensor.zigbee_network_map': {
            state: new Date().toISOString(),
            attributes: attributes(),
          },
        },
      };
    }, 2000);
  },
};

card.setConfig({ type: 'custom:zigbee-tree-card' });
card.hass = hass;
const frame = document.getElementById('frame') as HTMLElement;
const width = Number(params.get('width'));
if (width > 0) frame.style.maxWidth = `${width}px`;
frame.append(card);
card.addEventListener('hass-more-info', (event) => console.log((event as CustomEvent).detail));
