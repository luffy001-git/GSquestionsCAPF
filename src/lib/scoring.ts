import {
  ALLOWED_SUBJECTS,
  type DifficultyLevel,
  type DailySessionDraft,
  type DayProgressSummary,
  type ExamId,
  type GradedQuizResult,
  type NcertRef,
  type OptionKey,
  type PracticeTrackSlug,
  type PublicQuestion,
  type QuestionRecord,
  type QuestionReviewItem,
  type SourceClassification,
  type StoredQuizAttempt,
  type SubjectBreakdownEntry,
  type TopicBreakdownEntry,
  type UserProgressMetrics,
} from '../types/quiz';
import {
  getSubjectMeta,
  isPracticeTrackSlug,
  mapDifficultyToTier,
  normalizePracticeTrackSlug,
} from '../data/subjects';
import { resolveNcertRefForQuestion } from './ncertMapping';
import {
  THETA_BY_MODE,
  computeCutoffSummary,
  computeTestCutoffs,
  deriveQuestionPsychometrics,
  deriveSourceRef,
  evaluateQuestionCutoff,
  getMarkingForQuestion,
  resolveQuestionDifficultyLevel,
} from './cutoffEngine';

const ALL_PRACTICE_TRACKS: readonly PracticeTrackSlug[] = [...ALLOWED_SUBJECTS, 'cds-english'];

// Verified UPSC CAPF (Assistant Commandants) Paper-I Marking Scheme:
// 125 questions = 250 marks (+2 marks per correct answer; 1/3rd negative marking = -2/3 mark per wrong answer; 0 for unanswered)
export const CAPF_CORRECT_MARKS = 2;
export const CAPF_NEGATIVE_PENALTY = 2 / 3;
export const CAPF_UNANSWERED_MARKS = 0;

// Verified UPSC CDS English Marking Scheme:
// 120 questions = 100 marks (+100/120 = +0.8333 per correct; 1/3rd negative = -100/360 = -0.2778 per wrong; 0 for unanswered)
export const CDS_ENGLISH_CORRECT_MARKS = 100 / 120;
export const CDS_ENGLISH_NEGATIVE_PENALTY = 100 / 360;
export const CDS_ENGLISH_UNANSWERED_MARKS = 0;
export const CDS_ENGLISH_PAPER_MAX_MARKS = 100;

export const CAPF_MARKING_SCHEME_INFO = {
  examName: 'UPSC CAPF (AC) Paper I',
  correctMarks: CAPF_CORRECT_MARKS,
  negativePenalty: Number(CAPF_NEGATIVE_PENALTY.toFixed(2)),
  unansweredMarks: CAPF_UNANSWERED_MARKS,
  sessionMaxMarks: 40,
  ruleSummary:
    '+2.00 marks per correct response · −0.67 (1/3rd) penalty per incorrect response · 0 for unattempted',
};

export const CDS_ENGLISH_MARKING_SCHEME_INFO = {
  examName: 'UPSC CDS English',
  correctMarks: Number(CDS_ENGLISH_CORRECT_MARKS.toFixed(3)),
  negativePenalty: Number(CDS_ENGLISH_NEGATIVE_PENALTY.toFixed(3)),
  unansweredMarks: CDS_ENGLISH_UNANSWERED_MARKS,
  sessionMaxMarks: round2(20 * CDS_ENGLISH_CORRECT_MARKS),
  paperMaxMarks: CDS_ENGLISH_PAPER_MAX_MARKS,
  ruleSummary:
    '+0.833 marks per correct response · −0.277 (1/3rd) penalty per incorrect response · 0 for unattempted',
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
  const difficultyLevel = resolveQuestionDifficultyLevel(q);
  const { positiveMarks, negativePenalty } = getMarkingForQuestion(q);
  const psych = deriveQuestionPsychometrics(q);
  const evalRes = evaluateQuestionCutoff(
    psych,
    THETA_BY_MODE.standard,
    positiveMarks,
    negativePenalty,
    1.0
  );
  const questionCutoff =
    typeof q.questionCutoff === 'number' && Number.isFinite(q.questionCutoff)
      ? q.questionCutoff
      : evalRes.questionCutoff;
  const cutoffWeight =
    typeof q.cutoffWeight === 'number' && Number.isFinite(q.cutoffWeight)
      ? q.cutoffWeight
      : psych.irtDiscrimination;

  return {
    id: q.id,
    day: q.day,
    order: q.order,
    ...(q.examId ? { examId: q.examId } : {}),
    subject: q.subject,
    subtopic: q.subtopic,
    topic: q.topic,
    difficulty: q.difficulty,
    difficultyTier: q.difficultyTier ?? mapDifficultyToTier(q.difficulty),
    difficultyLevel,
    questionCutoff,
    cutoffWeight,
    sourceRef: deriveSourceRef(q),
    irtDifficulty: psych.irtDifficulty,
    irtDiscrimination: psych.irtDiscrimination,
    guessFloor: psych.guessFloor,
    trapRisk: psych.trapRisk,
    expectedTimeSec: psych.expectedTimeSec,
    strategyTag: q.strategyTag ?? evalRes.strategyTag,
    expectedAccuracyPct: q.expectedAccuracyPct ?? evalRes.expectedAccuracyPct,
    expectedSkipPct: q.expectedSkipPct ?? evalRes.expectedSkipPct,
    sourceClassification: q.sourceClassification,
    sourceYear: q.sourceYear,
    pyqYear: q.pyqYear ?? q.sourceYear,
    ...(q.examCycle !== undefined ? { examCycle: q.examCycle } : {}),
    sourceReference: q.sourceReference,
    verificationStatus: q.verificationStatus,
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
  };
}

export interface GradeSessionOptions {
  dayOverride?: number;
  examId?: ExamId;
  practiceSubject?: PracticeTrackSlug;
  sessionLabel?: string;
}

export function gradeSession(
  questions: QuestionRecord[],
  answers: Record<string, OptionKey | null | undefined>,
  gradedAtIso: string = new Date().toISOString(),
  options?: GradeSessionOptions
): GradedQuizResult {
  const seenIds = new Set<string>();
  const sorted = [...questions]
    .filter((q) => {
      if (!q || !q.id || seenIds.has(q.id)) return false;
      seenIds.add(q.id);
      return true;
    })
    .sort((a, b) => a.order - b.order);
  const isCdsEnglish =
    options?.examId === 'cds' ||
    options?.practiceSubject === 'cds-english' ||
    sorted[0]?.subject === 'cds-english' ||
    sorted[0]?.examId === 'cds';

  const correctMarks = isCdsEnglish ? CDS_ENGLISH_CORRECT_MARKS : CAPF_CORRECT_MARKS;
  const negativePenalty = isCdsEnglish ? CDS_ENGLISH_NEGATIVE_PENALTY : CAPF_NEGATIVE_PENALTY;
  const unansweredMarks = isCdsEnglish ? CDS_ENGLISH_UNANSWERED_MARKS : CAPF_UNANSWERED_MARKS;
  const testCutoffs = computeTestCutoffs(sorted, correctMarks, negativePenalty);

  let correctCount = 0;
  let incorrectCount = 0;
  let unansweredCount = 0;

  const subjectMap = new Map<
    PracticeTrackSlug,
    { total: number; attempted: number; correct: number; incorrect: number; unanswered: number }
  >();
  const topicMap = new Map<
    string,
    {
      subject: PracticeTrackSlug;
      topic: string;
      attempted: number;
      correct: number;
      incorrect: number;
      ncertRef?: NcertRef;
    }
  >();

  const reviews: QuestionReviewItem[] = sorted.map((q, idx) => {
    const rawSelected = Object.prototype.hasOwnProperty.call(answers, q.id)
      ? answers[q.id]
      : null;
    const selectedOption: OptionKey | null =
      rawSelected === 'A' || rawSelected === 'B' || rawSelected === 'C' || rawSelected === 'D'
        ? rawSelected
        : null;

    const isUnanswered = selectedOption === null;
    const isCorrect = !isUnanswered && selectedOption === q.correctOption;
    const ncertRef = resolveNcertRefForQuestion(q);
    const normalizedSubject = normalizePracticeTrackSlug(q.subject);

    let marksAwarded = unansweredMarks;
    if (isCorrect) {
      correctCount += 1;
      marksAwarded = correctMarks;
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
        ncertRef,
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
    const cutoffWeight = psych.irtDiscrimination;

    return {
      questionId: q.id,
      order: options?.practiceSubject ? idx + 1 : q.order,
      ...(q.examId ? { examId: q.examId } : {}),
      subject: normalizedSubject,
      subtopic: q.subtopic,
      topic: q.topic,
      difficulty: q.difficulty,
      difficultyTier: q.difficultyTier ?? mapDifficultyToTier(q.difficulty),
      difficultyLevel,
      questionCutoff,
      cutoffWeight,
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
  const rawScore = correctCount * correctMarks - incorrectCount * negativePenalty;
  const score = round2(rawScore);
  const maxScore = round2(sorted.length * correctMarks);
  const accuracyPct = attemptedCount > 0 ? round2((correctCount / attemptedCount) * 100) : 0;

  const subjectBreakdown: SubjectBreakdownEntry[] = ALL_PRACTICE_TRACKS.filter((slug) =>
    subjectMap.has(slug)
  ).map((subject) => {
    const stats = subjectMap.get(subject)!;
    const netScore = round2(stats.correct * correctMarks - stats.incorrect * negativePenalty);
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

  const projectedPaperScore =
    isCdsEnglish && sorted.length > 0
      ? round2(rawScore * (120 / sorted.length))
      : undefined;

  const cutoffSummary = computeCutoffSummary(sorted, correctMarks, negativePenalty);

  return {
    day: options?.dayOverride !== undefined ? options.dayOverride : (sorted[0]?.day ?? 1),
    ...(isCdsEnglish ? { examId: 'cds' as const } : { examId: 'capf' as const }),
    ...(options?.practiceSubject ? { practiceSubject: options.practiceSubject } : {}),
    ...(options?.sessionLabel ? { sessionLabel: options.sessionLabel } : {}),
    totalQuestions: sorted.length,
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
    ...(projectedPaperScore !== undefined
      ? { projectedPaperScore, projectedMaxScore: CDS_ENGLISH_PAPER_MAX_MARKS }
      : {}),
    accuracyPct,
    markingScheme: isCdsEnglish
      ? {
          correctMarks: CDS_ENGLISH_MARKING_SCHEME_INFO.correctMarks,
          negativePenalty: CDS_ENGLISH_MARKING_SCHEME_INFO.negativePenalty,
          unansweredMarks: CDS_ENGLISH_UNANSWERED_MARKS,
          label: CDS_ENGLISH_MARKING_SCHEME_INFO.ruleSummary,
        }
      : {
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
  if (!todayKey) return 0;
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
    if (!Number.isFinite(currTime)) continue;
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

export function parseTimestampMs(raw: string | null | undefined): number {
  if (typeof raw !== 'string' || !raw.trim()) return Number.NaN;
  const ms = new Date(raw).getTime();
  return Number.isFinite(ms) ? ms : Number.NaN;
}

export function compareAttemptsChronologically(
  a: { submittedAt?: string | null; attemptNumber?: number },
  b: { submittedAt?: string | null; attemptNumber?: number }
): number {
  const ta = parseTimestampMs(a.submittedAt);
  const tb = parseTimestampMs(b.submittedAt);
  const aValid = Number.isFinite(ta);
  const bValid = Number.isFinite(tb);
  if (aValid && bValid && ta !== tb) return ta - tb;
  if (aValid !== bValid) return aValid ? 1 : -1;
  return (a.attemptNumber ?? 0) - (b.attemptNumber ?? 0);
}

function finiteNonNegInt(value: unknown): number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0
    ? Math.trunc(value)
    : 0;
}

export function resolveAttemptSubject(att: StoredQuizAttempt): PracticeTrackSlug {
  if (att.practiceSubject && isPracticeTrackSlug(att.practiceSubject)) {
    return att.practiceSubject;
  }
  const idMatch = att.id?.match(
    /^att-(mental-ability|general-science|polity-economy|history|geography|cds-english)-d\d+/
  );
  if (idMatch && isPracticeTrackSlug(idMatch[1])) {
    return idMatch[1];
  }
  if (att.subjectBreakdown && att.subjectBreakdown.length === 1) {
    return normalizePracticeTrackSlug(String(att.subjectBreakdown[0].subject));
  }
  if (att.examId === 'cds') {
    return 'cds-english';
  }
  return 'general-science';
}

export function computeUserProgress(
  attempts: StoredQuizAttempt[],
  drafts: Record<string | number, DailySessionDraft>,
  totalDays: number = 50,
  nowIso: string = new Date().toISOString(),
  examId: ExamId = 'capf'
): UserProgressMetrics {
  const isCds = examId === 'cds';
  const scopedAttempts = attempts.filter((att) => {
    const subj = resolveAttemptSubject(att);
    return isCds ? subj === 'cds-english' : subj !== 'cds-english';
  });

  const sortedAttempts = [...scopedAttempts].sort(compareAttemptsChronologically);

  let totalQuestionsAttempted = 0;
  let totalCorrect = 0;
  let totalIncorrect = 0;
  let totalUnanswered = 0;
  let totalScoreSum = 0;

  const subjectAgg = new Map<
    PracticeTrackSlug,
    { total: number; attempted: number; correct: number; incorrect: number; unanswered: number }
  >();
  const topicAgg = new Map<
    string,
    { subject: PracticeTrackSlug; topic: string; attempted: number; correct: number; incorrect: number }
  >();
  const attemptsBySubjectDay = new Map<string, StoredQuizAttempt[]>();
  const studyDateKeys: string[] = [];

  for (const att of sortedAttempts) {
    const safeCorrect = finiteNonNegInt(att.correctCount);
    const safeIncorrect = finiteNonNegInt(att.incorrectCount);
    const safeUnanswered = finiteNonNegInt(att.unansweredCount);
    const safeAttempted = safeCorrect + safeIncorrect;
    const safeTotal = Math.max(
      finiteNonNegInt(att.totalQuestions),
      safeAttempted + safeUnanswered
    );
    const safeScore = typeof att.score === 'number' && Number.isFinite(att.score) ? att.score : 0;

    totalQuestionsAttempted += safeAttempted;
    totalCorrect += safeCorrect;
    totalIncorrect += safeIncorrect;
    totalUnanswered += safeUnanswered;
    totalScoreSum += safeScore;

    const dk = toUtcDateKey(att.submittedAt);
    if (dk) studyDateKeys.push(dk);

    const resolvedSubject = resolveAttemptSubject(att);
    if (att.day >= 1 && att.day <= totalDays) {
      const key = `${resolvedSubject}::${att.day}`;
      const list = attemptsBySubjectDay.get(key) ?? [];
      list.push(att);
      attemptsBySubjectDay.set(key, list);
    }

    const breakdownEntries = Array.isArray(att.subjectBreakdown) ? att.subjectBreakdown : [];
    const breakdownTotal = breakdownEntries.reduce(
      (sum, sb) => sum + finiteNonNegInt(sb?.total),
      0
    );
    const breakdownMatches =
      breakdownEntries.length > 0 &&
      breakdownTotal === safeTotal &&
      breakdownEntries.reduce((sum, sb) => sum + finiteNonNegInt(sb?.correct), 0) ===
        safeCorrect &&
      breakdownEntries.reduce((sum, sb) => sum + finiteNonNegInt(sb?.incorrect), 0) ===
        safeIncorrect;

    if (breakdownMatches) {
      for (const sb of breakdownEntries) {
        const normalizedSubject = normalizePracticeTrackSlug(String(sb.subject));
        const sbCorrect = finiteNonNegInt(sb.correct);
        const sbIncorrect = finiteNonNegInt(sb.incorrect);
        const sbUnanswered = finiteNonNegInt(sb.unanswered);
        const existing = subjectAgg.get(normalizedSubject) ?? {
          total: 0,
          attempted: 0,
          correct: 0,
          incorrect: 0,
          unanswered: 0,
        };
        existing.total += Math.max(finiteNonNegInt(sb.total), sbCorrect + sbIncorrect + sbUnanswered);
        existing.attempted += sbCorrect + sbIncorrect;
        existing.correct += sbCorrect;
        existing.incorrect += sbIncorrect;
        existing.unanswered += sbUnanswered;
        subjectAgg.set(normalizedSubject, existing);
      }
    } else {
      const existing = subjectAgg.get(resolvedSubject) ?? {
        total: 0,
        attempted: 0,
        correct: 0,
        incorrect: 0,
        unanswered: 0,
      };
      existing.total += safeTotal;
      existing.attempted += safeAttempted;
      existing.correct += safeCorrect;
      existing.incorrect += safeIncorrect;
      existing.unanswered += safeUnanswered;
      subjectAgg.set(resolvedSubject, existing);
    }

    for (const tb of att.topicBreakdown ?? []) {
      const normalizedSubject = normalizePracticeTrackSlug(String(tb.subject));
      const tbCorrect = finiteNonNegInt(tb.correct);
      const tbIncorrect = finiteNonNegInt(tb.incorrect);
      const key = `${normalizedSubject}::${tb.topic}`;
      const existing = topicAgg.get(key) ?? {
        subject: normalizedSubject,
        topic: tb.topic,
        attempted: 0,
        correct: 0,
        incorrect: 0,
      };
      existing.attempted += Math.max(finiteNonNegInt(tb.attempted), tbCorrect + tbIncorrect);
      existing.correct += tbCorrect;
      existing.incorrect += tbIncorrect;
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

  const subjectDaySummaries = {} as Record<PracticeTrackSlug, Record<number, DayProgressSummary>>;
  const subjectCompletedDays = {} as Record<PracticeTrackSlug, number>;
  const subjectInProgressDays = {} as Record<PracticeTrackSlug, number>;

  let completedDaysCount = 0;
  let inProgressDaysCount = 0;
  const activeTracksForCounts: readonly PracticeTrackSlug[] = isCds ? ['cds-english'] : ALLOWED_SUBJECTS;

  for (const subject of ALL_PRACTICE_TRACKS) {
    const mapForSubject: Record<number, DayProgressSummary> = {};
    let subjCompleted = 0;
    let subjInProgress = 0;
    const includeInTotals = activeTracksForCounts.includes(subject);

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
        if (includeInTotals) completedDaysCount += 1;
      } else if (draftAnsweredCount > 0) {
        status = 'In progress';
        subjInProgress += 1;
        if (includeInTotals) inProgressDaysCount += 1;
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

  const daySummaries = isCds
    ? subjectDaySummaries['cds-english']
    : subjectDaySummaries['general-science'];

  const activeSubjectList: readonly PracticeTrackSlug[] = isCds ? ['cds-english'] : ALLOWED_SUBJECTS;
  const correctMarks = isCds ? CDS_ENGLISH_CORRECT_MARKS : CAPF_CORRECT_MARKS;
  const negativePenalty = isCds ? CDS_ENGLISH_NEGATIVE_PENALTY : CAPF_NEGATIVE_PENALTY;

  const subjectStats: SubjectBreakdownEntry[] = activeSubjectList.map((subject) => {
    const agg = subjectAgg.get(subject) ?? {
      total: 0,
      attempted: 0,
      correct: 0,
      incorrect: 0,
      unanswered: 0,
    };
    const netScore = round2(agg.correct * correctMarks - agg.incorrect * negativePenalty);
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

function normalizeStem(q: QuestionRecord): string {
  const composite = [
    q.stem,
    q.passageId ?? '',
    q.s1 ?? '',
    q.parts ? `${q.parts.P} ${q.parts.Q} ${q.parts.R} ${q.parts.S}` : '',
    q.s6 ?? '',
  ].join(' ');
  return composite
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

    const norm = normalizeStem(q);
    if (seenStems.has(norm)) duplicateStems.push(q.id);
    seenStems.add(norm);

    if (!ALL_PRACTICE_TRACKS.includes(q.subject)) {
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
      (!q.sourceYear ||
        (!q.sourceReference.toUpperCase().includes('CAPF') &&
          !q.sourceReference.toUpperCase().includes('CDS')))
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
