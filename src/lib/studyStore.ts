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
import { isPracticeTrackSlug, normalizePracticeTrackSlug } from '../data/subjects';
import { makeSessionKey, parseSessionKey } from '../data/subjectCurricula';
import type {
  DailySessionDraft,
  GradedQuizResult,
  OptionKey,
  PracticeTrackSlug,
  StoredQuizAttempt,
} from '../types/quiz';
import type { PaperTelemetryReport } from './behavioralTelemetry';

const LOCAL_STORAGE_KEY = 'capf_gs50_study_state_v1';
const knownDraftPaths = new Set<string>();

export interface LocalStudyPayload {
  drafts: Record<string, DailySessionDraft>;
  attempts: StoredQuizAttempt[];
}

function extractSubjectFromDocId(docId: string, fallbackBreakdown?: unknown): PracticeTrackSlug {
  const draftMatch = docId.match(
    /^(mental-ability|general-science|polity-economy|history|geography|cds-english)-day-\d+$/
  );
  if (draftMatch && isPracticeTrackSlug(draftMatch[1])) {
    return draftMatch[1];
  }
  const attMatch = docId.match(
    /^att-(mental-ability|general-science|polity-economy|history|geography|cds-english)-d\d+/
  );
  if (attMatch && isPracticeTrackSlug(attMatch[1])) {
    return attMatch[1];
  }
  if (Array.isArray(fallbackBreakdown) && fallbackBreakdown.length === 1) {
    const first = fallbackBreakdown[0] as { subject?: unknown };
    if (typeof first?.subject === 'string') {
      return normalizePracticeTrackSlug(first.subject);
    }
  }
  return 'general-science';
}

export function loadLocalStudyData(): LocalStudyPayload {
  try {
    const raw = window.localStorage.getItem(LOCAL_STORAGE_KEY);
    if (!raw || raw.length > 1_024_000) return { drafts: {}, attempts: [] };
    const parsed = JSON.parse(raw) as Partial<LocalStudyPayload>;

    const cleanDrafts: Record<string, DailySessionDraft> = {};
    if (parsed.drafts && typeof parsed.drafts === 'object' && !Array.isArray(parsed.drafts)) {
      for (const [key, val] of Object.entries(parsed.drafts)) {
        if (key === '__proto__' || key === 'constructor' || key === 'prototype') continue;
        if (!val || typeof val !== 'object') continue;
        const parsedKey = parseSessionKey(key);
        if (!parsedKey) continue;
        const candidate = val as Partial<DailySessionDraft>;
        const subject: PracticeTrackSlug =
          typeof candidate.subject === 'string' && isPracticeTrackSlug(candidate.subject)
            ? candidate.subject
            : parsedKey.subject;
        const canonicalKey = makeSessionKey(subject, parsedKey.day);

        cleanDrafts[canonicalKey] = {
          day: parsedKey.day,
          subject,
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
      for (const item of parsed.attempts.slice(0, 1000)) {
        if (!item || typeof item !== 'object') continue;
        const att = item as Partial<StoredQuizAttempt>;
        if (typeof att.day !== 'number' || !Number.isInteger(att.day) || att.day < 0 || att.day > 50) {
          continue;
        }
        if (typeof att.score !== 'number' || !Number.isFinite(att.score) || att.score < -20 || att.score > 40) {
          continue;
        }
        const safeId =
          typeof att.id === 'string'
            ? att.id.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 120)
            : `att-d${att.day}-${cleanAttempts.length + 1}`;
        const safePracticeSubject: PracticeTrackSlug =
          typeof att.practiceSubject === 'string' && isPracticeTrackSlug(att.practiceSubject)
            ? att.practiceSubject
            : extractSubjectFromDocId(safeId, att.subjectBreakdown);
        const safeSessionLabel =
          typeof att.sessionLabel === 'string' ? att.sessionLabel.slice(0, 80) : undefined;
        const rawTotal =
          typeof att.totalQuestions === 'number' &&
          Number.isFinite(att.totalQuestions) &&
          att.totalQuestions >= 1 &&
          att.totalQuestions <= 20
            ? Math.trunc(att.totalQuestions)
            : 20;
        const safeCorrect =
          typeof att.correctCount === 'number' &&
          Number.isFinite(att.correctCount) &&
          att.correctCount >= 0 &&
          att.correctCount <= rawTotal
            ? Math.trunc(att.correctCount)
            : 0;
        const safeIncorrect =
          typeof att.incorrectCount === 'number' &&
          Number.isFinite(att.incorrectCount) &&
          att.incorrectCount >= 0 &&
          att.incorrectCount <= Math.max(0, rawTotal - safeCorrect)
            ? Math.trunc(att.incorrectCount)
            : 0;
        const safeAttempted = safeCorrect + safeIncorrect;
        const safeUnanswered = Math.max(0, rawTotal - safeAttempted);
        cleanAttempts.push({
          id: safeId,
          userId: typeof att.userId === 'string' ? att.userId.slice(0, 128) : 'local-learner',
          day: att.day,
          examId: safePracticeSubject === 'cds-english' ? 'cds' : 'capf',
          practiceSubject: safePracticeSubject,
          ...(safeSessionLabel ? { sessionLabel: safeSessionLabel } : {}),
          attemptNumber:
            typeof att.attemptNumber === 'number' &&
            Number.isFinite(att.attemptNumber) &&
            att.attemptNumber >= 1
              ? Math.min(500, Math.trunc(att.attemptNumber))
              : 1,
          totalQuestions: rawTotal,
          attemptedCount: safeAttempted,
          correctCount: safeCorrect,
          incorrectCount: safeIncorrect,
          unansweredCount: safeUnanswered,
          score: att.score,
          maxScore:
            typeof att.maxScore === 'number' && att.maxScore >= 1 && att.maxScore <= 40
              ? att.maxScore
              : safePracticeSubject === 'cds-english'
                ? 16.67
                : 40,
          ...(typeof att.projectedPaperScore === 'number' && Number.isFinite(att.projectedPaperScore)
            ? { projectedPaperScore: att.projectedPaperScore, projectedMaxScore: 100 }
            : {}),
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
          ...(sanitizePaperTelemetry(att.telemetry)
            ? { telemetry: sanitizePaperTelemetry(att.telemetry) }
            : {}),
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

const VALID_ANSWER_KEY_REGEX = /^[A-Z0-9-]{3,40}$/;

function sanitizeAnswersMap(
  answers: Record<string, OptionKey | null | undefined>
): Record<string, OptionKey> {
  const clean: Record<string, OptionKey> = {};
  if (!answers || typeof answers !== 'object' || Array.isArray(answers)) return clean;
  for (const [k, v] of Object.entries(answers)) {
    if (
      k === '__proto__' ||
      k === 'constructor' ||
      k === 'prototype' ||
      !VALID_ANSWER_KEY_REGEX.test(k)
    ) {
      continue;
    }
    if (v === 'A' || v === 'B' || v === 'C' || v === 'D') {
      clean[k] = v;
    }
  }
  return clean;
}

function finiteBoundedInt(raw: unknown, min: number, max: number, fallback: number): number {
  if (typeof raw !== 'number' || !Number.isFinite(raw)) return fallback;
  return Math.max(min, Math.min(max, Math.trunc(raw)));
}

function finiteBoundedNum(raw: unknown, min: number, max: number, fallback: number): number {
  if (typeof raw !== 'number' || !Number.isFinite(raw)) return fallback;
  return Math.max(min, Math.min(max, raw));
}

function sanitizePaperTelemetry(raw: unknown): PaperTelemetryReport | undefined {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return undefined;
  const candidate = raw as Partial<PaperTelemetryReport>;
  if (!Array.isArray(candidate.perQuestion) || !candidate.summary) return undefined;
  if (typeof candidate.summary !== 'object' || Array.isArray(candidate.summary)) return undefined;
  const perQuestion = candidate.perQuestion.slice(0, 25).filter(
    (item): item is PaperTelemetryReport['perQuestion'][number] =>
      Boolean(
        item &&
          typeof item === 'object' &&
          (typeof item.questionId === 'string' || typeof item.questionId === 'number') &&
          item.timing &&
          typeof item.timing === 'object' &&
          item.behavior &&
          typeof item.behavior === 'object' &&
          item.confidence &&
          typeof item.confidence === 'object'
      )
  );
  if (perQuestion.length === 0) return undefined;
  const s = candidate.summary;
  const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : 0);

  let sessionTiming: PaperTelemetryReport['sessionTiming'];
  if (
    candidate.sessionTiming &&
    typeof candidate.sessionTiming === 'object' &&
    !Array.isArray(candidate.sessionTiming)
  ) {
    const st = candidate.sessionTiming;
    sessionTiming = {
      totalActiveSec: num(st.totalActiveSec),
      totalAwaySec: num(st.totalAwaySec),
      totalIdleSec: num(st.totalIdleSec),
      totalElapsedSec: num(st.totalElapsedSec),
      expectedTotalSec: num(st.expectedTotalSec),
      paceRatio: num(st.paceRatio),
      avgActiveSecPerQ: num(st.avgActiveSecPerQ),
      fastestQuestionSec:
        typeof st.fastestQuestionSec === 'number' && Number.isFinite(st.fastestQuestionSec)
          ? st.fastestQuestionSec
          : null,
      slowestQuestionSec:
        typeof st.slowestQuestionSec === 'number' && Number.isFinite(st.slowestQuestionSec)
          ? st.slowestQuestionSec
          : null,
    };
  }

  let sectionTiming: PaperTelemetryReport['sectionTiming'];
  if (Array.isArray(candidate.sectionTiming)) {
    const validSections = candidate.sectionTiming
      .slice(0, 10)
      .filter(
        (sec): sec is NonNullable<PaperTelemetryReport['sectionTiming']>[number] =>
          Boolean(sec && typeof sec === 'object' && typeof sec.subject === 'string')
      );
    if (validSections.length > 0) {
      sectionTiming = validSections;
    }
  }

  return {
    perQuestion,
    summary: {
      avgConfidence: num(s.avgConfidence),
      rightToWrongSwitches: num(s.rightToWrongSwitches),
      dangerousMisconceptions: num(s.dangerousMisconceptions),
      luckyGuesses: num(s.luckyGuesses),
      timeTrapSinks: num(s.timeTrapSinks),
      smartSkips: num(s.smartSkips),
    },
    ...(sessionTiming ? { sessionTiming } : {}),
    ...(sectionTiming ? { sectionTiming } : {}),
    ...(typeof candidate.serverVerified === 'boolean'
      ? { serverVerified: candidate.serverVerified }
      : {}),
    ...(typeof candidate.computedAt === 'string'
      ? { computedAt: candidate.computedAt.slice(0, 40) }
      : {}),
  };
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
  const subject: PracticeTrackSlug = draft.subject ?? 'general-science';
  const dayId = `${subject}-day-${draft.day}`;
  const path = `users/${uid}/sessionDrafts/${dayId}`;
  const ref = doc(db, 'users', uid, 'sessionDrafts', dayId);
  const cleanAnswers = sanitizeAnswersMap(draft.answers);
  const boundedIndex = Math.max(0, Math.min(19, Math.trunc(draft.currentIndex)));

  try {
    if (knownDraftPaths.has(path)) {
      try {
        await updateDoc(ref, {
          answers: cleanAnswers,
          currentIndex: boundedIndex,
          updatedAt: serverTimestamp(),
        });
        return;
      } catch (err) {
        const code = (err as { code?: string } | null)?.code;
        if (code !== 'not-found') throw err;
        knownDraftPaths.delete(path);
      }
    }

    const snap = await getDoc(ref);
    if (snap.exists()) {
      knownDraftPaths.add(path);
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
      knownDraftPaths.add(path);
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteSessionDraftFromFirestore(
  uid: string,
  day: number,
  subject: PracticeTrackSlug = 'general-science'
): Promise<void> {
  const dayId = `${subject}-day-${day}`;
  const path = `users/${uid}/sessionDrafts/${dayId}`;
  const ref = doc(db, 'users', uid, 'sessionDrafts', dayId);
  try {
    await deleteDoc(ref);
    knownDraftPaths.delete(path);
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
  // Clean up legacy day-N draft document if general-science
  if (subject === 'general-science') {
    try {
      await deleteDoc(doc(db, 'users', uid, 'sessionDrafts', `day-${day}`));
    } catch {
      // Ignore if legacy doc does not exist
    }
  }
}

export function buildStoredAttemptRecord(
  userId: string,
  graded: GradedQuizResult,
  answers: Record<string, OptionKey | null>,
  attemptNumber: number
): StoredQuizAttempt {
  const timestamp = Date.now();
  const subject: PracticeTrackSlug =
    graded.practiceSubject ??
    graded.subjectBreakdown[0]?.subject ??
    'general-science';
  const id = `att-${subject}-d${graded.day}-n${attemptNumber}-${timestamp}`;
  return {
    id,
    userId,
    day: graded.day,
    examId: subject === 'cds-english' ? 'cds' : 'capf',
    practiceSubject: subject,
    ...(graded.sessionLabel ? { sessionLabel: graded.sessionLabel.slice(0, 80) } : {}),
    attemptNumber,
    totalQuestions: graded.totalQuestions,
    attemptedCount: graded.attemptedCount,
    correctCount: graded.correctCount,
    incorrectCount: graded.incorrectCount,
    unansweredCount: graded.unansweredCount,
    score: graded.score,
    maxScore: graded.maxScore,
    ...(graded.projectedPaperScore !== undefined
      ? {
          projectedPaperScore: graded.projectedPaperScore,
          projectedMaxScore: graded.projectedMaxScore ?? 100,
        }
      : {}),
    accuracyPct: graded.accuracyPct,
    answers: sanitizeAnswersMap(answers),
    subjectBreakdown: graded.subjectBreakdown.slice(0, 10),
    topicBreakdown: graded.topicBreakdown.slice(0, 25),
    submittedAt: graded.gradedAt.slice(0, 40),
    ...(graded.telemetry ? { telemetry: graded.telemetry } : {}),
  };
}

export async function persistQuizAttemptToFirestore(
  uid: string,
  attempt: StoredQuizAttempt
): Promise<void> {
  // Firestore quizAttempts schema validates daily challenge days 1..50
  if (attempt.day < 1 || attempt.day > 50) return;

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

export async function persistAttemptTelemetryToFirestore(
  uid: string,
  attemptId: string,
  telemetry: PaperTelemetryReport
): Promise<void> {
  if (!telemetry.sessionTiming || !telemetry.sectionTiming || telemetry.sectionTiming.length === 0) {
    return;
  }
  if (telemetry.perQuestion.length === 0 || telemetry.perQuestion.length > 25) {
    return;
  }

  const safeId = attemptId.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 128);
  const path = `users/${uid}/attemptTelemetry/${safeId}`;
  const ref = doc(db, 'users', uid, 'attemptTelemetry', safeId);

  const cleanPerQuestion = telemetry.perQuestion.map((q) => {
    const base = {
      questionId: q.questionId,
      pointerMode: q.pointerMode,
      timing: q.timing,
      behavior: q.behavior,
      confidence: q.confidence,
      ...(q.diagnosis ? { diagnosis: q.diagnosis } : {}),
    };
    return base;
  });

  try {
    await setDoc(ref, {
      userId: uid,
      attemptId: safeId,
      perQuestion: cleanPerQuestion,
      summary: {
        avgConfidence: telemetry.summary.avgConfidence,
        rightToWrongSwitches: telemetry.summary.rightToWrongSwitches,
        dangerousMisconceptions: telemetry.summary.dangerousMisconceptions,
        luckyGuesses: telemetry.summary.luckyGuesses,
        timeTrapSinks: telemetry.summary.timeTrapSinks,
        smartSkips: telemetry.summary.smartSkips,
      },
      sessionTiming: {
        totalActiveSec: telemetry.sessionTiming.totalActiveSec,
        totalAwaySec: telemetry.sessionTiming.totalAwaySec,
        totalIdleSec: telemetry.sessionTiming.totalIdleSec,
        totalElapsedSec: telemetry.sessionTiming.totalElapsedSec,
        expectedTotalSec: telemetry.sessionTiming.expectedTotalSec,
        paceRatio: telemetry.sessionTiming.paceRatio,
        avgActiveSecPerQ: telemetry.sessionTiming.avgActiveSecPerQ,
        fastestQuestionSec: telemetry.sessionTiming.fastestQuestionSec,
        slowestQuestionSec: telemetry.sessionTiming.slowestQuestionSec,
      },
      sectionTiming: telemetry.sectionTiming.slice(0, 10),
      serverVerified: Boolean(telemetry.serverVerified),
      computedAt: (telemetry.computedAt || new Date().toISOString()).slice(0, 40),
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function fetchAttemptTelemetryFromFirestore(
  uid: string,
  attemptId: string
): Promise<PaperTelemetryReport | undefined> {
  const safeId = attemptId.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 128);
  const path = `users/${uid}/attemptTelemetry/${safeId}`;
  const ref = doc(db, 'users', uid, 'attemptTelemetry', safeId);

  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) return undefined;
    return sanitizePaperTelemetry(snap.data());
  } catch (error) {
    console.warn(
      'Unable to fetch attempt telemetry:',
      path,
      error instanceof Error ? error.message : 'Unknown error'
    );
    return undefined;
  }
}

export function subscribeUserFirestoreData(
  uid: string,
  callbacks: {
    onDrafts: (drafts: Record<string, DailySessionDraft>) => void;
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
      const nextDrafts: Record<string, DailySessionDraft> = {};
      const prefix = `${draftsPath}/`;
      for (const existingPath of Array.from(knownDraftPaths)) {
        if (existingPath.startsWith(prefix)) knownDraftPaths.delete(existingPath);
      }
      snapshot.forEach((docSnap) => {
        const d = docSnap.data();
        if (typeof d.day === 'number') {
          knownDraftPaths.add(`${draftsPath}/${docSnap.id}`);
          const subject = extractSubjectFromDocId(docSnap.id);
          const sessionKey = makeSessionKey(subject, d.day);
          nextDrafts[sessionKey] = {
            day: d.day,
            subject,
            answers: sanitizeAnswersMap(
              (d.answers && typeof d.answers === 'object' ? d.answers : {}) as Record<
                string,
                OptionKey | null
              >
            ),
            currentIndex: finiteBoundedInt(d.currentIndex, 0, 19, 0),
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
        const subject = extractSubjectFromDocId(docSnap.id, d.subjectBreakdown);
        const scoreVal = finiteBoundedNum(d.score, -20, 40, 0);
        const totalQ = finiteBoundedInt(d.totalQuestions, 1, 20, 20);
        const safeCorrect = finiteBoundedInt(d.correctCount, 0, totalQ, 0);
        const safeIncorrect = finiteBoundedInt(d.incorrectCount, 0, Math.max(0, totalQ - safeCorrect), 0);
        const safeAttempted = safeCorrect + safeIncorrect;
        const safeUnanswered = Math.max(0, totalQ - safeAttempted);
        const computedAcc =
          safeAttempted > 0 ? Math.round((safeCorrect / safeAttempted) * 10000) / 100 : 0;
        const isCds = subject === 'cds-english';
        nextAttempts.push({
          id: docSnap.id,
          userId: String(d.userId ?? uid),
          day: finiteBoundedInt(d.day, 1, 50, 1),
          examId: isCds ? 'cds' : 'capf',
          practiceSubject: subject,
          attemptNumber: finiteBoundedInt(d.attemptNumber, 1, 500, 1),
          totalQuestions: totalQ,
          attemptedCount: safeAttempted,
          correctCount: safeCorrect,
          incorrectCount: safeIncorrect,
          unansweredCount: safeUnanswered,
          score: scoreVal,
          maxScore: finiteBoundedNum(d.maxScore, 1, 40, isCds ? 16.67 : 40),
          ...(isCds && totalQ > 0
            ? {
                projectedPaperScore: Math.round(scoreVal * (120 / totalQ) * 100) / 100,
                projectedMaxScore: 100,
              }
            : {}),
          accuracyPct: finiteBoundedNum(d.accuracyPct, 0, 100, computedAcc),
          answers: sanitizeAnswersMap(
            (d.answers && typeof d.answers === 'object' ? d.answers : {}) as Record<
              string,
              OptionKey | null
            >
          ),
          subjectBreakdown: Array.isArray(d.subjectBreakdown) ? d.subjectBreakdown : [],
          topicBreakdown: Array.isArray(d.topicBreakdown) ? d.topicBreakdown : [],
          submittedAt:
            typeof d.submittedAt === 'string' ? d.submittedAt : new Date().toISOString(),
        });
      });
      nextAttempts.sort((a, b) => {
        const ta = new Date(a.submittedAt).getTime();
        const tb = new Date(b.submittedAt).getTime();
        const aValid = Number.isFinite(ta);
        const bValid = Number.isFinite(tb);
        if (aValid && bValid && ta !== tb) return ta - tb;
        if (aValid !== bValid) return aValid ? 1 : -1;
        return a.attemptNumber - b.attemptNumber;
      });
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
    const prefix = `${draftsPath}/`;
    for (const existingPath of Array.from(knownDraftPaths)) {
      if (existingPath.startsWith(prefix)) knownDraftPaths.delete(existingPath);
    }
    unsubDrafts();
    unsubAttempts();
  };
}
