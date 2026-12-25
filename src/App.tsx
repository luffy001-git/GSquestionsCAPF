import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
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
  LayoutGrid,
  LogIn,
  LogOut,
} from 'lucide-react';
import { MotionConfig, motion } from 'motion/react';
import { auth, browserPopupRedirectResolver, googleAuthProvider } from './lib/firebase';
import { classifyFirebaseAuthError } from './lib/authErrors';
import {
  fetchDaySession,
  fetchExamCatalog,
  fetchGardenPreset,
  fetchSessionBlueprints,
  gradeDayQuiz,
  reviewHistoricalDayQuiz,
} from './lib/apiClient';
import {
  GARDEN_SPECIES,
  GARDEN_THEMES,
  buildDailyGardenPreset,
  type GardenPresetResponse,
  type GardenSpeciesId,
  type GardenThemeId,
} from './lib/asciiGarden';
import { GardenSoundEngine } from './lib/gardenAudio';
import { makeSessionKey } from './data/subjectCurricula';
import { PAPER_ONE_SUBJECTS } from './data/subjects';
import {
  EXAM_CATALOG,
  type CompetitionExamSlug,
  type CompetitionMockAttemptRecord,
  type ExamCatalogEntryWithPool,
} from './data/examCatalog';
import type { PlanIntensity } from './data/multiExamPlans';
import {
  applyDrillMasteryToExtras,
  clearStudyExtras,
  loadStudyExtras,
  saveStudyExtras,
  toggleBookmarkInExtras,
  toggleMasteredInExtras,
} from './lib/mistakesLogic';
import {
  EMPTY_STUDY_EXTRAS,
  buildWorkspaceScopeKey,
  classifyAuthTransition,
  clearAllSessionBrowserStorage,
  filterMigratableGuestData,
  isSessionWriteAllowed,
  shouldResetActiveWorkspace,
} from './lib/sessionIsolation';
import { computeUserProgress } from './lib/scoring';
import {
  buildStoredAttemptRecord,
  clearLocalStudyData,
  deleteSessionDraftFromFirestore,
  ensureFirestoreUserProfile,
  fetchAttemptTelemetryFromFirestore,
  loadLocalStudyData,
  persistAttemptTelemetryToFirestore,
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
import {
  attachTelemetryToGradedResult,
  type PaperTelemetryReport,
} from './lib/behavioralTelemetry';
import { CalendarView } from './components/CalendarView';
import { AsciiTreeBackground } from './components/AsciiTreeBackground';
import { GardenAmbianceControl } from './components/GardenAmbianceControl';
import { QuizSessionView } from './components/QuizSessionView';
import { ProgressDashboard } from './components/ProgressDashboard';
import { MistakesBookmarksView } from './components/MistakesBookmarksView';
import { CapfPaperTwoView } from './components/CapfPaperTwoView';
import { ExamsHubView } from './components/ExamsHubView';
import { ExamPlanManagerView } from './components/ExamPlanManagerView';
import { CompetitionMockView } from './components/CompetitionMockView';
import {
  EDITORIAL_EASE,
  ScrollProgressRibbon,
  ScrollToTopCompass,
} from './components/ScrollMotionPrimitives';

type AppTab = 'exams' | 'calendar' | 'practice' | 'progress' | 'mistakes';

const ACTIVE_EXAM_STORAGE_KEY = 'knowmetry_active_exam_v1';
const ACTIVE_CAPF_PAPER_STORAGE_KEY = 'knowmetry_active_capf_paper_v1';
const ACTIVE_SUBJECT_STORAGE_KEY = 'knowmetry_active_subject_v1';
const GARDEN_PREFS_STORAGE_KEY = 'knowmetry_garden_prefs_v1';
const PAPER_TWO_STORAGE_PREFIX = 'knowmetry_capf_p2_v1:';
const COMPETITION_MOCKS_STORAGE_PREFIX = 'knowmetry_competition_mocks_v1:';
const ENROLLED_EXAMS_STORAGE_PREFIX = 'knowmetry_enrolled_exams_v1:';
const VALID_EXAM_SLUGS = new Set<string>(EXAM_CATALOG.map((e) => e.slug));
const VALID_SUBJECT_SET = new Set<string>(PAPER_ONE_SUBJECTS.map((s) => s.slug));

function loadStoredGardenPrefs(): {
  theme?: GardenThemeId;
  species?: GardenSpeciesId;
  seed?: number;
} {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return {};
    const raw = window.localStorage.getItem(GARDEN_PREFS_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    const out: { theme?: GardenThemeId; species?: GardenSpeciesId; seed?: number } = {};
    if (typeof parsed.theme === 'string' && parsed.theme in GARDEN_THEMES) {
      out.theme = parsed.theme as GardenThemeId;
    }
    if (typeof parsed.species === 'string' && parsed.species in GARDEN_SPECIES) {
      out.species = parsed.species as GardenSpeciesId;
    }
    if (
      typeof parsed.seed === 'number' &&
      Number.isInteger(parsed.seed) &&
      parsed.seed >= 100000 &&
      parsed.seed <= 999999
    ) {
      out.seed = parsed.seed;
    }
    return out;
  } catch {
    return {};
  }
}

function saveStoredGardenPrefs(prefs: {
  theme: GardenThemeId;
  species: GardenSpeciesId;
  seed: number;
}): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    window.localStorage.setItem(GARDEN_PREFS_STORAGE_KEY, JSON.stringify(prefs));
  } catch {
    // Ignore storage access restrictions
  }
}

function clearPaperTwoStorage(ownerUid?: string | null): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    if (ownerUid) {
      window.localStorage.removeItem(`${PAPER_TWO_STORAGE_PREFIX}${ownerUid}`);
      window.localStorage.removeItem(`${COMPETITION_MOCKS_STORAGE_PREFIX}${ownerUid}`);
      window.localStorage.removeItem(`${ENROLLED_EXAMS_STORAGE_PREFIX}${ownerUid}`);
    }
    window.localStorage.removeItem(`${PAPER_TWO_STORAGE_PREFIX}guest`);
    window.localStorage.removeItem(`${COMPETITION_MOCKS_STORAGE_PREFIX}guest`);
    window.localStorage.removeItem(`${ENROLLED_EXAMS_STORAGE_PREFIX}guest`);
  } catch {
    // Ignore storage access restrictions
  }
}

function loadEnrolledExamSlugs(ownerUid: string | null): CompetitionExamSlug[] {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return [];
    const raw = window.localStorage.getItem(
      `${ENROLLED_EXAMS_STORAGE_PREFIX}${ownerUid ?? 'guest'}`
    );
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (slug): slug is CompetitionExamSlug =>
        typeof slug === 'string' && VALID_EXAM_SLUGS.has(slug)
    );
  } catch {
    return [];
  }
}

function saveEnrolledExamSlugs(
  ownerUid: string | null,
  slugs: readonly CompetitionExamSlug[]
): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    window.localStorage.setItem(
      `${ENROLLED_EXAMS_STORAGE_PREFIX}${ownerUid ?? 'guest'}`,
      JSON.stringify(Array.from(new Set(slugs)))
    );
  } catch {
    // Ignore storage access restrictions
  }
}

function loadCompetitionMockAttempts(ownerUid: string | null): CompetitionMockAttemptRecord[] {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return [];
    const raw = window.localStorage.getItem(
      `${COMPETITION_MOCKS_STORAGE_PREFIX}${ownerUid ?? 'guest'}`
    );
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is CompetitionMockAttemptRecord =>
        Boolean(item) &&
        typeof item === 'object' &&
        typeof (item as CompetitionMockAttemptRecord).id === 'string' &&
        typeof (item as CompetitionMockAttemptRecord).examSlug === 'string' &&
        typeof (item as CompetitionMockAttemptRecord).totalQuestions === 'number' &&
        typeof (item as CompetitionMockAttemptRecord).score === 'number'
    );
  } catch {
    return [];
  }
}

function saveCompetitionMockAttempts(
  ownerUid: string | null,
  records: readonly CompetitionMockAttemptRecord[]
): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    window.localStorage.setItem(
      `${COMPETITION_MOCKS_STORAGE_PREFIX}${ownerUid ?? 'guest'}`,
      JSON.stringify(records.slice(-500))
    );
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
  const [activeTab, setActiveTab] = useState<AppTab>('exams');
  const [activeExam, setActiveExam] = useState<ExamId>(() => loadStoredActiveExam());
  const [activeCapfPaper, setActiveCapfPaper] = useState<CapfPaperId>(() =>
    loadStoredCapfPaper()
  );
  const [activeSubject, setActiveSubject] = useState<PaperOneSubjectSlug>(() =>
    loadStoredActiveSubject()
  );
  const [activeDay, setActiveDay] = useState<number>(1);
  const [activePlanExamSlug, setActivePlanExamSlug] = useState<CompetitionExamSlug | null>(null);
  const [activeMockContext, setActiveMockContext] = useState<{
    slug: CompetitionExamSlug;
    planDay?: number;
    intensity?: PlanIntensity;
  } | null>(null);
  const [examCatalog, setExamCatalog] = useState<ExamCatalogEntryWithPool[]>(() =>
    EXAM_CATALOG.map((entry) => ({ ...entry, questionPoolCount: 0 }))
  );
  const [examCatalogLoading, setExamCatalogLoading] = useState<boolean>(true);
  const [totalVerifiedQuestions, setTotalVerifiedQuestions] = useState<number>(0);
  const [curatedPyqTotal, setCuratedPyqTotal] = useState<number>(0);
  const [competitionMockAttempts, setCompetitionMockAttempts] = useState<
    CompetitionMockAttemptRecord[]
  >(() => loadCompetitionMockAttempts(null));
  const [enrolledExamSlugs, setEnrolledExamSlugs] = useState<CompetitionExamSlug[]>(() =>
    loadEnrolledExamSlugs(null)
  );

  const effectiveTrack: PracticeTrackSlug =
    activeExam === 'cds' ? 'cds-english' : activeSubject;

  // Auth & session isolation state
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [authSigningIn, setAuthSigningIn] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [sessionEpoch, setSessionEpoch] = useState(0);
  const [headerScrolled, setHeaderScrolled] = useState(false);

  useEffect(() => {
    const onScroll = () => {
      const next = window.scrollY > 12;
      setHeaderScrolled((prev) => (prev === next ? prev : next));
    };
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  const authEpochRef = useRef(0);
  const activeUidRef = useRef<string | null>(null);
  const signingOutRef = useRef(false);
  const signedOutThisPageRef = useRef(false);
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
  const draftsRef = useRef(drafts);
  const attemptsRef = useRef(attempts);
  const studyExtrasRef = useRef(studyExtras);
  const attemptTelemetryRef = useRef<Map<string, PaperTelemetryReport>>(new Map());
  draftsRef.current = drafts;
  attemptsRef.current = attempts;
  studyExtrasRef.current = studyExtras;

  const [mistakesDrillActive, setMistakesDrillActive] = useState(false);
  const [pendingMistakesChapter, setPendingMistakesChapter] = useState<string | null>(null);
  const [pendingReviewAttempt, setPendingReviewAttempt] = useState<StoredQuizAttempt | null>(null);
  const [syncNotice, setSyncNotice] = useState<string | null>(null);
  const [gardenPreset, setGardenPreset] = useState<GardenPresetResponse>(() =>
    buildDailyGardenPreset(loadStoredGardenPrefs())
  );
  const [gardenGustTrigger, setGardenGustTrigger] = useState(0);
  const [gardenSoundEnabled, setGardenSoundEnabled] = useState(false);
  const gardenSoundRef = useRef<GardenSoundEngine | null>(null);
  const gardenPresetReqIdRef = useRef(0);
  if (typeof window !== 'undefined' && !gardenSoundRef.current) {
    gardenSoundRef.current = new GardenSoundEngine();
  }

  const resetWorkspaceState = useCallback(
    (nextUid: string | null, clearActiveView: boolean): number => {
      authEpochRef.current += 1;
      const nextEpoch = authEpochRef.current;
      setSessionEpoch(nextEpoch);

      if (clearActiveView) {
        setActiveTab('exams');
        setActivePlanExamSlug(null);
        setActiveMockContext(null);
        setActiveDay(1);
        setPendingReviewAttempt(null);
        setPendingMistakesChapter(null);
        setMistakesDrillActive(false);
        setSessionQuestions([]);
        setSessionError(null);
        setSessionLoading(false);
      }

      draftsRef.current = {};
      attemptsRef.current = [];
      attemptTelemetryRef.current.clear();
      setDrafts({});
      setAttempts([]);

      if (nextUid) {
        const nextExtras = loadStudyExtras(nextUid);
        studyExtrasRef.current = nextExtras;
        setStudyExtras(nextExtras);
        setCompetitionMockAttempts(loadCompetitionMockAttempts(nextUid));
        setEnrolledExamSlugs(loadEnrolledExamSlugs(nextUid));
      } else {
        studyExtrasRef.current = EMPTY_STUDY_EXTRAS;
        setStudyExtras(EMPTY_STUDY_EXTRAS);
        setCompetitionMockAttempts([]);
        setEnrolledExamSlugs([]);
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

  const handleOpenDedicatedExam = useCallback(
    (examId: ExamId, paper?: CapfPaperId) => {
      setActiveMockContext(null);
      setActivePlanExamSlug(null);
      setActiveExam(examId);
      saveStoredActiveExam(examId);
      if (examId === 'capf') {
        const nextPaper = paper ?? 'paper-1';
        setActiveCapfPaper(nextPaper);
        saveStoredCapfPaper(nextPaper);
      }
      setPendingReviewAttempt(null);
      setPendingMistakesChapter(null);
      setMistakesDrillActive(false);
      setActiveTab('calendar');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    },
    []
  );

  const handleOpenExamPlan = useCallback((slug: CompetitionExamSlug) => {
    setPendingReviewAttempt(null);
    setMistakesDrillActive(false);
    setActiveMockContext(null);
    setActivePlanExamSlug(slug);
    setActiveTab('exams');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const handleStartCompetitionMock = useCallback((slug: CompetitionExamSlug) => {
    setPendingReviewAttempt(null);
    setMistakesDrillActive(false);
    setActiveMockContext({ slug });
    setActiveTab('exams');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const handleStartExamDay = useCallback(
    (slug: CompetitionExamSlug, day: number, intensity: PlanIntensity) => {
      setPendingReviewAttempt(null);
      setMistakesDrillActive(false);
      setActivePlanExamSlug(slug);
      setActiveMockContext({ slug, planDay: day, intensity });
      setActiveTab('exams');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    },
    []
  );

  const handleToggleEnrollExam = useCallback((slug: CompetitionExamSlug) => {
    const ownerUid = activeUidRef.current;
    setEnrolledExamSlugs((prev) => {
      const next = prev.includes(slug) ? prev.filter((s) => s !== slug) : [...prev, slug];
      saveEnrolledExamSlugs(ownerUid, next);
      return next;
    });
  }, []);

  const handleResetExamPlanProgress = useCallback((slug: CompetitionExamSlug) => {
    const ownerUid = activeUidRef.current;
    setCompetitionMockAttempts((prev) => {
      const next = prev.filter((rec) => !(rec.examSlug === slug && rec.planDay));
      saveCompetitionMockAttempts(ownerUid, next);
      return next;
    });
  }, []);

  const handleCompleteCompetitionMock = useCallback(
    (record: CompetitionMockAttemptRecord) => {
      const ownerUid = activeUidRef.current;
      setCompetitionMockAttempts((prev) => {
        const next = [...prev, record];
        saveCompetitionMockAttempts(ownerUid, next);
        return next;
      });
    },
    []
  );

  // 0. Load multi-exam catalog & verified pool counts
  useEffect(() => {
    const controller = new AbortController();
    setExamCatalogLoading(true);
    fetchExamCatalog(controller.signal)
      .then((data) => {
        if (controller.signal.aborted) return;
        if (Array.isArray(data.exams) && data.exams.length > 0) {
          setExamCatalog(data.exams);
        }
        if (typeof data.totalVerifiedQuestions === 'number') {
          setTotalVerifiedQuestions(data.totalVerifiedQuestions);
        }
        if (typeof data.curatedPyqTotal === 'number') {
          setCuratedPyqTotal(data.curatedPyqTotal);
        }
      })
      .catch(() => {
        // Keep static catalog visible if offline
      })
      .finally(() => {
        if (!controller.signal.aborted) setExamCatalogLoading(false);
      });
    return () => controller.abort();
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

  // 1b. Fetch deterministic daily ambient garden preset from clean backend endpoint
  useEffect(() => {
    const controller = new AbortController();
    const stored = loadStoredGardenPrefs();
    fetchGardenPreset(controller.signal, stored)
      .then((preset) => {
        if (!controller.signal.aborted) {
          setGardenPreset(preset);
        }
      })
      .catch(() => {
        // Silent fallback keeps local deterministic preset active
      });
    return () => controller.abort();
  }, []);

  useEffect(() => {
    const engine = gardenSoundRef.current;
    const unsub = engine ? engine.subscribe((enabled) => setGardenSoundEnabled(enabled)) : undefined;
    return () => {
      unsub?.();
      engine?.dispose();
    };
  }, []);

  const applyGardenPreset = useCallback(
    (patch: { theme?: GardenThemeId; species?: GardenSpeciesId; seed?: number }) => {
      const reqId = ++gardenPresetReqIdRef.current;
      const nextQuery = {
        theme: patch.theme ?? gardenPreset.theme,
        species: patch.species ?? gardenPreset.species,
        seed: patch.seed ?? gardenPreset.seed,
      };
      saveStoredGardenPrefs(nextQuery);
      setGardenPreset(buildDailyGardenPreset(nextQuery));
      const t = GARDEN_THEMES[nextQuery.theme] ?? GARDEN_THEMES.sakura;
      gardenSoundRef.current?.setThemeAudio(t.scale, t.padRoot);
      fetchGardenPreset(undefined, nextQuery)
        .then((remote) => {
          if (reqId === gardenPresetReqIdRef.current) {
            setGardenPreset(remote);
          }
        })
        .catch(() => {
          // Local deterministic preset already applied
        });
    },
    [gardenPreset.seed, gardenPreset.species, gardenPreset.theme]
  );

  const handleSelectGardenTheme = useCallback(
    (nextTheme: GardenThemeId) => applyGardenPreset({ theme: nextTheme }),
    [applyGardenPreset]
  );

  const handleSelectGardenSpecies = useCallback(
    (nextSpecies: GardenSpeciesId) => applyGardenPreset({ species: nextSpecies }),
    [applyGardenPreset]
  );

  const handlePlantNewGardenSeed = useCallback(
    () => applyGardenPreset({ seed: Math.floor(100000 + Math.random() * 899999) }),
    [applyGardenPreset]
  );

  const handleGardenWindGust = useCallback(() => {
    setGardenGustTrigger((n) => n + 1);
  }, []);

  const handleToggleGardenSound = useCallback(() => {
    const t = GARDEN_THEMES[gardenPreset.theme] ?? GARDEN_THEMES.sakura;
    gardenSoundRef.current?.toggle(t.scale, t.padRoot);
  }, [gardenPreset.theme]);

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

      if (shouldResetActiveWorkspace(prevUid, nextUid)) {
        clearAllSessionBrowserStorage(prevUid, {
          clearLocalStudyData,
          clearStudyExtras,
          clearPaperTwoStorage,
        });
      }

      activeUidRef.current = nextUid;
      setUser(nextUser);
      setAuthReady(true);

      let expectedEpoch = authEpochRef.current;
      if (shouldResetActiveWorkspace(prevUid, nextUid)) {
        if (nextUid === null) {
          signedOutThisPageRef.current = true;
        }
        expectedEpoch = resetWorkspaceState(nextUid, true);
      } else if (transition === 'sign-in' && nextUid) {
        signedOutThisPageRef.current = false;
        authEpochRef.current += 1;
        expectedEpoch = authEpochRef.current;
        setSessionEpoch(expectedEpoch);
        const nextExtras = loadStudyExtras(nextUid);
        studyExtrasRef.current = nextExtras;
        setStudyExtras(nextExtras);
        setCompetitionMockAttempts(loadCompetitionMockAttempts(nextUid));
        setEnrolledExamSlugs(loadEnrolledExamSlugs(nextUid));
      }

      if (nextUser) {
        signedOutThisPageRef.current = false;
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

        // Migrate only genuine guest local attempts/drafts into Firestore on first sign-in without blocking live sync
        const localData = filterMigratableGuestData(loadLocalStudyData(), nextUser.uid);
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
            draftsRef.current = nextDrafts;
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
            const hydrated = nextAttempts.map((att) => {
              const t = attemptTelemetryRef.current.get(att.id);
              return t ? { ...att, telemetry: t } : att;
            });
            attemptsRef.current = hydrated;
            setAttempts(hydrated);
          },
          onError: (err) => {
            if (!isMounted || activeUidRef.current !== boundUid) return;
            console.error('Cloud sync listener error:', err.message);
            setAuthError('Cloud sync paused due to a connection or permission error.');
          },
        });
      } else if (transition === 'sign-out' || signedOutThisPageRef.current) {
        draftsRef.current = {};
        attemptsRef.current = [];
        studyExtrasRef.current = EMPTY_STUDY_EXTRAS;
        setDrafts({});
        setAttempts([]);
        setStudyExtras(EMPTY_STUDY_EXTRAS);
        setCompetitionMockAttempts([]);
        setEnrolledExamSlugs([]);
      } else {
        const local = loadLocalStudyData();
        const guestExtras = loadStudyExtras(null);
        draftsRef.current = local.drafts;
        attemptsRef.current = local.attempts;
        studyExtrasRef.current = guestExtras;
        setDrafts(local.drafts);
        setAttempts(local.attempts);
        setStudyExtras(guestExtras);
        setCompetitionMockAttempts(loadCompetitionMockAttempts(null));
        setEnrolledExamSlugs(loadEnrolledExamSlugs(null));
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
        if (controller.signal.aborted) return;
        if (data.pendingAudit || !Array.isArray(data.questions) || data.questions.length === 0) {
          setSessionQuestions([]);
          setSessionError(`Day ${activeDay} questions could not be loaded right now.`);
        } else {
          setSessionQuestions(data.questions);
        }
      })
      .catch((err) => {
        if (controller.signal.aborted || err.name === 'AbortError') return;
        setSessionError(err instanceof Error ? err.message : 'Unable to load session.');
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setSessionLoading(false);
        }
      });

    return () => controller.abort();
  }, [activeTab, effectiveTrack, activeDay, isCapfPaperTwoActive, sessionEpoch]);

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
      currentIndex: number,
      callerScopeKey?: string
    ) => {
      if (day < 1 || day > 50) return;
      const expectedUid = user?.uid ?? null;
      const expectedEpoch = sessionEpoch;
      const currentScopeKey = buildWorkspaceScopeKey(activeUidRef.current, authEpochRef.current);
      if (
        !isSessionWriteAllowed({
          signingOut: signingOutRef.current,
          expectedEpoch,
          currentEpoch: authEpochRef.current,
          expectedUid,
          currentUid: activeUidRef.current,
          expectedScopeKey: callerScopeKey,
          currentScopeKey,
        })
      ) {
        return;
      }

      const nowIso = new Date().toISOString();
      const key = makeSessionKey(track, day);
      const existing = draftsRef.current[key];
      const nextDraft: DailySessionDraft = {
        day,
        subject: track,
        answers,
        currentIndex,
        startedAt: existing?.startedAt ?? nowIso,
        updatedAt: nowIso,
      };
      const updatedDrafts = { ...draftsRef.current, [key]: nextDraft };
      draftsRef.current = updatedDrafts;
      setDrafts(updatedDrafts);

      if (user && expectedUid) {
        void persistSessionDraftToFirestore(expectedUid, nextDraft).catch((e) =>
          console.error('Draft sync failed:', e instanceof Error ? e.message : 'Sync error')
        );
      } else {
        saveLocalStudyData({ drafts: updatedDrafts, attempts: attemptsRef.current });
      }
    },
    [user, sessionEpoch]
  );

  const handleSubmitQuiz = useCallback(
    async (
      track: PracticeTrackSlug,
      day: number,
      answers: Record<string, OptionKey | null>,
      callerScopeKey?: string,
      telemetry?: PaperTelemetryReport
    ): Promise<{ graded: GradedQuizResult; attempt: StoredQuizAttempt }> => {
      const expectedUid = user?.uid ?? null;
      const expectedEpoch = sessionEpoch;
      const assertSessionActive = () =>
        isSessionWriteAllowed({
          signingOut: signingOutRef.current,
          expectedEpoch,
          currentEpoch: authEpochRef.current,
          expectedUid,
          currentUid: activeUidRef.current,
          expectedScopeKey: callerScopeKey,
          currentScopeKey: buildWorkspaceScopeKey(activeUidRef.current, authEpochRef.current),
        });

      if (!assertSessionActive()) {
        throw new Error('Session changed while submitting. Please start a fresh session.');
      }

      const idToken = user ? await user.getIdToken() : undefined;
      if (!assertSessionActive()) {
        throw new Error('Session changed while submitting. Please start a fresh session.');
      }
      const ownerUid = expectedUid ?? 'local-learner';

      const graded = await gradeDayQuiz(day, answers, idToken, track, telemetry);
      if (!assertSessionActive()) {
        throw new Error('Session changed while grading.');
      }

      const currentAttempts = attemptsRef.current;
      const priorForSubjectDay = currentAttempts.filter(
        (a) => a.day === day && (a.practiceSubject ?? 'general-science') === track
      ).length;
      const attemptNumber = priorForSubjectDay + 1;
      const storedAttempt = buildStoredAttemptRecord(ownerUid, graded, answers, attemptNumber);
      const key = makeSessionKey(track, day);

      if (user && expectedUid) {
        if (graded.telemetry) {
          attemptTelemetryRef.current.set(storedAttempt.id, graded.telemetry);
        }
        await persistQuizAttemptToFirestore(expectedUid, storedAttempt);
        if (graded.telemetry && assertSessionActive()) {
          void persistAttemptTelemetryToFirestore(
            expectedUid,
            storedAttempt.id,
            graded.telemetry
          ).catch((err) => {
            console.warn(
              'Telemetry sync skipped:',
              err instanceof Error ? err.message : 'Unknown error'
            );
          });
        }
        if (assertSessionActive()) {
          void deleteSessionDraftFromFirestore(expectedUid, day, track).catch(() => {});
        }
      } else {
        const nextAttempts = [...currentAttempts, storedAttempt];
        const nextDrafts = { ...draftsRef.current };
        delete nextDrafts[key];
        attemptsRef.current = nextAttempts;
        draftsRef.current = nextDrafts;
        setAttempts(nextAttempts);
        setDrafts(nextDrafts);
        saveLocalStudyData({ drafts: nextDrafts, attempts: nextAttempts });
      }

      return { graded, attempt: storedAttempt };
    },
    [user, sessionEpoch]
  );

  const handleAttachAttemptTelemetry = useCallback(
    (attemptId: string, telemetry: PaperTelemetryReport, callerScopeKey?: string) => {
      const expectedUid = user?.uid ?? null;
      const expectedEpoch = sessionEpoch;
      if (
        !isSessionWriteAllowed({
          signingOut: signingOutRef.current,
          expectedEpoch,
          currentEpoch: authEpochRef.current,
          expectedUid,
          currentUid: activeUidRef.current,
          expectedScopeKey: callerScopeKey,
          currentScopeKey: buildWorkspaceScopeKey(activeUidRef.current, authEpochRef.current),
        })
      ) {
        return;
      }

      attemptTelemetryRef.current.set(attemptId, telemetry);
      const nextAttempts = attemptsRef.current.map((att) =>
        att.id === attemptId ? { ...att, telemetry } : att
      );
      attemptsRef.current = nextAttempts;
      setAttempts(nextAttempts);

      if (!user) {
        saveLocalStudyData({ drafts: draftsRef.current, attempts: nextAttempts });
      }
    },
    [user, sessionEpoch]
  );

  const handleReviewHistoricalAttempt = useCallback(
    async (attempt: StoredQuizAttempt, callerScopeKey?: string): Promise<GradedQuizResult> => {
      const expectedUid = user?.uid ?? null;
      const expectedEpoch = sessionEpoch;
      const assertSessionActive = () =>
        isSessionWriteAllowed({
          signingOut: signingOutRef.current,
          expectedEpoch,
          currentEpoch: authEpochRef.current,
          expectedUid,
          currentUid: activeUidRef.current,
          expectedScopeKey: callerScopeKey,
          currentScopeKey: buildWorkspaceScopeKey(activeUidRef.current, authEpochRef.current),
        });

      if (!assertSessionActive()) {
        throw new Error('Session changed while loading review.');
      }
      const idToken = user ? await user.getIdToken() : undefined;
      if (!assertSessionActive()) {
        throw new Error('Session changed while loading review.');
      }
      const result = await reviewHistoricalDayQuiz(attempt.day, attempt.answers, idToken, {
        practiceSubject: attempt.practiceSubject ?? 'general-science',
        questionIds: attempt.day === 0 ? Object.keys(attempt.answers) : undefined,
      });
      if (!assertSessionActive()) {
        throw new Error('Session changed while loading review.');
      }

      let telemetry =
        attempt.telemetry ?? attemptTelemetryRef.current.get(attempt.id);
      if (!telemetry && user && expectedUid && attempt.day >= 1) {
        telemetry = await fetchAttemptTelemetryFromFirestore(expectedUid, attempt.id);
        if (telemetry && assertSessionActive()) {
          attemptTelemetryRef.current.set(attempt.id, telemetry);
        }
      }

      return telemetry ? attachTelemetryToGradedResult(result, telemetry) : result;
    },
    [user, sessionEpoch]
  );

  const handleToggleBookmark = useCallback(
    (questionId: string, callerScopeKey?: string) => {
      const expectedUid = user?.uid ?? null;
      const expectedEpoch = sessionEpoch;
      if (
        !isSessionWriteAllowed({
          signingOut: signingOutRef.current,
          expectedEpoch,
          currentEpoch: authEpochRef.current,
          expectedUid,
          currentUid: activeUidRef.current,
          expectedScopeKey: callerScopeKey,
          currentScopeKey: buildWorkspaceScopeKey(activeUidRef.current, authEpochRef.current),
        })
      ) {
        return;
      }
      const next = toggleBookmarkInExtras(studyExtrasRef.current, questionId);
      studyExtrasRef.current = next;
      setStudyExtras(next);
      saveStudyExtras(next, expectedUid);
    },
    [user, sessionEpoch]
  );

  const handleToggleMastered = useCallback(
    (questionId: string, callerScopeKey?: string) => {
      const expectedUid = user?.uid ?? null;
      const expectedEpoch = sessionEpoch;
      if (
        !isSessionWriteAllowed({
          signingOut: signingOutRef.current,
          expectedEpoch,
          currentEpoch: authEpochRef.current,
          expectedUid,
          currentUid: activeUidRef.current,
          expectedScopeKey: callerScopeKey,
          currentScopeKey: buildWorkspaceScopeKey(activeUidRef.current, authEpochRef.current),
        })
      ) {
        return;
      }
      const next = toggleMasteredInExtras(studyExtrasRef.current, questionId);
      studyExtrasRef.current = next;
      setStudyExtras(next);
      saveStudyExtras(next, expectedUid);
    },
    [user, sessionEpoch]
  );

  const handleApplyDrillMastery = useCallback(
    (newlyMasteredIds: string[], stillIncorrectIds: string[], callerScopeKey?: string) => {
      const expectedUid = user?.uid ?? null;
      const expectedEpoch = sessionEpoch;
      if (
        !isSessionWriteAllowed({
          signingOut: signingOutRef.current,
          expectedEpoch,
          currentEpoch: authEpochRef.current,
          expectedUid,
          currentUid: activeUidRef.current,
          expectedScopeKey: callerScopeKey,
          currentScopeKey: buildWorkspaceScopeKey(activeUidRef.current, authEpochRef.current),
        })
      ) {
        return;
      }
      const next = applyDrillMasteryToExtras(
        studyExtrasRef.current,
        newlyMasteredIds,
        stillIncorrectIds
      );
      studyExtrasRef.current = next;
      setStudyExtras(next);
      saveStudyExtras(next, expectedUid);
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
    signedOutThisPageRef.current = true;
    setAuthError(null);
    setSyncNotice(null);

    const departingUid = activeUidRef.current ?? user?.uid ?? null;
    // Sever live Firestore listeners and wipe all departing-user and guest browser storage synchronously before signOut resolves
    if (unsubFirestoreRef.current) {
      unsubFirestoreRef.current();
      unsubFirestoreRef.current = null;
    }
    clearAllSessionBrowserStorage(departingUid, {
      clearLocalStudyData,
      clearStudyExtras,
      clearPaperTwoStorage,
    });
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
      id: 'exams',
      label: 'Exams',
      mobileLabel: 'Exams',
      icon: <LayoutGrid className="w-[18px] h-[18px]" strokeWidth={1.85} />,
    },
    {
      id: 'calendar',
      label: 'Calendar',
      mobileLabel: 'Calendar',
      icon: <CalendarDays className="w-[18px] h-[18px]" strokeWidth={1.85} />,
    },
    {
      id: 'practice',
      label: 'Practice',
      mobileLabel: 'Practice',
      icon: <BookOpenCheck className="w-[18px] h-[18px]" strokeWidth={1.85} />,
    },
    {
      id: 'progress',
      label: 'Progress',
      mobileLabel: 'Progress',
      icon: <BarChart3 className="w-[18px] h-[18px]" strokeWidth={1.85} />,
    },
    {
      id: 'mistakes',
      label: 'Mistakes & Bookmarks',
      mobileLabel: 'Mistakes',
      icon: <BookmarkCheck className="w-[18px] h-[18px]" strokeWidth={1.85} />,
    },
  ];

  const capfAttemptCount = useMemo(
    () => attempts.filter((a) => (a.examId ?? 'capf') === 'capf').length,
    [attempts]
  );
  const cdsAttemptCount = useMemo(
    () => attempts.filter((a) => a.examId === 'cds').length,
    [attempts]
  );

  // Hide global mobile bottom tab bar during active objective practice, competition mocks, or mistakes drill
  const isInActiveObjectiveQuiz = activeTab === 'practice' && !isCapfPaperTwoActive;
  const isInActiveCompetitionMock = activeTab === 'exams' && activeMockContext !== null;
  const showMobileBottomNav =
    !isInActiveObjectiveQuiz && !isInActiveCompetitionMock && !mistakesDrillActive;
  const showWorkspaceSwitcher =
    activeTab !== 'exams' &&
    !isInActiveObjectiveQuiz &&
    !isInActiveCompetitionMock &&
    !mistakesDrillActive;
  const workspaceScopeKey = buildWorkspaceScopeKey(user?.uid ?? null, sessionEpoch);
  const activeGardenTheme = GARDEN_THEMES[gardenPreset.theme] ?? GARDEN_THEMES.sakura;
  const gardenIsLight = activeGardenTheme.isLight;

  useEffect(() => {
    const mode = gardenIsLight ? 'light' : 'dark';
    document.documentElement.dataset.gardenMode = mode;
    document.documentElement.style.setProperty('--garden-bg', activeGardenTheme.bg);
    document.documentElement.style.backgroundColor = activeGardenTheme.bg;
    document.body.style.backgroundColor = activeGardenTheme.bg;
    const themeMeta = document.querySelector('meta[name="theme-color"]');
    if (themeMeta) {
      themeMeta.setAttribute('content', activeGardenTheme.bg);
    }
  }, [gardenIsLight, activeGardenTheme.bg]);

  return (
    <MotionConfig reducedMotion="user">
      <div className="relative min-h-screen bg-transparent text-[#23211E] flex flex-col">
        <AsciiTreeBackground
          preset={gardenPreset}
          subdued={isInActiveObjectiveQuiz || isInActiveCompetitionMock || mistakesDrillActive}
          gustTrigger={gardenGustTrigger}
          soundEngine={gardenSoundRef.current}
        />
        {/* Strict 3-Zone Top Navigation Bar (52px mobile, 64px desktop) */}
        <header
          data-scrolled={headerScrolled ? 'true' : 'false'}
          className="sticky top-0 z-30 h-[52px] md:h-16 apple-glass-header transition-[background,border-color,box-shadow] duration-300"
        >
          <ScrollProgressRibbon gardenIsLight={gardenIsLight} />
          <div className="relative z-10 max-w-6xl mx-auto h-full px-3.5 sm:px-5 lg:px-6 flex items-center justify-between gap-2.5 sm:gap-4 lg:gap-8">
          {/* Zone 1: Brand logo + wordmark linked to home */}
          <a
            href={import.meta.env.BASE_URL}
            onClick={(e) => {
              e.preventDefault();
              setActiveMockContext(null);
              setActivePlanExamSlug(null);
              setActiveTab('exams');
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            aria-label="KNOWMETRY Home"
            className={`group inline-flex items-center gap-2 lg:gap-3 shrink-0 whitespace-nowrap rounded-lg origin-left transition-transform duration-300 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#254D34] ${
              headerScrolled ? 'scale-[0.94]' : 'scale-100'
            }`}
          >
            <img
              src={`${import.meta.env.BASE_URL}logo.png`}
              alt="KNOWMETRY logo"
              width={39}
              height={40}
              className={`h-8 lg:h-10 w-auto object-contain transition-all duration-200 group-hover:scale-105 group-hover:opacity-90 ${
                gardenIsLight
                  ? 'mix-blend-multiply'
                  : 'bg-[#FAF9F6] p-1 rounded-lg'
              }`}
            />
            <span
              className={`font-sans text-[22px] sm:text-[24px] lg:text-[32px] font-extrabold tracking-wide leading-none ${
                gardenIsLight ? 'text-[#23211E]' : 'text-[#FAF3F4]'
              }`}
            >
              ӄռօաʍɛȶʀʏ
            </span>
          </a>

          {/* Zone 2: 4 clean single-line text nav links (Tablet + Desktop) */}
          <nav
            className="hidden md:flex items-center gap-4 lg:gap-7 text-[13px] lg:text-sm font-medium min-w-0"
            aria-label="Primary navigation"
          >
            {navItems.map((item) => {
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    if (item.id === 'exams') {
                      setActiveMockContext(null);
                      setActivePlanExamSlug(null);
                    }
                    setActiveTab(item.id);
                  }}
                  aria-current={isActive ? 'page' : undefined}
                  aria-label={item.label}
                  className={`min-h-[38px] px-1 py-1.5 whitespace-nowrap shrink-0 cursor-pointer border-b-2 transition-colors ${
                    gardenIsLight
                      ? isActive
                        ? 'text-[#23211E] border-[#254D34]'
                        : 'text-[#5E5952] border-transparent hover:text-[#23211E]'
                      : isActive
                        ? 'text-[#FAF3F4] border-[#A8DFBA]'
                        : 'text-[#D6C9CD] border-transparent hover:text-[#FAF3F4]'
                  }`}
                >
                  <span className="lg:hidden">{item.mobileLabel}</span>
                  <span className="hidden lg:inline">{item.label}</span>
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
                className="min-h-[38px] px-3 lg:px-3.5 py-1.5 rounded-xl bg-white border border-[#E6E2DA] text-xs font-medium text-[#23211E] hover:bg-[#F3F1EC] inline-flex items-center gap-1.5 lg:gap-2 cursor-pointer whitespace-nowrap shrink-0"
              >
                <span className="max-w-[110px] truncate hidden lg:inline">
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
                className={`min-h-[38px] px-3.5 lg:px-4 py-1.5 rounded-xl text-xs font-medium disabled:opacity-60 disabled:cursor-wait inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 ${
                  gardenIsLight
                    ? 'bg-[#23211E] text-white hover:bg-[#3A3732]'
                    : 'bg-[#FAF3F4] text-[#23211E] hover:bg-white'
                }`}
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
        className={`relative z-10 flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 pt-4 sm:pt-5 ${
          showMobileBottomNav ? 'pb-[84px] md:pb-8' : 'pb-6'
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
          <div
            className={`mb-4 sm:mb-5 flex flex-col sm:flex-row sm:flex-wrap sm:items-center sm:justify-between gap-2 pb-3 sm:pb-3.5 border-b ${
              gardenIsLight ? 'border-[#E6E2DA]' : 'border-white/15'
            }`}
          >
            {/* Primary Exam Selector + Mobile Garden Controls on Row 1; Paper Switcher cleanly adjacent on sm+ */}
            <div className="flex flex-wrap items-center justify-between sm:justify-start gap-2 w-full sm:w-auto">
              <div
                className="inline-flex items-center gap-1 p-1 rounded-xl bg-[#F3F1EC]/95 border border-[#E6E2DA] shrink-0"
                role="tablist"
                aria-label="Select Exam Workspace"
              >
                <button
                  type="button"
                  onClick={() => {
                    setActiveMockContext(null);
                    setActivePlanExamSlug(null);
                    setActiveTab('exams');
                    window.scrollTo({ top: 0, behavior: 'smooth' });
                  }}
                  className="min-h-[36px] px-2.5 sm:px-3 py-1.5 rounded-lg text-xs font-medium text-[#5E5952] hover:text-[#23211E] hover:bg-white/70 whitespace-nowrap cursor-pointer transition-colors touch-manipulation inline-flex items-center gap-1.5"
                >
                  <LayoutGrid className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>All Exams</span>
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={activeExam === 'capf'}
                  onClick={() => handleSelectExam('capf')}
                  className={`min-h-[36px] px-2.5 sm:px-3.5 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap cursor-pointer transition-colors touch-manipulation ${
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
                  className={`min-h-[36px] px-2.5 sm:px-3.5 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap cursor-pointer transition-colors touch-manipulation ${
                    activeExam === 'cds'
                      ? 'bg-[#264962] text-white shadow-xs'
                      : 'text-[#5E5952] hover:text-[#23211E]'
                  }`}
                >
                  CDS · English
                </button>
              </div>

              <div className="sm:hidden shrink-0">
                <GardenAmbianceControl
                  theme={gardenPreset.theme}
                  species={gardenPreset.species}
                  soundEnabled={gardenSoundEnabled}
                  onSelectTheme={handleSelectGardenTheme}
                  onSelectSpecies={handleSelectGardenSpecies}
                  onPlantNewSeed={handlePlantNewGardenSeed}
                  onWindGust={handleGardenWindGust}
                  onToggleSound={handleToggleGardenSound}
                />
              </div>

              {/* Secondary CAPF Paper Switcher (Paper I Objective vs Paper II Descriptive) */}
              {activeExam === 'capf' && (activeTab === 'calendar' || activeTab === 'practice') ? (
                <div
                  className="inline-flex items-center gap-1 p-1 rounded-xl bg-white/95 border border-[#E6E2DA] shrink-0"
                  role="tablist"
                  aria-label="Select CAPF Paper"
                >
                  <button
                    type="button"
                    role="tab"
                    aria-selected={activeCapfPaper === 'paper-1'}
                    onClick={() => handleSelectCapfPaper('paper-1')}
                    className={`min-h-[34px] px-2.5 sm:px-3 py-1 rounded-lg text-xs font-medium whitespace-nowrap cursor-pointer transition-colors touch-manipulation ${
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
                    className={`min-h-[34px] px-2.5 sm:px-3 py-1 rounded-lg text-xs font-medium whitespace-nowrap cursor-pointer transition-colors touch-manipulation ${
                      activeCapfPaper === 'paper-2'
                        ? 'bg-[#EBF2EC] text-[#254D34] font-semibold'
                        : 'text-[#5E5952] hover:text-[#23211E]'
                    }`}
                  >
                    Paper II · Descriptive
                  </button>
                </div>
              ) : null}
            </div>

            <div className="hidden sm:block shrink-0">
              <GardenAmbianceControl
                theme={gardenPreset.theme}
                species={gardenPreset.species}
                soundEnabled={gardenSoundEnabled}
                onSelectTheme={handleSelectGardenTheme}
                onSelectSpecies={handleSelectGardenSpecies}
                onPlantNewSeed={handlePlantNewGardenSeed}
                onWindGust={handleGardenWindGust}
                onToggleSound={handleToggleGardenSound}
              />
            </div>
          </div>
        )}

        {/* CAPF Paper II Descriptive Studio (when CAPF + Paper II selected on Calendar or Practice) */}
        {(activeTab === 'calendar' || activeTab === 'practice') && isCapfPaperTwoActive ? (
          <motion.div
            key={`view-p2-${workspaceScopeKey}`}
            initial={{ opacity: 0.88 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 0.24, ease: EDITORIAL_EASE }}
          >
            <CapfPaperTwoView
              key={`p2-${workspaceScopeKey}`}
              ownerUid={user?.uid ?? 'guest'}
              sessionScopeKey={workspaceScopeKey}
              gardenIsLight={gardenIsLight}
            />
          </motion.div>
        ) : (
          <motion.div
            key={`view-${activeTab}-${activeExam}-${workspaceScopeKey}`}
            initial={{ opacity: 0.88 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 0.24, ease: EDITORIAL_EASE }}
          >
            {activeTab === 'exams' && !activeMockContext && !activePlanExamSlug && (
              <ExamsHubView
                exams={examCatalog}
                totalVerifiedQuestions={totalVerifiedQuestions}
                curatedPyqTotal={curatedPyqTotal}
                loading={examCatalogLoading}
                mockAttempts={competitionMockAttempts}
                capfAttemptCount={capfAttemptCount}
                cdsAttemptCount={cdsAttemptCount}
                enrolledExamSlugs={enrolledExamSlugs}
                onToggleEnroll={handleToggleEnrollExam}
                onOpenPlan={handleOpenExamPlan}
                onStartMock={handleStartCompetitionMock}
                onOpenDedicatedExam={handleOpenDedicatedExam}
                gardenIsLight={gardenIsLight}
              />
            )}

            {activeTab === 'exams' && !activeMockContext && activePlanExamSlug && (
              <ExamPlanManagerView
                exams={examCatalog}
                activeExamSlug={activePlanExamSlug}
                onSelectExamSlug={(slug) => setActivePlanExamSlug(slug)}
                enrolledExamSlugs={enrolledExamSlugs}
                onToggleEnroll={handleToggleEnrollExam}
                mockAttempts={competitionMockAttempts}
                onStartDay={handleStartExamDay}
                onStartQuickMock={handleStartCompetitionMock}
                onResetExamProgress={handleResetExamPlanProgress}
                onOpenDedicatedCalendar={handleOpenDedicatedExam}
                onBackToExams={() => {
                  setActivePlanExamSlug(null);
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }}
                gardenIsLight={gardenIsLight}
              />
            )}

            {activeTab === 'exams' && activeMockContext && (
              <CompetitionMockView
                key={`mock-${activeMockContext.slug}-${activeMockContext.planDay ?? 'rand'}-${activeMockContext.intensity ?? 'tough'}-${workspaceScopeKey}`}
                examSlug={activeMockContext.slug}
                planDay={activeMockContext.planDay}
                intensity={activeMockContext.intensity}
                getAuthToken={getOptionalAuthToken}
                bookmarkedIds={studyExtras.bookmarkedIds}
                onToggleBookmark={handleToggleBookmark}
                onCompleteMock={handleCompleteCompetitionMock}
                onBackToExams={() => {
                  setActiveMockContext(null);
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }}
                onOpenProgress={() => {
                  setActiveMockContext(null);
                  setActivePlanExamSlug(null);
                  setActiveTab('progress');
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }}
                gardenIsLight={gardenIsLight}
              />
            )}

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
                gardenIsLight={gardenIsLight}
              />
            )}

            {activeTab !== 'calendar' && activeTab !== 'exams' && (
              <div
                className={
                  gardenIsLight || activeTab === 'practice'
                    ? ''
                    : 'rounded-2xl bg-[#FAF9F6] border border-[#E6E2DA] shadow-lg p-4 sm:p-6'
                }
              >
                {activeTab === 'practice' && (
                  <QuizSessionView
                    key={`${effectiveTrack}-${workspaceScopeKey}`}
                    sessionScopeKey={workspaceScopeKey}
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
                    onAttachAttemptTelemetry={handleAttachAttemptTelemetry}
                    gardenIsLight={gardenIsLight}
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
                    sessionScopeKey={workspaceScopeKey}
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
              </div>
            )}
          </motion.div>
        )}
      </main>

      {/* Quiet Academic Footer (Desktop) */}
      <footer
        className={`relative z-10 hidden md:block border-t py-6 transition-colors duration-500 ${
          gardenIsLight
            ? 'border-[#E6E2DA] bg-[#FAF9F6]/90 text-[#5E5952]'
            : 'border-white/14 bg-[#181319]/84 text-[#DDD2D5]'
        }`}
      >
        <div className="max-w-6xl mx-auto px-6 flex flex-wrap items-center justify-between gap-4 text-xs">
          <div className="flex items-center gap-3">
            <img
              src={`${import.meta.env.BASE_URL}logo.png`}
              alt="KNOWMETRY logo"
              width={24}
              height={24}
              className={`h-6 w-auto object-contain shrink-0 ${
                gardenIsLight
                  ? 'mix-blend-multiply'
                  : 'bg-[#FAF9F6] p-0.5 rounded'
              }`}
            />
            <p>
              <span
                aria-hidden="true"
                className={`font-bold mr-1.5 ${
                  gardenIsLight ? 'text-[#23211E]' : 'text-[#FAF3F4]'
                }`}
              >
                ӄռօաʍɛȶʀʏ
              </span>
              <span className="sr-only">KNOWMETRY </span>
              © {new Date().getFullYear()} ·{' '}
              {activeTab === 'exams'
                ? `Multi-Exam Test Window (${examCatalog.length} exams)`
                : activeExam === 'cds'
                  ? 'UPSC CDS (English)'
                  : isCapfPaperTwoActive
                    ? 'UPSC CAPF (AC) Paper II'
                    : 'UPSC CAPF (AC) Paper I'}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-5">
            <span className="font-mono tabular-nums">
              {activeTab === 'exams'
                ? 'Exam-specific negative marking · Dynamic cutoffs'
                : activeExam === 'cds'
                  ? '+0.833 correct · −0.277 incorrect · 0 unattempted'
                  : isCapfPaperTwoActive
                    ? '200 Marks · 3 Hours'
                    : '+2.00 correct · −0.67 incorrect · 0 unattempted'}
            </span>
          </div>
        </div>
      </footer>

      {/* Mobile Apple Liquid Glass Capsule Dock (56px + 10px offset; total sticky 118px = 13.98% of 844px) */}
      {showMobileBottomNav && (
        <nav
          aria-label="Mobile navigation"
          className="md:hidden fixed bottom-[max(10px,env(safe-area-inset-bottom))] inset-x-2.5 mx-auto max-w-[420px] z-30 h-[56px] rounded-full p-1 apple-glass-dock grid grid-cols-5 items-center gap-0.5 transition-[box-shadow,background] duration-300"
        >
          {navItems.map((item) => {
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  if (item.id === 'exams') {
                    setActiveMockContext(null);
                    setActivePlanExamSlug(null);
                  }
                  setActiveTab(item.id);
                }}
                aria-label={item.label}
                aria-current={isActive ? 'page' : undefined}
                className="relative h-full px-1 flex flex-col items-center justify-center gap-0.5 rounded-full cursor-pointer touch-manipulation select-none focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[#254D34]"
              >
                {isActive && (
                  <motion.span
                    layoutId="mobile-nav-pill"
                    aria-hidden="true"
                    transition={{
                      type: 'spring',
                      stiffness: 400,
                      damping: 30,
                      mass: 0.72,
                    }}
                    className="absolute inset-0 rounded-full apple-glass-pill"
                  />
                )}
                <span
                  aria-hidden="true"
                  className={`relative z-10 transition-colors duration-200 ${
                    gardenIsLight
                      ? isActive
                        ? 'text-[#183B26]'
                        : 'text-[#3B3732]'
                      : isActive
                        ? 'text-[#C2F0D1]'
                        : 'text-[#EDE3E6]'
                  }`}
                >
                  {item.icon}
                </span>
                <span
                  className={`relative z-10 text-[10px] leading-none tracking-[0.015em] whitespace-nowrap transition-colors duration-200 ${
                    gardenIsLight
                      ? isActive
                        ? 'text-[#183B26] font-semibold'
                        : 'text-[#3B3732] font-medium'
                      : isActive
                        ? 'text-[#FFFFFF] font-semibold'
                        : 'text-[#EDE3E6]/90 font-medium'
                  }`}
                >
                  {item.mobileLabel}
                </span>
              </button>
            );
          })}
        </nav>
      )}
      <ScrollToTopCompass
        gardenIsLight={gardenIsLight}
        hidden={isInActiveObjectiveQuiz || isInActiveCompetitionMock || mistakesDrillActive}
      />
    </div>
    </MotionConfig>
  );
}

