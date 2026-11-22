/** Fixed Main Memory size in blocks per Machine 6 specification (valid addresses: 0..1023). */
export const MAIN_MEMORY_BLOCKS = 1024;
export const MIN_BLOCK_ADDRESS = 0;
export const MAX_BLOCK_ADDRESS = MAIN_MEMORY_BLOCKS - 1;
export const MIN_BLOCK_SIZE = 2;
export const MIN_CACHE_BLOCKS = 4;

/**
 * Exact integer power-of-two check using BigInt bitwise arithmetic
 * to avoid floating-point Math.log inaccuracies.
 */
export function isPowerOfTwo(value: number): boolean {
  if (!Number.isInteger(value) || value <= 0) {
    return false;
  }
  const big = BigInt(value);
  return (big & (big - 1n)) === 0n;
}

export interface ValidationResult {
  valid: boolean;
  error: string | null;
}

export function validateBlockSize(value: number): ValidationResult {
  if (!Number.isInteger(value) || value < MIN_BLOCK_SIZE) {
    return {
      valid: false,
      error: `Block size must be an integer ≥ ${MIN_BLOCK_SIZE} words.`,
    };
  }
  if (!isPowerOfTwo(value)) {
    return {
      valid: false,
      error: `Block size (${value}) must be a power of 2 (e.g., 2, 4, 8, 16, 32).`,
    };
  }
  return { valid: true, error: null };
}

export function validateCacheBlocks(value: number): ValidationResult {
  if (!Number.isInteger(value) || value < MIN_CACHE_BLOCKS) {
    return {
      valid: false,
      error: `Number of cache blocks must be an integer ≥ ${MIN_CACHE_BLOCKS}.`,
    };
  }
  if (!isPowerOfTwo(value)) {
    return {
      valid: false,
      error: `Cache blocks (${value}) must be a power of 2 (e.g., 4, 8, 16, 32).`,
    };
  }
  return { valid: true, error: null };
}

export function validateTimingValue(value: number, label: string): ValidationResult {
  if (!Number.isFinite(value) || value <= 0) {
    return {
      valid: false,
      error: `${label} must be a positive number.`,
    };
  }
  return { valid: true, error: null };
}

export interface SequenceParseResult {
  valid: boolean;
  sequence: number[];
  error: string | null;
}

/**
 * Parses a comma- or whitespace-separated list of block addresses and validates
 * that every address lies within [0, 1023] (fixed 1024-block Main Memory).
 */
export function parseAndValidateSequence(rawInput: string): SequenceParseResult {
  const trimmed = rawInput.trim();
  if (!trimmed) {
    return {
      valid: false,
      sequence: [],
      error: 'Enter at least one block address or select a test case preset.',
    };
  }

  const tokens = trimmed.split(/[\s,;]+/).filter(Boolean);
  const sequence: number[] = [];

  for (let i = 0; i < tokens.length; i++) {
    const token = tokens[i];
    if (!/^-?\d+$/.test(token)) {
      return {
        valid: false,
        sequence: [],
        error: `Invalid token "${token}" at position ${i + 1}. Use integers between ${MIN_BLOCK_ADDRESS} and ${MAX_BLOCK_ADDRESS}.`,
      };
    }
    const block = Number(token);
    if (block < MIN_BLOCK_ADDRESS || block > MAX_BLOCK_ADDRESS) {
      return {
        valid: false,
        sequence: [],
        error: `Block address ${block} at position ${i + 1} is out of bounds (Main Memory is fixed at ${MAIN_MEMORY_BLOCKS} blocks: ${MIN_BLOCK_ADDRESS}–${MAX_BLOCK_ADDRESS}).`,
      };
    }
    sequence.push(block);
  }

  return { valid: true, sequence, error: null };
}

