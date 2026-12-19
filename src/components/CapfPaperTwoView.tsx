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

  const grammarCompletedCount = useMemo(
    () => PAPER_TWO_GRAMMAR_ITEMS.filter((item) => Boolean(state.completedGrammar[item.id])).length,
    [state.completedGrammar]
  );

  return (
    <div className="space-y-8">
      {/* Editorial Hero */}
      <section className="space-y-2.5 border-b border-[#E4DFD6] pb-6">
        <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-[#5F5A54]">
          UPSC CAPF (AC) Paper II · 200 Marks · Pen &amp; Paper Practice
        </p>
        <h1 className="font-serif text-[28px] sm:text-[34px] font-semibold tracking-[-0.02em] text-[#23211E] leading-[1.15]">
          General Studies, Essay &amp; Comprehension Studio
        </h1>
        <p className="text-[14.5px] text-[#5C5852] max-w-2xl leading-relaxed">
          Official UPSC Paper-II prompts across all six sections. Write every response by hand on plain paper under exam word limits, then compare against model frameworks and audit your sheet using the rubric.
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
                className={`shrink-0 px-3.5 py-2.5 text-[13.5px] font-medium border-b-2 transition-colors whitespace-nowrap cursor-pointer ${
                  isActive
                    ? 'border-[#264962] text-[#23211E]'
                    : 'border-transparent text-[#5F5A54] hover:text-[#23211E]'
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
        <span className="font-mono text-[11.5px] text-[#5F5A54] shrink-0">
          {activeMeta.marksLabel} · {activeMeta.wordGuidance}
        </span>
      </div>

      {/* COMPONENT 6: PEN & PAPER GRAMMAR & USAGE */}
      {activeComponent === 'grammar' ? (
        <section className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3 bg-[#FFFEFA] border border-[#E4DFD6] rounded-lg px-4 py-3.5">
            <div className="flex items-start sm:items-center gap-2.5 text-[13.5px] text-[#23211E]">
              <PenLine className="w-4 h-4 text-[#264962] shrink-0 mt-0.5 sm:mt-0" aria-hidden="true" />
              <div>
                <span className="font-medium">Write each transformation on plain paper first</span>
                <span className="text-[#5F5A54] ml-2 font-mono text-[12px]">
                  ({grammarCompletedCount} / {PAPER_TWO_GRAMMAR_ITEMS.length} practiced)
                </span>
              </div>
            </div>
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => {
                  const allRevealed = PAPER_TWO_GRAMMAR_ITEMS.every(
                    (it) => revealedGrammarIds[it.id]
                  );
                  if (allRevealed) {
                    setRevealedGrammarIds({});
                  } else {
                    setRevealedGrammarIds(
                      Object.fromEntries(PAPER_TWO_GRAMMAR_ITEMS.map((it) => [it.id, true]))
                    );
                  }
                }}
                className="text-[12.5px] font-medium text-[#264962] hover:underline cursor-pointer"
              >
                {PAPER_TWO_GRAMMAR_ITEMS.every((it) => revealedGrammarIds[it.id])
                  ? 'Hide all keys'
                  : 'Reveal all keys'}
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
                  className="inline-flex items-center gap-1.5 text-[12.5px] text-[#5F5A54] hover:text-[#23211E] transition-colors cursor-pointer"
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
                  className="bg-[#FFFEFA] border border-[#E4DFD6] rounded-lg p-5 space-y-3"
                >
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <span className="font-mono text-[11px] uppercase tracking-[0.08em] text-[#5F5A54]">
                      Q{String(idx + 1).padStart(2, '0')} · {item.category}
                    </span>
                    <span className="font-mono text-[11px] text-[#5F5A54]">{item.pyqReference}</span>
                  </div>

                  <div className="space-y-1">
                    <p className="text-[13px] font-medium text-[#264962]">{item.instruction}</p>
                    <p className="text-[15px] text-[#23211E] leading-relaxed">{item.prompt}</p>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2.5 pt-1">
                    <p className="text-[12.5px] text-[#5F5A54]">
                      Write your rewritten sentence on paper, then check the official model key.
                    </p>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() =>
                          setRevealedGrammarIds((prev) => ({ ...prev, [item.id]: !prev[item.id] }))
                        }
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-[#DCD6CC] text-[13px] text-[#23211E] hover:border-[#264962] transition-colors cursor-pointer"
                      >
                        <Eye className="w-3.5 h-3.5 text-[#264962]" aria-hidden="true" />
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
                        className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border text-[13px] font-medium transition-colors cursor-pointer ${
                          isDone
                            ? 'bg-[#EBF2EC] border-[#254D34]/35 text-[#1D3E2A]'
                            : 'bg-[#FAF8F4] border-[#DCD6CC] text-[#5C5852] hover:text-[#23211E]'
                        }`}
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                        {isDone ? 'Practiced' : 'Mark done'}
                      </button>
                    </div>
                  </div>

                  {isRevealed && (
                    <div className="pt-2.5 border-t border-[#EFECE5] space-y-1.5 text-[13.5px]">
                      <p className="text-[#23211E]">
                        <span className="font-mono text-[11px] uppercase tracking-[0.06em] text-[#5F5A54] mr-2">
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
        /* COMPONENTS 1–5: PEN & PAPER PROMPT + MODEL FRAMEWORK + RUBRIC */
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Prompt Picker Sidebar */}
          <aside className="lg:col-span-4 space-y-2.5">
            <p className="font-mono text-[11px] uppercase tracking-[0.1em] text-[#5F5A54]">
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
                    className={`w-full text-left rounded-lg border p-3.5 transition-colors cursor-pointer ${
                      isSelected
                        ? 'bg-[#FFFEFA] border-[#264962] text-[#23211E]'
                        : 'bg-[#FAF8F4] border-[#E4DFD6] text-[#5C5852] hover:bg-[#FFFEFA] hover:text-[#23211E]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 mb-1">
                      <span className="font-mono text-[10.5px] uppercase tracking-[0.08em] text-[#5F5A54]">
                        Prompt {idx + 1} · {p.marks} Marks
                      </span>
                      {isDone && (
                        <span className="inline-flex items-center gap-1 font-mono text-[10.5px] text-[#254D34]">
                          <CheckCircle2 className="w-3 h-3" aria-hidden="true" />
                          Written
                        </span>
                      )}
                    </div>
                    <p className="text-[14px] font-medium leading-snug text-[#23211E]">{p.title}</p>
                    <p className="text-[12px] text-[#5F5A54] mt-1">{p.pyqReference}</p>
                  </button>
                );
              })}
            </div>
          </aside>

          {/* Main Prompt & Paper-Audit Workspace */}
          <div className="lg:col-span-8 space-y-5">
            <article className="bg-[#FFFEFA] border border-[#E4DFD6] rounded-lg p-5 sm:p-6 space-y-4">
              <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-[#EFECE5] pb-3.5">
                <div>
                  <p className="font-mono text-[11px] uppercase tracking-[0.08em] text-[#5F5A54]">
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
                  <div className="flex items-center justify-between text-[11.5px] font-mono uppercase tracking-[0.08em] text-[#5F5A54]">
                    <span className="inline-flex items-center gap-1.5">
                      <FileText className="w-3.5 h-3.5" aria-hidden="true" />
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
                    <p className="font-mono text-[11px] uppercase tracking-[0.08em] text-[#5F5A54]">
                      Questions to Answer on Paper (4 Marks each)
                    </p>
                    <button
                      type="button"
                      onClick={() => setShowComprehensionKey((v) => !v)}
                      className="inline-flex items-center gap-1 text-[12.5px] text-[#264962] hover:underline cursor-pointer"
                    >
                      <Eye className="w-3.5 h-3.5" aria-hidden="true" />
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

              {/* Pen & Paper Practice Guidance Strip */}
              <div className="rounded-lg border border-[#E4DFD6] bg-[#FAF8F4] p-4 sm:p-5 space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                  <div className="flex items-start gap-3">
                    <div className="w-8 h-8 rounded-md bg-white border border-[#E4DFD6] flex items-center justify-center shrink-0 mt-0.5">
                      <PenLine className="w-4 h-4 text-[#264962]" aria-hidden="true" />
                    </div>
                    <div className="space-y-1">
                      <p className="text-[14px] font-semibold text-[#23211E]">
                        Write this answer on plain paper
                      </p>
                      <p className="text-[13.5px] text-[#5C5852] leading-relaxed">
                        {getPaperSheetGuidance(activePrompt)}
                      </p>
                    </div>
                  </div>
                </div>

                <div className="pt-2.5 border-t border-[#E6E2DA] flex flex-wrap items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1 font-mono text-[11.5px] text-[#5F5A54]">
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
                    className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border text-[13px] font-medium transition-colors cursor-pointer ${
                      isPromptCompleted
                        ? 'bg-[#254D34] border-[#254D34] text-white hover:bg-[#1C3C28]'
                        : 'bg-white border-[#DCD6CC] text-[#23211E] hover:border-[#264962]'
                    }`}
                  >
                    <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
                    {isPromptCompleted ? 'Written on paper' : 'Mark as written on paper'}
                  </button>
                </div>
              </div>
            </article>

            {/* Collapsible Model Framework / Précis Reference */}
            <section className="bg-[#FFFEFA] border border-[#E4DFD6] rounded-lg overflow-hidden">
              <button
                type="button"
                aria-expanded={showOutline}
                onClick={() => setShowOutline((v) => !v)}
                className="w-full flex items-center justify-between px-5 py-3.5 text-left hover:bg-[#FAF8F4] transition-colors cursor-pointer"
              >
                <div>
                  <p className="text-[14px] font-medium text-[#23211E]">
                    {activePrompt.component === 'precis'
                      ? 'Model Précis & Essential Ideas'
                      : 'Model Outline & Structural Framework'}
                  </p>
                  <p className="text-[12.5px] text-[#5F5A54]">
                    Reveal after finishing on paper to compare structure and key arguments
                  </p>
                </div>
                {showOutline ? (
                  <ChevronUp className="w-4 h-4 text-[#5F5A54]" aria-hidden="true" />
                ) : (
                  <ChevronDown className="w-4 h-4 text-[#5F5A54]" aria-hidden="true" />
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
                <div>
                  <h3 className="text-[14.5px] font-medium text-[#23211E]">
                    Self-Evaluation Rubric (Audit Your Written Sheet)
                  </h3>
                </div>
                <span className="font-mono text-[12px] text-[#5F5A54]">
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
                        className={`mt-0.5 w-4 h-4 rounded border flex items-center justify-center shrink-0 transition-colors cursor-pointer ${
                          checked
                            ? 'bg-[#264962] border-[#264962] text-white'
                            : 'bg-[#FDFCF9] border-[#C9C2B6] text-transparent hover:border-[#264962]'
                        }`}
                      >
                        <Check className="w-3 h-3" aria-hidden="true" />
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
