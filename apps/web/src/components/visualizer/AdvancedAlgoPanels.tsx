import { motion } from 'motion/react';
import type {
  BacktrackingBoardViewItem,
  BitOpRecord,
  DpTableViewItem,
  DsuForestViewModel,
  SegmentFenwickViewItem,
  TrieViewModel,
} from '@codelens/visualization-core';
import { Badge } from '@/components/ui/badge';

function formatCell(val: unknown): string {
  if (val === null || val === undefined) return '-';
  if (typeof val === 'number' || typeof val === 'boolean' || typeof val === 'string') {
    return String(val);
  }
  return JSON.stringify(val);
}

export function DpTablePanel({ tables }: { tables: DpTableViewItem[] }) {
  return (
    <div className="space-y-3 rounded-md border p-3">
      <div className="font-semibold">Dynamic Programming Table</div>
      {tables.map((t) => (
        <div key={t.name} className="space-y-1.5 overflow-x-auto rounded border bg-muted/20 p-2.5">
          <div className="flex items-center justify-between text-xs">
            <span className="font-mono font-semibold text-primary">
              {t.name} ({t.dimensions}D)
            </span>
            {(t.activeRow !== null || t.activeCol !== null) && (
              <Badge variant="outline">
                Cell ({t.activeRow ?? 0}, {t.activeCol ?? 0})
              </Badge>
            )}
          </div>
          <table className="border-collapse font-mono text-xs">
            <tbody>
              {t.rows.map((row, r) => (
                <tr key={r}>
                  {row.map((cell, c) => {
                    const isChanged = t.changedCells.some(([cr, cc]) => cr === r && cc === c);
                    const isActive = t.activeRow === r && t.activeCol === c;
                    return (
                      <td key={c} className="p-0.5">
                        <motion.div
                          layout
                          animate={{ scale: isChanged ? [1, 1.08, 1] : 1 }}
                          className={`flex h-7 min-w-[30px] items-center justify-center rounded border px-1.5 ${
                            isChanged
                              ? 'border-amber-500 bg-amber-500/20 font-bold'
                              : isActive
                                ? 'border-primary bg-primary/15'
                                : 'bg-background'
                          }`}
                        >
                          {formatCell(cell)}
                        </motion.div>
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ))}
    </div>
  );
}

export function BacktrackingBoardPanel({ boards }: { boards: BacktrackingBoardViewItem[] }) {
  return (
    <div className="space-y-3 rounded-md border p-3">
      <div className="font-semibold">Backtracking State Board</div>
      {boards.map((b) => (
        <div key={b.name} className="space-y-2 rounded border bg-muted/20 p-2.5">
          <div className="flex items-center justify-between text-xs">
            <span className="font-mono font-semibold text-primary">{b.name}</span>
            <Badge variant="outline">Depth {b.recursionDepth}</Badge>
          </div>
          <div className="inline-block rounded border p-1">
            {b.board.map((row, r) => (
              <div key={r} className="flex">
                {row.map((cell, c) => {
                  const darkSquare = (r + c) % 2 === 1;
                  const isQueen = cell === 'Q' || cell === '1';
                  return (
                    <div
                      key={c}
                      className={`flex h-7 w-7 items-center justify-center font-mono text-xs font-bold ${
                        isQueen
                          ? 'bg-emerald-500/30 text-emerald-700 dark:text-emerald-300'
                          : darkSquare
                            ? 'bg-muted'
                            : 'bg-background'
                      }`}
                    >
                      {cell}
                    </div>
                  );
                })}
              </div>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}

export function DsuForestPanel({ vm }: { vm: DsuForestViewModel }) {
  return (
    <div className="space-y-2.5 rounded-md border p-3">
      <div className="flex items-center justify-between">
        <div className="font-semibold">Disjoint Set Union ({vm.parentVar})</div>
        <Badge variant="outline">{vm.components.length} components</Badge>
      </div>
      <div className="flex flex-wrap gap-2 font-mono text-xs">
        {vm.components.map((comp) => (
          <div key={comp.root} className="rounded border bg-muted/30 px-2.5 py-1.5">
            <span className="font-semibold text-primary">root {comp.root}:</span>{' '}
            <span>{`{${comp.members.join(', ')}}`}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

export function SegmentFenwickPanel({ trees }: { trees: SegmentFenwickViewItem[] }) {
  return (
    <div className="space-y-2.5 rounded-md border p-3">
      <div className="font-semibold">Segment / Fenwick Tree Array</div>
      {trees.map((t) => (
        <div key={t.name} className="space-y-1.5 rounded border bg-muted/20 p-2">
          <div className="flex items-center justify-between text-xs">
            <span className="font-mono font-semibold text-primary">{t.name}</span>
            <Badge variant="secondary">{t.kind}</Badge>
          </div>
          <div className="flex flex-wrap gap-1 font-mono text-xs">
            {t.values.map((v, i) => (
              <div
                key={i}
                className={`flex min-w-[30px] flex-col items-center rounded border px-1.5 py-0.5 ${
                  t.changedIndices.includes(i)
                    ? 'border-amber-500 bg-amber-500/20 font-bold'
                    : 'bg-background'
                }`}
              >
                <span>{formatCell(v)}</span>
                <span className="text-[9px] text-muted-foreground">{i}</span>
              </div>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}

export function TriePanel({ vm }: { vm: TrieViewModel }) {
  const nodeList = Object.values(vm.nodes);
  return (
    <div className="space-y-2 rounded-md border p-3">
      <div className="flex items-center justify-between">
        <div className="font-semibold">Trie (Prefix Tree)</div>
        <Badge variant="outline">{nodeList.length} nodes</Badge>
      </div>
      <div className="space-y-1.5 font-mono text-xs">
        {nodeList.map((n) => (
          <div
            key={n.refId}
            className="flex flex-wrap items-center gap-2 rounded border bg-muted/20 p-2"
          >
            <Badge variant={n.isEnd ? 'success' : 'secondary'}>
              {n.label} {n.isEnd ? '(end)' : ''}
            </Badge>
            <span className="text-muted-foreground">
              {n.children.length > 0
                ? n.children.map((c) => `'${c.edgeLabel}'→@${c.childRefId}`).join(', ')
                : '(leaf)'}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

export function BitManipulationPanel({ ops }: { ops: BitOpRecord[] }) {
  return (
    <div className="space-y-2 rounded-md border p-3">
      <div className="font-semibold">Bit Manipulation</div>
      {ops.map((op, i) => (
        <div key={i} className="space-y-1.5 rounded border bg-muted/20 p-2 font-mono text-xs">
          <div className="flex items-center justify-between">
            <span className="text-primary">{op.expression}</span>
            <Badge variant="outline">
              {op.targetVariable} = {op.newValue}
            </Badge>
          </div>
          <div className="flex flex-wrap gap-0.5">
            {Array.from(op.binary32).map((bit, idx) => (
              <span
                key={idx}
                className={`inline-flex h-5 w-4 items-center justify-center rounded border text-[10px] ${
                  bit === '1'
                    ? 'border-primary bg-primary/20 font-bold'
                    : 'bg-background text-muted-foreground'
                }`}
              >
                {bit}
              </span>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}
