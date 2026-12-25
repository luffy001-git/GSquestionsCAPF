import test from 'node:test';
import assert from 'node:assert/strict';
import {
  COMPETITION_EXAM_SLUGS,
  EXAM_CATALOG,
  buildCompetitionMockQuestions,
  filterExamCatalog,
  getExamCatalogEntry,
  getExamCatalogWithPoolCounts,
  gradeCompetitionMockSession,
} from './examCatalog';
import type { OptionKey, PracticeTrackSlug, QuestionRecord } from '../types/quiz';

function makeSyntheticQuestion(
  id: string,
  subject: PracticeTrackSlug,
  correctOption: OptionKey = 'A',
  difficulty: QuestionRecord['difficulty'] = 'Standard'
): QuestionRecord {
  return {
    id,
    examId: subject === 'cds-english' ? 'cds' : 'capf',
    day: 1,
    order: 1,
    subject,
    subtopic: `${subject} subtopic`,
    topic: `${subject} topic`,
    difficulty,
    difficultyTier:
      difficulty === 'Basic' ? 'Easy' : difficulty === 'Standard' ? 'Medium' : 'Hard',
    sourceClassification: 'Frequently tested concept',
    sourceYear: null,
    pyqYear: null,
    sourceReference: 'Test fixture',
    verificationStatus: 'Verified',
    stem: `Question stem for ${id}`,
    options: {
      A: 'Option A',
      B: 'Option B',
      C: 'Option C',
      D: 'Option D',
    },
    correctOption,
    explanation: `Explanation for ${id}`,
    audit: {
      sourceChecked: true,
      answerVerified: true,
      referenceChecked: true,
      ambiguityChecked: true,
      referenceText: 'Test fixture',
      auditedAt: '2026-12-25T00:00:00.000Z',
    },
  };
}

function buildFixtureBank(): QuestionRecord[] {
  const subjects: PracticeTrackSlug[] = [
    'general-science',
    'polity-economy',
    'history',
    'geography',
    'mental-ability',
    'cds-english',
  ];
  const out: QuestionRecord[] = [];
  for (const subj of subjects) {
    for (let i = 1; i <= 30; i += 1) {
      out.push(
        makeSyntheticQuestion(
          `FIX-${subj.slice(0, 3).toUpperCase()}-${String(i).padStart(2, '0')}`,
          subj,
          i % 2 === 0 ? 'B' : 'A',
          i % 3 === 0 ? 'Challenging' : i % 2 === 0 ? 'Basic' : 'Standard'
        )
      );
    }
  }
  return out;
}

test('EXAM_CATALOG exposes all 9 real competitive exams with honest coverage labels', () => {
  assert.equal(EXAM_CATALOG.length, 9);
  assert.equal(new Set(COMPETITION_EXAM_SLUGS).size, 9);

  const dedicated = EXAM_CATALOG.filter((e) => e.coverageMode === 'dedicated-bank');
  const shared = EXAM_CATALOG.filter((e) => e.coverageMode === 'shared-syllabus');
  assert.deepEqual(
    dedicated.map((e) => e.slug),
    ['capf-ac', 'cds-english']
  );
  assert.equal(shared.length, 7);

  for (const exam of EXAM_CATALOG) {
    assert.ok(exam.mockQuestionCount >= 5 && exam.mockQuestionCount <= 25);
    assert.ok(exam.mockDurationMin >= 5);
    assert.ok(exam.markingScheme.positiveMarks > 0);
    assert.ok(exam.markingScheme.negativePenalty >= 0);
    assert.equal(getExamCatalogEntry(exam.slug)?.name, exam.name);
  }
  assert.equal(getExamCatalogEntry('unknown-exam'), null);
});

test('getExamCatalogWithPoolCounts counts real subject pools accurately', () => {
  const bank = buildFixtureBank(); // 6 tracks * 30 = 180
  const withPools = getExamCatalogWithPoolCounts(bank);

  const capf = withPools.find((e) => e.slug === 'capf-ac');
  const cds = withPools.find((e) => e.slug === 'cds-english');
  const sscCgl = withPools.find((e) => e.slug === 'ssc-cgl');
  const nda = withPools.find((e) => e.slug === 'nda-gat');

  assert.equal(capf?.questionPoolCount, 150); // 5 Paper I tracks
  assert.equal(cds?.questionPoolCount, 30); // CDS English
  assert.equal(sscCgl?.questionPoolCount, 180); // uses all 6 tracks
  assert.equal(nda?.questionPoolCount, 150); // 5 GS/Eng tracks check
});

test('buildCompetitionMockQuestions is deterministic, duplicate-free, and respects count bounds', () => {
  const bank = buildFixtureBank();
  const exam = getExamCatalogEntry('ssc-cgl')!;

  const run1 = buildCompetitionMockQuestions(exam, bank, 424242, 20);
  const run2 = buildCompetitionMockQuestions(exam, bank, 424242, 20);
  const runOther = buildCompetitionMockQuestions(exam, bank, 999999, 20);

  assert.equal(run1.length, 20);
  assert.deepEqual(
    run1.map((q) => q.id),
    run2.map((q) => q.id)
  );
  assert.equal(new Set(run1.map((q) => q.id)).size, 20);
  assert.notDeepEqual(
    run1.map((q) => q.id),
    runOther.map((q) => q.id)
  );

  // Bounds clamp to [5, 25]
  assert.equal(buildCompetitionMockQuestions(exam, bank, 1, 2).length, 5);
  assert.equal(buildCompetitionMockQuestions(exam, bank, 1, 99).length, 25);

  // Subject membership strictly matches exam blueprint
  const allowedSubjects = new Set(exam.subjects);
  for (const q of run1) {
    assert.ok(allowedSubjects.has(q.subject));
  }
});

test('gradeCompetitionMockSession enforces exact exam marking schemes and strict count invariants', () => {
  const fixtures = [
    makeSyntheticQuestion('Q-1', 'general-science', 'A'),
    makeSyntheticQuestion('Q-2', 'polity-economy', 'B'),
    makeSyntheticQuestion('Q-3', 'history', 'C'),
    makeSyntheticQuestion('Q-4', 'geography', 'D'),
  ];

  // Duplicate questionId in input must be deduplicated cleanly
  const withDup = [fixtures[0], fixtures[0], fixtures[1], fixtures[2], fixtures[3]];
  // Also include prototype-pollution key in answers
  const answers = JSON.parse(
    '{"Q-1":"A","Q-2":"A","Q-3":"C","__proto__":"D","toString":"A"}'
  ) as Record<string, OptionKey | null>;

  const cases: Array<{
    slug: string;
    expectedScore: number;
    expectedMax: number;
  }> = [
    // 2 correct, 1 incorrect, 1 unanswered
    { slug: 'ssc-cgl', expectedScore: 3.5, expectedMax: 8 }, // +2 / -0.50
    { slug: 'afcat', expectedScore: 5, expectedMax: 12 }, // +3 / -1
    { slug: 'nda-gat', expectedScore: 6.67, expectedMax: 16 }, // +4 / -1.33
    { slug: 'rrb-ntpc', expectedScore: 1.67, expectedMax: 4 }, // +1 / -0.33
    { slug: 'capf-ac', expectedScore: 3.33, expectedMax: 8 }, // +2 / -0.67
    { slug: 'cds-english', expectedScore: 1.39, expectedMax: 3.33 }, // +0.833 / -0.278
  ];

  for (const tc of cases) {
    const exam = getExamCatalogEntry(tc.slug)!;
    const result = gradeCompetitionMockSession(
      exam,
      withDup,
      answers,
      '2026-12-25T10:00:00.000Z'
    );

    assert.equal(result.totalQuestions, 4, `${tc.slug} totalQuestions`);
    assert.equal(result.correctCount, 2, `${tc.slug} correctCount`);
    assert.equal(result.incorrectCount, 1, `${tc.slug} incorrectCount`);
    assert.equal(result.unansweredCount, 1, `${tc.slug} unansweredCount`);
    assert.equal(
      result.correctCount + result.incorrectCount,
      result.attemptedCount,
      `${tc.slug} invariant correct+incorrect===attempted`
    );
    assert.equal(
      result.attemptedCount + result.unansweredCount,
      result.totalQuestions,
      `${tc.slug} invariant attempted+unanswered===total`
    );
    assert.equal(result.accuracyPct, 66.67, `${tc.slug} accuracyPct`);
    assert.equal(result.score, tc.expectedScore, `${tc.slug} score`);
    assert.equal(result.maxScore, tc.expectedMax, `${tc.slug} maxScore`);
    assert.equal(result.reviews.length, 4, `${tc.slug} reviews`);
    assert.ok(result.cutoffSummary && Number.isFinite(result.cutoffSummary.finalCutoff));
  }
});

test('filterExamCatalog filters cleanly by category and search query', () => {
  const bySsc = filterExamCatalog(EXAM_CATALOG, { category: 'ssc', query: '' });
  assert.deepEqual(
    bySsc.map((e) => e.slug),
    ['ssc-cgl', 'ssc-chsl']
  );

  const byQuery = filterExamCatalog(EXAM_CATALOG, { category: 'all', query: 'ntpc' });
  assert.deepEqual(
    byQuery.map((e) => e.slug),
    ['rrb-ntpc']
  );

  const bySubject = filterExamCatalog(EXAM_CATALOG, { category: 'defence', query: 'english' });
  assert.ok(bySubject.some((e) => e.slug === 'cds-english'));

  const none = filterExamCatalog(EXAM_CATALOG, { category: 'railways', query: 'cgl' });
  assert.equal(none.length, 0);
});
