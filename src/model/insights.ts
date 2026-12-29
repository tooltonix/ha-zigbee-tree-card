import { linkLevel, type Thresholds } from './link-quality';
import type { MeshNode, MeshTree, TreeNode } from './types';

/** The live values of a device that matter here. */
export interface DeviceState {
  /** The device reports a battery level, even if it is unknown right now. */
  hasBattery: boolean;
  battery: number | null;
  lqi: number | null;
  /** Milliseconds since the epoch. */
  lastSeen: number | null;
  unavailable: boolean;
}

export interface Limits {
  /** Milliseconds since the epoch. */
  now: number;
  /** When the map was scanned, or null if unknown. */
  scannedAt: number | null;
  /** Hours. */
  staleAfter: number;
  /** Percent. */
  batteryLow: number;
  thresholds: Thresholds;
}

/** The most urgent first. */
export const PROBLEM_KINDS = [
  'unavailable',
  'stale',
  'unanswered',
  'unrouted',
  'poor',
  'battery',
  'incomplete',
] as const;
export type ProblemKind = (typeof PROBLEM_KINDS)[number];

/** A device with its current values: live ones first, else those from the map. */
export interface Device {
  node: MeshNode;
  /** Its place in the tree, or null without a usable link. */
  entry: TreeNode | null;
  lqi: number | null;
  lastSeen: number | null;
  battery: number | null;
  hasBattery: boolean;
  unavailable: boolean;
  stale: boolean;
}

export interface Problem {
  kind: ProblemKind;
  items: Device[];
}

export function describeDevice(
  node: MeshNode,
  entry: TreeNode | null,
  state: DeviceState | undefined,
  { now, scannedAt, staleAfter }: Pick<Limits, 'now' | 'scannedAt' | 'staleAfter'>,
): Device {
  const live = state?.lastSeen ?? null;
  const lastSeen = live ?? node.lastSeen;
  // The map knows nothing about the time after the scan, so its age must not count as silence.
  const until = live === null ? Math.min(now, scannedAt ?? now) : now;
  return {
    node,
    entry,
    lqi: state?.lqi ?? entry?.lqi ?? null,
    lastSeen,
    battery: state?.battery ?? null,
    hasBattery: state?.hasBattery ?? false,
    unavailable: state?.unavailable ?? false,
    stale: lastSeen !== null && until - lastSeen > staleAfter * 3_600_000,
  };
}

const flatten = (entry: TreeNode): TreeNode[] => [entry, ...entry.children.flatMap(flatten)];

function kindsOf(device: Device, { batteryLow, thresholds }: Limits): ProblemKind[] {
  const { node, entry, lqi, battery, unavailable, stale } = device;
  const kinds: ProblemKind[] = [];
  // A silent device keeps its last link quality, which says nothing about today.
  if (unavailable) kinds.push('unavailable');
  else if (stale) kinds.push('stale');
  else if (linkLevel(lqi, thresholds) === 'poor') kinds.push('poor');
  if (!entry && !unavailable) kinds.push('unrouted');
  if (battery !== null && battery <= batteryLow) kinds.push('battery');
  if (node.scanFailed) kinds.push('unanswered');
  if (node.incomplete) kinds.push('incomplete');
  return kinds;
}

/** Every device except the coordinator, in the order of the tree. */
export function listDevices(
  tree: MeshTree,
  data: ReadonlyMap<string, DeviceState>,
  limits: Limits,
): Device[] {
  const places: [MeshNode, TreeNode | null][] = [
    ...(tree.root ? flatten(tree.root) : []).map((entry): [MeshNode, TreeNode] => [
      entry.node,
      entry,
    ]),
    ...tree.unrouted.map((node): [MeshNode, null] => [node, null]),
  ];
  return places
    .filter(([node]) => node.type !== 'coordinator')
    .map(([node, entry]) => describeDevice(node, entry, data.get(node.id), limits));
}

/** All problems, grouped by kind. A device can have several, but silence is counted once. */
export function findProblems(devices: Device[], limits: Limits): Problem[] {
  const found = new Map<ProblemKind, Device[]>();
  for (const device of devices) {
    for (const kind of kindsOf(device, limits)) {
      const items = found.get(kind);
      if (items) items.push(device);
      else found.set(kind, [device]);
    }
  }
  return PROBLEM_KINDS.flatMap((kind) => {
    const items = found.get(kind);
    return items ? [{ kind, items }] : [];
  });
}

/** The place of a device in the tree. */
export const findEntry = (tree: MeshTree, id: string): TreeNode | null =>
  (tree.root && flatten(tree.root).find((entry) => entry.node.id === id)) ?? null;

/** IDs from the coordinator down to a device, without the device itself. */
export function pathTo(tree: MeshTree, id: string): string[] {
  const search = (entry: TreeNode): string[] | null => {
    if (entry.node.id === id) return [];
    for (const child of entry.children) {
      const path = search(child);
      if (path) return [entry.node.id, ...path];
    }
    return null;
  };
  return (tree.root && search(tree.root)) ?? [];
}
