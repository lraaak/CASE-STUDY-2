import { describe, expect, it } from 'vitest';
import { calculateStats, simulateFullyAssociative } from './simulator';
import {
  generateMidRepeatSequence,
  generateRandomSequence,
  generateSequentialSequence,
} from './testCases';
import {
  isPowerOfTwo,
  parseAndValidateSequence,
  validateBlockSize,
  validateCacheBlocks,
} from './validators';
import type { SimulationConfig } from './types';

describe('Validators', () => {
  it('validates powers of two accurately', () => {
    expect(isPowerOfTwo(2)).toBe(true);
    expect(isPowerOfTwo(4)).toBe(true);
    expect(isPowerOfTwo(16)).toBe(true);
    expect(isPowerOfTwo(1024)).toBe(true);
    expect(isPowerOfTwo(0)).toBe(false);
    expect(isPowerOfTwo(-4)).toBe(false);
    expect(isPowerOfTwo(3)).toBe(false);
    expect(isPowerOfTwo(12)).toBe(false);
    expect(isPowerOfTwo(4.5)).toBe(false);
  });

  it('enforces minimum block size and cache blocks', () => {
    expect(validateBlockSize(2).valid).toBe(true);
    expect(validateBlockSize(1).valid).toBe(false);
    expect(validateBlockSize(6).valid).toBe(false);

    expect(validateCacheBlocks(4).valid).toBe(true);
    expect(validateCacheBlocks(2).valid).toBe(false);
    expect(validateCacheBlocks(10).valid).toBe(false);
  });

  it('parses and range-checks sequences against [0, 1023]', () => {
    expect(parseAndValidateSequence('0, 1, 2, 1023')).toEqual({
      valid: true,
      sequence: [0, 1, 2, 1023],
      error: null,
    });
    expect(parseAndValidateSequence('0, 1024').valid).toBe(false);
    expect(parseAndValidateSequence('-1, 2').valid).toBe(false);
    expect(parseAndValidateSequence('abc').valid).toBe(false);
  });
});

describe('Built-in Test Case Generators', () => {
  it('matches PDF sequential sequence example for n = 4', () => {
    expect(generateSequentialSequence(4)).toEqual([
      0, 1, 2, 3, 4, 5, 6, 7, 0, 1, 2, 3, 4, 5, 6, 7,
    ]);
  });

  it('matches PDF mid-repeat sequence example for n = 4', () => {
    expect(generateMidRepeatSequence(4)).toEqual([
      0, 1, 2, 3,
      0, 1, 2, 3, 4, 5, 6, 7,
      0, 1, 2, 3, 4, 5, 6, 7,
      3, 2, 1, 0,
      7, 6, 5, 4, 3, 2, 1, 0,
      7, 6, 5, 4, 3, 2, 1, 0,
    ]);
  });

  it('generates 64 random addresses in [0, 1023]', () => {
    const seq = generateRandomSequence(64);
    expect(seq).toHaveLength(64);
    for (const block of seq) {
      expect(Number.isInteger(block)).toBe(true);
      expect(block).toBeGreaterThanOrEqual(0);
      expect(block).toBeLessThanOrEqual(1023);
    }
  });
});

describe('Timing & Formula Calculations (CSARCH2 lecture slides)', () => {
  it('computes Non-load-through penalty, AMAT, and Total Time accurately', () => {
    // B = 16, t_c = 1, t_m = 10 -> MP = 2(1) + 16(10) = 162 ns
    const stats = calculateStats(4, 12, 16, 1, 10, 'non-load-through');
    expect(stats.missPenalty).toBe(162);
    expect(stats.amat).toBeCloseTo((4 / 16) * 1 + (12 / 16) * 162, 6); // 121.75 ns
    // Total = 4*16*1 + 12*16*(10+1) + 12*1 = 64 + 2112 + 12 = 2188 ns
    expect(stats.totalAccessTime).toBe(2188);
  });

  it('computes Load-through penalty, AMAT, and Total Time accurately', () => {
    // B = 16, t_c = 1, t_m = 10 -> MP = 1 + 10 = 11 ns
    const stats = calculateStats(4, 12, 16, 1, 10, 'load-through');
    expect(stats.missPenalty).toBe(11);
    expect(stats.amat).toBeCloseTo((4 / 16) * 1 + (12 / 16) * 11, 6); // 8.5 ns
    // Total = 4*16*1 + 12*(1 + 10 + 15*1) = 64 + 312 = 376 ns
    expect(stats.totalAccessTime).toBe(376);
  });
});

describe('Fully Associative LRU vs MRU Simulation', () => {
  const baseConfig: SimulationConfig = {
    blockSize: 16,
    cacheBlocks: 4,
    readPolicy: 'non-load-through',
    cacheTime: 1,
    memoryTime: 10,
  };

  it('matches CSARCH2 Replacement Algorithm Slides 16 & 19 verbatim', () => {
    const slideConfig: SimulationConfig = {
      blockSize: 2,
      cacheBlocks: 4,
      readPolicy: 'non-load-through',
      cacheTime: 1,
      memoryTime: 10,
    };
    const slideSeq = [1, 7, 5, 0, 2, 1, 5, 6, 5, 2, 2, 0];

    const lru = simulateFullyAssociative(slideSeq, slideConfig, 'LRU');
    const mru = simulateFullyAssociative(slideSeq, slideConfig, 'MRU');

    expect(lru.finalStats.hitCount).toBe(4);
    expect(lru.finalStats.missCount).toBe(8);
    expect(lru.finalStats.amat).toBeCloseTo(15, 6);
    expect(lru.finalStats.totalAccessTime).toBe(192);
    expect(lru.finalFrames.map((f) => f.blockAddress)).toEqual([2, 0, 5, 6]);

    expect(mru.finalStats.hitCount).toBe(4);
    expect(mru.finalStats.missCount).toBe(8);
    expect(mru.finalStats.amat).toBeCloseTo(15, 6);
    expect(mru.finalStats.totalAccessTime).toBe(192);
    expect(mru.finalFrames.map((f) => f.blockAddress)).toEqual([1, 7, 5, 0]);
  });

  it('simulates Sequential (n=4) correctly for LRU and MRU', () => {
    const seq = generateSequentialSequence(4);
    const lru = simulateFullyAssociative(seq, baseConfig, 'LRU');
    const mru = simulateFullyAssociative(seq, baseConfig, 'MRU');

    // LRU thrashes completely on cyclic sequential > n
    expect(lru.finalStats.hitCount).toBe(0);
    expect(lru.finalStats.missCount).toBe(16);
    expect(lru.finalFrames.map((f) => f.blockAddress)).toEqual([4, 5, 6, 7]);
    expect(lru.finalStats.amat).toBeCloseTo(162, 6);
    expect(lru.finalStats.totalAccessTime).toBe(2832);

    // MRU retains oldest blocks (0, 1, 2) and hits on the second pass
    expect(mru.finalStats.hitCount).toBe(4);
    expect(mru.finalStats.missCount).toBe(12);
    expect(mru.finalFrames.map((f) => f.blockAddress)).toEqual([0, 1, 6, 7]);
    expect(mru.finalStats.amat).toBeCloseTo(121.75, 6);
    expect(mru.finalStats.totalAccessTime).toBe(2188);
  });

  it('simulates Mid-Repeat (n=4) correctly for LRU and MRU', () => {
    const seq = generateMidRepeatSequence(4);
    const lru = simulateFullyAssociative(seq, baseConfig, 'LRU');
    const mru = simulateFullyAssociative(seq, baseConfig, 'MRU');

    expect(lru.finalStats.hitCount).toBe(4);
    expect(lru.finalStats.missCount).toBe(36);
    expect(lru.finalFrames.map((f) => f.blockAddress)).toEqual([3, 2, 1, 0]);

    expect(mru.finalStats.hitCount).toBe(17);
    expect(mru.finalStats.missCount).toBe(23);
    expect(mru.finalFrames.map((f) => f.blockAddress)).toEqual([4, 0, 3, 1]);
  });
});

