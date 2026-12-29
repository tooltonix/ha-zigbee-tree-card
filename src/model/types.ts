export type NodeType = 'coordinator' | 'router' | 'end_device';

export interface MeshNode {
  /** IEEE address, for example `0x00124b0000000001`. */
  id: string;
  name: string;
  type: NodeType;
  /** Milliseconds since the epoch. */
  lastSeen: number | null;
  /** The router did not answer when it was asked for its neighbours. */
  scanFailed: boolean;
  /** The router sent part of its answer twice, so other neighbours are probably missing. */
  incomplete: boolean;
}

export type Relationship = 'parent' | 'child' | 'sibling' | 'none';

/** `target` reported `source` as a neighbour. */
export interface MeshLink {
  source: string;
  target: string;
  lqi: number | null;
  /** What `source` is to `target`. */
  relationship: Relationship;
}

export interface NetworkMap {
  /** Milliseconds since the epoch, or null if unknown. */
  scannedAt: number | null;
  nodes: MeshNode[];
  links: MeshLink[];
}

export interface TreeNode {
  node: MeshNode;
  /** Link quality to the parent according to the map. */
  lqi: number | null;
  /** True if the parent was inferred from link quality instead of reported. */
  estimated: boolean;
  hops: number;
  children: TreeNode[];
}

export interface MeshTree {
  root: TreeNode | null;
  /** Devices without a usable link. */
  unrouted: MeshNode[];
}
