import React, { useEffect, useState } from 'react';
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
import { fetchNcertWeakChapters } from '../lib/apiClient';
import type {
  NcertChapterWeakness,
  StoredQuizAttempt,
  UserProgressMetrics,
} from '../types/quiz';

interface ProgressDashboardProps {
  progress: UserProgressMetrics;
  attempts: StoredQuizAttempt[];
  onOpenDay: (day: number) => void;
  onReviewAttempt: (attempt: StoredQuizAttempt) => void;
  onOpenMistakesForChapter?: (ncertChapterLabel: string) => void;
}

const SUBJECT_BAR_COLORS = [
  '#2D5A3F',
  '#3A6B88',
  '#655285',
  '#9A5C3D',
  '#4B7A5D',
  '#567E96',
  '#7D6B99',
];

export const ProgressDashboard: React.FC<ProgressDashboardProps> = ({
  progress,
  attempts,
  onOpenDay,
  onReviewAttempt,
  onOpenMistakesForChapter,
}) => {
  const [weakView, setWeakView] = useState<'ncert' | 'topic'>('ncert');
  const [weakChapters, setWeakChapters] = useState<NcertChapterWeakness[]>([]);
  const [weakChaptersLoading, setWeakChaptersLoading] = useState(false);

  useEffect(() => {
    if (attempts.length === 0) {
      setWeakChapters([]);
      setWeakChaptersLoading(false);
      return;
    }

    const controller = new AbortController();
    setWeakChaptersLoading(true);
    fetchNcertWeakChapters(attempts, controller.signal)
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
  }, [attempts]);

  if (progress.totalAttempts === 0) {
    return (
      <div className="max-w-2xl mx-auto my-8 sm:my-14 rounded-2xl bg-white border border-[#E6E2DA] p-8 sm:p-10 text-center space-y-5">
        <div className="w-12 h-12 rounded-2xl bg-[#EBF2EC] text-[#254D34] mx-auto flex items-center justify-center">
          <BookOpen className="w-6 h-6" aria-hidden="true" />
        </div>
        <div className="space-y-2">
          <h1 className="font-display text-2xl sm:text-3xl font-semibold text-[#23211E]">
            No Study Data Recorded Yet
          </h1>
          <p className="text-sm text-[#5E5952] leading-relaxed max-w-md mx-auto">
            Your real-time accuracy, daily scores, subject mastery, weak topics, and study streak
            will appear here immediately after you submit your first 20-question session.
          </p>
        </div>
        <button
          type="button"
          onClick={() => onOpenDay(1)}
          className="min-h-[46px] px-6 py-2.5 rounded-xl bg-[#254D34] text-white text-sm font-medium hover:bg-[#1C3C28] inline-flex items-center gap-2 cursor-pointer"
        >
          <span>Start Day 01 Session</span>
          <ArrowRight className="w-4 h-4" aria-hidden="true" />
        </button>
      </div>
    );
  }

  const minTrendScore = Math.min(0, ...progress.historicalTrend.map((p) => p.score));
  const yDomainMin = minTrendScore < 0 ? Math.floor(minTrendScore / 10) * 10 : 0;
  const scoreTicks =
    yDomainMin < 0
      ? [yDomainMin, 0, 10, 20, 30, 40]
      : [0, 10, 20, 30, 40];

  return (
    <div className="space-y-10 pb-16 pt-2">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-6 border-b border-[#E6E2DA]">
        <div className="space-y-1">
          <p className="text-xs text-[#5E5952]">Real-Time Study Tracker · Stored Session Data</p>
          <h1 className="font-display text-3xl sm:text-4xl font-semibold text-[#23211E]">
            Performance &amp; Mastery Analytics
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

        <div className="rounded-2xl bg-[#EBF2EC] border border-[#C8DACB] p-5 space-y-1">
          <p className="text-xs text-[#254D34]">Overall Accuracy</p>
          <p className="font-mono text-2xl sm:text-3xl font-semibold text-[#254D34] tabular-nums">
            {progress.overallAccuracyPct}%
          </p>
          <p className="text-xs text-[#254D34]/80 font-mono tabular-nums">
            Avg score {progress.averageScore.toFixed(2)} / 40
          </p>
        </div>

        <div className="rounded-2xl bg-[#EAF2F7] border border-[#C9DCE8] p-5 space-y-1">
          <p className="text-xs text-[#264962]">Days Completed</p>
          <p className="font-mono text-2xl sm:text-3xl font-semibold text-[#264962] tabular-nums">
            {progress.completedDaysCount}
            <span className="text-base font-normal text-[#264962]/70"> / 50</span>
          </p>
          <p className="text-xs text-[#264962]/80">
            {progress.inProgressDaysCount} currently in progress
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
        {/* Chart 1: Improvement Over Time (Daily Quiz Scores & Accuracy) */}
        <div className="rounded-2xl bg-white border border-[#E6E2DA] p-5 sm:p-6 space-y-4">
          <div>
            <h2 className="font-display text-lg font-semibold text-[#23211E]">
              Score Progression Over Time
            </h2>
            <p className="text-xs text-[#5E5952] mt-0.5">
              Official CAPF Paper-I net score (out of 40) across your chronological attempts.
            </p>
          </div>

          <div className="h-[260px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart
                data={progress.historicalTrend}
                margin={{ top: 10, right: 24, left: -12, bottom: 4 }}
              >
                <defs>
                  <linearGradient id="scoreSageFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#2D5A3F" stopOpacity={0.22} />
                    <stop offset="95%" stopColor="#2D5A3F" stopOpacity={0.02} />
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
                  domain={[yDomainMin, 40]}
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
                    if (name === 'score') return [`${num.toFixed(2)} / 40`, 'CAPF Score'];
                    return [`${num}%`, 'Accuracy'];
                  }}
                />
                <Area
                  type="monotone"
                  dataKey="score"
                  stroke="#254D34"
                  strokeWidth={2}
                  fill="url(#scoreSageFill)"
                  activeDot={{ r: 5, fill: '#254D34' }}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Chart 2: Subject-Wise Accuracy */}
        <div className="rounded-2xl bg-white border border-[#E6E2DA] p-5 sm:p-6 space-y-4">
          <div>
            <h2 className="font-display text-lg font-semibold text-[#23211E]">
              Subject-Wise Accuracy (%)
            </h2>
            <p className="text-xs text-[#5E5952] mt-0.5">
              Accuracy computed strictly from attempted General Science questions by discipline.
            </p>
          </div>

          <div className="h-[260px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={progress.subjectStats}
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
                  dataKey="subject"
                  width={128}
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
                  {progress.subjectStats.map((entry, index) => (
                    <Cell
                      key={entry.subject}
                      fill={SUBJECT_BAR_COLORS[index % SUBJECT_BAR_COLORS.length]}
                    />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </section>

      {/* NCERT Quick-Revision Weak Areas & Historical Performance */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Weak Areas Grouped by Exact NCERT Class & Chapter */}
        <div className="lg:col-span-6 rounded-2xl bg-white border border-[#E6E2DA] p-5 sm:p-6 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
            <div>
              <h2 className="font-display text-lg font-semibold text-[#23211E]">
                NCERT Quick-Revision Focus
              </h2>
              <p className="text-xs text-[#5E5952] mt-0.5">
                {weakView === 'ncert'
                  ? 'Exact NCERT Class & Chapters to re-read based on your missed questions.'
                  : 'Topics with incorrect responses or accuracy below 80%, ranked by urgency.'}
              </p>
            </div>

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
          </div>

          {weakView === 'ncert' ? (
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
                          NCERT {ch.ncertRef.class} {ch.ncertRef.subject}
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
                      {topic.subject}
                      {topic.ncertRef
                        ? ` · NCERT ${topic.ncertRef.class} ${topic.ncertRef.subject} (${topic.ncertRef.chapter})`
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
              Historical Quiz Attempts
            </h2>
            <p className="text-xs text-[#5E5952] mt-0.5">
              Every submission is recorded permanently without overwriting previous attempts.
            </p>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs sm:text-sm">
              <thead>
                <tr className="border-b border-[#E6E2DA] text-[#5E5952] text-xs">
                  <th className="py-2.5 pr-3 font-medium">Session</th>
                  <th className="py-2.5 px-3 font-medium">Score</th>
                  <th className="py-2.5 px-3 font-medium">Accuracy</th>
                  <th className="py-2.5 px-3 font-medium hidden sm:table-cell">C / W / S</th>
                  <th className="py-2.5 pl-3 font-medium text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F3F1EC]">
                {[...attempts].reverse().map((att) => (
                  <tr key={att.id} className="hover:bg-[#FAF9F6]">
                    <td className="py-3 pr-3">
                      <p className="font-mono font-semibold text-[#23211E] tabular-nums">
                        Day {String(att.day).padStart(2, '0')} · #{att.attemptNumber}
                      </p>
                      <p className="text-[11px] text-[#5E5952]">
                        {new Date(att.submittedAt).toLocaleDateString()}
                      </p>
                    </td>
                    <td
                      className={`py-3 px-3 font-mono font-semibold tabular-nums ${
                        att.score < 0 ? 'text-[#864427]' : 'text-[#254D34]'
                      }`}
                    >
                      {att.score.toFixed(2)}/{att.maxScore}
                    </td>
                    <td className="py-3 px-3 font-mono text-[#23211E] tabular-nums">
                      {att.accuracyPct}%
                    </td>
                    <td className="py-3 px-3 font-mono text-[#5E5952] tabular-nums hidden sm:table-cell">
                      {att.correctCount} / {att.incorrectCount} / {att.unansweredCount}
                    </td>
                    <td className="py-3 pl-3 text-right">
                      <button
                        type="button"
                        onClick={() => onReviewAttempt(att)}
                        className="min-h-[36px] px-3 py-1 rounded-lg bg-[#FAF9F6] border border-[#E6E2DA] text-xs font-medium text-[#23211E] hover:bg-[#F3F1EC] cursor-pointer whitespace-nowrap"
                      >
                        Review
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </section>
    </div>
  );
};
