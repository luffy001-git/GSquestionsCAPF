import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CDS_ENGLISH_BLUEPRINTS,
  CDS_ENGLISH_QUESTIONS,
  getCdsEnglishQuestionsForDay,
} from '../data/cds/cdsEnglishBank';
import {
  PAPER_TWO_COMPONENTS,
  PAPER_TWO_GRAMMAR_ITEMS,
  PAPER_TWO_PROMPTS,
} from '../data/capfPaper2/paper2Data';
import {
  auditQuestionBank,
  computeUserProgress,
  gradeSession,
} from './scoring';
import type { OptionKey, StoredQuizAttempt } from '../types/quiz';

test('CDS English bank has 1,000 unique audited questions across 50 complete days', () => {
  assert.equal(CDS_ENGLISH_QUESTIONS.length, 1000);
  assert.equal(CDS_ENGLISH_BLUEPRINTS.length, 50);

  for (let day = 1; day <= 50; day += 1) {
    const dayQs = getCdsEnglishQuestionsForDay(day);
    assert.equal(dayQs.length, 20, `CDS Day ${day} should have 20 questions`);
    for (let i = 0; i < 20; i += 1) {
      assert.equal(dayQs[i].order, i + 1);
      assert.equal(dayQs[i].subject, 'cds-english');
      assert.equal(dayQs[i].examId, 'cds');
    }
  }

  const report = auditQuestionBank(CDS_ENGLISH_QUESTIONS);
  assert.equal(report.duplicateIds.length, 0, `Duplicate IDs: ${report.duplicateIds.join(', ')}`);
  assert.equal(report.duplicateStems.length, 0, `Duplicate stems: ${report.duplicateStems.slice(0, 5).join(', ')}`);
  assert.equal(report.invalidScopeIds.length, 0);
  assert.equal(report.difficultyCurveIssues.length, 0);
  assert.equal(report.optionIssues.length, 0);
  assert.equal(report.pyqCitationIssues.length, 0);
  assert.equal(report.incompleteReadyDays.length, 0);
  assert.equal(report.isClean, true);
});

test('CDS English bank option shuffling is balanced, streak-free, and anchors fixed slot D options', () => {
  const counts: Record<OptionKey, number> = { A: 0, B: 0, C: 0, D: 0 };
  for (const q of CDS_ENGLISH_QUESTIONS) {
    counts[q.correctOption] += 1;

    if (q.questionFormat === 'spotting-error') {
      assert.equal(q.options.D.trim().toLowerCase(), 'no error', `Spotting error ${q.id} must keep No error in D`);
    }
    if (q.questionFormat === 'sentence-improvement') {
      assert.equal(
        q.options.D.trim().toLowerCase(),
        'no improvement',
        `Sentence improvement ${q.id} must keep No improvement in D`
      );
    }
  }

  // Every option key should be genuinely well-represented across 1,000 questions
  for (const key of ['A', 'B', 'C', 'D'] as const) {
    assert.ok(counts[key] >= 180 && counts[key] <= 320, `Option ${key} count ${counts[key]} out of balanced range`);
  }

  // Verify no 3+ identical consecutive answers within any single day
  for (let day = 1; day <= 50; day += 1) {
    const dayQs = getCdsEnglishQuestionsForDay(day);
    let streak = 1;
    for (let i = 1; i < dayQs.length; i += 1) {
      if (dayQs[i].correctOption === dayQs[i - 1].correctOption) {
        streak += 1;
        assert.ok(streak < 3, `CDS Day ${day} has 3+ consecutive ${dayQs[i].correctOption} answers ending at Q${i + 1}`);
      } else {
        streak = 1;
      }
    }
  }

  // Blind guessing any single option key across all 1,000 questions yields near-zero expected score
  for (const guess of ['A', 'B', 'C', 'D'] as const) {
    const answers = Object.fromEntries(CDS_ENGLISH_QUESTIONS.map((q) => [q.id, guess]));
    const result = gradeSession(CDS_ENGLISH_QUESTIONS, answers, '2026-04-01T00:00:00.000Z', {
      examId: 'cds',
      practiceSubject: 'cds-english',
    });
    assert.ok(
      result.projectedPaperScore !== undefined && Math.abs(result.projectedPaperScore) < 12,
      `Blind guessing ${guess} gave projected score ${result.projectedPaperScore}, expected near 0`
    );
  }
});

test('gradeSession applies official UPSC CDS English marking (+100/120, -100/360, 0) and 100-mark projection', () => {
  const day1 = getCdsEnglishQuestionsForDay(1);

  // 20/20 correct -> 16.67 / 16.67, projected 100 / 100
  const allCorrect = Object.fromEntries(day1.map((q) => [q.id, q.correctOption]));
  const perfect = gradeSession(day1, allCorrect, '2026-04-01T10:00:00.000Z', {
    examId: 'cds',
    practiceSubject: 'cds-english',
  });
  assert.equal(perfect.examId, 'cds');
  assert.equal(perfect.correctCount, 20);
  assert.equal(perfect.score, 16.67);
  assert.equal(perfect.maxScore, 16.67);
  assert.equal(perfect.projectedPaperScore, 100);
  assert.equal(perfect.projectedMaxScore, 100);

  // 3 correct (+2.50) + 9 incorrect (-2.50) + 8 skipped = 0.00 exactly
  const mixedAnswers: Record<string, OptionKey | null> = {};
  day1.forEach((q, idx) => {
    if (idx < 3) {
      mixedAnswers[q.id] = q.correctOption;
    } else if (idx < 12) {
      mixedAnswers[q.id] = q.correctOption === 'A' ? 'B' : 'A';
    } else {
      mixedAnswers[q.id] = null;
    }
  });
  const zeroNet = gradeSession(day1, mixedAnswers, '2026-04-01T10:05:00.000Z', {
    examId: 'cds',
    practiceSubject: 'cds-english',
  });
  assert.equal(zeroNet.correctCount, 3);
  assert.equal(zeroNet.incorrectCount, 9);
  assert.equal(zeroNet.unansweredCount, 8);
  assert.equal(zeroNet.score, 0);
  assert.equal(zeroNet.projectedPaperScore, 0);

  // 1 correct only -> +0.83, projected 5.00
  const oneRight = gradeSession(day1, { [day1[0].id]: day1[0].correctOption }, '2026-04-01T10:10:00.000Z', {
    examId: 'cds',
    practiceSubject: 'cds-english',
  });
  assert.equal(oneRight.score, 0.83);
  assert.equal(oneRight.projectedPaperScore, 5);

  // 1 wrong only -> -0.28, projected -1.67
  const wrongKey: OptionKey = day1[0].correctOption === 'A' ? 'B' : 'A';
  const oneWrong = gradeSession(day1, { [day1[0].id]: wrongKey }, '2026-04-01T10:15:00.000Z', {
    examId: 'cds',
    practiceSubject: 'cds-english',
  });
  assert.equal(oneWrong.score, -0.28);
  assert.equal(oneWrong.projectedPaperScore, -1.67);
});

test('computeUserProgress strictly isolates CAPF and CDS exam metrics', () => {
  const capfAttempt: StoredQuizAttempt = {
    id: 'att-general-science-d1-1',
    userId: 'test-user',
    examId: 'capf',
    day: 1,
    practiceSubject: 'general-science',
    attemptNumber: 1,
    submittedAt: '2026-04-01T08:00:00.000Z',
    totalQuestions: 20,
    attemptedCount: 20,
    correctCount: 15,
    incorrectCount: 5,
    unansweredCount: 0,
    score: 26.67,
    maxScore: 40,
    accuracyPct: 75,
    answers: {},
    subjectBreakdown: [
      { subject: 'general-science', total: 20, attempted: 20, correct: 15, incorrect: 5, unanswered: 0, accuracyPct: 75, netScore: 26.67 },
    ],
    topicBreakdown: [
      { subject: 'general-science', topic: 'Optics', attempted: 5, correct: 2, incorrect: 3, accuracyPct: 40 },
    ],
  };

  const cdsAttempt: StoredQuizAttempt = {
    id: 'att-cds-english-d1-1',
    userId: 'test-user',
    examId: 'cds',
    day: 1,
    practiceSubject: 'cds-english',
    attemptNumber: 1,
    submittedAt: '2026-04-01T09:00:00.000Z',
    totalQuestions: 20,
    attemptedCount: 20,
    correctCount: 16,
    incorrectCount: 4,
    unansweredCount: 0,
    score: 12.22,
    maxScore: 16.67,
    projectedPaperScore: 73.33,
    accuracyPct: 80,
    answers: {},
    subjectBreakdown: [
      { subject: 'cds-english', total: 20, attempted: 20, correct: 16, incorrect: 4, unanswered: 0, accuracyPct: 80, netScore: 12.22 },
    ],
    topicBreakdown: [
      { subject: 'cds-english', topic: 'Subject-Verb Agreement', attempted: 5, correct: 2, incorrect: 3, accuracyPct: 40 },
    ],
  };

  const capfProgress = computeUserProgress([capfAttempt, cdsAttempt], {}, 50, '2026-04-01T12:00:00.000Z', 'capf');
  assert.equal(capfProgress.totalAttempts, 1);
  assert.equal(capfProgress.completedDaysCount, 1);
  assert.equal(capfProgress.averageScore, 26.67);
  assert.equal(capfProgress.subjectStats.length, 5);
  assert.equal(capfProgress.weakTopics[0]?.topic, 'Optics');

  const cdsProgress = computeUserProgress([capfAttempt, cdsAttempt], {}, 50, '2026-04-01T12:00:00.000Z', 'cds');
  assert.equal(cdsProgress.totalAttempts, 1);
  assert.equal(cdsProgress.completedDaysCount, 1);
  assert.equal(cdsProgress.averageScore, 12.22);
  assert.equal(cdsProgress.subjectStats.length, 1);
  assert.equal(cdsProgress.subjectStats[0].subject, 'cds-english');
  assert.equal(cdsProgress.weakTopics[0]?.topic, 'Subject-Verb Agreement');
});

test('CAPF Paper II covers all 6 official descriptive components with rubrics and grammar checks', () => {
  const componentIds = PAPER_TWO_COMPONENTS.map((c) => c.id);
  assert.deepEqual(componentIds, ['essay', 'arguments', 'report', 'precis', 'comprehension', 'grammar']);

  for (const comp of ['essay', 'arguments', 'report', 'precis', 'comprehension'] as const) {
    const prompts = PAPER_TWO_PROMPTS.filter((p) => p.component === comp);
    const minPrompts = comp === 'comprehension' ? 1 : 2;
    assert.ok(prompts.length >= minPrompts, `Paper II component ${comp} should have at least ${minPrompts} prompt(s)`);
    for (const p of prompts) {
      assert.ok(p.modelOutline.length >= 1, `Prompt ${p.id} should have a structured model outline`);
      assert.ok(p.rubric.length >= 4, `Prompt ${p.id} should have a self-evaluation rubric`);
      if (comp === 'precis' || comp === 'comprehension') {
        assert.ok(p.passage && p.passage.length > 100, `Prompt ${p.id} requires a full source passage`);
      }
      if (comp === 'comprehension') {
        assert.ok(p.subQuestions && p.subQuestions.length === 5, `Comprehension ${p.id} requires 5 sub-questions`);
      }
    }
  }

  assert.ok(PAPER_TWO_GRAMMAR_ITEMS.length >= 12, 'Paper II grammar bank should have at least 12 interactive items');
  for (const g of PAPER_TWO_GRAMMAR_ITEMS) {
    assert.ok(g.acceptedAnswers.length >= 1, `Grammar item ${g.id} must have accepted answers`);
    assert.ok(g.modelAnswer.trim().length > 0);
    assert.ok(g.ruleNote.trim().length > 0);
  }
});
