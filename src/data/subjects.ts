import type { DifficultyLevel, DifficultyTier, PaperOneSubjectSlug } from '../types/quiz';

export interface PaperOneSubjectConfig {
  slug: PaperOneSubjectSlug;
  name: string;
  shortName: string;
  description: string;
  subtopics: readonly string[];
  accentHex: string;
  badgeClass: string;
  dotClass: string;
  activeTabClass: string;
}

export const PAPER_ONE_SUBJECTS: readonly PaperOneSubjectConfig[] = [
  {
    slug: 'mental-ability',
    name: 'General Mental Ability',
    shortName: 'Mental Ability',
    description:
      'Logical reasoning, quantitative aptitude, numerical ability, and data interpretation.',
    subtopics: [
      'Logical Reasoning',
      'Quantitative Aptitude',
      'Numerical Ability',
      'Data Interpretation',
    ],
    accentHex: '#475569',
    badgeClass: 'bg-slate-100 text-slate-800 border-slate-300',
    dotClass: 'bg-slate-600',
    activeTabClass: 'bg-slate-800 text-white border-slate-800',
  },
  {
    slug: 'general-science',
    name: 'General Science',
    shortName: 'General Science',
    description:
      'Everyday science, physics, chemistry, biology, IT, biotechnology, and environmental science.',
    subtopics: [
      'Everyday Science',
      'Physics',
      'Chemistry',
      'Biology',
      'Human Physiology',
      'IT & Biotechnology',
      'Environmental Science',
    ],
    accentHex: '#1B4332',
    badgeClass: 'bg-[#E9F2EE] text-[#1B4332] border-[#BDD6CA]',
    dotClass: 'bg-[#1B4332]',
    activeTabClass: 'bg-[#1B4332] text-white border-[#1B4332]',
  },
  {
    slug: 'polity-economy',
    name: 'Indian Polity & Economy',
    shortName: 'Polity & Economy',
    description:
      'Constitution & political system, public administration, economic development, internal/regional security, and human rights.',
    subtopics: [
      'Constitution & Political System',
      'Public Administration',
      'Economic Development',
      'Internal & Regional Security',
      'Human Rights',
    ],
    accentHex: '#5B21B6',
    badgeClass: 'bg-violet-50 text-violet-900 border-violet-200',
    dotClass: 'bg-violet-700',
    activeTabClass: 'bg-violet-900 text-white border-violet-900',
  },
  {
    slug: 'history',
    name: 'History of India',
    shortName: 'History',
    description:
      'Ancient, medieval, and modern India, growth of nationalism, and the Indian freedom movement.',
    subtopics: [
      'Ancient India',
      'Medieval India',
      'Modern India',
      'Growth of Nationalism',
      'Freedom Movement',
    ],
    accentHex: '#92400E',
    badgeClass: 'bg-amber-50 text-amber-900 border-amber-200',
    dotClass: 'bg-amber-700',
    activeTabClass: 'bg-amber-900 text-white border-amber-900',
  },
  {
    slug: 'geography',
    name: 'Indian & World Geography',
    shortName: 'Geography',
    description:
      'Physical, social, and economic geography of India and the world.',
    subtopics: [
      'Physical Geography',
      'Indian Geography',
      'World Geography',
      'Social & Economic Geography',
    ],
    accentHex: '#0F766E',
    badgeClass: 'bg-teal-50 text-teal-900 border-teal-200',
    dotClass: 'bg-teal-700',
    activeTabClass: 'bg-teal-900 text-white border-teal-900',
  },
] as const;

export const PAPER_ONE_SUBJECT_MAP: Record<PaperOneSubjectSlug, PaperOneSubjectConfig> =
  PAPER_ONE_SUBJECTS.reduce(
    (acc, subject) => {
      acc[subject.slug] = subject;
      return acc;
    },
    {} as Record<PaperOneSubjectSlug, PaperOneSubjectConfig>
  );

export function getSubjectMeta(slug: PaperOneSubjectSlug | string): PaperOneSubjectConfig {
  const normalized = normalizeSubjectSlug(slug);
  return PAPER_ONE_SUBJECT_MAP[normalized];
}

export function isPaperOneSubjectSlug(value: string): value is PaperOneSubjectSlug {
  return value in PAPER_ONE_SUBJECT_MAP;
}

/**
 * Normalizes canonical slugs, full official names, and legacy General Science
 * sub-discipline names ('Physics', 'Chemistry', 'Biology', etc.) into one of the
 * 5 official UPSC CAPF (AC) Paper-I subject slugs for 100% backward compatibility.
 */
export function normalizeSubjectSlug(raw: string): PaperOneSubjectSlug {
  const trimmed = raw.trim();
  if (trimmed in PAPER_ONE_SUBJECT_MAP) {
    return trimmed as PaperOneSubjectSlug;
  }

  const lower = trimmed.toLowerCase();

  if (
    lower.includes('mental') ||
    lower.includes('aptitude') ||
    lower.includes('reasoning') ||
    lower.includes('numerical') ||
    lower.includes('data interpretation')
  ) {
    return 'mental-ability';
  }
  if (
    lower.includes('polity') ||
    lower.includes('constitution') ||
    lower.includes('economy') ||
    lower.includes('economic') ||
    lower.includes('public administration') ||
    lower.includes('human rights')
  ) {
    return 'polity-economy';
  }
  if (
    lower.includes('history') ||
    lower.includes('nationalism') ||
    lower.includes('freedom movement') ||
    lower.includes('ancient') ||
    lower.includes('medieval')
  ) {
    return 'history';
  }
  if (lower.includes('geography') || lower.includes('geomorph') || lower.includes('climatology')) {
    return 'geography';
  }

  // Legacy General Science disciplines & General Science label
  return 'general-science';
}

export function mapDifficultyToTier(difficulty: DifficultyLevel): DifficultyTier {
  if (difficulty === 'Basic') return 'Easy';
  if (difficulty === 'Standard') return 'Medium';
  return 'Hard';
}

export const DIFFICULTY_TIER_BADGE_CLASSES: Record<DifficultyTier, string> = {
  Easy: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  Medium: 'bg-amber-50 text-amber-900 border-amber-200',
  Hard: 'bg-rose-50 text-rose-900 border-rose-200',
};
