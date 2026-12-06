import { useState } from 'react';
import { ChevronDown, ChevronUp } from 'lucide-react';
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
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from '@/components/ui/collapsible';
import { MathTex } from '@/components/ui/math-tex';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import type { SimulationConfig, SimulationStats, ViewFilter } from '@/engine/types';

interface ComparisonMetricsProps {
  lruStats: SimulationStats;
  mruStats: SimulationStats;
  config: SimulationConfig;
  viewFilter: ViewFilter;
  isLivePartial: boolean;
  activeStepNumber: number;
  totalSteps: number;
}

export function ComparisonMetrics({
  lruStats,
  mruStats,
  config,
  viewFilter,
  isLivePartial,
  activeStepNumber,
  totalSteps,
}: ComparisonMetricsProps) {
  const [formulasOpen, setFormulasOpen] = useState(false);

  const hitRateDiff = mruStats.hitRate - lruStats.hitRate;
  const amatDiff = mruStats.amat - lruStats.amat;
  const totalTimeDiff = mruStats.totalAccessTime - lruStats.totalAccessTime;
  const isTie = Math.abs(hitRateDiff) < 0.005;

  const formatSigned = (val: number, suffix: string) => {
    if (Math.abs(val) < 0.005) return `0.00${suffix}`;
    return `${val > 0 ? '+' : ''}${val.toFixed(2)}${suffix}`;
  };

  const isLoadThrough = config.readPolicy === 'load-through';
  const missPenaltyTex = isLoadThrough
    ? `\\text{MP}_{\\text{LT}} = t_c + t_m = ${config.cacheTime} + ${config.memoryTime} = ${lruStats.missPenalty}\\text{ ns}`
    : `\\text{MP}_{\\text{Non-LT}} = t_c + (B \\times t_m) + t_c = 2(${config.cacheTime}) + (${config.blockSize} \\times ${config.memoryTime}) = ${lruStats.missPenalty}\\text{ ns}`;

  const totalFormulaTex = isLoadThrough
    ? `T_{\\text{total}} = (N_{\\text{hit}} \\cdot B \\cdot t_c) + N_{\\text{miss}} \\cdot \\bigl(t_c + t_m + (B - 1)t_c\\bigr)`
    : `T_{\\text{total}} = (N_{\\text{hit}} \\cdot B \\cdot t_c) + \\bigl(N_{\\text{miss}} \\cdot B \\cdot (t_m + t_c)\\bigr) + (N_{\\text{miss}} \\cdot t_c)`;

  const buildTotalTex = (label: string, s: SimulationStats) =>
    isLoadThrough
      ? `T_{\\text{${label}}} = (${s.hitCount} \\cdot ${config.blockSize} \\cdot ${config.cacheTime}) + ${s.missCount}(${config.cacheTime} + ${config.memoryTime} + ${config.blockSize - 1} \\cdot ${config.cacheTime}) = ${s.totalAccessTime.toFixed(2)}\\text{ ns}`
      : `T_{\\text{${label}}} = (${s.hitCount} \\cdot ${config.blockSize} \\cdot ${config.cacheTime}) + (${s.missCount} \\cdot ${config.blockSize} \\cdot ${config.memoryTime + config.cacheTime}) + (${s.missCount} \\cdot ${config.cacheTime}) = ${s.totalAccessTime.toFixed(2)}\\text{ ns}`;

  const buildAmatTex = (label: string, s: SimulationStats) =>
    s.totalAccesses > 0
      ? `\\text{AMAT}_{\\text{${label}}} = \\left(\\frac{${s.hitCount}}{${s.totalAccesses}} \\times ${config.cacheTime}\\right) + \\left(\\frac{${s.missCount}}{${s.totalAccesses}} \\times ${s.missPenalty}\\right) = ${s.amat.toFixed(2)}\\text{ ns}`
      : `\\text{AMAT}_{\\text{${label}}} = 0.00\\text{ ns}`;

  const lruTotalTex = buildTotalTex('LRU', lruStats);
  const mruTotalTex = buildTotalTex('MRU', mruStats);
  const lruAmatTex = buildAmatTex('LRU', lruStats);
  const mruAmatTex = buildAmatTex('MRU', mruStats);

  const rows: {
    key: string;
    label: string;
    lruValue: string;
    mruValue: string;
    delta: string;
    better: 'mru' | 'lru' | 'neutral';
  }[] = [
    {
      key: 'accesses',
      label: 'Total memory access count',
      lruValue: `${lruStats.totalAccesses}`,
      mruValue: `${mruStats.totalAccesses}`,
      delta: '—',
      better: 'neutral',
    },
    {
      key: 'hits',
      label: 'Cache hit count',
      lruValue: `${lruStats.hitCount}`,
      mruValue: `${mruStats.hitCount}`,
      delta:
        mruStats.hitCount === lruStats.hitCount
          ? '0'
          : `${mruStats.hitCount - lruStats.hitCount > 0 ? '+' : ''}${mruStats.hitCount - lruStats.hitCount}`,
      better:
        mruStats.hitCount > lruStats.hitCount
          ? 'mru'
          : lruStats.hitCount > mruStats.hitCount
            ? 'lru'
            : 'neutral',
    },
    {
      key: 'misses',
      label: 'Cache miss count',
      lruValue: `${lruStats.missCount}`,
      mruValue: `${mruStats.missCount}`,
      delta:
        mruStats.missCount === lruStats.missCount
          ? '0'
          : `${mruStats.missCount - lruStats.missCount > 0 ? '+' : ''}${mruStats.missCount - lruStats.missCount}`,
      better:
        mruStats.missCount < lruStats.missCount
          ? 'mru'
          : lruStats.missCount < mruStats.missCount
            ? 'lru'
            : 'neutral',
    },
    {
      key: 'hit-rate',
      label: 'Cache hit rate',
      lruValue: `${lruStats.hitRate.toFixed(2)}%`,
      mruValue: `${mruStats.hitRate.toFixed(2)}%`,
      delta: formatSigned(hitRateDiff, '%'),
      better: hitRateDiff > 0.005 ? 'mru' : hitRateDiff < -0.005 ? 'lru' : 'neutral',
    },
    {
      key: 'miss-rate',
      label: 'Cache miss rate',
      lruValue: `${lruStats.missRate.toFixed(2)}%`,
      mruValue: `${mruStats.missRate.toFixed(2)}%`,
      delta: formatSigned(mruStats.missRate - lruStats.missRate, '%'),
      better:
        mruStats.missRate < lruStats.missRate - 0.005
          ? 'mru'
          : lruStats.missRate < mruStats.missRate - 0.005
            ? 'lru'
            : 'neutral',
    },
    {
      key: 'amat',
      label: 'Average Memory Access Time (AMAT)',
      lruValue: `${lruStats.amat.toFixed(2)} ns`,
      mruValue: `${mruStats.amat.toFixed(2)} ns`,
      delta: formatSigned(amatDiff, ' ns'),
      better: amatDiff < -0.005 ? 'mru' : amatDiff > 0.005 ? 'lru' : 'neutral',
    },
    {
      key: 'total-time',
      label: 'Total memory access time',
      lruValue: `${lruStats.totalAccessTime.toFixed(2)} ns`,
      mruValue: `${mruStats.totalAccessTime.toFixed(2)} ns`,
      delta: formatSigned(totalTimeDiff, ' ns'),
      better: totalTimeDiff < -0.005 ? 'mru' : totalTimeDiff > 0.005 ? 'lru' : 'neutral',
    },
  ];

  return (
    <Card className="h-full">
      <Collapsible open={formulasOpen} onOpenChange={setFormulasOpen}>
        <CardHeader className="border-b border-border">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <CardTitle>Statistical Outputs</CardTitle>
              <CardDescription className="mt-1">
                {activeStepNumber === 0
                  ? 'Empty cache, press Play or step forward to begin'
                  : isLivePartial
                    ? `Cumulative metrics through step ${activeStepNumber} of ${totalSteps}`
                    : `Complete summary across all ${totalSteps} memory accesses`}
              </CardDescription>
            </div>

            <div className="flex items-center gap-2">
              {viewFilter === 'both' && (
                <Badge variant="outline" className="font-mono text-[11px]">
                  {isTie
                    ? 'Tied'
                    : hitRateDiff > 0
                      ? 'MRU lower AMAT'
                      : 'LRU lower AMAT'}
                </Badge>
              )}
              <CollapsibleTrigger asChild>
                <Button variant="outline" size="xs">
                  {formulasOpen ? 'Hide formulas' : 'Show formulas'}
                  {formulasOpen ? (
                    <ChevronUp className="size-3.5" />
                  ) : (
                    <ChevronDown className="size-3.5" />
                  )}
                </Button>
              </CollapsibleTrigger>
            </div>
          </div>

          <CollapsibleContent>
            <div className="mt-3 space-y-3 rounded-[4px] border border-border bg-card p-3.5 text-xs">
              <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
                <div className="space-y-1.5 rounded-[3px] border border-border bg-background p-3">
                  <div className="text-[11px] font-medium text-muted-foreground">
                    Hit time and miss penalty
                  </div>
                  <MathTex
                    display
                    tex={`T_{\\text{hit}} = t_c = ${config.cacheTime}\\text{ ns}`}
                    className="text-foreground"
                  />
                  <MathTex display tex={missPenaltyTex} className="text-foreground" />
                </div>

                <div className="space-y-1.5 rounded-[3px] border border-border bg-background p-3">
                  <div className="text-[11px] font-medium text-muted-foreground">
                    AMAT and total access time
                  </div>
                  <MathTex
                    display
                    tex={`\\text{AMAT} = (h \\times t_c) + \\bigl((1 - h) \\times \\text{MP}\\bigr)`}
                    className="text-foreground"
                  />
                  <MathTex
                    display
                    tex={totalFormulaTex}
                    className="text-foreground"
                  />
                </div>
              </div>

              <div
                className={cn(
                  'grid grid-cols-1 gap-3',
                  viewFilter === 'both' && 'lg:grid-cols-2'
                )}
              >
                {(viewFilter === 'both' || viewFilter === 'lru') && (
                  <div className="space-y-1 rounded-[3px] border border-border bg-background p-3">
                    <div className="text-[11px] font-medium text-muted-foreground">
                      FA + LRU live calculation
                    </div>
                    <MathTex display tex={lruTotalTex} className="text-foreground" />
                    <MathTex display tex={lruAmatTex} className="text-foreground" />
                  </div>
                )}

                {(viewFilter === 'both' || viewFilter === 'mru') && (
                  <div className="space-y-1 rounded-[3px] border border-border bg-background p-3">
                    <div className="text-[11px] font-medium text-muted-foreground">
                      FA + MRU live calculation
                    </div>
                    <MathTex display tex={mruTotalTex} className="text-foreground" />
                    <MathTex display tex={mruAmatTex} className="text-foreground" />
                  </div>
                )}
              </div>
            </div>
          </CollapsibleContent>
        </CardHeader>

        <CardContent className="p-0">
          {/* Hit-Rate Comparison Strip (GPU-composited scaleX bars) */}
          <div
            className={cn(
              'grid grid-cols-1 gap-4 border-b border-border px-5 py-4 lg:px-6',
              viewFilter === 'both' && 'md:grid-cols-2'
            )}
          >
            {(viewFilter === 'both' || viewFilter === 'lru') && (
              <div className="space-y-2">
                <div className="flex items-baseline justify-between text-xs">
                  <span className="font-semibold">FA + LRU</span>
                  <span className="font-mono text-muted-foreground tabular-nums">
                    <strong className="font-medium text-foreground">
                      {lruStats.hitRate.toFixed(2)}%
                    </strong>{' '}
                    hit / {lruStats.missRate.toFixed(2)}% miss
                  </span>
                </div>
                <div className="h-1.5 w-full overflow-hidden rounded-[2px] bg-secondary">
                  <div
                    className="h-full w-full origin-left bg-foreground transition-transform duration-300 ease-[cubic-bezier(0.23,1,0.32,1)]"
                    style={{ transform: `scaleX(${lruStats.hitRate / 100})` }}
                  />
                </div>
              </div>
            )}

            {(viewFilter === 'both' || viewFilter === 'mru') && (
              <div className="space-y-2">
                <div className="flex items-baseline justify-between text-xs">
                  <span className="font-semibold">FA + MRU</span>
                  <span className="font-mono text-muted-foreground tabular-nums">
                    <strong className="font-medium text-foreground">
                      {mruStats.hitRate.toFixed(2)}%
                    </strong>{' '}
                    hit / {mruStats.missRate.toFixed(2)}% miss
                  </span>
                </div>
                <div className="h-1.5 w-full overflow-hidden rounded-[2px] bg-secondary">
                  <div
                    className="h-full w-full origin-left bg-foreground transition-transform duration-300 ease-[cubic-bezier(0.23,1,0.32,1)]"
                    style={{ transform: `scaleX(${mruStats.hitRate / 100})` }}
                  />
                </div>
              </div>
            )}
          </div>

          {/* 7-Metric Comparison Table */}
          <Table>
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                <TableHead>Metric</TableHead>
                {(viewFilter === 'both' || viewFilter === 'lru') && (
                  <TableHead className="text-right">FA + LRU</TableHead>
                )}
                {(viewFilter === 'both' || viewFilter === 'mru') && (
                  <TableHead className="text-right">FA + MRU</TableHead>
                )}
                {viewFilter === 'both' && (
                  <TableHead className="text-right">Delta</TableHead>
                )}
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((row) => (
                <TableRow key={row.key}>
                  <TableCell className="font-medium text-foreground">
                    {row.label}
                  </TableCell>
                  {(viewFilter === 'both' || viewFilter === 'lru') && (
                    <TableCell
                      className={cn(
                        'text-right font-mono tabular-nums',
                        !isTie && row.better === 'lru'
                          ? 'font-semibold text-foreground underline decoration-foreground/40 underline-offset-4'
                          : !isTie && row.better === 'mru'
                            ? 'text-muted-foreground'
                            : 'text-foreground'
                      )}
                    >
                      {row.lruValue}
                    </TableCell>
                  )}
                  {(viewFilter === 'both' || viewFilter === 'mru') && (
                    <TableCell
                      className={cn(
                        'text-right font-mono tabular-nums',
                        !isTie && row.better === 'mru'
                          ? 'font-semibold text-foreground underline decoration-foreground/40 underline-offset-4'
                          : !isTie && row.better === 'lru'
                            ? 'text-muted-foreground'
                            : 'text-foreground'
                      )}
                    >
                      {row.mruValue}
                    </TableCell>
                  )}
                  {viewFilter === 'both' && (
                    <TableCell className="text-right font-mono text-xs text-muted-foreground tabular-nums">
                      {row.delta}
                    </TableCell>
                  )}
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Collapsible>
    </Card>
  );
}
