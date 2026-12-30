import { instant } from '../model/time';
import type { MeshLink, MeshNode, NetworkMap, NodeType, Relationship } from '../model/types';

const NODE_TYPES = new Map<unknown, NodeType>([
  ['Coordinator', 'coordinator'],
  ['Router', 'router'],
  ['EndDevice', 'end_device'],
]);

const RELATIONSHIPS: Relationship[] = ['parent', 'child', 'sibling', 'none'];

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
      type: NODE_TYPES.get(raw.type) ?? 'end_device',
      lastSeen: instant(lastSeen),
      scanFailed: Array.isArray(raw.failed) && raw.failed.includes('lqi'),
      incomplete: false,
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

/**
 * Some routers send a page of their neighbour table twice and skip another one. The scan reports
 * no error then, but the same neighbour appears twice in the table of that router.
 */
function toMap(scannedAt: number | null, nodes: MeshNode[], links: MeshLink[]): NetworkMap {
  const seen = new Set<string>();
  const incomplete = new Set<string>();
  for (const { source, target } of links) {
    const report = `${source} ${target}`;
    if (seen.has(report)) incomplete.add(target);
    seen.add(report);
  }
  return {
    scannedAt,
    nodes: nodes.map((node) => ({ ...node, incomplete: incomplete.has(node.id) })),
    links,
  };
}

/** Reads the attributes of the map sensor from `examples/network-map.yaml`. */
export function parseMapSensor(state: string, attributes: Fields): NetworkMap | null {
  if (!Array.isArray(attributes.nodes) || !Array.isArray(attributes.links)) return null;
  const scannedAt = Date.parse(state);
  return toMap(
    Number.isFinite(scannedAt) ? scannedAt : null,
    objects(attributes.nodes).flatMap((n) => parseNode(n.id, n.name, n, n.last_seen)),
    objects(attributes.links).flatMap((l) => parseLink(l.source, l.target, l)),
  );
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
  return toMap(
    receivedAt,
    objects(data.value.nodes).flatMap((n) => parseNode(n.ieeeAddr, n.friendlyName, n, n.lastSeen)),
    objects(data.value.links).flatMap((l) => parseLink(address(l.source), address(l.target), l)),
  );
}
