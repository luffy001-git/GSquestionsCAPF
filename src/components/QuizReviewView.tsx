import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  BookOpen,
  Bookmark,
  BookmarkCheck,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  MinusCircle,
  RotateCcw,
  XCircle,
} from 'lucide-react';
import type { GradedQuizResult, OptionKey, StoredQuizAttempt } from '../types/quiz';
import { getSubjectMeta } from '../data/subjects';
import { NcertRefBadge } from './NcertRefBadge';
import { CutoffBadge, DifficultyBadge, SubjectBadge } from './QuestionBadges';
import {
  PassagePane,
  QuestionStemRenderer,
  formatCdsFormatLabel,
  formatQuestionMetadataLine,
} from './QuestionStemRenderer';
import { QuestionTelemetryStrip, TelemetryInsightsPanel } from './TelemetryInsightsPanel';

interface QuizReviewViewProps {
  result: GradedQuizResult;
  dayTitle: string;
  attemptMeta?: {
    attemptNumber: number;
    submittedAt: string;
  };
  allDayAttempts: StoredQuizAttempt[];
  activeAttemptId?: string;
  onSelectAttempt: (attempt: StoredQuizAttempt) => void;
  onRetake: () => void;
  onBackToCalendar: () => void;
  onOpenProgress: () => void;
  bookmarkedIds?: string[];
  onToggleBookmark?: (questionId: string) => void;
  backLabel?: string;
  retakeLabel?: string;
  scoreLabel?: string;
}

type ReviewFilter = 'all' | 'incorrect' | 'correct' | 'unanswered';

const OPTION_KEYS: OptionKey[] = ['A', 'B', 'C', 'D'];

export const QuizReviewView: React.FC<QuizReviewViewProps> = ({
  result,
  dayTitle,
  attemptMeta,
  allDayAttempts,
  activeAttemptId,
  onSelectAttempt,
  onRetake,
  onBackToCalendar,
  onOpenProgress,
  bookmarkedIds = [],
  onToggleBookmark,
  backLabel,
  retakeLabel,
  scoreLabel,
}) => {
  const [filter, setFilter] = useState<ReviewFilter>('all');
  const [openPassages, setOpenPassages] = useState<Record<string, boolean>>({});

  const isCustomExamMock = Boolean(result.day === 0 && result.sessionLabel);
  const isCdsEnglish =
    !isCustomExamMock && (result.examId === 'cds' || result.practiceSubject === 'cds-english');
  const projectedPaperScore = isCdsEnglish
    ? (result.projectedPaperScore ?? Math.round(result.score * 6 * 100) / 100)
    : null;
  const displayPositiveMarks =
    result.markingScheme?.correctMarks ?? (isCdsEnglish ? 0.833 : 2);
  const displayNegativePenalty =
    result.markingScheme?.negativePenalty ?? (isCdsEnglish ? 0.277 : 0.67);
  const fmtMark = (val: number) =>
    Math.abs(val - 0.833) < 0.005 || Math.abs(val - 0.277) < 0.005 || Math.abs(val - 0.278) < 0.005
      ? val.toFixed(3)
      : val.toFixed(2);

  const filteredReviews = useMemo(() => {
    return result.reviews.filter((item) => {
      if (filter === 'incorrect') return !item.isCorrect && !item.isUnanswered;
      if (filter === 'correct') return item.isCorrect;
      if (filter === 'unanswered') return item.isUnanswered;
      return true;
    });
  }, [filter, result.reviews]);

  return (
    <div className="space-y-8 pb-16">
      {/* Top Action Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
        <button
          type="button"
          onClick={onBackToCalendar}
          className="min-h-[42px] px-3.5 py-2 rounded-xl bg-white border border-[#E6E2DA] text-sm font-medium text-[#23211E] hover:bg-[#F3F1EC] inline-flex items-center gap-2 cursor-pointer whitespace-nowrap"
        >
          <ArrowLeft className="w-4 h-4" aria-hidden="true" />
          <span>{backLabel ?? '50-Day Calendar'}</span>
        </button>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={onOpenProgress}
            className="min-h-[42px] px-4 py-2 rounded-xl bg-white border border-[#E6E2DA] text-sm font-medium text-[#23211E] hover:bg-[#F3F1EC] cursor-pointer whitespace-nowrap"
          >
            View Study Tracker
          </button>
          <button
            type="button"
            onClick={onRetake}
            className="min-h-[42px] px-4 py-2 rounded-xl bg-[#254D34] text-white text-sm font-medium hover:bg-[#1C3C28] inline-flex items-center gap-2 cursor-pointer whitespace-nowrap"
          >
            <RotateCcw className="w-4 h-4" aria-hidden="true" />
            <span>
              {retakeLabel ??
                (result.day === 0
                  ? `Retake ${result.practiceSubject ? getSubjectMeta(result.practiceSubject).shortName : 'Practice'}`
                  : `Retake ${result.practiceSubject ? `${getSubjectMeta(result.practiceSubject).shortName} ` : ''}Day ${result.day}`)}
            </span>
          </button>
        </div>
      </div>

      {/* Server-Graded Summary Card */}
      <section className="rounded-2xl bg-white border border-[#E6E2DA] p-6 sm:p-8 space-y-6">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-6 border-b border-[#E6E2DA]">
          <div className="space-y-1.5">
            <p className="text-xs text-[#5E5952] font-mono tabular-nums">
              {result.day === 0
                ? result.sessionLabel ??
                  (result.practiceSubject
                    ? getSubjectMeta(result.practiceSubject).shortName
                    : 'Subject Practice')
                : `${result.practiceSubject ? `${getSubjectMeta(result.practiceSubject).shortName} · ` : ''}Day ${String(result.day).padStart(2, '0')}`}{' '}
              · {attemptMeta ? `Attempt #${attemptMeta.attemptNumber}` : 'Server-Verified Result'} ·{' '}
              {(() => {
                const d = new Date(attemptMeta?.submittedAt ?? result.gradedAt);
                return Number.isFinite(d.getTime()) ? d.toLocaleString() : 'Date unavailable';
              })()}
            </p>
            <h1 className="font-display text-2xl sm:text-3xl font-semibold text-[#23211E]">
              {dayTitle}
            </h1>
            {typeof result.finalCutoff === 'number' && (() => {
              const cleared = result.score >= result.finalCutoff;
              return (
                <div
                  className={`mt-3 inline-flex flex-wrap items-center gap-3 rounded-xl border px-4 py-2.5 ${
                    cleared
                      ? 'bg-[#ECFDF5] border-[#10B981]/60 text-[#065F46] shadow-[0_2px_10px_rgba(16,185,129,0.12)]'
                      : 'bg-[#FFFBEB] border-[#F59E0B]/70 text-[#78350F] shadow-[0_2px_10px_rgba(217,119,6,0.12)]'
                  }`}
                >
                  <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider">
                    <span
                      className={`h-2 w-2 rounded-full ${
                        cleared ? 'bg-[#10B981]' : 'bg-[#D97706]'
                      }`}
                      aria-hidden="true"
                    />
                    <span>Dynamic Cutoff</span>
                  </span>
                  <span className="font-mono text-lg sm:text-xl font-bold tabular-nums leading-none">
                    {result.finalCutoff.toFixed(2)}
                    <span className="text-xs font-medium opacity-75"> / {result.maxScore}</span>
                  </span>
                  {typeof result.cutoffPercent === 'number' && (
                    <span
                      className={`rounded-md px-2 py-0.5 font-mono text-xs font-bold tabular-nums ${
                        cleared
                          ? 'bg-[#10B981]/18 text-[#065F46]'
                          : 'bg-[#F59E0B]/20 text-[#92400E]'
                      }`}
                    >
                      {result.cutoffPercent}%
                    </span>
                  )}
                  <span
                    className={`rounded-md px-2.5 py-0.5 text-xs font-bold ${
                      cleared
                        ? 'bg-[#065F46] text-white'
                        : 'bg-[#92400E] text-white'
                    }`}
                  >
                    {cleared ? 'Above Cutoff' : 'Below Cutoff'}
                  </span>
                </div>
              );
            })()}
          </div>

          <div className="flex flex-wrap md:justify-end gap-5 sm:gap-6">
            <div className="md:text-right">
              <p className="text-xs text-[#5E5952]">
                {scoreLabel ?? (isCdsEnglish ? '20-Q Session Score' : 'UPSC CAPF Paper-I Score')}
              </p>
              <p
                className={`font-mono text-3xl sm:text-4xl font-semibold tabular-nums mt-0.5 ${
                  result.score < 0 ? 'text-[#864427]' : 'text-[#254D34]'
                }`}
              >
                {result.score.toFixed(2)}
                <span className="text-lg font-normal text-[#878178]"> / {result.maxScore}</span>
              </p>
            </div>

            {projectedPaperScore !== null && (
              <div className="md:text-right pl-5 border-l border-[#E6E2DA]">
                <p className="text-xs text-[#264962] font-medium">Projected Paper Score</p>
                <p
                  className={`font-mono text-3xl sm:text-4xl font-semibold tabular-nums mt-0.5 ${
                    projectedPaperScore < 0 ? 'text-[#864427]' : 'text-[#264962]'
                  }`}
                >
                  {projectedPaperScore.toFixed(1)}
                  <span className="text-lg font-normal text-[#878178]"> / 100</span>
                </p>
              </div>
            )}
          </div>
        </div>

        {/* Metrics Strip */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
          <div className="rounded-xl bg-[#EBF2EC] p-4">
            <p className="text-xs text-[#254D34]">
              Correct (+{fmtMark(displayPositiveMarks)})
            </p>
            <p className="font-mono text-2xl font-semibold text-[#254D34] tabular-nums mt-1">
              {result.correctCount}
            </p>
          </div>
          <div className="rounded-xl bg-[#F9EFE8] p-4">
            <p className="text-xs text-[#864427]">
              Incorrect (−{fmtMark(displayNegativePenalty)})
            </p>
            <p className="font-mono text-2xl font-semibold text-[#864427] tabular-nums mt-1">
              {result.incorrectCount}
            </p>
          </div>
          <div className="rounded-xl bg-[#F3F1EC] p-4">
            <p className="text-xs text-[#5E5952]">Unanswered (0.00)</p>
            <p className="font-mono text-2xl font-semibold text-[#23211E] tabular-nums mt-1">
              {result.unansweredCount}
            </p>
          </div>
          <div className="rounded-xl bg-[#EAF2F7] p-4">
            <p className="text-xs text-[#264962]">Accuracy (Attempted)</p>
            <p className="font-mono text-2xl font-semibold text-[#264962] tabular-nums mt-1">
              {result.accuracyPct}%
            </p>
          </div>
        </div>

        {/* Historical Attempts Switcher (when multiple attempts exist for this day) */}
        {allDayAttempts.length > 1 && (
          <div className="pt-4 border-t border-[#E6E2DA] space-y-2.5">
            <p className="text-xs font-medium text-[#5E5952]">
              Previous Attempts ·{' '}
              {result.practiceSubject ? `${getSubjectMeta(result.practiceSubject).shortName} ` : ''}
              Day {result.day}
            </p>
            <div className="flex flex-wrap gap-2">
              {allDayAttempts.map((att) => (
                <button
                  key={att.id}
                  type="button"
                  onClick={() => onSelectAttempt(att)}
                  className={`min-h-[38px] px-3.5 py-1.5 rounded-xl text-xs font-mono tabular-nums border cursor-pointer whitespace-nowrap ${
                    activeAttemptId === att.id
                      ? 'bg-[#23211E] text-white border-[#23211E]'
                      : 'bg-[#FAF9F6] text-[#23211E] border-[#E6E2DA] hover:bg-[#F3F1EC]'
                  }`}
                >
                  Attempt #{att.attemptNumber} · {att.score.toFixed(isCdsEnglish ? 2 : 1)}/
                  {att.maxScore} · {att.accuracyPct}%
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Session Breakdown: Topic Breakdown for CDS English, Subject-Wise Breakdown for CAPF Paper I */}
        <div className="pt-4 border-t border-[#E6E2DA]">
          <p className="text-xs font-medium text-[#5E5952] mb-3">
            {isCdsEnglish
              ? 'Session Format & Topic Accuracy Breakdown'
              : 'Session Subject-Wise Accuracy & Score Breakdown'}
          </p>

          {isCdsEnglish ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {result.topicBreakdown.map((tb) => {
                const netScore =
                  Math.round((tb.correct * (100 / 120) - tb.incorrect * (100 / 360)) * 100) / 100;
                return (
                  <div
                    key={tb.topic}
                    className="rounded-xl bg-[#FAF9F6] border border-[#E6E2DA] px-3.5 py-2.5 flex flex-col gap-1.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-[#23211E] truncate">
                        {tb.topic}
                      </span>
                      <span
                        className={`font-mono text-xs font-semibold tabular-nums shrink-0 ${
                          netScore < 0 ? 'text-[#864427]' : 'text-[#254D34]'
                        }`}
                      >
                        {netScore >= 0 ? `+${netScore.toFixed(2)}` : netScore.toFixed(2)} pts
                      </span>
                    </div>
                    <div className="flex items-center justify-between text-[11px] font-mono text-[#5E5952] tabular-nums">
                      <span>
                        {tb.correct}/{tb.attempted} correct
                        {tb.incorrect > 0 ? ` · ${tb.incorrect} wrong` : ''}
                      </span>
                      <span className="font-semibold text-[#23211E]">{tb.accuracyPct}% acc</span>
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {result.subjectBreakdown.map((sb) => {
                const netScore =
                  typeof sb.netScore === 'number'
                    ? sb.netScore
                    : Math.round((sb.correct * 2 - sb.incorrect * (2 / 3)) * 100) / 100;
                return (
                  <div
                    key={sb.subject}
                    className="rounded-xl bg-[#FAF9F6] border border-[#E6E2DA] px-3.5 py-2.5 flex flex-col gap-1.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <SubjectBadge subject={sb.subject} compact />
                      <span
                        className={`font-mono text-xs font-semibold tabular-nums ${
                          netScore < 0 ? 'text-[#864427]' : 'text-[#254D34]'
                        }`}
                      >
                        {netScore >= 0 ? `+${netScore.toFixed(2)}` : netScore.toFixed(2)} pts
                      </span>
                    </div>
                    <div className="flex items-center justify-between text-[11px] font-mono text-[#5E5952] tabular-nums">
                      <span>
                        {sb.correct}/{sb.total} correct
                        {sb.incorrect > 0 ? ` · ${sb.incorrect} wrong` : ''}
                      </span>
                      <span className="font-semibold text-[#23211E]">{sb.accuracyPct}% acc</span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </section>

      {/* Confidence Meter & Time Taken by Section */}
      <TelemetryInsightsPanel
        telemetry={result.telemetry}
        reviews={result.reviews}
        sectionLabel={
          result.day === 0
            ? `${result.practiceSubject ? getSubjectMeta(result.practiceSubject).shortName : 'Practice'}`
            : `${result.practiceSubject ? `${getSubjectMeta(result.practiceSubject).shortName} · ` : ''}Day ${String(result.day).padStart(2, '0')}`
        }
      />

      {/* Filter Controls for Detailed Explanations */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <h2 className="font-display text-2xl font-semibold text-[#23211E]">
          Detailed Solutions &amp; Citations
        </h2>

        <div
          className="inline-flex flex-wrap items-center gap-1 p-1 rounded-xl bg-[#F3F1EC] border border-[#E6E2DA]"
          role="tablist"
          aria-label="Filter question review"
        >
          {(
            [
              { id: 'all', label: `All (${result.totalQuestions})` },
              { id: 'incorrect', label: `Revisit Incorrect (${result.incorrectCount})` },
              { id: 'unanswered', label: `Unanswered (${result.unansweredCount})` },
              { id: 'correct', label: `Correct (${result.correctCount})` },
            ] as Array<{ id: ReviewFilter; label: string }>
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={filter === tab.id}
              onClick={() => setFilter(tab.id)}
              className={`min-h-[38px] px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap cursor-pointer ${
                filter === tab.id
                  ? 'bg-white text-[#23211E] shadow-xs'
                  : 'text-[#5E5952] hover:text-[#23211E]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Question Review List */}
      {filteredReviews.length === 0 ? (
        <div className="rounded-2xl bg-white border border-[#E6E2DA] p-8 text-center">
          <p className="text-sm text-[#5E5952]">
            No questions fall under this filter for this attempt.
          </p>
        </div>
      ) : (
        <div className="space-y-5">
          {filteredReviews.map((item) => {
            const statusLabel = item.isCorrect
              ? `Correct (+${item.marksAwarded.toFixed(2)})`
              : item.isUnanswered
                ? 'Unanswered (0.00)'
                : `Incorrect (${item.marksAwarded.toFixed(2)})`;

            const statusColor = item.isCorrect
              ? 'text-[#254D34]'
              : item.isUnanswered
                ? 'text-[#5E5952]'
                : 'text-[#864427]';

            const fmtLabel = formatCdsFormatLabel(item.questionFormat);
            const metaLabel = formatQuestionMetadataLine(fmtLabel, item.subtopic, item.topic);
            const passageExpanded = Boolean(openPassages[item.questionId]);

            return (
              <article
                key={item.questionId}
                className="rounded-2xl bg-white border border-[#E6E2DA] p-5 sm:p-7 space-y-5"
              >
                {/* Unboxed metadata header */}
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div className="flex flex-wrap items-center gap-1.5 text-[#5E5952]">
                    <span className="font-mono font-semibold text-[#23211E] tabular-nums mr-0.5">
                      Q{item.order}
                    </span>
                    <SubjectBadge subject={item.subject} compact />
                    <DifficultyBadge
                      difficulty={item.difficulty}
                      difficultyTier={item.difficultyTier}
                    />
                    <CutoffBadge
                      questionCutoff={item.questionCutoff}
                      difficultyLevel={item.difficultyLevel}
                      cumulativeCutoff={item.cumulativeCutoff}
                      totalCutoff={result.finalCutoff}
                      cutoffPercent={result.cutoffPercent}
                    />
                    {(() => {
                      const hasSpecificSource =
                        Boolean(item.examCycle) ||
                        item.sourceClassification === 'Exact PYQ' ||
                        item.sourceClassification === 'PYQ-based variation' ||
                        Boolean(item.pyqYear ?? item.sourceYear);
                      const sourceText = item.examCycle
                        ? item.examCycle
                        : hasSpecificSource
                          ? `${item.sourceClassification}${
                              item.pyqYear ?? item.sourceYear
                                ? ` (${item.pyqYear ?? item.sourceYear})`
                                : ''
                            }`
                          : '';
                      if (!metaLabel && !sourceText) return null;
                      return (
                        <span>
                          {metaLabel}
                          {metaLabel && sourceText ? ' · ' : ''}
                          {sourceText}
                        </span>
                      );
                    })()}
                  </div>

                  <div className="flex flex-wrap items-center gap-3">
                    <div
                      className={`inline-flex items-center gap-1.5 font-mono font-medium tabular-nums ${statusColor}`}
                    >
                      {item.isCorrect ? (
                        <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
                      ) : item.isUnanswered ? (
                        <MinusCircle className="w-4 h-4" aria-hidden="true" />
                      ) : (
                        <XCircle className="w-4 h-4" aria-hidden="true" />
                      )}
                      <span>{statusLabel}</span>
                    </div>

                    {onToggleBookmark && (
                      <button
                        type="button"
                        onClick={() => onToggleBookmark(item.questionId)}
                        aria-pressed={bookmarkedIds.includes(item.questionId)}
                        aria-label={
                          bookmarkedIds.includes(item.questionId)
                            ? `Remove bookmark for Question ${item.order}`
                            : `Bookmark Question ${item.order}`
                        }
                        className={`min-h-[36px] px-3 py-1 rounded-xl border text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap ${
                          bookmarkedIds.includes(item.questionId)
                            ? 'bg-[#F1EEF6] border-[#D7CFE6] text-[#4A3966]'
                            : 'bg-[#FAF9F6] border-[#E6E2DA] text-[#5E5952] hover:text-[#23211E]'
                        }`}
                      >
                        {bookmarkedIds.includes(item.questionId) ? (
                          <BookmarkCheck className="w-3.5 h-3.5" aria-hidden="true" />
                        ) : (
                          <Bookmark className="w-3.5 h-3.5" aria-hidden="true" />
                        )}
                        <span>
                          {bookmarkedIds.includes(item.questionId) ? 'Bookmarked' : 'Bookmark'}
                        </span>
                      </button>
                    )}
                  </div>
                </div>

                {/* Per-Question Confidence Meter, Time Taken & Diagnosis */}
                <QuestionTelemetryStrip
                  telemetry={item.telemetry}
                  expectedTimeSec={item.expectedTimeSec}
                />

                {/* Collapsible Reading Passage Reference for Cloze & RC */}
                {item.passageText && (
                  <div className="rounded-xl bg-[#FAF9F6] border border-[#E6E2DA] overflow-hidden">
                    <button
                      type="button"
                      onClick={() =>
                        setOpenPassages((prev) => ({
                          ...prev,
                          [item.questionId]: !prev[item.questionId],
                        }))
                      }
                      aria-expanded={passageExpanded}
                      className="w-full px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs font-medium text-[#264962] hover:bg-[#F3F1EC] cursor-pointer"
                    >
                      <span className="inline-flex items-center gap-1.5 truncate">
                        <BookOpen className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                        <span className="truncate">
                          {item.passageTitle || 'Reference Passage'}
                        </span>
                      </span>
                      <span className="inline-flex items-center gap-1 shrink-0">
                        <span>{passageExpanded ? 'Hide Passage' : 'Show Passage'}</span>
                        {passageExpanded ? (
                          <ChevronUp className="w-3.5 h-3.5" aria-hidden="true" />
                        ) : (
                          <ChevronDown className="w-3.5 h-3.5" aria-hidden="true" />
                        )}
                      </span>
                    </button>
                    {passageExpanded && (
                      <div className="p-4 border-t border-[#E6E2DA] bg-white">
                        <PassagePane
                          passageText={item.passageText}
                          activeBlank={item.highlightText}
                          compact
                        />
                      </div>
                    )}
                  </div>
                )}

                {/* Specialized Stem Renderer */}
                <QuestionStemRenderer
                  stem={item.stem}
                  questionFormat={item.questionFormat}
                  parts={item.parts}
                  s1={item.s1}
                  s6={item.s6}
                  compact
                />

                {/* Options review */}
                <div className="grid grid-cols-1 gap-2.5">
                  {OPTION_KEYS.map((key) => {
                    const isRightAnswer = key === item.correctOption;
                    const isUserPick = key === item.selectedOption;

                    let rowClass = 'bg-[#FAF9F6] border-[#E6E2DA] text-[#23211E]';
                    let tagText = '';

                    if (isRightAnswer && isUserPick) {
                      rowClass = 'bg-[#EBF2EC] border-[#254D34]/40 text-[#1D3E2A]';
                      tagText = 'Your answer · Correct';
                    } else if (isRightAnswer) {
                      rowClass = 'bg-[#EBF2EC] border-[#254D34]/40 text-[#1D3E2A]';
                      tagText = 'Correct answer';
                    } else if (isUserPick) {
                      rowClass = 'bg-[#F9EFE8] border-[#864427]/40 text-[#864427]';
                      tagText = 'Your answer';
                    }

                    return (
                      <div
                        key={key}
                        className={`rounded-xl border px-4 py-3 text-sm flex items-start justify-between gap-3 ${rowClass}`}
                      >
                        <div className="flex items-start gap-3">
                          <span className="font-mono font-semibold shrink-0">{key}.</span>
                          <span className="leading-relaxed">{item.options[key]}</span>
                        </div>
                        {tagText && (
                          <span className="text-xs font-medium shrink-0 whitespace-nowrap">
                            {tagText}
                          </span>
                        )}
                      </div>
                    );
                  })}
                </div>

                {/* Educational Explanation & Reference */}
                <div className="rounded-xl bg-[#FAF9F6] border border-[#E6E2DA] p-4 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-xs font-semibold text-[#23211E]">Explanation</p>
                    {!isCdsEnglish && item.ncertRef && <NcertRefBadge ncertRef={item.ncertRef} />}
                  </div>
                  <p className="text-sm text-[#3F3B36] leading-relaxed">{item.explanation}</p>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
};

