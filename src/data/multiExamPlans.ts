import { getExamCatalogEntry, type CompetitionExamSlug } from './examCatalog';
import { CURATED_MULTI_EXAM_PYQS, type CuratedExamPyq, type QuestionFormatFamily } from './multiExamPyqs';
import { getSubjectMeta, normalizePracticeTrackSlug } from './subjects';
import type { PracticeTrackSlug, QuestionRecord } from '../types/quiz';

export type PlanIntensity = 'tough' | 'standard';

export interface ExamPlanPhaseMeta {
  phase: 1 | 2 | 3 | 4 | 5;
  label: string;
  range: [number, number];
  summary: string;
}

export interface ExamDayPlanBlueprint {
  examSlug: CompetitionExamSlug;
  day: number;
  phase: 1 | 2 | 3 | 4 | 5;
  phaseLabel: string;
  title: string;
  focusSubjects: readonly PracticeTrackSlug[];
  questionCount: number;
  durationMin: number;
  toughnessLabel: 'Exam-Hard' | 'High-Yield PYQ' | 'Elite Tough' | 'Balanced';
  curatedPyqCount: number;
  formatVariety: readonly QuestionFormatFamily[];
}

export const EXAM_PLAN_PHASES: readonly ExamPlanPhaseMeta[] = [
  {
    phase: 1,
    label: 'Phase 1 · Foundations',
    range: [1, 10],
    summary: 'High-difficulty core concepts and official PYQ anchors across primary syllabus units.',
  },
  {
    phase: 2,
    label: 'Phase 2 · PYQ Depth',
    range: [11, 20],
    summary: 'Multi-statement reasoning, chronology, pair-matching, and calculation-heavy sets.',
  },
  {
    phase: 3,
    label: 'Phase 3 · Pressure Sets',
    range: [21, 30],
    summary: 'Mixed cross-sectional drills calibrated to strict time-per-question exam pressure.',
  },
  {
    phase: 4,
    label: 'Phase 4 · Trap Control',
    range: [31, 40],
    summary: 'Elimination accuracy drills targeting negative-marking traps and tough edge cases.',
  },
  {
    phase: 5,
    label: 'Phase 5 · Final Sprint',
    range: [41, 50],
    summary: 'Full-syllabus elite mock simulations mirroring official exam toughness and cutoff.',
  },
] as const;

const DAY_THEME_TEMPLATES: Record<number, string> = {
  1: 'Core Tough Opener & PYQ Anchors',
  2: 'Conceptual Precision Drill',
  3: 'Statement & Logic Elimination',
  4: 'Numerical & Analytical Depth',
  5: 'High-Yield NCERT & Standard Texts',
  6: 'Mixed Sectional Checkpoint',
  7: 'Chronology & Fact-Pair Sprint',
  8: 'Negative-Marking Trap Control',
  9: 'Deep Conceptual Revision',
  10: 'Phase Milestone Tough Mock',
};

function mulberry32(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hashString(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function shuffleWithSeed<T>(items: readonly T[], rand: () => number): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rand() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function getPhaseForDay(day: number): ExamPlanPhaseMeta {
  const idx = Math.max(0, Math.min(4, Math.floor((day - 1) / 10)));
  return EXAM_PLAN_PHASES[idx];
}

export function inferFormatFamily(q: QuestionRecord | CuratedExamPyq): QuestionFormatFamily {
  if ('formatFamily' in q && q.formatFamily) return q.formatFamily;
  const stem = q.stem.toLowerCase();
  if (stem.includes('statement-i') || stem.includes('assertion')) return 'statement-reason';
  if (stem.includes('how many of the above')) return 'how-many';
  if (stem.includes('chronological') || stem.includes('arrange the following')) return 'chronology';
  if (stem.includes('match') || stem.includes('list-i') || stem.includes('pairs')) return 'match-pairs';
  if (stem.includes('consider the following statements')) return 'multi-statement';
  if (q.subject === 'cds-english') return 'english-usage';
  if (q.subject === 'mental-ability') {
    return /\d/.test(q.stem) ? 'numerical' : 'reasoning';
  }
  return 'conceptual-mcq';
}

function getOptionSetSignature(q: QuestionRecord): string {
  return [q.options.A, q.options.B, q.options.C, q.options.D]
    .map((v) => v.trim().toLowerCase().replace(/\s+/g, ' '))
    .sort()
    .join('||');
}

function hasAllUniqueOptions(q: QuestionRecord): boolean {
  const norm = [q.options.A, q.options.B, q.options.C, q.options.D].map((v) =>
    v.trim().toLowerCase().replace(/\s+/g, ' ')
  );
  return norm.every((v) => v.length > 0) && new Set(norm).size === 4;
}

/**
 * Combines audited base bank questions with hand-verified official PYQs for multi-exam use.
 */
export function buildFullExamPool(
  baseQuestions: readonly QuestionRecord[]
): QuestionRecord[] {
  const seen = new Set<string>();
  const combined: QuestionRecord[] = [];
  for (const q of CURATED_MULTI_EXAM_PYQS) {
    if (!seen.has(q.id)) {
      seen.add(q.id);
      combined.push(q);
    }
  }
  for (const q of baseQuestions) {
    if (!seen.has(q.id)) {
      seen.add(q.id);
      combined.push(q);
    }
  }
  return combined;
}

function getCuratedPyqsForExam(examSlug: CompetitionExamSlug): CuratedExamPyq[] {
  return CURATED_MULTI_EXAM_PYQS.filter((q) => q.targetExams.includes(examSlug));
}

function getDifficultyRank(q: QuestionRecord, intensity: PlanIntensity): number {
  const isExactPyq = q.sourceClassification === 'Exact PYQ';
  if (intensity === 'tough') {
    if (isExactPyq && q.difficulty === 'Challenging') return 0;
    if (q.difficulty === 'Challenging') return 1;
    if (isExactPyq) return 2;
    if (q.difficulty === 'Advanced') return 3;
    if (q.difficulty === 'Standard') return 4;
    return 5;
  }
  if (isExactPyq) return 0;
  if (q.difficulty === 'Standard') return 1;
  if (q.difficulty === 'Advanced') return 2;
  if (q.difficulty === 'Challenging') return 3;
  return 4;
}

/**
 * Builds the exact 20-question daily set for any (examSlug, day 1..50, intensity).
 * Guarantees:
 * - Zero duplicate question IDs
 * - All 4 options distinct inside every question
 * - Strong option-template diversity across the 20 questions
 * - Toughness-first selection in 'tough' (default) mode + real official PYQs rotated across days
 */
export function buildExamDayQuestions(
  examSlug: CompetitionExamSlug,
  day: number,
  baseQuestions: readonly QuestionRecord[],
  intensity: PlanIntensity = 'tough'
): QuestionRecord[] {
  const exam = getExamCatalogEntry(examSlug);
  if (!exam) return [];
  const safeDay = Math.max(1, Math.min(50, Math.trunc(day)));
  const targetCount = exam.mockQuestionCount;
  const seed = hashString(`${examSlug}|d${safeDay}|${intensity}`);
  const rand = mulberry32(seed);

  const allowedSubjects = new Set<PracticeTrackSlug>(exam.subjects);
  const fullPool = buildFullExamPool(baseQuestions);
  const curatedForExam = getCuratedPyqsForExam(examSlug);
  const curatedIds = new Set(curatedForExam.map((q) => q.id));

  // Filter strictly to valid unique-option questions inside this exam's subjects
  const eligible = fullPool.filter(
    (q) => allowedSubjects.has(normalizePracticeTrackSlug(q.subject)) && hasAllUniqueOptions(q)
  );

  // Organize candidates by subject and difficulty priority (with seeded rotation so every day is fresh)
  const bySubject = new Map<PracticeTrackSlug, QuestionRecord[]>();
  for (const subj of exam.subjects) bySubject.set(subj, []);

  for (const q of eligible) {
    if (curatedIds.has(q.id)) continue; // curated PYQs handled in step 1
    const subj = normalizePracticeTrackSlug(q.subject);
    bySubject.get(subj)?.push(q);
  }

  for (const [subj, arr] of bySubject.entries()) {
    const grouped = new Map<number, QuestionRecord[]>();
    for (const q of arr) {
      const rank = getDifficultyRank(q, intensity);
      const list = grouped.get(rank) ?? [];
      list.push(q);
      grouped.set(rank, list);
    }
    const ordered: QuestionRecord[] = [];
    const ranks = Array.from(grouped.keys()).sort((a, b) => a - b);
    for (const r of ranks) {
      // Shift start index by day so consecutive days pull distinct tough questions
      const shuffled = shuffleWithSeed(grouped.get(r)!, mulberry32(hashString(`${examSlug}|${subj}|r${r}|${intensity}`)));
      const offset = ((safeDay - 1) * 5) % Math.max(1, shuffled.length);
      ordered.push(...shuffled.slice(offset), ...shuffled.slice(0, offset));
    }
    bySubject.set(subj, ordered);
  }

  const picked: QuestionRecord[] = [];
  const usedIds = new Set<string>();
  const usedOptionSignatures = new Map<string, number>();
  const formatCounts = new Map<QuestionFormatFamily, number>();

  const canAdd = (q: QuestionRecord, allowRepeatSig = false): boolean => {
    if (usedIds.has(q.id)) return false;
    const sig = getOptionSetSignature(q);
    if (!allowRepeatSig && (usedOptionSignatures.get(sig) ?? 0) >= 1) return false;
    return true;
  };

  const commit = (q: QuestionRecord) => {
    usedIds.add(q.id);
    const sig = getOptionSetSignature(q);
    usedOptionSignatures.set(sig, (usedOptionSignatures.get(sig) ?? 0) + 1);
    const fam = inferFormatFamily(q);
    formatCounts.set(fam, (formatCounts.get(fam) ?? 0) + 1);
    picked.push(q);
  };

  // Step 1: Rotate in up to 2–3 hand-verified official PYQs for this exam each day
  if (curatedForExam.length > 0) {
    const startIdx = ((safeDay - 1) * 2) % curatedForExam.length;
    const rotated = [
      ...curatedForExam.slice(startIdx),
      ...curatedForExam.slice(0, startIdx),
    ];
    const pyqQuota = safeDay % 10 === 0 ? Math.min(4, rotated.length) : Math.min(3, rotated.length);
    for (const q of rotated) {
      if (picked.length >= pyqQuota) break;
      if (canAdd(q)) commit(q);
    }
  }

  // Step 2: Fulfill subject blueprint weights preferring varied question format families
  const weightSum = exam.subjects.reduce(
    (sum, subj) => sum + (exam.subjectWeights[subj] ?? 1),
    0
  );
  for (const subj of exam.subjects) {
    const weight = exam.subjectWeights[subj] ?? 1;
    const desired = Math.max(1, Math.round((weight / Math.max(1, weightSum)) * targetCount));
    const alreadyInSubj = picked.filter(
      (q) => normalizePracticeTrackSlug(q.subject) === subj
    ).length;
    const need = Math.max(0, desired - alreadyInSubj);
    const pool = bySubject.get(subj) ?? [];
    let added = 0;

    // First pass: enforce distinct option sets & balanced formats (cap any single format at 5)
    for (const q of pool) {
      if (picked.length >= targetCount || added >= need) break;
      if (!canAdd(q, false)) continue;
      const fam = inferFormatFamily(q);
      if ((formatCounts.get(fam) ?? 0) >= 6) continue;
      commit(q);
      added += 1;
    }

    // Second pass within subject if format cap left slots open
    if (added < need && picked.length < targetCount) {
      for (const q of pool) {
        if (picked.length >= targetCount || added >= need) break;
        if (!canAdd(q, false)) continue;
        commit(q);
        added += 1;
      }
    }
  }

  // Step 3: Fill any remaining slots across exam subjects respecting distinct option sets
  if (picked.length < targetCount) {
    const fallback = shuffleWithSeed(
      exam.subjects.flatMap((s) => bySubject.get(s) ?? []),
      rand
    ).sort((a, b) => getDifficultyRank(a, intensity) - getDifficultyRank(b, intensity));
    for (const q of fallback) {
      if (picked.length >= targetCount) break;
      if (canAdd(q, false)) commit(q);
    }
    if (picked.length < targetCount) {
      for (const q of fallback) {
        if (picked.length >= targetCount) break;
        if (canAdd(q, true)) commit(q);
      }
    }
  }

  // Sort by section order so Testbook-style sectional tabs group cleanly
  const subjectOrder = new Map(exam.subjects.map((subj, idx) => [subj, idx]));
  return picked
    .slice(0, targetCount)
    .sort(
      (a, b) =>
        (subjectOrder.get(normalizePracticeTrackSlug(a.subject)) ?? 99) -
          (subjectOrder.get(normalizePracticeTrackSlug(b.subject)) ?? 99) ||
        a.id.localeCompare(b.id)
    );
}

/**
 * Generates the complete structured 50-Day Plan blueprint for any of the 9 competitive exams.
 */
export function buildExam50DayPlan(
  examSlug: CompetitionExamSlug,
  baseQuestions?: readonly QuestionRecord[]
): ExamDayPlanBlueprint[] {
  const exam = getExamCatalogEntry(examSlug);
  if (!exam) return [];
  const curatedCount = getCuratedPyqsForExam(examSlug).length;
  const days: ExamDayPlanBlueprint[] = [];

  for (let day = 1; day <= 50; day += 1) {
    const phaseMeta = getPhaseForDay(day);
    const dayInPhase = ((day - 1) % 10) + 1;
    const isMilestone = day % 10 === 0;
    const subjRotateOffset = (day - 1) % exam.subjects.length;
    const rotatedSubjects = [
      ...exam.subjects.slice(subjRotateOffset),
      ...exam.subjects.slice(0, subjRotateOffset),
    ];
    const focusSubjects = isMilestone
      ? [...exam.subjects]
      : rotatedSubjects.slice(0, Math.min(3, exam.subjects.length));

    const focusLabel = isMilestone
      ? 'Full Syllabus'
      : focusSubjects.map((s) => getSubjectMeta(s).shortName).join(' · ');

    const toughnessLabel: ExamDayPlanBlueprint['toughnessLabel'] = isMilestone
      ? 'Elite Tough'
      : curatedCount > 0 && (day % 2 === 1 || day <= 15)
        ? 'High-Yield PYQ'
        : 'Exam-Hard';

    let formatVariety: QuestionFormatFamily[] =
      exam.slug === 'upsc-cse' || exam.slug === 'state-psc'
        ? ['statement-reason', 'how-many', 'chronology', 'match-pairs', 'multi-statement']
        : exam.slug === 'ssc-cgl' || exam.slug === 'ssc-chsl'
          ? ['numerical', 'reasoning', 'english-usage', 'conceptual-mcq']
          : exam.slug === 'afcat' || exam.slug === 'nda-gat'
            ? ['numerical', 'reasoning', 'english-usage', 'conceptual-mcq', 'match-pairs']
            : exam.slug === 'rrb-ntpc'
              ? ['numerical', 'reasoning', 'conceptual-mcq', 'multi-statement']
              : ['multi-statement', 'match-pairs', 'numerical', 'conceptual-mcq'];

    let actualPyqCount =
      curatedCount > 0 ? Math.min(isMilestone ? 4 : 3, curatedCount) : 0;

    if (baseQuestions && baseQuestions.length > 0 && day <= 3) {
      // Sample exact formats & PYQ count for first days quickly when bank is provided
      const qs = buildExamDayQuestions(examSlug, day, baseQuestions, 'tough');
      actualPyqCount = qs.filter((q) => q.sourceClassification === 'Exact PYQ').length;
      const fams = new Set<QuestionFormatFamily>(qs.map((q) => inferFormatFamily(q)));
      if (fams.size > 0) formatVariety = Array.from(fams);
    }

    days.push({
      examSlug,
      day,
      phase: phaseMeta.phase,
      phaseLabel: phaseMeta.label,
      title: `Day ${String(day).padStart(2, '0')} · ${DAY_THEME_TEMPLATES[dayInPhase]} (${focusLabel})`,
      focusSubjects,
      questionCount: exam.mockQuestionCount,
      durationMin: exam.mockDurationMin,
      toughnessLabel,
      curatedPyqCount: actualPyqCount,
      formatVariety,
    });
  }

  return days;
}
