import { useMemo, useState } from 'react';
import * as d3 from 'd3';
import { motion } from 'motion/react';
import type { ArraySequenceViewItem } from '@codelens/visualization-core';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';

function formatElem(val: unknown): string {
  if (val === null) return 'null';
  if (val === undefined) return '—';
  if (typeof val === 'string') return val;
  if (typeof val === 'number' || typeof val === 'boolean') return String(val);
  try {
    return JSON.stringify(val);
  } catch {
    return '?';
  }
}

const WINDOW_SIZE = 64;
const OVERSCAN = 8;

function D3BarChart({
  item,
  windowStart,
  windowEnd,
}: {
  item: ArraySequenceViewItem;
  windowStart: number;
  windowEnd: number;
}) {
  const width = 380;
  const height = 156;
  const pad = { top: 20, right: 12, bottom: 26, left: 34 };

  const slicedIndices = useMemo(() => {
    const indices: number[] = [];
    for (let i = windowStart; i < windowEnd; i++) {
      indices.push(i);
    }
    return indices;
  }, [windowEnd, windowStart]);

  const numericValues = useMemo(
    () =>
      slicedIndices.map((idx) => {
        const v = item.elements[idx];
        return typeof v === 'number' && Number.isFinite(v) ? v : 0;
      }),
    [item.elements, slicedIndices],
  );

  // V08: Safe scale for all-zero, repeated, and negative values with visible zero baseline
  const rawMin = numericValues.length > 0 ? Math.min(0, ...numericValues) : 0;
  const rawMax = numericValues.length > 0 ? Math.max(0, ...numericValues) : 1;
  const minVal = rawMin === rawMax ? rawMin - 1 : rawMin;
  const maxVal = rawMin === rawMax ? rawMax + 1 : rawMax;

  const xScale = useMemo(
    () =>
      d3
        .scaleBand<number>()
        .domain(slicedIndices)
        .range([pad.left, width - pad.right])
        .padding(0.18),
    [pad.left, pad.right, slicedIndices],
  );

  const yScale = useMemo(
    () =>
      d3
        .scaleLinear()
        .domain([minVal, maxVal])
        .nice()
        .range([height - pad.bottom, pad.top]),
    [maxVal, minVal, pad.bottom, pad.top],
  );

  const baselineY = yScale(0);

  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      className="w-full rounded-md border border-border bg-background/80"
      role="img"
      aria-label={`Bar chart for array ${item.name}`}
    >
      {/* Visible zero baseline (V08) */}
      <line
        x1={pad.left - 4}
        y1={baselineY}
        x2={width - pad.right}
        y2={baselineY}
        className="stroke-muted-foreground/60"
        strokeWidth={1.2}
        strokeDasharray="3 2"
      />
      <text
        x={pad.left - 7}
        y={baselineY + 3}
        textAnchor="end"
        className="fill-muted-foreground font-mono text-[8px]"
      >
        0
      </text>

      {item.slidingWindow &&
        item.slidingWindow.start >= windowStart &&
        item.slidingWindow.end < windowEnd && (
          <rect
            x={(xScale(item.slidingWindow.start) ?? pad.left) - 2}
            y={pad.top - 4}
            width={Math.max(
              xScale.bandwidth() + 4,
              (xScale(item.slidingWindow.end) ?? pad.left) +
                xScale.bandwidth() -
                (xScale(item.slidingWindow.start) ?? pad.left) +
                4,
            )}
            height={height - pad.top - pad.bottom + 8}
            rx={4}
            className="fill-primary/10 stroke-primary/50"
            strokeDasharray="3 2"
          />
        )}

      {slicedIndices.map((absIdx, localPos) => {
        const val = numericValues[localPos] ?? 0;
        const x = xScale(absIdx) ?? pad.left;
        const y = val >= 0 ? yScale(val) : baselineY;
        const barH = val === 0 ? 3 : Math.max(2, Math.abs(yScale(val) - baselineY));
        const barTop = val === 0 ? baselineY - 1.5 : y;
        const isChanged = item.changedIndices.includes(absIdx);
        const isAccessed = item.accessedIndices.includes(absIdx);
        const fillClass = isChanged
          ? 'fill-amber-500'
          : isAccessed
            ? 'fill-emerald-500'
            : val < 0
              ? 'fill-rose-500/80'
              : 'fill-primary/85';

        const labelY = val >= 0 ? Math.max(12, barTop - 4) : Math.min(height - 16, barTop + barH + 10);

        return (
          <g key={absIdx}>
            <rect
              x={x}
              y={barTop}
              width={xScale.bandwidth()}
              height={barH}
              rx={2.5}
              className={`${fillClass} transition-all duration-150`}
            />
            <text
              x={x + xScale.bandwidth() / 2}
              y={labelY}
              textAnchor="middle"
              className="fill-foreground font-mono text-[8.5px]"
            >
              {val}
            </text>
            <text
              x={x + xScale.bandwidth() / 2}
              y={height - 6}
              textAnchor="middle"
              className="fill-muted-foreground font-mono text-[8.5px]"
            >
              {absIdx}
            </text>
          </g>
        );
      })}
    </svg>
  );
}

export function ArrayVisualizerPanel({
  arrays,
  selectedEntityId,
  onSelectEntity,
}: {
  arrays: ArraySequenceViewItem[];
  selectedEntityId?: string | null;
  onSelectEntity?: (id: string, details: Record<string, unknown>) => void;
}) {
  const [viewMode, setViewMode] = useState<'boxes' | 'bars'>('boxes');
  const [showPrefixSums, setShowPrefixSums] = useState(false);
  const [hiddenMarkers, setHiddenMarkers] = useState<string[]>([]);
  const [windowStarts, setWindowStarts] = useState<Record<string, number>>({});
  const [jumpInputs, setJumpInputs] = useState<Record<string, string>>({});

  const allMarkerNames = useMemo(() => {
    const set = new Set<string>();
    for (const arr of arrays) {
      for (const m of arr.indexMarkers) set.add(m.name);
    }
    return Array.from(set);
  }, [arrays]);

  const toggleMarker = (name: string) => {
    setHiddenMarkers((prev) =>
      prev.includes(name) ? prev.filter((item) => item !== name) : [...prev, name],
    );
  };

  return (
    <div className="space-y-3 rounded-lg border border-border bg-card/60 p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="text-xs font-semibold tracking-tight">Arrays & Sequences</div>
        <div className="flex flex-wrap items-center gap-1">
          <Button
            size="sm"
            variant={viewMode === 'boxes' ? 'default' : 'outline'}
            className="h-6 px-2 text-[11px]"
            onClick={() => setViewMode('boxes')}
          >
            Cells
          </Button>
          <Button
            size="sm"
            variant={viewMode === 'bars' ? 'default' : 'outline'}
            className="h-6 px-2 text-[11px]"
            onClick={() => setViewMode('bars')}
          >
            Bar Chart (D3)
          </Button>
          <Button
            size="sm"
            variant={showPrefixSums ? 'secondary' : 'outline'}
            className="h-6 px-2 text-[11px]"
            onClick={() => setShowPrefixSums((v) => !v)}
          >
            Prefix Sums
          </Button>
        </div>
      </div>

      {allMarkerNames.length > 0 && (
        <div className="flex flex-wrap items-center gap-1 text-[11px]">
          <span className="text-muted-foreground">Pointers:</span>
          {allMarkerNames.map((name) => {
            const active = !hiddenMarkers.includes(name);
            return (
              <button
                key={name}
                type="button"
                onClick={() => toggleMarker(name)}
                className={`rounded border px-1.5 py-0.5 font-mono transition-colors ${
                  active
                    ? 'border-primary/40 bg-primary/15 text-primary'
                    : 'border-border text-muted-foreground line-through'
                }`}
              >
                {name}
              </button>
            );
          })}
        </div>
      )}

      {arrays.map((arr) => {
        const visibleMarkers = arr.indexMarkers.filter((m) => !hiddenMarkers.includes(m.name));
        const isLarge = arr.elements.length > WINDOW_SIZE;
        const autoFocusIdx =
          arr.changedIndices[0] ?? arr.accessedIndices[0] ?? visibleMarkers[0]?.index ?? 0;
        const defaultStart = isLarge
          ? Math.max(0, Math.min(arr.elements.length - WINDOW_SIZE, autoFocusIdx - OVERSCAN))
          : 0;
        const rawStart = windowStarts[arr.name] ?? defaultStart;
        const windowStart = Math.max(0, Math.min(Math.max(0, arr.elements.length - 1), rawStart));
        const windowEnd = isLarge
          ? Math.min(arr.elements.length, windowStart + WINDOW_SIZE)
          : arr.elements.length;

        const handleJump = () => {
          const parsed = Number.parseInt(jumpInputs[arr.name] ?? '', 10);
          if (!Number.isFinite(parsed)) return;
          const clamped = Math.max(0, Math.min(arr.elements.length - 1, parsed));
          const centeredStart = Math.max(
            0,
            Math.min(Math.max(0, arr.elements.length - WINDOW_SIZE), clamped - OVERSCAN),
          );
          setWindowStarts((prev) => ({ ...prev, [arr.name]: centeredStart }));
        };

        // Check for crossed bounds (V09)
        const lowMarker = visibleMarkers.find((m) =>
          ['left', 'l', 'low', 'lo', 'start'].includes(m.name.toLowerCase()),
        );
        const highMarker = visibleMarkers.find((m) =>
          ['right', 'r', 'high', 'hi', 'end'].includes(m.name.toLowerCase()),
        );
        const crossedBounds =
          lowMarker && highMarker && lowMarker.index > highMarker.index
            ? `${lowMarker.name}=${lowMarker.index} > ${highMarker.name}=${highMarker.index}`
            : null;

        return (
          <div key={arr.name} className="space-y-2 rounded-md border border-border bg-muted/20 p-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="font-mono text-xs font-semibold text-primary">
                  {arr.name}[{arr.elements.length}]
                </span>
                {arr.elements.length === 0 && (
                  <Badge variant="outline" className="text-[10px]">
                    empty array (length 0)
                  </Badge>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                {arr.slidingWindow && (
                  <Badge variant="outline" className="font-mono text-[10px]">
                    Window [{arr.slidingWindow.leftName}={arr.slidingWindow.start}..
                    {arr.slidingWindow.rightName}={arr.slidingWindow.end}]
                  </Badge>
                )}
                {crossedBounds && (
                  <Badge variant="warning" className="font-mono text-[10px]">
                    Empty range ({crossedBounds})
                  </Badge>
                )}
              </div>
            </div>

            {/* V07: Windowed navigation & Jump-to-index control for large arrays */}
            {isLarge && (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded border border-border/80 bg-background/60 px-2 py-1 text-[11px]">
                <span className="font-mono text-muted-foreground">
                  Window [{windowStart}..{Math.max(windowStart, windowEnd - 1)}] of{' '}
                  {arr.elements.length.toLocaleString()} (omitted outside window)
                </span>
                <div className="flex items-center gap-1">
                  <Button
                    size="sm"
                    variant="outline"
                    className="h-6 px-1.5 text-[10px]"
                    disabled={windowStart <= 0}
                    onClick={() =>
                      setWindowStarts((p) => ({
                        ...p,
                        [arr.name]: Math.max(0, windowStart - WINDOW_SIZE),
                      }))
                    }
                  >
                    Prev
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    className="h-6 px-1.5 text-[10px]"
                    disabled={windowEnd >= arr.elements.length}
                    onClick={() =>
                      setWindowStarts((p) => ({
                        ...p,
                        [arr.name]: Math.min(arr.elements.length - WINDOW_SIZE, windowStart + WINDOW_SIZE),
                      }))
                    }
                  >
                    Next
                  </Button>
                  <input
                    type="number"
                    min={0}
                    max={Math.max(0, arr.elements.length - 1)}
                    aria-label={`Jump to index in ${arr.name}`}
                    placeholder="idx"
                    value={jumpInputs[arr.name] ?? ''}
                    onChange={(e) =>
                      setJumpInputs((p) => ({ ...p, [arr.name]: e.target.value }))
                    }
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') handleJump();
                    }}
                    className="h-6 w-16 rounded border border-input bg-background px-1.5 font-mono text-[10px]"
                  />
                  <Button
                    size="sm"
                    variant="secondary"
                    className="h-6 px-2 text-[10px]"
                    onClick={handleJump}
                  >
                    Go
                  </Button>
                </div>
              </div>
            )}

            {arr.elements.length === 0 ? (
              <div className="rounded border border-dashed border-border bg-background/50 p-3 text-center font-mono text-xs text-muted-foreground">
                [] — Empty array (0 elements)
              </div>
            ) : viewMode === 'bars' && arr.isNumeric ? (
              <D3BarChart item={arr} windowStart={windowStart} windowEnd={windowEnd} />
            ) : (
              <div className="space-y-1.5 pt-1">
                {arr.boundaryMarkers && arr.boundaryMarkers.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 font-mono text-[10px]">
                    {arr.boundaryMarkers.map((bm) => (
                      <Badge key={`${bm.name}-${bm.index}`} variant="warning">
                        Outside bounds: {bm.name}={bm.index}
                      </Badge>
                    ))}
                  </div>
                )}
                <div
                  className={`flex flex-wrap gap-1.5 ${
                    arr.elements.length === 1 ? 'justify-center py-2' : ''
                  }`}
                >
                  {arr.elements.slice(windowStart, windowEnd).map((el, localIdx) => {
                    const idx = windowStart + localIdx;
                    const isChanged = arr.changedIndices.includes(idx);
                    const isAccessed = arr.accessedIndices.includes(idx);
                    const inWindow =
                      arr.slidingWindow !== null &&
                      idx >= arr.slidingWindow.start &&
                      idx <= arr.slidingWindow.end;
                    const markersAtIdx = visibleMarkers.filter((m) => m.index === idx);
                    const entityId = `array:${arr.name}:${idx}`;
                    const isSelected = selectedEntityId === entityId;

                    return (
                      <motion.div
                        key={idx}
                        layout
                        animate={{ scale: isChanged ? [1, 1.06, 1] : 1 }}
                        transition={{ duration: 0.18 }}
                        className="flex flex-col items-center gap-1"
                      >
                        <button
                          type="button"
                          onClick={() =>
                            onSelectEntity?.(entityId, {
                              variable: arr.name,
                              index: idx,
                              value: el,
                              changed: isChanged,
                              accessed: isAccessed,
                            })
                          }
                          className={`flex min-w-[42px] flex-col items-center rounded border px-2 py-1 font-mono transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
                            isSelected
                              ? 'border-2 border-cyan-500 bg-cyan-500/15 ring-2 ring-cyan-500/30'
                              : isChanged
                                ? 'border-2 border-amber-500 bg-amber-500/20 font-bold'
                                : isAccessed
                                  ? 'border-2 border-emerald-500 bg-emerald-500/15'
                                  : inWindow
                                    ? 'border-primary bg-primary/10'
                                    : 'border-border bg-background hover:border-primary/50'
                          }`}
                        >
                          <span className="text-xs tabular-nums">{formatElem(el)}</span>
                          <span className="text-[9px] tabular-nums text-muted-foreground">
                            [{idx}]
                          </span>
                          {(isChanged || isAccessed) && (
                            <span className="mt-0.5 text-[8px] font-bold uppercase tracking-wider text-foreground/80">
                              {isChanged ? 'WRITE' : 'READ'}
                            </span>
                          )}
                        </button>

                        {showPrefixSums && arr.isNumeric && (
                          <span className="font-mono text-[9px] tabular-nums text-muted-foreground">
                            Σ={arr.prefixSums[idx]}
                          </span>
                        )}

                        {/* V09: Stack multiple pointers vertically with separate arrowheads */}
                        {markersAtIdx.length > 0 && (
                          <div className="flex flex-col items-center gap-0.5">
                            {markersAtIdx.map((m) => (
                              <div key={m.name} className="flex flex-col items-center">
                                <span
                                  aria-hidden="true"
                                  className="text-[8px] leading-none text-primary"
                                >
                                  ▲
                                </span>
                                <span className="rounded bg-primary px-1.5 py-0.5 font-mono text-[9px] font-semibold text-primary-foreground">
                                  {m.name}
                                </span>
                              </div>
                            ))}
                          </div>
                        )}
                      </motion.div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
