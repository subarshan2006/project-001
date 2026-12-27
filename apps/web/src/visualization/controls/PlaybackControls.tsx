import { useState } from 'react';
import {
  Pause,
  Play,
  RotateCcw,
  SkipBack,
  SkipForward,
  Sparkles,
  Square,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import type { PlaybackSpeed, PlaybackStatus } from '../types/execution.types';
import { SpeedSelector } from './SpeedSelector';

export interface PlaybackControlsProps {
  hasTrace: boolean;
  stepIndex: number;
  totalSteps: number;
  status: PlaybackStatus;
  speed: PlaybackSpeed;
  isSimulating?: boolean;
  onSimulate?: () => void;
  onPlayPause: () => void;
  onPrev: () => void;
  onNext: () => void;
  onRestart: () => void;
  onJumpToStep?: (stepIndex: number) => void;
  onStopExecution?: () => void;
  onSpeedChange: (speed: PlaybackSpeed) => void;
}

export function PlaybackControls({
  hasTrace,
  stepIndex,
  totalSteps,
  status,
  speed,
  isSimulating = false,
  onSimulate,
  onPlayPause,
  onPrev,
  onNext,
  onRestart,
  onJumpToStep,
  onStopExecution,
  onSpeedChange,
}: PlaybackControlsProps) {
  const isPlaying = status === 'playing';
  const [jumpText, setJumpText] = useState('');

  const handleJump = () => {
    if (!onJumpToStep || totalSteps <= 0) return;
    const parsed = Number.parseInt(jumpText, 10);
    if (!Number.isFinite(parsed)) return;
    // User enters 1-indexed step number
    const targetIdx = Math.max(0, Math.min(totalSteps - 1, parsed - 1));
    onJumpToStep(targetIdx);
    setJumpText('');
  };

  return (
    <div className="flex flex-wrap items-center gap-1.5">
      {onSimulate && (
        <Button
          size="sm"
          variant="default"
          className="h-7 px-2.5 text-xs shadow-sm"
          disabled={isSimulating}
          onClick={onSimulate}
        >
          <Sparkles className="mr-1 h-3.5 w-3.5" />
          {isSimulating ? 'Tracing...' : 'Simulate'}
        </Button>
      )}

      <Button
        size="sm"
        variant="outline"
        className="h-7 px-2 text-xs"
        disabled={!hasTrace}
        onClick={onRestart}
        title="Restart from Step 1"
      >
        <RotateCcw className="mr-1 h-3 w-3" />
        Restart
      </Button>

      <Button
        size="sm"
        variant="outline"
        className="h-7 px-2 text-xs"
        disabled={!hasTrace || stepIndex === 0}
        onClick={onPrev}
        title="Previous step"
      >
        <SkipBack className="mr-1 h-3 w-3" />
        Previous
      </Button>

      <Button
        size="sm"
        variant={isPlaying ? 'secondary' : 'outline'}
        className="h-7 px-2.5 text-xs"
        disabled={!hasTrace}
        onClick={onPlayPause}
      >
        {isPlaying ? (
          <>
            <Pause className="mr-1 h-3 w-3" /> Pause
          </>
        ) : (
          <>
            <Play className="mr-1 h-3 w-3" /> Play
          </>
        )}
      </Button>

      <Button
        size="sm"
        variant="outline"
        className="h-7 px-2 text-xs"
        disabled={!hasTrace || stepIndex >= totalSteps - 1}
        onClick={onNext}
        title="Next step"
      >
        Next
        <SkipForward className="ml-1 h-3 w-3" />
      </Button>

      {isSimulating && onStopExecution && (
        <Button
          size="sm"
          variant="destructive"
          className="h-7 px-2 text-xs"
          aria-label="Stop active execution"
          title="Stop active backend execution"
          onClick={onStopExecution}
        >
          <Square className="mr-1 h-3 w-3" />
          Stop Exec
        </Button>
      )}

      <SpeedSelector speed={speed} onChange={onSpeedChange} />

      {hasTrace && totalSteps > 1 && onJumpToStep && (
        <div className="flex items-center gap-1">
          <input
            type="number"
            min={1}
            max={totalSteps}
            value={jumpText}
            onChange={(e) => setJumpText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') handleJump();
            }}
            placeholder={`Step 1-${totalSteps}`}
            aria-label="Jump to step number"
            className="h-7 w-20 rounded-md border border-input bg-background px-1.5 font-mono text-[11px] tabular-nums"
          />
          <Button
            size="sm"
            variant="outline"
            className="h-7 px-2 text-[11px]"
            onClick={handleJump}
          >
            Jump
          </Button>
        </div>
      )}
    </div>
  );
}
