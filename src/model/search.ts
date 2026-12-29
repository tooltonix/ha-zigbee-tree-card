import { type Device, pathTo } from './insights';
import { linkLevel, type Thresholds } from './link-quality';
import type { MeshTree } from './types';

export const FILTERS = ['router', 'end_device', 'weak', 'far'] as const;
export type Filter = (typeof FILTERS)[number];

/** Case and accents do not matter: "kuche" finds "Küche". */
const simplify = (text: string): string =>
  text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

/** Devices whose texts contain every word of the query, in the order of the list. */
export function search(
  devices: Device[],
  textsOf: (device: Device) => (string | null | undefined)[],
  query: string,
): string[] {
  const words = simplify(query).split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];
  return devices
    .filter((device) => {
      const text = simplify(textsOf(device).filter(Boolean).join(' '));
      return words.every((word) => text.includes(word));
    })
    .map(({ node }) => node.id);
}

const mostHops = (devices: Device[]): number =>
  Math.max(0, ...devices.map(({ entry }) => entry?.hops ?? 0));

/** The filters with one more. Nothing is both a router and an end device. */
export function withFilter(filters: ReadonlySet<Filter>, filter: Filter): Set<Filter> {
  const result = new Set(filters).add(filter);
  if (filter === 'router') result.delete('end_device');
  if (filter === 'end_device') result.delete('router');
  return result;
}

/** Devices that pass all filters. "Most hops" looks at what the others leave. */
export function applyFilters(
  devices: Device[],
  filters: ReadonlySet<Filter>,
  thresholds: Thresholds,
): Device[] {
  const rest = devices.filter(
    ({ node, lqi }) =>
      (!filters.has('router') || node.type === 'router') &&
      (!filters.has('end_device') || node.type === 'end_device') &&
      (!filters.has('weak') || ['weak', 'poor'].includes(linkLevel(lqi, thresholds))),
  );
  if (!filters.has('far')) return rest;
  const far = mostHops(rest);
  return rest.filter(({ entry }) => entry?.hops === far);
}

/**
 * The number on each filter: how many devices are left with it and the active ones, or the most
 * hops among them.
 */
export function countFilters(
  devices: Device[],
  active: ReadonlySet<Filter>,
  thresholds: Thresholds,
): Record<Filter, number> {
  const left = (filter: Filter): Device[] =>
    applyFilters(devices, withFilter(active, filter), thresholds);
  return {
    router: left('router').length,
    end_device: left('end_device').length,
    weak: left('weak').length,
    far: mostHops(left('far')),
  };
}

export interface Choice {
  value: string;
  label: string;
  count: number;
}

/** The values that occur, sorted by label. No value comes last. */
export function choices(
  devices: Device[],
  valueFor: (id: string) => string,
  labelFor: (value: string) => string,
  /** How many of the devices with a value the other filters leave. */
  countOf: (devices: Device[]) => number,
  locale: string,
): Choice[] {
  const groups = new Map<string, Device[]>();
  for (const device of devices) {
    const value = valueFor(device.node.id);
    const group = groups.get(value);
    if (group) group.push(device);
    else groups.set(value, [device]);
  }
  const collator = new Intl.Collator(locale, { numeric: true, sensitivity: 'base' });
  return [...groups]
    .map(([value, group]) => ({ value, label: labelFor(value), count: countOf(group) }))
    .sort(
      (a, b) =>
        Number(a.value === '') - Number(b.value === '') || collator.compare(a.label, b.label),
    );
}

/** The given devices together with everything between them and the coordinator. */
export const withPaths = (tree: MeshTree, ids: Iterable<string>): Set<string> =>
  new Set([...ids].flatMap((id) => [...pathTo(tree, id), id]));
