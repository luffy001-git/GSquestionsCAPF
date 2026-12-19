import React, { useEffect, useMemo, useState } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { ArrowRight, BookOpen } from 'lucide-react';
import { getSubjectMeta } from '../data/subjects';
import { fetchNcertWeakChapters } from '../lib/apiClient';
import { SubjectBadge } from './QuestionBadges';
import type {
  ExamId,
  NcertChapterWeakness,
  PracticeTrackSlug,
  StoredQuizAttempt,
  UserProgressMetrics,
} from '../types/quiz';

interface ProgressDashboardProps {
  activeExam: ExamId;
  activeSubject: PracticeTrackSlug;
  progress: UserProgressMetrics;
  attempts: StoredQuizAttempt[];
  onOpenDay: (subject: PracticeTrackSlug, day: number) => void;
  onReviewAttempt: (attempt: StoredQuizAttempt) => void;
  onOpenMistakesForChapter?: (ncertChapterLabel: string) => void;
}

export const ProgressDashboard: React.FC<ProgressDashboardProps> = ({
  activeExam,
  activeSubject,
  progress,
  attempts,
  onOpenDay,
  onReviewAttempt,
  onOpenMistakesForChapter,
}) => {
  const isCds = activeExam === 'cds';
  const [weakView, setWeakView] = useState<'ncert' | 'topic'>('ncert');
  const [weakChapters, setWeakChapters] = useState<NcertChapterWeakness[]>([]);
  const [weakChaptersLoading, setWeakChaptersLoading] = useState(false);

  const examAttempts = useMemo(
    () =>
      attempts.filter((att) =>
        isCds
          ? att.examId === 'cds' || att.practiceSubject === 'cds-english'
          : att.examId !== 'cds' && att.practiceSubject !== 'cds-english'
      ),
    [attempts, isCds]
  );

  // Only fetch NCERT chapter weaknesses for CAPF Paper I
  useEffect(() => {
    if (isCds || examAttempts.length === 0) {
      setWeakChapters([]);
      setWeakChaptersLoading(false);
      return;
    }

    const controller = new AbortController();
    setWeakChaptersLoading(true);
    fetchNcertWeakChapters(examAttempts, controller.signal)
      .then((chapters) => {
        setWeakChapters(chapters);
      })
      .catch(() => {
        // Non-fatal fallback; By Topic view remains available
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setWeakChaptersLoading(false);
        }
      });

    return () => controller.abort();
  }, [examAttempts, isCds]);

  // Topic accuracy aggregation for CDS English chart
  const cdsTopicChartData = useMemo(() => {
    if (!isCds) return [];
    const map = new Map<string, { topic: string; attempted: number; correct: number }>();
    for (const att of examAttempts) {
      for (const tb of att.topicBreakdown ?? []) {
        const entry = map.get(tb.topic) ?? { topic: tb.topic, attempted: 0, correct: 0 };
        entry.attempted += tb.attempted;
        entry.correct += tb.correct;
        map.set(tb.topic, entry);
      }
    }
    return Array.from(map.values())
      .filter((item) => item.attempted > 0)
      .map((item) => ({
        topic: item.topic.length > 22 ? `${item.topic.slice(0, 21)}…` : item.topic,
        fullTopic: item.topic,
        accuracyPct: Math.round((item.correct / item.attempted) * 100),
        attempted: item.attempted,
      }))
      .sort((a, b) => a.accuracyPct - b.accuracyPct)
      .slice(0, 8);
  }, [examAttempts, isCds]);

  const effectiveStartSubject: PracticeTrackSlug = isCds ? 'cds-english' : activeSubject;

  if (progress.totalAttempts === 0) {
    return (
      <div className="max-w-2xl mx-auto my-2 sm:my-10 rounded-2xl bg-white border border-[#E6E2DA] p-6 sm:p-10 text-center space-y-5">
        <div className="w-12 h-12 rounded-2xl bg-[#EBF2EC] text-[#254D34] mx-auto flex items-center justify-center">
          <BookOpen className="w-6 h-6" aria-hidden="true" />
        </div>
        <div className="space-y-2">
          <h1 className="font-display text-2xl sm:text-3xl font-semibold text-[#23211E]">
            {isCds ? 'No CDS English Sessions Recorded Yet' : 'No Study Data Recorded Yet'}
          </h1>
          <p className="text-sm text-[#5E5952] leading-relaxed max-w-md mx-auto">
            {isCds
              ? 'Your projected 100-mark CDS English score, topic accuracy across grammar, vocabulary, ordering, and comprehension, and study streak will appear here after your first 20-question session.'
              : 'Your real-time accuracy, daily scores, subject mastery, weak topics, and study streak will appear here immediately after you submit your first 20-question session.'}
          </p>
        </div>
        <button
          type="button"
          onClick={() => onOpenDay(effectiveStartSubject, 1)}
          className="min-h-[46px] px-5 sm:px-6 py-2.5 rounded-xl bg-[#254D34] text-white text-xs sm:text-sm font-medium hover:bg-[#1C3C28] inline-flex items-center gap-2 cursor-pointer whitespace-nowrap touch-manipulation"
        >
          <span>Start {getSubjectMeta(effectiveStartSubject).shortName} · Day 01</span>
          <ArrowRight className="w-4 h-4 shrink-0" aria-hidden="true" />
        </button>
      </div>
    );
  }

  const totalCompletedAcrossSubjects = Object.values(progress.subjectCompletedDays).reduce(
    (acc, n) => acc + n,
    0
  );
  const totalInProgressAcrossSubjects = Object.values(progress.subjectInProgressDays).reduce(
    (acc, n) => acc + n,
    0
  );

  const cdsCompletedDays = progress.subjectCompletedDays['cds-english'] ?? 0;
  const cdsInProgressDays = progress.subjectInProgressDays['cds-english'] ?? 0;
  const cdsAvgProjected = Math.round(progress.averageScore * 6 * 10) / 10;

  const trendData = isCds
    ? progress.historicalTrend.map((pt) => ({
        ...pt,
        projectedScore: Math.round(pt.score * 6 * 10) / 10,
      }))
    : progress.historicalTrend;

  const minTrendScore = isCds
    ? Math.min(0, ...trendData.map((p) => ('projectedScore' in p ? (p as { projectedScore: number }).projectedScore : p.score)))
    : Math.min(0, ...progress.historicalTrend.map((p) => p.score));

  const yDomainMin = isCds
    ? minTrendScore < 0
      ? Math.floor(minTrendScore / 20) * 20
      : 0
    : minTrendScore < 0
      ? Math.floor(minTrendScore / 10) * 10
      : 0;

  const yDomainMax = isCds ? 100 : 40;
  const scoreTicks = isCds
    ? yDomainMin < 0
      ? [yDomainMin, 0, 25, 50, 75, 100]
      : [0, 25, 50, 75, 100]
    : yDomainMin < 0
      ? [yDomainMin, 0, 10, 20, 30, 40]
      : [0, 10, 20, 30, 40];

  const subjectChartData = progress.subjectStats.map((stat) => {
    const meta = getSubjectMeta(stat.subject);
    return {
      ...stat,
      shortName: meta.shortName,
      fullName: meta.name,
      accentHex: meta.accentHex,
    };
  });

  return (
    <div className="space-y-10 pb-16 pt-2">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-6 border-b border-[#E6E2DA]">
        <div className="space-y-1">
          <p className="text-xs text-[#5E5952]">
            {isCds
              ? 'UPSC CDS · English Paper · Real-Time Study Tracker'
              : 'UPSC CAPF (AC) Paper I · Real-Time Study Tracker'}
          </p>
          <h1 className="font-display text-3xl sm:text-4xl font-semibold text-[#23211E]">
            {isCds ? 'CDS English Performance Analytics' : 'Performance & Mastery Analytics'}
          </h1>
        </div>
        <p className="font-mono text-xs text-[#5E5952] tabular-nums">
          {progress.totalAttempts} completed{' '}
          {progress.totalAttempts === 1 ? 'attempt' : 'attempts'} · {progress.totalStudyDays} active
          study {progress.totalStudyDays === 1 ? 'day' : 'days'}
        </p>
      </div>

      {/* Primary KPI Strip */}
      <section
        className="grid grid-cols-2 lg:grid-cols-4 gap-4"
        aria-label="Key Performance Metrics"
      >
        <div className="rounded-2xl bg-white border border-[#E6E2DA] p-5 space-y-1">
          <p className="text-xs text-[#5E5952]">Questions Attempted</p>
          <p className="font-mono text-2xl sm:text-3xl font-semibold text-[#23211E] tabular-nums">
            {progress.totalQuestionsAttempted}
          </p>
          <p className="text-xs text-[#5E5952] font-mono tabular-nums">
            {progress.totalCorrect} correct · {progress.totalIncorrect} wrong
          </p>
        </div>

        {isCds ? (
          <div className="rounded-2xl bg-[#EBF2EC] border border-[#C8DACB] p-5 space-y-1">
            <p className="text-xs text-[#254D34]">Avg Projected Score</p>
            <p className="font-mono text-2xl sm:text-3xl font-semibold text-[#254D34] tabular-nums">
              {cdsAvgProjected.toFixed(1)}
              <span className="text-base font-normal text-[#254D34]/70"> / 100</span>
            </p>
            <p className="text-xs text-[#254D34]/80 font-mono tabular-nums">
              Avg 20-Q: {progress.averageScore.toFixed(2)} / 16.67 · {progress.overallAccuracyPct}% acc
            </p>
          </div>
        ) : (
          <div className="rounded-2xl bg-[#EBF2EC] border border-[#C8DACB] p-5 space-y-1">
            <p className="text-xs text-[#254D34]">Overall Accuracy</p>
            <p className="font-mono text-2xl sm:text-3xl font-semibold text-[#254D34] tabular-nums">
              {progress.overallAccuracyPct}%
            </p>
            <p className="text-xs text-[#254D34]/80 font-mono tabular-nums">
              Avg score {progress.averageScore.toFixed(2)} / 40
            </p>
          </div>
        )}

        <div className="rounded-2xl bg-[#EAF2F7] border border-[#C9DCE8] p-5 space-y-1">
          <p className="text-xs text-[#264962]">
            {isCds ? 'CDS Days Completed' : 'Subject Days Completed'}
          </p>
          <p className="font-mono text-2xl sm:text-3xl font-semibold text-[#264962] tabular-nums">
            {isCds ? cdsCompletedDays : totalCompletedAcrossSubjects}
            <span className="text-base font-normal text-[#264962]/70">
              {' '}
              / {isCds ? '50' : '250'}
            </span>
          </p>
          <p className="text-xs text-[#264962]/80">
            {isCds ? cdsInProgressDays : totalInProgressAcrossSubjects} currently in progress
          </p>
        </div>

        <div className="rounded-2xl bg-[#F1EEF6] border border-[#D7CFE6] p-5 space-y-1">
          <p className="text-xs text-[#4A3966]">Current Study Streak</p>
          <p className="font-mono text-2xl sm:text-3xl font-semibold text-[#4A3966] tabular-nums">
            {progress.currentStreakDays}
            <span className="text-base font-normal text-[#4A3966]/70">
              {' '}
              {progress.currentStreakDays === 1 ? 'day' : 'days'}
            </span>
          </p>
          <p className="text-xs text-[#4A3966]/80">
            {progress.totalStudyDays} total study{' '}
            {progress.totalStudyDays === 1 ? 'day' : 'days'}
          </p>
        </div>
      </section>

      {/* Recharts Visualizations */}
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Chart 1: Score Progression */}
        <div className="rounded-2xl bg-white border border-[#E6E2DA] p-5 sm:p-6 space-y-4">
          <div>
            <h2 className="font-display text-lg font-semibold text-[#23211E]">
              {isCds ? 'Projected 100-Mark Score Trend' : 'Score Progression Over Time'}
            </h2>
            <p className="text-xs text-[#5E5952] mt-0.5">
              {isCds
                ? 'Projected 120-question CDS English score (out of 100) across chronological sessions.'
                : 'Official CAPF Paper-I net score (out of 40) across your chronological attempts.'}
            </p>
          </div>

          <div className="h-[260px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart
                data={trendData}
                margin={{ top: 10, right: 24, left: -12, bottom: 4 }}
              >
                <defs>
                  <linearGradient id="scoreSageFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor={isCds ? '#264962' : '#2D5A3F'} stopOpacity={0.22} />
                    <stop offset="95%" stopColor={isCds ? '#264962' : '#2D5A3F'} stopOpacity={0.02} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#EFECE5" vertical={false} />
                {yDomainMin < 0 && (
                  <ReferenceLine y={0} stroke="#CFC9BE" strokeDasharray="4 4" />
                )}
                <XAxis
                  dataKey="label"
                  tick={{ fontSize: 11, fill: '#5E5952' }}
                  axisLine={{ stroke: '#E6E2DA' }}
                  tickLine={false}
                />
                <YAxis
                  domain={[yDomainMin, yDomainMax]}
                  ticks={scoreTicks}
                  tick={{ fontSize: 11, fill: '#5E5952' }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#FFFFFF',
                    border: '1px solid #E6E2DA',
                    borderRadius: '12px',
                    fontSize: '12px',
                  }}
                  formatter={(value: unknown, name: unknown) => {
                    const num = Number(value ?? 0);
                    if (name === 'projectedScore') {
                      return [`${num.toFixed(1)} / 100`, 'Projected CDS Score'];
                    }
                    if (name === 'score') return [`${num.toFixed(2)} / 40`, 'CAPF Score'];
                    return [`${num}%`, 'Accuracy'];
                  }}
                />
                <Area
                  type="monotone"
                  dataKey={isCds ? 'projectedScore' : 'score'}
                  stroke={isCds ? '#264962' : '#254D34'}
                  strokeWidth={2}
                  fill="url(#scoreSageFill)"
                  activeDot={{ r: 5, fill: isCds ? '#264962' : '#254D34' }}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Chart 2: Topic Accuracy (CDS) or Subject-Wise Accuracy (CAPF) */}
        <div className="rounded-2xl bg-white border border-[#E6E2DA] p-5 sm:p-6 space-y-4">
          <div>
            <h2 className="font-display text-lg font-semibold text-[#23211E]">
              {isCds ? 'CDS English Topic Accuracy (%)' : 'Subject-Wise Accuracy (%)'}
            </h2>
            <p className="text-xs text-[#5E5952] mt-0.5">
              {isCds
                ? 'Accuracy across your attempted CDS English grammar, vocabulary, ordering, and passage topics.'
                : 'Accuracy across all five official UPSC CAPF (AC) Paper-I subjects from your attempts.'}
            </p>
          </div>

          <div className="h-[260px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              {isCds ? (
                <BarChart
                  data={cdsTopicChartData}
                  layout="vertical"
                  margin={{ top: 4, right: 20, left: 10, bottom: 4 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="#EFECE5" horizontal={false} />
                  <XAxis
                    type="number"
                    domain={[0, 100]}
                    tick={{ fontSize: 11, fill: '#5E5952' }}
                    axisLine={{ stroke: '#E6E2DA' }}
                    tickLine={false}
                    unit="%"
                  />
                  <YAxis
                    type="category"
                    dataKey="topic"
                    width={134}
                    tick={{ fontSize: 11, fill: '#23211E' }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#FFFFFF',
                      border: '1px solid #E6E2DA',
                      borderRadius: '12px',
                      fontSize: '12px',
                    }}
                    formatter={(value: unknown) => [`${Number(value ?? 0)}%`, 'Accuracy']}
                  />
                  <Bar dataKey="accuracyPct" radius={[0, 6, 6, 0]} barSize={20}>
                    {cdsTopicChartData.map((entry) => (
                      <Cell
                        key={entry.fullTopic}
                        fill={entry.accuracyPct < 65 ? '#864427' : '#264962'}
                      />
                    ))}
                  </Bar>
                </BarChart>
              ) : (
                <BarChart
                  data={subjectChartData}
                  layout="vertical"
                  margin={{ top: 4, right: 20, left: 10, bottom: 4 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="#EFECE5" horizontal={false} />
                  <XAxis
                    type="number"
                    domain={[0, 100]}
                    tick={{ fontSize: 11, fill: '#5E5952' }}
                    axisLine={{ stroke: '#E6E2DA' }}
                    tickLine={false}
                    unit="%"
                  />
                  <YAxis
                    type="category"
                    dataKey="shortName"
                    width={134}
                    tick={{ fontSize: 11, fill: '#23211E' }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#FFFFFF',
                      border: '1px solid #E6E2DA',
                      borderRadius: '12px',
                      fontSize: '12px',
                    }}
                    formatter={(value: unknown) => [`${Number(value ?? 0)}%`, 'Accuracy']}
                  />
                  <Bar dataKey="accuracyPct" radius={[0, 6, 6, 0]} barSize={20}>
                    {subjectChartData.map((entry) => (
                      <Cell key={entry.subject} fill={entry.accentHex} />
                    ))}
                  </Bar>
                </BarChart>
              )}
            </ResponsiveContainer>
          </div>
        </div>
      </section>

      {/* CAPF Only: All 5 Paper-I Subjects — Accuracy & Official Score Breakdown */}
      {!isCds && (
        <section
          className="rounded-2xl bg-white border border-[#E6E2DA] p-5 sm:p-6 space-y-5"
          aria-label="Paper-I Subject-Wise Accuracy and Score Breakdown"
        >
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2 pb-4 border-b border-[#F3F1EC]">
            <div>
              <h2 className="font-display text-lg font-semibold text-[#23211E]">
                All 5 Paper-I Subjects — Accuracy &amp; Score Breakdown
              </h2>
              <p className="text-xs text-[#5E5952] mt-0.5">
                Cumulative accuracy and net Paper-I score (+2.00 correct, −0.67 incorrect) per
                syllabus subject.
              </p>
            </div>
            <span className="font-mono text-xs text-[#5E5952] tabular-nums">
              {progress.subjectStats.filter((s) => s.attempted > 0).length} / 5 subjects attempted
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {progress.subjectStats.map((stat) => {
              const meta = getSubjectMeta(stat.subject);
              const hasAttempts = stat.attempted > 0;
              const completedDays = progress.subjectCompletedDays[stat.subject] ?? 0;
              const summariesForSubject = progress.subjectDaySummaries[stat.subject] ?? {};
              let nextDay = 1;
              for (let d = 1; d <= 50; d += 1) {
                if (summariesForSubject[d]?.status === 'In progress') {
                  nextDay = d;
                  break;
                }
                if ((summariesForSubject[d]?.status ?? 'Not started') === 'Not started') {
                  nextDay = d;
                  break;
                }
              }
              const netLabel =
                stat.netScore > 0
                  ? `+${stat.netScore.toFixed(2)}`
                  : stat.netScore < 0
                    ? stat.netScore.toFixed(2)
                    : '0.00';

              return (
                <div
                  key={stat.subject}
                  className="rounded-xl bg-[#FAF9F6] border border-[#E6E2DA] p-4 flex flex-col justify-between gap-3.5"
                >
                  <div className="space-y-2.5">
                    <div className="flex items-start justify-between gap-2">
                      <SubjectBadge subject={stat.subject} compact />
                      <span
                        className={`font-mono text-xs font-semibold tabular-nums whitespace-nowrap ${
                          !hasAttempts
                            ? 'text-[#78726A]'
                            : stat.netScore < 0
                              ? 'text-[#864427]'
                              : 'text-[#254D34]'
                        }`}
                      >
                        {hasAttempts ? `${netLabel} pts` : 'Not attempted'}
                      </span>
                    </div>

                    <div className="flex items-center justify-between gap-2">
                      <p className="text-xs font-medium text-[#23211E] leading-snug">{meta.name}</p>
                      <span className="font-mono text-[11px] text-[#5E5952] tabular-nums shrink-0">
                        {completedDays}/50 days
                      </span>
                    </div>

                    <div className="space-y-1.5">
                      <div className="flex items-baseline justify-between text-xs font-mono tabular-nums">
                        <span className="text-[#5E5952]">
                          {stat.correct}/{stat.attempted} correct
                          {stat.incorrect > 0 ? ` · ${stat.incorrect} wrong` : ''}
                        </span>
                        <span className="font-semibold text-[#23211E]">
                          {hasAttempts ? `${stat.accuracyPct}%` : '—'}
                        </span>
                      </div>
                      <div className="w-full h-1.5 rounded-full bg-[#EBE8E1] overflow-hidden">
                        <div
                          className="h-full rounded-full transition-all"
                          style={{
                            width: `${hasAttempts ? stat.accuracyPct : 0}%`,
                            backgroundColor: meta.accentHex,
                          }}
                        />
                      </div>
                    </div>
                  </div>

                  <div className="pt-2 border-t border-[#EFECE5] flex items-center justify-between gap-2">
                    <span className="text-[11px] text-[#5E5952]">
                      {!hasAttempts
                        ? 'Start 50-day track'
                        : stat.accuracyPct < 70
                          ? 'Needs targeted drill'
                          : 'Maintain accuracy'}
                    </span>
                    <button
                      type="button"
                      onClick={() => onOpenDay(stat.subject, nextDay)}
                      className="min-h-[34px] px-3 py-1 rounded-lg bg-white border border-[#E6E2DA] text-xs font-medium text-[#23211E] hover:bg-[#F3F1EC] inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                    >
                      <span>Practice Day {nextDay}</span>
                      <ArrowRight className="w-3 h-3" aria-hidden="true" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Weak Areas & Historical Performance */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Weak Areas Panel (NCERT + Topic for CAPF; Weak English Topics for CDS) */}
        <div className="lg:col-span-6 rounded-2xl bg-white border border-[#E6E2DA] p-5 sm:p-6 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
            <div>
              <h2 className="font-display text-lg font-semibold text-[#23211E]">
                {isCds ? 'CDS English Weak Topics' : 'NCERT Quick-Revision Focus'}
              </h2>
              <p className="text-xs text-[#5E5952] mt-0.5">
                {isCds
                  ? 'Grammar, vocabulary, ordering, and passage topics below 80% accuracy, ranked by urgency.'
                  : weakView === 'ncert'
                    ? 'Exact NCERT Class & Chapters to re-read based on your missed questions.'
                    : 'Topics with incorrect responses or accuracy below 80%, ranked by urgency.'}
              </p>
            </div>

            {!isCds && (
              <div
                className="inline-flex items-center gap-1 p-1 rounded-xl bg-[#F3F1EC] border border-[#E6E2DA] self-start shrink-0"
                role="tablist"
                aria-label="Weak areas grouping mode"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={weakView === 'ncert'}
                  onClick={() => setWeakView('ncert')}
                  className={`min-h-[34px] px-2.5 py-1 rounded-lg text-xs font-medium whitespace-nowrap cursor-pointer ${
                    weakView === 'ncert'
                      ? 'bg-white text-[#23211E] shadow-xs'
                      : 'text-[#5E5952] hover:text-[#23211E]'
                  }`}
                >
                  By NCERT Chapter
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={weakView === 'topic'}
                  onClick={() => setWeakView('topic')}
                  className={`min-h-[34px] px-2.5 py-1 rounded-lg text-xs font-medium whitespace-nowrap cursor-pointer ${
                    weakView === 'topic'
                      ? 'bg-white text-[#23211E] shadow-xs'
                      : 'text-[#5E5952] hover:text-[#23211E]'
                  }`}
                >
                  By Topic
                </button>
              </div>
            )}
          </div>

          {!isCds && weakView === 'ncert' ? (
            weakChaptersLoading ? (
              <div className="py-6 text-center text-xs text-[#5E5952]">
                Mapping weak areas to NCERT chapters…
              </div>
            ) : weakChapters.length === 0 ? (
              <div className="rounded-xl bg-[#EBF2EC] p-4 text-xs text-[#254D34]">
                No weak NCERT chapters detected yet—you have ≥80% accuracy across every attempted
                chapter so far.
              </div>
            ) : (
              <div className="divide-y divide-[#F3F1EC]">
                {weakChapters.slice(0, 12).map((ch) => (
                  <div
                    key={ch.key}
                    className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div className="min-w-0 space-y-1">
                      <p className="text-[11px] font-semibold text-[#264962] inline-flex items-center gap-1.5">
                        <BookOpen className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                        <span>
                          {ch.ncertRef.class.startsWith('Class')
                            ? `NCERT ${ch.ncertRef.class}`
                            : ch.ncertRef.class}{' '}
                          {ch.ncertRef.subject}
                        </span>
                      </p>
                      <p className="text-sm font-medium text-[#23211E] leading-snug">
                        {ch.ncertRef.chapter}
                      </p>
                      <p className="text-xs text-[#5E5952]">
                        {ch.topics.join(' · ')} <span aria-hidden="true">·</span>{' '}
                        {ch.days.map((d) => `Day ${String(d).padStart(2, '0')}`).join(', ')}
                      </p>
                    </div>

                    <div className="flex sm:flex-col items-center sm:items-end justify-between gap-2 shrink-0">
                      <div className="sm:text-right">
                        <p className="font-mono text-sm font-semibold text-[#864427] tabular-nums">
                          {ch.incorrect} missed · {ch.accuracyPct}%
                        </p>
                        <p className="font-mono text-[11px] text-[#5E5952] tabular-nums">
                          {ch.correct}/{ch.attempted} correct
                        </p>
                      </div>

                      {onOpenMistakesForChapter && (
                        <button
                          type="button"
                          onClick={() => onOpenMistakesForChapter(ch.label)}
                          className="min-h-[34px] px-3 py-1 rounded-lg bg-[#EAF2F7] border border-[#C9DCE8] text-xs font-medium text-[#264962] hover:bg-[#DCE9F2] cursor-pointer whitespace-nowrap"
                        >
                          Review Chapter
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )
          ) : progress.weakTopics.length === 0 ? (
            <div className="rounded-xl bg-[#EBF2EC] p-4 text-xs text-[#254D34]">
              No weak topics detected yet—you have ≥80% accuracy across every attempted topic so
              far.
            </div>
          ) : (
            <div className="divide-y divide-[#F3F1EC]">
              {progress.weakTopics.map((topic) => (
                <div
                  key={`${topic.subject}-${topic.topic}`}
                  className="py-3 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-[#23211E] truncate">{topic.topic}</p>
                    <p className="text-xs text-[#5E5952]">
                      {getSubjectMeta(topic.subject).shortName}
                      {!isCds && topic.ncertRef
                        ? ` · ${
                            topic.ncertRef.class.startsWith('Class')
                              ? `NCERT ${topic.ncertRef.class}`
                              : topic.ncertRef.class
                          } ${topic.ncertRef.subject} (${topic.ncertRef.chapter})`
                        : ''}
                    </p>
                  </div>
                  <div className="text-right shrink-0">
                    <p className="font-mono text-sm font-semibold text-[#864427] tabular-nums">
                      {topic.accuracyPct}%
                    </p>
                    <p className="font-mono text-[11px] text-[#5E5952] tabular-nums">
                      {topic.correct}/{topic.attempted} correct
                    </p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Historical Attempts Table */}
        <div className="lg:col-span-6 rounded-2xl bg-white border border-[#E6E2DA] p-5 sm:p-6 space-y-4">
          <div>
            <h2 className="font-display text-lg font-semibold text-[#23211E]">
              {isCds ? 'Historical CDS English Attempts' : 'Historical Quiz Attempts'}
            </h2>
            <p className="text-xs text-[#5E5952] mt-0.5">
              Every submission is recorded permanently without overwriting previous attempts.
            </p>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-[#E6E2DA] text-[#5E5952] text-xs">
                  <th className="py-2.5 pr-2 font-medium">Session</th>
                  <th className="py-2.5 px-2 font-medium">{isCds ? 'Score / Proj.' : 'Score'}</th>
                  <th className="py-2.5 px-2 font-medium">Acc.</th>
                  <th className="py-2.5 px-2 font-medium hidden xl:table-cell">C/W/S</th>
                  <th className="py-2.5 pl-2 font-medium text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F3F1EC]">
                {[...examAttempts].reverse().map((att) => {
                  const attSubj = att.practiceSubject ?? (isCds ? 'cds-english' : 'general-science');
                  const subjShort = getSubjectMeta(attSubj).shortName;
                  const proj = isCds
                    ? (att.projectedPaperScore ?? Math.round(att.score * 6 * 10) / 10)
                    : null;
                  return (
                    <tr key={att.id} className="hover:bg-[#FAF9F6]">
                      <td className="py-3 pr-2">
                        <p className="font-mono font-semibold text-[#23211E] tabular-nums leading-snug">
                          {att.day === 0
                            ? `${subjShort} · #${att.attemptNumber}`
                            : `${subjShort} · D${String(att.day).padStart(2, '0')} · #${att.attemptNumber}`}
                        </p>
                        <p className="text-[11px] text-[#5E5952]">
                          {new Date(att.submittedAt).toLocaleDateString()}
                        </p>
                      </td>
                      <td
                        className={`py-3 px-2 font-mono font-semibold tabular-nums whitespace-nowrap ${
                          att.score < 0 ? 'text-[#864427]' : 'text-[#254D34]'
                        }`}
                      >
                        <span>
                          {att.score.toFixed(2)}/{att.maxScore}
                        </span>
                        {proj !== null && (
                          <span className="block text-[10px] font-normal text-[#264962]">
                            Proj. {proj.toFixed(1)}/100
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-2 font-mono text-[#23211E] tabular-nums whitespace-nowrap">
                        {att.accuracyPct}%
                      </td>
                      <td className="py-3 px-2 font-mono text-[#5E5952] tabular-nums whitespace-nowrap hidden xl:table-cell">
                        {att.correctCount}/{att.incorrectCount}/{att.unansweredCount}
                      </td>
                      <td className="py-3 pl-2 text-right">
                        <button
                          type="button"
                          onClick={() => onReviewAttempt(att)}
                          className="min-h-[34px] px-3 py-1 rounded-lg bg-[#FAF9F6] border border-[#E6E2DA] text-xs font-medium text-[#23211E] hover:bg-[#F3F1EC] cursor-pointer whitespace-nowrap"
                        >
                          Review
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      </section>
    </div>
  );
};

