import type { DayCurriculumBlueprint } from '../../types/quiz';

export interface CdsDayPlanSpec {
  day: number;
  title: string;
  subtopic: string;
  blockLabel: string;
  plannedTopics: string[];
}

export const CDS_ENGLISH_DAY_PLANS: readonly CdsDayPlanSpec[] = [
  // Days 1–8: Spotting Errors & Sentence Improvement
  {
    day: 1,
    title: 'Subject-Verb Agreement & Collective Nouns',
    subtopic: 'Spotting Errors',
    blockLabel: 'Days 1–8 · Spotting Errors & Sentence Improvement',
    plannedTopics: ['Subject-Verb Concord', 'Neither/Nor & Either/Or', 'Collective & Uncountable Nouns'],
  },
  {
    day: 2,
    title: 'Tenses, Sequence of Tenses & Aspect',
    subtopic: 'Spotting Errors',
    blockLabel: 'Days 1–8 · Spotting Errors & Sentence Improvement',
    plannedTopics: ['Past Perfect & Time Clauses', 'Since vs For', 'Stative Verbs & Continuous Forms'],
  },
  {
    day: 3,
    title: 'Conditionals, Subjunctive & Modal Usage',
    subtopic: 'Sentence Improvement',
    blockLabel: 'Days 1–8 · Spotting Errors & Sentence Improvement',
    plannedTopics: ['Zero to Third Conditionals', 'Inversion (Had I Known)', 'Subjunctive Mood'],
  },
  {
    day: 4,
    title: 'Modifiers, Dangling Participles & Placement',
    subtopic: 'Sentence Improvement',
    blockLabel: 'Days 1–8 · Spotting Errors & Sentence Improvement',
    plannedTopics: ['Dangling Participles', 'Adjective vs Adverb', 'Comparative & Superlative Precision'],
  },
  {
    day: 5,
    title: 'Prepositional Errors & Fixed Collocations',
    subtopic: 'Spotting Errors',
    blockLabel: 'Days 1–8 · Spotting Errors & Sentence Improvement',
    plannedTopics: ['Redundant Prepositions', 'Verb + Preposition Pairs', 'Adjective + Preposition Errors'],
  },
  {
    day: 6,
    title: 'Conjunctions, Correlatives & Clause Linking',
    subtopic: 'Spotting Errors',
    blockLabel: 'Days 1–8 · Spotting Errors & Sentence Improvement',
    plannedTopics: ['Scarcely/Hardly...When', 'No Sooner...Than', 'Unless/Until & Lest...Should'],
  },
  {
    day: 7,
    title: 'Parallelism, Pronouns & Active-Passive Precision',
    subtopic: 'Sentence Improvement',
    blockLabel: 'Days 1–8 · Spotting Errors & Sentence Improvement',
    plannedTopics: ['Parallel Structure', 'Relative Pronouns (Who/Whom)', 'Reflexive & Possessive Cases'],
  },
  {
    day: 8,
    title: 'Grammar Synthesis — Mixed Error & Improvement Drill',
    subtopic: 'Spotting Errors',
    blockLabel: 'Days 1–8 · Spotting Errors & Sentence Improvement',
    plannedTopics: ['Mixed Spotting Errors', 'Sentence Improvement', 'CDS High-Frequency Traps'],
  },

  // Days 9–14: Parts of Speech & Fill in the Blanks
  {
    day: 9,
    title: 'Parts of Speech I — Nouns, Pronouns & Determiners',
    subtopic: 'Parts of Speech',
    blockLabel: 'Days 9–14 · Parts of Speech & Fill in the Blanks',
    plannedTopics: ['Demonstrative & Distributive Pronouns', 'Determiners vs Pronouns', 'Gerunds & Verbal Nouns'],
  },
  {
    day: 10,
    title: 'Parts of Speech II — Verbs, Participles & Modals',
    subtopic: 'Parts of Speech',
    blockLabel: 'Days 9–14 · Parts of Speech & Fill in the Blanks',
    plannedTopics: ['Transitive & Intransitive Verbs', 'Present/Past Participles', 'Auxiliary & Linking Verbs'],
  },
  {
    day: 11,
    title: 'Parts of Speech III — Adjectives, Adverbs & Prepositions',
    subtopic: 'Parts of Speech',
    blockLabel: 'Days 9–14 · Parts of Speech & Fill in the Blanks',
    plannedTopics: ['Adverb vs Preposition Dual Roles', 'Intensifiers & Adverbs of Degree', 'Conjunction vs Preposition'],
  },
  {
    day: 12,
    title: 'Fill in the Blanks I — Prepositions & Fixed Usage',
    subtopic: 'Fill in the Blanks',
    blockLabel: 'Days 9–14 · Parts of Speech & Fill in the Blanks',
    plannedTopics: ['Spatial & Temporal Prepositions', 'Formal Verbs + Prepositions', 'Adjective Collocations'],
  },
  {
    day: 13,
    title: 'Fill in the Blanks II — Phrasal Verbs in Context',
    subtopic: 'Fill in the Blanks',
    blockLabel: 'Days 9–14 · Parts of Speech & Fill in the Blanks',
    plannedTopics: ['Call, Put, Bring & Take Phrasals', 'Break, Look & Turn Phrasals', 'Formal Academic Verbs'],
  },
  {
    day: 14,
    title: 'Fill in the Blanks III — Determiners, Tenses & Connectors',
    subtopic: 'Fill in the Blanks',
    blockLabel: 'Days 9–14 · Parts of Speech & Fill in the Blanks',
    plannedTopics: ['Few/A Few & Little/A Little', 'Subordinating Conjunctions', 'Contextual Grammar Cloze'],
  },

  // Days 15–22: Vocabulary in Context — Synonyms, Antonyms & Word Meanings
  {
    day: 15,
    title: 'Synonyms in Context I — Governance & Discourse',
    subtopic: 'Vocabulary in Context',
    blockLabel: 'Days 15–22 · Vocabulary in Context',
    plannedTopics: ['Contextual Synonyms', 'Formal Editorial Lexicon', 'Nuance & Register'],
  },
  {
    day: 16,
    title: 'Synonyms in Context II — Character, Temperament & Action',
    subtopic: 'Vocabulary in Context',
    blockLabel: 'Days 15–22 · Vocabulary in Context',
    plannedTopics: ['Personality Adjectives', 'Action & Attitude Verbs', 'CDS High-Yield Roots'],
  },
  {
    day: 17,
    title: 'Synonyms in Context III — Academic & Analytical Register',
    subtopic: 'Vocabulary in Context',
    blockLabel: 'Days 15–22 · Vocabulary in Context',
    plannedTopics: ['Scientific & Logical Terms', 'Precision Adjectives', 'Latin & Greek Roots'],
  },
  {
    day: 18,
    title: 'Synonyms in Context IV — Literature, Rhetoric & Conflict',
    subtopic: 'Vocabulary in Context',
    blockLabel: 'Days 15–22 · Vocabulary in Context',
    plannedTopics: ['Rhetorical Vocabulary', 'Military & Diplomatic Register', 'Contextual Clues'],
  },
  {
    day: 19,
    title: 'Antonyms in Context I — Precision & Contrast',
    subtopic: 'Vocabulary in Context',
    blockLabel: 'Days 15–22 · Vocabulary in Context',
    plannedTopics: ['Contextual Antonyms', 'Polarity Shifts', 'Tone Opposites'],
  },
  {
    day: 20,
    title: 'Antonyms in Context II — Policy, Ethics & Argument',
    subtopic: 'Vocabulary in Context',
    blockLabel: 'Days 15–22 · Vocabulary in Context',
    plannedTopics: ['Moral & Civic Vocabulary', 'Abstract Nouns & Opposites', 'Eliminating Near-Synonyms'],
  },
  {
    day: 21,
    title: 'Antonyms in Context III — Intensity, Duration & Scale',
    subtopic: 'Vocabulary in Context',
    blockLabel: 'Days 15–22 · Vocabulary in Context',
    plannedTopics: ['Ephemeral vs Perennial', 'Abundance vs Scarcity', 'Restraint vs Excess'],
  },
  {
    day: 22,
    title: 'Vocabulary Synthesis — Mixed Synonyms & Antonyms',
    subtopic: 'Vocabulary in Context',
    blockLabel: 'Days 15–22 · Vocabulary in Context',
    plannedTopics: ['Mixed Contextual Synonyms', 'Mixed Contextual Antonyms', 'High-Frequency CDS Words'],
  },

  // Days 23–28: Idioms & Phrases, Confusing Word Pairs / Homonyms, Match-the-List
  {
    day: 23,
    title: 'Idioms & Phrases I — Everyday & Parliamentary Usage',
    subtopic: 'Idioms & Homonyms',
    blockLabel: 'Days 23–28 · Idioms, Homonyms & Match-the-List',
    plannedTopics: ['Classical English Idioms', 'Figurative Meanings', 'Sentence Context Clues'],
  },
  {
    day: 24,
    title: 'Idioms & Phrases II — Strategy, Risk & Decision-Making',
    subtopic: 'Idioms & Homonyms',
    blockLabel: 'Days 23–28 · Idioms, Homonyms & Match-the-List',
    plannedTopics: ['Historical & Maritime Idioms', 'Conflict & Diplomacy Idioms', 'Distractor Elimination'],
  },
  {
    day: 25,
    title: 'Confusing Word Pairs & Homonyms I (2024–2026 Pattern)',
    subtopic: 'Idioms & Homonyms',
    blockLabel: 'Days 23–28 · Idioms, Homonyms & Match-the-List',
    plannedTopics: ['Homophones in Context', 'Paronyms (Elicit/Illicit)', 'Usage Precision'],
  },
  {
    day: 26,
    title: 'Confusing Word Pairs & Homonyms II (2024–2026 Pattern)',
    subtopic: 'Idioms & Homonyms',
    blockLabel: 'Days 23–28 · Idioms, Homonyms & Match-the-List',
    plannedTopics: ['Near-Sounding Verbs & Nouns', 'Spelling & Semantic Shifts', 'Paired Meaning Checks'],
  },
  {
    day: 27,
    title: 'Match-the-List Vocabulary I — Words & Definitions',
    subtopic: 'Idioms & Homonyms',
    blockLabel: 'Days 23–28 · Idioms, Homonyms & Match-the-List',
    plannedTopics: ['List-I / List-II Vocabulary', 'One-Word Substitutions', '2024–2026 CDS Format'],
  },
  {
    day: 28,
    title: 'Idioms, Homonyms & Match-the-List — Combined Drill',
    subtopic: 'Idioms & Homonyms',
    blockLabel: 'Days 23–28 · Idioms, Homonyms & Match-the-List',
    plannedTopics: ['Idioms in Sentences', 'Homonym Pairs', 'Match-the-List Synthesis'],
  },

  // Days 29–35: Ordering of Words (PQRS) & Ordering of Sentences (S1–S6)
  {
    day: 29,
    title: 'Ordering of Words in a Sentence (PQRS) I — Syntax Anchors',
    subtopic: 'Ordering (PQRS & S1–S6)',
    blockLabel: 'Days 29–35 · Ordering of Words & Sentences',
    plannedTopics: ['Subject-Verb-Object Links', 'Prepositional Bridges', 'Relative Clause Pairing'],
  },
  {
    day: 30,
    title: 'Ordering of Words in a Sentence (PQRS) II — Complex Clauses',
    subtopic: 'Ordering (PQRS & S1–S6)',
    blockLabel: 'Days 29–35 · Ordering of Words & Sentences',
    plannedTopics: ['Subordinate Clause Order', 'Modifier Attachment', 'Logical Sequence'],
  },
  {
    day: 31,
    title: 'Ordering of Words in a Sentence (PQRS) III — Editorial Prose',
    subtopic: 'Ordering (PQRS & S1–S6)',
    blockLabel: 'Days 29–35 · Ordering of Words & Sentences',
    plannedTopics: ['Contrast & Cause Markers', 'Parallel Phrase Sequencing', 'Fast Pair Elimination'],
  },
  {
    day: 32,
    title: 'Ordering of Sentences in a Passage (S1–S6) I — Chronology',
    subtopic: 'Ordering (PQRS & S1–S6)',
    blockLabel: 'Days 29–35 · Ordering of Words & Sentences',
    plannedTopics: ['Opening Hook from S1', 'Pronoun Reference Chains', 'Closing Convergence to S6'],
  },
  {
    day: 33,
    title: 'Ordering of Sentences in a Passage (S1–S6) II — Cause & Argument',
    subtopic: 'Ordering (PQRS & S1–S6)',
    blockLabel: 'Days 29–35 · Ordering of Words & Sentences',
    plannedTopics: ['Claim-Evidence-Contrast Flow', 'Discourse Connectors', 'Mandatory Pairs'],
  },
  {
    day: 34,
    title: 'Ordering of Sentences in a Passage (S1–S6) III — Science & Society',
    subtopic: 'Ordering (PQRS & S1–S6)',
    blockLabel: 'Days 29–35 · Ordering of Words & Sentences',
    plannedTopics: ['Expository Paragraphs', 'General-to-Specific Flow', 'Coherence Audits'],
  },
  {
    day: 35,
    title: 'Combined Ordering Mastery — PQRS & S1–S6 Sprint',
    subtopic: 'Ordering (PQRS & S1–S6)',
    blockLabel: 'Days 29–35 · Ordering of Words & Sentences',
    plannedTopics: ['Mixed PQRS Sentences', 'Mixed S1–S6 Passages', 'Speed & Accuracy'],
  },

  // Days 36–42: Cloze Comprehension & Reading Comprehension
  {
    day: 36,
    title: 'Cloze Passages I — Governance, Climate & Civic Institutions',
    subtopic: 'Cloze & Comprehension',
    blockLabel: 'Days 36–42 · Cloze & Reading Comprehension',
    plannedTopics: ['Contextual Collocation', 'Discourse Cohesion', 'Grammar-Driven Cloze'],
  },
  {
    day: 37,
    title: 'Cloze Passages II — Science, Technology & Public Health',
    subtopic: 'Cloze & Comprehension',
    blockLabel: 'Days 36–42 · Cloze & Reading Comprehension',
    plannedTopics: ['Precision Verbs & Nouns', 'Logical Connectors', 'Tone Consistency'],
  },
  {
    day: 38,
    title: 'Cloze Passages III — History, Culture & Economic Transitions',
    subtopic: 'Cloze & Comprehension',
    blockLabel: 'Days 36–42 · Cloze & Reading Comprehension',
    plannedTopics: ['Formal Register Cloze', 'Idiomatic Prepositions', 'Semantic Nuance'],
  },
  {
    day: 39,
    title: 'Reading Comprehension I — Main Idea & Explicit Detail',
    subtopic: 'Cloze & Comprehension',
    blockLabel: 'Days 36–42 · Cloze & Reading Comprehension',
    plannedTopics: ['Central Theme Identification', 'Factual Verification', 'Eliminating Extreme Claims'],
  },
  {
    day: 40,
    title: 'Reading Comprehension II — Inference & Logical Implication',
    subtopic: 'Cloze & Comprehension',
    blockLabel: 'Days 36–42 · Cloze & Reading Comprehension',
    plannedTopics: ['Drawing Valid Inferences', 'Authorial Assumptions', 'Vocabulary in Passage'],
  },
  {
    day: 41,
    title: 'Reading Comprehension III — Author Tone, Attitude & Structure',
    subtopic: 'Cloze & Comprehension',
    blockLabel: 'Days 36–42 · Cloze & Reading Comprehension',
    plannedTopics: ['Tone & Attitude Analysis', 'Argument Structure', 'Critical Evaluation'],
  },
  {
    day: 42,
    title: 'Combined Comprehension — Cloze & Reading Passages',
    subtopic: 'Cloze & Comprehension',
    blockLabel: 'Days 36–42 · Cloze & Reading Comprehension',
    plannedTopics: ['Dual Cloze Passages', 'Dual Reading Passages', 'Time-Paced Reading'],
  },

  // Days 43–50: Full-Syllabus Mixed CDS English PYQ Drills
  {
    day: 43,
    title: 'Full-Syllabus Mixed CDS English Drill I',
    subtopic: 'Spotting Errors',
    blockLabel: 'Days 43–50 · Full-Syllabus Mixed PYQ Drills',
    plannedTopics: ['Grammar & Parts of Speech', 'Vocab & Idioms', 'PQRS & Comprehension'],
  },
  {
    day: 44,
    title: 'Full-Syllabus Mixed CDS English Drill II',
    subtopic: 'Vocabulary in Context',
    blockLabel: 'Days 43–50 · Full-Syllabus Mixed PYQ Drills',
    plannedTopics: ['Spotting Errors & Blanks', 'Synonyms & Antonyms', 'S1–S6 & Cloze'],
  },
  {
    day: 45,
    title: 'Full-Syllabus Mixed CDS English Drill III',
    subtopic: 'Idioms & Homonyms',
    blockLabel: 'Days 43–50 · Full-Syllabus Mixed PYQ Drills',
    plannedTopics: ['Sentence Improvement', 'Homonyms & Match-the-List', 'Reading Comprehension'],
  },
  {
    day: 46,
    title: 'Full-Syllabus Mixed CDS English Drill IV',
    subtopic: 'Ordering (PQRS & S1–S6)',
    blockLabel: 'Days 43–50 · Full-Syllabus Mixed PYQ Drills',
    plannedTopics: ['Error Detection & Usage', 'Vocabulary in Context', 'PQRS & Cloze'],
  },
  {
    day: 47,
    title: 'Full-Syllabus Mixed CDS English Drill V',
    subtopic: 'Cloze & Comprehension',
    blockLabel: 'Days 43–50 · Full-Syllabus Mixed PYQ Drills',
    plannedTopics: ['Parts of Speech & Blanks', 'Idioms & Synonyms', 'S1–S6 & Comprehension'],
  },
  {
    day: 48,
    title: 'Full-Syllabus Mixed CDS English Drill VI',
    subtopic: 'Sentence Improvement',
    blockLabel: 'Days 43–50 · Full-Syllabus Mixed PYQ Drills',
    plannedTopics: ['2024–2026 CDS Patterns', 'Grammar & Ordering', 'Cloze Passage'],
  },
  {
    day: 49,
    title: 'Full-Syllabus Mixed CDS English Drill VII',
    subtopic: 'Parts of Speech',
    blockLabel: 'Days 43–50 · Full-Syllabus Mixed PYQ Drills',
    plannedTopics: ['Full Paper-Style Mix', 'Negative-Marking Calibration', 'Reading Comprehension'],
  },
  {
    day: 50,
    title: 'Grand Capstone Mock — UPSC CDS English',
    subtopic: 'Cloze & Comprehension',
    blockLabel: 'Days 43–50 · Full-Syllabus Mixed PYQ Drills',
    plannedTopics: ['Complete CDS English Syllabus', 'All 13 Official Formats', 'Final 100-Mark Projection'],
  },
] as const;

export function buildCdsEnglishBlueprints(verifiedCountByDay: Map<number, number>): DayCurriculumBlueprint[] {
  return CDS_ENGLISH_DAY_PLANS.map((spec) => {
    const verifiedCount = verifiedCountByDay.get(spec.day) ?? 0;
    return {
      day: spec.day,
      examId: 'cds',
      subject: 'cds-english',
      title: spec.title,
      subjectCoverage: 'cds-english',
      focusSubjects: ['cds-english'],
      plannedTopics: [...spec.plannedTopics],
      blockLabel: spec.blockLabel,
      totalSlots: 20,
      verifiedCount,
      status: verifiedCount === 20 ? 'Ready' : 'Pending Audit',
    };
  });
}
