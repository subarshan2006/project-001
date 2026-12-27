import { motion } from 'motion/react';
import type { MatrixGridViewItem } from '@codelens/visualization-core';
import { Badge } from '@/components/ui/badge';

function formatCell(val: unknown): string {
  if (val === null) return 'null';
  if (val === undefined) return '—';
  if (typeof val === 'number' || typeof val === 'boolean' || typeof val === 'string') {
    return String(val);
  }
  return JSON.stringify(val);
}

export function MatrixVisualizerPanel({
  matrices,
  selectedEntityId,
  onSelectEntity,
}: {
  matrices: MatrixGridViewItem[];
  selectedEntityId?: string | null;
  onSelectEntity?: (id: string, details: Record<string, unknown>) => void;
}) {
  return (
    <div className="space-y-3 rounded-lg border border-border bg-card/60 p-3">
      <div className="text-xs font-semibold tracking-tight">Matrices (2D Grids)</div>
      {matrices.map((mat) => {
        const colCount = Math.max(0, ...mat.rows.map((r) => (Array.isArray(r) ? r.length : 0)));
        return (
          <div
            key={mat.name}
            className="space-y-2 overflow-auto rounded-md border border-border bg-muted/20 p-2.5"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-mono text-xs font-semibold text-primary">
                {mat.name}[{mat.rows.length}][{colCount}]
              </span>
              <div className="flex items-center gap-1.5">
                {mat.nullRowIndices && mat.nullRowIndices.length > 0 && (
                  <Badge variant="warning" className="text-[10px]">
                    null rows: {mat.nullRowIndices.map((r) => `r${r}`).join(', ')}
                  </Badge>
                )}
                {(mat.activeRow !== null || mat.activeCol !== null) && (
                  <Badge variant="outline" className="font-mono text-[10px]">
                    Focus ({mat.activeRow ?? '-'}, {mat.activeCol ?? '-'})
                  </Badge>
                )}
              </div>
            </div>

            <div className="max-h-72 overflow-auto">
              <table className="border-collapse font-mono text-xs">
                <thead className="sticky top-0 z-10 bg-card/95 backdrop-blur">
                  <tr>
                    <th className="p-1 text-[10px] text-muted-foreground" />
                    {Array.from({ length: colCount }).map((_, c) => (
                      <th
                        key={c}
                        className={`px-2 py-1 text-[10px] ${
                          mat.activeCol === c ? 'font-bold text-primary' : 'text-muted-foreground'
                        }`}
                      >
                        c{c}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {mat.rows.map((row, r) => (
                    <tr key={r}>
                      <td
                        className={`sticky left-0 z-10 bg-card/95 pr-2 text-[10px] backdrop-blur ${
                          mat.activeRow === r ? 'font-bold text-primary' : 'text-muted-foreground'
                        }`}
                      >
                        r{r}
                      </td>
                      {row === null ? (
                        <td
                          colSpan={Math.max(1, colCount)}
                          className="rounded border border-dashed border-amber-500/40 bg-amber-500/10 px-2 py-1 text-center text-[11px] italic text-amber-700 dark:text-amber-300"
                        >
                          null row (nonexistent)
                        </td>
                      ) : row.length === 0 ? (
                        <td
                          colSpan={Math.max(1, colCount)}
                          className="rounded border border-dashed border-border bg-muted/40 px-2 py-1 text-center text-[11px] italic text-muted-foreground"
                        >
                          empty [] row (length 0)
                        </td>
                      ) : (
                        <>
                          {row.map((cell, c) => {
                            const isChanged = mat.changedCells.some(
                              ([cr, cc]) => cr === r && cc === c,
                            );
                            const isAccessed = mat.accessedCells.some(
                              ([ar, ac]) => ar === r && ac === c,
                            );
                            const isCrosshair = mat.activeRow === r || mat.activeCol === c;
                            const entityId = `matrix:${mat.name}:${r}:${c}`;
                            const isSelected = selectedEntityId === entityId;

                            return (
                              <td key={c} className="p-0.5">
                                <motion.button
                                  type="button"
                                  layout
                                  animate={{ scale: isChanged ? [1, 1.06, 1] : 1 }}
                                  onClick={() =>
                                    onSelectEntity?.(entityId, {
                                      matrix: mat.name,
                                      row: r,
                                      col: c,
                                      value: cell,
                                      changed: isChanged,
                                      accessed: isAccessed,
                                    })
                                  }
                                  className={`flex h-8 min-w-[38px] items-center justify-center rounded border px-1.5 tabular-nums transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
                                    isSelected
                                      ? 'border-2 border-cyan-500 bg-cyan-500/20 font-bold'
                                      : isChanged
                                        ? 'border-2 border-amber-500 bg-amber-500/20 font-bold'
                                        : isAccessed
                                          ? 'border-2 border-emerald-500 bg-emerald-500/20'
                                          : isCrosshair
                                            ? 'border-primary/40 bg-primary/10'
                                            : 'border-border bg-background hover:border-primary/50'
                                  }`}
                                >
                                  {formatCell(cell)}
                                </motion.button>
                              </td>
                            );
                          })}
                          {row.length < colCount && (
                            <td
                              colSpan={colCount - row.length}
                              aria-hidden="true"
                              className="px-2 py-1 text-center text-[10px] text-muted-foreground/50"
                            >
                              ·
                            </td>
                          )}
                        </>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        );
      })}
    </div>
  );
}
