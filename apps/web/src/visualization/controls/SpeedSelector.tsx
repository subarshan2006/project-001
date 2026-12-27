import { SUPPORTED_PLAYBACK_SPEEDS } from '@codelens/visualization-core';
import type { PlaybackSpeed } from '../types/execution.types';

export function SpeedSelector({
  speed,
  onChange,
}: {
  speed: PlaybackSpeed;
  onChange: (speed: PlaybackSpeed) => void;
}) {
  return (
    <select
      aria-label="Playback speed"
      value={speed}
      onChange={(e) => onChange(Number(e.target.value) as PlaybackSpeed)}
      className="h-7 rounded border border-slate-700 bg-slate-900 px-1.5 font-mono text-xs text-[#F8FAFC] focus:outline-none focus:ring-1 focus:ring-[#3B82F6]"
    >
      {SUPPORTED_PLAYBACK_SPEEDS.map((spd) => (
        <option key={spd} value={spd}>
          {spd}x
        </option>
      ))}
    </select>
  );
}
