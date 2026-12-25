import assert from 'node:assert/strict';
import test from 'node:test';
import { EXAM_CATALOG } from './examCatalog';
import { CURATED_MULTI_EXAM_PYQS } from './multiExamPyqs';
import {
  buildExam50DayPlan,
  buildExamDayQuestions,
  buildFullExamPool,
  inferFormatFamily,
} from './multiExamPlans';
import { ALL_VERIFIED_QUESTIONS } from './questions';
import { CDS_ENGLISH_QUESTIONS } from './cds/cdsEnglishBank';

const FULL_POOL = buildFullExamPool([
  ...ALL_VERIFIED_QUESTIONS,
  ...CDS_ENGLISH_QUESTIONS,
]);

test('CURATED_MULTI_EXAM_PYQS entries are unique, verified, and have 4 distinct options', () => {
  assert.ok(CURATED_MULTI_EXAM_PYQS.length >= 30, 'Expected at least 30 curated official PYQs');

  const seenIds = new Set<string>();
  const validOptions = new Set(['A', 'B', 'C', 'D']);

  for (const q of CURATED_MULTI_EXAM_PYQS) {
    assert.ok(!seenIds.has(q.id), `Duplicate curated PYQ id: ${q.id}`);
    seenIds.add(q.id);

    assert.equal(q.sourceClassification, 'Exact PYQ', `${q.id} must be Exact PYQ`);
    assert.ok(q.sourceYear && q.sourceYear >= 2010 && q.sourceYear <= 2026, `${q.id} missing valid sourceYear`);
    assert.ok(q.sourceReference.trim().length >= 5, `${q.id} missing sourceReference`);
    assert.ok(validOptions.has(q.correctOption), `${q.id} invalid correctOption`);
    assert.ok(q.targetExams.length >= 1, `${q.id} must target at least one exam`);
    assert.ok(q.stem.trim().length >= 15, `${q.id} stem too short`);
    assert.ok(q.explanation.trim().length >= 20, `${q.id} explanation too short`);
    assert.doesNotMatch(q.explanation, /wait—|todo|placeholder/i, `${q.id} contains drafting note`);

    const optionTexts = (['A', 'B', 'C', 'D'] as const).map((k) =>
      q.options[k].trim().toLowerCase()
    );
    for (const txt of optionTexts) {
      assert.ok(txt.length > 0, `${q.id} has empty option`);
    }
    assert.equal(new Set(optionTexts).size, 4, `${q.id} must have 4 distinct options`);
  }
});

test('buildFullExamPool deduplicates and merges curated PYQs cleanly', () => {
  const baseCount = ALL_VERIFIED_QUESTIONS.length + CDS_ENGLISH_QUESTIONS.length;
  assert.equal(FULL_POOL.length, baseCount + CURATED_MULTI_EXAM_PYQS.length);

  const ids = new Set(FULL_POOL.map((q) => q.id));
  assert.equal(ids.size, FULL_POOL.length, 'Full exam pool must have unique question IDs');
});

test('buildExam50DayPlan returns 50 structured days for every exam', () => {
  for (const exam of EXAM_CATALOG) {
    const plan = buildExam50DayPlan(exam.slug);
    assert.equal(plan.length, 50, `${exam.slug} must have exactly 50 days`);
    for (let i = 0; i < 50; i += 1) {
      const day = plan[i];
      assert.equal(day.day, i + 1);
      assert.equal(day.examSlug, exam.slug);
      assert.ok(day.phase >= 1 && day.phase <= 5);
      assert.ok(day.title.trim().length > 0);
      assert.ok(day.questionCount >= 10);
      assert.ok(day.durationMin >= 10);
      assert.ok(day.formatVariety.length >= 1);
    }
  }
});

test('buildExamDayQuestions guarantees unique IDs, distinct options, and format variety across all 9 exams', () => {
  const sampleDays = [1, 10, 25, 37, 50];

  for (const exam of EXAM_CATALOG) {
    for (const day of sampleDays) {
      const questions = buildExamDayQuestions(exam.slug, day, FULL_POOL, 'tough');
      assert.equal(
        questions.length,
        exam.mockQuestionCount,
        `${exam.slug} day ${day} question count mismatch`
      );

      const seenIds = new Set<string>();
      const optionSigs = new Set<string>();
      const families = new Set<string>();

      for (const q of questions) {
        assert.ok(!seenIds.has(q.id), `${exam.slug} day ${day} duplicate ID: ${q.id}`);
        seenIds.add(q.id);

        const opts = (['A', 'B', 'C', 'D'] as const).map((k) =>
          q.options[k].trim().toLowerCase()
        );
        assert.equal(new Set(opts).size, 4, `${q.id} has duplicate options`);

        const sig = [...opts].sort().join('||');
        assert.ok(
          !optionSigs.has(sig),
          `${exam.slug} day ${day} has repeated identical option set: ${sig}`
        );
        optionSigs.add(sig);

        families.add(inferFormatFamily(q));
      }

      if (exam.slug !== 'cds-english') {
        assert.ok(
          families.size >= 2,
          `${exam.slug} day ${day} should include at least 2 question format families, got ${families.size}`
        );
      }
    }
  }
});

test('tough intensity prioritizes Challenging and Exact PYQ items over standard intensity', () => {
  const scoreToughness = (slug: (typeof EXAM_CATALOG)[number]['slug'], intensity: 'tough' | 'standard') => {
    let score = 0;
    for (const day of [1, 2, 3, 4, 5]) {
      const qs = buildExamDayQuestions(slug, day, FULL_POOL, intensity);
      for (const q of qs) {
        if (q.sourceClassification === 'Exact PYQ') score += 3;
        if (q.difficulty === 'Challenging') score += 3;
        else if (q.difficulty === 'Advanced') score += 2;
        else if (q.difficulty === 'Standard') score += 1;
      }
    }
    return score;
  };

  for (const slug of ['upsc-cse', 'ssc-cgl', 'afcat', 'nda-gat', 'state-psc'] as const) {
    const toughScore = scoreToughness(slug, 'tough');
    const stdScore = scoreToughness(slug, 'standard');
    assert.ok(
      toughScore >= stdScore,
      `${slug}: expected tough (${toughScore}) >= standard (${stdScore})`
    );
  }
});
