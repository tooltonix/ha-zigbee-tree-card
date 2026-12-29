import { describe, expect, it } from 'vitest';
import { buildTree } from '../../src/model/build-tree';
import { type DeviceState, findProblems, listDevices } from '../../src/model/insights';
import { DEFAULT_THRESHOLDS } from '../../src/model/link-quality';
import type { MeshNode, NodeType } from '../../src/model/types';

const HOUR = 3_600_000;
const NOW = 1000 * HOUR;
const node = (id: string, type: NodeType, more: Partial<MeshNode> = {}): MeshNode => ({
  id,
  name: id,
  type,
  lastSeen: NOW,
  scanFailed: false,
  incomplete: false,
  ...more,
});
const state = (more: Partial<DeviceState>): DeviceState => ({
  battery: null,
  hasBattery: false,
  lqi: null,
  lastSeen: null,
  unavailable: false,
  ...more,
});

/** Coordinator → plug → sensor, and a button without any link. */
function problems(
  nodes: Partial<Record<'plug' | 'sensor' | 'button', Partial<MeshNode>>> = {},
  data: Record<string, DeviceState> = {},
) {
  const tree = buildTree({
    scannedAt: NOW,
    nodes: [
      node('stick', 'coordinator', { lastSeen: null }),
      node('plug', 'router', nodes.plug),
      node('sensor', 'end_device', nodes.sensor),
      ...(nodes.button ? [node('button', 'end_device', nodes.button)] : []),
    ],
    links: [
      { source: 'plug', target: 'stick', lqi: 200, relationship: 'sibling' },
      { source: 'sensor', target: 'plug', lqi: 60, relationship: 'child' },
    ],
  });
  const limits = {
    now: NOW,
    scannedAt: NOW,
    staleAfter: 25,
    batteryLow: 20,
    thresholds: DEFAULT_THRESHOLDS,
  };
  const devices = listDevices(tree, new Map(Object.entries(data)), limits);
  return findProblems(devices, limits).map(({ kind, items }) => [
    kind,
    items.map((item) => item.node.id),
  ]);
}

describe('problems', () => {
  it('INS-1: finds none in a healthy mesh, and a weak link is not a problem', () => {
    expect(problems()).toEqual([]);
  });

  it('INS-1: finds every kind, the most urgent first', () => {
    expect(
      problems(
        { plug: { scanFailed: true }, button: {}, sensor: { lastSeen: NOW - 26 * HOUR } },
        { plug: state({ lqi: 29 }), button: state({ battery: 20 }) },
      ),
    ).toEqual([
      ['stale', ['sensor']],
      ['unanswered', ['plug']],
      ['unrouted', ['button']],
      ['poor', ['plug']],
      ['battery', ['button']],
    ]);
    expect(problems({ plug: { incomplete: true } })).toEqual([['incomplete', ['plug']]]);
  });

  it('INS-1: counts an unavailable device once', () => {
    const gone = state({ unavailable: true, lqi: 5, lastSeen: 1 });
    expect(problems({ button: {} }, { button: gone, sensor: gone })).toEqual([
      ['unavailable', ['sensor', 'button']],
    ]);
  });

  it('INS-1: does not call the last link of a silent device poor', () => {
    expect(problems({ sensor: { lastSeen: 1 } }, { sensor: state({ lqi: 5 }) })).toEqual([
      ['stale', ['sensor']],
    ]);
  });

  it('INS-1: uses the limits and prefers live values over the map', () => {
    expect(problems({}, { sensor: state({ battery: 21, lqi: 30 }) })).toEqual([]);
    expect(
      problems({ sensor: { lastSeen: 1 } }, { sensor: state({ lastSeen: NOW - 25 * HOUR }) }),
    ).toEqual([]);
  });
});
