import type { HassConnection, HomeAssistant, Unsubscribe } from '../ha/types';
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

export function loadCachedMap(baseTopic: string): NetworkMap | null {
  try {
    const map = JSON.parse(
      localStorage.getItem(cacheKey(baseTopic)) ?? 'null',
    ) as NetworkMap | null;
    return map && Array.isArray(map.nodes) && Array.isArray(map.links) ? map : null;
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
