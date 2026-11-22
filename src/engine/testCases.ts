import { MAIN_MEMORY_BLOCKS } from './validators';

/**
 * Test Case A: Sequential Sequence
 * Access blocks 0..2n-1 sequentially, repeated 2 times total (length = 4n).
 * Example (n = 4): 0, 1, 2, 3, 4, 5, 6, 7, 0, 1, 2, 3, 4, 5, 6, 7
 */
export function generateSequentialSequence(cacheBlocks: number): number[] {
  const span = Math.min(2 * cacheBlocks, MAIN_MEMORY_BLOCKS);
  const pass: number[] = [];
  for (let i = 0; i < span; i++) {
    pass.push(i);
  }
  return [...pass, ...pass];
}

/**
 * Test Case B: Mid-Repeat Blocks
 * 1) 0..n-1
 * 2) 0..2n-1 repeated twice
 * 3) Reverse pattern: n-1..0, then 2n-1..0 repeated twice
 * Total length = 10n.
 * Example (n = 4):
 *   0,1,2,3, 0,1,2,3,4,5,6,7, 0,1,2,3,4,5,6,7,
 *   3,2,1,0, 7,6,5,4,3,2,1,0, 7,6,5,4,3,2,1,0
 */
export function generateMidRepeatSequence(cacheBlocks: number): number[] {
  const halfSpan = Math.min(cacheBlocks, MAIN_MEMORY_BLOCKS);
  const fullSpan = Math.min(2 * cacheBlocks, MAIN_MEMORY_BLOCKS);

  const part1: number[] = [];
  for (let i = 0; i < halfSpan; i++) part1.push(i);

  const part2: number[] = [];
  for (let i = 0; i < fullSpan; i++) part2.push(i);

  const rev1 = [...part1].reverse();
  const rev2 = [...part2].reverse();

  return [...part1, ...part2, ...part2, ...rev1, ...rev2, ...rev2];
}

/**
 * Test Case C: Random Sequence
 * Generates 64 random block accesses uniformly distributed across [0, 1023].
 */
export function generateRandomSequence(length = 64): number[] {
  const sequence: number[] = [];
  for (let i = 0; i < length; i++) {
    sequence.push(Math.floor(Math.random() * MAIN_MEMORY_BLOCKS));
  }
  return sequence;
}

