import React, { useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  ArrowRight,
  Bookmark,
  BookmarkCheck,
  BookOpen,
  CalendarDays,
  Clock,
  Search,
  X,
} from 'lucide-react';
import { getSubjectMeta } from '../data/subjects';
import {
  EXAM_CATEGORIES,
  filterExamCatalog,
  type CompetitionExamSlug,
  type CompetitionMockAttemptRecord,
  type ExamCatalogEntryWithPool,
  type ExamCategory,
} from '../data/examCatalog';
import { AnimatedCounter, EDITORIAL_EASE } from './ScrollMotionPrimitives';

interface ExamsHubViewProps {
  exams: readonly ExamCatalogEntryWithPool[];
  totalVerifiedQuestions: number;
  curatedPyqTotal?: number;
  loading?: boolean;
  mockAttempts: readonly CompetitionMockAttemptRecord[];
  capfAttemptCount: number;
  cdsAttemptCount: number;
  enrolledExamSlugs?: readonly CompetitionExamSlug[];
  onToggleEnroll?: (slug: CompetitionExamSlug) => void;
  onOpenPlan?: (slug: CompetitionExamSlug) => void;
  onStartMock: (examSlug: CompetitionExamSlug) => void;
  onOpenDedicatedExam: (examId: 'capf' | 'cds', paper?: 'paper-1' | 'paper-2') => void;
  gardenIsLight?: boolean;
}

export const ExamsHubView: React.FC<ExamsHubViewProps> = ({
  exams,
  totalVerifiedQuestions,
  curatedPyqTotal = 0,
  loading = false,
  mockAttempts,
  capfAttemptCount,
  cdsAttemptCount,
  enrolledExamSlugs = [],
  onToggleEnroll,
  onOpenPlan,
  onStartMock,
  onOpenDedicatedExam,
  gardenIsLight = true,
}) => {
  const [category, setCategory] = useState<ExamCategory>('all');
  const [query, setQuery] = useState('');

  const attemptsByExam = useMemo(() => {
    const map = new Map<
      CompetitionExamSlug,
      {
        count: number;
        bestScore: number;
        maxScore: number;
        lastSubmittedAt: string;
        completedDays: Set<number>;
      }
    >();
    for (const att of mockAttempts) {
      const prev = map.get(att.examSlug);
      const currMs = new Date(att.submittedAt).getTime();
      const prevMs = prev ? new Date(prev.lastSubmittedAt).getTime() : Number.NEGATIVE_INFINITY;
      if (!prev) {
        const days = new Set<number>();
        if (att.planDay && att.planDay >= 1 && att.planDay <= 50) days.add(att.planDay);
        map.set(att.examSlug, {
          count: 1,
          bestScore: att.score,
          maxScore: att.maxScore,
          lastSubmittedAt: att.submittedAt,
          completedDays: days,
        });
      } else {
        if (att.planDay && att.planDay >= 1 && att.planDay <= 50) {
          prev.completedDays.add(att.planDay);
        }
        map.set(att.examSlug, {
          count: prev.count + 1,
          bestScore: Math.max(prev.bestScore, att.score),
          maxScore: att.maxScore,
          lastSubmittedAt:
            Number.isFinite(currMs) && (!Number.isFinite(prevMs) || currMs >= prevMs)
              ? att.submittedAt
              : prev.lastSubmittedAt,
          completedDays: prev.completedDays,
        });
      }
    }
    return map;
  }, [mockAttempts]);

  const enrolledSet = useMemo(() => new Set(enrolledExamSlugs), [enrolledExamSlugs]);
  const enrolledExams = useMemo(
    () => exams.filter((e) => enrolledSet.has(e.slug)),
    [exams, enrolledSet]
  );

  const categoryCounts = useMemo(() => {
    const counts: Record<ExamCategory, number> = {
      all: exams.length,
      defence: 0,
      upsc: 0,
      ssc: 0,
      railways: 0,
      'state-psc': 0,
    };
    for (const exam of exams) {
      counts[exam.category] += 1;
    }
    return counts;
  }, [exams]);

  const filteredExams = useMemo(
    () => filterExamCatalog(exams, { category, query }),
    [exams, category, query]
  );

  const dedicatedExams = useMemo(
    () => filteredExams.filter((e) => e.coverageMode === 'dedicated-bank'),
    [filteredExams]
  );
  const sharedMockExams = useMemo(
    () => filteredExams.filter((e) => e.coverageMode === 'shared-syllabus'),
    [filteredExams]
  );

  const totalAttemptsAcrossPlatform = capfAttemptCount + cdsAttemptCount + mockAttempts.length;

  const formatLastDate = (iso: string) => {
    const d = new Date(iso);
    return Number.isFinite(d.getTime()) ? d.toLocaleDateString() : null;
  };

  const renderExamCard = (
    exam: ExamCatalogEntryWithPool,
    opts?: { wide?: boolean; index?: number }
  ) => {
    const isWide = Boolean(opts?.wide);
    const cardIdx = opts?.index ?? 0;
    const stats = attemptsByExam.get(exam.slug);
    const completedDays = stats?.completedDays.size ?? 0;
    const dayFraction = Math.min(1, completedDays / 50);
    const isPinned = enrolledSet.has(exam.slug);
    const isDedicatedCapf = exam.dedicatedExamId === 'capf';
    const isDedicatedCds = exam.dedicatedExamId === 'cds';
    const recordedCount = isDedicatedCapf
      ? capfAttemptCount + (stats?.count ?? 0)
      : isDedicatedCds
        ? cdsAttemptCount + (stats?.count ?? 0)
        : (stats?.count ?? 0);
    const lastDate = stats ? formatLastDate(stats.lastSubmittedAt) : null;
    const subjectLine = exam.subjects.map((s) => getSubjectMeta(s).shortName).join(' · ');

    return (
      <motion.article
        key={exam.slug}
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{
          duration: 0.22,
          delay: Math.min(cardIdx * 0.03, 0.16),
          ease: EDITORIAL_EASE,
        }}
        className={`rounded-2xl border p-5 sm:p-6 flex flex-col justify-between gap-5 transition-[transform,border-color,background-color] duration-200 hover:-translate-y-0.5 ${
          isWide ? 'md:col-span-2 lg:col-span-3 lg:flex-row lg:items-center lg:gap-8' : ''
        } ${
          gardenIsLight
            ? 'bg-white/95 border-[#E6E2DA] hover:border-[#C9C2B6]'
            : 'bg-[#1D1820]/92 border-white/14 hover:border-white/25'
        }`}
      >
        <div className={isWide ? 'space-y-3 lg:flex-1 min-w-0' : 'space-y-3'}>
          {/* Quiet 1-line text kicker + Pin action */}
          <div className="flex items-start justify-between gap-2">
            <div
              className={`flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs ${
                gardenIsLight ? 'text-[#5E5952]' : 'text-[#D6C9CD]'
              }`}
            >
              <span
                className="font-medium"
                style={{ color: gardenIsLight ? exam.accentHex : undefined }}
              >
                {exam.categoryLabel}
              </span>
              <span aria-hidden="true">·</span>
              <span>{exam.body}</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums">
                {exam.questionPoolCount.toLocaleString()} Qs
              </span>
            </div>

            {onToggleEnroll && (
              <motion.button
                whileTap={{ scale: 0.88 }}
                type="button"
                onClick={() => onToggleEnroll(exam.slug)}
                aria-pressed={isPinned}
                aria-label={isPinned ? `Unpin ${exam.name} from My Active Plans` : `Pin ${exam.name} to My Active Plans`}
                title={isPinned ? 'Pinned to My Active Plans' : 'Pin to My Active Plans'}
                className={`w-8 h-8 -mt-1 -mr-1 rounded-lg border inline-flex items-center justify-center shrink-0 cursor-pointer transition-colors ${
                  isPinned
                    ? gardenIsLight
                      ? 'bg-[#EBF2EC] border-[#C8DACB] text-[#254D34]'
                      : 'bg-[#254D34]/45 border-[#A8DFBA]/45 text-[#C2F0D1]'
                    : gardenIsLight
                      ? 'bg-transparent border-transparent text-[#787269] hover:bg-[#F3F1EC] hover:text-[#23211E]'
                      : 'bg-transparent border-transparent text-[#D6C9CD]/75 hover:bg-white/10 hover:text-white'
                }`}
              >
                {isPinned ? (
                  <BookmarkCheck className="w-4 h-4" aria-hidden="true" />
                ) : (
                  <Bookmark className="w-4 h-4" aria-hidden="true" />
                )}
              </motion.button>
            )}
          </div>

          <div className="space-y-1.5">
            <h3
              className={`font-display text-lg sm:text-xl font-semibold tracking-tight leading-snug ${
                gardenIsLight ? 'text-[#23211E]' : 'text-[#FAF3F4]'
              }`}
            >
              {exam.name}
            </h3>
            <p
              className={`text-sm leading-relaxed ${
                gardenIsLight ? 'text-[#4F4B45]' : 'text-[#DDD2D5]'
              }`}
            >
              {exam.description}
            </p>
          </div>

          <div
            className={`pt-3 border-t space-y-1.5 text-xs ${
              gardenIsLight ? 'border-[#F0ECE4] text-[#5E5952]' : 'border-white/10 text-[#D6C9CD]'
            }`}
          >
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 font-mono tabular-nums">
              <span className="inline-flex items-center gap-1">
                <BookOpen className="w-3.5 h-3.5" aria-hidden="true" />
                {exam.mockQuestionCount} Qs/day
              </span>
              <span aria-hidden="true">·</span>
              <span className="inline-flex items-center gap-1">
                <Clock className="w-3.5 h-3.5" aria-hidden="true" />
                {exam.mockDurationMin} min
              </span>
              <span aria-hidden="true">·</span>
              <span>
                +{exam.markingScheme.positiveMarks.toFixed(exam.markingScheme.positiveMarks % 1 === 0 ? 0 : 2)}{' '}
                / −{exam.markingScheme.negativePenalty.toFixed(2)}
              </span>
            </div>
            <p className="leading-relaxed truncate" title={subjectLine}>
              {subjectLine}
            </p>
          </div>
        </div>

        <div className={isWide ? 'space-y-3 pt-1 lg:w-[340px] shrink-0' : 'space-y-3 pt-1'}>
          {/* 50-Day Plan Completion Bar */}
          <div className="space-y-1.5">
            <div
              className={`flex items-center justify-between gap-2 text-xs font-mono tabular-nums ${
                gardenIsLight ? 'text-[#5E5952]' : 'text-[#D6C9CD]'
              }`}
            >
              <span>
                50-Day Plan:{' '}
                <strong className={gardenIsLight ? 'text-[#23211E]' : 'text-[#FAF3F4]'}>
                  {completedDays}/50
                </strong>
                {recordedCount > 0 ? ` · ${recordedCount} run${recordedCount === 1 ? '' : 's'}` : ''}
              </span>
              {lastDate && <span className="truncate">Last {lastDate}</span>}
            </div>
            <div
              className={`h-1.5 w-full rounded-full overflow-hidden ${
                gardenIsLight ? 'bg-[#EFECE6]' : 'bg-white/12'
              }`}
              aria-hidden="true"
            >
              <motion.div
                className={`h-full w-full rounded-full ${
                  gardenIsLight ? 'bg-[#254D34]' : 'bg-[#A8DFBA]'
                }`}
                style={{ transformOrigin: 'left center' }}
                initial={{ scaleX: 0 }}
                animate={{ scaleX: dayFraction }}
                transition={{ duration: 0.45, ease: EDITORIAL_EASE }}
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {onOpenPlan ? (
              <motion.button
                whileTap={{ scale: 0.97 }}
                type="button"
                onClick={() => onOpenPlan(exam.slug)}
                className="flex-1 min-w-[140px] min-h-[42px] px-3.5 py-2 rounded-xl bg-[#254D34] text-white text-xs sm:text-sm font-medium hover:bg-[#1C3C28] inline-flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap transition-colors"
              >
                <CalendarDays className="w-4 h-4" aria-hidden="true" />
                <span>50-Day Plan</span>
              </motion.button>
            ) : null}

            <motion.button
              whileTap={{ scale: 0.97 }}
              type="button"
              onClick={() => onStartMock(exam.slug)}
              className={`${
                onOpenPlan
                  ? `min-h-[42px] px-3.5 py-2 rounded-xl border text-xs font-medium inline-flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap transition-colors ${
                      gardenIsLight
                        ? 'bg-[#FAF9F6] border-[#E6E2DA] text-[#23211E] hover:bg-[#F3F1EC]'
                        : 'bg-white/10 border-white/18 text-[#FAF3F4] hover:bg-white/18'
                    }`
                  : 'flex-1 min-w-[148px] min-h-[42px] px-4 py-2 rounded-xl bg-[#254D34] text-white text-xs sm:text-sm font-medium hover:bg-[#1C3C28] inline-flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap transition-colors'
              }`}
            >
              <span>{onOpenPlan ? 'Quick Mock' : 'Start Mock Test'}</span>
              <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
            </motion.button>

            {exam.dedicatedExamId && (
              <button
                type="button"
                onClick={() => onOpenDedicatedExam(exam.dedicatedExamId!, 'paper-1')}
                className={`min-h-[42px] px-3 py-2 rounded-xl border text-xs font-medium cursor-pointer whitespace-nowrap transition-colors ${
                  gardenIsLight
                    ? 'bg-white border-[#E6E2DA] text-[#5E5952] hover:text-[#23211E] hover:bg-[#F3F1EC]'
                    : 'bg-white/6 border-white/14 text-[#DDD2D5] hover:bg-white/14'
                }`}
              >
                {exam.hasDescriptivePaper ? 'Paper I Bank' : 'Subject Bank'}
              </button>
            )}

            {exam.hasDescriptivePaper && (
              <button
                type="button"
                onClick={() => onOpenDedicatedExam('capf', 'paper-2')}
                className={`min-h-[42px] px-3 py-2 rounded-xl border text-xs font-medium cursor-pointer whitespace-nowrap transition-colors ${
                  gardenIsLight
                    ? 'bg-white border-[#E6E2DA] text-[#264962] hover:bg-[#F3F1EC]'
                    : 'bg-white/8 border-white/15 text-[#BDD9EE] hover:bg-white/14'
                }`}
              >
                Paper II
              </button>
            )}
          </div>
        </div>
      </motion.article>
    );
  };

  return (
    <div className="space-y-8 pb-8">
      {/* Hero Banner */}
      <section
        className={`rounded-2xl border p-6 sm:p-8 space-y-6 ${
          gardenIsLight
            ? 'bg-white/92 border-[#E6E2DA]'
            : 'bg-[#1A151C]/88 border-white/15'
        }`}
      >
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-5">
          <div className="space-y-2 max-w-2xl">
            <p
              className={`text-xs font-medium ${
                gardenIsLight ? 'text-[#5E5952]' : 'text-[#D6C9CD]'
              }`}
            >
              Multi-Exam Test Window · Server-Verified Marking Schemes
            </p>
            <h1
              className={`font-display text-2xl sm:text-4xl font-semibold tracking-tight leading-tight text-balance ${
                gardenIsLight ? 'text-[#23211E]' : 'text-[#FAF3F4]'
              }`}
            >
              Competitive Exam Test Series
            </h1>
            <p
              className={`text-sm sm:text-base leading-relaxed ${
                gardenIsLight ? 'text-[#4F4B45]' : 'text-[#DDD2D5]'
              }`}
            >
              Every exam ships its own tough 50-day plan with diverse question formats,
              distinct answer options, and verified official PYQs
              {curatedPyqTotal > 0 ? ` (${curatedPyqTotal} curated multi-exam PYQs added)` : ''}.
              Pin your active exams below and track completion day by day.
            </p>
          </div>

          <div className="grid grid-cols-3 gap-4 sm:gap-6 shrink-0 pt-2 lg:pt-0">
            <div>
              <p className={`text-xs ${gardenIsLight ? 'text-[#5E5952]' : 'text-[#D6C9CD]'}`}>
                Live Exams
              </p>
              <p
                className={`font-mono text-xl sm:text-2xl font-semibold tabular-nums ${
                  gardenIsLight ? 'text-[#254D34]' : 'text-[#A8DFBA]'
                }`}
              >
                <AnimatedCounter value={exams.length} />
              </p>
            </div>
            <div>
              <p className={`text-xs ${gardenIsLight ? 'text-[#5E5952]' : 'text-[#D6C9CD]'}`}>
                Question Bank
              </p>
              <p
                className={`font-mono text-xl sm:text-2xl font-semibold tabular-nums ${
                  gardenIsLight ? 'text-[#23211E]' : 'text-[#FAF3F4]'
                }`}
              >
                {totalVerifiedQuestions.toLocaleString()}
              </p>
            </div>
            <div>
              <p className={`text-xs ${gardenIsLight ? 'text-[#5E5952]' : 'text-[#D6C9CD]'}`}>
                Your Attempts
              </p>
              <p
                className={`font-mono text-xl sm:text-2xl font-semibold tabular-nums ${
                  gardenIsLight ? 'text-[#264962]' : 'text-[#BDD9EE]'
                }`}
              >
                <AnimatedCounter value={totalAttemptsAcrossPlatform} />
              </p>
            </div>
          </div>
        </div>

        {/* Search + Category Filter Bar */}
        <div
          className={`pt-5 border-t flex flex-col md:flex-row md:items-center justify-between gap-3 ${
            gardenIsLight ? 'border-[#ECE8DF]' : 'border-white/12'
          }`}
        >
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1 md:pb-0" role="tablist" aria-label="Filter exams by category">
            {EXAM_CATEGORIES.map((cat) => {
              const active = category === cat.id;
              return (
                <button
                  key={cat.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setCategory(cat.id)}
                  className={`relative min-h-[38px] px-3.5 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                    active
                      ? gardenIsLight
                        ? 'text-white'
                        : 'text-[#23211E]'
                      : gardenIsLight
                        ? 'bg-[#F3F1EC] text-[#5E5952] hover:text-[#23211E]'
                        : 'bg-white/10 text-[#DDD2D5] hover:text-white'
                  }`}
                >
                  {active && (
                    <motion.span
                      layoutId="hub-cat-pill"
                      aria-hidden="true"
                      transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                      className={`absolute inset-0 rounded-lg ${
                        gardenIsLight ? 'bg-[#23211E]' : 'bg-[#FAF3F4]'
                      }`}
                    />
                  )}
                  <span className="relative z-10">
                    {cat.label}{' '}
                    <span className="font-mono tabular-nums opacity-75">
                      ({categoryCounts[cat.id]})
                    </span>
                  </span>
                </button>
              );
            })}
          </div>

          <div className="relative w-full md:w-72 shrink-0">
            <Search
              className="w-4 h-4 text-[#5E5952] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search exam, body, or subject…"
              aria-label="Search competitive exams"
              className={`w-full min-h-[40px] pl-9 pr-9 py-2 rounded-xl border text-sm focus:outline-none focus-visible:ring-2 focus-visible:ring-[#254D34] ${
                gardenIsLight
                  ? 'bg-[#FAF9F6] border-[#E6E2DA] text-[#23211E] placeholder:text-[#787269]'
                  : 'bg-white/10 border-white/18 text-[#FAF3F4] placeholder:text-[#D6C9CD]/70'
              }`}
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery('')}
                aria-label="Clear search"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-[#5E5952] hover:text-[#23211E] cursor-pointer"
              >
                <X className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            )}
          </div>
        </div>
      </section>

      {/* Pinned / Active 50-Day Plans Strip */}
      <AnimatePresence initial={false}>
        {enrolledExams.length > 0 && onOpenPlan && (
          <motion.section
            key="active-plans-strip"
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.24, ease: EDITORIAL_EASE }}
            aria-labelledby="my-active-plans-heading"
            className={`rounded-2xl border p-5 space-y-3.5 ${
              gardenIsLight
                ? 'bg-[#F7F9F7]/96 border-[#D8E3DA]'
                : 'bg-[#16201A]/95 border-[#A8DFBA]/28'
            }`}
          >
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h2
                id="my-active-plans-heading"
                className={`font-display text-lg font-semibold tracking-tight ${
                  gardenIsLight ? 'text-[#1D3E2A]' : 'text-[#FAF3F4]'
                }`}
              >
                My Active 50-Day Plans ({enrolledExams.length})
              </h2>
              <p className={`text-xs ${gardenIsLight ? 'text-[#4F6356]' : 'text-[#C2F0D1]/85'}`}>
                Quick jump to your pinned exam schedules
              </p>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {enrolledExams.map((exam) => {
                const completed = attemptsByExam.get(exam.slug)?.completedDays.size ?? 0;
                const pct = Math.min(100, Math.round((completed / 50) * 100));
                return (
                  <button
                    key={exam.slug}
                    type="button"
                    onClick={() => onOpenPlan(exam.slug)}
                    className={`rounded-xl border p-3.5 text-left transition-colors cursor-pointer flex items-center justify-between gap-3 ${
                      gardenIsLight
                        ? 'bg-white border-[#DDE4DE] hover:border-[#254D34]'
                        : 'bg-[#1D1820]/90 border-white/14 hover:border-[#A8DFBA]/55'
                    }`}
                  >
                    <div className="min-w-0 flex-1 space-y-1.5">
                      <p
                        className={`text-sm font-semibold truncate ${
                          gardenIsLight ? 'text-[#23211E]' : 'text-[#FAF3F4]'
                        }`}
                      >
                        {exam.shortName}
                      </p>
                      <div className="flex items-center gap-2">
                        <div
                          className={`flex-1 h-1.5 rounded-full overflow-hidden ${
                            gardenIsLight ? 'bg-[#ECEAE4]' : 'bg-white/12'
                          }`}
                        >
                          <div
                            className={`h-full rounded-full ${
                              gardenIsLight ? 'bg-[#254D34]' : 'bg-[#A8DFBA]'
                            }`}
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                        <span
                          className={`font-mono text-[11px] tabular-nums shrink-0 ${
                            gardenIsLight ? 'text-[#5E5952]' : 'text-[#D6C9CD]'
                          }`}
                        >
                          {completed}/50d
                        </span>
                      </div>
                    </div>
                    <ArrowRight
                      className={`w-4 h-4 shrink-0 ${
                        gardenIsLight ? 'text-[#254D34]' : 'text-[#A8DFBA]'
                      }`}
                      aria-hidden="true"
                    />
                  </button>
                );
              })}
            </div>
          </motion.section>
        )}
      </AnimatePresence>

      {loading ? (
        <div
          className={`rounded-2xl border p-12 text-center text-sm ${
            gardenIsLight
              ? 'bg-white/90 border-[#E6E2DA] text-[#5E5952]'
              : 'bg-[#1A151C]/85 border-white/15 text-[#DDD2D5]'
          }`}
        >
          Loading competitive exam test series…
        </div>
      ) : filteredExams.length === 0 ? (
        <div
          className={`rounded-2xl border p-12 text-center space-y-4 ${
            gardenIsLight
              ? 'bg-white/90 border-[#E6E2DA]'
              : 'bg-[#1A151C]/85 border-white/15'
          }`}
        >
          <p className={`text-sm ${gardenIsLight ? 'text-[#5E5952]' : 'text-[#DDD2D5]'}`}>
            No exams match “{query}” in this category.
          </p>
          <button
            type="button"
            onClick={() => {
              setCategory('all');
              setQuery('');
            }}
            className="min-h-[40px] px-4 py-2 rounded-xl bg-[#254D34] text-white text-xs font-medium hover:bg-[#1C3C28] cursor-pointer"
          >
            Reset filters
          </button>
        </div>
      ) : (
        <div className="space-y-8">
          {dedicatedExams.length > 0 && (
            <section className="space-y-4" aria-labelledby="dedicated-series-heading">
              <div
                className={`flex flex-wrap items-baseline justify-between gap-2 ${
                  gardenIsLight
                    ? ''
                    : 'rounded-xl px-4 py-2.5 bg-[#1A151C]/78 border border-white/10'
                }`}
              >
                <h2
                  id="dedicated-series-heading"
                  className={`font-display text-xl sm:text-2xl font-semibold tracking-tight ${
                    gardenIsLight ? 'text-[#23211E]' : 'text-[#FAF3F4]'
                  }`}
                >
                  Dedicated 50-Day Exam Series
                </h2>
                <p
                  className={`text-xs ${gardenIsLight ? 'text-[#5E5952]' : 'text-[#EAE1E4]'}`}
                >
                  Full topic-wise daily calendars, tough 50-day plans, and verified keys
                </p>
              </div>
              <div
                key={`ded-${category}-${query}`}
                className="grid grid-cols-1 md:grid-cols-2 gap-5 items-stretch"
              >
                {dedicatedExams.map((exam, idx) => renderExamCard(exam, { index: idx }))}
              </div>
            </section>
          )}

          {sharedMockExams.length > 0 && (
            <section className="space-y-4" aria-labelledby="shared-mock-heading">
              <div
                className={`flex flex-wrap items-baseline justify-between gap-2 ${
                  gardenIsLight
                    ? ''
                    : 'rounded-xl px-4 py-2.5 bg-[#1A151C]/78 border border-white/10'
                }`}
              >
                <h2
                  id="shared-mock-heading"
                  className={`font-display text-xl sm:text-2xl font-semibold tracking-tight ${
                    gardenIsLight ? 'text-[#23211E]' : 'text-[#FAF3F4]'
                  }`}
                >
                  Multi-Exam 50-Day Plans & Mock Window
                </h2>
                <p
                  className={`text-xs ${gardenIsLight ? 'text-[#5E5952]' : 'text-[#EAE1E4]'}`}
                >
                  Curated official PYQs + Exam-Hard 50-day plans for every competition
                </p>
              </div>
              <div
                key={`shared-${category}-${query}`}
                className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5 items-stretch"
              >
                {sharedMockExams.map((exam, idx) =>
                  renderExamCard(exam, {
                    index: idx,
                    wide:
                      sharedMockExams.length >= 4 &&
                      sharedMockExams.length % 3 === 1 &&
                      idx === sharedMockExams.length - 1,
                  })
                )}
              </div>
            </section>
          )}
        </div>
      )}
    </div>
  );
};
