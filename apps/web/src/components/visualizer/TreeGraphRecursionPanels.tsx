import { useEffect, useMemo, useRef, useState } from 'react';
import cytoscape, { type Core } from 'cytoscape';
import type {
  BinaryTreeViewItem,
  CallTreeNode,
  GraphViewModel,
} from '@codelens/visualization-core';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { ZoomableViewport } from '@/components/visualizer/ZoomableViewport';

export function TreeHeapPanel({ trees }: { trees: BinaryTreeViewItem[] }) {
  return (
    <div className="space-y-3 rounded-md border p-3">
      <div className="font-semibold">Trees & Binary Heaps</div>
      {trees.map((tree) => {
        const maxX = Math.max(1, ...tree.nodes.map((n) => n.x));
        const maxY = Math.max(0, ...tree.nodes.map((n) => n.y));
        const width = Math.max(260, (maxX + 1) * 52 + 40);
        const height = Math.max(130, (maxY + 1) * 58 + 40);

        const posById = new Map<string, { cx: number; cy: number }>();
        for (const n of tree.nodes) {
          posById.set(n.id, {
            cx: 32 + n.x * 52,
            cy: 28 + n.y * 58,
          });
        }

        return (
          <div key={tree.id} className="space-y-2 rounded border bg-muted/20 p-2.5">
            <div className="flex items-center justify-between">
              <span className="font-mono text-xs font-semibold text-primary">{tree.title}</span>
              <Badge variant={tree.cycleDetected ? 'warning' : 'outline'} className="capitalize">
                {tree.cycleDetected ? 'Cycle fallback' : tree.kind.replace('-', ' ')}
              </Badge>
            </div>

            {tree.compatibilityWarning && (
              <div className="rounded border border-amber-500/40 bg-amber-500/10 px-2.5 py-1.5 text-[11px] text-amber-700 dark:text-amber-300">
                {tree.compatibilityWarning}
              </div>
            )}

            <ZoomableViewport title="Binary layout (stable positions)">
              <svg viewBox={`0 0 ${width} ${height}`} className="h-44 w-full">
                {tree.nodes.map((n) => {
                  if (!n.parentId) return null;
                  const p = posById.get(n.parentId);
                  const c = posById.get(n.id);
                  if (!p || !c) return null;
                  return (
                    <line
                      key={`edge-${n.id}`}
                      x1={p.cx}
                      y1={p.cy}
                      x2={c.cx}
                      y2={c.cy}
                      className="stroke-border"
                      strokeWidth={1.75}
                    />
                  );
                })}

                {tree.nodes.map((n) => {
                  const pos = posById.get(n.id)!;
                  const isFocused = n.pointedBy.length > 0;
                  return (
                    <g key={n.id}>
                      <circle
                        cx={pos.cx}
                        cy={pos.cy}
                        r={16}
                        className={
                          isFocused
                            ? 'fill-primary/20 stroke-primary'
                            : 'fill-card stroke-muted-foreground/60'
                        }
                        strokeWidth={isFocused ? 2.2 : 1.5}
                      />
                      <text
                        x={pos.cx}
                        y={pos.cy + 4}
                        textAnchor="middle"
                        className="fill-foreground font-mono text-[11px] font-semibold"
                      >
                        {n.label}
                      </text>
                      {n.pointedBy.length > 0 && (
                        <text
                          x={pos.cx}
                          y={pos.cy - 20}
                          textAnchor="middle"
                          className="fill-primary font-mono text-[9px]"
                        >
                          {n.pointedBy.join(',')}
                        </text>
                      )}
                    </g>
                  );
                })}
              </svg>
            </ZoomableViewport>
          </div>
        );
      })}
    </div>
  );
}

export function GraphCytoscapePanel({ vm }: { vm: GraphViewModel }) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const cyRef = useRef<Core | null>(null);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const elements: cytoscape.ElementDefinition[] = [
      ...vm.nodes.map((n) => ({
        data: {
          id: n.id,
          label: n.label,
          state: n.current
            ? 'current'
            : n.visited
              ? 'visited'
              : n.inQueueOrStack
                ? 'queued'
                : 'idle',
        },
      })),
      ...vm.edges.map((e) => ({
        data: {
          id: e.id,
          source: e.source,
          target: e.target,
          label: e.weight !== undefined ? String(e.weight) : '',
        },
      })),
    ];

    if (cyRef.current) {
      cyRef.current.destroy();
    }

    const cy = cytoscape({
      container: el,
      elements,
      layout: { name: 'circle', padding: 18 },
      style: [
        {
          selector: 'node',
          style: {
            label: 'data(label)',
            'text-valign': 'center',
            'text-halign': 'center',
            'font-size': '11px',
            color: '#ffffff',
            'background-color': '#64748b',
            width: 30,
            height: 30,
          },
        },
        {
          selector: 'node[state = "visited"]',
          style: { 'background-color': '#10b981' },
        },
        {
          selector: 'node[state = "queued"]',
          style: { 'background-color': '#f59e0b' },
        },
        {
          selector: 'node[state = "current"]',
          style: {
            'background-color': '#2563eb',
            'border-width': 3,
            'border-color': '#93c5fd',
          },
        },
        {
          selector: 'edge',
          style: {
            width: 2,
            'line-color': '#94a3b8',
            'target-arrow-color': '#94a3b8',
            'target-arrow-shape': vm.directed ? 'triangle' : 'none',
            'curve-style': 'bezier',
            label: 'data(label)',
            'font-size': '10px',
            color: '#94a3b8',
          },
        },
      ],
    });

    cyRef.current = cy;
    return () => {
      cy.destroy();
      cyRef.current = null;
    };
  }, [vm]);

  return (
    <div className="space-y-2.5 rounded-md border p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <div className="font-semibold">Graph ({vm.sourceVariable})</div>
          <div className="text-[11px] text-muted-foreground">
            {vm.representation} · {vm.directed ? 'directed' : 'undirected'}
            {vm.weighted ? ' · weighted' : ''}
          </div>
        </div>
        {vm.currentNode !== null && <Badge variant="default">Current: {vm.currentNode}</Badge>}
      </div>

      <div
        ref={containerRef}
        className="h-48 w-full rounded border bg-background/70"
        aria-label="Interactive Cytoscape graph canvas"
      />

      <div className="flex flex-wrap items-center gap-2 text-[11px]">
        <Badge variant="success">Visited: {vm.visitedNodes.join(', ') || 'none'}</Badge>
        <Badge variant="warning">
          Frontier: {vm.frontierItems.length > 0 ? vm.frontierItems.join(', ') : 'empty'}
        </Badge>
      </div>
    </div>
  );
}

function formatArgs(args: Record<string, unknown>): string {
  return Object.entries(args)
    .map(([k, v]) => `${k}=${JSON.stringify(v)}`)
    .join(', ');
}

export function RecursionCallTreePanel({
  nodes,
  activeCallIds,
}: {
  nodes: CallTreeNode[];
  activeCallIds: string[];
}) {
  const [collapseReturned, setCollapseReturned] = useState(false);

  const visibleNodes = useMemo(() => {
    if (!collapseReturned) return nodes;
    const activeSet = new Set(activeCallIds);
    return nodes.filter((n) => activeSet.has(n.id) || !n.returned);
  }, [activeCallIds, collapseReturned, nodes]);

  const collapsedCount = nodes.length - visibleNodes.length;

  const positioned = useMemo(() => {
    const childrenByParent = new Map<string, CallTreeNode[]>();
    const roots: CallTreeNode[] = [];
    const visibleIds = new Set(visibleNodes.map((n) => n.id));
    for (const n of visibleNodes) {
      if (!n.parentId || !visibleIds.has(n.parentId)) {
        roots.push(n);
      } else {
        const list = childrenByParent.get(n.parentId) ?? [];
        list.push(n);
        childrenByParent.set(n.parentId, list);
      }
    }

    let slot = 0;
    const coords = new Map<string, { x: number; y: number }>();
    const layoutWalk = (node: CallTreeNode) => {
      const children = childrenByParent.get(node.id) ?? [];
      if (children.length === 0) {
        coords.set(node.id, { x: slot++, y: node.depth });
        return;
      }
      for (const ch of children) layoutWalk(ch);
      const firstX = coords.get(children[0]!.id)?.x ?? slot;
      const lastX = coords.get(children[children.length - 1]!.id)?.x ?? slot;
      coords.set(node.id, { x: (firstX + lastX) / 2, y: node.depth });
    };
    for (const r of roots) layoutWalk(r);
    return {
      coords,
      maxX: Math.max(1, slot),
      maxY: Math.max(0, ...visibleNodes.map((n) => n.depth)),
    };
  }, [visibleNodes]);

  const width = Math.max(280, positioned.maxX * 110 + 40);
  const height = Math.max(130, (positioned.maxY + 1) * 60 + 36);

  return (
    <div className="space-y-2 rounded-md border p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="font-semibold">Recursion Call Tree ({nodes.length})</div>
        <div className="flex items-center gap-1.5">
          {nodes.some((n) => n.returned) && (
            <Button
              size="sm"
              variant={collapseReturned ? 'secondary' : 'outline'}
              className="h-6 px-2 text-[10px]"
              onClick={() => setCollapseReturned((v) => !v)}
            >
              {collapseReturned ? `Show all (${collapsedCount} hidden)` : 'Collapse inactive'}
            </Button>
          )}
          <Badge variant="outline">Active depth: {activeCallIds.length}</Badge>
        </div>
      </div>

      <ZoomableViewport title="Call tree (arguments & return values)">
        <svg viewBox={`0 0 ${width} ${height}`} className="h-44 w-full">
          {visibleNodes.map((n) => {
            if (!n.parentId) return null;
            const p = positioned.coords.get(n.parentId);
            const c = positioned.coords.get(n.id);
            if (!p || !c) return null;
            return (
              <line
                key={`e-${n.id}`}
                x1={60 + p.x * 110}
                y1={28 + p.y * 60}
                x2={60 + c.x * 110}
                y2={28 + c.y * 60}
                className="stroke-border"
                strokeWidth={1.5}
              />
            );
          })}

          {visibleNodes.map((n) => {
            const c = positioned.coords.get(n.id) ?? { x: 0, y: 0 };
            const cx = 60 + c.x * 110;
            const cy = 28 + c.y * 60;
            const isActive = activeCallIds.includes(n.id);

            return (
              <g key={n.id}>
                <rect
                  x={cx - 48}
                  y={cy - 16}
                  width={96}
                  height={32}
                  rx={6}
                  className={
                    isActive
                      ? 'fill-primary/20 stroke-primary'
                      : n.returned
                        ? 'fill-emerald-500/15 stroke-emerald-500/60'
                        : 'fill-card stroke-border'
                  }
                  strokeWidth={isActive ? 2 : 1.25}
                />
                <text
                  x={cx}
                  y={cy - 2}
                  textAnchor="middle"
                  className="fill-foreground font-mono text-[9px] font-semibold"
                >
                  {n.methodName}({formatArgs(n.args)})
                </text>
                <text
                  x={cx}
                  y={cy + 10}
                  textAnchor="middle"
                  className="fill-muted-foreground font-mono text-[9px]"
                >
                  {n.returned ? `→ ${JSON.stringify(n.returnValue)}` : 'running...'}
                </text>
              </g>
            );
          })}
        </svg>
      </ZoomableViewport>
    </div>
  );
}
