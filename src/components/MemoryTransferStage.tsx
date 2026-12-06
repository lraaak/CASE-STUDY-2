import { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, LayoutGroup, motion } from 'motion/react';
import {
  Cpu,
  HardDrive,
  Layers,
  ArrowRight,
  ArrowLeft,
  Search,
  CheckCircle2,
  XCircle,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { Badge } from '@/components/ui/badge';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { MathTex } from '@/components/ui/math-tex';
import type {
  CacheFrame,
  ReplacementPolicy,
  SimulationConfig,
  SimulationResult,
  TraceStep,
  ViewFilter,
} from '@/engine/types';
import { MAX_BLOCK_ADDRESS } from '@/engine/validators';

interface MemoryTransferStageProps {
  lruResult: SimulationResult;
  mruResult: SimulationResult;
  activeStepIndex: number;
  viewFilter: ViewFilter;
  config: SimulationConfig;
  isAnimatedMode: boolean;
  showLookupAnimation: boolean;
  speedMultiplier: number;
}

interface TransferPipelineProps {
  policy: ReplacementPolicy;
  step: TraceStep | null;
  prevStep: TraceStep | null;
  firstBlock: number;
  config: SimulationConfig;
  isAnimatedMode: boolean;
  showLookupAnimation: boolean;
  speedMultiplier: number;
}

type TransferPhase = 'lookup' | 'verdict' | 'evict' | 'transfer' | 'deliver';

export const LOOKUP_TIMING = {
  probeArrivalMs: 700,
  perBatchSmallCacheMs: 520,
  perBatchLargeCacheMs: 340,
  verdictHitMs: 1150,
  verdictMissMs: 1400,
  evictWithVictimMs: 540,
  evictEmptyMs: 380,
  transferMs: 920,
} as const;

export function estimateStepDurationMs(
  step: TraceStep,
  config: SimulationConfig,
  showLookupAnimation: boolean
): number {
  const isHit = step.outcome === 'HIT';
  const isLoadThrough = config.readPolicy === 'load-through';
  const hasEviction = !isHit && step.evictedBlock !== null;

  if (!showLookupAnimation) {
    if (isHit) return 1350;
    return isLoadThrough ? 1950 : 2450;
  }

  const batchSize =
    config.cacheBlocks <= 8 ? 1 : Math.ceil(config.cacheBlocks / 8);
  const perBatch =
    config.cacheBlocks <= 4
      ? LOOKUP_TIMING.perBatchSmallCacheMs
      : LOOKUP_TIMING.perBatchLargeCacheMs;
  const scanBatches = isHit
    ? Math.floor(step.targetFrameIndex / batchSize) + 1
    : Math.ceil(config.cacheBlocks / batchSize);

  const lookupTotal = LOOKUP_TIMING.probeArrivalMs + scanBatches * perBatch;

  if (isHit) {
    return lookupTotal + LOOKUP_TIMING.verdictHitMs + 1150;
  }

  const evictMs = hasEviction
    ? LOOKUP_TIMING.evictWithVictimMs
    : LOOKUP_TIMING.evictEmptyMs;
  const tailMs = isLoadThrough ? 450 : 1050;
  return (
    lookupTotal +
    LOOKUP_TIMING.verdictMissMs +
    evictMs +
    LOOKUP_TIMING.transferMs +
    tailMs
  );
}

/**
 * Aligns the 4-block Main Memory view to stable 4-block pages (0-3, 4-7, 8-11, ...)
 * so incrementing sequentially does not shift/jitter the RAM rows on every single step.
 */
function buildStableMemoryPage(accessedBlock: number): number[] {
  const pageStart = Math.min(
    Math.floor(accessedBlock / 4) * 4,
    MAX_BLOCK_ADDRESS - 3
  );
  return [pageStart, pageStart + 1, pageStart + 2, pageStart + 3];
}

function makeEmptyFrames(count: number): CacheFrame[] {
  return Array.from({ length: count }, (_, frameIndex) => ({
    frameIndex,
    valid: false,
    blockAddress: null,
    wordStart: null,
    wordEnd: null,
    lastUsedStep: null,
    recencyRank: null,
    isNextVictim: false,
  }));
}

function TransferPipeline({
  policy,
  step,
  prevStep,
  firstBlock,
  config,
  isAnimatedMode,
  showLookupAnimation,
  speedMultiplier,
}: TransferPipelineProps) {
  const isIdle = step === null;
  const isMiss = step?.outcome === 'MISS';
  const isHit = step?.outcome === 'HIT';
  const isLoadThrough = config.readPolicy === 'load-through';
  const hasEviction = isMiss && step.evictedBlock !== null;
  const currentBlock = step ? step.blockAccessed : firstBlock;
  const lookupEnabled = isAnimatedMode && showLookupAnimation && !isIdle;

  const stepKey = step
    ? `${step.stepNumber}-${step.blockAccessed}-${config.readPolicy}-${isAnimatedMode ? 'a' : 'f'}-${showLookupAnimation ? 'l1' : 'l0'}`
    : `idle-${firstBlock}-${config.readPolicy}`;

  const initialPhase: TransferPhase =
    !isAnimatedMode || isIdle
      ? 'deliver'
      : showLookupAnimation
        ? 'lookup'
        : isMiss
          ? 'evict'
          : 'deliver';

  // Store { key, phase, probeStep } together so the very first render of a new step
  // synchronously starts in `initialPhase` with zero 1-frame flash before useEffect runs.
  const [phaseState, setPhaseState] = useState<{
    key: string;
    phase: TransferPhase;
    probeStep: number;
  }>({ key: stepKey, phase: initialPhase, probeStep: -1 });

  const phase: TransferPhase =
    phaseState.key === stepKey ? phaseState.phase : initialPhase;
  const probeStep: number =
    phaseState.key === stepKey ? phaseState.probeStep : -1;

  const batchSize =
    config.cacheBlocks <= 8 ? 1 : Math.ceil(config.cacheBlocks / 8);
  const scanBatches = step
    ? isHit
      ? Math.floor(step.targetFrameIndex / batchSize) + 1
      : Math.ceil(config.cacheBlocks / batchSize)
    : 0;

  const probeArrivalMs = Math.round(
    LOOKUP_TIMING.probeArrivalMs / speedMultiplier
  );
  const perBatchMs = Math.round(
    (config.cacheBlocks <= 4
      ? LOOKUP_TIMING.perBatchSmallCacheMs
      : LOOKUP_TIMING.perBatchLargeCacheMs) / speedMultiplier
  );
  const verdictBeatMs = Math.round(
    (isHit ? LOOKUP_TIMING.verdictHitMs : LOOKUP_TIMING.verdictMissMs) /
      speedMultiplier
  );
  const evictBeatMs = Math.round(
    (hasEviction
      ? LOOKUP_TIMING.evictWithVictimMs
      : LOOKUP_TIMING.evictEmptyMs) / speedMultiplier
  );
  const transferBeatMs = Math.round(LOOKUP_TIMING.transferMs / speedMultiplier);
  const busDurationSec = Math.max(0.42, Math.min(1.2, 0.8 / speedMultiplier));
  const lookupPulseDurationSec = Math.max(
    0.35,
    Math.min(1.4, 0.72 / speedMultiplier)
  );

  const glideTransition = {
    type: 'spring' as const,
    stiffness: Math.round(120 * Math.min(1.5, speedMultiplier)),
    damping: 22,
    mass: 0.9,
  };

  useEffect(() => {
    const timers: number[] = [];

    if (!isAnimatedMode || isIdle) {
      setPhaseState({ key: stepKey, phase: 'deliver', probeStep: -1 });
      return;
    }

    if (!showLookupAnimation) {
      if (isHit) {
        setPhaseState({ key: stepKey, phase: 'deliver', probeStep: -1 });
        return;
      }

      setPhaseState({ key: stepKey, phase: 'evict', probeStep: -1 });

      timers.push(
        window.setTimeout(() => {
          setPhaseState({ key: stepKey, phase: 'transfer', probeStep: -1 });
        }, evictBeatMs)
      );

      if (!isLoadThrough) {
        timers.push(
          window.setTimeout(() => {
            setPhaseState({ key: stepKey, phase: 'deliver', probeStep: -1 });
          }, evictBeatMs + transferBeatMs)
        );
      }

      return () => {
        timers.forEach((id) => window.clearTimeout(id));
      };
    }

    // Lookup animation enabled:
    // 1) CPU sends lookup request -> Cache scans frames in batches
    setPhaseState({ key: stepKey, phase: 'lookup', probeStep: -1 });

    for (let b = 0; b < scanBatches; b++) {
      timers.push(
        window.setTimeout(() => {
          setPhaseState({ key: stepKey, phase: 'lookup', probeStep: b });
        }, probeArrivalMs + b * perBatchMs)
      );
    }

    const tLookupEnd = probeArrivalMs + scanBatches * perBatchMs;

    // 2) Hit / Miss Verdict reveal
    timers.push(
      window.setTimeout(() => {
        setPhaseState({ key: stepKey, phase: 'verdict', probeStep: scanBatches });
      }, tLookupEnd)
    );

    const tAfterVerdict = tLookupEnd + verdictBeatMs;

    if (isHit) {
      // 3a) Cache Hit -> Deliver word from Cache to CPU
      timers.push(
        window.setTimeout(() => {
          setPhaseState({ key: stepKey, phase: 'deliver', probeStep: scanBatches });
        }, tAfterVerdict)
      );
    } else {
      // 3b) Cache Miss -> Evict / locate RAM -> Transfer -> (Deliver if non-load-through)
      timers.push(
        window.setTimeout(() => {
          setPhaseState({ key: stepKey, phase: 'evict', probeStep: scanBatches });
        }, tAfterVerdict)
      );

      timers.push(
        window.setTimeout(() => {
          setPhaseState({ key: stepKey, phase: 'transfer', probeStep: scanBatches });
        }, tAfterVerdict + evictBeatMs)
      );

      if (!isLoadThrough) {
        timers.push(
          window.setTimeout(() => {
            setPhaseState({ key: stepKey, phase: 'deliver', probeStep: scanBatches });
          }, tAfterVerdict + evictBeatMs + transferBeatMs)
        );
      }
    }

    return () => {
      timers.forEach((id) => window.clearTimeout(id));
    };
  }, [
    stepKey,
    isAnimatedMode,
    isIdle,
    showLookupAnimation,
    isHit,
    isLoadThrough,
    scanBatches,
    probeArrivalMs,
    perBatchMs,
    verdictBeatMs,
    evictBeatMs,
    transferBeatMs,
  ]);

  const memoryPage = useMemo(
    () => buildStableMemoryPage(currentBlock),
    [currentBlock]
  );

  const emptyFrames = useMemo(
    () => makeEmptyFrames(config.cacheBlocks),
    [config.cacheBlocks]
  );

  const prevFrames = useMemo(
    () => prevStep?.frames ?? emptyFrames,
    [prevStep, emptyFrames]
  );

  const isLookupPhase = phase === 'lookup';
  const isVerdictPhase = phase === 'verdict';
  const isPostLookupMiss =
    isMiss && (phase === 'evict' || phase === 'transfer' || phase === 'deliver');

  // Show pre-access frames during lookup, verdict, and miss eviction so the user sees
  // the actual cache contents being searched before any miss fill or recency update.
  const displayedFrames = isIdle
    ? emptyFrames
    : isLookupPhase || isVerdictPhase || (isMiss && phase === 'evict')
      ? prevFrames
      : step.frames;
  const validCount = displayedFrames.filter((f) => f.valid).length;

  const busCpuToCacheActive = isLookupPhase && lookupEnabled;
  const busMemToCacheActive =
    isMiss && (phase === 'transfer' || phase === 'deliver');
  const busCacheToCpuActive =
    (isHit && phase === 'deliver') ||
    (isMiss && !isLoadThrough && phase === 'deliver');
  const busLoadThroughBypassActive =
    isMiss && isLoadThrough && (phase === 'transfer' || phase === 'deliver');

  const stepLatency = isIdle
    ? 0
    : isHit
      ? config.cacheTime
      : isLoadThrough
        ? config.cacheTime + config.memoryTime
        : 2 * config.cacheTime + config.blockSize * config.memoryTime;

  const busKey = `${policy}-${step?.stepNumber ?? 0}-${config.readPolicy}-${showLookupAnimation ? 'l1' : 'l0'}`;
  const gridColsClass =
    config.cacheBlocks <= 4
      ? 'grid-cols-1 sm:grid-cols-2'
      : 'grid-cols-2 sm:grid-cols-4';
  const needsScroll = config.cacheBlocks > 8;

  const batchStart = probeStep * batchSize;
  const batchEnd = Math.min(
    config.cacheBlocks - 1,
    (probeStep + 1) * batchSize - 1
  );

  const phaseLabel = isIdle
    ? `Cache empty · press Play or Step Forward to fetch Block ${firstBlock}`
    : !isAnimatedMode
      ? 'Final Snapshot'
      : isLookupPhase
        ? `CPU searching cache tags for Block ${step.blockAccessed}…`
        : isVerdictPhase
          ? isHit
            ? `Cache HIT · Found Block ${step.blockAccessed} in Frame F${step.targetFrameIndex}`
            : `Cache MISS · Block ${step.blockAccessed} not found in cache`
          : isHit
            ? `Cache Hit · Delivering Block ${step.blockAccessed} from F${step.targetFrameIndex} → CPU`
            : isLoadThrough
              ? phase === 'evict'
                ? hasEviction
                  ? `Selecting ${policy} Victim B${step.evictedBlock}…`
                  : `Locating Block ${step.blockAccessed} in RAM…`
                : 'Simultaneous Fill (RAM → Cache) & Direct Bypass (RAM → CPU)'
              : phase === 'evict'
                ? hasEviction
                  ? `Marking ${policy} Victim B${step.evictedBlock} & reading RAM`
                  : `Fetching Block ${step.blockAccessed} from RAM`
                : phase === 'transfer'
                  ? `Loading Block ${step.blockAccessed} → Frame F${step.targetFrameIndex}`
                  : `Delivering Word from F${step.targetFrameIndex} → CPU`;

  return (
    <LayoutGroup id={`transfer-stage-${policy}`}>
      <div className="rounded-xl border bg-background/50 p-4">
        {/* Pipeline Header */}
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-semibold tracking-tight">
              FA + {policy}
            </span>
            {step ? (
              isLookupPhase ? (
                <Badge variant="lookup" className="font-mono text-[10px]">
                  <Search className="size-2.5 animate-pulse" />
                  Block {step.blockAccessed} · LOOKUP
                </Badge>
              ) : (
                <Badge
                  variant={
                    isHit
                      ? 'hit'
                      : isVerdictPhase
                        ? 'miss'
                        : hasEviction
                          ? 'evict'
                          : 'miss'
                  }
                  className="font-mono text-[10px]"
                >
                  Block {step.blockAccessed} · {step.outcome}
                </Badge>
              )
            ) : (
              <Badge variant="secondary" className="font-mono text-[10px]">
                Ready · Empty
              </Badge>
            )}
            {hasEviction && step && isPostLookupMiss && (
              <Badge variant="miss" className="font-mono text-[10px]">
                Evicted B{step.evictedBlock} (F{step.targetFrameIndex})
              </Badge>
            )}
            <span className="text-[11px] text-muted-foreground">
              {phaseLabel}
            </span>
          </div>

          <Badge variant="outline" className="font-mono text-[10px] tabular-nums">
            {isIdle ? '0 ns' : isLookupPhase ? 'searching…' : `+${stepLatency} ns`}
          </Badge>
        </div>

        {/* 3-Station Hardware Stage: Main Memory ===(Bus 1)===> Cache <===(Bus 2)===> CPU */}
        <div className="grid grid-cols-1 items-center gap-2.5 lg:grid-cols-[192px_80px_1fr_84px_172px]">
          {/* Station 1: Main Memory (Stable 4-block pages to prevent per-step row jitter) */}
          <div className="rounded-lg border bg-card p-3">
            <div className="mb-2 flex items-center justify-between gap-1">
              <span className="flex items-center gap-1.5 text-[11px] font-semibold whitespace-nowrap">
                <HardDrive className="size-3.5 shrink-0 text-muted-foreground" />
                RAM
              </span>
              <span className="font-mono text-[10px] text-muted-foreground tabular-nums whitespace-nowrap">
                B{memoryPage[0]}–B{memoryPage[3]}
              </span>
            </div>

            <div className="space-y-1.5">
              {memoryPage.map((blockAddr) => {
                const isRequested = !isIdle && blockAddr === currentBlock;
                const isNextUp = isIdle && blockAddr === firstBlock;
                const showFlyingBlockInRam =
                  isRequested && isMiss && phase === 'evict' && step !== null;

                return (
                  <div
                    key={blockAddr}
                    className={cn(
                      'relative flex h-10 items-center justify-between rounded-md border px-2 font-mono text-[11px] tabular-nums transition-colors duration-200',
                      isRequested && isPostLookupMiss
                        ? 'border-amber-500/40 bg-amber-500/[0.06]'
                        : isRequested && isHit && !isLookupPhase
                          ? 'border-emerald-500/25 bg-emerald-500/[0.03]'
                          : isNextUp
                            ? 'border-border bg-secondary/40'
                            : 'border-border/70 bg-background/50 text-muted-foreground'
                    )}
                  >
                    <span className="text-[10px] text-muted-foreground">
                      0x{blockAddr.toString(16).toUpperCase().padStart(3, '0')}
                    </span>

                    {showFlyingBlockInRam ? (
                      <motion.div
                        layoutId={`${policy}-fly-${step.stepNumber}-${blockAddr}`}
                        transition={glideTransition}
                        className="z-30 rounded border border-amber-400/80 bg-amber-500/20 px-2 py-1 text-[11px] font-semibold text-amber-200 shadow-sm whitespace-nowrap"
                      >
                        Block {blockAddr}
                      </motion.div>
                    ) : (
                      <span
                        className={cn(
                          'font-medium whitespace-nowrap',
                          (isRequested && !isLookupPhase && !isVerdictPhase) || isNextUp
                            ? 'text-foreground'
                            : 'text-muted-foreground'
                        )}
                      >
                        Block {blockAddr}
                      </span>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Animated SVG Data Bus 1: Main Memory -> Cache */}
          <div className="flex flex-col items-center justify-center">
            <svg
              viewBox="0 0 88 44"
              className="hidden h-11 w-full overflow-visible lg:block"
              aria-label="Main Memory to Cache data bus"
            >
              <line
                x1="4"
                y1="22"
                x2="78"
                y2="22"
                className="stroke-border"
                strokeWidth="2"
                strokeLinecap="round"
              />
              <polygon points="84,22 74,16 74,28" className="fill-muted-foreground/35" />

              {busMemToCacheActive && (
                <>
                  <motion.line
                    key={`bus1-line-${busKey}`}
                    x1="4"
                    y1="22"
                    x2="78"
                    y2="22"
                    stroke="#f59e0b"
                    strokeWidth="2.5"
                    strokeLinecap="round"
                    initial={{ pathLength: 0, opacity: 0.5 }}
                    animate={{ pathLength: 1, opacity: 1 }}
                    transition={{ duration: busDurationSec, ease: [0.22, 1, 0.36, 1] }}
                  />
                  <motion.circle
                    key={`bus1-dot-${busKey}`}
                    cy="22"
                    r="4.5"
                    fill="#fbbf24"
                    initial={{ cx: 6, opacity: 0 }}
                    animate={{ cx: 76, opacity: [0, 1, 1, 0] }}
                    transition={{ duration: busDurationSec, ease: [0.22, 1, 0.36, 1] }}
                  />
                  <polygon points="84,22 74,16 74,28" fill="#f59e0b" />
                </>
              )}
            </svg>
            <div className="flex items-center gap-1 lg:hidden">
              <ArrowRight
                className={cn(
                  'size-4 rotate-90',
                  busMemToCacheActive ? 'text-amber-400' : 'text-muted-foreground/40'
                )}
              />
            </div>
            <span
              className={cn(
                'font-mono text-[10px] whitespace-nowrap',
                busMemToCacheActive ? 'font-medium text-amber-400' : 'text-muted-foreground/50'
              )}
            >
              {isPostLookupMiss
                ? isLoadThrough
                  ? 'Fill (∥)'
                  : 'Step 1'
                : 'Idle'}
            </span>
          </div>

          {/* Station 2: Cache Memory (No overflow clipping for <= 8 frames so layoutId glides freely) */}
          <div
            className={cn(
              'rounded-lg border bg-card p-3 transition-colors duration-200',
              isLookupPhase
                ? 'border-sky-500/45 shadow-[0_0_0_1px_rgba(56,189,248,0.12)]'
                : isVerdictPhase && isHit
                  ? 'border-emerald-500/50 shadow-[0_0_0_1px_rgba(16,185,129,0.12)]'
                  : isVerdictPhase && isMiss
                    ? 'border-red-500/50 shadow-[0_0_0_1px_rgba(239,68,68,0.12)]'
                    : 'border-border'
            )}
          >
            <div className="mb-2 flex items-center justify-between gap-2">
              <span className="flex items-center gap-1.5 text-[11px] font-semibold whitespace-nowrap">
                <Layers className="size-3.5 text-muted-foreground" />
                Cache Memory ({validCount}/{config.cacheBlocks})
              </span>

              {isLookupPhase && step ? (
                <span className="inline-flex items-center gap-1 rounded bg-sky-500/15 px-1.5 py-0.5 font-mono text-[10px] font-medium text-sky-300">
                  <Search className="size-2.5 animate-pulse" />
                  Find B{step.blockAccessed}
                </span>
              ) : isVerdictPhase && step ? (
                isHit ? (
                  <span className="inline-flex items-center gap-1 rounded bg-emerald-500/15 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-emerald-300">
                    <CheckCircle2 className="size-2.5" />
                    HIT · F{step.targetFrameIndex}
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 rounded bg-red-500/15 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-red-300">
                    <XCircle className="size-2.5" />
                    MISS · Not Found
                  </span>
                )
              ) : (
                <span className="font-mono text-[10px] text-muted-foreground">
                  {policy === 'LRU' ? 'Evicts oldest' : 'Evicts newest'}
                </span>
              )}
            </div>

            <div
              className={cn(
                'grid gap-2',
                gridColsClass,
                needsScroll && 'max-h-60 overflow-y-auto pr-0.5'
              )}
            >
              {displayedFrames.map((frame) => {
                const isTargetFrame =
                  step !== null && frame.frameIndex === step.targetFrameIndex;
                const isHitFrame = isHit && isTargetFrame && phase === 'deliver';
                const isIncomingMiss =
                  isMiss &&
                  (phase === 'transfer' || phase === 'deliver') &&
                  isTargetFrame &&
                  step !== null;
                const isAboutToEvict =
                  hasEviction && phase === 'evict' && isTargetFrame;

                const isProbingFrame =
                  isLookupPhase &&
                  probeStep >= 0 &&
                  frame.frameIndex >= batchStart &&
                  frame.frameIndex <= batchEnd;

                const isMatchVerdictFrame =
                  isVerdictPhase && isHit && isTargetFrame;

                const isCheckedMismatchFrame =
                  (isLookupPhase &&
                    probeStep >= 0 &&
                    frame.frameIndex < batchStart &&
                    !(isHit && isTargetFrame)) ||
                  (isVerdictPhase &&
                    step !== null &&
                    (isMiss || (isHit && frame.frameIndex < step.targetFrameIndex)));

                return (
                  <div
                    key={frame.frameIndex}
                    className={cn(
                      'relative flex flex-col justify-between rounded-md border p-2.5 transition-colors duration-150',
                      isProbingFrame
                        ? 'border-sky-400/90 bg-sky-500/[0.12] shadow-[0_0_12px_rgba(56,189,248,0.18)]'
                        : isMatchVerdictFrame
                          ? 'border-emerald-400/90 bg-emerald-500/[0.14] shadow-[0_0_12px_rgba(16,185,129,0.2)]'
                          : isCheckedMismatchFrame
                            ? isVerdictPhase && isMiss
                              ? 'border-red-500/55 bg-red-500/[0.08]'
                              : 'border-red-500/35 bg-red-500/[0.04]'
                            : isHitFrame
                              ? 'border-emerald-500/50 bg-emerald-500/[0.08]'
                              : isAboutToEvict
                                ? 'border-red-500/60 bg-red-500/[0.10]'
                                : isIncomingMiss
                                  ? 'border-amber-500/45 bg-amber-500/[0.05]'
                                  : 'border-border bg-background/50'
                    )}
                  >
                    {/* Top Meta Row: Frame Index, Valid Bit, Lookup Status / Next Victim */}
                    <div className="flex items-center justify-between font-mono text-[10px] text-muted-foreground tabular-nums">
                      <span className="flex items-center gap-1.5">
                        <span className="font-semibold text-foreground/90">
                          F{frame.frameIndex}
                        </span>
                        <span className="text-muted-foreground/70">
                          V={frame.valid ? '1' : '0'}
                        </span>
                      </span>
                      <span className="flex items-center gap-1">
                        {isProbingFrame && step ? (
                          <span className="rounded bg-sky-500/20 px-1 py-0.2 text-[9px] font-semibold text-sky-300">
                            {config.cacheBlocks > 4 ? 'CHK' : `=B${step.blockAccessed}?`}
                          </span>
                        ) : isMatchVerdictFrame ? (
                          <span className="rounded bg-emerald-500/20 px-1 py-0.2 text-[9px] font-semibold text-emerald-300">
                            {config.cacheBlocks > 4 ? 'HIT ✓' : 'MATCH ✓'}
                          </span>
                        ) : isCheckedMismatchFrame ? (
                          <span className="rounded bg-red-500/15 px-1 py-0.2 text-[9px] font-medium text-red-400">
                            {isVerdictPhase && isMiss
                              ? config.cacheBlocks > 4
                                ? 'MISS'
                                : 'MISS ✗'
                              : '≠'}
                          </span>
                        ) : (
                          frame.isNextVictim &&
                          phase !== 'evict' &&
                          !isLookupPhase &&
                          !isVerdictPhase && (
                            <span className="rounded bg-amber-500/15 px-1 py-0.2 text-[9px] font-medium text-amber-400">
                              next victim
                            </span>
                          )
                        )}
                        <span
                          className={cn(
                            'size-1.5 rounded-full',
                            isProbingFrame
                              ? 'bg-sky-400'
                              : isMatchVerdictFrame
                                ? 'bg-emerald-400'
                                : isCheckedMismatchFrame
                                  ? 'bg-red-400'
                                  : frame.valid
                                    ? 'bg-emerald-400'
                                    : 'bg-muted-foreground/30'
                          )}
                        />
                      </span>
                    </div>

                    {/* Stable-keyed Block Slot: only unmounts when genuinely evicted! */}
                    <div className="relative mt-1.5 min-h-[44px]">
                      <AnimatePresence mode="popLayout" initial={false}>
                        {frame.valid && frame.blockAddress !== null ? (
                          <motion.div
                            key={`${policy}-occ-${frame.blockAddress}`}
                            layoutId={
                              isIncomingMiss && step
                                ? `${policy}-fly-${step.stepNumber}-${frame.blockAddress}`
                                : undefined
                            }
                            animate={
                              isProbingFrame
                                ? {
                                    backgroundColor: 'rgba(56, 189, 248, 0.22)',
                                    borderColor: 'rgba(56, 189, 248, 0.9)',
                                    scale: 1.03,
                                  }
                                : isMatchVerdictFrame
                                  ? {
                                      backgroundColor: [
                                        'rgba(16, 185, 129, 0.48)',
                                        'rgba(16, 185, 129, 0.22)',
                                      ],
                                      borderColor: 'rgba(52, 211, 153, 0.95)',
                                      scale: [1.05, 1.02],
                                    }
                                  : isCheckedMismatchFrame
                                    ? {
                                        backgroundColor:
                                          isVerdictPhase && isMiss
                                            ? 'rgba(239, 68, 68, 0.16)'
                                            : 'rgba(239, 68, 68, 0.08)',
                                        borderColor:
                                          isVerdictPhase && isMiss
                                            ? 'rgba(239, 68, 68, 0.65)'
                                            : 'rgba(239, 68, 68, 0.35)',
                                        scale: 1,
                                      }
                                    : isHitFrame
                                      ? {
                                          backgroundColor: [
                                            'rgba(16, 185, 129, 0.42)',
                                            'rgba(16, 185, 129, 0.14)',
                                          ],
                                          borderColor: [
                                            'rgba(16, 185, 129, 0.95)',
                                            'rgba(16, 185, 129, 0.5)',
                                          ],
                                          scale: [1.04, 1],
                                        }
                                      : isAboutToEvict
                                        ? {
                                            backgroundColor: 'rgba(239, 68, 68, 0.22)',
                                            borderColor: 'rgba(239, 68, 68, 0.85)',
                                            scale: 1,
                                          }
                                        : {
                                            backgroundColor: 'rgba(255, 255, 255, 0.03)',
                                            borderColor: 'rgba(255, 255, 255, 0.12)',
                                            scale: 1,
                                          }
                            }
                            exit={{
                              opacity: 0,
                              x: -32,
                              y: 12,
                              scale: 0.9,
                              backgroundColor: 'rgba(239, 68, 68, 0.32)',
                              borderColor: 'rgba(239, 68, 68, 0.9)',
                              color: '#f87171',
                              transition: { duration: 0.55, ease: [0.4, 0, 1, 1] },
                            }}
                            transition={
                              isProbingFrame || isCheckedMismatchFrame
                                ? { duration: 0.24, ease: 'easeOut' }
                                : isMatchVerdictFrame
                                  ? { duration: 0.45, ease: 'easeOut' }
                                  : isHitFrame
                                    ? { duration: 0.65, ease: 'easeOut' }
                                    : glideTransition
                            }
                            className={cn(
                              'rounded border px-2 py-1 font-mono tabular-nums',
                              isProbingFrame
                                ? 'text-sky-200'
                                : isMatchVerdictFrame || isHitFrame
                                  ? 'text-emerald-300'
                                  : isCheckedMismatchFrame || isAboutToEvict
                                    ? 'text-red-300'
                                    : 'text-foreground'
                            )}
                          >
                            <div className="flex items-center justify-between gap-1 text-[11px] font-semibold whitespace-nowrap">
                              <span>
                                {config.cacheBlocks > 4
                                  ? `B${frame.blockAddress}`
                                  : `Block ${frame.blockAddress}`}
                              </span>
                              <span className="text-[10px] font-medium">
                                {isProbingFrame
                                  ? 'CHK'
                                  : isMatchVerdictFrame
                                    ? 'HIT ✓'
                                    : isCheckedMismatchFrame && step
                                      ? config.cacheBlocks > 4
                                        ? '≠'
                                        : `≠ B${step.blockAccessed}`
                                      : isHitFrame
                                        ? 'HIT'
                                        : isAboutToEvict
                                          ? 'EVICT'
                                          : `#${frame.recencyRank}${
                                              frame.recencyRank === 1
                                                ? ' MRU'
                                                : frame.recencyRank === validCount &&
                                                    validCount > 1
                                                  ? ' LRU'
                                                  : ''
                                            }`}
                              </span>
                            </div>
                            <div className="mt-0.5 flex items-center justify-between text-[10px] text-muted-foreground">
                              <span>
                                W{frame.wordStart}–W{frame.wordEnd}
                              </span>
                              <span>t={frame.lastUsedStep}</span>
                            </div>
                          </motion.div>
                        ) : (
                          <motion.div
                            key={`empty-${frame.frameIndex}`}
                            animate={
                              isProbingFrame
                                ? { scale: 1.02 }
                                : { scale: 1 }
                            }
                            transition={{ duration: 0.15 }}
                            className={cn(
                              'flex h-[44px] items-center justify-center rounded border border-dashed font-mono text-[10px] transition-colors duration-150',
                              isProbingFrame
                                ? 'border-sky-400/80 bg-sky-500/15 font-medium text-sky-300'
                                : isCheckedMismatchFrame
                                  ? 'border-red-500/45 bg-red-500/[0.06] text-red-400/80'
                                  : 'border-border/60 text-muted-foreground/45'
                            )}
                          >
                            {isProbingFrame && step
                              ? `checking B${step.blockAccessed}…`
                              : isCheckedMismatchFrame
                                ? 'empty · miss'
                                : 'empty'}
                          </motion.div>
                        )}
                      </AnimatePresence>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Animated SVG Bus 2: Cache <===> CPU (Dual-Track when Lookup Animation is ON) */}
          <div className="flex flex-col items-center justify-center">
            {showLookupAnimation && isAnimatedMode ? (
              <svg
                viewBox="0 0 88 44"
                className="hidden h-11 w-full overflow-visible lg:block"
                aria-label="CPU Lookup and Cache to CPU Data Bus"
              >
                {/* Top Track: CPU -> Cache Lookup Request (pointing left) */}
                <line
                  x1="10"
                  y1="13"
                  x2="84"
                  y2="13"
                  className="stroke-border"
                  strokeWidth="1.75"
                  strokeLinecap="round"
                />
                <polygon
                  points="4,13 13,8.5 13,17.5"
                  className="fill-muted-foreground/35"
                />

                {busCpuToCacheActive && (
                  <>
                    <motion.line
                      key={`bus2-req-line-${busKey}`}
                      x1="84"
                      y1="13"
                      x2="10"
                      y2="13"
                      stroke="#38bdf8"
                      strokeWidth="2.5"
                      strokeLinecap="round"
                      initial={{ pathLength: 0, opacity: 0.5 }}
                      animate={{ pathLength: 1, opacity: 1 }}
                      transition={{
                        duration: lookupPulseDurationSec,
                        ease: [0.22, 1, 0.36, 1],
                      }}
                    />
                    <motion.circle
                      key={`bus2-req-dot-${busKey}`}
                      cy="13"
                      r="3.8"
                      fill="#7dd3fc"
                      initial={{ cx: 82, opacity: 0 }}
                      animate={{ cx: 12, opacity: [0, 1, 1, 0] }}
                      transition={{
                        duration: lookupPulseDurationSec,
                        ease: [0.22, 1, 0.36, 1],
                      }}
                    />
                    <polygon points="4,13 13,8.5 13,17.5" fill="#38bdf8" />
                  </>
                )}

                {/* Bottom Track: Cache -> CPU Data Return (pointing right) */}
                <line
                  x1="4"
                  y1="31"
                  x2="78"
                  y2="31"
                  className="stroke-border"
                  strokeWidth="1.75"
                  strokeLinecap="round"
                />
                <polygon
                  points="84,31 75,26.5 75,35.5"
                  className="fill-muted-foreground/35"
                />

                {busCacheToCpuActive && (
                  <>
                    <motion.line
                      key={`bus2-line-${busKey}-${phase}`}
                      x1="4"
                      y1="31"
                      x2="78"
                      y2="31"
                      stroke={isHit ? '#10b981' : '#fafafa'}
                      strokeWidth="2.5"
                      strokeLinecap="round"
                      initial={{ pathLength: 0, opacity: 0.5 }}
                      animate={{ pathLength: 1, opacity: 1 }}
                      transition={{
                        duration: busDurationSec * 0.85,
                        ease: [0.22, 1, 0.36, 1],
                      }}
                    />
                    <motion.circle
                      key={`bus2-dot-${busKey}-${phase}`}
                      cy="31"
                      r="3.8"
                      fill={isHit ? '#34d399' : '#ffffff'}
                      initial={{ cx: 6, opacity: 0 }}
                      animate={{ cx: 76, opacity: [0, 1, 1, 0] }}
                      transition={{
                        duration: busDurationSec * 0.85,
                        ease: [0.22, 1, 0.36, 1],
                      }}
                    />
                    <polygon
                      points="84,31 75,26.5 75,35.5"
                      fill={isHit ? '#10b981' : '#fafafa'}
                    />
                  </>
                )}
              </svg>
            ) : (
              <svg
                viewBox="0 0 88 44"
                className="hidden h-11 w-full overflow-visible lg:block"
                aria-label="Cache to CPU data bus"
              >
                <line
                  x1="4"
                  y1="22"
                  x2="78"
                  y2="22"
                  className="stroke-border"
                  strokeWidth="2"
                  strokeLinecap="round"
                />
                <polygon points="84,22 74,16 74,28" className="fill-muted-foreground/35" />

                {busCacheToCpuActive && (
                  <>
                    <motion.line
                      key={`bus2-line-${busKey}-${phase}`}
                      x1="4"
                      y1="22"
                      x2="78"
                      y2="22"
                      stroke={isHit ? '#10b981' : '#fafafa'}
                      strokeWidth="2.5"
                      strokeLinecap="round"
                      initial={{ pathLength: 0, opacity: 0.5 }}
                      animate={{ pathLength: 1, opacity: 1 }}
                      transition={{
                        duration: busDurationSec * 0.85,
                        ease: [0.22, 1, 0.36, 1],
                      }}
                    />
                    <motion.circle
                      key={`bus2-dot-${busKey}-${phase}`}
                      cy="22"
                      r="4.5"
                      fill={isHit ? '#34d399' : '#ffffff'}
                      initial={{ cx: 6, opacity: 0 }}
                      animate={{ cx: 76, opacity: [0, 1, 1, 0] }}
                      transition={{
                        duration: busDurationSec * 0.85,
                        ease: [0.22, 1, 0.36, 1],
                      }}
                    />
                    <polygon
                      points="84,22 74,16 74,28"
                      fill={isHit ? '#10b981' : '#fafafa'}
                    />
                  </>
                )}
              </svg>
            )}

            <div className="flex items-center gap-1 lg:hidden">
              {busCpuToCacheActive ? (
                <ArrowLeft className="size-4 rotate-90 text-sky-400" />
              ) : (
                <ArrowRight
                  className={cn(
                    'size-4 rotate-90',
                    busCacheToCpuActive
                      ? isHit
                        ? 'text-emerald-400'
                        : 'text-foreground'
                      : 'text-muted-foreground/40'
                  )}
                />
              )}
            </div>

            <span
              className={cn(
                'font-mono text-[10px] whitespace-nowrap',
                busCpuToCacheActive
                  ? 'font-medium text-sky-400'
                  : isVerdictPhase
                    ? isHit
                      ? 'font-medium text-emerald-400'
                      : 'font-medium text-red-400'
                    : busCacheToCpuActive
                      ? isHit
                        ? 'font-medium text-emerald-400'
                        : 'font-medium text-foreground'
                      : 'text-muted-foreground/50'
              )}
            >
              {isIdle
                ? 'Idle'
                : busCpuToCacheActive
                  ? `← Req B${currentBlock}`
                  : isVerdictPhase
                    ? isHit
                      ? 'Hit Found'
                      : 'Cache Miss'
                    : isHit
                      ? `Hit (${config.cacheTime}ns)`
                      : !isLoadThrough
                        ? 'Step 2'
                        : 'Bypassed'}
            </span>
          </div>

          {/* Station 3: CPU */}
          <div
            className={cn(
              'rounded-lg border bg-card p-3 transition-colors duration-200',
              isLookupPhase
                ? 'border-sky-500/55 bg-sky-500/[0.04]'
                : isVerdictPhase && isHit
                  ? 'border-emerald-500/50'
                  : isVerdictPhase && isMiss
                    ? 'border-red-500/55'
                    : isHit
                      ? 'border-emerald-500/45'
                      : isMiss &&
                          (isLoadThrough
                            ? phase === 'transfer' || phase === 'deliver'
                            : phase === 'deliver')
                        ? 'border-foreground/30'
                        : 'border-border'
            )}
          >
            <div className="mb-2 flex items-center justify-between">
              <span className="flex items-center gap-1.5 text-[11px] font-semibold">
                <Cpu
                  className={cn(
                    'size-3.5 transition-colors',
                    isLookupPhase
                      ? 'text-sky-400'
                      : isVerdictPhase && isMiss
                        ? 'text-red-400'
                        : isHit && !isLookupPhase
                          ? 'text-emerald-400'
                          : 'text-muted-foreground'
                  )}
                />
                CPU Core
              </span>
              <Badge
                variant={
                  isIdle
                    ? 'secondary'
                    : isLookupPhase
                      ? 'lookup'
                      : isVerdictPhase
                        ? isHit
                          ? 'hit'
                          : 'miss'
                        : isHit ||
                            (isLoadThrough &&
                              (phase === 'transfer' || phase === 'deliver'))
                          ? 'hit'
                          : !isLoadThrough && phase !== 'deliver'
                            ? 'evict'
                            : 'outline'
                }
                className="font-mono text-[9px]"
              >
                {isIdle
                  ? 'IDLE'
                  : isLookupPhase
                    ? 'LOOKUP'
                    : isVerdictPhase
                      ? isHit
                        ? 'HIT'
                        : 'MISS'
                      : isHit
                        ? 'HIT'
                        : isLoadThrough
                          ? phase === 'evict'
                            ? 'FETCH'
                            : 'DIRECT'
                          : phase === 'deliver'
                            ? 'READY'
                            : 'STALL'}
              </Badge>
            </div>

            <div className="space-y-1.5 font-mono text-[11px] tabular-nums">
              <div
                className={cn(
                  'flex items-center justify-between rounded border px-2 py-1 transition-colors',
                  isLookupPhase
                    ? 'border-sky-500/35 bg-sky-500/10'
                    : 'bg-background/60'
                )}
              >
                <span className="text-muted-foreground">
                  {isIdle ? 'Next' : isLookupPhase ? 'Find' : 'Req'}
                </span>
                <span
                  className={cn(
                    'font-semibold',
                    isLookupPhase && 'text-sky-300'
                  )}
                >
                  Block {currentBlock}
                </span>
              </div>
              <div className="flex items-center justify-between rounded border bg-background/60 px-2 py-1">
                <span className="text-muted-foreground">Words</span>
                <span className="text-[10px] text-muted-foreground">
                  W{currentBlock * config.blockSize}–W
                  {currentBlock * config.blockSize + config.blockSize - 1}
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* Dedicated Load-Through Direct Bypass SVG Rail */}
        <div className="mt-2 hidden lg:block">
          <div className="relative h-8 w-full">
            <svg
              viewBox="0 0 1000 34"
              preserveAspectRatio="none"
              className="h-full w-full overflow-visible"
              aria-label="Load-through direct Main Memory to CPU bypass bus"
            >
              <path
                d="M 90 2 L 90 22 Q 90 28 100 28 L 905 28 Q 915 28 915 22 L 915 4"
                fill="none"
                className={cn(isLoadThrough ? 'stroke-border' : 'stroke-border/30')}
                strokeWidth="1.5"
                strokeDasharray={isLoadThrough ? undefined : '4 4'}
              />

              {busLoadThroughBypassActive && (
                <>
                  <motion.path
                    key={`bypass-path-${busKey}`}
                    d="M 90 2 L 90 22 Q 90 28 100 28 L 905 28 Q 915 28 915 22 L 915 4"
                    fill="none"
                    stroke="#10b981"
                    strokeWidth="2.5"
                    initial={{ pathLength: 0, opacity: 0.45 }}
                    animate={{ pathLength: 1, opacity: 1 }}
                    transition={{
                      duration: busDurationSec * 1.05,
                      ease: [0.22, 1, 0.36, 1],
                    }}
                  />
                  <motion.circle
                    key={`bypass-dot-${busKey}`}
                    cy="28"
                    r="4.5"
                    fill="#34d399"
                    initial={{ cx: 100, opacity: 0 }}
                    animate={{ cx: 905, opacity: [0, 1, 1, 0] }}
                    transition={{
                      duration: busDurationSec * 1.05,
                      ease: [0.22, 1, 0.36, 1],
                    }}
                  />
                </>
              )}
            </svg>
            <div className="pointer-events-none absolute inset-x-0 bottom-0 flex justify-center">
              <span
                className={cn(
                  'rounded bg-background px-2 font-mono text-[10px]',
                  busLoadThroughBypassActive
                    ? 'font-medium text-emerald-400'
                    : 'text-muted-foreground/50'
                )}
              >
                {isLoadThrough
                  ? busLoadThroughBypassActive
                    ? `Load-Through Bypass Active · Parallel RAM → CPU & Cache (${config.cacheTime + config.memoryTime} ns)`
                    : 'Load-Through Bypass Bus (Simultaneous RAM → CPU on Miss)'
                  : 'Non-Load-Through · 2-Step Sequential Bus (RAM → Cache, then Cache → CPU)'}
              </span>
            </div>
          </div>
        </div>
      </div>
    </LayoutGroup>
  );
}

export function MemoryTransferStage({
  lruResult,
  mruResult,
  activeStepIndex,
  viewFilter,
  config,
  isAnimatedMode,
  showLookupAnimation,
  speedMultiplier,
}: MemoryTransferStageProps) {
  if (lruResult.steps.length === 0 || mruResult.steps.length === 0) return null;

  const lruStep = activeStepIndex >= 0 ? lruResult.steps[activeStepIndex] ?? null : null;
  const mruStep = activeStepIndex >= 0 ? mruResult.steps[activeStepIndex] ?? null : null;
  const firstBlock = lruResult.sequence[0] ?? 0;

  const lruPrev = activeStepIndex > 0 ? lruResult.steps[activeStepIndex - 1] : null;
  const mruPrev = activeStepIndex > 0 ? mruResult.steps[activeStepIndex - 1] : null;
  const isLoadThrough = config.readPolicy === 'load-through';

  return (
    <Card>
      <CardHeader className="border-b pb-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <CardTitle>
              {isAnimatedMode ? 'Memory Transfer Stage & Cache State' : 'Final Cache Memory Snapshot'}
            </CardTitle>
            <CardDescription className="mt-1">
              Main Memory → Fully Associative Cache{' '}
              {showLookupAnimation && isAnimatedMode ? '↔' : '→'} CPU ·{' '}
              {activeStepIndex < 0
                ? `Step 0 of ${lruResult.steps.length} (Empty Cache)`
                : `Step ${activeStepIndex + 1} of ${lruResult.steps.length}`}
            </CardDescription>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="outline" className="font-mono text-[11px]">
              {isLoadThrough ? 'Load-Through (Parallel)' : 'Non-Load-Through (2-Step)'}
            </Badge>
            <Badge variant="secondary" className="text-[11px]">
              <MathTex
                tex={
                  isLoadThrough
                    ? `\\text{MP} = t_c + t_m = ${config.cacheTime + config.memoryTime}\\text{ ns}`
                    : `\\text{MP} = 2t_c + B\\cdot t_m = ${2 * config.cacheTime + config.blockSize * config.memoryTime}\\text{ ns}`
                }
              />
            </Badge>
          </div>
        </div>
      </CardHeader>

      <CardContent className="space-y-4 pt-4">
        {(viewFilter === 'both' || viewFilter === 'lru') && (
          <TransferPipeline
            policy="LRU"
            step={lruStep}
            prevStep={lruPrev}
            firstBlock={firstBlock}
            config={config}
            isAnimatedMode={isAnimatedMode}
            showLookupAnimation={showLookupAnimation}
            speedMultiplier={speedMultiplier}
          />
        )}

        {(viewFilter === 'both' || viewFilter === 'mru') && (
          <TransferPipeline
            policy="MRU"
            step={mruStep}
            prevStep={mruPrev}
            firstBlock={firstBlock}
            config={config}
            isAnimatedMode={isAnimatedMode}
            showLookupAnimation={showLookupAnimation}
            speedMultiplier={speedMultiplier}
          />
        )}
      </CardContent>
    </Card>
  );
}
