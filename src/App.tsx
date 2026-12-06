import { useCallback, useEffect, useMemo, useState } from 'react';
import { AppSidebar } from '@/components/AppSidebar';
import { SiteHeader } from '@/components/SiteHeader';
import { SequencePlaybackBar } from '@/components/SequencePlaybackBar';
import {
  MemoryTransferStage,
  estimateStepDurationMs,
} from '@/components/MemoryTransferStage';
import { ComparisonMetrics } from '@/components/ComparisonMetrics';
import { TraceLogPanel } from '@/components/TraceLogPanel';
import { Card, CardContent } from '@/components/ui/card';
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
  const [isPlaying, setIsPlaying] = useState(false);
  const [speedMultiplier, setSpeedMultiplier] = useState(1);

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
        setIsPlaying(false);
      } else if (activeTestCase === 'mid-repeat') {
        setSequenceText(generateMidRepeatSequence(num).join(', '));
        setCurrentStepIndex(-1);
        setIsPlaying(false);
      }
    }
  };

  const handleSelectPreset = (preset: 'sequential' | 'mid-repeat' | 'random') => {
    setActiveTestCase(preset);
    setIsPlaying(false);
    setCurrentStepIndex(-1);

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
    setIsPlaying(false);
    setCurrentStepIndex(-1);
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

  // Step-aware unhurried timer so every miss transfer, eviction, and 2-step bus animation is clearly visible
  useEffect(() => {
    if (!isPlaying || executionMode !== 'animated' || totalSteps === 0) return;

    if (safeStepIndex >= totalSteps - 1) {
      setIsPlaying(false);
      return;
    }

    const lruCur = safeStepIndex >= 0 ? lruResult?.steps[safeStepIndex] : null;
    const mruCur = safeStepIndex >= 0 ? mruResult?.steps[safeStepIndex] : null;

    const visibleDurations: number[] = [];
    if (viewFilter !== 'mru' && lruCur) {
      visibleDurations.push(
        estimateStepDurationMs(lruCur, effectiveConfig, showLookupAnimation)
      );
    }
    if (viewFilter !== 'lru' && mruCur) {
      visibleDurations.push(
        estimateStepDurationMs(mruCur, effectiveConfig, showLookupAnimation)
      );
    }

    const baseDurationMs =
      safeStepIndex < 0
        ? 120
        : visibleDurations.length > 0
          ? Math.max(...visibleDurations)
          : 1350;

    const delayMs =
      safeStepIndex < 0
        ? 120
        : Math.max(650, Math.round(baseDurationMs / speedMultiplier));
    const timer = window.setTimeout(() => {
      setCurrentStepIndex((prev) => Math.min(prev + 1, totalSteps - 1));
    }, delayMs);

    return () => window.clearTimeout(timer);
  }, [
    isPlaying,
    executionMode,
    safeStepIndex,
    totalSteps,
    speedMultiplier,
    effectiveConfig,
    showLookupAnimation,
    lruResult,
    mruResult,
    viewFilter,
  ]);

  const handlePlayPause = useCallback(() => {
    if (totalSteps === 0) return;
    if (isPlaying) {
      setIsPlaying(false);
    } else {
      if (safeStepIndex >= totalSteps - 1 || safeStepIndex < 0) {
        setCurrentStepIndex(0);
      }
      setIsPlaying(true);
    }
  }, [isPlaying, safeStepIndex, totalSteps]);

  const handleStepBack = useCallback(() => {
    setIsPlaying(false);
    setCurrentStepIndex((prev) => Math.max(-1, prev - 1));
  }, []);

  const handleStepForward = useCallback(() => {
    setIsPlaying(false);
    setCurrentStepIndex((prev) => Math.min(Math.max(-1, totalSteps - 1), prev + 1));
  }, [totalSteps]);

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
        handleStepForward();
      } else if (event.key === 'ArrowLeft') {
        event.preventDefault();
        handleStepBack();
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [executionMode, totalSteps, handlePlayPause, handleStepForward, handleStepBack]);

  const handleExecutionModeChange = (mode: ExecutionMode) => {
    setExecutionMode(mode);
    if (mode === 'final') setIsPlaying(false);
  };

  const handleJumpToStep = (index: number) => {
    setExecutionMode('animated');
    setIsPlaying(false);
    setCurrentStepIndex(index);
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

        <main className="mx-auto flex w-full max-w-7xl flex-1 flex-col gap-5 p-4 lg:p-6">
          {/* 1. Compact Playback & Sequence Strip */}
          <SequencePlaybackBar
            sequenceText={sequenceText}
            sequenceError={sequenceValidation.error}
            sequence={sequenceValidation.sequence}
            isAnimatedMode={executionMode === 'animated'}
            totalSteps={totalSteps}
            currentStepIndex={safeStepIndex}
            isPlaying={isPlaying}
            speedMultiplier={speedMultiplier}
            lruStep={activeLruStep}
            lruResult={lruResult}
            mruResult={mruResult}
            onSequenceTextChange={handleSequenceTextChange}
            onPlayPause={handlePlayPause}
            onStepBack={handleStepBack}
            onStepForward={handleStepForward}
            onReset={() => {
              setIsPlaying(false);
              setCurrentStepIndex(-1);
            }}
            onJumpToEnd={() => {
              setIsPlaying(false);
              setCurrentStepIndex(Math.max(0, totalSteps - 1));
            }}
            onScrub={(idx) => {
              setIsPlaying(false);
              setCurrentStepIndex(idx);
            }}
            onSpeedChange={setSpeedMultiplier}
            onJumpToStep={handleJumpToStep}
          />

          {lruResult && mruResult && displayedLruStats && displayedMruStats ? (
            <>
              {/* 2. Centerpiece Visual Memory Transfer Stage & Live Cache State */}
              <MemoryTransferStage
                lruResult={lruResult}
                mruResult={mruResult}
                activeStepIndex={displayIndex}
                viewFilter={viewFilter}
                config={effectiveConfig}
                isAnimatedMode={executionMode === 'animated'}
                showLookupAnimation={showLookupAnimation}
                speedMultiplier={speedMultiplier}
              />

              {/* 3. Balanced 2-Column Analytical Deck: 7-Metric Stats + Always-Visible Trace Log */}
              <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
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
              <CardContent className="py-10 text-center text-sm text-muted-foreground">
                Fix the sequence input above or choose a test case preset from the sidebar to run the simulation.
              </CardContent>
            </Card>
          )}
        </main>
      </div>
    </div>
  );
}
