import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import {
  BarChart3,
  BookOpenCheck,
  CalendarDays,
  FileCheck2,
  LogIn,
  LogOut,
} from 'lucide-react';
import { auth, googleAuthProvider } from './lib/firebase';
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
  BankSummaryResponse,
  DailySessionDraft,
  DayCurriculumBlueprint,
  GradedQuizResult,
  OptionKey,
  PublicQuestion,
  StoredQuizAttempt,
} from './types/quiz';
import { CalendarView } from './components/CalendarView';
import { QuizSessionView } from './components/QuizSessionView';
import { ProgressDashboard } from './components/ProgressDashboard';
import { AuditLogView } from './components/AuditLogView';

type AppTab = 'calendar' | 'practice' | 'progress' | 'audit';

export default function App() {
  const [activeTab, setActiveTab] = useState<AppTab>('calendar');
  const [activeDay, setActiveDay] = useState<number>(1);

  // Auth state
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  // Server curriculum & bank data
  const [bankSummary, setBankSummary] = useState<BankSummaryResponse | null>(null);
  const [blueprints, setBlueprints] = useState<DayCurriculumBlueprint[]>([]);
  const [blueprintsLoading, setBlueprintsLoading] = useState(true);
  const [sessionQuestions, setSessionQuestions] = useState<PublicQuestion[]>([]);
  const [sessionLoading, setSessionLoading] = useState(false);
  const [sessionError, setSessionError] = useState<string | null>(null);

  // Persisted study data (Firestore when signed in; browser storage fallback when guest)
  const [drafts, setDrafts] = useState<Record<number, DailySessionDraft>>(() => {
    return loadLocalStudyData().drafts;
  });
  const [attempts, setAttempts] = useState<StoredQuizAttempt[]>(() => {
    return loadLocalStudyData().attempts;
  });
  const [syncNotice, setSyncNotice] = useState<string | null>(null);

  // 1. Load bank summary & 50-day syllabus blueprints from Express server
  useEffect(() => {
    let active = true;
    Promise.all([
      fetch('/api/bank/summary').then((r) => (r.ok ? r.json() : null)),
      fetch('/api/sessions').then((r) => (r.ok ? r.json() : null)),
    ])
      .then(([summaryData, sessionsData]) => {
        if (!active) return;
        if (summaryData) setBankSummary(summaryData as BankSummaryResponse);
        if (sessionsData && Array.isArray(sessionsData.sessions)) {
          setBlueprints(sessionsData.sessions as DayCurriculumBlueprint[]);
        }
      })
      .catch(() => {
        // Non-fatal; views handle null cleanly
      })
      .finally(() => {
        if (active) setBlueprintsLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

  // 2. Listen to Firebase Auth state & sync Firestore study records
  useEffect(() => {
    let unsubFirestore: (() => void) | null = null;

    const unsubAuth = onAuthStateChanged(auth, async (nextUser) => {
      setUser(nextUser);
      setAuthReady(true);

      if (unsubFirestore) {
        unsubFirestore();
        unsubFirestore = null;
      }

      if (nextUser) {
        try {
          await ensureFirestoreUserProfile(nextUser);

          // Migrate any guest local attempts/drafts into Firestore on first sign-in
          const localData = loadLocalStudyData();
          if (localData.attempts.length > 0 || Object.keys(localData.drafts).length > 0) {
            for (const att of localData.attempts) {
              await persistQuizAttemptToFirestore(nextUser.uid, {
                ...att,
                userId: nextUser.uid,
              });
            }
            for (const draft of Object.values(localData.drafts)) {
              await persistSessionDraftToFirestore(nextUser.uid, draft);
            }
            clearLocalStudyData();
            setSyncNotice('Local study history synced to your Google account.');
          }

          unsubFirestore = subscribeUserFirestoreData(nextUser.uid, {
            onDrafts: (nextDrafts) => setDrafts(nextDrafts),
            onAttempts: (nextAttempts) => setAttempts(nextAttempts),
            onError: (err) => {
              console.error('Firestore listener error:', err);
              setAuthError('Cloud sync paused due to a connection or permission error.');
            },
          });
        } catch (err) {
          console.error('Failed to sync profile:', err);
        }
      } else {
        const local = loadLocalStudyData();
        setDrafts(local.drafts);
        setAttempts(local.attempts);
      }
    });

    return () => {
      unsubAuth();
      if (unsubFirestore) unsubFirestore();
    };
  }, []);

  // 3. Load active day's stripped 20 questions whenever Practice view or activeDay changes
  useEffect(() => {
    if (activeTab !== 'practice') return;
    const controller = new AbortController();
    setSessionLoading(true);
    setSessionError(null);

    fetch(`/api/sessions/${activeDay}`, { signal: controller.signal })
      .then(async (res) => {
        if (!res.ok) {
          const body = await res.json().catch(() => ({}));
          throw new Error(body.error || `Unable to load Day ${activeDay}.`);
        }
        return res.json();
      })
      .then((data) => {
        if (data.pendingAudit) {
          setSessionQuestions([]);
          setSessionError(
            `Day ${activeDay} is queued for independent source verification and not yet open for practice.`
          );
        } else {
          setSessionQuestions(Array.isArray(data.questions) ? data.questions : []);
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
  }, [activeTab, activeDay]);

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
    () => attempts.filter((a) => a.day === activeDay),
    [attempts, activeDay]
  );

  const handleOpenDay = useCallback((day: number) => {
    setActiveDay(day);
    setActiveTab('practice');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const handleSaveDraft = useCallback(
    (day: number, answers: Record<string, OptionKey | null>, currentIndex: number) => {
      const nowIso = new Date().toISOString();
      setDrafts((prev) => {
        const existing = prev[day];
        const nextDraft: DailySessionDraft = {
          day,
          answers,
          currentIndex,
          startedAt: existing?.startedAt ?? nowIso,
          updatedAt: nowIso,
        };
        const updated = { ...prev, [day]: nextDraft };

        if (user) {
          void persistSessionDraftToFirestore(user.uid, nextDraft).catch((e) =>
            console.error('Draft sync failed:', e)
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
      day: number,
      answers: Record<string, OptionKey | null>
    ): Promise<{ graded: GradedQuizResult; attempt: StoredQuizAttempt }> => {
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (user) {
        const idToken = await user.getIdToken();
        headers.Authorization = `Bearer ${idToken}`;
      }

      const response = await fetch('/api/quiz/grade', {
        method: 'POST',
        headers,
        body: JSON.stringify({ day, answers }),
      });

      const payload = await response.json().catch(() => ({}));
      if (!response.ok || !payload.result) {
        throw new Error(payload.error || 'Server grading failed.');
      }

      const graded = payload.result as GradedQuizResult;
      const priorForDay = attempts.filter((a) => a.day === day).length;
      const attemptNumber = priorForDay + 1;
      const ownerUid = user?.uid ?? 'local-learner';

      const storedAttempt = buildStoredAttemptRecord(ownerUid, graded, answers, attemptNumber);

      if (user) {
        await persistQuizAttemptToFirestore(user.uid, storedAttempt);
        void deleteSessionDraftFromFirestore(user.uid, day).catch(() => {});
      } else {
        const nextAttempts = [...attempts, storedAttempt];
        const nextDrafts = { ...drafts };
        delete nextDrafts[day];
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
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (user) {
        const idToken = await user.getIdToken();
        headers.Authorization = `Bearer ${idToken}`;
      }

      const response = await fetch('/api/quiz/review', {
        method: 'POST',
        headers,
        body: JSON.stringify({ day: attempt.day, answers: attempt.answers }),
      });

      const payload = await response.json().catch(() => ({}));
      if (!response.ok || !payload.result) {
        throw new Error(payload.error || 'Unable to load explanations for this attempt.');
      }
      return payload.result as GradedQuizResult;
    },
    [user]
  );

  const handleSignIn = async () => {
    setAuthError(null);
    setSyncNotice(null);
    try {
      await signInWithPopup(auth, googleAuthProvider);
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      if (!msg.includes('popup-closed-by-user')) {
        setAuthError('Google sign-in could not be completed. You can continue studying locally.');
      }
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

  const navItems: Array<{ id: AppTab; label: string; icon: React.ReactNode }> = [
    { id: 'calendar', label: 'Calendar', icon: <CalendarDays className="w-5 h-5" /> },
    { id: 'practice', label: 'Practice', icon: <BookOpenCheck className="w-5 h-5" /> },
    { id: 'progress', label: 'Progress', icon: <BarChart3 className="w-5 h-5" /> },
    { id: 'audit', label: 'Audit Log', icon: <FileCheck2 className="w-5 h-5" /> },
  ];

  // Hide global mobile bottom tab bar during active practice so the quiz's own thumb bar owns the bottom 58px
  const showMobileBottomNav = activeTab !== 'practice';

  return (
    <div className="min-h-screen bg-[#FAF9F6] text-[#23211E] flex flex-col">
      {/* Strict 3-Zone Top Navigation Bar (52px mobile, 64px desktop) */}
      <header className="sticky top-0 z-30 h-[52px] md:h-16 bg-[#FAF9F6]/95 backdrop-blur border-b border-[#E6E2DA]">
        <div className="max-w-6xl mx-auto h-full px-4 sm:px-6 flex items-center justify-between gap-8">
          {/* Zone 1: Single text wordmark */}
          <button
            type="button"
            onClick={() => setActiveTab('calendar')}
            className="font-display text-lg sm:text-xl font-semibold tracking-tight text-[#23211E] whitespace-nowrap shrink-0 cursor-pointer"
          >
            CAPF Science 50
          </button>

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
                className="min-h-[38px] px-4 py-1.5 rounded-xl bg-[#23211E] text-white text-xs font-medium hover:bg-[#3A3732] inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
              >
                <LogIn className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Sign in</span>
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
            blueprints={blueprints}
            loading={blueprintsLoading}
            bankSummary={bankSummary}
            progress={progress}
            onOpenDay={handleOpenDay}
            onOpenAuditLog={() => setActiveTab('audit')}
          />
        )}

        {activeTab === 'practice' && (
          <QuizSessionView
            day={activeDay}
            blueprint={activeBlueprint}
            questions={sessionQuestions}
            loading={sessionLoading}
            error={sessionError}
            draft={drafts[activeDay] ?? null}
            dayAttempts={activeDayAttempts}
            onSaveDraft={handleSaveDraft}
            onSubmitQuiz={handleSubmitQuiz}
            onReviewHistoricalAttempt={handleReviewHistoricalAttempt}
            onBackToCalendar={() => setActiveTab('calendar')}
            onOpenProgress={() => setActiveTab('progress')}
          />
        )}

        {activeTab === 'progress' && (
          <ProgressDashboard
            progress={progress}
            attempts={attempts}
            onOpenDay={handleOpenDay}
            onReviewAttempt={(att) => {
              setActiveDay(att.day);
              setActiveTab('practice');
            }}
          />
        )}

        {activeTab === 'audit' && (
          <AuditLogView bankSummary={bankSummary} onOpenDay={handleOpenDay} />
        )}
      </main>

      {/* Quiet Academic Footer (Desktop) */}
      <footer className="hidden md:block border-t border-[#E6E2DA] bg-[#FAF9F6] py-6">
        <div className="max-w-6xl mx-auto px-6 flex flex-wrap items-center justify-between gap-4 text-xs text-[#5E5952]">
          <p>
            CAPF General Science — 50-Day PYQ Challenge · Strictly General Science (Physics,
            Chemistry, Biology, Physiology, Ecology &amp; Applied Science)
          </p>
          <p className="font-mono tabular-nums">
            Paper-I Marking: +2.00 correct · −0.67 incorrect · 0 unattempted
          </p>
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
                aria-current={isActive ? 'page' : undefined}
                className={`flex flex-col items-center justify-center gap-0.5 cursor-pointer ${
                  isActive ? 'text-[#254D34] font-semibold' : 'text-[#5E5952]'
                }`}
              >
                {item.icon}
                <span className="text-[10px] leading-none">{item.label}</span>
              </button>
            );
          })}
        </nav>
      )}
    </div>
  );
}
