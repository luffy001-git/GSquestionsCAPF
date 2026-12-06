import React from 'react';
import {
  DIFFICULTY_TIER_BADGE_CLASSES,
  getSubjectMeta,
  mapDifficultyToTier,
} from '../data/subjects';
import type { DifficultyLevel, DifficultyTier, PaperOneSubjectSlug } from '../types/quiz';

interface SubjectBadgeProps {
  subject: PaperOneSubjectSlug | string;
  compact?: boolean;
}

export const SubjectBadge: React.FC<SubjectBadgeProps> = ({ subject, compact = false }) => {
  const meta = getSubjectMeta(subject);
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded border px-2 py-0.5 text-[11px] font-semibold tracking-tight ${meta.badgeClass}`}
      title={meta.name}
    >
      <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${meta.dotClass}`} aria-hidden="true" />
      <span className="truncate">{compact ? meta.shortName : meta.name}</span>
    </span>
  );
};

interface DifficultyBadgeProps {
  difficulty: DifficultyLevel;
  difficultyTier?: DifficultyTier;
  showDetailed?: boolean;
}

export const DifficultyBadge: React.FC<DifficultyBadgeProps> = ({
  difficulty,
  difficultyTier,
  showDetailed = false,
}) => {
  const tier = difficultyTier ?? mapDifficultyToTier(difficulty);
  return (
    <span
      className={`inline-flex items-center rounded border px-2 py-0.5 text-[11px] font-semibold ${DIFFICULTY_TIER_BADGE_CLASSES[tier]}`}
      title={`Difficulty tier: ${tier} (${difficulty})`}
    >
      {showDetailed ? `${tier} · ${difficulty}` : tier}
    </span>
  );
};
