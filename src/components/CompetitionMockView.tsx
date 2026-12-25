import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  ArrowLeft,
  Bookmark,
  BookmarkCheck,
  ChevronLeft,
  ChevronRight,
  Clock,
  Flag,
  Flame,
  Pause,
  Play,
  RotateCcw,
} from 'lucide-react';
import { getSubjectMeta } from '../data/subjects';
import type {
  CompetitionExamSlug,
  CompetitionMockAttemptRecord,
  ExamCatalogEntry,
} from '../data/examCatalog';
import type { PlanIntensity } from '../data/multiExamPlans';
import {
  fetchCompetitionMock,
  fetchExamDaySession,
  gradeCompetitionMock,
  gradeExamDaySession,
} from '../lib/apiClient';
import {
  BehavioralTelemetryEngine,
  attachTelemetryToGradedResult,
  buildAnswerKeyFromReviews,
  buildQuestionMeta,
  type PointerMode,
} from '../lib/behavioralTelemetry';
import { computeTestCutoffs } from '../lib/cutoffEngine';
import type {
  GradedQuizResult,
  OptionKey,
  PracticeTrackSlug,
  PublicQuestion,
} from '../types/quiz';
import { CutoffBadge, DifficultyBadge, SubjectBadge } from './QuestionBadges';
import { PassagePane, QuestionStemRenderer, formatCdsFormatLabel } from './QuestionStemRenderer';
import { QuizReviewView } from './QuizReviewView';
import { EDITORIAL_EASE } from './ScrollMotionPrimitives';

interface CompetitionMockViewProps {
  examSlug: CompetitionExamSlug;
  planDay?: number;
  intensity?: PlanIntensity;
  getAuthToken: () => Promise<string | undefined>;
  bookmarkedIds: string[];
  onToggleBookmark: (questionId: string) => void;
  onCompleteMock: (record: CompetitionMockAttemptRecord) => void;
  onBackToExams: () => void;
  onOpenProgress: () => void;
  gardenIsLight?: boolean;
}

const OPTION_KEYS: OptionKey[] = ['A', 'B', 'C', 'D'];

function formatCountdown(totalSec: number): string {
  const safe = Math.max(0, Math.floor(totalSec));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export const CompetitionMockView: React.FC<CompetitionMockViewProps> = ({
  examSlug,
  planDay,
  intensity = 'tough',
  getAuthToken,
  bookmarkedIds,
  onToggleBookmark,
  onCompleteMock,
  onBackToExams,
  onOpenProgress,
  gardenIsLight = true,
}) => {
  const [seed, setSeed] = useState<number>(() => Math.floor(100000 + Math.random() * 899999));
  const [attemptCounter, setAttemptCounter] = useState(0);
  const [exam, setExam] = useState<ExamCatalogEntry | null>(null);
  const [questions, setQuestions] = useState<PublicQuestion[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [answers, setAnswers] = useState<Record<string, OptionKey | null>>({});
  const [markedForReview, setMarkedForReview] = useState<Set<string>>(() => new Set());
  const [sectionFilter, setSectionFilter] = useState<PracticeTrackSlug | 'all'>('all');
  const [currentIndex, setCurrentIndex] = useState(0);
  const [direction, setDirection] = useState<1 | -1>(1);
  const [totalDurationSec, setTotalDurationSec] = useState(1200);
  const [remainingSec, setRemainingSec] = useState(1200);
  const [timerPaused, setTimerPaused] = useState(false);
  const [showConfirmModal, setShowConfirmModal] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [result, setResult] = useState<GradedQuizResult | null>(null);
  const [submittedAt, setSubmittedAt] = useState<string | null>(null);

  const telemetryRef = useRef<BehavioralTelemetryEngine | null>(null);
  const lastEnteredIdRef = useRef<string | null>(null);
  const lastPointerModeRef = useRef<PointerMode>('unknown');
  const autoSubmittedRef = useRef(false);

  const bookmarkedSet = useMemo(() => new Set(bookmarkedIds), [bookmarkedIds]);

  const destroyTelemetry = useCallback(() => {
    if (telemetryRef.current) {
      telemetryRef.current.destroy();
      telemetryRef.current = null;
    }
    lastEnteredIdRef.current = null;
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError(null);
    setSubmitError(null);
    setResult(null);
    setSubmittedAt(null);
    setAnswers({});
    setMarkedForReview(new Set());
    setSectionFilter('all');
    setCurrentIndex(0);
    setDirection(1);
    setShowConfirmModal(false);
    setTimerPaused(false);
    autoSubmittedRef.current = false;
    destroyTelemetry();

    const loadPromise = planDay
      ? fetchExamDaySession(examSlug, planDay, intensity, controller.signal)
      : fetchCompetitionMock(examSlug, seed, controller.signal);

    loadPromise
      .then((payload) => {
        if (controller.signal.aborted) return;
        setExam(payload.exam);
        setQuestions(payload.questions);
        const duration = payload.exam.mockDurationMin * 60;
        setTotalDurationSec(duration);
        setRemainingSec(duration);
        if (payload.questions[0]) {
          const engine = new BehavioralTelemetryEngine();
          telemetryRef.current = engine;
          lastEnteredIdRef.current = payload.questions[0].id;
          engine.startPaper(buildQuestionMeta(payload.questions[0]));
        }
      })
      .catch((err) => {
        if (controller.signal.aborted) return;
        setError(
          err instanceof Error
            ? err.message
            : planDay
              ? 'Unable to load this 50-day session.'
              : 'Unable to load competition mock test.'
        );
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });

    return () => {
      controller.abort();
      destroyTelemetry();
    };
  }, [examSlug, planDay, intensity, seed, attemptCounter, destroyTelemetry]);

  const sections = useMemo(() => {
    const seen = new Set<PracticeTrackSlug>();
    const list: PracticeTrackSlug[] = [];
    for (const q of questions) {
      if (!seen.has(q.subject)) {
        seen.add(q.subject);
        list.push(q.subject);
      }
    }
    return list;
  }, [questions]);

  const currentQuestion = questions[currentIndex] ?? null;

  const sessionCutoffs = useMemo(() => {
    if (!exam || questions.length === 0) return null;
    return computeTestCutoffs(
      questions,
      exam.markingScheme.positiveMarks,
      exam.markingScheme.negativePenalty
    );
  }, [exam, questions]);

  const currentCutoffEntry = sessionCutoffs?.perQuestion[currentIndex] ?? null;

  const attemptedCount = useMemo(
    () =>
      questions.reduce((acc, q) => {
        const val = answers[q.id];
        return val === 'A' || val === 'B' || val === 'C' || val === 'D' ? acc + 1 : acc;
      }, 0),
    [answers, questions]
  );

  const unansweredCount = Math.max(0, questions.length - attemptedCount);

  const handleSubmit = useCallback(async () => {
    if (!exam || questions.length === 0 || submitting || result) return;
    setSubmitting(true);
    setSubmitError(null);
    telemetryRef.current?.pauseForSubmit();
    const snapshot = telemetryRef.current?.snapshotReport();
    const validIds = new Set(questions.map((q) => q.id));
    const scopedAnswers: Record<string, OptionKey | null> = {};
    for (const [k, v] of Object.entries(answers)) {
      if (validIds.has(k) && (v === 'A' || v === 'B' || v === 'C' || v === 'D')) {
        scopedAnswers[k] = v;
      }
    }

    try {
      const token = await getAuthToken();
      const qIds = questions.map((q) => q.id);
      const gradedResp = planDay
        ? await gradeExamDaySession(exam.slug, planDay, qIds, scopedAnswers, token, snapshot)
        : await gradeCompetitionMock(exam.slug, qIds, scopedAnswers, token, snapshot);
      const answerKey = buildAnswerKeyFromReviews(gradedResp.result.reviews);
      const localTel = telemetryRef.current?.finalizePaper(answerKey);
      const resolvedTel = gradedResp.result.telemetry ?? localTel;
      const finalResult = gradedResp.result.telemetry
        ? gradedResp.result
        : resolvedTel
          ? attachTelemetryToGradedResult(gradedResp.result, resolvedTel)
          : gradedResp.result;

      destroyTelemetry();
      setShowConfirmModal(false);
      setResult(finalResult);
      setSubmittedAt(finalResult.gradedAt);
      onCompleteMock({
        id: planDay
          ? `day-${exam.slug}-${planDay}-${Date.now()}`
          : `mock-${exam.slug}-${seed}-${Date.now()}`,
        examSlug: exam.slug,
        examName: exam.name,
        seed,
        ...(planDay ? { planDay, intensity } : {}),
        totalQuestions: finalResult.totalQuestions,
        attemptedCount: finalResult.attemptedCount,
        correctCount: finalResult.correctCount,
        incorrectCount: finalResult.incorrectCount,
        unansweredCount: finalResult.unansweredCount,
        score: finalResult.score,
        maxScore: finalResult.maxScore,
        accuracyPct: finalResult.accuracyPct,
        markingLabel: exam.markingScheme.label,
        submittedAt: finalResult.gradedAt,
      });
    } catch (err) {
      telemetryRef.current?.resumeFromSubmit();
      setSubmitError(err instanceof Error ? err.message : 'Unable to grade this test right now.');
    } finally {
      setSubmitting(false);
    }
  }, [exam, questions, submitting, result, answers, getAuthToken, seed, planDay, intensity, destroyTelemetry, onCompleteMock]);

  // Countdown timer while actively testing
  useEffect(() => {
    if (loading || error || result || timerPaused || showConfirmModal || submitting) return;
    const id = window.setInterval(() => {
      setRemainingSec((prev) => {
        if (prev <= 1) {
          if (!autoSubmittedRef.current) {
            autoSubmittedRef.current = true;
            void handleSubmit();
          }
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [loading, error, result, timerPaused, showConfirmModal, submitting, handleSubmit]);

  const navigateToIndex = (idx: number) => {
    const bounded = Math.max(0, Math.min(questions.length - 1, idx));
    if (bounded !== currentIndex) {
      setDirection(bounded > currentIndex ? 1 : -1);
    }
    const targetQ = questions[bounded];
    if (targetQ && telemetryRef.current && lastEnteredIdRef.current !== targetQ.id) {
      lastEnteredIdRef.current = targetQ.id;
      telemetryRef.current.enterQuestion(buildQuestionMeta(targetQ));
    }
    setCurrentIndex(bounded);
  };

  const handleSelectOption = (questionId: string, option: OptionKey, pointerMode: PointerMode) => {
    if (pointerMode !== 'unknown') lastPointerModeRef.current = pointerMode;
    telemetryRef.current?.onOptionSelect(option, pointerMode);
    setAnswers((prev) => ({ ...prev, [questionId]: option }));
  };

  const handleClearOption = (questionId: string) => {
    telemetryRef.current?.onClearSelection();
    setAnswers((prev) => {
      const next = { ...prev };
      delete next[questionId];
      return next;
    });
  };

  const handleToggleMarkReview = (questionId: string) => {
    setMarkedForReview((prev) => {
      const next = new Set(prev);
      const willMark = !next.has(questionId);
      if (willMark) next.add(questionId);
      else next.delete(questionId);
      telemetryRef.current?.onToggleMarkForReview(willMark);
      return next;
    });
  };

  const handleNewMockSet = () => {
    if (planDay) {
      setAttemptCounter((c) => c + 1);
    } else {
      setSeed((prev) => (prev === 999999 ? 100001 : prev + 137));
    }
  };

  if (loading) {
    return (
      <div
        className={`rounded-2xl border p-14 text-center text-sm ${
          gardenIsLight
            ? 'bg-white/95 border-[#E6E2DA] text-[#5E5952]'
            : 'bg-[#1D1820]/90 border-white/15 text-[#DDD2D5]'
        }`}
      >
        Preparing your competition mock test…
      </div>
    );
  }

  if (error || !exam || questions.length === 0) {
    return (
      <div className="rounded-2xl bg-white border border-[#E6E2DA] p-10 text-center space-y-4">
        <p className="text-sm text-[#864427]">{error || 'Unable to load this mock test.'}</p>
        <div className="flex items-center justify-center gap-3">
          <button
            type="button"
            onClick={onBackToExams}
            className="min-h-[40px] px-4 py-2 rounded-xl border border-[#E6E2DA] text-xs font-medium text-[#23211E] hover:bg-[#F3F1EC] cursor-pointer"
          >
            Back to Exams
          </button>
          <button
            type="button"
            onClick={handleNewMockSet}
            className="min-h-[40px] px-4 py-2 rounded-xl bg-[#254D34] text-white text-xs font-medium hover:bg-[#1C3C28] inline-flex items-center gap-1.5 cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Retry</span>
          </button>
        </div>
      </div>
    );
  }

  if (result) {
    const dayLabel = planDay ? `Day ${String(planDay).padStart(2, '0')}` : null;
    return (
      <QuizReviewView
        result={result}
        dayTitle={
          dayLabel
            ? `${exam.name} · ${dayLabel} (${intensity === 'tough' ? 'Exam-Hard' : 'Balanced'})`
            : `${exam.name} · Set #${seed}`
        }
        attemptMeta={{
          attemptNumber: 1,
          submittedAt: submittedAt ?? result.gradedAt,
        }}
        allDayAttempts={[]}
        onSelectAttempt={() => {}}
        onRetake={handleNewMockSet}
        onBackToCalendar={onBackToExams}
        onOpenProgress={onOpenProgress}
        bookmarkedIds={bookmarkedIds}
        onToggleBookmark={onToggleBookmark}
        backLabel={planDay ? '50-Day Plan' : 'All Exams'}
        retakeLabel={dayLabel ? `Retake ${dayLabel}` : 'Try Another Mock Set'}
        scoreLabel={`${exam.shortName} Score`}
      />
    );
  }

  const visibleIndices = questions
    .map((q, idx) => ({ q, idx }))
    .filter(({ q }) => sectionFilter === 'all' || q.subject === sectionFilter);

  const isLowTime = remainingSec <= 120;
  const timeFraction = totalDurationSec > 0 ? Math.max(0, Math.min(1, remainingSec / totalDurationSec)) : 0;
  const currentFormatLabel = formatCdsFormatLabel(currentQuestion?.questionFormat);
  const hasPassage = Boolean(currentQuestion?.passageText);
  const sessionSubtitle = planDay
    ? `Day ${String(planDay).padStart(2, '0')} · ${intensity === 'tough' ? 'Exam-Hard' : 'Balanced'}`
    : `Set #${seed}`;

  return (
    <div className="space-y-5 pb-20 md:pb-8">
      {/* Test Window Header with Live Countdown Progress Bar */}
      <div
        className={`rounded-2xl border overflow-hidden ${
          gardenIsLight
            ? 'bg-white border-[#E6E2DA]'
            : 'bg-[#1D1820]/95 border-white/15'
        }`}
      >
        <div className="p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1">
            <button
              type="button"
              onClick={onBackToExams}
              className={`inline-flex items-center gap-1.5 text-xs font-medium cursor-pointer ${
                gardenIsLight ? 'text-[#5E5952] hover:text-[#23211E]' : 'text-[#D6C9CD] hover:text-white'
              }`}
            >
              <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{planDay ? 'Back to 50-Day Plan' : 'Back to Exams'}</span>
            </button>
            <h1
              className={`font-display text-lg sm:text-xl font-semibold tracking-tight flex flex-wrap items-center gap-x-2 gap-y-0.5 ${
                gardenIsLight ? 'text-[#23211E]' : 'text-[#FAF3F4]'
              }`}
            >
              <span>{exam.name}</span>
              <span className="font-mono text-xs font-normal opacity-75 inline-flex items-center gap-1">
                <span>· {sessionSubtitle}</span>
                {planDay && intensity === 'tough' && (
                  <Flame className="w-3.5 h-3.5 text-[#864427] inline" aria-hidden="true" />
                )}
                <span>
                  · +{exam.markingScheme.positiveMarks.toFixed(exam.markingScheme.positiveMarks % 1 === 0 ? 0 : 2)} / −
                  {exam.markingScheme.negativePenalty.toFixed(2)}
                </span>
              </span>
            </h1>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <div
              className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border font-mono text-sm font-semibold tabular-nums transition-colors ${
                isLowTime
                  ? 'bg-[#F9EFE8] border-[#E7CFC0] text-[#864427]'
                  : gardenIsLight
                    ? 'bg-[#FAF9F6] border-[#E6E2DA] text-[#23211E]'
                    : 'bg-white/10 border-white/18 text-[#FAF3F4]'
              }`}
              aria-label={`Time remaining ${formatCountdown(remainingSec)}`}
            >
              <Clock className="w-4 h-4" aria-hidden="true" />
              <span>{formatCountdown(remainingSec)}</span>
            </div>

            <motion.button
              whileTap={{ scale: 0.97 }}
              type="button"
              onClick={() => setTimerPaused((p) => !p)}
              className={`min-h-[40px] px-3 py-2 rounded-xl border text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap ${
                gardenIsLight
                  ? 'bg-white border-[#E6E2DA] text-[#23211E] hover:bg-[#F3F1EC]'
                  : 'bg-white/10 border-white/18 text-[#FAF3F4] hover:bg-white/18'
              }`}
            >
              {timerPaused ? (
                <>
                  <Play className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Resume</span>
                </>
              ) : (
                <>
                  <Pause className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Pause</span>
                </>
              )}
            </motion.button>

            <motion.button
              whileTap={{ scale: 0.97 }}
              type="button"
              onClick={() => setShowConfirmModal(true)}
              className="min-h-[40px] px-4 py-2 rounded-xl bg-[#254D34] text-white text-xs sm:text-sm font-semibold hover:bg-[#1C3C28] cursor-pointer whitespace-nowrap"
            >
              Submit Test
            </motion.button>
          </div>
        </div>
        <div
          className={`h-1 w-full overflow-hidden ${gardenIsLight ? 'bg-[#F0ECE4]' : 'bg-white/10'}`}
          aria-hidden="true"
        >
          <motion.div
            className={`h-full w-full ${isLowTime ? 'bg-[#864427]' : 'bg-[#254D34]'}`}
            style={{ transformOrigin: 'left center' }}
            animate={{ scaleX: timeFraction }}
            transition={{ duration: 0.65, ease: 'linear' }}
          />
        </div>
      </div>

      {/* Sectional Tabs (animated shared-element indicator) */}
      {sections.length > 1 && (
        <div
          className="flex items-center gap-1.5 overflow-x-auto pb-1"
          role="tablist"
          aria-label="Filter test sections"
        >
          <button
            type="button"
            role="tab"
            aria-selected={sectionFilter === 'all'}
            onClick={() => setSectionFilter('all')}
            className={`relative min-h-[36px] px-3.5 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
              sectionFilter === 'all'
                ? 'text-white'
                : 'bg-white border border-[#E6E2DA] text-[#5E5952] hover:text-[#23211E]'
            }`}
          >
            {sectionFilter === 'all' && (
              <motion.span
                layoutId="mock-section-pill"
                aria-hidden="true"
                transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                className="absolute inset-0 rounded-lg bg-[#23211E]"
              />
            )}
            <span className="relative z-10">All Sections ({questions.length})</span>
          </button>
          {sections.map((subj) => {
            const count = questions.filter((q) => q.subject === subj).length;
            const answeredInSubj = questions.filter(
              (q) => q.subject === subj && Boolean(answers[q.id])
            ).length;
            const active = sectionFilter === subj;
            return (
              <button
                key={subj}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => {
                  setSectionFilter(subj);
                  const firstIdx = questions.findIndex((q) => q.subject === subj);
                  if (firstIdx >= 0) navigateToIndex(firstIdx);
                }}
                className={`relative min-h-[36px] px-3.5 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                  active
                    ? 'text-white'
                    : 'bg-white border border-[#E6E2DA] text-[#5E5952] hover:text-[#23211E]'
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="mock-section-pill"
                    aria-hidden="true"
                    transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                    className="absolute inset-0 rounded-lg bg-[#264962]"
                  />
                )}
                <span className="relative z-10">
                  {getSubjectMeta(subj).shortName}{' '}
                  <span className="font-mono tabular-nums opacity-75">
                    {answeredInSubj}/{count}
                  </span>
                </span>
              </button>
            );
          })}
        </div>
      )}

      {submitError && (
        <div className="rounded-xl bg-[#F9EFE8] border border-[#E7CFC0] px-4 py-3 text-xs text-[#864427]">
          {submitError}
        </div>
      )}

      {/* Main Split: Active Question + Palette */}
      <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_300px] gap-6 items-start">
        <div className="space-y-4 overflow-hidden">
          <AnimatePresence mode="wait" initial={false}>
            {currentQuestion && (
              <motion.article
                key={currentQuestion.id}
                initial={{ opacity: 0, x: direction > 0 ? 22 : -22 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: direction > 0 ? -18 : 18 }}
                transition={{ duration: 0.2, ease: EDITORIAL_EASE }}
                className="rounded-2xl bg-white border border-[#E6E2DA] p-5 sm:p-7 space-y-5"
              >
              <div className="flex flex-wrap items-center justify-between gap-2 pb-4 border-b border-[#F0ECE4]">
                <div className="flex flex-wrap items-center gap-2 text-xs text-[#5E5952]">
                  <span className="font-mono font-semibold text-[#23211E] tabular-nums">
                    Q{currentIndex + 1} / {questions.length}
                  </span>
                  <SubjectBadge subject={currentQuestion.subject} compact />
                  <DifficultyBadge
                    difficulty={currentQuestion.difficulty}
                    difficultyTier={currentQuestion.difficultyTier}
                  />
                  {currentCutoffEntry && (
                    <CutoffBadge
                      questionCutoff={currentCutoffEntry.questionCutoff}
                      difficultyLevel={currentCutoffEntry.difficulty}
                    />
                  )}
                  {currentFormatLabel && (
                    <span className="text-[#5E5952] font-medium">{currentFormatLabel}</span>
                  )}
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => handleToggleMarkReview(currentQuestion.id)}
                    aria-pressed={markedForReview.has(currentQuestion.id)}
                    aria-label={`Mark Question ${currentIndex + 1} for review`}
                    className={`min-h-[36px] px-3 py-1 rounded-lg border text-xs font-medium inline-flex items-center gap-1 cursor-pointer ${
                      markedForReview.has(currentQuestion.id)
                        ? 'bg-[#FFFBEB] border-[#F59E0B]/70 text-[#92400E]'
                        : 'bg-[#FAF9F6] border-[#E6E2DA] text-[#5E5952] hover:text-[#23211E]'
                    }`}
                  >
                    <Flag className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>{markedForReview.has(currentQuestion.id) ? 'Marked' : 'Review'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onToggleBookmark(currentQuestion.id)}
                    aria-pressed={bookmarkedSet.has(currentQuestion.id)}
                    aria-label={`Bookmark Question ${currentIndex + 1}`}
                    className={`min-h-[36px] px-2.5 py-1 rounded-lg border text-xs inline-flex items-center cursor-pointer ${
                      bookmarkedSet.has(currentQuestion.id)
                        ? 'bg-[#F1EEF6] border-[#D7CFE6] text-[#4A3966]'
                        : 'bg-[#FAF9F6] border-[#E6E2DA] text-[#5E5952] hover:text-[#23211E]'
                    }`}
                  >
                    {bookmarkedSet.has(currentQuestion.id) ? (
                      <BookmarkCheck className="w-3.5 h-3.5" aria-hidden="true" />
                    ) : (
                      <Bookmark className="w-3.5 h-3.5" aria-hidden="true" />
                    )}
                  </button>
                </div>
              </div>

              {hasPassage && (
                <PassagePane
                  passageTitle={currentQuestion.passageTitle}
                  passageText={currentQuestion.passageText!}
                />
              )}

              <QuestionStemRenderer
                stem={currentQuestion.stem}
                questionFormat={currentQuestion.questionFormat}
                parts={currentQuestion.parts}
                s1={currentQuestion.s1}
                s6={currentQuestion.s6}
              />

              <div className="space-y-2.5" role="radiogroup" aria-label={`Options for Question ${currentIndex + 1}`}>
                {OPTION_KEYS.map((key) => {
                  const selected = answers[currentQuestion.id] === key;
                  return (
                    <motion.button
                      key={key}
                      type="button"
                      role="radio"
                      aria-checked={selected}
                      whileTap={{ scale: 0.985 }}
                      onPointerDown={(e) => {
                        const mode =
                          e.pointerType === 'mouse' || e.pointerType === 'touch' || e.pointerType === 'pen'
                            ? e.pointerType
                            : 'unknown';
                        lastPointerModeRef.current = mode;
                      }}
                      onPointerEnter={(e) => {
                        if (e.pointerType === 'mouse') {
                          telemetryRef.current?.onOptionHoverStart(key, 'mouse');
                        }
                      }}
                      onPointerLeave={() => {
                        telemetryRef.current?.onOptionHoverEnd(key);
                      }}
                      onClick={() =>
                        handleSelectOption(currentQuestion.id, key, lastPointerModeRef.current)
                      }
                      className={`w-full text-left rounded-xl border px-4 py-3.5 text-sm flex items-start gap-3 transition-colors cursor-pointer ${
                        selected
                          ? 'bg-[#EBF2EC] border-[#254D34] text-[#1D3E2A] font-medium'
                          : 'bg-[#FAF9F6] border-[#E6E2DA] text-[#23211E] hover:bg-[#F3F1EC]'
                      }`}
                    >
                      <span
                        className={`w-6 h-6 rounded-md font-mono text-xs font-semibold flex items-center justify-center shrink-0 transition-colors ${
                          selected
                            ? 'bg-[#254D34] text-white'
                            : 'bg-white border border-[#D8D3C9] text-[#5E5952]'
                        }`}
                      >
                        {key}
                      </span>
                      <span className="leading-relaxed pt-0.5">{currentQuestion.options[key]}</span>
                    </motion.button>
                  );
                })}
              </div>

              <div className="pt-3 border-t border-[#F0ECE4] flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={currentIndex === 0}
                    onClick={() => navigateToIndex(currentIndex - 1)}
                    className="min-h-[40px] px-3.5 py-2 rounded-xl border border-[#E6E2DA] bg-white text-xs font-medium text-[#23211E] disabled:opacity-40 inline-flex items-center gap-1 cursor-pointer disabled:cursor-not-allowed"
                  >
                    <ChevronLeft className="w-4 h-4" aria-hidden="true" />
                    <span>Previous</span>
                  </button>
                  {answers[currentQuestion.id] && (
                    <button
                      type="button"
                      onClick={() => handleClearOption(currentQuestion.id)}
                      className="min-h-[40px] px-3 py-2 rounded-xl border border-[#E6E2DA] bg-[#FAF9F6] text-xs font-medium text-[#5E5952] hover:text-[#23211E] cursor-pointer"
                    >
                      Clear Response
                    </button>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => {
                    if (currentIndex < questions.length - 1) navigateToIndex(currentIndex + 1);
                    else setShowConfirmModal(true);
                  }}
                  className="min-h-[40px] px-4 py-2 rounded-xl bg-[#23211E] text-white text-xs font-semibold hover:bg-[#3A3732] inline-flex items-center gap-1 cursor-pointer"
                >
                  <span>{currentIndex < questions.length - 1 ? 'Save & Next' : 'Finish & Submit'}</span>
                  <ChevronRight className="w-4 h-4" aria-hidden="true" />
                </button>
              </div>
              </motion.article>
            )}
          </AnimatePresence>
        </div>

        {/* Question Palette Sidebar */}
        <aside className="rounded-2xl bg-white border border-[#E6E2DA] p-5 space-y-4 lg:sticky lg:top-20">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-[#23211E]">Question Palette</h2>
            <span className="font-mono text-xs text-[#5E5952] tabular-nums">
              {attemptedCount}/{questions.length} answered
            </span>
          </div>

          <div className="grid grid-cols-5 gap-2">
            {visibleIndices.map(({ q, idx }) => {
              const isCurrent = idx === currentIndex;
              const isAnswered = Boolean(answers[q.id]);
              const isMarked = markedForReview.has(q.id);

              let cellClass = 'bg-[#FAF9F6] border-[#E6E2DA] text-[#5E5952] hover:bg-[#F3F1EC]';
              if (isMarked && isAnswered) {
                cellClass = 'bg-[#FEF3C7] border-[#D97706] text-[#92400E]';
              } else if (isMarked) {
                cellClass = 'bg-[#FFFBEB] border-[#F59E0B] text-[#92400E]';
              } else if (isAnswered) {
                cellClass = 'bg-[#254D34] border-[#254D34] text-white';
              }

              return (
                <button
                  key={q.id}
                  type="button"
                  onClick={() => navigateToIndex(idx)}
                  aria-label={`Go to Question ${idx + 1}, ${isAnswered ? 'Answered' : 'Unanswered'}${isMarked ? ', Marked for review' : ''}`}
                  className={`h-10 rounded-lg border font-mono text-xs font-semibold tabular-nums cursor-pointer transition-transform ${cellClass} ${
                    isCurrent ? 'ring-2 ring-offset-1 ring-[#264962]' : ''
                  }`}
                >
                  {idx + 1}
                </button>
              );
            })}
          </div>

          <div className="pt-3 border-t border-[#F0ECE4] grid grid-cols-2 gap-2 text-xs text-[#5E5952] font-mono tabular-nums">
            <div>Answered: {attemptedCount}</div>
            <div>Skipped: {unansweredCount}</div>
            <div>Marked: {markedForReview.size}</div>
            <div>Total: {questions.length}</div>
          </div>
        </aside>
      </div>

      {/* Submit Confirmation Modal */}
      {showConfirmModal && (
        <div
          className="fixed inset-0 z-50 bg-black/45 backdrop-blur-[2px] flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="mock-submit-title"
        >
          <div className="w-full max-w-md rounded-2xl bg-white border border-[#E6E2DA] p-6 space-y-5 shadow-xl">
            <div className="space-y-1.5">
              <h2 id="mock-submit-title" className="font-display text-xl font-semibold text-[#23211E]">
                Submit {exam.shortName} Mock?
              </h2>
              <p className="text-sm text-[#5E5952]">
                Your test will be graded with {exam.markingScheme.label}.
              </p>
            </div>
            <div className="grid grid-cols-3 gap-3 text-center rounded-xl bg-[#FAF9F6] border border-[#E6E2DA] p-4 font-mono tabular-nums">
              <div>
                <p className="text-lg font-semibold text-[#254D34]">{attemptedCount}</p>
                <p className="text-[11px] text-[#5E5952]">Answered</p>
              </div>
              <div>
                <p className="text-lg font-semibold text-[#92400E]">{markedForReview.size}</p>
                <p className="text-[11px] text-[#5E5952]">Review</p>
              </div>
              <div>
                <p className="text-lg font-semibold text-[#5E5952]">{unansweredCount}</p>
                <p className="text-[11px] text-[#5E5952]">Skipped</p>
              </div>
            </div>
            <div className="flex items-center justify-end gap-2.5">
              <button
                type="button"
                disabled={submitting}
                onClick={() => setShowConfirmModal(false)}
                className="min-h-[40px] px-4 py-2 rounded-xl border border-[#E6E2DA] text-xs font-medium text-[#23211E] hover:bg-[#F3F1EC] cursor-pointer"
              >
                Continue Test
              </button>
              <button
                type="button"
                disabled={submitting}
                onClick={() => void handleSubmit()}
                className="min-h-[40px] px-5 py-2 rounded-xl bg-[#254D34] text-white text-xs font-semibold hover:bg-[#1C3C28] disabled:opacity-60 cursor-pointer"
              >
                {submitting ? 'Grading…' : 'Confirm Submit'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
