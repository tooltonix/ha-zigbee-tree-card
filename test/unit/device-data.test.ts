import { describe, expect, it } from 'vitest';
import { readDeviceData, readDeviceInfo, zigbeeEntries } from '../../src/ha/device-data';
import type { HassDevice, HassEntity, RegistryEntry } from '../../src/ha/types';

const devices: Record<string, HassDevice> = {
  a: { id: 'a', identifiers: [['mqtt', 'zigbee2mqtt_0x01']] },
  bridge: { id: 'bridge', identifiers: [['mqtt', 'zigbee2mqtt_bridge_0x00']] },
  other: { id: 'other', identifiers: [['hue', 'x']] },
};

const entry = (entity_id: string, more: Partial<RegistryEntry> = {}): RegistryEntry => ({
  entity_id,
  device_id: 'a',
  unique_id: entity_id,
  disabled_by: null,
  hidden_by: null,
  entity_category: null,
  ...more,
});
const state = (value: string, attributes = {}): HassEntity => ({ state: value, attributes });

const read = (list: RegistryEntry[], states: Record<string, HassEntity>) =>
  readDeviceData(states, zigbeeEntries(devices, list)).get('0x01');

const percent = { device_class: 'battery', unit_of_measurement: '%' };

describe('device data', () => {
  it('DET-1 reads model and area from the registry', () => {
    const device = { id: 'a', identifiers: devices.a?.identifiers ?? [] };
    const info = (more: Partial<HassDevice>, areas?: Record<string, { name: string }>) =>
      readDeviceInfo({ a: { ...device, ...more } }, areas).get('0x01');
    expect(
      info({ manufacturer: 'Acme', model: 'Plug', area_id: 'hall' }, { hall: { name: 'Hall' } }),
    ).toEqual({ deviceId: 'a', model: 'Acme Plug', area: 'Hall' });
    expect(info({ model: null, area_id: 'gone' })).toEqual({
      deviceId: 'a',
      model: null,
      area: null,
    });
  });

  it('ROW-2 finds battery, link quality and last seen by unique_id and class', () => {
    const data = read(
      [
        entry('sensor.b'),
        entry('sensor.l', { unique_id: '0x01_linkquality_zigbee2mqtt' }),
        entry('sensor.s', { unique_id: '0x01_last_seen_zigbee2mqtt' }),
      ],
      {
        'sensor.b': state('0', percent),
        'sensor.l': state('77'),
        'sensor.s': state('2026-12-28T10:00:00+00:00'),
      },
    );
    expect(data).toMatchObject({
      battery: 0,
      lqi: 77,
      lastSeen: Date.parse('2026-12-28T10:00:00Z'),
    });
  });

  it('ROW-2 finds link quality and last seen with any base topic', () => {
    const data = read(
      [
        entry('sensor.l', { unique_id: '0x01_linkquality_home/z2m' }),
        entry('sensor.s', { unique_id: '0x01_last_seen_home/z2m' }),
      ],
      { 'sensor.l': state('77'), 'sensor.s': state('1000') },
    );
    expect(data).toMatchObject({ lqi: 77, lastSeen: 1000 });
  });

  it('DET-1 represents a climate sensor by its temperature, not by a derived value', () => {
    const data = read([entry('sensor.vpd'), entry('sensor.h'), entry('sensor.t')], {
      'sensor.vpd': state('0.97', { device_class: 'pressure', unit_of_measurement: 'kPa' }),
      'sensor.h': state('58.2', { device_class: 'humidity', unit_of_measurement: '%' }),
      'sensor.t': state('20.5', { device_class: 'temperature', unit_of_measurement: '°C' }),
    });
    expect(data).toMatchObject({
      mainEntity: 'sensor.t',
      temperature: { value: 20.5, unit: '°C' },
      humidity: { value: 58.2, unit: '%' },
    });
  });

  it('DET-1 has no reading for an unavailable or internal value', () => {
    const data = read(
      [entry('sensor.t'), entry('sensor.chip', { entity_category: 'diagnostic' })],
      {
        'sensor.t': state('unavailable', { device_class: 'temperature' }),
        'sensor.chip': state('41', { device_class: 'temperature', unit_of_measurement: '°C' }),
      },
    );
    expect(data).toMatchObject({ temperature: null, humidity: null });
  });

  it('ROW-3 leaves unusable values empty', () => {
    const data = read(
      [
        entry('sensor.b'),
        entry('sensor.l', { unique_id: 'x_linkquality_zigbee2mqtt' }),
        entry('sensor.s', { unique_id: 'x_last_seen_zigbee2mqtt' }),
      ],
      { 'sensor.b': state('unknown', percent), 'sensor.l': state('0'), 'sensor.s': state('') },
    );
    expect(data).toMatchObject({ battery: null, lqi: null, lastSeen: null });
  });

  it('ROW-3 TREE-5 ignores a last seen that no calendar has', () => {
    const data = read([entry('sensor.s', { unique_id: 'x_last_seen_zigbee2mqtt' })], {
      'sensor.s': state('1e20'),
    });
    expect(data?.lastSeen).toBeNull();
  });

  it('ROW-3 accepts last seen as epoch milliseconds', () => {
    const data = read([entry('sensor.s', { unique_id: 'x_last_seen_zigbee2mqtt' })], {
      'sensor.s': state('1000'),
    });
    expect(data?.lastSeen).toBe(1000);
  });

  it('ROW-4 is unavailable only if every enabled entity with a state is', () => {
    const list = [
      entry('switch.a'),
      entry('sensor.b'),
      entry('sensor.off', { disabled_by: 'user' }),
      entry('sensor.stateless'),
    ];
    const gone = state('unavailable');
    expect(read(list, { 'switch.a': gone, 'sensor.b': gone })?.unavailable).toBe(true);
    expect(read(list, { 'switch.a': gone, 'sensor.b': state('1') })?.unavailable).toBe(false);
    expect(read(list, {})?.unavailable).toBe(false);
  });

  it('TREE-1 picks the main entity by domain and skips diagnostic and hidden ones', () => {
    const list = [
      entry('sensor.a'),
      entry('light.a'),
      entry('switch.a'),
      entry('climate.a', { entity_category: 'config' }),
      entry('climate.b', { hidden_by: 'user' }),
      entry('update.a'),
    ];
    const states = Object.fromEntries(list.map((e) => [e.entity_id, state('on')]));
    expect(read(list, states)?.mainEntity).toBe('light.a');
  });

  it('TREE-1 matches devices by the Zigbee2MQTT identifier only', () => {
    const list = [
      entry('sensor.a', { device_id: 'bridge' }),
      entry('sensor.b', { device_id: 'other' }),
      entry('sensor.c', { device_id: null }),
    ];
    expect(zigbeeEntries(devices, list).size).toBe(0);
  });

  const sensor = (device_class: string) => state('1', { device_class });
  it.each([
    [
      'a thermostat, although it has a switch and a temperature',
      'thermostat',
      {
        'switch.a': state('on'),
        'sensor.a': sensor('temperature'),
        'climate.a': state('heat'),
      },
    ],
    [
      'a plug, although it measures',
      'plug',
      {
        'sensor.a': sensor('temperature'),
        'switch.a': state('on'),
      },
    ],
    ['a plug whose switch is not in use', 'plug', { 'sensor.a': sensor('power') }],
    ['a lamp', 'light', { 'light.a': state('on') }],
    ['a climate sensor', 'thermometer', { 'sensor.a': sensor('humidity') }],
    [
      'a door contact that measures temperature',
      'door',
      {
        'sensor.a': sensor('temperature'),
        'binary_sensor.a': sensor('door'),
      },
    ],
    ['a window contact', 'window', { 'binary_sensor.a': sensor('window') }],
    ['a motion sensor', 'motion', { 'binary_sensor.a': sensor('occupancy') }],
    ['a leak sensor', 'water', { 'binary_sensor.a': sensor('moisture') }],
    ['a smoke detector', 'smoke', { 'binary_sensor.a': sensor('smoke') }],
    ['an unknown device', null, { 'sensor.a': sensor('voltage'), 'update.a': state('off') }],
  ] as const)('ROW-1 recognises %s', (_, kind, states) => {
    const list = Object.keys(states).map((id) => entry(id));
    expect(read(list, states)?.kind).toBe(kind);
  });

  it('ROW-1 ignores diagnostic and configuration entities when it recognises a device', () => {
    const list = [
      entry('switch.child_lock', { entity_category: 'config' }),
      entry('sensor.chip', { entity_category: 'diagnostic' }),
      entry('binary_sensor.a'),
    ];
    const states = {
      'switch.child_lock': state('off'),
      'sensor.chip': sensor('temperature'),
      'binary_sensor.a': sensor('window'),
    };
    expect(read(list, states)?.kind).toBe('window');
  });
});
