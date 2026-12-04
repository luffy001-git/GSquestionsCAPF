import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CAPF_CORRECT_MARKS,
  CAPF_NEGATIVE_PENALTY,
  auditQuestionBank,
  calculateCurrentStreak,
  computeUserProgress,
  gradeSession,
  round2,
  stripQuestionForClient,
} from './scoring';
import {
  ALL_VERIFIED_QUESTIONS,
  getBankSummary,
  getFiftyDayBlueprints,
  getQuestionsForDay,
} from '../data/questions/index';
import type { OptionKey, StoredQuizAttempt } from '../types/quiz';

test('verified question bank passes full academic & structural audit with zero defects', () => {
  const report = auditQuestionBank(ALL_VERIFIED_QUESTIONS);
  assert.equal(report.totalQuestions, 200, 'Expected 200 verified questions across Days 1–10');
  assert.equal(report.verifiedCount, 200);
  assert.deepEqual(report.duplicateIds, []);
  assert.deepEqual(report.duplicateStems, []);
  assert.deepEqual(report.invalidScopeIds, []);
  assert.deepEqual(report.difficultyCurveIssues, []);
  assert.deepEqual(report.optionIssues, []);
  assert.deepEqual(report.pyqCitationIssues, []);
  assert.deepEqual(report.incompleteReadyDays, []);
  assert.equal(report.isClean, true);
});

test('all 50 daily blueprints exist and Days 1–10 each have exactly 20 balanced questions', () => {
  const blueprints = getFiftyDayBlueprints();
  assert.equal(blueprints.length, 50);

  for (let day = 1; day <= 10; day += 1) {
    const qs = getQuestionsForDay(day);
    assert.equal(qs.length, 20, `Day ${day} must have 20 questions`);
    const subjects = new Set(qs.map((q) => q.subject));
    assert.ok(subjects.size >= 4, `Day ${day} must balance at least 4 General Science subjects`);
  }

  for (let day = 11; day <= 50; day += 1) {
    const bp = blueprints[day - 1];
    assert.equal(bp.status, 'Pending Audit');
    assert.equal(bp.verifiedCount, 0);
    assert.equal(bp.totalSlots, 20);
  }
});

test('stripQuestionForClient never leaks correctOption or explanation before submission', () => {
  const q = getQuestionsForDay(1)[0];
  const pub = stripQuestionForClient(q) as unknown as Record<string, unknown>;
  assert.equal('correctOption' in pub, false);
  assert.equal('explanation' in pub, false);
  assert.equal('audit' in pub, false);
  assert.equal(pub.id, q.id);
});

test('official UPSC CAPF Paper-I marking scheme (+2 / -0.67 / 0) calculates accurately', () => {
  const day1 = getQuestionsForDay(1);
  const answers: Record<string, OptionKey | null> = {};

  // 12 correct, 3 incorrect, 5 unanswered
  day1.forEach((q, idx) => {
    if (idx < 12) {
      answers[q.id] = q.correctOption;
    } else if (idx < 15) {
      const wrong = (['A', 'B', 'C', 'D'] as OptionKey[]).find((k) => k !== q.correctOption)!;
      answers[q.id] = wrong;
    } else {
      answers[q.id] = null;
    }
  });

  const graded = gradeSession(day1, answers, '2026-12-03T10:00:00.000Z');
  const expectedScore = round2(12 * CAPF_CORRECT_MARKS - 3 * CAPF_NEGATIVE_PENALTY); // 24 - 2 = 22.00
  assert.equal(graded.correctCount, 12);
  assert.equal(graded.incorrectCount, 3);
  assert.equal(graded.unansweredCount, 5);
  assert.equal(graded.attemptedCount, 15);
  assert.equal(graded.score, expectedScore);
  assert.equal(graded.maxScore, 40);
  assert.equal(graded.accuracyPct, 80);
  assert.equal(graded.reviews.length, 20);
});

test('historical retakes are preserved separately without overwriting original attempt', () => {
  const day1 = getQuestionsForDay(1);
  const firstAnswers: Record<string, OptionKey | null> = {};
  const secondAnswers: Record<string, OptionKey | null> = {};
  day1.forEach((q, idx) => {
    firstAnswers[q.id] = idx < 10 ? q.correctOption : null;
    secondAnswers[q.id] = idx < 18 ? q.correctOption : null;
  });

  const g1 = gradeSession(day1, firstAnswers, '2026-12-02T09:00:00.000Z');
  const g2 = gradeSession(day1, secondAnswers, '2026-12-03T09:00:00.000Z');

  const attempts: StoredQuizAttempt[] = [
    {
      id: 'att-1',
      userId: 'u1',
      day: 1,
      attemptNumber: 1,
      totalQuestions: g1.totalQuestions,
      attemptedCount: g1.attemptedCount,
      correctCount: g1.correctCount,
      incorrectCount: g1.incorrectCount,
      unansweredCount: g1.unansweredCount,
      score: g1.score,
      maxScore: g1.maxScore,
      accuracyPct: g1.accuracyPct,
      answers: firstAnswers,
      subjectBreakdown: g1.subjectBreakdown,
      topicBreakdown: g1.topicBreakdown,
      submittedAt: '2026-12-02T09:00:00.000Z',
    },
    {
      id: 'att-2',
      userId: 'u1',
      day: 1,
      attemptNumber: 2,
      totalQuestions: g2.totalQuestions,
      attemptedCount: g2.attemptedCount,
      correctCount: g2.correctCount,
      incorrectCount: g2.incorrectCount,
      unansweredCount: g2.unansweredCount,
      score: g2.score,
      maxScore: g2.maxScore,
      accuracyPct: g2.accuracyPct,
      answers: secondAnswers,
      subjectBreakdown: g2.subjectBreakdown,
      topicBreakdown: g2.topicBreakdown,
      submittedAt: '2026-12-03T09:00:00.000Z',
    },
  ];

  const metrics = computeUserProgress(attempts, {}, 50, '2026-12-03T12:00:00.000Z');
  assert.equal(metrics.totalAttempts, 2);
  assert.equal(metrics.completedDaysCount, 1);
  assert.equal(metrics.daySummaries[1].attemptCount, 2);
  assert.equal(metrics.daySummaries[1].firstAttempt?.score, 20);
  assert.equal(metrics.daySummaries[1].latestAttempt?.score, 36);
  assert.equal(metrics.daySummaries[1].bestScore, 36);
  assert.equal(metrics.currentStreakDays, 2);
  assert.equal(metrics.totalStudyDays, 2);
});

test('streak resets to 0 if no study occurred today or yesterday', () => {
  assert.equal(
    calculateCurrentStreak(['2026-11-28', '2026-11-29'], '2026-12-03T12:00:00.000Z'),
    0
  );
  assert.equal(
    calculateCurrentStreak(['2026-12-01', '2026-12-02'], '2026-12-03T12:00:00.000Z'),
    2
  );
});

test('bank summary reports honest verified vs pending counts without fake completion', () => {
  const summary = getBankSummary();
  assert.equal(summary.totalTargetSlots, 1000);
  assert.equal(summary.verifiedQuestionsCount, 200);
  assert.equal(summary.pendingSlotsCount, 800);
  assert.equal(summary.readyDaysCount, 10);
  assert.equal(summary.pendingDaysCount, 40);
  assert.ok(summary.bySourceClassification['Exact PYQ'] >= 8);
});
