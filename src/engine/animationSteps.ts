import type { SimulationConfig, TraceStep, ViewFilter } from '@/engine/types';

export type TransferPhase = 'lookup' | 'verdict' | 'evict' | 'transfer' | 'deliver';

export interface MicroStep {
  phase: TransferPhase;
  probeStep: number;
  durationMs: number;
  label: string;
}

export const LOOKUP_TIMING = {
  probeArrivalMs: 1050,
  perBatchSmallCacheMs: 780,
  perBatchLargeCacheMs: 510,
  verdictHitMs: 1725,
  verdictMissMs: 2100,
  evictWithVictimMs: 810,
  evictEmptyMs: 570,
  transferMs: 1380,
  deliverHitMs: 1725,
  deliverMissMs: 1575,
  loadThroughTailMs: 675,
  noLookupHitMs: 2025,
} as const;

export function getScanBatchSize(cacheBlocks: number): number {
  return cacheBlocks <= 8 ? 1 : Math.ceil(cacheBlocks / 8);
}

export function buildMicroSteps(
  step: TraceStep,
  config: SimulationConfig,
  showLookupAnimation: boolean
): MicroStep[] {
  const isHit = step.outcome === 'HIT';
  const isLoadThrough = config.readPolicy === 'load-through';
  const hasEviction = !isHit && step.evictedBlock !== null;

  if (!showLookupAnimation) {
    if (isHit) {
      return [
        {
          phase: 'deliver',
          probeStep: -1,
          durationMs: LOOKUP_TIMING.noLookupHitMs,
          label: `Deliver F${step.targetFrameIndex}`,
        },
      ];
    }

    const evictMs = hasEviction
      ? LOOKUP_TIMING.evictWithVictimMs
      : LOOKUP_TIMING.evictEmptyMs;

    const steps: MicroStep[] = [
      {
        phase: 'evict',
        probeStep: -1,
        durationMs: evictMs,
        label: hasEviction
          ? `Evict B${step.evictedBlock}`
          : `Locate B${step.blockAccessed}`,
      },
      {
        phase: 'transfer',
        probeStep: -1,
        durationMs: isLoadThrough ? 2925 - evictMs : LOOKUP_TIMING.transferMs,
        label: isLoadThrough
          ? `Fill F${step.targetFrameIndex} & bypass`
          : `Load B${step.blockAccessed} to F${step.targetFrameIndex}`,
      },
    ];

    if (!isLoadThrough) {
      steps.push({
        phase: 'deliver',
        probeStep: -1,
        durationMs: LOOKUP_TIMING.deliverMissMs,
        label: `Deliver F${step.targetFrameIndex}`,
      });
    }

    return steps;
  }

  const batchSize = getScanBatchSize(config.cacheBlocks);
  const perBatchMs =
    config.cacheBlocks <= 4
      ? LOOKUP_TIMING.perBatchSmallCacheMs
      : LOOKUP_TIMING.perBatchLargeCacheMs;
  const scanBatches = isHit
    ? Math.floor(step.targetFrameIndex / batchSize) + 1
    : Math.ceil(config.cacheBlocks / batchSize);

  const steps: MicroStep[] = [
    {
      phase: 'lookup',
      probeStep: -1,
      durationMs: LOOKUP_TIMING.probeArrivalMs,
      label: `Request B${step.blockAccessed}`,
    },
  ];

  for (let b = 0; b < scanBatches; b++) {
    const start = b * batchSize;
    const end = Math.min(config.cacheBlocks - 1, (b + 1) * batchSize - 1);
    const frameRange = start === end ? `F${start}` : `F${start}–F${end}`;
    steps.push({
      phase: 'lookup',
      probeStep: b,
      durationMs: perBatchMs,
      label: `Check ${frameRange}`,
    });
  }

  if (isHit) {
    steps.push(
      {
        phase: 'verdict',
        probeStep: scanBatches,
        durationMs: LOOKUP_TIMING.verdictHitMs,
        label: `Hit in F${step.targetFrameIndex}`,
      },
      {
        phase: 'deliver',
        probeStep: scanBatches,
        durationMs: LOOKUP_TIMING.deliverHitMs,
        label: `Deliver F${step.targetFrameIndex}`,
      }
    );
    return steps;
  }

  const evictMs = hasEviction
    ? LOOKUP_TIMING.evictWithVictimMs
    : LOOKUP_TIMING.evictEmptyMs;

  steps.push(
    {
      phase: 'verdict',
      probeStep: scanBatches,
      durationMs: LOOKUP_TIMING.verdictMissMs,
      label: 'Cache miss',
    },
    {
      phase: 'evict',
      probeStep: scanBatches,
      durationMs: evictMs,
      label: hasEviction
        ? `Evict B${step.evictedBlock}`
        : `Read RAM B${step.blockAccessed}`,
    },
    {
      phase: 'transfer',
      probeStep: scanBatches,
      durationMs: isLoadThrough
        ? LOOKUP_TIMING.transferMs + LOOKUP_TIMING.loadThroughTailMs
        : LOOKUP_TIMING.transferMs,
      label: isLoadThrough
        ? `Fill F${step.targetFrameIndex} & bypass`
        : `Load B${step.blockAccessed} to F${step.targetFrameIndex}`,
    }
  );

  if (!isLoadThrough) {
    steps.push({
      phase: 'deliver',
      probeStep: scanBatches,
      durationMs: LOOKUP_TIMING.deliverMissMs,
      label: `Deliver F${step.targetFrameIndex}`,
    });
  }

  return steps;
}

export function getVisibleMicroStepCount(
  lruStep: TraceStep | null,
  mruStep: TraceStep | null,
  viewFilter: ViewFilter,
  config: SimulationConfig,
  showLookupAnimation: boolean
): number {
  let maxCount = 0;
  if (viewFilter !== 'mru' && lruStep) {
    maxCount = Math.max(
      maxCount,
      buildMicroSteps(lruStep, config, showLookupAnimation).length
    );
  }
  if (viewFilter !== 'lru' && mruStep) {
    maxCount = Math.max(
      maxCount,
      buildMicroSteps(mruStep, config, showLookupAnimation).length
    );
  }
  return maxCount;
}

export function getMicroStepDelayMs(
  lruSteps: MicroStep[],
  mruSteps: MicroStep[],
  subStepIndex: number,
  viewFilter: ViewFilter,
  speedMultiplier: number
): number {
  const durations: number[] = [];
  if (viewFilter !== 'mru' && subStepIndex < lruSteps.length) {
    durations.push(lruSteps[subStepIndex].durationMs);
  }
  if (viewFilter !== 'lru' && subStepIndex < mruSteps.length) {
    durations.push(mruSteps[subStepIndex].durationMs);
  }
  const base = durations.length > 0 ? Math.max(...durations) : 1000;
  return Math.max(180, Math.round(base / speedMultiplier));
}
