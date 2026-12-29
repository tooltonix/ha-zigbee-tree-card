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

/** The number on each filter: how many devices it finds alone, or the most hops. */
export function countFilters(devices: Device[], thresholds: Thresholds): Record<Filter, number> {
  const count = (filter: Filter): number =>
    applyFilters(devices, new Set([filter]), thresholds).length;
  return {
    router: count('router'),
    end_device: count('end_device'),
    weak: count('weak'),
    far: mostHops(devices),
  };
}

/** Devices that pass all filters. */
export function applyFilters(
  devices: Device[],
  filters: ReadonlySet<Filter>,
  thresholds: Thresholds,
): string[] {
  const far = mostHops(devices);
  const passes: Record<Filter, (device: Device) => boolean> = {
    router: ({ node }) => node.type === 'router',
    end_device: ({ node }) => node.type === 'end_device',
    weak: ({ lqi }) => ['weak', 'poor'].includes(linkLevel(lqi, thresholds)),
    far: ({ entry }) => entry !== null && entry.hops === far,
  };
  return devices
    .filter((device) => [...filters].every((filter) => passes[filter](device)))
    .map(({ node }) => node.id);
}

export interface Choice {
  value: string;
  label: string;
  count: number;
}

/** The values that occur, with the number of devices, sorted by label. No value comes last. */
export function choices(
  devices: Device[],
  valueFor: (id: string) => string,
  labelFor: (value: string) => string,
  locale: string,
): Choice[] {
  const counts = new Map<string, number>();
  for (const { node } of devices) {
    const value = valueFor(node.id);
    counts.set(value, (counts.get(value) ?? 0) + 1);
  }
  const collator = new Intl.Collator(locale, { numeric: true, sensitivity: 'base' });
  return [...counts]
    .map(([value, count]) => ({ value, label: labelFor(value), count }))
    .sort(
      (a, b) =>
        Number(a.value === '') - Number(b.value === '') || collator.compare(a.label, b.label),
    );
}

/** The given devices together with everything between them and the coordinator. */
export const withPaths = (tree: MeshTree, ids: Iterable<string>): Set<string> =>
  new Set([...ids].flatMap((id) => [...pathTo(tree, id), id]));
