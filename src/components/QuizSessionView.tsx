import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  BookOpen,
  Bookmark,
  BookmarkCheck,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Grid,
  History,
  Play,
  RotateCcw,
  Send,
  X,
} from 'lucide-react';
import type {
  DailySessionDraft,
  DayCurriculumBlueprint,
  GradedQuizResult,
  OptionKey,
  PracticeTrackSlug,
  PublicQuestion,
  StoredQuizAttempt,
} from '../types/quiz';
import { getSubjectMeta } from '../data/subjects';
import { CutoffBadge, DifficultyBadge, SubjectBadge } from './QuestionBadges';
import {
  PassagePane,
  QuestionStemRenderer,
  formatCdsFormatLabel,
  formatQuestionMetadataLine,
} from './QuestionStemRenderer';
import { QuizReviewView } from './QuizReviewView';
import { computeTestCutoffs } from '../lib/cutoffEngine';
import {
  CAPF_CORRECT_MARKS,
  CAPF_NEGATIVE_PENALTY,
  CDS_ENGLISH_CORRECT_MARKS,
  CDS_ENGLISH_NEGATIVE_PENALTY,
} from '../lib/scoring';

import { shouldResetComponentForScope } from '../lib/sessionIsolation';
import {
  BehavioralTelemetryEngine,
  attachTelemetryToGradedResult,
  buildAnswerKeyFromReviews,
  buildQuestionMeta,
  normalizePointerMode,
  type PaperTelemetryReport,
  type PointerMode,
} from '../lib/behavioralTelemetry';

interface QuizSessionViewProps {
  sessionScopeKey?: string;
  subject: PracticeTrackSlug;
  day: number;
  blueprint: DayCurriculumBlueprint | null;
  questions: PublicQuestion[];
  loading: boolean;
  error: string | null;
  draft: DailySessionDraft | null;
  dayAttempts: StoredQuizAttempt[];
  initialReviewAttempt?: StoredQuizAttempt | null;
  onConsumeInitialReviewAttempt?: () => void;
  onSaveDraft: (
    subject: PracticeTrackSlug,
    day: number,
    answers: Record<string, OptionKey | null>,
    currentIndex: number,
    scopeKey?: string
  ) => void;
  onSubmitQuiz: (
    subject: PracticeTrackSlug,
    day: number,
    answers: Record<string, OptionKey | null>,
    scopeKey?: string,
    telemetry?: PaperTelemetryReport
  ) => Promise<{ graded: GradedQuizResult; attempt: StoredQuizAttempt }>;
  onReviewHistoricalAttempt: (
    attempt: StoredQuizAttempt,
    scopeKey?: string
  ) => Promise<GradedQuizResult>;
  onBackToCalendar: () => void;
  onOpenProgress: () => void;
  bookmarkedIds?: string[];
  onToggleBookmark?: (questionId: string, scopeKey?: string) => void;
  onAttachAttemptTelemetry?: (
    attemptId: string,
    telemetry: PaperTelemetryReport,
    scopeKey?: string
  ) => void;
  gardenIsLight?: boolean;
}

const OPTION_KEYS: OptionKey[] = ['A', 'B', 'C', 'D'];

export const QuizSessionView: React.FC<QuizSessionViewProps> = ({
  sessionScopeKey = 'guest:e0',
  subject,
  day,
  blueprint,
  questions,
  loading,
  error,
  draft,
  dayAttempts,
  initialReviewAttempt = null,
  onConsumeInitialReviewAttempt,
  onSaveDraft,
  onSubmitQuiz,
  onReviewHistoricalAttempt,
  onBackToCalendar,
  onOpenProgress,
  bookmarkedIds = [],
  onToggleBookmark,
  onAttachAttemptTelemetry,
  gardenIsLight = true,
}) => {
  const isCdsEnglish = subject === 'cds-english';
  const subjectMeta = getSubjectMeta(subject);
  const bookmarkedSet = useMemo(() => new Set(bookmarkedIds), [bookmarkedIds]);
  const sessionTitle =
    blueprint?.title ?? `${subjectMeta.shortName} · Day ${String(day).padStart(2, '0')} Session`;
  // Modes: 'overview' (when day already has historical attempts and no active retake), 'active', 'review'
  const [mode, setMode] = useState<'overview' | 'active' | 'review'>('active');
  const [answers, setAnswers] = useState<Record<string, OptionKey | null>>({});
  const [currentIndex, setCurrentIndex] = useState(0);
  const [showConfirmModal, setShowConfirmModal] = useState(false);
  const [showPaletteDrawer, setShowPaletteDrawer] = useState(false);
  const [mobilePassageOpen, setMobilePassageOpen] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [activeReview, setActiveReview] = useState<{
    result: GradedQuizResult;
    attempt?: StoredQuizAttempt;
  } | null>(null);
  const [loadingReviewId, setLoadingReviewId] = useState<string | null>(null);
  const [directReviewAttempt, setDirectReviewAttempt] = useState<StoredQuizAttempt | null>(null);
  const isMountedRef = useRef(true);
  const scopeKeyRef = useRef(sessionScopeKey);
  const telemetryRef = useRef<BehavioralTelemetryEngine | null>(null);
  const telemetrySessionIdRef = useRef<string | null>(null);
  const lastEnteredQuestionIdRef = useRef<string | null>(null);
  const lastPointerModeRef = useRef<PointerMode>('unknown');
  const lastScrollYRef = useRef(0);
  const hasScrolledDownRef = useRef(false);
  const lastStemRevisitAtRef = useRef(0);
  const retakeActiveRef = useRef(false);
  const hydratedDraftKeyRef = useRef<string | null>(null);
  const userTouchedAnswersKeyRef = useRef<string | null>(null);

  const destroyTelemetry = () => {
    if (telemetryRef.current) {
      telemetryRef.current.destroy();
      telemetryRef.current = null;
    }
    telemetrySessionIdRef.current = null;
    lastEnteredQuestionIdRef.current = null;
  };

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      destroyTelemetry();
    };
  }, []);

  // Defensive self-reset: if auth identity or session epoch rotates while mounted, wipe all local quiz & review state
  useEffect(() => {
    if (!shouldResetComponentForScope(scopeKeyRef.current, sessionScopeKey)) {
      return;
    }
    scopeKeyRef.current = sessionScopeKey;
    retakeActiveRef.current = false;
    destroyTelemetry();
    setAnswers({});
    setCurrentIndex(0);
    setActiveReview(null);
    setDirectReviewAttempt(null);
    setLoadingReviewId(null);
    setShowConfirmModal(false);
    setShowPaletteDrawer(false);
    setSubmitting(false);
    setSubmitError(null);
    setMode('active');
  }, [sessionScopeKey]);

  // Close palette drawer on Escape
  useEffect(() => {
    if (!showPaletteDrawer) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setShowPaletteDrawer(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [showPaletteDrawer]);

  // Direct Attempt Review Routing (e.g. clicking "Review" on a past attempt in Progress)
  useEffect(() => {
    if (!initialReviewAttempt) return;
    const attSubject = initialReviewAttempt.practiceSubject ?? 'general-science';
    const matchesTarget = initialReviewAttempt.day === day && attSubject === subject;
    if (!matchesTarget) return;

    let cancelled = false;
    const startedScope = scopeKeyRef.current;
    const targetAttempt = initialReviewAttempt;
    setDirectReviewAttempt(targetAttempt);
    setLoadingReviewId(targetAttempt.id);
    setSubmitError(null);
    setShowConfirmModal(false);
    setShowPaletteDrawer(false);

    onReviewHistoricalAttempt(targetAttempt, startedScope)
      .then((result) => {
        if (cancelled || !isMountedRef.current || scopeKeyRef.current !== startedScope) return;
        setActiveReview({ result, attempt: targetAttempt });
        setMode('review');
        setLoadingReviewId(null);
        setDirectReviewAttempt(null);
        onConsumeInitialReviewAttempt?.();
      })
      .catch((err) => {
        if (cancelled || !isMountedRef.current || scopeKeyRef.current !== startedScope) return;
        setSubmitError(
          err instanceof Error ? err.message : 'Unable to load explanations for this attempt.'
        );
        setMode(dayAttempts.length > 0 ? 'overview' : 'active');
        setLoadingReviewId(null);
        setDirectReviewAttempt(null);
        onConsumeInitialReviewAttempt?.();
      });

    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialReviewAttempt, day, subject, sessionScopeKey]);

  // Sync mode and draft when subject or day changes
  useEffect(() => {
    if (
      initialReviewAttempt &&
      initialReviewAttempt.day === day &&
      (initialReviewAttempt.practiceSubject ?? 'general-science') === subject
    ) {
      return;
    }

    setSubmitError(null);
    setShowConfirmModal(false);
    setShowPaletteDrawer(false);
    setActiveReview(null);
    retakeActiveRef.current = false;
    destroyTelemetry();

    const targetKey = `${sessionScopeKey}::${subject}::${day}`;
    userTouchedAnswersKeyRef.current = null;
    const hasDraft = draft && Object.keys(draft.answers).length > 0;
    if (hasDraft) {
      hydratedDraftKeyRef.current = targetKey;
      setAnswers(draft.answers);
      setCurrentIndex(Math.max(0, Math.min(19, draft.currentIndex)));
      setMode('active');
    } else if (dayAttempts.length > 0) {
      hydratedDraftKeyRef.current = null;
      setAnswers({});
      setCurrentIndex(0);
      setMode('overview');
    } else {
      hydratedDraftKeyRef.current = null;
      setAnswers({});
      setCurrentIndex(0);
      setMode('active');
    }
    // Intentionally triggered when switching subject or day target
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [day, subject]);

  // If draft finishes loading asynchronously from Firestore for this day while in active mode,
  // hydrate it at most once and never overwrite answers after the learner interacted with them.
  useEffect(() => {
    const targetKey = `${sessionScopeKey}::${subject}::${day}`;
    if (
      draft &&
      mode === 'active' &&
      hydratedDraftKeyRef.current !== targetKey &&
      userTouchedAnswersKeyRef.current !== targetKey &&
      Object.keys(answers).length === 0
    ) {
      if (Object.keys(draft.answers).length > 0) {
        hydratedDraftKeyRef.current = targetKey;
        setAnswers(draft.answers);
        setCurrentIndex(Math.max(0, Math.min(19, draft.currentIndex)));
      }
    }
  }, [draft, mode, answers, sessionScopeKey, subject, day]);

  // Instantiate BehavioralTelemetryEngine once per active test session and enter the active question
  useEffect(() => {
    if (mode !== 'active' || loading || questions.length === 0) return;
    if (dayAttempts.length > 0 && !draft && !retakeActiveRef.current) return;

    const sessionKey = `${sessionScopeKey}::${subject}::${day}`;
    const boundedIdx = Math.max(0, Math.min(questions.length - 1, currentIndex));
    const activeQ = questions[boundedIdx];
    if (!activeQ) return;

    if (!telemetryRef.current || telemetrySessionIdRef.current !== sessionKey) {
      destroyTelemetry();
      const engine = new BehavioralTelemetryEngine();
      telemetryRef.current = engine;
      telemetrySessionIdRef.current = sessionKey;
      lastEnteredQuestionIdRef.current = activeQ.id;
      hasScrolledDownRef.current = false;
      lastScrollYRef.current = typeof window !== 'undefined' ? window.scrollY : 0;
      engine.startPaper(buildQuestionMeta(activeQ));
      return;
    }

    if (lastEnteredQuestionIdRef.current !== activeQ.id) {
      lastEnteredQuestionIdRef.current = activeQ.id;
      hasScrolledDownRef.current = false;
      lastScrollYRef.current = typeof window !== 'undefined' ? window.scrollY : 0;
      telemetryRef.current.enterQuestion(buildQuestionMeta(activeQ));
    }
  }, [mode, loading, questions, subject, day, sessionScopeKey, currentIndex, dayAttempts.length, draft]);

  // Passive upward-scroll detector for silent stem revisit tracking
  useEffect(() => {
    if (mode !== 'active' || loading || questions.length === 0) return;
    if (typeof window === 'undefined') return;

    lastScrollYRef.current = window.scrollY;
    hasScrolledDownRef.current = false;

    const onScroll = () => {
      const y = window.scrollY;
      const prev = lastScrollYRef.current;
      if (y > prev + 40) {
        hasScrolledDownRef.current = true;
      } else if (hasScrolledDownRef.current && y < prev - 40 && y <= 260) {
        const now = performance.now();
        if (now - lastStemRevisitAtRef.current >= 900) {
          lastStemRevisitAtRef.current = now;
          telemetryRef.current?.onStemRevisit(lastPointerModeRef.current);
        }
        hasScrolledDownRef.current = false;
      }
      lastScrollYRef.current = y;
    };

    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, [mode, loading, questions.length, currentIndex]);

  const attemptedCount = useMemo(
    () =>
      questions.reduce((acc, q) => {
        const val = answers[q.id];
        return val ? acc + 1 : acc;
      }, 0),
    [answers, questions]
  );

  const unansweredCount = Math.max(0, questions.length - attemptedCount);
  const currentQuestion = questions[currentIndex] ?? null;
  const sessionCutoffs = useMemo(
    () =>
      computeTestCutoffs(
        questions,
        isCdsEnglish ? CDS_ENGLISH_CORRECT_MARKS : CAPF_CORRECT_MARKS,
        isCdsEnglish ? CDS_ENGLISH_NEGATIVE_PENALTY : CAPF_NEGATIVE_PENALTY
      ),
    [questions, isCdsEnglish]
  );
  const currentCutoffEntry = sessionCutoffs.perQuestion[currentIndex] ?? null;
  const hasPassage = Boolean(currentQuestion?.passageText);
  const currentFormatLabel = formatCdsFormatLabel(currentQuestion?.questionFormat);

  const handleSelectOption = (
    questionId: string,
    option: OptionKey,
    pointerType: PointerMode = 'unknown'
  ) => {
    if (pointerType !== 'unknown') {
      lastPointerModeRef.current = pointerType;
    }
    const targetKey = `${scopeKeyRef.current}::${subject}::${day}`;
    userTouchedAnswersKeyRef.current = targetKey;
    hydratedDraftKeyRef.current = targetKey;
    telemetryRef.current?.onOptionSelect(option, pointerType);
    const activeScope = scopeKeyRef.current;
    const next = { ...answers, [questionId]: option };
    setAnswers(next);
    onSaveDraft(subject, day, next, currentIndex, activeScope);
  };

  const handleClearOption = (questionId: string) => {
    const targetKey = `${scopeKeyRef.current}::${subject}::${day}`;
    userTouchedAnswersKeyRef.current = targetKey;
    hydratedDraftKeyRef.current = targetKey;
    telemetryRef.current?.onClearSelection();
    const activeScope = scopeKeyRef.current;
    const next = { ...answers };
    delete next[questionId];
    setAnswers(next);
    onSaveDraft(subject, day, next, currentIndex, activeScope);
  };

  const handleNavigate = (nextIdx: number) => {
    const activeScope = scopeKeyRef.current;
    const bounded = Math.max(0, Math.min(questions.length - 1, nextIdx));
    const targetQuestion = questions[bounded];
    if (
      targetQuestion &&
      telemetryRef.current &&
      lastEnteredQuestionIdRef.current !== targetQuestion.id
    ) {
      lastEnteredQuestionIdRef.current = targetQuestion.id;
      hasScrolledDownRef.current = false;
      telemetryRef.current.enterQuestion(buildQuestionMeta(targetQuestion));
    }
    setCurrentIndex(bounded);
    if (Object.keys(answers).length > 0) {
      onSaveDraft(subject, day, answers, bounded, activeScope);
    }
    setShowPaletteDrawer(false);
  };

  const handleConfirmSubmit = async () => {
    const startedScope = scopeKeyRef.current;
    setSubmitting(true);
    setSubmitError(null);
    telemetryRef.current?.pauseForSubmit();
    const telemetrySnapshot = telemetryRef.current?.snapshotReport();
    const validIds = new Set(questions.map((q) => q.id));
    const scopedAnswers: Record<string, OptionKey | null> = {};
    for (const [k, v] of Object.entries(answers)) {
      if (validIds.has(k) && (v === 'A' || v === 'B' || v === 'C' || v === 'D')) {
        scopedAnswers[k] = v;
      }
    }
    try {
      const { graded, attempt } = await onSubmitQuiz(
        subject,
        day,
        scopedAnswers,
        startedScope,
        telemetrySnapshot
      );
      if (!isMountedRef.current || scopeKeyRef.current !== startedScope) return;
      const answerKeyMap = buildAnswerKeyFromReviews(graded.reviews);
      const localTelemetry = telemetryRef.current?.finalizePaper(answerKeyMap);
      const resolvedTelemetry = graded.telemetry ?? localTelemetry;
      const enrichedGraded = graded.telemetry
        ? graded
        : resolvedTelemetry
          ? attachTelemetryToGradedResult(graded, resolvedTelemetry)
          : graded;
      const enrichedAttempt = resolvedTelemetry
        ? { ...attempt, telemetry: resolvedTelemetry }
        : attempt;
      if (resolvedTelemetry) {
        onAttachAttemptTelemetry?.(attempt.id, resolvedTelemetry, startedScope);
      }
      retakeActiveRef.current = false;
      destroyTelemetry();
      setShowConfirmModal(false);
      setActiveReview({ result: enrichedGraded, attempt: enrichedAttempt });
      setMode('review');
    } catch (err) {
      if (!isMountedRef.current || scopeKeyRef.current !== startedScope) return;
      telemetryRef.current?.resumeFromSubmit();
      setSubmitError(
        err instanceof Error ? err.message : 'Unable to grade quiz right now. Please try again.'
      );
    } finally {
      if (isMountedRef.current && scopeKeyRef.current === startedScope) {
        setSubmitting(false);
      }
    }
  };

  const handleOpenHistoricalAttempt = async (attempt: StoredQuizAttempt) => {
    const startedScope = scopeKeyRef.current;
    setLoadingReviewId(attempt.id);
    setSubmitError(null);
    try {
      const result = await onReviewHistoricalAttempt(attempt, startedScope);
      if (!isMountedRef.current || scopeKeyRef.current !== startedScope) return;
      const enrichedResult = attempt.telemetry
        ? attachTelemetryToGradedResult(result, attempt.telemetry)
        : result;
      setActiveReview({ result: enrichedResult, attempt });
      setMode('review');
    } catch (err) {
      if (!isMountedRef.current || scopeKeyRef.current !== startedScope) return;
      setSubmitError(
        err instanceof Error ? err.message : 'Unable to load explanations for this attempt.'
      );
    } finally {
      if (isMountedRef.current && scopeKeyRef.current === startedScope) {
        setLoadingReviewId(null);
      }
    }
  };

  const handleStartRetake = () => {
    const targetKey = `${scopeKeyRef.current}::${subject}::${day}`;
    retakeActiveRef.current = true;
    hydratedDraftKeyRef.current = targetKey;
    userTouchedAnswersKeyRef.current = targetKey;
    destroyTelemetry();
    const firstQ = questions[0];
    if (firstQ) {
      const engine = new BehavioralTelemetryEngine();
      telemetryRef.current = engine;
      telemetrySessionIdRef.current = `${scopeKeyRef.current}::${subject}::${day}`;
      lastEnteredQuestionIdRef.current = firstQ.id;
      hasScrolledDownRef.current = false;
      lastScrollYRef.current = typeof window !== 'undefined' ? window.scrollY : 0;
      engine.startPaper(buildQuestionMeta(firstQ));
    }
    setAnswers({});
    setCurrentIndex(0);
    setActiveReview(null);
    setSubmitError(null);
    setMode('active');
  };

  // Direct attempt review loading state
  if (
    directReviewAttempt ||
    (initialReviewAttempt &&
      initialReviewAttempt.day === day &&
      (initialReviewAttempt.practiceSubject ?? 'general-science') === subject)
  ) {
    const target = directReviewAttempt ?? initialReviewAttempt;
    const reviewHeading =
      target?.day === 0
        ? `${target.sessionLabel ?? subjectMeta.name} · Attempt #${target.attemptNumber}`
        : `${subjectMeta.shortName} · Day ${String(day).padStart(2, '0')} · Attempt #${target?.attemptNumber ?? 1}`;
    return (
      <div
        className={`max-w-xl mx-auto my-6 rounded-2xl border py-14 px-6 text-center space-y-3 ${
          gardenIsLight
            ? 'bg-[#FAF9F6]/74 border-[#E6E2DA]/85 shadow-[inset_0_1px_0_rgba(255,255,255,0.75)]'
            : 'bg-[#171219]/68 border-white/15 shadow-[inset_0_1px_0_rgba(255,255,255,0.10)]'
        }`}
      >
        <p
          className={`font-display text-xl ${
            gardenIsLight ? 'text-[#23211E]' : 'text-[#FAF3F4]'
          }`}
        >
          Loading {reviewHeading} Review…
        </p>
        <p className={`text-sm ${gardenIsLight ? 'text-[#5E5952]' : 'text-[#DDD2D5]'}`}>
          {isCdsEnglish
            ? 'Preparing your question-by-question CDS English solutions and projected 100-mark score.'
            : 'Preparing your question-by-question explanations and NCERT references.'}
        </p>
      </div>
    );
  }

  // Review Mode
  if (mode === 'review' && activeReview) {
    return (
      <div
        className={
          gardenIsLight
            ? ''
            : 'rounded-2xl bg-[#FAF9F6]/94 border border-white/20 shadow-lg p-4 sm:p-6'
        }
      >
        <QuizReviewView
          key={`${sessionScopeKey}-${activeReview.attempt?.id ?? 'latest'}`}
          result={activeReview.result}
          dayTitle={
            blueprint?.title ??
            activeReview.result.sessionLabel ??
            activeReview.attempt?.sessionLabel ??
            sessionTitle
          }
          attemptMeta={
            activeReview.attempt
              ? {
                  attemptNumber: activeReview.attempt.attemptNumber,
                  submittedAt: activeReview.attempt.submittedAt,
                }
              : undefined
          }
          allDayAttempts={dayAttempts}
          activeAttemptId={activeReview.attempt?.id}
          onSelectAttempt={handleOpenHistoricalAttempt}
          onRetake={handleStartRetake}
          onBackToCalendar={onBackToCalendar}
          onOpenProgress={onOpenProgress}
          bookmarkedIds={bookmarkedIds}
          onToggleBookmark={
            onToggleBookmark ? (qId) => onToggleBookmark(qId, scopeKeyRef.current) : undefined
          }
        />
      </div>
    );
  }

  if (loading) {
    return (
      <div
        className={`max-w-xl mx-auto my-6 rounded-2xl border py-14 px-6 text-center space-y-3 ${
          gardenIsLight
            ? 'bg-[#FAF9F6]/74 border-[#E6E2DA]/85 shadow-[inset_0_1px_0_rgba(255,255,255,0.75)]'
            : 'bg-[#171219]/68 border-white/15 shadow-[inset_0_1px_0_rgba(255,255,255,0.10)]'
        }`}
      >
        <p
          className={`font-display text-xl ${
            gardenIsLight ? 'text-[#23211E]' : 'text-[#FAF3F4]'
          }`}
        >
          Loading {subjectMeta.shortName} · Day {String(day).padStart(2, '0')}…
        </p>
        <p className={`text-sm ${gardenIsLight ? 'text-[#5E5952]' : 'text-[#DDD2D5]'}`}>
          {isCdsEnglish
            ? 'Preparing 20 official-pattern UPSC CDS English questions.'
            : 'Preparing 20 difficulty-graded UPSC CAPF Paper-I questions.'}
        </p>
      </div>
    );
  }

  if (error || !blueprint || questions.length === 0) {
    return (
      <div
        className={`max-w-xl mx-auto my-10 rounded-2xl border p-8 space-y-4 ${
          gardenIsLight
            ? 'bg-[#FAF9F6]/74 border-[#E6E2DA]/85 shadow-[inset_0_1px_0_rgba(255,255,255,0.75)]'
            : 'bg-[#171219]/70 border-white/15 shadow-[inset_0_1px_0_rgba(255,255,255,0.10)]'
        }`}
      >
        <h1
          className={`font-display text-2xl font-semibold ${
            gardenIsLight ? 'text-[#23211E]' : 'text-[#FAF3F4]'
          }`}
        >
          {subjectMeta.shortName} · Day {String(day).padStart(2, '0')} Unavailable
        </h1>
        <p
          className={`text-sm leading-relaxed ${
            gardenIsLight ? 'text-[#5E5952]' : 'text-[#DDD2D5]'
          }`}
        >
          {error || 'Unable to load questions for this session right now. Please try again.'}
        </p>
        <button
          type="button"
          onClick={onBackToCalendar}
          className="min-h-[44px] px-5 py-2.5 rounded-xl bg-[#254D34] text-white text-sm font-medium hover:bg-[#1C3C28] cursor-pointer"
        >
          Return to 50-Day Calendar
        </button>
      </div>
    );
  }

  // Completed Day Overview Mode (revisit historical attempts without overwriting!)
  if (mode === 'overview' && dayAttempts.length > 0) {
    const bestScore = Math.max(...dayAttempts.map((a) => a.score));
    const maxScoreDisplay = isCdsEnglish ? '16.67' : '40';
    const projectedBest = isCdsEnglish ? Math.round(bestScore * 6 * 100) / 100 : null;
    return (
      <div className="max-w-3xl mx-auto space-y-6 pb-16 pt-2">
        <button
          type="button"
          onClick={onBackToCalendar}
          className={`min-h-[42px] px-3.5 py-2 rounded-xl border text-sm font-medium inline-flex items-center gap-2 cursor-pointer transition-colors ${
            gardenIsLight
              ? 'bg-[#FAF9F6]/72 border-[#E6E2DA]/85 text-[#23211E] hover:bg-white/90'
              : 'bg-[#171219]/68 border-white/15 text-[#FAF3F4] hover:bg-[#231B26]/82'
          }`}
        >
          <ArrowLeft className="w-4 h-4" aria-hidden="true" />
          <span>Back to 50-Day Calendar</span>
        </button>

        <section
          className={`rounded-2xl border p-6 sm:p-8 space-y-6 ${
            gardenIsLight
              ? 'bg-[#FAF9F6]/74 border-[#E6E2DA]/85 shadow-[inset_0_1px_0_rgba(255,255,255,0.78)]'
              : 'bg-[#171219]/70 border-white/15 shadow-[inset_0_1px_0_rgba(255,255,255,0.12)]'
          }`}
        >
          <div
            className={`space-y-2 pb-5 border-b ${
              gardenIsLight ? 'border-[#E6E2DA]' : 'border-white/12'
            }`}
          >
            <p
              className={`text-xs font-medium inline-flex items-center gap-1.5 ${
                gardenIsLight ? 'text-[#254D34]' : 'text-[#A8DFBA]'
              }`}
            >
              <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
              <span>
                {subjectMeta.shortName} · Day {String(day).padStart(2, '0')} Completed ·{' '}
                {dayAttempts.length} {dayAttempts.length === 1 ? 'Attempt' : 'Attempts'} Recorded ·
                Best {bestScore.toFixed(2)}/{maxScoreDisplay}
                {projectedBest !== null ? ` (Proj. ${projectedBest.toFixed(1)}/100)` : ''}
              </span>
            </p>
            <h1
              className={`font-display text-2xl sm:text-3xl font-semibold ${
                gardenIsLight ? 'text-[#23211E]' : 'text-[#FAF3F4]'
              }`}
            >
              {blueprint?.title ??
                `${subjectMeta.shortName} · Day ${String(day).padStart(2, '0')} Session`}
            </h1>
            <p className={`text-sm ${gardenIsLight ? 'text-[#5E5952]' : 'text-[#DDD2D5]'}`}>
              Revisit any completed attempt below to inspect detailed explanations, or start a fresh
              retake. Original scores are preserved permanently.
            </p>
          </div>

          <div className="flex flex-wrap gap-3">
            <button
              type="button"
              onClick={handleStartRetake}
              className="min-h-[46px] px-5 py-2.5 rounded-xl bg-[#254D34] text-white text-sm font-medium hover:bg-[#1C3C28] inline-flex items-center gap-2 cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" aria-hidden="true" />
              <span>Start New Retake (Attempt #{dayAttempts.length + 1})</span>
            </button>
            <button
              type="button"
              onClick={() => handleOpenHistoricalAttempt(dayAttempts[dayAttempts.length - 1])}
              disabled={loadingReviewId !== null}
              className={`min-h-[46px] px-5 py-2.5 rounded-xl border text-sm font-medium inline-flex items-center gap-2 cursor-pointer disabled:opacity-60 ${
                gardenIsLight
                  ? 'bg-[#EBF2EC]/85 border-[#C8DACB] text-[#254D34] hover:bg-[#DCE8DF]'
                  : 'bg-[#1B3826]/75 border-[#7FB692]/35 text-[#B4E8C5] hover:bg-[#234730]'
              }`}
            >
              <Play className="w-4 h-4" aria-hidden="true" />
              <span>Review Latest Attempt</span>
            </button>
          </div>

          {submitError && (
            <p className="text-sm text-[#864427] bg-[#F9EFE8] border border-[#E7CFC0] rounded-xl px-4 py-3">
              {submitError}
            </p>
          )}

          <div className="space-y-3 pt-2">
            <h2
              className={`text-xs font-semibold inline-flex items-center gap-1.5 ${
                gardenIsLight ? 'text-[#5E5952]' : 'text-[#DDD2D5]'
              }`}
            >
              <History className="w-4 h-4" aria-hidden="true" />
              <span>
                Attempt History for {subjectMeta.shortName} · Day {day}
              </span>
            </h2>

            <div
              className={`divide-y border rounded-xl overflow-hidden ${
                gardenIsLight
                  ? 'divide-[#E6E2DA] border-[#E6E2DA]'
                  : 'divide-white/10 border-white/14'
              }`}
            >
              {[...dayAttempts].reverse().map((att) => {
                const proj = isCdsEnglish
                  ? (att.projectedPaperScore ?? Math.round(att.score * 6 * 100) / 100)
                  : null;
                return (
                  <div
                    key={att.id}
                    className={`p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                      gardenIsLight ? 'bg-[#FAF9F6]/65' : 'bg-white/[0.04]'
                    }`}
                  >
                    <div className="space-y-0.5">
                      <p
                        className={`text-sm font-semibold font-mono tabular-nums ${
                          gardenIsLight ? 'text-[#23211E]' : 'text-[#FAF3F4]'
                        }`}
                      >
                        Attempt #{att.attemptNumber} · Score {att.score.toFixed(2)} / {att.maxScore}
                        {proj !== null ? ` · Proj. ${proj.toFixed(1)}/100` : ''}
                      </p>
                      <p
                        className={`text-xs font-mono tabular-nums ${
                          gardenIsLight ? 'text-[#5E5952]' : 'text-[#D6C9CD]'
                        }`}
                      >
                        {att.correctCount} correct · {att.incorrectCount} incorrect ·{' '}
                        {att.unansweredCount} skipped · {att.accuracyPct}% accuracy ·{' '}
                        {(() => {
                          const d = new Date(att.submittedAt);
                          return Number.isFinite(d.getTime()) ? d.toLocaleString() : 'Date unavailable';
                        })()}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleOpenHistoricalAttempt(att)}
                      disabled={loadingReviewId === att.id}
                      className={`min-h-[40px] px-4 py-2 rounded-xl border text-xs font-medium cursor-pointer whitespace-nowrap self-start sm:self-center ${
                        gardenIsLight
                          ? 'bg-white/85 border-[#E6E2DA] text-[#23211E] hover:bg-[#F3F1EC]'
                          : 'bg-white/10 border-white/18 text-[#FAF3F4] hover:bg-white/18'
                      }`}
                    >
                      {loadingReviewId === att.id ? 'Loading…' : 'Review Solutions'}
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        </section>
      </div>
    );
  }

  // Active Distraction-Free Quiz Mode
  return (
    <div className="pb-24 md:pb-12 pt-1">
      {/* Compact Session Header Bar (zero mid-word clipping on 320px–430px + responsive palette trigger) */}
      <div
        className={`flex items-center justify-between gap-2 sm:gap-3 rounded-2xl border px-3.5 py-3 sm:px-5 sm:py-3.5 mb-4 sm:mb-5 transition-colors duration-500 ${
          gardenIsLight
            ? 'bg-[#FAF9F6]/72 border-[#E6E2DA]/85 shadow-[inset_0_1px_0_rgba(255,255,255,0.75)]'
            : 'bg-[#171219]/68 border-white/15 shadow-[inset_0_1px_0_rgba(255,255,255,0.10)]'
        }`}
      >
        <div className="flex items-center gap-2 sm:gap-3 min-w-0 flex-1">
          <button
            type="button"
            onClick={onBackToCalendar}
            aria-label="Back to 50-Day Calendar"
            className={`min-h-[38px] min-w-[38px] sm:min-h-[40px] sm:min-w-[40px] rounded-xl border flex items-center justify-center cursor-pointer shrink-0 transition-colors ${
              gardenIsLight
                ? 'bg-white/75 border-[#E6E2DA] text-[#23211E] hover:bg-white'
                : 'bg-white/10 border-white/18 text-[#FAF3F4] hover:bg-white/18'
            }`}
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <div className="min-w-0 flex-1 space-y-0.5">
            <div
              className={`flex items-center gap-1.5 sm:gap-2 min-w-0 font-mono text-[11px] sm:text-xs tabular-nums ${
                gardenIsLight ? 'text-[#5E5952]' : 'text-[#DDD2D5]'
              }`}
            >
              <span className="truncate">
                <span className="hidden sm:inline">{subjectMeta.shortName} · </span>
                <span className="sm:hidden">D</span>
                <span className="hidden sm:inline">Day </span>
                {String(day).padStart(2, '0')} ·{' '}
                <span className="sm:hidden">Q</span>
                <span className="hidden sm:inline">Question </span>
                {currentIndex + 1}/{questions.length}
              </span>
              <span
                className={`shrink-0 inline-flex items-center rounded-md border px-1.5 py-0.5 text-[10px] sm:text-[11px] font-semibold whitespace-nowrap leading-none ${
                  gardenIsLight
                    ? 'bg-[#EBF2EC]/90 border-[#C8DACB] text-[#254D34]'
                    : 'bg-[#1B3826]/78 border-[#7FB692]/35 text-[#B4E8C5]'
                }`}
                aria-label={`${attemptedCount} of ${questions.length} attempted`}
              >
                <span className="sm:hidden">
                  {attemptedCount}/{questions.length}
                </span>
                <span className="hidden sm:inline">{attemptedCount} Attempted</span>
              </span>
            </div>
            <h1
              className={`font-display text-sm sm:text-lg font-semibold truncate ${
                gardenIsLight ? 'text-[#23211E]' : 'text-[#FAF3F4]'
              }`}
            >
              {sessionTitle}
            </h1>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {/* Palette Toggle: Tablet always, AND Desktop when reading-passage split-view owns both columns */}
          <button
            type="button"
            onClick={() => setShowPaletteDrawer(true)}
            aria-label={`Open Question Palette (${attemptedCount} of ${questions.length} answered)`}
            className={`hidden md:inline-flex ${
              hasPassage ? '' : 'lg:hidden'
            } min-h-[42px] px-3.5 py-2 rounded-xl border text-xs sm:text-sm font-medium items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 transition-colors ${
              gardenIsLight
                ? 'bg-white/75 border-[#E6E2DA] text-[#23211E] hover:bg-white'
                : 'bg-white/10 border-white/18 text-[#FAF3F4] hover:bg-white/18'
            }`}
          >
            <Grid
              className={`w-4 h-4 ${gardenIsLight ? 'text-[#5E5952]' : 'text-[#DDD2D5]'}`}
              aria-hidden="true"
            />
            <span className="font-mono tabular-nums">
              <span className="lg:hidden">{attemptedCount}/{questions.length}</span>
              <span className="hidden lg:inline">
                Palette ({attemptedCount}/{questions.length})
              </span>
            </span>
          </button>

          <button
            type="button"
            onClick={() => setShowConfirmModal(true)}
            aria-label="Submit Test"
            className="min-h-[38px] sm:min-h-[42px] px-3 lg:px-5 py-2 rounded-xl bg-[#254D34] text-white text-xs sm:text-sm font-medium hover:bg-[#1C3C28] inline-flex items-center gap-1.5 sm:gap-2 cursor-pointer whitespace-nowrap shrink-0 shadow-sm"
          >
            <Send className="w-3.5 h-3.5 sm:w-4 sm:h-4" aria-hidden="true" />
            <span className="lg:hidden">Submit</span>
            <span className="hidden lg:inline">Submit Test</span>
          </button>
        </div>
      </div>

      {/* Linear Session Progress Bar */}
      <div
        className={`w-full h-1.5 rounded-full overflow-hidden mb-4 sm:mb-5 ${
          gardenIsLight ? 'bg-[#EBE8E1]/75' : 'bg-white/14'
        }`}
        aria-hidden="true"
      >
        <div
          className={`h-full transition-all duration-200 ${
            gardenIsLight ? 'bg-[#254D34]' : 'bg-[#82C99A]'
          }`}
          style={{ width: `${((currentIndex + 1) / questions.length) * 100}%` }}
        />
      </div>

      {/* Mobile / Tablet Highlighted Live Cutoff Strip */}
      {questions.length > 0 && (
        <div
          className={`lg:hidden mb-4 rounded-xl border px-3.5 py-2.5 flex items-center justify-between gap-3 ${
            gardenIsLight
              ? 'bg-[#FFFBEB] border-[#F59E0B]/65 text-[#78350F] shadow-[0_2px_10px_rgba(217,119,6,0.10)]'
              : 'bg-[#F59E0B]/14 border-[#FBBF24]/50 text-[#FEF3C7] shadow-[0_0_16px_rgba(245,158,11,0.14)]'
          }`}
        >
          <div className="flex items-center gap-2 min-w-0">
            <span
              className={`h-2 w-2 shrink-0 rounded-full ${
                gardenIsLight ? 'bg-[#D97706]' : 'bg-[#FBBF24]'
              }`}
              aria-hidden="true"
            />
            <div className="min-w-0">
              <p className="text-[11px] font-semibold uppercase tracking-wider opacity-85">
                Live Cutoff
              </p>
              <p className="font-mono text-xs font-semibold tabular-nums truncate">
                At Q{currentIndex + 1}:{' '}
                {(currentCutoffEntry?.cumulativeCutoffAtThisQuestion ?? 0).toFixed(2)} /{' '}
                {sessionCutoffs.totalCutoff.toFixed(2)}
              </p>
            </div>
          </div>
          <div className="text-right shrink-0">
            <p className="font-mono text-base font-bold tabular-nums leading-tight">
              {sessionCutoffs.totalCutoff.toFixed(2)}
              <span className="text-xs font-medium opacity-75"> / {sessionCutoffs.maxMarks}</span>
            </p>
            <p className="font-mono text-[11px] font-semibold tabular-nums opacity-85">
              {sessionCutoffs.cutoffPercent}% target
            </p>
          </div>
        </div>
      )}

      {/* Mobile / Tablet Collapsible Reading Passage for Cloze & RC */}
      {hasPassage && currentQuestion?.passageText && (
        <section
          aria-label="Reading Passage"
          className={`lg:hidden mb-5 rounded-2xl border overflow-hidden ${
            gardenIsLight
              ? 'bg-[#FFFEFA]/76 border-[#E6E2DA]/85 shadow-[inset_0_1px_0_rgba(255,255,255,0.75)]'
              : 'bg-[#171219]/72 border-white/15 shadow-[inset_0_1px_0_rgba(255,255,255,0.10)]'
          }`}
        >
          <button
            type="button"
            onClick={() => setMobilePassageOpen((open) => !open)}
            aria-expanded={mobilePassageOpen}
            className={`w-full px-4 py-3 flex items-center justify-between gap-2 text-left border-b cursor-pointer ${
              gardenIsLight
                ? 'bg-[#F3F1EC]/70 border-[#E6E2DA]'
                : 'bg-white/[0.05] border-white/12'
            }`}
          >
            <span
              className={`inline-flex items-center gap-2 text-xs font-semibold min-w-0 ${
                gardenIsLight ? 'text-[#23211E]' : 'text-[#FAF3F4]'
              }`}
            >
              <BookOpen
                className={`w-4 h-4 shrink-0 ${
                  gardenIsLight ? 'text-[#264962]' : 'text-[#8BC4E8]'
                }`}
                aria-hidden="true"
              />
              <span className="truncate">
                {currentQuestion.passageTitle || 'Reading Passage'}
              </span>
            </span>
            <span
              className={`inline-flex items-center gap-1 text-xs font-medium shrink-0 ${
                gardenIsLight ? 'text-[#264962]' : 'text-[#8BC4E8]'
              }`}
            >
              <span>{mobilePassageOpen ? 'Hide' : 'Read'}</span>
              {mobilePassageOpen ? (
                <ChevronUp className="w-4 h-4" aria-hidden="true" />
              ) : (
                <ChevronDown className="w-4 h-4" aria-hidden="true" />
              )}
            </span>
          </button>
          {mobilePassageOpen && (
            <div className="p-4 max-h-[42vh] overflow-y-auto">
              <PassagePane
                passageTitle={undefined}
                passageText={currentQuestion.passageText}
                activeBlank={currentQuestion.highlightText}
                compact
                gardenIsLight={gardenIsLight}
              />
            </div>
          )}
        </section>
      )}

      {/* Main Workspace: Desktop Split-View for Cloze/RC, or Question + Palette Sidebar for Standard */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Desktop Pinned Scrollable Reading Pane for Cloze & Reading Comprehension */}
        {hasPassage && currentQuestion?.passageText && (
          <aside
            aria-label="Reading Passage Panel"
            className={`hidden lg:block lg:col-span-6 rounded-2xl border p-6 sticky top-20 max-h-[calc(100vh-116px)] overflow-y-auto ${
              gardenIsLight
                ? 'bg-[#FFFEFA]/76 border-[#E6E2DA]/85 shadow-[inset_0_1px_0_rgba(255,255,255,0.75)]'
                : 'bg-[#171219]/72 border-white/15 shadow-[inset_0_1px_0_rgba(255,255,255,0.10)]'
            }`}
          >
            <PassagePane
              passageTitle={currentQuestion.passageTitle}
              passageText={currentQuestion.passageText}
              activeBlank={currentQuestion.highlightText}
              gardenIsLight={gardenIsLight}
            />
          </aside>
        )}

        {/* Question Card Column */}
        <div className={`${hasPassage ? 'lg:col-span-6' : 'lg:col-span-8'} space-y-5`}>
          {currentQuestion && (
            <article
              className={`rounded-2xl border p-5 sm:p-8 space-y-6 transition-colors duration-500 ${
                gardenIsLight
                  ? 'bg-[#FAF9F6]/72 border-[#E6E2DA]/85 shadow-[inset_0_1px_0_rgba(255,255,255,0.80)]'
                  : 'bg-[#171219]/70 border-white/15 shadow-[inset_0_1px_0_rgba(255,255,255,0.12)]'
              }`}
            >
              {/* Subject + Format / Difficulty metadata & bookmark toggle */}
              <div
                className={`flex flex-wrap items-center justify-between gap-2 text-xs ${
                  gardenIsLight ? 'text-[#5E5952]' : 'text-[#DDD2D5]'
                }`}
              >
                <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                  <SubjectBadge subject={currentQuestion.subject} compact={isCdsEnglish} />
                  <DifficultyBadge
                    difficulty={currentQuestion.difficulty}
                    difficultyTier={currentQuestion.difficultyTier}
                  />
                  <CutoffBadge
                    questionCutoff={
                      currentQuestion.questionCutoff ?? currentCutoffEntry?.questionCutoff
                    }
                    difficultyLevel={
                      currentQuestion.difficultyLevel ?? currentCutoffEntry?.difficulty
                    }
                    cumulativeCutoff={currentCutoffEntry?.cumulativeCutoffAtThisQuestion}
                    totalCutoff={sessionCutoffs.totalCutoff}
                    cutoffPercent={sessionCutoffs.cutoffPercent}
                    gardenIsLight={gardenIsLight}
                  />
                  <span
                    className={`text-[11px] sm:text-xs ${
                      gardenIsLight ? 'text-[#5E5952]' : 'text-[#DDD2D5]'
                    }`}
                  >
                    {formatQuestionMetadataLine(
                      currentFormatLabel,
                      currentQuestion.subtopic,
                      currentQuestion.topic
                    )}
                  </span>
                </div>
                <div className="flex items-center gap-2.5 shrink-0">
                  {(currentQuestion.examCycle ||
                    currentQuestion.sourceClassification === 'Exact PYQ' ||
                    currentQuestion.sourceClassification === 'PYQ-based variation' ||
                    Boolean(currentQuestion.pyqYear ?? currentQuestion.sourceYear)) && (
                    <span className="font-mono text-[11px] tabular-nums">
                      {currentQuestion.examCycle
                        ? currentQuestion.examCycle
                        : `${currentQuestion.sourceClassification}${
                            currentQuestion.pyqYear ?? currentQuestion.sourceYear
                              ? ` (${currentQuestion.pyqYear ?? currentQuestion.sourceYear})`
                              : ''
                          }`}
                    </span>
                  )}
                  {onToggleBookmark && (() => {
                    const isCurrentBookmarked = bookmarkedSet.has(currentQuestion.id);
                    return (
                    <button
                      type="button"
                      onClick={() => {
                        telemetryRef.current?.onToggleMarkForReview(!isCurrentBookmarked);
                        onToggleBookmark(currentQuestion.id, scopeKeyRef.current);
                      }}
                      aria-pressed={isCurrentBookmarked}
                      aria-label={
                        isCurrentBookmarked
                          ? `Remove bookmark for Question ${currentQuestion.order}`
                          : `Bookmark Question ${currentQuestion.order}`
                      }
                      className={`min-h-[36px] px-3 py-1 rounded-xl border text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap transition-colors ${
                        isCurrentBookmarked
                          ? gardenIsLight
                            ? 'bg-[#F1EEF6] border-[#D7CFE6] text-[#4A3966]'
                            : 'bg-[#3B2C54]/75 border-[#BDA5E3]/40 text-[#EFE5FC]'
                          : gardenIsLight
                            ? 'bg-[#FAF9F6]/80 border-[#E6E2DA] text-[#5E5952] hover:text-[#23211E]'
                            : 'bg-white/[0.08] border-white/16 text-[#E2D6DA] hover:bg-white/[0.16] hover:text-[#FAF3F4]'
                      }`}
                    >
                      {isCurrentBookmarked ? (
                        <BookmarkCheck className="w-3.5 h-3.5" aria-hidden="true" />
                      ) : (
                        <Bookmark className="w-3.5 h-3.5" aria-hidden="true" />
                      )}
                      <span>{isCurrentBookmarked ? 'Bookmarked' : 'Bookmark'}</span>
                    </button>
                    );
                  })()}
                </div>
              </div>

              {/* Specialized Safe Question Stem Renderer */}
              <QuestionStemRenderer
                stem={currentQuestion.stem}
                orderNumber={currentQuestion.order}
                questionFormat={currentQuestion.questionFormat}
                parts={currentQuestion.parts}
                s1={currentQuestion.s1}
                s6={currentQuestion.s6}
                gardenIsLight={gardenIsLight}
                onPointerEnter={(e) => {
                  const pType = normalizePointerMode(e.pointerType);
                  if (pType !== 'unknown') lastPointerModeRef.current = pType;
                  telemetryRef.current?.onStemRevisit(pType);
                }}
              />

              {/* Selectable Options A-D */}
              <div
                className="space-y-3"
                role="radiogroup"
                aria-label={`Options for Question ${currentQuestion.order}`}
              >
                {OPTION_KEYS.map((key) => {
                  const selected = answers[currentQuestion.id] === key;
                  return (
                    <button
                      key={key}
                      type="button"
                      role="radio"
                      aria-checked={selected}
                      onPointerEnter={(e) => {
                        const pType = normalizePointerMode(e.pointerType);
                        if (pType !== 'unknown') lastPointerModeRef.current = pType;
                        telemetryRef.current?.onOptionHoverStart(key, pType);
                      }}
                      onPointerLeave={() => telemetryRef.current?.onOptionHoverEnd(key)}
                      onClick={(e) =>
                        handleSelectOption(
                          currentQuestion.id,
                          key,
                          normalizePointerMode((e.nativeEvent as PointerEvent).pointerType)
                        )
                      }
                      className={`w-full text-left min-h-[54px] rounded-xl border px-4 py-3.5 flex items-start gap-3.5 cursor-pointer transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#264962] ${
                        gardenIsLight
                          ? selected
                            ? 'bg-[#EAF2F7]/90 border-[#264962] text-[#1A3548]'
                            : 'bg-[#FAF9F6]/68 border-[#E6E2DA]/85 text-[#23211E] hover:bg-white/88 hover:border-[#CFC9BE]'
                          : selected
                            ? 'bg-[#234157]/75 border-[#8BC4E8] text-[#F2F8FC]'
                            : 'bg-white/[0.06] border-white/14 text-[#F3ECEF] hover:bg-white/[0.12] hover:border-white/28'
                      }`}
                    >
                      <span
                        className={`w-7 h-7 rounded-lg font-mono text-xs font-semibold flex items-center justify-center shrink-0 mt-0.5 border ${
                          gardenIsLight
                            ? selected
                              ? 'bg-[#264962] text-white border-[#264962]'
                              : 'bg-white/85 border-[#E6E2DA] text-[#5E5952]'
                            : selected
                              ? 'bg-[#78B9E0] text-[#0F2433] border-[#78B9E0]'
                              : 'bg-white/10 border-white/18 text-[#E2D6DA]'
                        }`}
                      >
                        {key}
                      </span>
                      <span className="text-sm sm:text-[15px] leading-relaxed pt-0.5">
                        {currentQuestion.options[key]}
                      </span>
                    </button>
                  );
                })}
              </div>

              {/* Footer Row inside card: shown only when Clear Selection applies */}
              {answers[currentQuestion.id] && (
                <div
                  className={`pt-4 border-t flex items-center justify-end text-xs ${
                    gardenIsLight
                      ? 'border-[#E6E2DA]/70 text-[#5E5952]'
                      : 'border-white/12 text-[#D6C9CD]'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => handleClearOption(currentQuestion.id)}
                    className={`min-h-[36px] px-3 py-1 rounded-lg text-xs font-medium cursor-pointer whitespace-nowrap ${
                      gardenIsLight
                        ? 'text-[#864427] hover:bg-[#F9EFE8]'
                        : 'text-[#F2B193] hover:bg-[#5E2D1A]/45'
                    }`}
                  >
                    Clear selection
                  </button>
                </div>
              )}
            </article>
          )}

          {/* Desktop Prev / Next Controls */}
          <div className="hidden md:flex items-center justify-between gap-4">
            <button
              type="button"
              onClick={() => handleNavigate(currentIndex - 1)}
              disabled={currentIndex === 0}
              className={`min-h-[44px] px-5 py-2.5 rounded-xl border text-sm font-medium disabled:opacity-40 disabled:cursor-not-allowed inline-flex items-center gap-2 cursor-pointer transition-colors ${
                gardenIsLight
                  ? 'bg-[#FAF9F6]/72 border-[#E6E2DA]/85 text-[#23211E] hover:bg-white/90'
                  : 'bg-[#171219]/68 border-white/16 text-[#FAF3F4] hover:bg-[#241B28]/82'
              }`}
            >
              <ChevronLeft className="w-4 h-4" aria-hidden="true" />
              <span>Previous</span>
            </button>

            <span
              className={`font-mono text-xs tabular-nums ${
                gardenIsLight ? 'text-[#5E5952]' : 'text-[#E3D7DA]'
              }`}
            >
              {currentIndex + 1} / {questions.length}
            </span>

            {currentIndex < questions.length - 1 ? (
              <button
                type="button"
                onClick={() => handleNavigate(currentIndex + 1)}
                className={`min-h-[44px] px-5 py-2.5 rounded-xl text-sm font-medium inline-flex items-center gap-2 cursor-pointer transition-colors ${
                  gardenIsLight
                    ? 'bg-[#23211E] text-white hover:bg-[#3A3732]'
                    : 'bg-[#FAF3F4] text-[#171219] hover:bg-white'
                }`}
              >
                <span>Next Question</span>
                <ChevronRight className="w-4 h-4" aria-hidden="true" />
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setShowConfirmModal(true)}
                className="min-h-[44px] px-5 py-2.5 rounded-xl bg-[#254D34] text-white text-sm font-medium hover:bg-[#1C3C28] inline-flex items-center gap-2 cursor-pointer"
              >
                <Send className="w-4 h-4" aria-hidden="true" />
                <span>Review &amp; Submit</span>
              </button>
            )}
          </div>
        </div>

        {/* Desktop Question Palette Sidebar (standard mode when reading pane is not active) */}
        {!hasPassage && (
          <aside
            className={`hidden lg:block lg:col-span-4 rounded-2xl border p-6 space-y-5 sticky top-20 transition-colors duration-500 ${
              gardenIsLight
                ? 'bg-[#FAF9F6]/70 border-[#E6E2DA]/85 shadow-[inset_0_1px_0_rgba(255,255,255,0.75)]'
                : 'bg-[#171219]/74 border-white/15 shadow-[inset_0_1px_0_rgba(255,255,255,0.10)]'
            }`}
          >
            <div className="flex items-center justify-between">
              <h2
                className={`font-display text-base font-semibold ${
                  gardenIsLight ? 'text-[#23211E]' : 'text-[#FAF3F4]'
                }`}
              >
                Question Palette
              </h2>
              <span
                className={`font-mono text-xs tabular-nums ${
                  gardenIsLight ? 'text-[#5E5952]' : 'text-[#DDD2D5]'
                }`}
              >
                {attemptedCount}/{questions.length} answered
              </span>
            </div>

            <div className="grid grid-cols-5 gap-2">
              {questions.map((q, idx) => {
                const isCurrent = idx === currentIndex;
                const isAttempted = Boolean(answers[q.id]);

                let btnStyle = gardenIsLight
                  ? 'bg-[#FAF9F6]/72 text-[#5E5952] border-[#E6E2DA]/85 hover:bg-white/90'
                  : 'bg-white/[0.06] text-[#DDD2D5] border-white/14 hover:bg-white/[0.14]';
                if (isCurrent) {
                  btnStyle = gardenIsLight
                    ? 'bg-[#23211E] text-white border-[#23211E]'
                    : 'bg-[#FAF3F4] text-[#171219] border-[#FAF3F4] font-semibold';
                } else if (isAttempted) {
                  btnStyle = gardenIsLight
                    ? 'bg-[#EBF2EC]/90 text-[#254D34] border-[#C8DACB] font-semibold'
                    : 'bg-[#1B3826]/78 text-[#B4E8C5] border-[#7FB692]/38 font-semibold';
                }

                return (
                  <button
                    key={q.id}
                    type="button"
                    onClick={() => handleNavigate(idx)}
                    aria-label={`Go to Question ${idx + 1}, ${
                      isAttempted ? 'Attempted' : 'Unanswered'
                    }`}
                    className={`h-10 rounded-xl border font-mono text-xs tabular-nums flex items-center justify-center cursor-pointer transition-colors ${btnStyle}`}
                  >
                    {idx + 1}
                  </button>
                );
              })}
            </div>

            {/* Explicit Legend */}
            <div
              className={`pt-3 border-t space-y-2 text-xs ${
                gardenIsLight
                  ? 'border-[#E6E2DA]/70 text-[#5E5952]'
                  : 'border-white/12 text-[#D6C9CD]'
              }`}
            >
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-2">
                  <span
                    className={`w-3.5 h-3.5 rounded border ${
                      gardenIsLight
                        ? 'bg-[#EBF2EC] border-[#C8DACB]'
                        : 'bg-[#1B3826]/78 border-[#7FB692]/40'
                    }`}
                  />
                  <span>Attempted</span>
                </span>
                <span
                  className={`font-mono tabular-nums ${
                    gardenIsLight ? 'text-[#23211E]' : 'text-[#FAF3F4]'
                  }`}
                >
                  {attemptedCount}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-2">
                  <span
                    className={`w-3.5 h-3.5 rounded border ${
                      gardenIsLight
                        ? 'bg-[#FAF9F6] border-[#E6E2DA]'
                        : 'bg-white/[0.06] border-white/16'
                    }`}
                  />
                  <span>Unanswered</span>
                </span>
                <span
                  className={`font-mono tabular-nums ${
                    gardenIsLight ? 'text-[#23211E]' : 'text-[#FAF3F4]'
                  }`}
                >
                  {unansweredCount}
                </span>
              </div>
            </div>

            {/* Marking / Structure Reference */}
            <div
              className={`pt-3 border-t text-xs space-y-1 ${
                gardenIsLight
                  ? 'border-[#E6E2DA]/70 text-[#5E5952]'
                  : 'border-white/12 text-[#D6C9CD]'
              }`}
            >
              {isCdsEnglish ? (
                <>
                  <p
                    className={`font-medium ${
                      gardenIsLight ? 'text-[#23211E]' : 'text-[#FAF3F4]'
                    }`}
                  >
                    Official CDS English Scoring
                  </p>
                  <p className="font-mono text-[11px] tabular-nums">
                    +0.833 correct · −0.277 wrong · 0 skipped
                  </p>
                  <p className="font-mono text-[11px] tabular-nums">
                    20 Qs = 16.67 max · Projected / 100
                  </p>
                </>
              ) : (
                <>
                  <p
                    className={`font-medium ${
                      gardenIsLight ? 'text-[#23211E]' : 'text-[#FAF3F4]'
                    }`}
                  >
                    Daily Difficulty Progression
                  </p>
                  <p className="font-mono text-[11px] tabular-nums">Q1–5 Basic · Q6–12 Standard</p>
                  <p className="font-mono text-[11px] tabular-nums">
                    Q13–17 Advanced · Q18–20 Challenging
                  </p>
                </>
              )}
              {questions.length > 0 && (() => {
                const cum = currentCutoffEntry?.cumulativeCutoffAtThisQuestion ?? 0;
                const total = sessionCutoffs.totalCutoff;
                const cumPct = total > 0 ? Math.min(100, Math.round((cum / total) * 100)) : 0;
                return (
                  <div
                    className={`mt-3 rounded-xl border p-3.5 space-y-2.5 ${
                      gardenIsLight
                        ? 'bg-[#FFFBEB] border-[#F59E0B]/70 text-[#78350F] shadow-[0_3px_12px_rgba(217,119,6,0.12)]'
                        : 'bg-[#F59E0B]/14 border-[#FBBF24]/50 text-[#FEF3C7] shadow-[0_0_20px_rgba(245,158,11,0.16)]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider">
                        <span
                          className={`h-2 w-2 rounded-full ${
                            gardenIsLight ? 'bg-[#D97706]' : 'bg-[#FBBF24]'
                          }`}
                          aria-hidden="true"
                        />
                        <span>Dynamic Cutoff</span>
                      </span>
                      <span
                        className={`rounded-md px-1.5 py-0.5 font-mono text-[11px] font-bold tabular-nums ${
                          gardenIsLight
                            ? 'bg-[#F59E0B]/20 text-[#92400E]'
                            : 'bg-[#FBBF24]/22 text-[#FDE68A]'
                        }`}
                      >
                        {sessionCutoffs.cutoffPercent}%
                      </span>
                    </div>

                    <div className="flex items-baseline justify-between gap-2">
                      <p className="font-mono text-2xl font-bold tabular-nums leading-none">
                        {total.toFixed(2)}
                        <span className="text-sm font-medium opacity-75">
                          {' '}
                          / {sessionCutoffs.maxMarks}
                        </span>
                      </p>
                      <span className="text-[11px] font-medium opacity-80">target score</span>
                    </div>

                    <div className="space-y-1">
                      <div className="flex items-center justify-between font-mono text-[11px] font-semibold tabular-nums">
                        <span>Cumulative at Q{currentIndex + 1}</span>
                        <span>
                          {cum.toFixed(2)} / {total.toFixed(2)}
                        </span>
                      </div>
                      <div
                        className={`h-1.5 w-full rounded-full overflow-hidden ${
                          gardenIsLight ? 'bg-[#F59E0B]/20' : 'bg-white/15'
                        }`}
                        aria-hidden="true"
                      >
                        <div
                          className={`h-full rounded-full transition-all duration-200 ${
                            gardenIsLight ? 'bg-[#D97706]' : 'bg-[#FBBF24]'
                          }`}
                          style={{ width: `${cumPct}%` }}
                        />
                      </div>
                    </div>
                  </div>
                );
              })()}
            </div>
          </aside>
        )}
      </div>

      {/* Mobile Compact Bottom Quiz Bar (<= 58px height for 15% sticky budget) */}
      <div
        className={`md:hidden fixed bottom-0 inset-x-0 z-30 h-[58px] border-t px-3 flex items-center justify-between gap-2 backdrop-blur-md shadow-[0_-4px_16px_rgba(0,0,0,0.12)] ${
          gardenIsLight
            ? 'bg-[#FAF9F6]/96 border-[#E6E2DA]'
            : 'bg-[#171219]/96 border-white/18'
        }`}
      >
        <button
          type="button"
          onClick={() => handleNavigate(currentIndex - 1)}
          disabled={currentIndex === 0}
          className={`min-h-[44px] px-3.5 rounded-xl border text-xs font-medium disabled:opacity-40 inline-flex items-center gap-1 cursor-pointer touch-manipulation ${
            gardenIsLight
              ? 'border-[#E6E2DA] bg-white text-[#23211E]'
              : 'border-white/18 bg-white/12 text-[#FAF3F4]'
          }`}
        >
          <ChevronLeft className="w-4 h-4" aria-hidden="true" />
          <span>Prev</span>
        </button>

        <button
          type="button"
          onClick={() => setShowPaletteDrawer(true)}
          className={`min-h-[44px] px-3.5 rounded-xl border text-xs font-mono font-medium tabular-nums inline-flex items-center gap-1.5 cursor-pointer touch-manipulation ${
            gardenIsLight
              ? 'border-[#E6E2DA] bg-white text-[#23211E]'
              : 'border-white/18 bg-white/12 text-[#FAF3F4]'
          }`}
        >
          <Grid
            className={`w-4 h-4 ${gardenIsLight ? 'text-[#5E5952]' : 'text-[#DDD2D5]'}`}
            aria-hidden="true"
          />
          <span>
            Palette ({attemptedCount}/{questions.length})
          </span>
        </button>

        {currentIndex < questions.length - 1 ? (
          <button
            type="button"
            onClick={() => handleNavigate(currentIndex + 1)}
            className={`min-h-[44px] px-4 rounded-xl text-xs font-medium inline-flex items-center gap-1 cursor-pointer touch-manipulation ${
              gardenIsLight ? 'bg-[#23211E] text-white' : 'bg-[#FAF3F4] text-[#171219]'
            }`}
          >
            <span>Next</span>
            <ChevronRight className="w-4 h-4" aria-hidden="true" />
          </button>
        ) : (
          <button
            type="button"
            onClick={() => setShowConfirmModal(true)}
            className="min-h-[44px] px-4 rounded-xl bg-[#254D34] text-white text-xs font-medium inline-flex items-center gap-1 cursor-pointer touch-manipulation"
          >
            <span>Submit</span>
          </button>
        )}
      </div>

      {/* Responsive Question Palette Sheet (Mobile) / Slide-Over Drawer (Tablet + Desktop Split-View) */}
      {showPaletteDrawer && (
        <div
          className={`fixed inset-0 z-50 bg-black/45 flex items-end justify-center md:items-stretch md:justify-end ${
            hasPassage ? '' : 'lg:hidden'
          }`}
          role="dialog"
          aria-modal="true"
          aria-label="Question Palette"
          onClick={(e) => {
            if (e.target === e.currentTarget) setShowPaletteDrawer(false);
          }}
        >
          <div
            className={`w-full md:w-[360px] border rounded-t-3xl md:rounded-none md:rounded-l-2xl p-5 sm:p-6 pb-7 space-y-5 max-h-[82vh] md:max-h-full md:h-full overflow-y-auto shadow-2xl ${
              gardenIsLight
                ? 'bg-[#FAF9F6]/94 border-[#E6E2DA] text-[#23211E]'
                : 'bg-[#1B151E]/94 border-white/16 text-[#FAF3F4]'
            }`}
          >
            <div className="flex items-center justify-between gap-3">
              <div>
                <h2
                  className={`font-display text-lg font-semibold ${
                    gardenIsLight ? 'text-[#23211E]' : 'text-[#FAF3F4]'
                  }`}
                >
                  Question Palette
                </h2>
                <p
                  className={`text-xs font-mono tabular-nums ${
                    gardenIsLight ? 'text-[#5E5952]' : 'text-[#DDD2D5]'
                  }`}
                >
                  {attemptedCount} Attempted · {unansweredCount} Unanswered
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowPaletteDrawer(false)}
                aria-label="Close question palette"
                className={`min-h-[44px] min-w-[44px] rounded-xl border flex items-center justify-center cursor-pointer ${
                  gardenIsLight
                    ? 'border-[#E6E2DA] text-[#23211E] hover:bg-[#F3F1EC]'
                    : 'border-white/18 text-[#FAF3F4] hover:bg-white/12'
                }`}
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-5 gap-2.5">
              {questions.map((q, idx) => {
                const isCurrent = idx === currentIndex;
                const isAttempted = Boolean(answers[q.id]);
                let cls = gardenIsLight
                  ? 'bg-[#FAF9F6] text-[#5E5952] border-[#E6E2DA] hover:bg-[#F3F1EC]'
                  : 'bg-white/[0.06] text-[#DDD2D5] border-white/14 hover:bg-white/[0.14]';
                if (isCurrent) {
                  cls = gardenIsLight
                    ? 'bg-[#23211E] text-white border-[#23211E]'
                    : 'bg-[#FAF3F4] text-[#171219] border-[#FAF3F4] font-semibold';
                } else if (isAttempted) {
                  cls = gardenIsLight
                    ? 'bg-[#EBF2EC] text-[#254D34] border-[#C8DACB] font-semibold'
                    : 'bg-[#1B3826]/78 text-[#B4E8C5] border-[#7FB692]/38 font-semibold';
                }

                return (
                  <button
                    key={q.id}
                    type="button"
                    onClick={() => handleNavigate(idx)}
                    aria-label={`Go to Question ${idx + 1}, ${
                      isAttempted ? 'Attempted' : 'Unanswered'
                    }`}
                    className={`h-11 rounded-xl border font-mono text-sm tabular-nums flex items-center justify-center cursor-pointer ${cls}`}
                  >
                    {idx + 1}
                  </button>
                );
              })}
            </div>

            <div
              className={`pt-4 border-t space-y-2 text-xs ${
                gardenIsLight
                  ? 'border-[#E6E2DA]/70 text-[#5E5952]'
                  : 'border-white/12 text-[#D6C9CD]'
              }`}
            >
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-2">
                  <span
                    className={`w-3.5 h-3.5 rounded border ${
                      gardenIsLight
                        ? 'bg-[#EBF2EC] border-[#C8DACB]'
                        : 'bg-[#1B3826]/78 border-[#7FB692]/40'
                    }`}
                  />
                  <span>Attempted</span>
                </span>
                <span
                  className={`font-mono tabular-nums ${
                    gardenIsLight ? 'text-[#23211E]' : 'text-[#FAF3F4]'
                  }`}
                >
                  {attemptedCount}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-2">
                  <span
                    className={`w-3.5 h-3.5 rounded border ${
                      gardenIsLight
                        ? 'bg-[#FAF9F6] border-[#E6E2DA]'
                        : 'bg-white/[0.06] border-white/16'
                    }`}
                  />
                  <span>Unanswered</span>
                </span>
                <span
                  className={`font-mono tabular-nums ${
                    gardenIsLight ? 'text-[#23211E]' : 'text-[#FAF3F4]'
                  }`}
                >
                  {unansweredCount}
                </span>
              </div>
            </div>

            {!isCdsEnglish && (
              <div
                className={`pt-3 border-t text-xs space-y-1 ${
                  gardenIsLight
                    ? 'border-[#E6E2DA]/70 text-[#5E5952]'
                    : 'border-white/12 text-[#D6C9CD]'
                }`}
              >
                <p
                  className={`font-medium ${
                    gardenIsLight ? 'text-[#23211E]' : 'text-[#FAF3F4]'
                  }`}
                >
                  Daily Difficulty Progression
                </p>
                <p className="font-mono text-[11px] tabular-nums">Q1–5 Basic · Q6–12 Standard</p>
                <p className="font-mono text-[11px] tabular-nums">
                  Q13–17 Advanced · Q18–20 Challenging
                </p>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Confirmation Before Final Submission Modal */}
      {showConfirmModal && (
        <div
          className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="submit-confirm-title"
        >
          <div
            className={`max-w-md w-full rounded-2xl border p-6 sm:p-7 space-y-5 shadow-xl ${
              gardenIsLight
                ? 'bg-[#FAF9F6]/94 border-[#E6E2DA]'
                : 'bg-[#1B151E]/94 border-white/16'
            }`}
          >
            <div className="space-y-1.5">
              <h2
                id="submit-confirm-title"
                className={`font-display text-xl font-semibold ${
                  gardenIsLight ? 'text-[#23211E]' : 'text-[#FAF3F4]'
                }`}
              >
                Submit {subjectMeta.shortName} · Day {String(day).padStart(2, '0')} Test?
              </h2>
            </div>

            <div className="grid grid-cols-2 gap-3 text-center">
              <div
                className={`rounded-xl p-3.5 border ${
                  gardenIsLight
                    ? 'bg-[#EBF2EC] border-[#C8DACB]'
                    : 'bg-[#1B3826]/75 border-[#7FB692]/35'
                }`}
              >
                <p className={`text-xs ${gardenIsLight ? 'text-[#254D34]' : 'text-[#B4E8C5]'}`}>
                  Attempted
                </p>
                <p
                  className={`font-mono text-2xl font-semibold tabular-nums ${
                    gardenIsLight ? 'text-[#254D34]' : 'text-[#E3F7EA]'
                  }`}
                >
                  {attemptedCount}
                </p>
              </div>
              <div
                className={`rounded-xl p-3.5 border ${
                  gardenIsLight
                    ? 'bg-[#F3F1EC] border-[#E6E2DA]'
                    : 'bg-white/[0.06] border-white/14'
                }`}
              >
                <p className={`text-xs ${gardenIsLight ? 'text-[#5E5952]' : 'text-[#DDD2D5]'}`}>
                  Unanswered
                </p>
                <p
                  className={`font-mono text-2xl font-semibold tabular-nums ${
                    gardenIsLight ? 'text-[#23211E]' : 'text-[#FAF3F4]'
                  }`}
                >
                  {unansweredCount}
                </p>
              </div>
            </div>

            <div
              className={`rounded-xl border p-3.5 text-xs leading-relaxed ${
                gardenIsLight
                  ? 'bg-[#FAF9F6] border-[#E6E2DA] text-[#5E5952]'
                  : 'bg-white/[0.04] border-white/14 text-[#DDD2D5]'
              }`}
            >
              <span
                className={`font-semibold ${
                  gardenIsLight ? 'text-[#23211E]' : 'text-[#FAF3F4]'
                }`}
              >
                Scoring Rule:{' '}
              </span>
              {isCdsEnglish
                ? '+0.833 (+100/120) marks per correct answer, −0.277 (−1/3rd) penalty per incorrect answer, and 0 marks for unattempted questions. Max 16.67 per 20-question session (projected / 100).'
                : '+2.00 marks per correct answer, −0.67 (1/3rd) penalty per incorrect answer, and 0 marks for unattempted questions.'}
            </div>

            {submitError && (
              <p className="text-xs text-[#864427] bg-[#F9EFE8] border border-[#E7CFC0] rounded-xl p-3">
                {submitError}
              </p>
            )}

            <div className="flex items-center justify-end gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => setShowConfirmModal(false)}
                disabled={submitting}
                className={`min-h-[44px] px-4 py-2 rounded-xl border text-sm font-medium cursor-pointer ${
                  gardenIsLight
                    ? 'bg-white border-[#E6E2DA] text-[#23211E] hover:bg-[#F3F1EC]'
                    : 'bg-white/10 border-white/18 text-[#FAF3F4] hover:bg-white/18'
                }`}
              >
                Keep Reviewing
              </button>
              <button
                type="button"
                onClick={handleConfirmSubmit}
                disabled={submitting}
                className="min-h-[44px] px-5 py-2 rounded-xl bg-[#254D34] text-white text-sm font-medium hover:bg-[#1C3C28] disabled:opacity-60 cursor-pointer"
              >
                {submitting ? 'Grading…' : 'Confirm & Submit'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

