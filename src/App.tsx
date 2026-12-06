import React, { Suspense, lazy, useCallback, useEffect, useMemo, useState } from 'react';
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
  loadStudyExtras,
  saveStudyExtras,
  toggleBookmarkInExtras,
  toggleMasteredInExtras,
} from './lib/mistakesLogic';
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
  DailySessionDraft,
  DayCurriculumBlueprint,
  GradedQuizResult,
  OptionKey,
  PaperOneSubjectSlug,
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

type AppTab = 'calendar' | 'practice' | 'progress' | 'mistakes';

const ACTIVE_SUBJECT_STORAGE_KEY = 'knowmetry_active_subject_v1';
const VALID_SUBJECT_SET = new Set<string>(PAPER_ONE_SUBJECTS.map((s) => s.slug));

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
  const [activeSubject, setActiveSubject] = useState<PaperOneSubjectSlug>(() =>
    loadStoredActiveSubject()
  );
  const [activeDay, setActiveDay] = useState<number>(1);

  // Auth state
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [authSigningIn, setAuthSigningIn] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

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
  const [studyExtras, setStudyExtras] = useState<StudyExtrasState>(() => loadStudyExtras());
  const [mistakesDrillActive, setMistakesDrillActive] = useState(false);
  const [pendingMistakesChapter, setPendingMistakesChapter] = useState<string | null>(null);
  const [pendingReviewAttempt, setPendingReviewAttempt] = useState<StoredQuizAttempt | null>(null);
  const [syncNotice, setSyncNotice] = useState<string | null>(null);

  const handleSelectSubject = useCallback((subject: PaperOneSubjectSlug) => {
    setActiveSubject(subject);
    saveStoredActiveSubject(subject);
  }, []);

  // 1. Load 50-day syllabus blueprints for the active subject
  useEffect(() => {
    let active = true;
    setBlueprintsLoading(true);
    fetchSessionBlueprints(activeSubject)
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
  }, [activeSubject]);

  // 2. Listen to Firebase Auth state & sync Firestore study records
  useEffect(() => {
    let unsubFirestore: (() => void) | null = null;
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
      setUser(nextUser);
      setAuthReady(true);

      if (unsubFirestore) {
        unsubFirestore();
        unsubFirestore = null;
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

        // Migrate any guest local attempts/drafts into Firestore on first sign-in without blocking live sync
        const localData = loadLocalStudyData();
        if (localData.attempts.length > 0 || Object.keys(localData.drafts).length > 0) {
          let allMigrated = true;
          for (const att of localData.attempts) {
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
            if (isMounted) {
              setSyncNotice('Local study history synced to your Google account.');
            }
          }
        }

        if (!isMounted) return;
        unsubFirestore = subscribeUserFirestoreData(nextUser.uid, {
          onDrafts: (nextDrafts) => setDrafts(nextDrafts),
          onAttempts: (nextAttempts) => setAttempts(nextAttempts),
          onError: (err) => {
            console.error('Cloud sync listener error:', err.message);
            setAuthError('Cloud sync paused due to a connection or permission error.');
          },
        });
      } else {
        const local = loadLocalStudyData();
        setDrafts(local.drafts);
        setAttempts(local.attempts);
      }
    });

    return () => {
      isMounted = false;
      unsubAuth();
      if (unsubFirestore) unsubFirestore();
    };
  }, []);

  // 3. Load active (subject, day) stripped questions whenever Practice view changes
  useEffect(() => {
    if (activeTab !== 'practice') return;
    if (activeDay < 1 || activeDay > 50) return;

    const controller = new AbortController();
    setSessionLoading(true);
    setSessionError(null);

    fetchDaySession(activeDay, controller.signal, activeSubject)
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
  }, [activeTab, activeSubject, activeDay]);

  // Real-time progress calculation strictly from stored attempts & drafts
  const progress = useMemo(
    () => computeUserProgress(attempts, drafts, 50),
    [attempts, drafts]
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
          (a.practiceSubject ?? 'general-science') === activeSubject
      ),
    [attempts, activeDay, activeSubject]
  );

  const activeDraft = useMemo(
    () => drafts[makeSessionKey(activeSubject, activeDay)] ?? null,
    [drafts, activeSubject, activeDay]
  );

  const handleOpenDay = useCallback(
    (subject: PaperOneSubjectSlug, day: number) => {
      setPendingReviewAttempt(null);
      setActiveSubject(subject);
      saveStoredActiveSubject(subject);
      setActiveDay(day);
      setActiveTab('practice');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    },
    []
  );

  const handleSaveDraft = useCallback(
    (
      subject: PaperOneSubjectSlug,
      day: number,
      answers: Record<string, OptionKey | null>,
      currentIndex: number
    ) => {
      if (day < 1 || day > 50) return;
      const nowIso = new Date().toISOString();
      const key = makeSessionKey(subject, day);
      setDrafts((prev) => {
        const existing = prev[key];
        const nextDraft: DailySessionDraft = {
          day,
          subject,
          answers,
          currentIndex,
          startedAt: existing?.startedAt ?? nowIso,
          updatedAt: nowIso,
        };
        const updated = { ...prev, [key]: nextDraft };

        if (user) {
          void persistSessionDraftToFirestore(user.uid, nextDraft).catch((e) =>
            console.error('Draft sync failed:', e instanceof Error ? e.message : 'Sync error')
          );
        } else {
          saveLocalStudyData({ drafts: updated, attempts });
        }

        return updated;
      });
    },
    [user, attempts]
  );

  const handleSubmitQuiz = useCallback(
    async (
      subject: PaperOneSubjectSlug,
      day: number,
      answers: Record<string, OptionKey | null>
    ): Promise<{ graded: GradedQuizResult; attempt: StoredQuizAttempt }> => {
      const idToken = user ? await user.getIdToken() : undefined;
      const ownerUid = user?.uid ?? 'local-learner';

      const graded = await gradeDayQuiz(day, answers, idToken, subject);
      const priorForSubjectDay = attempts.filter(
        (a) => a.day === day && (a.practiceSubject ?? 'general-science') === subject
      ).length;
      const attemptNumber = priorForSubjectDay + 1;
      const storedAttempt = buildStoredAttemptRecord(ownerUid, graded, answers, attemptNumber);
      const key = makeSessionKey(subject, day);

      if (user) {
        await persistQuizAttemptToFirestore(user.uid, storedAttempt);
        void deleteSessionDraftFromFirestore(user.uid, day, subject).catch(() => {});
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
    [user, attempts, drafts]
  );

  const handleReviewHistoricalAttempt = useCallback(
    async (attempt: StoredQuizAttempt): Promise<GradedQuizResult> => {
      const idToken = user ? await user.getIdToken() : undefined;
      return reviewHistoricalDayQuiz(attempt.day, attempt.answers, idToken, {
        practiceSubject: attempt.practiceSubject ?? 'general-science',
        questionIds: attempt.day === 0 ? Object.keys(attempt.answers) : undefined,
      });
    },
    [user]
  );

  const handleToggleBookmark = useCallback((questionId: string) => {
    setStudyExtras((prev) => {
      const next = toggleBookmarkInExtras(prev, questionId);
      saveStudyExtras(next);
      return next;
    });
  }, []);

  const handleToggleMastered = useCallback((questionId: string) => {
    setStudyExtras((prev) => {
      const next = toggleMasteredInExtras(prev, questionId);
      saveStudyExtras(next);
      return next;
    });
  }, []);

  const handleApplyDrillMastery = useCallback(
    (newlyMasteredIds: string[], stillIncorrectIds: string[]) => {
      setStudyExtras((prev) => {
        const next = applyDrillMasteryToExtras(prev, newlyMasteredIds, stillIncorrectIds);
        saveStudyExtras(next);
        return next;
      });
    },
    []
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
    setAuthError(null);
    setSyncNotice(null);
    try {
      await signOut(auth);
    } catch {
      setAuthError('Unable to sign out cleanly. Please refresh.');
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

  // Hide global mobile bottom tab bar during active practice or mistakes drill so the session thumb bar owns the bottom 58px
  const showMobileBottomNav = activeTab !== 'practice' && !mistakesDrillActive;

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
        className={`flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 pt-5 ${
          showMobileBottomNav ? 'pb-20 md:pb-8' : 'pb-6'
        }`}
      >
        {/* Subtle Cloud Sync / Auth Notice */}
        {(authError || syncNotice) && (
          <div
            className={`mb-5 rounded-xl border px-4 py-3 text-xs flex items-center justify-between gap-3 ${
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

        {activeTab === 'calendar' && (
          <CalendarView
            activeSubject={activeSubject}
            onSelectSubject={handleSelectSubject}
            blueprints={blueprints}
            loading={blueprintsLoading}
            progress={progress}
            onOpenDay={handleOpenDay}
          />
        )}

        <Suspense
          fallback={
            <div className="py-16 text-center text-sm text-[#5E5952]">Loading study workspace…</div>
          }
        >
          {activeTab === 'practice' && (
            <QuizSessionView
              subject={activeSubject}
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
              activeSubject={activeSubject}
              progress={progress}
              attempts={attempts}
              onOpenDay={handleOpenDay}
              onReviewAttempt={(att) => {
                const targetSubject = att.practiceSubject ?? 'general-science';
                setPendingReviewAttempt(att);
                setActiveSubject(targetSubject);
                saveStoredActiveSubject(targetSubject);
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
              activeSubject={activeSubject}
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
              © {new Date().getFullYear()} · UPSC CAPF (AC) Paper I — Fifty-Day PYQ Challenge
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-5">
            <span className="font-mono tabular-nums">
              Paper-I Marking: +2.00 correct · −0.67 incorrect · 0 unattempted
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
