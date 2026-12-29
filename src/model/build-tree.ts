import { linkCost } from './link-quality';
import type { MeshLink, MeshNode, MeshTree, NetworkMap, NodeType, TreeNode } from './types';

interface Parent {
  id: string;
  lqi: number | null;
  estimated: boolean;
}

const RANK: Record<NodeType, number> = { coordinator: 0, router: 1, end_device: 2 };

/** Code unit order: the same on every device, unlike a locale-aware comparison. */
const byId = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0);

/** Higher link quality first, then the lower ID. Unknown link quality comes last. */
function isBetter(lqi: number | null, id: string, best: Parent | undefined): boolean {
  if (!best) return true;
  const difference = (lqi ?? -1) - (best.lqi ?? -1);
  return difference !== 0 ? difference > 0 : byId(id, best.id) < 0;
}

/** The weaker of two reports about the same link. */
const weaker = (a: number | null, b: number | null): number | null =>
  a === null ? b : b === null ? a : Math.min(a, b);

/** Link quality between any two linked nodes, in both directions. */
function buildNeighbours(links: MeshLink[]): Map<string, Map<string, number | null>> {
  const neighbours = new Map<string, Map<string, number | null>>();
  const add = (from: string, to: string, lqi: number | null): void => {
    let entry = neighbours.get(from);
    if (!entry) {
      entry = new Map();
      neighbours.set(from, entry);
    }
    entry.set(to, entry.has(to) ? weaker(entry.get(to) ?? null, lqi) : lqi);
  };
  for (const { source, target, lqi } of links) {
    add(source, target, lqi);
    add(target, source, lqi);
  }
  return neighbours;
}

/** Cheapest path from the coordinator to every reachable router (Dijkstra). */
function placeRouters(
  root: MeshNode,
  nodes: Map<string, MeshNode>,
  neighbours: Map<string, Map<string, number | null>>,
): Map<string, Parent> {
  const parents = new Map<string, Parent>();
  const cost = new Map<string, number>([[root.id, 0]]);
  const open = new Set([root.id]);
  const done = new Set<string>();

  while (open.size > 0) {
    const current = [...open].reduce((a, b) => {
      const difference = (cost.get(a) as number) - (cost.get(b) as number);
      return difference < 0 || (difference === 0 && byId(a, b) < 0) ? a : b;
    });
    open.delete(current);
    done.add(current);

    for (const [id, lqi] of neighbours.get(current) ?? []) {
      if (done.has(id) || nodes.get(id)?.type !== 'router') continue;
      const next = (cost.get(current) as number) + linkCost(lqi);
      const known = cost.get(id);
      if (
        known === undefined ||
        next < known ||
        (next === known && isBetter(lqi, current, parents.get(id)))
      ) {
        cost.set(id, next);
        parents.set(id, { id: current, lqi, estimated: true });
        open.add(id);
      }
    }
  }
  return parents;
}

/** The parent an end device or its router reported. The strongest link wins. */
function reportedParents(
  links: MeshLink[],
  nodes: Map<string, MeshNode>,
  placed: ReadonlySet<string>,
): Map<string, Parent> {
  const parents = new Map<string, Parent>();
  for (const { source, target, lqi, relationship } of links) {
    if (relationship !== 'child' && relationship !== 'parent') continue;
    const [child, parent] = relationship === 'child' ? [source, target] : [target, source];
    if (nodes.get(child)?.type !== 'end_device' || !placed.has(parent)) continue;
    if (isBetter(lqi, parent, parents.get(child))) {
      parents.set(child, { id: parent, lqi, estimated: false });
    }
  }
  return parents;
}

export function buildTree(map: NetworkMap, locale?: string): MeshTree {
  const nodes = new Map(map.nodes.map((node) => [node.id, node]));
  const links = map.links.filter(
    ({ source, target }) => source !== target && nodes.has(source) && nodes.has(target),
  );
  const coordinators = [...nodes.values()].filter((node) => node.type === 'coordinator');
  const root = coordinators.sort((a, b) => byId(a.id, b.id))[0];

  const parents = new Map<string, Parent>();
  if (root) {
    const neighbours = buildNeighbours(links);
    for (const [id, parent] of placeRouters(root, nodes, neighbours)) parents.set(id, parent);
    const placed = new Set([root.id, ...parents.keys()]);
    const reported = reportedParents(links, nodes, placed);

    for (const { id, type } of nodes.values()) {
      if (type !== 'end_device') continue;
      let parent = reported.get(id);
      if (!parent) {
        for (const [candidate, lqi] of neighbours.get(id) ?? []) {
          if (placed.has(candidate) && isBetter(lqi, candidate, parent)) {
            parent = { id: candidate, lqi, estimated: true };
          }
        }
      }
      if (parent) parents.set(id, parent);
    }
  }

  const collator = new Intl.Collator(locale, { numeric: true, sensitivity: 'base' });
  const compare = (a: MeshNode, b: MeshNode): number =>
    RANK[a.type] - RANK[b.type] || collator.compare(a.name, b.name) || byId(a.id, b.id);

  const childrenOf = new Map<string, MeshNode[]>();
  const unrouted: MeshNode[] = [];
  for (const node of [...nodes.values()].sort(compare)) {
    if (node === root) continue;
    const parent = parents.get(node.id);
    if (!parent) {
      unrouted.push(node);
      continue;
    }
    const siblings = childrenOf.get(parent.id);
    if (siblings) siblings.push(node);
    else childrenOf.set(parent.id, [node]);
  }

  const toTree = (node: MeshNode, hops: number): TreeNode => {
    const parent = parents.get(node.id);
    return {
      node,
      lqi: parent?.lqi ?? null,
      estimated: parent?.estimated ?? false,
      hops,
      children: (childrenOf.get(node.id) ?? []).map((child) => toTree(child, hops + 1)),
    };
  };

  return { root: root ? toTree(root, 0) : null, unrouted };
}
