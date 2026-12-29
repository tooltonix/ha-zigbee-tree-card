import type { HassDevice, HassEntity, HomeAssistant, RegistryEntry } from './types';

export type DeviceKind =
  | 'thermostat'
  | 'lock'
  | 'cover'
  | 'fan'
  | 'light'
  | 'smoke'
  | 'water'
  | 'motion'
  | 'window'
  | 'door'
  | 'plug'
  | 'thermometer';

/** A measured value, for example 20.5 °C. */
export interface Reading {
  value: number;
  unit: string;
}

export interface DeviceData {
  temperature: Reading | null;
  humidity: Reading | null;
  /** What the device is, judged by its entities. */
  kind: DeviceKind | null;
  battery: number | null;
  batteryEntity: string | null;
  /** There is a battery level, even if it is unknown right now. */
  hasBattery: boolean;
  lqi: number | null;
  /** Milliseconds since the epoch. */
  lastSeen: number | null;
  unavailable: boolean;
  mainEntity: string | null;
}

const PREFIX = 'zigbee2mqtt_';
/** Zigbee2MQTT builds a unique ID from address, value and its base topic, which can be changed. */
const LINK_QUALITY = /^[^_]+_linkquality_/;
const LAST_SEEN = /^[^_]+_last_seen_/;
const DOMAINS = ['climate', 'light', 'cover', 'lock', 'fan', 'switch', 'binary_sensor', 'sensor'];

/**
 * Entity domain, or domain and device class, per kind. The first match wins: a thermostat also
 * has switches, and many devices measure their temperature on the side.
 */
const KINDS: [DeviceKind, string[]][] = [
  ['thermostat', ['climate']],
  ['lock', ['lock']],
  ['cover', ['cover']],
  ['fan', ['fan']],
  ['light', ['light']],
  ['smoke', ['binary_sensor.smoke']],
  ['water', ['binary_sensor.moisture']],
  ['motion', ['binary_sensor.motion', 'binary_sensor.occupancy', 'binary_sensor.presence']],
  ['window', ['binary_sensor.window']],
  ['door', ['binary_sensor.door', 'binary_sensor.opening', 'binary_sensor.garage_door']],
  ['plug', ['switch', 'sensor.power']],
  ['thermometer', ['sensor.temperature', 'sensor.humidity']],
];

/**
 * Which entity of a domain says most about a device. Without this, a climate sensor could be
 * represented by its vapour pressure deficit, only because that comes first in the registry.
 */
const MAIN_CLASSES = [
  'smoke',
  'moisture',
  'motion',
  'occupancy',
  'presence',
  'window',
  'door',
  'opening',
  'garage_door',
  'temperature',
  'humidity',
  'power',
];

const domainOf = (entityId: string): string => entityId.slice(0, entityId.indexOf('.'));

/** IEEE address per device registry ID. */
function addresses(devices: Record<string, HassDevice>): Map<string, string> {
  const result = new Map<string, string>();
  for (const device of Object.values(devices)) {
    for (const [domain, id] of device.identifiers) {
      if (domain === 'mqtt' && id.startsWith(`${PREFIX}0x`)) {
        result.set(device.id, id.slice(PREFIX.length));
      }
    }
  }
  return result;
}

export interface DeviceInfo {
  deviceId: string;
  model: string | null;
  area: string | null;
}

/** Model and area by IEEE address. */
export function readDeviceInfo(
  devices: Record<string, HassDevice>,
  areas: HomeAssistant['areas'] = {},
): Map<string, DeviceInfo> {
  const result = new Map<string, DeviceInfo>();
  for (const [deviceId, address] of addresses(devices)) {
    const { manufacturer, model, area_id } = devices[deviceId] as HassDevice;
    result.set(address, {
      deviceId,
      model: [manufacturer, model].filter(Boolean).join(' ') || null,
      area: (area_id && areas[area_id]?.name) || null,
    });
  }
  return result;
}

/** Entity registry entries of Zigbee devices, grouped by IEEE address. */
export function zigbeeEntries(
  devices: Record<string, HassDevice>,
  registry: RegistryEntry[],
): Map<string, RegistryEntry[]> {
  const ids = addresses(devices);
  const result = new Map<string, RegistryEntry[]>();
  for (const entry of registry) {
    const address = entry.device_id ? ids.get(entry.device_id) : undefined;
    if (!address) continue;
    const list = result.get(address);
    if (list) list.push(entry);
    else result.set(address, [entry]);
  }
  return result;
}

const number = (state: string): number | null => {
  const value = state.trim() === '' ? Number.NaN : Number(state);
  return Number.isFinite(value) ? value : null;
};

/** Accepts ISO strings and epoch milliseconds. */
function time(state: string): number | null {
  const value = number(state) ?? Date.parse(state);
  return Number.isFinite(value) && value > 0 ? value : null;
}

function read(
  entries: RegistryEntry[],
  states: Record<string, HassEntity | undefined>,
): DeviceData {
  const data: DeviceData = {
    temperature: null,
    humidity: null,
    kind: null,
    battery: null,
    batteryEntity: null,
    hasBattery: false,
    lqi: null,
    lastSeen: null,
    unavailable: false,
    mainEntity: null,
  };
  let enabled = 0;
  let gone = 0;
  let rank = Number.POSITIVE_INFINITY;
  const features = new Set<string>();
  for (const entry of entries) {
    const state = states[entry.entity_id];
    if (entry.disabled_by || !state) continue;
    enabled++;
    if (state.state === 'unavailable') gone++;
    const domain = domainOf(entry.entity_id);
    if (!entry.entity_category) {
      features.add(domain).add(`${domain}.${state.attributes.device_class}`);
    }
    const deviceClass = String(state.attributes.device_class);
    if (DOMAINS.includes(domain) && !entry.entity_category && !entry.hidden_by) {
      const place = MAIN_CLASSES.indexOf(deviceClass);
      const order = DOMAINS.indexOf(domain) * 100 + (place < 0 ? MAIN_CLASSES.length : place);
      if (order < rank) {
        rank = order;
        data.mainEntity = entry.entity_id;
      }
    }
    if (
      domain === 'sensor' &&
      !entry.entity_category &&
      (deviceClass === 'temperature' || deviceClass === 'humidity')
    ) {
      const value = number(state.state);
      const unit = String(state.attributes.unit_of_measurement ?? '');
      if (value !== null) data[deviceClass] ??= { value, unit };
    }
    if (LINK_QUALITY.test(entry.unique_id)) {
      const lqi = number(state.state);
      data.lqi = lqi !== null && lqi > 0 ? lqi : null;
    } else if (LAST_SEEN.test(entry.unique_id)) {
      data.lastSeen = time(state.state);
    } else if (
      domain === 'sensor' &&
      state.attributes.device_class === 'battery' &&
      state.attributes.unit_of_measurement === '%'
    ) {
      data.battery = number(state.state);
      data.hasBattery = true;
      data.batteryEntity = entry.entity_id;
    }
  }
  data.kind = KINDS.find(([, signs]) => signs.some((sign) => features.has(sign)))?.[0] ?? null;
  data.unavailable = enabled > 0 && gone === enabled;
  return data;
}

export function readDeviceData(
  states: Record<string, HassEntity | undefined>,
  entries: Map<string, RegistryEntry[]>,
): Map<string, DeviceData> {
  return new Map([...entries].map(([address, list]) => [address, read(list, states)]));
}
