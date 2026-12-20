import React, { useMemo } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  EyeOff,
  Gauge,
  MinusCircle,
  Repeat,
  ShieldCheck,
  Sparkles,
  Timer,
  Zap,
} from 'lucide-react';
import { getSubjectMeta } from '../data/subjects';
import {
  formatDurationSec,
  getDiagnosisMeta,
  type BehavioralDiagnosis,
  type PaperTelemetryReport,
  type QuestionTelemetryReport,
  type SectionTimingEntry,
} from '../lib/behavioralTelemetry';
import type { PracticeTrackSlug, QuestionReviewItem } from '../types/quiz';

interface TelemetryInsightsPanelProps {
  telemetry?: PaperTelemetryReport;
  reviews?: Array<Pick<QuestionReviewItem, 'questionId' | 'subject' | 'expectedTimeSec'>>;
  sectionLabel?: string;
}

function getConfidenceTierMeta(score: number, hasAttempted: boolean) {
  if (!hasAttempted) {
    return {
      label: 'No Attempted Qs',
      shortLabel: 'Skipped',
      textColor: 'text-[#5E5952]',
      barColor: 'bg-[#C9C3B8]',
      surfaceClass: 'bg-[#F3F1EC] border-[#E6E2DA]',
    };
  }
  if (score >= 72) {
    return {
      label: 'High Confidence',
      shortLabel: 'High',
      textColor: 'text-[#1D472E]',
      barColor: 'bg-[#254D34]',
      surfaceClass: 'bg-[#EBF2EC] border-[#B7D1BC]',
    };
  }
  if (score >= 48) {
    return {
      label: 'Medium Confidence',
      shortLabel: 'Medium',
      textColor: 'text-[#92400E]',
      barColor: 'bg-[#D97706]',
      surfaceClass: 'bg-[#FFFBEB] border-[#F2C97D]',
    };
  }
  return {
    label: 'Low Confidence',
    shortLabel: 'Low',
    textColor: 'text-[#864427]',
    barColor: 'bg-[#B4532A]',
    surfaceClass: 'bg-[#F9EFE8] border-[#E7CFC0]',
  };
}

function getPaceStatusMeta(paceRatio: number, hasActiveTime = paceRatio > 0) {
  if (!hasActiveTime && paceRatio <= 0) {
    return {
      label: 'Not Timed',
      color: 'text-[#5E5952]',
      barColor: 'bg-[#C9C3B8]',
    };
  }
  if (paceRatio <= 0.85) {
    return {
      label: 'Ahead of Pace',
      color: 'text-[#1D472E]',
      barColor: 'bg-[#254D34]',
    };
  }
  if (paceRatio <= 1.2) {
    return {
      label: 'On Target Pace',
      color: 'text-[#264962]',
      barColor: 'bg-[#264962]',
    };
  }
  if (paceRatio <= 1.55) {
    return {
      label: 'Slightly Slow',
      color: 'text-[#92400E]',
      barColor: 'bg-[#D97706]',
    };
  }
  return {
    label: 'Over Target Pace',
    color: 'text-[#864427]',
    barColor: 'bg-[#B4532A]',
  };
}

function formatPaceRatio(paceRatio: number, hasActiveTime: boolean): string {
  if (!hasActiveTime && paceRatio <= 0) return '—';
  if (hasActiveTime && paceRatio < 0.01) return '<0.01×';
  return `${paceRatio.toFixed(2)}×`;
}

function getTopSectionSignal(counts: Partial<Record<BehavioralDiagnosis, number>>): string {
  const ordered: BehavioralDiagnosis[] = [
    'OVERTHINKING_SABOTAGE',
    'DANGEROUS_MISCONCEPTION',
    'TIME_TRAP_SINK',
    'BLIND_RUSH_GUESS',
    'FRAGILE_LUCKY_GUESS',
    'CONFIDENT_MASTERY',
    'SOLVED_WITH_EFFORT',
    'SMART_STRATEGIC_SKIP',
    'UNCERTAIN_WRONG',
  ];
  for (const key of ordered) {
    const n = counts[key] ?? 0;
    if (n > 0) {
      const meta = getDiagnosisMeta(key);
      if (meta) return `${n} ${meta.shortLabel}`;
    }
  }
  return 'Steady';
}

function deriveFallbackSections(
  telemetry: PaperTelemetryReport,
  reviews?: Array<Pick<QuestionReviewItem, 'questionId' | 'subject' | 'expectedTimeSec'>>
): SectionTimingEntry[] {
  if (telemetry.sectionTiming && telemetry.sectionTiming.length > 0) {
    return telemetry.sectionTiming;
  }

  const reviewById = new Map((reviews ?? []).map((r) => [r.questionId, r]));
  const buckets = new Map<
    PracticeTrackSlug,
    { reports: QuestionTelemetryReport[]; expectedTotalSec: number }
  >();
  const order: PracticeTrackSlug[] = [];

  for (const q of telemetry.perQuestion) {
    const rev = reviewById.get(String(q.questionId));
    const subject: PracticeTrackSlug = rev?.subject ?? 'general-science';
    const expectedSec =
      typeof rev?.expectedTimeSec === 'number' && Number.isFinite(rev.expectedTimeSec)
        ? Math.max(10, rev.expectedTimeSec)
        : 55;
    let bucket = buckets.get(subject);
    if (!bucket) {
      bucket = { reports: [], expectedTotalSec: 0 };
      buckets.set(subject, bucket);
      order.push(subject);
    }
    bucket.reports.push(q);
    bucket.expectedTotalSec += expectedSec;
  }

  return order.map((subject) => {
    const bucket = buckets.get(subject)!;
    const reports = bucket.reports;
    const attempted = reports.filter((r) => r.confidence.tier !== 'SKIPPED');
    const totalActive = Number(
      reports.reduce((s, r) => s + r.timing.totalActiveSec, 0).toFixed(2)
    );
    const totalAway = Number(reports.reduce((s, r) => s + r.timing.awaySec, 0).toFixed(2));
    const totalIdle = Number(reports.reduce((s, r) => s + r.timing.idleSec, 0).toFixed(2));
    const expected = Number(bucket.expectedTotalSec.toFixed(2));
    const diagnosisCounts: Partial<Record<BehavioralDiagnosis, number>> = {};
    for (const r of reports) {
      if (r.diagnosis) {
        diagnosisCounts[r.diagnosis] = (diagnosisCounts[r.diagnosis] ?? 0) + 1;
      }
    }
    return {
      subject,
      questionCount: reports.length,
      attemptedCount: attempted.length,
      skippedCount: reports.length - attempted.length,
      totalActiveSec: totalActive,
      totalAwaySec: totalAway,
      totalIdleSec: totalIdle,
      avgActiveSecPerQ: reports.length > 0 ? Number((totalActive / reports.length).toFixed(2)) : 0,
      expectedTotalSec: expected,
      paceRatio: expected > 0 ? Number((totalActive / expected).toFixed(2)) : 0,
      avgConfidence:
        attempted.length > 0
          ? Number(
              (attempted.reduce((s, r) => s + r.confidence.score, 0) / attempted.length).toFixed(1)
            )
          : 0,
      diagnosisCounts,
    };
  });
}

export const TelemetryInsightsPanel: React.FC<TelemetryInsightsPanelProps> = ({
  telemetry,
  reviews,
  sectionLabel,
}) => {
  const derived = useMemo(() => {
    if (!telemetry || telemetry.perQuestion.length === 0) return null;

    const attempted = telemetry.perQuestion.filter((q) => q.confidence.tier !== 'SKIPPED');
    const avgBreakdown = {
      stability:
        attempted.length > 0
          ? Math.round(
              attempted.reduce((s, q) => s + q.confidence.breakdown.stability, 0) / attempted.length
            )
          : 0,
      pace:
        attempted.length > 0
          ? Math.round(
              attempted.reduce((s, q) => s + q.confidence.breakdown.pace, 0) / attempted.length
            )
          : 0,
      exploration:
        attempted.length > 0
          ? Math.round(
              attempted.reduce((s, q) => s + q.confidence.breakdown.exploration, 0) /
                attempted.length
            )
          : 0,
      commitment:
        attempted.length > 0
          ? Math.round(
              attempted.reduce((s, q) => s + q.confidence.breakdown.commitment, 0) /
                attempted.length
            )
          : 0,
    };

    const sections = deriveFallbackSections(telemetry, reviews);
    const activeTimes = telemetry.perQuestion
      .filter((q) => q.timing.visitCount > 0 || q.timing.totalActiveSec > 0)
      .map((q) => q.timing.totalActiveSec);

    const sessionTiming = telemetry.sessionTiming ?? {
      totalActiveSec: Number(
        telemetry.perQuestion.reduce((s, q) => s + q.timing.totalActiveSec, 0).toFixed(2)
      ),
      totalAwaySec: Number(
        telemetry.perQuestion.reduce((s, q) => s + q.timing.awaySec, 0).toFixed(2)
      ),
      totalIdleSec: Number(
        telemetry.perQuestion.reduce((s, q) => s + q.timing.idleSec, 0).toFixed(2)
      ),
      totalElapsedSec: Number(
        telemetry.perQuestion
          .reduce((s, q) => s + q.timing.totalActiveSec + q.timing.awaySec + q.timing.idleSec, 0)
          .toFixed(2)
      ),
      expectedTotalSec: Number(
        sections.reduce((s, sec) => s + sec.expectedTotalSec, 0).toFixed(2)
      ),
      paceRatio: 0,
      avgActiveSecPerQ:
        telemetry.perQuestion.length > 0
          ? Number(
              (
                telemetry.perQuestion.reduce((s, q) => s + q.timing.totalActiveSec, 0) /
                telemetry.perQuestion.length
              ).toFixed(2)
            )
          : 0,
      fastestQuestionSec:
        activeTimes.length > 0 ? Number(Math.min(...activeTimes).toFixed(2)) : null,
      slowestQuestionSec:
        activeTimes.length > 0 ? Number(Math.max(...activeTimes).toFixed(2)) : null,
    };

    const effectivePaceRatio =
      sessionTiming.paceRatio > 0
        ? sessionTiming.paceRatio
        : sessionTiming.expectedTotalSec > 0
          ? Number((sessionTiming.totalActiveSec / sessionTiming.expectedTotalSec).toFixed(2))
          : 0;

    const visitedCount = activeTimes.length;
    const avgVisitedSec =
      visitedCount > 0
        ? Number((sessionTiming.totalActiveSec / visitedCount).toFixed(2))
        : sessionTiming.avgActiveSecPerQ;
    const isPartialVisit = visitedCount > 0 && visitedCount < telemetry.perQuestion.length;

    return {
      attemptedCount: attempted.length,
      visitedCount,
      isPartialVisit,
      avgVisitedSec,
      avgConfidence: telemetry.summary.avgConfidence,
      avgBreakdown,
      sections,
      sessionTiming: { ...sessionTiming, paceRatio: effectivePaceRatio },
    };
  }, [telemetry, reviews]);

  if (!telemetry || !derived) {
    return (
      <section
        aria-label="Confidence Meter and Section Timing"
        className="rounded-2xl bg-white border border-[#E6E2DA] p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
      >
        <div className="space-y-1">
          <div className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#5E5952]">
            <Gauge className="w-4 h-4 text-[#264962]" aria-hidden="true" />
            <span>Confidence Meter &amp; Section Timing</span>
          </div>
          <p className="text-sm text-[#5E5952]">
            Behavioral timing and confidence telemetry were not recorded for this older attempt.
            Complete a fresh session or retake to view live confidence meters and section-by-section
            pacing.
          </p>
        </div>
      </section>
    );
  }

  const confMeta = getConfidenceTierMeta(derived.avgConfidence, derived.attemptedCount > 0);
  const hasSessionActiveTime = derived.sessionTiming.totalActiveSec > 0;
  const paceMeta = getPaceStatusMeta(derived.sessionTiming.paceRatio, hasSessionActiveTime);
  const clampedConf = Math.max(0, Math.min(100, derived.avgConfidence));
  const patternItems = [
    {
      label: 'Overthinking (R→W)',
      value: telemetry.summary.rightToWrongSwitches,
      hint: 'Right changed to wrong',
      icon: Repeat,
      activeClass: 'bg-[#F9EFE8] border-[#E7CFC0] text-[#864427]',
    },
    {
      label: 'Confident Traps',
      value: telemetry.summary.dangerousMisconceptions,
      hint: 'High confidence, wrong',
      icon: AlertTriangle,
      activeClass: 'bg-[#F9EFE8] border-[#E7CFC0] text-[#864427]',
    },
    {
      label: 'Lucky / Rush Guesses',
      value: telemetry.summary.luckyGuesses,
      hint: 'Low read-time or fragile',
      icon: Zap,
      activeClass: 'bg-[#FFFBEB] border-[#F2C97D] text-[#92400E]',
    },
    {
      label: 'Time Traps',
      value: telemetry.summary.timeTrapSinks,
      hint: 'Slow without scoring',
      icon: Timer,
      activeClass: 'bg-[#F9EFE8] border-[#E7CFC0] text-[#864427]',
    },
    {
      label: 'Smart Skips',
      value: telemetry.summary.smartSkips,
      hint: 'Avoided negative marks',
      icon: ShieldCheck,
      activeClass: 'bg-[#EBF2EC] border-[#B7D1BC] text-[#1D472E]',
    },
  ];

  const breakdownBars = [
    { label: 'Selection Stability', value: derived.avgBreakdown.stability, desc: 'Low switching' },
    { label: 'Reading & Pace', value: derived.avgBreakdown.pace, desc: 'Balanced speed' },
    { label: 'Exploration Focus', value: derived.avgBreakdown.exploration, desc: 'Low oscillation' },
    { label: 'Commit Crispness', value: derived.avgBreakdown.commitment, desc: 'Decisive lock' },
  ];

  return (
    <section
      aria-label="Confidence Meter and Section Timing"
      className="rounded-2xl bg-white border border-[#E6E2DA] p-5 sm:p-8 space-y-6"
    >
      {/* Header Row */}
      <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-[#E6E2DA]">
        <div className="space-y-0.5">
          <h2 className="font-display text-xl sm:text-2xl font-semibold text-[#23211E] inline-flex items-center gap-2">
            <Gauge className="w-5 h-5 text-[#254D34]" aria-hidden="true" />
            <span>Confidence Meter &amp; Section Time Analysis</span>
          </h2>
          <p className="text-xs text-[#5E5952]">
            {sectionLabel ? `${sectionLabel} · ` : ''}Measured from active reading time, option
            switches, hover hesitation, and revisit loops.
          </p>
        </div>

        <span
          className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[11px] font-mono font-medium tabular-nums ${
            telemetry.serverVerified
              ? 'bg-[#EBF2EC] border-[#B7D1BC] text-[#1D472E]'
              : 'bg-[#F3F1EC] border-[#E6E2DA] text-[#5E5952]'
          }`}
        >
          <ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" />
          <span>{telemetry.serverVerified ? 'Backend Verified' : 'Session Telemetry'}</span>
        </span>
      </div>

      {/* Primary Two-Card Deck: Confidence Meter + Time Taken */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Card 1: Confidence Meter */}
        <div className="lg:col-span-6 rounded-xl bg-[#FAF9F6] border border-[#E6E2DA] p-5 space-y-5">
          <div className="flex items-start justify-between gap-4">
            <div className="space-y-1">
              <p className="text-xs font-semibold uppercase tracking-wider text-[#5E5952]">
                Overall Confidence Meter
              </p>
              <div className="flex items-baseline gap-2">
                <span className={`font-mono text-4xl font-bold tabular-nums ${confMeta.textColor}`}>
                  {derived.attemptedCount > 0 ? Math.round(derived.avgConfidence) : '—'}
                </span>
                <span className="font-mono text-sm text-[#5E5952] tabular-nums">/ 100</span>
              </div>
            </div>

            <div
              className={`rounded-lg border px-3 py-1.5 inline-flex items-center gap-1.5 text-xs font-semibold ${confMeta.surfaceClass} ${confMeta.textColor}`}
            >
              {derived.attemptedCount > 0 && derived.avgConfidence >= 72 ? (
                <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              ) : derived.attemptedCount > 0 && derived.avgConfidence >= 48 ? (
                <AlertTriangle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              ) : (
                <MinusCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              )}
              <span>{confMeta.label}</span>
            </div>
          </div>

          {/* Horizontal Segmented Confidence Gauge */}
          <div className="space-y-2">
            <div
              className="relative h-4 w-full rounded-full bg-[#EAE5DC] overflow-hidden"
              role="meter"
              aria-label="Overall Confidence Score"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={Math.round(clampedConf)}
            >
              <div
                className={`h-full rounded-full transition-all duration-500 ${confMeta.barColor}`}
                style={{ width: `${derived.attemptedCount > 0 ? clampedConf : 0}%` }}
              />
              {/* Threshold ticks at 48 (Medium) and 72 (High) */}
              <div
                className="absolute inset-y-0 w-[2px] bg-white/85"
                style={{ left: '48%' }}
                aria-hidden="true"
              />
              <div
                className="absolute inset-y-0 w-[2px] bg-white/85"
                style={{ left: '72%' }}
                aria-hidden="true"
              />
            </div>
            <div className="hidden sm:block relative h-4 text-[11px] font-mono text-[#5E5952] tabular-nums">
              <span className="absolute left-0 top-0">0 · Low</span>
              <span className="absolute top-0 -translate-x-1/2" style={{ left: '48%' }}>
                48 · Med
              </span>
              <span className="absolute top-0 -translate-x-1/2" style={{ left: '72%' }}>
                72 · High
              </span>
              <span className="absolute right-0 top-0">100</span>
            </div>
            <div className="flex sm:hidden items-center justify-between text-[11px] font-mono text-[#5E5952] tabular-nums">
              <span>0 · Low</span>
              <span>48 · Med</span>
              <span>72 · High</span>
              <span>100</span>
            </div>
          </div>

          {/* 4 Sub-score Breakdown Bars */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-5 gap-y-3 pt-3 border-t border-[#E6E2DA]">
            {breakdownBars.map((bar) => (
              <div key={bar.label} className="space-y-1">
                <div className="flex items-center justify-between text-xs gap-2">
                  <span className="font-medium text-[#23211E]">{bar.label}</span>
                  <span className="font-mono font-semibold text-[#23211E] tabular-nums">
                    {bar.value}%
                  </span>
                </div>
                <div className="h-2 w-full rounded-full bg-[#EAE5DC] overflow-hidden">
                  <div
                    className={`h-full rounded-full ${
                      bar.value >= 72
                        ? 'bg-[#254D34]'
                        : bar.value >= 48
                          ? 'bg-[#D97706]'
                          : 'bg-[#B4532A]'
                    }`}
                    style={{ width: `${Math.max(0, Math.min(100, bar.value))}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Card 2: Total Time Taken & Pacing */}
        <div className="lg:col-span-6 rounded-xl bg-[#FAF9F6] border border-[#E6E2DA] p-5 flex flex-col justify-between gap-5">
          <div className="flex items-start justify-between gap-4">
            <div className="space-y-1">
              <p className="text-xs font-semibold uppercase tracking-wider text-[#5E5952]">
                Active Time Taken
              </p>
              <div className="flex items-baseline gap-2.5 flex-wrap">
                <span className="font-mono text-4xl font-bold text-[#23211E] tabular-nums">
                  {formatDurationSec(derived.sessionTiming.totalActiveSec)}
                </span>
                {derived.sessionTiming.expectedTotalSec > 0 && (
                  <span className="font-mono text-xs text-[#5E5952] tabular-nums">
                    Target {formatDurationSec(derived.sessionTiming.expectedTotalSec)}
                  </span>
                )}
              </div>
            </div>

            <div className={`text-right shrink-0 space-y-0.5 ${paceMeta.color}`}>
              <p className="inline-flex items-center gap-1.5 text-xs font-semibold">
                <Clock className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{paceMeta.label}</span>
              </p>
              <p className="font-mono text-lg font-bold tabular-nums">
                {formatPaceRatio(derived.sessionTiming.paceRatio, hasSessionActiveTime)}
              </p>
            </div>
          </div>

          {/* Pace vs Target Visual Bar */}
          {derived.sessionTiming.expectedTotalSec > 0 && (
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-[11px] font-mono text-[#5E5952] tabular-nums">
                <span>Pace vs IRT Expected Time</span>
                <span>
                  {formatDurationSec(derived.sessionTiming.totalActiveSec)} /{' '}
                  {formatDurationSec(derived.sessionTiming.expectedTotalSec)}
                </span>
              </div>
              <div className="relative h-3.5 w-full rounded-full bg-[#EAE5DC] overflow-hidden">
                <div
                  className={`h-full rounded-full transition-all duration-500 ${paceMeta.barColor}`}
                  style={{
                    width: `${Math.min(
                      100,
                      Math.max(
                        2,
                        (derived.sessionTiming.totalActiveSec /
                          Math.max(1, derived.sessionTiming.expectedTotalSec)) *
                          100
                      )
                    )}%`,
                  }}
                />
              </div>
            </div>
          )}

          {/* Crisp 4-Cell Timing Grid */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-3 border-t border-[#E6E2DA]">
            <div className="space-y-1">
              <p className="text-[11px] leading-4 h-4 flex items-center text-[#5E5952] whitespace-nowrap">
                {derived.isPartialVisit ? 'Avg / Visited Q' : 'Avg / Question'}
              </p>
              <p className="font-mono text-base font-semibold text-[#23211E] tabular-nums">
                {formatDurationSec(derived.avgVisitedSec)}
              </p>
            </div>
            <div className="space-y-1">
              <p className="text-[11px] leading-4 h-4 flex items-center text-[#5E5952] whitespace-nowrap">
                Fastest Q
              </p>
              <p className="font-mono text-base font-semibold text-[#1D472E] tabular-nums">
                {derived.sessionTiming.fastestQuestionSec !== null
                  ? formatDurationSec(derived.sessionTiming.fastestQuestionSec)
                  : '—'}
              </p>
            </div>
            <div className="space-y-1">
              <p className="text-[11px] leading-4 h-4 flex items-center text-[#5E5952] whitespace-nowrap">
                Slowest Q
              </p>
              <p className="font-mono text-base font-semibold text-[#864427] tabular-nums">
                {derived.sessionTiming.slowestQuestionSec !== null
                  ? formatDurationSec(derived.sessionTiming.slowestQuestionSec)
                  : '—'}
              </p>
            </div>
            <div className="space-y-1">
              <p className="text-[11px] leading-4 h-4 flex items-center gap-1 text-[#5E5952] whitespace-nowrap">
                <EyeOff className="w-3 h-3 shrink-0" aria-hidden="true" />
                <span>Away / Idle</span>
              </p>
              <p className="font-mono text-base font-semibold text-[#5E5952] tabular-nums">
                {formatDurationSec(
                  derived.sessionTiming.totalAwaySec + derived.sessionTiming.totalIdleSec
                )}
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Section-by-Section Time Taken Breakdown */}
      <div className="space-y-3 pt-2 border-t border-[#E6E2DA]">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-[#5E5952] inline-flex items-center gap-1.5">
            <Timer className="w-3.5 h-3.5 text-[#264962]" aria-hidden="true" />
            <span>Time Taken by Section</span>
          </h3>
          <span className="text-[11px] font-mono text-[#5E5952] tabular-nums">
            {derived.sections.length} {derived.sections.length === 1 ? 'section' : 'sections'} tracked
          </span>
        </div>

        {/* Desktop Table */}
        <div className="hidden md:block rounded-xl border border-[#E6E2DA] overflow-hidden">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-[#F3F1EC] text-[11px] font-semibold uppercase tracking-wider text-[#5E5952] border-b border-[#E6E2DA]">
                <th className="py-2.5 px-4">Section</th>
                <th className="py-2.5 px-3 text-right">Attempted</th>
                <th className="py-2.5 px-3 text-right">Time Taken</th>
                <th className="py-2.5 px-3 text-right">Avg / Q</th>
                <th className="py-2.5 px-3 text-right">Target</th>
                <th className="py-2.5 px-4 w-44">Pace Ratio</th>
                <th className="py-2.5 px-3 text-right">Confidence</th>
                <th className="py-2.5 px-4 text-right">Key Signal</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E6E2DA] text-sm">
              {derived.sections.map((sec) => {
                const meta = getSubjectMeta(sec.subject);
                const secHasTime = sec.totalActiveSec > 0;
                const secPace = getPaceStatusMeta(sec.paceRatio, secHasTime);
                const secConf = getConfidenceTierMeta(sec.avgConfidence, sec.attemptedCount > 0);
                const fillPct =
                  sec.expectedTotalSec > 0
                    ? Math.min(100, Math.max(secHasTime ? 2 : 0, (sec.totalActiveSec / sec.expectedTotalSec) * 100))
                    : 0;
                return (
                  <tr key={sec.subject} className="bg-white hover:bg-[#FAF9F6] transition-colors">
                    <td className="py-3 px-4 font-semibold text-[#23211E]">{meta.shortName}</td>
                    <td className="py-3 px-3 text-right font-mono text-xs text-[#5E5952] tabular-nums">
                      {sec.attemptedCount}/{sec.questionCount}
                    </td>
                    <td className="py-3 px-3 text-right font-mono font-semibold text-[#23211E] tabular-nums">
                      {formatDurationSec(sec.totalActiveSec)}
                    </td>
                    <td className="py-3 px-3 text-right font-mono text-xs text-[#5E5952] tabular-nums">
                      {formatDurationSec(sec.avgActiveSecPerQ)}
                    </td>
                    <td className="py-3 px-3 text-right font-mono text-xs text-[#5E5952] tabular-nums">
                      {formatDurationSec(sec.expectedTotalSec)}
                    </td>
                    <td className="py-3 px-4">
                      <div className="flex items-center gap-2">
                        <div className="h-2 flex-1 rounded-full bg-[#EAE5DC] overflow-hidden">
                          <div
                            className={`h-full rounded-full ${secPace.barColor}`}
                            style={{ width: `${fillPct}%` }}
                          />
                        </div>
                        <span
                          className={`font-mono text-xs font-semibold tabular-nums min-w-[3.25rem] text-right ${secPace.color}`}
                        >
                          {formatPaceRatio(sec.paceRatio, secHasTime)}
                        </span>
                      </div>
                    </td>
                    <td
                      className={`py-3 px-3 text-right font-mono text-xs font-semibold tabular-nums ${secConf.textColor}`}
                    >
                      {sec.attemptedCount > 0 ? `${Math.round(sec.avgConfidence)}%` : '—'}
                    </td>
                    <td className="py-3 px-4 text-right text-xs text-[#5E5952] whitespace-nowrap">
                      {getTopSectionSignal(sec.diagnosisCounts)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {/* Mobile Stacked Section Rows */}
        <div className="md:hidden divide-y divide-[#E6E2DA] rounded-xl border border-[#E6E2DA] overflow-hidden">
          {derived.sections.map((sec) => {
            const meta = getSubjectMeta(sec.subject);
            const secHasTime = sec.totalActiveSec > 0;
            const secPace = getPaceStatusMeta(sec.paceRatio, secHasTime);
            const secConf = getConfidenceTierMeta(sec.avgConfidence, sec.attemptedCount > 0);
            const fillPct =
              sec.expectedTotalSec > 0
                ? Math.min(100, Math.max(secHasTime ? 2 : 0, (sec.totalActiveSec / sec.expectedTotalSec) * 100))
                : 0;
            return (
              <div key={sec.subject} className="bg-white p-4 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-sm text-[#23211E]">{meta.shortName}</span>
                  <span className="font-mono text-base font-bold text-[#23211E] tabular-nums">
                    {formatDurationSec(sec.totalActiveSec)}
                  </span>
                </div>
                <div className="h-2 w-full rounded-full bg-[#EAE5DC] overflow-hidden">
                  <div
                    className={`h-full rounded-full ${secPace.barColor}`}
                    style={{ width: `${fillPct}%` }}
                  />
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono tabular-nums text-[#5E5952]">
                  <span>
                    {sec.attemptedCount}/{sec.questionCount} Qs · Avg{' '}
                    {formatDurationSec(sec.avgActiveSecPerQ)} / Target{' '}
                    {formatDurationSec(sec.expectedTotalSec)}
                  </span>
                  <span className={`font-semibold ${secPace.color}`}>
                    {formatPaceRatio(sec.paceRatio, secHasTime)}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2 text-[11px] text-[#5E5952]">
                  <span className={`font-mono font-semibold tabular-nums ${secConf.textColor}`}>
                    Conf {sec.attemptedCount > 0 ? `${Math.round(sec.avgConfidence)}%` : '—'}
                  </span>
                  <span>{getTopSectionSignal(sec.diagnosisCounts)}</span>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Behavioral Pattern Summary Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3 pt-1">
        {patternItems.map((item) => {
          const Icon = item.icon;
          const active = item.value > 0;
          return (
            <div
              key={item.label}
              className={`rounded-xl border px-3.5 py-3 space-y-1 ${
                active ? item.activeClass : 'bg-[#FAF9F6] border-[#E6E2DA] text-[#5E5952]'
              }`}
            >
              <div className="flex items-center justify-between gap-1.5">
                <Icon className="w-3.5 h-3.5 shrink-0 opacity-85" aria-hidden="true" />
                <span className="font-mono text-lg font-bold tabular-nums">{item.value}</span>
              </div>
              <p className="text-xs font-semibold leading-tight text-[#23211E]">{item.label}</p>
              <p className="text-[11px] leading-snug opacity-85">{item.hint}</p>
            </div>
          );
        })}
      </div>
    </section>
  );
};

interface QuestionTelemetryStripProps {
  telemetry?: QuestionTelemetryReport;
  expectedTimeSec?: number;
}

export const QuestionTelemetryStrip: React.FC<QuestionTelemetryStripProps> = ({
  telemetry,
  expectedTimeSec,
}) => {
  if (!telemetry) return null;

  const diagMeta = getDiagnosisMeta(telemetry.diagnosis);
  const confMeta = getConfidenceTierMeta(
    telemetry.confidence.score,
    telemetry.confidence.tier !== 'SKIPPED'
  );
  const targetSec =
    typeof expectedTimeSec === 'number' && Number.isFinite(expectedTimeSec)
      ? Math.max(10, Math.round(expectedTimeSec))
      : 55;
  const hasQTime = telemetry.timing.totalActiveSec > 0;
  const paceMeta = getPaceStatusMeta(telemetry.timing.paceRatio, hasQTime);

  const diagToneClass =
    diagMeta?.tone === 'positive'
      ? 'bg-[#EBF2EC] border-[#B7D1BC] text-[#1D472E]'
      : diagMeta?.tone === 'negative'
        ? 'bg-[#F9EFE8] border-[#E7CFC0] text-[#864427]'
        : diagMeta?.tone === 'caution'
          ? 'bg-[#FFFBEB] border-[#F2C97D] text-[#92400E]'
          : 'bg-[#F3F1EC] border-[#E6E2DA] text-[#5E5952]';

  return (
    <div className="rounded-xl bg-[#FAF9F6] border border-[#E6E2DA] px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-x-4 gap-y-2.5 text-xs">
      {/* Left: Time Taken + Switches */}
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 font-mono tabular-nums text-[#5E5952]">
        <span className="inline-flex items-center gap-1.5 text-[#23211E] font-semibold">
          <Clock className="w-3.5 h-3.5 text-[#264962]" aria-hidden="true" />
          <span>{formatDurationSec(telemetry.timing.totalActiveSec)}</span>
          <span className="font-normal text-[#5E5952]">/ {targetSec}s</span>
          <span className={`font-semibold ${paceMeta.color}`}>
            ({formatPaceRatio(telemetry.timing.paceRatio, hasQTime)})
          </span>
        </span>

        {telemetry.behavior.optionSwitchCount > 0 && (
          <span className="inline-flex items-center gap-1 text-[#864427]">
            <Repeat className="w-3 h-3" aria-hidden="true" />
            <span>
              {telemetry.behavior.optionSwitchCount}{' '}
              {telemetry.behavior.optionSwitchCount === 1 ? 'switch' : 'switches'}
            </span>
          </span>
        )}

        {telemetry.timing.visitCount > 1 && (
          <span>{telemetry.timing.visitCount} visits</span>
        )}

        {telemetry.timing.commitLatencySec > 0.5 && (
          <span>Commit {formatDurationSec(telemetry.timing.commitLatencySec)}</span>
        )}
      </div>

      {/* Right: Mini Confidence Meter + Diagnosis */}
      <div className="flex flex-wrap items-center gap-3">
        {telemetry.confidence.tier !== 'SKIPPED' ? (
          <div className="inline-flex items-center gap-2">
            <span className="text-[11px] font-medium text-[#5E5952]">Confidence</span>
            <div
              className="w-16 h-2 rounded-full bg-[#EAE5DC] overflow-hidden"
              role="meter"
              aria-label="Question Confidence Score"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={telemetry.confidence.score}
            >
              <div
                className={`h-full rounded-full ${confMeta.barColor}`}
                style={{ width: `${Math.max(4, Math.min(100, telemetry.confidence.score))}%` }}
              />
            </div>
            <span className={`font-mono font-semibold tabular-nums ${confMeta.textColor}`}>
              {telemetry.confidence.score}% · {confMeta.shortLabel}
            </span>
          </div>
        ) : (
          <span className="font-mono text-[11px] text-[#5E5952]">Skipped · 0% conf</span>
        )}

        {diagMeta && (
          <span
            title={diagMeta.description}
            className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-semibold ${diagToneClass}`}
          >
            {diagMeta.tone === 'positive' ? (
              <Sparkles className="w-3 h-3" aria-hidden="true" />
            ) : diagMeta.tone === 'negative' ? (
              <AlertTriangle className="w-3 h-3" aria-hidden="true" />
            ) : (
              <Gauge className="w-3 h-3" aria-hidden="true" />
            )}
            <span>{diagMeta.label}</span>
          </span>
        )}
      </div>
    </div>
  );
};
