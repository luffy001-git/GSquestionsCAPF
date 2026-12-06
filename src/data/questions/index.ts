import {
  ALLOWED_SUBJECTS,
  type BankSummaryResponse,
  type DayCurriculumBlueprint,
  type DifficultyLevel,
  type QuestionRecord,
  type ScienceSubject,
} from '../../types/quiz';
import {
  CAPF_MARKING_SCHEME_INFO,
  auditQuestionBank,
  buildSourceCounts,
} from '../../lib/scoring';
import { resolveNcertRefForQuestion } from '../../lib/ncertMapping';
import { buildFiftyDayBlueprints } from '../curriculum';
import { DAYS_01_02_QUESTIONS } from './days01_02';
import { DAYS_03_04_QUESTIONS } from './days03_04';
import { DAYS_05_06_QUESTIONS } from './days05_06';
import { DAYS_07_08_QUESTIONS } from './days07_08';
import { DAYS_09_10_QUESTIONS } from './days09_10';

const RAW_VERIFIED_QUESTIONS: QuestionRecord[] = [
  ...DAYS_01_02_QUESTIONS,
  ...DAYS_03_04_QUESTIONS,
  ...DAYS_05_06_QUESTIONS,
  ...DAYS_07_08_QUESTIONS,
  ...DAYS_09_10_QUESTIONS,
];

export const ALL_VERIFIED_QUESTIONS: QuestionRecord[] = RAW_VERIFIED_QUESTIONS.map((q) => ({
  ...q,
  ncertRef: resolveNcertRefForQuestion(q),
}));

const QUESTIONS_BY_DAY = new Map<number, QuestionRecord[]>();
for (const q of ALL_VERIFIED_QUESTIONS) {
  const arr = QUESTIONS_BY_DAY.get(q.day) ?? [];
  arr.push(q);
  QUESTIONS_BY_DAY.set(q.day, arr);
}
for (const [day, list] of QUESTIONS_BY_DAY.entries()) {
  list.sort((a, b) => a.order - b.order);
  QUESTIONS_BY_DAY.set(day, list);
}

export function getQuestionsForDay(day: number): QuestionRecord[] {
  return QUESTIONS_BY_DAY.get(day) ?? [];
}

export function getVerifiedCountByDay(): Record<number, number> {
  const counts: Record<number, number> = {};
  for (let day = 1; day <= 50; day += 1) {
    counts[day] = QUESTIONS_BY_DAY.get(day)?.length ?? 0;
  }
  return counts;
}

export function getFiftyDayBlueprints(): DayCurriculumBlueprint[] {
  return buildFiftyDayBlueprints(getVerifiedCountByDay());
}

export function getBankSummary(): BankSummaryResponse {
  const auditReport = auditQuestionBank(ALL_VERIFIED_QUESTIONS);
  const blueprints = getFiftyDayBlueprints();
  const readyDaysCount = blueprints.filter((b) => b.status === 'Ready').length;

  const bySubject = ALLOWED_SUBJECTS.reduce(
    (acc, subj) => {
      acc[subj] = 0;
      return acc;
    },
    {} as Record<ScienceSubject, number>
  );

  const byDifficulty: Record<DifficultyLevel, number> = {
    Basic: 0,
    Standard: 0,
    Advanced: 0,
    Challenging: 0,
  };

  for (const q of ALL_VERIFIED_QUESTIONS) {
    bySubject[q.subject] += 1;
    byDifficulty[q.difficulty] += 1;
  }

  return {
    totalTargetSlots: 1000,
    totalDays: 50,
    questionsPerDay: 20,
    verifiedQuestionsCount: auditReport.verifiedCount,
    readyDaysCount,
    pendingDaysCount: 50 - readyDaysCount,
    pendingSlotsCount: 1000 - auditReport.verifiedCount,
    bySubject,
    bySourceClassification: buildSourceCounts(ALL_VERIFIED_QUESTIONS),
    byDifficulty,
    markingScheme: CAPF_MARKING_SCHEME_INFO,
    auditSummary: {
      duplicateCount: auditReport.duplicateIds.length + auditReport.duplicateStems.length,
      invalidScopeCount: auditReport.invalidScopeIds.length,
      difficultyCurveValid: auditReport.difficultyCurveIssues.length === 0,
      lastAuditedAt: '2026-12-03',
    },
  };
}
