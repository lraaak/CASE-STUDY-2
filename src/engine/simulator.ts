import type {
  CacheFrame,
  ReadPolicy,
  ReplacementPolicy,
  SimulationConfig,
  SimulationResult,
  SimulationStats,
  TraceStep,
} from './types';

interface InternalFrame {
  valid: boolean;
  blockAddress: number | null;
  lastUsedStep: number | null;
}

/**
 * Calculates cache performance metrics following the CSARCH2 lecture model:
 * - Hit Time = t_c
 * - Miss Penalty (Non-load-through) = t_c + (B * t_m) + t_c = 2*t_c + (B * t_m)
 * - Miss Penalty (Load-through)     = t_c + t_m
 * - AMAT                            = (h * t_c) + ((1 - h) * MP)
 * - Total Memory Access Time:
 *     Non-load-through: (N_hit * B * t_c) + (N_miss * B * (t_m + t_c)) + (N_miss * t_c)
 *     Load-through    : (N_hit * B * t_c) + (N_miss * (t_c + t_m + (B - 1) * t_c))
 */
export function calculateStats(
  hitCount: number,
  missCount: number,
  blockSize: number,
  cacheTime: number,
  memoryTime: number,
  readPolicy: ReadPolicy
): SimulationStats {
  const totalAccesses = hitCount + missCount;
  const hitTime = cacheTime;
  const missPenalty =
    readPolicy === 'load-through'
      ? cacheTime + memoryTime
      : 2 * cacheTime + blockSize * memoryTime;

  const hitFraction = totalAccesses > 0 ? hitCount / totalAccesses : 0;
  const missFraction = totalAccesses > 0 ? missCount / totalAccesses : 0;
  const hitRate = hitFraction * 100;
  const missRate = missFraction * 100;

  const amat =
    totalAccesses > 0 ? hitFraction * hitTime + missFraction * missPenalty : 0;

  const totalAccessTime =
    readPolicy === 'load-through'
      ? hitCount * blockSize * cacheTime +
        missCount * (cacheTime + memoryTime + (blockSize - 1) * cacheTime)
      : hitCount * blockSize * cacheTime +
        missCount * blockSize * (memoryTime + cacheTime) +
        missCount * cacheTime;

  return {
    totalAccesses,
    hitCount,
    missCount,
    hitRate,
    missRate,
    hitTime,
    missPenalty,
    amat,
    totalAccessTime,
  };
}

/**
 * Builds an immutable snapshot of all cache frames with recency ranks
 * and next-victim marker for visual inspection.
 */
function buildFrameSnapshot(
  internalFrames: InternalFrame[],
  blockSize: number,
  policy: ReplacementPolicy
): CacheFrame[] {
  const validFrames = internalFrames
    .map((frame, index) => ({ index, lastUsedStep: frame.lastUsedStep }))
    .filter((entry): entry is { index: number; lastUsedStep: number } => entry.lastUsedStep !== null);

  // Sort descending by lastUsedStep: rank 1 = Most Recently Used, rank k = Least Recently Used
  const sortedByRecency = [...validFrames].sort((a, b) => b.lastUsedStep - a.lastUsedStep);
  const rankMap = new Map<number, number>();
  sortedByRecency.forEach((entry, idx) => {
    rankMap.set(entry.index, idx + 1);
  });

  const isFull = validFrames.length === internalFrames.length;
  let nextVictimIndex: number | null = null;
  if (isFull && sortedByRecency.length > 0) {
    nextVictimIndex =
      policy === 'MRU'
        ? sortedByRecency[0].index
        : sortedByRecency[sortedByRecency.length - 1].index;
  }

  return internalFrames.map((frame, frameIndex) => {
    const wordStart = frame.blockAddress !== null ? frame.blockAddress * blockSize : null;
    const wordEnd = wordStart !== null ? wordStart + blockSize - 1 : null;
    return {
      frameIndex,
      valid: frame.valid,
      blockAddress: frame.blockAddress,
      wordStart,
      wordEnd,
      lastUsedStep: frame.lastUsedStep,
      recencyRank: rankMap.get(frameIndex) ?? null,
      isNextVictim: nextVictimIndex === frameIndex,
    };
  });
}

/**
 * Formats a concise cache snapshot string for the text trace log.
 * Example: [F0:4, F1:1, F2:2, F3:-]
 */
function formatCacheStateInline(frames: CacheFrame[]): string {
  const slots = frames.map((f) => `F${f.frameIndex}:${f.valid && f.blockAddress !== null ? f.blockAddress : '-'}`);
  return `[${slots.join(', ')}]`;
}

/**
 * Pure, deterministic Fully Associative cache simulator supporting LRU and MRU.
 *
 * Tie-breaking rule:
 * - Initially empty cache frames (Valid = 0) are always allocated in ascending
 *   frame index order (Frame 0, Frame 1, ..., Frame n - 1) before any eviction occurs.
 * - Once full, every frame has a strictly unique `lastUsedStep` timestamp,
 *   guaranteeing a deterministic victim for both LRU (min timestamp) and MRU (max timestamp).
 */
export function simulateFullyAssociative(
  sequence: number[],
  config: SimulationConfig,
  policy: ReplacementPolicy
): SimulationResult {
  const { cacheBlocks, blockSize, cacheTime, memoryTime, readPolicy } = config;

  const internalFrames: InternalFrame[] = Array.from({ length: cacheBlocks }, () => ({
    valid: false,
    blockAddress: null,
    lastUsedStep: null,
  }));

  const steps: TraceStep[] = [];
  let hitCount = 0;
  let missCount = 0;
  const stepPadWidth = Math.max(2, String(sequence.length).length);

  for (let i = 0; i < sequence.length; i++) {
    const stepNumber = i + 1;
    const blockAccessed = sequence[i];

    // Fully Associative tag search across all cache frames
    const hitIndex = internalFrames.findIndex(
      (frame) => frame.valid && frame.blockAddress === blockAccessed
    );

    let outcome: 'HIT' | 'MISS';
    let targetFrameIndex: number;
    let evictedBlock: number | null = null;
    let filledEmptyFrame = false;

    if (hitIndex !== -1) {
      outcome = 'HIT';
      hitCount++;
      targetFrameIndex = hitIndex;
      internalFrames[hitIndex].lastUsedStep = stepNumber;
    } else {
      outcome = 'MISS';
      missCount++;

      // First check for lowest-index empty frame (Valid == 0)
      const emptyIndex = internalFrames.findIndex((frame) => !frame.valid);

      if (emptyIndex !== -1) {
        filledEmptyFrame = true;
        targetFrameIndex = emptyIndex;
        internalFrames[emptyIndex] = {
          valid: true,
          blockAddress: blockAccessed,
          lastUsedStep: stepNumber,
        };
      } else {
        // Cache is full — select eviction victim by policy
        let victimIndex = 0;
        for (let j = 1; j < internalFrames.length; j++) {
          const candidateStep = internalFrames[j].lastUsedStep ?? 0;
          const currentVictimStep = internalFrames[victimIndex].lastUsedStep ?? 0;

          if (policy === 'LRU' && candidateStep < currentVictimStep) {
            victimIndex = j;
          } else if (policy === 'MRU' && candidateStep > currentVictimStep) {
            victimIndex = j;
          }
        }

        evictedBlock = internalFrames[victimIndex].blockAddress;
        targetFrameIndex = victimIndex;
        internalFrames[victimIndex] = {
          valid: true,
          blockAddress: blockAccessed,
          lastUsedStep: stepNumber,
        };
      }
    }

    const framesSnapshot = buildFrameSnapshot(internalFrames, blockSize, policy);
    const cumulativeStats = calculateStats(
      hitCount,
      missCount,
      blockSize,
      cacheTime,
      memoryTime,
      readPolicy
    );

    const stepLabel = `Step ${String(stepNumber).padStart(stepPadWidth, '0')}`;
    const blockLabel = `Block ${String(blockAccessed).padStart(4, ' ')}`;
    const outcomeLabel = outcome === 'HIT' ? 'HIT ' : 'MISS';
    const actionDetail =
      outcome === 'HIT'
        ? `Hit in F${targetFrameIndex}          `
        : filledEmptyFrame
          ? `Loaded into F${targetFrameIndex}     `
          : `Evicted ${String(evictedBlock).padStart(4, ' ')} (F${targetFrameIndex})`;

    const logLine = `${stepLabel} | ${blockLabel} | ${outcomeLabel} | ${actionDetail} | Cache: ${formatCacheStateInline(framesSnapshot)}`;

    steps.push({
      stepNumber,
      blockAccessed,
      outcome,
      targetFrameIndex,
      evictedBlock,
      filledEmptyFrame,
      frames: framesSnapshot,
      cumulativeStats,
      logLine,
    });
  }

  const finalStats = calculateStats(
    hitCount,
    missCount,
    blockSize,
    cacheTime,
    memoryTime,
    readPolicy
  );

  const finalFrames =
    steps.length > 0
      ? steps[steps.length - 1].frames
      : buildFrameSnapshot(internalFrames, blockSize, policy);

  return {
    policy,
    config,
    sequence: [...sequence],
    steps,
    finalStats,
    finalFrames,
  };
}

/**
 * Creates a complete, human-readable text report suitable for copying or .txt download.
 */
export function formatTraceReport(result: SimulationResult): string {
  const { policy, config, finalStats, steps } = result;
  const readPolicyLabel =
    config.readPolicy === 'load-through' ? 'Load-through' : 'Non-load-through';

  const header = [
    `========================================================================`,
    `CSARCH2 Machine 6 — Cache Memory Trace Log (Fully Associative + ${policy})`,
    `========================================================================`,
    `Configuration:`,
    `  Mapping Architecture : Fully Associative (FA)`,
    `  Replacement Policy   : ${policy}`,
    `  Block Size (B)       : ${config.blockSize} words`,
    `  Cache Blocks (n)     : ${config.cacheBlocks} frames`,
    `  Main Memory Size     : 1024 blocks (${(1024 * config.blockSize).toLocaleString()} words, addresses 0..1023)`,
    `  Read Policy          : ${readPolicyLabel}`,
    `  Access Timing        : t_c = ${config.cacheTime} ns, t_m = ${config.memoryTime} ns`,
    `  Miss Penalty         : ${finalStats.missPenalty} ns`,
    ``,
    `Summary Statistics:`,
    `  Total Memory Accesses     : ${finalStats.totalAccesses}`,
    `  Cache Hit Count           : ${finalStats.hitCount}`,
    `  Cache Miss Count          : ${finalStats.missCount}`,
    `  Cache Hit Rate            : ${finalStats.hitRate.toFixed(2)}%`,
    `  Cache Miss Rate           : ${finalStats.missRate.toFixed(2)}%`,
    `  Average Memory Access Time: ${finalStats.amat.toFixed(2)} ns`,
    `  Total Memory Access Time  : ${finalStats.totalAccessTime.toFixed(2)} ns`,
    ``,
    `Step-by-Step Trace:`,
    `------------------------------------------------------------------------`,
  ];

  return [...header, ...steps.map((s) => s.logLine)].join('\n');
}

