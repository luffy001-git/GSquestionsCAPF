import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  BookOpen,
  CheckCircle2,
  ChevronRight,
  Clock,
  Lock,
  ShieldCheck,
  Sparkles,
  X,
} from 'lucide-react';
import type {
  BankSummaryResponse,
  DayCurriculumBlueprint,
  UserProgressMetrics,
} from '../types/quiz';

interface CalendarViewProps {
  blueprints: DayCurriculumBlueprint[];
  loading?: boolean;
  bankSummary: BankSummaryResponse | null;
  progress: UserProgressMetrics;
  onOpenDay: (day: number) => void;
  onOpenAuditLog: () => void;
}

type DayFilter = 'all' | 'ready' | 'in_progress' | 'completed' | 'pending';

const POLICY_BANNER_DISMISSED_KEY = 'knowmetry_policy_banner_dismissed_v1';

function readPolicyBannerDismissed(): boolean {
  try {
    return window.localStorage.getItem(POLICY_BANNER_DISMISSED_KEY) === '1';
  } catch {
    return false;
  }
}

function writePolicyBannerDismissed(): void {
  try {
    window.localStorage.setItem(POLICY_BANNER_DISMISSED_KEY, '1');
  } catch {
    // Ignore storage quota or private-mode errors
  }
}

export const CalendarView: React.FC<CalendarViewProps> = ({
  blueprints,
  loading = false,
  bankSummary,
  progress,
  onOpenDay,
  onOpenAuditLog,
}) => {
  const [filter, setFilter] = useState<DayFilter>('all');
  const [selectedPendingDay, setSelectedPendingDay] = useState<DayCurriculumBlueprint | null>(null);
  const [policyDismissed, setPolicyDismissed] = useState<boolean>(() =>
    typeof window !== 'undefined' ? readPolicyBannerDismissed() : false
  );
  const [showPolicyModal, setShowPolicyModal] = useState(false);

  useEffect(() => {
    if (!showPolicyModal) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setShowPolicyModal(false);
      }
    };
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [showPolicyModal]);

  const handleDismissPolicy = () => {
    setPolicyDismissed(true);
    writePolicyBannerDismissed();
  };

  const recommendedDay = useMemo(() => {
    // Prefer an in-progress ready day, then first uncompleted ready day, else Day 1
    const inProg = blueprints.find(
      (b) => b.status === 'Ready' && progress.daySummaries[b.day]?.status === 'In progress'
    );
    if (inProg) return inProg.day;
    const nextUnstarted = blueprints.find(
      (b) => b.status === 'Ready' && progress.daySummaries[b.day]?.status === 'Not started'
    );
    if (nextUnstarted) return nextUnstarted.day;
    return 1;
  }, [blueprints, progress.daySummaries]);

  const recommendedStatus = progress.daySummaries[recommendedDay]?.status ?? 'Not started';

  const filteredBlueprints = useMemo(() => {
    return blueprints.filter((bp) => {
      const summary = progress.daySummaries[bp.day];
      if (filter === 'ready') return bp.status === 'Ready';
      if (filter === 'pending') return bp.status === 'Pending Audit';
      if (filter === 'in_progress') return summary?.status === 'In progress';
      if (filter === 'completed') return summary?.status === 'Completed';
      return true;
    });
  }, [blueprints, filter, progress.daySummaries]);

  const readyCount = bankSummary?.readyDaysCount ?? 10;
  const verifiedQuestions = bankSummary?.verifiedQuestionsCount ?? 200;
  const totalSlots = bankSummary?.totalTargetSlots ?? 1000;

  return (
    <div className="space-y-5 sm:space-y-8 pb-12">
      {/* Editorial Hero Section */}
      <section className="pt-0 sm:pt-3">
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-3.5 sm:gap-6 pb-4 sm:pb-7 border-b border-[#E6E2DA]">
          <div className="max-w-2xl space-y-1.5 sm:space-y-3">
            <p className="text-[11px] sm:text-sm text-[#5E5952] tracking-normal">
              UPSC CAPF (AC) Paper I <span aria-hidden="true">·</span> General Science Only{' '}
              <span aria-hidden="true">·</span> 50 Days × 20 Questions
            </p>
            <h1 className="font-display text-2xl sm:text-4xl lg:text-[42px] font-semibold tracking-tight text-[#23211E] leading-[1.15]">
              Fifty-Day General Science PYQ Challenge
            </h1>
            <p className="text-xs sm:text-base text-[#5E5952] leading-relaxed max-w-xl line-clamp-2 sm:line-clamp-none">
              One subject, twenty difficulty-graded questions every day, audited against UPSC CAPF
              papers and NCERT science textbooks. Server-scored using the official Paper-I marking
              rule (+2.00 correct, −0.67 incorrect, 0 unattempted).
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 sm:gap-3 shrink-0">
            <button
              type="button"
              onClick={() => onOpenDay(recommendedDay)}
              className="min-h-[42px] sm:min-h-[46px] px-4 sm:px-6 py-2 sm:py-2.5 rounded-xl bg-[#254D34] text-white text-xs sm:text-sm font-medium hover:bg-[#1C3C28] active:scale-[0.99] inline-flex items-center gap-2 cursor-pointer whitespace-nowrap"
            >
              <span>
                {recommendedStatus === 'In progress'
                  ? `Resume Day ${recommendedDay}`
                  : recommendedStatus === 'Completed'
                    ? `Revisit Day ${recommendedDay}`
                    : `Start Day ${recommendedDay}`}
              </span>
              <ArrowRight className="w-4 h-4" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={onOpenAuditLog}
              className="min-h-[42px] sm:min-h-[46px] px-3.5 sm:px-4 py-2 sm:py-2.5 rounded-xl bg-white border border-[#E6E2DA] text-[#23211E] text-xs sm:text-sm font-medium hover:bg-[#F3F1EC] inline-flex items-center gap-2 cursor-pointer whitespace-nowrap"
            >
              <BookOpen className="w-4 h-4 text-[#5E5952]" aria-hidden="true" />
              <span>Bank Audit Log</span>
            </button>
          </div>
        </div>

        {/* Quiet 4-column typographic summary strip (compact on mobile so Day cards stay above the fold) */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-y-2.5 sm:gap-y-5 gap-x-4 sm:gap-x-6 py-3.5 sm:py-6 border-b border-[#E6E2DA]">
          <div>
            <p className="text-[11px] sm:text-xs text-[#5E5952]">Verified Question Bank</p>
            <p className="mt-0.5 sm:mt-1 font-mono text-lg sm:text-2xl font-semibold text-[#23211E] tabular-nums">
              {verifiedQuestions}
              <span className="text-xs sm:text-sm font-normal text-[#878178]"> / {totalSlots}</span>
            </p>
            <p className="mt-0.5 text-xs text-[#5E5952] hidden sm:block">
              {readyCount} of 50 days audited &amp; active
            </p>
          </div>

          <div>
            <p className="text-[11px] sm:text-xs text-[#5E5952]">Days Completed</p>
            <p className="mt-0.5 sm:mt-1 font-mono text-lg sm:text-2xl font-semibold text-[#254D34] tabular-nums">
              {progress.completedDaysCount}
              <span className="text-xs sm:text-sm font-normal text-[#878178]"> / 50</span>
            </p>
            <p className="mt-0.5 text-xs text-[#5E5952] hidden sm:block">
              {progress.totalAttempts}{' '}
              {progress.totalAttempts === 1 ? 'recorded attempt' : 'recorded attempts'}
            </p>
          </div>

          <div>
            <p className="text-[11px] sm:text-xs text-[#5E5952]">Overall Accuracy</p>
            <p className="mt-0.5 sm:mt-1 font-mono text-lg sm:text-2xl font-semibold text-[#264962] tabular-nums">
              {progress.totalQuestionsAttempted > 0 ? `${progress.overallAccuracyPct}%` : '—'}
            </p>
            <p className="mt-0.5 text-xs text-[#5E5952] hidden sm:block">
              {progress.totalQuestionsAttempted > 0
                ? `${progress.totalCorrect} correct of ${progress.totalQuestionsAttempted} attempted`
                : 'Complete a session to track'}
            </p>
          </div>

          <div>
            <p className="text-[11px] sm:text-xs text-[#5E5952]">Study Streak</p>
            <p className="mt-0.5 sm:mt-1 font-mono text-lg sm:text-2xl font-semibold text-[#4A3966] tabular-nums">
              {progress.currentStreakDays}
              <span className="text-xs sm:text-sm font-normal text-[#878178]">
                {' '}
                {progress.currentStreakDays === 1 ? 'day' : 'days'}
              </span>
            </p>
            <p className="mt-0.5 text-xs text-[#5E5952] hidden sm:block">
              {progress.totalStudyDays} total active study{' '}
              {progress.totalStudyDays === 1 ? 'day' : 'days'}
            </p>
          </div>
        </div>
      </section>

      {/* Compact 1-Line Dismissible Fact-Checking Policy Bar (taps open full policy modal) */}
      {!policyDismissed && (
        <div
          className="rounded-xl bg-[#EAF2F7] border border-[#C9DCE8] pl-3 pr-1.5 py-1 flex items-center justify-between gap-2"
          role="region"
          aria-label="Fact-checking policy notice"
        >
          <button
            type="button"
            onClick={() => setShowPolicyModal(true)}
            className="min-h-[34px] flex-1 min-w-0 flex items-center gap-2 text-left text-xs text-[#264962] hover:text-[#1A3548] cursor-pointer"
          >
            <ShieldCheck className="w-3.5 h-3.5 shrink-0 text-[#264962]" aria-hidden="true" />
            <span className="truncate">
              <span className="font-semibold">Zero Invented PYQs Policy</span>
              <span className="hidden sm:inline">
                {' '}
                · Days 1–{readyCount} ({verifiedQuestions} Qs) NCERT &amp; CAPF audited
              </span>
            </span>
            <span className="inline-flex items-center gap-0.5 font-medium underline underline-offset-2 shrink-0 whitespace-nowrap ml-auto">
              <span>Details</span>
              <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
            </span>
          </button>

          <button
            type="button"
            onClick={handleDismissPolicy}
            aria-label="Dismiss fact-checking policy notice"
            className="min-h-[34px] min-w-[34px] rounded-lg text-[#264962]/80 hover:text-[#1A3548] hover:bg-white/60 flex items-center justify-center shrink-0 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        </div>
      )}

      {/* 50-Day Calendar Section */}
      <section className="space-y-3.5 sm:space-y-5" aria-labelledby="calendar-heading">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-2.5 sm:gap-4">
          <div className="min-w-0">
            <h2
              id="calendar-heading"
              className="font-display text-xl sm:text-2xl font-semibold text-[#23211E]"
            >
              50-Day Study Calendar
            </h2>
            <p className="text-xs sm:text-sm text-[#5E5952] mt-0.5 hidden sm:block">
              Select any ready day to begin, resume, review explanations, or take an additional
              scored attempt.
            </p>
          </div>

          {/* Interactive segmented filter tabs (single row on desktop, horizontal scroll if narrow) */}
          <div
            className="inline-flex items-center gap-1 p-1 rounded-xl bg-[#F3F1EC] border border-[#E6E2DA] shrink-0 overflow-x-auto max-w-full"
            role="tablist"
            aria-label="Filter study days"
          >
            {(
              [
                { id: 'all', label: `All (50)` },
                { id: 'ready', label: `Ready (${readyCount})` },
                { id: 'in_progress', label: `In progress (${progress.inProgressDaysCount})` },
                { id: 'completed', label: `Completed (${progress.completedDaysCount})` },
                { id: 'pending', label: `Pending (${50 - readyCount})` },
              ] as Array<{ id: DayFilter; label: string }>
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={filter === tab.id}
                onClick={() => setFilter(tab.id)}
                className={`min-h-[36px] px-2.5 sm:px-3 py-1.5 text-xs font-medium rounded-lg whitespace-nowrap shrink-0 cursor-pointer ${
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

        {/* Pending Audit Syllabus Preview Banner if a pending day is clicked */}
        {selectedPendingDay && (
          <div className="rounded-2xl bg-white border border-[#E6E2DA] p-5 sm:p-6 space-y-3">
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="text-xs text-[#5E5952] font-mono tabular-nums">
                  Day {String(selectedPendingDay.day).padStart(2, '0')} · 0 / 20 Questions Verified ·
                  Pending Source Audit
                </p>
                <h3 className="font-display text-lg font-semibold text-[#23211E] mt-1">
                  {selectedPendingDay.title}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setSelectedPendingDay(null)}
                className="min-h-[36px] px-3 py-1 text-xs font-medium text-[#5E5952] hover:text-[#23211E] rounded-lg border border-[#E6E2DA] cursor-pointer whitespace-nowrap"
              >
                Close
              </button>
            </div>
            <p className="text-sm text-[#5E5952] leading-relaxed">
              This daily slot is reserved in the 50-day General Science syllabus (Q1–5 Basic, Q6–12
              Standard, Q13–17 Advanced, Q18–20 Challenging PYQ level). Questions for Day{' '}
              {selectedPendingDay.day} will unlock only after independent verification against UPSC
              CAPF papers and NCERT textbooks.
            </p>
            <div className="text-xs text-[#5E5952] pt-1">
              <span className="font-medium text-[#23211E]">Planned Subjects: </span>
              {selectedPendingDay.focusSubjects.join(' · ')}
            </div>
            <div className="text-xs text-[#5E5952]">
              <span className="font-medium text-[#23211E]">Planned Topics: </span>
              {selectedPendingDay.plannedTopics.join(' · ')}
            </div>
          </div>
        )}

        {/* 50-Day Calendar Grid */}
        {loading && blueprints.length === 0 ? (
          <div
            className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-3"
            aria-label="Loading 50-day study calendar"
          >
            {Array.from({ length: 10 }, (_, idx) => (
              <div
                key={idx}
                className="rounded-2xl border border-[#E6E2DA] bg-white/70 p-4 min-h-[138px] flex flex-col justify-between"
              >
                <div className="space-y-2">
                  <div className="h-3.5 w-14 rounded bg-[#EFECE5]" />
                  <div className="h-3 w-4/5 rounded bg-[#F3F1EC]" />
                </div>
                <div className="h-3 w-1/2 rounded bg-[#F3F1EC]" />
              </div>
            ))}
          </div>
        ) : filteredBlueprints.length === 0 ? (
          <div className="rounded-2xl bg-white border border-[#E6E2DA] p-10 text-center space-y-2">
            <p className="text-sm font-medium text-[#23211E]">No days match this filter yet.</p>
            <p className="text-xs text-[#5E5952]">
              Switch back to “All” or “Ready” to start a verified 20-question session.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-3">
            {filteredBlueprints.map((bp) => {
              const summary = progress.daySummaries[bp.day];
              const isReady = bp.status === 'Ready';
              const status = summary?.status ?? 'Not started';

              let cardClasses =
                'bg-white border-[#E6E2DA] hover:border-[#254D34]/40 hover:bg-[#FCFBF8]';
              let statusTextClass = 'text-[#5E5952]';

              if (!isReady) {
                cardClasses = 'bg-[#F3F1EC]/80 border-[#E6E2DA] hover:border-[#C9C3B8]';
                statusTextClass = 'text-[#736D65]';
              } else if (status === 'Completed') {
                cardClasses = 'bg-[#EBF2EC] border-[#C8DACB] hover:border-[#254D34]/50';
                statusTextClass = 'text-[#254D34]';
              } else if (status === 'In progress') {
                cardClasses = 'bg-[#F1EEF6] border-[#D7CFE6] hover:border-[#4A3966]/50';
                statusTextClass = 'text-[#4A3966]';
              }

              return (
                <button
                  key={bp.day}
                  type="button"
                  onClick={() => {
                    if (isReady) {
                      setSelectedPendingDay(null);
                      onOpenDay(bp.day);
                    } else {
                      setSelectedPendingDay(bp);
                    }
                  }}
                  aria-label={`Day ${bp.day}: ${bp.title}, ${
                    isReady ? status : 'Pending Audit'
                  }`}
                  className={`text-left rounded-2xl border p-4 min-h-[138px] flex flex-col justify-between transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#254D34] ${cardClasses}`}
                >
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-sm font-semibold text-[#23211E] tabular-nums">
                        Day {String(bp.day).padStart(2, '0')}
                      </span>
                      <span className="font-mono text-[11px] text-[#5E5952] tabular-nums">
                        {isReady ? '20 Qs' : '0/20'}
                      </span>
                    </div>

                    <p className="text-xs font-medium text-[#23211E] line-clamp-2 leading-snug">
                      {bp.title}
                    </p>
                  </div>

                  <div className="pt-3 mt-2 border-t border-black/5 space-y-1">
                    {!isReady ? (
                      <div className={`flex items-center gap-1.5 text-[11px] font-medium ${statusTextClass}`}>
                        <Lock className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                        <span>Pending audit</span>
                      </div>
                    ) : status === 'Completed' && summary?.latestAttempt ? (
                      <div className="space-y-0.5">
                        <div className={`flex items-center gap-1.5 text-[11px] font-semibold ${statusTextClass}`}>
                          <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                          <span>Completed</span>
                        </div>
                        <p className="font-mono text-[11px] text-[#23211E] tabular-nums">
                          {summary.latestAttempt.score.toFixed(1)}/{summary.latestAttempt.maxScore}{' '}
                          <span className="text-[#5E5952]">·</span> {summary.latestAttempt.accuracyPct}%
                        </p>
                        {summary.attemptCount > 1 && (
                          <p className="text-[10px] text-[#5E5952]">
                            {summary.attemptCount} attempts · Best {summary.bestScore?.toFixed(1)}
                          </p>
                        )}
                      </div>
                    ) : status === 'In progress' ? (
                      <div className="space-y-0.5">
                        <div className={`flex items-center gap-1.5 text-[11px] font-semibold ${statusTextClass}`}>
                          <Clock className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                          <span>In progress</span>
                        </div>
                        <p className="font-mono text-[11px] text-[#4A3966] tabular-nums">
                          {summary?.draftAnsweredCount ?? 0}/20 answered
                        </p>
                      </div>
                    ) : (
                      <div className={`flex items-center gap-1.5 text-[11px] font-medium ${statusTextClass}`}>
                        <Sparkles className="w-3.5 h-3.5 shrink-0 text-[#878178]" aria-hidden="true" />
                        <span>Not started</span>
                      </div>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </section>

      {/* Fact-Checking Policy Modal */}
      {showPolicyModal && (
        <div
          className="fixed inset-0 z-50 bg-black/45 backdrop-blur-[1px] flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="fact-check-policy-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) setShowPolicyModal(false);
          }}
        >
          <div className="w-full max-w-lg rounded-2xl bg-white border border-[#E6E2DA] shadow-2xl overflow-hidden">
            <div className="px-5 py-4 bg-[#EAF2F7] border-b border-[#C9DCE8] flex items-start justify-between gap-3">
              <div className="space-y-1">
                <p className="text-xs font-medium text-[#264962] inline-flex items-center gap-1.5">
                  <ShieldCheck className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>Academic Verification Standard</span>
                </p>
                <h2
                  id="fact-check-policy-title"
                  className="font-display text-lg sm:text-xl font-semibold text-[#1A3548] leading-snug"
                >
                  Strict Fact-Checking Policy: Zero Invented PYQs
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setShowPolicyModal(false)}
                aria-label="Close fact-checking policy modal"
                className="min-h-[40px] min-w-[40px] rounded-xl bg-white/80 border border-[#C9DCE8] text-[#264962] hover:bg-white flex items-center justify-center shrink-0 cursor-pointer"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>

            <div className="p-5 sm:p-6 space-y-4 text-sm text-[#3F3B36] leading-relaxed">
              <p>
                Days 1–{readyCount} ({verifiedQuestions} questions) are independently audited
                against UPSC CAPF (AC) Paper-I archives and NCERT Class VI–XII Science textbooks,
                with exact NCERT chapter references attached to every explanation.
              </p>
              <p>
                Days {readyCount + 1}–50 ({totalSlots - verifiedQuestions} slots) remain
                transparently queued for source verification rather than being padded with
                unverified or fabricated questions.
              </p>

              <div className="pt-3 border-t border-[#E6E2DA] flex flex-wrap items-center justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setShowPolicyModal(false)}
                  className="min-h-[40px] px-4 py-2 rounded-xl bg-[#FAF9F6] border border-[#E6E2DA] text-xs sm:text-sm font-medium text-[#23211E] hover:bg-[#F3F1EC] cursor-pointer"
                >
                  Close
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setShowPolicyModal(false);
                    onOpenAuditLog();
                  }}
                  className="min-h-[40px] px-4 py-2 rounded-xl bg-[#254D34] text-white text-xs sm:text-sm font-medium hover:bg-[#1C3C28] inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <BookOpen className="w-4 h-4" aria-hidden="true" />
                  <span>Inspect Verification Registry</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
