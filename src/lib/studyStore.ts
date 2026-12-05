import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import type { User } from 'firebase/auth';
import { db, handleFirestoreError, OperationType } from './firebase';
import type {
  DailySessionDraft,
  GradedQuizResult,
  OptionKey,
  StoredQuizAttempt,
} from '../types/quiz';

const LOCAL_STORAGE_KEY = 'capf_gs50_study_state_v1';

interface LocalStudyPayload {
  drafts: Record<number, DailySessionDraft>;
  attempts: StoredQuizAttempt[];
}

export function loadLocalStudyData(): LocalStudyPayload {
  try {
    const raw = window.localStorage.getItem(LOCAL_STORAGE_KEY);
    if (!raw || raw.length > 512_000) return { drafts: {}, attempts: [] };
    const parsed = JSON.parse(raw) as Partial<LocalStudyPayload>;

    const cleanDrafts: Record<number, DailySessionDraft> = {};
    if (parsed.drafts && typeof parsed.drafts === 'object' && !Array.isArray(parsed.drafts)) {
      for (const [key, val] of Object.entries(parsed.drafts)) {
        if (key === '__proto__' || key === 'constructor' || key === 'prototype') continue;
        const dayNum = Number(key);
        if (!Number.isInteger(dayNum) || dayNum < 1 || dayNum > 50) continue;
        if (!val || typeof val !== 'object') continue;
        const candidate = val as Partial<DailySessionDraft>;
        cleanDrafts[dayNum] = {
          day: dayNum,
          answers:
            candidate.answers && typeof candidate.answers === 'object'
              ? sanitizeAnswersMap(candidate.answers)
              : {},
          currentIndex:
            typeof candidate.currentIndex === 'number' && Number.isFinite(candidate.currentIndex)
              ? Math.max(0, Math.min(19, Math.trunc(candidate.currentIndex)))
              : 0,
          startedAt:
            typeof candidate.startedAt === 'string'
              ? candidate.startedAt.slice(0, 40)
              : new Date().toISOString(),
          updatedAt:
            typeof candidate.updatedAt === 'string'
              ? candidate.updatedAt.slice(0, 40)
              : new Date().toISOString(),
        };
      }
    }

    const cleanAttempts: StoredQuizAttempt[] = [];
    if (Array.isArray(parsed.attempts)) {
      for (const item of parsed.attempts.slice(0, 500)) {
        if (!item || typeof item !== 'object') continue;
        const att = item as Partial<StoredQuizAttempt>;
        if (typeof att.day !== 'number' || !Number.isInteger(att.day) || att.day < 1 || att.day > 50) {
          continue;
        }
        if (typeof att.score !== 'number' || !Number.isFinite(att.score) || att.score < -20 || att.score > 40) {
          continue;
        }
        cleanAttempts.push({
          id:
            typeof att.id === 'string'
              ? att.id.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 120)
              : `att-d${att.day}-${cleanAttempts.length + 1}`,
          userId: typeof att.userId === 'string' ? att.userId.slice(0, 128) : 'local-learner',
          day: att.day,
          attemptNumber:
            typeof att.attemptNumber === 'number' && att.attemptNumber >= 1
              ? Math.min(500, Math.trunc(att.attemptNumber))
              : 1,
          totalQuestions:
            typeof att.totalQuestions === 'number' && att.totalQuestions >= 1 && att.totalQuestions <= 20
              ? Math.trunc(att.totalQuestions)
              : 20,
          attemptedCount:
            typeof att.attemptedCount === 'number' && att.attemptedCount >= 0 && att.attemptedCount <= 20
              ? Math.trunc(att.attemptedCount)
              : 0,
          correctCount:
            typeof att.correctCount === 'number' && att.correctCount >= 0 && att.correctCount <= 20
              ? Math.trunc(att.correctCount)
              : 0,
          incorrectCount:
            typeof att.incorrectCount === 'number' && att.incorrectCount >= 0 && att.incorrectCount <= 20
              ? Math.trunc(att.incorrectCount)
              : 0,
          unansweredCount:
            typeof att.unansweredCount === 'number' && att.unansweredCount >= 0 && att.unansweredCount <= 20
              ? Math.trunc(att.unansweredCount)
              : 0,
          score: att.score,
          maxScore:
            typeof att.maxScore === 'number' && att.maxScore >= 1 && att.maxScore <= 40
              ? att.maxScore
              : 40,
          accuracyPct:
            typeof att.accuracyPct === 'number' && att.accuracyPct >= 0 && att.accuracyPct <= 100
              ? att.accuracyPct
              : 0,
          answers:
            att.answers && typeof att.answers === 'object' ? sanitizeAnswersMap(att.answers) : {},
          subjectBreakdown: Array.isArray(att.subjectBreakdown)
            ? att.subjectBreakdown.slice(0, 10)
            : [],
          topicBreakdown: Array.isArray(att.topicBreakdown) ? att.topicBreakdown.slice(0, 25) : [],
          submittedAt:
            typeof att.submittedAt === 'string'
              ? att.submittedAt.slice(0, 40)
              : new Date().toISOString(),
        });
      }
    }

    return { drafts: cleanDrafts, attempts: cleanAttempts };
  } catch {
    return { drafts: {}, attempts: [] };
  }
}

export function saveLocalStudyData(data: LocalStudyPayload): void {
  try {
    window.localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(data));
  } catch {
    // Ignore storage quota issues in restricted browsers
  }
}

export function clearLocalStudyData(): void {
  try {
    window.localStorage.removeItem(LOCAL_STORAGE_KEY);
  } catch {
    // Ignore
  }
}

function sanitizeAnswersMap(
  answers: Record<string, OptionKey | null | undefined>
): Record<string, OptionKey> {
  const clean: Record<string, OptionKey> = {};
  for (const [k, v] of Object.entries(answers)) {
    if ((v === 'A' || v === 'B' || v === 'C' || v === 'D') && k.length <= 40) {
      clean[k] = v;
    }
  }
  return clean;
}

export async function ensureFirestoreUserProfile(user: User): Promise<void> {
  const path = `users/${user.uid}`;
  const ref = doc(db, 'users', user.uid);
  const safeName = (user.displayName?.trim() || 'CAPF Aspirant').slice(0, 120);
  const safeEmail = (user.email?.trim() || 'aspirant@example.com').slice(0, 254);

  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await setDoc(ref, {
        uid: user.uid,
        email: safeEmail,
        displayName: safeName,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      const existing = snap.data();
      if (existing.displayName !== safeName || existing.email !== safeEmail) {
        await updateDoc(ref, {
          displayName: safeName,
          email: safeEmail,
          updatedAt: serverTimestamp(),
        });
      }
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function persistSessionDraftToFirestore(
  uid: string,
  draft: DailySessionDraft
): Promise<void> {
  const dayId = `day-${draft.day}`;
  const path = `users/${uid}/sessionDrafts/${dayId}`;
  const ref = doc(db, 'users', uid, 'sessionDrafts', dayId);
  const cleanAnswers = sanitizeAnswersMap(draft.answers);
  const boundedIndex = Math.max(0, Math.min(19, Math.trunc(draft.currentIndex)));

  try {
    const snap = await getDoc(ref);
    if (snap.exists()) {
      await updateDoc(ref, {
        answers: cleanAnswers,
        currentIndex: boundedIndex,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        userId: uid,
        day: draft.day,
        currentIndex: boundedIndex,
        answers: cleanAnswers,
        startedAt: draft.startedAt.slice(0, 40),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteSessionDraftFromFirestore(uid: string, day: number): Promise<void> {
  const dayId = `day-${day}`;
  const path = `users/${uid}/sessionDrafts/${dayId}`;
  const ref = doc(db, 'users', uid, 'sessionDrafts', dayId);
  try {
    await deleteDoc(ref);
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export function buildStoredAttemptRecord(
  userId: string,
  graded: GradedQuizResult,
  answers: Record<string, OptionKey | null>,
  attemptNumber: number
): StoredQuizAttempt {
  const timestamp = Date.now();
  const id = `att-d${graded.day}-n${attemptNumber}-${timestamp}`;
  return {
    id,
    userId,
    day: graded.day,
    attemptNumber,
    totalQuestions: graded.totalQuestions,
    attemptedCount: graded.attemptedCount,
    correctCount: graded.correctCount,
    incorrectCount: graded.incorrectCount,
    unansweredCount: graded.unansweredCount,
    score: graded.score,
    maxScore: graded.maxScore,
    accuracyPct: graded.accuracyPct,
    answers: sanitizeAnswersMap(answers),
    subjectBreakdown: graded.subjectBreakdown.slice(0, 10),
    topicBreakdown: graded.topicBreakdown.slice(0, 25),
    submittedAt: graded.gradedAt.slice(0, 40),
  };
}

export async function persistQuizAttemptToFirestore(
  uid: string,
  attempt: StoredQuizAttempt
): Promise<void> {
  const safeId = attempt.id.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 120);
  const path = `users/${uid}/quizAttempts/${safeId}`;
  const ref = doc(db, 'users', uid, 'quizAttempts', safeId);

  try {
    await setDoc(ref, {
      userId: uid,
      day: attempt.day,
      attemptNumber: attempt.attemptNumber,
      totalQuestions: attempt.totalQuestions,
      attemptedCount: attempt.attemptedCount,
      correctCount: attempt.correctCount,
      incorrectCount: attempt.incorrectCount,
      unansweredCount: attempt.unansweredCount,
      score: attempt.score,
      maxScore: attempt.maxScore,
      accuracyPct: attempt.accuracyPct,
      answers: sanitizeAnswersMap(attempt.answers),
      subjectBreakdown: attempt.subjectBreakdown.slice(0, 10),
      topicBreakdown: attempt.topicBreakdown.slice(0, 25),
      submittedAt: attempt.submittedAt.slice(0, 40),
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export function subscribeUserFirestoreData(
  uid: string,
  callbacks: {
    onDrafts: (drafts: Record<number, DailySessionDraft>) => void;
    onAttempts: (attempts: StoredQuizAttempt[]) => void;
    onError: (err: Error) => void;
  }
): () => void {
  const draftsPath = `users/${uid}/sessionDrafts`;
  const attemptsPath = `users/${uid}/quizAttempts`;

  const draftsQuery = query(collection(db, draftsPath), where('userId', '==', uid));
  const attemptsQuery = query(collection(db, attemptsPath), where('userId', '==', uid));

  const unsubDrafts = onSnapshot(
    draftsQuery,
    (snapshot) => {
      const nextDrafts: Record<number, DailySessionDraft> = {};
      snapshot.forEach((docSnap) => {
        const d = docSnap.data();
        if (typeof d.day === 'number') {
          nextDrafts[d.day] = {
            day: d.day,
            answers: (d.answers ?? {}) as Record<string, OptionKey | null>,
            currentIndex: typeof d.currentIndex === 'number' ? d.currentIndex : 0,
            startedAt: typeof d.startedAt === 'string' ? d.startedAt : new Date().toISOString(),
            updatedAt:
              d.updatedAt && typeof d.updatedAt.toDate === 'function'
                ? d.updatedAt.toDate().toISOString()
                : new Date().toISOString(),
          };
        }
      });
      callbacks.onDrafts(nextDrafts);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, draftsPath);
      } catch (wrapped) {
        callbacks.onError(wrapped as Error);
      }
    }
  );

  const unsubAttempts = onSnapshot(
    attemptsQuery,
    (snapshot) => {
      const nextAttempts: StoredQuizAttempt[] = [];
      snapshot.forEach((docSnap) => {
        const d = docSnap.data();
        nextAttempts.push({
          id: docSnap.id,
          userId: String(d.userId ?? uid),
          day: Number(d.day ?? 1),
          attemptNumber: Number(d.attemptNumber ?? 1),
          totalQuestions: Number(d.totalQuestions ?? 20),
          attemptedCount: Number(d.attemptedCount ?? 0),
          correctCount: Number(d.correctCount ?? 0),
          incorrectCount: Number(d.incorrectCount ?? 0),
          unansweredCount: Number(d.unansweredCount ?? 0),
          score: Number(d.score ?? 0),
          maxScore: Number(d.maxScore ?? 40),
          accuracyPct: Number(d.accuracyPct ?? 0),
          answers: (d.answers ?? {}) as Record<string, OptionKey | null>,
          subjectBreakdown: Array.isArray(d.subjectBreakdown) ? d.subjectBreakdown : [],
          topicBreakdown: Array.isArray(d.topicBreakdown) ? d.topicBreakdown : [],
          submittedAt:
            typeof d.submittedAt === 'string' ? d.submittedAt : new Date().toISOString(),
        });
      });
      nextAttempts.sort(
        (a, b) => new Date(a.submittedAt).getTime() - new Date(b.submittedAt).getTime()
      );
      callbacks.onAttempts(nextAttempts);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, attemptsPath);
      } catch (wrapped) {
        callbacks.onError(wrapped as Error);
      }
    }
  );

  return () => {
    unsubDrafts();
    unsubAttempts();
  };
}
