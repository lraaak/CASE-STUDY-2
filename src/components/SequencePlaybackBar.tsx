import { useState } from 'react';
import {
  Play,
  Pause,
  SkipBack,
  SkipForward,
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  Copy,
  Check,
  ChevronDown,
  ChevronUp,
  AlertCircle,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Slider } from '@/components/ui/slider';
import { Textarea } from '@/components/ui/textarea';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import type { SimulationResult, TraceStep } from '@/engine/types';

interface SequencePlaybackBarProps {
  sequenceText: string;
  sequenceError: string | null;
  sequence: number[];
  isAnimatedMode: boolean;
  totalSteps: number;
  currentStepIndex: number;
  subStepIndex: number;
  maxSubSteps: number;
  microStepLabel: string | null;
  isPlaying: boolean;
  speedMultiplier: number;
  lruStep: TraceStep | null;
  lruResult: SimulationResult | null;
  mruResult: SimulationResult | null;
  onSequenceTextChange: (text: string) => void;
  onPlayPause: () => void;
  onMicroStepBack: () => void;
  onMicroStepForward: () => void;
  onAccessStepBack: () => void;
  onAccessStepForward: () => void;
  onReset: () => void;
  onJumpToEnd: () => void;
  onScrub: (index: number) => void;
  onSpeedChange: (speed: number) => void;
  onJumpToStep: (index: number) => void;
}

export function SequencePlaybackBar({
  sequenceText,
  sequenceError,
  sequence,
  isAnimatedMode,
  totalSteps,
  currentStepIndex,
  subStepIndex,
  maxSubSteps,
  microStepLabel,
  isPlaying,
  speedMultiplier,
  lruStep,
  lruResult,
  mruResult,
  onSequenceTextChange,
  onPlayPause,
  onMicroStepBack,
  onMicroStepForward,
  onAccessStepBack,
  onAccessStepForward,
  onReset,
  onJumpToEnd,
  onScrub,
  onSpeedChange,
  onJumpToStep,
}: SequencePlaybackBarProps) {
  const [editorOpen, setEditorOpen] = useState(false);
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(sequenceText);
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch {
      // Clipboard unavailable
    }
  };

  const isAtFinalMicroStep =
    currentStepIndex >= totalSteps - 1 &&
    subStepIndex >= Math.max(0, maxSubSteps - 1);

  return (
    <section className="space-y-3 bg-card/50 px-5 py-3.5 lg:px-6">
      {/* Compact Controls Row */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        {isAnimatedMode && totalSteps > 0 ? (
          <div className="flex flex-wrap items-center gap-1.5">
            <Button
              variant="outline"
              size="icon"
              onClick={onReset}
              disabled={currentStepIndex < 0}
              title="Reset to empty cache"
            >
              <SkipBack className="size-3.5" />
            </Button>
            <Button
              variant="outline"
              size="icon"
              onClick={onAccessStepBack}
              disabled={currentStepIndex < 0}
              title="Previous block access (Shift+Left)"
            >
              <ChevronsLeft className="size-4" />
            </Button>
            <Button
              variant="outline"
              size="icon"
              onClick={onMicroStepBack}
              disabled={currentStepIndex < 0}
              title="Step back one lookup step (Left arrow)"
            >
              <ChevronLeft className="size-4" />
            </Button>
            <Button
              size="sm"
              onClick={onPlayPause}
              className="min-w-[84px]"
              title="Play or pause (Space)"
            >
              {isPlaying ? (
                <>
                  <Pause className="size-3.5" />
                  Pause
                </>
              ) : (
                <>
                  <Play className="size-3.5" />
                  {isAtFinalMicroStep ? 'Replay' : 'Play'}
                </>
              )}
            </Button>
            <Button
              variant="outline"
              size="icon"
              onClick={onMicroStepForward}
              disabled={isAtFinalMicroStep}
              title="Step forward one lookup step (Right arrow)"
            >
              <ChevronRight className="size-4" />
            </Button>
            <Button
              variant="outline"
              size="icon"
              onClick={onAccessStepForward}
              disabled={currentStepIndex >= totalSteps - 1}
              title="Next block access (Shift+Right)"
            >
              <ChevronsRight className="size-4" />
            </Button>
            <Button
              variant="outline"
              size="icon"
              onClick={onJumpToEnd}
              disabled={isAtFinalMicroStep}
              title="Jump to final step"
            >
              <SkipForward className="size-3.5" />
            </Button>

            <Select
              value={String(speedMultiplier)}
              onValueChange={(v) => onSpeedChange(Number(v))}
            >
              <SelectTrigger className="ml-1 w-[72px] font-mono">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="0.5">0.5×</SelectItem>
                <SelectItem value="1">1×</SelectItem>
                <SelectItem value="1.5">1.5×</SelectItem>
                <SelectItem value="2">2×</SelectItem>
              </SelectContent>
            </Select>
          </div>
        ) : (
          <div className="flex items-center gap-2.5 text-xs text-muted-foreground">
            <Badge variant="secondary" className="text-foreground">
              Final snapshot
            </Badge>
            <span>End state after all {sequence.length} accesses</span>
          </div>
        )}

        {/* Right: Step Counter + Sequence Editor Toggle */}
        <div className="flex items-center gap-3">
          {isAnimatedMode && totalSteps > 0 && (
            <div className="flex items-center gap-2.5 font-mono text-xs text-muted-foreground tabular-nums">
              <span>
                Step <strong className="font-semibold text-foreground">{Math.max(0, currentStepIndex + 1)}</strong>/{totalSteps}
              </span>
              <span className="h-3 w-px bg-border" />
              <span>
                {lruStep ? (
                  <>
                    Block <strong className="font-semibold text-foreground">{lruStep.blockAccessed}</strong>
                  </>
                ) : (
                  'Ready'
                )}
              </span>
              {lruStep && maxSubSteps > 1 && microStepLabel && (
                <>
                  <span className="hidden h-3 w-px bg-border sm:inline-block" />
                  <span className="hidden sm:inline">
                    {microStepLabel} ({subStepIndex + 1}/{maxSubSteps})
                  </span>
                </>
              )}
            </div>
          )}

          <Button
            variant="outline"
            size="sm"
            onClick={() => setEditorOpen((prev) => !prev)}
          >
            Edit sequence
            {editorOpen ? (
              <ChevronUp className="size-3.5" />
            ) : (
              <ChevronDown className="size-3.5" />
            )}
          </Button>
        </div>
      </div>

      {/* Step Scrubber (0 = Empty Cache, 1..N = Steps) */}
      {isAnimatedMode && totalSteps > 0 && (
        <div className="flex items-center gap-3">
          <span className="font-mono text-[11px] text-muted-foreground tabular-nums">0</span>
          <Slider
            min={0}
            max={totalSteps}
            step={1}
            value={[currentStepIndex + 1]}
            onValueChange={([val]) => onScrub(val - 1)}
            aria-label="Simulation step"
          />
          <span className="font-mono text-[11px] text-muted-foreground tabular-nums">
            {totalSteps}
          </span>
        </div>
      )}

      {/* Single-Row Scrollable Sequence Strip */}
      {!sequenceError && sequence.length > 0 && (
        <div className="flex items-center gap-1 overflow-x-auto pb-1">
          {sequence.map((block, idx) => {
            const isCurrent = isAnimatedMode && idx === currentStepIndex;
            const isPast = !isAnimatedMode || idx <= currentStepIndex;
            const lruHit = lruResult?.steps[idx]?.outcome === 'HIT';
            const mruHit = mruResult?.steps[idx]?.outcome === 'HIT';

            return (
              <button
                key={`${idx}-${block}`}
                type="button"
                onClick={() => onJumpToStep(idx)}
                title={`Step ${idx + 1}: Block ${block} | LRU: ${lruHit ? 'Hit' : 'Miss'} | MRU: ${mruHit ? 'Hit' : 'Miss'}`}
                className={cn(
                  'inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-[3px] border px-2 py-0.5 font-mono text-[11px] font-medium tabular-nums transition-[color,background-color,border-color,transform] duration-150 ease-[cubic-bezier(0.23,1,0.32,1)] active:scale-[0.96]',
                  isCurrent
                    ? 'border-foreground bg-foreground text-background'
                    : isPast
                      ? 'border-border bg-secondary text-foreground hover:border-foreground/40'
                      : 'border-border/60 bg-transparent text-muted-foreground hover:border-border hover:text-foreground'
                )}
              >
                <span>{block}</span>
                {isPast && lruResult && mruResult && (
                  <span className="flex flex-col gap-0.5">
                    <span
                      className={cn(
                        'size-1 rounded-full',
                        lruHit ? 'bg-emerald-500' : 'bg-red-500'
                      )}
                    />
                    <span
                      className={cn(
                        'size-1 rounded-full',
                        mruHit ? 'bg-emerald-500' : 'bg-red-500'
                      )}
                    />
                  </span>
                )}
              </button>
            );
          })}
        </div>
      )}

      {/* Collapsible Sequence Editor */}
      {(editorOpen || sequenceError) && (
        <div className="space-y-2 rounded-[4px] border border-border bg-background p-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-muted-foreground">
              Memory block sequence (0–1023, comma or space separated)
            </span>
            <Button variant="ghost" size="xs" onClick={handleCopy}>
              {copied ? (
                <>
                  <Check className="size-3 text-emerald-400" />
                  Copied
                </>
              ) : (
                <>
                  <Copy className="size-3" />
                  Copy
                </>
              )}
            </Button>
          </div>
          <Textarea
            id="memory-sequence"
            rows={2}
            value={sequenceText}
            aria-invalid={Boolean(sequenceError)}
            onChange={(e) => onSequenceTextChange(e.target.value)}
            placeholder="e.g. 0, 1, 2, 3, 4, 5, 6, 7, 0, 1, 2, 3, 4, 5, 6, 7"
            className="font-mono text-xs"
          />
          {sequenceError && (
            <p className="flex items-center gap-1.5 text-xs text-red-400">
              <AlertCircle className="size-3.5 shrink-0" />
              <span>{sequenceError}</span>
            </p>
          )}
        </div>
      )}
    </section>
  );
}
