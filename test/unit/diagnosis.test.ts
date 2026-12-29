import { describe, expect, it } from 'vitest';
import { buildTree } from '../../src/model/build-tree';
import { diagnose } from '../../src/model/diagnosis';
import { type DeviceState, findProblems, listDevices } from '../../src/model/insights';
import { DEFAULT_THRESHOLDS } from '../../src/model/link-quality';
import type { MeshNode, NodeType } from '../../src/model/types';

const MINUTE = 60_000;
const NOW = 1_000_000 * MINUTE;
const LONG_AGO = NOW - 26 * 60 * MINUTE;
const node = (id: string, type: NodeType): MeshNode => ({
  id,
  name: id,
  type,
  lastSeen: NOW - 30 * MINUTE,
  scanFailed: false,
  incomplete: false,
});
const state = (more: Partial<DeviceState>): DeviceState => ({
  battery: null,
  hasBattery: false,
  lqi: null,
  lastSeen: null,
  unavailable: false,
  ...more,
});
const gone = state({ unavailable: true });
const goneBattery = state({ unavailable: true, hasBattery: true });

/** Stick → plug → lamp → sensor, contact and motion hang on the plug, the button has no link. */
function run(data: Record<string, DeviceState>, nodes: Record<string, Partial<MeshNode>> = {}) {
  const link = (source: string, target: string, relationship: 'child' | 'sibling') => ({
    source,
    target,
    lqi: 150,
    relationship,
  });
  const tree = buildTree({
    scannedAt: NOW,
    nodes: [
      node('stick', 'coordinator'),
      node('plug', 'router'),
      node('lamp', 'router'),
      node('sensor', 'end_device'),
      node('contact', 'end_device'),
      node('motion', 'end_device'),
      ...('button' in nodes ? [node('button', 'end_device')] : []),
    ].map((entry) => ({ ...entry, ...nodes[entry.id] })),
    links: [
      link('plug', 'stick', 'sibling'),
      link('lamp', 'plug', 'sibling'),
      link('sensor', 'lamp', 'child'),
      link('contact', 'plug', 'child'),
      link('motion', 'plug', 'child'),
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
  return diagnose(tree, devices, findProblems(devices, limits), 20);
}

function causes(...args: Parameters<typeof run>) {
  const result: Record<string, unknown> = {};
  for (const { kind, findings } of run(...args)) {
    for (const { device, causes } of findings) result[`${kind} ${device.node.id}`] = causes;
  }
  return result;
}

describe('diagnosis', () => {
  it('INS-6: still knows the cause for each device that the entry of a router covers', () => {
    const covered = run({ plug: gone, lamp: gone, sensor: goneBattery }).flatMap((d) => d.covered);
    expect(covered.map(({ device, causes }) => [device.node.id, causes])).toEqual([
      ['lamp', [{ rule: 'router', names: ['plug'] }]],
      ['sensor', [{ rule: 'router', names: ['plug'] }]],
    ]);
  });

  it('INS-6: one entry for a dead router and the devices behind it, at any depth', () => {
    expect(causes({ plug: gone, lamp: gone, sensor: goneBattery })).toEqual({
      'unavailable plug': [{ rule: 'power' }, { rule: 'behind', names: ['lamp', 'sensor'] }],
    });
  });

  it('INS-6: keeps a single device behind a dead router, with the router as its cause', () => {
    expect(causes({ plug: gone, contact: goneBattery })).toEqual({
      'unavailable contact': [{ rule: 'router', names: ['plug'] }],
      'unavailable plug': [{ rule: 'power' }],
    });
  });

  it('INS-6: lists battery devices as possibly affected until they are heard again', () => {
    const quiet = state({ hasBattery: true, battery: 90 });
    expect(
      causes({
        plug: gone,
        contact: quiet,
        // Heard long after the router: it found another way.
        motion: state({ hasBattery: true, battery: 90, lastSeen: NOW }),
        // Shortly after the router was last seen, it may still have been alive.
        sensor: state({ hasBattery: true, battery: 90, lastSeen: NOW - 25 * MINUTE }),
      }),
    ).toEqual({
      'unavailable plug': [{ rule: 'power' }, { rule: 'maybe', names: ['sensor', 'contact'] }],
    });
  });

  it('INS-5: explains a silent device by what is known about its power', () => {
    expect(
      causes(
        { contact: goneBattery, motion: gone, sensor: state({ hasBattery: true, battery: 8 }) },
        { sensor: { lastSeen: LONG_AGO } },
      ),
    ).toEqual({
      'unavailable contact': [{ rule: 'battery_or_range' }],
      'unavailable motion': [{ rule: 'power_or_battery' }],
      'stale sensor': [{ rule: 'battery_empty', percent: 8 }],
      'battery sensor': [{ rule: 'battery_low', percent: 8 }],
    });
  });

  it('INS-5: explains a poor link', () => {
    expect(causes({ contact: state({ lqi: 24 }) })).toEqual({
      'poor contact': [{ rule: 'link', lqi: 24 }],
    });
  });

  it('INS-5: explains routers that did not answer, or only in part', () => {
    expect(causes({}, { plug: { scanFailed: true }, lamp: { incomplete: true } })).toEqual({
      'unanswered plug': [{ rule: 'busy' }],
      'incomplete lamp': [{ rule: 'twice' }],
    });
    expect(causes({ plug: gone }, { plug: { scanFailed: true } })).toMatchObject({
      'unanswered plug': [{ rule: 'power' }],
    });
  });

  it('INS-5: explains a missing route, or admits that it found no cause', () => {
    expect(causes({}, { button: {} })).toEqual({ 'unrouted button': [{ rule: 'none' }] });
    expect(
      causes({}, { button: {}, plug: { scanFailed: true }, lamp: { incomplete: true } }),
    ).toMatchObject({
      'unrouted button': [
        { rule: 'silent_router', names: ['plug'] },
        { rule: 'partial_router', names: ['lamp'] },
      ],
    });
  });
});
