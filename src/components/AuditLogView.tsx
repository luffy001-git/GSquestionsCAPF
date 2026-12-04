import React, { useEffect, useState } from 'react';
import { CheckCircle2, Search, ShieldCheck } from 'lucide-react';
import {
  ALLOWED_SUBJECTS,
  type BankSummaryResponse,
  type DifficultyLevel,
  type QuestionAuditRecord,
  type ScienceSubject,
  type SourceClassification,
  type VerificationStatus,
} from '../types/quiz';

interface AuditRow {
  id: string;
  day: number;
  order: number;
  subject: ScienceSubject;
  topic: string;
  difficulty: DifficultyLevel;
  sourceClassification: SourceClassification;
  sourceYear: number | null;
  sourceReference: string;
  verificationStatus: VerificationStatus;
  stemPreview: string;
  audit: QuestionAuditRecord;
}

interface AuditLogViewProps {
  bankSummary: BankSummaryResponse | null;
  onOpenDay: (day: number) => void;
}

const SOURCE_OPTIONS: SourceClassification[] = [
  'Exact PYQ',
  'PYQ-based variation',
  'Frequently tested concept',
  'Supplementary practice',
];

export const AuditLogView: React.FC<AuditLogViewProps> = ({ bankSummary, onOpenDay }) => {
  const [records, setRecords] = useState<AuditRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [search, setSearch] = useState('');
  const [subject, setSubject] = useState('');
  const [source, setSource] = useState('');
  const [dayFilter, setDayFilter] = useState('');

  useEffect(() => {
    const controller = new AbortController();
    const params = new URLSearchParams();
    if (subject) params.set('subject', subject);
    if (source) params.set('source', source);
    if (dayFilter) params.set('day', dayFilter);
    if (search.trim()) params.set('q', search.trim());

    setLoading(true);
    setError(null);

    fetch(`/api/audit/log?${params.toString()}`, { signal: controller.signal })
      .then(async (res) => {
        if (!res.ok) throw new Error('Unable to load question audit registry.');
        return res.json();
      })
      .then((data) => {
        setRecords(Array.isArray(data.records) ? data.records : []);
      })
      .catch((err) => {
        if (err.name !== 'AbortError') {
          setError(err instanceof Error ? err.message : 'Failed to load audit log.');
        }
      })
      .finally(() => {
        setLoading(false);
      });

    return () => controller.abort();
  }, [subject, source, dayFilter, search]);

  const verifiedCount = bankSummary?.verifiedQuestionsCount ?? 200;
  const targetSlots = bankSummary?.totalTargetSlots ?? 1000;
  const pctVerified = Math.round((verifiedCount / targetSlots) * 100);

  return (
    <div className="space-y-8 pb-16 pt-2">
      {/* Header */}
      <div className="pb-6 border-b border-[#E6E2DA] space-y-2">
        <p className="text-xs text-[#5E5952]">
          Academic Quality Assurance · Non-Negotiable Fact-Checking Pipeline
        </p>
        <h1 className="font-display text-3xl sm:text-4xl font-semibold text-[#23211E]">
          Source &amp; Verification Audit Log
        </h1>
        <p className="text-sm text-[#5E5952] max-w-2xl leading-relaxed">
          Every published question is audited for source authenticity, independent answer
          verification, NCERT/reference alignment, and unambiguous scientific units. Answer keys are
          intentionally withheld here so you can inspect citations without spoiling unattempted
          sessions.
        </p>
      </div>

      {/* Transparent 1,000-Slot Progress & Source Breakdown */}
      {bankSummary && (
        <section className="rounded-2xl bg-white border border-[#E6E2DA] p-6 space-y-6">
          <div className="space-y-2">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h2 className="font-display text-lg font-semibold text-[#23211E]">
                1,000-Question Bank Verification Status
              </h2>
              <span className="font-mono text-sm font-semibold text-[#254D34] tabular-nums">
                {verifiedCount} / {targetSlots} Verified ({pctVerified}%)
              </span>
            </div>
            <div className="w-full h-2.5 bg-[#F3F1EC] rounded-full overflow-hidden">
              <div
                className="h-full bg-[#254D34] rounded-full"
                style={{ width: `${pctVerified}%` }}
              />
            </div>
            <p className="text-xs text-[#5E5952]">
              {bankSummary.readyDaysCount} complete days ready (Days 1–{bankSummary.readyDaysCount}
              ) · {bankSummary.pendingDaysCount} days ({bankSummary.pendingSlotsCount} slots)
              withheld pending independent source audit ·{' '}
              {bankSummary.auditSummary.duplicateCount} duplicates detected ·{' '}
              {bankSummary.auditSummary.invalidScopeCount} out-of-scope entries.
            </p>
          </div>

          <div className="grid grid-cols-2 md:grid-cols-4 gap-3 pt-2 border-t border-[#F3F1EC]">
            {SOURCE_OPTIONS.map((cls) => (
              <div key={cls} className="rounded-xl bg-[#FAF9F6] border border-[#E6E2DA] p-3.5">
                <p className="text-xs text-[#5E5952]">{cls}</p>
                <p className="font-mono text-xl font-semibold text-[#23211E] tabular-nums mt-1">
                  {bankSummary.bySourceClassification[cls] ?? 0}
                </p>
              </div>
            ))}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-2 border-t border-[#F3F1EC] text-xs text-[#5E5952]">
            <div className="flex items-start gap-2">
              <ShieldCheck className="w-4 h-4 text-[#254D34] shrink-0 mt-0.5" aria-hidden="true" />
              <span>1. Source &amp; examination year verified against archives</span>
            </div>
            <div className="flex items-start gap-2">
              <ShieldCheck className="w-4 h-4 text-[#254D34] shrink-0 mt-0.5" aria-hidden="true" />
              <span>2. Single unambiguous correct option confirmed</span>
            </div>
            <div className="flex items-start gap-2">
              <ShieldCheck className="w-4 h-4 text-[#254D34] shrink-0 mt-0.5" aria-hidden="true" />
              <span>3. Explanation cross-checked with NCERT VI–XII / standard texts</span>
            </div>
            <div className="flex items-start gap-2">
              <ShieldCheck className="w-4 h-4 text-[#254D34] shrink-0 mt-0.5" aria-hidden="true" />
              <span>4. Automated duplicate, scope &amp; difficulty-curve check passed</span>
            </div>
          </div>
        </section>
      )}

      {/* Search & Filters */}
      <section
        className="rounded-2xl bg-white border border-[#E6E2DA] p-4 sm:p-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3"
        aria-label="Filter verified question registry"
      >
        <div className="relative">
          <label htmlFor="audit-search" className="sr-only">
            Search question ID, topic, or reference
          </label>
          <Search
            className="w-4 h-4 text-[#878178] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
            aria-hidden="true"
          />
          <input
            id="audit-search"
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search ID, topic, NCERT…"
            className="w-full min-h-[44px] pl-10 pr-3.5 rounded-xl bg-[#FAF9F6] border border-[#E6E2DA] text-sm text-[#23211E] placeholder:text-[#878178] focus:outline-none focus:border-[#254D34]"
          />
        </div>

        <div>
          <label htmlFor="audit-subject" className="sr-only">
            Filter by subject
          </label>
          <select
            id="audit-subject"
            value={subject}
            onChange={(e) => setSubject(e.target.value)}
            className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#FAF9F6] border border-[#E6E2DA] text-sm text-[#23211E] focus:outline-none focus:border-[#254D34]"
          >
            <option value="">All General Science Subjects</option>
            {ALLOWED_SUBJECTS.map((subj) => (
              <option key={subj} value={subj}>
                {subj}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label htmlFor="audit-source" className="sr-only">
            Filter by source classification
          </label>
          <select
            id="audit-source"
            value={source}
            onChange={(e) => setSource(e.target.value)}
            className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#FAF9F6] border border-[#E6E2DA] text-sm text-[#23211E] focus:outline-none focus:border-[#254D34]"
          >
            <option value="">All Source Classifications</option>
            {SOURCE_OPTIONS.map((cls) => (
              <option key={cls} value={cls}>
                {cls}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label htmlFor="audit-day" className="sr-only">
            Filter by day
          </label>
          <select
            id="audit-day"
            value={dayFilter}
            onChange={(e) => setDayFilter(e.target.value)}
            className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#FAF9F6] border border-[#E6E2DA] text-sm text-[#23211E] focus:outline-none focus:border-[#254D34]"
          >
            <option value="">All Verified Days (1–10)</option>
            {Array.from({ length: 10 }, (_, i) => i + 1).map((d) => (
              <option key={d} value={String(d)}>
                Day {String(d).padStart(2, '0')}
              </option>
            ))}
          </select>
        </div>
      </section>

      {/* Audit Records Table / Mobile Cards */}
      <section className="rounded-2xl bg-white border border-[#E6E2DA] overflow-hidden">
        <div className="px-5 py-3.5 border-b border-[#E6E2DA] flex items-center justify-between text-xs text-[#5E5952]">
          <span className="font-mono tabular-nums">
            Showing {records.length} audited {records.length === 1 ? 'entry' : 'entries'}
          </span>
          {(search || subject || source || dayFilter) && (
            <button
              type="button"
              onClick={() => {
                setSearch('');
                setSubject('');
                setSource('');
                setDayFilter('');
              }}
              className="text-[#254D34] font-medium hover:underline cursor-pointer"
            >
              Reset filters
            </button>
          )}
        </div>

        {loading ? (
          <div className="p-8 text-center text-sm text-[#5E5952]">Loading audit records…</div>
        ) : error ? (
          <div className="p-8 text-center text-sm text-[#864427]">{error}</div>
        ) : records.length === 0 ? (
          <div className="p-8 text-center text-sm text-[#5E5952]">
            No verified questions matched your current filters.
          </div>
        ) : (
          <div className="divide-y divide-[#F3F1EC]">
            {records.map((row) => (
              <div
                key={row.id}
                className="p-4 sm:p-5 hover:bg-[#FAF9F6] flex flex-col lg:flex-row lg:items-center justify-between gap-3"
              >
                <div className="space-y-1.5 min-w-0">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[#5E5952]">
                    <span className="font-mono font-semibold text-[#23211E] tabular-nums">
                      {row.id}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>
                      Day {String(row.day).padStart(2, '0')} Q{row.order}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="font-medium text-[#23211E]">{row.subject}</span>
                    <span aria-hidden="true">·</span>
                    <span>{row.topic}</span>
                    <span aria-hidden="true">·</span>
                    <span>{row.difficulty}</span>
                  </div>

                  <p className="text-sm text-[#23211E] leading-snug">{row.stemPreview}</p>

                  <p className="text-xs text-[#5E5952]">
                    <span className="font-medium text-[#23211E]">
                      {row.sourceClassification}
                      {row.sourceYear ? ` (${row.sourceYear})` : ''}
                    </span>{' '}
                    — {row.sourceReference} · {row.audit.referenceText}
                  </p>
                </div>

                <div className="flex items-center justify-between lg:justify-end gap-3 shrink-0 pt-1 lg:pt-0">
                  <span className="inline-flex items-center gap-1 text-xs font-medium text-[#254D34] whitespace-nowrap">
                    <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
                    <span>{row.verificationStatus}</span>
                  </span>
                  <button
                    type="button"
                    onClick={() => onOpenDay(row.day)}
                    className="min-h-[38px] px-3.5 py-1.5 rounded-xl bg-white border border-[#E6E2DA] text-xs font-medium text-[#23211E] hover:bg-[#F3F1EC] cursor-pointer whitespace-nowrap"
                  >
                    Open Day {row.day}
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
};
