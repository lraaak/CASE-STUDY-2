import { useEffect, useRef, useState } from 'react';
import { Copy, Check, Download } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { formatTraceReport } from '@/engine/simulator';
import type { SimulationResult, ViewFilter } from '@/engine/types';

interface TraceLogPanelProps {
  lruResult: SimulationResult;
  mruResult: SimulationResult;
  viewFilter: ViewFilter;
  isAnimatedMode: boolean;
  activeStepIndex: number;
  onSelectStep: (index: number) => void;
}

type OutcomeFilter = 'ALL' | 'HIT' | 'MISS';

export function TraceLogPanel({
  lruResult,
  mruResult,
  viewFilter,
  isAnimatedMode,
  activeStepIndex,
  onSelectStep,
}: TraceLogPanelProps) {
  const [outcomeFilter, setOutcomeFilter] = useState<OutcomeFilter>('ALL');
  const [copiedPolicy, setCopiedPolicy] = useState<'LRU' | 'MRU' | null>(null);
  const lruContainerRef = useRef<HTMLDivElement | null>(null);
  const mruContainerRef = useRef<HTMLDivElement | null>(null);
  const lruActiveRef = useRef<HTMLButtonElement | null>(null);
  const mruActiveRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    if (!isAnimatedMode) return;

    const scrollWithinBox = (
      container: HTMLDivElement | null,
      item: HTMLButtonElement | null
    ) => {
      if (!container || !item) return;
      const itemTop = item.offsetTop;
      const itemBottom = itemTop + item.offsetHeight;
      const viewTop = container.scrollTop;
      const viewBottom = viewTop + container.clientHeight;

      if (itemTop < viewTop) {
        container.scrollTo({ top: Math.max(0, itemTop - 6), behavior: 'smooth' });
      } else if (itemBottom > viewBottom) {
        container.scrollTo({
          top: itemBottom - container.clientHeight + 6,
          behavior: 'smooth',
        });
      }
    };

    scrollWithinBox(lruContainerRef.current, lruActiveRef.current);
    scrollWithinBox(mruContainerRef.current, mruActiveRef.current);
  }, [activeStepIndex, isAnimatedMode]);

  const handleCopy = async (result: SimulationResult) => {
    try {
      await navigator.clipboard.writeText(formatTraceReport(result));
      setCopiedPolicy(result.policy);
      setTimeout(() => setCopiedPolicy(null), 1600);
    } catch {
      // Clipboard unavailable
    }
  };

  const handleDownload = (result: SimulationResult) => {
    const content = formatTraceReport(result);
    const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `machine6-fa-${result.policy.toLowerCase()}-trace.txt`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const renderPolicyLog = (
    result: SimulationResult,
    containerRef: React.RefObject<HTMLDivElement | null>,
    activeRowRef: React.RefObject<HTMLButtonElement | null>
  ) => {
    const filteredSteps = result.steps.filter((step) =>
      outcomeFilter === 'ALL' ? true : step.outcome === outcomeFilter
    );

    return (
      <div className="flex flex-col overflow-hidden rounded-[4px] border border-border bg-black">
        <div className="flex items-center justify-between gap-2 border-b border-border bg-card px-3 py-2">
          <div className="flex items-center gap-2">
            <span className="text-xs font-semibold">FA + {result.policy}</span>
            <Badge variant="secondary" className="font-mono text-[10px] tabular-nums">
              {filteredSteps.length} / {result.steps.length}
            </Badge>
          </div>
          <div className="flex items-center gap-1">
            <Button variant="ghost" size="xs" onClick={() => handleCopy(result)}>
              {copiedPolicy === result.policy ? (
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
            <Button variant="ghost" size="xs" onClick={() => handleDownload(result)}>
              <Download className="size-3" />
              Export .txt
            </Button>
          </div>
        </div>

        <div
          ref={containerRef}
          className={cn(
            'relative overflow-auto p-1.5 font-mono text-[11px] tabular-nums',
            viewFilter === 'both' ? 'h-44' : 'h-80'
          )}
        >
          {filteredSteps.length === 0 ? (
            <div className="flex h-full items-center justify-center text-muted-foreground">
              No {outcomeFilter.toLowerCase()} entries in this trace.
            </div>
          ) : (
            <div className="space-y-0.5">
              {filteredSteps.map((step) => {
                const idx = step.stepNumber - 1;
                const isActive = isAnimatedMode && idx === activeStepIndex;
                const isFuture = isAnimatedMode && idx > activeStepIndex;
                const isHit = step.outcome === 'HIT';
                const hasEviction = step.evictedBlock !== null;

                return (
                  <button
                    key={step.stepNumber}
                    ref={isActive ? activeRowRef : null}
                    type="button"
                    onClick={() => onSelectStep(idx)}
                    className={cn(
                      'flex w-full cursor-pointer items-center gap-2.5 rounded-[2px] border-l-2 px-2 py-1 text-left transition-colors duration-100',
                      isActive
                        ? 'border-foreground bg-accent text-foreground'
                        : isFuture
                          ? 'border-transparent text-muted-foreground/45 hover:bg-card hover:text-muted-foreground'
                          : 'border-transparent text-foreground/90 hover:bg-card'
                    )}
                  >
                    <span className="w-7 shrink-0 text-muted-foreground">
                      #{String(step.stepNumber).padStart(2, '0')}
                    </span>
                    <span className="w-12 shrink-0 font-medium">
                      B{String(step.blockAccessed).padStart(4, ' ')}
                    </span>
                    <span
                      className={cn(
                        'w-10 shrink-0 font-semibold',
                        isHit ? 'text-emerald-400' : 'text-red-400'
                      )}
                    >
                      {isHit ? 'Hit' : 'Miss'}
                    </span>
                    <span
                      className={cn(
                        'w-32 shrink-0 truncate',
                        hasEviction ? 'text-amber-400' : 'text-muted-foreground'
                      )}
                    >
                      {isHit
                        ? `Hit F${step.targetFrameIndex}`
                        : hasEviction
                          ? `Evict B${step.evictedBlock} (F${step.targetFrameIndex})`
                          : `Load F${step.targetFrameIndex}`}
                    </span>
                    <span className="ml-auto truncate text-muted-foreground">
                      [
                      {step.frames
                        .map((f) => `F${f.frameIndex}:${f.valid ? f.blockAddress : '-'}`)
                        .join(' ')}
                      ]
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>
    );
  };

  return (
    <Card className="h-full">
      <CardHeader className="border-b border-border">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <CardTitle>Cache Memory Trace Log</CardTitle>
            <CardDescription className="mt-1">
              Step-by-step access log, click any entry to jump to that step
            </CardDescription>
          </div>

          <Select
            value={outcomeFilter}
            onValueChange={(v) => setOutcomeFilter(v as OutcomeFilter)}
          >
            <SelectTrigger className="w-[128px]">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="ALL">All accesses</SelectItem>
              <SelectItem value="HIT">Hits only</SelectItem>
              <SelectItem value="MISS">Misses only</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </CardHeader>

      <CardContent className="space-y-3 pt-4">
        {(viewFilter === 'both' || viewFilter === 'lru') &&
          renderPolicyLog(lruResult, lruContainerRef, lruActiveRef)}
        {(viewFilter === 'both' || viewFilter === 'mru') &&
          renderPolicyLog(mruResult, mruContainerRef, mruActiveRef)}
      </CardContent>
    </Card>
  );
}
