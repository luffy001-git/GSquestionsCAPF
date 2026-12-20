import type {
  BehavioralDiagnosis,
  PaperTelemetryReport,
  QuestionTelemetryReport,
} from '../lib/behavioralTelemetry';

export type ExamId = 'capf' | 'cds';

export type CapfPaperId = 'paper-1' | 'paper-2';

export type PaperOneSubjectSlug =
  | 'mental-ability'
  | 'general-science'
  | 'polity-economy'
  | 'history'
  | 'geography';

export type PracticeTrackSlug = PaperOneSubjectSlug | 'cds-english';

export type CdsEnglishFormat =
  | 'spotting-error'
  | 'sentence-improvement'
  | 'parts-of-speech'
  | 'fill-blank'
  | 'synonym'
  | 'antonym'
  | 'idiom'
  | 'homonym'
  | 'match-list'
  | 'pqrs'
  | 's1-s6'
  | 'cloze'
  | 'comprehension';

export interface OrderingParts {
  P: string;
  Q: string;
  R: string;
  S: string;
}

export const PAPER_ONE_SUBJECT_SLUGS: readonly PaperOneSubjectSlug[] = [
  'mental-ability',
  'general-science',
  'polity-economy',
  'history',
  'geography',
] as const;

export const ALLOWED_SUBJECTS: readonly PaperOneSubjectSlug[] = PAPER_ONE_SUBJECT_SLUGS;

// Legacy General Science sub-disciplines retained for existing Days 1–10 seed files
export type LegacyScienceDiscipline =
  | 'Physics'
  | 'Chemistry'
  | 'Biology'
  | 'Human Physiology'
  | 'Environment & Ecology'
  | 'Everyday Science'
  | 'Applied Science & Tech';

export type ScienceSubject = PaperOneSubjectSlug;

export type DifficultyLevel = 'Basic' | 'Standard' | 'Advanced' | 'Challenging';
export type DifficultyTier = 'Easy' | 'Medium' | 'Hard';
export type NumericDifficultyLevel = 1 | 2 | 3 | 4 | 5;

export type CompetitionMode = 'qualifying' | 'standard' | 'strict' | 'topper';
export type StrategyTag = 'MUST_SOLVE' | 'SOLVE_CAREFULLY' | 'STRATEGIC_SKIP_TRAP';

export interface QuestionPsychometrics {
  id: string | number;
  irtDifficulty: number;
  irtDiscrimination: number;
  guessFloor: number;
  trapRisk: number;
  expectedTimeSec: number;
}

export interface PaperConfig {
  positiveMarks: number;
  negativeMarks: number;
  allowedDurationSec: number;
  mode?: CompetitionMode;
  completedAttemptScores?: number[];
  targetPercentile?: number;
}

export interface CutoffParams {
  p: number;
  a: number;
}

export interface CutoffTiers {
  qualifying: number;
  general: number;
  strictSafe: number;
  topperBenchmark: number;
}

export interface CutoffSummary {
  activeQuestionCount: number;
  liveCutoff: number;
  finalCutoff: number;
  maxScore: number;
  cutoffPercent?: number;
  averageDifficultyLevel: number;
  byDifficultyLevel: Record<NumericDifficultyLevel, number>;
  positiveMarks: number;
  negativePenalty: number;
  mode?: CompetitionMode;
  tiers?: CutoffTiers;
  timeCrunchRatio?: number;
  timeFactor?: number;
  totalIdealTimeSec?: number;
  empiricalWeight?: number;
}

export type SourceClassification =
  | 'Exact PYQ'
  | 'PYQ-based variation'
  | 'Frequently tested concept'
  | 'Supplementary practice';

export type VerificationStatus = 'Verified' | 'Pending Review';

export type OptionKey = 'A' | 'B' | 'C' | 'D';

export interface NcertRef {
  class: string; // e.g., "Class X"
  subject: string; // e.g., "Science", "Polity", "History", "Geography"
  chapter: string; // e.g., "Ch. 10 — Light: Reflection and Refraction"
}

export interface QuestionAuditRecord {
  sourceChecked: boolean;
  answerVerified: boolean;
  referenceChecked: boolean;
  ambiguityChecked: boolean;
  referenceText: string;
  auditedAt: string;
}

/**
 * Legacy seed question format used by Days 1–10 General Science files.
 * Normalized on load into canonical QuestionRecord with subject: 'general-science'.
 */
export interface LegacyQuestionSeed {
  id: string;
  day: number;
  order: number;
  subject: LegacyScienceDiscipline;
  topic: string;
  difficulty: DifficultyLevel;
  difficultyLevel?: NumericDifficultyLevel;
  questionCutoff?: number;
  cutoffWeight?: number;
  sourceRef?: string;
  irtDifficulty?: number;
  irtDiscrimination?: number;
  guessFloor?: number;
  trapRisk?: number;
  expectedTimeSec?: number;
  strategyTag?: StrategyTag;
  expectedAccuracyPct?: number;
  expectedSkipPct?: number;
  sourceClassification: SourceClassification;
  sourceYear: number | null;
  sourceReference: string;
  verificationStatus: VerificationStatus;
  stem: string;
  options: Record<OptionKey, string>;
  correctOption: OptionKey;
  explanation: string;
  ncertRef?: NcertRef;
  audit: QuestionAuditRecord;
}

export interface QuestionRecord {
  id: string;
  day: number;
  order: number; // 1..20
  examId?: ExamId;
  subject: PracticeTrackSlug;
  subtopic: string;
  topic: string;
  difficulty: DifficultyLevel;
  difficultyTier: DifficultyTier;
  difficultyLevel?: NumericDifficultyLevel;
  questionCutoff?: number;
  cutoffWeight?: number;
  sourceRef?: string;
  irtDifficulty?: number;
  irtDiscrimination?: number;
  guessFloor?: number;
  trapRisk?: number;
  expectedTimeSec?: number;
  strategyTag?: StrategyTag;
  expectedAccuracyPct?: number;
  expectedSkipPct?: number;
  sourceClassification: SourceClassification;
  sourceYear: number | null;
  pyqYear: number | null;
  examCycle?: string | null;
  sourceReference: string;
  verificationStatus: VerificationStatus;
  questionFormat?: CdsEnglishFormat;
  highlightText?: string;
  passageId?: string;
  passageTitle?: string;
  passageText?: string;
  parts?: OrderingParts;
  s1?: string;
  s6?: string;
  stem: string;
  options: Record<OptionKey, string>;
  correctOption: OptionKey;
  explanation: string;
  ncertRef?: NcertRef;
  audit: QuestionAuditRecord;
}

export interface PublicQuestion {
  id: string;
  day: number;
  order: number;
  examId?: ExamId;
  subject: PracticeTrackSlug;
  subtopic: string;
  topic: string;
  difficulty: DifficultyLevel;
  difficultyTier: DifficultyTier;
  difficultyLevel?: NumericDifficultyLevel;
  questionCutoff?: number;
  cutoffWeight?: number;
  sourceRef?: string;
  irtDifficulty?: number;
  irtDiscrimination?: number;
  guessFloor?: number;
  trapRisk?: number;
  expectedTimeSec?: number;
  strategyTag?: StrategyTag;
  expectedAccuracyPct?: number;
  expectedSkipPct?: number;
  sourceClassification: SourceClassification;
  sourceYear: number | null;
  pyqYear: number | null;
  examCycle?: string | null;
  sourceReference: string;
  verificationStatus: VerificationStatus;
  questionFormat?: CdsEnglishFormat;
  highlightText?: string;
  passageId?: string;
  passageTitle?: string;
  passageText?: string;
  parts?: OrderingParts;
  s1?: string;
  s6?: string;
  stem: string;
  options: Record<OptionKey, string>;
}

export interface DayCurriculumBlueprint {
  day: number;
  examId?: ExamId;
  subject: PracticeTrackSlug;
  title: string;
  subjectCoverage: 'mixed' | PracticeTrackSlug;
  focusSubjects: PracticeTrackSlug[];
  plannedTopics: string[];
  blockLabel?: string;
  totalSlots: number;
  verifiedCount: number;
  status: 'Ready' | 'Pending Audit';
}

export interface QuestionReviewItem {
  questionId: string;
  order: number;
  examId?: ExamId;
  subject: PracticeTrackSlug;
  subtopic: string;
  topic: string;
  difficulty: DifficultyLevel;
  difficultyTier: DifficultyTier;
  difficultyLevel?: NumericDifficultyLevel;
  questionCutoff?: number;
  cutoffWeight?: number;
  cumulativeCutoff?: number;
  sourceRef?: string;
  irtDifficulty?: number;
  irtDiscrimination?: number;
  guessFloor?: number;
  trapRisk?: number;
  expectedTimeSec?: number;
  strategyTag?: StrategyTag;
  expectedAccuracyPct?: number;
  expectedSkipPct?: number;
  sourceClassification: SourceClassification;
  sourceYear: number | null;
  pyqYear: number | null;
  examCycle?: string | null;
  sourceReference: string;
  verificationStatus: VerificationStatus;
  referenceText: string;
  ncertRef: NcertRef;
  questionFormat?: CdsEnglishFormat;
  highlightText?: string;
  passageId?: string;
  passageTitle?: string;
  passageText?: string;
  parts?: OrderingParts;
  s1?: string;
  s6?: string;
  stem: string;
  options: Record<OptionKey, string>;
  selectedOption: OptionKey | null;
  correctOption: OptionKey;
  isCorrect: boolean;
  isUnanswered: boolean;
  marksAwarded: number;
  explanation: string;
  telemetry?: QuestionTelemetryReport;
}

export interface SubjectBreakdownEntry {
  subject: PracticeTrackSlug;
  total: number;
  attempted: number;
  correct: number;
  incorrect: number;
  unanswered: number;
  accuracyPct: number;
  netScore: number;
}

export interface TopicBreakdownEntry {
  subject: PracticeTrackSlug;
  topic: string;
  attempted: number;
  correct: number;
  incorrect: number;
  accuracyPct: number;
  ncertRef?: NcertRef;
}

export interface NcertChapterWeakness {
  key: string;
  ncertRef: NcertRef;
  label: string;
  attempted: number;
  correct: number;
  incorrect: number;
  accuracyPct: number;
  topics: string[];
  days: number[];
  missedQuestionIds: string[];
}

export interface GradedQuizResult {
  day: number;
  examId?: ExamId;
  practiceSubject?: PracticeTrackSlug;
  sessionLabel?: string;
  totalQuestions: number;
  attemptedCount: number;
  correctCount: number;
  incorrectCount: number;
  unansweredCount: number;
  score: number;
  maxScore: number;
  projectedPaperScore?: number;
  projectedMaxScore?: number;
  liveCutoff?: number;
  finalCutoff?: number;
  cutoffPercent?: number;
  cutoffTiers?: CutoffTiers;
  cutoffSummary?: CutoffSummary;
  accuracyPct: number;
  markingScheme: {
    correctMarks: number;
    negativePenalty: number;
    unansweredMarks: number;
    label: string;
  };
  subjectBreakdown: SubjectBreakdownEntry[];
  topicBreakdown: TopicBreakdownEntry[];
  reviews: QuestionReviewItem[];
  gradedAt: string;
  telemetry?: PaperTelemetryReport;
}

export interface StoredQuizAttempt {
  id: string;
  userId: string;
  day: number; // 1..50 for Daily Challenge, 0 for legacy Subject Practice
  examId?: ExamId;
  practiceSubject?: PracticeTrackSlug;
  sessionLabel?: string;
  attemptNumber: number;
  totalQuestions: number;
  attemptedCount: number;
  correctCount: number;
  incorrectCount: number;
  unansweredCount: number;
  score: number;
  maxScore: number;
  projectedPaperScore?: number;
  projectedMaxScore?: number;
  accuracyPct: number;
  answers: Record<string, OptionKey | null>;
  subjectBreakdown: SubjectBreakdownEntry[];
  topicBreakdown: TopicBreakdownEntry[];
  submittedAt: string; // ISO string
  telemetry?: PaperTelemetryReport;
}

export interface DailySessionDraft {
  day: number;
  subject?: PracticeTrackSlug;
  answers: Record<string, OptionKey | null>;
  currentIndex: number;
  startedAt: string;
  updatedAt: string;
}

export interface DayProgressSummary {
  day: number;
  subject?: PracticeTrackSlug;
  status: 'Not started' | 'In progress' | 'Completed';
  attemptCount: number;
  firstAttempt: StoredQuizAttempt | null;
  latestAttempt: StoredQuizAttempt | null;
  bestScore: number | null;
  bestAccuracyPct: number | null;
  draftAnsweredCount: number;
}

export interface UserProgressMetrics {
  totalAttempts: number;
  completedDaysCount: number;
  inProgressDaysCount: number;
  totalQuestionsAttempted: number;
  totalCorrect: number;
  totalIncorrect: number;
  totalUnanswered: number;
  overallAccuracyPct: number;
  averageScore: number;
  currentStreakDays: number;
  totalStudyDays: number;
  subjectStats: SubjectBreakdownEntry[];
  weakTopics: TopicBreakdownEntry[];
  historicalTrend: Array<{
    label: string;
    day: number;
    practiceSubject?: PracticeTrackSlug;
    attemptNumber: number;
    score: number;
    accuracyPct: number;
    submittedAt: string;
  }>;
  daySummaries: Record<number, DayProgressSummary>;
  subjectDaySummaries: Record<PracticeTrackSlug, Record<number, DayProgressSummary>>;
  subjectCompletedDays: Record<PracticeTrackSlug, number>;
  subjectInProgressDays: Record<PracticeTrackSlug, number>;
}

export interface BankSummaryResponse {
  totalTargetSlots: number;
  totalDays: number;
  questionsPerDay: number;
  verifiedQuestionsCount: number;
  readyDaysCount: number;
  pendingDaysCount: number;
  pendingSlotsCount: number;
  bySubject: Record<PaperOneSubjectSlug, number>;
  bySourceClassification: Record<SourceClassification, number>;
  byDifficulty: Record<DifficultyLevel, number>;
  markingScheme: {
    examName: string;
    correctMarks: number;
    negativePenalty: number;
    unansweredMarks: number;
    sessionMaxMarks: number;
    ruleSummary: string;
  };
  auditSummary: {
    duplicateCount: number;
    invalidScopeCount: number;
    difficultyCurveValid: boolean;
    lastAuditedAt: string;
  };
  cutoffSummary?: {
    byDifficultyLevel: Record<NumericDifficultyLevel, number>;
    capfSessionCutoffAvg: number;
    capfPerQuestionAvg: number;
    totalBankCutoff: number;
  };
}

export interface StudyExtrasState {
  bookmarkedIds: string[];
  masteredMistakeIds: string[];
  masteredAt: Record<string, string>;
}

export interface MistakeBookmarkItem {
  questionId: string;
  day: number;
  order: number;
  examId?: ExamId;
  subject: PracticeTrackSlug;
  subtopic: string;
  topic: string;
  difficulty: DifficultyLevel;
  difficultyTier: DifficultyTier;
  difficultyLevel?: NumericDifficultyLevel;
  questionCutoff?: number;
  cutoffWeight?: number;
  sourceRef?: string;
  irtDifficulty?: number;
  irtDiscrimination?: number;
  guessFloor?: number;
  trapRisk?: number;
  expectedTimeSec?: number;
  strategyTag?: StrategyTag;
  expectedAccuracyPct?: number;
  expectedSkipPct?: number;
  sourceClassification: SourceClassification;
  sourceYear: number | null;
  pyqYear: number | null;
  examCycle?: string | null;
  sourceReference: string;
  referenceText: string;
  ncertRef: NcertRef;
  ncertChapter: string;
  questionFormat?: CdsEnglishFormat;
  highlightText?: string;
  passageId?: string;
  passageTitle?: string;
  passageText?: string;
  parts?: OrderingParts;
  s1?: string;
  s6?: string;
  stem: string;
  options: Record<OptionKey, string>;
  isWrong: boolean;
  isActiveMistake: boolean;
  isMastered: boolean;
  isBookmarked: boolean;
  wrongCount: number;
  lastSelectedOption: OptionKey | null;
  lastAttemptedAt: string | null;
  solutionUnlocked: boolean;
  correctOption: OptionKey | null;
  explanation: string | null;
  telemetry?: QuestionTelemetryReport;
  lastDiagnosis?: BehavioralDiagnosis;
  lastConfidenceScore?: number;
}

export interface MistakesDrillResult {
  totalQuestions: number;
  attemptedCount: number;
  correctCount: number;
  incorrectCount: number;
  unansweredCount: number;
  accuracyPct: number;
  newlyMasteredIds: string[];
  stillIncorrectIds: string[];
  reviews: QuestionReviewItem[];
  gradedAt: string;
  telemetry?: PaperTelemetryReport;
}
