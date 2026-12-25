import test from 'node:test';
import assert from 'node:assert/strict';
import { ALL_VERIFIED_QUESTIONS, getQuestionsForDay } from '../data/questions';
import {
  aggregateMistakesAndBookmarks,
  applyDrillMasteryToExtras,
  extractNcertChapterLabel,
  filterMistakeBookmarkItems,
  gradeMistakesDrillSession,
  toggleBookmarkInExtras,
  toggleMasteredInExtras,
} from './mistakesLogic';
import type { OptionKey, StudyExtrasState } from '../types/quiz';

test('extractNcertChapterLabel parses NCERT class and chapter cleanly', () => {
  assert.equal(
    extractNcertChapterLabel('NCERT Class VIII Science Ch. 11 & Class XI Physics Ch. 2 (SI derived units).'),
    'NCERT Class VIII · Ch. 11'
  );
  assert.equal(
    extractNcertChapterLabel('NCERT Class X Science Ch. 10 (Light — Reflection and Refraction).'),
    'NCERT Class X · Ch. 10'
  );
});

test('aggregateMistakesAndBookmarks merges wrong answers and bookmarks without spoiling unsubmitted bookmarks', () => {
  const day1 = getQuestionsForDay(1);
  const day2 = getQuestionsForDay(2);
  const q1 = day1[0];
  const q2 = day1[1];
  const unsubmittedBookmark = day2[0];

  const wrongForQ1: OptionKey = q1.correctOption === 'A' ? 'B' : 'A';
  const extras: StudyExtrasState = {
    bookmarkedIds: [q2.id, unsubmittedBookmark.id],
    masteredMistakeIds: [],
    masteredAt: {},
  };

  const items = aggregateMistakesAndBookmarks(
    ALL_VERIFIED_QUESTIONS,
    [
      {
        day: 1,
        answers: {
          [q1.id]: wrongForQ1,
          [q2.id]: q2.correctOption,
        },
        submittedAt: '2026-12-05T08:00:00.000Z',
      },
    ],
    extras
  );

  assert.equal(items.length, 3);

  const itemQ1 = items.find((i) => i.questionId === q1.id)!;
  assert.equal(itemQ1.isWrong, true);
  assert.equal(itemQ1.isActiveMistake, true);
  assert.equal(itemQ1.isMastered, false);
  assert.equal(itemQ1.wrongCount, 1);
  assert.equal(itemQ1.lastSelectedOption, wrongForQ1);
  assert.equal(itemQ1.solutionUnlocked, true);
  assert.equal(itemQ1.correctOption, q1.correctOption);

  const itemQ2 = items.find((i) => i.questionId === q2.id)!;
  assert.equal(itemQ2.isWrong, false);
  assert.equal(itemQ2.isBookmarked, true);
  assert.equal(itemQ2.solutionUnlocked, true);

  // Day 2 was not submitted yet, so bookmarking must not leak correctOption or explanation
  const itemD2 = items.find((i) => i.questionId === unsubmittedBookmark.id)!;
  assert.equal(itemD2.isBookmarked, true);
  assert.equal(itemD2.solutionUnlocked, false);
  assert.equal(itemD2.correctOption, null);
  assert.equal(itemD2.explanation, null);
});

test('gradeMistakesDrillSession + applyDrillMasteryToExtras marks corrected mistakes as mastered and resurfaces if missed again later', () => {
  const day1 = getQuestionsForDay(1);
  const q1 = day1[0];
  const q2 = day1[1];
  const wrongQ1: OptionKey = q1.correctOption === 'A' ? 'B' : 'A';
  const wrongQ2: OptionKey = q2.correctOption === 'A' ? 'C' : 'A';

  const drillResult = gradeMistakesDrillSession(
    [q1, q2],
    {
      [q1.id]: q1.correctOption,
      [q2.id]: wrongQ2,
    },
    '2026-12-05T09:00:00.000Z'
  );

  assert.deepEqual(drillResult.newlyMasteredIds, [q1.id]);
  assert.deepEqual(drillResult.stillIncorrectIds, [q2.id]);
  assert.equal(drillResult.accuracyPct, 50);

  let extras: StudyExtrasState = { bookmarkedIds: [], masteredMistakeIds: [], masteredAt: {} };
  extras = applyDrillMasteryToExtras(
    extras,
    drillResult.newlyMasteredIds,
    drillResult.stillIncorrectIds,
    '2026-12-05T09:00:00.000Z'
  );

  const itemsAfterDrill = aggregateMistakesAndBookmarks(
    ALL_VERIFIED_QUESTIONS,
    [
      {
        day: 1,
        answers: { [q1.id]: wrongQ1, [q2.id]: wrongQ2 },
        submittedAt: '2026-12-05T08:00:00.000Z',
      },
    ],
    extras
  );

  const wrongOnly = filterMistakeBookmarkItems(itemsAfterDrill, {
    tab: 'wrong',
    subject: '',
    ncertChapter: '',
  });
  const masteredOnly = filterMistakeBookmarkItems(itemsAfterDrill, {
    tab: 'mastered',
    subject: '',
    ncertChapter: '',
  });

  assert.deepEqual(
    wrongOnly.map((i) => i.questionId),
    [q2.id]
  );
  assert.deepEqual(
    masteredOnly.map((i) => i.questionId),
    [q1.id]
  );

  // Toggling bookmark and mastered state works cleanly
  extras = toggleBookmarkInExtras(extras, q1.id);
  assert.equal(extras.bookmarkedIds.includes(q1.id), true);
  extras = toggleBookmarkInExtras(extras, q1.id);
  assert.equal(extras.bookmarkedIds.includes(q1.id), false);

  extras = toggleMasteredInExtras(extras, q1.id);
  assert.equal(extras.masteredMistakeIds.includes(q1.id), false);
});

test('aggregateMistakesAndBookmarks captures mistakes from Subject Practice (day 0) sessions', () => {
  const polityQ = ALL_VERIFIED_QUESTIONS.find((q) => q.subject === 'polity-economy')!;
  const wrongPick: OptionKey = polityQ.correctOption === 'A' ? 'B' : 'A';

  const items = aggregateMistakesAndBookmarks(
    ALL_VERIFIED_QUESTIONS,
    [
      {
        day: 0,
        answers: { [polityQ.id]: wrongPick },
        submittedAt: '2026-12-06T09:00:00.000Z',
      },
    ],
    { bookmarkedIds: [], masteredMistakeIds: [], masteredAt: {} }
  );

  assert.equal(items.length, 1);
  assert.equal(items[0].questionId, polityQ.id);
  assert.equal(items[0].subject, 'polity-economy');
  assert.equal(items[0].isActiveMistake, true);
  assert.equal(items[0].solutionUnlocked, true);
});

test('wrong -> correct -> wrong out-of-order history tracks accurate wrongCount, lastSelectedOption, and lastAttemptedAt', () => {
  const day1 = getQuestionsForDay(1);
  const q1 = day1[0];
  const wrongA: OptionKey = q1.correctOption === 'A' ? 'B' : 'A';
  const wrongB: OptionKey = q1.correctOption === 'C' ? 'D' : 'C';

  // Supplied out of order + invalid timestamp entry that must sort before valid timestamps
  const items = aggregateMistakesAndBookmarks(
    ALL_VERIFIED_QUESTIONS,
    [
      {
        day: 1,
        answers: { [q1.id]: wrongB },
        submittedAt: '2026-12-08T10:00:00.000Z',
      },
      {
        day: 1,
        answers: { [q1.id]: q1.correctOption },
        submittedAt: '2026-12-07T10:00:00.000Z',
      },
      {
        day: 1,
        answers: { [q1.id]: wrongA },
        submittedAt: '2026-12-06T10:00:00.000Z',
      },
      {
        day: 1,
        answers: { [q1.id]: wrongA },
        submittedAt: 'invalid-date',
      },
    ],
    {
      bookmarkedIds: [],
      masteredMistakeIds: [q1.id],
      masteredAt: { [q1.id]: 'invalid-mastered-date' },
    }
  );

  const item = items.find((i) => i.questionId === q1.id)!;
  assert.equal(item.wrongCount, 3);
  assert.equal(item.lastSelectedOption, wrongB);
  assert.equal(item.lastAttemptedAt, '2026-12-08T10:00:00.000Z');
  // Invalid masteredAt must NOT override the newer valid wrong attempt
  assert.equal(item.isMastered, false);
  assert.equal(item.isActiveMistake, true);

  // Now add a newer correct attempt and confirm lastSelectedOption updates and card becomes mastered
  const masteredItems = aggregateMistakesAndBookmarks(
    ALL_VERIFIED_QUESTIONS,
    [
      {
        day: 1,
        answers: { [q1.id]: wrongB },
        submittedAt: '2026-12-08T10:00:00.000Z',
      },
      {
        day: 1,
        answers: { [q1.id]: q1.correctOption },
        submittedAt: '2026-12-09T10:00:00.000Z',
      },
    ],
    { bookmarkedIds: [], masteredMistakeIds: [], masteredAt: {} }
  );
  const mItem = masteredItems.find((i) => i.questionId === q1.id)!;
  assert.equal(mItem.isMastered, true);
  assert.equal(mItem.isActiveMistake, false);
  assert.equal(mItem.lastSelectedOption, q1.correctOption);
  assert.equal(mItem.lastAttemptedAt, '2026-12-09T10:00:00.000Z');
});

test('empty non-GS attempt with practiceSubject does not falsely unlock general-science day', () => {
  const gsDay3Q = ALL_VERIFIED_QUESTIONS.find((q) => q.subject === 'general-science' && q.day === 3)!;
  const items = aggregateMistakesAndBookmarks(
    ALL_VERIFIED_QUESTIONS,
    [
      {
        day: 3,
        practiceSubject: 'polity-economy',
        answers: {},
        submittedAt: '2026-12-08T10:00:00.000Z',
      },
    ],
    { bookmarkedIds: [gsDay3Q.id], masteredMistakeIds: [], masteredAt: {} }
  );
  assert.equal(items.length, 1);
  assert.equal(items[0].solutionUnlocked, false);
  assert.equal(items[0].correctOption, null);
});

test('gradeMistakesDrillSession ignores inherited prototype answers', () => {
  const q1 = getQuestionsForDay(1)[0];
  const answers = Object.create({ [q1.id]: q1.correctOption }) as Record<string, OptionKey | null>;
  const result = gradeMistakesDrillSession([q1], answers, '2026-12-09T10:00:00.000Z');
  assert.equal(result.correctCount, 0);
  assert.equal(result.unansweredCount, 1);
});

