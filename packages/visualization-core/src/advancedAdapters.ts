import type {
  ExecutionSnapshot,
  RawObjectGraphNode,
  RawObjectRef,
  VisualizerAdapter,
} from './index.js';

export interface DpTableViewItem {
  name: string;
  dimensions: 1 | 2;
  rows: unknown[][];
  changedCells: Array<[number, number]>;
  writtenZeroCells?: Array<[number, number]>;
  activeRow: number | null;
  activeCol: number | null;
}

export interface BacktrackingBoardViewItem {
  name: string;
  kind: 'grid' | 'queens-col';
  board: string[][];
  recursionDepth: number;
}

export interface DsuComponentItem {
  root: number;
  members: number[];
}

export interface DsuForestViewModel {
  parentVar: string;
  parents: number[];
  ranks: number[];
  components: DsuComponentItem[];
}

export interface SegmentFenwickViewItem {
  name: string;
  kind: 'segment-tree' | 'fenwick-tree';
  values: unknown[];
  changedIndices: number[];
}

export interface TrieNodeView {
  refId: string;
  label: string;
  isEnd: boolean;
  children: Array<{ edgeLabel: string; childRefId: string }>;
}

export interface TrieViewModel {
  rootRefId: string;
  nodes: Record<string, TrieNodeView>;
}

export interface BitOpRecord {
  expression: string;
  operator: string;
  targetVariable: string;
  previousValue?: number;
  newValue: number;
  binary32: string;
}

function isObjRef(val: unknown): val is RawObjectRef {
  return (
    typeof val === 'object' &&
    val !== null &&
    typeof (val as RawObjectRef).refId === 'string' &&
    typeof (val as RawObjectRef).typeName === 'string'
  );
}

export class DpTableAdapter implements VisualizerAdapter<{ tables: DpTableViewItem[] }> {
  readonly id = 'dp-table';
  readonly label = 'DP / Memoization Table';
  readonly priority = 49;

  private findDpVars(snapshot: ExecutionSnapshot): Array<[string, unknown[]]> {
    const dpNames = ['dp', 'memo', 'table', 'knapsack', 'lcs', 'dist', 'ways'];
    return Object.entries(snapshot.variables).filter(
      (entry): entry is [string, unknown[]] =>
        dpNames.some((n) => entry[0].toLowerCase().includes(n)) &&
        Array.isArray(entry[1]) &&
        entry[1].length > 0,
    );
  }

  supports(snapshot: ExecutionSnapshot): boolean {
    return this.findDpVars(snapshot).length > 0;
  }

  buildViewModel(snapshot: ExecutionSnapshot): { tables: DpTableViewItem[] } {
    const rowVar = snapshot.variables['i'] ?? snapshot.variables['r'];
    const colVar = snapshot.variables['w'] ?? snapshot.variables['j'] ?? snapshot.variables['c'];

    const tables: DpTableViewItem[] = this.findDpVars(snapshot).map(([name, val]) => {
      const is2D = Array.isArray(val[0]);
      const rows: unknown[][] = is2D ? (val as unknown[][]) : [val];
      const changedCells: Array<[number, number]> = [];
      const prev = snapshot.changedVariables[name]?.previousValue;

      if (Array.isArray(prev)) {
        if (is2D) {
          for (let r = 0; r < Math.min(prev.length, rows.length); r++) {
            const pr: unknown = prev[r];
            const nr = rows[r];
            if (Array.isArray(pr) && Array.isArray(nr)) {
              for (let c = 0; c < Math.min(pr.length, nr.length); c++) {
                if (JSON.stringify(pr[c]) !== JSON.stringify(nr[c])) {
                  changedCells.push([r, c]);
                }
              }
            }
          }
        } else {
          for (let c = 0; c < Math.min(prev.length, rows[0]!.length); c++) {
            if (JSON.stringify(prev[c]) !== JSON.stringify(rows[0]![c])) {
              changedCells.push([0, c]);
            }
          }
        }
      }

      const activeRow =
        is2D && typeof rowVar === 'number' && rowVar >= 0 && rowVar < rows.length ? rowVar : null;
      const colCount = rows[0]?.length ?? 0;
      const activeCol =
        typeof colVar === 'number' && colVar >= 0 && colVar < colCount ? colVar : null;

      const writtenZeroCells: Array<[number, number]> = [];
      for (const [cr, cc] of changedCells) {
        if (rows[cr]?.[cc] === 0) {
          writtenZeroCells.push([cr, cc]);
        }
      }

      return {
        name,
        dimensions: is2D ? 2 : 1,
        rows,
        changedCells,
        writtenZeroCells,
        activeRow,
        activeCol,
      };
    });

    return { tables };
  }
}

export class BacktrackingBoardAdapter implements VisualizerAdapter<{
  boards: BacktrackingBoardViewItem[];
}> {
  readonly id = 'backtracking-board';
  readonly label = 'Backtracking State Board';
  readonly priority = 47;

  private findBoards(snapshot: ExecutionSnapshot): Array<[string, unknown]> {
    const names = ['board', 'queens', 'col', 'cols'];
    return Object.entries(snapshot.variables).filter(
      ([name, val]) =>
        names.includes(name.toLowerCase()) &&
        Array.isArray(val) &&
        val.length > 0 &&
        val.length <= 16,
    );
  }

  supports(snapshot: ExecutionSnapshot): boolean {
    return this.findBoards(snapshot).length > 0;
  }

  buildViewModel(snapshot: ExecutionSnapshot): { boards: BacktrackingBoardViewItem[] } {
    const boards: BacktrackingBoardViewItem[] = [];
    for (const [name, val] of this.findBoards(snapshot)) {
      if (!Array.isArray(val)) continue;
      if (Array.isArray(val[0])) {
        const grid = (val as unknown[][]).map((row) =>
          row.map((cell) =>
            typeof cell === 'string' || typeof cell === 'number' || typeof cell === 'boolean'
              ? String(cell)
              : '.',
          ),
        );
        boards.push({
          name,
          kind: 'grid',
          board: grid,
          recursionDepth: snapshot.callStack.length,
        });
      } else if (val.every((x): x is number => typeof x === 'number')) {
        const cols = val;
        const n = cols.length;
        const grid: string[][] = Array.from({ length: n }, (_, r) =>
          Array.from({ length: n }, (_, c) => (cols[r] === c ? 'Q' : '.')),
        );
        boards.push({
          name,
          kind: 'queens-col',
          board: grid,
          recursionDepth: snapshot.callStack.length,
        });
      }
    }
    return { boards };
  }
}

export class DsuForestAdapter implements VisualizerAdapter<DsuForestViewModel> {
  readonly id = 'dsu-forest';
  readonly label = 'Disjoint Set Union (DSU)';
  readonly priority = 46;

  private findParentVar(snapshot: ExecutionSnapshot): [string, number[]] | null {
    for (const name of ['parent', 'par', 'p', 'dsu']) {
      const val = snapshot.variables[name];
      if (
        Array.isArray(val) &&
        val.length > 0 &&
        val.length <= 64 &&
        val.every((x) => typeof x === 'number' && Number.isInteger(x) && x >= 0 && x < val.length)
      ) {
        return [name, val as number[]];
      }
    }
    return null;
  }

  supports(snapshot: ExecutionSnapshot): boolean {
    return this.findParentVar(snapshot) !== null;
  }

  buildViewModel(snapshot: ExecutionSnapshot): DsuForestViewModel {
    const [parentVar, parents] = this.findParentVar(snapshot)!;
    const rankVar = snapshot.variables['rank'] ?? snapshot.variables['size'];
    const ranks = Array.isArray(rankVar) ? rankVar.map((x) => (typeof x === 'number' ? x : 0)) : [];

    const findRoot = (x: number): number => {
      let cur = x;
      const seen = new Set<number>();
      while (parents[cur] !== undefined && parents[cur] !== cur && !seen.has(cur)) {
        seen.add(cur);
        cur = parents[cur]!;
      }
      return cur;
    };

    const groups = new Map<number, number[]>();
    for (let i = 0; i < parents.length; i++) {
      const r = findRoot(i);
      const list = groups.get(r) ?? [];
      list.push(i);
      groups.set(r, list);
    }

    const components: DsuComponentItem[] = Array.from(groups.entries()).map(([root, members]) => ({
      root,
      members,
    }));

    return { parentVar, parents, ranks, components };
  }
}

export class SegmentFenwickAdapter implements VisualizerAdapter<{
  trees: SegmentFenwickViewItem[];
}> {
  readonly id = 'segment-fenwick';
  readonly label = 'Segment / Fenwick Tree';
  readonly priority = 44;

  private findTreeVars(
    snapshot: ExecutionSnapshot,
  ): Array<{ name: string; kind: 'segment-tree' | 'fenwick-tree'; values: unknown[] }> {
    const out: Array<{ name: string; kind: 'segment-tree' | 'fenwick-tree'; values: unknown[] }> =
      [];
    for (const [name, val] of Object.entries(snapshot.variables)) {
      if (!Array.isArray(val) || val.length === 0 || Array.isArray(val[0])) continue;
      const lower = name.toLowerCase();
      if (lower.includes('bit') || lower.includes('fenwick')) {
        out.push({ name, kind: 'fenwick-tree', values: val });
      } else if (lower === 'seg' || lower === 'segtree' || lower === 'tree') {
        out.push({ name, kind: 'segment-tree', values: val });
      }
    }
    return out;
  }

  supports(snapshot: ExecutionSnapshot): boolean {
    return this.findTreeVars(snapshot).length > 0;
  }

  buildViewModel(snapshot: ExecutionSnapshot): { trees: SegmentFenwickViewItem[] } {
    const trees = this.findTreeVars(snapshot).map((item) => {
      const changedIndices: number[] = [];
      const prev = snapshot.changedVariables[item.name]?.previousValue;
      if (Array.isArray(prev)) {
        for (let i = 0; i < Math.min(prev.length, item.values.length); i++) {
          if (JSON.stringify(prev[i]) !== JSON.stringify(item.values[i])) {
            changedIndices.push(i);
          }
        }
      }
      return {
        ...item,
        changedIndices,
      };
    });
    return { trees };
  }
}

export class TrieAdapter implements VisualizerAdapter<TrieViewModel> {
  readonly id = 'trie-structure';
  readonly label = 'Trie (Prefix Tree)';
  readonly priority = 51;

  private findTrieRoot(snapshot: ExecutionSnapshot): string | null {
    if (!snapshot.objectGraph) return null;
    for (const root of snapshot.objectGraph.roots) {
      const node = snapshot.objectGraph.nodes[root.refId];
      if (node && Array.isArray(node.fields['children'])) {
        return root.refId;
      }
    }
    return null;
  }

  supports(snapshot: ExecutionSnapshot): boolean {
    return this.findTrieRoot(snapshot) !== null;
  }

  buildViewModel(snapshot: ExecutionSnapshot): TrieViewModel {
    const graph = snapshot.objectGraph!;
    const rootRefId = this.findTrieRoot(snapshot)!;
    const nodes: Record<string, TrieNodeView> = {};
    const queue = [{ refId: rootRefId, label: 'root' }];
    const visited = new Set<string>();

    while (queue.length > 0) {
      const { refId, label } = queue.shift()!;
      if (visited.has(refId)) continue;
      visited.add(refId);
      const raw: RawObjectGraphNode | undefined = graph.nodes[refId];
      if (!raw) continue;

      const isEnd = Boolean(raw.fields['isEnd'] ?? raw.fields['end'] ?? raw.fields['isWord']);
      const childrenArr = Array.isArray(raw.fields['children']) ? raw.fields['children'] : [];
      const children: Array<{ edgeLabel: string; childRefId: string }> = [];

      for (let i = 0; i < childrenArr.length; i++) {
        const child: unknown = childrenArr[i];
        if (isObjRef(child)) {
          const ch =
            childrenArr.length === 26
              ? String.fromCharCode(97 + i)
              : childrenArr.length === 128
                ? String.fromCharCode(i)
                : String(i);
          children.push({ edgeLabel: ch, childRefId: child.refId });
          queue.push({ refId: child.refId, label: ch });
        }
      }

      nodes[refId] = { refId, label, isEnd, children };
    }

    return { rootRefId, nodes };
  }
}

export class BitManipulationAdapter implements VisualizerAdapter<{ ops: BitOpRecord[] }> {
  readonly id = 'bit-manipulation';
  readonly label = 'Bit Manipulation';
  readonly priority = 32;

  private getBitOp(snapshot: ExecutionSnapshot): BitOpRecord | null {
    const raw = snapshot.activeEvent?.metadata?.['bitOp'];
    if (!raw || typeof raw !== 'object') return null;
    const b = raw as Record<string, unknown>;
    if (
      typeof b['expression'] === 'string' &&
      typeof b['operator'] === 'string' &&
      typeof b['targetVariable'] === 'string' &&
      typeof b['newValue'] === 'number'
    ) {
      const n = b['newValue'];
      return {
        expression: b['expression'],
        operator: b['operator'],
        targetVariable: b['targetVariable'],
        previousValue: typeof b['previousValue'] === 'number' ? b['previousValue'] : undefined,
        newValue: n,
        binary32: (n >>> 0).toString(2).padStart(16, '0'),
      };
    }
    return null;
  }

  supports(snapshot: ExecutionSnapshot): boolean {
    return this.getBitOp(snapshot) !== null;
  }

  buildViewModel(snapshot: ExecutionSnapshot): { ops: BitOpRecord[] } {
    const op = this.getBitOp(snapshot);
    return { ops: op ? [op] : [] };
  }
}
