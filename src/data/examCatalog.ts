import { getSubjectMeta, normalizePracticeTrackSlug } from './subjects';
import { round2 } from '../lib/scoring';
import {
  computeCutoffSummary,
  computeTestCutoffs,
  deriveQuestionPsychometrics,
  deriveSourceRef,
  resolveQuestionDifficultyLevel,
} from '../lib/cutoffEngine';
import { resolveNcertRefForQuestion } from '../lib/ncertMapping';
import { mapDifficultyToTier } from './subjects';
import type {
  GradedQuizResult,
  OptionKey,
  PracticeTrackSlug,
  QuestionRecord,
  QuestionReviewItem,
  SubjectBreakdownEntry,
  TopicBreakdownEntry,
} from '../types/quiz';

export type ExamCategory = 'all' | 'defence' | 'upsc' | 'ssc' | 'railways' | 'state-psc';

export type CompetitionExamSlug =
  | 'capf-ac'
  | 'cds-english'
  | 'afcat'
  | 'nda-gat'
  | 'upsc-cse'
  | 'ssc-cgl'
  | 'ssc-chsl'
  | 'rrb-ntpc'
  | 'state-psc';

export interface ExamMarkingScheme {
  positiveMarks: number;
  negativePenalty: number;
  unansweredMarks: number;
  label: string;
}

export interface ExamCatalogEntry {
  slug: CompetitionExamSlug;
  name: string;
  shortName: string;
  body: string;
  category: Exclude<ExamCategory, 'all'>;
  categoryLabel: string;
  coverageMode: 'dedicated-bank' | 'shared-syllabus';
  coverageLabel: string;
  description: string;
  mockQuestionCount: number;
  mockDurationMin: number;
  markingScheme: ExamMarkingScheme;
  subjects: readonly PracticeTrackSlug[];
  subjectWeights: Partial<Record<PracticeTrackSlug, number>>;
  dedicatedExamId?: 'capf' | 'cds';
  hasDescriptivePaper?: boolean;
  accentHex: string;
}

export interface ExamCatalogEntryWithPool extends ExamCatalogEntry {
  questionPoolCount: number;
}

export interface CompetitionMockAttemptRecord {
  id: string;
  examSlug: CompetitionExamSlug;
  examName: string;
  seed: number;
  planDay?: number;
  intensity?: 'tough' | 'standard';
  totalQuestions: number;
  attemptedCount: number;
  correctCount: number;
  incorrectCount: number;
  unansweredCount: number;
  score: number;
  maxScore: number;
  accuracyPct: number;
  markingLabel: string;
  submittedAt: string;
}

export const EXAM_CATEGORIES: ReadonlyArray<{ id: ExamCategory; label: string }> = [
  { id: 'all', label: 'All Exams' },
  { id: 'defence', label: 'Defence' },
  { id: 'upsc', label: 'UPSC' },
  { id: 'ssc', label: 'SSC' },
  { id: 'railways', label: 'Railways' },
  { id: 'state-psc', label: 'State PSC' },
] as const;

export const EXAM_CATALOG: readonly ExamCatalogEntry[] = [
  {
    slug: 'capf-ac',
    name: 'UPSC CAPF (AC)',
    shortName: 'CAPF (AC)',
    body: 'UPSC',
    category: 'defence',
    categoryLabel: 'Defence',
    coverageMode: 'dedicated-bank',
    coverageLabel: '50-day full series · Paper I & II',
    description:
      'Complete Paper I objective plan across Mental Ability, General Science, Polity & Economy, History, and Geography plus the Paper II descriptive writing studio.',
    mockQuestionCount: 20,
    mockDurationMin: 20,
    markingScheme: {
      positiveMarks: 2,
      negativePenalty: 2 / 3,
      unansweredMarks: 0,
      label: '+2.00 correct · −0.67 incorrect · 0 skipped',
    },
    subjects: ['mental-ability', 'general-science', 'polity-economy', 'history', 'geography'],
    subjectWeights: {
      'mental-ability': 4,
      'general-science': 4,
      'polity-economy': 4,
      history: 4,
      geography: 4,
    },
    dedicatedExamId: 'capf',
    hasDescriptivePaper: true,
    accentHex: '#254D34',
  },
  {
    slug: 'cds-english',
    name: 'UPSC CDS · English',
    shortName: 'CDS English',
    body: 'UPSC',
    category: 'defence',
    categoryLabel: 'Defence',
    coverageMode: 'dedicated-bank',
    coverageLabel: '50-day full series · 13 formats',
    description:
      'Focused daily English practice covering spotting errors, sentence improvement, vocabulary, idioms, PQRS/S1–S6 ordering, cloze passages, and reading comprehension.',
    mockQuestionCount: 20,
    mockDurationMin: 20,
    markingScheme: {
      positiveMarks: 100 / 120,
      negativePenalty: 100 / 360,
      unansweredMarks: 0,
      label: '+0.83 correct · −0.28 incorrect · 0 skipped',
    },
    subjects: ['cds-english'],
    subjectWeights: {
      'cds-english': 20,
    },
    dedicatedExamId: 'cds',
    accentHex: '#264962',
  },
  {
    slug: 'afcat',
    name: 'AFCAT (IAF) Practice',
    shortName: 'AFCAT',
    body: 'Indian Air Force',
    category: 'defence',
    categoryLabel: 'Defence',
    coverageMode: 'shared-syllabus',
    coverageLabel: 'Shared syllabus mock · +3 / −1',
    description:
      'Timed mixed objective sets built from verified reasoning, English, general science, history, geography, and polity questions using the AFCAT marking scheme.',
    mockQuestionCount: 20,
    mockDurationMin: 16,
    markingScheme: {
      positiveMarks: 3,
      negativePenalty: 1,
      unansweredMarks: 0,
      label: '+3.00 correct · −1.00 incorrect · 0 skipped',
    },
    subjects: ['mental-ability', 'cds-english', 'general-science', 'history', 'geography', 'polity-economy'],
    subjectWeights: {
      'mental-ability': 5,
      'cds-english': 5,
      'general-science': 3,
      history: 3,
      geography: 2,
      'polity-economy': 2,
    },
    accentHex: '#1D4ED8',
  },
  {
    slug: 'nda-gat',
    name: 'NDA & NA · GAT Practice',
    shortName: 'NDA GAT',
    body: 'UPSC',
    category: 'defence',
    categoryLabel: 'Defence',
    coverageMode: 'shared-syllabus',
    coverageLabel: 'Shared syllabus mock · +4 / −1.33',
    description:
      'General Ability Test practice blending English usage with physics-chemistry-biology, Indian history, geography, and polity under NDA negative marking.',
    mockQuestionCount: 20,
    mockDurationMin: 20,
    markingScheme: {
      positiveMarks: 4,
      negativePenalty: 4 / 3,
      unansweredMarks: 0,
      label: '+4.00 correct · −1.33 incorrect · 0 skipped',
    },
    subjects: ['cds-english', 'general-science', 'history', 'geography', 'polity-economy'],
    subjectWeights: {
      'cds-english': 6,
      'general-science': 5,
      history: 3,
      geography: 3,
      'polity-economy': 3,
    },
    accentHex: '#3730A3',
  },
  {
    slug: 'upsc-cse',
    name: 'UPSC CSE Prelims · GS',
    shortName: 'UPSC CSE',
    body: 'UPSC',
    category: 'upsc',
    categoryLabel: 'UPSC',
    coverageMode: 'shared-syllabus',
    coverageLabel: 'Shared syllabus mock · +2 / −0.67',
    description:
      'Core General Studies foundation sets across Constitution & Economy, Modern/Ancient History, Indian & World Geography, and Science & Environment.',
    mockQuestionCount: 20,
    mockDurationMin: 24,
    markingScheme: {
      positiveMarks: 2,
      negativePenalty: 2 / 3,
      unansweredMarks: 0,
      label: '+2.00 correct · −0.67 incorrect · 0 skipped',
    },
    subjects: ['polity-economy', 'history', 'geography', 'general-science'],
    subjectWeights: {
      'polity-economy': 6,
      history: 5,
      geography: 5,
      'general-science': 4,
    },
    accentHex: '#4C1D95',
  },
  {
    slug: 'ssc-cgl',
    name: 'SSC CGL · Tier I',
    shortName: 'SSC CGL',
    body: 'SSC',
    category: 'ssc',
    categoryLabel: 'SSC',
    coverageMode: 'shared-syllabus',
    coverageLabel: 'Shared syllabus mock · +2 / −0.50',
    description:
      'Fast-paced Tier I objective practice combining reasoning & quant, English comprehension, general science, history, geography, and polity.',
    mockQuestionCount: 20,
    mockDurationMin: 12,
    markingScheme: {
      positiveMarks: 2,
      negativePenalty: 0.5,
      unansweredMarks: 0,
      label: '+2.00 correct · −0.50 incorrect · 0 skipped',
    },
    subjects: ['mental-ability', 'cds-english', 'general-science', 'polity-economy', 'history', 'geography'],
    subjectWeights: {
      'mental-ability': 6,
      'cds-english': 5,
      'general-science': 3,
      'polity-economy': 2,
      history: 2,
      geography: 2,
    },
    accentHex: '#9A3412',
  },
  {
    slug: 'ssc-chsl',
    name: 'SSC CHSL · Tier I',
    shortName: 'SSC CHSL',
    body: 'SSC',
    category: 'ssc',
    categoryLabel: 'SSC',
    coverageMode: 'shared-syllabus',
    coverageLabel: 'Shared syllabus mock · +2 / −0.50',
    description:
      'Sprint mock tests covering reasoning, English grammar & vocabulary, everyday science, and general awareness under SSC Tier I negative marking.',
    mockQuestionCount: 20,
    mockDurationMin: 12,
    markingScheme: {
      positiveMarks: 2,
      negativePenalty: 0.5,
      unansweredMarks: 0,
      label: '+2.00 correct · −0.50 incorrect · 0 skipped',
    },
    subjects: ['mental-ability', 'cds-english', 'general-science', 'history', 'geography', 'polity-economy'],
    subjectWeights: {
      'mental-ability': 5,
      'cds-english': 6,
      'general-science': 3,
      history: 2,
      geography: 2,
      'polity-economy': 2,
    },
    accentHex: '#B45309',
  },
  {
    slug: 'rrb-ntpc',
    name: 'RRB NTPC · CBT 1',
    shortName: 'RRB NTPC',
    body: 'Railways (RRB)',
    category: 'railways',
    categoryLabel: 'Railways',
    coverageMode: 'shared-syllabus',
    coverageLabel: 'Shared syllabus mock · +1 / −0.33',
    description:
      'General Awareness, Science, and Mental Ability CBT 1 practice tests scored with the official Railway Recruitment Board one-third penalty.',
    mockQuestionCount: 20,
    mockDurationMin: 18,
    markingScheme: {
      positiveMarks: 1,
      negativePenalty: 1 / 3,
      unansweredMarks: 0,
      label: '+1.00 correct · −0.33 incorrect · 0 skipped',
    },
    subjects: ['mental-ability', 'general-science', 'history', 'geography', 'polity-economy'],
    subjectWeights: {
      'mental-ability': 6,
      'general-science': 6,
      history: 3,
      geography: 3,
      'polity-economy': 2,
    },
    accentHex: '#0F766E',
  },
  {
    slug: 'state-psc',
    name: 'State PSC Prelims · GS',
    shortName: 'State PSC',
    body: 'State PSCs',
    category: 'state-psc',
    categoryLabel: 'State PSC',
    coverageMode: 'shared-syllabus',
    coverageLabel: 'Shared syllabus mock · +1 / −0.33',
    description:
      'Balanced General Studies sets designed for UPPSC, BPSC, MPPSC, RAS, and other state civil service preliminary exams using shared NCERT-linked topics.',
    mockQuestionCount: 20,
    mockDurationMin: 20,
    markingScheme: {
      positiveMarks: 1,
      negativePenalty: 1 / 3,
      unansweredMarks: 0,
      label: '+1.00 correct · −0.33 incorrect · 0 skipped',
    },
    subjects: ['polity-economy', 'history', 'geography', 'general-science'],
    subjectWeights: {
      'polity-economy': 5,
      history: 5,
      geography: 5,
      'general-science': 5,
    },
    accentHex: '#475569',
  },
] as const;

export const COMPETITION_EXAM_SLUGS: readonly CompetitionExamSlug[] = EXAM_CATALOG.map(
  (e) => e.slug
);

const EXAM_CATALOG_MAP = new Map<CompetitionExamSlug, ExamCatalogEntry>(
  EXAM_CATALOG.map((entry) => [entry.slug, entry])
);

export function getExamCatalogEntry(slug: string): ExamCatalogEntry | null {
  return EXAM_CATALOG_MAP.get(slug as CompetitionExamSlug) ?? null;
}

export function getExamCatalogWithPoolCounts(
  allQuestions: readonly QuestionRecord[]
): ExamCatalogEntryWithPool[] {
  const countsBySubject = new Map<PracticeTrackSlug, number>();
  for (const q of allQuestions) {
    const subj = normalizePracticeTrackSlug(q.subject);
    countsBySubject.set(subj, (countsBySubject.get(subj) ?? 0) + 1);
  }
  return EXAM_CATALOG.map((entry) => ({
    ...entry,
    questionPoolCount: entry.subjects.reduce(
      (sum, subj) => sum + (countsBySubject.get(subj) ?? 0),
      0
    ),
  }));
}

export function filterExamCatalog<T extends ExamCatalogEntry>(
  entries: readonly T[],
  filters: { category: ExamCategory; query: string }
): T[] {
  const needle = filters.query.trim().toLowerCase();
  return entries.filter((entry) => {
    if (filters.category !== 'all' && entry.category !== filters.category) {
      return false;
    }
    if (!needle) return true;
    const subjectNames = entry.subjects
      .map((s) => `${getSubjectMeta(s).name} ${getSubjectMeta(s).shortName}`)
      .join(' ');
    const haystack = `${entry.name} ${entry.shortName} ${entry.body} ${entry.categoryLabel} ${entry.description} ${subjectNames}`.toLowerCase();
    return haystack.includes(needle);
  });
}

function mulberry32(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffleWithSeed<T>(items: readonly T[], rand: () => number): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rand() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

/**
 * Deterministically builds a balanced competition mock test strictly from verified
 * bank questions matching the selected exam's subject blueprint, with zero duplicates.
 */
export function buildCompetitionMockQuestions(
  exam: ExamCatalogEntry,
  allQuestions: readonly QuestionRecord[],
  seed: number = 1001,
  requestedCount?: number
): QuestionRecord[] {
  const targetCount = Math.max(
    5,
    Math.min(25, Math.trunc(requestedCount ?? exam.mockQuestionCount))
  );
  const rand = mulberry32(Number.isFinite(seed) && seed > 0 ? Math.trunc(seed) : 1001);

  const bySubject = new Map<PracticeTrackSlug, QuestionRecord[]>();
  for (const subj of exam.subjects) {
    bySubject.set(subj, []);
  }
  for (const q of allQuestions) {
    const subj = normalizePracticeTrackSlug(q.subject);
    const bucket = bySubject.get(subj);
    if (bucket) bucket.push(q);
  }

  const picked: QuestionRecord[] = [];
  const usedIds = new Set<string>();

  // 1. Fulfill subject blueprint weights proportionally
  const weightSum = exam.subjects.reduce(
    (sum, subj) => sum + (exam.subjectWeights[subj] ?? 1),
    0
  );
  for (const subj of exam.subjects) {
    const weight = exam.subjectWeights[subj] ?? 1;
    const desired = Math.max(1, Math.round((weight / Math.max(1, weightSum)) * targetCount));
    const pool = shuffleWithSeed(bySubject.get(subj) ?? [], rand);
    let added = 0;
    for (const q of pool) {
      if (picked.length >= targetCount || added >= desired) break;
      if (usedIds.has(q.id)) continue;
      usedIds.add(q.id);
      picked.push(q);
      added += 1;
    }
  }

  // 2. Top up or trim cleanly to exact targetCount
  if (picked.length < targetCount) {
    const fallbackPool = shuffleWithSeed(
      exam.subjects.flatMap((subj) => bySubject.get(subj) ?? []),
      rand
    );
    for (const q of fallbackPool) {
      if (picked.length >= targetCount) break;
      if (usedIds.has(q.id)) continue;
      usedIds.add(q.id);
      picked.push(q);
    }
  }

  // Group by subject order for clean Testbook-style sectional navigation
  const subjectOrder = new Map(exam.subjects.map((subj, idx) => [subj, idx]));
  return picked
    .slice(0, targetCount)
    .sort(
      (a, b) =>
        (subjectOrder.get(normalizePracticeTrackSlug(a.subject)) ?? 99) -
          (subjectOrder.get(normalizePracticeTrackSlug(b.subject)) ?? 99) ||
        a.id.localeCompare(b.id)
    );
}

/**
 * Authoritatively grades a competition mock session using that exam's exact official
 * marking scheme (+3/-1, +4/-1.33, +2/-0.50, +1/-0.33, etc.) and computes 3PL IRT cutoffs.
 */
export function gradeCompetitionMockSession(
  exam: ExamCatalogEntry,
  questions: readonly QuestionRecord[],
  answers: Record<string, OptionKey | null | undefined>,
  gradedAtIso: string = new Date().toISOString()
): GradedQuizResult {
  const seenIds = new Set<string>();
  const uniqueQuestions = questions.filter((q) => {
    if (!q || !q.id || seenIds.has(q.id)) return false;
    seenIds.add(q.id);
    return true;
  });

  const { positiveMarks, negativePenalty, unansweredMarks, label } = exam.markingScheme;
  const testCutoffs = computeTestCutoffs(uniqueQuestions, positiveMarks, negativePenalty);

  let correctCount = 0;
  let incorrectCount = 0;
  let unansweredCount = 0;

  const subjectMap = new Map<
    PracticeTrackSlug,
    { total: number; attempted: number; correct: number; incorrect: number; unanswered: number }
  >();
  const topicMap = new Map<
    string,
    { subject: PracticeTrackSlug; topic: string; attempted: number; correct: number; incorrect: number }
  >();

  const reviews: QuestionReviewItem[] = uniqueQuestions.map((q, idx) => {
    const rawSelected = Object.prototype.hasOwnProperty.call(answers, q.id)
      ? answers[q.id]
      : null;
    const selectedOption: OptionKey | null =
      rawSelected === 'A' || rawSelected === 'B' || rawSelected === 'C' || rawSelected === 'D'
        ? rawSelected
        : null;

    const isUnanswered = selectedOption === null;
    const isCorrect = !isUnanswered && selectedOption === q.correctOption;
    const normalizedSubject = normalizePracticeTrackSlug(q.subject);
    const ncertRef = resolveNcertRefForQuestion(q);

    let marksAwarded = unansweredMarks;
    if (isCorrect) {
      correctCount += 1;
      marksAwarded = positiveMarks;
    } else if (!isUnanswered) {
      incorrectCount += 1;
      marksAwarded = -negativePenalty;
    } else {
      unansweredCount += 1;
    }

    const subj = subjectMap.get(normalizedSubject) ?? {
      total: 0,
      attempted: 0,
      correct: 0,
      incorrect: 0,
      unanswered: 0,
    };
    subj.total += 1;
    if (isUnanswered) {
      subj.unanswered += 1;
    } else {
      subj.attempted += 1;
      if (isCorrect) subj.correct += 1;
      else subj.incorrect += 1;
    }
    subjectMap.set(normalizedSubject, subj);

    if (!isUnanswered) {
      const topicKey = `${normalizedSubject}::${q.topic}`;
      const t = topicMap.get(topicKey) ?? {
        subject: normalizedSubject,
        topic: q.topic,
        attempted: 0,
        correct: 0,
        incorrect: 0,
      };
      t.attempted += 1;
      if (isCorrect) t.correct += 1;
      else t.incorrect += 1;
      topicMap.set(topicKey, t);
    }

    const difficultyLevel = resolveQuestionDifficultyLevel(q);
    const psych = deriveQuestionPsychometrics(q);
    const perQCutoff = testCutoffs.perQuestion[idx];
    const questionCutoff = perQCutoff?.questionCutoff ?? q.questionCutoff ?? 0;

    return {
      questionId: q.id,
      order: idx + 1,
      ...(q.examId ? { examId: q.examId } : {}),
      subject: normalizedSubject,
      subtopic: q.subtopic,
      topic: q.topic,
      difficulty: q.difficulty,
      difficultyTier: q.difficultyTier ?? mapDifficultyToTier(q.difficulty),
      difficultyLevel,
      questionCutoff,
      cutoffWeight: psych.irtDiscrimination,
      cumulativeCutoff: perQCutoff?.cumulativeCutoffAtThisQuestion,
      sourceRef: deriveSourceRef(q),
      irtDifficulty: psych.irtDifficulty,
      irtDiscrimination: psych.irtDiscrimination,
      guessFloor: psych.guessFloor,
      trapRisk: psych.trapRisk,
      expectedTimeSec: psych.expectedTimeSec,
      strategyTag: perQCutoff?.strategyTag ?? q.strategyTag,
      expectedAccuracyPct: perQCutoff?.expectedAccuracyPct ?? q.expectedAccuracyPct,
      expectedSkipPct: perQCutoff?.expectedSkipPct ?? q.expectedSkipPct,
      sourceClassification: q.sourceClassification,
      sourceYear: q.sourceYear,
      pyqYear: q.pyqYear ?? q.sourceYear,
      ...(q.examCycle !== undefined ? { examCycle: q.examCycle } : {}),
      sourceReference: q.sourceReference,
      verificationStatus: q.verificationStatus,
      referenceText: q.audit.referenceText,
      ncertRef,
      ...(q.questionFormat ? { questionFormat: q.questionFormat } : {}),
      ...(q.highlightText ? { highlightText: q.highlightText } : {}),
      ...(q.passageId ? { passageId: q.passageId } : {}),
      ...(q.passageTitle ? { passageTitle: q.passageTitle } : {}),
      ...(q.passageText ? { passageText: q.passageText } : {}),
      ...(q.parts ? { parts: { ...q.parts } } : {}),
      ...(q.s1 ? { s1: q.s1 } : {}),
      ...(q.s6 ? { s6: q.s6 } : {}),
      stem: q.stem,
      options: { ...q.options },
      selectedOption,
      correctOption: q.correctOption,
      isCorrect,
      isUnanswered,
      marksAwarded: round2(marksAwarded),
      explanation: q.explanation,
    };
  });

  const attemptedCount = correctCount + incorrectCount;
  const rawScore = correctCount * positiveMarks - incorrectCount * negativePenalty;
  const score = round2(rawScore);
  const maxScore = round2(uniqueQuestions.length * positiveMarks);
  const accuracyPct = attemptedCount > 0 ? round2((correctCount / attemptedCount) * 100) : 0;

  const subjectBreakdown: SubjectBreakdownEntry[] = exam.subjects
    .filter((slug) => subjectMap.has(slug))
    .map((subject) => {
      const stats = subjectMap.get(subject)!;
      const netScore = round2(stats.correct * positiveMarks - stats.incorrect * negativePenalty);
      return {
        subject,
        ...stats,
        accuracyPct: stats.attempted > 0 ? round2((stats.correct / stats.attempted) * 100) : 0,
        netScore,
      };
    });

  const topicBreakdown: TopicBreakdownEntry[] = Array.from(topicMap.values()).map((t) => ({
    ...t,
    accuracyPct: t.attempted > 0 ? round2((t.correct / t.attempted) * 100) : 0,
  }));

  const cutoffSummary = computeCutoffSummary(uniqueQuestions, positiveMarks, negativePenalty);

  return {
    day: 0,
    examId: exam.dedicatedExamId === 'cds' ? 'cds' : 'capf',
    practiceSubject: exam.subjects[0],
    sessionLabel: `${exam.shortName} · Mock Test`,
    totalQuestions: uniqueQuestions.length,
    attemptedCount,
    correctCount,
    incorrectCount,
    unansweredCount,
    score,
    maxScore,
    liveCutoff: cutoffSummary.liveCutoff,
    finalCutoff: cutoffSummary.finalCutoff,
    cutoffPercent: testCutoffs.cutoffPercent,
    cutoffTiers: testCutoffs.tiers,
    cutoffSummary,
    accuracyPct,
    markingScheme: {
      correctMarks: round2(positiveMarks),
      negativePenalty: round2(negativePenalty),
      unansweredMarks,
      label,
    },
    subjectBreakdown,
    topicBreakdown,
    reviews,
    gradedAt: gradedAtIso,
  };
}
