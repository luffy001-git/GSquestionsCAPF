import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Bookmark,
  BookmarkCheck,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Grid,
  Lock,
  MinusCircle,
  RotateCcw,
  Send,
  X,
  XCircle,
} from 'lucide-react';
import { PAPER_ONE_SUBJECTS } from '../data/subjects';
import { gradeMistakesDrill, resolveMistakesAndBookmarks } from '../lib/apiClient';
import { filterMistakeBookmarkItems, type MistakeFilterTab } from '../lib/mistakesLogic';
import { groupMistakeItemsByNcertChapter } from '../lib/ncertMapping';
import { shuffleRuntimeRandom } from '../lib/optionShuffler';
import { NcertRefBadge } from './NcertRefBadge';
import { CutoffBadge, DifficultyBadge, SubjectBadge } from './QuestionBadges';
import {
  PassagePane,
  QuestionStemRenderer,
  formatCdsFormatLabel,
} from './QuestionStemRenderer';
import { AnimatedCounter, ScrollReveal } from './ScrollMotionPrimitives';
import { QuestionTelemetryStrip, TelemetryInsightsPanel } from './TelemetryInsightsPanel';
import type {
  ExamId,
  MistakeBookmarkItem,
  MistakesDrillResult,
  OptionKey,
  PaperOneSubjectSlug,
  PracticeTrackSlug,
  StoredQuizAttempt,
  StudyExtrasState,
} from '../types/quiz';

import { shouldResetComponentForScope } from '../lib/sessionIsolation';
import {
  BehavioralTelemetryEngine,
  attachTelemetryToMistakeItems,
  attachTelemetryToMistakesDrillResult,
  buildAnswerKeyFromReviews,
  buildQuestionMeta,
  normalizePointerMode,
  type PointerMode,
} from '../lib/behavioralTelemetry';

interface MistakesBookmarksViewProps {
  sessionScopeKey?: string;
  activeExam: ExamId;
  activeSubject: PracticeTrackSlug;
  attempts: StoredQuizAttempt[];
  extras: StudyExtrasState;
  getAuthToken?: () => Promise<string | undefined>;
  onToggleBookmark: (questionId: string, scopeKey?: string) => void;
  onToggleMastered: (questionId: string, scopeKey?: string) => void;
  onApplyDrillMastery: (
    newlyMasteredIds: string[],
    stillIncorrectIds: string[],
    scopeKey?: string
  ) => void;
  onOpenDay: (subject: PracticeTrackSlug, day: number) => void;
  onDrillModeChange?: (active: boolean) => void;
  initialNcertChapter?: string;
  onConsumeInitialNcertChapter?: () => void;
}

const OPTION_KEYS: OptionKey[] = ['A', 'B', 'C', 'D'];

export const MistakesBookmarksView: React.FC<MistakesBookmarksViewProps> = ({
  sessionScopeKey = 'guest:e0',
  activeExam,
  activeSubject,
  attempts,
  extras,
  getAuthToken,
  onToggleBookmark,
  onToggleMastered,
  onApplyDrillMastery,
  onOpenDay,
  onDrillModeChange,
  initialNcertChapter,
  onConsumeInitialNcertChapter,
}) => {
  const isCds = activeExam === 'cds';
  const [items, setItems] = useState<MistakeBookmarkItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // List filters & grouping
  const [tab, setTab] = useState<MistakeFilterTab>('all');
  const [subject, setSubject] = useState<PaperOneSubjectSlug | ''>('');
  const [ncertChapter, setNcertChapter] = useState('');
  const [cdsTopicFilter, setCdsTopicFilter] = useState('');
  const [groupByChapter, setGroupByChapter] = useState(true);
  const [expandedIds, setExpandedIds] = useState<Record<string, boolean>>({});

  // Focused mistakes drill state
  const [viewMode, setViewMode] = useState<'list' | 'drill' | 'drill-result'>('list');
  const [drillQuestions, setDrillQuestions] = useState<MistakeBookmarkItem[]>([]);
  const [drillAnswers, setDrillAnswers] = useState<Record<string, OptionKey | null>>({});
  const [drillIndex, setDrillIndex] = useState(0);
  const [drillSubmitting, setDrillSubmitting] = useState(false);
  const [drillError, setDrillError] = useState<string | null>(null);
  const [drillResult, setDrillResult] = useState<MistakesDrillResult | null>(null);
  const [showMobilePalette, setShowMobilePalette] = useState(false);
  const isMountedRef = useRef(true);
  const scopeKeyRef = useRef(sessionScopeKey);
  const telemetryRef = useRef<BehavioralTelemetryEngine | null>(null);
  const lastEnteredQuestionIdRef = useRef<string | null>(null);
  const lastPointerModeRef = useRef<PointerMode>('unknown');
  const lastScrollYRef = useRef(0);
  const hasScrolledDownRef = useRef(false);
  const lastStemRevisitAtRef = useRef(0);

  const destroyTelemetry = () => {
    if (telemetryRef.current) {
      telemetryRef.current.destroy();
      telemetryRef.current = null;
    }
    lastEnteredQuestionIdRef.current = null;
  };

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      destroyTelemetry();
    };
  }, []);

  // Defensive self-reset: purge all mistakes list, drill answers, and drill results whenever session scope rotates
  useEffect(() => {
    if (!shouldResetComponentForScope(scopeKeyRef.current, sessionScopeKey)) {
      return;
    }
    scopeKeyRef.current = sessionScopeKey;
    destroyTelemetry();
    setItems([]);
    setLoading(false);
    setError(null);
    setTab('all');
    setSubject('');
    setNcertChapter('');
    setCdsTopicFilter('');
    setExpandedIds({});
    setViewMode('list');
    setDrillQuestions([]);
    setDrillAnswers({});
    setDrillIndex(0);
    setDrillSubmitting(false);
    setDrillError(null);
    setDrillResult(null);
    setShowMobilePalette(false);
    onDrillModeChange?.(false);
  }, [sessionScopeKey, onDrillModeChange]);

  useEffect(() => {
    onDrillModeChange?.(viewMode === 'drill');
    if (viewMode !== 'drill') {
      destroyTelemetry();
    }
    return () => onDrillModeChange?.(false);
  }, [viewMode, onDrillModeChange]);

  // Passive upward-scroll detector for silent stem revisit tracking during drills
  useEffect(() => {
    if (viewMode !== 'drill' || drillQuestions.length === 0) return;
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
  }, [viewMode, drillQuestions.length, drillIndex]);

  // Resolve aggregated mistakes & bookmarks whenever attempts, extras, or session scope change
  useEffect(() => {
    if (attempts.length === 0 && extras.bookmarkedIds.length === 0) {
      setItems([]);
      setLoading(false);
      setError(null);
      setExpandedIds({});
      setViewMode('list');
      setDrillQuestions([]);
      setDrillAnswers({});
      setDrillIndex(0);
      setDrillSubmitting(false);
      setDrillError(null);
      setDrillResult(null);
      setShowMobilePalette(false);
      onDrillModeChange?.(false);
      return;
    }

    const startedScope = scopeKeyRef.current;
    const controller = new AbortController();
    setLoading(true);
    setError(null);

    resolveMistakesAndBookmarks(attempts, extras, controller.signal)
      .then((resolved) => {
        if (controller.signal.aborted || !isMountedRef.current || scopeKeyRef.current !== startedScope) {
          return;
        }
        setItems(attachTelemetryToMistakeItems(resolved, attempts));
      })
      .catch((err) => {
        if (
          (err instanceof DOMException && err.name === 'AbortError') ||
          !isMountedRef.current ||
          scopeKeyRef.current !== startedScope
        ) {
          return;
        }
        setError(err instanceof Error ? err.message : 'Unable to load mistakes and bookmarks.');
      })
      .finally(() => {
        if (!controller.signal.aborted && isMountedRef.current && scopeKeyRef.current === startedScope) {
          setLoading(false);
        }
      });

    return () => controller.abort();
  }, [attempts, extras, sessionScopeKey, onDrillModeChange]);

  const examItems = useMemo(
    () =>
      items.filter((item) =>
        isCds ? item.subject === 'cds-english' : item.subject !== 'cds-english'
      ),
    [items, isCds]
  );

  const activeMistakes = useMemo(
    () => examItems.filter((item) => item.isActiveMistake),
    [examItems]
  );
  const bookmarkedItems = useMemo(
    () => examItems.filter((item) => item.isBookmarked),
    [examItems]
  );
  const masteredItems = useMemo(() => examItems.filter((item) => item.isMastered), [examItems]);

  const ncertChapterOptions = useMemo(() => {
    if (isCds) return [];
    const set = new Set<string>();
    for (const item of examItems) {
      if (!subject || item.subject === subject) {
        set.add(item.ncertChapter);
      }
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [examItems, subject, isCds]);

  const cdsTopicOptions = useMemo(() => {
    if (!isCds) return [];
    const set = new Set<string>();
    for (const item of examItems) {
      const label = formatCdsFormatLabel(item.questionFormat) ?? item.subtopic ?? item.topic;
      if (label) set.add(label);
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [examItems, isCds]);

  // Apply incoming chapter deep-link from Progress -> NCERT Quick-Revision Focus
  useEffect(() => {
    if (!initialNcertChapter || isCds) return;
    setTab('all');
    setSubject('');
    setNcertChapter(initialNcertChapter);
    setGroupByChapter(true);
    setViewMode('list');
    onConsumeInitialNcertChapter?.();
  }, [initialNcertChapter, isCds, onConsumeInitialNcertChapter]);

  // Reset chapter filter if current selection is no longer present under chosen subject
  useEffect(() => {
    if (loading || examItems.length === 0) return;
    if (ncertChapter && !ncertChapterOptions.includes(ncertChapter)) {
      setNcertChapter('');
    }
  }, [loading, examItems.length, ncertChapter, ncertChapterOptions]);

  const filteredItems = useMemo(() => {
    const base = filterMistakeBookmarkItems(examItems, {
      tab,
      subject: isCds ? '' : subject,
      ncertChapter: isCds ? '' : ncertChapter,
    });
    if (!isCds || !cdsTopicFilter) return base;
    return base.filter((item) => {
      const label = formatCdsFormatLabel(item.questionFormat) ?? item.subtopic ?? item.topic;
      return label === cdsTopicFilter;
    });
  }, [examItems, tab, subject, ncertChapter, isCds, cdsTopicFilter]);

  const filteredActiveMistakes = useMemo(
    () => filteredItems.filter((item) => item.isActiveMistake),
    [filteredItems]
  );

  const effectiveGroupByChapter = !isCds && groupByChapter;

  const chapterGroups = useMemo(
    () => (effectiveGroupByChapter ? groupMistakeItemsByNcertChapter(filteredItems) : []),
    [effectiveGroupByChapter, filteredItems]
  );

  const toggleExpanded = (questionId: string) => {
    setExpandedIds((prev) => ({ ...prev, [questionId]: !prev[questionId] }));
  };

  const navigateDrill = (nextIdx: number) => {
    const bounded = Math.max(0, Math.min(drillQuestions.length - 1, nextIdx));
    const targetQ = drillQuestions[bounded];
    if (
      targetQ &&
      telemetryRef.current &&
      lastEnteredQuestionIdRef.current !== targetQ.questionId
    ) {
      lastEnteredQuestionIdRef.current = targetQ.questionId;
      hasScrolledDownRef.current = false;
      telemetryRef.current.enterQuestion(buildQuestionMeta(targetQ));
    }
    setDrillIndex(bounded);
  };

  const startMistakesDrill = (queue: MistakeBookmarkItem[]) => {
    if (queue.length === 0) return;
    const shuffled = shuffleRuntimeRandom(queue);
    destroyTelemetry();
    const firstQ = shuffled[0];
    if (firstQ) {
      const engine = new BehavioralTelemetryEngine();
      telemetryRef.current = engine;
      lastEnteredQuestionIdRef.current = firstQ.questionId;
      hasScrolledDownRef.current = false;
      lastScrollYRef.current = typeof window !== 'undefined' ? window.scrollY : 0;
      engine.startPaper(buildQuestionMeta(firstQ));
    }
    setDrillQuestions(shuffled);
    setDrillAnswers({});
    setDrillIndex(0);
    setDrillError(null);
    setDrillResult(null);
    setShowMobilePalette(false);
    setViewMode('drill');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleSubmitDrill = async () => {
    if (drillQuestions.length === 0) return;
    const startedScope = scopeKeyRef.current;
    setDrillSubmitting(true);
    setDrillError(null);
    telemetryRef.current?.pauseForSubmit();
    const telemetrySnapshot = telemetryRef.current?.snapshotReport();
    try {
      const token = getAuthToken ? await getAuthToken() : undefined;
      if (!isMountedRef.current || scopeKeyRef.current !== startedScope) return;
      const result = await gradeMistakesDrill(
        drillQuestions.map((q) => q.questionId),
        drillAnswers,
        token,
        telemetrySnapshot
      );
      if (!isMountedRef.current || scopeKeyRef.current !== startedScope) return;
      const answerKeyMap = buildAnswerKeyFromReviews(result.reviews);
      const localTelemetry = telemetryRef.current?.finalizePaper(answerKeyMap);
      const enrichedResult = result.telemetry
        ? result
        : localTelemetry
          ? attachTelemetryToMistakesDrillResult(result, localTelemetry)
          : result;
      destroyTelemetry();
      setDrillResult(enrichedResult);
      onApplyDrillMastery(result.newlyMasteredIds, result.stillIncorrectIds, startedScope);
      setViewMode('drill-result');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (err) {
      if (!isMountedRef.current || scopeKeyRef.current !== startedScope) return;
      telemetryRef.current?.resumeFromSubmit();
      setDrillError(
        err instanceof Error ? err.message : 'Unable to grade mistakes drill right now.'
      );
    } finally {
      if (isMountedRef.current && scopeKeyRef.current === startedScope) {
        setDrillSubmitting(false);
      }
    }
  };

  const isQuestionBookmarked = (questionId: string) => extras.bookmarkedIds.includes(questionId);

  // =========================================================================
  // VIEW 1: FOCUSED MISTAKES RE-DRILL SESSION
  // =========================================================================
  if (viewMode === 'drill' && drillQuestions.length > 0) {
    const currentQ = drillQuestions[drillIndex];
    const drillAttemptedCount = drillQuestions.reduce(
      (acc, q) => (drillAnswers[q.questionId] ? acc + 1 : acc),
      0
    );
    const drillUnansweredCount = Math.max(0, drillQuestions.length - drillAttemptedCount);
    const bookmarkedNow = isQuestionBookmarked(currentQ.questionId);

    return (
      <div className="pb-24 md:pb-12 pt-1">
        {/* Compact Drill Header Bar (zero mid-word clipping on mobile + tablet palette trigger) */}
        <div className="flex items-center justify-between gap-2 sm:gap-3 pb-3.5 sm:pb-4 mb-5 sm:mb-6 border-b border-[#E6E2DA]">
          <div className="flex items-center gap-2 sm:gap-3 min-w-0 flex-1">
            <button
              type="button"
              onClick={() => setViewMode('list')}
              aria-label="Exit mistakes drill"
              className="min-h-[38px] min-w-[38px] sm:min-h-[40px] sm:min-w-[40px] rounded-xl bg-white border border-[#E6E2DA] flex items-center justify-center text-[#23211E] hover:bg-[#F3F1EC] cursor-pointer shrink-0"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
            <div className="min-w-0 flex-1 space-y-0.5">
              <div className="flex items-center gap-1.5 sm:gap-2 min-w-0 font-mono text-[11px] sm:text-xs text-[#864427] tabular-nums">
                <span className="shrink-0 whitespace-nowrap">
                  <span className="sm:hidden">Drill · Q</span>
                  <span className="hidden sm:inline">Mistakes Drill · Question </span>
                  {drillIndex + 1}/{drillQuestions.length}
                </span>
                <span
                  className="shrink-0 inline-flex items-center rounded-md bg-[#EBF2EC] border border-[#C8DACB] px-1.5 py-0.5 text-[10px] sm:text-[11px] font-semibold text-[#254D34] whitespace-nowrap leading-none"
                  aria-label={`${drillAttemptedCount} of ${drillQuestions.length} answered`}
                >
                  <span className="sm:hidden">
                    {drillAttemptedCount}/{drillQuestions.length}
                  </span>
                  <span className="hidden sm:inline">{drillAttemptedCount} Answered</span>
                </span>
              </div>
              <h1 className="font-display text-sm sm:text-lg font-semibold text-[#23211E] truncate">
                Re-attempting Missed Questions
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setShowMobilePalette(true)}
              aria-label={`Open Drill Palette (${drillAttemptedCount} of ${drillQuestions.length} answered)`}
              className="hidden md:inline-flex lg:hidden min-h-[42px] px-3.5 py-2 rounded-xl bg-white border border-[#E6E2DA] text-[#23211E] text-xs sm:text-sm font-medium hover:bg-[#F3F1EC] items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
            >
              <Grid className="w-4 h-4 text-[#5E5952]" aria-hidden="true" />
              <span className="font-mono tabular-nums">
                Palette ({drillAttemptedCount}/{drillQuestions.length})
              </span>
            </button>

            <button
              type="button"
              onClick={handleSubmitDrill}
              disabled={drillSubmitting}
              className="min-h-[38px] sm:min-h-[42px] px-2.5 sm:px-5 py-2 rounded-xl bg-[#254D34] text-white text-xs sm:text-sm font-medium hover:bg-[#1C3C28] disabled:opacity-60 inline-flex items-center gap-1.5 sm:gap-2 cursor-pointer whitespace-nowrap shrink-0"
            >
              <Send className="w-3.5 h-3.5 sm:w-4 sm:h-4" aria-hidden="true" />
              <span className="sm:hidden">{drillSubmitting ? 'Grading…' : 'Finish'}</span>
              <span className="hidden sm:inline">
                {drillSubmitting ? 'Grading…' : 'Finish Drill'}
              </span>
            </button>
          </div>
        </div>

        {/* Linear Drill Progress Bar */}
        <div
          className="w-full h-1.5 bg-[#EBE8E1] rounded-full overflow-hidden mb-6"
          aria-hidden="true"
        >
          <div
            className="h-full bg-[#254D34] transition-all duration-200"
            style={{ width: `${((drillIndex + 1) / drillQuestions.length) * 100}%` }}
          />
        </div>

        {drillError && (
          <div className="mb-5 rounded-xl bg-[#F9EFE8] border border-[#E7CFC0] px-4 py-3 text-xs text-[#864427]">
            {drillError}
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Question Card */}
          <div className="lg:col-span-8 space-y-5">
            <article className="rounded-2xl bg-white border border-[#E6E2DA] p-5 sm:p-8 space-y-6">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#5E5952]">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono font-semibold text-[#23211E] tabular-nums">
                    Day {String(currentQ.day).padStart(2, '0')} Q{currentQ.order}
                  </span>
                  <SubjectBadge subject={currentQ.subject} compact />
                  <DifficultyBadge
                    difficulty={currentQ.difficulty}
                    difficultyTier={currentQ.difficultyTier}
                  />
                  <CutoffBadge
                    questionCutoff={currentQ.questionCutoff}
                    difficultyLevel={currentQ.difficultyLevel}
                  />
                  <span>
                    {formatCdsFormatLabel(currentQ.questionFormat) ?? currentQ.topic}
                    {!isCds && (
                      <>
                        {' '}
                        <span aria-hidden="true">·</span> {currentQ.ncertChapter}
                      </>
                    )}
                  </span>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    telemetryRef.current?.onToggleMarkForReview(!bookmarkedNow);
                    onToggleBookmark(currentQ.questionId, scopeKeyRef.current);
                  }}
                  aria-pressed={bookmarkedNow}
                  className={`min-h-[36px] px-3 py-1 rounded-xl border text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap ${
                    bookmarkedNow
                      ? 'bg-[#F1EEF6] border-[#D7CFE6] text-[#4A3966]'
                      : 'bg-[#FAF9F6] border-[#E6E2DA] text-[#5E5952] hover:text-[#23211E]'
                  }`}
                >
                  {bookmarkedNow ? (
                    <BookmarkCheck className="w-3.5 h-3.5" aria-hidden="true" />
                  ) : (
                    <Bookmark className="w-3.5 h-3.5" aria-hidden="true" />
                  )}
                  <span>{bookmarkedNow ? 'Bookmarked' : 'Bookmark'}</span>
                </button>
              </div>

              {currentQ.passageText && (
                <div className="rounded-xl bg-[#FAF9F6] border border-[#E6E2DA] p-4 max-h-60 overflow-y-auto">
                  <PassagePane
                    passageTitle={currentQ.passageTitle}
                    passageText={currentQ.passageText}
                    activeBlank={currentQ.highlightText}
                    compact
                  />
                </div>
              )}

              <QuestionStemRenderer
                stem={currentQ.stem}
                orderNumber={drillIndex + 1}
                questionFormat={currentQ.questionFormat}
                parts={currentQ.parts}
                s1={currentQ.s1}
                s6={currentQ.s6}
                onPointerEnter={(e) => {
                  const pType = normalizePointerMode(e.pointerType);
                  if (pType !== 'unknown') lastPointerModeRef.current = pType;
                  telemetryRef.current?.onStemRevisit(pType);
                }}
              />

              <div
                className="space-y-3"
                role="radiogroup"
                aria-label={`Options for Drill Question ${drillIndex + 1}`}
              >
                {OPTION_KEYS.map((key) => {
                  const selected = drillAnswers[currentQ.questionId] === key;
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
                      onClick={(e) => {
                        const pType = normalizePointerMode(
                          (e.nativeEvent as PointerEvent).pointerType
                        );
                        if (pType !== 'unknown') lastPointerModeRef.current = pType;
                        telemetryRef.current?.onOptionSelect(key, pType);
                        setDrillAnswers((prev) => ({ ...prev, [currentQ.questionId]: key }));
                      }}
                      className={`w-full text-left min-h-[56px] rounded-xl border px-4 py-3.5 flex items-start gap-3.5 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#264962] ${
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
                        {currentQ.options[key]}
                      </span>
                    </button>
                  );
                })}
              </div>

              <div className="pt-4 border-t border-[#F3F1EC] flex flex-wrap items-center justify-between gap-3 text-xs text-[#5E5952]">
                <span>
                  Answering correctly marks this mistake as Mastered once you finish the drill.
                </span>
                {drillAnswers[currentQ.questionId] && (
                  <button
                    type="button"
                    onClick={() => {
                      telemetryRef.current?.onClearSelection();
                      setDrillAnswers((prev) => {
                        const next = { ...prev };
                        delete next[currentQ.questionId];
                        return next;
                      });
                    }}
                    className="min-h-[36px] px-3 py-1 rounded-lg text-xs font-medium text-[#864427] hover:bg-[#F9EFE8] cursor-pointer whitespace-nowrap"
                  >
                    Clear selection
                  </button>
                )}
              </div>
            </article>

            {/* Desktop Prev / Next Controls */}
            <div className="hidden md:flex items-center justify-between gap-4">
              <button
                type="button"
                onClick={() => navigateDrill(drillIndex - 1)}
                disabled={drillIndex === 0}
                className="min-h-[44px] px-5 py-2.5 rounded-xl bg-white border border-[#E6E2DA] text-sm font-medium text-[#23211E] hover:bg-[#F3F1EC] disabled:opacity-40 disabled:cursor-not-allowed inline-flex items-center gap-2 cursor-pointer"
              >
                <ChevronLeft className="w-4 h-4" aria-hidden="true" />
                <span>Previous</span>
              </button>

              <span className="font-mono text-xs text-[#5E5952] tabular-nums">
                {drillIndex + 1} / {drillQuestions.length}
              </span>

              {drillIndex < drillQuestions.length - 1 ? (
                <button
                  type="button"
                  onClick={() => navigateDrill(drillIndex + 1)}
                  className="min-h-[44px] px-5 py-2.5 rounded-xl bg-[#23211E] text-white text-sm font-medium hover:bg-[#3A3732] inline-flex items-center gap-2 cursor-pointer"
                >
                  <span>Next Question</span>
                  <ChevronRight className="w-4 h-4" aria-hidden="true" />
                </button>
              ) : (
                <button
                  type="button"
                  onClick={handleSubmitDrill}
                  disabled={drillSubmitting}
                  className="min-h-[44px] px-5 py-2.5 rounded-xl bg-[#254D34] text-white text-sm font-medium hover:bg-[#1C3C28] disabled:opacity-60 inline-flex items-center gap-2 cursor-pointer"
                >
                  <Send className="w-4 h-4" aria-hidden="true" />
                  <span>{drillSubmitting ? 'Grading…' : 'Finish & Grade Drill'}</span>
                </button>
              )}
            </div>
          </div>

          {/* Desktop Drill Palette */}
          <aside className="hidden lg:block lg:col-span-4 rounded-2xl bg-white border border-[#E6E2DA] p-6 space-y-5 sticky top-20">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-base font-semibold text-[#23211E]">Drill Palette</h2>
              <span className="font-mono text-xs text-[#5E5952] tabular-nums">
                {drillAttemptedCount}/{drillQuestions.length} answered
              </span>
            </div>

            <div className="grid grid-cols-5 gap-2">
              {drillQuestions.map((q, idx) => {
                const isCurrent = idx === drillIndex;
                const isAttempted = Boolean(drillAnswers[q.questionId]);

                let cls = 'bg-[#FAF9F6] text-[#5E5952] border-[#E6E2DA] hover:bg-[#F3F1EC]';
                if (isCurrent) cls = 'bg-[#23211E] text-white border-[#23211E]';
                else if (isAttempted)
                  cls = 'bg-[#EBF2EC] text-[#254D34] border-[#C8DACB] font-semibold';

                return (
                  <button
                    key={q.questionId}
                    type="button"
                    onClick={() => navigateDrill(idx)}
                    aria-label={`Go to Drill Question ${idx + 1}, ${
                      isAttempted ? 'Answered' : 'Unanswered'
                    }`}
                    className={`h-10 rounded-xl border font-mono text-xs tabular-nums flex items-center justify-center cursor-pointer ${cls}`}
                  >
                    {idx + 1}
                  </button>
                );
              })}
            </div>

            <div className="pt-3 border-t border-[#F3F1EC] space-y-2 text-xs text-[#5E5952]">
              <div className="flex items-center justify-between">
                <span>Answered</span>
                <span className="font-mono tabular-nums text-[#23211E]">{drillAttemptedCount}</span>
              </div>
              <div className="flex items-center justify-between">
                <span>Remaining</span>
                <span className="font-mono tabular-nums text-[#23211E]">
                  {drillUnansweredCount}
                </span>
              </div>
            </div>
          </aside>
        </div>

        {/* Mobile Bottom Controls */}
        <div className="md:hidden fixed bottom-0 inset-x-0 z-30 h-[58px] bg-white/95 backdrop-blur border-t border-[#E6E2DA] px-3 flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => navigateDrill(drillIndex - 1)}
            disabled={drillIndex === 0}
            className="min-h-[44px] px-3.5 rounded-xl border border-[#E6E2DA] bg-[#FAF9F6] text-xs font-medium text-[#23211E] disabled:opacity-40 inline-flex items-center gap-1 cursor-pointer"
          >
            <ChevronLeft className="w-4 h-4" aria-hidden="true" />
            <span>Prev</span>
          </button>

          <button
            type="button"
            onClick={() => setShowMobilePalette(true)}
            className="min-h-[44px] px-3.5 rounded-xl border border-[#E6E2DA] bg-white text-xs font-mono font-medium text-[#23211E] tabular-nums inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Grid className="w-4 h-4 text-[#5E5952]" aria-hidden="true" />
            <span>
              Palette ({drillAttemptedCount}/{drillQuestions.length})
            </span>
          </button>

          {drillIndex < drillQuestions.length - 1 ? (
            <button
              type="button"
              onClick={() => navigateDrill(drillIndex + 1)}
              className="min-h-[44px] px-4 rounded-xl bg-[#23211E] text-white text-xs font-medium inline-flex items-center gap-1 cursor-pointer"
            >
              <span>Next</span>
              <ChevronRight className="w-4 h-4" aria-hidden="true" />
            </button>
          ) : (
            <button
              type="button"
              onClick={handleSubmitDrill}
              disabled={drillSubmitting}
              className="min-h-[44px] px-4 rounded-xl bg-[#254D34] text-white text-xs font-medium inline-flex items-center gap-1 cursor-pointer"
            >
              <span>{drillSubmitting ? 'Grading…' : 'Finish'}</span>
            </button>
          )}
        </div>

        {/* Responsive Drill Palette Sheet (Mobile) / Slide-Over Drawer (Tablet 768px–1023px) */}
        {showMobilePalette && (
          <div
            className="fixed inset-0 z-50 bg-black/40 flex items-end justify-center md:items-stretch md:justify-end lg:hidden"
            role="dialog"
            aria-modal="true"
            aria-label="Drill Question Palette"
            onClick={(e) => {
              if (e.target === e.currentTarget) setShowMobilePalette(false);
            }}
          >
            <div className="w-full md:w-[360px] bg-white rounded-t-3xl md:rounded-none md:rounded-l-2xl p-5 sm:p-6 pb-7 space-y-5 max-h-[82vh] md:max-h-full md:h-full overflow-y-auto shadow-2xl">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="font-display text-lg font-semibold text-[#23211E]">
                    Drill Palette
                  </h2>
                  <p className="text-xs text-[#5E5952] font-mono tabular-nums">
                    {drillAttemptedCount} Answered · {drillUnansweredCount} Remaining
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowMobilePalette(false)}
                  aria-label="Close drill palette"
                  className="min-h-[44px] min-w-[44px] rounded-xl border border-[#E6E2DA] flex items-center justify-center text-[#23211E] cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="grid grid-cols-5 gap-2.5">
                {drillQuestions.map((q, idx) => {
                  const isCurrent = idx === drillIndex;
                  const isAttempted = Boolean(drillAnswers[q.questionId]);
                  let cls = 'bg-[#FAF9F6] text-[#5E5952] border-[#E6E2DA]';
                  if (isCurrent) cls = 'bg-[#23211E] text-white border-[#23211E]';
                  else if (isAttempted)
                    cls = 'bg-[#EBF2EC] text-[#254D34] border-[#C8DACB] font-semibold';

                  return (
                    <button
                      key={q.questionId}
                      type="button"
                      onClick={() => {
                        navigateDrill(idx);
                        setShowMobilePalette(false);
                      }}
                      className={`h-11 rounded-xl border font-mono text-sm tabular-nums flex items-center justify-center cursor-pointer ${cls}`}
                    >
                      {idx + 1}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }

  // =========================================================================
  // VIEW 2: DRILL RESULTS & MASTERY FEEDBACK
  // =========================================================================
  if (viewMode === 'drill-result' && drillResult) {
    const remainingWrongQuestions = drillQuestions.filter((q) =>
      drillResult.stillIncorrectIds.includes(q.questionId)
    );

    return (
      <div className="space-y-8 pb-16 pt-2">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => setViewMode('list')}
            className="min-h-[42px] px-3.5 py-2 rounded-xl bg-white border border-[#E6E2DA] text-sm font-medium text-[#23211E] hover:bg-[#F3F1EC] inline-flex items-center gap-2 cursor-pointer whitespace-nowrap"
          >
            <ArrowLeft className="w-4 h-4" aria-hidden="true" />
            <span>Back to Mistakes &amp; Bookmarks</span>
          </button>

          {remainingWrongQuestions.length > 0 && (
            <button
              type="button"
              onClick={() => startMistakesDrill(remainingWrongQuestions)}
              className="min-h-[42px] px-4 py-2 rounded-xl bg-[#254D34] text-white text-sm font-medium hover:bg-[#1C3C28] inline-flex items-center gap-2 cursor-pointer whitespace-nowrap"
            >
              <RotateCcw className="w-4 h-4" aria-hidden="true" />
              <span>Re-drill Remaining ({remainingWrongQuestions.length})</span>
            </button>
          )}
        </div>

        {/* Summary Card */}
        <section className="rounded-2xl bg-white border border-[#E6E2DA] p-6 sm:p-8 space-y-6">
          <div className="space-y-1.5 pb-5 border-b border-[#E6E2DA]">
            <p className="text-xs font-medium text-[#254D34] inline-flex items-center gap-1.5">
              <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
              <span>Focused Mistakes Drill Complete</span>
            </p>
            <h1 className="font-display text-2xl sm:text-3xl font-semibold text-[#23211E]">
              {drillResult.newlyMasteredIds.length > 0
                ? `${drillResult.newlyMasteredIds.length} ${
                    drillResult.newlyMasteredIds.length === 1 ? 'Mistake' : 'Mistakes'
                  } Marked as Mastered`
                : 'Drill Review & Explanations'}
            </h1>
            <p className="text-sm text-[#5E5952] leading-relaxed">
              Questions answered correctly are automatically marked as Mastered and cleared from
              your active Wrong Only queue. You can still review or re-practice them anytime under
              the Mastered filter.
            </p>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
            <div className="rounded-xl bg-[#EBF2EC] p-4">
              <p className="text-xs text-[#254D34]">Mastered Now</p>
              <p className="font-mono text-2xl font-semibold text-[#254D34] tabular-nums mt-1">
                {drillResult.correctCount}
              </p>
            </div>
            <div className="rounded-xl bg-[#F9EFE8] p-4">
              <p className="text-xs text-[#864427]">Still Incorrect</p>
              <p className="font-mono text-2xl font-semibold text-[#864427] tabular-nums mt-1">
                {drillResult.incorrectCount}
              </p>
            </div>
            <div className="rounded-xl bg-[#F3F1EC] p-4">
              <p className="text-xs text-[#5E5952]">Skipped</p>
              <p className="font-mono text-2xl font-semibold text-[#23211E] tabular-nums mt-1">
                {drillResult.unansweredCount}
              </p>
            </div>
            <div className="rounded-xl bg-[#EAF2F7] p-4">
              <p className="text-xs text-[#264962]">Drill Accuracy</p>
              <p className="font-mono text-2xl font-semibold text-[#264962] tabular-nums mt-1">
                {drillResult.accuracyPct}%
              </p>
            </div>
          </div>
        </section>

        {/* Confidence Meter & Time Taken by Section */}
        <TelemetryInsightsPanel
          telemetry={drillResult.telemetry}
          reviews={drillResult.reviews}
          sectionLabel="Focused Mistakes Drill"
        />

        {/* Reviewed Drill Questions */}
        <div className="space-y-5">
          {drillResult.reviews.map((rev) => {
            const bookmarked = isQuestionBookmarked(rev.questionId);
            const statusText = rev.isCorrect
              ? 'Mastered · Correct'
              : rev.isUnanswered
                ? 'Skipped · Kept in Mistakes'
                : 'Incorrect · Kept in Mistakes';
            const statusClass = rev.isCorrect
              ? 'text-[#254D34]'
              : rev.isUnanswered
                ? 'text-[#5E5952]'
                : 'text-[#864427]';

            return (
              <article
                key={rev.questionId}
                className="rounded-2xl bg-white border border-[#E6E2DA] p-5 sm:p-7 space-y-5"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div className="flex flex-wrap items-center gap-2 text-[#5E5952]">
                    <span className="font-mono font-semibold text-[#23211E] tabular-nums">
                      #{rev.order}
                    </span>
                    <SubjectBadge subject={rev.subject} compact />
                    <DifficultyBadge
                      difficulty={rev.difficulty}
                      difficultyTier={rev.difficultyTier}
                    />
                    <CutoffBadge
                      questionCutoff={rev.questionCutoff}
                      difficultyLevel={rev.difficultyLevel}
                      cumulativeCutoff={rev.cumulativeCutoff}
                    />
                    <span>{rev.topic}</span>
                  </div>

                  <div className="flex items-center gap-3">
                    <span
                      className={`inline-flex items-center gap-1.5 font-mono font-medium tabular-nums ${statusClass}`}
                    >
                      {rev.isCorrect ? (
                        <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
                      ) : rev.isUnanswered ? (
                        <MinusCircle className="w-4 h-4" aria-hidden="true" />
                      ) : (
                        <XCircle className="w-4 h-4" aria-hidden="true" />
                      )}
                      <span>{statusText}</span>
                    </span>

                    <button
                      type="button"
                      onClick={() => onToggleBookmark(rev.questionId, scopeKeyRef.current)}
                      aria-pressed={bookmarked}
                      className={`min-h-[36px] px-3 py-1 rounded-xl border text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap ${
                        bookmarked
                          ? 'bg-[#F1EEF6] border-[#D7CFE6] text-[#4A3966]'
                          : 'bg-[#FAF9F6] border-[#E6E2DA] text-[#5E5952] hover:text-[#23211E]'
                      }`}
                    >
                      {bookmarked ? (
                        <BookmarkCheck className="w-3.5 h-3.5" aria-hidden="true" />
                      ) : (
                        <Bookmark className="w-3.5 h-3.5" aria-hidden="true" />
                      )}
                      <span>{bookmarked ? 'Bookmarked' : 'Bookmark'}</span>
                    </button>
                  </div>
                </div>

                <QuestionTelemetryStrip
                  telemetry={rev.telemetry}
                  expectedTimeSec={rev.expectedTimeSec}
                />

                <QuestionStemRenderer
                  stem={rev.stem}
                  questionFormat={rev.questionFormat}
                  parts={rev.parts}
                  s1={rev.s1}
                  s6={rev.s6}
                  compact
                />

                <div className="grid grid-cols-1 gap-2.5">
                  {OPTION_KEYS.map((key) => {
                    const isRight = key === rev.correctOption;
                    const isPick = key === rev.selectedOption;
                    let rowClass = 'bg-[#FAF9F6] border-[#E6E2DA] text-[#23211E]';
                    let tag = '';
                    if (isRight && isPick) {
                      rowClass = 'bg-[#EBF2EC] border-[#254D34]/40 text-[#1D3E2A]';
                      tag = 'Your answer · Correct';
                    } else if (isRight) {
                      rowClass = 'bg-[#EBF2EC] border-[#254D34]/40 text-[#1D3E2A]';
                      tag = 'Correct answer';
                    } else if (isPick) {
                      rowClass = 'bg-[#F9EFE8] border-[#864427]/40 text-[#864427]';
                      tag = 'Your answer';
                    }

                    return (
                      <div
                        key={key}
                        className={`rounded-xl border px-4 py-3 text-sm flex items-start justify-between gap-3 ${rowClass}`}
                      >
                        <div className="flex items-start gap-3">
                          <span className="font-mono font-semibold shrink-0">{key}.</span>
                          <span className="leading-relaxed">{rev.options[key]}</span>
                        </div>
                        {tag && (
                          <span className="text-xs font-medium shrink-0 whitespace-nowrap">
                            {tag}
                          </span>
                        )}
                      </div>
                    );
                  })}
                </div>

                <div className="rounded-xl bg-[#FAF9F6] border border-[#E6E2DA] p-4 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-xs font-semibold text-[#23211E]">Explanation</p>
                    {!isCds && rev.ncertRef && <NcertRefBadge ncertRef={rev.ncertRef} />}
                  </div>
                  <p className="text-sm text-[#3F3B36] leading-relaxed">{rev.explanation}</p>
                </div>
              </article>
            );
          })}
        </div>
      </div>
    );
  }

  // =========================================================================
  // VIEW 3: UNIFIED MISTAKES & BOOKMARKS QUEUE
  // =========================================================================
  const hasFilters = Boolean(tab !== 'all' || subject || ncertChapter || cdsTopicFilter);

  return (
    <div className="space-y-8 pb-16 pt-2">
      {/* Editorial Header + Primary Re-Attempt Mistakes CTA */}
      <section className="flex flex-col lg:flex-row lg:items-end justify-between gap-5 pb-7 border-b border-[#E6E2DA]">
        <div className="space-y-2 max-w-2xl">
          <p className="text-xs text-[#5E5952]">
            {isCds
              ? 'UPSC CDS · English · Focused Revision Queue'
              : 'UPSC CAPF (AC) Paper I · Focused Revision Queue'}
          </p>
          <h1 className="font-display text-3xl sm:text-4xl font-semibold text-[#23211E] tracking-tight">
            {isCds ? 'CDS English Mistakes & Bookmarks' : 'Mistakes & Bookmarks'}
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-3 shrink-0">
          {activeMistakes.length > 0 ? (
            <button
              type="button"
              onClick={() => startMistakesDrill(activeMistakes)}
              className="min-h-[46px] px-5 py-2.5 rounded-xl bg-[#254D34] text-white text-sm font-medium hover:bg-[#1C3C28] inline-flex items-center gap-2 cursor-pointer whitespace-nowrap"
            >
              <RotateCcw className="w-4 h-4" aria-hidden="true" />
              <span>Re-attempt Only Mistakes ({activeMistakes.length})</span>
            </button>
          ) : masteredItems.length > 0 ? (
            <button
              type="button"
              onClick={() => startMistakesDrill(masteredItems)}
              className="min-h-[46px] px-5 py-2.5 rounded-xl bg-[#254D34] text-white text-sm font-medium hover:bg-[#1C3C28] inline-flex items-center gap-2 cursor-pointer whitespace-nowrap"
            >
              <RotateCcw className="w-4 h-4" aria-hidden="true" />
              <span>Re-practice Mastered ({masteredItems.length})</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => onOpenDay(activeSubject, 1)}
              className="min-h-[46px] px-5 py-2.5 rounded-xl bg-[#254D34] text-white text-sm font-medium hover:bg-[#1C3C28] inline-flex items-center gap-2 cursor-pointer whitespace-nowrap"
            >
              <span>Start Day 01 Practice</span>
              <ArrowRight className="w-4 h-4" aria-hidden="true" />
            </button>
          )}
        </div>
      </section>

      {/* Quiet 3-Column Typographic KPI Strip */}
      <ScrollReveal immediate>
      <section
        className="grid grid-cols-3 gap-4 sm:gap-6 pb-6 border-b border-[#E6E2DA]"
        aria-label="Mistakes and bookmarks summary"
      >
        <div>
          <p className="text-xs text-[#5E5952]">Active Mistakes</p>
          <p className="mt-1 font-mono text-2xl sm:text-3xl font-semibold text-[#864427] tabular-nums">
            <AnimatedCounter value={activeMistakes.length} />
          </p>
        </div>

        <div>
          <p className="text-xs text-[#5E5952]">Bookmarked</p>
          <p className="mt-1 font-mono text-2xl sm:text-3xl font-semibold text-[#4A3966] tabular-nums">
            <AnimatedCounter value={bookmarkedItems.length} />
          </p>
        </div>

        <div>
          <p className="text-xs text-[#5E5952]">Mastered</p>
          <p className="mt-1 font-mono text-2xl sm:text-3xl font-semibold text-[#254D34] tabular-nums">
            <AnimatedCounter value={masteredItems.length} />
          </p>
        </div>
      </section>
      </ScrollReveal>

      {/* Interactive Filter Controls */}
      <section
        className="rounded-2xl bg-white border border-[#E6E2DA] p-4 sm:p-5 space-y-4"
        aria-label="Filter mistakes and bookmarks"
      >
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          {/* Segmented Status Filter */}
          <div
            className="grid grid-cols-2 sm:inline-flex items-center gap-1 p-1 rounded-xl bg-[#F3F1EC] border border-[#E6E2DA]"
            role="tablist"
            aria-label="Filter by status"
          >
            {(
              [
                { id: 'all', label: `All (${examItems.length})` },
                { id: 'wrong', label: `Wrong Only (${activeMistakes.length})` },
                { id: 'bookmarked', label: `Bookmarked (${bookmarkedItems.length})` },
                { id: 'mastered', label: `Mastered (${masteredItems.length})` },
              ] as Array<{ id: MistakeFilterTab; label: string }>
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                role="tab"
                aria-selected={tab === opt.id}
                onClick={() => setTab(opt.id)}
                className={`min-h-[38px] px-2.5 sm:px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap text-center cursor-pointer ${
                  tab === opt.id
                    ? 'bg-white text-[#23211E] shadow-xs'
                    : 'text-[#5E5952] hover:text-[#23211E]'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          {/* Exam-Appropriate Selects */}
          {isCds ? (
            <div className="lg:w-[260px] shrink-0">
              <label htmlFor="mistakes-cds-topic" className="sr-only">
                Filter by CDS English Format
              </label>
              <select
                id="mistakes-cds-topic"
                value={cdsTopicFilter}
                onChange={(e) => setCdsTopicFilter(e.target.value)}
                disabled={cdsTopicOptions.length === 0}
                className="w-full min-h-[42px] px-3.5 rounded-xl bg-[#FAF9F6] border border-[#E6E2DA] text-xs sm:text-sm text-[#23211E] focus:outline-none focus:border-[#264962] disabled:opacity-50"
              >
                <option value="">All CDS English Formats</option>
                {cdsTopicOptions.map((topic) => (
                  <option key={topic} value={topic}>
                    {topic}
                  </option>
                ))}
              </select>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 lg:w-[430px] shrink-0">
              <div>
                <label htmlFor="mistakes-subject" className="sr-only">
                  Filter by Subject
                </label>
                <select
                  id="mistakes-subject"
                  value={subject}
                  onChange={(e) => setSubject(e.target.value as PaperOneSubjectSlug | '')}
                  className="w-full min-h-[42px] px-3.5 rounded-xl bg-[#FAF9F6] border border-[#E6E2DA] text-xs sm:text-sm text-[#23211E] focus:outline-none focus:border-[#254D34]"
                >
                  <option value="">All 5 Paper-I Subjects</option>
                  {PAPER_ONE_SUBJECTS.map((subj) => (
                    <option key={subj.slug} value={subj.slug}>
                      {subj.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="mistakes-ncert" className="sr-only">
                  Filter by NCERT Chapter
                </label>
                <select
                  id="mistakes-ncert"
                  value={ncertChapter}
                  onChange={(e) => setNcertChapter(e.target.value)}
                  disabled={ncertChapterOptions.length === 0}
                  className="w-full min-h-[42px] px-3.5 rounded-xl bg-[#FAF9F6] border border-[#E6E2DA] text-xs sm:text-sm text-[#23211E] focus:outline-none focus:border-[#254D34] disabled:opacity-50"
                >
                  <option value="">All NCERT Chapters</option>
                  {ncertChapterOptions.map((ch) => (
                    <option key={ch} value={ch}>
                      {ch}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          )}
        </div>

        {/* Sub-bar with count, NCERT chapter grouping toggle (CAPF only), filtered drill shortcut, and reset */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-3 border-t border-[#F3F1EC] text-xs text-[#5E5952]">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
            <span className="font-mono tabular-nums">
              Showing {filteredItems.length} of {examItems.length}{' '}
              {examItems.length === 1 ? 'question' : 'questions'}
              {effectiveGroupByChapter && chapterGroups.length > 0
                ? ` · ${chapterGroups.length} NCERT ${chapterGroups.length === 1 ? 'chapter' : 'chapters'}`
                : ''}
            </span>

            {(subject || ncertChapter || cdsTopicFilter) && filteredActiveMistakes.length > 0 && (
              <button
                type="button"
                onClick={() => startMistakesDrill(filteredActiveMistakes)}
                className="text-[#254D34] font-semibold hover:underline cursor-pointer"
              >
                Drill these {filteredActiveMistakes.length} filtered{' '}
                {filteredActiveMistakes.length === 1 ? 'mistake' : 'mistakes'}
              </button>
            )}
            {hasFilters && (
              <button
                type="button"
                onClick={() => {
                  setTab('all');
                  setSubject('');
                  setNcertChapter('');
                  setCdsTopicFilter('');
                }}
                className="text-[#23211E] font-medium hover:underline cursor-pointer"
              >
                Reset filters
              </button>
            )}
          </div>

          {!isCds && (
            <div
              className="inline-flex items-center gap-1 p-1 rounded-xl bg-[#F3F1EC] border border-[#E6E2DA] self-start sm:self-auto"
              role="group"
              aria-label="Question list layout"
            >
              <button
                type="button"
                aria-pressed={groupByChapter}
                onClick={() => setGroupByChapter(true)}
                className={`min-h-[32px] px-2.5 py-1 rounded-lg text-xs font-medium whitespace-nowrap cursor-pointer ${
                  groupByChapter
                    ? 'bg-white text-[#23211E] shadow-xs'
                    : 'text-[#5E5952] hover:text-[#23211E]'
                }`}
              >
                By NCERT Chapter
              </button>
              <button
                type="button"
                aria-pressed={!groupByChapter}
                onClick={() => setGroupByChapter(false)}
                className={`min-h-[32px] px-2.5 py-1 rounded-lg text-xs font-medium whitespace-nowrap cursor-pointer ${
                  !groupByChapter
                    ? 'bg-white text-[#23211E] shadow-xs'
                    : 'text-[#5E5952] hover:text-[#23211E]'
                }`}
              >
                Flat List
              </button>
            </div>
          )}
        </div>
      </section>

      {/* Main List States */}
      {loading ? (
        <div className="rounded-2xl bg-white border border-[#E6E2DA] p-10 text-center text-sm text-[#5E5952]">
          Aggregating your mistakes and bookmarks…
        </div>
      ) : error ? (
        <div className="rounded-2xl bg-[#F9EFE8] border border-[#E7CFC0] p-6 text-sm text-[#864427]">
          {error}
        </div>
      ) : examItems.length === 0 ? (
        <div className="rounded-2xl bg-white border border-[#E6E2DA] p-10 text-center space-y-3">
          <h2 className="font-display text-xl font-semibold text-[#23211E]">
            Your Revision Queue Is Clear
          </h2>
          <p className="text-sm text-[#5E5952] max-w-md mx-auto leading-relaxed">
            Any question you miss in a submitted {isCds ? 'CDS English' : 'CAPF Paper-I'} daily test
            or bookmark during practice and review will appear here automatically for targeted
            re-attempts.
          </p>
          <div className="pt-2">
            <button
              type="button"
              onClick={() => onOpenDay(isCds ? 'cds-english' : activeSubject, 1)}
              className="min-h-[44px] px-5 py-2.5 rounded-xl bg-[#254D34] text-white text-sm font-medium hover:bg-[#1C3C28] inline-flex items-center gap-2 cursor-pointer"
            >
              <span>Practice Day 01</span>
              <ArrowRight className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        </div>
      ) : filteredItems.length === 0 ? (
        <div className="rounded-2xl bg-white border border-[#E6E2DA] p-10 text-center space-y-3">
          <p className="text-sm font-medium text-[#23211E]">
            No questions match your current filter selection.
          </p>
          <button
            type="button"
            onClick={() => {
              setTab('all');
              setSubject('');
              setNcertChapter('');
              setCdsTopicFilter('');
            }}
            className="min-h-[40px] px-4 py-2 rounded-xl bg-[#FAF9F6] border border-[#E6E2DA] text-xs font-medium text-[#23211E] hover:bg-[#F3F1EC] cursor-pointer"
          >
            Show All Saved Questions ({examItems.length})
          </button>
        </div>
      ) : (() => {
        const renderQuestionCard = (item: MistakeBookmarkItem) => {
          const isExpanded = Boolean(expandedIds[item.questionId]);

          return (
            <article
              key={item.questionId}
              className="rounded-2xl bg-white border border-[#E6E2DA] p-5 sm:p-6 space-y-4"
            >
              {/* Unboxed Metadata + Status Row */}
              <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2.5">
                <div className="flex flex-wrap items-center gap-2 text-xs text-[#5E5952] leading-relaxed">
                  <span className="font-mono font-semibold text-[#23211E] tabular-nums">
                    Day {String(item.day).padStart(2, '0')} Q{item.order}
                  </span>
                  <SubjectBadge subject={item.subject} compact />
                  <DifficultyBadge
                    difficulty={item.difficulty}
                    difficultyTier={item.difficultyTier}
                  />
                  <CutoffBadge
                    questionCutoff={item.questionCutoff}
                    difficultyLevel={item.difficultyLevel}
                  />
                  <span>
                    {formatCdsFormatLabel(item.questionFormat) ?? item.topic}
                    {!isCds && !effectiveGroupByChapter && (
                      <>
                        {' '}
                        <span aria-hidden="true">·</span>{' '}
                        <span className="text-[#264962] font-medium">{item.ncertChapter}</span>
                      </>
                    )}
                  </span>
                </div>

                {/* Explicit Icon + Text Statuses (no static pill boxes) */}
                <div className="flex flex-wrap items-center gap-3 text-xs font-medium shrink-0">
                  {item.isActiveMistake && (
                    <span className="inline-flex items-center gap-1 text-[#864427] whitespace-nowrap">
                      <XCircle className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>
                        Wrong {item.wrongCount > 1 ? `${item.wrongCount}×` : ''}
                      </span>
                    </span>
                  )}
                  {item.isMastered && (
                    <span className="inline-flex items-center gap-1 text-[#254D34] whitespace-nowrap">
                      <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Mastered</span>
                    </span>
                  )}
                  {item.isBookmarked && (
                    <span className="inline-flex items-center gap-1 text-[#4A3966] whitespace-nowrap">
                      <BookmarkCheck className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Bookmarked</span>
                    </span>
                  )}
                  {item.lastAttemptedAt && (() => {
                    const d = new Date(item.lastAttemptedAt);
                    if (!Number.isFinite(d.getTime())) return null;
                    return (
                      <span className="font-mono text-[11px] font-normal text-[#5E5952] whitespace-nowrap">
                        Last attempted {d.toLocaleDateString()}
                      </span>
                    );
                  })()}
                </div>
              </div>

              {/* Specialized Stem */}
              <QuestionStemRenderer
                stem={item.stem}
                questionFormat={item.questionFormat}
                parts={item.parts}
                s1={item.s1}
                s6={item.s6}
                compact
              />

              {/* Action Row */}
              <div className="pt-3 border-t border-[#F3F1EC] flex flex-wrap items-center justify-between gap-2.5">
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => toggleExpanded(item.questionId)}
                    aria-expanded={isExpanded}
                    className="min-h-[38px] px-3.5 py-1.5 rounded-xl bg-[#FAF9F6] border border-[#E6E2DA] text-xs font-medium text-[#23211E] hover:bg-[#F3F1EC] inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                  >
                    {isExpanded ? (
                      <ChevronUp className="w-3.5 h-3.5" aria-hidden="true" />
                    ) : (
                      <ChevronDown className="w-3.5 h-3.5" aria-hidden="true" />
                    )}
                    <span>
                      {isExpanded
                        ? 'Hide Solution'
                        : item.solutionUnlocked
                          ? 'Show Solution'
                          : 'View Options'}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => onToggleBookmark(item.questionId, scopeKeyRef.current)}
                    aria-pressed={item.isBookmarked}
                    className={`min-h-[38px] px-3.5 py-1.5 rounded-xl border text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap ${
                      item.isBookmarked
                        ? 'bg-[#F1EEF6] border-[#D7CFE6] text-[#4A3966]'
                        : 'bg-white border-[#E6E2DA] text-[#5E5952] hover:text-[#23211E]'
                    }`}
                  >
                    {item.isBookmarked ? (
                      <BookmarkCheck className="w-3.5 h-3.5" aria-hidden="true" />
                    ) : (
                      <Bookmark className="w-3.5 h-3.5" aria-hidden="true" />
                    )}
                    <span>{item.isBookmarked ? 'Remove Bookmark' : 'Bookmark'}</span>
                  </button>

                  {item.isWrong && (
                    <button
                      type="button"
                      onClick={() => onToggleMastered(item.questionId, scopeKeyRef.current)}
                      className="min-h-[38px] px-3.5 py-1.5 rounded-xl bg-white border border-[#E6E2DA] text-xs font-medium text-[#23211E] hover:bg-[#F3F1EC] cursor-pointer whitespace-nowrap"
                    >
                      {item.isMastered ? 'Move Back to Mistakes' : 'Mark Mastered'}
                    </button>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => onOpenDay(item.subject, item.day)}
                  className="min-h-[38px] px-3.5 py-1.5 rounded-xl bg-white border border-[#E6E2DA] text-xs font-medium text-[#23211E] hover:bg-[#F3F1EC] cursor-pointer whitespace-nowrap"
                >
                  Open Day {String(item.day).padStart(2, '0')}
                </button>
              </div>

              {/* Expandable Options & Verified Solution Panel */}
              {isExpanded && (
                <div className="pt-3 space-y-4">
                  <div className="grid grid-cols-1 gap-2">
                    {OPTION_KEYS.map((key) => {
                      const isRight = item.solutionUnlocked && key === item.correctOption;
                      const isLastWrong =
                        item.solutionUnlocked &&
                        item.isWrong &&
                        key === item.lastSelectedOption &&
                        key !== item.correctOption;

                      let rowClass = 'bg-[#FAF9F6] border-[#E6E2DA] text-[#23211E]';
                      let tag = '';
                      if (isRight) {
                        rowClass = 'bg-[#EBF2EC] border-[#254D34]/40 text-[#1D3E2A]';
                        tag = 'Correct answer';
                      } else if (isLastWrong) {
                        rowClass = 'bg-[#F9EFE8] border-[#864427]/40 text-[#864427]';
                        tag = 'Your previous pick';
                      }

                      return (
                        <div
                          key={key}
                          className={`rounded-xl border px-4 py-2.5 text-sm flex items-start justify-between gap-3 ${rowClass}`}
                        >
                          <div className="flex items-start gap-2.5">
                            <span className="font-mono font-semibold shrink-0">{key}.</span>
                            <span className="leading-relaxed">{item.options[key]}</span>
                          </div>
                          {tag && (
                            <span className="text-xs font-medium shrink-0 whitespace-nowrap">
                              {tag}
                            </span>
                          )}
                        </div>
                      );
                    })}
                  </div>

                  {item.solutionUnlocked && item.explanation ? (
                    <div className="rounded-xl bg-[#FAF9F6] border border-[#E6E2DA] p-4 space-y-2.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <p className="text-xs font-semibold text-[#23211E]">Explanation</p>
                        {!isCds && item.ncertRef && <NcertRefBadge ncertRef={item.ncertRef} />}
                      </div>
                      <p className="text-sm text-[#3F3B36] leading-relaxed">{item.explanation}</p>
                    </div>
                  ) : (
                    <div className="rounded-xl bg-[#EAF2F7] border border-[#C9DCE8] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-[#264962]">
                      <div className="flex items-start gap-2">
                        <Lock className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                        <span>Locked until Day {String(item.day).padStart(2, '0')} is submitted.</span>
                      </div>
                      <button
                        type="button"
                        onClick={() => onOpenDay(item.subject, item.day)}
                        className="min-h-[36px] px-3.5 py-1.5 rounded-lg bg-white border border-[#C9DCE8] font-medium text-[#264962] hover:bg-[#F8FBFD] cursor-pointer whitespace-nowrap self-start sm:self-center"
                      >
                        Continue Day {String(item.day).padStart(2, '0')}
                      </button>
                    </div>
                  )}
                </div>
              )}
            </article>
          );
        };

        if (!effectiveGroupByChapter) {
          return <div className="space-y-4">{filteredItems.map(renderQuestionCard)}</div>;
        }

        return (
          <div className="space-y-7">
            {chapterGroups.map((group) => {
              const groupActiveMistakes = group.items.filter((i) => i.isActiveMistake);
              const metaParts: string[] = [];
              if (group.activeMistakeCount > 0) {
                metaParts.push(
                  `${group.activeMistakeCount} active ${
                    group.activeMistakeCount === 1 ? 'mistake' : 'mistakes'
                  }`
                );
              }
              if (group.bookmarkedCount > 0) {
                metaParts.push(`${group.bookmarkedCount} bookmarked`);
              }
              if (group.masteredCount > 0) {
                metaParts.push(`${group.masteredCount} mastered`);
              }

              return (
                <section
                  key={group.key}
                  aria-label={`NCERT ${group.label}`}
                  className="space-y-3"
                >
                  <div className="rounded-2xl bg-[#FAF9F6] border border-[#E6E2DA] px-4 py-3.5 sm:px-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="space-y-1.5 min-w-0">
                      <NcertRefBadge ncertRef={group.ncertRef} />
                      <p className="text-xs text-[#5E5952] font-mono tabular-nums">
                        {group.items.length}{' '}
                        {group.items.length === 1 ? 'question' : 'questions'}
                        {metaParts.length > 0 ? ` · ${metaParts.join(' · ')}` : ''}
                      </p>
                    </div>

                    {groupActiveMistakes.length > 0 && (
                      <button
                        type="button"
                        onClick={() => startMistakesDrill(groupActiveMistakes)}
                        className="min-h-[38px] px-3.5 py-1.5 rounded-xl bg-white border border-[#C8DACB] text-xs font-medium text-[#254D34] hover:bg-[#EBF2EC] inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap self-start sm:self-center shrink-0"
                      >
                        <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Drill Chapter ({groupActiveMistakes.length})</span>
                      </button>
                    )}
                  </div>

                  <div className="space-y-4">{group.items.map(renderQuestionCard)}</div>
                </section>
              );
            })}
          </div>
        );
      })()}
    </div>
  );
};
