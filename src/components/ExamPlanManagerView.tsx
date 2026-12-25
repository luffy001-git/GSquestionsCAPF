import React, { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  ArrowLeft,
  ArrowRight,
  Bookmark,
  BookmarkCheck,
  CheckCircle2,
  Clock,
  Flame,
  RotateCcw,
  Search,
  ShieldAlert,
  Sparkles,
  X,
} from 'lucide-react';
import type {
  CompetitionExamSlug,
  CompetitionMockAttemptRecord,
  ExamCatalogEntryWithPool,
} from '../data/examCatalog';
import {
  EXAM_PLAN_PHASES,
  type ExamDayPlanBlueprint,
  type PlanIntensity,
} from '../data/multiExamPlans';
import type { QuestionFormatFamily } from '../data/multiExamPyqs';
import { fetchExam50DayPlan } from '../lib/apiClient';
import { AnimatedCounter, EDITORIAL_EASE } from './ScrollMotionPrimitives';

interface ExamPlanManagerViewProps {
  exams: readonly ExamCatalogEntryWithPool[];
  activeExamSlug: CompetitionExamSlug;
  onSelectExamSlug: (slug: CompetitionExamSlug) => void;
  enrolledExamSlugs: readonly CompetitionExamSlug[];
  onToggleEnroll: (slug: CompetitionExamSlug) => void;
  mockAttempts: readonly CompetitionMockAttemptRecord[];
  onStartDay: (slug: CompetitionExamSlug, day: number, intensity: PlanIntensity) => void;
  onStartQuickMock: (slug: CompetitionExamSlug) => void;
  onResetExamProgress: (slug: CompetitionExamSlug) => void;
  onOpenDedicatedCalendar?: (examId: 'capf' | 'cds', paper?: 'paper-1' | 'paper-2') => void;
  onBackToExams: () => void;
  gardenIsLight?: boolean;
}

type DayStatusFilter = 'all' | 'pending' | 'completed' | 'pyq';

const FORMAT_LABELS: Record<QuestionFormatFamily, string> = {
  'statement-reason': 'Statement I/II',
  'how-many': 'How Many',
  'multi-statement': 'Multi-Statement',
  chronology: 'Chronology',
  'match-pairs': 'Match Pairs',
  numerical: 'Numerical',
  reasoning: 'Reasoning',
  'english-usage': 'English',
  'conceptual-mcq': 'Concept MCQ',
};

export const ExamPlanManagerView: React.FC<ExamPlanManagerViewProps> = ({
  exams,
  activeExamSlug,
  onSelectExamSlug,
  enrolledExamSlugs,
  onToggleEnroll,
  mockAttempts,
  onStartDay,
  onStartQuickMock,
  onResetExamProgress,
  onOpenDedicatedCalendar,
  onBackToExams,
  gardenIsLight = true,
}) => {
  const [days, setDays] = useState<ExamDayPlanBlueprint[]>([]);
  const [curatedPyqCount, setCuratedPyqCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [phaseFilter, setPhaseFilter] = useState<0 | 1 | 2 | 3 | 4 | 5>(0);
  const [statusFilter, setStatusFilter] = useState<DayStatusFilter>('all');
  const [intensity, setIntensity] = useState<PlanIntensity>('tough');
  const [searchQuery, setSearchQuery] = useState('');
  const [confirmReset, setConfirmReset] = useState(false);

  const activeExam = useMemo(
    () => exams.find((e) => e.slug === activeExamSlug) ?? exams[0],
    [exams, activeExamSlug]
  );
  const isEnrolled = enrolledExamSlugs.includes(activeExamSlug);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    fetchExam50DayPlan(activeExamSlug, controller.signal)
      .then((data) => {
        if (controller.signal.aborted) return;
        setDays(data.days);
        setCuratedPyqCount(data.curatedPyqCount);
      })
      .catch(() => {
        // Keep previous days empty gracefully
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [activeExamSlug]);

  const progressByDay = useMemo(() => {
    const map = new Map<
      number,
      { count: number; bestScore: number; maxScore: number; lastAccuracy: number; submittedAt: string }
    >();
    for (const att of mockAttempts) {
      if (att.examSlug !== activeExamSlug || !att.planDay) continue;
      const prev = map.get(att.planDay);
      if (!prev) {
        map.set(att.planDay, {
          count: 1,
          bestScore: att.score,
          maxScore: att.maxScore,
          lastAccuracy: att.accuracyPct,
          submittedAt: att.submittedAt,
        });
      } else {
        map.set(att.planDay, {
          count: prev.count + 1,
          bestScore: Math.max(prev.bestScore, att.score),
          maxScore: att.maxScore,
          lastAccuracy: att.accuracyPct,
          submittedAt:
            new Date(att.submittedAt).getTime() >= new Date(prev.submittedAt).getTime()
              ? att.submittedAt
              : prev.submittedAt,
        });
      }
    }
    return map;
  }, [mockAttempts, activeExamSlug]);

  const completedCount = progressByDay.size;
  const completionPct = Math.round((completedCount / 50) * 100);
  const nextPendingDay = useMemo(() => {
    for (let d = 1; d <= 50; d += 1) {
      if (!progressByDay.has(d)) return d;
    }
    return 1;
  }, [progressByDay]);

  const filteredDays = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return days.filter((d) => {
      if (phaseFilter !== 0 && d.phase !== phaseFilter) return false;
      const done = progressByDay.has(d.day);
      if (statusFilter === 'pending' && done) return false;
      if (statusFilter === 'completed' && !done) return false;
      if (statusFilter === 'pyq' && d.curatedPyqCount === 0) return false;
      if (q) {
        const hay = `${d.title} ${d.phaseLabel} ${d.toughnessLabel} ${d.formatVariety.join(' ')} day ${d.day}`.toLowerCase();
        return hay.includes(q);
      }
      return true;
    });
  }, [days, phaseFilter, statusFilter, searchQuery, progressByDay]);

  return (
    <div className="space-y-6 pb-10">
      {/* Top Return & Quick Exam Switcher */}
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <button
            type="button"
            onClick={onBackToExams}
            className={`min-h-[40px] px-3.5 py-2 rounded-xl border text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
              gardenIsLight
                ? 'bg-white border-[#E6E2DA] text-[#23211E] hover:bg-[#F3F1EC]'
                : 'bg-[#1D1820]/90 border-white/15 text-[#FAF3F4] hover:bg-white/14'
            }`}
          >
            <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
            <span>All Exams Hub</span>
          </button>

          <div className="flex flex-wrap items-center gap-2">
            <motion.button
              type="button"
              whileTap={{ scale: 0.96 }}
              onClick={() => onToggleEnroll(activeExamSlug)}
              aria-pressed={isEnrolled}
              className={`min-h-[40px] px-3.5 py-2 rounded-xl border text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
                isEnrolled
                  ? 'bg-[#EBF2EC] border-[#254D34]/40 text-[#254D34]'
                  : gardenIsLight
                    ? 'bg-white border-[#E6E2DA] text-[#23211E] hover:bg-[#F3F1EC]'
                    : 'bg-white/10 border-white/16 text-[#FAF3F4] hover:bg-white/16'
              }`}
            >
              {isEnrolled ? (
                <BookmarkCheck className="w-3.5 h-3.5" aria-hidden="true" />
              ) : (
                <Bookmark className="w-3.5 h-3.5" aria-hidden="true" />
              )}
              <span>{isEnrolled ? 'Pinned in My Plans' : 'Pin to My Plans'}</span>
            </motion.button>

            {completedCount > 0 && (
              <button
                type="button"
                onClick={() => setConfirmReset(true)}
                className={`min-h-[40px] px-3 py-2 rounded-xl border text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
                  gardenIsLight
                    ? 'bg-white border-[#E6E2DA] text-[#864427] hover:bg-[#F9EFE8]'
                    : 'bg-white/8 border-white/14 text-[#F3B99E] hover:bg-[#864427]/25'
                }`}
              >
                <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Reset Plan</span>
              </button>
            )}
          </div>
        </div>

        {/* Horizontal 9-Exam Switcher Strip with shared layoutId indicator */}
        <div
          className={`flex items-center gap-1.5 overflow-x-auto p-1.5 rounded-2xl border ${
            gardenIsLight
              ? 'bg-white/95 border-[#E6E2DA]'
              : 'bg-[#1A151C]/90 border-white/14'
          }`}
          role="tablist"
          aria-label="Switch 50-Day Exam Plan"
        >
          {exams.map((ex) => {
            const active = ex.slug === activeExamSlug;
            const pinned = enrolledExamSlugs.includes(ex.slug);
            return (
              <button
                key={ex.slug}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => {
                  setPhaseFilter(0);
                  setStatusFilter('all');
                  setSearchQuery('');
                  onSelectExamSlug(ex.slug);
                }}
                className={`relative min-h-[38px] px-3.5 py-1.5 rounded-xl text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                  active
                    ? 'text-white'
                    : gardenIsLight
                      ? 'text-[#5E5952] hover:text-[#23211E]'
                      : 'text-[#D6C9CD] hover:text-white'
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="plan-exam-switcher-pill"
                    transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                    className="absolute inset-0 rounded-xl bg-[#254D34]"
                    aria-hidden="true"
                  />
                )}
                <span className="relative z-10 inline-flex items-center gap-1.5">
                  <span>{ex.shortName}</span>
                  {pinned && (
                    <span
                      className={`h-1.5 w-1.5 rounded-full ${
                        active ? 'bg-[#A8DFBA]' : 'bg-[#254D34]'
                      }`}
                      aria-hidden="true"
                    />
                  )}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Hero Summary Banner for Selected Exam's 50-Day Plan */}
      <motion.section
        key={activeExam.slug}
        initial={{ opacity: 0.72, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.28, ease: EDITORIAL_EASE }}
        className={`rounded-2xl border p-6 sm:p-8 space-y-6 ${
          gardenIsLight
            ? 'bg-white/95 border-[#E6E2DA]'
            : 'bg-[#1D1820]/92 border-white/15'
        }`}
      >
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="space-y-2 max-w-2xl">
            <p
              className={`text-xs font-medium ${
                gardenIsLight ? 'text-[#5E5952]' : 'text-[#D6C9CD]'
              }`}
            >
              {activeExam.categoryLabel} · {activeExam.body} · {activeExam.markingScheme.label}
            </p>
            <h1
              className={`font-display text-2xl sm:text-3xl font-semibold tracking-tight ${
                gardenIsLight ? 'text-[#23211E]' : 'text-[#FAF3F4]'
              }`}
            >
              {activeExam.name} — 50-Day Tough Plan
            </h1>
            <p
              className={`text-sm leading-relaxed ${
                gardenIsLight ? 'text-[#4F4B45]' : 'text-[#DDD2D5]'
              }`}
            >
              Daily {activeExam.mockQuestionCount}-question sessions calibrated with varied option
              formats, zero duplicate choices, dynamic 3PL cutoffs, and{' '}
              {curatedPyqCount > 0
                ? `${curatedPyqCount} verified official PYQ anchors rotated across the 50 days.`
                : 'high-difficulty audited questions across the complete syllabus.'}
            </p>
          </div>

          <div className="flex flex-col sm:flex-row lg:flex-col items-stretch sm:items-center lg:items-end gap-3 shrink-0">
            <motion.button
              type="button"
              whileHover={{ y: -1 }}
              whileTap={{ scale: 0.97 }}
              onClick={() => onStartDay(activeExamSlug, nextPendingDay, intensity)}
              className="min-h-[46px] px-5 py-2.5 rounded-xl bg-[#254D34] text-white text-sm font-medium hover:bg-[#1C3C28] inline-flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap shadow-sm"
            >
              <span>Start Day {String(nextPendingDay).padStart(2, '0')}</span>
              <ArrowRight className="w-4 h-4" aria-hidden="true" />
            </motion.button>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => onStartQuickMock(activeExamSlug)}
                className={`min-h-[38px] px-3.5 py-1.5 rounded-xl border text-xs font-medium cursor-pointer whitespace-nowrap ${
                  gardenIsLight
                    ? 'bg-[#FAF9F6] border-[#E6E2DA] text-[#23211E] hover:bg-[#F3F1EC]'
                    : 'bg-white/10 border-white/16 text-[#FAF3F4] hover:bg-white/16'
                }`}
              >
                Random Mock Set
              </button>
              {activeExam.dedicatedExamId && onOpenDedicatedCalendar && (
                <button
                  type="button"
                  onClick={() => onOpenDedicatedCalendar(activeExam.dedicatedExamId!, 'paper-1')}
                  className={`min-h-[38px] px-3.5 py-1.5 rounded-xl border text-xs font-medium cursor-pointer whitespace-nowrap ${
                    gardenIsLight
                      ? 'bg-white border-[#E6E2DA] text-[#264962] hover:bg-[#F3F1EC]'
                      : 'bg-white/8 border-white/14 text-[#BDD9EE] hover:bg-white/14'
                  }`}
                >
                  Open Full Subject Calendar
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Animated Progress Strip + Intensity Switcher */}
        <div
          className={`pt-5 border-t flex flex-col md:flex-row md:items-center justify-between gap-4 ${
            gardenIsLight ? 'border-[#ECE8DF]' : 'border-white/12'
          }`}
        >
          <div className="flex-1 space-y-2">
            <div className="flex items-center justify-between text-xs font-mono tabular-nums">
              <span className={gardenIsLight ? 'text-[#23211E] font-medium' : 'text-[#FAF3F4] font-medium'}>
                <AnimatedCounter value={completedCount} /> / 50 Days Completed ({completionPct}%)
              </span>
              <span className={gardenIsLight ? 'text-[#5E5952]' : 'text-[#D6C9CD]'}>
                {activeExam.mockQuestionCount * 50} Total Scheduled Qs
              </span>
            </div>
            <div
              className={`h-2.5 w-full rounded-full overflow-hidden ${
                gardenIsLight ? 'bg-[#F0ECE4]' : 'bg-white/10'
              }`}
              role="progressbar"
              aria-valuenow={completionPct}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-label={`${activeExam.name} 50-day plan progress`}
            >
              <motion.div
                initial={{ width: 0 }}
                animate={{ width: `${completionPct}%` }}
                transition={{ duration: 0.65, ease: EDITORIAL_EASE }}
                className="h-full rounded-full bg-gradient-to-r from-[#254D34] to-[#3B7A54]"
              />
            </div>
          </div>

          {/* Tough vs Balanced Toggle */}
          <div
            className={`inline-flex items-center gap-1 p-1 rounded-xl border shrink-0 ${
              gardenIsLight
                ? 'bg-[#FAF9F6] border-[#E6E2DA]'
                : 'bg-white/8 border-white/14'
            }`}
            role="radiogroup"
            aria-label="Daily question toughness"
          >
            {(
              [
                { id: 'tough', label: 'Exam-Hard', icon: Flame },
                { id: 'standard', label: 'Balanced', icon: Sparkles },
              ] as const
            ).map((opt) => {
              const active = intensity === opt.id;
              const Icon = opt.icon;
              return (
                <button
                  key={opt.id}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  onClick={() => setIntensity(opt.id)}
                  className={`relative min-h-[34px] px-3 py-1 rounded-lg text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap ${
                    active
                      ? 'text-white'
                      : gardenIsLight
                        ? 'text-[#5E5952] hover:text-[#23211E]'
                        : 'text-[#D6C9CD] hover:text-white'
                  }`}
                >
                  {active && (
                    <motion.span
                      layoutId="plan-intensity-pill"
                      transition={{ type: 'spring', stiffness: 450, damping: 32 }}
                      className={`absolute inset-0 rounded-lg ${
                        opt.id === 'tough' ? 'bg-[#864427]' : 'bg-[#264962]'
                      }`}
                      aria-hidden="true"
                    />
                  )}
                  <Icon className="relative z-10 w-3.5 h-3.5" aria-hidden="true" />
                  <span className="relative z-10">{opt.label}</span>
                </button>
              );
            })}
          </div>
        </div>
      </motion.section>

      {/* Phase Tabs + Status Filter + Search */}
      <div
        className={`rounded-2xl border p-4 space-y-3 ${
          gardenIsLight
            ? 'bg-white/95 border-[#E6E2DA]'
            : 'bg-[#1A151C]/90 border-white/14'
        }`}
      >
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1" role="tablist" aria-label="Filter by phase">
          <button
            type="button"
            role="tab"
            aria-selected={phaseFilter === 0}
            onClick={() => setPhaseFilter(0)}
            className={`relative min-h-[36px] px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer ${
              phaseFilter === 0
                ? gardenIsLight
                  ? 'bg-[#23211E] text-white'
                  : 'bg-[#FAF3F4] text-[#23211E]'
                : gardenIsLight
                  ? 'bg-[#F3F1EC] text-[#5E5952] hover:text-[#23211E]'
                  : 'bg-white/10 text-[#D6C9CD] hover:text-white'
            }`}
          >
            All 50 Days
          </button>
          {EXAM_PLAN_PHASES.map((ph) => {
            const active = phaseFilter === ph.phase;
            return (
              <button
                key={ph.phase}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setPhaseFilter(ph.phase)}
                className={`min-h-[36px] px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer ${
                  active
                    ? gardenIsLight
                      ? 'bg-[#23211E] text-white'
                      : 'bg-[#FAF3F4] text-[#23211E]'
                    : gardenIsLight
                      ? 'bg-[#F3F1EC] text-[#5E5952] hover:text-[#23211E]'
                      : 'bg-white/10 text-[#D6C9CD] hover:text-white'
                }`}
              >
                {ph.label} ({ph.range[0]}–{ph.range[1]})
              </button>
            );
          })}
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                { id: 'all', label: 'All' },
                { id: 'pending', label: 'Pending' },
                { id: 'completed', label: 'Completed' },
                { id: 'pyq', label: 'With Official PYQs' },
              ] as const
            ).map((st) => (
              <button
                key={st.id}
                type="button"
                onClick={() => setStatusFilter(st.id)}
                className={`min-h-[32px] px-2.5 py-1 rounded-lg text-xs font-medium cursor-pointer border ${
                  statusFilter === st.id
                    ? 'bg-[#EBF2EC] border-[#254D34]/40 text-[#254D34]'
                    : gardenIsLight
                      ? 'bg-white border-[#E6E2DA] text-[#5E5952] hover:text-[#23211E]'
                      : 'bg-white/5 border-white/14 text-[#D6C9CD] hover:text-white'
                }`}
              >
                {st.label}
              </button>
            ))}
          </div>

          <div className="relative w-full sm:w-64">
            <Search
              className="w-3.5 h-3.5 text-[#5E5952] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Find day, format, or topic…"
              aria-label="Search 50-day plan"
              className={`w-full min-h-[36px] pl-8 pr-8 py-1.5 rounded-lg border text-xs focus:outline-none focus-visible:ring-2 focus-visible:ring-[#254D34] ${
                gardenIsLight
                  ? 'bg-[#FAF9F6] border-[#E6E2DA] text-[#23211E]'
                  : 'bg-white/10 border-white/16 text-[#FAF3F4] placeholder:text-[#D6C9CD]/70'
              }`}
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="Clear day search"
                className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-[#5E5952] cursor-pointer"
              >
                <X className="w-3 h-3" aria-hidden="true" />
              </button>
            )}
          </div>
        </div>
      </div>

      {/* 50-Day Grid */}
      {loading ? (
        <div
          className={`rounded-2xl border p-12 text-center text-sm ${
            gardenIsLight
              ? 'bg-white/95 border-[#E6E2DA] text-[#5E5952]'
              : 'bg-[#1D1820]/90 border-white/14 text-[#DDD2D5]'
          }`}
        >
          Building 50-day schedule for {activeExam.shortName}…
        </div>
      ) : filteredDays.length === 0 ? (
        <div
          className={`rounded-2xl border p-10 text-center space-y-3 ${
            gardenIsLight
              ? 'bg-white/95 border-[#E6E2DA]'
              : 'bg-[#1D1820]/90 border-white/14'
          }`}
        >
          <p className={`text-sm ${gardenIsLight ? 'text-[#5E5952]' : 'text-[#DDD2D5]'}`}>
            No days match this filter.
          </p>
          <button
            type="button"
            onClick={() => {
              setPhaseFilter(0);
              setStatusFilter('all');
              setSearchQuery('');
            }}
            className="min-h-[38px] px-4 py-1.5 rounded-xl bg-[#254D34] text-white text-xs font-medium cursor-pointer"
          >
            Show all 50 days
          </button>
        </div>
      ) : (
        <motion.div
          key={`${activeExamSlug}-${phaseFilter}-${statusFilter}-${searchQuery.trim().toLowerCase()}`}
          initial={{ opacity: 0.7, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.22, ease: EDITORIAL_EASE }}
          className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 items-stretch"
        >
          {filteredDays.map((item) => {
            const stat = progressByDay.get(item.day);
            const isDone = Boolean(stat);
            const isMilestone = item.day % 10 === 0;
            return (
              <article
                key={`${activeExamSlug}-d${item.day}`}
                className={`rounded-2xl border p-4 sm:p-5 flex flex-col justify-between gap-4 transition-[transform,border-color,background-color] duration-200 hover:-translate-y-0.5 ${
                    isDone
                      ? gardenIsLight
                        ? 'bg-[#F4F8F5] border-[#B8D2C0]'
                        : 'bg-[#18241C]/92 border-[#A8DFBA]/35'
                      : isMilestone
                        ? gardenIsLight
                          ? 'bg-[#FFFDF7] border-[#E7D4A3]'
                          : 'bg-[#241E15]/92 border-[#F59E0B]/40'
                        : gardenIsLight
                          ? 'bg-white/95 border-[#E6E2DA] hover:border-[#C9C2B6]'
                          : 'bg-[#1D1820]/90 border-white/14 hover:border-white/25'
                  }`}
                >
                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-mono font-semibold tabular-nums inline-flex items-center gap-1.5">
                        {isDone && (
                          <CheckCircle2
                            className={`w-3.5 h-3.5 ${
                              gardenIsLight ? 'text-[#254D34]' : 'text-[#A8DFBA]'
                            }`}
                            aria-hidden="true"
                          />
                        )}
                        <span className={gardenIsLight ? 'text-[#23211E]' : 'text-[#FAF3F4]'}>
                          Day {String(item.day).padStart(2, '0')}
                        </span>
                      </span>
                      <span
                        className={`text-[11px] font-medium ${
                          isMilestone
                            ? gardenIsLight
                              ? 'text-[#92400E]'
                              : 'text-[#FCD34D]'
                            : item.toughnessLabel === 'High-Yield PYQ'
                              ? gardenIsLight
                                ? 'text-[#864427]'
                                : 'text-[#F3B99E]'
                              : gardenIsLight
                                ? 'text-[#5E5952]'
                                : 'text-[#D6C9CD]'
                        }`}
                      >
                        {item.toughnessLabel}
                      </span>
                    </div>

                    <h3
                      className={`font-display text-[15px] font-semibold leading-snug ${
                        gardenIsLight ? 'text-[#23211E]' : 'text-[#FAF3F4]'
                      }`}
                    >
                      {item.title.replace(/^Day \d+\s*·\s*/, '')}
                    </h3>

                    <div
                      className={`flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] font-mono tabular-nums ${
                        gardenIsLight ? 'text-[#5E5952]' : 'text-[#D6C9CD]'
                      }`}
                    >
                      <span>{item.questionCount} Qs</span>
                      <span aria-hidden="true">·</span>
                      <span className="inline-flex items-center gap-1">
                        <Clock className="w-3 h-3" aria-hidden="true" />
                        {item.durationMin}m
                      </span>
                      {item.curatedPyqCount > 0 && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span
                            className={
                              gardenIsLight ? 'text-[#864427] font-semibold' : 'text-[#F3B99E] font-semibold'
                            }
                          >
                            {item.curatedPyqCount} Official PYQ{item.curatedPyqCount === 1 ? '' : 's'}
                          </span>
                        </>
                      )}
                    </div>

                    <p
                      className={`text-[11px] leading-relaxed ${
                        gardenIsLight ? 'text-[#6E685F]' : 'text-[#C8BBC0]'
                      }`}
                    >
                      Formats:{' '}
                      {item.formatVariety
                        .slice(0, 4)
                        .map((f) => FORMAT_LABELS[f] ?? f)
                        .join(' · ')}
                    </p>
                  </div>

                  <div className="space-y-2 pt-2 border-t border-[#E6E2DA]/60">
                    {stat && (
                      <p
                        className={`text-[11px] font-mono tabular-nums ${
                          gardenIsLight ? 'text-[#254D34]' : 'text-[#A8DFBA]'
                        }`}
                      >
                        Best {stat.bestScore.toFixed(2)}/{stat.maxScore.toFixed(0)} · Acc{' '}
                        {stat.lastAccuracy}% · {stat.count} run{stat.count === 1 ? '' : 's'}
                      </p>
                    )}
                    <motion.button
                      type="button"
                      whileTap={{ scale: 0.97 }}
                      onClick={() => onStartDay(activeExamSlug, item.day, intensity)}
                      className={`w-full min-h-[38px] px-3.5 py-1.5 rounded-xl text-xs font-medium inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
                        isDone
                          ? gardenIsLight
                            ? 'bg-white border border-[#254D34]/35 text-[#254D34] hover:bg-[#EBF2EC]'
                            : 'bg-white/10 border border-[#A8DFBA]/40 text-[#A8DFBA] hover:bg-white/16'
                          : 'bg-[#254D34] text-white hover:bg-[#1C3C28]'
                      }`}
                    >
                      <span>{isDone ? `Retake Day ${item.day}` : `Start Day ${item.day}`}</span>
                      <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                    </motion.button>
                  </div>
              </article>
            );
          })}
        </motion.div>
      )}

      {/* Confirm Reset Dialog */}
      <AnimatePresence>
        {confirmReset && (
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-labelledby="reset-plan-title"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 bg-black/45 backdrop-blur-xs flex items-center justify-center p-4"
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 10 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 6 }}
              transition={{ duration: 0.2, ease: EDITORIAL_EASE }}
              className="w-full max-w-sm rounded-2xl bg-white border border-[#E6E2DA] p-6 space-y-4 shadow-xl"
            >
              <div className="flex items-start gap-3">
                <ShieldAlert className="w-5 h-5 text-[#864427] shrink-0 mt-0.5" aria-hidden="true" />
                <div className="space-y-1">
                  <h2 id="reset-plan-title" className="font-display text-lg font-semibold text-[#23211E]">
                    Reset {activeExam.shortName} Plan?
                  </h2>
                  <p className="text-xs leading-relaxed text-[#5E5952]">
                    This clears your {completedCount} completed day record{completedCount === 1 ? '' : 's'} for{' '}
                    {activeExam.name} so you can restart from Day 1. Other exams are not affected.
                  </p>
                </div>
              </div>
              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setConfirmReset(false)}
                  className="min-h-[38px] px-4 py-1.5 rounded-xl border border-[#E6E2DA] text-xs font-medium text-[#23211E] hover:bg-[#F3F1EC] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onResetExamProgress(activeExamSlug);
                    setConfirmReset(false);
                  }}
                  className="min-h-[38px] px-4 py-1.5 rounded-xl bg-[#864427] text-white text-xs font-medium hover:bg-[#6E361E] cursor-pointer"
                >
                  Reset Progress
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};
