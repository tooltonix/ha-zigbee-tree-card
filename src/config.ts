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

const fail = (message: string): never => {
  throw new Error(`zigbee-tree-card: ${message}`);
};

/** Empty values come from the visual editor and mean "not set". */
const unset = (value: unknown): boolean => value === undefined || value === null || value === '';

function text(raw: Record<string, unknown>, key: string): string | undefined {
  const value = raw[key];
  if (unset(value)) return undefined;
  return typeof value === 'string' ? value : fail(`"${key}" must be text.`);
}

function positive(value: unknown, key: string, fallback: number): number {
  if (unset(value)) return fallback;
  return typeof value === 'number' && Number.isFinite(value) && value > 0
    ? value
    : fail(`"${key}" must be a number greater than 0.`);
}

export function parseConfig(input: unknown): CardConfig {
  if (typeof input !== 'object' || input === null) fail('the configuration must be a mapping.');
  const raw = input as Record<string, unknown>;

  const base = text(raw, 'base_topic') ?? 'zigbee2mqtt';
  if (/[+#]/.test(base)) fail('"base_topic" must not contain the MQTT wildcards + or #.');
  const baseTopic = base.replace(/\/+$/, '');
  if (!baseTopic) fail('"base_topic" must not be empty.');

  const showScan = raw.show_scan ?? true;
  if (typeof showScan !== 'boolean') fail('"show_scan" must be true or false.');

  const limits = (raw.thresholds ?? {}) as Record<string, unknown>;
  if (typeof limits !== 'object') fail('"thresholds" must contain "good" and "weak".');
  const good = positive(limits.good, 'thresholds.good', DEFAULT_THRESHOLDS.good);
  const weak = positive(limits.weak, 'thresholds.weak', DEFAULT_THRESHOLDS.weak);
  if (weak >= good) fail('"thresholds.weak" must be lower than "thresholds.good".');

  const config: CardConfig = {
    base_topic: baseTopic,
    show_scan: showScan as boolean,
    stale_after: positive(raw.stale_after, 'stale_after', 25),
    battery_low: positive(raw.battery_low, 'battery_low', 20),
    thresholds: { good, weak },
  };
  for (const key of ['entity', 'scan_button', 'title', 'language'] as const) {
    const value = text(raw, key);
    if (value !== undefined) config[key] = value;
  }
  return config;
}
