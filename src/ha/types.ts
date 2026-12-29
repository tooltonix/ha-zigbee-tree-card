/** The few Home Assistant types the card needs. */

export interface HassEntity {
  state: string;
  attributes: Record<string, unknown>;
}

export interface HassDevice {
  id: string;
  identifiers: [string, string][];
}

/** An entry of `config/entity_registry/list`. */
export interface RegistryEntry {
  entity_id: string;
  device_id: string | null;
  unique_id: string;
  disabled_by: string | null;
  hidden_by: string | null;
  entity_category: string | null;
}

export type Unsubscribe = () => unknown;

export interface HassConnection {
  subscribeMessage<T>(
    callback: (message: T) => void,
    message: { type: string; [key: string]: unknown },
  ): Promise<Unsubscribe>;
  subscribeEvents(callback: () => void, eventType: string): Promise<Unsubscribe>;
}

export interface HomeAssistant {
  states: Record<string, HassEntity | undefined>;
  devices: Record<string, HassDevice>;
  user?: { is_admin: boolean };
  connected?: boolean;
  language?: string;
  locale?: { language: string; time_format?: string };
  connection: HassConnection;
  callWS<T>(message: { type: string }): Promise<T>;
  callService(domain: string, service: string, data?: Record<string, unknown>): Promise<unknown>;
}
