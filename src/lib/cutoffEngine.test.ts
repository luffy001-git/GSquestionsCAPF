import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  DIFFICULTY_CUTOFF_PARAMS,
  computeCutoffSummary,
  computeQuestionCutoff,
  computeTestCutoffs,
  computeTotalCutoff,
  getQuestionCutoff,
} from './cutoffEngine';
import {
  aggregateMistakesAndBookmarks,
  gradeMistakesDrillSession,
} from './mistakesLogic';
import {
  CAPF_CORRECT_MARKS,
  CAPF_NEGATIVE_PENALTY,
  CDS_ENGLISH_CORRECT_MARKS,
  CDS_ENGLISH_NEGATIVE_PENALTY,
  auditQuestionBank,
  gradeSession,
  stripQuestionForClient,
} from './scoring';
import {
  ALL_VERIFIED_QUESTIONS,
  getBankSummary,
  getQuestionsForSubjectDay,
} from '../data/questions';
import {
  CDS_ENGLISH_QUESTIONS,
  getCdsEnglishQuestionsForDay,
} from '../data/cds/cdsEnglishBank';

describe('Rule 5 Cutoff Engine', () => {
  it('computes exact CAPF Paper-I per-question cutoffs for difficulty levels 1–5', () => {
    assert.equal(computeQuestionCutoff(1, CAPF_CORRECT_MARKS, CAPF_NEGATIVE_PENALTY), 1.57);
    assert.equal(computeQuestionCutoff(2, CAPF_CORRECT_MARKS, CAPF_NEGATIVE_PENALTY), 1.19);
    assert.equal(computeQuestionCutoff(3, CAPF_CORRECT_MARKS, CAPF_NEGATIVE_PENALTY), 0.79);
    assert.equal(computeQuestionCutoff(4, CAPF_CORRECT_MARKS, CAPF_NEGATIVE_PENALTY), 0.37);
    assert.equal(computeQuestionCutoff(5, CAPF_CORRECT_MARKS, CAPF_NEGATIVE_PENALTY), 0.06);
  });

  it('computes exact CDS English per-question cutoffs for difficulty levels 1–5', () => {
    assert.equal(
      computeQuestionCutoff(1, CDS_ENGLISH_CORRECT_MARKS, CDS_ENGLISH_NEGATIVE_PENALTY),
      0.65
    );
    assert.equal(
      computeQuestionCutoff(2, CDS_ENGLISH_CORRECT_MARKS, CDS_ENGLISH_NEGATIVE_PENALTY),
      0.5
    );
    assert.equal(
      computeQuestionCutoff(3, CDS_ENGLISH_CORRECT_MARKS, CDS_ENGLISH_NEGATIVE_PENALTY),
      0.33
    );
    assert.equal(
      computeQuestionCutoff(4, CDS_ENGLISH_CORRECT_MARKS, CDS_ENGLISH_NEGATIVE_PENALTY),
      0.15
    );
    assert.equal(
      computeQuestionCutoff(5, CDS_ENGLISH_CORRECT_MARKS, CDS_ENGLISH_NEGATIVE_PENALTY),
      0.02
    );
  });

  it('computes exact cutoffs when negative marking N = 0', () => {
    assert.equal(computeQuestionCutoff(1, 2, 0), 1.67);
    assert.equal(computeQuestionCutoff(2, 2, 0), 1.37);
    assert.equal(computeQuestionCutoff(3, 2, 0), 1.04);
    assert.equal(computeQuestionCutoff(4, 2, 0), 0.69);
    assert.equal(computeQuestionCutoff(5, 2, 0), 0.39);
  });

  it('recalculates liveCutoff and finalCutoff dynamically for active subsets', () => {
    const day1 = getQuestionsForSubjectDay('general-science', 1);
    const activeIds = new Set(day1.slice(0, 5).map((q) => q.id));

    const summary = computeCutoffSummary(
      day1,
      CAPF_CORRECT_MARKS,
      CAPF_NEGATIVE_PENALTY,
      activeIds
    );
    assert.equal(summary.activeQuestionCount, 5);
    assert.equal(summary.liveCutoff, 1.85);
    assert.equal(summary.finalCutoff, 5.23);
    assert.equal(summary.maxScore, 40);
    assert.equal(
      computeTotalCutoff(day1.slice(0, 5), CAPF_CORRECT_MARKS, CAPF_NEGATIVE_PENALTY),
      1.85
    );
  });

  it('annotates all 5,000 CAPF Paper-I questions with exact 65% L4 / 35% L5 distribution', () => {
    assert.equal(ALL_VERIFIED_QUESTIONS.length, 5000);
    const lCounts: Record<number, number> = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };

    for (const q of ALL_VERIFIED_QUESTIONS) {
      assert.ok(q.difficultyLevel === 4 || q.difficultyLevel === 5, `${q.id} level invalid`);
      assert.equal(q.cutoffWeight, DIFFICULTY_CUTOFF_PARAMS[q.difficultyLevel].a);
      assert.equal(
        q.questionCutoff,
        computeQuestionCutoff(q.difficultyLevel, CAPF_CORRECT_MARKS, CAPF_NEGATIVE_PENALTY)
      );
      assert.ok(typeof q.sourceRef === 'string' && q.sourceRef.trim().length > 0);
      assert.ok(
        q.explanation.trim().length >= 40,
        `${q.id} explanation too short: ${q.explanation.length}`
      );
      const opts = [q.options.A, q.options.B, q.options.C, q.options.D].join(' ').toLowerCase();
      assert.ok(!opts.includes('all of the above'), `${q.id} has All of the above`);
      assert.ok(!opts.includes('none of the above'), `${q.id} has None of the above`);
      lCounts[q.difficultyLevel] += 1;
    }

    assert.equal(lCounts[1], 0);
    assert.equal(lCounts[2], 0);
    assert.equal(lCounts[3], 0);
    assert.equal(lCounts[4], 3250);
    assert.equal(lCounts[5], 1750);

    const bankAudit = auditQuestionBank(ALL_VERIFIED_QUESTIONS);
    assert.equal(bankAudit.isClean, true);

    const bankSummary = getBankSummary();
    assert.ok(bankSummary.cutoffSummary);
    assert.equal(bankSummary.cutoffSummary.byDifficultyLevel[4], 3250);
    assert.equal(bankSummary.cutoffSummary.byDifficultyLevel[5], 1750);
    assert.equal(bankSummary.cutoffSummary.capfSessionCutoffAvg, 5.23);
    assert.equal(bankSummary.cutoffSummary.totalBankCutoff, 1307.5);
  });

  it('annotates all 1,000 CDS English questions with exact 65% L4 / 35% L5 distribution and no short explanations', () => {
    assert.equal(CDS_ENGLISH_QUESTIONS.length, 1000);
    const lCounts: Record<number, number> = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };

    for (const q of CDS_ENGLISH_QUESTIONS) {
      assert.ok(q.difficultyLevel === 4 || q.difficultyLevel === 5, `${q.id} level invalid`);
      assert.equal(q.cutoffWeight, DIFFICULTY_CUTOFF_PARAMS[q.difficultyLevel].a);
      assert.equal(
        q.questionCutoff,
        computeQuestionCutoff(
          q.difficultyLevel,
          CDS_ENGLISH_CORRECT_MARKS,
          CDS_ENGLISH_NEGATIVE_PENALTY
        )
      );
      assert.ok(typeof q.sourceRef === 'string' && q.sourceRef.trim().length > 0);
      assert.ok(
        q.explanation.trim().length >= 40,
        `${q.id} explanation too short (${q.explanation.length}): ${q.explanation}`
      );
      lCounts[q.difficultyLevel] += 1;
    }

    assert.equal(lCounts[4], 650);
    assert.equal(lCounts[5], 350);

    const cdsAudit = auditQuestionBank(CDS_ENGLISH_QUESTIONS);
    assert.equal(cdsAudit.isClean, true);
  });

  it('preserves cutoff fields in stripQuestionForClient without leaking answer keys', () => {
    const q = getQuestionsForSubjectDay('polity-economy', 1)[0];
    const pub = stripQuestionForClient(q);
    assert.equal(pub.difficultyLevel, q.difficultyLevel);
    assert.equal(pub.questionCutoff, q.questionCutoff);
    assert.equal(pub.cutoffWeight, q.cutoffWeight);
    assert.equal(pub.sourceRef, q.sourceRef);
    assert.equal('correctOption' in pub, false);
    assert.equal('explanation' in pub, false);
    assert.equal('audit' in pub, false);
  });

  it('populates liveCutoff, finalCutoff, and cutoffSummary in gradeSession for both CAPF and CDS', () => {
    const capfDay = getQuestionsForSubjectDay('history', 1);
    const capfResult = gradeSession(capfDay, { [capfDay[0].id]: capfDay[0].correctOption });
    assert.equal(capfResult.finalCutoff, 5.23);
    assert.equal(capfResult.liveCutoff, 5.23);
    assert.equal(capfResult.cutoffSummary?.byDifficultyLevel[4], 13);
    assert.equal(capfResult.cutoffSummary?.byDifficultyLevel[5], 7);
    assert.equal(capfResult.reviews[0].difficultyLevel, 4);
    assert.equal(capfResult.reviews[0].questionCutoff, 0.37);

    const cdsDay = getCdsEnglishQuestionsForDay(1);
    const cdsResult = gradeSession(cdsDay, { [cdsDay[0].id]: cdsDay[0].correctOption }, undefined, {
      examId: 'cds',
      practiceSubject: 'cds-english',
    });
    assert.equal(cdsResult.finalCutoff, 2.09);
    assert.equal(cdsResult.liveCutoff, 2.09);
    assert.equal(cdsResult.cutoffSummary?.byDifficultyLevel[4], 13);
    assert.equal(cdsResult.cutoffSummary?.byDifficultyLevel[5], 7);
    assert.equal(cdsResult.reviews[0].questionCutoff, 0.15);
    assert.equal(cdsResult.cutoffPercent, 12.5);
    assert.equal(cdsResult.reviews[cdsResult.reviews.length - 1].cumulativeCutoff, 2.09);
    assert.equal(capfResult.cutoffPercent, 13.1);
    assert.equal(capfResult.reviews[capfResult.reviews.length - 1].cumulativeCutoff, 5.23);
  });

  it('implements exact getQuestionCutoff and computeTestCutoffs API with negative clamping and running totals', () => {
    // Default args (+1, 0 negative)
    assert.equal(getQuestionCutoff(1), 0.83);
    assert.equal(getQuestionCutoff(3), 0.52);
    assert.equal(getQuestionCutoff(5), 0.2);

    // Clamps extreme negative expected score to 0
    assert.equal(getQuestionCutoff(5, 1, 1), 0);

    // Standalone numeric difficulty array
    const simpleSet = computeTestCutoffs(
      [{ difficulty: 1 as const }, { difficulty: 4 as const }, { difficulty: 5 as const }],
      2,
      2 / 3
    );
    assert.equal(simpleSet.perQuestion.length, 3);
    assert.deepEqual(
      simpleSet.perQuestion.map((p) => p.questionCutoff),
      [1.57, 0.37, 0.06]
    );
    assert.deepEqual(
      simpleSet.perQuestion.map((p) => p.cumulativeCutoffAtThisQuestion),
      [1.57, 1.94, 2]
    );
    assert.equal(simpleSet.totalCutoff, 2);
    assert.equal(simpleSet.maxMarks, 6);
    assert.equal(simpleSet.cutoffPercent, 33.3);
  });

  it('propagates cutoff fields across mistakes/bookmarks aggregation and drill grading', () => {
    const capfQ = getQuestionsForSubjectDay('general-science', 1)[0];
    const cdsQ = getCdsEnglishQuestionsForDay(1)[0];
    const wrongCapf = capfQ.correctOption === 'A' ? 'B' : 'A';
    const wrongCds = cdsQ.correctOption === 'A' ? 'B' : 'A';

    const items = aggregateMistakesAndBookmarks(
      [capfQ, cdsQ],
      [
        {
          day: 1,
          answers: { [capfQ.id]: wrongCapf, [cdsQ.id]: wrongCds },
          submittedAt: '2026-12-20T10:00:00.000Z',
        },
      ],
      { bookmarkedIds: [], masteredMistakeIds: [], masteredAt: {} }
    );
    assert.equal(items.length, 2);
    for (const item of items) {
      assert.ok(item.difficultyLevel === 4 || item.difficultyLevel === 5);
      assert.ok(typeof item.questionCutoff === 'number' && item.questionCutoff > 0);
      assert.ok(typeof item.cutoffWeight === 'number' && item.cutoffWeight > 0);
      assert.ok(typeof item.sourceRef === 'string' && item.sourceRef.length > 0);
    }

    const drill = gradeMistakesDrillSession([capfQ, cdsQ], {
      [capfQ.id]: capfQ.correctOption,
      [cdsQ.id]: cdsQ.correctOption,
    });
    assert.equal(drill.reviews[0].questionCutoff, 0.37);
    assert.equal(drill.reviews[0].cumulativeCutoff, 0.37);
    assert.equal(drill.reviews[1].questionCutoff, 0.15);
    assert.equal(drill.reviews[1].cumulativeCutoff, 0.52);
  });
});
