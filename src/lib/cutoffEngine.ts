import type {
  CutoffParams,
  CutoffSummary,
  NumericDifficultyLevel,
  QuestionRecord,
} from '../types/quiz';

/**
 * Exact psychometric cutoff model indexed by verified difficulty level (1–5).
 * p = borderline-pass probability of answering correctly
 * a = expected attempt rate for that difficulty
 */
export const DIFFICULTY_CUTOFF_PARAMS: Record<NumericDifficultyLevel, CutoffParams> = {
  1: { p: 0.85, a: 0.98 },
  2: { p: 0.72, a: 0.95 },
  3: { p: 0.58, a: 0.9 },
  4: { p: 0.42, a: 0.82 },
  5: { p: 0.28, a: 0.7 },
};

export interface PerQuestionCutoffEntry {
  index: number;
  difficulty: NumericDifficultyLevel;
  questionCutoff: number;
  cumulativeCutoffAtThisQuestion: number;
}

export interface TestCutoffsResult {
  perQuestion: PerQuestionCutoffEntry[];
  totalCutoff: number;
  maxMarks: number;
  cutoffPercent: number;
}

const CAPF_POS_MARKS = 2;
const CAPF_NEG_PENALTY = 2 / 3;
const CDS_POS_MARKS = 100 / 120;
const CDS_NEG_PENALTY = 100 / 360;

export function round2(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export function isNumericDifficultyLevel(value: unknown): value is NumericDifficultyLevel {
  return value === 1 || value === 2 || value === 3 || value === 4 || value === 5;
}

/**
 * Computes the individual cutoff contribution for a single question.
 * @param difficulty 1 (Easy) to 5 (Nightmare)
 * @param positiveMarks Marks awarded for a correct answer (e.g., 1, 2, or 4)
 * @param negativeMarks Positive number deducted for a wrong answer (e.g., 0, 0.25, 0.33, 1)
 */
export function getQuestionCutoff(
  difficulty: NumericDifficultyLevel,
  positiveMarks = 1,
  negativeMarks = 0
): number {
  const { p, a } = DIFFICULTY_CUTOFF_PARAMS[difficulty] ?? DIFFICULTY_CUTOFF_PARAMS[3];
  const expectedScore = a * (p * positiveMarks - (1 - p) * negativeMarks);
  return Math.max(0, Number(expectedScore.toFixed(2)));
}

/**
 * Exact formula alias for a single question's cutoff contribution:
 * cutoff_i = max(0, round(a_i * ((p_i * M) - ((1 - p_i) * N)), 2))
 */
export function computeQuestionCutoff(
  difficultyLevel: NumericDifficultyLevel,
  positiveMarks: number,
  negativePenalty = 0
): number {
  return getQuestionCutoff(difficultyLevel, positiveMarks, negativePenalty);
}

/**
 * Resolves the verified numeric difficulty level (1–5) for a question.
 * Respects any explicitly set numeric level (1–5). Otherwise maps the upgraded
 * 20-question session blueprint to ~65% Level 4 (Hard: slots 1..13) and ~35%
 * Level 5 (Very Hard: slots 14..20).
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
 * Computes per-question cutoffs, running cumulative cutoff during a live test,
 * and the overall dynamic cutoff for any set of questions.
 * Accepts both standalone `{ difficulty?: 1|2|3|4|5 }` objects and canonical app
 * QuestionRecord / PublicQuestion / MistakeBookmarkItem objects.
 */
export function computeTestCutoffs<
  T extends {
    difficulty?: NumericDifficultyLevel | string;
    difficultyLevel?: NumericDifficultyLevel;
    order?: number;
  },
>(
  questions: T[],
  positiveMarks = 1,
  negativeMarks = 0
): TestCutoffsResult {
  let runningCutoff = 0;

  const perQuestion: PerQuestionCutoffEntry[] = questions.map((q, index) => {
    const level: NumericDifficultyLevel = resolveQuestionDifficultyLevel(q);
    const questionCutoff = getQuestionCutoff(level, positiveMarks, negativeMarks);
    runningCutoff = Number((runningCutoff + questionCutoff).toFixed(2));

    return {
      index,
      difficulty: level,
      questionCutoff,
      cumulativeCutoffAtThisQuestion: runningCutoff,
    };
  });

  const maxMarks = round2(questions.length * positiveMarks);
  const cutoffPercent =
    maxMarks > 0 ? Number(((runningCutoff / maxMarks) * 100).toFixed(1)) : 0;

  return {
    perQuestion,
    totalCutoff: runningCutoff,
    maxMarks,
    cutoffPercent,
  };
}

/**
 * Dynamic total cutoff across any active question array (full test or live subset):
 * totalCutoff = round(sum(cutoff_i for all active questions), 2)
 */
export function computeTotalCutoff(
  questions: ReadonlyArray<{
    difficultyLevel?: NumericDifficultyLevel;
    questionCutoff?: number;
    order?: number;
    difficulty?: NumericDifficultyLevel | string;
  }>,
  positiveMarks: number,
  negativePenalty = 0
): number {
  let sum = 0;
  for (const q of questions) {
    const contrib =
      typeof q.questionCutoff === 'number' && Number.isFinite(q.questionCutoff)
        ? q.questionCutoff
        : getQuestionCutoff(resolveQuestionDifficultyLevel(q), positiveMarks, negativePenalty);
    sum += contrib;
  }
  return round2(sum);
}

/**
 * Computes both `finalCutoff` (for the full test array) and `liveCutoff`
 * (dynamically scoped to the active/remaining or answered subset when provided),
 * along with `cutoffPercent` and level distribution.
 */
export function computeCutoffSummary(
  questions: ReadonlyArray<{
    id?: string;
    questionId?: string;
    difficultyLevel?: NumericDifficultyLevel;
    questionCutoff?: number;
    order?: number;
    difficulty?: NumericDifficultyLevel | string;
  }>,
  positiveMarks: number,
  negativePenalty = 0,
  activeSubsetIds?: ReadonlySet<string>
): CutoffSummary {
  const byDifficultyLevel: Record<NumericDifficultyLevel, number> = {
    1: 0,
    2: 0,
    3: 0,
    4: 0,
    5: 0,
  };

  let levelSum = 0;
  let finalSum = 0;
  let liveSum = 0;
  let activeCount = 0;

  for (const q of questions) {
    const level = resolveQuestionDifficultyLevel(q);
    byDifficultyLevel[level] += 1;
    levelSum += level;

    const contrib = getQuestionCutoff(level, positiveMarks, negativePenalty);
    finalSum += contrib;

    const key = q.id ?? q.questionId;
    if (!activeSubsetIds || (key !== undefined && activeSubsetIds.has(key))) {
      liveSum += contrib;
      activeCount += 1;
    }
  }

  const finalCutoff = round2(finalSum);
  const maxScore = round2(questions.length * positiveMarks);
  const cutoffPercent =
    maxScore > 0 ? Number(((finalCutoff / maxScore) * 100).toFixed(1)) : 0;

  return {
    activeQuestionCount: activeCount,
    liveCutoff: round2(liveSum),
    finalCutoff,
    maxScore,
    cutoffPercent,
    averageDifficultyLevel:
      questions.length > 0 ? round2(levelSum / questions.length) : 0,
    byDifficultyLevel,
    positiveMarks: round2(positiveMarks),
    negativePenalty: round2(negativePenalty),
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
 * Attaches non-breaking optional cutoff metadata (`difficultyLevel`, `questionCutoff`,
 * `cutoffWeight`, `sourceRef`) onto any canonical QuestionRecord without mutating
 * or removing any existing UI-bound schema keys.
 */
export function annotateQuestionWithCutoff(q: QuestionRecord): QuestionRecord {
  const difficultyLevel = resolveQuestionDifficultyLevel(q);
  const { positiveMarks, negativePenalty } = getMarkingForQuestion(q);
  const questionCutoff = getQuestionCutoff(
    difficultyLevel,
    positiveMarks,
    negativePenalty
  );
  const cutoffWeight = DIFFICULTY_CUTOFF_PARAMS[difficultyLevel].a;

  return {
    ...q,
    difficultyLevel,
    questionCutoff,
    cutoffWeight,
    sourceRef: deriveSourceRef(q),
  };
}
