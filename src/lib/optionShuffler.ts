import type { OptionKey, QuestionRecord } from '../types/quiz';

const OPTION_KEYS: readonly OptionKey[] = ['A', 'B', 'C', 'D'];

const CYCLIC_QUAD_PATTERNS = new Set([
  'ABCD',
  'BCDA',
  'CDAB',
  'DABC',
  'DCBA',
  'CBAD',
  'BADC',
  'ADCB',
]);

/**
 * High-entropy 32-bit hash (FNV-1a + Murmur3 finalizer avalanche) so adjacent days
 * and question IDs produce completely uncorrelated PRNG streams.
 */
export function hashString32(input: string): number {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < input.length; i += 1) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  // Murmur3 fmix32 avalanche
  h ^= h >>> 16;
  h = Math.imul(h, 0x85ebca6b) >>> 0;
  h ^= h >>> 13;
  h = Math.imul(h, 0xc2b2ae35) >>> 0;
  h ^= h >>> 16;
  return h >>> 0;
}

/**
 * Deterministic SplitMix32 PRNG producing uniform floats in [0, 1).
 */
export function createSplitMix32(seedStr: string): () => number {
  let state = hashString32(seedStr) || 0x9e3779b9;
  return () => {
    state = (state + 0x9e3779b9) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1) >>> 0;
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Returns an unbiased integer in [0, 3] from a string seed (used by compilers to avoid
 * modulo/parity-coupled answer patterns in Assertion-Reason and statement-code MCQs).
 */
export function pickUnbiasedQuad(seedStr: string): number {
  const rng = createSplitMix32(seedStr);
  return Math.floor(rng() * 4);
}

/**
 * Fisher-Yates shuffle using a provided PRNG.
 */
export function fisherYatesShuffle<T>(items: readonly T[], rng: () => number): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

/**
 * Cryptographically strong runtime Fisher-Yates shuffle (for Mistakes re-drill queues).
 */
export function shuffleRuntimeRandom<T>(items: readonly T[]): T[] {
  const arr = [...items];
  const hasWebCrypto =
    typeof globalThis !== 'undefined' &&
    typeof globalThis.crypto !== 'undefined' &&
    typeof globalThis.crypto.getRandomValues === 'function';

  for (let i = arr.length - 1; i > 0; i -= 1) {
    let j: number;
    if (hasWebCrypto) {
      const buf = new Uint32Array(1);
      globalThis.crypto.getRandomValues(buf);
      j = buf[0] % (i + 1);
    } else {
      j = Math.floor(Math.random() * (i + 1));
    }
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

/**
 * Detects fixed-order UPSC option formats whose labels follow an official exam code
 * sequence (Assertion-Reason, 2-statement codes, 3-statement/pair codes) or positional
 * wording ("All of the above", "None of the above") that must keep their option order.
 */
export function isCanonicalOptionOrder(options: Record<OptionKey, string>): boolean {
  const a = options.A.trim();
  const b = options.B.trim();
  const c = options.C.trim();
  const d = options.D.trim();

  // Official UPSC Assertion-Reason format
  if (/^both\s+a\s+and\s+r\s+are\s+true/i.test(a) && /^a\s+is\s+true/i.test(c)) {
    return true;
  }

  // Official UPSC 2-statement code format
  if (
    /^1\s+only$/i.test(a) &&
    /^2\s+only$/i.test(b) &&
    /^both\s+1\s+and\s+2$/i.test(c) &&
    /^neither\s+1\s+nor\s+2$/i.test(d)
  ) {
    return true;
  }

  // Official UPSC 3-statement / 3-pair code format
  if (
    /^1\s+and\s+2\s+only$/i.test(a) &&
    /^2\s+and\s+3\s+only$/i.test(b) &&
    /^1\s+and\s+3\s+only$/i.test(c) &&
    /^1,\s*2\s+and\s+3$/i.test(d)
  ) {
    return true;
  }

  // Official UPSC CDS Spotting Errors format: (a) / (b) / (c) sentence parts + (d) No error
  if (/^no\s+error\.?$/i.test(d)) {
    return true;
  }

  // Safety guard for positional phrases if ever introduced in future questions
  const vals = [a, b, c, d];
  for (const val of vals) {
    if (
      /^\s*(all|none|both)\s+of\s+the\s+(above|below|preceding|following)\b/i.test(val) ||
      /^\s*(both|either|neither)\s+\(?[a-d]\)?\s+(and|or|nor)\s+\(?[a-d]\)?\s*$/i.test(val) ||
      /\boption\s*\(?[a-d]\)?\b/i.test(val)
    ) {
      return true;
    }
  }

  return false;
}

/**
 * Detects UPSC CDS Sentence Improvement questions where option D ("No improvement")
 * must remain anchored in slot D, while options A, B, and C are freely interchangeable.
 */
export function isAnchoredOptionDOnly(options: Record<OptionKey, string>): boolean {
  return /^no\s+improvement\.?$/i.test(options.D.trim());
}

/**
 * Permutes a single question's 4 options so the exact correct answer text lands on
 * `targetKey` and the 3 distractor texts are randomly shuffled across the other 3 keys.
 */
export function shuffleQuestionOptionsToTarget(
  question: QuestionRecord,
  targetKey: OptionKey,
  rng: () => number
): QuestionRecord {
  const correctText = question.options[question.correctOption];
  const distractorTexts = OPTION_KEYS.filter((k) => k !== question.correctOption).map(
    (k) => question.options[k]
  );
  const shuffledDistractors = fisherYatesShuffle(distractorTexts, rng);

  const nextOptions = {} as Record<OptionKey, string>;
  let dIdx = 0;
  for (const key of OPTION_KEYS) {
    if (key === targetKey) {
      nextOptions[key] = correctText;
    } else {
      nextOptions[key] = shuffledDistractors[dIdx];
      dIdx += 1;
    }
  }

  return {
    ...question,
    options: nextOptions,
    correctOption: targetKey,
  };
}

/**
 * Permutes options A, B, C while keeping option D anchored in slot D.
 */
function shuffleABCWithAnchoredD(
  question: QuestionRecord,
  targetKey: 'A' | 'B' | 'C',
  rng: () => number
): QuestionRecord {
  const abcKeys: readonly ('A' | 'B' | 'C')[] = ['A', 'B', 'C'];
  const correctText = question.options[question.correctOption];
  const distractorTexts = abcKeys
    .filter((k) => k !== question.correctOption)
    .map((k) => question.options[k]);
  const shuffledDistractors = fisherYatesShuffle(distractorTexts, rng);

  const nextOptions: Record<OptionKey, string> = {
    A: question.options.A,
    B: question.options.B,
    C: question.options.C,
    D: question.options.D,
  };
  let dIdx = 0;
  for (const key of abcKeys) {
    if (key === targetKey) {
      nextOptions[key] = correctText;
    } else {
      nextOptions[key] = shuffledDistractors[dIdx];
      dIdx += 1;
    }
  }

  return {
    ...question,
    options: nextOptions,
    correctOption: targetKey,
  };
}

function scoreAnswerSequence(seq: readonly OptionKey[]): number {
  let penalty = 0;

  // 1. Strict anti-streak: never allow 3+ identical consecutive answers
  let run = 1;
  let pairCount = 0;
  for (let i = 1; i < seq.length; i += 1) {
    if (seq[i] === seq[i - 1]) {
      run += 1;
      if (run === 2) pairCount += 1;
      if (run === 3) penalty += 1000;
      if (run >= 4) penalty += 10000;
    } else {
      run = 1;
    }
  }

  // Keep consecutive-pair frequency natural (avoid robotic zero-pair or clumpy >5 pairs)
  if (seq.length >= 12 && pairCount > 5) {
    penalty += (pairCount - 5) * 40;
  }

  // 2. Eliminate predictable 4-letter cycles (ABCD, DCBA, etc.) and 4-letter alternations (ABAB)
  for (let i = 0; i <= seq.length - 4; i += 1) {
    const quad = `${seq[i]}${seq[i + 1]}${seq[i + 2]}${seq[i + 3]}`;
    if (CYCLIC_QUAD_PATTERNS.has(quad)) {
      penalty += 250;
    }
    if (seq[i] === seq[i + 2] && seq[i + 1] === seq[i + 3] && seq[i] !== seq[i + 1]) {
      penalty += 150;
    }
  }

  // 3. Prevent A/B concentration in the opening 10 questions (the first impression of every session)
  if (seq.length >= 10) {
    let abFirst10 = 0;
    for (let i = 0; i < 10; i += 1) {
      if (seq[i] === 'A' || seq[i] === 'B') abFirst10 += 1;
    }
    if (abFirst10 < 3 || abFirst10 > 7) {
      penalty += Math.abs(abFirst10 - 5) * 80;
    }
  }

  return penalty;
}

/**
 * Balances and shuffles the answer options across a single daily session (e.g., 20 questions):
 * - Preserves canonical fixed-order UPSC option formats (Assertion-Reason / statement codes).
 * - Balances the remaining questions so A, B, C, and D converge tightly to ~25% each (5/5/5/5).
 * - Eliminates predictable streaks (AAA/BBB), repeating cycles (ABCD/DCBA), and opening A/B bias.
 * - Randomly Fisher-Yates shuffles all 3 distractors for every shufflable question.
 */
export function shuffleDayQuestionsBalanced(
  dayQuestions: readonly QuestionRecord[],
  seedKey: string
): QuestionRecord[] {
  if (dayQuestions.length === 0) return [];

  const rng = createSplitMix32(`knowmetry::day-shuffle::${seedKey}`);

  const fixedSlots = new Map<number, OptionKey>();
  const abcOnlyIndices: number[] = [];
  const freeIndices: number[] = [];
  const totals: Record<OptionKey, number> = { A: 0, B: 0, C: 0, D: 0 };

  dayQuestions.forEach((q, idx) => {
    if (isCanonicalOptionOrder(q.options)) {
      fixedSlots.set(idx, q.correctOption);
      totals[q.correctOption] += 1;
    } else if (isAnchoredOptionDOnly(q.options)) {
      if (q.correctOption === 'D') {
        fixedSlots.set(idx, 'D');
        totals.D += 1;
      } else {
        abcOnlyIndices.push(idx);
      }
    } else {
      freeIndices.push(idx);
    }
  });

  if (freeIndices.length === 0 && abcOnlyIndices.length === 0) {
    return [...dayQuestions];
  }

  const abcKeys: readonly ('A' | 'B' | 'C')[] = ['A', 'B', 'C'];
  const abcTargets: ('A' | 'B' | 'C')[] = [];
  for (let i = 0; i < abcOnlyIndices.length; i += 1) {
    const minCount = Math.min(totals.A, totals.B, totals.C);
    const tied = abcKeys.filter((k) => totals[k] === minCount);
    const chosen = tied[Math.floor(rng() * tied.length)];
    abcTargets.push(chosen);
    totals[chosen] += 1;
  }

  // Build balanced target letters for all 4-way shufflable slots
  const freeTargets: OptionKey[] = [];
  for (let i = 0; i < freeIndices.length; i += 1) {
    const minCount = Math.min(totals.A, totals.B, totals.C, totals.D);
    const tied = OPTION_KEYS.filter((k) => totals[k] === minCount);
    const chosen = tied[Math.floor(rng() * tied.length)];
    freeTargets.push(chosen);
    totals[chosen] += 1;
  }

  const abcIndexSet = new Set(abcOnlyIndices);

  // Search for the highest-entropy, zero-streak, zero-cycle arrangement
  let bestAbcTargets = fisherYatesShuffle(abcTargets, rng);
  let bestFreeTargets = fisherYatesShuffle(freeTargets, rng);
  let bestScore = Number.POSITIVE_INFINITY;

  const evalCandidate = (
    candAbc: ('A' | 'B' | 'C')[],
    candFree: OptionKey[]
  ): number => {
    const fullSeq: OptionKey[] = new Array(dayQuestions.length);
    let aIdx = 0;
    let fIdx = 0;
    for (let i = 0; i < dayQuestions.length; i += 1) {
      const fixed = fixedSlots.get(i);
      if (fixed) {
        fullSeq[i] = fixed;
      } else if (abcIndexSet.has(i)) {
        fullSeq[i] = candAbc[aIdx];
        aIdx += 1;
      } else {
        fullSeq[i] = candFree[fIdx];
        fIdx += 1;
      }
    }
    return scoreAnswerSequence(fullSeq);
  };

  for (let attempt = 0; attempt < 300; attempt += 1) {
    const candAbc = fisherYatesShuffle(abcTargets, rng);
    const candFree = fisherYatesShuffle(freeTargets, rng);
    const score = evalCandidate(candAbc, candFree);
    if (score < bestScore) {
      bestScore = score;
      bestAbcTargets = candAbc;
      bestFreeTargets = candFree;
      if (bestScore === 0) break;
    }
  }

  // Apply the chosen target slot + distractor shuffle to each shufflable question
  const output: QuestionRecord[] = new Array(dayQuestions.length);
  let aIdx = 0;
  let fIdx = 0;
  for (let i = 0; i < dayQuestions.length; i += 1) {
    const q = dayQuestions[i];
    if (fixedSlots.has(i)) {
      if (isAnchoredOptionDOnly(q.options) && q.correctOption === 'D') {
        const qRng = createSplitMix32(`knowmetry::q-abc::${q.id}::${seedKey}`);
        const shuffledABC = fisherYatesShuffle([q.options.A, q.options.B, q.options.C], qRng);
        output[i] = {
          ...q,
          options: {
            A: shuffledABC[0],
            B: shuffledABC[1],
            C: shuffledABC[2],
            D: q.options.D,
          },
        };
      } else {
        output[i] = q;
      }
    } else if (abcIndexSet.has(i)) {
      const targetKey = bestAbcTargets[aIdx];
      aIdx += 1;
      const qRng = createSplitMix32(`knowmetry::q-opt::${q.id}::${seedKey}`);
      output[i] = shuffleABCWithAnchoredD(q, targetKey, qRng);
    } else {
      const targetKey = bestFreeTargets[fIdx];
      fIdx += 1;
      const qRng = createSplitMix32(`knowmetry::q-opt::${q.id}::${seedKey}`);
      output[i] = shuffleQuestionOptionsToTarget(q, targetKey, qRng);
    }
  }

  return output;
}

/**
 * Applies balanced anti-streak option shuffling across every (subject, day) group in the bank.
 */
export function shuffleEntireQuestionBank(
  questions: readonly QuestionRecord[]
): QuestionRecord[] {
  const byGroup = new Map<string, QuestionRecord[]>();
  const groupOrder: string[] = [];

  for (const q of questions) {
    const key = `${q.subject}::${q.day}`;
    let bucket = byGroup.get(key);
    if (!bucket) {
      bucket = [];
      byGroup.set(key, bucket);
      groupOrder.push(key);
    }
    bucket.push(q);
  }

  const shuffledAll: QuestionRecord[] = [];
  for (const key of groupOrder) {
    const bucket = byGroup.get(key)!;
    bucket.sort((a, b) => a.order - b.order);
    const balanced = shuffleDayQuestionsBalanced(bucket, key);
    shuffledAll.push(...balanced);
  }

  return shuffledAll;
}
