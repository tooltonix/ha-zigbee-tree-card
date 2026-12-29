import type { Device, Problem, ProblemKind } from './insights';
import type { MeshTree, TreeNode } from './types';

/** A likely cause with one next step. The texts live in `i18n/`. */
export type Cause =
  | { rule: 'router'; names: string[] }
  | { rule: 'behind' | 'maybe'; names: string[] }
  | { rule: 'silent_router' | 'partial_router'; names: string[] }
  | { rule: 'battery_empty' | 'battery_low'; percent: number }
  | { rule: 'link'; lqi: number }
  | { rule: 'power' | 'battery_or_range' | 'power_or_battery' | 'busy' | 'twice' | 'none' };

export interface Finding {
  device: Device;
  /** Most likely first, never empty. */
  causes: Cause[];
}

export interface Diagnosis {
  kind: ProblemKind;
  findings: Finding[];
  /** Devices that the entry of a dead router covers. They do not count on their own. */
  covered: Finding[];
}

/** So many unavailable devices behind an unavailable router become one entry (INS-6). */
const GROUP = 2;

/**
 * Zigbee2MQTT notices a dead router only after about ten minutes. A device heard later than that
 * has found another way.
 */
const GRACE = 10 * 60_000;

const names = (devices: Device[]): string[] => devices.map(({ node }) => node.name);

/** The routers between each device and the coordinator, the one next to the coordinator first. */
function routersAbove(tree: MeshTree): Map<string, string[]> {
  const above = new Map<string, string[]>();
  const walk = ({ node, children }: TreeNode, path: string[]): void => {
    above.set(node.id, path);
    for (const child of children) {
      walk(child, node.type === 'router' ? [...path, node.id] : path);
    }
  };
  if (tree.root) walk(tree.root, []);
  return above;
}

/** Why a device is silent, judged by the device alone. */
function silence({ node, battery, hasBattery }: Device, batteryLow: number): Cause {
  if (battery !== null && battery <= batteryLow) return { rule: 'battery_empty', percent: battery };
  if (hasBattery) return { rule: 'battery_or_range' };
  return { rule: node.type === 'router' ? 'power' : 'power_or_battery' };
}

const heardSince = (device: Device, router: Device): boolean =>
  device.lastSeen !== null && router.lastSeen !== null && device.lastSeen > router.lastSeen + GRACE;

/** Adds likely causes to the problems. Devices behind a dead router join the entry of the router. */
export function diagnose(
  tree: MeshTree,
  devices: Device[],
  problems: Problem[],
  batteryLow: number,
): Diagnosis[] {
  const above = routersAbove(tree);
  const byId = new Map(devices.map((device) => [device.node.id, device]));
  /** The unavailable router closest to the coordinator: it explains the ones behind it. */
  const deadRouter = ({ node }: Device): Device | undefined =>
    (above.get(node.id) ?? [])
      .map((id) => byId.get(id))
      .find((router): router is Device => router?.unavailable === true);

  const behind = new Map<Device, Device[]>();
  const maybe = new Map<Device, Device[]>();
  for (const device of devices) {
    const router = deadRouter(device);
    if (!router) continue;
    const list = device.unavailable
      ? behind
      : device.hasBattery && !device.stale && !heardSince(device, router)
        ? maybe
        : null;
    list?.set(router, [...(list.get(router) ?? []), device]);
  }
  const group = (router: Device): Device[] => {
    const list = behind.get(router) ?? [];
    return list.length >= GROUP ? list : [];
  };
  const grouped = new Set([...behind.keys()].flatMap(group));
  const silentRouters = names(devices.filter(({ node }) => node.scanFailed));
  const partialRouters = names(devices.filter(({ node }) => node.incomplete));

  const causes = (kind: ProblemKind, device: Device): Cause[] => {
    switch (kind) {
      case 'unavailable':
      case 'stale': {
        const router = deadRouter(device);
        const found: Cause[] = [
          router ? { rule: 'router', names: names([router]) } : silence(device, batteryLow),
        ];
        const cut = group(device);
        const unsure = maybe.get(device) ?? [];
        if (cut.length > 0) found.push({ rule: 'behind', names: names(cut) });
        if (unsure.length > 0) found.push({ rule: 'maybe', names: names(unsure) });
        return found;
      }
      case 'unanswered':
        return [device.unavailable || device.stale ? { rule: 'power' } : { rule: 'busy' }];
      case 'unrouted': {
        const found: Cause[] = [];
        if (silentRouters.length > 0) found.push({ rule: 'silent_router', names: silentRouters });
        if (partialRouters.length > 0) {
          found.push({ rule: 'partial_router', names: partialRouters });
        }
        return found.length > 0 ? found : [{ rule: 'none' }];
      }
      case 'poor':
        return [{ rule: 'link', lqi: device.lqi ?? 0 }];
      case 'battery':
        return [{ rule: 'battery_low', percent: device.battery ?? 0 }];
      case 'incomplete':
        return [{ rule: 'twice' }];
    }
  };

  return problems.map(({ kind, items }) => {
    const all = items.map((device) => ({ device, causes: causes(kind, device) }));
    const isCovered = ({ device }: Finding): boolean =>
      kind === 'unavailable' && grouped.has(device);
    return {
      kind,
      findings: all.filter((item) => !isCovered(item)),
      covered: all.filter(isCovered),
    };
  });
}
