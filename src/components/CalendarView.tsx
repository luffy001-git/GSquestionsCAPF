import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  Clock,
  Sparkles,
} from 'lucide-react';
import { PAPER_ONE_SUBJECTS, getSubjectMeta } from '../data/subjects';
import type {
  DayCurriculumBlueprint,
  PaperOneSubjectSlug,
  UserProgressMetrics,
} from '../types/quiz';

interface CalendarViewProps {
  activeSubject: PaperOneSubjectSlug;
  onSelectSubject: (subject: PaperOneSubjectSlug) => void;
  blueprints: DayCurriculumBlueprint[];
  loading?: boolean;
  progress: UserProgressMetrics;
  onOpenDay: (subject: PaperOneSubjectSlug, day: number) => void;
}

type DayFilter = 'all' | 'not_started' | 'in_progress' | 'completed';

export const CalendarView: React.FC<CalendarViewProps> = ({
  activeSubject,
  onSelectSubject,
  blueprints,
  loading = false,
  progress,
  onOpenDay,
}) => {
  const [filter, setFilter] = useState<DayFilter>('all');

  const activeSubjectMeta = getSubjectMeta(activeSubject);
  const subjectDaySummaries = progress.subjectDaySummaries[activeSubject] ?? {};
  const subjectCompletedCount = progress.subjectCompletedDays[activeSubject] ?? 0;
  const subjectInProgressCount = progress.subjectInProgressDays[activeSubject] ?? 0;

  const totalCompletedAcrossSubjects = useMemo(
    () =>
      Object.values(progress.subjectCompletedDays).reduce((acc, count) => acc + count, 0),
    [progress.subjectCompletedDays]
  );

  const recommendedDay = useMemo(() => {
    const inProg = blueprints.find(
      (b) => subjectDaySummaries[b.day]?.status === 'In progress'
    );
    if (inProg) return inProg.day;
    const nextUnstarted = blueprints.find(
      (b) => (subjectDaySummaries[b.day]?.status ?? 'Not started') === 'Not started'
    );
    if (nextUnstarted) return nextUnstarted.day;
    return 1;
  }, [blueprints, subjectDaySummaries]);

  const recommendedStatus = subjectDaySummaries[recommendedDay]?.status ?? 'Not started';

  const statusCounts = useMemo(() => {
    let completed = 0;
    let inProgress = 0;
    let notStarted = 0;
    for (const bp of blueprints) {
      const st = subjectDaySummaries[bp.day]?.status ?? 'Not started';
      if (st === 'Completed') completed += 1;
      else if (st === 'In progress') inProgress += 1;
      else notStarted += 1;
    }
    return { completed, inProgress, notStarted };
  }, [blueprints, subjectDaySummaries]);

  const filteredBlueprints = useMemo(() => {
    return blueprints.filter((bp) => {
      const status = subjectDaySummaries[bp.day]?.status ?? 'Not started';
      if (filter === 'not_started') return status === 'Not started';
      if (filter === 'in_progress') return status === 'In progress';
      if (filter === 'completed') return status === 'Completed';
      return true;
    });
  }, [blueprints, filter, subjectDaySummaries]);

  return (
    <div className="space-y-5 sm:space-y-7 pb-12">
      {/* Editorial Hero Section */}
      <section className="pt-0 sm:pt-3">
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-3.5 sm:gap-6 pb-4 sm:pb-7 border-b border-[#E6E2DA]">
          <div className="max-w-2xl space-y-1.5 sm:space-y-3">
            <p className="text-[11px] sm:text-sm font-medium text-[#5E5952] tracking-normal">
              UPSC CAPF (AC) Paper I <span aria-hidden="true">·</span> 50 Days × 20 Questions
            </p>
            <h1 className="font-display text-2xl sm:text-4xl lg:text-[42px] font-semibold tracking-tight text-[#23211E] leading-[1.15]">
              Fifty-Day PYQ Challenge
            </h1>
            <p className="text-xs sm:text-base text-[#5E5952] leading-relaxed max-w-2xl">
              All five Paper-I subjects, twenty difficulty-graded questions every day, audited
              against official UPSC CAPF papers and NCERT textbooks. Server-scored using the
              official Paper-I marking rule (+2.00 correct, −0.67 incorrect, 0 unattempted).
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 sm:gap-3 shrink-0">
            <button
              type="button"
              onClick={() => onOpenDay(activeSubject, recommendedDay)}
              className="min-h-[42px] sm:min-h-[46px] px-4 sm:px-6 py-2 sm:py-2.5 rounded-xl bg-[#254D34] text-white text-xs sm:text-sm font-medium hover:bg-[#1C3C28] active:scale-[0.99] inline-flex items-center gap-2 cursor-pointer whitespace-nowrap"
            >
              <span>
                {recommendedStatus === 'In progress'
                  ? `Resume ${activeSubjectMeta.shortName} · Day ${recommendedDay}`
                  : recommendedStatus === 'Completed'
                    ? `Revisit ${activeSubjectMeta.shortName} · Day ${recommendedDay}`
                    : `Start ${activeSubjectMeta.shortName} · Day ${recommendedDay}`}
              </span>
              <ArrowRight className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* Quiet 4-Column Learner Progress Strip */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-y-2.5 sm:gap-y-5 gap-x-4 sm:gap-x-6 py-3 sm:py-5 border-b border-[#E6E2DA]">
          <div>
            <p className="text-[11px] sm:text-xs text-[#5E5952] truncate">
              {activeSubjectMeta.shortName} Days
            </p>
            <p className="mt-0.5 sm:mt-1 font-mono text-lg sm:text-2xl font-semibold text-[#254D34] tabular-nums">
              {subjectCompletedCount}
              <span className="text-xs sm:text-sm font-normal text-[#878178]"> / 50</span>
            </p>
            <p className="mt-0.5 text-xs text-[#5E5952] hidden sm:block">
              {subjectInProgressCount > 0
                ? `${subjectInProgressCount} in progress`
                : '50-day syllabus track'}
            </p>
          </div>

          <div>
            <p className="text-[11px] sm:text-xs text-[#5E5952]">All 5 Subjects</p>
            <p className="mt-0.5 sm:mt-1 font-mono text-lg sm:text-2xl font-semibold text-[#23211E] tabular-nums">
              {totalCompletedAcrossSubjects}
              <span className="text-xs sm:text-sm font-normal text-[#878178]"> / 250</span>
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

      {/* Official 6-Subject Paper-I Switcher (Each Subject Has Its Own Full Day 01–50 Track) */}
      <section aria-label="Paper-I Subject Switcher" className="space-y-3">
        <div
          className="flex items-center gap-1.5 sm:gap-2 overflow-x-auto pb-1 -mx-1 px-1"
          role="tablist"
          aria-label="Select UPSC CAPF Paper-I Subject"
        >
          {PAPER_ONE_SUBJECTS.map((subj) => {
            const completed = progress.subjectCompletedDays[subj.slug] ?? 0;
            const isSelected = activeSubject === subj.slug;
            return (
              <button
                key={subj.slug}
                type="button"
                role="tab"
                aria-selected={isSelected}
                onClick={() => {
                  onSelectSubject(subj.slug);
                  setFilter('all');
                }}
                className={`min-h-[38px] px-3 sm:px-3.5 py-1.5 rounded-xl border text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                  isSelected
                    ? subj.activeTabClass
                    : 'bg-white text-[#5E5952] border-[#E6E2DA] hover:bg-[#F3F1EC] hover:text-[#23211E]'
                }`}
              >
                <span
                  className={`h-2 w-2 rounded-full shrink-0 ${
                    isSelected ? 'bg-white/90' : subj.dotClass
                  }`}
                  aria-hidden="true"
                />
                <span>{subj.shortName}</span>
                <span className="font-mono text-[11px] opacity-80 tabular-nums">
                  {completed}/50
                </span>
              </button>
            );
          })}
        </div>

        {/* Active Subject Syllabus Scope Strip */}
        <div className="rounded-2xl bg-white border border-[#E6E2DA] px-4 py-3 sm:px-5 sm:py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="min-w-0 space-y-0.5">
            <div className="flex flex-wrap items-center gap-2">
              <span
                className={`inline-flex items-center gap-1.5 rounded border px-2 py-0.5 text-[11px] font-semibold ${activeSubjectMeta.badgeClass}`}
              >
                <span
                  className={`h-1.5 w-1.5 rounded-full ${activeSubjectMeta.dotClass}`}
                  aria-hidden="true"
                />
                <span>{activeSubjectMeta.name}</span>
              </span>
              <span className="font-mono text-[11px] text-[#5E5952] tabular-nums">
                50 Days × 20 Qs · Days 1–40 Topic-Wise · Days 41–50 Full Revision
              </span>
            </div>
            <p className="text-xs text-[#5E5952] leading-relaxed hidden sm:block">
              <span className="font-medium text-[#23211E]">Syllabus scope: </span>
              {activeSubjectMeta.subtopics.join(' · ')}
            </p>
          </div>
        </div>
      </section>

      {/* 50-Day Calendar Section */}
      <section className="space-y-3.5 sm:space-y-5" aria-labelledby="calendar-heading">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-2.5 sm:gap-4">
          <div className="min-w-0">
            <h2
              id="calendar-heading"
              className="font-display text-xl sm:text-2xl font-semibold text-[#23211E]"
            >
              {activeSubjectMeta.shortName} · 50-Day Study Plan
            </h2>
            <p className="text-xs sm:text-sm text-[#5E5952] mt-0.5 hidden sm:block">
              Select any day from Day 01 to Day 50 to practice, resume a saved draft, review
              explanations, or retake for a higher score.
            </p>
          </div>

          {/* Clean Status Filter Tabs */}
          <div
            className="inline-flex items-center gap-1 p-1 rounded-xl bg-[#F3F1EC] border border-[#E6E2DA] shrink-0 overflow-x-auto max-w-full"
            role="tablist"
            aria-label="Filter study days"
          >
            {(
              [
                { id: 'all', label: `All (${blueprints.length})` },
                { id: 'not_started', label: `Not started (${statusCounts.notStarted})` },
                { id: 'in_progress', label: `In progress (${statusCounts.inProgress})` },
                { id: 'completed', label: `Completed (${statusCounts.completed})` },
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

        {/* 50-Day Calendar Grid */}
        {loading && blueprints.length === 0 ? (
          <div
            className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-3"
            aria-label="Loading 50-day study calendar"
          >
            {Array.from({ length: 10 }, (_, idx) => (
              <div
                key={idx}
                className="rounded-2xl border border-[#E6E2DA] bg-white/70 p-4 min-h-[146px] flex flex-col justify-between"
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
            <p className="text-sm font-medium text-[#23211E]">
              No {activeSubjectMeta.shortName} days match this filter yet.
            </p>
            <p className="text-xs text-[#5E5952]">
              Switch back to “All” to browse all 50 daily 20-question sessions for{' '}
              {activeSubjectMeta.name}.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-3">
            {filteredBlueprints.map((bp) => {
              const summary = subjectDaySummaries[bp.day];
              const status = summary?.status ?? 'Not started';

              let cardClasses =
                'bg-white border-[#E6E2DA] hover:border-[#254D34]/40 hover:bg-[#FCFBF8]';
              let statusTextClass = 'text-[#5E5952]';

              if (status === 'Completed') {
                cardClasses = 'bg-[#EBF2EC] border-[#C8DACB] hover:border-[#254D34]/50';
                statusTextClass = 'text-[#254D34]';
              } else if (status === 'In progress') {
                cardClasses = 'bg-[#F1EEF6] border-[#D7CFE6] hover:border-[#4A3966]/50';
                statusTextClass = 'text-[#4A3966]';
              }

              const phaseLabel = bp.day >= 41 ? 'Full Revision Mock' : activeSubjectMeta.shortName;

              return (
                <button
                  key={`${activeSubject}-${bp.day}`}
                  type="button"
                  onClick={() => onOpenDay(activeSubject, bp.day)}
                  aria-label={`${activeSubjectMeta.shortName} Day ${bp.day}: ${bp.title}, ${status}`}
                  className={`text-left rounded-2xl border p-3.5 sm:p-4 min-h-[146px] flex flex-col justify-between transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#254D34] ${cardClasses}`}
                >
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-sm font-semibold text-[#23211E] tabular-nums">
                        Day {String(bp.day).padStart(2, '0')}
                      </span>
                      <span className="font-mono text-[11px] text-[#5E5952] tabular-nums">
                        20 Qs
                      </span>
                    </div>

                    <div className="inline-flex items-center gap-1.5 text-[10px] font-semibold text-[#5E5952]">
                      <span
                        className={`h-1.5 w-1.5 rounded-full shrink-0 ${activeSubjectMeta.dotClass}`}
                        aria-hidden="true"
                      />
                      <span className="truncate">{phaseLabel}</span>
                    </div>

                    <p className="text-xs font-medium text-[#23211E] line-clamp-2 leading-snug">
                      {bp.title}
                    </p>
                  </div>

                  <div className="pt-2.5 mt-2 border-t border-black/5 space-y-1">
                    {status === 'Completed' && summary?.latestAttempt ? (
                      <div className="space-y-0.5">
                        <div
                          className={`flex items-center gap-1.5 text-[11px] font-semibold ${statusTextClass}`}
                        >
                          <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                          <span>Completed</span>
                        </div>
                        <p className="font-mono text-[11px] text-[#23211E] tabular-nums">
                          {summary.latestAttempt.score.toFixed(1)}/{summary.latestAttempt.maxScore}{' '}
                          <span className="text-[#5E5952]">·</span>{' '}
                          {summary.latestAttempt.accuracyPct}%
                        </p>
                        {summary.attemptCount > 1 && (
                          <p className="text-[10px] text-[#5E5952]">
                            {summary.attemptCount} attempts · Best {summary.bestScore?.toFixed(1)}
                          </p>
                        )}
                      </div>
                    ) : status === 'In progress' ? (
                      <div className="space-y-0.5">
                        <div
                          className={`flex items-center gap-1.5 text-[11px] font-semibold ${statusTextClass}`}
                        >
                          <Clock className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                          <span>In progress</span>
                        </div>
                        <p className="font-mono text-[11px] text-[#4A3966] tabular-nums">
                          {summary?.draftAnsweredCount ?? 0}/20 answered
                        </p>
                      </div>
                    ) : (
                      <div
                        className={`flex items-center gap-1.5 text-[11px] font-medium ${statusTextClass}`}
                      >
                        <Sparkles
                          className="w-3.5 h-3.5 shrink-0 text-[#878178]"
                          aria-hidden="true"
                        />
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
    </div>
  );
};
