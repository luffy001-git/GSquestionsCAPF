import React, { useEffect, useMemo, useState } from 'react';
import {
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Eye,
  FileText,
  PenLine,
  RotateCcw,
} from 'lucide-react';
import {
  PAPER_TWO_COMPONENTS,
  PAPER_TWO_GRAMMAR_ITEMS,
  PAPER_TWO_PROMPTS,
  type PaperTwoComponentId,
  type PaperTwoPrompt,
} from '../data/capfPaper2/paper2Data';

interface CapfPaperTwoViewProps {
  ownerUid: string;
  sessionScopeKey?: string;
  gardenIsLight?: boolean;
}

interface PaperTwoStorageState {
  completedPrompts: Record<string, boolean>;
  rubricChecks: Record<string, Record<number, boolean>>;
  completedGrammar: Record<string, boolean>;
}

const EMPTY_STORAGE: PaperTwoStorageState = {
  completedPrompts: {},
  rubricChecks: {},
  completedGrammar: {},
};

const STORAGE_PREFIX = 'knowmetry_capf_p2_v1:';

function getStorageKey(ownerUid: string): string {
  return `${STORAGE_PREFIX}${ownerUid || 'guest'}`;
}

export function clearPaperTwoDrafts(ownerUid?: string): void {
  if (typeof window === 'undefined') return;
  try {
    if (ownerUid) {
      window.localStorage.removeItem(getStorageKey(ownerUid));
    }
    window.localStorage.removeItem(getStorageKey('guest'));
  } catch {
    // Ignore storage quota or private browsing errors
  }
}

function loadPaperTwoState(ownerUid: string): PaperTwoStorageState {
  if (typeof window === 'undefined') return EMPTY_STORAGE;
  try {
    const raw = window.localStorage.getItem(getStorageKey(ownerUid));
    if (!raw) return EMPTY_STORAGE;
    const parsed = JSON.parse(raw) as Partial<PaperTwoStorageState>;
    return {
      completedPrompts:
        parsed.completedPrompts && typeof parsed.completedPrompts === 'object'
          ? parsed.completedPrompts
          : {},
      rubricChecks:
        parsed.rubricChecks && typeof parsed.rubricChecks === 'object'
          ? parsed.rubricChecks
          : {},
      completedGrammar:
        parsed.completedGrammar && typeof parsed.completedGrammar === 'object'
          ? parsed.completedGrammar
          : {},
    };
  } catch {
    return EMPTY_STORAGE;
  }
}

function savePaperTwoState(ownerUid: string, state: PaperTwoStorageState): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(getStorageKey(ownerUid), JSON.stringify(state));
  } catch {
    // Ignore storage errors
  }
}

export function countWords(text: string): number {
  const trimmed = text.trim();
  if (!trimmed) return 0;
  return trimmed.split(/\s+/).filter(Boolean).length;
}

function getSuggestedTime(component: PaperTwoPrompt['component']): string {
  switch (component) {
    case 'essay':
      return '18–20 mins';
    case 'arguments':
      return '15–18 mins';
    case 'report':
      return '10–12 mins';
    case 'precis':
      return '15 mins';
    case 'comprehension':
      return '20 mins';
  }
}

function getPaperSheetGuidance(prompt: PaperTwoPrompt): string {
  switch (prompt.component) {
    case 'essay':
      return 'Take a plain A4 sheet and write your complete essay by hand in structured paragraphs (Introduction, Core Analysis, Institutional/Way Forward, Conclusion).';
    case 'arguments':
      return 'Write on plain paper with clear "Arguments FOR" and "Arguments AGAINST" sub-headings, giving equal weight and concrete examples to both sides before a concise conclusion.';
    case 'report':
      return 'Write on plain paper in third-person official dispatch / newspaper format with a sharp headline, placeholder byline & dateline, and factual paragraphs.';
    case 'precis':
      return 'Draft your précis by hand on plain paper (or a 5-column précis grid) in a single paragraph strictly within one-third of the passage length, using your own words.';
    case 'comprehension':
      return 'Write concise, numbered answers (1 to 5) on plain paper in your own words without lifting verbatim sentences from the passage.';
  }
}

export const CapfPaperTwoView: React.FC<CapfPaperTwoViewProps> = ({
  ownerUid,
  sessionScopeKey = 'guest:e0',
  gardenIsLight = true,
}) => {
  const [activeComponent, setActiveComponent] = useState<PaperTwoComponentId>('essay');
  const [state, setState] = useState<PaperTwoStorageState>(() => loadPaperTwoState(ownerUid));
  const [selectedPromptIdByComponent, setSelectedPromptIdByComponent] = useState<Record<string, string>>({});
  const [showOutline, setShowOutline] = useState(false);
  const [showComprehensionKey, setShowComprehensionKey] = useState(false);
  const [revealedGrammarIds, setRevealedGrammarIds] = useState<Record<string, boolean>>({});

  // Reload isolated storage and reset all view state whenever signed-in user or session scope changes
  useEffect(() => {
    setState(loadPaperTwoState(ownerUid));
    setActiveComponent('essay');
    setSelectedPromptIdByComponent({});
    setShowOutline(false);
    setShowComprehensionKey(false);
    setRevealedGrammarIds({});
  }, [ownerUid, sessionScopeKey]);

  const updateState = (updater: (prev: PaperTwoStorageState) => PaperTwoStorageState) => {
    const next = updater(state);
    setState(next);
    savePaperTwoState(ownerUid, next);
  };

  const activeMeta = useMemo(
    () => PAPER_TWO_COMPONENTS.find((c) => c.id === activeComponent) ?? PAPER_TWO_COMPONENTS[0],
    [activeComponent]
  );

  const componentPrompts = useMemo(
    () => PAPER_TWO_PROMPTS.filter((p) => p.component === activeComponent),
    [activeComponent]
  );

  const activePrompt: PaperTwoPrompt | null = useMemo(() => {
    if (activeComponent === 'grammar') return null;
    const savedId = selectedPromptIdByComponent[activeComponent];
    return componentPrompts.find((p) => p.id === savedId) ?? componentPrompts[0] ?? null;
  }, [activeComponent, componentPrompts, selectedPromptIdByComponent]);

  const isPromptCompleted = activePrompt ? Boolean(state.completedPrompts[activePrompt.id]) : false;
  const promptRubricChecks = activePrompt ? state.rubricChecks[activePrompt.id] ?? {} : {};
  const checkedRubricCount = activePrompt
    ? activePrompt.rubric.filter((_, idx) => Boolean(promptRubricChecks[idx])).length
    : 0;

  const completedPromptsTotal = useMemo(
    () => PAPER_TWO_PROMPTS.filter((p) => Boolean(state.completedPrompts[p.id])).length,
    [state.completedPrompts]
  );

  const grammarCompletedCount = useMemo(
    () => PAPER_TWO_GRAMMAR_ITEMS.filter((item) => Boolean(state.completedGrammar[item.id])).length,
    [state.completedGrammar]
  );

  const glassPrimary = gardenIsLight
    ? 'bg-[#FAF9F6]/72 border-[#E6E2DA]/85 shadow-[inset_0_1px_0_rgba(255,255,255,0.75)]'
    : 'bg-[#171219]/82 sm:bg-[#171219]/64 border-white/15 shadow-[inset_0_1px_0_rgba(255,255,255,0.10)]';

  const glassSecondary = gardenIsLight
    ? 'bg-[#FAF9F6]/68 border-[#E6E2DA]/85 shadow-[inset_0_1px_0_rgba(255,255,255,0.75)]'
    : 'bg-[#171219]/76 sm:bg-[#171219]/66 border-white/15 shadow-[inset_0_1px_0_rgba(255,255,255,0.10)]';

  const glassInset = gardenIsLight
    ? 'bg-[#F3F1EC]/75 border-[#E6E2DA]/90'
    : 'bg-[#110D13]/58 border-white/12';

  const dividerClass = gardenIsLight ? 'border-[#E6E2DA]' : 'border-white/14';
  const headingText = gardenIsLight ? 'text-[#23211E]' : 'text-[#FAF3F4]';
  const bodyText = gardenIsLight ? 'text-[#5E5952]' : 'text-[#DDD2D5]';
  const subtleText = gardenIsLight ? 'text-[#5F5A54]' : 'text-[#D6C9CD]';
  const accentText = gardenIsLight ? 'text-[#264962]' : 'text-[#8BC4E8]';
  const sageText = gardenIsLight ? 'text-[#254D34]' : 'text-[#A8DFBA]';

  const allGrammarRevealed = PAPER_TWO_GRAMMAR_ITEMS.every((it) => revealedGrammarIds[it.id]);

  return (
    <div className="space-y-5 sm:space-y-7 pb-12">
      {/* Glassmorphic Editorial Hero (matches Paper I) */}
      <section
        className={`rounded-2xl border px-4 py-4 sm:px-6 sm:py-6 transition-colors duration-500 ${glassPrimary}`}
      >
        <div className={`space-y-1.5 sm:space-y-3 pb-4 sm:pb-6 border-b ${dividerClass}`}>
          <p
            className={`text-[11px] sm:text-sm font-medium tracking-normal ${
              gardenIsLight ? 'text-[#5E5952]' : 'text-[#E3D7DA]'
            }`}
          >
            UPSC CAPF (AC) Paper II <span aria-hidden="true">·</span> 200 Marks{' '}
            <span aria-hidden="true">·</span> Pen &amp; Paper Practice
          </p>
          <h1
            className={`font-display text-2xl sm:text-4xl lg:text-[42px] font-semibold tracking-tight leading-[1.15] ${headingText}`}
          >
            General Studies, Essay &amp; Comprehension Studio
          </h1>
          <p className={`text-xs sm:text-base leading-relaxed max-w-2xl ${bodyText}`}>
            Official UPSC Paper-II prompts across all six sections. Write every response by hand on
            plain paper under exam word limits, then compare against model frameworks and audit your
            sheet using the rubric.
          </p>
        </div>

        {/* Quiet 3-Column Progress Strip (matches Paper I) */}
        <div className="grid grid-cols-3 gap-y-2.5 sm:gap-y-5 gap-x-4 sm:gap-x-6 pt-3.5 sm:pt-5">
          <div>
            <p className={`text-[11px] sm:text-xs truncate ${bodyText}`}>Paper II Weight</p>
            <p className={`mt-0.5 sm:mt-1 font-mono text-lg sm:text-2xl font-semibold tabular-nums ${sageText}`}>
              200
              <span className={`text-xs sm:text-sm font-normal ${subtleText}`}> marks</span>
            </p>
            <p className={`mt-0.5 text-xs hidden sm:block ${subtleText}`}>
              6 descriptive sections
            </p>
          </div>

          <div>
            <p className={`text-[11px] sm:text-xs truncate ${bodyText}`}>Prompts Written</p>
            <p className={`mt-0.5 sm:mt-1 font-mono text-lg sm:text-2xl font-semibold tabular-nums ${headingText}`}>
              {completedPromptsTotal}
              <span className={`text-xs sm:text-sm font-normal ${subtleText}`}>
                {' '}
                / {PAPER_TWO_PROMPTS.length}
              </span>
            </p>
            <p className={`mt-0.5 text-xs hidden sm:block ${subtleText}`}>
              Marked written on paper
            </p>
          </div>

          <div>
            <p className={`text-[11px] sm:text-xs truncate ${bodyText}`}>Grammar Usage</p>
            <p
              className={`mt-0.5 sm:mt-1 font-mono text-lg sm:text-2xl font-semibold tabular-nums ${
                gardenIsLight ? 'text-[#264962]' : 'text-[#B5D6EF]'
              }`}
            >
              {grammarCompletedCount}
              <span className={`text-xs sm:text-sm font-normal ${subtleText}`}>
                {' '}
                / {PAPER_TWO_GRAMMAR_ITEMS.length}
              </span>
            </p>
            <p className={`mt-0.5 text-xs hidden sm:block ${subtleText}`}>
              Transformations practiced
            </p>
          </div>
        </div>
      </section>

      {/* 6-Component Glassmorphic Pill Tabs & Rule Strip (matches Paper I) */}
      <section aria-label="CAPF Paper II components" className="space-y-3">
        <div
          className="flex items-center gap-1.5 sm:gap-2 overflow-x-auto sm:flex-wrap sm:overflow-visible pb-1 -mx-1 px-1"
          role="tablist"
          aria-label="Select Paper II section"
        >
          {PAPER_TWO_COMPONENTS.map((comp) => {
            const isActive = comp.id === activeComponent;
            return (
              <button
                key={comp.id}
                type="button"
                role="tab"
                aria-selected={isActive}
                onClick={() => {
                  setActiveComponent(comp.id);
                  setShowOutline(false);
                  setShowComprehensionKey(false);
                }}
                className={`min-h-[38px] px-2.5 lg:px-3.5 py-1.5 rounded-xl border text-[11px] lg:text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                  isActive
                    ? 'bg-[#264962] text-white border-[#264962] shadow-sm'
                    : gardenIsLight
                      ? 'bg-[#FAF9F6]/68 text-[#4F4A44] border-[#E6E2DA]/85 hover:bg-white/88 hover:text-[#23211E]'
                      : 'bg-[#171219]/62 text-[#E6DCE0] border-white/15 hover:bg-[#231B26]/78 hover:text-[#FAF3F4]'
                }`}
              >
                {comp.shortLabel}
              </button>
            );
          })}
        </div>

        <div
          className={`rounded-2xl border px-4 py-3 sm:px-5 sm:py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 transition-colors duration-500 ${glassSecondary}`}
        >
          <div className="min-w-0 space-y-0.5">
            <div className="flex flex-wrap items-center gap-2">
              <span
                className={`inline-flex items-center gap-1.5 rounded border px-2 py-0.5 text-[11px] font-semibold ${
                  gardenIsLight
                    ? 'bg-[#EAF2F7] text-[#264962] border-[#C9DCE8]'
                    : 'bg-[#234157]/75 text-[#E5F2FA] border-[#8BC4E8]/35'
                }`}
              >
                <span
                  className={`h-1.5 w-1.5 rounded-full ${
                    gardenIsLight ? 'bg-[#264962]' : 'bg-[#8BC4E8]'
                  }`}
                  aria-hidden="true"
                />
                <span>{activeMeta.shortLabel}</span>
              </span>
              <span className={`font-mono text-[11px] tabular-nums ${bodyText}`}>
                {activeMeta.marksLabel} · {activeMeta.wordGuidance}
              </span>
            </div>
            <p className={`text-xs leading-relaxed ${bodyText}`}>{activeMeta.examRule}</p>
          </div>
        </div>
      </section>

      {/* COMPONENT 6: PEN & PAPER GRAMMAR & USAGE */}
      {activeComponent === 'grammar' ? (
        <section className="space-y-4">
          <div
            className={`flex flex-wrap items-center justify-between gap-3 rounded-2xl border px-4 py-3.5 sm:px-5 transition-colors duration-500 ${glassSecondary}`}
          >
            <div className={`flex items-start sm:items-center gap-2.5 text-[13.5px] ${headingText}`}>
              <PenLine className={`w-4 h-4 shrink-0 mt-0.5 sm:mt-0 ${accentText}`} aria-hidden="true" />
              <div>
                <span className="font-medium">Write each transformation on plain paper first</span>
                <span className={`ml-2 font-mono text-[12px] tabular-nums ${subtleText}`}>
                  ({grammarCompletedCount} / {PAPER_TWO_GRAMMAR_ITEMS.length} practiced)
                </span>
              </div>
            </div>
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => {
                  if (allGrammarRevealed) {
                    setRevealedGrammarIds({});
                  } else {
                    setRevealedGrammarIds(
                      Object.fromEntries(PAPER_TWO_GRAMMAR_ITEMS.map((it) => [it.id, true]))
                    );
                  }
                }}
                className={`text-[12.5px] font-medium hover:underline cursor-pointer ${accentText}`}
              >
                {allGrammarRevealed ? 'Hide all keys' : 'Reveal all keys'}
              </button>
              {grammarCompletedCount > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    updateState((prev) => ({
                      ...prev,
                      completedGrammar: {},
                    }));
                    setRevealedGrammarIds({});
                  }}
                  className={`inline-flex items-center gap-1.5 text-[12.5px] transition-colors cursor-pointer ${
                    gardenIsLight
                      ? 'text-[#5F5A54] hover:text-[#23211E]'
                      : 'text-[#D6C9CD] hover:text-[#FAF3F4]'
                  }`}
                >
                  <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                  Reset
                </button>
              )}
            </div>
          </div>

          <div className="space-y-4">
            {PAPER_TWO_GRAMMAR_ITEMS.map((item, idx) => {
              const isRevealed = Boolean(revealedGrammarIds[item.id]);
              const isDone = Boolean(state.completedGrammar[item.id]);

              return (
                <article
                  key={item.id}
                  className={`rounded-2xl border p-4 sm:p-5 space-y-3 transition-colors duration-500 ${glassPrimary}`}
                >
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <span className={`font-mono text-[11px] uppercase tracking-[0.08em] ${subtleText}`}>
                      Q{String(idx + 1).padStart(2, '0')} · {item.category}
                    </span>
                    <span className={`font-mono text-[11px] ${subtleText}`}>{item.pyqReference}</span>
                  </div>

                  <div className="space-y-1">
                    <p className={`text-[13px] font-medium ${accentText}`}>{item.instruction}</p>
                    <p className={`text-[15px] leading-relaxed ${headingText}`}>{item.prompt}</p>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2.5 pt-1">
                    <p className={`text-[12.5px] ${subtleText}`}>
                      Write your rewritten sentence on paper, then check the official model key.
                    </p>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() =>
                          setRevealedGrammarIds((prev) => ({ ...prev, [item.id]: !prev[item.id] }))
                        }
                        className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-[13px] font-medium transition-colors cursor-pointer ${
                          gardenIsLight
                            ? 'bg-white/80 border-[#DCD6CC] text-[#23211E] hover:border-[#264962] hover:bg-white'
                            : 'bg-[#231B26]/72 border-white/18 text-[#FAF3F4] hover:border-[#8BC4E8]/60 hover:bg-[#2C2330]/85'
                        }`}
                      >
                        <Eye className={`w-3.5 h-3.5 ${accentText}`} aria-hidden="true" />
                        {isRevealed ? 'Hide model key' : 'Show model key'}
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          updateState((prev) => ({
                            ...prev,
                            completedGrammar: {
                              ...prev.completedGrammar,
                              [item.id]: !isDone,
                            },
                          }))
                        }
                        aria-pressed={isDone}
                        className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-[13px] font-medium transition-colors cursor-pointer ${
                          isDone
                            ? gardenIsLight
                              ? 'bg-[#EBF2EC]/90 border-[#C8DACB] text-[#254D34]'
                              : 'bg-[#14261C]/78 border-[#7FB692]/40 text-[#A8DFBA]'
                            : gardenIsLight
                              ? 'bg-[#FAF9F6]/68 border-[#E6E2DA]/85 text-[#5E5952] hover:text-[#23211E] hover:bg-white/88'
                              : 'bg-[#171219]/62 border-white/15 text-[#DDD2D5] hover:text-[#FAF3F4] hover:bg-[#231B26]/78'
                        }`}
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                        {isDone ? 'Practiced' : 'Mark done'}
                      </button>
                    </div>
                  </div>

                  {isRevealed && (
                    <div className={`pt-3 border-t space-y-1.5 text-[13.5px] ${dividerClass}`}>
                      <p className={headingText}>
                        <span className={`font-mono text-[11px] uppercase tracking-[0.06em] mr-2 ${accentText}`}>
                          Model Key
                        </span>
                        {item.modelAnswer}
                      </p>
                      <p className={`leading-relaxed ${bodyText}`}>{item.ruleNote}</p>
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        </section>
      ) : activePrompt ? (
        /* COMPONENTS 1–5: PEN & PAPER PROMPT + MODEL FRAMEWORK + RUBRIC */
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 sm:gap-6 items-start">
          {/* Prompt Picker Sidebar */}
          <aside className="lg:col-span-4 space-y-2.5">
            <p className={`font-mono text-[11px] uppercase tracking-[0.1em] px-1 ${subtleText}`}>
              Select Prompt ({componentPrompts.length})
            </p>
            <div className="space-y-2">
              {componentPrompts.map((p, idx) => {
                const isSelected = p.id === activePrompt.id;
                const isDone = Boolean(state.completedPrompts[p.id]);
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => {
                      setSelectedPromptIdByComponent((prev) => ({
                        ...prev,
                        [activeComponent]: p.id,
                      }));
                      setShowOutline(false);
                      setShowComprehensionKey(false);
                    }}
                    className={`w-full text-left rounded-2xl border p-3.5 sm:p-4 transition-colors cursor-pointer ${
                      isSelected
                        ? gardenIsLight
                          ? 'bg-[#EAF2F7]/85 border-[#264962] text-[#1A3548] shadow-[inset_0_1px_0_rgba(255,255,255,0.80)]'
                          : 'bg-[#234157]/72 border-[#8BC4E8] text-[#F2F8FC] shadow-[inset_0_1px_0_rgba(139,196,232,0.18)]'
                        : gardenIsLight
                          ? 'bg-[#FAF9F6]/68 border-[#E6E2DA]/85 text-[#5E5952] hover:bg-white/88 hover:text-[#23211E]'
                          : 'bg-[#171219]/68 sm:bg-[#171219]/62 border-white/15 text-[#DDD2D5] hover:bg-[#231B26]/78 hover:text-[#FAF3F4]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 mb-1">
                      <span
                        className={`font-mono text-[10.5px] uppercase tracking-[0.08em] ${
                          isSelected
                            ? gardenIsLight
                              ? 'text-[#264962]'
                              : 'text-[#CBE6F7]'
                            : subtleText
                        }`}
                      >
                        Prompt {idx + 1} · {p.marks} Marks
                      </span>
                      {isDone && (
                        <span className={`inline-flex items-center gap-1 font-mono text-[10.5px] ${sageText}`}>
                          <CheckCircle2 className="w-3 h-3" aria-hidden="true" />
                          Written
                        </span>
                      )}
                    </div>
                    <p
                      className={`text-[14px] font-medium leading-snug ${
                        isSelected
                          ? gardenIsLight
                            ? 'text-[#1A3548]'
                            : 'text-[#F2F8FC]'
                          : headingText
                      }`}
                    >
                      {p.title}
                    </p>
                    <p
                      className={`text-[12px] mt-1 ${
                        isSelected
                          ? gardenIsLight
                            ? 'text-[#31556F]'
                            : 'text-[#D6E8F5]'
                          : subtleText
                      }`}
                    >
                      {p.pyqReference}
                    </p>
                  </button>
                );
              })}
            </div>
          </aside>

          {/* Main Prompt & Paper-Audit Workspace */}
          <div className="lg:col-span-8 space-y-4 sm:space-y-5">
            <article
              className={`rounded-2xl border p-4 sm:p-6 space-y-4 transition-colors duration-500 ${glassPrimary}`}
            >
              <div className={`flex flex-wrap items-baseline justify-between gap-2 border-b pb-3.5 ${dividerClass}`}>
                <div>
                  <p className={`font-mono text-[11px] uppercase tracking-[0.08em] ${subtleText}`}>
                    {activePrompt.pyqReference}
                  </p>
                  <h2 className={`font-display text-xl sm:text-2xl font-semibold mt-0.5 leading-snug ${headingText}`}>
                    {activePrompt.title}
                  </h2>
                </div>
                <span className={`font-mono text-[12px] tabular-nums ${bodyText}`}>
                  {activePrompt.marks} Marks · Target {activePrompt.targetWordsMin}–{activePrompt.targetWordsMax} words
                </span>
              </div>

              <p className={`text-[14.5px] sm:text-[15px] leading-relaxed ${headingText}`}>
                {activePrompt.promptText}
              </p>

              {/* Original Source Passage for Precis & Comprehension */}
              {activePrompt.passage && (
                <div className={`rounded-xl border p-4 sm:p-5 space-y-3 ${glassInset}`}>
                  <div className={`flex items-center justify-between text-[11.5px] font-mono uppercase tracking-[0.08em] ${subtleText}`}>
                    <span className="inline-flex items-center gap-1.5">
                      <FileText className="w-3.5 h-3.5" aria-hidden="true" />
                      Source Passage
                    </span>
                    <span className="tabular-nums">{countWords(activePrompt.passage)} words</span>
                  </div>
                  <div
                    className={`space-y-3 text-[14.5px] leading-[1.72] ${
                      gardenIsLight ? 'text-[#2E2B27]' : 'text-[#EDE5E7]'
                    }`}
                  >
                    {activePrompt.passage.split('\n\n').map((para, i) => (
                      <p key={i}>{para}</p>
                    ))}
                  </div>
                </div>
              )}

              {/* Descriptive Sub-Questions for Reading Comprehension */}
              {activePrompt.subQuestions && (
                <div className="space-y-2.5 pt-1">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className={`font-mono text-[11px] uppercase tracking-[0.08em] ${subtleText}`}>
                      Questions to Answer on Paper (4 Marks each)
                    </p>
                    <button
                      type="button"
                      onClick={() => setShowComprehensionKey((v) => !v)}
                      className={`inline-flex items-center gap-1 text-[12.5px] font-medium hover:underline cursor-pointer ${accentText}`}
                    >
                      <Eye className="w-3.5 h-3.5" aria-hidden="true" />
                      {showComprehensionKey ? 'Hide model points' : 'View model points'}
                    </button>
                  </div>
                  <ol className="space-y-2.5">
                    {activePrompt.subQuestions.map((sq) => (
                      <li
                        key={sq.id}
                        className={`rounded-xl border p-3.5 text-[14px] space-y-2 ${glassInset} ${headingText}`}
                      >
                        <p className="font-medium leading-snug">{sq.question}</p>
                        {showComprehensionKey && (
                          <ul className={`list-disc pl-5 text-[13.5px] space-y-1 pt-2 border-t ${dividerClass} ${bodyText}`}>
                            {sq.modelPoints.map((pt, idx) => (
                              <li key={idx}>{pt}</li>
                            ))}
                          </ul>
                        )}
                      </li>
                    ))}
                  </ol>
                </div>
              )}

              {/* Pen & Paper Practice Guidance Strip */}
              <div className={`rounded-xl border p-4 sm:p-5 space-y-3 ${glassInset}`}>
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                  <div className="flex items-start gap-3">
                    <div
                      className={`w-8 h-8 rounded-lg border flex items-center justify-center shrink-0 mt-0.5 ${
                        gardenIsLight
                          ? 'bg-white border-[#E6E2DA]'
                          : 'bg-[#231B26]/80 border-white/15'
                      }`}
                    >
                      <PenLine className={`w-4 h-4 ${accentText}`} aria-hidden="true" />
                    </div>
                    <div className="space-y-1">
                      <p className={`text-[14px] font-semibold ${headingText}`}>
                        Write this answer on plain paper
                      </p>
                      <p className={`text-[13.5px] leading-relaxed ${bodyText}`}>
                        {getPaperSheetGuidance(activePrompt)}
                      </p>
                    </div>
                  </div>
                </div>

                <div className={`pt-2.5 border-t flex flex-wrap items-center justify-between gap-3 ${dividerClass}`}>
                  <div className={`flex flex-wrap items-center gap-x-4 gap-y-1 font-mono text-[11.5px] tabular-nums ${subtleText}`}>
                    <span>
                      Target: {activePrompt.targetWordsMin}–{activePrompt.targetWordsMax} words
                    </span>
                    <span>Suggested time: {getSuggestedTime(activePrompt.component)}</span>
                  </div>

                  <button
                    type="button"
                    aria-pressed={isPromptCompleted}
                    onClick={() =>
                      updateState((prev) => ({
                        ...prev,
                        completedPrompts: {
                          ...prev.completedPrompts,
                          [activePrompt.id]: !isPromptCompleted,
                        },
                      }))
                    }
                    className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border text-[13px] font-medium transition-colors cursor-pointer shadow-sm ${
                      isPromptCompleted
                        ? 'bg-[#254D34] border-[#254D34] text-white hover:bg-[#1C3C28]'
                        : gardenIsLight
                          ? 'bg-white/90 border-[#DCD6CC] text-[#23211E] hover:border-[#264962]'
                          : 'bg-[#231B26]/78 border-white/18 text-[#FAF3F4] hover:border-[#8BC4E8]/60 hover:bg-[#2C2330]/90'
                    }`}
                  >
                    <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
                    {isPromptCompleted ? 'Written on paper' : 'Mark as written on paper'}
                  </button>
                </div>
              </div>
            </article>

            {/* Collapsible Model Framework / Précis Reference */}
            <section
              className={`rounded-2xl border overflow-hidden transition-colors duration-500 ${glassPrimary}`}
            >
              <button
                type="button"
                aria-expanded={showOutline}
                onClick={() => setShowOutline((v) => !v)}
                className={`w-full flex items-center justify-between px-4 sm:px-5 py-3.5 text-left transition-colors cursor-pointer ${
                  gardenIsLight ? 'hover:bg-white/60' : 'hover:bg-[#231B26]/55'
                }`}
              >
                <div>
                  <p className={`text-[14px] font-medium ${headingText}`}>
                    {activePrompt.component === 'precis'
                      ? 'Model Précis & Essential Ideas'
                      : 'Model Outline & Structural Framework'}
                  </p>
                  <p className={`text-[12.5px] ${subtleText}`}>
                    Reveal after finishing on paper to compare structure and key arguments
                  </p>
                </div>
                {showOutline ? (
                  <ChevronUp className={`w-4 h-4 shrink-0 ${subtleText}`} aria-hidden="true" />
                ) : (
                  <ChevronDown className={`w-4 h-4 shrink-0 ${subtleText}`} aria-hidden="true" />
                )}
              </button>

              {showOutline && (
                <div className={`px-4 sm:px-5 pb-5 pt-3 border-t space-y-4 ${dividerClass}`}>
                  {activePrompt.modelOutline.map((sec, idx) => (
                    <div key={idx} className="space-y-1.5">
                      <h3 className={`font-mono text-[11.5px] uppercase tracking-[0.06em] ${accentText}`}>
                        {sec.heading}
                      </h3>
                      <ul
                        className={`list-disc pl-5 space-y-1 text-[14px] leading-relaxed ${
                          gardenIsLight ? 'text-[#35322D]' : 'text-[#EDE5E7]'
                        }`}
                      >
                        {sec.points.map((pt, pIdx) => (
                          <li key={pIdx}>{pt}</li>
                        ))}
                      </ul>
                    </div>
                  ))}
                </div>
              )}
            </section>

            {/* Self-Evaluation Rubric Checklist */}
            <section
              className={`rounded-2xl border p-4 sm:p-5 space-y-3.5 transition-colors duration-500 ${glassPrimary}`}
            >
              <div className="flex items-baseline justify-between gap-2">
                <h3 className={`text-[14.5px] font-medium ${headingText}`}>
                  Self-Evaluation Rubric (Audit Your Written Sheet)
                </h3>
                <span className={`font-mono text-[12px] tabular-nums shrink-0 ${subtleText}`}>
                  {checkedRubricCount} / {activePrompt.rubric.length} met
                </span>
              </div>
              <div className="space-y-2.5">
                {activePrompt.rubric.map((criterion, idx) => {
                  const checked = Boolean(promptRubricChecks[idx]);
                  return (
                    <label
                      key={idx}
                      className="flex items-start gap-3 cursor-pointer text-[13.5px] leading-snug"
                    >
                      <button
                        type="button"
                        role="checkbox"
                        aria-checked={checked}
                        onClick={() =>
                          updateState((prev) => ({
                            ...prev,
                            rubricChecks: {
                              ...prev.rubricChecks,
                              [activePrompt.id]: {
                                ...(prev.rubricChecks[activePrompt.id] ?? {}),
                                [idx]: !checked,
                              },
                            },
                          }))
                        }
                        className={`mt-0.5 w-4 h-4 rounded border flex items-center justify-center shrink-0 transition-colors cursor-pointer ${
                          checked
                            ? 'bg-[#264962] border-[#264962] text-white'
                            : gardenIsLight
                              ? 'bg-white/80 border-[#C9C2B6] text-transparent hover:border-[#264962]'
                              : 'bg-[#110D13]/60 border-white/25 text-transparent hover:border-[#8BC4E8]'
                        }`}
                      >
                        <Check className="w-3 h-3" aria-hidden="true" />
                      </button>
                      <span className={checked ? headingText : bodyText}>{criterion}</span>
                    </label>
                  );
                })}
              </div>
            </section>
          </div>
        </div>
      ) : null}
    </div>
  );
};
