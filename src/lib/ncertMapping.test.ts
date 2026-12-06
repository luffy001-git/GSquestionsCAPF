import test from 'node:test';
import assert from 'node:assert/strict';
import { ALL_VERIFIED_QUESTIONS } from '../data/questions';
import { aggregateMistakesAndBookmarks } from './mistakesLogic';
import {
  formatNcertChapterLabel,
  groupMistakeItemsByNcertChapter,
  groupWeakAreasByNcertChapter,
  resolveNcertRefForQuestion,
} from './ncertMapping';

test('every verified question resolves to a structured NcertRef with Class, Subject, and Chapter title', () => {
  assert.ok(ALL_VERIFIED_QUESTIONS.length >= 200);

  for (const q of ALL_VERIFIED_QUESTIONS) {
    const ref = resolveNcertRefForQuestion(q);
    assert.match(ref.class, /^Class (VI|VII|VIII|IX|X|XI|XII)$/, `Invalid class for ${q.id}`);
    assert.ok(
      ['Science', 'Physics', 'Chemistry', 'Biology'].includes(ref.subject),
      `Unexpected NCERT subject "${ref.subject}" for ${q.id}`
    );
    assert.match(ref.chapter, /^Ch\.\s*\d+\s*—\s*.+/, `Expected full chapter title for ${q.id}, got "${ref.chapter}"`);
  }

  // Spot check Day 2 Q1 (Light — Reflection and Refraction)
  const lightQ = ALL_VERIFIED_QUESTIONS.find((q) => q.id === 'CAPF-D02-Q01');
  assert.ok(lightQ);
  const lightRef = resolveNcertRefForQuestion(lightQ);
  assert.equal(lightRef.class, 'Class X');
  assert.equal(lightRef.subject, 'Science');
  assert.equal(lightRef.chapter, 'Ch. 10 — Light: Reflection and Refraction');
  assert.equal(
    formatNcertChapterLabel(lightRef),
    'Class X Science · Ch. 10 — Light: Reflection and Refraction'
  );
});

test('groupWeakAreasByNcertChapter aggregates missed questions by exact NCERT chapter and ranks urgency', () => {
  // Day 2 has multiple Class X Ch. 10 (Light) questions: Q01, Q06, Q10
  const day2 = ALL_VERIFIED_QUESTIONS.filter((q) => q.day === 2);
  const q1 = day2.find((q) => q.id === 'CAPF-D02-Q01')!;
  const q6 = day2.find((q) => q.id === 'CAPF-D02-Q06')!;
  const q2 = day2.find((q) => q.id === 'CAPF-D02-Q02')!;

  const wrong = (correct: string) => (correct === 'A' ? 'B' : 'A') as 'A' | 'B';

  const weakChapters = groupWeakAreasByNcertChapter(ALL_VERIFIED_QUESTIONS, [
    {
      day: 2,
      submittedAt: '2026-12-06T08:00:00.000Z',
      answers: {
        [q1.id]: wrong(q1.correctOption), // Class X Ch. 10 wrong
        [q6.id]: wrong(q6.correctOption), // Class X Ch. 10 wrong
        [q2.id]: q2.correctOption, // Class X Ch. 2 correct (should NOT appear as weak)
      },
    },
  ]);

  assert.equal(weakChapters.length, 1);
  assert.equal(weakChapters[0].ncertRef.class, 'Class X');
  assert.equal(weakChapters[0].ncertRef.chapter, 'Ch. 10 — Light: Reflection and Refraction');
  assert.equal(weakChapters[0].incorrect, 2);
  assert.equal(weakChapters[0].attempted, 2);
  assert.equal(weakChapters[0].accuracyPct, 0);
  assert.deepEqual(weakChapters[0].days, [2]);
  assert.equal(weakChapters[0].missedQuestionIds.length, 2);
});

test('groupMistakeItemsByNcertChapter groups missed and bookmarked items by exact NCERT Class & Chapter', () => {
  const day2 = ALL_VERIFIED_QUESTIONS.filter((q) => q.day === 2);
  const q1 = day2.find((q) => q.id === 'CAPF-D02-Q01')!;
  const q6 = day2.find((q) => q.id === 'CAPF-D02-Q06')!;
  const q2 = day2.find((q) => q.id === 'CAPF-D02-Q02')!;
  const wrong = (correct: string) => (correct === 'A' ? 'B' : 'A') as 'A' | 'B';

  const items = aggregateMistakesAndBookmarks(
    ALL_VERIFIED_QUESTIONS,
    [
      {
        day: 2,
        submittedAt: '2026-12-06T08:00:00.000Z',
        answers: {
          [q1.id]: wrong(q1.correctOption),
          [q6.id]: wrong(q6.correctOption),
        },
      },
    ],
    {
      bookmarkedIds: [q2.id],
      masteredMistakeIds: [],
      masteredAt: {},
    }
  );

  const grouped = groupMistakeItemsByNcertChapter(items);
  assert.equal(grouped.length, 2);
  assert.equal(grouped[0].ncertRef.chapter, 'Ch. 10 — Light: Reflection and Refraction');
  assert.equal(grouped[0].activeMistakeCount, 2);
  assert.equal(grouped[1].ncertRef.chapter, 'Ch. 2 — Acids, Bases and Salts');
  assert.equal(grouped[1].bookmarkedCount, 1);
});
