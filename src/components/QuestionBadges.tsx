import React from 'react';
import {
  DIFFICULTY_TIER_BADGE_CLASSES,
  getSubjectMeta,
  mapDifficultyToTier,
} from '../data/subjects';
import type {
  DifficultyLevel,
  DifficultyTier,
  NumericDifficultyLevel,
  PaperOneSubjectSlug,
} from '../types/quiz';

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

interface CutoffBadgeProps {
  questionCutoff?: number;
  difficultyLevel?: NumericDifficultyLevel;
  cumulativeCutoff?: number;
  totalCutoff?: number;
  cutoffPercent?: number;
  gardenIsLight?: boolean;
}

export const CutoffBadge: React.FC<CutoffBadgeProps> = ({
  questionCutoff,
  difficultyLevel,
  cumulativeCutoff,
  totalCutoff,
  cutoffPercent,
  gardenIsLight = true,
}) => {
  if (typeof questionCutoff !== 'number' || !Number.isFinite(questionCutoff)) {
    return null;
  }

  const tooltipParts: string[] = [];
  if (difficultyLevel) tooltipParts.push(`Level ${difficultyLevel}/5`);
  tooltipParts.push(`Question cutoff contribution: +${questionCutoff.toFixed(2)} marks`);
  if (typeof cumulativeCutoff === 'number') {
    tooltipParts.push(
      `Cumulative cutoff here: ${cumulativeCutoff.toFixed(2)}${
        typeof totalCutoff === 'number' ? ` / ${totalCutoff.toFixed(2)}` : ''
      }${typeof cutoffPercent === 'number' ? ` (${cutoffPercent}%)` : ''}`
    );
  }

  return (
    <span
      className={`inline-flex items-center gap-1 rounded border px-2 py-0.5 font-mono text-[11px] font-medium tabular-nums whitespace-nowrap ${
        gardenIsLight
          ? 'bg-[#F3F1EC]/90 border-[#D8D3C8] text-[#3F3A34]'
          : 'bg-white/[0.08] border-white/18 text-[#EAE2E4]'
      }`}
      title={tooltipParts.join(' · ')}
    >
      {difficultyLevel ? <span className="opacity-75">L{difficultyLevel}</span> : null}
      <span>Cutoff +{questionCutoff.toFixed(2)}</span>
    </span>
  );
};
