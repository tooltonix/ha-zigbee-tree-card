import { type Key, localizer } from './i18n';
import { DEFAULT_THRESHOLDS, type Thresholds } from './model/link-quality';

export const DEFAULT_SENSOR = 'sensor.zigbee_network_map';
export const DEFAULT_SCAN_BUTTON = 'input_button.zigbee_map_scan';

export interface CardConfig {
  entity?: string;
  scan_button?: string;
  title?: string;
  language?: string;
  base_topic: string;
  show_scan: boolean;
  /** Hours. */
  stale_after: number;
  /** Percent. */
  battery_low: number;
  thresholds: Thresholds;
}

/** Errors use the language of the page, because Home Assistant shows them in place of the card. */
export const pageLanguage = (): string =>
  (typeof document === 'undefined' ? '' : document.documentElement.lang) || 'en';

type Fail = (reason: Key, key?: string) => never;

/** Empty values come from the visual editor and mean "not set". */
const unset = (value: unknown): boolean => value === undefined || value === null || value === '';

function text(raw: Record<string, unknown>, key: string, fail: Fail): string | undefined {
  const value = raw[key];
  if (unset(value)) return undefined;
  return typeof value === 'string' ? value : fail('config_text', key);
}

function positive(value: unknown, key: string, fallback: number, fail: Fail): number {
  if (unset(value)) return fallback;
  return typeof value === 'number' && Number.isFinite(value) && value > 0
    ? value
    : fail('config_positive', key);
}

export function parseConfig(input: unknown): CardConfig {
  const raw = (input ?? {}) as Record<string, unknown>;
  const { t } = localizer(typeof raw.language === 'string' ? raw.language : pageLanguage());
  const fail: Fail = (reason, key = '') => {
    throw new Error(`zigbee-tree-card: ${t(reason, { key })}`);
  };
  if (typeof input !== 'object' || input === null) fail('config_mapping');

  const base = text(raw, 'base_topic', fail) ?? 'zigbee2mqtt';
  if (/[+#]/.test(base)) fail('config_wildcards', 'base_topic');
  const baseTopic = base.replace(/\/+$/, '');
  if (!baseTopic) fail('config_empty', 'base_topic');

  const showScan = raw.show_scan ?? true;
  if (typeof showScan !== 'boolean') fail('config_boolean', 'show_scan');

  const limits = (raw.thresholds ?? {}) as Record<string, unknown>;
  if (typeof limits !== 'object') fail('config_thresholds', 'thresholds');
  const good = positive(limits.good, 'thresholds.good', DEFAULT_THRESHOLDS.good, fail);
  const weak = positive(limits.weak, 'thresholds.weak', DEFAULT_THRESHOLDS.weak, fail);
  if (weak >= good) fail('config_order');

  const config: CardConfig = {
    base_topic: baseTopic,
    show_scan: showScan as boolean,
    stale_after: positive(raw.stale_after, 'stale_after', 25, fail),
    battery_low: positive(raw.battery_low, 'battery_low', 20, fail),
    thresholds: { good, weak },
  };
  for (const key of ['entity', 'scan_button', 'title', 'language'] as const) {
    const value = text(raw, key, fail);
    if (value !== undefined) config[key] = value;
  }
  return config;
}
