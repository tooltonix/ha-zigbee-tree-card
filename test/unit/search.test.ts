import { describe, expect, it } from 'vitest';
import { buildTree } from '../../src/model/build-tree';
import { listDevices } from '../../src/model/insights';
import { DEFAULT_THRESHOLDS } from '../../src/model/link-quality';
import {
  applyFilters,
  choices,
  countFilters,
  type Filter,
  search,
  withPaths,
} from '../../src/model/search';
import type { NodeType } from '../../src/model/types';

const node = (id: string, type: NodeType) => ({
  id,
  name: id,
  type,
  lastSeen: null,
  scanFailed: false,
  incomplete: false,
});
const link = (source: string, target: string, lqi: number) => ({
  source,
  target,
  lqi,
  relationship: 'child' as const,
});

/** Stick → Plug → Küche Sensor, Stick → Lamp, and a button without a link. */
const tree = buildTree({
  scannedAt: 0,
  nodes: [
    node('Stick', 'coordinator'),
    node('Plug', 'router'),
    node('Lamp', 'router'),
    node('Küche Sensor', 'end_device'),
    node('Button', 'end_device'),
  ],
  links: [link('Plug', 'Stick', 200), link('Lamp', 'Stick', 90), link('Küche Sensor', 'Plug', 20)],
});
const devices = listDevices(tree, new Map(), {
  now: 0,
  scannedAt: null,
  staleAfter: 25,
  batteryLow: 20,
  thresholds: DEFAULT_THRESHOLDS,
});

describe('search', () => {
  const find = (query: string) =>
    search(devices, ({ node }) => [node.name, node.id === 'Plug' ? 'Hall' : null, 'Acme'], query);

  it('FIND-1: finds by any text, ignoring case and accents', () => {
    expect(find('kuche')).toEqual(['Küche Sensor']);
    expect(find('KÜCHE')).toEqual(['Küche Sensor']);
    expect(find('hall')).toEqual(['Plug']);
    expect(find('acme')).toHaveLength(4);
  });

  it('FIND-1: needs every word and ignores an empty query', () => {
    expect(find('acme  hall')).toEqual(['Plug']);
    expect(find('acme attic')).toEqual([]);
    expect(find('  ')).toEqual([]);
  });
});

describe('filters', () => {
  const pass = (...filters: Filter[]) =>
    applyFilters(devices, new Set(filters), DEFAULT_THRESHOLDS).map(({ node }) => node.id);
  const count = (...active: Filter[]) => countFilters(devices, new Set(active), DEFAULT_THRESHOLDS);

  it('FIND-3: filters by kind, weak link and most hops', () => {
    expect(pass('router')).toEqual(['Lamp', 'Plug']);
    expect(pass('end_device')).toEqual(['Küche Sensor', 'Button']);
    expect(pass('weak')).toEqual(['Lamp', 'Küche Sensor']);
    expect(pass('far')).toEqual(['Küche Sensor']);
  });

  it('FIND-3: counts what each filter finds, and the most hops', () => {
    expect(count()).toEqual({
      router: 2,
      end_device: 2,
      weak: 2,
      far: 2,
    });
    expect(countFilters([], new Set(), DEFAULT_THRESHOLDS).far).toBe(0);
  });

  it('FIND-3: counts together with the active filters', () => {
    // Router and end device replace each other.
    expect(count('router')).toEqual({ router: 2, end_device: 2, weak: 1, far: 1 });
    expect(count('weak', 'router')).toEqual({ router: 1, end_device: 1, weak: 1, far: 1 });
    expect(count('far')).toEqual({ router: 2, end_device: 1, weak: 1, far: 2 });
  });

  it('FIND-5: offers the values that occur, with their number', () => {
    const rooms: Record<string, string> = { Lamp: 'b', Plug: 'a', Button: 'b' };
    const label = (value: string) => ({ a: 'Zoo', b: 'Ämter' })[value] ?? 'No area';
    expect(
      choices(
        devices,
        (id) => rooms[id] ?? '',
        label,
        (group) => group.length,
        'de',
      ),
    ).toEqual([
      { value: 'b', label: 'Ämter', count: 2 },
      { value: 'a', label: 'Zoo', count: 1 },
      { value: '', label: 'No area', count: 1 },
    ]);
  });

  it('FIND-3: combines filters', () => {
    expect(pass('router', 'weak')).toEqual(['Lamp']);
    // The most hops among the routers.
    expect(pass('router', 'far')).toEqual(['Lamp', 'Plug']);
  });

  it('FIND-3: keeps the path of a device', () => {
    expect([...withPaths(tree, ['Küche Sensor', 'Button'])]).toEqual([
      'Stick',
      'Plug',
      'Küche Sensor',
      'Button',
    ]);
  });
});
