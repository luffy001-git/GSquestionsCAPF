import React from 'react';
import type { CdsEnglishFormat, OrderingParts } from '../types/quiz';

const FORMAT_LABELS: Record<CdsEnglishFormat, string> = {
  'spotting-error': 'Spotting Errors',
  'sentence-improvement': 'Sentence Improvement',
  'parts-of-speech': 'Parts of Speech',
  'fill-blank': 'Fill in the Blanks',
  synonym: 'Synonyms',
  antonym: 'Antonyms',
  idiom: 'Idioms & Phrases',
  homonym: 'Homonyms & Confusing Pairs',
  'match-list': 'Match-the-List',
  pqrs: 'Sentence Ordering (PQRS)',
  's1-s6': 'Passage Ordering (S1–S6)',
  cloze: 'Cloze Passage',
  comprehension: 'Reading Comprehension',
};

export function formatCdsFormatLabel(format?: CdsEnglishFormat): string | null {
  if (!format) return null;
  return FORMAT_LABELS[format] ?? null;
}

/**
 * Formats a concise `Format · Topic` metadata line without repeating the format
 * prefix when `topic` already begins with e.g. "Synonyms · ", "PQRS · ", or "Cloze · ".
 */
export function formatQuestionMetadataLine(
  formatLabel: string | null,
  subtopic: string | undefined,
  topic: string | undefined
): string {
  const lead = formatLabel ?? subtopic ?? '';
  if (!topic) return lead;

  const cleanedTopic = topic
    .replace(
      /^(Synonyms|Antonyms|Idioms|PQRS|S1[–-]S6|Cloze|Reading Comprehension)\s*·\s*/i,
      ''
    )
    .trim();

  if (!cleanedTopic || cleanedTopic.toLowerCase() === lead.toLowerCase()) {
    return lead || topic;
  }
  return lead ? `${lead} · ${cleanedTopic}` : cleanedTopic;
}

/**
 * Safely renders inline `[[highlighted]]` tokens as bold + underlined JSX spans
 * without ever using dangerouslySetInnerHTML.
 */
export function renderInlineHighlights(text: string): React.ReactNode {
  if (!text.includes('[[')) return text;

  const parts = text.split(/(\[\[[^\]]+\]\])/g);
  return parts.map((segment, index) => {
    if (segment.startsWith('[[') && segment.endsWith(']]') && segment.length > 4) {
      const inner = segment.slice(2, -2);
      return (
        <strong
          key={`hl-${index}`}
          className="font-semibold underline decoration-2 underline-offset-4 decoration-[#264962] text-[#1A3548] bg-[#EAF2F7]/65 px-1 rounded-xs"
        >
          {inner}
        </strong>
      );
    }
    return <React.Fragment key={`txt-${index}`}>{segment}</React.Fragment>;
  });
}

function renderPassageParagraph(paragraph: string, activeBlank?: string): React.ReactNode {
  const tokenRegex = /(\[\d+\]|\[\[[^\]]+\]\])/g;
  const parts = paragraph.split(tokenRegex);
  const normalizedActive = activeBlank?.trim();

  return parts.map((part, idx) => {
    if (/^\[\d+\]$/.test(part)) {
      const isCurrent = normalizedActive === part;
      return (
        <span
          key={`blank-${idx}`}
          className={`inline-flex items-center font-mono text-xs font-semibold rounded px-1.5 py-0.5 mx-0.5 align-baseline ${
            isCurrent
              ? 'bg-[#264962] text-white ring-2 ring-[#264962]/20'
              : 'bg-[#EFECE5] text-[#5E5952] border border-[#DDD7CC]'
          }`}
        >
          {part}
        </span>
      );
    }
    if (part.startsWith('[[') && part.endsWith(']]') && part.length > 4) {
      return (
        <strong
          key={`phl-${idx}`}
          className="font-semibold underline decoration-2 underline-offset-4 decoration-[#264962] text-[#1A3548]"
        >
          {part.slice(2, -2)}
        </strong>
      );
    }
    return <React.Fragment key={`pt-${idx}`}>{part}</React.Fragment>;
  });
}

interface PassagePaneProps {
  passageTitle?: string;
  passageText: string;
  activeBlank?: string;
  compact?: boolean;
}

export const PassagePane: React.FC<PassagePaneProps> = ({
  passageTitle,
  passageText,
  activeBlank,
  compact = false,
}) => {
  const paragraphs = passageText
    .split(/\n{2,}/)
    .map((p) => p.trim())
    .filter(Boolean);

  return (
    <div className={compact ? 'space-y-2.5' : 'space-y-3.5'}>
      {passageTitle && (
        <div className="space-y-0.5">
          <p className="text-[11px] font-mono uppercase tracking-wide text-[#5E5952]">
            {activeBlank ? `Cloze Passage · Active Blank ${activeBlank}` : 'Reading Passage'}
          </p>
          <h3 className="font-display text-base sm:text-lg font-semibold text-[#23211E] leading-snug">
            {passageTitle}
          </h3>
        </div>
      )}
      <div
        className={`space-y-3 text-[#2D2A26] ${
          compact ? 'text-[13px] leading-relaxed' : 'text-[14px] sm:text-[15px] leading-[1.75]'
        }`}
      >
        {paragraphs.map((para, idx) => (
          <p key={idx}>{renderPassageParagraph(para, activeBlank)}</p>
        ))}
      </div>
    </div>
  );
};

interface ParsedMatchList {
  instruction: string;
  leftItems: Array<{ code: string; text: string }>;
  rightItems: Array<{ code: string; text: string }>;
}

function parseMatchListStem(stem: string): ParsedMatchList | null {
  const lines = stem
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);
  const listOneLine = lines.find((l) => l.startsWith('LIST_I:'));
  const listTwoLine = lines.find((l) => l.startsWith('LIST_II:'));
  if (!listOneLine || !listTwoLine) return null;

  const instruction =
    lines.find((l) => !l.startsWith('LIST_I:') && !l.startsWith('LIST_II:')) ??
    'Match List-I with List-II and select the correct answer using the code given below:';

  const parseEntries = (raw: string, prefix: string) =>
    raw
      .slice(prefix.length)
      .split('|')
      .map((item) => item.trim())
      .filter(Boolean)
      .map((entry) => {
        const match = /^([A-D1-4])[.)]\s*(.+)$/.exec(entry);
        if (match) {
          return { code: match[1], text: match[2].trim() };
        }
        return { code: '·', text: entry };
      });

  return {
    instruction,
    leftItems: parseEntries(listOneLine, 'LIST_I:'),
    rightItems: parseEntries(listTwoLine, 'LIST_II:'),
  };
}

function renderSpottingErrorLine(sentenceLine: string): React.ReactNode {
  const segments = sentenceLine.split(/\s*\/\s*/).filter(Boolean);
  if (segments.length < 3) {
    return renderInlineHighlights(sentenceLine);
  }

  return (
    <span className="inline">
      {segments.map((seg, idx) => {
        const match = /^\(([a-dA-D])\)\s*(.+)$/.exec(seg.trim());
        return (
          <React.Fragment key={`err-seg-${idx}`}>
            {idx > 0 && (
              <span className="mx-1.5 text-[#A0998E] font-mono select-none" aria-hidden="true">
                /
              </span>
            )}
            {match ? (
              <span className="inline">
                <span className="font-mono text-xs font-semibold text-[#264962] mr-1">
                  ({match[1].toLowerCase()})
                </span>
                <span>{renderInlineHighlights(match[2])}</span>
              </span>
            ) : (
              <span>{renderInlineHighlights(seg)}</span>
            )}
          </React.Fragment>
        );
      })}
    </span>
  );
}

interface QuestionStemRendererProps {
  stem: string;
  orderNumber?: number;
  questionFormat?: CdsEnglishFormat;
  parts?: OrderingParts;
  s1?: string;
  s6?: string;
  compact?: boolean;
}

export const QuestionStemRenderer: React.FC<QuestionStemRendererProps> = ({
  stem,
  orderNumber,
  questionFormat,
  parts,
  s1,
  s6,
  compact = false,
}) => {
  const textSizeClass = compact
    ? 'text-sm sm:text-[15px] leading-relaxed'
    : 'text-base sm:text-[17px] leading-[1.68]';

  // 1. Match-the-List structured two-column table
  if (questionFormat === 'match-list' || (stem.includes('LIST_I:') && stem.includes('LIST_II:'))) {
    const parsed = parseMatchListStem(stem);
    if (parsed) {
      const rowCount = Math.max(parsed.leftItems.length, parsed.rightItems.length);
      return (
        <div className="space-y-3.5">
          <p className={`font-sans font-medium text-[#23211E] ${textSizeClass}`}>
            {orderNumber !== undefined && (
              <span className="font-mono text-[#5E5952] mr-2 tabular-nums">{orderNumber}.</span>
            )}
            {renderInlineHighlights(parsed.instruction)}
          </p>

          <div className="overflow-x-auto rounded-xl border border-[#E6E2DA] bg-[#FAF9F6]">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-[#E6E2DA] bg-[#F3F1EC] text-xs font-semibold text-[#5E5952]">
                  <th className="py-2.5 px-3.5 w-1/2">List-I (Term / Word)</th>
                  <th className="py-2.5 px-3.5 w-1/2 border-l border-[#E6E2DA]">
                    List-II (Meaning)
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EFECE5] text-[#23211E]">
                {Array.from({ length: rowCount }, (_, i) => {
                  const left = parsed.leftItems[i];
                  const right = parsed.rightItems[i];
                  return (
                    <tr key={i} className="bg-white/70">
                      <td className="py-2.5 px-3.5 align-top">
                        {left && (
                          <div className="flex items-start gap-2">
                            <span className="font-mono text-xs font-semibold text-[#264962] mt-0.5 shrink-0">
                              {left.code}.
                            </span>
                            <span className="font-medium">{left.text}</span>
                          </div>
                        )}
                      </td>
                      <td className="py-2.5 px-3.5 align-top border-l border-[#EFECE5]">
                        {right && (
                          <div className="flex items-start gap-2">
                            <span className="font-mono text-xs font-semibold text-[#5E5952] mt-0.5 shrink-0">
                              {right.code}.
                            </span>
                            <span>{right.text}</span>
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      );
    }
  }

  // 2. PQRS and S1–S6 Ordering structured rows
  if ((questionFormat === 'pqrs' || questionFormat === 's1-s6') && parts) {
    const rows: Array<{ label: string; text: string; isAnchor?: boolean }> = [];
    if (s1) {
      rows.push({ label: 'S1', text: s1, isAnchor: true });
    }
    rows.push(
      { label: 'P', text: parts.P },
      { label: 'Q', text: parts.Q },
      { label: 'R', text: parts.R },
      { label: 'S', text: parts.S }
    );
    if (s6) {
      rows.push({ label: 'S6', text: s6, isAnchor: true });
    }

    return (
      <div className="space-y-3.5">
        <p className={`font-sans font-medium text-[#23211E] ${textSizeClass}`}>
          {orderNumber !== undefined && (
            <span className="font-mono text-[#5E5952] mr-2 tabular-nums">{orderNumber}.</span>
          )}
          {renderInlineHighlights(stem)}
        </p>

        <div className="rounded-xl border border-[#E6E2DA] divide-y divide-[#EFECE5] overflow-hidden">
          {rows.map((row) => (
            <div
              key={row.label}
              className={`px-3.5 py-2.5 flex items-start gap-3 text-sm leading-relaxed ${
                row.isAnchor ? 'bg-[#F3F1EC]/75 text-[#23211E]' : 'bg-white text-[#23211E]'
              }`}
            >
              <span
                className={`font-mono text-xs font-semibold w-7 h-6 rounded flex items-center justify-center shrink-0 mt-0.5 ${
                  row.isAnchor
                    ? 'bg-[#264962] text-white'
                    : 'bg-[#FAF9F6] border border-[#DDD7CC] text-[#5E5952]'
                }`}
              >
                {row.label}
              </span>
              <span>{renderInlineHighlights(row.text)}</span>
            </div>
          ))}
        </div>
      </div>
    );
  }

  // 3. Spotting Errors structured `(a) ... / (b) ... / (c) ... / (d) No error`
  if (questionFormat === 'spotting-error') {
    const lines = stem
      .split('\n')
      .map((l) => l.trim())
      .filter(Boolean);

    if (lines.length >= 2) {
      return (
        <div className="space-y-2.5">
          <p className="text-xs font-medium text-[#5E5952]">
            {orderNumber !== undefined && (
              <span className="font-mono font-semibold text-[#23211E] mr-1.5 tabular-nums">
                {orderNumber}.
              </span>
            )}
            {lines[0]}
          </p>
          <p className={`font-sans font-medium text-[#23211E] ${textSizeClass}`}>
            {renderSpottingErrorLine(lines.slice(1).join(' '))}
          </p>
        </div>
      );
    }

    return (
      <p className={`font-sans font-medium text-[#23211E] ${textSizeClass}`}>
        {orderNumber !== undefined && (
          <span className="font-mono text-[#5E5952] mr-2 tabular-nums">{orderNumber}.</span>
        )}
        {renderSpottingErrorLine(stem)}
      </p>
    );
  }

  // 4. Default (CAPF Paper-I & CDS standard/underlined stems, multi-line safe)
  const lines = stem.split('\n');
  if (lines.length > 1) {
    return (
      <div className={`font-sans font-medium text-[#23211E] space-y-2 ${textSizeClass}`}>
        {lines.map((line, idx) => (
          <p key={idx}>
            {idx === 0 && orderNumber !== undefined && (
              <span className="font-mono text-[#5E5952] mr-2 tabular-nums">{orderNumber}.</span>
            )}
            {renderInlineHighlights(line)}
          </p>
        ))}
      </div>
    );
  }

  return (
    <p className={`font-sans font-medium text-[#23211E] ${textSizeClass}`}>
      {orderNumber !== undefined && (
        <span className="font-mono text-[#5E5952] mr-2 tabular-nums">{orderNumber}.</span>
      )}
      {renderInlineHighlights(stem)}
    </p>
  );
};
