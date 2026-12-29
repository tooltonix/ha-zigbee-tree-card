import type { HomeAssistant } from './types';

export interface LastBattery {
  percent: number;
  /** When it was last valid, in milliseconds since the epoch. */
  at: number;
}

/** An entry of `history/history_during_period`: state and the time it was updated, in seconds. */
interface HistoryState {
  s?: unknown;
  lu?: unknown;
}

const DAYS = 10;

/** The last numeric state. It was valid until the next entry replaced it. */
export function lastBattery(history: unknown, now: number): LastBattery | null {
  const states = Array.isArray(history) ? (history as HistoryState[]) : [];
  for (let i = states.length - 1; i >= 0; i--) {
    const value = states[i]?.s;
    const percent = typeof value === 'string' && value.trim() !== '' ? Number(value) : Number.NaN;
    if (!Number.isFinite(percent)) continue;
    const until = states[i + 1]?.lu;
    return { percent, at: typeof until === 'number' ? until * 1000 : now };
  }
  return null;
}

/** Reads the last battery level of an unavailable device. By default, history lasts ten days. */
export async function loadLastBattery(
  callWS: HomeAssistant['callWS'],
  entityId: string,
  now: number,
): Promise<LastBattery | null> {
  const result = await callWS<Record<string, unknown> | null>({
    type: 'history/history_during_period',
    start_time: new Date(now - DAYS * 86_400_000).toISOString(),
    end_time: new Date(now).toISOString(),
    entity_ids: [entityId],
    minimal_response: true,
    no_attributes: true,
  });
  return lastBattery(result?.[entityId], now);
}
