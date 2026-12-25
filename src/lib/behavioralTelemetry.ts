import type {
  GradedQuizResult,
  MistakeBookmarkItem,
  MistakesDrillResult,
  OptionKey,
  OrderingParts,
  PracticeTrackSlug,
  QuestionRecord,
  QuestionReviewItem,
  StoredQuizAttempt,
} from '../types/quiz';

export type PointerMode = 'mouse' | 'touch' | 'pen' | 'unknown';

export type BehavioralDiagnosis =
  | 'CONFIDENT_MASTERY'
  | 'SOLVED_WITH_EFFORT'
  | 'OVERTHINKING_SABOTAGE'
  | 'DANGEROUS_MISCONCEPTION'
  | 'FRAGILE_LUCKY_GUESS'
  | 'BLIND_RUSH_GUESS'
  | 'TIME_TRAP_SINK'
  | 'SMART_STRATEGIC_SKIP'
  | 'UNCERTAIN_WRONG';

export interface QuestionMeta {
  id: string | number;
  wordCount: number; // Total words in stem + options (for minReadTimeMs)
  expectedTimeSec?: number; // From IRT cutoff engine (default 55s)
}

interface VisitRecord {
  visitNumber: number;
  enteredAtMs: number;
  activeMs: number;
  awayMs: number;
  idleMs: number;
}

interface SelectionEvent {
  optionId: string;
  atActiveMs: number;
}

interface InternalQuestionState {
  meta: QuestionMeta;
  visits: VisitRecord[];
  activeVisitStartPerf: number | null;
  lastActivityPerf: number;
  awayStartPerf: number | null;
  totalActiveMs: number;
  totalAwayMs: number;
  totalIdleMs: number;

  // Timing milestones (relative to cumulative active time on this question)
  timeToFirstInteractionMs: number | null;
  timeToFirstSelectionMs: number | null;
  lastSelectionAtActiveMs: number | null;
  commitLatencyMs: number;

  // Option selection dynamics
  selectionHistory: SelectionEvent[];
  currentSelection: string | null;
  clearCount: number;
  reviewToggleCount: number;
  isMarkedForReview: boolean;

  // Cursor / Hover / Scroll dynamics
  pointerMode: PointerMode;
  activeHoverOption: string | null;
  activeHoverStartPerf: number | null;
  seenHoverOptions: Set<string>;
  lastIntentionalHoverOption: string | null;
  hoverOscillations: number;
  postSelectionHoverCount: number;
  optionHoverDwellMs: Record<string, number>;
  stemRevisitCount: number;
}

export interface QuestionTelemetryReport {
  questionId: string | number;
  pointerMode: PointerMode;
  timing: {
    totalActiveSec: number;
    firstVisitSec: number;
    revisitSec: number;
    visitCount: number;
    awaySec: number;
    idleSec: number;
    timeToFirstInteractionSec: number | null;
    timeToFirstSelectionSec: number | null;
    commitLatencySec: number;
    paceRatio: number; // activeSec / expectedTimeSec
  };
  behavior: {
    optionSwitchCount: number;
    hadPingPongLoop: boolean;
    clearCount: number;
    reviewToggleCount: number;
    hoverOscillations: number;
    postSelectionHoverCount: number;
    stemRevisitCount: number;
    wasSubReadingTimeRush: boolean;
    firstSelectedOption: string | null;
    finalSelectedOption: string | null;
  };
  confidence: {
    score: number; // 0 to 100
    tier: 'HIGH' | 'MEDIUM' | 'LOW' | 'SKIPPED';
    breakdown: {
      stability: number;
      pace: number;
      exploration: number;
      commitment: number;
    };
  };
  diagnosis?: BehavioralDiagnosis;
}

export interface PaperTelemetrySummary {
  avgConfidence: number;
  rightToWrongSwitches: number;
  dangerousMisconceptions: number;
  luckyGuesses: number;
  timeTrapSinks: number;
  smartSkips: number;
}

export interface SessionTimingSummary {
  totalActiveSec: number;
  totalAwaySec: number;
  totalIdleSec: number;
  totalElapsedSec: number;
  expectedTotalSec: number;
  paceRatio: number;
  avgActiveSecPerQ: number;
  fastestQuestionSec: number | null;
  slowestQuestionSec: number | null;
}

export interface SectionTimingEntry {
  subject: PracticeTrackSlug;
  questionCount: number;
  attemptedCount: number;
  skippedCount: number;
  totalActiveSec: number;
  totalAwaySec: number;
  totalIdleSec: number;
  avgActiveSecPerQ: number;
  expectedTotalSec: number;
  paceRatio: number;
  avgConfidence: number;
  diagnosisCounts: Partial<Record<BehavioralDiagnosis, number>>;
}

export interface PaperTelemetryReport {
  perQuestion: QuestionTelemetryReport[];
  summary: PaperTelemetrySummary;
  sessionTiming?: SessionTimingSummary;
  sectionTiming?: SectionTimingEntry[];
  serverVerified?: boolean;
  computedAt?: string;
}

export interface DiagnosisDisplayMeta {
  label: string;
  shortLabel: string;
  tone: 'positive' | 'caution' | 'negative' | 'neutral';
  description: string;
}

export const DIAGNOSIS_DISPLAY_MAP: Record<BehavioralDiagnosis, DiagnosisDisplayMeta> = {
  CONFIDENT_MASTERY: {
    label: 'Confident Mastery',
    shortLabel: 'Mastery',
    tone: 'positive',
    description: 'Answered correctly with steady selection and efficient pace.',
  },
  SOLVED_WITH_EFFORT: {
    label: 'Solved With Effort',
    shortLabel: 'Effort',
    tone: 'positive',
    description: 'Reached the right answer through deliberation or revisits.',
  },
  OVERTHINKING_SABOTAGE: {
    label: 'Overthinking Switch',
    shortLabel: 'R→W Switch',
    tone: 'negative',
    description: 'Initially selected the right option, then changed to a wrong one.',
  },
  DANGEROUS_MISCONCEPTION: {
    label: 'Confident Misconception',
    shortLabel: 'Trap',
    tone: 'negative',
    description: 'High confidence in an incorrect option — prioritize concept review.',
  },
  FRAGILE_LUCKY_GUESS: {
    label: 'Fragile Lucky Guess',
    shortLabel: 'Lucky Guess',
    tone: 'caution',
    description: 'Correct outcome despite low confidence or heavy oscillation.',
  },
  BLIND_RUSH_GUESS: {
    label: 'Sub-Reading Rush',
    shortLabel: 'Rush Guess',
    tone: 'caution',
    description: 'Submitted faster than realistic reading speed for this question length.',
  },
  TIME_TRAP_SINK: {
    label: 'Time Trap Sink',
    shortLabel: 'Time Trap',
    tone: 'negative',
    description: 'Spent well over target time without securing a correct answer.',
  },
  SMART_STRATEGIC_SKIP: {
    label: 'Smart Strategic Skip',
    shortLabel: 'Smart Skip',
    tone: 'neutral',
    description: 'Cut losses quickly on an uncertain question to avoid negative marking.',
  },
  UNCERTAIN_WRONG: {
    label: 'Uncertain Incorrect',
    shortLabel: 'Uncertain',
    tone: 'caution',
    description: 'Low-to-medium confidence incorrect attempt.',
  },
};

export function getDiagnosisMeta(diagnosis?: BehavioralDiagnosis): DiagnosisDisplayMeta | null {
  if (!diagnosis) return null;
  return DIAGNOSIS_DISPLAY_MAP[diagnosis] ?? null;
}

export function formatDurationSec(seconds: number): string {
  const safe = Number.isFinite(seconds) ? Math.max(0, seconds) : 0;
  if (safe < 60) {
    return `${safe < 10 && safe > 0 ? safe.toFixed(1) : Math.round(safe)}s`;
  }
  const totalWhole = Math.round(safe);
  const mins = Math.floor(totalWhole / 60);
  const secs = totalWhole % 60;
  if (mins >= 60) {
    const hrs = Math.floor(mins / 60);
    const remMins = mins % 60;
    return `${hrs}h ${String(remMins).padStart(2, '0')}m`;
  }
  return `${mins}m ${String(secs).padStart(2, '0')}s`;
}

function classifyBehavioralDiagnosis(params: {
  finalSelectedOption: string | null;
  firstSelectedOption: string | null;
  correctOptionId: string;
  confidenceScore: number;
  paceRatio: number;
  wasSubReadingTimeRush: boolean;
}): BehavioralDiagnosis {
  const {
    finalSelectedOption,
    firstSelectedOption,
    correctOptionId,
    confidenceScore,
    paceRatio,
    wasSubReadingTimeRush,
  } = params;

  const isCorrect = finalSelectedOption === correctOptionId;

  if (finalSelectedOption === null) {
    return paceRatio <= 0.65 ? 'SMART_STRATEGIC_SKIP' : 'TIME_TRAP_SINK';
  }
  if (!isCorrect && firstSelectedOption === correctOptionId) {
    return 'OVERTHINKING_SABOTAGE';
  }
  if (wasSubReadingTimeRush) {
    return 'BLIND_RUSH_GUESS';
  }
  if (isCorrect && confidenceScore < 48) {
    return 'FRAGILE_LUCKY_GUESS';
  }
  if (!isCorrect && confidenceScore >= 72) {
    return 'DANGEROUS_MISCONCEPTION';
  }
  if (!isCorrect && paceRatio > 1.6) {
    return 'TIME_TRAP_SINK';
  }
  if (isCorrect && confidenceScore >= 72 && paceRatio <= 1.35) {
    return 'CONFIDENT_MASTERY';
  }
  if (isCorrect) {
    return 'SOLVED_WITH_EFFORT';
  }
  return 'UNCERTAIN_WRONG';
}

function summarizePerQuestion(perQuestion: QuestionTelemetryReport[]): PaperTelemetrySummary {
  const attempted = perQuestion.filter((r) => r.confidence.tier !== 'SKIPPED');
  const avgConfidence =
    attempted.length > 0
      ? Number(
          (attempted.reduce((s, r) => s + r.confidence.score, 0) / attempted.length).toFixed(1)
        )
      : 0;

  return {
    avgConfidence,
    rightToWrongSwitches: perQuestion.filter((r) => r.diagnosis === 'OVERTHINKING_SABOTAGE')
      .length,
    dangerousMisconceptions: perQuestion.filter((r) => r.diagnosis === 'DANGEROUS_MISCONCEPTION')
      .length,
    luckyGuesses: perQuestion.filter(
      (r) => r.diagnosis === 'FRAGILE_LUCKY_GUESS' || r.diagnosis === 'BLIND_RUSH_GUESS'
    ).length,
    timeTrapSinks: perQuestion.filter((r) => r.diagnosis === 'TIME_TRAP_SINK').length,
    smartSkips: perQuestion.filter((r) => r.diagnosis === 'SMART_STRATEGIC_SKIP').length,
  };
}

function round2(n: number): number {
  return Number((Number.isFinite(n) ? n : 0).toFixed(2));
}

function safeNonNeg(n: unknown, max: number): number {
  if (typeof n !== 'number' || !Number.isFinite(n)) return 0;
  return clamp(n, 0, max);
}

/**
 * Authoritatively verifies and enriches a submitted behavioral telemetry report against
 * the canonical question bank (correctOption, subject, expectedTimeSec) and sanitized answers.
 * Safe for both Express server grading routes and static-mode fallback.
 */
export function computeAuthoritativePaperTelemetry(
  questions: Array<
    Pick<QuestionRecord, 'id' | 'subject' | 'correctOption' | 'expectedTimeSec'> &
      Partial<WordCountQuestionLike>
  >,
  rawTelemetry: Partial<PaperTelemetryReport> | undefined,
  sanitizedAnswers: Record<string, OptionKey | null>,
  computedAt: string = new Date().toISOString()
): PaperTelemetryReport {
  const incomingById = new Map<string, QuestionTelemetryReport>();
  if (rawTelemetry && Array.isArray(rawTelemetry.perQuestion)) {
    for (const item of rawTelemetry.perQuestion) {
      if (!item || typeof item !== 'object') continue;
      const key = String(item.questionId ?? '').trim();
      if (!key) continue;
      incomingById.set(key, item);
    }
  }

  const perQuestion: QuestionTelemetryReport[] = [];
  const sectionOrder: PracticeTrackSlug[] = [];
  const sectionBuckets = new Map<
    PracticeTrackSlug,
    {
      reports: QuestionTelemetryReport[];
      expectedTotalSec: number;
    }
  >();

  let totalActiveSec = 0;
  let totalAwaySec = 0;
  let totalIdleSec = 0;
  let expectedTotalSec = 0;
  const activeTimes: number[] = [];

  for (const q of questions) {
    const incoming = incomingById.get(q.id);
    const expectedSec = Math.max(
      10,
      typeof q.expectedTimeSec === 'number' && Number.isFinite(q.expectedTimeSec)
        ? q.expectedTimeSec
        : 55
    );
    const authFinalOption = Object.prototype.hasOwnProperty.call(sanitizedAnswers, q.id)
      ? (sanitizedAnswers[q.id] ?? null)
      : null;

    const totalQActive = safeNonNeg(incoming?.timing?.totalActiveSec, 7200);
    const totalQAway = safeNonNeg(incoming?.timing?.awaySec, 7200);
    const totalQIdle = safeNonNeg(incoming?.timing?.idleSec, 7200);
    const firstVisitSec = safeNonNeg(incoming?.timing?.firstVisitSec, totalQActive);
    const revisitSec = round2(Math.max(0, totalQActive - firstVisitSec));
    const visitCount = Math.max(
      incoming ? 1 : 0,
      Math.trunc(safeNonNeg(incoming?.timing?.visitCount, 200))
    );
    const commitLatencySec = safeNonNeg(incoming?.timing?.commitLatencySec, totalQActive);
    const timeToFirstInteractionSec =
      typeof incoming?.timing?.timeToFirstInteractionSec === 'number' &&
      Number.isFinite(incoming.timing.timeToFirstInteractionSec)
        ? round2(clamp(incoming.timing.timeToFirstInteractionSec, 0, totalQActive))
        : null;
    const timeToFirstSelectionSec =
      typeof incoming?.timing?.timeToFirstSelectionSec === 'number' &&
      Number.isFinite(incoming.timing.timeToFirstSelectionSec)
        ? round2(clamp(incoming.timing.timeToFirstSelectionSec, 0, totalQActive))
        : null;
    const paceRatio = round2(totalQActive / expectedSec);

    const firstSelectedRaw = incoming?.behavior?.firstSelectedOption;
    const firstSelectedOption: string | null =
      firstSelectedRaw === 'A' ||
      firstSelectedRaw === 'B' ||
      firstSelectedRaw === 'C' ||
      firstSelectedRaw === 'D'
        ? firstSelectedRaw
        : authFinalOption;

    const wordCount =
      q.stem && q.options
        ? computeQuestionWordCount({
            stem: q.stem,
            options: q.options,
            s1: q.s1,
            s6: q.s6,
            parts: q.parts,
          })
        : 0;
    const minReadSec = Math.max(2.5, wordCount / MAX_READING_WPS);
    const wasSubReadingTimeRush =
      authFinalOption !== null && wordCount >= 18
        ? totalQActive < minReadSec
        : authFinalOption !== null && Boolean(incoming?.behavior?.wasSubReadingTimeRush);

    const rawScore = safeNonNeg(incoming?.confidence?.score, 99);
    const confidenceScore =
      authFinalOption === null
        ? 0
        : Math.round(wasSubReadingTimeRush ? Math.min(35, Math.max(1, rawScore)) : clamp(rawScore || 50, 1, 99));
    const tier: 'HIGH' | 'MEDIUM' | 'LOW' | 'SKIPPED' =
      authFinalOption === null
        ? 'SKIPPED'
        : confidenceScore >= 72
          ? 'HIGH'
          : confidenceScore >= 48
            ? 'MEDIUM'
            : 'LOW';

    const diagnosis = classifyBehavioralDiagnosis({
      finalSelectedOption: authFinalOption,
      firstSelectedOption,
      correctOptionId: q.correctOption,
      confidenceScore,
      paceRatio,
      wasSubReadingTimeRush,
    });

    const verifiedReport: QuestionTelemetryReport = {
      questionId: q.id,
      pointerMode: normalizePointerMode(incoming?.pointerMode),
      timing: {
        totalActiveSec: round2(totalQActive),
        firstVisitSec: round2(firstVisitSec),
        revisitSec,
        visitCount,
        awaySec: round2(totalQAway),
        idleSec: round2(totalQIdle),
        timeToFirstInteractionSec,
        timeToFirstSelectionSec,
        commitLatencySec: round2(commitLatencySec),
        paceRatio,
      },
      behavior: {
        optionSwitchCount: Math.trunc(safeNonNeg(incoming?.behavior?.optionSwitchCount, 100)),
        hadPingPongLoop: Boolean(incoming?.behavior?.hadPingPongLoop),
        clearCount: Math.trunc(safeNonNeg(incoming?.behavior?.clearCount, 100)),
        reviewToggleCount: Math.trunc(safeNonNeg(incoming?.behavior?.reviewToggleCount, 100)),
        hoverOscillations: Math.trunc(safeNonNeg(incoming?.behavior?.hoverOscillations, 200)),
        postSelectionHoverCount: Math.trunc(
          safeNonNeg(incoming?.behavior?.postSelectionHoverCount, 200)
        ),
        stemRevisitCount: Math.trunc(safeNonNeg(incoming?.behavior?.stemRevisitCount, 200)),
        wasSubReadingTimeRush,
        firstSelectedOption,
        finalSelectedOption: authFinalOption,
      },
      confidence: {
        score: confidenceScore,
        tier,
        breakdown: {
          stability:
            authFinalOption === null
              ? 0
              : Math.round(safeNonNeg(incoming?.confidence?.breakdown?.stability, 100)),
          pace:
            authFinalOption === null
              ? 0
              : Math.round(safeNonNeg(incoming?.confidence?.breakdown?.pace, 100)),
          exploration:
            authFinalOption === null
              ? 0
              : Math.round(safeNonNeg(incoming?.confidence?.breakdown?.exploration, 100)),
          commitment:
            authFinalOption === null
              ? 0
              : Math.round(safeNonNeg(incoming?.confidence?.breakdown?.commitment, 100)),
        },
      },
      diagnosis,
    };

    perQuestion.push(verifiedReport);
    totalActiveSec += verifiedReport.timing.totalActiveSec;
    totalAwaySec += verifiedReport.timing.awaySec;
    totalIdleSec += verifiedReport.timing.idleSec;
    expectedTotalSec += expectedSec;
    if (verifiedReport.timing.visitCount > 0 || verifiedReport.timing.totalActiveSec > 0) {
      activeTimes.push(verifiedReport.timing.totalActiveSec);
    }

    let bucket = sectionBuckets.get(q.subject);
    if (!bucket) {
      bucket = { reports: [], expectedTotalSec: 0 };
      sectionBuckets.set(q.subject, bucket);
      sectionOrder.push(q.subject);
    }
    bucket.reports.push(verifiedReport);
    bucket.expectedTotalSec += expectedSec;
  }

  const sectionTiming: SectionTimingEntry[] = sectionOrder.map((subject) => {
    const bucket = sectionBuckets.get(subject)!;
    const reports = bucket.reports;
    const attempted = reports.filter((r) => r.confidence.tier !== 'SKIPPED');
    const secActive = round2(reports.reduce((s, r) => s + r.timing.totalActiveSec, 0));
    const secAway = round2(reports.reduce((s, r) => s + r.timing.awaySec, 0));
    const secIdle = round2(reports.reduce((s, r) => s + r.timing.idleSec, 0));
    const secExpected = round2(bucket.expectedTotalSec);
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
      totalActiveSec: secActive,
      totalAwaySec: secAway,
      totalIdleSec: secIdle,
      avgActiveSecPerQ: reports.length > 0 ? round2(secActive / reports.length) : 0,
      expectedTotalSec: secExpected,
      paceRatio: secExpected > 0 ? round2(secActive / secExpected) : 0,
      avgConfidence:
        attempted.length > 0
          ? Number(
              (attempted.reduce((s, r) => s + r.confidence.score, 0) / attempted.length).toFixed(1)
            )
          : 0,
      diagnosisCounts,
    };
  });

  const roundedActive = round2(totalActiveSec);
  const roundedAway = round2(totalAwaySec);
  const roundedIdle = round2(totalIdleSec);
  const roundedExpected = round2(expectedTotalSec);

  const sessionTiming: SessionTimingSummary = {
    totalActiveSec: roundedActive,
    totalAwaySec: roundedAway,
    totalIdleSec: roundedIdle,
    totalElapsedSec: round2(roundedActive + roundedAway + roundedIdle),
    expectedTotalSec: roundedExpected,
    paceRatio: roundedExpected > 0 ? round2(roundedActive / roundedExpected) : 0,
    avgActiveSecPerQ: perQuestion.length > 0 ? round2(roundedActive / perQuestion.length) : 0,
    fastestQuestionSec: activeTimes.length > 0 ? round2(Math.min(...activeTimes)) : null,
    slowestQuestionSec: activeTimes.length > 0 ? round2(Math.max(...activeTimes)) : null,
  };

  return {
    perQuestion,
    summary: summarizePerQuestion(perQuestion),
    sessionTiming,
    sectionTiming,
    serverVerified: true,
    computedAt,
  };
}

const INTENTIONAL_HOVER_MS = 150; // Filters out accidental mouse pass-through
const IDLE_THRESHOLD_MS = 45_000; // Caps idle staring without any input
const MAX_READING_WPS = 6.5; // ~390 WPM realistic human comprehension ceiling

function clamp(v: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, v));
}

export function normalizePointerMode(raw?: string | null): PointerMode {
  if (raw === 'mouse' || raw === 'touch' || raw === 'pen') {
    return raw;
  }
  return 'unknown';
}

export interface WordCountQuestionLike {
  stem: string;
  options: Record<OptionKey, string>;
  s1?: string;
  s6?: string;
  parts?: OrderingParts;
}

function countWords(text?: string | null): number {
  if (!text) return 0;
  const cleaned = text
    .replace(/\[\[|\]\]/g, ' ')
    .replace(/\bLIST_I:|LIST_II:/g, ' ')
    .replace(/\|/g, ' ')
    .trim();
  if (!cleaned) return 0;
  return cleaned.split(/\s+/).filter(Boolean).length;
}

/** Dynamically counts words from a question's stem (incl. PQRS/S1-S6 parts) + options text. */
export function computeQuestionWordCount(question: WordCountQuestionLike): number {
  let total = countWords(question.stem);
  if (question.s1) total += countWords(question.s1);
  if (question.s6) total += countWords(question.s6);
  if (question.parts) {
    total += countWords(question.parts.P);
    total += countWords(question.parts.Q);
    total += countWords(question.parts.R);
    total += countWords(question.parts.S);
  }
  total += countWords(question.options.A);
  total += countWords(question.options.B);
  total += countWords(question.options.C);
  total += countWords(question.options.D);
  return total;
}

export function buildQuestionMeta(
  question: WordCountQuestionLike & { id?: string; questionId?: string; expectedTimeSec?: number }
): QuestionMeta {
  const id = question.id ?? question.questionId ?? '';
  return {
    id,
    wordCount: computeQuestionWordCount(question),
    expectedTimeSec:
      typeof question.expectedTimeSec === 'number' && Number.isFinite(question.expectedTimeSec)
        ? question.expectedTimeSec
        : undefined,
  };
}

export function buildAnswerKeyFromReviews(
  reviews: Array<Pick<QuestionReviewItem, 'questionId' | 'correctOption'>>
): Record<string, OptionKey> {
  const key: Record<string, OptionKey> = {};
  for (const rev of reviews) {
    key[rev.questionId] = rev.correctOption;
  }
  return key;
}

export function attachTelemetryToGradedResult(
  result: GradedQuizResult,
  telemetry: PaperTelemetryReport
): GradedQuizResult {
  const byId = new Map<string, QuestionTelemetryReport>();
  for (const report of telemetry.perQuestion) {
    byId.set(String(report.questionId), report);
  }

  return {
    ...result,
    telemetry,
    reviews: result.reviews.map((rev) => {
      const qTelemetry = byId.get(rev.questionId);
      return qTelemetry ? { ...rev, telemetry: qTelemetry } : rev;
    }),
  };
}

export function attachTelemetryToMistakesDrillResult(
  result: MistakesDrillResult,
  telemetry: PaperTelemetryReport
): MistakesDrillResult {
  const byId = new Map<string, QuestionTelemetryReport>();
  for (const report of telemetry.perQuestion) {
    byId.set(String(report.questionId), report);
  }

  return {
    ...result,
    telemetry,
    reviews: result.reviews.map((rev) => {
      const qTelemetry = byId.get(rev.questionId);
      return qTelemetry ? { ...rev, telemetry: qTelemetry } : rev;
    }),
  };
}

export function attachTelemetryToMistakeItems(
  items: MistakeBookmarkItem[],
  attempts: StoredQuizAttempt[]
): MistakeBookmarkItem[] {
  if (items.length === 0 || attempts.length === 0) return items;

  const latestByQuestionId = new Map<string, QuestionTelemetryReport>();
  const sortedAttempts = [...attempts].sort((a, b) => {
    const ta = new Date(a.submittedAt).getTime();
    const tb = new Date(b.submittedAt).getTime();
    const aValid = Number.isFinite(ta);
    const bValid = Number.isFinite(tb);
    if (aValid && bValid && ta !== tb) return ta - tb;
    if (aValid !== bValid) return aValid ? 1 : -1;
    return (a.attemptNumber ?? 0) - (b.attemptNumber ?? 0);
  });

  for (const att of sortedAttempts) {
    const perQ = att.telemetry?.perQuestion;
    if (!Array.isArray(perQ)) continue;
    for (const report of perQ) {
      latestByQuestionId.set(String(report.questionId), report);
    }
  }

  if (latestByQuestionId.size === 0) return items;

  return items.map((item) => {
    const report = latestByQuestionId.get(item.questionId);
    if (!report) return item;
    return {
      ...item,
      telemetry: report,
      ...(report.diagnosis ? { lastDiagnosis: report.diagnosis } : {}),
      lastConfidenceScore: report.confidence.score,
    };
  });
}

export class BehavioralTelemetryEngine {
  private states = new Map<string | number, InternalQuestionState>();
  private currentQuestionId: string | number | null = null;
  private paperStartPerf: number | null = null;
  private isTabHidden = false;
  private isPausedForSubmit = false;
  private idleCheckTimer: ReturnType<typeof setInterval> | null = null;

  constructor() {
    if (typeof document !== 'undefined' && typeof window !== 'undefined') {
      document.addEventListener('visibilitychange', this.handleVisibilityChange);
      window.addEventListener('blur', this.handleBlur);
      window.addEventListener('focus', this.handleFocus);
      window.addEventListener('pointerdown', this.handleGlobalActivity, { passive: true });
      window.addEventListener('pointermove', this.handleGlobalActivity, { passive: true });
      window.addEventListener('keydown', this.handleGlobalActivity, { passive: true });
      window.addEventListener('scroll', this.handleGlobalActivity, { passive: true });
    }
  }

  /** Call at the exact moment user clicks "Attempt Paper / Start Test" */
  public startPaper(firstQuestion: QuestionMeta): void {
    this.isPausedForSubmit = false;
    this.paperStartPerf = performance.now();
    this.startIdleWatchdog();
    this.enterQuestion(firstQuestion);
  }

  /** Call whenever the active question changes (Next, Prev, Palette Jump) */
  public enterQuestion(meta: QuestionMeta): void {
    const now = performance.now();
    this.isPausedForSubmit = false;

    if (this.currentQuestionId !== null && this.currentQuestionId !== meta.id) {
      this.leaveCurrentQuestion(now);
    }

    let state = this.states.get(meta.id);
    if (!state) {
      state = {
        meta,
        visits: [],
        activeVisitStartPerf: null,
        lastActivityPerf: now,
        awayStartPerf: null,
        totalActiveMs: 0,
        totalAwayMs: 0,
        totalIdleMs: 0,
        timeToFirstInteractionMs: null,
        timeToFirstSelectionMs: null,
        lastSelectionAtActiveMs: null,
        commitLatencyMs: 0,
        selectionHistory: [],
        currentSelection: null,
        clearCount: 0,
        reviewToggleCount: 0,
        isMarkedForReview: false,
        pointerMode: 'unknown',
        activeHoverOption: null,
        activeHoverStartPerf: null,
        seenHoverOptions: new Set<string>(),
        lastIntentionalHoverOption: null,
        hoverOscillations: 0,
        postSelectionHoverCount: 0,
        optionHoverDwellMs: {},
        stemRevisitCount: 0,
      };
      this.states.set(meta.id, state);
    }

    this.currentQuestionId = meta.id;
    state.lastActivityPerf = now;
    state.visits.push({
      visitNumber: state.visits.length + 1,
      enteredAtMs: this.paperStartPerf ? now - this.paperStartPerf : 0,
      activeMs: 0,
      awayMs: 0,
      idleMs: 0,
    });

    if (this.isTabHidden) {
      state.awayStartPerf = now;
      state.activeVisitStartPerf = null;
    } else {
      state.activeVisitStartPerf = now;
      state.awayStartPerf = null;
    }
  }

  /** Freezes timing at the exact moment user confirms submission without polluting away time. */
  public pauseForSubmit(): void {
    if (this.isPausedForSubmit) return;
    const state = this.getActiveState();
    if (!state) return;
    const now = performance.now();
    this.flushActiveHover(state, now);

    if (state.activeVisitStartPerf !== null) {
      const delta = Math.max(0, now - state.activeVisitStartPerf);
      state.totalActiveMs += delta;
      const visit = state.visits[state.visits.length - 1];
      if (visit) visit.activeMs += delta;
      state.activeVisitStartPerf = null;
    }

    if (state.awayStartPerf !== null) {
      const awayDelta = Math.max(0, now - state.awayStartPerf);
      state.totalAwayMs += awayDelta;
      const visit = state.visits[state.visits.length - 1];
      if (visit) visit.awayMs += awayDelta;
      state.awayStartPerf = null;
    }

    if (state.lastSelectionAtActiveMs !== null) {
      state.commitLatencyMs = Math.max(0, state.totalActiveMs - state.lastSelectionAtActiveMs);
    }

    this.isPausedForSubmit = true;
  }

  /** Resumes timing if a submission request fails and the user continues reviewing. */
  public resumeFromSubmit(): void {
    if (!this.isPausedForSubmit) return;
    this.isPausedForSubmit = false;
    const state = this.getActiveState();
    if (!state) return;
    const now = performance.now();
    state.lastActivityPerf = now;
    if (this.isTabHidden) {
      state.awayStartPerf = now;
      state.activeVisitStartPerf = null;
    } else {
      state.activeVisitStartPerf = now;
      state.awayStartPerf = null;
    }
  }

  /** Attach to option container's onPointerEnter (Desktop hover) */
  public onOptionHoverStart(optionId: string, pointerType: PointerMode = 'mouse'): void {
    if (this.isPausedForSubmit) return;
    const state = this.getActiveState();
    if (!state) return;
    const now = performance.now();
    this.recordActivity(state, now, pointerType);

    if (pointerType === 'touch') return; // Touch doesn't have hover intent

    this.flushActiveHover(state, now);
    state.activeHoverOption = optionId;
    state.activeHoverStartPerf = now;
  }

  /** Attach to option container's onPointerLeave */
  public onOptionHoverEnd(optionId: string): void {
    if (this.isPausedForSubmit) return;
    const state = this.getActiveState();
    if (!state || state.activeHoverOption !== optionId) return;
    this.flushActiveHover(state, performance.now());
  }

  /** Attach to question stem container's onPointerEnter or scroll-up detector */
  public onStemRevisit(pointerType: PointerMode = 'mouse'): void {
    if (this.isPausedForSubmit) return;
    const state = this.getActiveState();
    if (!state) return;
    const now = performance.now();
    this.recordActivity(state, now, pointerType);

    // Only count stem revisit AFTER user has already looked at or tapped an option
    if (state.seenHoverOptions.size > 0 || state.selectionHistory.length > 0) {
      state.stemRevisitCount += 1;
    }
  }

  /** Call when user clicks/taps an option */
  public onOptionSelect(optionId: string, pointerType: PointerMode = 'unknown'): void {
    if (this.isPausedForSubmit) return;
    const state = this.getActiveState();
    if (!state) return;
    const now = performance.now();
    this.recordActivity(state, now, pointerType);
    this.flushActiveHover(state, now);

    const elapsedActive = this.getLiveActiveMs(state, now);

    if (state.timeToFirstInteractionMs === null) {
      state.timeToFirstInteractionMs = elapsedActive;
    }
    if (state.timeToFirstSelectionMs === null) {
      state.timeToFirstSelectionMs = elapsedActive;
    }

    // Ignore redundant clicks on the exact same already-selected option
    if (state.currentSelection !== optionId) {
      state.selectionHistory.push({ optionId, atActiveMs: elapsedActive });
      state.currentSelection = optionId;
      state.lastSelectionAtActiveMs = elapsedActive;
    }
  }

  /** Call when user clicks "Clear Response" */
  public onClearSelection(): void {
    if (this.isPausedForSubmit) return;
    const state = this.getActiveState();
    if (!state || state.currentSelection === null) return;
    state.clearCount += 1;
    state.currentSelection = null;
    state.lastSelectionAtActiveMs = null;
  }

  /** Call when user clicks "Mark for Review" */
  public onToggleMarkForReview(isMarked: boolean): void {
    if (this.isPausedForSubmit) return;
    const state = this.getActiveState();
    if (!state) return;
    state.reviewToggleCount += 1;
    state.isMarkedForReview = isMarked;
  }

  /**
   * Produces a non-destructive snapshot of the current telemetry state (ideal for sending
   * to the backend grading endpoint before finalizePaper so resumeFromSubmit still works on error).
   */
  public snapshotReport(answerKey?: Record<string | number, string>): PaperTelemetryReport {
    const perQuestion: QuestionTelemetryReport[] = [];
    for (const [id] of this.states.entries()) {
      perQuestion.push(this.getQuestionReport(id, answerKey?.[id]));
    }
    return {
      perQuestion,
      summary: summarizePerQuestion(perQuestion),
    };
  }

  /** Call on "Submit Test" to flush the final active question and generate full report */
  public finalizePaper(answerKey?: Record<string | number, string>): PaperTelemetryReport {
    const now = performance.now();
    if (this.currentQuestionId !== null) {
      this.leaveCurrentQuestion(now);
      this.currentQuestionId = null;
    }
    this.isPausedForSubmit = false;

    const perQuestion: QuestionTelemetryReport[] = [];
    for (const [id] of this.states.entries()) {
      perQuestion.push(this.getQuestionReport(id, answerKey?.[id]));
    }

    return {
      perQuestion,
      summary: summarizePerQuestion(perQuestion),
    };
  }

  /** Computes precise timing, confidence score (0-100), and optional diagnosis for 1 question */
  public getQuestionReport(
    questionId: string | number,
    correctOptionId?: string
  ): QuestionTelemetryReport {
    const state = this.states.get(questionId);
    if (!state) {
      throw new Error(`No telemetry found for question ${questionId}`);
    }

    const now = performance.now();
    const isLive = this.currentQuestionId === questionId;
    const totalActiveMs = isLive ? this.getLiveActiveMs(state, now) : state.totalActiveMs;
    const totalActiveSec = Number((totalActiveMs / 1000).toFixed(2));
    const expectedSec = Math.max(10, state.meta.expectedTimeSec ?? 55);
    const paceRatio = Number((totalActiveSec / expectedSec).toFixed(2));

    const firstVisitSec = Number(((state.visits[0]?.activeMs ?? totalActiveMs) / 1000).toFixed(2));
    const revisitSec = Number(Math.max(0, totalActiveSec - firstVisitSec).toFixed(2));
    const commitLatencySec = Number((state.commitLatencyMs / 1000).toFixed(2));

    // Selection analysis
    const history = state.selectionHistory;
    const optionSwitchCount = Math.max(0, history.length - 1);
    const firstSelectedOption = history[0]?.optionId ?? null;
    const finalSelectedOption = state.currentSelection;

    // Detect Ping-Pong Loop (e.g., A -> B -> A)
    let hadPingPongLoop = false;
    const seenSelected = new Set<string>();
    for (const ev of history) {
      if (seenSelected.has(ev.optionId)) {
        hadPingPongLoop = true;
        break;
      }
      seenSelected.add(ev.optionId);
    }

    // Reading-speed physics check
    const minReadMs = Math.max(2500, (state.meta.wordCount / MAX_READING_WPS) * 1000);
    const wasSubReadingTimeRush =
      finalSelectedOption !== null && state.meta.wordCount >= 18 && totalActiveMs < minReadMs;

    // --- Confidence Sub-Scores ---
    let confidenceScore = 0;
    let tier: 'HIGH' | 'MEDIUM' | 'LOW' | 'SKIPPED' = 'SKIPPED';
    let sStab = 0;
    let sPace = 0;
    let sExp = 0;
    let sCommit = 0;

    if (finalSelectedOption !== null) {
      // 1. Stability
      if (optionSwitchCount === 0) sStab = 1.0;
      else if (optionSwitchCount === 1) sStab = 0.68;
      else if (optionSwitchCount === 2) sStab = 0.38;
      else sStab = 0.15;

      if (hadPingPongLoop) sStab -= 0.22;
      sStab -= state.clearCount * 0.18;
      if (state.isMarkedForReview || state.reviewToggleCount > 0) sStab -= 0.15;
      sStab = clamp(sStab, 0.05, 1.0);

      // 2. Pace
      if (wasSubReadingTimeRush) {
        sPace = 0.2;
      } else if (paceRatio <= 1.15) {
        sPace = 1.0;
      } else {
        sPace = clamp(Math.exp(-0.55 * (paceRatio - 1.15)), 0.15, 1.0);
      }

      // 3. Exploration Focus (adapts to Mouse vs. Touch)
      if (state.pointerMode === 'touch') {
        sExp = clamp(
          Math.exp(-0.2 * state.stemRevisitCount - 0.18 * optionSwitchCount),
          0.1,
          1.0
        );
      } else {
        sExp = clamp(
          Math.exp(
            -0.22 * state.hoverOscillations -
              0.14 * state.stemRevisitCount -
              0.12 * state.postSelectionHoverCount
          ),
          0.1,
          1.0
        );
      }

      // 4. Commit Crispness
      sCommit =
        commitLatencySec <= 2.5
          ? 1.0
          : clamp(Math.exp(-0.11 * (commitLatencySec - 2.5)), 0.15, 1.0);

      // Weighted merge
      const rawScore =
        state.pointerMode === 'touch'
          ? 100 * (0.4 * sStab + 0.3 * sPace + 0.12 * sExp + 0.18 * sCommit)
          : 100 * (0.32 * sStab + 0.25 * sPace + 0.25 * sExp + 0.18 * sCommit);

      confidenceScore = Math.round(
        wasSubReadingTimeRush ? Math.min(35, rawScore) : clamp(rawScore, 1, 99)
      );

      tier = confidenceScore >= 72 ? 'HIGH' : confidenceScore >= 48 ? 'MEDIUM' : 'LOW';
    }

    // --- Optional Post-Grading Diagnosis ---
    const diagnosis =
      correctOptionId !== undefined
        ? classifyBehavioralDiagnosis({
            finalSelectedOption,
            firstSelectedOption,
            correctOptionId,
            confidenceScore,
            paceRatio,
            wasSubReadingTimeRush,
          })
        : undefined;

    return {
      questionId,
      pointerMode: state.pointerMode,
      timing: {
        totalActiveSec,
        firstVisitSec,
        revisitSec,
        visitCount: state.visits.length,
        awaySec: Number((state.totalAwayMs / 1000).toFixed(2)),
        idleSec: Number((state.totalIdleMs / 1000).toFixed(2)),
        timeToFirstInteractionSec:
          state.timeToFirstInteractionMs !== null
            ? Number((state.timeToFirstInteractionMs / 1000).toFixed(2))
            : null,
        timeToFirstSelectionSec:
          state.timeToFirstSelectionMs !== null
            ? Number((state.timeToFirstSelectionMs / 1000).toFixed(2))
            : null,
        commitLatencySec,
        paceRatio,
      },
      behavior: {
        optionSwitchCount,
        hadPingPongLoop,
        clearCount: state.clearCount,
        reviewToggleCount: state.reviewToggleCount,
        hoverOscillations: state.hoverOscillations,
        postSelectionHoverCount: state.postSelectionHoverCount,
        stemRevisitCount: state.stemRevisitCount,
        wasSubReadingTimeRush,
        firstSelectedOption,
        finalSelectedOption,
      },
      confidence: {
        score: confidenceScore,
        tier,
        breakdown: {
          stability: Number((sStab * 100).toFixed(0)),
          pace: Number((sPace * 100).toFixed(0)),
          exploration: Number((sExp * 100).toFixed(0)),
          commitment: Number((sCommit * 100).toFixed(0)),
        },
      },
      diagnosis,
    };
  }

  /** Clean up global listeners on unmount */
  public destroy(): void {
    if (this.idleCheckTimer) {
      clearInterval(this.idleCheckTimer);
      this.idleCheckTimer = null;
    }
    if (typeof document !== 'undefined' && typeof window !== 'undefined') {
      document.removeEventListener('visibilitychange', this.handleVisibilityChange);
      window.removeEventListener('blur', this.handleBlur);
      window.removeEventListener('focus', this.handleFocus);
      window.removeEventListener('pointerdown', this.handleGlobalActivity);
      window.removeEventListener('pointermove', this.handleGlobalActivity);
      window.removeEventListener('keydown', this.handleGlobalActivity);
      window.removeEventListener('scroll', this.handleGlobalActivity);
    }
  }

  // --- Internal Helpers ---

  private getActiveState(): InternalQuestionState | null {
    return this.currentQuestionId !== null
      ? (this.states.get(this.currentQuestionId) ?? null)
      : null;
  }

  private getLiveActiveMs(state: InternalQuestionState, now: number): number {
    if (state.activeVisitStartPerf === null) return state.totalActiveMs;
    return state.totalActiveMs + Math.max(0, now - state.activeVisitStartPerf);
  }

  private flushActiveHover(state: InternalQuestionState, now: number): void {
    if (!state.activeHoverOption || state.activeHoverStartPerf === null) return;
    const dwell = now - state.activeHoverStartPerf;
    const opt = state.activeHoverOption;

    if (dwell >= INTENTIONAL_HOVER_MS) {
      state.optionHoverDwellMs[opt] = (state.optionHoverDwellMs[opt] ?? 0) + dwell;

      if (state.timeToFirstInteractionMs === null) {
        state.timeToFirstInteractionMs = this.getLiveActiveMs(state, state.activeHoverStartPerf);
      }

      // Count oscillation ONLY when revisiting a previously examined option
      if (state.seenHoverOptions.has(opt) && state.lastIntentionalHoverOption !== opt) {
        state.hoverOscillations += 1;
      }

      // Hovering OTHER options AFTER already clicking an answer signals post-decision doubt
      if (state.currentSelection !== null && opt !== state.currentSelection) {
        state.postSelectionHoverCount += 1;
      }

      state.seenHoverOptions.add(opt);
      state.lastIntentionalHoverOption = opt;
    }

    state.activeHoverOption = null;
    state.activeHoverStartPerf = null;
  }

  private leaveCurrentQuestion(now: number): void {
    const state = this.getActiveState();
    if (!state) return;

    this.flushActiveHover(state, now);

    const currentVisit = state.visits[state.visits.length - 1];
    if (state.activeVisitStartPerf !== null) {
      const delta = Math.max(0, now - state.activeVisitStartPerf);
      state.totalActiveMs += delta;
      if (currentVisit) currentVisit.activeMs += delta;
      state.activeVisitStartPerf = null;
    }

    if (state.awayStartPerf !== null && !this.isPausedForSubmit) {
      const awayDelta = Math.max(0, now - state.awayStartPerf);
      state.totalAwayMs += awayDelta;
      if (currentVisit) currentVisit.awayMs += awayDelta;
      state.awayStartPerf = null;
    }

    if (state.lastSelectionAtActiveMs !== null) {
      state.commitLatencyMs = Math.max(0, state.totalActiveMs - state.lastSelectionAtActiveMs);
    }
  }

  private recordActivity(
    state: InternalQuestionState,
    now: number,
    pointerType?: PointerMode
  ): void {
    if (pointerType && pointerType !== 'unknown') {
      state.pointerMode = pointerType;
    }
    state.lastActivityPerf = now;
  }

  private pauseForAway(): void {
    if (this.isPausedForSubmit) return;
    const state = this.getActiveState();
    if (!state || state.awayStartPerf !== null) return;
    const now = performance.now();
    this.flushActiveHover(state, now);

    if (state.activeVisitStartPerf !== null) {
      const delta = Math.max(0, now - state.activeVisitStartPerf);
      state.totalActiveMs += delta;
      const visit = state.visits[state.visits.length - 1];
      if (visit) visit.activeMs += delta;
      state.activeVisitStartPerf = null;
    }
    state.awayStartPerf = now;
  }

  private resumeFromAway(): void {
    if (this.isPausedForSubmit) return;
    const state = this.getActiveState();
    if (!state || state.awayStartPerf === null) return;
    const now = performance.now();
    const awayDelta = Math.max(0, now - state.awayStartPerf);
    state.totalAwayMs += awayDelta;
    const visit = state.visits[state.visits.length - 1];
    if (visit) visit.awayMs += awayDelta;
    state.awayStartPerf = null;
    state.activeVisitStartPerf = now;
    state.lastActivityPerf = now;
  }

  private startIdleWatchdog(): void {
    if (this.idleCheckTimer) clearInterval(this.idleCheckTimer);
    this.idleCheckTimer = setInterval(() => {
      const state = this.getActiveState();
      if (
        !state ||
        state.activeVisitStartPerf === null ||
        this.isTabHidden ||
        this.isPausedForSubmit
      ) {
        return;
      }
      const now = performance.now();
      const sinceLastInput = now - state.lastActivityPerf;

      if (sinceLastInput > IDLE_THRESHOLD_MS) {
        // Reclassify excess idle time out of active solving time
        const excessIdle = sinceLastInput - IDLE_THRESHOLD_MS;
        state.totalIdleMs += excessIdle;
        const visit = state.visits[state.visits.length - 1];
        if (visit) visit.idleMs += excessIdle;

        // Shift active start forward so activeMs doesn't inflate while user is AFK
        state.activeVisitStartPerf += excessIdle;
        state.lastActivityPerf = now - IDLE_THRESHOLD_MS;
      }
    }, 5000);
  }

  private handleVisibilityChange = (): void => {
    this.isTabHidden = document.hidden;
    if (this.isTabHidden) this.pauseForAway();
    else this.resumeFromAway();
  };

  private handleBlur = (): void => {
    this.isTabHidden = true;
    this.pauseForAway();
  };

  private handleFocus = (): void => {
    this.isTabHidden = false;
    this.resumeFromAway();
  };

  private handleGlobalActivity = (e: Event): void => {
    if (this.isPausedForSubmit) return;
    const state = this.getActiveState();
    if (!state) return;
    const pType = (e as PointerEvent).pointerType as PointerMode | undefined;
    this.recordActivity(state, performance.now(), pType);
  };
}
