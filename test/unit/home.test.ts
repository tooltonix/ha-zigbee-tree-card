import { describe, expect, it } from 'vitest';
import { buildTree } from '../../src/model/build-tree';
import type { MeshTree, NetworkMap, TreeNode } from '../../src/model/types';
import { parseNetworkMapResponse } from '../../src/sources/zigbee2mqtt';
import { HOME, largeHome, networkMap } from '../fixtures/generate';
import home from '../fixtures/home.json';

const parse = (response: unknown): NetworkMap => {
  const map = parseNetworkMapResponse(JSON.stringify(response), 0);
  if (!map) throw new Error('not a map');
  return map;
};
const read = (response: unknown): MeshTree => buildTree(parse(response), 'en');
const flat = (entry: TreeNode): TreeNode[] => [entry, ...entry.children.flatMap(flat)];
const find = (tree: MeshTree, name: string): TreeNode | undefined =>
  tree.root ? flat(tree.root).find((entry) => entry.node.name === name) : undefined;
const childNames = (tree: MeshTree, name: string): string[] | undefined =>
  find(tree, name)?.children.map((child) => child.node.name);

describe('an invented home with 36 devices', () => {
  const tree = read(home);

  it('TREE-1: is what the generator writes', () => {
    expect(home).toEqual(networkMap(HOME, { brokenPage: 'Studio desk plug' }));
  });

  it('TREE-1: nests devices below plausible routers', () => {
    expect(childNames(tree, 'Coordinator')).toMatchInlineSnapshot(`
      [
        "Bedroom lamp",
        "Bookshelf light",
        "Dishwasher plug",
        "Hallway repeater",
        "Kitchen counter plug",
        "Laundry plug",
        "Living room plug",
        "Living room thermostat left",
        "Terrace door contact",
      ]
    `);
    expect(childNames(tree, 'Kitchen counter plug')).toMatchInlineSnapshot(`
      [
        "Kitchen climate sensor",
        "Kitchen thermostat",
        "Kitchen window contact",
        "Leak sensor sink",
      ]
    `);
    expect(tree.root ? Math.max(...flat(tree.root).map((entry) => entry.hops)) : 0).toBe(3);
  });

  it('TREE-4: lists the devices that a router left out of its answer', () => {
    expect(tree.unrouted.map((node) => node.name)).toEqual([
      'Skylight contact',
      'Studio window contact',
    ]);
  });

  it('MAP-10: knows which router left them out', () => {
    const incomplete = (response: unknown): string[] =>
      parse(response)
        .nodes.filter((node) => node.incomplete)
        .map((node) => node.name);
    expect(incomplete(home)).toEqual(['Studio desk plug']);
    expect(incomplete(networkMap(HOME))).toEqual([]);
  });

  it('TREE-4: finds a place for all devices if every answer is complete', () => {
    const complete = read(networkMap(HOME));
    expect(complete.unrouted).toEqual([]);
    expect(find(complete, 'Skylight contact')?.hops).toBeGreaterThan(1);
  });
});

it('PERF-2: builds the tree for 200 devices quickly', () => {
  const large = networkMap(largeHome(200));
  const start = performance.now();
  const tree = read(large);
  expect(performance.now() - start).toBeLessThan(100);
  expect(tree.root && flat(tree.root).length + tree.unrouted.length).toBe(200);
});
