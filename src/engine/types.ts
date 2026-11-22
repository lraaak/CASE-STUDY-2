export type ReplacementPolicy = 'LRU' | 'MRU';

export type ReadPolicy = 'non-load-through' | 'load-through';

export type TestCaseId = 'sequential' | 'mid-repeat' | 'random' | 'custom';

export type ExecutionMode = 'animated' | 'final';

export type ViewFilter = 'both' | 'lru' | 'mru';

export interface SimulationConfig {
  /** Number of words per cache/memory block (power of 2, >= 2). */
  blockSize: number;
  /** Number of cache frames/lines n (power of 2, >= 4). */
  cacheBlocks: number;
  /** Read policy determining miss penalty behavior. */
  readPolicy: ReadPolicy;
  /** Cache access time t_c in nanoseconds (default 1 ns). */
  cacheTime: number;
  /** Main memory access time t_m in nanoseconds (default 10 ns). */
  memoryTime: number;
}

export interface CacheFrame {
  /** Physical cache frame index (0 to n - 1). */
  frameIndex: number;
  /** Valid bit: true (1) if frame holds a main memory block, false (0) if empty. */
  valid: boolean;
  /** Stored main memory block address / FA tag (0 to 1023), or null if empty. */
  blockAddress: number | null;
  /** First global word address inside this block (blockAddress * blockSize). */
  wordStart: number | null;
  /** Last global word address inside this block (blockAddress * blockSize + blockSize - 1). */
  wordEnd: number | null;
  /** 1-indexed step timestamp when this frame was most recently accessed. */
  lastUsedStep: number | null;
  /** Recency rank among valid frames: 1 = Most Recently Used, validCount = Least Recently Used. */
  recencyRank: number | null;
  /** True when cache is full and this frame will be evicted on the next miss under this policy. */
  isNextVictim: boolean;
}

export interface SimulationStats {
  totalAccesses: number;
  hitCount: number;
  missCount: number;
  /** Percentage in [0, 100]. */
  hitRate: number;
  /** Percentage in [0, 100]. */
  missRate: number;
  /** Hit access time (t_c) in ns. */
  hitTime: number;
  /** Miss penalty in ns based on read policy. */
  missPenalty: number;
  /** Average Memory Access Time (AMAT) in ns. */
  amat: number;
  /** Total Memory Access Time in ns. */
  totalAccessTime: number;
}

export interface TraceStep {
  /** 1-indexed step number. */
  stepNumber: number;
  /** Main memory block address accessed at this step. */
  blockAccessed: number;
  /** Cache lookup result. */
  outcome: 'HIT' | 'MISS';
  /** Cache frame index that satisfied the hit or received the fetched block. */
  targetFrameIndex: number;
  /** Block address evicted on a full-cache miss, or null if hit / empty frame fill. */
  evictedBlock: number | null;
  /** True if a miss filled an initially empty (Valid = 0) frame without eviction. */
  filledEmptyFrame: boolean;
  /** Snapshot of all n cache frames immediately after this step completes. */
  frames: CacheFrame[];
  /** Cumulative performance statistics up to and including this step. */
  cumulativeStats: SimulationStats;
  /** Formatted single-line text log entry for this step. */
  logLine: string;
}

export interface SimulationResult {
  policy: ReplacementPolicy;
  config: SimulationConfig;
  sequence: number[];
  steps: TraceStep[];
  finalStats: SimulationStats;
  finalFrames: CacheFrame[];
}

