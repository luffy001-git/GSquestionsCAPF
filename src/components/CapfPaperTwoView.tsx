import React, { useEffect, useMemo, useState } from 'react';
import {
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Eye,
  FileText,
  RotateCcw,
  XCircle,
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
}

interface PaperTwoStorageState {
  drafts: Record<string, string>;
  rubricChecks: Record<string, Record<number, boolean>>;
  grammarAnswers: Record<string, string>;
  grammarChecked: Record<string, boolean>;
}

const EMPTY_STORAGE: PaperTwoStorageState = {
  drafts: {},
  rubricChecks: {},
  grammarAnswers: {},
  grammarChecked: {},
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
      drafts: parsed.drafts && typeof parsed.drafts === 'object' ? parsed.drafts : {},
      rubricChecks: parsed.rubricChecks && typeof parsed.rubricChecks === 'object' ? parsed.rubricChecks : {},
      grammarAnswers: parsed.grammarAnswers && typeof parsed.grammarAnswers === 'object' ? parsed.grammarAnswers : {},
      grammarChecked: parsed.grammarChecked && typeof parsed.grammarChecked === 'object' ? parsed.grammarChecked : {},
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

function normalizeGrammarResponse(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .replace(/[’‘]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/\s+/g, ' ')
    .replace(/[.?!]+$/, '');
}

export const CapfPaperTwoView: React.FC<CapfPaperTwoViewProps> = ({ ownerUid }) => {
  const [activeComponent, setActiveComponent] = useState<PaperTwoComponentId>('essay');
  const [state, setState] = useState<PaperTwoStorageState>(() => loadPaperTwoState(ownerUid));
  const [selectedPromptIdByComponent, setSelectedPromptIdByComponent] = useState<Record<string, string>>({});
  const [showOutline, setShowOutline] = useState(false);
  const [showComprehensionKey, setShowComprehensionKey] = useState(false);
  const [revealedGrammarIds, setRevealedGrammarIds] = useState<Record<string, boolean>>({});

  // Reload isolated storage cleanly whenever signed-in user changes
  useEffect(() => {
    setState(loadPaperTwoState(ownerUid));
    setShowOutline(false);
    setShowComprehensionKey(false);
    setRevealedGrammarIds({});
  }, [ownerUid]);

  const updateState = (updater: (prev: PaperTwoStorageState) => PaperTwoStorageState) => {
    setState((prev) => {
      const next = updater(prev);
      savePaperTwoState(ownerUid, next);
      return next;
    });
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

  const draftText = activePrompt ? state.drafts[activePrompt.id] ?? '' : '';
  const wordCount = useMemo(() => countWords(draftText), [draftText]);
  const promptRubricChecks = activePrompt ? state.rubricChecks[activePrompt.id] ?? {} : {};
  const checkedRubricCount = activePrompt
    ? activePrompt.rubric.filter((_, idx) => Boolean(promptRubricChecks[idx])).length
    : 0;

  const wordStatus = useMemo(() => {
    if (!activePrompt || wordCount === 0) return { label: 'Not started', tone: 'text-[#6C6A64]' };
    if (wordCount < activePrompt.targetWordsMin) {
      return {
        label: `${activePrompt.targetWordsMin - wordCount} words below target`,
        tone: 'text-[#8C5A2B]',
      };
    }
    if (wordCount > activePrompt.targetWordsMax) {
      return {
        label: `${wordCount - activePrompt.targetWordsMax} words over limit`,
        tone: 'text-[#9F3A36]',
      };
    }
    return { label: 'Within UPSC target range', tone: 'text-[#2C6B54]' };
  }, [activePrompt, wordCount]);

  const grammarScoreSummary = useMemo(() => {
    let checked = 0;
    let correct = 0;
    for (const item of PAPER_TWO_GRAMMAR_ITEMS) {
      if (state.grammarChecked[item.id]) {
        checked += 1;
        const userNorm = normalizeGrammarResponse(state.grammarAnswers[item.id] ?? '');
        const isMatch = item.acceptedAnswers.some((acc) => normalizeGrammarResponse(acc) === userNorm);
        if (isMatch) correct += 1;
      }
    }
    return { checked, correct, total: PAPER_TWO_GRAMMAR_ITEMS.length };
  }, [state.grammarAnswers, state.grammarChecked]);

  return (
    <div className="space-y-8">
      {/* Editorial Hero */}
      <section className="space-y-2.5 border-b border-[#E4DFD6] pb-6">
        <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-[#6C6A64]">
          UPSC CAPF (AC) Paper II · 200 Marks · Descriptive &amp; Comprehension
        </p>
        <h1 className="font-serif text-[28px] sm:text-[34px] font-semibold tracking-[-0.02em] text-[#23211E] leading-[1.15]">
          General Studies, Essay &amp; Comprehension Studio
        </h1>
        <p className="text-[14.5px] text-[#5C5852] max-w-2xl leading-relaxed">
          Structured written practice across all six official Paper-II sections. Draft against UPSC word targets, audit your work with self-evaluation rubrics, compare against model frameworks, and drill objective grammar transformations.
        </p>
      </section>

      {/* 6-Component Official Selector */}
      <nav aria-label="CAPF Paper II components" className="border-b border-[#E4DFD6]">
        <div className="flex items-center gap-1 overflow-x-auto pb-0 -mb-px">
          {PAPER_TWO_COMPONENTS.map((comp) => {
            const isActive = comp.id === activeComponent;
            return (
              <button
                key={comp.id}
                type="button"
                onClick={() => {
                  setActiveComponent(comp.id);
                  setShowOutline(false);
                  setShowComprehensionKey(false);
                }}
                aria-current={isActive ? 'page' : undefined}
                className={`shrink-0 px-3.5 py-2.5 text-[13.5px] font-medium border-b-2 transition-colors whitespace-nowrap ${
                  isActive
                    ? 'border-[#264962] text-[#23211E]'
                    : 'border-transparent text-[#6C6A64] hover:text-[#23211E]'
                }`}
              >
                {comp.shortLabel}
              </button>
            );
          })}
        </div>
      </nav>

      {/* Component Rule Line */}
      <div className="flex flex-col sm:flex-row sm:items-baseline justify-between gap-2 text-[13.5px] text-[#5C5852]">
        <p>{activeMeta.examRule}</p>
        <span className="font-mono text-[11.5px] text-[#6C6A64] shrink-0">
          {activeMeta.marksLabel} · {activeMeta.wordGuidance}
        </span>
      </div>

      {/* COMPONENT 6: INTERACTIVE GRAMMAR & USAGE */}
      {activeComponent === 'grammar' ? (
        <section className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3 bg-[#FFFEFA] border border-[#E4DFD6] rounded-lg px-4 py-3">
            <div className="text-[13.5px] text-[#23211E]">
              <span className="font-medium">Interactive Grammar Drills</span>
              <span className="text-[#6C6A64] ml-2">
                ({grammarScoreSummary.checked} of {grammarScoreSummary.total} checked ·{' '}
                <span className="font-mono text-[#2C6B54]">{grammarScoreSummary.correct} exact</span>)
              </span>
            </div>
            <button
              type="button"
              onClick={() => {
                updateState((prev) => ({
                  ...prev,
                  grammarAnswers: {},
                  grammarChecked: {},
                }));
                setRevealedGrammarIds({});
              }}
              className="inline-flex items-center gap-1.5 text-[12.5px] text-[#6C6A64] hover:text-[#23211E] transition-colors"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Reset drills
            </button>
          </div>

          <div className="space-y-4">
            {PAPER_TWO_GRAMMAR_ITEMS.map((item, idx) => {
              const userVal = state.grammarAnswers[item.id] ?? '';
              const isChecked = Boolean(state.grammarChecked[item.id]);
              const isRevealed = Boolean(revealedGrammarIds[item.id]);
              const isExactMatch =
                isChecked &&
                item.acceptedAnswers.some(
                  (acc) => normalizeGrammarResponse(acc) === normalizeGrammarResponse(userVal)
                );

              return (
                <article
                  key={item.id}
                  className="bg-[#FFFEFA] border border-[#E4DFD6] rounded-lg p-5 space-y-3"
                >
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <span className="font-mono text-[11px] uppercase tracking-[0.08em] text-[#6C6A64]">
                      Q{String(idx + 1).padStart(2, '0')} · {item.category}
                    </span>
                    <span className="font-mono text-[11px] text-[#857F76]">{item.pyqReference}</span>
                  </div>

                  <div className="space-y-1">
                    <p className="text-[13px] font-medium text-[#264962]">{item.instruction}</p>
                    <p className="text-[15px] text-[#23211E] leading-relaxed">{item.prompt}</p>
                  </div>

                  <div className="flex flex-col sm:flex-row gap-2.5 pt-1">
                    <input
                      type="text"
                      value={userVal}
                      aria-label={`Answer for grammar question ${idx + 1}`}
                      onChange={(e) => {
                        const val = e.target.value;
                        updateState((prev) => ({
                          ...prev,
                          grammarAnswers: { ...prev.grammarAnswers, [item.id]: val },
                          grammarChecked: { ...prev.grammarChecked, [item.id]: false },
                        }));
                      }}
                      placeholder="Type your transformed or corrected sentence..."
                      className="flex-1 min-w-0 rounded-md border border-[#DCD6CC] bg-[#FDFCF9] px-3.5 py-2 text-[14px] text-[#23211E] placeholder:text-[#9A948B] focus:outline-none focus:border-[#264962]"
                    />
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          if (!userVal.trim()) return;
                          updateState((prev) => ({
                            ...prev,
                            grammarChecked: { ...prev.grammarChecked, [item.id]: true },
                          }));
                        }}
                        disabled={!userVal.trim()}
                        className="px-3.5 py-2 rounded-md bg-[#264962] text-white text-[13px] font-medium hover:bg-[#1E3B50] disabled:opacity-40 transition-colors"
                      >
                        Check
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setRevealedGrammarIds((prev) => ({ ...prev, [item.id]: !prev[item.id] }))
                        }
                        className="px-3 py-2 rounded-md border border-[#DCD6CC] text-[13px] text-[#5C5852] hover:text-[#23211E] hover:border-[#B8B1A5] transition-colors"
                      >
                        {isRevealed ? 'Hide key' : 'Show key'}
                      </button>
                    </div>
                  </div>

                  {(isChecked || isRevealed) && (
                    <div className="pt-2.5 border-t border-[#EFECE5] space-y-1.5 text-[13.5px]">
                      {isChecked && (
                        <p
                          className={`inline-flex items-center gap-1.5 font-medium ${
                            isExactMatch ? 'text-[#2C6B54]' : 'text-[#8C5A2B]'
                          }`}
                        >
                          {isExactMatch ? (
                            <>
                              <CheckCircle2 className="w-4 h-4" />
                              Matches UPSC model key
                            </>
                          ) : (
                            <>
                              <XCircle className="w-4 h-4" />
                              Compare carefully with the standard key below
                            </>
                          )}
                        </p>
                      )}
                      <p className="text-[#23211E]">
                        <span className="font-mono text-[11px] uppercase tracking-[0.06em] text-[#6C6A64] mr-2">
                          Model Key
                        </span>
                        {item.modelAnswer}
                      </p>
                      <p className="text-[#5C5852] leading-relaxed">{item.ruleNote}</p>
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        </section>
      ) : activePrompt ? (
        /* COMPONENTS 1–5: WRITING STUDIO (ESSAY, ARGUMENTS, REPORT, PRECIS, COMPREHENSION) */
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Prompt Picker Sidebar */}
          <aside className="lg:col-span-4 space-y-2.5">
            <p className="font-mono text-[11px] uppercase tracking-[0.1em] text-[#6C6A64]">
              Select Prompt ({componentPrompts.length})
            </p>
            <div className="space-y-2">
              {componentPrompts.map((p, idx) => {
                const isSelected = p.id === activePrompt.id;
                const savedWords = countWords(state.drafts[p.id] ?? '');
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
                    className={`w-full text-left rounded-lg border p-3.5 transition-colors ${
                      isSelected
                        ? 'bg-[#FFFEFA] border-[#264962] text-[#23211E]'
                        : 'bg-[#FAF8F4] border-[#E4DFD6] text-[#5C5852] hover:bg-[#FFFEFA] hover:text-[#23211E]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 mb-1">
                      <span className="font-mono text-[10.5px] uppercase tracking-[0.08em] text-[#6C6A64]">
                        Prompt {idx + 1} · {p.marks} Marks
                      </span>
                      {savedWords > 0 && (
                        <span className="font-mono text-[10.5px] text-[#2C6B54]">
                          {savedWords}w saved
                        </span>
                      )}
                    </div>
                    <p className="text-[14px] font-medium leading-snug text-[#23211E]">{p.title}</p>
                    <p className="text-[12px] text-[#7A756D] mt-1">{p.pyqReference}</p>
                  </button>
                );
              })}
            </div>
          </aside>

          {/* Main Writing & Audit Canvas */}
          <div className="lg:col-span-8 space-y-5">
            <article className="bg-[#FFFEFA] border border-[#E4DFD6] rounded-lg p-5 sm:p-6 space-y-4">
              <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-[#EFECE5] pb-3.5">
                <div>
                  <p className="font-mono text-[11px] uppercase tracking-[0.08em] text-[#6C6A64]">
                    {activePrompt.pyqReference}
                  </p>
                  <h2 className="font-serif text-[21px] font-semibold text-[#23211E] mt-0.5 leading-snug">
                    {activePrompt.title}
                  </h2>
                </div>
                <span className="font-mono text-[12px] text-[#5C5852]">
                  {activePrompt.marks} Marks · Target {activePrompt.targetWordsMin}–{activePrompt.targetWordsMax} words
                </span>
              </div>

              <p className="text-[14.5px] text-[#23211E] leading-relaxed">{activePrompt.promptText}</p>

              {/* Original Source Passage for Precis & Comprehension */}
              {activePrompt.passage && (
                <div className="rounded-md border border-[#E4DFD6] bg-[#FAF8F4] p-4 sm:p-5 space-y-3">
                  <div className="flex items-center justify-between text-[11.5px] font-mono uppercase tracking-[0.08em] text-[#6C6A64]">
                    <span className="inline-flex items-center gap-1.5">
                      <FileText className="w-3.5 h-3.5" />
                      Source Passage
                    </span>
                    <span>{countWords(activePrompt.passage)} words</span>
                  </div>
                  <div className="space-y-3 text-[14.5px] text-[#2E2B27] leading-[1.72]">
                    {activePrompt.passage.split('\n\n').map((para, i) => (
                      <p key={i}>{para}</p>
                    ))}
                  </div>
                </div>
              )}

              {/* Descriptive Sub-Questions for Reading Comprehension */}
              {activePrompt.subQuestions && (
                <div className="space-y-2.5 pt-1">
                  <div className="flex items-center justify-between gap-2">
                    <p className="font-mono text-[11px] uppercase tracking-[0.08em] text-[#6C6A64]">
                      Questions to Answer (4 Marks each)
                    </p>
                    <button
                      type="button"
                      onClick={() => setShowComprehensionKey((v) => !v)}
                      className="inline-flex items-center gap-1 text-[12.5px] text-[#264962] hover:underline"
                    >
                      <Eye className="w-3.5 h-3.5" />
                      {showComprehensionKey ? 'Hide model points' : 'View model points'}
                    </button>
                  </div>
                  <ol className="space-y-2.5">
                    {activePrompt.subQuestions.map((sq) => (
                      <li
                        key={sq.id}
                        className="rounded-md border border-[#EAE5DC] bg-[#FDFCF9] p-3.5 text-[14px] text-[#23211E] space-y-2"
                      >
                        <p className="font-medium leading-snug">{sq.question}</p>
                        {showComprehensionKey && (
                          <ul className="list-disc pl-5 text-[13.5px] text-[#4C4944] space-y-1 pt-1 border-t border-[#EFECE5]">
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

              {/* Live Scratchpad with Autosave & Word Count */}
              <div className="space-y-2 pt-1">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label
                    htmlFor={`p2-editor-${activePrompt.id}`}
                    className="font-mono text-[11px] uppercase tracking-[0.08em] text-[#6C6A64]"
                  >
                    Writing Scratchpad (Autosaved locally)
                  </label>
                  <div className="flex items-center gap-3 text-[12.5px]">
                    <span className="font-mono text-[#23211E]">{wordCount} words</span>
                    <span className={`font-medium ${wordStatus.tone}`}>{wordStatus.label}</span>
                  </div>
                </div>

                <textarea
                  id={`p2-editor-${activePrompt.id}`}
                  rows={11}
                  value={draftText}
                  onChange={(e) => {
                    const nextVal = e.target.value;
                    updateState((prev) => ({
                      ...prev,
                      drafts: { ...prev.drafts, [activePrompt.id]: nextVal },
                    }));
                  }}
                  placeholder={
                    activePrompt.component === 'arguments'
                      ? 'Arguments FOR:\n1. ...\n\nArguments AGAINST:\n1. ...\n\nBalanced Conclusion:'
                      : activePrompt.component === 'report'
                        ? 'Headline\nBy Special Correspondent | Place, Date:\n\nLead paragraph...'
                        : activePrompt.component === 'comprehension'
                          ? '1. ...\n\n2. ...\n\n3. ...\n\n4. ...\n\n5. ...'
                          : 'Draft your response here...'
                  }
                  className="w-full rounded-md border border-[#DCD6CC] bg-[#FDFCF9] p-4 text-[15px] text-[#23211E] leading-[1.7] placeholder:text-[#9A948B] focus:outline-none focus:border-[#264962] resize-y"
                />

                <div className="flex items-center justify-between gap-2 text-[12px] text-[#7A756D]">
                  <span>Target: {activePrompt.targetWordsMin}–{activePrompt.targetWordsMax} words</span>
                  {draftText.length > 0 && (
                    <button
                      type="button"
                      onClick={() =>
                        updateState((prev) => {
                          const nextDrafts = { ...prev.drafts };
                          delete nextDrafts[activePrompt.id];
                          return { ...prev, drafts: nextDrafts };
                        })
                      }
                      className="text-[#6C6A64] hover:text-[#9F3A36] transition-colors"
                    >
                      Clear draft
                    </button>
                  )}
                </div>
              </div>
            </article>

            {/* Collapsible Model Framework / Précis Reference */}
            <section className="bg-[#FFFEFA] border border-[#E4DFD6] rounded-lg overflow-hidden">
              <button
                type="button"
                aria-expanded={showOutline}
                onClick={() => setShowOutline((v) => !v)}
                className="w-full flex items-center justify-between px-5 py-3.5 text-left hover:bg-[#FAF8F4] transition-colors"
              >
                <div>
                  <p className="text-[14px] font-medium text-[#23211E]">
                    {activePrompt.component === 'precis'
                      ? 'Model Précis & Essential Ideas'
                      : 'Model Outline & Structural Framework'}
                  </p>
                  <p className="text-[12.5px] text-[#6C6A64]">
                    Compare your structure after completing your own draft
                  </p>
                </div>
                {showOutline ? (
                  <ChevronUp className="w-4 h-4 text-[#6C6A64]" />
                ) : (
                  <ChevronDown className="w-4 h-4 text-[#6C6A64]" />
                )}
              </button>

              {showOutline && (
                <div className="px-5 pb-5 pt-2 border-t border-[#EFECE5] space-y-4">
                  {activePrompt.modelOutline.map((sec, idx) => (
                    <div key={idx} className="space-y-1.5">
                      <h3 className="font-mono text-[11.5px] uppercase tracking-[0.06em] text-[#264962]">
                        {sec.heading}
                      </h3>
                      <ul className="list-disc pl-5 space-y-1 text-[14px] text-[#35322D] leading-relaxed">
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
            <section className="bg-[#FFFEFA] border border-[#E4DFD6] rounded-lg p-5 space-y-3.5">
              <div className="flex items-baseline justify-between gap-2">
                <h3 className="text-[14.5px] font-medium text-[#23211E]">Self-Evaluation Rubric</h3>
                <span className="font-mono text-[12px] text-[#6C6A64]">
                  {checkedRubricCount} / {activePrompt.rubric.length} met
                </span>
              </div>
              <div className="space-y-2">
                {activePrompt.rubric.map((criterion, idx) => {
                  const checked = Boolean(promptRubricChecks[idx]);
                  return (
                    <label
                      key={idx}
                      className="flex items-start gap-3 cursor-pointer text-[13.5px] text-[#35322D] leading-snug"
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
                        className={`mt-0.5 w-4 h-4 rounded border flex items-center justify-center shrink-0 transition-colors ${
                          checked
                            ? 'bg-[#264962] border-[#264962] text-white'
                            : 'bg-[#FDFCF9] border-[#C9C2B6] text-transparent hover:border-[#264962]'
                        }`}
                      >
                        <Check className="w-3 h-3" />
                      </button>
                      <span className={checked ? 'text-[#23211E]' : 'text-[#5C5852]'}>{criterion}</span>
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
