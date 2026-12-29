import type { HassDevice, HassEntity, RegistryEntry } from './types';

export interface DeviceData {
  battery: number | null;
  lqi: number | null;
  /** Milliseconds since the epoch. */
  lastSeen: number | null;
  unavailable: boolean;
  mainEntity: string | null;
}

const PREFIX = 'zigbee2mqtt_';
const DOMAINS = ['climate', 'light', 'cover', 'lock', 'fan', 'switch', 'binary_sensor', 'sensor'];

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
    battery: null,
    lqi: null,
    lastSeen: null,
    unavailable: false,
    mainEntity: null,
  };
  let enabled = 0;
  let gone = 0;
  let rank = DOMAINS.length;
  for (const entry of entries) {
    const state = states[entry.entity_id];
    if (entry.disabled_by || !state) continue;
    enabled++;
    if (state.state === 'unavailable') gone++;
    const domain = domainOf(entry.entity_id);
    const order = DOMAINS.indexOf(domain);
    if (order >= 0 && order < rank && !entry.entity_category && !entry.hidden_by) {
      rank = order;
      data.mainEntity = entry.entity_id;
    }
    if (entry.unique_id.endsWith('_linkquality_zigbee2mqtt')) {
      const lqi = number(state.state);
      data.lqi = lqi !== null && lqi > 0 ? lqi : null;
    } else if (entry.unique_id.endsWith('_last_seen_zigbee2mqtt')) {
      data.lastSeen = time(state.state);
    } else if (
      domain === 'sensor' &&
      state.attributes.device_class === 'battery' &&
      state.attributes.unit_of_measurement === '%'
    ) {
      data.battery = number(state.state);
    }
  }
  data.unavailable = enabled > 0 && gone === enabled;
  return data;
}

export function readDeviceData(
  states: Record<string, HassEntity | undefined>,
  entries: Map<string, RegistryEntry[]>,
): Map<string, DeviceData> {
  return new Map([...entries].map(([address, list]) => [address, read(list, states)]));
}
