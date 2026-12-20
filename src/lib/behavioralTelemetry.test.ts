import test from 'node:test';
import assert from 'node:assert/strict';
import {
  BehavioralTelemetryEngine,
  attachTelemetryToGradedResult,
  attachTelemetryToMistakeItems,
  attachTelemetryToMistakesDrillResult,
  buildAnswerKeyFromReviews,
  buildQuestionMeta,
  computeAuthoritativePaperTelemetry,
  computeQuestionWordCount,
  formatDurationSec,
  getDiagnosisMeta,
  normalizePointerMode,
} from './behavioralTelemetry';
import type {
  GradedQuizResult,
  MistakeBookmarkItem,
  MistakesDrillResult,
  QuestionReviewItem,
  StoredQuizAttempt,
} from '../types/quiz';

function withFakePerfClock(fn: (advanceMs: (ms: number) => void) => void): void {
  const originalNow = performance.now.bind(performance);
  let nowMs = 1_000;
  Object.defineProperty(performance, 'now', {
    configurable: true,
    writable: true,
    value: () => nowMs,
  });
  try {
    fn((ms) => {
      nowMs += ms;
    });
  } finally {
    Object.defineProperty(performance, 'now', {
      configurable: true,
      writable: true,
      value: originalNow,
    });
  }
}

test('normalizePointerMode handles mouse, touch, pen, and fallback values', () => {
  assert.equal(normalizePointerMode('mouse'), 'mouse');
  assert.equal(normalizePointerMode('touch'), 'touch');
  assert.equal(normalizePointerMode('pen'), 'pen');
  assert.equal(normalizePointerMode(''), 'unknown');
  assert.equal(normalizePointerMode(undefined), 'unknown');
  assert.equal(normalizePointerMode('stylus'), 'unknown');
});

test('computeQuestionWordCount sums stem, PQRS/S1-S6 parts, and all four options cleanly', () => {
  const standard = computeQuestionWordCount({
    stem: 'Which [[Article]] guarantees equality before law?',
    options: { A: 'Article 14', B: 'Article 19', C: 'Article 21', D: 'Article 32' },
  });
  assert.equal(standard, 6 + 2 + 2 + 2 + 2);

  const s1s6 = computeQuestionWordCount({
    stem: 'Arrange sentences',
    s1: 'First anchor line.',
    s6: 'Last anchor line.',
    parts: {
      P: 'Part P text',
      Q: 'Part Q text',
      R: 'Part R text',
      S: 'Part S text',
    },
    options: { A: 'PQRS', B: 'QPRS', C: 'RPQS', D: 'SRQP' },
  });
  assert.equal(s1s6, 2 + 3 + 3 + 3 * 4 + 4);

  const matchList = computeQuestionWordCount({
    stem: 'Match LIST_I: A. Alpha | B. Beta LIST_II: 1. One | 2. Two',
    options: { A: 'A-1 B-2', B: 'A-2 B-1', C: 'A-1 B-1', D: 'A-2 B-2' },
  });
  assert.ok(matchList >= 17);
});

test('buildQuestionMeta extracts id, dynamic wordCount, and optional IRT expectedTimeSec', () => {
  const meta = buildQuestionMeta({
    id: 'GS-D1-Q1',
    expectedTimeSec: 42,
    stem: 'Simple test question with five words',
    options: { A: 'One', B: 'Two', C: 'Three', D: 'Four' },
  });
  assert.equal(meta.id, 'GS-D1-Q1');
  assert.equal(meta.wordCount, 10);
  assert.equal(meta.expectedTimeSec, 42);
});

test('CONFIDENT_MASTERY diagnosis for crisp, single-selection correct answer within pace', () => {
  withFakePerfClock((advance) => {
    const engine = new BehavioralTelemetryEngine();
    try {
      engine.startPaper({ id: 'Q1', wordCount: 30, expectedTimeSec: 50 });
      advance(10_000);
      engine.onOptionHoverStart('B', 'mouse');
      advance(400);
      engine.onOptionSelect('B', 'mouse');
      advance(1_200);
      const report = engine.finalizePaper({ Q1: 'B' });

      assert.equal(report.perQuestion.length, 1);
      const q1 = report.perQuestion[0];
      assert.equal(q1.pointerMode, 'mouse');
      assert.equal(q1.timing.totalActiveSec, 11.6);
      assert.equal(q1.timing.visitCount, 1);
      assert.equal(q1.timing.commitLatencySec, 1.2);
      assert.equal(q1.behavior.optionSwitchCount, 0);
      assert.equal(q1.behavior.hoverOscillations, 0);
      assert.equal(q1.behavior.wasSubReadingTimeRush, false);
      assert.equal(q1.confidence.tier, 'HIGH');
      assert.ok(q1.confidence.score >= 72);
      assert.equal(q1.diagnosis, 'CONFIDENT_MASTERY');
      assert.equal(report.summary.avgConfidence, q1.confidence.score);
    } finally {
      engine.destroy();
    }
  });
});

test('OVERTHINKING_SABOTAGE catches switching away from the right first choice', () => {
  withFakePerfClock((advance) => {
    const engine = new BehavioralTelemetryEngine();
    try {
      engine.startPaper({ id: 'Q2', wordCount: 25, expectedTimeSec: 50 });
      advance(8_000);
      engine.onOptionSelect('A', 'mouse'); // Right
      advance(4_000);
      engine.onStemRevisit('mouse');
      advance(2_000);
      engine.onOptionHoverStart('B', 'mouse');
      advance(300);
      engine.onOptionHoverEnd('B');
      engine.onOptionSelect('C', 'mouse'); // Switched to wrong
      advance(1_000);
      const report = engine.finalizePaper({ Q2: 'A' });
      const q2 = report.perQuestion[0];

      assert.equal(q2.behavior.firstSelectedOption, 'A');
      assert.equal(q2.behavior.finalSelectedOption, 'C');
      assert.equal(q2.behavior.optionSwitchCount, 1);
      assert.equal(q2.behavior.stemRevisitCount, 1);
      assert.equal(q2.behavior.postSelectionHoverCount, 1);
      assert.equal(q2.diagnosis, 'OVERTHINKING_SABOTAGE');
      assert.equal(report.summary.rightToWrongSwitches, 1);
    } finally {
      engine.destroy();
    }
  });
});

test('DANGEROUS_MISCONCEPTION flags high-confidence wrong answer', () => {
  withFakePerfClock((advance) => {
    const engine = new BehavioralTelemetryEngine();
    try {
      engine.startPaper({ id: 'Q3', wordCount: 30, expectedTimeSec: 50 });
      advance(12_000);
      engine.onOptionSelect('D', 'mouse');
      advance(1_000);
      const report = engine.finalizePaper({ Q3: 'A' });
      assert.equal(report.perQuestion[0].confidence.tier, 'HIGH');
      assert.equal(report.perQuestion[0].diagnosis, 'DANGEROUS_MISCONCEPTION');
      assert.equal(report.summary.dangerousMisconceptions, 1);
    } finally {
      engine.destroy();
    }
  });
});

test('BLIND_RUSH_GUESS caps confidence <= 35 when answered faster than reading speed ceiling', () => {
  withFakePerfClock((advance) => {
    const engine = new BehavioralTelemetryEngine();
    try {
      engine.startPaper({ id: 'Q4', wordCount: 65, expectedTimeSec: 55 }); // minReadMs = 10_000
      advance(2_000);
      engine.onOptionSelect('B', 'mouse');
      advance(200);
      const report = engine.finalizePaper({ Q4: 'B' });
      const q4 = report.perQuestion[0];

      assert.equal(q4.behavior.wasSubReadingTimeRush, true);
      assert.ok(q4.confidence.score <= 35);
      assert.equal(q4.confidence.tier, 'LOW');
      assert.equal(q4.diagnosis, 'BLIND_RUSH_GUESS');
      assert.equal(report.summary.luckyGuesses, 1);
    } finally {
      engine.destroy();
    }
  });
});

test('FRAGILE_LUCKY_GUESS flags correct answer with heavy ping-pong, clears, and mark-for-review', () => {
  withFakePerfClock((advance) => {
    const engine = new BehavioralTelemetryEngine();
    try {
      engine.startPaper({ id: 'Q5', wordCount: 25, expectedTimeSec: 30 });
      advance(15_000);
      engine.onOptionHoverStart('A', 'mouse');
      advance(250);
      engine.onOptionHoverEnd('A');
      engine.onOptionHoverStart('B', 'mouse');
      advance(250);
      engine.onOptionHoverEnd('B');
      engine.onOptionHoverStart('A', 'mouse');
      advance(250);
      engine.onOptionHoverEnd('A');
      engine.onStemRevisit('mouse');
      engine.onOptionSelect('A', 'mouse');
      advance(15_000);
      engine.onOptionSelect('B', 'mouse');
      advance(15_000);
      engine.onOptionSelect('A', 'mouse'); // Ping-pong A -> B -> A
      engine.onClearSelection();
      engine.onToggleMarkForReview(true);
      advance(20_000);
      engine.onStemRevisit('mouse');
      engine.onOptionSelect('A', 'mouse');
      advance(20_000);
      const report = engine.finalizePaper({ Q5: 'A' });
      const q5 = report.perQuestion[0];

      assert.equal(q5.behavior.hadPingPongLoop, true);
      assert.equal(q5.behavior.clearCount, 1);
      assert.equal(q5.behavior.reviewToggleCount, 1);
      assert.equal(q5.confidence.tier, 'LOW');
      assert.equal(q5.diagnosis, 'FRAGILE_LUCKY_GUESS');
      assert.equal(report.summary.luckyGuesses, 1);
    } finally {
      engine.destroy();
    }
  });
});

test('SMART_STRATEGIC_SKIP and TIME_TRAP_SINK diagnoses work accurately', () => {
  withFakePerfClock((advance) => {
    const engine = new BehavioralTelemetryEngine();
    try {
      engine.startPaper({ id: 'Q6', wordCount: 30, expectedTimeSec: 50 });
      advance(15_000); // paceRatio = 0.30 <= 0.65
      engine.enterQuestion({ id: 'Q7', wordCount: 30, expectedTimeSec: 50 });
      advance(55_000);
      engine.onOptionSelect('D', 'mouse');
      advance(20_000);
      engine.onStemRevisit('mouse');
      engine.onOptionSelect('B', 'mouse'); // Switched wrong-to-wrong with long pace (ratio 2.0)
      advance(25_000);
      engine.enterQuestion({ id: 'Q8', wordCount: 30, expectedTimeSec: 50 });
      advance(40_000); // skipped, paceRatio = 0.80 > 0.65

      const report = engine.finalizePaper({ Q6: 'A', Q7: 'A', Q8: 'C' });
      const byId = new Map(report.perQuestion.map((r) => [r.questionId, r]));

      assert.equal(byId.get('Q6')?.diagnosis, 'SMART_STRATEGIC_SKIP');
      assert.equal(byId.get('Q7')?.diagnosis, 'TIME_TRAP_SINK');
      assert.equal(byId.get('Q8')?.diagnosis, 'TIME_TRAP_SINK');
      assert.equal(report.summary.smartSkips, 1);
      assert.equal(report.summary.timeTrapSinks, 2);
    } finally {
      engine.destroy();
    }
  });
});

test('hover dwell filters out <150ms pass-through and tracks intentional oscillations', () => {
  withFakePerfClock((advance) => {
    const engine = new BehavioralTelemetryEngine();
    try {
      engine.startPaper({ id: 'Q9', wordCount: 20, expectedTimeSec: 50 });
      advance(5_000);
      // Accidental 80ms pass-through over A should be ignored
      engine.onOptionHoverStart('A', 'mouse');
      advance(80);
      engine.onOptionHoverEnd('A');
      engine.onStemRevisit('mouse'); // Should NOT count because no intentional hover yet

      // Intentional hovers: A -> B -> A => 1 oscillation
      engine.onOptionHoverStart('A', 'mouse');
      advance(220);
      engine.onOptionHoverEnd('A');
      engine.onOptionHoverStart('B', 'mouse');
      advance(260);
      engine.onOptionHoverEnd('B');
      engine.onOptionHoverStart('A', 'mouse');
      advance(200);
      engine.onOptionHoverEnd('A');
      engine.onStemRevisit('mouse'); // Counts now!
      engine.onOptionSelect('A', 'mouse');

      const q9 = engine.finalizePaper({ Q9: 'A' }).perQuestion[0];
      assert.equal(q9.behavior.hoverOscillations, 1);
      assert.equal(q9.behavior.stemRevisitCount, 1);
    } finally {
      engine.destroy();
    }
  });
});

test('touch pointer mode skips hover dwell and uses touch-weighted confidence formula', () => {
  withFakePerfClock((advance) => {
    const engine = new BehavioralTelemetryEngine();
    try {
      engine.startPaper({ id: 'Q10', wordCount: 20, expectedTimeSec: 50 });
      advance(6_000);
      engine.onOptionHoverStart('A', 'touch');
      advance(500);
      engine.onOptionHoverEnd('A');
      engine.onOptionHoverStart('B', 'touch');
      advance(500);
      engine.onOptionHoverEnd('B');
      engine.onOptionHoverStart('A', 'touch');
      advance(500);
      engine.onOptionHoverEnd('A');
      engine.onOptionSelect('A', 'touch');
      advance(500);

      const q10 = engine.finalizePaper({ Q10: 'A' }).perQuestion[0];
      assert.equal(q10.pointerMode, 'touch');
      assert.equal(q10.behavior.hoverOscillations, 0);
      assert.equal(q10.timing.timeToFirstInteractionSec, 7.5);
    } finally {
      engine.destroy();
    }
  });
});

test('pauseForSubmit freezes active & away time during network grading and resumeFromSubmit continues on error', () => {
  withFakePerfClock((advance) => {
    const engine = new BehavioralTelemetryEngine();
    try {
      engine.startPaper({ id: 'Q11', wordCount: 20, expectedTimeSec: 50 });
      advance(10_000);
      engine.onOptionSelect('A', 'mouse');
      advance(1_000);

      engine.pauseForSubmit();
      advance(3_000); // Simulated failed submit network call
      engine.resumeFromSubmit();
      advance(2_000); // User keeps reviewing for 2s
      engine.pauseForSubmit();
      advance(5_000); // Final submit network latency (must NOT inflate active or away time)

      const q11 = engine.finalizePaper({ Q11: 'A' }).perQuestion[0];
      assert.equal(q11.timing.totalActiveSec, 13);
      assert.equal(q11.timing.awaySec, 0);
      assert.equal(q11.timing.commitLatencySec, 3);
    } finally {
      engine.destroy();
    }
  });
});

test('attachment helpers enrich GradedQuizResult, MistakesDrillResult, and MistakeBookmarkItem', () => {
  withFakePerfClock((advance) => {
    const engine = new BehavioralTelemetryEngine();
    try {
      engine.startPaper({ id: 'GS-D1-Q1', wordCount: 20, expectedTimeSec: 50 });
      advance(9_000);
      engine.onOptionSelect('A', 'mouse');
      advance(1_000);
      const mockReview: QuestionReviewItem = {
        questionId: 'GS-D1-Q1',
        order: 1,
        subject: 'general-science',
        subtopic: 'Physics',
        topic: 'Optics',
        difficulty: 'Basic',
        difficultyTier: 'Easy',
        sourceClassification: 'Exact PYQ',
        sourceYear: 2022,
        pyqYear: 2022,
        sourceReference: 'CAPF 2022',
        verificationStatus: 'Verified',
        referenceText: 'NCERT Class X',
        ncertRef: { class: 'Class X', subject: 'Science', chapter: 'Light' },
        stem: 'Test stem',
        options: { A: 'Opt A', B: 'Opt B', C: 'Opt C', D: 'Opt D' },
        selectedOption: 'A',
        correctOption: 'B',
        isCorrect: false,
        isUnanswered: false,
        marksAwarded: -0.67,
        explanation: 'Because B is correct.',
      };

      const answerKey = buildAnswerKeyFromReviews([mockReview]);
      assert.deepEqual(answerKey, { 'GS-D1-Q1': 'B' });
      const telemetry = engine.finalizePaper(answerKey);

      const graded: GradedQuizResult = {
        day: 1,
        totalQuestions: 1,
        attemptedCount: 1,
        correctCount: 0,
        incorrectCount: 1,
        unansweredCount: 0,
        score: -0.67,
        maxScore: 2,
        accuracyPct: 0,
        markingScheme: { correctMarks: 2, negativePenalty: 0.67, unansweredMarks: 0, label: '' },
        subjectBreakdown: [],
        topicBreakdown: [],
        reviews: [mockReview],
        gradedAt: '2026-12-20T10:00:00.000Z',
      };
      const enrichedGraded = attachTelemetryToGradedResult(graded, telemetry);
      assert.equal(enrichedGraded.telemetry?.summary.dangerousMisconceptions, 1);
      assert.equal(enrichedGraded.reviews[0].telemetry?.diagnosis, 'DANGEROUS_MISCONCEPTION');

      const drill: MistakesDrillResult = {
        totalQuestions: 1,
        attemptedCount: 1,
        correctCount: 0,
        incorrectCount: 1,
        unansweredCount: 0,
        accuracyPct: 0,
        newlyMasteredIds: [],
        stillIncorrectIds: ['GS-D1-Q1'],
        reviews: [mockReview],
        gradedAt: '2026-12-20T10:05:00.000Z',
      };
      const enrichedDrill = attachTelemetryToMistakesDrillResult(drill, telemetry);
      assert.equal(enrichedDrill.telemetry?.perQuestion.length, 1);
      assert.equal(enrichedDrill.reviews[0].telemetry?.confidence.tier, 'HIGH');

      const attempt: StoredQuizAttempt = {
        id: 'att-1',
        userId: 'local-learner',
        day: 1,
        attemptNumber: 1,
        totalQuestions: 1,
        attemptedCount: 1,
        correctCount: 0,
        incorrectCount: 1,
        unansweredCount: 0,
        score: -0.67,
        maxScore: 2,
        accuracyPct: 0,
        answers: { 'GS-D1-Q1': 'A' },
        subjectBreakdown: [],
        topicBreakdown: [],
        submittedAt: '2026-12-20T10:00:00.000Z',
        telemetry,
      };
      const mistakeItem: MistakeBookmarkItem = {
        questionId: 'GS-D1-Q1',
        day: 1,
        order: 1,
        subject: 'general-science',
        subtopic: 'Physics',
        topic: 'Optics',
        difficulty: 'Basic',
        difficultyTier: 'Easy',
        sourceClassification: 'Exact PYQ',
        sourceYear: 2022,
        pyqYear: 2022,
        sourceReference: 'CAPF 2022',
        referenceText: 'NCERT Class X',
        ncertRef: { class: 'Class X', subject: 'Science', chapter: 'Light' },
        ncertChapter: 'Class X · Light',
        stem: 'Test stem',
        options: { A: 'Opt A', B: 'Opt B', C: 'Opt C', D: 'Opt D' },
        isWrong: true,
        isActiveMistake: true,
        isMastered: false,
        isBookmarked: false,
        wrongCount: 1,
        lastSelectedOption: 'A',
        lastAttemptedAt: '2026-12-20T10:00:00.000Z',
        solutionUnlocked: true,
        correctOption: 'B',
        explanation: 'Because B is correct.',
      };
      const enrichedMistakes = attachTelemetryToMistakeItems([mistakeItem], [attempt]);
      assert.equal(enrichedMistakes[0].lastDiagnosis, 'DANGEROUS_MISCONCEPTION');
      assert.ok((enrichedMistakes[0].lastConfidenceScore ?? 0) >= 72);
    } finally {
      engine.destroy();
    }
  });
});

test('snapshotReport is non-destructive while paused and allows resumeFromSubmit cleanly', () => {
  withFakePerfClock((advance) => {
    const engine = new BehavioralTelemetryEngine();
    try {
      engine.startPaper({ id: 'Q-SNAP', wordCount: 20, expectedTimeSec: 50 });
      advance(8_000);
      engine.onOptionSelect('A', 'mouse');
      advance(1_000);
      engine.pauseForSubmit();

      const snap = engine.snapshotReport();
      assert.equal(snap.perQuestion.length, 1);
      assert.equal(snap.perQuestion[0].timing.totalActiveSec, 9);

      // Simulate server error + continued review
      advance(4_000);
      engine.resumeFromSubmit();
      advance(3_000);
      const finalReport = engine.finalizePaper({ 'Q-SNAP': 'A' });
      assert.equal(finalReport.perQuestion[0].timing.totalActiveSec, 12);
    } finally {
      engine.destroy();
    }
  });
});

test('computeAuthoritativePaperTelemetry recomputes diagnoses, overrides spoofed values, and builds sectionTiming', () => {
  withFakePerfClock((advance) => {
    const engine = new BehavioralTelemetryEngine();
    try {
      engine.startPaper({ id: 'GS-Q1', wordCount: 24, expectedTimeSec: 40 });
      advance(12_000);
      engine.onOptionSelect('A', 'mouse');
      advance(1_000);

      engine.enterQuestion({ id: 'PO-Q1', wordCount: 24, expectedTimeSec: 50 });
      advance(20_000);
      engine.onOptionSelect('C', 'mouse');
      advance(1_000);

      const clientSnapshot = engine.snapshotReport();
      // Attempt to spoof diagnosis & final option on the client payload
      clientSnapshot.perQuestion[0].diagnosis = 'CONFIDENT_MASTERY';
      clientSnapshot.perQuestion[0].behavior.finalSelectedOption = 'B';

      const questions = [
        {
          id: 'GS-Q1',
          subject: 'general-science' as const,
          correctOption: 'B' as const,
          expectedTimeSec: 40,
          stem: 'Which law relates force and acceleration in classical mechanics?',
          options: { A: 'First law', B: 'Second law', C: 'Third law', D: 'Gravitation' },
        },
        {
          id: 'PO-Q1',
          subject: 'polity-economy' as const,
          correctOption: 'C' as const,
          expectedTimeSec: 50,
          stem: 'Which Constitutional Article defines Money Bills in India?',
          options: { A: 'Article 108', B: 'Article 109', C: 'Article 110', D: 'Article 112' },
        },
        {
          id: 'PO-Q2',
          subject: 'polity-economy' as const,
          correctOption: 'D' as const,
          expectedTimeSec: 60,
          stem: 'Unvisited question skipped entirely during session.',
          options: { A: 'One', B: 'Two', C: 'Three', D: 'Four' },
        },
      ];

      const verified = computeAuthoritativePaperTelemetry(
        questions,
        clientSnapshot,
        { 'GS-Q1': 'A', 'PO-Q1': 'C', 'PO-Q2': null },
        '2026-12-20T12:00:00.000Z'
      );

      assert.equal(verified.serverVerified, true);
      assert.equal(verified.computedAt, '2026-12-20T12:00:00.000Z');
      assert.equal(verified.perQuestion.length, 3);

      // Spoofed GS-Q1 must be authoritatively reclassified as DANGEROUS_MISCONCEPTION
      assert.equal(verified.perQuestion[0].behavior.finalSelectedOption, 'A');
      assert.equal(verified.perQuestion[0].diagnosis, 'DANGEROUS_MISCONCEPTION');
      assert.equal(verified.perQuestion[1].diagnosis, 'CONFIDENT_MASTERY');
      assert.equal(verified.perQuestion[2].diagnosis, 'SMART_STRATEGIC_SKIP');

      // Session timing totals match active seconds across all questions
      assert.equal(verified.sessionTiming?.totalActiveSec, 34);
      assert.equal(verified.sessionTiming?.expectedTotalSec, 150);
      assert.equal(verified.sessionTiming?.avgActiveSecPerQ, 11.33);
      assert.equal(verified.sessionTiming?.fastestQuestionSec, 13);
      assert.equal(verified.sessionTiming?.slowestQuestionSec, 21);

      // Section timing groups cleanly by subject
      assert.equal(verified.sectionTiming?.length, 2);
      const gs = verified.sectionTiming?.find((s) => s.subject === 'general-science');
      const po = verified.sectionTiming?.find((s) => s.subject === 'polity-economy');
      assert.equal(gs?.questionCount, 1);
      assert.equal(gs?.totalActiveSec, 13);
      assert.equal(gs?.expectedTotalSec, 40);
      assert.equal(po?.questionCount, 2);
      assert.equal(po?.attemptedCount, 1);
      assert.equal(po?.skippedCount, 1);
      assert.equal(po?.totalActiveSec, 21);
      assert.equal(po?.expectedTotalSec, 110);
      assert.equal(verified.summary.dangerousMisconceptions, 1);
      assert.equal(verified.summary.smartSkips, 1);
    } finally {
      engine.destroy();
    }
  });
});

test('formatDurationSec and getDiagnosisMeta format durations and labels clearly', () => {
  assert.equal(formatDurationSec(0), '0s');
  assert.equal(formatDurationSec(4.26), '4.3s');
  assert.equal(formatDurationSec(42.4), '42s');
  assert.equal(formatDurationSec(125), '2m 05s');
  assert.equal(formatDurationSec(3660), '1h 01m');

  const meta = getDiagnosisMeta('OVERTHINKING_SABOTAGE');
  assert.equal(meta?.tone, 'negative');
  assert.equal(meta?.label, 'Overthinking Switch');
  assert.equal(getDiagnosisMeta(undefined), null);
});

