import { describe, expect, it } from 'vitest';
import { parseConfig } from '../../src/config';

describe('configuration', () => {
  it('SRC-1 needs no option at all', () => {
    expect(parseConfig({})).toEqual({
      base_topic: 'zigbee2mqtt',
      show_scan: true,
      stale_after: 25,
      battery_low: 20,
      thresholds: { good: 100, weak: 30 },
    });
  });

  it('SRC-2 reads every option and ignores empty editor values', () => {
    const config = parseConfig({
      entity: 'sensor.map',
      scan_button: 'input_button.scan',
      title: 'Home',
      language: 'de',
      base_topic: 'z2m/',
      show_scan: false,
      stale_after: 2,
      thresholds: { good: 120, weak: 40 },
    });
    expect(config).toMatchObject({ entity: 'sensor.map', base_topic: 'z2m', stale_after: 2 });
    expect(parseConfig({ entity: '', stale_after: null }).entity).toBeUndefined();
  });

  it.each([
    [null, 'mapping'],
    [{ base_topic: 'a/+' }, 'wildcards'],
    [{ base_topic: '#' }, 'wildcards'],
    [{ base_topic: '/' }, 'empty'],
    [{ base_topic: 5 }, 'text'],
    [{ show_scan: 'yes' }, 'true or false'],
    [{ stale_after: 0 }, 'greater than 0'],
    [{ battery_low: -1 }, 'greater than 0'],
    [{ stale_after: '3' }, 'greater than 0'],
    [{ thresholds: 3 }, 'good'],
    [{ thresholds: { good: 20, weak: 30 } }, 'lower than'],
    [{ thresholds: { good: Number.NaN } }, 'greater than 0'],
  ])('SAFE-1 rejects %j', (input, message) => {
    expect(() => parseConfig(input)).toThrow(message);
  });

  it('I18N-1 A11Y-22 explains errors in the language of the card', () => {
    expect(() => parseConfig({ language: 'de', stale_after: 0 })).toThrow('größer als 0');
    expect(() => parseConfig({ language: 'fr', stale_after: 0 })).toThrow('greater than 0');
  });
});
