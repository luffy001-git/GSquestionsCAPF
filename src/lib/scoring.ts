import {
  ALLOWED_SUBJECTS,
  type DifficultyLevel,
  type DailySessionDraft,
  type DayProgressSummary,
  type GradedQuizResult,
  type NcertRef,
  type OptionKey,
  type PublicQuestion,
  type QuestionRecord,
  type QuestionReviewItem,
  type ScienceSubject,
  type SourceClassification,
  type StoredQuizAttempt,
  type SubjectBreakdownEntry,
  type TopicBreakdownEntry,
  type UserProgressMetrics,
} from '../types/quiz';
import { resolveNcertRefForQuestion } from './ncertMapping';

// Verified UPSC CAPF (Assistant Commandants) Paper-I Marking Scheme:
// 125 questions = 250 marks (+2 marks per correct answer; 1/3rd negative marking = -2/3 mark per wrong answer; 0 for unanswered)
export const CAPF_CORRECT_MARKS = 2;
export const CAPF_NEGATIVE_PENALTY = 2 / 3;
export const CAPF_UNANSWERED_MARKS = 0;

export const CAPF_MARKING_SCHEME_INFO = {
  examName: 'UPSC CAPF (AC) Paper I',
  correctMarks: CAPF_CORRECT_MARKS,
  negativePenalty: Number(CAPF_NEGATIVE_PENALTY.toFixed(2)),
  unansweredMarks: CAPF_UNANSWERED_MARKS,
  sessionMaxMarks: 40,
  ruleSummary:
    '+2.00 marks per correct response · −0.67 (1/3rd) penalty per incorrect response · 0 for unattempted',
};

export function round2(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export function expectedDifficultyForOrder(order: number): DifficultyLevel {
  if (order >= 1 && order <= 5) return 'Basic';
  if (order >= 6 && order <= 12) return 'Standard';
  if (order >= 13 && order <= 17) return 'Advanced';
  return 'Challenging';
}

export function stripQuestionForClient(q: QuestionRecord): PublicQuestion {
  return {
    id: q.id,
    day: q.day,
    order: q.order,
    subject: q.subject,
    topic: q.topic,
    difficulty: q.difficulty,
    sourceClassification: q.sourceClassification,
    sourceYear: q.sourceYear,
    sourceReference: q.sourceReference,
    verificationStatus: q.verificationStatus,
    stem: q.stem,
    options: { ...q.options },
  };
}

export function gradeSession(
  questions: QuestionRecord[],
  answers: Record<string, OptionKey | null | undefined>,
  gradedAtIso: string = new Date().toISOString()
): GradedQuizResult {
  const sorted = [...questions].sort((a, b) => a.order - b.order);
  let correctCount = 0;
  let incorrectCount = 0;
  let unansweredCount = 0;

  const subjectMap = new Map<
    ScienceSubject,
    { total: number; attempted: number; correct: number; incorrect: number; unanswered: number }
  >();
  const topicMap = new Map<
    string,
    {
      subject: ScienceSubject;
      topic: string;
      attempted: number;
      correct: number;
      incorrect: number;
      ncertRef?: NcertRef;
    }
  >();

  const reviews: QuestionReviewItem[] = sorted.map((q) => {
    const rawSelected = answers[q.id];
    const selectedOption: OptionKey | null =
      rawSelected === 'A' || rawSelected === 'B' || rawSelected === 'C' || rawSelected === 'D'
        ? rawSelected
        : null;

    const isUnanswered = selectedOption === null;
    const isCorrect = !isUnanswered && selectedOption === q.correctOption;
    const ncertRef = resolveNcertRefForQuestion(q);

    let marksAwarded = CAPF_UNANSWERED_MARKS;
    if (isCorrect) {
      correctCount += 1;
      marksAwarded = CAPF_CORRECT_MARKS;
    } else if (!isUnanswered) {
      incorrectCount += 1;
      marksAwarded = -CAPF_NEGATIVE_PENALTY;
    } else {
      unansweredCount += 1;
    }

    const subj = subjectMap.get(q.subject) ?? {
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
    subjectMap.set(q.subject, subj);

    if (!isUnanswered) {
      const topicKey = `${q.subject}::${q.topic}`;
      const t = topicMap.get(topicKey) ?? {
        subject: q.subject,
        topic: q.topic,
        attempted: 0,
        correct: 0,
        incorrect: 0,
        ncertRef,
      };
      t.attempted += 1;
      if (isCorrect) t.correct += 1;
      else t.incorrect += 1;
      topicMap.set(topicKey, t);
    }

    return {
      questionId: q.id,
      order: q.order,
      subject: q.subject,
      topic: q.topic,
      difficulty: q.difficulty,
      sourceClassification: q.sourceClassification,
      sourceYear: q.sourceYear,
      sourceReference: q.sourceReference,
      verificationStatus: q.verificationStatus,
      referenceText: q.audit.referenceText,
      ncertRef,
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
  const rawScore = correctCount * CAPF_CORRECT_MARKS - incorrectCount * CAPF_NEGATIVE_PENALTY;
  const score = round2(rawScore);
  const maxScore = sorted.length * CAPF_CORRECT_MARKS;
  const accuracyPct = attemptedCount > 0 ? round2((correctCount / attemptedCount) * 100) : 0;

  const subjectBreakdown: SubjectBreakdownEntry[] = Array.from(subjectMap.entries()).map(
    ([subject, stats]) => ({
      subject,
      ...stats,
      accuracyPct: stats.attempted > 0 ? round2((stats.correct / stats.attempted) * 100) : 0,
    })
  );

  const topicBreakdown: TopicBreakdownEntry[] = Array.from(topicMap.values()).map((t) => ({
    ...t,
    accuracyPct: t.attempted > 0 ? round2((t.correct / t.attempted) * 100) : 0,
  }));

  return {
    day: sorted[0]?.day ?? 1,
    totalQuestions: sorted.length,
    attemptedCount,
    correctCount,
    incorrectCount,
    unansweredCount,
    score,
    maxScore,
    accuracyPct,
    markingScheme: {
      correctMarks: CAPF_CORRECT_MARKS,
      negativePenalty: round2(CAPF_NEGATIVE_PENALTY),
      unansweredMarks: CAPF_UNANSWERED_MARKS,
      label: CAPF_MARKING_SCHEME_INFO.ruleSummary,
    },
    subjectBreakdown,
    topicBreakdown,
    reviews,
    gradedAt: gradedAtIso,
  };
}

function toUtcDateKey(isoDate: string): string {
  const d = new Date(isoDate);
  if (Number.isNaN(d.getTime())) return '';
  return d.toISOString().slice(0, 10);
}

export function calculateCurrentStreak(
  dateKeys: string[],
  todayIso: string = new Date().toISOString()
): number {
  const uniqueSorted = Array.from(new Set(dateKeys.filter(Boolean))).sort().reverse();
  if (uniqueSorted.length === 0) return 0;

  const todayKey = toUtcDateKey(todayIso);
  const todayDate = new Date(`${todayKey}T00:00:00.000Z`);
  const yesterdayDate = new Date(todayDate.getTime() - 86_400_000);
  const yesterdayKey = yesterdayDate.toISOString().slice(0, 10);

  if (uniqueSorted[0] !== todayKey && uniqueSorted[0] !== yesterdayKey) {
    return 0;
  }

  let streak = 1;
  let prevTime = new Date(`${uniqueSorted[0]}T00:00:00.000Z`).getTime();

  for (let i = 1; i < uniqueSorted.length; i += 1) {
    const currTime = new Date(`${uniqueSorted[i]}T00:00:00.000Z`).getTime();
    const diffDays = Math.round((prevTime - currTime) / 86_400_000);
    if (diffDays === 1) {
      streak += 1;
      prevTime = currTime;
    } else if (diffDays > 1) {
      break;
    }
  }

  return streak;
}

export function computeUserProgress(
  attempts: StoredQuizAttempt[],
  drafts: Record<number, DailySessionDraft>,
  totalDays: number = 50,
  nowIso: string = new Date().toISOString()
): UserProgressMetrics {
  const sortedAttempts = [...attempts].sort(
    (a, b) => new Date(a.submittedAt).getTime() - new Date(b.submittedAt).getTime()
  );

  let totalQuestionsAttempted = 0;
  let totalCorrect = 0;
  let totalIncorrect = 0;
  let totalUnanswered = 0;
  let totalScoreSum = 0;

  const subjectAgg = new Map<
    ScienceSubject,
    { total: number; attempted: number; correct: number; incorrect: number; unanswered: number }
  >();
  const topicAgg = new Map<
    string,
    { subject: ScienceSubject; topic: string; attempted: number; correct: number; incorrect: number }
  >();
  const attemptsByDay = new Map<number, StoredQuizAttempt[]>();
  const studyDateKeys: string[] = [];

  for (const att of sortedAttempts) {
    totalQuestionsAttempted += att.attemptedCount;
    totalCorrect += att.correctCount;
    totalIncorrect += att.incorrectCount;
    totalUnanswered += att.unansweredCount;
    totalScoreSum += att.score;

    const dk = toUtcDateKey(att.submittedAt);
    if (dk) studyDateKeys.push(dk);

    const list = attemptsByDay.get(att.day) ?? [];
    list.push(att);
    attemptsByDay.set(att.day, list);

    for (const sb of att.subjectBreakdown ?? []) {
      const existing = subjectAgg.get(sb.subject) ?? {
        total: 0,
        attempted: 0,
        correct: 0,
        incorrect: 0,
        unanswered: 0,
      };
      existing.total += sb.total;
      existing.attempted += sb.attempted;
      existing.correct += sb.correct;
      existing.incorrect += sb.incorrect;
      existing.unanswered += sb.unanswered;
      subjectAgg.set(sb.subject, existing);
    }

    for (const tb of att.topicBreakdown ?? []) {
      const key = `${tb.subject}::${tb.topic}`;
      const existing = topicAgg.get(key) ?? {
        subject: tb.subject,
        topic: tb.topic,
        attempted: 0,
        correct: 0,
        incorrect: 0,
      };
      existing.attempted += tb.attempted;
      existing.correct += tb.correct;
      existing.incorrect += tb.incorrect;
      topicAgg.set(key, existing);
    }
  }

  const daySummaries: Record<number, DayProgressSummary> = {};
  let completedDaysCount = 0;
  let inProgressDaysCount = 0;

  for (let day = 1; day <= totalDays; day += 1) {
    const dayAttempts = attemptsByDay.get(day) ?? [];
    const draft = drafts[day];
    const draftAnsweredCount = draft
      ? Object.values(draft.answers).filter((v) => v !== null && v !== undefined).length
      : 0;

    let status: DayProgressSummary['status'] = 'Not started';
    if (dayAttempts.length > 0) {
      status = 'Completed';
      completedDaysCount += 1;
    } else if (draftAnsweredCount > 0) {
      status = 'In progress';
      inProgressDaysCount += 1;
    }

    const bestScore =
      dayAttempts.length > 0 ? Math.max(...dayAttempts.map((a) => a.score)) : null;
    const bestAccuracyPct =
      dayAttempts.length > 0 ? Math.max(...dayAttempts.map((a) => a.accuracyPct)) : null;

    daySummaries[day] = {
      day,
      status,
      attemptCount: dayAttempts.length,
      firstAttempt: dayAttempts[0] ?? null,
      latestAttempt: dayAttempts[dayAttempts.length - 1] ?? null,
      bestScore,
      bestAccuracyPct,
      draftAnsweredCount,
    };
  }

  const subjectStats: SubjectBreakdownEntry[] = ALLOWED_SUBJECTS.map((subject) => {
    const agg = subjectAgg.get(subject) ?? {
      total: 0,
      attempted: 0,
      correct: 0,
      incorrect: 0,
      unanswered: 0,
    };
    return {
      subject,
      ...agg,
      accuracyPct: agg.attempted > 0 ? round2((agg.correct / agg.attempted) * 100) : 0,
    };
  }).filter((s) => s.total > 0);

  const weakTopics: TopicBreakdownEntry[] = Array.from(topicAgg.values())
    .map((t) => ({
      ...t,
      accuracyPct: t.attempted > 0 ? round2((t.correct / t.attempted) * 100) : 0,
    }))
    .filter((t) => t.incorrect > 0 || t.accuracyPct < 80)
    .sort((a, b) => a.accuracyPct - b.accuracyPct || b.incorrect - a.incorrect)
    .slice(0, 12);

  const historicalTrend = sortedAttempts.map((att) => ({
    label: `D${att.day}${att.attemptNumber > 1 ? ` · #${att.attemptNumber}` : ''}`,
    day: att.day,
    attemptNumber: att.attemptNumber,
    score: att.score,
    accuracyPct: att.accuracyPct,
    submittedAt: att.submittedAt,
  }));

  const uniqueStudyDays = new Set(studyDateKeys);

  return {
    totalAttempts: sortedAttempts.length,
    completedDaysCount,
    inProgressDaysCount,
    totalQuestionsAttempted,
    totalCorrect,
    totalIncorrect,
    totalUnanswered,
    overallAccuracyPct:
      totalQuestionsAttempted > 0 ? round2((totalCorrect / totalQuestionsAttempted) * 100) : 0,
    averageScore: sortedAttempts.length > 0 ? round2(totalScoreSum / sortedAttempts.length) : 0,
    currentStreakDays: calculateCurrentStreak(studyDateKeys, nowIso),
    totalStudyDays: uniqueStudyDays.size,
    subjectStats,
    weakTopics,
    historicalTrend,
    daySummaries,
  };
}

export interface BankAuditReport {
  totalQuestions: number;
  verifiedCount: number;
  duplicateIds: string[];
  duplicateStems: string[];
  invalidScopeIds: string[];
  difficultyCurveIssues: string[];
  optionIssues: string[];
  pyqCitationIssues: string[];
  incompleteReadyDays: number[];
  isClean: boolean;
}

function normalizeStem(stem: string): string {
  return stem
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export function auditQuestionBank(questions: QuestionRecord[]): BankAuditReport {
  const seenIds = new Set<string>();
  const seenStems = new Set<string>();
  const duplicateIds: string[] = [];
  const duplicateStems: string[] = [];
  const invalidScopeIds: string[] = [];
  const difficultyCurveIssues: string[] = [];
  const optionIssues: string[] = [];
  const pyqCitationIssues: string[] = [];
  const byDay = new Map<number, QuestionRecord[]>();

  let verifiedCount = 0;

  for (const q of questions) {
    if (seenIds.has(q.id)) duplicateIds.push(q.id);
    seenIds.add(q.id);

    const norm = normalizeStem(q.stem);
    if (seenStems.has(norm)) duplicateStems.push(q.id);
    seenStems.add(norm);

    if (!ALLOWED_SUBJECTS.includes(q.subject)) {
      invalidScopeIds.push(q.id);
    }

    const expectedDiff = expectedDifficultyForOrder(q.order);
    if (q.difficulty !== expectedDiff) {
      difficultyCurveIssues.push(
        `${q.id} (Day ${q.day} Q${q.order}): expected ${expectedDiff}, got ${q.difficulty}`
      );
    }

    const optValues = [q.options.A, q.options.B, q.options.C, q.options.D].map((s) =>
      s.trim().toLowerCase()
    );
    const uniqueOpts = new Set(optValues.filter(Boolean));
    if (uniqueOpts.size !== 4 || !['A', 'B', 'C', 'D'].includes(q.correctOption)) {
      optionIssues.push(q.id);
    }

    if (
      q.sourceClassification === 'Exact PYQ' &&
      (!q.sourceYear || !q.sourceReference.toUpperCase().includes('CAPF'))
    ) {
      pyqCitationIssues.push(q.id);
    }

    if (q.verificationStatus === 'Verified') verifiedCount += 1;

    const list = byDay.get(q.day) ?? [];
    list.push(q);
    byDay.set(q.day, list);
  }

  const incompleteReadyDays: number[] = [];
  for (const [day, list] of byDay.entries()) {
    const orders = new Set(list.map((q) => q.order));
    if (list.length !== 20 || orders.size !== 20) {
      incompleteReadyDays.push(day);
    }
  }

  const isClean =
    duplicateIds.length === 0 &&
    duplicateStems.length === 0 &&
    invalidScopeIds.length === 0 &&
    difficultyCurveIssues.length === 0 &&
    optionIssues.length === 0 &&
    pyqCitationIssues.length === 0 &&
    incompleteReadyDays.length === 0;

  return {
    totalQuestions: questions.length,
    verifiedCount,
    duplicateIds,
    duplicateStems,
    invalidScopeIds,
    difficultyCurveIssues,
    optionIssues,
    pyqCitationIssues,
    incompleteReadyDays,
    isClean,
  };
}

export function buildSourceCounts(
  questions: QuestionRecord[]
): Record<SourceClassification, number> {
  const counts: Record<SourceClassification, number> = {
    'Exact PYQ': 0,
    'PYQ-based variation': 0,
    'Frequently tested concept': 0,
    'Supplementary practice': 0,
  };
  for (const q of questions) {
    counts[q.sourceClassification] += 1;
  }
  return counts;
}
