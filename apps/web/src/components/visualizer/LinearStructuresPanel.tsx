import { useState } from 'react';
import { motion } from 'motion/react';
import { ArrowRight, RefreshCw } from 'lucide-react';
import type {
  CollectionViewItem,
  ObjectGraphViewModel,
  RawObjectRef,
} from '@codelens/visualization-core';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';

function formatFieldVal(val: unknown): string {
  if (val === null) return 'null';
  if (val === undefined) return 'undefined';
  if (typeof val === 'object' && val !== null && typeof (val as RawObjectRef).refId === 'string') {
    return `@${(val as RawObjectRef).refId}`;
  }
  if (typeof val === 'string') return JSON.stringify(val);
  if (typeof val === 'number' || typeof val === 'boolean') return String(val);
  try {
    return JSON.stringify(val);
  } catch {
    return '?';
  }
}

export function ObjectGraphPanel({ vm }: { vm: ObjectGraphViewModel }) {
  const [mode, setMode] = useState<'logical' | 'raw'>(
    vm.linkedChains.length > 0 ? 'logical' : 'raw',
  );

  return (
    <div className="space-y-3 rounded-md border p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="font-semibold">References & Linked Structures</div>
        <div className="flex gap-1">
          {vm.linkedChains.length > 0 && (
            <Button
              size="sm"
              variant={mode === 'logical' ? 'default' : 'outline'}
              className="h-6 px-2 text-[11px]"
              onClick={() => setMode('logical')}
            >
              Logical View
            </Button>
          )}
          <Button
            size="sm"
            variant={mode === 'raw' ? 'default' : 'outline'}
            className="h-6 px-2 text-[11px]"
            onClick={() => setMode('raw')}
          >
            Memory Graph
          </Button>
        </div>
      </div>

      {mode === 'logical' && vm.linkedChains.length > 0 ? (
        <div className="space-y-3">
          {vm.linkedChains.map((chain, cIdx) => (
            <div key={cIdx} className="space-y-2 rounded border bg-muted/20 p-2.5">
              <div className="flex flex-wrap items-center justify-between gap-1">
                <div className="flex flex-wrap gap-1">
                  {chain.rootVariables.map((v) => (
                    <Badge key={v} variant="default" className="font-mono text-[10px]">
                      {v}
                    </Badge>
                  ))}
                </div>
                <Badge
                  variant={chain.kind === 'circular' ? 'warning' : 'outline'}
                  className="capitalize"
                >
                  {chain.kind} list
                </Badge>
              </div>

              <div className="flex flex-wrap items-center gap-2 overflow-x-auto py-1">
                {chain.nodeRefIds.map((refId, idx) => {
                  const node = vm.graph.nodes[refId];
                  const aliases = vm.aliasesByRefId[refId] ?? [];
                  if (!node) return null;
                  const dataEntries = Object.entries(node.fields).filter(
                    ([k]) => k !== 'next' && k !== 'prev',
                  );

                  return (
                    <div key={refId} className="flex items-center gap-1.5">
                      <motion.div
                        layout
                        className="flex flex-col rounded border bg-background p-2 font-mono text-xs shadow-sm"
                      >
                        <div className="flex items-center justify-between gap-2 border-b pb-1 text-[10px] text-muted-foreground">
                          <span>@{refId}</span>
                          {aliases.length > 1 && (
                            <span className="rounded bg-amber-500/20 px-1 text-amber-700 dark:text-amber-300">
                              aliased ({aliases.join(', ')})
                            </span>
                          )}
                        </div>
                        <div className="pt-1">
                          {dataEntries.map(([fk, fv]) => (
                            <div key={fk}>
                              <span className="text-muted-foreground">{fk}:</span>{' '}
                              {formatFieldVal(fv)}
                            </div>
                          ))}
                        </div>
                      </motion.div>
                      {idx < chain.nodeRefIds.length - 1 && (
                        <ArrowRight className="h-4 w-4 shrink-0 text-primary" />
                      )}
                    </div>
                  );
                })}

                {chain.cycleTargetRefId ? (
                  <Badge variant="warning" className="gap-1 font-mono text-[10px]">
                    <RefreshCw className="h-3 w-3" /> cycle → @{chain.cycleTargetRefId}
                  </Badge>
                ) : chain.endsWithNull ? (
                  <Badge variant="outline" className="font-mono text-[10px]">
                    → null
                  </Badge>
                ) : null}
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className="space-y-2">
          <div className="flex flex-wrap gap-1.5">
            {vm.graph.roots.map((r) => (
              <Badge key={r.variable} variant="secondary" className="font-mono text-[10px]">
                {r.variable} → @{r.refId}
              </Badge>
            ))}
          </div>
          <div className="grid gap-2 sm:grid-cols-2">
            {Object.values(vm.graph.nodes).map((node) => (
              <div key={node.refId} className="rounded border bg-background p-2 font-mono text-xs">
                <div className="flex items-center justify-between border-b pb-1 text-[10px] text-muted-foreground">
                  <span className="font-semibold text-primary">@{node.refId}</span>
                  <span>{node.typeName}</span>
                </div>
                <div className="mt-1 space-y-0.5">
                  {Object.entries(node.fields).map(([fk, fv]) => (
                    <div key={fk} className="flex justify-between gap-2">
                      <span className="text-muted-foreground">{fk}</span>
                      <span>{formatFieldVal(fv)}</span>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

export function CollectionsPanel({ collections }: { collections: CollectionViewItem[] }) {
  return (
    <div className="space-y-3 rounded-md border p-3">
      <div className="font-semibold">Java Collections</div>
      {collections.map((col) => (
        <div key={col.name} className="space-y-2 rounded border bg-muted/20 p-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              <span className="font-mono font-semibold text-primary">{col.name}</span>
              <Badge variant="outline" className="font-mono text-[10px]">
                @{col.refId}
              </Badge>
              {col.aliasedWith.length > 0 && (
                <Badge variant="warning" className="text-[10px]">
                  shared with {col.aliasedWith.join(', ')}
                </Badge>
              )}
            </div>
            <div className="flex items-center gap-1">
              <Badge variant="secondary" className="uppercase text-[10px]">
                {col.kind}
              </Badge>
              {col.capacity !== undefined && (
                <Badge variant="outline" className="font-mono text-[10px]">
                  size {col.items.length} / cap {col.capacity}
                </Badge>
              )}
            </div>
          </div>

          {col.kind === 'hashmap' ? (
            <div className="space-y-1">
              {col.bucketCount !== undefined && (
                <div className="text-[10px] text-muted-foreground">
                  Table buckets: {col.bucketCount}
                </div>
              )}
              {col.entries.length === 0 ? (
                <p className="text-xs text-muted-foreground">(empty map)</p>
              ) : (
                <div className="flex flex-wrap gap-1.5 font-mono text-xs">
                  {col.entries.map((e, i) => (
                    <div key={i} className="rounded border bg-background px-2 py-1">
                      {formatFieldVal(e.key)} →{' '}
                      <span className="text-primary">{formatFieldVal(e.value)}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          ) : col.kind === 'stack' ? (
            <div className="flex flex-col-reverse gap-1 font-mono text-xs">
              {col.items.length === 0 ? (
                <p className="text-muted-foreground">(empty stack)</p>
              ) : (
                col.items.map((item, idx) => (
                  <div
                    key={idx}
                    className={`flex items-center justify-between rounded border px-2.5 py-1 ${
                      idx === col.items.length - 1
                        ? 'border-primary bg-primary/10 font-semibold'
                        : 'bg-background'
                    }`}
                  >
                    <span>{formatFieldVal(item)}</span>
                    {idx === col.items.length - 1 && (
                      <span className="text-[10px] text-primary">TOP</span>
                    )}
                  </div>
                ))
              )}
            </div>
          ) : (
            <div className="flex flex-wrap items-center gap-1.5 font-mono text-xs">
              {col.items.length === 0 ? (
                <span className="text-muted-foreground">(empty)</span>
              ) : (
                col.items.map((item, idx) => (
                  <div
                    key={idx}
                    className="flex flex-col items-center rounded border bg-background px-2 py-1"
                  >
                    <span>{formatFieldVal(item)}</span>
                    {(col.kind === 'queue' || col.kind === 'deque') && idx === 0 && (
                      <span className="text-[9px] text-primary">FRONT</span>
                    )}
                    {(col.kind === 'queue' || col.kind === 'deque') &&
                      idx === col.items.length - 1 && (
                        <span className="text-[9px] text-muted-foreground">REAR</span>
                      )}
                    {col.kind === 'arraylist' && (
                      <span className="text-[9px] text-muted-foreground">{idx}</span>
                    )}
                  </div>
                ))
              )}
            </div>
          )}
        </div>
      ))}
    </div>
  );
}
