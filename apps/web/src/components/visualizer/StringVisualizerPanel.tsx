import { motion } from 'motion/react';
import type { StringTileViewItem } from '@codelens/visualization-core';
import { Badge } from '@/components/ui/badge';

export function StringVisualizerPanel({ strings }: { strings: StringTileViewItem[] }) {
  return (
    <div className="space-y-3 rounded-md border p-3">
      <div className="font-semibold">Strings & Character Tiles</div>
      {strings.map((str) => (
        <div key={str.name} className="space-y-2 rounded border bg-muted/20 p-2.5">
          <div className="flex items-center justify-between">
            <span className="font-mono font-semibold text-primary">
              {str.name} (len={str.chars.length})
            </span>
            {str.substringRange && (
              <Badge variant="outline">
                Slice [{str.substringRange[0]}..{str.substringRange[1]}]
              </Badge>
            )}
          </div>

          <div className="flex flex-wrap gap-1">
            {str.chars.map((ch, idx) => {
              const isActive = str.activeIndices.includes(idx);
              const inSlice =
                str.substringRange !== null &&
                idx >= str.substringRange[0] &&
                idx <= str.substringRange[1];
              const markersAtIdx = str.indexMarkers.filter((m) => m.index === idx);

              return (
                <div key={idx} className="flex flex-col items-center gap-0.5">
                  <motion.div
                    layout
                    animate={{ scale: isActive ? 1.06 : 1 }}
                    className={`flex h-9 w-8 flex-col items-center justify-center rounded border font-mono ${
                      isActive
                        ? 'border-emerald-500 bg-emerald-500/20 font-bold'
                        : inSlice
                          ? 'border-primary bg-primary/10'
                          : 'bg-background'
                    }`}
                  >
                    <span className="text-xs">{ch === ' ' ? '␣' : ch}</span>
                    <span className="text-[9px] text-muted-foreground">
                      {str.utf16Tiles?.[idx]?.utf16Start ?? idx}
                    </span>
                  </motion.div>
                  {markersAtIdx.map((m) => (
                    <span
                      key={m.name}
                      className="rounded bg-primary px-1 text-[9px] font-mono text-primary-foreground"
                    >
                      {m.name}
                    </span>
                  ))}
                </div>
              );
            })}
          </div>
        </div>
      ))}
    </div>
  );
}
