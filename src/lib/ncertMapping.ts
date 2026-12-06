import type {
  MistakeBookmarkItem,
  NcertChapterWeakness,
  NcertRef,
  OptionKey,
  QuestionRecord,
  StoredQuizAttempt,
} from '../types/quiz';

// Official NCERT Science / Physics / Chemistry / Biology chapter catalog (Classes VII–XII)
const NCERT_CHAPTER_TITLES: Record<string, string> = {
  // Class VII Science
  'Class VII::Science::4': 'Ch. 4 — Heat',

  // Class VIII Science
  'Class VIII::Science::2': 'Ch. 2 — Microorganisms: Friend and Foe',
  'Class VIII::Science::3': 'Ch. 3 — Synthetic Fibres and Plastics',
  'Class VIII::Science::5': 'Ch. 5 — Coal and Petroleum',
  'Class VIII::Science::6': 'Ch. 6 — Combustion and Flame',
  'Class VIII::Science::11': 'Ch. 11 — Force and Pressure',

  // Class IX Science
  'Class IX::Science::1': 'Ch. 1 — Matter in Our Surroundings',
  'Class IX::Science::2': 'Ch. 2 — Is Matter Around Us Pure?',
  'Class IX::Science::3': 'Ch. 3 — Atoms and Molecules',
  'Class IX::Science::4': 'Ch. 4 — Structure of the Atom',
  'Class IX::Science::5': 'Ch. 5 — The Fundamental Unit of Life',
  'Class IX::Science::6': 'Ch. 6 — Tissues',
  'Class IX::Science::7': 'Ch. 7 — Diversity in Living Organisms',
  'Class IX::Science::8': 'Ch. 8 — Motion',
  'Class IX::Science::9': 'Ch. 9 — Force and Laws of Motion',
  'Class IX::Science::10': 'Ch. 10 — Gravitation',
  'Class IX::Science::11': 'Ch. 11 — Work and Energy',
  'Class IX::Science::12': 'Ch. 12 — Sound',
  'Class IX::Science::13': 'Ch. 13 — Why Do We Fall Ill?',
  'Class IX::Science::14': 'Ch. 14 — Natural Resources',

  // Class X Science
  'Class X::Science::1': 'Ch. 1 — Chemical Reactions and Equations',
  'Class X::Science::2': 'Ch. 2 — Acids, Bases and Salts',
  'Class X::Science::3': 'Ch. 3 — Metals and Non-metals',
  'Class X::Science::4': 'Ch. 4 — Carbon and its Compounds',
  'Class X::Science::5': 'Ch. 5 — Periodic Classification of Elements',
  'Class X::Science::6': 'Ch. 6 — Life Processes',
  'Class X::Science::7': 'Ch. 7 — Control and Coordination',
  'Class X::Science::8': 'Ch. 8 — How do Organisms Reproduce?',
  'Class X::Science::9': 'Ch. 9 — Heredity and Evolution',
  'Class X::Science::10': 'Ch. 10 — Light: Reflection and Refraction',
  'Class X::Science::11': 'Ch. 11 — The Human Eye and the Colourful World',
  'Class X::Science::12': 'Ch. 12 — Electricity',
  'Class X::Science::13': 'Ch. 13 — Magnetic Effects of Electric Current',
  'Class X::Science::14': 'Ch. 14 — Sources of Energy',
  'Class X::Science::15': 'Ch. 15 — Our Environment',

  // Class XI Physics
  'Class XI::Physics::2': 'Ch. 2 — Units and Measurements',
  'Class XI::Physics::5': 'Ch. 5 — Laws of Motion',
  'Class XI::Physics::6': 'Ch. 6 — Work, Energy and Power',
  'Class XI::Physics::8': 'Ch. 8 — Gravitation',
  'Class XI::Physics::10': 'Ch. 10 — Mechanical Properties of Fluids',
  'Class XI::Physics::11': 'Ch. 11 — Thermal Properties of Matter',
  'Class XI::Physics::14': 'Ch. 14 — Oscillations',
  'Class XI::Physics::15': 'Ch. 15 — Waves',

  // Class XI Chemistry
  'Class XI::Chemistry::3': 'Ch. 3 — Classification of Elements & Periodicity',
  'Class XI::Chemistry::4': 'Ch. 4 — Chemical Bonding and Molecular Structure',
  'Class XI::Chemistry::9': 'Ch. 9 — Hydrogen',
  'Class XI::Chemistry::11': 'Ch. 11 — The p-Block Elements',
  'Class XI::Chemistry::12': 'Ch. 12 — Organic Chemistry: Basic Principles',
  'Class XI::Chemistry::13': 'Ch. 13 — Hydrocarbons',
  'Class XI::Chemistry::14': 'Ch. 14 — Environmental Chemistry',

  // Class XI Biology
  'Class XI::Biology::2': 'Ch. 2 — Biological Classification',
  'Class XI::Biology::8': 'Ch. 8 — Cell: The Unit of Life',
  'Class XI::Biology::9': 'Ch. 9 — Biomolecules',
  'Class XI::Biology::12': 'Ch. 12 — Mineral Nutrition',
  'Class XI::Biology::13': 'Ch. 13 — Photosynthesis in Higher Plants',
  'Class XI::Biology::15': 'Ch. 15 — Plant Growth and Development',
  'Class XI::Biology::16': 'Ch. 16 — Digestion and Absorption',
  'Class XI::Biology::17': 'Ch. 17 — Breathing and Exchange of Gases',
  'Class XI::Biology::18': 'Ch. 18 — Body Fluids and Circulation',
  'Class XI::Biology::19': 'Ch. 19 — Excretory Products and their Elimination',
  'Class XI::Biology::21': 'Ch. 21 — Neural Control and Coordination',
  'Class XI::Biology::22': 'Ch. 22 — Chemical Coordination and Integration',

  // Class XII Physics
  'Class XII::Physics::6': 'Ch. 6 — Electromagnetic Induction',
  'Class XII::Physics::7': 'Ch. 7 — Alternating Current',
  'Class XII::Physics::9': 'Ch. 9 — Ray Optics and Optical Instruments',
  'Class XII::Physics::10': 'Ch. 10 — Wave Optics',
  'Class XII::Physics::12': 'Ch. 12 — Atoms',
  'Class XII::Physics::13': 'Ch. 13 — Nuclei',
  'Class XII::Physics::14': 'Ch. 14 — Semiconductor Electronics',

  // Class XII Chemistry
  'Class XII::Chemistry::2': 'Ch. 2 — Solutions',
  'Class XII::Chemistry::7': 'Ch. 7 — The p-Block Elements',
  'Class XII::Chemistry::14': 'Ch. 14 — Biomolecules',
  'Class XII::Chemistry::15': 'Ch. 15 — Polymers',
  'Class XII::Chemistry::16': 'Ch. 16 — Chemistry in Everyday Life',

  // Class XII Biology
  'Class XII::Biology::5': 'Ch. 5 — Principles of Inheritance and Variation',
  'Class XII::Biology::6': 'Ch. 6 — Molecular Basis of Inheritance',
  'Class XII::Biology::8': 'Ch. 8 — Human Health and Disease',
  'Class XII::Biology::10': 'Ch. 10 — Microbes in Human Welfare',
  'Class XII::Biology::11': 'Ch. 11 — Biotechnology: Principles and Processes',
  'Class XII::Biology::12': 'Ch. 12 — Biotechnology and its Applications',
  'Class XII::Biology::14': 'Ch. 14 — Ecosystem',
  'Class XII::Biology::16': 'Ch. 16 — Environmental Issues',
};

// Explicit NCERT mappings for applied/technical CAPF PYQs referencing standard texts
const QUESTION_ID_NCERT_OVERRIDES: Record<string, NcertRef> = {
  'CAPF-D01-Q20': {
    class: 'Class XI',
    subject: 'Chemistry',
    chapter: 'Ch. 12 — Organic Chemistry: Basic Principles',
  },
  'CAPF-D04-Q05': {
    class: 'Class VIII',
    subject: 'Science',
    chapter: 'Ch. 5 — Coal and Petroleum',
  },
  'CAPF-D07-Q12': {
    class: 'Class XI',
    subject: 'Physics',
    chapter: 'Ch. 8 — Gravitation',
  },
  'CAPF-D09-Q12': {
    class: 'Class XI',
    subject: 'Chemistry',
    chapter: 'Ch. 13 — Hydrocarbons',
  },
  'CAPF-D09-Q17': {
    class: 'Class XII',
    subject: 'Physics',
    chapter: 'Ch. 13 — Nuclei',
  },
  'CAPF-D10-Q05': {
    class: 'Class XII',
    subject: 'Physics',
    chapter: 'Ch. 12 — Atoms',
  },
  'CAPF-D10-Q20': {
    class: 'Class XII',
    subject: 'Biology',
    chapter: 'Ch. 16 — Environmental Issues',
  },
};

const CLASS_ORDER: Record<string, number> = {
  'Class VI': 6,
  'Class VII': 7,
  'Class VIII': 8,
  'Class IX': 9,
  'Class X': 10,
  'Class XI': 11,
  'Class XII': 12,
  'CAPF Paper I': 13,
};

function normalizeClassLabel(raw: string): string {
  const upper = raw.trim().toUpperCase();
  const map: Record<string, string> = {
    '6': 'Class VI',
    VI: 'Class VI',
    '7': 'Class VII',
    VII: 'Class VII',
    '8': 'Class VIII',
    VIII: 'Class VIII',
    '9': 'Class IX',
    IX: 'Class IX',
    '10': 'Class X',
    X: 'Class X',
    '11': 'Class XI',
    XI: 'Class XI',
    '12': 'Class XII',
    XII: 'Class XII',
  };
  return map[upper] ?? `Class ${upper}`;
}

function normalizeBookSubject(rawSubject: string | undefined, classLabel: string): string {
  if (!rawSubject) return 'Science';
  const lower = rawSubject.toLowerCase();
  if (lower.includes('phys')) return 'Physics';
  if (lower.includes('chem')) return 'Chemistry';
  if (lower.includes('bio')) return 'Biology';
  if (lower.includes('polity') || lower.includes('constitution') || lower.includes('democratic')) {
    return 'Polity';
  }
  if (lower.includes('hist') || lower.includes('past') || lower.includes('themes')) {
    return 'History';
  }
  if (lower.includes('geog') || lower.includes('contemporary india') || lower.includes('physical environment')) {
    return 'Geography';
  }
  if (lower.includes('econ')) return 'Economics';
  if (lower.includes('math')) return 'Mental Ability';
  if (classLabel === 'Class XI' || classLabel === 'Class XII') return 'Science';
  return 'Science';
}

export function resolveNcertRefFromText(
  referenceText: string,
  fallbackTopic?: string,
  questionId?: string
): NcertRef {
  if (questionId && QUESTION_ID_NCERT_OVERRIDES[questionId]) {
    return { ...QUESTION_ID_NCERT_OVERRIDES[questionId] };
  }

  const match = referenceText.match(
    /NCERT\s+Class\s+([IVX]+|\d+)(?:\s+(Science|Physics|Chemistry|Biology|History|Geography|Economics|Polity|Mathematics|Indian Constitution[^,;.]*|Themes in Indian History[^,;.]*|Contemporary India[^,;.]*|Fundamentals of Physical Geography|India: Physical Environment|Our Pasts[^,;.]*|Introductory Macroeconomics))?[^;.]*?(?:Ch\.?|Chapter)\s*(\d+)/i
  );
  if (match) {
    const classLabel = normalizeClassLabel(match[1]);
    const bookSubject = normalizeBookSubject(match[2], classLabel);
    const chapterNum = match[3];
    const lookupKey = `${classLabel}::${bookSubject}::${chapterNum}`;
    const catalogTitle = NCERT_CHAPTER_TITLES[lookupKey];

    return {
      class: classLabel,
      subject: bookSubject,
      chapter:
        catalogTitle ??
        (fallbackTopic ? `Ch. ${chapterNum} — ${fallbackTopic}` : `Ch. ${chapterNum}`),
    };
  }

  const classOnlyMatch = referenceText.match(
    /NCERT\s+Class\s+([IVX]+|\d+)(?:\s+(Science|Physics|Chemistry|Biology|History|Geography|Economics|Polity|Mathematics|Indian Constitution[^,;.]*|Themes in Indian History[^,;.]*|Contemporary India[^,;.]*|Fundamentals of Physical Geography|India: Physical Environment|Our Pasts[^,;.]*|Introductory Macroeconomics))?/i
  );
  if (classOnlyMatch) {
    const classLabel = normalizeClassLabel(classOnlyMatch[1]);
    const bookSubject = normalizeBookSubject(classOnlyMatch[2], classLabel);
    return {
      class: classLabel,
      subject: bookSubject,
      chapter: fallbackTopic ? `Topic — ${fallbackTopic}` : 'Paper-I Reference',
    };
  }

  return {
    class: 'CAPF Paper I',
    subject: 'Paper-I Syllabus',
    chapter: fallbackTopic ? `Topic — ${fallbackTopic}` : 'Standard CAPF Reference',
  };
}

export function resolveNcertRefForQuestion(
  q: Pick<QuestionRecord, 'id' | 'topic' | 'audit' | 'ncertRef'>
): NcertRef {
  if (q.ncertRef && q.ncertRef.class && q.ncertRef.subject && q.ncertRef.chapter) {
    return { ...q.ncertRef };
  }
  return resolveNcertRefFromText(q.audit?.referenceText ?? '', q.topic, q.id);
}

export function getNcertChapterKey(ref: NcertRef): string {
  return `${ref.class}::${ref.subject}::${ref.chapter}`;
}

export function formatNcertChapterLabel(ref: NcertRef): string {
  return `${ref.class} ${ref.subject} · ${ref.chapter}`;
}

export function compareNcertRefs(a: NcertRef, b: NcertRef): number {
  const classDiff = (CLASS_ORDER[a.class] ?? 99) - (CLASS_ORDER[b.class] ?? 99);
  if (classDiff !== 0) return classDiff;
  const subjDiff = a.subject.localeCompare(b.subject);
  if (subjDiff !== 0) return subjDiff;
  const numA = Number(a.chapter.match(/Ch\.?\s*(\d+)/i)?.[1] ?? 999);
  const numB = Number(b.chapter.match(/Ch\.?\s*(\d+)/i)?.[1] ?? 999);
  if (numA !== numB) return numA - numB;
  return a.chapter.localeCompare(b.chapter);
}

function round2(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export function groupWeakAreasByNcertChapter(
  allQuestions: QuestionRecord[],
  attempts: Array<Pick<StoredQuizAttempt, 'day' | 'answers' | 'submittedAt'>>
): NcertChapterWeakness[] {
  const questionById = new Map<string, QuestionRecord>();
  for (const q of allQuestions) {
    questionById.set(q.id, q);
  }

  const chapterAgg = new Map<
    string,
    {
      ncertRef: NcertRef;
      attempted: number;
      correct: number;
      incorrect: number;
      topics: Set<string>;
      days: Set<number>;
      missedQuestionIds: Set<string>;
    }
  >();

  for (const att of attempts) {
    for (const [qId, picked] of Object.entries(att.answers ?? {})) {
      if (picked !== 'A' && picked !== 'B' && picked !== 'C' && picked !== 'D') {
        continue;
      }
      const q = questionById.get(qId);
      if (!q) continue;

      const ref = resolveNcertRefForQuestion(q);
      const key = getNcertChapterKey(ref);
      const bucket = chapterAgg.get(key) ?? {
        ncertRef: ref,
        attempted: 0,
        correct: 0,
        incorrect: 0,
        topics: new Set<string>(),
        days: new Set<number>(),
        missedQuestionIds: new Set<string>(),
      };

      bucket.attempted += 1;
      bucket.topics.add(q.topic);
      bucket.days.add(q.day);

      if (picked === q.correctOption) {
        bucket.correct += 1;
      } else {
        bucket.incorrect += 1;
        bucket.missedQuestionIds.add(q.id);
      }

      chapterAgg.set(key, bucket);
    }
  }

  return Array.from(chapterAgg.entries())
    .map(([key, bucket]): NcertChapterWeakness => ({
      key,
      ncertRef: bucket.ncertRef,
      label: formatNcertChapterLabel(bucket.ncertRef),
      attempted: bucket.attempted,
      correct: bucket.correct,
      incorrect: bucket.incorrect,
      accuracyPct: bucket.attempted > 0 ? round2((bucket.correct / bucket.attempted) * 100) : 0,
      topics: Array.from(bucket.topics).sort((a, b) => a.localeCompare(b)),
      days: Array.from(bucket.days).sort((a, b) => a - b),
      missedQuestionIds: Array.from(bucket.missedQuestionIds),
    }))
    .filter((entry) => entry.incorrect > 0 || entry.accuracyPct < 80)
    .sort(
      (a, b) =>
        b.incorrect - a.incorrect ||
        a.accuracyPct - b.accuracyPct ||
        compareNcertRefs(a.ncertRef, b.ncertRef)
    );
}

export interface NcertMistakeChapterGroup {
  key: string;
  ncertRef: NcertRef;
  label: string;
  items: MistakeBookmarkItem[];
  activeMistakeCount: number;
  bookmarkedCount: number;
  masteredCount: number;
}

export function groupMistakeItemsByNcertChapter(
  items: MistakeBookmarkItem[]
): NcertMistakeChapterGroup[] {
  const groups = new Map<string, NcertMistakeChapterGroup>();

  for (const item of items) {
    const key = getNcertChapterKey(item.ncertRef);
    const existing = groups.get(key) ?? {
      key,
      ncertRef: item.ncertRef,
      label: formatNcertChapterLabel(item.ncertRef),
      items: [],
      activeMistakeCount: 0,
      bookmarkedCount: 0,
      masteredCount: 0,
    };

    existing.items.push(item);
    if (item.isActiveMistake) existing.activeMistakeCount += 1;
    if (item.isBookmarked) existing.bookmarkedCount += 1;
    if (item.isMastered) existing.masteredCount += 1;

    groups.set(key, existing);
  }

  return Array.from(groups.values()).sort(
    (a, b) =>
      b.activeMistakeCount - a.activeMistakeCount ||
      b.items.length - a.items.length ||
      compareNcertRefs(a.ncertRef, b.ncertRef)
  );
}
