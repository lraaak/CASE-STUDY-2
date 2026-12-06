import { useMemo } from 'react';
import { AnimatePresence, LayoutGroup, motion } from 'motion/react';
import { ArrowRight, ArrowLeft, Check, X } from 'lucide-react';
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
import { buildMicroSteps, getScanBatchSize } from '@/engine/animationSteps';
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
  subStepIndex: number;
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
  subStepIndex: number;
  config: SimulationConfig;
  isAnimatedMode: boolean;
  showLookupAnimation: boolean;
  speedMultiplier: number;
}

const SIGNAL_EASE = [0.16, 1, 0.3, 1] as const;
const UI_EASE = [0.23, 1, 0.32, 1] as const;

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
  subStepIndex,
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

  const microSteps = useMemo(
    () => (step ? buildMicroSteps(step, config, showLookupAnimation) : []),
    [step, config, showLookupAnimation]
  );

  const activeMicroStep =
    !isAnimatedMode || isIdle || microSteps.length === 0
      ? { phase: 'deliver' as const, probeStep: -1 }
      : microSteps[Math.max(0, Math.min(subStepIndex, microSteps.length - 1))];

  const phase = activeMicroStep.phase;
  const probeStep = activeMicroStep.probeStep;
  const batchSize = getScanBatchSize(config.cacheBlocks);

  const busDurationSec = Math.max(0.45, Math.min(1.8, 1.2 / speedMultiplier));
  const lookupPulseDurationSec = Math.max(
    0.42,
    Math.min(2.0, 1.08 / speedMultiplier)
  );

  const glideTransition = {
    type: 'spring' as const,
    stiffness: Math.round(90 * Math.min(1.8, speedMultiplier)),
    damping: 22,
    mass: 0.9,
  };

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
    ? `Cache empty, press Play or step forward to fetch Block ${firstBlock}`
    : !isAnimatedMode
      ? 'Final snapshot'
      : isLookupPhase
        ? `CPU searching cache tags for Block ${step.blockAccessed}`
        : isVerdictPhase
          ? isHit
            ? `Cache hit, Block ${step.blockAccessed} found in F${step.targetFrameIndex}`
            : `Cache miss, Block ${step.blockAccessed} not found in cache`
          : isHit
            ? `Delivering Block ${step.blockAccessed} from F${step.targetFrameIndex} to CPU`
            : isLoadThrough
              ? phase === 'evict'
                ? hasEviction
                  ? `Selecting ${policy} victim B${step.evictedBlock}`
                  : `Locating Block ${step.blockAccessed} in RAM`
                : 'Filling cache and bypassing directly to CPU'
              : phase === 'evict'
                ? hasEviction
                  ? `Marking ${policy} victim B${step.evictedBlock} and reading RAM`
                  : `Fetching Block ${step.blockAccessed} from RAM`
                : phase === 'transfer'
                  ? `Loading Block ${step.blockAccessed} into F${step.targetFrameIndex}`
                  : `Delivering word from F${step.targetFrameIndex} to CPU`;

  return (
    <LayoutGroup id={`transfer-stage-${policy}`}>
      <div className="rounded-[6px] border border-border bg-black/85 p-4">
        {/* Pipeline Status Header */}
        <div className="mb-3.5 flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2.5">
            <span className="text-xs font-semibold tracking-tight text-foreground">
              FA + {policy}
            </span>
            {step ? (
              isLookupPhase ? (
                <Badge variant="lookup" className="font-mono text-[10px]">
                  Block {step.blockAccessed} searching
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
                  Block {step.blockAccessed} {isHit ? 'Hit' : 'Miss'}
                </Badge>
              )
            ) : (
              <Badge variant="secondary" className="font-mono text-[10px]">
                Ready
              </Badge>
            )}
            {hasEviction && step && isPostLookupMiss && (
              <Badge variant="miss" className="font-mono text-[10px]">
                Evicted B{step.evictedBlock} (F{step.targetFrameIndex})
              </Badge>
            )}
            <span className="text-xs text-muted-foreground">{phaseLabel}</span>
          </div>

          <span className="font-mono text-[11px] text-muted-foreground tabular-nums">
            {isIdle ? '0 ns' : isLookupPhase ? 'checking' : `+${stepLatency} ns`}
          </span>
        </div>

        {/* 3-Station Hardware Datapath: RAM ===(Bus 1)===> Cache <===(Bus 2)===> CPU */}
        <div className="grid grid-cols-1 items-center gap-2.5 lg:grid-cols-[192px_80px_1fr_84px_172px]">
          {/* Station 1: Main Memory */}
          <div className="rounded-[4px] border border-border bg-card p-3">
            <div className="mb-2 flex items-center justify-between gap-1">
              <span className="text-[11px] font-semibold tracking-tight text-foreground whitespace-nowrap">
                Main Memory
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
                      'relative flex h-10 items-center justify-between rounded-[3px] border px-2 font-mono text-[11px] tabular-nums transition-colors duration-150',
                      isRequested && isPostLookupMiss
                        ? 'border-amber-500/45 bg-amber-500/[0.07]'
                        : isRequested && isHit && !isLookupPhase
                          ? 'border-emerald-500/30 bg-emerald-500/[0.04]'
                          : isNextUp
                            ? 'border-foreground/30 bg-secondary/70'
                            : 'border-border/80 bg-background text-muted-foreground'
                    )}
                  >
                    <span className="text-[10px] text-muted-foreground">
                      0x{blockAddr.toString(16).toUpperCase().padStart(3, '0')}
                    </span>

                    {showFlyingBlockInRam ? (
                      <motion.div
                        layoutId={`${policy}-fly-${step.stepNumber}-${blockAddr}`}
                        transition={glideTransition}
                        className="z-30 rounded-[3px] border border-amber-400/90 bg-amber-500/20 px-2 py-1 text-[11px] font-semibold text-amber-200 whitespace-nowrap"
                      >
                        Block {blockAddr}
                      </motion.div>
                    ) : (
                      <span
                        className={cn(
                          'font-medium whitespace-nowrap',
                          (isRequested && !isLookupPhase && !isVerdictPhase) ||
                            isNextUp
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
                strokeWidth="1.75"
                strokeLinecap="round"
              />
              <polygon
                points="84,22 74,16.5 74,27.5"
                className="fill-muted-foreground/40"
              />

              {busMemToCacheActive && (
                <>
                  <motion.line
                    key={`bus1-line-${busKey}`}
                    x1="4"
                    y1="22"
                    x2="78"
                    y2="22"
                    stroke="#f59e0b"
                    strokeWidth="2.25"
                    strokeLinecap="round"
                    initial={{ pathLength: 0, opacity: 0.5 }}
                    animate={{ pathLength: 1, opacity: 1 }}
                    transition={{ duration: busDurationSec, ease: SIGNAL_EASE }}
                  />
                  <motion.circle
                    key={`bus1-dot-${busKey}`}
                    cy="22"
                    r="4"
                    fill="#fbbf24"
                    initial={{ cx: 6, opacity: 0 }}
                    animate={{ cx: 76, opacity: [0, 1, 1, 0] }}
                    transition={{ duration: busDurationSec, ease: SIGNAL_EASE }}
                  />
                  <polygon points="84,22 74,16.5 74,27.5" fill="#f59e0b" />
                </>
              )}
            </svg>
            <div className="flex items-center gap-1 lg:hidden">
              <ArrowRight
                className={cn(
                  'size-4 rotate-90',
                  busMemToCacheActive
                    ? 'text-amber-400'
                    : 'text-muted-foreground/40'
                )}
              />
            </div>
            <span
              className={cn(
                'font-mono text-[10px] whitespace-nowrap',
                busMemToCacheActive
                  ? 'font-medium text-amber-400'
                  : 'text-muted-foreground/60'
              )}
            >
              {isPostLookupMiss
                ? isLoadThrough
                  ? 'Fill'
                  : 'Step 1'
                : 'Idle'}
            </span>
          </div>

          {/* Station 2: Cache Memory */}
          <div
            className={cn(
              'rounded-[4px] border bg-card p-3 transition-colors duration-200',
              isLookupPhase
                ? 'border-white/55'
                : isVerdictPhase && isHit
                  ? 'border-emerald-500/60'
                  : isVerdictPhase && isMiss
                    ? 'border-red-500/60'
                    : 'border-border'
            )}
          >
            <div className="mb-2 flex items-center justify-between gap-2">
              <span className="text-[11px] font-semibold tracking-tight text-foreground whitespace-nowrap">
                Cache Memory ({validCount}/{config.cacheBlocks})
              </span>

              {isLookupPhase && step ? (
                <span className="inline-flex items-center gap-1 rounded-[3px] border border-white/35 bg-white/10 px-1.5 py-0.5 font-mono text-[10px] font-medium text-white">
                  Finding B{step.blockAccessed}
                </span>
              ) : isVerdictPhase && step ? (
                isHit ? (
                  <span className="inline-flex items-center gap-1 rounded-[3px] border border-emerald-500/40 bg-emerald-500/15 px-1.5 py-0.5 font-mono text-[10px] font-medium text-emerald-300">
                    <Check className="size-2.5" />
                    Hit in F{step.targetFrameIndex}
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 rounded-[3px] border border-red-500/40 bg-red-500/15 px-1.5 py-0.5 font-mono text-[10px] font-medium text-red-300">
                    <X className="size-2.5" />
                    Not in cache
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
                    (isMiss ||
                      (isHit && frame.frameIndex < step.targetFrameIndex)));

                return (
                  <div
                    key={frame.frameIndex}
                    className={cn(
                      'relative flex flex-col justify-between rounded-[4px] border p-2.5 transition-colors duration-150',
                      isProbingFrame
                        ? 'border-white bg-white/[0.09]'
                        : isMatchVerdictFrame
                          ? 'border-emerald-400 bg-emerald-500/[0.14]'
                          : isCheckedMismatchFrame
                            ? isVerdictPhase && isMiss
                              ? 'border-red-500/60 bg-red-500/[0.08]'
                              : 'border-red-500/35 bg-red-500/[0.04]'
                            : isHitFrame
                              ? 'border-emerald-500/55 bg-emerald-500/[0.08]'
                              : isAboutToEvict
                                ? 'border-red-500/65 bg-red-500/[0.10]'
                                : isIncomingMiss
                                  ? 'border-amber-500/50 bg-amber-500/[0.06]'
                                  : 'border-border bg-background'
                    )}
                  >
                    {/* Top Meta Row: Frame Index, Valid Bit, Lookup Status / Next Victim */}
                    <div className="flex items-center justify-between font-mono text-[10px] text-muted-foreground tabular-nums">
                      <span className="flex items-center gap-1.5">
                        <span className="font-semibold text-foreground">
                          F{frame.frameIndex}
                        </span>
                        <span className="text-muted-foreground/80">
                          V={frame.valid ? '1' : '0'}
                        </span>
                      </span>
                      <span className="flex items-center gap-1">
                        {isProbingFrame && step ? (
                          <span className="rounded-[2px] bg-white px-1 py-0.2 text-[9px] font-semibold text-black">
                            {config.cacheBlocks > 4
                              ? 'Check'
                              : `=B${step.blockAccessed}?`}
                          </span>
                        ) : isMatchVerdictFrame ? (
                          <span className="rounded-[2px] bg-emerald-500/20 px-1 py-0.2 text-[9px] font-semibold text-emerald-300">
                            Match
                          </span>
                        ) : isCheckedMismatchFrame ? (
                          <span className="rounded-[2px] bg-red-500/15 px-1 py-0.2 text-[9px] font-medium text-red-400">
                            {isVerdictPhase && isMiss ? 'Miss' : '≠'}
                          </span>
                        ) : (
                          frame.isNextVictim &&
                          phase !== 'evict' &&
                          !isLookupPhase &&
                          !isVerdictPhase && (
                            <span className="rounded-[2px] border border-amber-500/35 bg-amber-500/10 px-1 py-0.2 text-[9px] font-medium text-amber-400">
                              victim
                            </span>
                          )
                        )}
                        <span
                          className={cn(
                            'size-1.5 rounded-full',
                            isProbingFrame
                              ? 'bg-white'
                              : isMatchVerdictFrame
                                ? 'bg-emerald-400'
                                : isCheckedMismatchFrame
                                  ? 'bg-red-400'
                                  : frame.valid
                                    ? 'bg-foreground'
                                    : 'bg-muted-foreground/30'
                          )}
                        />
                      </span>
                    </div>

                    {/* Stable-keyed Block Slot */}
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
                                    backgroundColor: 'rgba(255, 255, 255, 0.14)',
                                    borderColor: 'rgba(255, 255, 255, 0.92)',
                                    scale: 1.02,
                                  }
                                : isMatchVerdictFrame
                                  ? {
                                      backgroundColor: [
                                        'rgba(34, 197, 94, 0.42)',
                                        'rgba(34, 197, 94, 0.18)',
                                      ],
                                      borderColor: 'rgba(74, 222, 128, 0.95)',
                                      scale: [1.04, 1.01],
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
                                            'rgba(34, 197, 94, 0.36)',
                                            'rgba(34, 197, 94, 0.12)',
                                          ],
                                          borderColor: [
                                            'rgba(34, 197, 94, 0.95)',
                                            'rgba(34, 197, 94, 0.5)',
                                          ],
                                          scale: [1.03, 1],
                                        }
                                      : isAboutToEvict
                                        ? {
                                            backgroundColor:
                                              'rgba(239, 68, 68, 0.2)',
                                            borderColor:
                                              'rgba(239, 68, 68, 0.85)',
                                            scale: 1,
                                          }
                                        : {
                                            backgroundColor:
                                              'rgba(255, 255, 255, 0.03)',
                                            borderColor:
                                              'rgba(255, 255, 255, 0.14)',
                                            scale: 1,
                                          }
                            }
                            exit={{
                              opacity: 0,
                              x: -24,
                              y: 8,
                              scale: 0.94,
                              backgroundColor: 'rgba(239, 68, 68, 0.28)',
                              borderColor: 'rgba(239, 68, 68, 0.9)',
                              color: '#f87171',
                              transition: { duration: 0.42, ease: UI_EASE },
                            }}
                            transition={
                              isProbingFrame || isCheckedMismatchFrame
                                ? { duration: 0.22, ease: UI_EASE }
                                : isMatchVerdictFrame
                                  ? { duration: 0.4, ease: UI_EASE }
                                  : isHitFrame
                                    ? { duration: 0.55, ease: UI_EASE }
                                    : glideTransition
                            }
                            className={cn(
                              'rounded-[3px] border px-2 py-1 font-mono tabular-nums',
                              isProbingFrame
                                ? 'text-white'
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
                                  ? 'Check'
                                  : isMatchVerdictFrame
                                    ? 'Hit'
                                    : isCheckedMismatchFrame && step
                                      ? config.cacheBlocks > 4
                                        ? '≠'
                                        : `≠ B${step.blockAccessed}`
                                      : isHitFrame
                                        ? 'Hit'
                                        : isAboutToEvict
                                          ? 'Evict'
                                          : `#${frame.recencyRank}${
                                              frame.recencyRank === 1
                                                ? ' MRU'
                                                : frame.recencyRank ===
                                                      validCount &&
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
                            animate={isProbingFrame ? { scale: 1.02 } : { scale: 1 }}
                            transition={{ duration: 0.18, ease: UI_EASE }}
                            className={cn(
                              'flex h-[44px] items-center justify-center rounded-[3px] border border-dashed font-mono text-[10px] transition-colors duration-150',
                              isProbingFrame
                                ? 'border-white/80 bg-white/10 font-medium text-white'
                                : isCheckedMismatchFrame
                                  ? 'border-red-500/45 bg-red-500/[0.06] text-red-400/85'
                                  : 'border-border text-muted-foreground/50'
                            )}
                          >
                            {isProbingFrame && step
                              ? `checking B${step.blockAccessed}`
                              : isCheckedMismatchFrame
                                ? 'empty (miss)'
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

          {/* Animated SVG Bus 2: Cache <===> CPU */}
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
                  strokeWidth="1.5"
                  strokeLinecap="round"
                />
                <polygon
                  points="4,13 13,8.5 13,17.5"
                  className="fill-muted-foreground/40"
                />

                {busCpuToCacheActive && (
                  <>
                    <motion.line
                      key={`bus2-req-line-${busKey}`}
                      x1="84"
                      y1="13"
                      x2="10"
                      y2="13"
                      stroke="#ffffff"
                      strokeWidth="2.25"
                      strokeLinecap="round"
                      initial={{ pathLength: 0, opacity: 0.5 }}
                      animate={{ pathLength: 1, opacity: 1 }}
                      transition={{
                        duration: lookupPulseDurationSec,
                        ease: SIGNAL_EASE,
                      }}
                    />
                    <motion.circle
                      key={`bus2-req-dot-${busKey}`}
                      cy="13"
                      r="3.8"
                      fill="#ffffff"
                      initial={{ cx: 82, opacity: 0 }}
                      animate={{ cx: 12, opacity: [0, 1, 1, 0] }}
                      transition={{
                        duration: lookupPulseDurationSec,
                        ease: SIGNAL_EASE,
                      }}
                    />
                    <polygon points="4,13 13,8.5 13,17.5" fill="#ffffff" />
                  </>
                )}

                {/* Bottom Track: Cache -> CPU Data Return (pointing right) */}
                <line
                  x1="4"
                  y1="31"
                  x2="78"
                  y2="31"
                  className="stroke-border"
                  strokeWidth="1.5"
                  strokeLinecap="round"
                />
                <polygon
                  points="84,31 75,26.5 75,35.5"
                  className="fill-muted-foreground/40"
                />

                {busCacheToCpuActive && (
                  <>
                    <motion.line
                      key={`bus2-line-${busKey}-${phase}`}
                      x1="4"
                      y1="31"
                      x2="78"
                      y2="31"
                      stroke={isHit ? '#22c55e' : '#f5f5f5'}
                      strokeWidth="2.25"
                      strokeLinecap="round"
                      initial={{ pathLength: 0, opacity: 0.5 }}
                      animate={{ pathLength: 1, opacity: 1 }}
                      transition={{
                        duration: busDurationSec * 0.85,
                        ease: SIGNAL_EASE,
                      }}
                    />
                    <motion.circle
                      key={`bus2-dot-${busKey}-${phase}`}
                      cy="31"
                      r="3.8"
                      fill={isHit ? '#4ade80' : '#ffffff'}
                      initial={{ cx: 6, opacity: 0 }}
                      animate={{ cx: 76, opacity: [0, 1, 1, 0] }}
                      transition={{
                        duration: busDurationSec * 0.85,
                        ease: SIGNAL_EASE,
                      }}
                    />
                    <polygon
                      points="84,31 75,26.5 75,35.5"
                      fill={isHit ? '#22c55e' : '#f5f5f5'}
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
                  strokeWidth="1.75"
                  strokeLinecap="round"
                />
                <polygon
                  points="84,22 74,16.5 74,27.5"
                  className="fill-muted-foreground/40"
                />

                {busCacheToCpuActive && (
                  <>
                    <motion.line
                      key={`bus2-line-${busKey}-${phase}`}
                      x1="4"
                      y1="22"
                      x2="78"
                      y2="22"
                      stroke={isHit ? '#22c55e' : '#f5f5f5'}
                      strokeWidth="2.25"
                      strokeLinecap="round"
                      initial={{ pathLength: 0, opacity: 0.5 }}
                      animate={{ pathLength: 1, opacity: 1 }}
                      transition={{
                        duration: busDurationSec * 0.85,
                        ease: SIGNAL_EASE,
                      }}
                    />
                    <motion.circle
                      key={`bus2-dot-${busKey}-${phase}`}
                      cy="22"
                      r="4"
                      fill={isHit ? '#4ade80' : '#ffffff'}
                      initial={{ cx: 6, opacity: 0 }}
                      animate={{ cx: 76, opacity: [0, 1, 1, 0] }}
                      transition={{
                        duration: busDurationSec * 0.85,
                        ease: SIGNAL_EASE,
                      }}
                    />
                    <polygon
                      points="84,22 74,16.5 74,27.5"
                      fill={isHit ? '#22c55e' : '#f5f5f5'}
                    />
                  </>
                )}
              </svg>
            )}

            <div className="flex items-center gap-1 lg:hidden">
              {busCpuToCacheActive ? (
                <ArrowLeft className="size-4 rotate-90 text-white" />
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
                  ? 'font-medium text-white'
                  : isVerdictPhase
                    ? isHit
                      ? 'font-medium text-emerald-400'
                      : 'font-medium text-red-400'
                    : busCacheToCpuActive
                      ? isHit
                        ? 'font-medium text-emerald-400'
                        : 'font-medium text-foreground'
                      : 'text-muted-foreground/60'
              )}
            >
              {isIdle
                ? 'Idle'
                : busCpuToCacheActive
                  ? `Req B${currentBlock}`
                  : isVerdictPhase
                    ? isHit
                      ? 'Hit'
                      : 'Miss'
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
              'rounded-[4px] border bg-card p-3 transition-colors duration-200',
              isLookupPhase
                ? 'border-white/75 bg-white/[0.04]'
                : isVerdictPhase && isHit
                  ? 'border-emerald-500/60'
                  : isVerdictPhase && isMiss
                    ? 'border-red-500/60'
                    : isHit
                      ? 'border-emerald-500/50'
                      : isMiss &&
                          (isLoadThrough
                            ? phase === 'transfer' || phase === 'deliver'
                            : phase === 'deliver')
                        ? 'border-foreground/40'
                        : 'border-border'
            )}
          >
            <div className="mb-2 flex items-center justify-between">
              <span className="text-[11px] font-semibold tracking-tight text-foreground">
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
                className="font-mono text-[10px]"
              >
                {isIdle
                  ? 'Idle'
                  : isLookupPhase
                    ? 'Searching'
                    : isVerdictPhase
                      ? isHit
                        ? 'Hit'
                        : 'Miss'
                      : isHit
                        ? 'Hit'
                        : isLoadThrough
                          ? phase === 'evict'
                            ? 'Fetching'
                            : 'Direct'
                          : phase === 'deliver'
                            ? 'Ready'
                            : 'Stalled'}
              </Badge>
            </div>

            <div className="space-y-1.5 font-mono text-[11px] tabular-nums">
              <div
                className={cn(
                  'flex items-center justify-between rounded-[3px] border px-2 py-1 transition-colors',
                  isLookupPhase
                    ? 'border-white/40 bg-white/10'
                    : 'border-border bg-background'
                )}
              >
                <span className="text-muted-foreground">
                  {isIdle ? 'Next' : isLookupPhase ? 'Find' : 'Block'}
                </span>
                <span
                  className={cn('font-semibold', isLookupPhase && 'text-white')}
                >
                  Block {currentBlock}
                </span>
              </div>
              <div className="flex items-center justify-between rounded-[3px] border border-border bg-background px-2 py-1">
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
        <div className="mt-2.5 hidden lg:block">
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
                className={cn(
                  isLoadThrough ? 'stroke-border' : 'stroke-border/40'
                )}
                strokeWidth="1.5"
                strokeDasharray={isLoadThrough ? undefined : '4 4'}
              />

              {busLoadThroughBypassActive && (
                <>
                  <motion.path
                    key={`bypass-path-${busKey}`}
                    d="M 90 2 L 90 22 Q 90 28 100 28 L 905 28 Q 915 28 915 22 L 915 4"
                    fill="none"
                    stroke="#22c55e"
                    strokeWidth="2.25"
                    initial={{ pathLength: 0, opacity: 0.45 }}
                    animate={{ pathLength: 1, opacity: 1 }}
                    transition={{
                      duration: busDurationSec * 1.05,
                      ease: SIGNAL_EASE,
                    }}
                  />
                  <motion.circle
                    key={`bypass-dot-${busKey}`}
                    cy="28"
                    r="4"
                    fill="#4ade80"
                    initial={{ cx: 100, opacity: 0 }}
                    animate={{ cx: 905, opacity: [0, 1, 1, 0] }}
                    transition={{
                      duration: busDurationSec * 1.05,
                      ease: SIGNAL_EASE,
                    }}
                  />
                </>
              )}
            </svg>
            <div className="pointer-events-none absolute inset-x-0 bottom-0 flex justify-center">
              <span
                className={cn(
                  'rounded-[2px] bg-black px-2 font-mono text-[10px]',
                  busLoadThroughBypassActive
                    ? 'font-medium text-emerald-400'
                    : 'text-muted-foreground/70'
                )}
              >
                {isLoadThrough
                  ? busLoadThroughBypassActive
                    ? `Load-through bypass active (${config.cacheTime + config.memoryTime} ns)`
                    : 'Load-through bypass bus (RAM to CPU on miss)'
                  : 'Non-load-through sequential bus (RAM to Cache, then Cache to CPU)'}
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
  subStepIndex,
  viewFilter,
  config,
  isAnimatedMode,
  showLookupAnimation,
  speedMultiplier,
}: MemoryTransferStageProps) {
  if (lruResult.steps.length === 0 || mruResult.steps.length === 0) return null;

  const lruStep =
    activeStepIndex >= 0 ? lruResult.steps[activeStepIndex] ?? null : null;
  const mruStep =
    activeStepIndex >= 0 ? mruResult.steps[activeStepIndex] ?? null : null;
  const firstBlock = lruResult.sequence[0] ?? 0;

  const lruPrev =
    activeStepIndex > 0 ? lruResult.steps[activeStepIndex - 1] : null;
  const mruPrev =
    activeStepIndex > 0 ? mruResult.steps[activeStepIndex - 1] : null;
  const isLoadThrough = config.readPolicy === 'load-through';

  return (
    <Card className="stage-grid-surface">
      <CardHeader className="border-b border-border bg-background/90">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <CardTitle>
              {isAnimatedMode
                ? 'Memory Transfer Stage'
                : 'Final Cache Snapshot'}
            </CardTitle>
            <CardDescription className="mt-1">
              {activeStepIndex < 0
                ? `Step 0 of ${lruResult.steps.length} (empty cache)`
                : `Step ${activeStepIndex + 1} of ${lruResult.steps.length}`}
            </CardDescription>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="outline" className="font-mono text-[11px]">
              {isLoadThrough ? 'Load-through' : 'Non-load-through'}
            </Badge>
            <Badge variant="secondary" className="text-[11px] text-foreground">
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

      <CardContent className="space-y-4 pt-5 pb-6">
        {(viewFilter === 'both' || viewFilter === 'lru') && (
          <TransferPipeline
            policy="LRU"
            step={lruStep}
            prevStep={lruPrev}
            firstBlock={firstBlock}
            subStepIndex={subStepIndex}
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
            subStepIndex={subStepIndex}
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
