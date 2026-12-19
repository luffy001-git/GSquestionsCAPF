import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildWorkspaceScopeKey,
  classifyAuthTransition,
  clearAllSessionBrowserStorage,
  filterMigratableGuestData,
  isSessionWriteAllowed,
  shouldResetActiveWorkspace,
  shouldResetComponentForScope,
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

test('buildWorkspaceScopeKey and shouldResetComponentForScope rotate across guest, users, and sign-out epochs', () => {
  const guest0 = buildWorkspaceScopeKey(null, 0);
  const userA1 = buildWorkspaceScopeKey('uid_alpha', 1);
  const guest2 = buildWorkspaceScopeKey(null, 2);
  const userB3 = buildWorkspaceScopeKey('uid_beta', 3);

  assert.notEqual(guest0, userA1);
  assert.notEqual(userA1, guest2);
  assert.notEqual(guest0, guest2);
  assert.notEqual(userA1, userB3);

  assert.equal(shouldResetComponentForScope(userA1, userA1), false);
  assert.equal(shouldResetComponentForScope(userA1, guest2), true);
  assert.equal(shouldResetComponentForScope(userA1, userB3), true);
});

test('isSessionWriteAllowed blocks stale, mismatched-scope, or post-signout writes from leaking into guest storage', () => {
  const userAScope = buildWorkspaceScopeKey('uid-alpha', 2);
  const guestPostLogoutScope = buildWorkspaceScopeKey(null, 3);

  // Active matching session allowed
  assert.equal(
    isSessionWriteAllowed({
      signingOut: false,
      expectedEpoch: 2,
      currentEpoch: 2,
      expectedUid: 'uid-alpha',
      currentUid: 'uid-alpha',
      expectedScopeKey: userAScope,
      currentScopeKey: userAScope,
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
      expectedScopeKey: userAScope,
      currentScopeKey: userAScope,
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
      expectedScopeKey: userAScope,
      currentScopeKey: guestPostLogoutScope,
    }),
    false
  );

  // Blocked even if parent re-rendered as guest but a stale child passes User A's scopeKey
  assert.equal(
    isSessionWriteAllowed({
      signingOut: false,
      expectedEpoch: 3,
      currentEpoch: 3,
      expectedUid: null,
      currentUid: null,
      expectedScopeKey: userAScope,
      currentScopeKey: guestPostLogoutScope,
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

test('studyExtras storage isolates authenticated users from guest storage and clears both user and guest keys', () => {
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
  // Pre-existing guest bookmark is also stored
  saveStudyExtras(
    {
      bookmarkedIds: ['GS-D02-Q05'],
      masteredMistakeIds: [],
      masteredAt: {},
    },
    null,
    storage
  );

  // User B cannot see User A's bookmarks or mastery
  const userBView = loadStudyExtras('user_B', storage);
  assert.deepEqual(userBView.bookmarkedIds, []);
  assert.deepEqual(userBView.masteredMistakeIds, []);

  // On sign-out, both User A's scoped extras and guest extras can be wiped cleanly
  clearStudyExtras('user_A', storage);
  clearStudyExtras(null, storage);
  assert.deepEqual(loadStudyExtras('user_A', storage).bookmarkedIds, []);
  assert.deepEqual(loadStudyExtras(null, storage).bookmarkedIds, []);
  assert.deepEqual(storage.keys(), []);
});

test('clearAllSessionBrowserStorage wipes guest local study data, user extras, guest extras, and Paper II storage on sign-out', () => {
  const storage = createMemoryStorage();
  storage.setItem('capf_gs50_study_state_v1', JSON.stringify({ drafts: { d1: {} }, attempts: [] }));
  saveStudyExtras(
    { bookmarkedIds: ['GS-D01-Q01'], masteredMistakeIds: [], masteredAt: {} },
    'user_A',
    storage
  );
  saveStudyExtras(
    { bookmarkedIds: ['GS-D01-Q02'], masteredMistakeIds: [], masteredAt: {} },
    null,
    storage
  );
  storage.setItem('knowmetry_capf_p2_v1:user_A', '{"completedPrompts":{"e1":true}}');
  storage.setItem('knowmetry_capf_p2_v1:guest', '{"completedPrompts":{"e2":true}}');

  clearAllSessionBrowserStorage('user_A', {
    clearLocalStudyData: () => storage.removeItem('capf_gs50_study_state_v1'),
    clearStudyExtras: (uid) => clearStudyExtras(uid, storage),
    clearPaperTwoStorage: (uid) =>
      storage.removeItem(`knowmetry_capf_p2_v1:${uid || 'guest'}`),
  });

  assert.deepEqual(storage.keys(), []);
});

test('filterMigratableGuestData blocks attempts belonging to another authenticated account from migrating into User B', () => {
  const filtered = filterMigratableGuestData(
    {
      drafts: { 'general-science:1': { day: 1 } },
      attempts: [
        { id: 'att-guest', userId: 'local-learner', score: 12 },
        { id: 'att-user-a', userId: 'uid_alpha', score: 34 },
        { id: 'att-user-b', userId: 'uid_beta', score: 26 },
      ],
    },
    'uid_beta'
  );

  assert.deepEqual(
    filtered.attempts.map((a) => a.id),
    ['att-guest', 'att-user-b']
  );
  assert.deepEqual(Object.keys(filtered.drafts), ['general-science:1']);
});

