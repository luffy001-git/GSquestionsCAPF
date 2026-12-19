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
import { DifficultyBadge, SubjectBadge } from './QuestionBadges';
import {
  PassagePane,
  QuestionStemRenderer,
  formatCdsFormatLabel,
  formatQuestionMetadataLine,
} from './QuestionStemRenderer';
import { QuizReviewView } from './QuizReviewView';

import { shouldResetComponentForScope } from '../lib/sessionIsolation';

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
    scopeKey?: string
  ) => Promise<{ graded: GradedQuizResult; attempt: StoredQuizAttempt }>;
  onReviewHistoricalAttempt: (
    attempt: StoredQuizAttempt,
    scopeKey?: string
  ) => Promise<GradedQuizResult>;
  onBackToCalendar: () => void;
  onOpenProgress: () => void;
  bookmarkedIds?: string[];
  onToggleBookmark?: (questionId: string, scopeKey?: string) => void;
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
}) => {
  const isCdsEnglish = subject === 'cds-english';
  const subjectMeta = getSubjectMeta(subject);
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

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  // Defensive self-reset: if auth identity or session epoch rotates while mounted, wipe all local quiz & review state
  useEffect(() => {
    if (!shouldResetComponentForScope(scopeKeyRef.current, sessionScopeKey)) {
      return;
    }
    scopeKeyRef.current = sessionScopeKey;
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

    const hasDraft = draft && Object.keys(draft.answers).length > 0;
    if (hasDraft) {
      setAnswers(draft.answers);
      setCurrentIndex(Math.max(0, Math.min(19, draft.currentIndex)));
      setMode('active');
    } else if (dayAttempts.length > 0) {
      setAnswers({});
      setCurrentIndex(0);
      setMode('overview');
    } else {
      setAnswers({});
      setCurrentIndex(0);
      setMode('active');
    }
    // Intentionally triggered when switching subject or day target
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [day, subject]);

  // If draft finishes loading asynchronously from Firestore for this day while in active mode
  useEffect(() => {
    if (draft && mode === 'active' && Object.keys(answers).length === 0) {
      if (Object.keys(draft.answers).length > 0) {
        setAnswers(draft.answers);
        setCurrentIndex(Math.max(0, Math.min(19, draft.currentIndex)));
      }
    }
  }, [draft, mode, answers]);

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
  const hasPassage = Boolean(currentQuestion?.passageText);
  const currentFormatLabel = formatCdsFormatLabel(currentQuestion?.questionFormat);

  const handleSelectOption = (questionId: string, option: OptionKey) => {
    const activeScope = scopeKeyRef.current;
    const next = { ...answers, [questionId]: option };
    setAnswers(next);
    onSaveDraft(subject, day, next, currentIndex, activeScope);
  };

  const handleClearOption = (questionId: string) => {
    const activeScope = scopeKeyRef.current;
    const next = { ...answers };
    delete next[questionId];
    setAnswers(next);
    onSaveDraft(subject, day, next, currentIndex, activeScope);
  };

  const handleNavigate = (nextIdx: number) => {
    const activeScope = scopeKeyRef.current;
    const bounded = Math.max(0, Math.min(questions.length - 1, nextIdx));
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
    try {
      const { graded, attempt } = await onSubmitQuiz(subject, day, answers, startedScope);
      if (!isMountedRef.current || scopeKeyRef.current !== startedScope) return;
      setShowConfirmModal(false);
      setActiveReview({ result: graded, attempt });
      setMode('review');
    } catch (err) {
      if (!isMountedRef.current || scopeKeyRef.current !== startedScope) return;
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
      setActiveReview({ result, attempt });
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
      <div className="py-16 text-center space-y-3">
        <p className="font-display text-xl text-[#23211E]">Loading {reviewHeading} Review…</p>
        <p className="text-sm text-[#5E5952]">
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
    );
  }

  if (loading) {
    return (
      <div className="py-16 text-center space-y-3">
        <p className="font-display text-xl text-[#23211E]">
          Loading {subjectMeta.shortName} · Day {String(day).padStart(2, '0')}…
        </p>
        <p className="text-sm text-[#5E5952]">
          {isCdsEnglish
            ? 'Preparing 20 official-pattern UPSC CDS English questions.'
            : 'Preparing 20 difficulty-graded UPSC CAPF Paper-I questions.'}
        </p>
      </div>
    );
  }

  if (error || !blueprint || questions.length === 0) {
    return (
      <div className="max-w-xl mx-auto my-10 rounded-2xl bg-white border border-[#E6E2DA] p-8 space-y-4">
        <h1 className="font-display text-2xl font-semibold text-[#23211E]">
          {subjectMeta.shortName} · Day {String(day).padStart(2, '0')} Unavailable
        </h1>
        <p className="text-sm text-[#5E5952] leading-relaxed">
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
          className="min-h-[42px] px-3.5 py-2 rounded-xl bg-white border border-[#E6E2DA] text-sm font-medium text-[#23211E] hover:bg-[#F3F1EC] inline-flex items-center gap-2 cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" aria-hidden="true" />
          <span>Back to 50-Day Calendar</span>
        </button>

        <section className="rounded-2xl bg-white border border-[#E6E2DA] p-6 sm:p-8 space-y-6">
          <div className="space-y-2 pb-5 border-b border-[#E6E2DA]">
            <p className="text-xs text-[#254D34] font-medium inline-flex items-center gap-1.5">
              <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
              <span>
                {subjectMeta.shortName} · Day {String(day).padStart(2, '0')} Completed ·{' '}
                {dayAttempts.length} {dayAttempts.length === 1 ? 'Attempt' : 'Attempts'} Recorded ·
                Best {bestScore.toFixed(2)}/{maxScoreDisplay}
                {projectedBest !== null ? ` (Proj. ${projectedBest.toFixed(1)}/100)` : ''}
              </span>
            </p>
            <h1 className="font-display text-2xl sm:text-3xl font-semibold text-[#23211E]">
              {blueprint?.title ??
                `${subjectMeta.shortName} · Day ${String(day).padStart(2, '0')} Session`}
            </h1>
            <p className="text-sm text-[#5E5952]">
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
              className="min-h-[46px] px-5 py-2.5 rounded-xl bg-[#EBF2EC] text-[#254D34] text-sm font-medium hover:bg-[#DCE8DF] inline-flex items-center gap-2 cursor-pointer disabled:opacity-60"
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
            <h2 className="text-xs font-semibold text-[#5E5952] inline-flex items-center gap-1.5">
              <History className="w-4 h-4" aria-hidden="true" />
              <span>
                Attempt History for {subjectMeta.shortName} · Day {day}
              </span>
            </h2>

            <div className="divide-y divide-[#E6E2DA] border border-[#E6E2DA] rounded-xl overflow-hidden">
              {[...dayAttempts].reverse().map((att) => {
                const proj = isCdsEnglish
                  ? (att.projectedPaperScore ?? Math.round(att.score * 6 * 100) / 100)
                  : null;
                return (
                  <div
                    key={att.id}
                    className="p-4 bg-[#FAF9F6] flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div className="space-y-0.5">
                      <p className="text-sm font-semibold text-[#23211E] font-mono tabular-nums">
                        Attempt #{att.attemptNumber} · Score {att.score.toFixed(2)} / {att.maxScore}
                        {proj !== null ? ` · Proj. ${proj.toFixed(1)}/100` : ''}
                      </p>
                      <p className="text-xs text-[#5E5952] font-mono tabular-nums">
                        {att.correctCount} correct · {att.incorrectCount} incorrect ·{' '}
                        {att.unansweredCount} skipped · {att.accuracyPct}% accuracy ·{' '}
                        {new Date(att.submittedAt).toLocaleString()}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleOpenHistoricalAttempt(att)}
                      disabled={loadingReviewId === att.id}
                      className="min-h-[40px] px-4 py-2 rounded-xl bg-white border border-[#E6E2DA] text-xs font-medium text-[#23211E] hover:bg-[#F3F1EC] cursor-pointer whitespace-nowrap self-start sm:self-center"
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
      <div className="flex items-center justify-between gap-2 sm:gap-3 pb-3.5 sm:pb-4 mb-5 sm:mb-6 border-b border-[#E6E2DA]">
        <div className="flex items-center gap-2 sm:gap-3 min-w-0 flex-1">
          <button
            type="button"
            onClick={onBackToCalendar}
            aria-label="Back to 50-Day Calendar"
            className="min-h-[38px] min-w-[38px] sm:min-h-[40px] sm:min-w-[40px] rounded-xl bg-white border border-[#E6E2DA] flex items-center justify-center text-[#23211E] hover:bg-[#F3F1EC] cursor-pointer shrink-0"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <div className="min-w-0 flex-1 space-y-0.5">
            <div className="flex items-center gap-1.5 sm:gap-2 min-w-0 font-mono text-[11px] sm:text-xs text-[#5E5952] tabular-nums">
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
                className="shrink-0 inline-flex items-center rounded-md bg-[#EBF2EC] border border-[#C8DACB] px-1.5 py-0.5 text-[10px] sm:text-[11px] font-semibold text-[#254D34] whitespace-nowrap leading-none"
                aria-label={`${attemptedCount} of ${questions.length} attempted`}
              >
                <span className="sm:hidden">
                  {attemptedCount}/{questions.length}
                </span>
                <span className="hidden sm:inline">{attemptedCount} Attempted</span>
              </span>
            </div>
            <h1 className="font-display text-sm sm:text-lg font-semibold text-[#23211E] truncate">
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
            } min-h-[42px] px-3.5 py-2 rounded-xl bg-white border border-[#E6E2DA] text-[#23211E] text-xs sm:text-sm font-medium hover:bg-[#F3F1EC] items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0`}
          >
            <Grid className="w-4 h-4 text-[#5E5952]" aria-hidden="true" />
            <span className="font-mono tabular-nums">
              Palette ({attemptedCount}/{questions.length})
            </span>
          </button>

          <button
            type="button"
            onClick={() => setShowConfirmModal(true)}
            aria-label="Submit Test"
            className="min-h-[38px] sm:min-h-[42px] px-2.5 sm:px-5 py-2 rounded-xl bg-[#254D34] text-white text-xs sm:text-sm font-medium hover:bg-[#1C3C28] inline-flex items-center gap-1.5 sm:gap-2 cursor-pointer whitespace-nowrap shrink-0"
          >
            <Send className="w-3.5 h-3.5 sm:w-4 sm:h-4" aria-hidden="true" />
            <span className="sm:hidden">Submit</span>
            <span className="hidden sm:inline">Submit Test</span>
          </button>
        </div>
      </div>

      {/* Linear Session Progress Bar */}
      <div className="w-full h-1.5 bg-[#EBE8E1] rounded-full overflow-hidden mb-6" aria-hidden="true">
        <div
          className="h-full bg-[#254D34] transition-all duration-200"
          style={{ width: `${((currentIndex + 1) / questions.length) * 100}%` }}
        />
      </div>

      {/* Mobile / Tablet Collapsible Reading Passage for Cloze & RC */}
      {hasPassage && currentQuestion?.passageText && (
        <section
          aria-label="Reading Passage"
          className="lg:hidden mb-5 rounded-2xl bg-[#FFFEFA] border border-[#E6E2DA] overflow-hidden"
        >
          <button
            type="button"
            onClick={() => setMobilePassageOpen((open) => !open)}
            aria-expanded={mobilePassageOpen}
            className="w-full px-4 py-3 flex items-center justify-between gap-2 text-left bg-[#F3F1EC]/75 border-b border-[#E6E2DA] cursor-pointer"
          >
            <span className="inline-flex items-center gap-2 text-xs font-semibold text-[#23211E] min-w-0">
              <BookOpen className="w-4 h-4 text-[#264962] shrink-0" aria-hidden="true" />
              <span className="truncate">
                {currentQuestion.passageTitle || 'Reading Passage'}
              </span>
            </span>
            <span className="inline-flex items-center gap-1 text-xs font-medium text-[#264962] shrink-0">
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
            className="hidden lg:block lg:col-span-6 rounded-2xl bg-[#FFFEFA] border border-[#E6E2DA] p-6 sticky top-20 max-h-[calc(100vh-116px)] overflow-y-auto"
          >
            <PassagePane
              passageTitle={currentQuestion.passageTitle}
              passageText={currentQuestion.passageText}
              activeBlank={currentQuestion.highlightText}
            />
          </aside>
        )}

        {/* Question Card Column */}
        <div className={`${hasPassage ? 'lg:col-span-6' : 'lg:col-span-8'} space-y-5`}>
          {currentQuestion && (
            <article className="rounded-2xl bg-white border border-[#E6E2DA] p-5 sm:p-8 space-y-6">
              {/* Subject + Format / Difficulty metadata & bookmark toggle */}
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#5E5952]">
                <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                  <SubjectBadge subject={currentQuestion.subject} compact={isCdsEnglish} />
                  <DifficultyBadge
                    difficulty={currentQuestion.difficulty}
                    difficultyTier={currentQuestion.difficultyTier}
                  />
                  <span className="text-[#5E5952] text-[11px] sm:text-xs">
                    {formatQuestionMetadataLine(
                      currentFormatLabel,
                      currentQuestion.subtopic,
                      currentQuestion.topic
                    )}
                  </span>
                </div>
                <div className="flex items-center gap-2.5 shrink-0">
                  <span className="font-mono text-[11px] tabular-nums">
                    {currentQuestion.examCycle
                      ? currentQuestion.examCycle
                      : `${currentQuestion.sourceClassification}${
                          currentQuestion.pyqYear ?? currentQuestion.sourceYear
                            ? ` (${currentQuestion.pyqYear ?? currentQuestion.sourceYear})`
                            : ''
                        }`}
                  </span>
                  {onToggleBookmark && (
                    <button
                      type="button"
                      onClick={() => onToggleBookmark(currentQuestion.id, scopeKeyRef.current)}
                      aria-pressed={bookmarkedIds.includes(currentQuestion.id)}
                      aria-label={
                        bookmarkedIds.includes(currentQuestion.id)
                          ? `Remove bookmark for Question ${currentQuestion.order}`
                          : `Bookmark Question ${currentQuestion.order}`
                      }
                      className={`min-h-[36px] px-3 py-1 rounded-xl border text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap ${
                        bookmarkedIds.includes(currentQuestion.id)
                          ? 'bg-[#F1EEF6] border-[#D7CFE6] text-[#4A3966]'
                          : 'bg-[#FAF9F6] border-[#E6E2DA] text-[#5E5952] hover:text-[#23211E]'
                      }`}
                    >
                      {bookmarkedIds.includes(currentQuestion.id) ? (
                        <BookmarkCheck className="w-3.5 h-3.5" aria-hidden="true" />
                      ) : (
                        <Bookmark className="w-3.5 h-3.5" aria-hidden="true" />
                      )}
                      <span>
                        {bookmarkedIds.includes(currentQuestion.id) ? 'Bookmarked' : 'Bookmark'}
                      </span>
                    </button>
                  )}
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
                      onClick={() => handleSelectOption(currentQuestion.id, key)}
                      className={`w-full text-left min-h-[54px] rounded-xl border px-4 py-3.5 flex items-start gap-3.5 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#264962] ${
                        selected
                          ? 'bg-[#EAF2F7] border-[#264962] text-[#1A3548]'
                          : 'bg-[#FAF9F6] border-[#E6E2DA] text-[#23211E] hover:bg-[#F3F1EC] hover:border-[#CFC9BE]'
                      }`}
                    >
                      <span
                        className={`w-7 h-7 rounded-lg font-mono text-xs font-semibold flex items-center justify-center shrink-0 mt-0.5 ${
                          selected
                            ? 'bg-[#264962] text-white'
                            : 'bg-white border border-[#E6E2DA] text-[#5E5952]'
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

              {/* Footer Row inside card: Clear Selection + Reference Note */}
              <div className="pt-4 border-t border-[#F3F1EC] flex flex-wrap items-center justify-between gap-3 text-xs text-[#5E5952]">
                <span>
                  {isCdsEnglish
                    ? 'Solutions unlock after final submission (+0.833 correct / −0.277 incorrect / 0 unattempted).'
                    : 'Answers and explanations unlock after final submission (+2.00 / −0.67 / 0).'}
                </span>
                {answers[currentQuestion.id] && (
                  <button
                    type="button"
                    onClick={() => handleClearOption(currentQuestion.id)}
                    className="min-h-[36px] px-3 py-1 rounded-lg text-xs font-medium text-[#864427] hover:bg-[#F9EFE8] cursor-pointer whitespace-nowrap"
                  >
                    Clear selection
                  </button>
                )}
              </div>
            </article>
          )}

          {/* Desktop Prev / Next Controls */}
          <div className="hidden md:flex items-center justify-between gap-4">
            <button
              type="button"
              onClick={() => handleNavigate(currentIndex - 1)}
              disabled={currentIndex === 0}
              className="min-h-[44px] px-5 py-2.5 rounded-xl bg-white border border-[#E6E2DA] text-sm font-medium text-[#23211E] hover:bg-[#F3F1EC] disabled:opacity-40 disabled:cursor-not-allowed inline-flex items-center gap-2 cursor-pointer"
            >
              <ChevronLeft className="w-4 h-4" aria-hidden="true" />
              <span>Previous</span>
            </button>

            <div className="flex items-center gap-3">
              <span className="font-mono text-xs text-[#5E5952] tabular-nums">
                {currentIndex + 1} / {questions.length}
              </span>
              <button
                type="button"
                onClick={() => setShowPaletteDrawer(true)}
                className={`${
                  hasPassage ? '' : 'lg:hidden'
                } min-h-[40px] px-3.5 py-2 rounded-xl bg-white border border-[#E6E2DA] text-xs font-mono font-medium text-[#23211E] hover:bg-[#F3F1EC] inline-flex items-center gap-1.5 cursor-pointer tabular-nums`}
              >
                <Grid className="w-3.5 h-3.5 text-[#5E5952]" aria-hidden="true" />
                <span>
                  Palette ({attemptedCount}/{questions.length})
                </span>
              </button>
            </div>

            {currentIndex < questions.length - 1 ? (
              <button
                type="button"
                onClick={() => handleNavigate(currentIndex + 1)}
                className="min-h-[44px] px-5 py-2.5 rounded-xl bg-[#23211E] text-white text-sm font-medium hover:bg-[#3A3732] inline-flex items-center gap-2 cursor-pointer"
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
          <aside className="hidden lg:block lg:col-span-4 rounded-2xl bg-white border border-[#E6E2DA] p-6 space-y-5 sticky top-20">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-base font-semibold text-[#23211E]">
                Question Palette
              </h2>
              <span className="font-mono text-xs text-[#5E5952] tabular-nums">
                {attemptedCount}/{questions.length} answered
              </span>
            </div>

            <div className="grid grid-cols-5 gap-2">
              {questions.map((q, idx) => {
                const isCurrent = idx === currentIndex;
                const isAttempted = Boolean(answers[q.id]);

                let btnStyle = 'bg-[#FAF9F6] text-[#5E5952] border-[#E6E2DA] hover:bg-[#F3F1EC]';
                if (isCurrent) {
                  btnStyle = 'bg-[#23211E] text-white border-[#23211E]';
                } else if (isAttempted) {
                  btnStyle = 'bg-[#EBF2EC] text-[#254D34] border-[#C8DACB] font-semibold';
                }

                return (
                  <button
                    key={q.id}
                    type="button"
                    onClick={() => handleNavigate(idx)}
                    aria-label={`Go to Question ${idx + 1}, ${
                      isAttempted ? 'Attempted' : 'Unanswered'
                    }`}
                    className={`h-10 rounded-xl border font-mono text-xs tabular-nums flex items-center justify-center cursor-pointer ${btnStyle}`}
                  >
                    {idx + 1}
                  </button>
                );
              })}
            </div>

            {/* Explicit Legend */}
            <div className="pt-3 border-t border-[#F3F1EC] space-y-2 text-xs text-[#5E5952]">
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-2">
                  <span className="w-3.5 h-3.5 rounded bg-[#EBF2EC] border border-[#C8DACB]" />
                  <span>Attempted</span>
                </span>
                <span className="font-mono tabular-nums text-[#23211E]">{attemptedCount}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-2">
                  <span className="w-3.5 h-3.5 rounded bg-[#FAF9F6] border border-[#E6E2DA]" />
                  <span>Unanswered</span>
                </span>
                <span className="font-mono tabular-nums text-[#23211E]">{unansweredCount}</span>
              </div>
            </div>

            {/* Marking / Structure Reference */}
            <div className="pt-3 border-t border-[#F3F1EC] text-xs text-[#5E5952] space-y-1">
              {isCdsEnglish ? (
                <>
                  <p className="font-medium text-[#23211E]">Official CDS English Scoring</p>
                  <p className="font-mono text-[11px] tabular-nums">
                    +0.833 correct · −0.277 wrong · 0 skipped
                  </p>
                  <p className="font-mono text-[11px] tabular-nums">
                    20 Qs = 16.67 max · Projected / 100
                  </p>
                </>
              ) : (
                <>
                  <p className="font-medium text-[#23211E]">Daily Difficulty Progression</p>
                  <p className="font-mono text-[11px] tabular-nums">Q1–5 Basic · Q6–12 Standard</p>
                  <p className="font-mono text-[11px] tabular-nums">
                    Q13–17 Advanced · Q18–20 Challenging
                  </p>
                </>
              )}
            </div>
          </aside>
        )}
      </div>

      {/* Mobile Compact Bottom Quiz Bar (<= 58px height for 15% sticky budget) */}
      <div className="md:hidden fixed bottom-0 inset-x-0 z-30 h-[58px] bg-white/95 backdrop-blur border-t border-[#E6E2DA] px-3 flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => handleNavigate(currentIndex - 1)}
          disabled={currentIndex === 0}
          className="min-h-[44px] px-3.5 rounded-xl border border-[#E6E2DA] bg-[#FAF9F6] text-xs font-medium text-[#23211E] disabled:opacity-40 inline-flex items-center gap-1 cursor-pointer"
        >
          <ChevronLeft className="w-4 h-4" aria-hidden="true" />
          <span>Prev</span>
        </button>

        <button
          type="button"
          onClick={() => setShowPaletteDrawer(true)}
          className="min-h-[44px] px-3.5 rounded-xl border border-[#E6E2DA] bg-white text-xs font-mono font-medium text-[#23211E] tabular-nums inline-flex items-center gap-1.5 cursor-pointer"
        >
          <Grid className="w-4 h-4 text-[#5E5952]" aria-hidden="true" />
          <span>
            Palette ({attemptedCount}/{questions.length})
          </span>
        </button>

        {currentIndex < questions.length - 1 ? (
          <button
            type="button"
            onClick={() => handleNavigate(currentIndex + 1)}
            className="min-h-[44px] px-4 rounded-xl bg-[#23211E] text-white text-xs font-medium inline-flex items-center gap-1 cursor-pointer"
          >
            <span>Next</span>
            <ChevronRight className="w-4 h-4" aria-hidden="true" />
          </button>
        ) : (
          <button
            type="button"
            onClick={() => setShowConfirmModal(true)}
            className="min-h-[44px] px-4 rounded-xl bg-[#254D34] text-white text-xs font-medium inline-flex items-center gap-1 cursor-pointer"
          >
            <span>Submit</span>
          </button>
        )}
      </div>

      {/* Responsive Question Palette Sheet (Mobile) / Slide-Over Drawer (Tablet + Desktop Split-View) */}
      {showPaletteDrawer && (
        <div
          className={`fixed inset-0 z-50 bg-black/40 flex items-end justify-center md:items-stretch md:justify-end ${
            hasPassage ? '' : 'lg:hidden'
          }`}
          role="dialog"
          aria-modal="true"
          aria-label="Question Palette"
          onClick={(e) => {
            if (e.target === e.currentTarget) setShowPaletteDrawer(false);
          }}
        >
          <div className="w-full md:w-[360px] bg-white rounded-t-3xl md:rounded-none md:rounded-l-2xl p-5 sm:p-6 pb-7 space-y-5 max-h-[82vh] md:max-h-full md:h-full overflow-y-auto shadow-2xl">
            <div className="flex items-center justify-between gap-3">
              <div>
                <h2 className="font-display text-lg font-semibold text-[#23211E]">
                  Question Palette
                </h2>
                <p className="text-xs text-[#5E5952] font-mono tabular-nums">
                  {attemptedCount} Attempted · {unansweredCount} Unanswered
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowPaletteDrawer(false)}
                aria-label="Close question palette"
                className="min-h-[44px] min-w-[44px] rounded-xl border border-[#E6E2DA] flex items-center justify-center text-[#23211E] hover:bg-[#F3F1EC] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-5 gap-2.5">
              {questions.map((q, idx) => {
                const isCurrent = idx === currentIndex;
                const isAttempted = Boolean(answers[q.id]);
                let cls = 'bg-[#FAF9F6] text-[#5E5952] border-[#E6E2DA] hover:bg-[#F3F1EC]';
                if (isCurrent) cls = 'bg-[#23211E] text-white border-[#23211E]';
                else if (isAttempted)
                  cls = 'bg-[#EBF2EC] text-[#254D34] border-[#C8DACB] font-semibold';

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

            <div className="pt-4 border-t border-[#F3F1EC] space-y-2 text-xs text-[#5E5952]">
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-2">
                  <span className="w-3.5 h-3.5 rounded bg-[#EBF2EC] border border-[#C8DACB]" />
                  <span>Attempted</span>
                </span>
                <span className="font-mono tabular-nums text-[#23211E]">{attemptedCount}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-2">
                  <span className="w-3.5 h-3.5 rounded bg-[#FAF9F6] border border-[#E6E2DA]" />
                  <span>Unanswered</span>
                </span>
                <span className="font-mono tabular-nums text-[#23211E]">{unansweredCount}</span>
              </div>
            </div>

            <div className="pt-3 border-t border-[#F3F1EC] text-xs text-[#5E5952] space-y-1">
              {isCdsEnglish ? (
                <>
                  <p className="font-medium text-[#23211E]">Official CDS English Scoring</p>
                  <p className="font-mono text-[11px] tabular-nums">
                    +0.833 correct · −0.277 wrong · 0 skipped
                  </p>
                </>
              ) : (
                <>
                  <p className="font-medium text-[#23211E]">Daily Difficulty Progression</p>
                  <p className="font-mono text-[11px] tabular-nums">Q1–5 Basic · Q6–12 Standard</p>
                  <p className="font-mono text-[11px] tabular-nums">
                    Q13–17 Advanced · Q18–20 Challenging
                  </p>
                </>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Confirmation Before Final Submission Modal */}
      {showConfirmModal && (
        <div
          className="fixed inset-0 z-50 bg-black/45 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="submit-confirm-title"
        >
          <div className="max-w-md w-full rounded-2xl bg-white border border-[#E6E2DA] p-6 sm:p-7 space-y-5 shadow-xl">
            <div className="space-y-1.5">
              <h2
                id="submit-confirm-title"
                className="font-display text-xl font-semibold text-[#23211E]"
              >
                Submit {subjectMeta.shortName} · Day {String(day).padStart(2, '0')} Test?
              </h2>
              <p className="text-sm text-[#5E5952]">
                {isCdsEnglish
                  ? 'Your responses will be server-scored using the official UPSC CDS English marking rule and projected to the 100-mark paper scale.'
                  : 'Your responses will be graded on the server using the official UPSC CAPF Paper-I marking scheme.'}
              </p>
            </div>

            <div className="grid grid-cols-2 gap-3 text-center">
              <div className="rounded-xl bg-[#EBF2EC] p-3.5">
                <p className="text-xs text-[#254D34]">Attempted</p>
                <p className="font-mono text-2xl font-semibold text-[#254D34] tabular-nums">
                  {attemptedCount}
                </p>
              </div>
              <div className="rounded-xl bg-[#F3F1EC] p-3.5">
                <p className="text-xs text-[#5E5952]">Unanswered</p>
                <p className="font-mono text-2xl font-semibold text-[#23211E] tabular-nums">
                  {unansweredCount}
                </p>
              </div>
            </div>

            <div className="rounded-xl bg-[#FAF9F6] border border-[#E6E2DA] p-3.5 text-xs text-[#5E5952] leading-relaxed">
              <span className="font-semibold text-[#23211E]">Scoring Rule: </span>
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
                className="min-h-[44px] px-4 py-2 rounded-xl bg-white border border-[#E6E2DA] text-sm font-medium text-[#23211E] hover:bg-[#F3F1EC] cursor-pointer"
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

