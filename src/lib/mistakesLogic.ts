import type {
  MistakeBookmarkItem,
  MistakesDrillResult,
  OptionKey,
  PracticeTrackSlug,
  QuestionRecord,
  QuestionReviewItem,
  StoredQuizAttempt,
  StudyExtrasState,
} from '../types/quiz';
import { mapDifficultyToTier, normalizePracticeTrackSlug } from '../data/subjects';
import {
  CAPF_CORRECT_MARKS,
  CAPF_NEGATIVE_PENALTY,
  CAPF_UNANSWERED_MARKS,
  CDS_ENGLISH_CORRECT_MARKS,
  CDS_ENGLISH_NEGATIVE_PENALTY,
  round2,
} from './scoring';
import { formatNcertChapterLabel, resolveNcertRefForQuestion } from './ncertMapping';
import {
  THETA_BY_MODE,
  deriveQuestionPsychometrics,
  deriveSourceRef,
  evaluateQuestionCutoff,
  getMarkingForQuestion,
  resolveQuestionDifficultyLevel,
} from './cutoffEngine';

const STUDY_EXTRAS_STORAGE_KEY = 'knowmetry_study_extras_v1';

export function getStudyExtrasStorageKey(ownerUid?: string | null): string {
  if (!ownerUid) return STUDY_EXTRAS_STORAGE_KEY;
  const safeUid = ownerUid.replace(/[^A-Za-z0-9_-]/g, '').slice(0, 128);
  return safeUid ? `${STUDY_EXTRAS_STORAGE_KEY}:uid:${safeUid}` : STUDY_EXTRAS_STORAGE_KEY;
}

export function extractNcertChapterLabel(referenceText: string): string {
  if (!referenceText) return 'CAPF Paper-I Reference';

  const classMatch = referenceText.match(/NCERT\s+Class\s+([IVX]+|\d+)/i);
  const chMatch = referenceText.match(/Ch\.?\s*(\d+)/i);

  if (classMatch && chMatch) {
    return `NCERT Class ${classMatch[1].toUpperCase()} · Ch. ${chMatch[1]}`;
  }
  if (classMatch) {
    return `NCERT Class ${classMatch[1].toUpperCase()}`;
  }
  const trimmed = referenceText.split(/[;—-]/)[0]?.trim();
  return trimmed && trimmed.length <= 44 ? trimmed : 'CAPF Paper-I Reference';
}

export function loadStudyExtras(
  ownerUid?: string | null,
  storage?: Pick<Storage, 'getItem'> | null
): StudyExtrasState {
  try {
    const store =
      storage !== undefined
        ? storage
        : typeof window !== 'undefined' && window.localStorage
          ? window.localStorage
          : null;
    if (!store) {
      return { bookmarkedIds: [], masteredMistakeIds: [], masteredAt: {} };
    }
    const raw = store.getItem(getStudyExtrasStorageKey(ownerUid));
    if (!raw || raw.length > 256_000) {
      return { bookmarkedIds: [], masteredMistakeIds: [], masteredAt: {} };
    }
    const parsed = JSON.parse(raw) as Partial<StudyExtrasState>;
    const cleanId = (v: unknown): v is string =>
      typeof v === 'string' && /^[A-Z0-9-]{3,40}$/.test(v);

    const bookmarkedIds = Array.isArray(parsed.bookmarkedIds)
      ? Array.from(new Set(parsed.bookmarkedIds.filter(cleanId))).slice(0, 1000)
      : [];

    const masteredMistakeIds = Array.isArray(parsed.masteredMistakeIds)
      ? Array.from(new Set(parsed.masteredMistakeIds.filter(cleanId))).slice(0, 1000)
      : [];

    const masteredAt: Record<string, string> = {};
    if (parsed.masteredAt && typeof parsed.masteredAt === 'object' && !Array.isArray(parsed.masteredAt)) {
      for (const [k, v] of Object.entries(parsed.masteredAt)) {
        if (cleanId(k) && typeof v === 'string' && v.length <= 40) {
          masteredAt[k] = v;
        }
      }
    }

    return { bookmarkedIds, masteredMistakeIds, masteredAt };
  } catch {
    return { bookmarkedIds: [], masteredMistakeIds: [], masteredAt: {} };
  }
}

export function saveStudyExtras(
  state: StudyExtrasState,
  ownerUid?: string | null,
  storage?: Pick<Storage, 'setItem'> | null
): void {
  try {
    const store =
      storage !== undefined
        ? storage
        : typeof window !== 'undefined' && window.localStorage
          ? window.localStorage
          : null;
    if (!store) return;
    store.setItem(getStudyExtrasStorageKey(ownerUid), JSON.stringify(state));
  } catch {
    // Ignore storage quota issues in restricted browsers
  }
}

export function clearStudyExtras(
  ownerUid?: string | null,
  storage?: Pick<Storage, 'removeItem'> | null
): void {
  try {
    const store =
      storage !== undefined
        ? storage
        : typeof window !== 'undefined' && window.localStorage
          ? window.localStorage
          : null;
    if (!store) return;
    store.removeItem(getStudyExtrasStorageKey(ownerUid));
  } catch {
    // Ignore storage access restrictions
  }
}

export function toggleBookmarkInExtras(state: StudyExtrasState, questionId: string): StudyExtrasState {
  const exists = state.bookmarkedIds.includes(questionId);
  const bookmarkedIds = exists
    ? state.bookmarkedIds.filter((id) => id !== questionId)
    : [...state.bookmarkedIds, questionId];
  return { ...state, bookmarkedIds };
}

export function applyDrillMasteryToExtras(
  state: StudyExtrasState,
  newlyMasteredIds: string[],
  stillIncorrectIds: string[],
  nowIso: string = new Date().toISOString()
): StudyExtrasState {
  const masteredSet = new Set(state.masteredMistakeIds);
  const nextMasteredAt = { ...state.masteredAt };

  for (const id of newlyMasteredIds) {
    masteredSet.add(id);
    nextMasteredAt[id] = nowIso;
  }
  for (const id of stillIncorrectIds) {
    masteredSet.delete(id);
    delete nextMasteredAt[id];
  }

  return {
    ...state,
    masteredMistakeIds: Array.from(masteredSet),
    masteredAt: nextMasteredAt,
  };
}

export function toggleMasteredInExtras(
  state: StudyExtrasState,
  questionId: string,
  nowIso: string = new Date().toISOString()
): StudyExtrasState {
  const isCurrentlyMastered = state.masteredMistakeIds.includes(questionId);
  const nextMasteredAt = { ...state.masteredAt };
  if (isCurrentlyMastered) {
    delete nextMasteredAt[questionId];
    return {
      ...state,
      masteredMistakeIds: state.masteredMistakeIds.filter((id) => id !== questionId),
      masteredAt: nextMasteredAt,
    };
  }
  nextMasteredAt[questionId] = nowIso;
  return {
    ...state,
    masteredMistakeIds: [...state.masteredMistakeIds, questionId],
    masteredAt: nextMasteredAt,
  };
}

export interface CompactAttemptInput {
  day: number;
  answers: Record<string, OptionKey | null>;
  submittedAt: string;
  practiceSubject?: PracticeTrackSlug;
}

export function aggregateMistakesAndBookmarks(
  allQuestions: QuestionRecord[],
  attempts: Array<Pick<StoredQuizAttempt, 'day' | 'answers' | 'submittedAt'> & { practiceSubject?: PracticeTrackSlug }>,
  extras: StudyExtrasState
): MistakeBookmarkItem[] {
  const questionMap = new Map<string, QuestionRecord>();
  for (const q of allQuestions) {
    questionMap.set(q.id, q);
  }

  const parseMs = (raw: string | undefined | null): number => {
    if (typeof raw !== 'string' || !raw.trim()) return Number.NaN;
    const ms = new Date(raw).getTime();
    return Number.isFinite(ms) ? ms : Number.NaN;
  };

  const sortedAttempts = [...attempts].sort((a, b) => {
    const ta = parseMs(a.submittedAt);
    const tb = parseMs(b.submittedAt);
    const aValid = Number.isFinite(ta);
    const bValid = Number.isFinite(tb);
    if (aValid && bValid && ta !== tb) return ta - tb;
    if (aValid !== bValid) return aValid ? 1 : -1;
    return 0;
  });

  const submittedSubjectDays = new Set<string>();
  const submittedQuestionIds = new Set<string>();
  const wrongStats = new Map<
    string,
    {
      wrongCount: number;
      lastSelectedOption: OptionKey | null;
      lastWrongAt: string;
      latestOutcomeCorrect: boolean;
      lastAttemptedAt: string;
    }
  >();

  for (const att of sortedAttempts) {
    let inferredSubject: PracticeTrackSlug | null = att.practiceSubject ?? null;
    for (const [qId, rawPicked] of Object.entries(att.answers ?? {})) {
      const q = questionMap.get(qId);
      if (!q) continue;
      if (!inferredSubject) {
        inferredSubject = normalizePracticeTrackSlug(q.subject);
      }
      submittedQuestionIds.add(q.id);
      const picked = rawPicked ?? null;
      if (picked !== 'A' && picked !== 'B' && picked !== 'C' && picked !== 'D') {
        continue;
      }
      const isCorrect = picked === q.correctOption;
      const existing = wrongStats.get(q.id);
      if (!isCorrect) {
        wrongStats.set(q.id, {
          wrongCount: (existing?.wrongCount ?? 0) + 1,
          lastSelectedOption: picked,
          lastWrongAt: att.submittedAt,
          latestOutcomeCorrect: false,
          lastAttemptedAt: att.submittedAt,
        });
      } else if (existing) {
        wrongStats.set(q.id, {
          ...existing,
          lastSelectedOption: picked,
          latestOutcomeCorrect: true,
          lastAttemptedAt: att.submittedAt,
        });
      }
    }
    if (att.day >= 1 && inferredSubject) {
      submittedSubjectDays.add(`${inferredSubject}::${att.day}`);
    }
  }

  const bookmarkSet = new Set(extras.bookmarkedIds);
  const masteredSet = new Set(extras.masteredMistakeIds);

  const relevantIds = new Set<string>([...wrongStats.keys(), ...bookmarkSet]);
  const items: MistakeBookmarkItem[] = [];

  for (const qId of relevantIds) {
    const q = questionMap.get(qId);
    if (!q) continue;

    const stats = wrongStats.get(qId);
    const isWrong = Boolean(stats && stats.wrongCount > 0);
    const isBookmarked = bookmarkSet.has(qId);

    // Check whether the user explicitly mastered this mistake AT OR AFTER their most recent wrong attempt.
    // Missing or invalid masteredAt timestamps must never override a valid wrong attempt.
    const masteredTimestamp = Object.prototype.hasOwnProperty.call(extras.masteredAt, qId)
      ? extras.masteredAt[qId]
      : undefined;
    const masteredMs = parseMs(masteredTimestamp);
    const lastWrongMs = stats ? parseMs(stats.lastWrongAt) : Number.NaN;
    const masteredExplicitlyAfterLastWrong =
      masteredSet.has(qId) &&
      (!stats ||
        (Number.isFinite(masteredMs) && (!Number.isFinite(lastWrongMs) || masteredMs >= lastWrongMs)));

    const isMastered = Boolean(
      isWrong && (masteredExplicitlyAfterLastWrong || stats?.latestOutcomeCorrect)
    );
    const isActiveMistake = isWrong && !isMastered;
    const normalizedSubj = normalizePracticeTrackSlug(q.subject);
    const solutionUnlocked =
      submittedSubjectDays.has(`${normalizedSubj}::${q.day}`) || submittedQuestionIds.has(q.id);
    const ncertRef = resolveNcertRefForQuestion(q);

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

    items.push({
      questionId: q.id,
      day: q.day,
      order: q.order,
      ...(q.examId ? { examId: q.examId } : {}),
      subject: normalizedSubj,
      subtopic: q.subtopic,
      topic: q.topic,
      difficulty: q.difficulty,
      difficultyTier: q.difficultyTier ?? mapDifficultyToTier(q.difficulty),
      difficultyLevel,
      questionCutoff,
      cutoffWeight: psych.irtDiscrimination,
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
      referenceText: q.audit.referenceText,
      ncertRef,
      ncertChapter: formatNcertChapterLabel(ncertRef),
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
      isWrong,
      isActiveMistake,
      isMastered,
      isBookmarked,
      wrongCount: stats?.wrongCount ?? 0,
      lastSelectedOption: stats?.lastSelectedOption ?? null,
      lastAttemptedAt: stats?.lastAttemptedAt ?? null,
      solutionUnlocked,
      correctOption: solutionUnlocked ? q.correctOption : null,
      explanation: solutionUnlocked ? q.explanation : null,
    });
  }

  // Sort: active mistakes first (most missed first), then bookmarked, then mastered, then day/order
  items.sort((a, b) => {
    if (a.isActiveMistake !== b.isActiveMistake) return a.isActiveMistake ? -1 : 1;
    if (a.wrongCount !== b.wrongCount) return b.wrongCount - a.wrongCount;
    if (a.day !== b.day) return a.day - b.day;
    return a.order - b.order;
  });

  return items;
}

export type MistakeFilterTab = 'all' | 'wrong' | 'bookmarked' | 'mastered';

export function filterMistakeBookmarkItems(
  items: MistakeBookmarkItem[],
  filters: {
    tab: MistakeFilterTab;
    subject: PracticeTrackSlug | '';
    ncertChapter: string;
  }
): MistakeBookmarkItem[] {
  return items.filter((item) => {
    if (filters.tab === 'wrong' && !item.isActiveMistake) return false;
    if (filters.tab === 'bookmarked' && !item.isBookmarked) return false;
    if (filters.tab === 'mastered' && !item.isMastered) return false;
    if (filters.subject && item.subject !== filters.subject) return false;
    if (filters.ncertChapter && item.ncertChapter !== filters.ncertChapter) return false;
    return true;
  });
}

export function gradeMistakesDrillSession(
  questions: QuestionRecord[],
  answers: Record<string, OptionKey | null | undefined>,
  gradedAtIso: string = new Date().toISOString()
): MistakesDrillResult {
  let correctCount = 0;
  let incorrectCount = 0;
  let unansweredCount = 0;
  const newlyMasteredIds: string[] = [];
  const stillIncorrectIds: string[] = [];

  let runningDrillCutoff = 0;

  const reviews: QuestionReviewItem[] = questions.map((q, idx) => {
    const rawSelected = Object.prototype.hasOwnProperty.call(answers, q.id)
      ? answers[q.id]
      : null;
    const selectedOption: OptionKey | null =
      rawSelected === 'A' || rawSelected === 'B' || rawSelected === 'C' || rawSelected === 'D'
        ? rawSelected
        : null;

    const isUnanswered = selectedOption === null;
    const isCorrect = !isUnanswered && selectedOption === q.correctOption;

    const isCds = q.subject === 'cds-english' || q.examId === 'cds';
    const posMarks = isCds ? CDS_ENGLISH_CORRECT_MARKS : CAPF_CORRECT_MARKS;
    const negPenalty = isCds ? CDS_ENGLISH_NEGATIVE_PENALTY : CAPF_NEGATIVE_PENALTY;
    const difficultyLevel = resolveQuestionDifficultyLevel(q);
    const psych = deriveQuestionPsychometrics(q);
    const evalRes = evaluateQuestionCutoff(
      psych,
      THETA_BY_MODE.standard,
      posMarks,
      negPenalty,
      1.0
    );
    const questionCutoff =
      typeof q.questionCutoff === 'number' && Number.isFinite(q.questionCutoff)
        ? q.questionCutoff
        : evalRes.questionCutoff;
    runningDrillCutoff = Number((runningDrillCutoff + questionCutoff).toFixed(2));

    let marksAwarded = CAPF_UNANSWERED_MARKS;
    if (isCorrect) {
      correctCount += 1;
      marksAwarded = posMarks;
      newlyMasteredIds.push(q.id);
    } else if (!isUnanswered) {
      incorrectCount += 1;
      marksAwarded = -negPenalty;
      stillIncorrectIds.push(q.id);
    } else {
      unansweredCount += 1;
    }

    return {
      questionId: q.id,
      order: idx + 1,
      ...(q.examId ? { examId: q.examId } : {}),
      subject: normalizePracticeTrackSlug(q.subject),
      subtopic: q.subtopic,
      topic: q.topic,
      difficulty: q.difficulty,
      difficultyTier: q.difficultyTier ?? mapDifficultyToTier(q.difficulty),
      difficultyLevel,
      questionCutoff,
      cutoffWeight: psych.irtDiscrimination,
      cumulativeCutoff: runningDrillCutoff,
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
      referenceText: q.audit.referenceText,
      ncertRef: resolveNcertRefForQuestion(q),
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
  const accuracyPct = attemptedCount > 0 ? round2((correctCount / attemptedCount) * 100) : 0;

  return {
    totalQuestions: questions.length,
    attemptedCount,
    correctCount,
    incorrectCount,
    unansweredCount,
    accuracyPct,
    newlyMasteredIds,
    stillIncorrectIds,
    reviews,
    gradedAt: gradedAtIso,
  };
}
