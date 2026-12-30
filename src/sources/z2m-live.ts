import type { HassConnection, HomeAssistant, Unsubscribe } from '../ha/types';
import { instant } from '../model/time';
import type { NetworkMap } from '../model/types';
import { parseNetworkMapResponse } from './zigbee2mqtt';

export const requestTopic = (baseTopic: string): string => `${baseTopic}/bridge/request/networkmap`;

/** Publishes a scan request. Only administrators may do this. */
export function requestScan(
  callService: HomeAssistant['callService'],
  baseTopic: string,
): Promise<unknown> {
  return callService('mqtt', 'publish', {
    topic: requestTopic(baseTopic),
    payload: JSON.stringify({ type: 'raw', routes: false }),
  });
}

const cacheKey = (baseTopic: string): string => `zigbee-tree-card:map:${baseTopic}`;

/** Without this check, a damaged entry would break the card on every visit. */
const isMap = ({ scannedAt, nodes, links }: NetworkMap): boolean =>
  (scannedAt === null || instant(scannedAt) !== null) &&
  nodes.every(
    ({ id, name, type, lastSeen }) =>
      typeof id === 'string' &&
      typeof name === 'string' &&
      ['coordinator', 'router', 'end_device'].includes(type) &&
      (lastSeen === null || instant(lastSeen) !== null),
  ) &&
  links.every(({ source, target }) => typeof source === 'string' && typeof target === 'string');

export function loadCachedMap(baseTopic: string): NetworkMap | null {
  try {
    // Anything of another shape throws here or in the check.
    const map = JSON.parse(localStorage.getItem(cacheKey(baseTopic)) ?? '') as NetworkMap;
    return isMap(map) ? map : null;
  } catch {
    return null;
  }
}

function saveMap(baseTopic: string, map: NetworkMap): void {
  try {
    localStorage.setItem(cacheKey(baseTopic), JSON.stringify(map));
  } catch {
    // Storage is full or blocked; the map then only lasts as long as the page.
  }
}

/** Receives scan results directly over MQTT. */
export class LiveSource {
  private subscription: Promise<void> | undefined;
  private unsubscribe: Unsubscribe | undefined;
  private stopped = false;

  constructor(
    private readonly connection: HassConnection,
    private readonly baseTopic: string,
    private readonly onMap: (map: NetworkMap) => void,
  ) {}

  /** Resolves once subscribed, so that a request cannot overtake the subscription. */
  start(): Promise<void> {
    this.subscription ??= this.connection
      .subscribeMessage<{ payload: string }>(
        (message) => {
          const map = parseNetworkMapResponse(message.payload, Date.now());
          if (!map || this.stopped) return;
          saveMap(this.baseTopic, map);
          this.onMap(map);
        },
        { type: 'mqtt/subscribe', topic: `${this.baseTopic}/bridge/response/networkmap` },
      )
      .then(
        (unsubscribe) => {
          if (this.stopped) unsubscribe();
          else this.unsubscribe = unsubscribe;
        },
        (error: unknown) => {
          this.subscription = undefined;
          throw error;
        },
      );
    return this.subscription;
  }

  stop(): void {
    this.stopped = true;
    this.unsubscribe?.();
    this.unsubscribe = undefined;
  }
}
