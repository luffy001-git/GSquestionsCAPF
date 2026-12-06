import type { StudyExtrasState } from '../types/quiz';

export type AuthTransitionKind = 'none' | 'sign-in' | 'sign-out' | 'account-switch';

export const EMPTY_STUDY_EXTRAS: StudyExtrasState = {
  bookmarkedIds: [],
  masteredMistakeIds: [],
  masteredAt: {},
};

/**
 * Classifies an authentication identity change between the previous and next user UIDs.
 */
export function classifyAuthTransition(
  prevUid: string | null,
  nextUid: string | null
): AuthTransitionKind {
  if (prevUid === nextUid) return 'none';
  if (prevUid === null && nextUid !== null) return 'sign-in';
  if (prevUid !== null && nextUid === null) return 'sign-out';
  return 'account-switch';
}

/**
 * Returns true whenever an authenticated session ends or switches to a different user,
 * requiring immediate teardown of active quiz/review/drill UI state and views.
 */
export function shouldResetActiveWorkspace(
  prevUid: string | null,
  nextUid: string | null
): boolean {
  const kind = classifyAuthTransition(prevUid, nextUid);
  return kind === 'sign-out' || kind === 'account-switch';
}

/**
 * Returns a unique React remount key scoped to the active identity and session epoch
 * so QuizSessionView, MistakesBookmarksView, ProgressDashboard, and CalendarView never
 * reuse local component state across sign-out or account switches.
 */
export function buildWorkspaceScopeKey(uid: string | null, epoch: number): string {
  const safeEpoch = Number.isFinite(epoch) && epoch >= 0 ? Math.trunc(epoch) : 0;
  return uid ? `user:${uid}:e${safeEpoch}` : `guest:e${safeEpoch}`;
}

export interface SessionWriteGuardInput {
  signingOut: boolean;
  expectedEpoch: number;
  currentEpoch: number;
  expectedUid: string | null;
  currentUid: string | null;
}

/**
 * Guards draft, submission, bookmark, and drill-mastery persistence against late
 * events or in-flight async responses that resolve after sign-out or an auth change.
 */
export function isSessionWriteAllowed(input: SessionWriteGuardInput): boolean {
  if (input.signingOut) return false;
  if (input.expectedEpoch !== input.currentEpoch) return false;
  if (input.expectedUid !== input.currentUid) return false;
  return true;
}
