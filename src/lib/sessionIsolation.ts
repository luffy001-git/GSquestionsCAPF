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
  expectedScopeKey?: string;
  currentScopeKey?: string;
}

/**
 * Guards draft, submission, bookmark, and drill-mastery persistence against late
 * events or in-flight async responses that resolve after sign-out or an auth change.
 */
export function isSessionWriteAllowed(input: SessionWriteGuardInput): boolean {
  if (input.signingOut) return false;
  if (input.expectedEpoch !== input.currentEpoch) return false;
  if (input.expectedUid !== input.currentUid) return false;
  if (
    input.expectedScopeKey !== undefined &&
    input.currentScopeKey !== undefined &&
    input.expectedScopeKey !== input.currentScopeKey
  ) {
    return false;
  }
  return true;
}

/**
 * Returns true when a child workspace component receives a rotated session scope key
 * and must immediately purge its local answers, reviews, and drill results.
 */
export function shouldResetComponentForScope(
  previousScopeKey: string,
  nextScopeKey: string
): boolean {
  return previousScopeKey !== nextScopeKey;
}

export interface SessionStorageCleanupDeps {
  clearLocalStudyData: () => void;
  clearStudyExtras: (ownerUid?: string | null) => void;
  clearPaperTwoStorage: (ownerUid?: string | null) => void;
}

/**
 * Wipes all browser-local study drafts, attempts, bookmarks, mastery flags, and
 * Paper II progress for both the departing user and the guest namespace on sign-out
 * or account switch so zero study state can bleed into the next visitor or account.
 */
export function clearAllSessionBrowserStorage(
  departingUid: string | null,
  deps: SessionStorageCleanupDeps
): void {
  deps.clearLocalStudyData();
  if (departingUid) {
    deps.clearStudyExtras(departingUid);
  }
  deps.clearStudyExtras(null);
  deps.clearPaperTwoStorage(departingUid);
  deps.clearPaperTwoStorage(null);
}

/**
 * Filters local guest study payloads before migrating into a newly signed-in account,
 * blocking any attempt record stamped with another authenticated user's UID.
 */
export function filterMigratableGuestData<
  TDraft,
  TAttempt extends { userId?: string },
>(
  payload: { drafts: Record<string, TDraft>; attempts: TAttempt[] },
  targetUid: string
): { drafts: Record<string, TDraft>; attempts: TAttempt[] } {
  const safeAttempts = payload.attempts.filter((att) => {
    const owner = att.userId?.trim();
    return !owner || owner === 'local-learner' || owner === targetUid;
  });
  return {
    drafts: payload.drafts,
    attempts: safeAttempts,
  };
}

