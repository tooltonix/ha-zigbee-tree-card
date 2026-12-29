import { describe, expect, it } from 'vitest';
import { parseMapSensor, parseNetworkMapResponse } from '../../src/sources/zigbee2mqtt';

const response = (value: unknown, extra = {}): string =>
  JSON.stringify({ status: 'ok', data: { type: 'raw', routes: false, value }, ...extra });

describe('Zigbee2MQTT source', () => {
  it('SRC-1, SRC-2: reads the same map from the response and from the sensor', () => {
    const live = parseNetworkMapResponse(
      response({
        nodes: [
          { ieeeAddr: '0x1', friendlyName: 'Stick', type: 'Coordinator', lastSeen: 5 },
          { ieeeAddr: '0x2', friendlyName: 'Plug', type: 'Router', failed: ['lqi'] },
        ],
        links: [
          { source: { ieeeAddr: '0x2' }, target: { ieeeAddr: '0x1' }, lqi: 90, relationship: 1 },
        ],
      }),
      1_000,
    );
    const sensor = parseMapSensor('1970-01-01T00:00:01+00:00', {
      nodes: [
        { id: '0x1', name: 'Stick', type: 'Coordinator', last_seen: 5, failed: [] },
        { id: '0x2', name: 'Plug', type: 'Router', last_seen: null, failed: ['lqi'] },
      ],
      links: [{ source: '0x2', target: '0x1', lqi: 90, relationship: 1 }],
    });
    expect(live).toEqual({
      scannedAt: 1_000,
      nodes: [
        { id: '0x1', name: 'Stick', type: 'coordinator', lastSeen: 5, scanFailed: false },
        { id: '0x2', name: 'Plug', type: 'router', lastSeen: null, scanFailed: true },
      ],
      links: [{ source: '0x2', target: '0x1', lqi: 90, relationship: 'child' }],
    });
    expect(sensor).toEqual(live);
  });

  it.each([
    ['invalid JSON', '{'],
    ['a failed scan', JSON.stringify({ status: 'error', error: 'busy' })],
    ['another map type', JSON.stringify({ status: 'ok', data: { type: 'graphviz', value: 'x' } })],
    ['a missing value', JSON.stringify({ status: 'ok', data: { type: 'raw' } })],
  ])('ignores %s', (_, payload) => {
    expect(parseNetworkMapResponse(payload, 0)).toBeNull();
  });

  it('TREE-5: skips malformed entries and fills gaps', () => {
    const map = parseNetworkMapResponse(
      response({
        nodes: [null, 'x', {}, { ieeeAddr: '0x3', type: 'Unknown', lastSeen: 'never' }],
        links: [
          {},
          { source: '0x3', target: { ieeeAddr: '0x3' } },
          { source: { ieeeAddr: '0x3' }, target: { ieeeAddr: '0x4' }, lqi: 0, relationship: 9 },
        ],
      }),
      0,
    );
    expect(map?.nodes).toEqual([
      { id: '0x3', name: '0x3', type: 'end_device', lastSeen: null, scanFailed: false },
    ]);
    expect(map?.links).toEqual([{ source: '0x3', target: '0x4', lqi: null, relationship: 'none' }]);
  });

  it('MAP-6: reports no map for a sensor that has none yet', () => {
    expect(parseMapSensor('unknown', {})).toBeNull();
    expect(parseMapSensor('unknown', { nodes: [], links: [] })?.scannedAt).toBeNull();
  });
});
