export type ScienceSubject =
  | 'Physics'
  | 'Chemistry'
  | 'Biology'
  | 'Human Physiology'
  | 'Environment & Ecology'
  | 'Everyday Science'
  | 'Applied Science & Tech';

export const ALLOWED_SUBJECTS: readonly ScienceSubject[] = [
  'Physics',
  'Chemistry',
  'Biology',
  'Human Physiology',
  'Environment & Ecology',
  'Everyday Science',
  'Applied Science & Tech',
] as const;

export type DifficultyLevel = 'Basic' | 'Standard' | 'Advanced' | 'Challenging';

export type SourceClassification =
  | 'Exact PYQ'
  | 'PYQ-based variation'
  | 'Frequently tested concept'
  | 'Supplementary practice';

export type VerificationStatus = 'Verified' | 'Pending Review';

export type OptionKey = 'A' | 'B' | 'C' | 'D';

export interface NcertRef {
  class: string; // e.g., "Class X"
  subject: string; // e.g., "Science", "Physics", "Chemistry", "Biology"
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

export interface QuestionRecord {
  id: string;
  day: number;
  order: number; // 1..20
  subject: ScienceSubject;
  topic: string;
  difficulty: DifficultyLevel;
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

export interface PublicQuestion {
  id: string;
  day: number;
  order: number;
  subject: ScienceSubject;
  topic: string;
  difficulty: DifficultyLevel;
  sourceClassification: SourceClassification;
  sourceYear: number | null;
  sourceReference: string;
  verificationStatus: VerificationStatus;
  stem: string;
  options: Record<OptionKey, string>;
}

export interface DayCurriculumBlueprint {
  day: number;
  title: string;
  focusSubjects: ScienceSubject[];
  plannedTopics: string[];
  totalSlots: number;
  verifiedCount: number;
  status: 'Ready' | 'Pending Audit';
}

export interface QuestionReviewItem {
  questionId: string;
  order: number;
  subject: ScienceSubject;
  topic: string;
  difficulty: DifficultyLevel;
  sourceClassification: SourceClassification;
  sourceYear: number | null;
  sourceReference: string;
  verificationStatus: VerificationStatus;
  referenceText: string;
  ncertRef: NcertRef;
  stem: string;
  options: Record<OptionKey, string>;
  selectedOption: OptionKey | null;
  correctOption: OptionKey;
  isCorrect: boolean;
  isUnanswered: boolean;
  marksAwarded: number;
  explanation: string;
}

export interface SubjectBreakdownEntry {
  subject: ScienceSubject;
  total: number;
  attempted: number;
  correct: number;
  incorrect: number;
  unanswered: number;
  accuracyPct: number;
}

export interface TopicBreakdownEntry {
  subject: ScienceSubject;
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
  totalQuestions: number;
  attemptedCount: number;
  correctCount: number;
  incorrectCount: number;
  unansweredCount: number;
  score: number;
  maxScore: number;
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
}

export interface StoredQuizAttempt {
  id: string;
  userId: string;
  day: number;
  attemptNumber: number;
  totalQuestions: number;
  attemptedCount: number;
  correctCount: number;
  incorrectCount: number;
  unansweredCount: number;
  score: number;
  maxScore: number;
  accuracyPct: number;
  answers: Record<string, OptionKey | null>;
  subjectBreakdown: SubjectBreakdownEntry[];
  topicBreakdown: TopicBreakdownEntry[];
  submittedAt: string; // ISO string
}

export interface DailySessionDraft {
  day: number;
  answers: Record<string, OptionKey | null>;
  currentIndex: number;
  startedAt: string;
  updatedAt: string;
}

export interface DayProgressSummary {
  day: number;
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
    attemptNumber: number;
    score: number;
    accuracyPct: number;
    submittedAt: string;
  }>;
  daySummaries: Record<number, DayProgressSummary>;
}

export interface BankSummaryResponse {
  totalTargetSlots: number;
  totalDays: number;
  questionsPerDay: number;
  verifiedQuestionsCount: number;
  readyDaysCount: number;
  pendingDaysCount: number;
  pendingSlotsCount: number;
  bySubject: Record<ScienceSubject, number>;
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
  subject: ScienceSubject;
  topic: string;
  difficulty: DifficultyLevel;
  sourceClassification: SourceClassification;
  sourceYear: number | null;
  sourceReference: string;
  referenceText: string;
  ncertRef: NcertRef;
  ncertChapter: string;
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
}

