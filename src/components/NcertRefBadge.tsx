import React from 'react';
import { BookOpen } from 'lucide-react';
import type { NcertRef } from '../types/quiz';

interface NcertRefBadgeProps {
  ncertRef: NcertRef;
  compact?: boolean;
}

export const NcertRefBadge: React.FC<NcertRefBadgeProps> = ({ ncertRef, compact = false }) => {
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-lg bg-[#EAF2F7] border border-[#C9DCE8] text-[#264962] font-medium leading-snug ${
        compact ? 'px-2 py-0.5 text-[11px]' : 'px-2.5 py-1 text-xs'
      }`}
    >
      <BookOpen className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
      <span>
        <span className="font-semibold">
          {ncertRef.class.startsWith('Class') ? `NCERT ${ncertRef.class}` : ncertRef.class}{' '}
          {ncertRef.subject}
        </span>{' '}
        <span aria-hidden="true">·</span> {ncertRef.chapter}
      </span>
    </span>
  );
};
