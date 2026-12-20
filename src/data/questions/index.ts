import {
  PAPER_ONE_SUBJECT_SLUGS,
  type BankSummaryResponse,
  type DayCurriculumBlueprint,
  type DifficultyLevel,
  type LegacyQuestionSeed,
  type PaperOneSubjectSlug,
  type QuestionRecord,
} from '../../types/quiz';
import {
  CAPF_CORRECT_MARKS,
  CAPF_MARKING_SCHEME_INFO,
  CAPF_NEGATIVE_PENALTY,
  auditQuestionBank,
  buildSourceCounts,
  round2,
} from '../../lib/scoring';
import {
  annotatePaperQuestionsWithCutoff,
  computeCutoffSummary,
} from '../../lib/cutoffEngine';
import { resolveNcertRefForQuestion } from '../../lib/ncertMapping';
import { shuffleEntireQuestionBank } from '../../lib/optionShuffler';
import { mapDifficultyToTier } from '../subjects';
import { buildSubjectBlueprints, makeSessionKey } from '../subjectCurricula';
import { compileMentalAbilityBank } from '../bank/mentalAbilityEngine';
import { compileSubjectQuestionBank } from '../bank/questionCompiler';
import { POLITY_ECONOMY_FACTS } from '../bank/polityEconomyFacts';
import { HISTORY_FACTS } from '../bank/historyFacts';
import { GEOGRAPHY_FACTS } from '../bank/geographyFacts';
import { GENERAL_SCIENCE_FACTS } from '../bank/generalScienceFacts';
import { DAYS_01_02_QUESTIONS } from './days01_02';
import { DAYS_03_04_QUESTIONS } from './days03_04';
import { DAYS_05_06_QUESTIONS } from './days05_06';
import { DAYS_07_08_QUESTIONS } from './days07_08';
import { DAYS_09_10_QUESTIONS } from './days09_10';
import { DAYS_11_13_PAPER1_QUESTIONS } from './days11_13_paper1';

function normalizeStem(stem: string): string {
  return stem.trim().toLowerCase().replace(/\s+/g, ' ');
}

function migrateLegacyScienceQuestion(seed: LegacyQuestionSeed): QuestionRecord {
  const base: QuestionRecord = {
    ...seed,
    subject: 'general-science',
    subtopic: seed.subject,
    difficultyTier: mapDifficultyToTier(seed.difficulty),
    pyqYear: seed.sourceYear,
  };
  return {
    ...base,
    ncertRef: resolveNcertRefForQuestion(base),
  };
}

// 1. Preserve ALL 200 existing General Science Days 1–10 hand-crafted verified questions verbatim
const LEGACY_SCIENCE_QUESTIONS: LegacyQuestionSeed[] = [
  ...DAYS_01_02_QUESTIONS,
  ...DAYS_03_04_QUESTIONS,
  ...DAYS_05_06_QUESTIONS,
  ...DAYS_07_08_QUESTIONS,
  ...DAYS_09_10_QUESTIONS,
];

const GENERAL_SCIENCE_DAYS_01_10: QuestionRecord[] = LEGACY_SCIENCE_QUESTIONS.map(
  migrateLegacyScienceQuestion
);

// 2. Normalize existing 60 hand-crafted multi-subject CAPF PYQs so each slots into its official subject track
const HANDCRAFTED_PAPER1_PYQS: QuestionRecord[] = DAYS_11_13_PAPER1_QUESTIONS.map((q) => {
  const isNonPyq =
    q.sourceClassification !== 'Exact PYQ' && q.sourceClassification !== 'PYQ-based variation';
  const refHasYear = /\b(200\d|201\d|202[0-5])\b/.test(q.sourceReference);
  const resolvedClassification =
    isNonPyq && refHasYear && q.sourceYear ? 'PYQ-based variation' : q.sourceClassification;
  const resolvedYear =
    resolvedClassification === 'Exact PYQ' || resolvedClassification === 'PYQ-based variation'
      ? (q.pyqYear ?? q.sourceYear ?? null)
      : null;

  return {
    ...q,
    sourceClassification: resolvedClassification,
    sourceYear: resolvedYear,
    pyqYear: resolvedYear,
    difficultyTier: q.difficultyTier ?? mapDifficultyToTier(q.difficulty),
    ncertRef: resolveNcertRefForQuestion(q),
  };
});

const GS_EXISTING_STEMS = new Set<string>(
  GENERAL_SCIENCE_DAYS_01_10.map((q) => normalizeStem(q.stem))
);

// 3. Build complete, continuous Day 1..50 × 20 Qs = 1,000 Qs for EVERY ONE of the 5 subjects (5,000 total)
const MENTAL_ABILITY_QUESTIONS: QuestionRecord[] = compileMentalAbilityBank(
  HANDCRAFTED_PAPER1_PYQS.filter((q) => q.subject === 'mental-ability')
);

const GENERAL_SCIENCE_DAYS_11_50: QuestionRecord[] = compileSubjectQuestionBank({
  subject: 'general-science',
  facts: GENERAL_SCIENCE_FACTS,
  handcraftedPyqs: HANDCRAFTED_PAPER1_PYQS.filter((q) => q.subject === 'general-science'),
  startDay: 11,
  endDay: 50,
  existingStems: GS_EXISTING_STEMS,
});

const GENERAL_SCIENCE_QUESTIONS: QuestionRecord[] = [
  ...GENERAL_SCIENCE_DAYS_01_10,
  ...GENERAL_SCIENCE_DAYS_11_50,
];

const POLITY_ECONOMY_QUESTIONS: QuestionRecord[] = compileSubjectQuestionBank({
  subject: 'polity-economy',
  facts: POLITY_ECONOMY_FACTS,
  handcraftedPyqs: HANDCRAFTED_PAPER1_PYQS.filter((q) => q.subject === 'polity-economy'),
  startDay: 1,
  endDay: 50,
});

const HISTORY_QUESTIONS: QuestionRecord[] = compileSubjectQuestionBank({
  subject: 'history',
  facts: HISTORY_FACTS,
  handcraftedPyqs: HANDCRAFTED_PAPER1_PYQS.filter((q) => q.subject === 'history'),
  startDay: 1,
  endDay: 50,
});

const GEOGRAPHY_QUESTIONS: QuestionRecord[] = compileSubjectQuestionBank({
  subject: 'geography',
  facts: GEOGRAPHY_FACTS,
  handcraftedPyqs: HANDCRAFTED_PAPER1_PYQS.filter((q) => q.subject === 'geography'),
  startDay: 1,
  endDay: 50,
});

const SHUFFLED_CAPF_QUESTIONS: QuestionRecord[] = shuffleEntireQuestionBank([
  ...MENTAL_ABILITY_QUESTIONS,
  ...GENERAL_SCIENCE_QUESTIONS,
  ...POLITY_ECONOMY_QUESTIONS,
  ...HISTORY_QUESTIONS,
  ...GEOGRAPHY_QUESTIONS,
]);

const GROUPED_BY_DAY = new Map<string, QuestionRecord[]>();
for (const q of SHUFFLED_CAPF_QUESTIONS) {
  const key = makeSessionKey(q.subject, q.day);
  const arr = GROUPED_BY_DAY.get(key) ?? [];
  arr.push(q);
  GROUPED_BY_DAY.set(key, arr);
}

export const ALL_VERIFIED_QUESTIONS: QuestionRecord[] = [];
for (const list of GROUPED_BY_DAY.values()) {
  list.sort((a, b) => a.order - b.order);
  ALL_VERIFIED_QUESTIONS.push(...annotatePaperQuestionsWithCutoff(list));
}

const QUESTIONS_BY_SUBJECT_DAY = new Map<string, QuestionRecord[]>();
const QUESTIONS_BY_SUBJECT = new Map<PaperOneSubjectSlug, QuestionRecord[]>();
const QUESTION_BY_ID = new Map<string, QuestionRecord>();

for (const slug of PAPER_ONE_SUBJECT_SLUGS) {
  QUESTIONS_BY_SUBJECT.set(slug, []);
}

for (const q of ALL_VERIFIED_QUESTIONS) {
  QUESTION_BY_ID.set(q.id, q);

  const key = makeSessionKey(q.subject, q.day);
  const sdArr = QUESTIONS_BY_SUBJECT_DAY.get(key) ?? [];
  sdArr.push(q);
  QUESTIONS_BY_SUBJECT_DAY.set(key, sdArr);

  if (q.subject !== 'cds-english') {
    const subjArr = QUESTIONS_BY_SUBJECT.get(q.subject) ?? [];
    subjArr.push(q);
    QUESTIONS_BY_SUBJECT.set(q.subject, subjArr);
  }
}

for (const [key, list] of QUESTIONS_BY_SUBJECT_DAY.entries()) {
  list.sort((a, b) => a.order - b.order);
  QUESTIONS_BY_SUBJECT_DAY.set(key, list);
}

export function getQuestionById(id: string): QuestionRecord | undefined {
  return QUESTION_BY_ID.get(id);
}

/**
 * Primary 5×50 accessor: returns the exact 20 difficulty-graded verified questions
 * for any (subject, day) pair where subject ∈ 5 official Paper-I subjects and day ∈ 1..50.
 */
export function getQuestionsForSubjectDay(
  subject: PaperOneSubjectSlug,
  day: number
): QuestionRecord[] {
  return QUESTIONS_BY_SUBJECT_DAY.get(makeSessionKey(subject, day)) ?? [];
}

/**
 * Backward-compatible accessor (defaults to General Science when subject is omitted).
 */
export function getQuestionsForDay(
  day: number,
  subject: PaperOneSubjectSlug = 'general-science'
): QuestionRecord[] {
  return getQuestionsForSubjectDay(subject, day);
}

/**
 * Returns up to `limit` (default 20) difficulty-graded questions for a subject (Day 1 set).
 */
export function getQuestionsForSubject(
  subject: PaperOneSubjectSlug,
  limit = 20
): QuestionRecord[] {
  const dayOne = getQuestionsForSubjectDay(subject, 1);
  if (dayOne.length >= limit) {
    return dayOne.slice(0, limit).map((q, idx) => ({ ...q, order: idx + 1 }));
  }
  const pool = QUESTIONS_BY_SUBJECT.get(subject) ?? [];
  return pool.slice(0, limit).map((q, idx) => ({ ...q, order: idx + 1 }));
}

export function getVerifiedCountBySubjectDay(
  subject: PaperOneSubjectSlug
): Record<number, number> {
  const counts: Record<number, number> = {};
  for (let day = 1; day <= 50; day += 1) {
    counts[day] = getQuestionsForSubjectDay(subject, day).length;
  }
  return counts;
}

export function getSubjectBlueprints(
  subject: PaperOneSubjectSlug
): DayCurriculumBlueprint[] {
  return buildSubjectBlueprints(subject, getVerifiedCountBySubjectDay(subject));
}

export function getAllSubjectBlueprints(): Record<
  PaperOneSubjectSlug,
  DayCurriculumBlueprint[]
> {
  return PAPER_ONE_SUBJECT_SLUGS.reduce(
    (acc, slug) => {
      acc[slug] = getSubjectBlueprints(slug);
      return acc;
    },
    {} as Record<PaperOneSubjectSlug, DayCurriculumBlueprint[]>
  );
}

export function getFiftyDayBlueprints(
  subject: PaperOneSubjectSlug = 'general-science'
): DayCurriculumBlueprint[] {
  return getSubjectBlueprints(subject);
}

export function getBankSummary(): BankSummaryResponse {
  const auditReport = auditQuestionBank(ALL_VERIFIED_QUESTIONS);
  const allBlueprints = getAllSubjectBlueprints();
  let readyDaysCount = 0;
  for (const slug of PAPER_ONE_SUBJECT_SLUGS) {
    readyDaysCount += allBlueprints[slug].filter((b) => b.status === 'Ready').length;
  }

  const bySubject = PAPER_ONE_SUBJECT_SLUGS.reduce(
    (acc, subj) => {
      acc[subj] = 0;
      return acc;
    },
    {} as Record<PaperOneSubjectSlug, number>
  );

  const byDifficulty: Record<DifficultyLevel, number> = {
    Basic: 0,
    Standard: 0,
    Advanced: 0,
    Challenging: 0,
  };

  for (const q of ALL_VERIFIED_QUESTIONS) {
    if (q.subject !== 'cds-english') {
      bySubject[q.subject] += 1;
    }
    byDifficulty[q.difficulty] += 1;
  }

  const totalDays = 50 * PAPER_ONE_SUBJECT_SLUGS.length; // 250 subject-days
  const totalTargetSlots = totalDays * 20; // 5,000 questions

  const bankCutoff = computeCutoffSummary(
    ALL_VERIFIED_QUESTIONS,
    CAPF_CORRECT_MARKS,
    CAPF_NEGATIVE_PENALTY
  );
  const capfPerQuestionAvg =
    ALL_VERIFIED_QUESTIONS.length > 0
      ? round2(bankCutoff.finalCutoff / ALL_VERIFIED_QUESTIONS.length)
      : 0;
  const capfSessionCutoffAvg =
    totalDays > 0 ? round2(bankCutoff.finalCutoff / totalDays) : 0;

  return {
    totalTargetSlots,
    totalDays,
    questionsPerDay: 20,
    verifiedQuestionsCount: auditReport.verifiedCount,
    readyDaysCount,
    pendingDaysCount: totalDays - readyDaysCount,
    pendingSlotsCount: Math.max(0, totalTargetSlots - auditReport.verifiedCount),
    bySubject,
    bySourceClassification: buildSourceCounts(ALL_VERIFIED_QUESTIONS),
    byDifficulty,
    markingScheme: CAPF_MARKING_SCHEME_INFO,
    cutoffSummary: {
      byDifficultyLevel: bankCutoff.byDifficultyLevel,
      capfSessionCutoffAvg,
      capfPerQuestionAvg,
      totalBankCutoff: bankCutoff.finalCutoff,
    },
    auditSummary: {
      duplicateCount: auditReport.duplicateIds.length + auditReport.duplicateStems.length,
      invalidScopeCount: auditReport.invalidScopeIds.length,
      difficultyCurveValid: auditReport.difficultyCurveIssues.length === 0,
      lastAuditedAt: '2026-12-20',
    },
  };
}
