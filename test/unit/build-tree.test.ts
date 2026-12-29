import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { buildTree } from '../../src/model/build-tree';
import type {
  MeshLink,
  MeshNode,
  MeshTree,
  NodeType,
  Relationship,
  TreeNode,
} from '../../src/model/types';

const node = (id: string, type: NodeType, name = id): MeshNode => ({
  id,
  name,
  type,
  lastSeen: null,
  scanFailed: false,
  incomplete: false,
});
const link = (
  source: string,
  target: string,
  lqi: number | null,
  relationship: Relationship = 'sibling',
): MeshLink => ({ source, target, lqi, relationship });
const tree = (nodes: MeshNode[], links: MeshLink[]): MeshTree =>
  buildTree({ scannedAt: null, nodes, links }, 'en');

/** `{ child: parent }` for every device in the tree. */
function parentsOf(result: MeshTree): Record<string, string> {
  const parents: Record<string, string> = {};
  const visit = (entry: TreeNode): void => {
    for (const child of entry.children) {
      parents[child.node.id] = entry.node.id;
      visit(child);
    }
  };
  if (result.root) visit(result.root);
  return parents;
}

const C = node('c', 'coordinator');

describe('buildTree', () => {
  it('TREE-1: puts the coordinator at the root and nests devices below their parent', () => {
    const result = tree(
      [node('e', 'end_device'), node('r', 'router'), C],
      [link('r', 'c', 150), link('e', 'r', 120, 'child')],
    );
    expect(result.root?.node.id).toBe('c');
    expect(result.root?.hops).toBe(0);
    expect(parentsOf(result)).toEqual({ r: 'c', e: 'r' });
    expect(result.root?.children[0]?.children[0]).toMatchObject({ hops: 2, lqi: 120 });
  });

  it('TREE-2: sorts routers before end devices, then by name', () => {
    const result = tree(
      [
        C,
        node('1', 'end_device', 'Attic'),
        node('2', 'router', 'plug 10'),
        node('3', 'router', 'Plug 2'),
        node('4', 'end_device', 'älterer Sensor'),
        node('5', 'end_device', 'Basement'),
      ],
      ['1', '2', '3', '4', '5'].map((id) => link(id, 'c', 100)),
    );
    expect(result.root?.children.map((child) => child.node.name)).toEqual([
      'Plug 2',
      'plug 10',
      'älterer Sensor',
      'Attic',
      'Basement',
    ]);
  });

  it('TREE-4: lists devices without a usable link', () => {
    const result = tree(
      [C, node('lone', 'end_device'), node('r', 'router'), node('far', 'end_device')],
      [link('far', 'r', 90, 'child')],
    );
    expect(result.unrouted.map((entry) => entry.id)).toEqual(['r', 'far', 'lone']);
    expect(result.root?.children).toEqual([]);
  });

  it('TREE-5: ignores loops, unknown devices and self links', () => {
    const result = tree(
      [C, node('a', 'router'), node('b', 'router')],
      [
        link('a', 'b', 200, 'child'),
        link('b', 'a', 200, 'child'),
        link('a', 'a', 255, 'child'),
        link('ghost', 'a', 255, 'child'),
        link('a', 'c', 60),
      ],
    );
    expect(parentsOf(result)).toEqual({ a: 'c', b: 'a' });
  });

  it('TREE-5: survives a map without a coordinator', () => {
    const result = tree([node('r', 'router')], []);
    expect(result.root).toBeNull();
    expect(result.unrouted).toHaveLength(1);
  });

  it('TREE-6: marks router positions as estimated and reported parents as not', () => {
    const result = tree(
      [C, node('r', 'router'), node('e', 'end_device'), node('g', 'end_device')],
      [link('r', 'c', 150), link('e', 'r', 90, 'child'), link('g', 'r', 90)],
    );
    const router = result.root?.children[0];
    expect(router?.estimated).toBe(true);
    expect(router?.children.map((child) => child.estimated)).toEqual([false, true]);
  });

  it('routes around a weak link through a strong extra hop', () => {
    const result = tree(
      [C, node('a', 'router'), node('b', 'router')],
      [link('a', 'c', 200), link('b', 'a', 180), link('b', 'c', 20)],
    );
    expect(parentsOf(result)).toEqual({ a: 'c', b: 'a' });
  });

  it('does not add a hop for a slightly better link', () => {
    const result = tree(
      [C, node('a', 'router'), node('b', 'router')],
      [link('a', 'c', 160), link('b', 'a', 200), link('b', 'c', 155)],
    );
    expect(parentsOf(result)).toEqual({ a: 'c', b: 'c' });
  });

  it('TREE-1: keeps a direct link that is only just below a strong one', () => {
    const result = tree(
      [C, node('a', 'router'), node('b', 'router')],
      [link('a', 'c', 160), link('b', 'a', 155), link('b', 'c', 148)],
    );
    expect(parentsOf(result)).toEqual({ a: 'c', b: 'c' });
  });

  it('TREE-6: does not use the parent a router reports: it only says where the router once joined', () => {
    const result = tree(
      [C, node('a', 'router'), node('b', 'router')],
      [link('a', 'c', 180), link('b', 'c', 180), link('a', 'b', 60, 'parent')],
    );
    expect(parentsOf(result)).toEqual({ a: 'c', b: 'c' });
  });

  it('counts the weaker value if both ends report a link', () => {
    const result = tree([C, node('a', 'router')], [link('a', 'c', 200), link('c', 'a', 80)]);
    expect(result.root?.children[0]?.lqi).toBe(80);
  });

  it('prefers a reported parent over a stronger neighbour', () => {
    const result = tree(
      [C, node('r', 'router'), node('e', 'end_device')],
      [link('r', 'c', 150), link('e', 'c', 250), link('e', 'r', 40, 'child')],
    );
    expect(parentsOf(result).e).toBe('r');
  });

  it('accepts the parent reported from the other end', () => {
    const result = tree(
      [C, node('r', 'router'), node('e', 'end_device')],
      [link('r', 'c', 150), link('r', 'e', 70, 'parent')],
    );
    expect(parentsOf(result).e).toBe('r');
  });

  it('takes the strongest of several reported parents, then the lowest ID', () => {
    const nodes = [C, node('a', 'router'), node('b', 'router'), node('e', 'end_device')];
    const routers = [link('a', 'c', 150), link('b', 'c', 150)];
    const strongest = [link('e', 'a', 50, 'child'), link('e', 'b', 90, 'child')];
    const tied = [link('e', 'b', 90, 'child'), link('e', 'a', 90, 'child')];
    expect(parentsOf(tree(nodes, [...routers, ...strongest])).e).toBe('b');
    expect(parentsOf(tree(nodes, [...routers, ...tied])).e).toBe('a');
  });

  it('never uses an end device as a parent', () => {
    const result = tree(
      [C, node('e', 'end_device'), node('f', 'end_device')],
      [link('e', 'c', 100, 'child'), link('f', 'e', 200, 'child')],
    );
    expect(result.unrouted.map((entry) => entry.id)).toEqual(['f']);
  });
});

describe('buildTree with random maps', () => {
  const ids = ['c', 'a', 'b', 'd', 'e', 'f', 'g', 'h'];
  const maps = fc.record({
    types: fc.array(fc.constantFrom<NodeType>('router', 'end_device'), {
      minLength: 7,
      maxLength: 7,
    }),
    links: fc.array(
      fc.record({
        source: fc.constantFrom(...ids, 'ghost'),
        target: fc.constantFrom(...ids),
        lqi: fc.option(fc.integer({ min: 1, max: 255 })),
        relationship: fc.constantFrom<Relationship>('parent', 'child', 'sibling', 'none'),
      }),
      { maxLength: 40 },
    ),
    order: fc.array(fc.nat(), { minLength: 40, maxLength: 40 }),
  });
  const nodesFor = (types: NodeType[]): MeshNode[] => [
    C,
    ...types.map((type, index) => node(ids[index + 1] as string, type)),
  ];

  it('TREE-4, TREE-5: shows every device exactly once', () => {
    fc.assert(
      fc.property(maps, ({ types, links }) => {
        const result = tree(nodesFor(types), links);
        const shown = ['c', ...Object.keys(parentsOf(result)), ...result.unrouted.map((n) => n.id)];
        expect(shown.sort()).toEqual([...ids].sort());
      }),
    );
  });

  it('gives the same result for any input order', () => {
    fc.assert(
      fc.property(maps, ({ types, links, order }) => {
        const shuffle = <T>(items: T[]): T[] =>
          items
            .map((item, index) => ({ item, key: order[index] as number }))
            .sort((a, b) => a.key - b.key)
            .map(({ item }) => item);
        const nodes = nodesFor(types);
        expect(tree(shuffle(nodes), shuffle(links))).toEqual(tree(nodes, links));
      }),
    );
  });
});
