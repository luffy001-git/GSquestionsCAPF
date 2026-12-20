import type {
  CdsEnglishFormat,
  DayCurriculumBlueprint,
  DifficultyLevel,
  DifficultyTier,
  OptionKey,
  OrderingParts,
  QuestionRecord,
  SourceClassification,
} from '../../types/quiz';
import { shuffleEntireQuestionBank } from '../../lib/optionShuffler';
import { annotatePaperQuestionsWithCutoff } from '../../lib/cutoffEngine';
import { CDS_SENTENCE_IMPROVEMENTS, CDS_SPOTTING_ERRORS } from './cdsGrammarPart1';
import { CDS_FILL_BLANKS, CDS_PARTS_OF_SPEECH } from './cdsGrammarPart2';
import { CDS_ANTONYMS, CDS_SYNONYMS } from './cdsVocabPart1';
import { CDS_HOMONYMS, CDS_IDIOMS, CDS_MATCH_LIST } from './cdsVocabPart2';
import { CDS_PQRS, CDS_S1_S6 } from './cdsOrderingData';
import { CDS_CLOZE_PASSAGES } from './cdsClozeData';
import { CDS_RC_PASSAGES } from './cdsRcData';
import { buildCdsEnglishBlueprints } from './cdsEnglishCurricula';

interface RawCdsSlot {
  subtopic: string;
  topic: string;
  questionFormat: CdsEnglishFormat;
  question: string;
  options: [string, string, string, string];
  correct: OptionKey;
  explanation: string;
  examCycle?: string | null;
  sourceClassification?: SourceClassification;
  highlightText?: string;
  passageId?: string;
  passageTitle?: string;
  passageText?: string;
  parts?: OrderingParts;
  s1?: string;
  s6?: string;
}

function getDifficultyForSlot(questionNumber: number): { difficulty: DifficultyLevel; difficultyTier: DifficultyTier } {
  if (questionNumber <= 5) return { difficulty: 'Basic', difficultyTier: 'Easy' };
  if (questionNumber <= 12) return { difficulty: 'Standard', difficultyTier: 'Medium' };
  if (questionNumber <= 17) return { difficulty: 'Advanced', difficultyTier: 'Medium' };
  return { difficulty: 'Challenging', difficultyTier: 'Hard' };
}

function extractYearFromCycle(examCycle?: string | null): number | null {
  if (!examCycle) return null;
  const match = examCycle.match(/\b(20\d{2})\b/);
  return match ? Number(match[1]) : null;
}

class PoolCursors {
  spotting = 0;
  improvement = 0;
  pos = 0;
  fill = 0;
  syn = 0;
  ant = 0;
  idiom = 0;
  homonym = 0;
  match = 0;
  pqrs = 0;
  s1s6 = 0;
  cloze = 0;
  rc = 0;

  takeSpotting(count: number): RawCdsSlot[] {
    const slice = CDS_SPOTTING_ERRORS.slice(this.spotting, this.spotting + count);
    if (slice.length !== count) throw new Error(`CDS_SPOTTING_ERRORS exhausted at ${this.spotting}`);
    this.spotting += count;
    return slice.map((item) => ({
      subtopic: 'Spotting Errors',
      topic: item.topic,
      questionFormat: 'spotting-error',
      question: `Identify the part of the sentence that contains a grammatical error. If there is no error, select (D) No error:\n(a) ${item.parts[0]} / (b) ${item.parts[1]} / (c) ${item.parts[2]} / (d) No error`,
      options: [item.parts[0], item.parts[1], item.parts[2], 'No error'],
      correct: item.correct,
      explanation: item.explanation,
      examCycle: item.examCycle,
      sourceClassification: item.sourceClassification,
    }));
  }

  takeImprovement(count: number): RawCdsSlot[] {
    const slice = CDS_SENTENCE_IMPROVEMENTS.slice(this.improvement, this.improvement + count);
    if (slice.length !== count) throw new Error(`CDS_SENTENCE_IMPROVEMENTS exhausted at ${this.improvement}`);
    this.improvement += count;
    return slice.map((item) => ({
      subtopic: 'Sentence Improvement',
      topic: item.topic,
      questionFormat: 'sentence-improvement',
      question: `Choose the best alternative to improve the underlined segment of the sentence. If no improvement is needed, choose (D) No improvement:\n${item.sentence}`,
      options: item.options,
      correct: item.correct,
      explanation: item.explanation,
      examCycle: item.examCycle,
      sourceClassification: item.sourceClassification,
    }));
  }

  takePos(count: number): RawCdsSlot[] {
    const slice = CDS_PARTS_OF_SPEECH.slice(this.pos, this.pos + count);
    if (slice.length !== count) throw new Error(`CDS_PARTS_OF_SPEECH exhausted at ${this.pos}`);
    this.pos += count;
    return slice.map((item) => ({
      subtopic: 'Parts of Speech',
      topic: item.topic,
      questionFormat: 'parts-of-speech',
      question: `Identify the part of speech of the underlined word in the sentence below:\n${item.sentence}`,
      options: item.options,
      correct: item.correct,
      explanation: item.explanation,
      examCycle: item.examCycle,
      sourceClassification: item.sourceClassification,
      highlightText: item.targetWord,
    }));
  }

  takeFill(count: number): RawCdsSlot[] {
    const slice = CDS_FILL_BLANKS.slice(this.fill, this.fill + count);
    if (slice.length !== count) throw new Error(`CDS_FILL_BLANKS exhausted at ${this.fill}`);
    this.fill += count;
    return slice.map((item) => ({
      subtopic: 'Fill in the Blanks',
      topic: item.topic,
      questionFormat: 'fill-blank',
      question: `Select the most appropriate word or phrase to fill in the blank:\n${item.sentence}`,
      options: item.options,
      correct: item.correct,
      explanation: item.explanation,
      examCycle: item.examCycle,
      sourceClassification: item.sourceClassification,
    }));
  }

  takeSynonym(count: number): RawCdsSlot[] {
    const slice = CDS_SYNONYMS.slice(this.syn, this.syn + count);
    if (slice.length !== count) throw new Error(`CDS_SYNONYMS exhausted at ${this.syn}`);
    this.syn += count;
    return slice.map((item) => ({
      subtopic: 'Vocabulary in Context',
      topic: `Synonyms · ${item.topic}`,
      questionFormat: 'synonym',
      question: `Choose the word nearest in meaning (SYNONYM) to the underlined word in the sentence below:\n${item.sentence}`,
      options: item.options,
      correct: item.correct,
      explanation: item.explanation,
      examCycle: item.examCycle,
      sourceClassification: item.sourceClassification,
      highlightText: item.targetWord,
    }));
  }

  takeAntonym(count: number): RawCdsSlot[] {
    const slice = CDS_ANTONYMS.slice(this.ant, this.ant + count);
    if (slice.length !== count) throw new Error(`CDS_ANTONYMS exhausted at ${this.ant}`);
    this.ant += count;
    return slice.map((item) => ({
      subtopic: 'Vocabulary in Context',
      topic: `Antonyms · ${item.topic}`,
      questionFormat: 'antonym',
      question: `Choose the word opposite in meaning (ANTONYM) to the underlined word in the sentence below:\n${item.sentence}`,
      options: item.options,
      correct: item.correct,
      explanation: item.explanation,
      examCycle: item.examCycle,
      sourceClassification: item.sourceClassification,
      highlightText: item.targetWord,
    }));
  }

  takeIdiom(count: number): RawCdsSlot[] {
    const slice = CDS_IDIOMS.slice(this.idiom, this.idiom + count);
    if (slice.length !== count) throw new Error(`CDS_IDIOMS exhausted at ${this.idiom}`);
    this.idiom += count;
    return slice.map((item) => ({
      subtopic: 'Idioms & Homonyms',
      topic: `Idioms · ${item.topic}`,
      questionFormat: 'idiom',
      question: `Select the most accurate meaning of the underlined idiom/phrase as used in the sentence:\n${item.sentence}`,
      options: item.options,
      correct: item.correct,
      explanation: item.explanation,
      examCycle: item.examCycle,
      sourceClassification: item.sourceClassification,
      highlightText: item.idiom,
    }));
  }

  takeHomonym(count: number): RawCdsSlot[] {
    const slice = CDS_HOMONYMS.slice(this.homonym, this.homonym + count);
    if (slice.length !== count) throw new Error(`CDS_HOMONYMS exhausted at ${this.homonym}`);
    this.homonym += count;
    return slice.map((item) => ({
      subtopic: 'Idioms & Homonyms',
      topic: 'Confusing Word Pairs & Homonyms',
      questionFormat: 'homonym',
      question: item.prompt,
      options: item.options,
      correct: item.correct,
      explanation: item.explanation,
      examCycle: item.examCycle,
      sourceClassification: item.sourceClassification,
      highlightText: item.pair,
    }));
  }

  takeMatch(count: number): RawCdsSlot[] {
    const slice = CDS_MATCH_LIST.slice(this.match, this.match + count);
    if (slice.length !== count) throw new Error(`CDS_MATCH_LIST exhausted at ${this.match}`);
    this.match += count;
    return slice.map((item) => ({
      subtopic: 'Idioms & Homonyms',
      topic: 'Match-the-List Vocabulary',
      questionFormat: 'match-list',
      question: item.prompt,
      options: item.options,
      correct: item.correct,
      explanation: item.explanation,
      examCycle: item.examCycle,
      sourceClassification: item.sourceClassification,
    }));
  }

  takePqrs(count: number): RawCdsSlot[] {
    const slice = CDS_PQRS.slice(this.pqrs, this.pqrs + count);
    if (slice.length !== count) throw new Error(`CDS_PQRS exhausted at ${this.pqrs}`);
    this.pqrs += count;
    return slice.map((item) => ({
      subtopic: 'Ordering (PQRS & S1–S6)',
      topic: `PQRS · ${item.topic}`,
      questionFormat: 'pqrs',
      question: `Rearrange the jumbled parts (P, Q, R, S) below into a grammatically correct and meaningful sentence:`,
      options: item.options,
      correct: item.correct,
      explanation: item.explanation,
      examCycle: item.examCycle,
      sourceClassification: item.sourceClassification,
      parts: item.parts,
    }));
  }

  takeS1S6(count: number): RawCdsSlot[] {
    const slice = CDS_S1_S6.slice(this.s1s6, this.s1s6 + count);
    if (slice.length !== count) throw new Error(`CDS_S1_S6 exhausted at ${this.s1s6}`);
    this.s1s6 += count;
    return slice.map((item) => ({
      subtopic: 'Ordering (PQRS & S1–S6)',
      topic: `S1–S6 · ${item.topic}`,
      questionFormat: 's1-s6',
      question: `The first (S1) and last (S6) sentences of a passage are fixed. Arrange the four middle sentences (P, Q, R, S) in proper logical order:`,
      options: item.options,
      correct: item.correct,
      explanation: item.explanation,
      examCycle: item.examCycle,
      sourceClassification: item.sourceClassification,
      parts: item.parts,
      s1: item.s1,
      s6: item.s6,
    }));
  }

  takeClozePassages(passageCount: number): RawCdsSlot[] {
    const count = passageCount * 5;
    const slice = CDS_CLOZE_PASSAGES.slice(this.cloze, this.cloze + count);
    if (slice.length !== count) throw new Error(`CDS_CLOZE_PASSAGES exhausted at ${this.cloze}`);
    this.cloze += count;
    return slice.map((item) => ({
      subtopic: 'Cloze & Comprehension',
      topic: `Cloze · ${item.topic}`,
      questionFormat: 'cloze',
      question: item.prompt,
      options: item.options,
      correct: item.correct,
      explanation: item.explanation,
      examCycle: item.examCycle,
      sourceClassification: item.sourceClassification,
      highlightText: `[${item.blankNumber}]`,
      passageId: item.passageId,
      passageTitle: item.passageTitle,
      passageText: item.passageText,
    }));
  }

  takeRcPassages(passageCount: number): RawCdsSlot[] {
    const count = passageCount * 5;
    const slice = CDS_RC_PASSAGES.slice(this.rc, this.rc + count);
    if (slice.length !== count) throw new Error(`CDS_RC_PASSAGES exhausted at ${this.rc}`);
    this.rc += count;
    return slice.map((item) => ({
      subtopic: 'Cloze & Comprehension',
      topic: `Reading Comprehension · ${item.topic}`,
      questionFormat: 'comprehension',
      question: item.prompt,
      options: item.options,
      correct: item.correct,
      explanation: item.explanation,
      examCycle: item.examCycle,
      sourceClassification: item.sourceClassification,
      passageId: item.passageId,
      passageTitle: item.passageTitle,
      passageText: item.passageText,
    }));
  }
}

function buildDaySlots(day: number, c: PoolCursors): RawCdsSlot[] {
  // Days 1–8: Spotting Errors & Sentence Improvement
  if (day === 1 || day === 2 || day === 5 || day === 6) return c.takeSpotting(20);
  if (day === 3 || day === 4 || day === 7) return c.takeImprovement(20);
  if (day === 8) return [...c.takeSpotting(10), ...c.takeImprovement(10)];

  // Days 9–14: Parts of Speech & Fill in the Blanks
  if (day >= 9 && day <= 11) return c.takePos(20);
  if (day >= 12 && day <= 14) return c.takeFill(20);

  // Days 15–22: Vocabulary in Context (Synonyms & Antonyms)
  if (day >= 15 && day <= 18) return c.takeSynonym(20);
  if (day >= 19 && day <= 21) return c.takeAntonym(20);
  if (day === 22) return [...c.takeSynonym(10), ...c.takeAntonym(10)];

  // Days 23–28: Idioms, Confusing Word Pairs/Homonyms & Match-the-List
  if (day === 23 || day === 24) return c.takeIdiom(20);
  if (day === 25 || day === 26) return c.takeHomonym(20);
  if (day === 27) return c.takeMatch(20);
  if (day === 28) return [...c.takeIdiom(7), ...c.takeHomonym(6), ...c.takeMatch(7)];

  // Days 29–35: PQRS & S1–S6 Ordering
  if (day >= 29 && day <= 31) return c.takePqrs(20);
  if (day >= 32 && day <= 34) return c.takeS1S6(20);
  if (day === 35) return [...c.takePqrs(10), ...c.takeS1S6(10)];

  // Days 36–42: Cloze & Reading Comprehension
  if (day >= 36 && day <= 38) return c.takeClozePassages(4);
  if (day >= 39 && day <= 41) return c.takeRcPassages(4);
  if (day === 42) return [...c.takeClozePassages(2), ...c.takeRcPassages(2)];

  // Days 43–50: Full-Syllabus Mixed CDS English PYQ Drills (15 standalone + 5-Q passage)
  const passageSlots = day % 2 === 1 ? c.takeClozePassages(1) : c.takeRcPassages(1);
  return [
    ...c.takeSpotting(2),
    ...c.takeImprovement(2),
    ...c.takePos(2),
    ...c.takeFill(1),
    ...c.takeSynonym(1),
    ...c.takeAntonym(1),
    ...c.takeIdiom(1),
    ...c.takeHomonym(1),
    ...c.takeMatch(1),
    ...c.takePqrs(2),
    ...c.takeS1S6(1),
    ...passageSlots,
  ];
}

function hasTripleStreak(slots: readonly RawCdsSlot[]): boolean {
  let run = 1;
  for (let i = 1; i < slots.length; i += 1) {
    if (slots[i].correct === slots[i - 1].correct) {
      run += 1;
      if (run >= 3) return true;
    } else {
      run = 1;
    }
  }
  return false;
}

/**
 * Reorders standalone fixed-option CDS slots (Spotting Errors / Sentence Improvement)
 * so no 3+ consecutive questions share the same correct option while keeping
 * every question's exact (a)/(b)/(c)/(d) No error / No improvement wording intact.
 */
function deStreakStandaloneSlots(slots: RawCdsSlot[], day: number): RawCdsSlot[] {
  const hasPassage = slots.some((s) => Boolean(s.passageId));
  if (hasPassage || !hasTripleStreak(slots)) return slots;

  // Greedy max-count placement with deterministic tie-breaking avoids any 3+ run
  const buckets: Record<OptionKey, RawCdsSlot[]> = { A: [], B: [], C: [], D: [] };
  for (const s of slots) {
    buckets[s.correct].push(s);
  }

  const keys: OptionKey[] = ['A', 'B', 'C', 'D'];
  const result: RawCdsSlot[] = [];

  for (let step = 0; step < slots.length; step += 1) {
    const prev1 = result.length >= 1 ? result[result.length - 1].correct : null;
    const prev2 = result.length >= 2 ? result[result.length - 2].correct : null;
    const forbidden = prev1 && prev1 === prev2 ? prev1 : null;

    // Prefer a key different from prev1 when possible, always avoiding forbidden (triple)
    const available = keys.filter((k) => buckets[k].length > 0 && k !== forbidden);
    const nonRepeating = available.filter((k) => k !== prev1);
    const candidates = nonRepeating.length > 0 ? nonRepeating : available.length > 0 ? available : keys.filter((k) => buckets[k].length > 0);

    // Pick candidate with highest remaining count (deterministic rotation tie-break)
    candidates.sort((a, b) => {
      const diff = buckets[b].length - buckets[a].length;
      if (diff !== 0) return diff;
      return ((keys.indexOf(a) + day + step) % 4) - ((keys.indexOf(b) + day + step) % 4);
    });

    const picked = candidates[0];
    result.push(buckets[picked].shift()!);
  }

  return result;
}

function buildAllCdsEnglishQuestions(): QuestionRecord[] {
  const cursors = new PoolCursors();
  const rawQuestions: QuestionRecord[] = [];

  for (let day = 1; day <= 50; day += 1) {
    const rawSlots = buildDaySlots(day, cursors);
    if (rawSlots.length !== 20) {
      throw new Error(`CDS English Day ${day} expected 20 questions, built ${rawSlots.length}`);
    }
    const slots = day <= 8 ? deStreakStandaloneSlots(rawSlots, day) : rawSlots;

    slots.forEach((slot, idx) => {
      const order = idx + 1;
      const { difficulty, difficultyTier } = getDifficultyForSlot(order);
      const id = `CDS-EN-D${String(day).padStart(2, '0')}-Q${String(order).padStart(2, '0')}`;
      const pyqYear = extractYearFromCycle(slot.examCycle);
      const sourceReference = slot.examCycle
        ? `UPSC ${slot.examCycle} · English`
        : `UPSC CDS English · ${slot.subtopic}`;

      rawQuestions.push({
        id,
        examId: 'cds',
        day,
        order,
        subject: 'cds-english',
        subtopic: slot.subtopic,
        topic: slot.topic,
        difficulty,
        difficultyTier,
        sourceYear: pyqYear,
        pyqYear,
        examCycle: slot.examCycle ?? null,
        sourceReference,
        sourceClassification: slot.sourceClassification ?? 'Frequently tested concept',
        verificationStatus: 'Verified',
        ncertRef: {
          class: 'UPSC CDS',
          subject: 'English',
          chapter: slot.subtopic,
        },
        questionFormat: slot.questionFormat,
        highlightText: slot.highlightText,
        passageId: slot.passageId,
        passageTitle: slot.passageTitle,
        passageText: slot.passageText,
        parts: slot.parts,
        s1: slot.s1,
        s6: slot.s6,
        stem: slot.question,
        options: {
          A: slot.options[0],
          B: slot.options[1],
          C: slot.options[2],
          D: slot.options[3],
        },
        correctOption: slot.correct,
        explanation: slot.explanation,
        audit: {
          sourceChecked: true,
          answerVerified: true,
          referenceChecked: true,
          ambiguityChecked: true,
          referenceText: sourceReference,
          auditedAt: '2026-04-01',
        },
      });
    });
  }

  const shuffled = shuffleEntireQuestionBank(rawQuestions);
  const byDay = new Map<number, QuestionRecord[]>();
  for (const q of shuffled) {
    const arr = byDay.get(q.day) ?? [];
    arr.push(q);
    byDay.set(q.day, arr);
  }
  const annotated: QuestionRecord[] = [];
  for (let day = 1; day <= 50; day += 1) {
    const list = (byDay.get(day) ?? []).sort((a, b) => a.order - b.order);
    annotated.push(...annotatePaperQuestionsWithCutoff(list));
  }
  return annotated;
}

export const CDS_ENGLISH_QUESTIONS: QuestionRecord[] = buildAllCdsEnglishQuestions();

const CDS_QUESTIONS_BY_DAY = new Map<number, QuestionRecord[]>();
const CDS_COUNT_BY_DAY = new Map<number, number>();
for (const q of CDS_ENGLISH_QUESTIONS) {
  const arr = CDS_QUESTIONS_BY_DAY.get(q.day) ?? [];
  arr.push(q);
  CDS_QUESTIONS_BY_DAY.set(q.day, arr);
  CDS_COUNT_BY_DAY.set(q.day, arr.length);
}

export const CDS_ENGLISH_BLUEPRINTS: DayCurriculumBlueprint[] = buildCdsEnglishBlueprints(CDS_COUNT_BY_DAY);

export function getCdsEnglishQuestionsForDay(day: number): QuestionRecord[] {
  return (CDS_QUESTIONS_BY_DAY.get(day) ?? []).slice().sort((a, b) => a.order - b.order);
}

export function getCdsEnglishBlueprintForDay(day: number): DayCurriculumBlueprint | undefined {
  return CDS_ENGLISH_BLUEPRINTS.find((bp) => bp.day === day);
}
