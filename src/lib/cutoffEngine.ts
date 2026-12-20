import type {
  CompetitionMode,
  CutoffParams,
  CutoffSummary,
  CutoffTiers,
  NumericDifficultyLevel,
  PaperConfig,
  QuestionPsychometrics,
  QuestionRecord,
  StrategyTag,
} from '../types/quiz';

export type { CompetitionMode, PaperConfig, QuestionPsychometrics, StrategyTag };

/**
 * Legacy difficulty-level params retained for backward compatibility.
 * Live scoring and all annotated question cutoffs use the 3PL IRT + Time-Crunch engine below.
 */
export const DIFFICULTY_CUTOFF_PARAMS: Record<NumericDifficultyLevel, CutoffParams> = {
  1: { p: 0.85, a: 0.98 },
  2: { p: 0.72, a: 0.95 },
  3: { p: 0.58, a: 0.9 },
  4: { p: 0.42, a: 0.82 },
  5: { p: 0.28, a: 0.7 },
};

export const THETA_BY_MODE: Record<CompetitionMode, number> = {
  qualifying: 1.0, // ~84th percentile
  standard: 1.25, // ~90th percentile (General Cutoff)
  strict: 1.55, // ~94th percentile (Hardcore / Top 6%)
  topper: 2.0, // ~98th percentile
};

const CAPF_POS_MARKS = 2;
const CAPF_NEG_PENALTY = 2 / 3;
const CAPF_SECONDS_PER_QUESTION = 7200 / 125; // 125 Qs in 120 min = 57.6s/Q

const CDS_POS_MARKS = 100 / 120;
const CDS_NEG_PENALTY = 100 / 360;
const CDS_SECONDS_PER_QUESTION = 7200 / 120; // 120 Qs in 120 min = 60s/Q

export interface PerQuestionIrtEvaluation {
  id: string | number;
  questionCutoff: number;
  expectedAccuracyPct: number;
  expectedSkipPct: number;
  strategyTag: StrategyTag;
}

export interface PerQuestionPaperCutoff extends PerQuestionIrtEvaluation {
  index: number;
  cumulativeCutoff: number;
}

export interface PaperCutoffsResult {
  paperMetrics: {
    maxMarks: number;
    totalIdealTimeSec: number;
    timeCrunchRatio: number;
    timeFactor: number;
    empiricalWeight: number;
  };
  cutoffs: {
    activeCutoff: number;
    activeCutoffPct: number;
    qualifying: number;
    general: number;
    strictSafe: number;
    topperBenchmark: number;
  };
  perQuestion: PerQuestionPaperCutoff[];
}

export interface PerQuestionCutoffEntry {
  index: number;
  difficulty: NumericDifficultyLevel;
  questionCutoff: number;
  cumulativeCutoffAtThisQuestion: number;
  expectedAccuracyPct: number;
  expectedSkipPct: number;
  strategyTag: StrategyTag;
}

export interface TestCutoffsResult {
  perQuestion: PerQuestionCutoffEntry[];
  totalCutoff: number;
  maxMarks: number;
  cutoffPercent: number;
  paperMetrics: PaperCutoffsResult['paperMetrics'];
  tiers: CutoffTiers;
}

export function round2(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

function clamp(val: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, val));
}

function getPercentileValue(scores: number[], percentile: number): number {
  if (scores.length === 0) return 0;
  const sorted = [...scores].sort((a, b) => a - b);
  const idx = clamp(
    Math.ceil((percentile / 100) * sorted.length) - 1,
    0,
    sorted.length - 1
  );
  return sorted[idx];
}

export function isNumericDifficultyLevel(value: unknown): value is NumericDifficultyLevel {
  return value === 1 || value === 2 || value === 3 || value === 4 || value === 5;
}

/**
 * Resolves the verified numeric difficulty level (1–5) for backward-compatible callers.
 */
export function resolveQuestionDifficultyLevel(q: {
  difficultyLevel?: NumericDifficultyLevel;
  order?: number;
  difficulty?: NumericDifficultyLevel | string;
}): NumericDifficultyLevel {
  if (isNumericDifficultyLevel(q.difficultyLevel)) {
    return q.difficultyLevel;
  }
  if (isNumericDifficultyLevel(q.difficulty)) {
    return q.difficulty;
  }
  if (typeof q.order === 'number' && q.order >= 1 && q.order <= 20) {
    return q.order <= 13 ? 4 : 5;
  }
  if (q.difficulty === 'Challenging') return 5;
  if (q.difficulty === 'Advanced') return 4;
  return 3;
}

/**
 * Analyzes a question's exact anatomy (stem format, multi-statement/pairs/match/AR,
 * calculation demand, reading passage, distractor similarity, exception/NOT traps,
 * and syllabus difficulty) to derive realistic 3PL IRT psychometric metadata.
 */
export function deriveQuestionPsychometrics(q: {
  id?: string | number;
  questionId?: string;
  order?: number;
  subject?: string;
  subtopic?: string;
  topic?: string;
  difficulty?: NumericDifficultyLevel | string;
  difficultyLevel?: NumericDifficultyLevel;
  questionFormat?: string;
  passageText?: string;
  parts?: unknown;
  stem?: string;
  options?: Record<string, string>;
  sourceClassification?: string;
  irtDifficulty?: number;
  irtDiscrimination?: number;
  guessFloor?: number;
  trapRisk?: number;
  expectedTimeSec?: number;
}): QuestionPsychometrics {
  // Respect explicitly attached psychometrics if all 5 fields are already finite numbers
  if (
    typeof q.irtDifficulty === 'number' &&
    Number.isFinite(q.irtDifficulty) &&
    typeof q.irtDiscrimination === 'number' &&
    Number.isFinite(q.irtDiscrimination) &&
    typeof q.guessFloor === 'number' &&
    Number.isFinite(q.guessFloor) &&
    typeof q.trapRisk === 'number' &&
    Number.isFinite(q.trapRisk) &&
    typeof q.expectedTimeSec === 'number' &&
    Number.isFinite(q.expectedTimeSec)
  ) {
    return {
      id: q.id ?? q.questionId ?? 'unknown',
      irtDifficulty: Number(clamp(q.irtDifficulty, -1.5, 2.2).toFixed(2)),
      irtDiscrimination: Number(clamp(q.irtDiscrimination, 0.8, 2.2).toFixed(2)),
      guessFloor: Number(clamp(q.guessFloor, 0.05, 0.25).toFixed(2)),
      trapRisk: Number(clamp(q.trapRisk, 0, 1).toFixed(2)),
      expectedTimeSec: Math.round(clamp(q.expectedTimeSec, 25, 130)),
    };
  }

  const stem = q.stem ?? '';
  const fmt = q.questionFormat ?? '';
  const subject = q.subject ?? '';
  const opts = q.options ? Object.values(q.options) : [];

  const isAssertionReason = /Assertion\s*\(A\)/i.test(stem);
  const isMatchList = /Match List/i.test(stem) || fmt === 'match-list';
  const isPairCount = /how many of the (above|pairs|statements)/i.test(stem);
  const isMultiStatement =
    !isAssertionReason &&
    !isMatchList &&
    (/Consider the following statements/i.test(stem) || /\n\s*1\.\s+[\s\S]*\n\s*2\./.test(stem));
  const statementCount = isMultiStatement
    ? (stem.match(/(?:^|\n)\s*[1-4]\.\s+/g) ?? []).length
    : 0;
  const hasNotTrap = /\b(NOT|incorrect|except|false|does not|neither)\b/i.test(stem);
  const isOrdering = fmt === 'pqrs' || fmt === 's1-s6' || Boolean(q.parts);
  const isPassage = fmt === 'cloze' || fmt === 'comprehension' || Boolean(q.passageText);
  const isQuant =
    subject === 'mental-ability' ||
    /\d+\s*(%|km|m\/s|Rs\.|₹|hr|hours|days|ratio|years)/i.test(stem);
  const isFixedOptionGrammar = fmt === 'spotting-error' || fmt === 'sentence-improvement';

  // 1. Base 3PL difficulty (b) anchored to syllabus slot difficulty
  let b = 0.2;
  if (q.difficulty === 'Basic' || q.difficulty === 1 || q.difficulty === 2) b = -0.35;
  else if (q.difficulty === 'Standard' || q.difficulty === 3) b = 0.15;
  else if (q.difficulty === 'Advanced' || q.difficulty === 4) b = 0.72;
  else if (q.difficulty === 'Challenging' || q.difficulty === 5) b = 1.25;

  // Anatomy adjustments for exact b in [-1.5, +2.2]
  if (isMultiStatement) b += statementCount >= 3 ? 0.42 : 0.28;
  if (isPairCount) b += 0.48;
  if (isAssertionReason) b += 0.34;
  if (isMatchList) b += 0.22;
  if (hasNotTrap) b += 0.16;
  if (isQuant) b += 0.24;
  if (isOrdering) b += fmt === 's1-s6' ? 0.32 : 0.2;
  if (isPassage) b += fmt === 'comprehension' ? 0.22 : 0.14;
  if (q.sourceClassification === 'Exact PYQ') b += 0.08;

  // Slightly reward sharper short conceptual questions vs verbose prompts
  if (stem.length > 340) b += 0.08;
  b = Number(clamp(b, -1.5, 2.2).toFixed(2));

  // 2. 3PL discrimination (a) in [0.8, 2.2]
  let a = 1.25;
  if (isMultiStatement || isPairCount) a += 0.38;
  else if (isAssertionReason) a += 0.42;
  else if (isMatchList) a += 0.25;
  else if (isQuant) a += 0.32;
  else if (isOrdering) a += 0.28;
  else if (isPassage) a += 0.22;
  if (hasNotTrap) a += 0.12;
  if (q.difficulty === 'Basic') a -= 0.12;
  if (q.difficulty === 'Challenging') a += 0.15;
  a = Number(clamp(a, 0.8, 2.2).toFixed(2));

  // 3. Guess/elimination floor (c) in [0.05, 0.25]
  let c = 0.25;
  if (isPairCount) c = 0.1;
  else if (isMultiStatement) c = statementCount >= 3 ? 0.12 : 0.15;
  else if (isAssertionReason) c = 0.14;
  else if (isMatchList) c = 0.16;
  else if (isOrdering) c = 0.15;
  else if (isPassage) c = 0.2;
  else if (isFixedOptionGrammar) c = 0.22;
  c = Number(clamp(c, 0.05, 0.25).toFixed(2));

  // 4. Distractor trap risk in [0.0, 1.0]
  let trap = 0.35;
  if (isAssertionReason) trap += 0.34;
  else if (isPairCount) trap += 0.38;
  else if (isMultiStatement) trap += 0.24;
  else if (isOrdering) trap += 0.2;
  else if (isQuant) trap += 0.18;
  else if (isFixedOptionGrammar) trap += 0.22;
  if (hasNotTrap) trap += 0.18;
  if (q.difficulty === 'Challenging') trap += 0.12;
  else if (q.difficulty === 'Advanced') trap += 0.07;

  // Closely length-matched distractors are harder to eliminate blindly
  if (opts.length === 4) {
    const lens = opts.map((o) => o.trim().length);
    const minL = Math.min(...lens);
    const maxL = Math.max(...lens);
    if (minL > 0 && maxL / minL <= 1.35) trap += 0.08;
  }
  trap = Number(clamp(trap, 0.12, 0.92).toFixed(2));

  // 5. Realistic solve time in seconds (30s–110s)
  let timeSec = 38;
  if (isQuant) timeSec = q.difficulty === 'Challenging' ? 92 : q.difficulty === 'Advanced' ? 76 : 62;
  else if (isPassage) timeSec = fmt === 'comprehension' ? 74 : 58;
  else if (isOrdering) timeSec = fmt === 's1-s6' ? 78 : 64;
  else if (isPairCount) timeSec = 68;
  else if (isMultiStatement) timeSec = statementCount >= 3 ? 66 : 54;
  else if (isAssertionReason) timeSec = 60;
  else if (isMatchList) timeSec = 58;
  else if (isFixedOptionGrammar) timeSec = 42;
  else if (q.difficulty === 'Basic') timeSec = 34;
  else if (q.difficulty === 'Standard') timeSec = 42;
  else if (q.difficulty === 'Advanced') timeSec = 48;
  else if (q.difficulty === 'Challenging') timeSec = 54;

  // Adjust gently for prompt reading length
  if (stem.length > 260) timeSec += Math.min(18, Math.round((stem.length - 260) / 35));
  timeSec = Math.round(clamp(timeSec, 30, 110));

  return {
    id: q.id ?? q.questionId ?? 'unknown',
    irtDifficulty: b,
    irtDiscrimination: a,
    guessFloor: c,
    trapRisk: trap,
    expectedTimeSec: timeSec,
  };
}

/**
 * Evaluates a single question at ability theta using 3PL IRT + rational skip logic.
 */
export function evaluateQuestionCutoff(
  q: QuestionPsychometrics,
  theta: number,
  positiveMarks: number,
  negativeMarks: number,
  timeFactor = 1.0
): PerQuestionIrtEvaluation {
  const b = clamp(q.irtDifficulty, -1.5, 2.5);
  const a = clamp(q.irtDiscrimination, 0.5, 2.5);
  const c = clamp(q.guessFloor, 0.02, 0.35);
  const trap = clamp(q.trapRisk, 0, 1);

  // 1. 3PL IRT mastery probability
  const pCorrect = c + (1 - c) / (1 + Math.exp(-a * (theta - b)));

  // 2. Smart skipper wrong-attempt probability (baited proportional to trapRisk)
  const negRatio =
    positiveMarks + negativeMarks > 0
      ? negativeMarks / (positiveMarks + negativeMarks)
      : 0;
  const negDampener = 1 - 0.35 * negRatio;
  const pWrong = (1 - pCorrect) * (0.18 + 0.42 * trap) * negDampener;
  const pSkip = Math.max(0, 1 - pCorrect - pWrong);

  // 3. Expected score contribution for a cutoff-tier candidate
  const rawContribution = Math.max(0, pCorrect * positiveMarks - pWrong * negativeMarks);
  const questionCutoff = Number((rawContribution * timeFactor).toFixed(2));

  // 4. Question action tag
  let strategyTag: StrategyTag;
  if (pCorrect >= 0.72) {
    strategyTag = 'MUST_SOLVE';
  } else if (pCorrect >= 0.45) {
    strategyTag = 'SOLVE_CAREFULLY';
  } else {
    strategyTag = 'STRATEGIC_SKIP_TRAP';
  }

  return {
    id: q.id,
    questionCutoff,
    expectedAccuracyPct: Number((pCorrect * 100).toFixed(1)),
    expectedSkipPct: Number((pSkip * 100).toFixed(1)),
    strategyTag,
  };
}

/**
 * Computes full paper cutoffs (per-question, cumulative live, multi-tier,
 * paper time-crunch factor, and optional Bayesian blend with real user attempts).
 */
export function computePaperCutoffs(
  questions: QuestionPsychometrics[],
  config: PaperConfig
): PaperCutoffsResult {
  const {
    positiveMarks,
    negativeMarks,
    allowedDurationSec,
    mode = 'standard',
    completedAttemptScores = [],
    targetPercentile = 88,
  } = config;

  // 1. Paper-level Time Crunch Factor
  const totalIdealTimeSec = questions.reduce(
    (sum, q) => sum + Math.max(10, q.expectedTimeSec || 55),
    0
  );
  const timeCrunchRatio =
    allowedDurationSec > 0 ? totalIdealTimeSec / allowedDurationSec : 1;
  const timeFactor =
    timeCrunchRatio <= 0.95
      ? 1.0
      : Math.max(0.68, 1 / (1 + 0.45 * (timeCrunchRatio - 0.95)));

  // 2. Helper to compute IRT total for any competition tier
  const computeTierTotal = (tier: CompetitionMode) => {
    const theta = THETA_BY_MODE[tier];
    const sum = questions.reduce(
      (acc, q) =>
        acc +
        evaluateQuestionCutoff(q, theta, positiveMarks, negativeMarks, timeFactor)
          .questionCutoff,
      0
    );
    return Number(sum.toFixed(2));
  };

  // 3. Detailed per-question breakdown for the active mode
  const activeTheta = THETA_BY_MODE[mode];
  let runningCutoff = 0;

  const perQuestion: PerQuestionPaperCutoff[] = questions.map((q, index) => {
    const res = evaluateQuestionCutoff(
      q,
      activeTheta,
      positiveMarks,
      negativeMarks,
      timeFactor
    );
    runningCutoff = Number((runningCutoff + res.questionCutoff).toFixed(2));
    return {
      index,
      ...res,
      cumulativeCutoff: runningCutoff,
    };
  });

  const irtCutoff = runningCutoff;

  // 4. Optional Layer 2: Bayesian blend with live empirical cohort scores
  let finalCutoff = irtCutoff;
  let empiricalWeight = 0;

  if (completedAttemptScores.length >= 5) {
    const priorN0 = 25;
    empiricalWeight =
      completedAttemptScores.length / (completedAttemptScores.length + priorN0);
    const empiricalCutoff = getPercentileValue(completedAttemptScores, targetPercentile);
    finalCutoff = Number(
      ((1 - empiricalWeight) * irtCutoff + empiricalWeight * empiricalCutoff).toFixed(2)
    );
  }

  const maxMarks = round2(questions.length * positiveMarks);

  return {
    paperMetrics: {
      maxMarks,
      totalIdealTimeSec,
      timeCrunchRatio: Number(timeCrunchRatio.toFixed(2)),
      timeFactor: Number(timeFactor.toFixed(3)),
      empiricalWeight: Number(empiricalWeight.toFixed(2)),
    },
    cutoffs: {
      activeCutoff: finalCutoff,
      activeCutoffPct:
        maxMarks > 0 ? Number(((finalCutoff / maxMarks) * 100).toFixed(1)) : 0,
      qualifying: computeTierTotal('qualifying'),
      general: computeTierTotal('standard'),
      strictSafe: computeTierTotal('strict'),
      topperBenchmark: computeTierTotal('topper'),
    },
    perQuestion,
  };
}

/**
 * Computes official UPSC allowed exam duration scaled proportionally for any question subset.
 */
export function getAllowedDurationSecForQuestions(
  questions: ReadonlyArray<{ subject?: string; examId?: string }>,
  overridePositiveMarks?: number
): number {
  if (questions.length === 0) return 0;
  const first = questions[0];
  const isCds =
    first?.examId === 'cds' ||
    first?.subject === 'cds-english' ||
    (typeof overridePositiveMarks === 'number' && Math.abs(overridePositiveMarks - CDS_POS_MARKS) < 0.05);
  return Math.round(questions.length * (isCds ? CDS_SECONDS_PER_QUESTION : CAPF_SECONDS_PER_QUESTION));
}

/**
 * Backward-compatible single-question cutoff helper using the legacy level fallback when
 * full QuestionPsychometrics are not passed.
 */
export function getQuestionCutoff(
  difficulty: NumericDifficultyLevel,
  positiveMarks = 1,
  negativeMarks = 0
): number {
  const levelToB: Record<NumericDifficultyLevel, number> = {
    1: -0.8,
    2: -0.25,
    3: 0.2,
    4: 0.78,
    5: 1.45,
  };
  const levelToC: Record<NumericDifficultyLevel, number> = {
    1: 0.25,
    2: 0.25,
    3: 0.2,
    4: 0.15,
    5: 0.12,
  };
  const levelToTrap: Record<NumericDifficultyLevel, number> = {
    1: 0.25,
    2: 0.35,
    3: 0.45,
    4: 0.6,
    5: 0.72,
  };
  const levelToA: Record<NumericDifficultyLevel, number> = {
    1: 1.1,
    2: 1.2,
    3: 1.35,
    4: 1.55,
    5: 1.75,
  };
  return evaluateQuestionCutoff(
    {
      id: `level-${difficulty}`,
      irtDifficulty: levelToB[difficulty] ?? 0.2,
      irtDiscrimination: levelToA[difficulty] ?? 1.35,
      guessFloor: levelToC[difficulty] ?? 0.2,
      trapRisk: levelToTrap[difficulty] ?? 0.45,
      expectedTimeSec: 50,
    },
    THETA_BY_MODE.standard,
    positiveMarks,
    negativeMarks,
    1.0
  ).questionCutoff;
}

export function computeQuestionCutoff(
  difficultyLevel: NumericDifficultyLevel,
  positiveMarks: number,
  negativePenalty = 0
): number {
  return getQuestionCutoff(difficultyLevel, positiveMarks, negativePenalty);
}

/**
 * Computes full 3PL IRT + Time-Crunch test cutoffs while keeping the existing
 * TestCutoffsResult contract consumed by QuizSessionView and scoring tests.
 */
export function computeTestCutoffs<
  T extends {
    id?: string | number;
    questionId?: string;
    subject?: string;
    examId?: string;
    difficulty?: NumericDifficultyLevel | string;
    difficultyLevel?: NumericDifficultyLevel;
    questionFormat?: string;
    passageText?: string;
    parts?: unknown;
    stem?: string;
    options?: Record<string, string>;
    sourceClassification?: string;
    order?: number;
    irtDifficulty?: number;
    irtDiscrimination?: number;
    guessFloor?: number;
    trapRisk?: number;
    expectedTimeSec?: number;
  },
>(
  questions: T[],
  positiveMarks = 1,
  negativeMarks = 0,
  options?: {
    allowedDurationSec?: number;
    mode?: CompetitionMode;
    completedAttemptScores?: number[];
    targetPercentile?: number;
  }
): TestCutoffsResult {
  const psychometrics = questions.map((q) => deriveQuestionPsychometrics(q));
  const allowedDurationSec =
    options?.allowedDurationSec ?? getAllowedDurationSecForQuestions(questions, positiveMarks);

  const paper = computePaperCutoffs(psychometrics, {
    positiveMarks,
    negativeMarks,
    allowedDurationSec,
    mode: options?.mode ?? 'standard',
    completedAttemptScores: options?.completedAttemptScores,
    targetPercentile: options?.targetPercentile,
  });

  const perQuestion: PerQuestionCutoffEntry[] = paper.perQuestion.map((pq, idx) => ({
    index: pq.index,
    difficulty: resolveQuestionDifficultyLevel(questions[idx]),
    questionCutoff: pq.questionCutoff,
    cumulativeCutoffAtThisQuestion: pq.cumulativeCutoff,
    expectedAccuracyPct: pq.expectedAccuracyPct,
    expectedSkipPct: pq.expectedSkipPct,
    strategyTag: pq.strategyTag,
  }));

  return {
    perQuestion,
    totalCutoff: paper.cutoffs.activeCutoff,
    maxMarks: paper.paperMetrics.maxMarks,
    cutoffPercent: paper.cutoffs.activeCutoffPct,
    paperMetrics: paper.paperMetrics,
    tiers: {
      qualifying: paper.cutoffs.qualifying,
      general: paper.cutoffs.general,
      strictSafe: paper.cutoffs.strictSafe,
      topperBenchmark: paper.cutoffs.topperBenchmark,
    },
  };
}

/**
 * Dynamic total cutoff across any active question array using 3PL IRT + Time-Crunch.
 */
export function computeTotalCutoff(
  questions: ReadonlyArray<{
    id?: string | number;
    questionId?: string;
    subject?: string;
    examId?: string;
    difficultyLevel?: NumericDifficultyLevel;
    questionCutoff?: number;
    order?: number;
    difficulty?: NumericDifficultyLevel | string;
    irtDifficulty?: number;
    irtDiscrimination?: number;
    guessFloor?: number;
    trapRisk?: number;
    expectedTimeSec?: number;
  }>,
  positiveMarks: number,
  negativePenalty = 0
): number {
  let sum = 0;
  for (const q of questions) {
    if (typeof q.questionCutoff === 'number' && Number.isFinite(q.questionCutoff)) {
      sum += q.questionCutoff;
    } else {
      const psych = deriveQuestionPsychometrics(q);
      sum += evaluateQuestionCutoff(
        psych,
        THETA_BY_MODE.standard,
        positiveMarks,
        negativePenalty,
        1.0
      ).questionCutoff;
    }
  }
  return round2(sum);
}

/**
 * Computes liveCutoff, finalCutoff, cutoffPercent, 4-tier IRT benchmarks, and
 * time-crunch metrics for a full paper or filtered active subset.
 */
export function computeCutoffSummary(
  questions: ReadonlyArray<{
    id?: string;
    questionId?: string;
    subject?: string;
    examId?: string;
    difficultyLevel?: NumericDifficultyLevel;
    questionCutoff?: number;
    order?: number;
    difficulty?: NumericDifficultyLevel | string;
    questionFormat?: string;
    passageText?: string;
    parts?: unknown;
    stem?: string;
    options?: Record<string, string>;
    sourceClassification?: string;
    irtDifficulty?: number;
    irtDiscrimination?: number;
    guessFloor?: number;
    trapRisk?: number;
    expectedTimeSec?: number;
  }>,
  positiveMarks: number,
  negativePenalty = 0,
  activeSubsetIds?: ReadonlySet<string>,
  options?: {
    allowedDurationSec?: number;
    mode?: CompetitionMode;
    completedAttemptScores?: number[];
    targetPercentile?: number;
  }
): CutoffSummary {
  const byDifficultyLevel: Record<NumericDifficultyLevel, number> = {
    1: 0,
    2: 0,
    3: 0,
    4: 0,
    5: 0,
  };

  let levelSum = 0;
  for (const q of questions) {
    const level = resolveQuestionDifficultyLevel(q);
    byDifficultyLevel[level] += 1;
    levelSum += level;
  }

  const mode = options?.mode ?? 'standard';
  const psychometrics = questions.map((q) => deriveQuestionPsychometrics(q));
  const allowedDurationSec =
    options?.allowedDurationSec ?? getAllowedDurationSecForQuestions(questions, positiveMarks);

  const paper = computePaperCutoffs(psychometrics, {
    positiveMarks,
    negativeMarks: negativePenalty,
    allowedDurationSec,
    mode,
    completedAttemptScores: options?.completedAttemptScores,
    targetPercentile: options?.targetPercentile,
  });

  let liveSum = 0;
  let activeCount = 0;
  for (let i = 0; i < questions.length; i += 1) {
    const key = questions[i].id ?? questions[i].questionId;
    if (!activeSubsetIds || (key !== undefined && activeSubsetIds.has(key))) {
      liveSum += paper.perQuestion[i].questionCutoff;
      activeCount += 1;
    }
  }

  return {
    activeQuestionCount: activeCount,
    liveCutoff: activeSubsetIds ? round2(liveSum) : paper.cutoffs.activeCutoff,
    finalCutoff: paper.cutoffs.activeCutoff,
    maxScore: paper.paperMetrics.maxMarks,
    cutoffPercent: paper.cutoffs.activeCutoffPct,
    averageDifficultyLevel:
      questions.length > 0 ? round2(levelSum / questions.length) : 0,
    byDifficultyLevel,
    positiveMarks: round2(positiveMarks),
    negativePenalty: round2(negativePenalty),
    mode,
    tiers: {
      qualifying: paper.cutoffs.qualifying,
      general: paper.cutoffs.general,
      strictSafe: paper.cutoffs.strictSafe,
      topperBenchmark: paper.cutoffs.topperBenchmark,
    },
    timeCrunchRatio: paper.paperMetrics.timeCrunchRatio,
    timeFactor: paper.paperMetrics.timeFactor,
    totalIdealTimeSec: paper.paperMetrics.totalIdealTimeSec,
    empiricalWeight: paper.paperMetrics.empiricalWeight,
  };
}

/**
 * Returns the exact marking scheme constants for a given question record.
 */
export function getMarkingForQuestion(q: Pick<QuestionRecord, 'subject' | 'examId'>): {
  positiveMarks: number;
  negativePenalty: number;
} {
  if (q.examId === 'cds' || q.subject === 'cds-english') {
    return { positiveMarks: CDS_POS_MARKS, negativePenalty: CDS_NEG_PENALTY };
  }
  return { positiveMarks: CAPF_POS_MARKS, negativePenalty: CAPF_NEG_PENALTY };
}

/**
 * Builds a verified non-fabricated source reference string from existing metadata.
 */
export function deriveSourceRef(q: QuestionRecord): string {
  if (q.sourceRef && q.sourceRef.trim()) return q.sourceRef.trim();
  if (q.ncertRef && q.ncertRef.class && q.ncertRef.chapter) {
    return `${q.ncertRef.class} ${q.ncertRef.subject} · ${q.ncertRef.chapter}`;
  }
  return q.sourceReference || q.audit?.referenceText || 'UPSC Standard Curriculum';
}

/**
 * Attaches non-breaking 3PL IRT psychometric metadata (`irtDifficulty`, `irtDiscrimination`,
 * `guessFloor`, `trapRisk`, `expectedTimeSec`), `strategyTag`, `expectedAccuracyPct`,
 * `expectedSkipPct`, and `questionCutoff` onto a QuestionRecord without removing any existing keys.
 */
export function annotateQuestionWithCutoff(
  q: QuestionRecord,
  timeFactor = 1.0
): QuestionRecord {
  const difficultyLevel = resolveQuestionDifficultyLevel(q);
  const { positiveMarks, negativePenalty } = getMarkingForQuestion(q);
  const psych = deriveQuestionPsychometrics(q);
  const evaluated = evaluateQuestionCutoff(
    psych,
    THETA_BY_MODE.standard,
    positiveMarks,
    negativePenalty,
    timeFactor
  );

  return {
    ...q,
    difficultyLevel,
    questionCutoff: evaluated.questionCutoff,
    cutoffWeight: psych.irtDiscrimination,
    sourceRef: deriveSourceRef(q),
    irtDifficulty: psych.irtDifficulty,
    irtDiscrimination: psych.irtDiscrimination,
    guessFloor: psych.guessFloor,
    trapRisk: psych.trapRisk,
    expectedTimeSec: psych.expectedTimeSec,
    strategyTag: evaluated.strategyTag,
    expectedAccuracyPct: evaluated.expectedAccuracyPct,
    expectedSkipPct: evaluated.expectedSkipPct,
  };
}

/**
 * Annotates an entire question array using its paper-level Time Crunch Factor so every
 * question's stored `questionCutoff` matches `computePaperCutoffs` to the penny.
 */
export function annotatePaperQuestionsWithCutoff(
  questions: QuestionRecord[],
  options?: { allowedDurationSec?: number; mode?: CompetitionMode }
): QuestionRecord[] {
  if (questions.length === 0) return [];
  const { positiveMarks, negativePenalty } = getMarkingForQuestion(questions[0]);
  const psychometrics = questions.map((q) => deriveQuestionPsychometrics(q));
  const allowedDurationSec =
    options?.allowedDurationSec ?? getAllowedDurationSecForQuestions(questions, positiveMarks);
  const paper = computePaperCutoffs(psychometrics, {
    positiveMarks,
    negativeMarks: negativePenalty,
    allowedDurationSec,
    mode: options?.mode ?? 'standard',
  });

  return questions.map((q, idx) => {
    const psych = psychometrics[idx];
    const evalRes = paper.perQuestion[idx];
    return {
      ...q,
      difficultyLevel: resolveQuestionDifficultyLevel(q),
      questionCutoff: evalRes.questionCutoff,
      cutoffWeight: psych.irtDiscrimination,
      sourceRef: deriveSourceRef(q),
      irtDifficulty: psych.irtDifficulty,
      irtDiscrimination: psych.irtDiscrimination,
      guessFloor: psych.guessFloor,
      trapRisk: psych.trapRisk,
      expectedTimeSec: psych.expectedTimeSec,
      strategyTag: evalRes.strategyTag,
      expectedAccuracyPct: evalRes.expectedAccuracyPct,
      expectedSkipPct: evalRes.expectedSkipPct,
    };
  });
}
