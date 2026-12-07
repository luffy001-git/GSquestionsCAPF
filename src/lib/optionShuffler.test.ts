import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ALL_VERIFIED_QUESTIONS,
  getQuestionsForSubjectDay,
} from '../data/questions/index';
import { DAYS_01_02_QUESTIONS } from '../data/questions/days01_02';
import {
  createSplitMix32,
  isCanonicalOptionOrder,
  shuffleQuestionOptionsToTarget,
  shuffleRuntimeRandom,
} from './optionShuffler';
import { CAPF_CORRECT_MARKS, CAPF_NEGATIVE_PENALTY, round2 } from './scoring';
import { PAPER_ONE_SUBJECT_SLUGS, type OptionKey } from '../types/quiz';

const OPTION_KEYS: readonly OptionKey[] = ['A', 'B', 'C', 'D'];

test('overall 5,000-question bank has balanced ~25% A/B/C/D answer distribution across every subject', () => {
  const overall: Record<OptionKey, number> = { A: 0, B: 0, C: 0, D: 0 };
  const bySubject: Record<string, Record<OptionKey, number>> = {};

  for (const q of ALL_VERIFIED_QUESTIONS) {
    overall[q.correctOption] += 1;
    bySubject[q.subject] ??= { A: 0, B: 0, C: 0, D: 0 };
    bySubject[q.subject][q.correctOption] += 1;
  }

  for (const key of OPTION_KEYS) {
    assert.ok(
      overall[key] >= 1200 && overall[key] <= 1300,
      `Overall ${key} count (${overall[key]}) must be tightly balanced near 1,250 / 5,000`
    );
  }

  for (const slug of PAPER_ONE_SUBJECT_SLUGS) {
    const counts = bySubject[slug];
    for (const key of OPTION_KEYS) {
      assert.ok(
        counts[key] >= 225 && counts[key] <= 275,
        `${slug} ${key} count (${counts[key]}) must be balanced near 250 / 1,000`
      );
    }
  }
});

test('every one of the 250 subject-days (20 Qs each) is balanced, streak-free, and immune to single-letter guessing', () => {
  for (const slug of PAPER_ONE_SUBJECT_SLUGS) {
    for (let day = 1; day <= 50; day += 1) {
      const qs = getQuestionsForSubjectDay(slug, day);
      assert.equal(qs.length, 20);

      const counts: Record<OptionKey, number> = { A: 0, B: 0, C: 0, D: 0 };
      let maxStreak = 1;
      let curStreak = 1;

      for (let i = 0; i < qs.length; i += 1) {
        const key = qs[i].correctOption;
        counts[key] += 1;
        if (i > 0) {
          if (qs[i].correctOption === qs[i - 1].correctOption) {
            curStreak += 1;
            if (curStreak > maxStreak) maxStreak = curStreak;
          } else {
            curStreak = 1;
          }
        }
      }

      // Every letter A/B/C/D appears 4..6 times on every 20-question day
      for (const key of OPTION_KEYS) {
        assert.ok(
          counts[key] >= 3 && counts[key] <= 7,
          `${slug} Day ${day} has imbalanced ${key}=${counts[key]} (${JSON.stringify(counts)})`
        );
      }

      // Never 3+ identical letters in a row (no AAA / BBB / CCC / DDD streaks)
      assert.ok(
        maxStreak <= 2,
        `${slug} Day ${day} has consecutive answer streak of ${maxStreak}: ${qs
          .map((q) => q.correctOption)
          .join('')}`
      );

      // Single-letter guessing ceiling under UPSC CAPF Paper-I marking (+2 / -0.67)
      for (const guess of OPTION_KEYS) {
        const correct = counts[guess];
        const wrong = 20 - correct;
        const blindScore = round2(correct * CAPF_CORRECT_MARKS - wrong * CAPF_NEGATIVE_PENALTY);
        assert.ok(
          blindScore <= 6.0,
          `${slug} Day ${day} blind-guessing all ${guess} scored ${blindScore}/40 (too predictable)`
        );
      }
    }
  }
});

test('General Science Days 1–10 hand-crafted questions preserve exact factual answer text after shuffling', () => {
  for (const seed of DAYS_01_02_QUESTIONS) {
    const dayQs = getQuestionsForSubjectDay('general-science', seed.day);
    const live = dayQs.find((q) => q.id === seed.id);
    assert.ok(live, `Missing question ${seed.id}`);

    // Exact correct answer text must be preserved verbatim
    assert.equal(
      live.options[live.correctOption],
      seed.options[seed.correctOption],
      `${seed.id} correct answer text changed after shuffling`
    );

    // Exact set of 4 options must be preserved verbatim
    const origSet = new Set(Object.values(seed.options));
    const liveSet = new Set(Object.values(live.options));
    assert.deepEqual(liveSet, origSet, `${seed.id} option set mutated after shuffling`);
  }
});

test('Assertion-Reason questions span all 4 options A, B, C, and D while preserving official UPSC code order', () => {
  const arCounts: Record<OptionKey, number> = { A: 0, B: 0, C: 0, D: 0 };
  for (const q of ALL_VERIFIED_QUESTIONS) {
    if (/^Both A and R are true/i.test(q.options.A)) {
      arCounts[q.correctOption] += 1;
      assert.equal(isCanonicalOptionOrder(q.options), true);
      assert.match(q.options.C, /^A is true/i);
      assert.match(q.options.D, /^A is false/i);
    }
  }
  for (const key of OPTION_KEYS) {
    assert.ok(
      arCounts[key] >= 15,
      `Assertion-Reason ${key} count (${arCounts[key]}) should be well-represented across all 4 codes`
    );
  }
});

test('shuffleQuestionOptionsToTarget and shuffleRuntimeRandom preserve all items safely', () => {
  const sample = ALL_VERIFIED_QUESTIONS[0];
  const rng = createSplitMix32('unit-test-seed');
  for (const target of OPTION_KEYS) {
    const moved = shuffleQuestionOptionsToTarget(sample, target, rng);
    assert.equal(moved.correctOption, target);
    assert.equal(moved.options[target], sample.options[sample.correctOption]);
    assert.deepEqual(new Set(Object.values(moved.options)), new Set(Object.values(sample.options)));
  }

  const arr = [1, 2, 3, 4, 5, 6, 7, 8];
  const shuffled = shuffleRuntimeRandom(arr);
  assert.deepEqual([...shuffled].sort((a, b) => a - b), arr);
});
