import {
  ALLOWED_SUBJECTS,
  type DifficultyLevel,
  type DailySessionDraft,
  type DayProgressSummary,
  type GradedQuizResult,
  type NcertRef,
  type OptionKey,
  type PaperOneSubjectSlug,
  type PublicQuestion,
  type QuestionRecord,
  type QuestionReviewItem,
  type SourceClassification,
  type StoredQuizAttempt,
  type SubjectBreakdownEntry,
  type TopicBreakdownEntry,
  type UserProgressMetrics,
} from '../types/quiz';
import { getSubjectMeta, mapDifficultyToTier, normalizeSubjectSlug } from '../data/subjects';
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
    subtopic: q.subtopic,
    topic: q.topic,
    difficulty: q.difficulty,
    difficultyTier: q.difficultyTier ?? mapDifficultyToTier(q.difficulty),
    sourceClassification: q.sourceClassification,
    sourceYear: q.sourceYear,
    pyqYear: q.pyqYear ?? q.sourceYear,
    sourceReference: q.sourceReference,
    verificationStatus: q.verificationStatus,
    stem: q.stem,
    options: { ...q.options },
  };
}

export interface GradeSessionOptions {
  dayOverride?: number;
  practiceSubject?: PaperOneSubjectSlug;
  sessionLabel?: string;
}

export function gradeSession(
  questions: QuestionRecord[],
  answers: Record<string, OptionKey | null | undefined>,
  gradedAtIso: string = new Date().toISOString(),
  options?: GradeSessionOptions
): GradedQuizResult {
  const sorted = [...questions].sort((a, b) => a.order - b.order);
  let correctCount = 0;
  let incorrectCount = 0;
  let unansweredCount = 0;

  const subjectMap = new Map<
    PaperOneSubjectSlug,
    { total: number; attempted: number; correct: number; incorrect: number; unanswered: number }
  >();
  const topicMap = new Map<
    string,
    {
      subject: PaperOneSubjectSlug;
      topic: string;
      attempted: number;
      correct: number;
      incorrect: number;
      ncertRef?: NcertRef;
    }
  >();

  const reviews: QuestionReviewItem[] = sorted.map((q, idx) => {
    const rawSelected = answers[q.id];
    const selectedOption: OptionKey | null =
      rawSelected === 'A' || rawSelected === 'B' || rawSelected === 'C' || rawSelected === 'D'
        ? rawSelected
        : null;

    const isUnanswered = selectedOption === null;
    const isCorrect = !isUnanswered && selectedOption === q.correctOption;
    const ncertRef = resolveNcertRefForQuestion(q);
    const normalizedSubject = normalizeSubjectSlug(q.subject);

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
        ncertRef,
      };
      t.attempted += 1;
      if (isCorrect) t.correct += 1;
      else t.incorrect += 1;
      topicMap.set(topicKey, t);
    }

    return {
      questionId: q.id,
      order: options?.practiceSubject ? idx + 1 : q.order,
      subject: normalizedSubject,
      subtopic: q.subtopic,
      topic: q.topic,
      difficulty: q.difficulty,
      difficultyTier: q.difficultyTier ?? mapDifficultyToTier(q.difficulty),
      sourceClassification: q.sourceClassification,
      sourceYear: q.sourceYear,
      pyqYear: q.pyqYear ?? q.sourceYear,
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

  const subjectBreakdown: SubjectBreakdownEntry[] = ALLOWED_SUBJECTS.filter((slug) =>
    subjectMap.has(slug)
  ).map((subject) => {
    const stats = subjectMap.get(subject)!;
    const netScore = round2(
      stats.correct * CAPF_CORRECT_MARKS - stats.incorrect * CAPF_NEGATIVE_PENALTY
    );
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

  return {
    day: options?.dayOverride !== undefined ? options.dayOverride : (sorted[0]?.day ?? 1),
    ...(options?.practiceSubject ? { practiceSubject: options.practiceSubject } : {}),
    ...(options?.sessionLabel ? { sessionLabel: options.sessionLabel } : {}),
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

function resolveAttemptSubject(att: StoredQuizAttempt): PaperOneSubjectSlug {
  if (att.practiceSubject && ALLOWED_SUBJECTS.includes(att.practiceSubject)) {
    return att.practiceSubject;
  }
  const idMatch = att.id?.match(
    /^att-(mental-ability|general-science|polity-economy|history|geography)-d\d+/
  );
  if (idMatch && ALLOWED_SUBJECTS.includes(idMatch[1] as PaperOneSubjectSlug)) {
    return idMatch[1] as PaperOneSubjectSlug;
  }
  if (att.subjectBreakdown && att.subjectBreakdown.length === 1) {
    return normalizeSubjectSlug(String(att.subjectBreakdown[0].subject));
  }
  return 'general-science';
}

export function computeUserProgress(
  attempts: StoredQuizAttempt[],
  drafts: Record<string | number, DailySessionDraft>,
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
    PaperOneSubjectSlug,
    { total: number; attempted: number; correct: number; incorrect: number; unanswered: number }
  >();
  const topicAgg = new Map<
    string,
    { subject: PaperOneSubjectSlug; topic: string; attempted: number; correct: number; incorrect: number }
  >();
  const attemptsBySubjectDay = new Map<string, StoredQuizAttempt[]>();
  const studyDateKeys: string[] = [];

  for (const att of sortedAttempts) {
    totalQuestionsAttempted += att.attemptedCount;
    totalCorrect += att.correctCount;
    totalIncorrect += att.incorrectCount;
    totalUnanswered += att.unansweredCount;
    totalScoreSum += att.score;

    const dk = toUtcDateKey(att.submittedAt);
    if (dk) studyDateKeys.push(dk);

    const resolvedSubject = resolveAttemptSubject(att);
    if (att.day >= 1 && att.day <= totalDays) {
      const key = `${resolvedSubject}::${att.day}`;
      const list = attemptsBySubjectDay.get(key) ?? [];
      list.push(att);
      attemptsBySubjectDay.set(key, list);
    }

    for (const sb of att.subjectBreakdown ?? []) {
      const normalizedSubject = normalizeSubjectSlug(String(sb.subject));
      const existing = subjectAgg.get(normalizedSubject) ?? {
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
      subjectAgg.set(normalizedSubject, existing);
    }

    for (const tb of att.topicBreakdown ?? []) {
      const normalizedSubject = normalizeSubjectSlug(String(tb.subject));
      const key = `${normalizedSubject}::${tb.topic}`;
      const existing = topicAgg.get(key) ?? {
        subject: normalizedSubject,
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

  // Normalize drafts map so both `${subject}::${day}` and legacy numeric keys work seamlessly
  const normalizedDrafts = new Map<string, DailySessionDraft>();
  for (const [rawKey, draft] of Object.entries(drafts)) {
    if (!draft) continue;
    if (/^\d+$/.test(rawKey)) {
      const subj = draft.subject ?? 'general-science';
      normalizedDrafts.set(`${subj}::${draft.day}`, draft);
    } else if (rawKey.includes('::')) {
      normalizedDrafts.set(rawKey, draft);
    } else {
      const subj = draft.subject ?? 'general-science';
      normalizedDrafts.set(`${subj}::${draft.day}`, draft);
    }
  }

  const subjectDaySummaries = {} as Record<PaperOneSubjectSlug, Record<number, DayProgressSummary>>;
  const subjectCompletedDays = {} as Record<PaperOneSubjectSlug, number>;
  const subjectInProgressDays = {} as Record<PaperOneSubjectSlug, number>;

  let completedDaysCount = 0;
  let inProgressDaysCount = 0;

  for (const subject of ALLOWED_SUBJECTS) {
    const mapForSubject: Record<number, DayProgressSummary> = {};
    let subjCompleted = 0;
    let subjInProgress = 0;

    for (let day = 1; day <= totalDays; day += 1) {
      const key = `${subject}::${day}`;
      const dayAttempts = attemptsBySubjectDay.get(key) ?? [];
      const draft = normalizedDrafts.get(key);
      const draftAnsweredCount = draft
        ? Object.values(draft.answers).filter((v) => v !== null && v !== undefined).length
        : 0;

      let status: DayProgressSummary['status'] = 'Not started';
      if (dayAttempts.length > 0) {
        status = 'Completed';
        subjCompleted += 1;
        completedDaysCount += 1;
      } else if (draftAnsweredCount > 0) {
        status = 'In progress';
        subjInProgress += 1;
        inProgressDaysCount += 1;
      }

      const bestScore =
        dayAttempts.length > 0 ? Math.max(...dayAttempts.map((a) => a.score)) : null;
      const bestAccuracyPct =
        dayAttempts.length > 0 ? Math.max(...dayAttempts.map((a) => a.accuracyPct)) : null;

      mapForSubject[day] = {
        day,
        subject,
        status,
        attemptCount: dayAttempts.length,
        firstAttempt: dayAttempts[0] ?? null,
        latestAttempt: dayAttempts[dayAttempts.length - 1] ?? null,
        bestScore,
        bestAccuracyPct,
        draftAnsweredCount,
      };
    }

    subjectDaySummaries[subject] = mapForSubject;
    subjectCompletedDays[subject] = subjCompleted;
    subjectInProgressDays[subject] = subjInProgress;
  }

  const daySummaries = subjectDaySummaries['general-science'];

  // Return all 5 Paper-I subjects so analytics always present complete syllabus coverage
  const subjectStats: SubjectBreakdownEntry[] = ALLOWED_SUBJECTS.map((subject) => {
    const agg = subjectAgg.get(subject) ?? {
      total: 0,
      attempted: 0,
      correct: 0,
      incorrect: 0,
      unanswered: 0,
    };
    const netScore = round2(
      agg.correct * CAPF_CORRECT_MARKS - agg.incorrect * CAPF_NEGATIVE_PENALTY
    );
    return {
      subject,
      ...agg,
      accuracyPct: agg.attempted > 0 ? round2((agg.correct / agg.attempted) * 100) : 0,
      netScore,
    };
  });

  const weakTopics: TopicBreakdownEntry[] = Array.from(topicAgg.values())
    .map((t) => ({
      ...t,
      accuracyPct: t.attempted > 0 ? round2((t.correct / t.attempted) * 100) : 0,
    }))
    .filter((t) => t.incorrect > 0 || t.accuracyPct < 80)
    .sort((a, b) => a.accuracyPct - b.accuracyPct || b.incorrect - a.incorrect)
    .slice(0, 12);

  const historicalTrend = sortedAttempts.map((att) => {
    const subj = resolveAttemptSubject(att);
    const shortName = getSubjectMeta(subj).shortName;
    const baseLabel = att.day === 0 ? shortName : `${shortName} · D${att.day}`;
    return {
      label: `${baseLabel}${att.attemptNumber > 1 ? ` · #${att.attemptNumber}` : ''}`,
      day: att.day,
      practiceSubject: subj,
      attemptNumber: att.attemptNumber,
      score: att.score,
      accuracyPct: att.accuracyPct,
      submittedAt: att.submittedAt,
    };
  });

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
    subjectDaySummaries,
    subjectCompletedDays,
    subjectInProgressDays,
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
  incompleteReadyDays: string[];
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
  const bySubjectDay = new Map<string, QuestionRecord[]>();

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
        `${q.id} (${q.subject} Day ${q.day} Q${q.order}): expected ${expectedDiff}, got ${q.difficulty}`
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

    const sdKey = `${q.subject}::${q.day}`;
    const list = bySubjectDay.get(sdKey) ?? [];
    list.push(q);
    bySubjectDay.set(sdKey, list);
  }

  const incompleteReadyDays: string[] = [];
  for (const [sdKey, list] of bySubjectDay.entries()) {
    const orders = new Set(list.map((q) => q.order));
    if (list.length !== 20 || orders.size !== 20) {
      incompleteReadyDays.push(sdKey);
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
