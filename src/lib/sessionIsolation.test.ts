import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildWorkspaceScopeKey,
  classifyAuthTransition,
  isSessionWriteAllowed,
  shouldResetActiveWorkspace,
} from './sessionIsolation';
import {
  clearStudyExtras,
  getStudyExtrasStorageKey,
  loadStudyExtras,
  saveStudyExtras,
} from './mistakesLogic';

function createMemoryStorage() {
  const map = new Map<string, string>();
  return {
    getItem: (key: string) => map.get(key) ?? null,
    setItem: (key: string, value: string) => {
      map.set(key, value);
    },
    removeItem: (key: string) => {
      map.delete(key);
    },
    keys: () => Array.from(map.keys()),
  };
}

test('classifyAuthTransition and shouldResetActiveWorkspace detect sign-out and account switches', () => {
  assert.equal(classifyAuthTransition(null, null), 'none');
  assert.equal(classifyAuthTransition('user-a', 'user-a'), 'none');
  assert.equal(classifyAuthTransition(null, 'user-a'), 'sign-in');
  assert.equal(classifyAuthTransition('user-a', null), 'sign-out');
  assert.equal(classifyAuthTransition('user-a', 'user-b'), 'account-switch');

  assert.equal(shouldResetActiveWorkspace(null, null), false);
  assert.equal(shouldResetActiveWorkspace(null, 'user-a'), false);
  assert.equal(shouldResetActiveWorkspace('user-a', null), true);
  assert.equal(shouldResetActiveWorkspace('user-a', 'user-b'), true);
});

test('buildWorkspaceScopeKey rotates across guest, users, and sign-out epochs', () => {
  const guest0 = buildWorkspaceScopeKey(null, 0);
  const userA1 = buildWorkspaceScopeKey('uid_alpha', 1);
  const guest2 = buildWorkspaceScopeKey(null, 2);
  const userB3 = buildWorkspaceScopeKey('uid_beta', 3);

  assert.notEqual(guest0, userA1);
  assert.notEqual(userA1, guest2);
  assert.notEqual(guest0, guest2);
  assert.notEqual(userA1, userB3);
});

test('isSessionWriteAllowed blocks stale or post-signout writes from leaking into guest storage', () => {
  // Active matching session allowed
  assert.equal(
    isSessionWriteAllowed({
      signingOut: false,
      expectedEpoch: 2,
      currentEpoch: 2,
      expectedUid: 'uid-alpha',
      currentUid: 'uid-alpha',
    }),
    true
  );

  // Blocked while sign-out is in progress
  assert.equal(
    isSessionWriteAllowed({
      signingOut: true,
      expectedEpoch: 2,
      currentEpoch: 2,
      expectedUid: 'uid-alpha',
      currentUid: 'uid-alpha',
    }),
    false
  );

  // Blocked when a stale pre-logout closure tries to persist after sign-out transitions to guest
  assert.equal(
    isSessionWriteAllowed({
      signingOut: false,
      expectedEpoch: 2,
      currentEpoch: 3,
      expectedUid: 'uid-alpha',
      currentUid: null,
    }),
    false
  );

  // Blocked when an in-flight submission resolves after epoch rotation
  assert.equal(
    isSessionWriteAllowed({
      signingOut: false,
      expectedEpoch: 2,
      currentEpoch: 3,
      expectedUid: null,
      currentUid: null,
    }),
    false
  );
});

test('studyExtras storage isolates authenticated users from guest storage and clears on sign-out', () => {
  const storage = createMemoryStorage();

  assert.equal(getStudyExtrasStorageKey(null), 'knowmetry_study_extras_v1');
  assert.equal(getStudyExtrasStorageKey('user_123'), 'knowmetry_study_extras_v1:uid:user_123');

  // Signed-in User A bookmarks a question and masters a mistake
  saveStudyExtras(
    {
      bookmarkedIds: ['GS-D01-Q01'],
      masteredMistakeIds: ['GS-D01-Q02'],
      masteredAt: { 'GS-D01-Q02': '2026-12-06T08:00:00.000Z' },
    },
    'user_A',
    storage
  );

  // Guest storage remains completely isolated and empty
  const guestView = loadStudyExtras(null, storage);
  assert.deepEqual(guestView.bookmarkedIds, []);
  assert.deepEqual(guestView.masteredMistakeIds, []);

  // User B cannot see User A's bookmarks or mastery
  const userBView = loadStudyExtras('user_B', storage);
  assert.deepEqual(userBView.bookmarkedIds, []);
  assert.deepEqual(userBView.masteredMistakeIds, []);

  // On sign-out, User A's scoped local extras are wiped from browser storage
  clearStudyExtras('user_A', storage);
  assert.deepEqual(loadStudyExtras('user_A', storage).bookmarkedIds, []);
  assert.deepEqual(storage.keys(), []);
});
