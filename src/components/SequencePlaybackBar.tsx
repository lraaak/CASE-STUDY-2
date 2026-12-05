import { useState } from 'react';
import {
  Play,
  Pause,
  SkipBack,
  SkipForward,
  ChevronLeft,
  ChevronRight,
  Copy,
  Check,
  ChevronDown,
  ChevronUp,
  AlertCircle,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent } from '@/components/ui/card';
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
  isPlaying: boolean;
  speedMultiplier: number;
  lruStep: TraceStep | null;
  lruResult: SimulationResult | null;
  mruResult: SimulationResult | null;
  onSequenceTextChange: (text: string) => void;
  onPlayPause: () => void;
  onStepBack: () => void;
  onStepForward: () => void;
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
  isPlaying,
  speedMultiplier,
  lruStep,
  lruResult,
  mruResult,
  onSequenceTextChange,
  onPlayPause,
  onStepBack,
  onStepForward,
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

  return (
    <Card>
      <CardContent className="space-y-3 py-4">
        {/* Compact Controls Row */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          {isAnimatedMode && totalSteps > 0 ? (
            <div className="flex flex-wrap items-center gap-1.5">
              <Button
                variant="outline"
                size="icon"
                onClick={onReset}
                disabled={currentStepIndex < 0}
                title="Reset to Empty Cache"
              >
                <SkipBack className="size-3.5" />
              </Button>
              <Button
                variant="outline"
                size="icon"
                onClick={onStepBack}
                disabled={currentStepIndex < 0}
                title="Step Back (←)"
              >
                <ChevronLeft className="size-4" />
              </Button>
              <Button
                size="sm"
                onClick={onPlayPause}
                className="min-w-[82px]"
                title="Play / Pause (Space)"
              >
                {isPlaying ? (
                  <>
                    <Pause className="size-3.5" />
                    Pause
                  </>
                ) : (
                  <>
                    <Play className="size-3.5" />
                    {currentStepIndex >= totalSteps - 1 ? 'Replay' : 'Play'}
                  </>
                )}
              </Button>
              <Button
                variant="outline"
                size="icon"
                onClick={onStepForward}
                disabled={currentStepIndex >= totalSteps - 1}
                title="Step Forward (→)"
              >
                <ChevronRight className="size-4" />
              </Button>
              <Button
                variant="outline"
                size="icon"
                onClick={onJumpToEnd}
                disabled={currentStepIndex >= totalSteps - 1}
                title="Jump to Final Step"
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
            <div className="flex items-center gap-2 text-xs text-muted-foreground">
              <Badge variant="secondary">Final Snapshot</Badge>
              <span>End state after all {sequence.length} accesses</span>
            </div>
          )}

          {/* Right: Step Counter + Sequence Editor Toggle */}
          <div className="flex items-center gap-2.5">
            {isAnimatedMode && totalSteps > 0 && (
              <span className="font-mono text-xs text-muted-foreground tabular-nums">
                {lruStep ? (
                  <>
                    Step <strong className="text-foreground">{currentStepIndex + 1}</strong>/{totalSteps} · Block{' '}
                    <strong className="text-foreground">{lruStep.blockAccessed}</strong>
                  </>
                ) : (
                  <>
                    Step <strong className="text-foreground">0</strong>/{totalSteps} · Ready
                  </>
                )}
              </span>
            )}

            <Button
              variant="outline"
              size="sm"
              onClick={() => setEditorOpen((prev) => !prev)}
            >
              Edit Sequence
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
            <span className="font-mono text-[11px] text-muted-foreground">0</span>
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
                  title={`Step ${idx + 1}: Block ${block} | LRU: ${lruHit ? 'HIT' : 'MISS'} | MRU: ${mruHit ? 'HIT' : 'MISS'}`}
                  className={cn(
                    'inline-flex shrink-0 items-center gap-1.5 rounded border px-2 py-0.5 font-mono text-[11px] font-medium transition-colors tabular-nums cursor-pointer',
                    isCurrent
                      ? 'border-primary bg-primary text-primary-foreground'
                      : isPast
                        ? 'border-border bg-secondary/50 text-foreground hover:bg-secondary'
                        : 'border-border/50 bg-transparent text-muted-foreground hover:bg-muted/50'
                  )}
                >
                  <span>{block}</span>
                  {isPast && lruResult && mruResult && (
                    <span className="flex flex-col gap-0.5">
                      <span
                        className={cn(
                          'size-1 rounded-full',
                          lruHit ? 'bg-emerald-400' : 'bg-red-400'
                        )}
                      />
                      <span
                        className={cn(
                          'size-1 rounded-full',
                          mruHit ? 'bg-emerald-400' : 'bg-red-400'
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
          <div className="space-y-2 rounded-lg border bg-muted/20 p-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-muted-foreground">
                Memory Block Sequence (0–1023, comma or space separated)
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
      </CardContent>
    </Card>
  );
}
