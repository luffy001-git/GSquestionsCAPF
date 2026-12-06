import type { NcertRef } from '../../types/quiz';

export interface SyllabusFact {
  id: string;
  /** Primary syllabus day (1..40) where this fact belongs */
  dayHint: number;
  subtopic: string;
  topic: string;
  /** Tight peer category so distractors are always authentic same-category peers */
  peerGroup: string;
  /** Canonical entity name (e.g., "Article 32", "Lothal", "Narmada") */
  entity: string;
  /** Concise verified descriptor for direct/match questions */
  attribute: string;
  /** Direct conceptual UPSC question stem whose answer is `entity` */
  questionPrompt: string;
  /** Self-contained 100% factually true UPSC statement */
  trueStatement: string;
  /** Self-contained 100% factually false UPSC statement (plausible exam trap) */
  falseStatement: string;
  /** Optional causal reason for Assertion–Reason MCQs (when A is trueStatement) */
  reasonStatement?: string;
  /** Crisp verification note explaining the fact & the misconception */
  explanation: string;
  ncertRef: NcertRef;
  referenceText: string;
}
