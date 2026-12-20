import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  THETA_BY_MODE,
  computeCutoffSummary,
  computePaperCutoffs,
  computeTestCutoffs,
  computeTotalCutoff,
  deriveQuestionPsychometrics,
  evaluateQuestionCutoff,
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

describe('Rule 5: Psychometric 3PL IRT + Time-Crunch Cutoff Engine', () => {
  it('computes exact 3PL IRT P_i, negDampener, P_wrong, rawCutoff_i, and strategyTag', () => {
    // Verify easy recall (b = -0.8, a = 1.1, c = 0.25, trap = 0.2) at theta = 1.25, CAPF (+2, -2/3)
    const easy = evaluateQuestionCutoff(
      {
        id: 'easy-1',
        irtDifficulty: -0.8,
        irtDiscrimination: 1.1,
        guessFloor: 0.25,
        trapRisk: 0.2,
        expectedTimeSec: 35,
      },
      THETA_BY_MODE.standard,
      2,
      2 / 3,
      1.0
    );
    const pEasy = 0.25 + 0.75 / (1 + Math.exp(-1.1 * (1.25 - -0.8)));
    const negDamp = 1 - 0.35 * ((2 / 3) / (2 + 2 / 3));
    const pWrongEasy = (1 - pEasy) * (0.18 + 0.42 * 0.2) * negDamp;
    const expectedEasyCutoff = Number(
      Math.max(0, pEasy * 2 - pWrongEasy * (2 / 3)).toFixed(2)
    );
    assert.equal(easy.questionCutoff, expectedEasyCutoff);
    assert.equal(easy.strategyTag, 'MUST_SOLVE');

    // Verify brutal multi-statement/calculation item (b = 1.8, a = 1.8, c = 0.1, trap = 0.85)
    const brutal = evaluateQuestionCutoff(
      {
        id: 'brutal-1',
        irtDifficulty: 1.8,
        irtDiscrimination: 1.8,
        guessFloor: 0.1,
        trapRisk: 0.85,
        expectedTimeSec: 95,
      },
      THETA_BY_MODE.standard,
      2,
      2 / 3,
      1.0
    );
    assert.equal(brutal.strategyTag, 'STRATEGIC_SKIP_TRAP');
    assert.ok(brutal.questionCutoff < easy.questionCutoff);
    assert.ok(brutal.expectedSkipPct > 0);
  });

  it('assigns SOLVE_CAREFULLY when 0.45 <= P_i < 0.72', () => {
    const mid = evaluateQuestionCutoff(
      {
        id: 'mid-1',
        irtDifficulty: 1.1,
        irtDiscrimination: 1.4,
        guessFloor: 0.15,
        trapRisk: 0.5,
        expectedTimeSec: 55,
      },
      THETA_BY_MODE.standard,
      2,
      2 / 3,
      1.0
    );
    assert.equal(mid.strategyTag, 'SOLVE_CAREFULLY');
    assert.ok(mid.expectedAccuracyPct >= 45 && mid.expectedAccuracyPct < 72);
  });

  it('applies paper-level Time Crunch Factor accurately with 0.68 floor', () => {
    const qs = [
      {
        id: 1,
        irtDifficulty: 0.0,
        irtDiscrimination: 1.4,
        guessFloor: 0.2,
        trapRisk: 0.3,
        expectedTimeSec: 50,
      },
      {
        id: 2,
        irtDifficulty: 0.5,
        irtDiscrimination: 1.4,
        guessFloor: 0.2,
        trapRisk: 0.4,
        expectedTimeSec: 50,
      },
    ];

    // Comfortable time: R = 100 / 200 = 0.50 <= 0.95 -> timeFactor = 1.0
    const relaxed = computePaperCutoffs(qs, {
      positiveMarks: 2,
      negativeMarks: 2 / 3,
      allowedDurationSec: 200,
    });
    assert.equal(relaxed.paperMetrics.timeFactor, 1);

    // Moderate crunch: R = 100 / 70 = 1.43 -> timeFactor = 1 / (1 + 0.45*(R - 0.95))
    const crunched = computePaperCutoffs(qs, {
      positiveMarks: 2,
      negativeMarks: 2 / 3,
      allowedDurationSec: 70,
    });
    assert.ok(crunched.paperMetrics.timeFactor < 1);
    assert.ok(crunched.paperMetrics.timeFactor >= 0.68);
    assert.ok(crunched.cutoffs.general < relaxed.cutoffs.general);

    // Extreme crunch: R = 100 / 20 = 5.0 -> clamped to 0.68 floor
    const extreme = computePaperCutoffs(qs, {
      positiveMarks: 2,
      negativeMarks: 2 / 3,
      allowedDurationSec: 20,
    });
    assert.equal(extreme.paperMetrics.timeFactor, 0.68);

    // Strict monotonicity across all 4 competition tiers
    assert.ok(relaxed.cutoffs.qualifying < relaxed.cutoffs.general);
    assert.ok(relaxed.cutoffs.general < relaxed.cutoffs.strictSafe);
    assert.ok(relaxed.cutoffs.strictSafe < relaxed.cutoffs.topperBenchmark);
  });

  it('blends IRT cutoff with empirical 88th-percentile cohort score via Bayesian weight w = n / (n + 25) only when n >= 5', () => {
    const qs = [
      {
        id: 'a',
        irtDifficulty: 0.2,
        irtDiscrimination: 1.4,
        guessFloor: 0.2,
        trapRisk: 0.4,
        expectedTimeSec: 50,
      },
      {
        id: 'b',
        irtDifficulty: 0.8,
        irtDiscrimination: 1.5,
        guessFloor: 0.15,
        trapRisk: 0.5,
        expectedTimeSec: 60,
      },
    ];

    // Fewer than 5 attempts -> zero empirical weight
    const underFive = computePaperCutoffs(qs, {
      positiveMarks: 2,
      negativeMarks: 2 / 3,
      allowedDurationSec: 120,
      completedAttemptScores: [1, 2, 3, 4],
    });
    assert.equal(underFive.paperMetrics.empiricalWeight, 0);
    assert.equal(underFive.cutoffs.activeCutoff, underFive.cutoffs.general);

    // 25 attempts -> w = 25 / (25 + 25) = 0.50
    const cohort = Array.from({ length: 25 }, (_, i) => (i + 1) * 0.16); // max 4.00
    const blended = computePaperCutoffs(qs, {
      positiveMarks: 2,
      negativeMarks: 2 / 3,
      allowedDurationSec: 120,
      completedAttemptScores: cohort,
      targetPercentile: 88,
    });
    assert.equal(blended.paperMetrics.empiricalWeight, 0.5);
    const p88 = cohort[Math.ceil(0.88 * 25) - 1];
    const expectedBlend = Number(
      (0.5 * blended.cutoffs.general + 0.5 * p88).toFixed(2)
    );
    assert.equal(blended.cutoffs.activeCutoff, expectedBlend);
  });

  it('annotates all 5,000 CAPF Paper-I questions with bounded 3PL psychometrics and realistic cutoffs', () => {
    assert.equal(ALL_VERIFIED_QUESTIONS.length, 5000);
    const strategyCounts = {
      MUST_SOLVE: 0,
      SOLVE_CAREFULLY: 0,
      STRATEGIC_SKIP_TRAP: 0,
    };

    for (const q of ALL_VERIFIED_QUESTIONS) {
      assert.ok(q.difficultyLevel === 4 || q.difficultyLevel === 5, `${q.id} level invalid`);
      assert.ok(
        typeof q.irtDifficulty === 'number' &&
          q.irtDifficulty >= -1.5 &&
          q.irtDifficulty <= 2.2,
        `${q.id} irtDifficulty out of bounds: ${q.irtDifficulty}`
      );
      assert.ok(
        typeof q.irtDiscrimination === 'number' &&
          q.irtDiscrimination >= 0.8 &&
          q.irtDiscrimination <= 2.2,
        `${q.id} irtDiscrimination out of bounds: ${q.irtDiscrimination}`
      );
      assert.ok(
        typeof q.guessFloor === 'number' && q.guessFloor >= 0.05 && q.guessFloor <= 0.25,
        `${q.id} guessFloor out of bounds: ${q.guessFloor}`
      );
      assert.ok(
        typeof q.trapRisk === 'number' && q.trapRisk >= 0 && q.trapRisk <= 1,
        `${q.id} trapRisk out of bounds: ${q.trapRisk}`
      );
      assert.ok(
        typeof q.expectedTimeSec === 'number' &&
          Number.isInteger(q.expectedTimeSec) &&
          q.expectedTimeSec >= 30 &&
          q.expectedTimeSec <= 110,
        `${q.id} expectedTimeSec out of bounds: ${q.expectedTimeSec}`
      );
      assert.ok(q.strategyTag && q.strategyTag in strategyCounts);
      strategyCounts[q.strategyTag] += 1;
      assert.ok(typeof q.questionCutoff === 'number' && q.questionCutoff >= 0);
      assert.ok(typeof q.sourceRef === 'string' && q.sourceRef.trim().length > 0);
      assert.ok(q.explanation.trim().length >= 40);
    }

    assert.ok(strategyCounts.MUST_SOLVE > 0);
    assert.ok(strategyCounts.SOLVE_CAREFULLY > 0);

    const bankAudit = auditQuestionBank(ALL_VERIFIED_QUESTIONS);
    assert.equal(bankAudit.isClean, true);

    const bankSummary = getBankSummary();
    assert.ok(bankSummary.cutoffSummary);
    assert.ok(
      bankSummary.cutoffSummary.capfSessionCutoffAvg >= 15 &&
        bankSummary.cutoffSummary.capfSessionCutoffAvg <= 32,
      `Expected realistic CAPF 20-Q cutoff in [15, 32], got ${bankSummary.cutoffSummary.capfSessionCutoffAvg}`
    );
  });

  it('annotates all 1,000 CDS English questions with bounded 3PL psychometrics and realistic cutoffs', () => {
    assert.equal(CDS_ENGLISH_QUESTIONS.length, 1000);
    for (const q of CDS_ENGLISH_QUESTIONS) {
      assert.ok(typeof q.irtDifficulty === 'number' && q.irtDifficulty >= -1.5 && q.irtDifficulty <= 2.2);
      assert.ok(typeof q.irtDiscrimination === 'number' && q.irtDiscrimination >= 0.8 && q.irtDiscrimination <= 2.2);
      assert.ok(typeof q.guessFloor === 'number' && q.guessFloor >= 0.05 && q.guessFloor <= 0.25);
      assert.ok(typeof q.trapRisk === 'number' && q.trapRisk >= 0 && q.trapRisk <= 1);
      assert.ok(
        typeof q.expectedTimeSec === 'number' &&
          Number.isInteger(q.expectedTimeSec) &&
          q.expectedTimeSec >= 30 &&
          q.expectedTimeSec <= 110
      );
      assert.ok(q.strategyTag === 'MUST_SOLVE' || q.strategyTag === 'SOLVE_CAREFULLY' || q.strategyTag === 'STRATEGIC_SKIP_TRAP');
      assert.ok(typeof q.questionCutoff === 'number' && q.questionCutoff >= 0);
      assert.ok(q.explanation.trim().length >= 40);
    }

    const cdsAudit = auditQuestionBank(CDS_ENGLISH_QUESTIONS);
    assert.equal(cdsAudit.isClean, true);

    const cdsDay1 = getCdsEnglishQuestionsForDay(1);
    const cdsCutoffs = computeTestCutoffs(
      cdsDay1,
      CDS_ENGLISH_CORRECT_MARKS,
      CDS_ENGLISH_NEGATIVE_PENALTY
    );
    assert.ok(
      cdsCutoffs.totalCutoff >= 6 && cdsCutoffs.totalCutoff <= 14,
      `Expected realistic CDS 20-Q cutoff in [6, 14], got ${cdsCutoffs.totalCutoff}`
    );
    assert.ok(cdsCutoffs.tiers.qualifying < cdsCutoffs.tiers.general);
    assert.ok(cdsCutoffs.tiers.general < cdsCutoffs.tiers.strictSafe);
    assert.ok(cdsCutoffs.tiers.strictSafe < cdsCutoffs.tiers.topperBenchmark);
  });

  it('preserves 3PL psychometrics in stripQuestionForClient without leaking answer keys', () => {
    const q = getQuestionsForSubjectDay('polity-economy', 1)[0];
    const pub = stripQuestionForClient(q);
    assert.equal(pub.irtDifficulty, q.irtDifficulty);
    assert.equal(pub.irtDiscrimination, q.irtDiscrimination);
    assert.equal(pub.guessFloor, q.guessFloor);
    assert.equal(pub.trapRisk, q.trapRisk);
    assert.equal(pub.expectedTimeSec, q.expectedTimeSec);
    assert.equal(pub.strategyTag, q.strategyTag);
    assert.equal(pub.questionCutoff, q.questionCutoff);
    assert.equal('correctOption' in pub, false);
    assert.equal('explanation' in pub, false);
    assert.equal('audit' in pub, false);
  });

  it('populates 3PL IRT tiers, cumulativeCutoff, and time crunch metrics in gradeSession and mistakesLogic', () => {
    const capfDay = getQuestionsForSubjectDay('history', 1);
    const activeIds = new Set(capfDay.slice(0, 5).map((q) => q.id));
    const subsetSummary = computeCutoffSummary(
      capfDay,
      CAPF_CORRECT_MARKS,
      CAPF_NEGATIVE_PENALTY,
      activeIds
    );
    assert.equal(subsetSummary.activeQuestionCount, 5);
    assert.ok(subsetSummary.liveCutoff < subsetSummary.finalCutoff);
    assert.equal(
      computeTotalCutoff(capfDay.slice(0, 5), CAPF_CORRECT_MARKS, CAPF_NEGATIVE_PENALTY),
      subsetSummary.liveCutoff
    );

    const capfResult = gradeSession(capfDay, { [capfDay[0].id]: capfDay[0].correctOption });
    assert.equal(capfResult.finalCutoff, subsetSummary.finalCutoff);
    assert.equal(
      capfResult.reviews[capfResult.reviews.length - 1].cumulativeCutoff,
      capfResult.finalCutoff
    );
    assert.ok(capfResult.cutoffTiers);
    assert.ok(capfResult.cutoffTiers.qualifying < capfResult.cutoffTiers.general);
    assert.ok(capfResult.cutoffTiers.general < capfResult.cutoffTiers.strictSafe);
    assert.ok(capfResult.cutoffTiers.strictSafe < capfResult.cutoffTiers.topperBenchmark);

    const cdsDay = getCdsEnglishQuestionsForDay(1);
    const wrongCapf = capfDay[0].correctOption === 'A' ? 'B' : 'A';
    const wrongCds = cdsDay[0].correctOption === 'A' ? 'B' : 'A';
    const items = aggregateMistakesAndBookmarks(
      [capfDay[0], cdsDay[0]],
      [
        {
          day: 1,
          answers: { [capfDay[0].id]: wrongCapf, [cdsDay[0].id]: wrongCds },
          submittedAt: '2026-12-20T10:00:00.000Z',
        },
      ],
      { bookmarkedIds: [], masteredMistakeIds: [], masteredAt: {} }
    );
    assert.equal(items.length, 2);
    for (const item of items) {
      const psych = deriveQuestionPsychometrics(item);
      assert.equal(item.irtDifficulty, psych.irtDifficulty);
      assert.ok(item.strategyTag);
    }

    const drill = gradeMistakesDrillSession([capfDay[0], cdsDay[0]], {
      [capfDay[0].id]: capfDay[0].correctOption,
      [cdsDay[0].id]: cdsDay[0].correctOption,
    });
    assert.equal(drill.reviews[0].questionCutoff, capfDay[0].questionCutoff);
    assert.equal(drill.reviews[0].cumulativeCutoff, capfDay[0].questionCutoff);
    assert.equal(
      drill.reviews[1].cumulativeCutoff,
      Number(((capfDay[0].questionCutoff ?? 0) + (cdsDay[0].questionCutoff ?? 0)).toFixed(2))
    );
  });
});
