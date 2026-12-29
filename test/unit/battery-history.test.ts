import { describe, expect, it, vi } from 'vitest';
import { lastBattery, loadLastBattery } from '../../src/ha/battery-history';

describe('last battery level', () => {
  it('DET-3: finds the last level and when it stopped being valid', () => {
    const history = [
      { s: '12', lu: 100 },
      { s: '8', lu: 200 },
      { s: 'unavailable', lu: 300 },
      { s: 'unknown', lu: 400 },
    ];
    expect(lastBattery(history, 1)).toEqual({ percent: 8, at: 300_000 });
    expect(lastBattery([{ s: '0', lu: 100 }], 500)).toEqual({ percent: 0, at: 500 });
  });

  it('DET-3: finds nothing without a level', () => {
    for (const history of [
      undefined,
      null,
      'x',
      [],
      [{ s: 'unavailable', lu: 1 }, { s: '' }, {}],
    ]) {
      expect(lastBattery(history, 1)).toBeNull();
    }
  });

  it('DET-3: asks for ten days of one entity', async () => {
    const callWS = vi.fn(async () => ({ 'sensor.b': [{ s: '9', lu: 1 }] }));
    const now = Date.UTC(2026, 11, 29);
    expect(await loadLastBattery(callWS as never, 'sensor.b', now)).toEqual({
      percent: 9,
      at: now,
    });
    expect(callWS).toHaveBeenCalledWith(
      expect.objectContaining({
        type: 'history/history_during_period',
        start_time: '2026-12-19T00:00:00.000Z',
        entity_ids: ['sensor.b'],
      }),
    );
    expect(await loadLastBattery((async () => null) as never, 'sensor.b', now)).toBeNull();
  });
});
