import type { MeshLink, MeshNode, NetworkMap, NodeType, Relationship } from '../model/types';

const NODE_TYPES: Record<string, NodeType> = {
  Coordinator: 'coordinator',
  Router: 'router',
  EndDevice: 'end_device',
};

const RELATIONSHIPS: Relationship[] = ['parent', 'child', 'sibling', 'none'];

export const MAP_SCHEMA = 1;

type Fields = Record<string, unknown>;

const isObject = (value: unknown): value is Fields =>
  typeof value === 'object' && value !== null && !Array.isArray(value);
const objects = (value: unknown): Fields[] => (Array.isArray(value) ? value.filter(isObject) : []);
const text = (value: unknown): string | null =>
  typeof value === 'string' && value !== '' ? value : null;
const positive = (value: unknown): number | null =>
  typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : null;

function parseNode(id: unknown, name: unknown, raw: Fields, lastSeen: unknown): MeshNode[] {
  const nodeId = text(id);
  if (!nodeId) return [];
  return [
    {
      id: nodeId,
      name: text(name) ?? nodeId,
      type: NODE_TYPES[String(raw.type)] ?? 'end_device',
      lastSeen: positive(lastSeen),
      scanFailed: Array.isArray(raw.failed) && raw.failed.includes('lqi'),
    },
  ];
}

function parseLink(source: unknown, target: unknown, raw: Fields): MeshLink[] {
  const from = text(source);
  const to = text(target);
  if (!from || !to) return [];
  return [
    {
      source: from,
      target: to,
      lqi: positive(raw.lqi),
      relationship: RELATIONSHIPS[raw.relationship as number] ?? 'none',
    },
  ];
}

/** Reads the attributes of the map sensor from `examples/network-map.yaml`. */
export function parseMapSensor(state: string, attributes: Fields): NetworkMap | null {
  if (!Array.isArray(attributes.nodes) || !Array.isArray(attributes.links)) return null;
  const scannedAt = Date.parse(state);
  return {
    scannedAt: Number.isFinite(scannedAt) ? scannedAt : null,
    nodes: objects(attributes.nodes).flatMap((n) => parseNode(n.id, n.name, n, n.last_seen)),
    links: objects(attributes.links).flatMap((l) => parseLink(l.source, l.target, l)),
  };
}

/** Reads a `bridge/response/networkmap` message. Returns null if it is not a raw map. */
export function parseNetworkMapResponse(payload: string, receivedAt: number): NetworkMap | null {
  let message: unknown;
  try {
    message = JSON.parse(payload);
  } catch {
    return null;
  }
  if (!isObject(message) || message.status !== 'ok') return null;
  const data = message.data;
  if (!isObject(data) || data.type !== 'raw' || !isObject(data.value)) return null;
  const address = (value: unknown): unknown => (isObject(value) ? value.ieeeAddr : undefined);
  return {
    scannedAt: receivedAt,
    nodes: objects(data.value.nodes).flatMap((n) =>
      parseNode(n.ieeeAddr, n.friendlyName, n, n.lastSeen),
    ),
    links: objects(data.value.links).flatMap((l) =>
      parseLink(address(l.source), address(l.target), l),
    ),
  };
}
