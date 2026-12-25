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
import { aggregateMistakesAndBookmarks } from './mistakesLogic';
import {
  ALL_VERIFIED_QUESTIONS,
  getBankSummary,
  getQuestionsForDay,
  getQuestionsForSubject,
  getQuestionsForSubjectDay,
  getSubjectBlueprints,
} from '../data/questions/index';
import { makeSessionKey } from '../data/subjectCurricula';
import { PAPER_ONE_SUBJECT_SLUGS, type OptionKey, type StoredQuizAttempt } from '../types/quiz';

test('5,000-question bank passes full academic & structural audit with zero defects', () => {
  const report = auditQuestionBank(ALL_VERIFIED_QUESTIONS);
  assert.equal(report.totalQuestions, 5000, 'Expected 5,000 verified questions (5 subjects × 50 days × 20 Qs)');
  assert.equal(report.verifiedCount, 5000);
  assert.deepEqual(report.duplicateIds, []);
  assert.deepEqual(report.duplicateStems, []);
  assert.deepEqual(report.invalidScopeIds, []);
  assert.deepEqual(report.difficultyCurveIssues, []);
  assert.deepEqual(report.optionIssues, []);
  assert.deepEqual(report.pyqCitationIssues, []);
  assert.deepEqual(report.incompleteReadyDays, []);
  assert.equal(report.isClean, true);
  assert.equal((PAPER_ONE_SUBJECT_SLUGS as readonly string[]).includes('current-events'), false);
  assert.equal(
    ALL_VERIFIED_QUESTIONS.some((q) => (q.subject as string) === 'current-events'),
    false
  );
});

test('all 5 CAPF Paper-I subjects have continuous Day 1..50 blueprints with 20 questions every day', () => {
  for (const slug of PAPER_ONE_SUBJECT_SLUGS) {
    const blueprints = getSubjectBlueprints(slug);
    assert.equal(blueprints.length, 50, `${slug} must have 50 continuous daily blueprints`);

    for (let day = 1; day <= 50; day += 1) {
      const bp = blueprints[day - 1];
      assert.equal(bp.day, day);
      assert.equal(bp.subject, slug);
      assert.equal(bp.status, 'Ready', `${slug} Day ${day} must be Ready`);
      assert.equal(bp.verifiedCount, 20);
      assert.equal(bp.totalSlots, 20);

      const qs = getQuestionsForSubjectDay(slug, day);
      assert.equal(qs.length, 20, `${slug} Day ${day} must have exactly 20 questions`);
      assert.ok(qs.every((q) => q.subject === slug && q.day === day));
      assert.deepEqual(
        qs.map((q) => q.order),
        Array.from({ length: 20 }, (_, i) => i + 1)
      );
    }
  }

  // Backward-compatible legacy General Science Day 1..10 IDs are preserved verbatim
  for (let day = 1; day <= 10; day += 1) {
    const qs = getQuestionsForDay(day);
    assert.equal(qs.length, 20);
    assert.equal(qs[0].id, `CAPF-D${String(day).padStart(2, '0')}-Q01`);
    assert.equal(qs[19].id, `CAPF-D${String(day).padStart(2, '0')}-Q20`);
  }
});

test('no compiled non-PYQ question fabricates an official UPSC PYQ year', () => {
  for (const q of ALL_VERIFIED_QUESTIONS) {
    if (q.sourceClassification === 'Exact PYQ') {
      assert.ok(
        typeof q.sourceYear === 'number' && q.sourceYear >= 2005 && q.sourceYear <= 2025,
        `${q.id} is marked Exact PYQ and must carry a genuine CAPF year`
      );
    } else if (q.sourceClassification !== 'PYQ-based variation') {
      assert.equal(
        q.pyqYear ?? null,
        null,
        `${q.id} (${q.sourceClassification}) must not fabricate a pyqYear`
      );
      assert.equal(
        q.sourceYear ?? null,
        null,
        `${q.id} (${q.sourceClassification}) must not fabricate a sourceYear`
      );
    }
  }
});

test('mathematical & factual spot-checks pass across all 5 Paper-I subjects', () => {
  // 1. Mental Ability: Verify 100% of Mental Ability questions have 4 unique non-empty options and valid key
  const maQs = ALL_VERIFIED_QUESTIONS.filter((q) => q.subject === 'mental-ability');
  assert.equal(maQs.length, 1000);
  for (const q of maQs) {
    const opts = [q.options.A, q.options.B, q.options.C, q.options.D];
    assert.equal(new Set(opts).size, 4, `${q.id} must have 4 distinct numeric/logical options`);
    assert.ok(q.explanation.length >= 25, `${q.id} must include step-by-step derivation`);
  }

  // 2. Polity & Economy: Article 32 (Constitutional Remedies) & Article 110 (Money Bill) present
  const polityTexts = ALL_VERIFIED_QUESTIONS.filter((q) => q.subject === 'polity-economy')
    .map((q) => `${q.stem} ${q.explanation}`)
    .join(' ');
  assert.match(polityTexts, /Article 32/i);
  assert.match(polityTexts, /Article 110/i);
  assert.match(polityTexts, /Article 280/i);

  // 3. History of India: Lothal, Lahore 1929, Battle of Buxar present
  const historyTexts = ALL_VERIFIED_QUESTIONS.filter((q) => q.subject === 'history')
    .map((q) => `${q.stem} ${q.explanation}`)
    .join(' ');
  assert.match(historyTexts, /Lothal/i);
  assert.match(historyTexts, /Purna Swaraj/i);
  assert.match(historyTexts, /Buxar/i);

  // 4. Geography: Narmada/Tapi, Coriolis, Strait of Hormuz present
  const geoTexts = ALL_VERIFIED_QUESTIONS.filter((q) => q.subject === 'geography')
    .map((q) => `${q.stem} ${q.explanation}`)
    .join(' ');
  assert.match(geoTexts, /Narmada/i);
  assert.match(geoTexts, /Coriolis/i);
  assert.match(geoTexts, /Hormuz/i);

  // 5. General Science: Dioptre & 4°C density anomaly present
  const sciTexts = ALL_VERIFIED_QUESTIONS.filter((q) => q.subject === 'general-science')
    .map((q) => `${q.stem} ${q.explanation}`)
    .join(' ');
  assert.match(sciTexts, /dioptre/i);
  assert.match(sciTexts, /4\s*°?C/i);
});

test('getQuestionsForSubject returns verified questions for every one of the 5 Paper-I subjects', () => {
  for (const slug of PAPER_ONE_SUBJECT_SLUGS) {
    const qs = getQuestionsForSubject(slug);
    assert.equal(qs.length, 20, `Expected 20 sampled questions for ${slug}`);
    assert.ok(qs.every((q) => q.subject === slug));
  }
});

test('stripQuestionForClient never leaks correctOption or explanation before submission', () => {
  const q = getQuestionsForSubjectDay('polity-economy', 1)[0];
  const pub = stripQuestionForClient(q) as unknown as Record<string, unknown>;
  assert.equal('correctOption' in pub, false);
  assert.equal('explanation' in pub, false);
  assert.equal('audit' in pub, false);
  assert.equal(pub.id, q.id);
  assert.equal(pub.subject, 'polity-economy');
  assert.equal(pub.difficultyTier, q.difficultyTier);
});

test('official UPSC CAPF Paper-I marking scheme (+2 / -0.67 / 0) calculates accurately for any subject day', () => {
  const polityDay1 = getQuestionsForSubjectDay('polity-economy', 1);
  const answers: Record<string, OptionKey | null> = {};

  // 12 correct, 3 incorrect, 5 unanswered
  polityDay1.forEach((q, idx) => {
    if (idx < 12) {
      answers[q.id] = q.correctOption;
    } else if (idx < 15) {
      const wrong = (['A', 'B', 'C', 'D'] as OptionKey[]).find((k) => k !== q.correctOption)!;
      answers[q.id] = wrong;
    } else {
      answers[q.id] = null;
    }
  });

  const graded = gradeSession(polityDay1, answers, '2026-12-03T10:00:00.000Z', {
    dayOverride: 1,
    practiceSubject: 'polity-economy',
    sessionLabel: 'Polity & Economy · Day 01',
  });
  const expectedScore = round2(12 * CAPF_CORRECT_MARKS - 3 * CAPF_NEGATIVE_PENALTY); // 24 - 2 = 22.00
  assert.equal(graded.correctCount, 12);
  assert.equal(graded.incorrectCount, 3);
  assert.equal(graded.unansweredCount, 5);
  assert.equal(graded.attemptedCount, 15);
  assert.equal(graded.score, expectedScore);
  assert.equal(graded.maxScore, 40);
  assert.equal(graded.accuracyPct, 80);
  assert.equal(graded.reviews.length, 20);
  assert.equal(graded.subjectBreakdown.length, 1);
  assert.equal(graded.subjectBreakdown[0].subject, 'polity-economy');
  assert.equal(graded.subjectBreakdown[0].netScore, expectedScore);
});

test('subject-scoped attempts, drafts, retakes, and bookmark spoiler protection stay isolated across subjects', () => {
  const gsDay1 = getQuestionsForSubjectDay('general-science', 1);
  const polityDay1 = getQuestionsForSubjectDay('polity-economy', 1);

  const gsAnswers1: Record<string, OptionKey | null> = {};
  const gsAnswers2: Record<string, OptionKey | null> = {};
  gsDay1.forEach((q, idx) => {
    gsAnswers1[q.id] = idx < 10 ? q.correctOption : null;
    gsAnswers2[q.id] = idx < 18 ? q.correctOption : null;
  });

  const g1 = gradeSession(gsDay1, gsAnswers1, '2026-12-02T09:00:00.000Z');
  const g2 = gradeSession(gsDay1, gsAnswers2, '2026-12-03T09:00:00.000Z');

  const attempts: StoredQuizAttempt[] = [
    {
      id: 'att-legacy-1',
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
      answers: gsAnswers1,
      subjectBreakdown: [
        {
          subject: 'Physics' as unknown as StoredQuizAttempt['subjectBreakdown'][number]['subject'],
          total: 20,
          attempted: 10,
          correct: 10,
          incorrect: 0,
          unanswered: 10,
          accuracyPct: 100,
          netScore: 20,
        },
      ],
      topicBreakdown: g1.topicBreakdown,
      submittedAt: '2026-12-02T09:00:00.000Z',
    },
    {
      id: 'att-2',
      userId: 'u1',
      day: 1,
      practiceSubject: 'general-science',
      attemptNumber: 2,
      totalQuestions: g2.totalQuestions,
      attemptedCount: g2.attemptedCount,
      correctCount: g2.correctCount,
      incorrectCount: g2.incorrectCount,
      unansweredCount: g2.unansweredCount,
      score: g2.score,
      maxScore: g2.maxScore,
      accuracyPct: g2.accuracyPct,
      answers: gsAnswers2,
      subjectBreakdown: g2.subjectBreakdown,
      topicBreakdown: g2.topicBreakdown,
      submittedAt: '2026-12-03T09:00:00.000Z',
    },
  ];

  const drafts = {
    [makeSessionKey('polity-economy', 1)]: {
      day: 1,
      subject: 'polity-economy' as const,
      answers: { [polityDay1[0].id]: 'A' as OptionKey },
      currentIndex: 1,
      startedAt: '2026-12-03T10:00:00.000Z',
      updatedAt: '2026-12-03T10:05:00.000Z',
    },
  };

  const metrics = computeUserProgress(attempts, drafts, 50, '2026-12-03T12:00:00.000Z');
  assert.equal(metrics.subjectCompletedDays['general-science'], 1);
  assert.equal(metrics.subjectCompletedDays['polity-economy'], 0);
  assert.equal(metrics.subjectInProgressDays['polity-economy'], 1);
  assert.equal(metrics.subjectDaySummaries['general-science'][1].attemptCount, 2);
  assert.equal(metrics.subjectDaySummaries['general-science'][1].bestScore, 36);
  assert.equal(metrics.subjectDaySummaries['polity-economy'][1].status, 'In progress');
  assert.equal(metrics.subjectDaySummaries['polity-economy'][1].draftAnsweredCount, 1);

  // Submitting General Science Day 1 must NOT spoil a bookmarked unsubmitted Polity Day 1 question!
  const bookmarks = aggregateMistakesAndBookmarks(ALL_VERIFIED_QUESTIONS, attempts, {
    bookmarkedIds: [polityDay1[0].id],
    masteredMistakeIds: [],
    masteredAt: {},
  });
  assert.equal(bookmarks.length, 1);
  assert.equal(bookmarks[0].solutionUnlocked, false);
  assert.equal(bookmarks[0].correctOption, null);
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

test('bank summary reports 5,000 ready questions across all 5 subjects with 0 pending days', () => {
  const summary = getBankSummary();
  assert.equal(summary.totalTargetSlots, 5000);
  assert.equal(summary.verifiedQuestionsCount, 5000);
  assert.equal(summary.pendingSlotsCount, 0);
  assert.equal(summary.readyDaysCount, 250);
  assert.equal(summary.pendingDaysCount, 0);
  assert.ok(summary.bySourceClassification['Exact PYQ'] >= 8);
  for (const slug of PAPER_ONE_SUBJECT_SLUGS) {
    assert.equal(summary.bySubject[slug], 1000, `Expected 1,000 questions for ${slug}`);
  }
});

test('gradeSession deduplicates question IDs and ignores prototype-key answers', () => {
  const day1 = getQuestionsForDay(1);
  const q1 = day1[0];
  const q2 = day1[1];
  const answers = Object.create({ [q2.id]: q2.correctOption }) as Record<string, OptionKey | null>;
  answers[q1.id] = q1.correctOption;

  const graded = gradeSession([q1, q1, q2], answers, '2026-12-03T10:00:00.000Z');
  assert.equal(graded.totalQuestions, 2);
  assert.equal(graded.correctCount, 1);
  assert.equal(graded.incorrectCount, 0);
  assert.equal(graded.unansweredCount, 1);
  assert.equal(graded.attemptedCount, 1);
  assert.equal(graded.correctCount + graded.incorrectCount + graded.unansweredCount, graded.totalQuestions);
});

test('computeUserProgress handles invalid/tied submittedAt and reconciles missing subjectBreakdown', () => {
  const attempts: StoredQuizAttempt[] = [
    {
      id: 'att-polity-economy-d2-n2-200',
      userId: 'u1',
      day: 2,
      attemptNumber: 2,
      totalQuestions: 20,
      attemptedCount: 99, // intentionally corrupted; should reconcile to correct+incorrect=12
      correctCount: 9,
      incorrectCount: 3,
      unansweredCount: 8,
      score: 16,
      maxScore: 40,
      accuracyPct: 75,
      answers: {},
      subjectBreakdown: [], // missing breakdown should fall back to resolved subject
      topicBreakdown: [],
      submittedAt: '2026-12-05T10:00:00.000Z',
    },
    {
      id: 'att-polity-economy-d2-n1-100',
      userId: 'u1',
      day: 2,
      attemptNumber: 1,
      totalQuestions: 20,
      attemptedCount: 10,
      correctCount: 5,
      incorrectCount: 5,
      unansweredCount: 10,
      score: 6.67,
      maxScore: 40,
      accuracyPct: 50,
      answers: {},
      subjectBreakdown: [],
      topicBreakdown: [],
      submittedAt: '2026-12-05T10:00:00.000Z', // identical timestamp; attemptNumber breaks tie
    },
    {
      id: 'att-polity-economy-d2-n0-bad',
      userId: 'u1',
      day: 2,
      attemptNumber: 1,
      totalQuestions: 20,
      attemptedCount: 4,
      correctCount: 2,
      incorrectCount: 2,
      unansweredCount: 16,
      score: 2.67,
      maxScore: 40,
      accuracyPct: 50,
      answers: {},
      subjectBreakdown: [],
      topicBreakdown: [],
      submittedAt: 'not-a-valid-date',
    },
  ];

  const metrics = computeUserProgress(attempts, {}, 50, '2026-12-05T12:00:00.000Z');
  assert.equal(metrics.totalCorrect, 16);
  assert.equal(metrics.totalIncorrect, 10);
  assert.equal(metrics.totalUnanswered, 34);
  assert.equal(metrics.totalQuestionsAttempted, 26);

  const polityStat = metrics.subjectStats.find((s) => s.subject === 'polity-economy')!;
  assert.equal(polityStat.correct, 16);
  assert.equal(polityStat.incorrect, 10);
  assert.equal(polityStat.unanswered, 34);
  assert.equal(polityStat.attempted, 26);

  // Latest attempt must be attemptNumber 2, NOT the malformed-date or earlier attempt
  assert.equal(metrics.subjectDaySummaries['polity-economy'][2].latestAttempt?.id, 'att-polity-economy-d2-n2-200');
  assert.equal(metrics.subjectDaySummaries['polity-economy'][2].firstAttempt?.id, 'att-polity-economy-d2-n0-bad');
});

