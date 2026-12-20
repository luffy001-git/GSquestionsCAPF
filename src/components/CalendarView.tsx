import React, { useMemo, useState } from 'react';
import { motion } from 'motion/react';
import { ArrowRight, CheckCircle2, Clock, Sparkles } from 'lucide-react';
import { CDS_ENGLISH_DAY_PLANS } from '../data/cds/cdsEnglishCurricula';
import { PAPER_ONE_SUBJECTS, getSubjectMeta } from '../data/subjects';
import { computeRowStaggerDelay } from '../lib/scrollPhysics';
import {
  AnimatedCounter,
  DayMilestoneRail,
  HeroParallaxFrame,
  ScrollCardStaggerItem,
  VelocitySkewGrid,
  type DayMilestoneItem,
} from './ScrollMotionPrimitives';
import type {
  DayCurriculumBlueprint,
  ExamId,
  PaperOneSubjectSlug,
  PracticeTrackSlug,
  UserProgressMetrics,
} from '../types/quiz';

interface CalendarViewProps {
  activeExam: ExamId;
  activeSubject: PracticeTrackSlug;
  onSelectSubject: (subject: PaperOneSubjectSlug) => void;
  blueprints: DayCurriculumBlueprint[];
  loading?: boolean;
  progress: UserProgressMetrics;
  onOpenDay: (subject: PracticeTrackSlug, day: number) => void;
  gardenIsLight?: boolean;
}

type DayFilter = 'all' | 'not_started' | 'in_progress' | 'completed';
type CdsBlockFilter = 'all' | 'grammar' | 'vocab' | 'ordering' | 'passages' | 'mixed';

const CDS_BLOCK_FILTERS: ReadonlyArray<{
  id: CdsBlockFilter;
  label: string;
  range: [number, number];
  scopeText: string;
}> = [
  {
    id: 'all',
    label: 'All 50 Days',
    range: [1, 50],
    scopeText:
      'Spotting Errors · Sentence Improvement · Parts of Speech · Fill in the Blanks · Synonyms & Antonyms · Idioms & Homonyms · Match-the-List · PQRS & S1–S6 · Cloze & Reading Comprehension',
  },
  {
    id: 'grammar',
    label: 'Grammar (1–14)',
    range: [1, 14],
    scopeText: 'Days 1–8 Spotting Errors & Sentence Improvement · Days 9–14 Parts of Speech & Fill in the Blanks',
  },
  {
    id: 'vocab',
    label: 'Vocabulary (15–28)',
    range: [15, 28],
    scopeText: 'Days 15–22 Synonyms & Antonyms in Context · Days 23–28 Idioms, Homonyms & Match-the-List',
  },
  {
    id: 'ordering',
    label: 'Ordering (29–35)',
    range: [29, 35],
    scopeText: 'Days 29–35 Sentence Ordering (PQRS) & Passage Ordering (S1–S6)',
  },
  {
    id: 'passages',
    label: 'Passages (36–42)',
    range: [36, 42],
    scopeText: 'Days 36–42 Cloze Passages & Reading Comprehension with split-pane reading view',
  },
  {
    id: 'mixed',
    label: 'Mixed PYQs (43–50)',
    range: [43, 50],
    scopeText: 'Days 43–50 Full-Syllabus Mixed UPSC CDS English Simulation Sets',
  },
];

const CDS_DAY_PLAN_MAP = new Map(CDS_ENGLISH_DAY_PLANS.map((p) => [p.day, p]));

export const CalendarView: React.FC<CalendarViewProps> = React.memo(({
  activeExam,
  activeSubject,
  onSelectSubject,
  blueprints,
  loading = false,
  progress,
  onOpenDay,
  gardenIsLight = true,
}) => {
  const [filter, setFilter] = useState<DayFilter>('all');
  const [cdsBlock, setCdsBlock] = useState<CdsBlockFilter>('all');

  const isCds = activeExam === 'cds';
  const effectiveTrack: PracticeTrackSlug = isCds ? 'cds-english' : activeSubject;
  const activeSubjectMeta = getSubjectMeta(effectiveTrack);
  const subjectDaySummaries = progress.subjectDaySummaries[effectiveTrack] ?? {};
  const subjectCompletedCount = progress.subjectCompletedDays[effectiveTrack] ?? 0;
  const subjectInProgressCount = progress.subjectInProgressDays[effectiveTrack] ?? 0;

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

  const activeCdsBlockMeta = useMemo(
    () => CDS_BLOCK_FILTERS.find((b) => b.id === cdsBlock) ?? CDS_BLOCK_FILTERS[0],
    [cdsBlock]
  );

  const blockScopedBlueprints = useMemo(() => {
    if (!isCds || cdsBlock === 'all') return blueprints;
    const [minDay, maxDay] = activeCdsBlockMeta.range;
    return blueprints.filter((bp) => bp.day >= minDay && bp.day <= maxDay);
  }, [isCds, cdsBlock, activeCdsBlockMeta, blueprints]);

  const statusCounts = useMemo(() => {
    let completed = 0;
    let inProgress = 0;
    let notStarted = 0;
    for (const bp of blockScopedBlueprints) {
      const st = subjectDaySummaries[bp.day]?.status ?? 'Not started';
      if (st === 'Completed') completed += 1;
      else if (st === 'In progress') inProgress += 1;
      else notStarted += 1;
    }
    return { completed, inProgress, notStarted };
  }, [blockScopedBlueprints, subjectDaySummaries]);

  const filteredBlueprints = useMemo(() => {
    return blockScopedBlueprints.filter((bp) => {
      const status = subjectDaySummaries[bp.day]?.status ?? 'Not started';
      if (filter === 'not_started') return status === 'Not started';
      if (filter === 'in_progress') return status === 'In progress';
      if (filter === 'completed') return status === 'Completed';
      return true;
    });
  }, [blockScopedBlueprints, filter, subjectDaySummaries]);

  const cdsAvgProjected =
    isCds && progress.totalAttempts > 0
      ? Math.round(progress.averageScore * 6 * 10) / 10
      : null;

  const calendarMilestones = useMemo<DayMilestoneItem[]>(() => {
    const count = filteredBlueprints.length;
    if (count < 15) return [];
    const targetDays = new Set<number>();
    targetDays.add(filteredBlueprints[0].day);
    const step = Math.max(1, Math.floor((count - 1) / 4));
    for (let i = step; i < count - 1; i += step) {
      targetDays.add(filteredBlueprints[i].day);
    }
    targetDays.add(filteredBlueprints[count - 1].day);
    return Array.from(targetDays)
      .sort((a, b) => a - b)
      .map((day) => ({ day, label: `Day ${String(day).padStart(2, '0')}` }));
  }, [filteredBlueprints]);

  const handleJumpToDay = (day: number) => {
    const el = document.querySelector(`[data-calendar-day="${day}"]`);
    if (el instanceof HTMLElement) {
      el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  };

  return (
    <div className="space-y-5 sm:space-y-7 pb-12">
      {/* Editorial Hero Section with scroll-linked depth recession */}
      <HeroParallaxFrame>
      <section
        className={`rounded-2xl border px-4 py-4 sm:px-6 sm:py-6 backdrop-blur-[2px] transition-colors duration-500 ${
          gardenIsLight
            ? 'bg-[#FAF9F6]/76 border-[#E6E2DA]/85 shadow-[inset_0_1px_0_rgba(255,255,255,0.75)]'
            : 'bg-[#171219]/84 sm:bg-[#171219]/76 border-white/15 shadow-[inset_0_1px_0_rgba(255,255,255,0.10)]'
        }`}
      >
        <div
          className={`flex flex-col lg:flex-row lg:items-end justify-between gap-3.5 sm:gap-6 pb-4 sm:pb-6 border-b ${
            gardenIsLight ? 'border-[#E6E2DA]' : 'border-white/14'
          }`}
        >
          <div className="max-w-2xl space-y-1.5 sm:space-y-3">
            <p
              className={`text-[11px] sm:text-sm font-medium tracking-normal ${
                gardenIsLight ? 'text-[#5E5952]' : 'text-[#E3D7DA]'
              }`}
            >
              {isCds ? (
                <>
                  UPSC CDS · English Paper <span aria-hidden="true">·</span> 50 Days × 20 Questions
                </>
              ) : (
                <>
                  UPSC CAPF (AC) Paper I <span aria-hidden="true">·</span> 50 Days × 20 Questions
                </>
              )}
            </p>
            <h1
              className={`font-display text-2xl sm:text-4xl lg:text-[42px] font-semibold tracking-tight leading-[1.15] ${
                gardenIsLight ? 'text-[#23211E]' : 'text-[#FAF3F4]'
              }`}
            >
              {isCds ? 'Fifty-Day CDS English Challenge' : 'Fifty-Day PYQ Challenge'}
            </h1>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 sm:gap-3 shrink-0">
            <button
              type="button"
              onClick={() => onOpenDay(effectiveTrack, recommendedDay)}
              className="min-h-[42px] sm:min-h-[46px] px-4 sm:px-6 py-2 sm:py-2.5 rounded-xl bg-[#254D34] text-white text-xs sm:text-sm font-medium hover:bg-[#1C3C28] active:scale-[0.99] inline-flex items-center gap-2 cursor-pointer whitespace-nowrap shadow-sm"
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
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-y-2.5 sm:gap-y-5 gap-x-4 sm:gap-x-6 pt-3.5 sm:pt-5">
          <div>
            <p
              className={`text-[11px] sm:text-xs truncate ${
                gardenIsLight ? 'text-[#5E5952]' : 'text-[#DDD2D5]'
              }`}
            >
              {isCds ? 'CDS English Days' : `${activeSubjectMeta.shortName} Days`}
            </p>
            <p
              className={`mt-0.5 sm:mt-1 font-mono text-lg sm:text-2xl font-semibold tabular-nums ${
                gardenIsLight ? 'text-[#254D34]' : 'text-[#A8DFBA]'
              }`}
            >
              <AnimatedCounter value={subjectCompletedCount} />
              <span
                className={`text-xs sm:text-sm font-normal ${
                  gardenIsLight ? 'text-[#5F5A54]' : 'text-[#D6C9CD]'
                }`}
              >
                {' '}
                / 50
              </span>
            </p>
            {subjectInProgressCount > 0 && (
              <p
                className={`mt-0.5 text-xs hidden sm:block ${
                  gardenIsLight ? 'text-[#5E5952]' : 'text-[#D6C9CD]'
                }`}
              >
                {subjectInProgressCount} in progress
              </p>
            )}
          </div>

          {isCds ? (
            <div>
              <p
                className={`text-[11px] sm:text-xs ${
                  gardenIsLight ? 'text-[#5E5952]' : 'text-[#DDD2D5]'
                }`}
              >
                Projected / 100 Avg
              </p>
              <p
                className={`mt-0.5 sm:mt-1 font-mono text-lg sm:text-2xl font-semibold tabular-nums ${
                  gardenIsLight ? 'text-[#23211E]' : 'text-[#FAF3F4]'
                }`}
              >
                {cdsAvgProjected !== null ? cdsAvgProjected.toFixed(1) : '—'}
                {cdsAvgProjected !== null && (
                  <span
                    className={`text-xs sm:text-sm font-normal ${
                      gardenIsLight ? 'text-[#5F5A54]' : 'text-[#D6C9CD]'
                    }`}
                  >
                    {' '}
                    / 100
                  </span>
                )}
              </p>
              {progress.totalAttempts > 0 && (
                <p
                  className={`mt-0.5 text-xs hidden sm:block ${
                    gardenIsLight ? 'text-[#5E5952]' : 'text-[#D6C9CD]'
                  }`}
                >
                  Avg 20-Q: {progress.averageScore.toFixed(2)} / 16.67
                </p>
              )}
            </div>
          ) : (
            <div>
              <p
                className={`text-[11px] sm:text-xs ${
                  gardenIsLight ? 'text-[#5E5952]' : 'text-[#DDD2D5]'
                }`}
              >
                All 5 Subjects
              </p>
              <p
                className={`mt-0.5 sm:mt-1 font-mono text-lg sm:text-2xl font-semibold tabular-nums ${
                  gardenIsLight ? 'text-[#23211E]' : 'text-[#FAF3F4]'
                }`}
              >
                <AnimatedCounter value={totalCompletedAcrossSubjects} />
                <span
                  className={`text-xs sm:text-sm font-normal ${
                    gardenIsLight ? 'text-[#5F5A54]' : 'text-[#D6C9CD]'
                  }`}
                >
                  {' '}
                  / 250
                </span>
              </p>
              <p
                className={`mt-0.5 text-xs hidden sm:block ${
                  gardenIsLight ? 'text-[#5E5952]' : 'text-[#D6C9CD]'
                }`}
              >
                {progress.totalAttempts}{' '}
                {progress.totalAttempts === 1 ? 'recorded attempt' : 'recorded attempts'}
              </p>
            </div>
          )}

          <div>
            <p
              className={`text-[11px] sm:text-xs ${
                gardenIsLight ? 'text-[#5E5952]' : 'text-[#DDD2D5]'
              }`}
            >
              Overall Accuracy
            </p>
            <p
              className={`mt-0.5 sm:mt-1 font-mono text-lg sm:text-2xl font-semibold tabular-nums ${
                gardenIsLight ? 'text-[#264962]' : 'text-[#B5D6EF]'
              }`}
            >
              {progress.totalQuestionsAttempted > 0 ? `${progress.overallAccuracyPct}%` : '—'}
            </p>
            {progress.totalQuestionsAttempted > 0 && (
              <p
                className={`mt-0.5 text-xs hidden sm:block ${
                  gardenIsLight ? 'text-[#5E5952]' : 'text-[#D6C9CD]'
                }`}
              >
                {progress.totalCorrect} / {progress.totalQuestionsAttempted} correct
              </p>
            )}
          </div>

          <div>
            <p
              className={`text-[11px] sm:text-xs ${
                gardenIsLight ? 'text-[#5E5952]' : 'text-[#DDD2D5]'
              }`}
            >
              Study Streak
            </p>
            <p
              className={`mt-0.5 sm:mt-1 font-mono text-lg sm:text-2xl font-semibold tabular-nums ${
                gardenIsLight ? 'text-[#4A3966]' : 'text-[#E3C8F2]'
              }`}
            >
              <AnimatedCounter value={progress.currentStreakDays} />
              <span
                className={`text-xs sm:text-sm font-normal ${
                  gardenIsLight ? 'text-[#5F5A54]' : 'text-[#D6C9CD]'
                }`}
              >
                {' '}
                {progress.currentStreakDays === 1 ? 'day' : 'days'}
              </span>
            </p>
            <p
              className={`mt-0.5 text-xs hidden sm:block ${
                gardenIsLight ? 'text-[#5E5952]' : 'text-[#D6C9CD]'
              }`}
            >
              {progress.totalStudyDays} total active study{' '}
              {progress.totalStudyDays === 1 ? 'day' : 'days'}
            </p>
          </div>
        </div>
      </section>
      </HeroParallaxFrame>

      {/* Track Filter: CDS Syllabus Blocks vs CAPF 5-Subject Switcher */}
      {isCds ? (
        <section aria-label="CDS English Syllabus Blocks" className="space-y-3">
          <div
            className="flex items-center gap-1.5 sm:gap-2 overflow-x-auto sm:flex-wrap sm:overflow-visible pb-1 -mx-1 px-1"
            role="tablist"
            aria-label="Filter CDS English by Syllabus Block"
          >
            {CDS_BLOCK_FILTERS.map((blk) => {
              const isSelected = cdsBlock === blk.id;
              return (
                <button
                  key={blk.id}
                  type="button"
                  role="tab"
                  aria-selected={isSelected}
                  onClick={() => {
                    setCdsBlock(blk.id);
                    setFilter('all');
                  }}
                  className={`min-h-[38px] px-2.5 lg:px-3.5 py-1.5 rounded-xl border text-[11px] lg:text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                    isSelected
                      ? 'bg-[#264962] text-white border-[#264962] shadow-sm'
                      : gardenIsLight
                        ? 'bg-[#FAF9F6]/68 text-[#4F4A44] border-[#E6E2DA]/85 hover:bg-white/88 hover:text-[#23211E]'
                        : 'bg-[#171219]/62 text-[#E6DCE0] border-white/15 hover:bg-[#231B26]/78 hover:text-[#FAF3F4]'
                  }`}
                >
                  <span>{blk.label}</span>
                </button>
              );
            })}
          </div>

          <div
            className={`rounded-2xl border px-4 py-3 sm:px-5 sm:py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 transition-colors duration-500 ${
              gardenIsLight
                ? 'bg-[#FAF9F6]/68 border-[#E6E2DA]/85 shadow-[inset_0_1px_0_rgba(255,255,255,0.75)]'
                : 'bg-[#171219]/76 sm:bg-[#171219]/66 border-white/15 shadow-[inset_0_1px_0_rgba(255,255,255,0.10)]'
            }`}
          >
            <div className="min-w-0 space-y-0.5">
              <div className="flex flex-wrap items-center gap-2">
                <span
                  className={`inline-flex items-center gap-1.5 rounded border px-2 py-0.5 text-[11px] font-semibold ${
                    gardenIsLight
                      ? 'bg-[#EAF2F7] text-[#264962] border-[#C9DCE8]'
                      : 'bg-[#234157]/75 text-[#E5F2FA] border-[#8BC4E8]/35'
                  }`}
                >
                  <span
                    className={`h-1.5 w-1.5 rounded-full ${
                      gardenIsLight ? 'bg-[#264962]' : 'bg-[#8BC4E8]'
                    }`}
                    aria-hidden="true"
                  />
                  <span>UPSC CDS · English</span>
                </span>
                <span
                  className={`font-mono text-[11px] tabular-nums ${
                    gardenIsLight ? 'text-[#5E5952]' : 'text-[#DDD2D5]'
                  }`}
                >
                  120 Qs · 100 Marks
                </span>
              </div>
              <p
                className={`text-xs leading-relaxed hidden sm:block ${
                  gardenIsLight ? 'text-[#5E5952]' : 'text-[#DDD2D5]'
                }`}
              >
                <span
                  className={`font-medium ${
                    gardenIsLight ? 'text-[#23211E]' : 'text-[#FAF3F4]'
                  }`}
                >
                  Block coverage:{' '}
                </span>
                {activeCdsBlockMeta.scopeText}
              </p>
            </div>
          </div>
        </section>
      ) : (
        <section aria-label="Paper-I Subject Switcher" className="space-y-3">
          <div
            className="flex items-center gap-1.5 sm:gap-2 overflow-x-auto sm:flex-wrap sm:overflow-visible pb-1 -mx-1 px-1"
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
                    if (subj.slug !== 'cds-english') {
                      onSelectSubject(subj.slug);
                    }
                    setFilter('all');
                  }}
                  className={`min-h-[38px] px-2.5 lg:px-3.5 py-1.5 rounded-xl border text-[11px] lg:text-xs font-medium inline-flex items-center gap-1 lg:gap-1.5 whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                    isSelected
                      ? subj.activeTabClass
                      : gardenIsLight
                        ? 'bg-[#FAF9F6]/68 text-[#4F4A44] border-[#E6E2DA]/85 hover:bg-white/88 hover:text-[#23211E]'
                        : 'bg-[#171219]/62 text-[#E6DCE0] border-white/15 hover:bg-[#231B26]/78 hover:text-[#FAF3F4]'
                  }`}
                >
                  <span
                    className={`h-2 w-2 rounded-full shrink-0 ${
                      isSelected ? 'bg-white/90' : subj.dotClass
                    }`}
                    aria-hidden="true"
                  />
                  <span>{subj.shortName}</span>
                  <span
                    className={`font-mono text-[11px] tabular-nums ${
                      isSelected
                        ? 'text-white'
                        : gardenIsLight
                          ? 'text-[#5F5A54]'
                          : 'text-[#CFC3C7]'
                    }`}
                  >
                    {completed}/50
                  </span>
                </button>
              );
            })}
          </div>

          {/* Active Subject Syllabus Scope Strip */}
          <div
            className={`rounded-2xl border px-4 py-3 sm:px-5 sm:py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 transition-colors duration-500 ${
              gardenIsLight
                ? 'bg-[#FAF9F6]/74 border-[#E6E2DA]/85 shadow-[inset_0_1px_0_rgba(255,255,255,0.75)]'
                : 'bg-[#171219]/80 sm:bg-[#171219]/76 border-white/15 shadow-[inset_0_1px_0_rgba(255,255,255,0.10)]'
            }`}
          >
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
                <span
                  className={`font-mono text-[11px] tabular-nums ${
                    gardenIsLight ? 'text-[#5E5952]' : 'text-[#DDD2D5]'
                  }`}
                >
                  Days 1–40 Topic-Wise · Days 41–50 Revision
                </span>
              </div>
              <p
                className={`text-xs leading-relaxed hidden sm:block ${
                  gardenIsLight ? 'text-[#5E5952]' : 'text-[#DDD2D5]'
                }`}
              >
                <span
                  className={`font-medium ${
                    gardenIsLight ? 'text-[#23211E]' : 'text-[#FAF3F4]'
                  }`}
                >
                  Syllabus scope:{' '}
                </span>
                {activeSubjectMeta.subtopics.join(' · ')}
              </p>
            </div>
          </div>
        </section>
      )}

      {/* 50-Day Calendar Section */}
      <section className="space-y-3.5 sm:space-y-5" aria-labelledby="calendar-heading">
        <div
          className={`flex flex-col lg:flex-row lg:items-center justify-between gap-2.5 sm:gap-4 rounded-2xl border px-4 py-3 sm:px-5 sm:py-3.5 md:sticky md:top-[64px] md:z-20 md:rounded-t-none md:border-t-0 md:backdrop-blur-xl transition-colors duration-300 ${
            gardenIsLight
              ? 'bg-[#FAF9F6]/72 md:bg-[#FAF9F6]/90 border-[#E6E2DA]/85 shadow-[inset_0_1px_0_rgba(255,255,255,0.75),0_10px_28px_-18px_rgba(35,33,30,0.22)]'
              : 'bg-[#171219]/78 md:bg-[#141016]/88 border-white/15 shadow-[inset_0_1px_0_rgba(255,255,255,0.10),0_12px_30px_-16px_rgba(0,0,0,0.62)]'
          }`}
        >
          <div className="min-w-0">
            <h2
              id="calendar-heading"
              className={`font-display text-xl sm:text-2xl font-semibold ${
                gardenIsLight ? 'text-[#23211E]' : 'text-[#FAF3F4]'
              }`}
            >
              {isCds
                ? `CDS English · ${activeCdsBlockMeta.label}`
                : `${activeSubjectMeta.shortName} · 50-Day Plan`}
            </h2>
          </div>

          {/* Clean Status Filter Tabs */}
          <div
            className={`flex flex-wrap sm:inline-flex items-center gap-1 p-1 rounded-xl border shrink-0 max-w-full ${
              gardenIsLight
                ? 'bg-[#EFECE5]/75 border-[#E6E2DA]/80'
                : 'bg-[#120E14]/62 border-white/14'
            }`}
            role="tablist"
            aria-label="Filter study days"
          >
            {(
              [
                { id: 'all', label: `All (${blockScopedBlueprints.length})` },
                { id: 'not_started', label: `Not started (${statusCounts.notStarted})` },
                { id: 'in_progress', label: `In progress (${statusCounts.inProgress})` },
                { id: 'completed', label: `Completed (${statusCounts.completed})` },
              ] as Array<{ id: DayFilter; label: string }>
            ).map((tab) => {
              const isActive = filter === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  onClick={() => setFilter(tab.id)}
                  className={`relative min-h-[34px] sm:min-h-[36px] px-2 sm:px-3 py-1.5 text-[11px] sm:text-xs font-medium rounded-lg whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                    isActive
                      ? gardenIsLight
                        ? 'text-[#23211E]'
                        : 'text-[#FAF3F4]'
                      : gardenIsLight
                        ? 'text-[#5E5952] hover:text-[#23211E]'
                        : 'text-[#D8CCD0] hover:text-[#FAF3F4]'
                  }`}
                >
                  {isActive && (
                    <motion.span
                      layoutId="calendar-status-pill"
                      transition={{ type: 'spring', stiffness: 420, damping: 34 }}
                      aria-hidden="true"
                      className={`absolute inset-0 rounded-lg ${
                        gardenIsLight
                          ? 'bg-white shadow-xs'
                          : 'bg-white/16 border border-white/18'
                      }`}
                    />
                  )}
                  <span className="relative z-10">{tab.label}</span>
                </button>
              );
            })}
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
                className={`rounded-2xl border p-4 min-h-[146px] flex flex-col justify-between ${
                  gardenIsLight
                    ? 'border-[#E6E2DA]/80 bg-[#FAF9F6]/58'
                    : 'border-white/14 bg-[#171219]/54'
                }`}
              >
                <div className="space-y-2">
                  <div
                    className={`h-3.5 w-14 rounded ${
                      gardenIsLight ? 'bg-[#EFECE5]/80' : 'bg-white/12'
                    }`}
                  />
                  <div
                    className={`h-3 w-4/5 rounded ${
                      gardenIsLight ? 'bg-[#F3F1EC]/75' : 'bg-white/8'
                    }`}
                  />
                </div>
                <div
                  className={`h-3 w-1/2 rounded ${
                    gardenIsLight ? 'bg-[#F3F1EC]/75' : 'bg-white/8'
                  }`}
                />
              </div>
            ))}
          </div>
        ) : filteredBlueprints.length === 0 ? (
          <div
            className={`rounded-2xl border p-10 text-center space-y-2 ${
              gardenIsLight
                ? 'bg-[#FAF9F6]/70 border-[#E6E2DA]/85 shadow-[inset_0_1px_0_rgba(255,255,255,0.75)]'
                : 'bg-[#171219]/64 border-white/15 shadow-[inset_0_1px_0_rgba(255,255,255,0.10)]'
            }`}
          >
            <p
              className={`text-sm font-medium ${
                gardenIsLight ? 'text-[#23211E]' : 'text-[#FAF3F4]'
              }`}
            >
              No {activeSubjectMeta.shortName} days match this filter yet.
            </p>
            <p
              className={`text-xs ${
                gardenIsLight ? 'text-[#5E5952]' : 'text-[#DDD2D5]'
              }`}
            >
              Switch back to “All” to browse all daily 20-question sessions for{' '}
              {activeSubjectMeta.name}.
            </p>
          </div>
        ) : (
          <VelocitySkewGrid className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-3">
            {filteredBlueprints.map((bp, idx) => {
              const summary = subjectDaySummaries[bp.day];
              const status = summary?.status ?? 'Not started';

              let cardClasses = gardenIsLight
                ? 'bg-[#FAF9F6]/86 md:bg-[#FAF9F6]/76 border-[#E6E2DA]/90 md:backdrop-blur-[3px] hover:bg-[#FAF9F6]/92 hover:border-[#254D34]/45 shadow-[inset_0_1px_0_rgba(255,255,255,0.75)] hover:shadow-[0_12px_28px_-16px_rgba(37,77,52,0.28)]'
                : 'bg-[#171219]/88 md:bg-[#171219]/80 border-white/15 md:backdrop-blur-[3px] hover:bg-[#221A26]/92 hover:border-white/30 shadow-[inset_0_1px_0_rgba(255,255,255,0.10)] hover:shadow-[0_14px_30px_-14px_rgba(0,0,0,0.68)]';
              let statusTextClass = gardenIsLight ? 'text-[#5E5952]' : 'text-[#D8CCD0]';

              if (status === 'Completed') {
                cardClasses = gardenIsLight
                  ? 'bg-[#EBF2EC]/90 md:bg-[#EBF2EC]/84 border-[#B8D0BC]/90 md:backdrop-blur-[3px] hover:bg-[#EBF2EC]/96 hover:border-[#254D34]/55 shadow-[inset_0_1px_0_rgba(255,255,255,0.75)] hover:shadow-[0_12px_28px_-16px_rgba(37,77,52,0.3)]'
                  : 'bg-[#14261C]/86 md:bg-[#14261C]/78 border-[#7FB692]/35 md:backdrop-blur-[3px] hover:bg-[#1A3325]/92 hover:border-[#A8DFBA]/55 shadow-[inset_0_1px_0_rgba(168,223,186,0.14)] hover:shadow-[0_14px_30px_-14px_rgba(0,0,0,0.68)]';
                statusTextClass = gardenIsLight ? 'text-[#254D34]' : 'text-[#A8DFBA]';
              } else if (status === 'In progress') {
                cardClasses = gardenIsLight
                  ? 'bg-[#F1EEF6]/90 md:bg-[#F1EEF6]/84 border-[#CFC5E3]/90 md:backdrop-blur-[3px] hover:bg-[#F1EEF6]/96 hover:border-[#4A3966]/55 shadow-[inset_0_1px_0_rgba(255,255,255,0.75)] hover:shadow-[0_12px_28px_-16px_rgba(74,57,102,0.28)]'
                  : 'bg-[#211A30]/86 md:bg-[#211A30]/78 border-[#BDA5E3]/35 md:backdrop-blur-[3px] hover:bg-[#2B223D]/92 hover:border-[#D4C0F2]/55 shadow-[inset_0_1px_0_rgba(212,192,242,0.14)] hover:shadow-[0_14px_30px_-14px_rgba(0,0,0,0.68)]';
                statusTextClass = gardenIsLight ? 'text-[#4A3966]' : 'text-[#DFCCF7]';
              }

              const cdsSpec = isCds ? CDS_DAY_PLAN_MAP.get(bp.day) : undefined;
              const phaseLabel = isCds
                ? (cdsSpec?.subtopic ?? (bp.day >= 43 ? 'Mixed PYQ Mock' : 'CDS English'))
                : bp.day >= 41
                  ? 'Full Revision Mock'
                  : activeSubjectMeta.shortName;

              return (
                <ScrollCardStaggerItem
                  key={`${effectiveTrack}-${bp.day}`}
                  delay={computeRowStaggerDelay(idx, 5)}
                  immediate={idx < 10}
                >
                <button
                  type="button"
                  data-calendar-day={bp.day}
                  onClick={() => onOpenDay(effectiveTrack, bp.day)}
                  aria-label={`${activeSubjectMeta.shortName} Day ${bp.day}: ${bp.title}, ${status}`}
                  className={`w-full h-full text-left rounded-2xl border p-3.5 sm:p-4 min-h-[146px] flex flex-col justify-between transition-[background-color,border-color,box-shadow] duration-200 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#254D34] ${cardClasses}`}
                >
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={`font-mono text-sm font-semibold tabular-nums ${
                          gardenIsLight ? 'text-[#23211E]' : 'text-[#FAF3F4]'
                        }`}
                      >
                        Day {String(bp.day).padStart(2, '0')}
                      </span>
                      <span
                        className={`font-mono text-[11px] tabular-nums ${
                          gardenIsLight ? 'text-[#5E5952]' : 'text-[#D8CCD0]'
                        }`}
                      >
                        20 Qs
                      </span>
                    </div>

                    <div
                      className={`inline-flex items-center gap-1.5 text-[10px] font-semibold max-w-full ${
                        gardenIsLight ? 'text-[#5E5952]' : 'text-[#DDD2D5]'
                      }`}
                    >
                      <span
                        className={`h-1.5 w-1.5 rounded-full shrink-0 ${activeSubjectMeta.dotClass}`}
                        aria-hidden="true"
                      />
                      <span className="truncate">{phaseLabel}</span>
                    </div>

                    <p
                      className={`text-xs font-medium line-clamp-2 leading-snug ${
                        gardenIsLight ? 'text-[#23211E]' : 'text-[#F3ECEF]'
                      }`}
                    >
                      {bp.title}
                    </p>
                  </div>

                  <div
                    className={`pt-2.5 mt-2 border-t space-y-1 ${
                      gardenIsLight ? 'border-black/5' : 'border-white/12'
                    }`}
                  >
                    {status === 'Completed' && summary?.latestAttempt ? (
                      <div className="space-y-0.5">
                        <div
                          className={`flex items-center gap-1.5 text-[11px] font-semibold ${statusTextClass}`}
                        >
                          <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                          <span>Completed</span>
                        </div>
                        <p
                          className={`font-mono text-[11px] tabular-nums ${
                            gardenIsLight ? 'text-[#23211E]' : 'text-[#FAF3F4]'
                          }`}
                        >
                          {summary.latestAttempt.score.toFixed(isCds ? 2 : 1)}/
                          {summary.latestAttempt.maxScore}{' '}
                          <span className={gardenIsLight ? 'text-[#5E5952]' : 'text-[#CFC3C7]'}>
                            ·
                          </span>{' '}
                          {isCds
                            ? `${(
                                summary.latestAttempt.projectedPaperScore ??
                                summary.latestAttempt.score * 6
                              ).toFixed(0)}/100`
                            : `${summary.latestAttempt.accuracyPct}%`}
                        </p>
                        {summary.attemptCount > 1 && (
                          <p
                            className={`text-[10px] ${
                              gardenIsLight ? 'text-[#5E5952]' : 'text-[#D8CCD0]'
                            }`}
                          >
                            {summary.attemptCount} attempts · Best{' '}
                            {summary.bestScore?.toFixed(isCds ? 2 : 1)}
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
                        <p
                          className={`font-mono text-[11px] tabular-nums ${
                            gardenIsLight ? 'text-[#4A3966]' : 'text-[#E8DCF8]'
                          }`}
                        >
                          {summary?.draftAnsweredCount ?? 0}/20 answered
                        </p>
                      </div>
                    ) : (
                      <div
                        className={`flex items-center gap-1.5 text-[11px] font-medium ${statusTextClass}`}
                      >
                        <Sparkles
                          className={`w-3.5 h-3.5 shrink-0 ${
                            gardenIsLight ? 'text-[#756F67]' : 'text-[#C9BFC3]'
                          }`}
                          aria-hidden="true"
                        />
                        <span>Not started</span>
                      </div>
                    )}
                  </div>
                </button>
                </ScrollCardStaggerItem>
              );
            })}
          </VelocitySkewGrid>
        )}
      </section>

      {calendarMilestones.length >= 2 && (
        <DayMilestoneRail
          milestones={calendarMilestones}
          gardenIsLight={gardenIsLight}
          onJumpToDay={handleJumpToDay}
        />
      )}
    </div>
  );
});

