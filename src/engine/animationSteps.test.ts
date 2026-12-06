import { describe, expect, it } from 'vitest';
import {
  buildMicroSteps,
  getMicroStepDelayMs,
  getScanBatchSize,
  getVisibleMicroStepCount,
} from './animationSteps';
import { simulateFullyAssociative } from './simulator';
import type { SimulationConfig } from './types';

const baseConfig: SimulationConfig = {
  blockSize: 16,
  cacheBlocks: 4,
  readPolicy: 'non-load-through',
  cacheTime: 1,
  memoryTime: 10,
};

describe('animationSteps', () => {
  it('computes scan batch sizes for 4, 8, 16, and 32 cache blocks', () => {
    expect(getScanBatchSize(4)).toBe(1);
    expect(getScanBatchSize(8)).toBe(1);
    expect(getScanBatchSize(16)).toBe(2);
    expect(getScanBatchSize(32)).toBe(4);
  });

  it('builds lookup micro-steps on a HIT stopping at the matching frame', () => {
    // Access 0, 1, 2 (misses in F0, F1, F2), then access 2 (hit in F2)
    const sim = simulateFullyAssociative([0, 1, 2, 2], baseConfig, 'LRU');
    const hitStep = sim.steps[3];
    expect(hitStep.outcome).toBe('HIT');
    expect(hitStep.targetFrameIndex).toBe(2);

    const steps = buildMicroSteps(hitStep, baseConfig, true);
    // Request (-1), Check F0 (0), Check F1 (1), Check F2 (2), Verdict, Deliver
    expect(steps.map((s) => `${s.phase}:${s.probeStep}`)).toEqual([
      'lookup:-1',
      'lookup:0',
      'lookup:1',
      'lookup:2',
      'verdict:3',
      'deliver:3',
    ]);
  });

  it('builds lookup micro-steps on a MISS for non-load-through and load-through', () => {
    const simNonLt = simulateFullyAssociative([0, 1, 2, 3, 4], baseConfig, 'LRU');
    const missEvictStep = simNonLt.steps[4];
    expect(missEvictStep.outcome).toBe('MISS');
    expect(missEvictStep.evictedBlock).toBe(0);

    const nonLtSteps = buildMicroSteps(missEvictStep, baseConfig, true);
    expect(nonLtSteps.map((s) => `${s.phase}:${s.probeStep}`)).toEqual([
      'lookup:-1',
      'lookup:0',
      'lookup:1',
      'lookup:2',
      'lookup:3',
      'verdict:4',
      'evict:4',
      'transfer:4',
      'deliver:4',
    ]);

    const ltConfig: SimulationConfig = {
      ...baseConfig,
      readPolicy: 'load-through',
    };
    const simLt = simulateFullyAssociative([0, 1, 2, 3, 4], ltConfig, 'LRU');
    const ltSteps = buildMicroSteps(simLt.steps[4], ltConfig, true);
    expect(ltSteps.map((s) => `${s.phase}:${s.probeStep}`)).toEqual([
      'lookup:-1',
      'lookup:0',
      'lookup:1',
      'lookup:2',
      'lookup:3',
      'verdict:4',
      'evict:4',
      'transfer:4',
    ]);
  });

  it('skips lookup and verdict phases when showLookupAnimation is false', () => {
    const sim = simulateFullyAssociative([0, 0], baseConfig, 'LRU');
    const missSteps = buildMicroSteps(sim.steps[0], baseConfig, false);
    const hitSteps = buildMicroSteps(sim.steps[1], baseConfig, false);

    expect(missSteps.map((s) => s.phase)).toEqual(['evict', 'transfer', 'deliver']);
    expect(hitSteps.map((s) => s.phase)).toEqual(['deliver']);
  });

  it('computes visible micro-step count across view filters when LRU hits and MRU misses', () => {
    // Sequence of 5 distinct blocks then repeat block 3:
    // Cache size 4:
    // After [0,1,2,3]: frames=[0,1,2,3], LRU victim=0 (F0), MRU victim=3 (F3)
    // Step 5 (block 4): LRU evicts 0 -> [4,1,2,3]; MRU evicts 3 -> [0,1,2,4]
    // Step 6 (block 3): LRU HITS in F3 (7 micro-steps); MRU MISSES (9 micro-steps)
    const seq = [0, 1, 2, 3, 4, 3];
    const lruSim = simulateFullyAssociative(seq, baseConfig, 'LRU');
    const mruSim = simulateFullyAssociative(seq, baseConfig, 'MRU');

    const lruStep = lruSim.steps[5];
    const mruStep = mruSim.steps[5];
    expect(lruStep.outcome).toBe('HIT');
    expect(mruStep.outcome).toBe('MISS');

    expect(getVisibleMicroStepCount(lruStep, mruStep, 'lru', baseConfig, true)).toBe(7);
    expect(getVisibleMicroStepCount(lruStep, mruStep, 'mru', baseConfig, true)).toBe(9);
    expect(getVisibleMicroStepCount(lruStep, mruStep, 'both', baseConfig, true)).toBe(9);

    const lruMicro = buildMicroSteps(lruStep, baseConfig, true);
    const mruMicro = buildMicroSteps(mruStep, baseConfig, true);
    expect(getMicroStepDelayMs(lruMicro, mruMicro, 0, 'both', 1)).toBe(1050);
    expect(getMicroStepDelayMs(lruMicro, mruMicro, 0, 'both', 2)).toBe(525);
  });
});
