import { useCallback, useEffect, useMemo, useState } from 'react';
import { MotionConfig } from 'motion/react';
import { AppSidebar } from '@/components/AppSidebar';
import { SiteHeader } from '@/components/SiteHeader';
import { SequencePlaybackBar } from '@/components/SequencePlaybackBar';
import { MemoryTransferStage } from '@/components/MemoryTransferStage';
import { ComparisonMetrics } from '@/components/ComparisonMetrics';
import { TraceLogPanel } from '@/components/TraceLogPanel';
import { Card, CardContent } from '@/components/ui/card';
import {
  buildMicroSteps,
  getMicroStepDelayMs,
  getVisibleMicroStepCount,
} from '@/engine/animationSteps';
import { calculateStats, simulateFullyAssociative } from '@/engine/simulator';
import {
  generateMidRepeatSequence,
  generateRandomSequence,
  generateSequentialSequence,
} from '@/engine/testCases';
import {
  parseAndValidateSequence,
  validateBlockSize,
  validateCacheBlocks,
  validateTimingValue,
} from '@/engine/validators';
import type {
  ExecutionMode,
  ReadPolicy,
  SimulationConfig,
  TestCaseId,
  ViewFilter,
} from '@/engine/types';

const DEFAULT_BLOCK_SIZE = 16;
const DEFAULT_CACHE_BLOCKS = 4;
const DEFAULT_CACHE_TIME = 1;
const DEFAULT_MEMORY_TIME = 10;

type PlayMode = 'paused' | 'single-access' | 'continuous';

export default function App() {
  const [sidebarOpen, setSidebarOpen] = useState(true);

  const [blockSizeInput, setBlockSizeInput] = useState(String(DEFAULT_BLOCK_SIZE));
  const [cacheBlocksInput, setCacheBlocksInput] = useState(String(DEFAULT_CACHE_BLOCKS));
  const [cacheTimeInput, setCacheTimeInput] = useState(String(DEFAULT_CACHE_TIME));
  const [memoryTimeInput, setMemoryTimeInput] = useState(String(DEFAULT_MEMORY_TIME));
  const [readPolicy, setReadPolicy] = useState<ReadPolicy>('non-load-through');
  const [executionMode, setExecutionMode] = useState<ExecutionMode>('animated');
  const [showLookupAnimation, setShowLookupAnimation] = useState(true);
  const [viewFilter, setViewFilter] = useState<ViewFilter>('both');

  const [activeTestCase, setActiveTestCase] = useState<TestCaseId>('sequential');
  const [sequenceText, setSequenceText] = useState(() =>
    generateSequentialSequence(DEFAULT_CACHE_BLOCKS).join(', ')
  );

  const [currentStepIndex, setCurrentStepIndex] = useState(-1);
  const [subStepIndex, setSubStepIndex] = useState(0);
  const [playMode, setPlayMode] = useState<PlayMode>('paused');
  const [speedMultiplier, setSpeedMultiplier] = useState(1);
  const isPlaying = playMode !== 'paused';

  const parsedBlockSize = Number(blockSizeInput);
  const parsedCacheBlocks = Number(cacheBlocksInput);
  const parsedCacheTime = Number(cacheTimeInput);
  const parsedMemoryTime = Number(memoryTimeInput);

  const blockSizeValidation = validateBlockSize(parsedBlockSize);
  const cacheBlocksValidation = validateCacheBlocks(parsedCacheBlocks);
  const cacheTimeValidation = validateTimingValue(parsedCacheTime, 'Cache access time (t_c)');
  const memoryTimeValidation = validateTimingValue(parsedMemoryTime, 'Memory access time (t_m)');
  const timingError = cacheTimeValidation.error ?? memoryTimeValidation.error;

  const sequenceValidation = useMemo(
    () => parseAndValidateSequence(sequenceText),
    [sequenceText]
  );

  const [effectiveConfig, setEffectiveConfig] = useState<SimulationConfig>({
    blockSize: DEFAULT_BLOCK_SIZE,
    cacheBlocks: DEFAULT_CACHE_BLOCKS,
    readPolicy: 'non-load-through',
    cacheTime: DEFAULT_CACHE_TIME,
    memoryTime: DEFAULT_MEMORY_TIME,
  });

  useEffect(() => {
    if (
      blockSizeValidation.valid &&
      cacheBlocksValidation.valid &&
      cacheTimeValidation.valid &&
      memoryTimeValidation.valid
    ) {
      setEffectiveConfig({
        blockSize: parsedBlockSize,
        cacheBlocks: parsedCacheBlocks,
        readPolicy,
        cacheTime: parsedCacheTime,
        memoryTime: parsedMemoryTime,
      });
    }
  }, [
    blockSizeValidation.valid,
    cacheBlocksValidation.valid,
    cacheTimeValidation.valid,
    memoryTimeValidation.valid,
    parsedBlockSize,
    parsedCacheBlocks,
    readPolicy,
    parsedCacheTime,
    parsedMemoryTime,
  ]);

  const handleCacheBlocksChange = (val: string) => {
    setCacheBlocksInput(val);
    const num = Number(val);
    if (validateCacheBlocks(num).valid) {
      if (activeTestCase === 'sequential') {
        setSequenceText(generateSequentialSequence(num).join(', '));
        setCurrentStepIndex(-1);
        setSubStepIndex(0);
        setPlayMode('paused');
      } else if (activeTestCase === 'mid-repeat') {
        setSequenceText(generateMidRepeatSequence(num).join(', '));
        setCurrentStepIndex(-1);
        setSubStepIndex(0);
        setPlayMode('paused');
      }
    }
  };

  const handleSelectPreset = (preset: 'sequential' | 'mid-repeat' | 'random') => {
    setActiveTestCase(preset);
    setPlayMode('paused');
    setCurrentStepIndex(-1);
    setSubStepIndex(0);

    const n = cacheBlocksValidation.valid ? parsedCacheBlocks : effectiveConfig.cacheBlocks;
    if (preset === 'sequential') {
      setSequenceText(generateSequentialSequence(n).join(', '));
    } else if (preset === 'mid-repeat') {
      setSequenceText(generateMidRepeatSequence(n).join(', '));
    } else {
      setSequenceText(generateRandomSequence(64).join(', '));
    }
  };

  const handleSequenceTextChange = (text: string) => {
    setActiveTestCase('custom');
    setSequenceText(text);
    setPlayMode('paused');
    setCurrentStepIndex(-1);
    setSubStepIndex(0);
  };

  const { lruResult, mruResult } = useMemo(() => {
    if (!sequenceValidation.valid || sequenceValidation.sequence.length === 0) {
      return { lruResult: null, mruResult: null };
    }
    return {
      lruResult: simulateFullyAssociative(
        sequenceValidation.sequence,
        effectiveConfig,
        'LRU'
      ),
      mruResult: simulateFullyAssociative(
        sequenceValidation.sequence,
        effectiveConfig,
        'MRU'
      ),
    };
  }, [sequenceValidation, effectiveConfig]);

  const totalSteps = lruResult?.steps.length ?? 0;
  const safeStepIndex =
    totalSteps > 0 ? Math.max(-1, Math.min(currentStepIndex, totalSteps - 1)) : -1;

  const currentLruMicroSteps = useMemo(
    () =>
      safeStepIndex >= 0 && lruResult?.steps[safeStepIndex]
        ? buildMicroSteps(
            lruResult.steps[safeStepIndex],
            effectiveConfig,
            showLookupAnimation
          )
        : [],
    [safeStepIndex, lruResult, effectiveConfig, showLookupAnimation]
  );

  const currentMruMicroSteps = useMemo(
    () =>
      safeStepIndex >= 0 && mruResult?.steps[safeStepIndex]
        ? buildMicroSteps(
            mruResult.steps[safeStepIndex],
            effectiveConfig,
            showLookupAnimation
          )
        : [],
    [safeStepIndex, mruResult, effectiveConfig, showLookupAnimation]
  );

  const maxSubSteps = Math.max(
    viewFilter !== 'mru' ? currentLruMicroSteps.length : 0,
    viewFilter !== 'lru' ? currentMruMicroSteps.length : 0
  );
  const safeSubStepIndex =
    maxSubSteps > 0 ? Math.max(0, Math.min(subStepIndex, maxSubSteps - 1)) : 0;

  const currentMicroStepLabel =
    safeStepIndex >= 0
      ? (viewFilter === 'mru'
          ? currentMruMicroSteps[safeSubStepIndex]
          : currentLruMicroSteps[safeSubStepIndex] ??
            currentMruMicroSteps[safeSubStepIndex]
        )?.label ?? null
      : null;

  // Unified micro-step timer: drives both continuous Play and single-access double-arrow auto-runs
  // with instant 0ms Pause and instant 0ms Play/Resume.
  useEffect(() => {
    if (playMode === 'paused' || executionMode !== 'animated' || totalSteps === 0) {
      return;
    }

    if (safeStepIndex < 0) {
      setCurrentStepIndex(0);
      setSubStepIndex(0);
      return;
    }

    if (safeSubStepIndex >= maxSubSteps - 1) {
      if (playMode === 'single-access' || safeStepIndex >= totalSteps - 1) {
        setPlayMode('paused');
        return;
      }
    }

    const delayMs = getMicroStepDelayMs(
      currentLruMicroSteps,
      currentMruMicroSteps,
      safeSubStepIndex,
      viewFilter,
      speedMultiplier
    );

    const timer = window.setTimeout(() => {
      if (safeSubStepIndex < maxSubSteps - 1) {
        setSubStepIndex(safeSubStepIndex + 1);
      } else if (playMode === 'continuous' && safeStepIndex < totalSteps - 1) {
        setCurrentStepIndex(safeStepIndex + 1);
        setSubStepIndex(0);
      }
    }, delayMs);

    return () => window.clearTimeout(timer);
  }, [
    playMode,
    executionMode,
    safeStepIndex,
    safeSubStepIndex,
    maxSubSteps,
    totalSteps,
    speedMultiplier,
    currentLruMicroSteps,
    currentMruMicroSteps,
    viewFilter,
  ]);

  const handlePlayPause = useCallback(() => {
    if (totalSteps === 0) return;
    if (playMode !== 'paused') {
      setPlayMode('paused');
      return;
    }

    if (
      safeStepIndex < 0 ||
      (safeStepIndex >= totalSteps - 1 && safeSubStepIndex >= maxSubSteps - 1)
    ) {
      setCurrentStepIndex(0);
      setSubStepIndex(0);
      setPlayMode('continuous');
    } else if (safeSubStepIndex < maxSubSteps - 1) {
      setSubStepIndex(safeSubStepIndex + 1);
      setPlayMode('continuous');
    } else if (safeStepIndex < totalSteps - 1) {
      setCurrentStepIndex(safeStepIndex + 1);
      setSubStepIndex(0);
      setPlayMode('continuous');
    }
  }, [playMode, safeStepIndex, safeSubStepIndex, maxSubSteps, totalSteps]);

  const handleMicroStepForward = useCallback(() => {
    setPlayMode('paused');
    if (totalSteps === 0) return;

    if (safeStepIndex < 0) {
      setCurrentStepIndex(0);
      setSubStepIndex(0);
    } else if (safeSubStepIndex < maxSubSteps - 1) {
      setSubStepIndex(safeSubStepIndex + 1);
    } else if (safeStepIndex < totalSteps - 1) {
      setCurrentStepIndex(safeStepIndex + 1);
      setSubStepIndex(0);
    }
  }, [totalSteps, safeStepIndex, safeSubStepIndex, maxSubSteps]);

  const handleMicroStepBack = useCallback(() => {
    setPlayMode('paused');
    if (safeStepIndex < 0) return;

    if (safeSubStepIndex > 0) {
      setSubStepIndex(safeSubStepIndex - 1);
    } else if (safeStepIndex > 0) {
      const prevIdx = safeStepIndex - 1;
      const prevCount = getVisibleMicroStepCount(
        lruResult?.steps[prevIdx] ?? null,
        mruResult?.steps[prevIdx] ?? null,
        viewFilter,
        effectiveConfig,
        showLookupAnimation
      );
      setCurrentStepIndex(prevIdx);
      setSubStepIndex(Math.max(0, prevCount - 1));
    } else {
      setCurrentStepIndex(-1);
      setSubStepIndex(0);
    }
  }, [
    safeStepIndex,
    safeSubStepIndex,
    lruResult,
    mruResult,
    viewFilter,
    effectiveConfig,
    showLookupAnimation,
  ]);

  const handleAccessStepForward = useCallback(() => {
    if (totalSteps === 0 || safeStepIndex >= totalSteps - 1) return;
    setCurrentStepIndex(safeStepIndex + 1);
    setSubStepIndex(0);
    setPlayMode('single-access');
  }, [totalSteps, safeStepIndex]);

  const handleAccessStepBack = useCallback(() => {
    if (safeStepIndex <= 0) {
      setCurrentStepIndex(-1);
      setSubStepIndex(0);
      setPlayMode('paused');
      return;
    }
    setCurrentStepIndex(safeStepIndex - 1);
    setSubStepIndex(0);
    setPlayMode('single-access');
  }, [safeStepIndex]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT')
      ) {
        return;
      }
      if (executionMode !== 'animated' || totalSteps === 0) return;

      if (event.code === 'Space') {
        event.preventDefault();
        handlePlayPause();
      } else if (event.key === 'ArrowRight') {
        event.preventDefault();
        if (event.shiftKey) {
          handleAccessStepForward();
        } else {
          handleMicroStepForward();
        }
      } else if (event.key === 'ArrowLeft') {
        event.preventDefault();
        if (event.shiftKey) {
          handleAccessStepBack();
        } else {
          handleMicroStepBack();
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    executionMode,
    totalSteps,
    handlePlayPause,
    handleMicroStepForward,
    handleMicroStepBack,
    handleAccessStepForward,
    handleAccessStepBack,
  ]);

  const handleExecutionModeChange = (mode: ExecutionMode) => {
    setExecutionMode(mode);
    if (mode === 'final') setPlayMode('paused');
  };

  const handleJumpToStep = (index: number) => {
    setExecutionMode('animated');
    setCurrentStepIndex(index);
    setSubStepIndex(0);
    setPlayMode('single-access');
  };

  const displayIndex =
    executionMode === 'final' ? Math.max(-1, totalSteps - 1) : safeStepIndex;

  const activeLruStep = displayIndex >= 0 ? lruResult?.steps[displayIndex] ?? null : null;
  const activeMruStep = displayIndex >= 0 ? mruResult?.steps[displayIndex] ?? null : null;

  const emptyStats = useMemo(
    () =>
      calculateStats(
        0,
        0,
        effectiveConfig.blockSize,
        effectiveConfig.cacheTime,
        effectiveConfig.memoryTime,
        effectiveConfig.readPolicy
      ),
    [effectiveConfig]
  );

  const displayedLruStats =
    executionMode === 'final'
      ? lruResult?.finalStats ?? null
      : displayIndex < 0
        ? emptyStats
        : activeLruStep?.cumulativeStats ?? lruResult?.finalStats ?? null;

  const displayedMruStats =
    executionMode === 'final'
      ? mruResult?.finalStats ?? null
      : displayIndex < 0
        ? emptyStats
        : activeMruStep?.cumulativeStats ?? mruResult?.finalStats ?? null;

  return (
    <MotionConfig reducedMotion="user">
      <div className="flex min-h-screen w-full bg-background text-foreground">
        <AppSidebar
          open={sidebarOpen}
          onCloseMobile={() => setSidebarOpen(false)}
          activeTestCase={activeTestCase}
          blockSizeInput={blockSizeInput}
          cacheBlocksInput={cacheBlocksInput}
          cacheTimeInput={cacheTimeInput}
          memoryTimeInput={memoryTimeInput}
          readPolicy={readPolicy}
          executionMode={executionMode}
          showLookupAnimation={showLookupAnimation}
          blockSizeError={blockSizeValidation.error}
          cacheBlocksError={cacheBlocksValidation.error}
          timingError={timingError}
          effectiveBlockSize={effectiveConfig.blockSize}
          effectiveCacheBlocks={effectiveConfig.cacheBlocks}
          effectiveCacheTime={effectiveConfig.cacheTime}
          effectiveMemoryTime={effectiveConfig.memoryTime}
          onBlockSizeChange={setBlockSizeInput}
          onCacheBlocksChange={handleCacheBlocksChange}
          onCacheTimeChange={setCacheTimeInput}
          onMemoryTimeChange={setMemoryTimeInput}
          onReadPolicyChange={setReadPolicy}
          onExecutionModeChange={handleExecutionModeChange}
          onShowLookupAnimationChange={setShowLookupAnimation}
          onSelectPreset={handleSelectPreset}
        />

        <div className="flex min-w-0 flex-1 flex-col">
          <SiteHeader
            viewFilter={viewFilter}
            onViewFilterChange={setViewFilter}
            onToggleSidebar={() => setSidebarOpen((prev) => !prev)}
          />

          <main className="flex w-full flex-1 flex-col divide-y divide-border">
            {/* 1. Playback & Sequence Control Strip */}
            <SequencePlaybackBar
              sequenceText={sequenceText}
              sequenceError={sequenceValidation.error}
              sequence={sequenceValidation.sequence}
              isAnimatedMode={executionMode === 'animated'}
              totalSteps={totalSteps}
              currentStepIndex={safeStepIndex}
              subStepIndex={safeSubStepIndex}
              maxSubSteps={maxSubSteps}
              microStepLabel={currentMicroStepLabel}
              isPlaying={isPlaying}
              speedMultiplier={speedMultiplier}
              lruStep={activeLruStep}
              lruResult={lruResult}
              mruResult={mruResult}
              onSequenceTextChange={handleSequenceTextChange}
              onPlayPause={handlePlayPause}
              onMicroStepBack={handleMicroStepBack}
              onMicroStepForward={handleMicroStepForward}
              onAccessStepBack={handleAccessStepBack}
              onAccessStepForward={handleAccessStepForward}
              onReset={() => {
                setPlayMode('paused');
                setCurrentStepIndex(-1);
                setSubStepIndex(0);
              }}
              onJumpToEnd={() => {
                const lastIdx = Math.max(0, totalSteps - 1);
                const lastCount = getVisibleMicroStepCount(
                  lruResult?.steps[lastIdx] ?? null,
                  mruResult?.steps[lastIdx] ?? null,
                  viewFilter,
                  effectiveConfig,
                  showLookupAnimation
                );
                setPlayMode('paused');
                setCurrentStepIndex(lastIdx);
                setSubStepIndex(Math.max(0, lastCount - 1));
              }}
              onScrub={(idx) => {
                setPlayMode('paused');
                if (idx < 0) {
                  setCurrentStepIndex(-1);
                  setSubStepIndex(0);
                } else {
                  const count = getVisibleMicroStepCount(
                    lruResult?.steps[idx] ?? null,
                    mruResult?.steps[idx] ?? null,
                    viewFilter,
                    effectiveConfig,
                    showLookupAnimation
                  );
                  setCurrentStepIndex(idx);
                  setSubStepIndex(Math.max(0, count - 1));
                }
              }}
              onSpeedChange={setSpeedMultiplier}
              onJumpToStep={handleJumpToStep}
            />

            {lruResult && mruResult && displayedLruStats && displayedMruStats ? (
              <>
                {/* 2. Hero Visual Memory Transfer Stage & Live Cache State */}
                <MemoryTransferStage
                  lruResult={lruResult}
                  mruResult={mruResult}
                  activeStepIndex={displayIndex}
                  subStepIndex={safeSubStepIndex}
                  viewFilter={viewFilter}
                  config={effectiveConfig}
                  isAnimatedMode={executionMode === 'animated'}
                  showLookupAnimation={showLookupAnimation}
                  speedMultiplier={speedMultiplier}
                />

                {/* 3. Split Analytical Bench: 7-Metric Stats | Live Trace Log */}
                <div className="grid grid-cols-1 divide-y divide-border xl:grid-cols-12 xl:divide-x xl:divide-y-0">
                  <div className="xl:col-span-5">
                    <ComparisonMetrics
                      lruStats={displayedLruStats}
                      mruStats={displayedMruStats}
                      config={effectiveConfig}
                      viewFilter={viewFilter}
                      isLivePartial={executionMode === 'animated' && displayIndex < totalSteps - 1}
                      activeStepNumber={displayIndex + 1}
                      totalSteps={totalSteps}
                    />
                  </div>
                  <div className="xl:col-span-7">
                    <TraceLogPanel
                      lruResult={lruResult}
                      mruResult={mruResult}
                      viewFilter={viewFilter}
                      isAnimatedMode={executionMode === 'animated'}
                      activeStepIndex={displayIndex}
                      onSelectStep={handleJumpToStep}
                    />
                  </div>
                </div>
              </>
            ) : (
              <Card>
                <CardContent className="py-12 text-center text-sm text-muted-foreground">
                  Fix the sequence input above or choose a test sequence from the sidebar to run the simulation.
                </CardContent>
              </Card>
            )}
          </main>
        </div>
      </div>
    </MotionConfig>
  );
}
