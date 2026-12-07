import React, { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  getRedirectResult,
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import {
  BarChart3,
  BookOpenCheck,
  BookmarkCheck,
  CalendarDays,
  LogIn,
  LogOut,
} from 'lucide-react';
import { auth, browserPopupRedirectResolver, googleAuthProvider } from './lib/firebase';
import { classifyFirebaseAuthError } from './lib/authErrors';
import {
  fetchDaySession,
  fetchSessionBlueprints,
  gradeDayQuiz,
  reviewHistoricalDayQuiz,
} from './lib/apiClient';
import { makeSessionKey } from './data/subjectCurricula';
import { PAPER_ONE_SUBJECTS } from './data/subjects';
import {
  applyDrillMasteryToExtras,
  clearStudyExtras,
  loadStudyExtras,
  saveStudyExtras,
  toggleBookmarkInExtras,
  toggleMasteredInExtras,
} from './lib/mistakesLogic';
import {
  buildWorkspaceScopeKey,
  classifyAuthTransition,
  isSessionWriteAllowed,
  shouldResetActiveWorkspace,
} from './lib/sessionIsolation';
import { computeUserProgress } from './lib/scoring';
import {
  buildStoredAttemptRecord,
  clearLocalStudyData,
  deleteSessionDraftFromFirestore,
  ensureFirestoreUserProfile,
  loadLocalStudyData,
  persistQuizAttemptToFirestore,
  persistSessionDraftToFirestore,
  saveLocalStudyData,
  subscribeUserFirestoreData,
} from './lib/studyStore';
import type {
  CapfPaperId,
  DailySessionDraft,
  DayCurriculumBlueprint,
  ExamId,
  GradedQuizResult,
  OptionKey,
  PaperOneSubjectSlug,
  PracticeTrackSlug,
  PublicQuestion,
  StoredQuizAttempt,
  StudyExtrasState,
} from './types/quiz';
import { CalendarView } from './components/CalendarView';

const QuizSessionView = lazy(() =>
  import('./components/QuizSessionView').then((m) => ({ default: m.QuizSessionView }))
);
const ProgressDashboard = lazy(() =>
  import('./components/ProgressDashboard').then((m) => ({ default: m.ProgressDashboard }))
);
const MistakesBookmarksView = lazy(() =>
  import('./components/MistakesBookmarksView').then((m) => ({
    default: m.MistakesBookmarksView,
  }))
);
const CapfPaperTwoView = lazy(() =>
  import('./components/CapfPaperTwoView').then((m) => ({
    default: m.CapfPaperTwoView,
  }))
);

type AppTab = 'calendar' | 'practice' | 'progress' | 'mistakes';

const ACTIVE_EXAM_STORAGE_KEY = 'knowmetry_active_exam_v1';
const ACTIVE_CAPF_PAPER_STORAGE_KEY = 'knowmetry_active_capf_paper_v1';
const ACTIVE_SUBJECT_STORAGE_KEY = 'knowmetry_active_subject_v1';
const PAPER_TWO_STORAGE_PREFIX = 'knowmetry_capf_p2_v1:';
const VALID_SUBJECT_SET = new Set<string>(PAPER_ONE_SUBJECTS.map((s) => s.slug));

function clearPaperTwoStorage(ownerUid?: string | null): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    if (ownerUid) {
      window.localStorage.removeItem(`${PAPER_TWO_STORAGE_PREFIX}${ownerUid}`);
    }
    window.localStorage.removeItem(`${PAPER_TWO_STORAGE_PREFIX}guest`);
  } catch {
    // Ignore storage access restrictions
  }
}

function loadStoredActiveExam(): ExamId {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return 'capf';
    const raw = window.localStorage.getItem(ACTIVE_EXAM_STORAGE_KEY);
    if (raw === 'capf' || raw === 'cds') return raw;
  } catch {
    // Ignore storage access restrictions
  }
  return 'capf';
}

function saveStoredActiveExam(exam: ExamId): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    window.localStorage.setItem(ACTIVE_EXAM_STORAGE_KEY, exam);
  } catch {
    // Ignore storage access restrictions
  }
}

function loadStoredCapfPaper(): CapfPaperId {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return 'paper-1';
    const raw = window.localStorage.getItem(ACTIVE_CAPF_PAPER_STORAGE_KEY);
    if (raw === 'paper-1' || raw === 'paper-2') return raw;
  } catch {
    // Ignore storage access restrictions
  }
  return 'paper-1';
}

function saveStoredCapfPaper(paper: CapfPaperId): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    window.localStorage.setItem(ACTIVE_CAPF_PAPER_STORAGE_KEY, paper);
  } catch {
    // Ignore storage access restrictions
  }
}

function loadStoredActiveSubject(): PaperOneSubjectSlug {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return 'general-science';
    const raw = window.localStorage.getItem(ACTIVE_SUBJECT_STORAGE_KEY);
    if (raw && VALID_SUBJECT_SET.has(raw)) {
      return raw as PaperOneSubjectSlug;
    }
  } catch {
    // Ignore storage access restrictions
  }
  return 'general-science';
}

function saveStoredActiveSubject(subject: PaperOneSubjectSlug): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    window.localStorage.setItem(ACTIVE_SUBJECT_STORAGE_KEY, subject);
  } catch {
    // Ignore storage access restrictions
  }
}

export default function App() {
  const [activeTab, setActiveTab] = useState<AppTab>('calendar');
  const [activeExam, setActiveExam] = useState<ExamId>(() => loadStoredActiveExam());
  const [activeCapfPaper, setActiveCapfPaper] = useState<CapfPaperId>(() =>
    loadStoredCapfPaper()
  );
  const [activeSubject, setActiveSubject] = useState<PaperOneSubjectSlug>(() =>
    loadStoredActiveSubject()
  );
  const [activeDay, setActiveDay] = useState<number>(1);

  const effectiveTrack: PracticeTrackSlug =
    activeExam === 'cds' ? 'cds-english' : activeSubject;

  // Auth & session isolation state
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [authSigningIn, setAuthSigningIn] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [sessionEpoch, setSessionEpoch] = useState(0);

  const authEpochRef = useRef(0);
  const activeUidRef = useRef<string | null>(null);
  const signingOutRef = useRef(false);
  const unsubFirestoreRef = useRef<(() => void) | null>(null);

  // Server curriculum & session data
  const [blueprints, setBlueprints] = useState<DayCurriculumBlueprint[]>([]);
  const [blueprintsLoading, setBlueprintsLoading] = useState(true);
  const [sessionQuestions, setSessionQuestions] = useState<PublicQuestion[]>([]);
  const [sessionLoading, setSessionLoading] = useState(false);
  const [sessionError, setSessionError] = useState<string | null>(null);

  // Persisted study data (Firestore when signed in; browser storage fallback when guest)
  const [drafts, setDrafts] = useState<Record<string, DailySessionDraft>>(() => {
    return loadLocalStudyData().drafts;
  });
  const [attempts, setAttempts] = useState<StoredQuizAttempt[]>(() => {
    return loadLocalStudyData().attempts;
  });
  const [studyExtras, setStudyExtras] = useState<StudyExtrasState>(() => loadStudyExtras(null));
  const [mistakesDrillActive, setMistakesDrillActive] = useState(false);
  const [pendingMistakesChapter, setPendingMistakesChapter] = useState<string | null>(null);
  const [pendingReviewAttempt, setPendingReviewAttempt] = useState<StoredQuizAttempt | null>(null);
  const [syncNotice, setSyncNotice] = useState<string | null>(null);

  const resetWorkspaceState = useCallback(
    (nextUid: string | null, clearActiveView: boolean): number => {
      authEpochRef.current += 1;
      const nextEpoch = authEpochRef.current;
      setSessionEpoch(nextEpoch);

      if (clearActiveView) {
        setActiveTab('calendar');
        setActiveDay(1);
        setPendingReviewAttempt(null);
        setPendingMistakesChapter(null);
        setMistakesDrillActive(false);
        setSessionQuestions([]);
        setSessionError(null);
        setSessionLoading(false);
      }

      if (nextUid) {
        setDrafts({});
        setAttempts([]);
        setStudyExtras(loadStudyExtras(nextUid));
      } else {
        const guestLocal = loadLocalStudyData();
        setDrafts(guestLocal.drafts);
        setAttempts(guestLocal.attempts);
        setStudyExtras(loadStudyExtras(null));
      }

      return nextEpoch;
    },
    []
  );

  const handleSelectExam = useCallback((nextExam: ExamId) => {
    setActiveExam(nextExam);
    saveStoredActiveExam(nextExam);
    setPendingReviewAttempt(null);
    setPendingMistakesChapter(null);
    setMistakesDrillActive(false);
    setSessionQuestions([]);
    setSessionError(null);
    setActiveDay(1);
    setActiveTab((prev) => (prev === 'practice' ? 'calendar' : prev));
  }, []);

  const handleSelectCapfPaper = useCallback((nextPaper: CapfPaperId) => {
    setActiveCapfPaper(nextPaper);
    saveStoredCapfPaper(nextPaper);
    setPendingReviewAttempt(null);
    if (nextPaper === 'paper-2') {
      setActiveTab('calendar');
    }
  }, []);

  const handleSelectSubject = useCallback((subject: PaperOneSubjectSlug) => {
    setActiveSubject(subject);
    saveStoredActiveSubject(subject);
  }, []);

  // 1. Load 50-day syllabus blueprints for the active exam/subject track
  useEffect(() => {
    let active = true;
    setBlueprintsLoading(true);
    fetchSessionBlueprints(effectiveTrack)
      .then((sessionsData) => {
        if (!active) return;
        if (sessionsData.length > 0) {
          setBlueprints(sessionsData);
        }
      })
      .catch(() => {
        // Non-fatal; CalendarView handles empty gracefully
      })
      .finally(() => {
        if (active) setBlueprintsLoading(false);
      });

    return () => {
      active = false;
    };
  }, [effectiveTrack]);

  // 2. Listen to Firebase Auth state & sync Firestore study records
  useEffect(() => {
    let isMounted = true;

    // Resolve any pending redirect sign-in result if the browser returned from an OAuth redirect
    void getRedirectResult(auth, browserPopupRedirectResolver).catch((err) => {
      if (!isMounted) return;
      const classified = classifyFirebaseAuthError(err, {
        hostname: typeof window !== 'undefined' ? window.location.hostname : '',
      });
      if (classified.shouldDisplay && classified.message) {
        console.error('Auth redirect sign-in failed:', classified.code);
        setAuthError(classified.message);
      }
    });

    const unsubAuth = onAuthStateChanged(auth, async (nextUser) => {
      if (!isMounted) return;

      const prevUid = activeUidRef.current;
      const nextUid = nextUser?.uid ?? null;
      const transition = classifyAuthTransition(prevUid, nextUid);

      if (unsubFirestoreRef.current) {
        unsubFirestoreRef.current();
        unsubFirestoreRef.current = null;
      }

      if (prevUid && shouldResetActiveWorkspace(prevUid, nextUid)) {
        clearStudyExtras(prevUid);
        clearPaperTwoStorage(prevUid);
      }

      activeUidRef.current = nextUid;
      setUser(nextUser);
      setAuthReady(true);

      let expectedEpoch = authEpochRef.current;
      if (shouldResetActiveWorkspace(prevUid, nextUid)) {
        expectedEpoch = resetWorkspaceState(nextUid, true);
      } else if (transition === 'sign-in' && nextUid) {
        authEpochRef.current += 1;
        expectedEpoch = authEpochRef.current;
        setSessionEpoch(expectedEpoch);
        setStudyExtras(loadStudyExtras(nextUid));
      }

      if (nextUser) {
        setAuthError(null);
        try {
          await ensureFirestoreUserProfile(nextUser);
        } catch (err) {
          console.error(
            'Profile sync failed:',
            err instanceof Error ? err.message : 'Unknown error'
          );
        }

        if (
          !isMounted ||
          activeUidRef.current !== nextUser.uid ||
          authEpochRef.current !== expectedEpoch
        ) {
          return;
        }

        // Migrate any genuine guest local attempts/drafts into Firestore on first sign-in without blocking live sync
        const localData = loadLocalStudyData();
        if (localData.attempts.length > 0 || Object.keys(localData.drafts).length > 0) {
          let allMigrated = true;
          for (const att of localData.attempts) {
            if (activeUidRef.current !== nextUser.uid || authEpochRef.current !== expectedEpoch) {
              return;
            }
            try {
              await persistQuizAttemptToFirestore(nextUser.uid, {
                ...att,
                userId: nextUser.uid,
              });
            } catch (err) {
              allMigrated = false;
              console.error(
                'Attempt migration skipped:',
                err instanceof Error ? err.message : 'Unknown error'
              );
            }
          }
          for (const draft of Object.values(localData.drafts)) {
            if (activeUidRef.current !== nextUser.uid || authEpochRef.current !== expectedEpoch) {
              return;
            }
            try {
              await persistSessionDraftToFirestore(nextUser.uid, draft);
            } catch (err) {
              allMigrated = false;
              console.error(
                'Draft migration skipped:',
                err instanceof Error ? err.message : 'Unknown error'
              );
            }
          }
          if (allMigrated) {
            clearLocalStudyData();
            if (
              isMounted &&
              activeUidRef.current === nextUser.uid &&
              authEpochRef.current === expectedEpoch
            ) {
              setSyncNotice('Local study history synced to your Google account.');
            }
          }
        }

        if (
          !isMounted ||
          activeUidRef.current !== nextUser.uid ||
          authEpochRef.current !== expectedEpoch
        ) {
          return;
        }

        const boundUid = nextUser.uid;
        unsubFirestoreRef.current = subscribeUserFirestoreData(boundUid, {
          onDrafts: (nextDrafts) => {
            if (
              !isMounted ||
              signingOutRef.current ||
              activeUidRef.current !== boundUid ||
              authEpochRef.current !== expectedEpoch
            ) {
              return;
            }
            setDrafts(nextDrafts);
          },
          onAttempts: (nextAttempts) => {
            if (
              !isMounted ||
              signingOutRef.current ||
              activeUidRef.current !== boundUid ||
              authEpochRef.current !== expectedEpoch
            ) {
              return;
            }
            setAttempts(nextAttempts);
          },
          onError: (err) => {
            if (!isMounted || activeUidRef.current !== boundUid) return;
            console.error('Cloud sync listener error:', err.message);
            setAuthError('Cloud sync paused due to a connection or permission error.');
          },
        });
      } else {
        const local = loadLocalStudyData();
        setDrafts(local.drafts);
        setAttempts(local.attempts);
        setStudyExtras(loadStudyExtras(null));
      }
    });

    return () => {
      isMounted = false;
      unsubAuth();
      if (unsubFirestoreRef.current) {
        unsubFirestoreRef.current();
        unsubFirestoreRef.current = null;
      }
    };
  }, [resetWorkspaceState]);

  const isCapfPaperTwoActive = activeExam === 'capf' && activeCapfPaper === 'paper-2';

  // 3. Load active (track, day) stripped questions whenever Objective Practice view changes
  useEffect(() => {
    if (activeTab !== 'practice') return;
    if (isCapfPaperTwoActive) return;
    if (activeDay < 1 || activeDay > 50) return;

    const controller = new AbortController();
    setSessionLoading(true);
    setSessionError(null);

    fetchDaySession(activeDay, controller.signal, effectiveTrack)
      .then((data) => {
        if (data.pendingAudit || !Array.isArray(data.questions) || data.questions.length === 0) {
          setSessionQuestions([]);
          setSessionError(`Day ${activeDay} questions could not be loaded right now.`);
        } else {
          setSessionQuestions(data.questions);
        }
      })
      .catch((err) => {
        if (err.name !== 'AbortError') {
          setSessionError(err instanceof Error ? err.message : 'Unable to load session.');
        }
      })
      .finally(() => {
        setSessionLoading(false);
      });

    return () => controller.abort();
  }, [activeTab, effectiveTrack, activeDay, isCapfPaperTwoActive]);

  // Real-time progress calculation strictly scoped to the active exam
  const progress = useMemo(
    () => computeUserProgress(attempts, drafts, 50, undefined, activeExam),
    [attempts, drafts, activeExam]
  );

  const activeBlueprint = useMemo(
    () => blueprints.find((b) => b.day === activeDay) ?? null,
    [blueprints, activeDay]
  );

  const activeDayAttempts = useMemo(
    () =>
      attempts.filter(
        (a) =>
          a.day === activeDay &&
          (a.practiceSubject ?? 'general-science') === effectiveTrack
      ),
    [attempts, activeDay, effectiveTrack]
  );

  const activeDraft = useMemo(
    () => drafts[makeSessionKey(effectiveTrack, activeDay)] ?? null,
    [drafts, effectiveTrack, activeDay]
  );

  const handleOpenDay = useCallback((track: PracticeTrackSlug, day: number) => {
    setPendingReviewAttempt(null);
    if (track === 'cds-english') {
      setActiveExam('cds');
      saveStoredActiveExam('cds');
    } else {
      setActiveExam('capf');
      saveStoredActiveExam('capf');
      setActiveCapfPaper('paper-1');
      saveStoredCapfPaper('paper-1');
      setActiveSubject(track);
      saveStoredActiveSubject(track);
    }
    setActiveDay(day);
    setActiveTab('practice');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const handleSaveDraft = useCallback(
    (
      track: PracticeTrackSlug,
      day: number,
      answers: Record<string, OptionKey | null>,
      currentIndex: number
    ) => {
      if (day < 1 || day > 50) return;
      const expectedUid = user?.uid ?? null;
      const expectedEpoch = sessionEpoch;
      if (
        !isSessionWriteAllowed({
          signingOut: signingOutRef.current,
          expectedEpoch,
          currentEpoch: authEpochRef.current,
          expectedUid,
          currentUid: activeUidRef.current,
        })
      ) {
        return;
      }

      const nowIso = new Date().toISOString();
      const key = makeSessionKey(track, day);
      setDrafts((prev) => {
        if (
          !isSessionWriteAllowed({
            signingOut: signingOutRef.current,
            expectedEpoch,
            currentEpoch: authEpochRef.current,
            expectedUid,
            currentUid: activeUidRef.current,
          })
        ) {
          return prev;
        }
        const existing = prev[key];
        const nextDraft: DailySessionDraft = {
          day,
          subject: track,
          answers,
          currentIndex,
          startedAt: existing?.startedAt ?? nowIso,
          updatedAt: nowIso,
        };
        const updated = { ...prev, [key]: nextDraft };

        if (user && expectedUid) {
          void persistSessionDraftToFirestore(expectedUid, nextDraft).catch((e) =>
            console.error('Draft sync failed:', e instanceof Error ? e.message : 'Sync error')
          );
        } else {
          saveLocalStudyData({ drafts: updated, attempts });
        }

        return updated;
      });
    },
    [user, attempts, sessionEpoch]
  );

  const handleSubmitQuiz = useCallback(
    async (
      track: PracticeTrackSlug,
      day: number,
      answers: Record<string, OptionKey | null>
    ): Promise<{ graded: GradedQuizResult; attempt: StoredQuizAttempt }> => {
      const expectedUid = user?.uid ?? null;
      const expectedEpoch = sessionEpoch;
      if (
        !isSessionWriteAllowed({
          signingOut: signingOutRef.current,
          expectedEpoch,
          currentEpoch: authEpochRef.current,
          expectedUid,
          currentUid: activeUidRef.current,
        })
      ) {
        throw new Error('Session changed while submitting. Please start a fresh session.');
      }

      const idToken = user ? await user.getIdToken() : undefined;
      const ownerUid = expectedUid ?? 'local-learner';

      const graded = await gradeDayQuiz(day, answers, idToken, track);
      if (
        !isSessionWriteAllowed({
          signingOut: signingOutRef.current,
          expectedEpoch,
          currentEpoch: authEpochRef.current,
          expectedUid,
          currentUid: activeUidRef.current,
        })
      ) {
        throw new Error('Session changed while grading.');
      }

      const priorForSubjectDay = attempts.filter(
        (a) => a.day === day && (a.practiceSubject ?? 'general-science') === track
      ).length;
      const attemptNumber = priorForSubjectDay + 1;
      const storedAttempt = buildStoredAttemptRecord(ownerUid, graded, answers, attemptNumber);
      const key = makeSessionKey(track, day);

      if (user && expectedUid) {
        await persistQuizAttemptToFirestore(expectedUid, storedAttempt);
        void deleteSessionDraftFromFirestore(expectedUid, day, track).catch(() => {});
      } else {
        const nextAttempts = [...attempts, storedAttempt];
        const nextDrafts = { ...drafts };
        delete nextDrafts[key];
        setAttempts(nextAttempts);
        setDrafts(nextDrafts);
        saveLocalStudyData({ drafts: nextDrafts, attempts: nextAttempts });
      }

      return { graded, attempt: storedAttempt };
    },
    [user, attempts, drafts, sessionEpoch]
  );

  const handleReviewHistoricalAttempt = useCallback(
    async (attempt: StoredQuizAttempt): Promise<GradedQuizResult> => {
      const expectedUid = user?.uid ?? null;
      const expectedEpoch = sessionEpoch;
      const idToken = user ? await user.getIdToken() : undefined;
      const result = await reviewHistoricalDayQuiz(attempt.day, attempt.answers, idToken, {
        practiceSubject: attempt.practiceSubject ?? 'general-science',
        questionIds: attempt.day === 0 ? Object.keys(attempt.answers) : undefined,
      });
      if (
        !isSessionWriteAllowed({
          signingOut: signingOutRef.current,
          expectedEpoch,
          currentEpoch: authEpochRef.current,
          expectedUid,
          currentUid: activeUidRef.current,
        })
      ) {
        throw new Error('Session changed while loading review.');
      }
      return result;
    },
    [user, sessionEpoch]
  );

  const handleToggleBookmark = useCallback(
    (questionId: string) => {
      const expectedUid = user?.uid ?? null;
      const expectedEpoch = sessionEpoch;
      if (
        !isSessionWriteAllowed({
          signingOut: signingOutRef.current,
          expectedEpoch,
          currentEpoch: authEpochRef.current,
          expectedUid,
          currentUid: activeUidRef.current,
        })
      ) {
        return;
      }
      setStudyExtras((prev) => {
        const next = toggleBookmarkInExtras(prev, questionId);
        saveStudyExtras(next, expectedUid);
        return next;
      });
    },
    [user, sessionEpoch]
  );

  const handleToggleMastered = useCallback(
    (questionId: string) => {
      const expectedUid = user?.uid ?? null;
      const expectedEpoch = sessionEpoch;
      if (
        !isSessionWriteAllowed({
          signingOut: signingOutRef.current,
          expectedEpoch,
          currentEpoch: authEpochRef.current,
          expectedUid,
          currentUid: activeUidRef.current,
        })
      ) {
        return;
      }
      setStudyExtras((prev) => {
        const next = toggleMasteredInExtras(prev, questionId);
        saveStudyExtras(next, expectedUid);
        return next;
      });
    },
    [user, sessionEpoch]
  );

  const handleApplyDrillMastery = useCallback(
    (newlyMasteredIds: string[], stillIncorrectIds: string[]) => {
      const expectedUid = user?.uid ?? null;
      const expectedEpoch = sessionEpoch;
      if (
        !isSessionWriteAllowed({
          signingOut: signingOutRef.current,
          expectedEpoch,
          currentEpoch: authEpochRef.current,
          expectedUid,
          currentUid: activeUidRef.current,
        })
      ) {
        return;
      }
      setStudyExtras((prev) => {
        const next = applyDrillMasteryToExtras(prev, newlyMasteredIds, stillIncorrectIds);
        saveStudyExtras(next, expectedUid);
        return next;
      });
    },
    [user, sessionEpoch]
  );

  const getOptionalAuthToken = useCallback(async () => {
    return user ? user.getIdToken() : undefined;
  }, [user]);

  const handleSignIn = async () => {
    if (authSigningIn) return;
    setAuthSigningIn(true);
    setAuthError(null);
    setSyncNotice(null);
    const startedAt = Date.now();
    try {
      await signInWithPopup(auth, googleAuthProvider, browserPopupRedirectResolver);
    } catch (err) {
      const classified = classifyFirebaseAuthError(err, {
        elapsedMs: Date.now() - startedAt,
        hostname: typeof window !== 'undefined' ? window.location.hostname : '',
      });
      if (classified.shouldDisplay && classified.message) {
        console.error('Google sign-in failed:', classified.code);
        setAuthError(classified.message);
      }
    } finally {
      setAuthSigningIn(false);
    }
  };

  const handleSignOut = async () => {
    if (signingOutRef.current) return;
    signingOutRef.current = true;
    setAuthError(null);
    setSyncNotice(null);

    const departingUid = activeUidRef.current ?? user?.uid ?? null;
    // Sever live Firestore listeners and wipe departing user's active study views synchronously before signOut resolves
    if (unsubFirestoreRef.current) {
      unsubFirestoreRef.current();
      unsubFirestoreRef.current = null;
    }
    if (departingUid) {
      clearStudyExtras(departingUid);
      clearPaperTwoStorage(departingUid);
    } else {
      clearPaperTwoStorage(null);
    }
    activeUidRef.current = null;
    setUser(null);
    resetWorkspaceState(null, true);

    try {
      await signOut(auth);
    } catch {
      setAuthError('Unable to sign out cleanly. Please refresh.');
    } finally {
      signingOutRef.current = false;
    }
  };

  const navItems: Array<{
    id: AppTab;
    label: string;
    mobileLabel: string;
    icon: React.ReactNode;
  }> = [
    {
      id: 'calendar',
      label: 'Calendar',
      mobileLabel: 'Calendar',
      icon: <CalendarDays className="w-5 h-5" />,
    },
    {
      id: 'practice',
      label: 'Practice',
      mobileLabel: 'Practice',
      icon: <BookOpenCheck className="w-5 h-5" />,
    },
    {
      id: 'progress',
      label: 'Progress',
      mobileLabel: 'Progress',
      icon: <BarChart3 className="w-5 h-5" />,
    },
    {
      id: 'mistakes',
      label: 'Mistakes & Bookmarks',
      mobileLabel: 'Mistakes',
      icon: <BookmarkCheck className="w-5 h-5" />,
    },
  ];

  // Hide global mobile bottom tab bar during active objective practice or mistakes drill so the session thumb bar owns the bottom 58px
  const isInActiveObjectiveQuiz = activeTab === 'practice' && !isCapfPaperTwoActive;
  const showMobileBottomNav = !isInActiveObjectiveQuiz && !mistakesDrillActive;
  const showWorkspaceSwitcher = !isInActiveObjectiveQuiz && !mistakesDrillActive;
  const workspaceScopeKey = buildWorkspaceScopeKey(user?.uid ?? null, sessionEpoch);

  return (
    <div className="min-h-screen bg-[#FAF9F6] text-[#23211E] flex flex-col">
      {/* Strict 3-Zone Top Navigation Bar (52px mobile, 64px desktop) */}
      <header className="sticky top-0 z-30 h-[52px] md:h-16 bg-[#FAF9F6]/95 backdrop-blur border-b border-[#E6E2DA]">
        <div className="max-w-6xl mx-auto h-full px-4 sm:px-6 flex items-center justify-between gap-3 sm:gap-8">
          {/* Zone 1: Brand logo + wordmark linked to home */}
          <a
            href={import.meta.env.BASE_URL}
            onClick={(e) => {
              e.preventDefault();
              setActiveTab('calendar');
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            aria-label="KNOWMETRY Home"
            className="group inline-flex items-center gap-2 sm:gap-3 shrink-0 whitespace-nowrap rounded-lg focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#254D34]"
          >
            <img
              src={`${import.meta.env.BASE_URL}logo.png`}
              alt="KNOWMETRY logo"
              width={39}
              height={40}
              className="h-8 md:h-10 w-auto object-contain mix-blend-multiply dark:mix-blend-normal dark:bg-[#FAF9F6] dark:p-1 dark:rounded-lg transition-all duration-200 group-hover:scale-105 group-hover:opacity-90"
            />
            <span className="font-sans text-[28px] sm:text-[34px] font-extrabold tracking-wide leading-none text-[#23211E]">
              ӄռօաʍɛȶʀʏ
            </span>
          </a>

          {/* Zone 2: 4 clean single-line text nav links (Desktop) */}
          <nav
            className="hidden md:flex items-center gap-7 text-sm font-medium"
            aria-label="Primary navigation"
          >
            {navItems.map((item) => {
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id)}
                  aria-current={isActive ? 'page' : undefined}
                  className={`py-1 whitespace-nowrap shrink-0 cursor-pointer border-b-2 ${
                    isActive
                      ? 'text-[#23211E] border-[#254D34]'
                      : 'text-[#5E5952] border-transparent hover:text-[#23211E]'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: 1 primary account action */}
          <div className="flex items-center gap-2 shrink-0">
            {authReady && user ? (
              <button
                type="button"
                onClick={handleSignOut}
                title={`Signed in as ${user.email ?? user.displayName ?? 'Learner'}`}
                className="min-h-[38px] px-3.5 py-1.5 rounded-xl bg-white border border-[#E6E2DA] text-xs font-medium text-[#23211E] hover:bg-[#F3F1EC] inline-flex items-center gap-2 cursor-pointer whitespace-nowrap shrink-0"
              >
                <span className="max-w-[110px] truncate hidden sm:inline">
                  {user.displayName?.split(' ')[0] || 'Account'}
                </span>
                <LogOut className="w-3.5 h-3.5 text-[#5E5952]" aria-hidden="true" />
                <span>Sign out</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={handleSignIn}
                disabled={authSigningIn}
                className="min-h-[38px] px-4 py-1.5 rounded-xl bg-[#23211E] text-white text-xs font-medium hover:bg-[#3A3732] disabled:opacity-60 disabled:cursor-wait inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
              >
                <LogIn className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{authSigningIn ? 'Signing in…' : 'Sign in'}</span>
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Main Content Container */}
      <main
        className={`flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 pt-4 sm:pt-5 ${
          showMobileBottomNav ? 'pb-20 md:pb-8' : 'pb-6'
        }`}
      >
        {/* Subtle Cloud Sync / Auth Notice */}
        {(authError || syncNotice) && (
          <div
            className={`mb-4 rounded-xl border px-4 py-3 text-xs flex items-center justify-between gap-3 ${
              authError
                ? 'bg-[#F9EFE8] border-[#E7CFC0] text-[#864427]'
                : 'bg-[#EBF2EC] border-[#C8DACB] text-[#254D34]'
            }`}
          >
            <span>{authError || syncNotice}</span>
            <button
              type="button"
              onClick={() => {
                setAuthError(null);
                setSyncNotice(null);
              }}
              className="font-medium underline cursor-pointer shrink-0"
            >
              Dismiss
            </button>
          </div>
        )}

        {/* Calm Editorial Exam & Paper Workspace Switcher (outside header; hidden during active quizzes) */}
        {showWorkspaceSwitcher && (
          <div className="mb-4 sm:mb-5 flex flex-wrap items-center justify-between gap-2.5 pb-3.5 border-b border-[#E6E2DA]">
            {/* Primary Exam Selector: CAPF (AC) vs CDS · English */}
            <div
              className="inline-flex items-center gap-1 p-1 rounded-xl bg-[#F3F1EC] border border-[#E6E2DA]"
              role="tablist"
              aria-label="Select UPSC Exam"
            >
              <button
                type="button"
                role="tab"
                aria-selected={activeExam === 'capf'}
                onClick={() => handleSelectExam('capf')}
                className={`min-h-[36px] px-3.5 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap cursor-pointer transition-colors ${
                  activeExam === 'capf'
                    ? 'bg-[#23211E] text-white shadow-xs'
                    : 'text-[#5E5952] hover:text-[#23211E]'
                }`}
              >
                CAPF (AC)
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={activeExam === 'cds'}
                onClick={() => handleSelectExam('cds')}
                className={`min-h-[36px] px-3.5 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap cursor-pointer transition-colors ${
                  activeExam === 'cds'
                    ? 'bg-[#264962] text-white shadow-xs'
                    : 'text-[#5E5952] hover:text-[#23211E]'
                }`}
              >
                CDS · English
              </button>
            </div>

            {/* Secondary CAPF Paper Switcher (Paper I Objective vs Paper II Descriptive) */}
            {activeExam === 'capf' && (activeTab === 'calendar' || activeTab === 'practice') ? (
              <div
                className="inline-flex items-center gap-1 p-1 rounded-xl bg-white border border-[#E6E2DA]"
                role="tablist"
                aria-label="Select CAPF Paper"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={activeCapfPaper === 'paper-1'}
                  onClick={() => handleSelectCapfPaper('paper-1')}
                  className={`min-h-[34px] px-3 py-1 rounded-lg text-xs font-medium whitespace-nowrap cursor-pointer transition-colors ${
                    activeCapfPaper === 'paper-1'
                      ? 'bg-[#EBF2EC] text-[#254D34] font-semibold'
                      : 'text-[#5E5952] hover:text-[#23211E]'
                  }`}
                >
                  Paper I · Objective
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={activeCapfPaper === 'paper-2'}
                  onClick={() => handleSelectCapfPaper('paper-2')}
                  className={`min-h-[34px] px-3 py-1 rounded-lg text-xs font-medium whitespace-nowrap cursor-pointer transition-colors ${
                    activeCapfPaper === 'paper-2'
                      ? 'bg-[#EBF2EC] text-[#254D34] font-semibold'
                      : 'text-[#5E5952] hover:text-[#23211E]'
                  }`}
                >
                  Paper II · Descriptive
                </button>
              </div>
            ) : activeExam === 'cds' ? (
              <p className="text-xs font-mono text-[#5E5952] tabular-nums hidden sm:block">
                CDS English · 50 Days × 20 Qs · +0.833 / −0.277
              </p>
            ) : null}
          </div>
        )}

        {/* CAPF Paper II Descriptive Studio (when CAPF + Paper II selected on Calendar or Practice) */}
        {(activeTab === 'calendar' || activeTab === 'practice') && isCapfPaperTwoActive ? (
          <Suspense
            fallback={
              <div className="py-16 text-center text-sm text-[#5E5952]">
                Loading CAPF Paper-II Descriptive Studio…
              </div>
            }
          >
            <CapfPaperTwoView
              key={`p2-${workspaceScopeKey}`}
              ownerUid={user?.uid ?? 'guest'}
            />
          </Suspense>
        ) : (
          <>
            {activeTab === 'calendar' && (
              <CalendarView
                key={`${activeExam}-${workspaceScopeKey}`}
                activeExam={activeExam}
                activeSubject={effectiveTrack}
                onSelectSubject={handleSelectSubject}
                blueprints={blueprints}
                loading={blueprintsLoading}
                progress={progress}
                onOpenDay={handleOpenDay}
              />
            )}

            <Suspense
              fallback={
                <div className="py-16 text-center text-sm text-[#5E5952]">
                  Loading study workspace…
                </div>
              }
            >
              {activeTab === 'practice' && (
                <QuizSessionView
                  key={`${effectiveTrack}-${workspaceScopeKey}`}
                  subject={effectiveTrack}
                  day={activeDay}
                  blueprint={activeBlueprint}
                  questions={sessionQuestions}
                  loading={sessionLoading}
                  error={sessionError}
                  draft={activeDraft}
                  dayAttempts={activeDayAttempts}
                  initialReviewAttempt={pendingReviewAttempt}
                  onConsumeInitialReviewAttempt={() => setPendingReviewAttempt(null)}
                  onSaveDraft={handleSaveDraft}
                  onSubmitQuiz={handleSubmitQuiz}
                  onReviewHistoricalAttempt={handleReviewHistoricalAttempt}
                  onBackToCalendar={() => {
                    setPendingReviewAttempt(null);
                    setActiveTab('calendar');
                  }}
                  onOpenProgress={() => {
                    setPendingReviewAttempt(null);
                    setActiveTab('progress');
                  }}
                  bookmarkedIds={studyExtras.bookmarkedIds}
                  onToggleBookmark={handleToggleBookmark}
                />
              )}

              {activeTab === 'progress' && (
                <ProgressDashboard
                  key={`${activeExam}-${workspaceScopeKey}`}
                  activeExam={activeExam}
                  activeSubject={effectiveTrack}
                  progress={progress}
                  attempts={attempts}
                  onOpenDay={handleOpenDay}
                  onReviewAttempt={(att) => {
                    const targetSubject: PracticeTrackSlug =
                      att.practiceSubject ??
                      (att.examId === 'cds' ? 'cds-english' : 'general-science');
                    setPendingReviewAttempt(att);
                    if (targetSubject === 'cds-english') {
                      setActiveExam('cds');
                      saveStoredActiveExam('cds');
                    } else {
                      setActiveExam('capf');
                      saveStoredActiveExam('capf');
                      setActiveCapfPaper('paper-1');
                      saveStoredCapfPaper('paper-1');
                      setActiveSubject(targetSubject);
                      saveStoredActiveSubject(targetSubject);
                    }
                    setActiveDay(att.day);
                    setActiveTab('practice');
                    window.scrollTo({ top: 0, behavior: 'smooth' });
                  }}
                  onOpenMistakesForChapter={(chapterLabel) => {
                    setPendingMistakesChapter(chapterLabel);
                    setActiveTab('mistakes');
                    window.scrollTo({ top: 0, behavior: 'smooth' });
                  }}
                />
              )}

              {activeTab === 'mistakes' && (
                <MistakesBookmarksView
                  key={`${activeExam}-${workspaceScopeKey}`}
                  activeExam={activeExam}
                  activeSubject={effectiveTrack}
                  attempts={attempts}
                  extras={studyExtras}
                  getAuthToken={getOptionalAuthToken}
                  onToggleBookmark={handleToggleBookmark}
                  onToggleMastered={handleToggleMastered}
                  onApplyDrillMastery={handleApplyDrillMastery}
                  onOpenDay={handleOpenDay}
                  onDrillModeChange={setMistakesDrillActive}
                  initialNcertChapter={pendingMistakesChapter ?? undefined}
                  onConsumeInitialNcertChapter={() => setPendingMistakesChapter(null)}
                />
              )}
            </Suspense>
          </>
        )}
      </main>

      {/* Quiet Academic Footer (Desktop) */}
      <footer className="hidden md:block border-t border-[#E6E2DA] bg-[#FAF9F6] py-6">
        <div className="max-w-6xl mx-auto px-6 flex flex-wrap items-center justify-between gap-4 text-xs text-[#5E5952]">
          <div className="flex items-center gap-3">
            <img
              src={`${import.meta.env.BASE_URL}logo.png`}
              alt="KNOWMETRY logo"
              width={24}
              height={24}
              className="h-6 w-auto object-contain mix-blend-multiply dark:mix-blend-normal dark:bg-[#FAF9F6] dark:p-0.5 dark:rounded shrink-0"
            />
            <p>
              <span className="font-bold text-[#23211E] mr-1.5">ӄռօաʍɛȶʀʏ</span>
              © {new Date().getFullYear()} ·{' '}
              {activeExam === 'cds'
                ? 'UPSC CDS (English) — Fifty-Day PYQ Challenge'
                : isCapfPaperTwoActive
                  ? 'UPSC CAPF (AC) Paper II — Descriptive Practice Studio'
                  : 'UPSC CAPF (AC) Paper I — Fifty-Day PYQ Challenge'}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-5">
            <span className="font-mono tabular-nums">
              {activeExam === 'cds'
                ? 'CDS English Marking: +0.833 correct · −0.277 incorrect · 0 unattempted'
                : isCapfPaperTwoActive
                  ? 'CAPF Paper-II: 200 Marks · 3 Hours · Essay, Arguments, Report, Precis, Comprehension & Grammar'
                  : 'CAPF Paper-I Marking: +2.00 correct · −0.67 incorrect · 0 unattempted'}
            </span>
          </div>
        </div>
      </footer>

      {/* Mobile Compact Bottom Tab Navigation (58px; total sticky 110px = 13% of 844px) */}
      {showMobileBottomNav && (
        <nav
          aria-label="Mobile navigation"
          className="md:hidden fixed bottom-0 inset-x-0 z-30 h-[58px] bg-white/95 backdrop-blur border-t border-[#E6E2DA] grid grid-cols-4"
        >
          {navItems.map((item) => {
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                aria-label={item.label}
                aria-current={isActive ? 'page' : undefined}
                className={`flex flex-col items-center justify-center gap-0.5 cursor-pointer ${
                  isActive ? 'text-[#254D34] font-semibold' : 'text-[#5E5952]'
                }`}
              >
                {item.icon}
                <span className="text-[10px] leading-none">{item.mobileLabel}</span>
              </button>
            );
          })}
        </nav>
      )}
    </div>
  );
}

