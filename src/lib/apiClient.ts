import {
  auditQuestionBank,
  compareAttemptsChronologically,
  gradeSession,
  stripQuestionForClient,
} from './scoring';
import {
  aggregateMistakesAndBookmarks,
  gradeMistakesDrillSession,
} from './mistakesLogic';
import { groupWeakAreasByNcertChapter } from './ncertMapping';
import {
  buildDailyGardenPreset,
  type GardenPresetResponse,
  type GardenSpeciesId,
  type GardenThemeId,
} from './asciiGarden';
import {
  attachTelemetryToGradedResult,
  attachTelemetryToMistakesDrillResult,
  computeAuthoritativePaperTelemetry,
  type PaperTelemetryReport,
} from './behavioralTelemetry';
import { getSubjectMeta, type PaperOneSubjectConfig } from '../data/subjects';
import {
  buildCompetitionMockQuestions,
  getExamCatalogEntry,
  getExamCatalogWithPoolCounts,
  gradeCompetitionMockSession,
  type CompetitionExamSlug,
  type ExamCatalogEntry,
  type ExamCatalogEntryWithPool,
} from '../data/examCatalog';
import {
  buildExam50DayPlan,
  buildExamDayQuestions,
  buildFullExamPool,
  type ExamDayPlanBlueprint,
  type PlanIntensity,
} from '../data/multiExamPlans';
import type {
  BankSummaryResponse,
  DayCurriculumBlueprint,
  DifficultyLevel,
  DifficultyTier,
  GradedQuizResult,
  MistakeBookmarkItem,
  MistakesDrillResult,
  NcertChapterWeakness,
  OptionKey,
  PaperOneSubjectSlug,
  PracticeTrackSlug,
  PublicQuestion,
  QuestionAuditRecord,
  QuestionRecord,
  SourceClassification,
  StoredQuizAttempt,
  StudyExtrasState,
  VerificationStatus,
} from '../types/quiz';

export interface AuditLogRow {
  id: string;
  day: number;
  order: number;
  subject: PracticeTrackSlug;
  subtopic: string;
  topic: string;
  difficulty: DifficultyLevel;
  difficultyTier: DifficultyTier;
  sourceClassification: SourceClassification;
  sourceYear: number | null;
  pyqYear: number | null;
  sourceReference: string;
  verificationStatus: VerificationStatus;
  stemPreview: string;
  audit: QuestionAuditRecord;
}

export interface SessionDetailResponse {
  blueprint: DayCurriculumBlueprint;
  pendingAudit: boolean;
  questions: PublicQuestion[];
}

export interface SubjectPracticeSessionResponse {
  subject: PaperOneSubjectConfig;
  totalInBank: number;
  questions: PublicQuestion[];
}

const IS_STATIC_BUILD = import.meta.env.VITE_STATIC_MODE === 'true';

async function fetchJsonIfAvailable<T>(
  url: string,
  init?: RequestInit
): Promise<{ ok: true; data: T } | { ok: false; status: number; error?: string; staticFallback: boolean }> {
  if (IS_STATIC_BUILD) {
    return { ok: false, status: 0, staticFallback: true };
  }

  try {
    const res = await fetch(url, init);
    const contentType = res.headers.get('content-type') || '';
    if (res.ok && contentType.includes('application/json')) {
      const data = (await res.json()) as T;
      return { ok: true, data };
    }
    if (res.status === 404 && !contentType.includes('application/json')) {
      // Static host (e.g. GitHub Pages) returned HTML 404 for /api/*
      return { ok: false, status: 404, staticFallback: true };
    }
    const body = contentType.includes('application/json')
      ? ((await res.json().catch(() => ({}))) as { error?: string })
      : {};
    return {
      ok: false,
      status: res.status,
      error: body.error,
      staticFallback: false,
    };
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw err;
    }
    return { ok: false, status: 0, staticFallback: true };
  }
}

export async function fetchBankSummary(): Promise<BankSummaryResponse | null> {
  const remote = await fetchJsonIfAvailable<BankSummaryResponse>('/api/bank/summary');
  if (remote.ok) return remote.data;
  if (!remote.staticFallback) return null;

  const bank = await import('../data/questions');
  return bank.getBankSummary();
}

export async function fetchSessionBlueprints(
  subject: PracticeTrackSlug = 'general-science'
): Promise<DayCurriculumBlueprint[]> {
  const url =
    subject === 'cds-english' ? '/api/cds/english/sessions' : `/api/subjects/${subject}/sessions`;
  const remote = await fetchJsonIfAvailable<{ sessions: DayCurriculumBlueprint[] }>(url);
  if (remote.ok) return Array.isArray(remote.data.sessions) ? remote.data.sessions : [];
  if (!remote.staticFallback) return [];

  if (subject === 'cds-english') {
    const cds = await import('../data/cds/cdsEnglishBank');
    return cds.CDS_ENGLISH_BLUEPRINTS;
  }
  const bank = await import('../data/questions');
  return bank.getSubjectBlueprints(subject);
}

export async function fetchDaySession(
  day: number,
  signal?: AbortSignal,
  subject: PracticeTrackSlug = 'general-science'
): Promise<SessionDetailResponse> {
  const url =
    subject === 'cds-english'
      ? `/api/cds/english/sessions/${day}`
      : `/api/subjects/${subject}/sessions/${day}`;
  const remote = await fetchJsonIfAvailable<SessionDetailResponse>(url, { signal });
  if (remote.ok) return remote.data;
  if (!remote.staticFallback) {
    throw new Error(remote.error || `Unable to load Day ${day}.`);
  }

  if (subject === 'cds-english') {
    const cds = await import('../data/cds/cdsEnglishBank');
    const blueprint = cds.getCdsEnglishBlueprintForDay(day);
    if (!blueprint) {
      throw new Error(`CDS English Day ${day} was not found.`);
    }
    const questions = cds.getCdsEnglishQuestionsForDay(day);
    return {
      blueprint,
      pendingAudit: questions.length === 0,
      questions: questions.map(stripQuestionForClient),
    };
  }

  const bank = await import('../data/questions');
  const blueprints = bank.getSubjectBlueprints(subject);
  const blueprint = blueprints.find((b) => b.day === day);
  if (!blueprint) {
    throw new Error(`Day ${day} was not found.`);
  }
  const questions = bank.getQuestionsForSubjectDay(subject, day);
  if (questions.length === 0) {
    return { blueprint, pendingAudit: true, questions: [] };
  }
  return {
    blueprint,
    pendingAudit: false,
    questions: questions.map(stripQuestionForClient),
  };
}

export async function fetchSubjectPracticeSession(
  subject: PaperOneSubjectSlug,
  signal?: AbortSignal
): Promise<SubjectPracticeSessionResponse> {
  const remote = await fetchJsonIfAvailable<SubjectPracticeSessionResponse>(
    `/api/practice/subject/${subject}`,
    { signal }
  );
  if (remote.ok) return remote.data;
  if (!remote.staticFallback) {
    throw new Error(remote.error || 'Unable to load subject practice session.');
  }

  const bank = await import('../data/questions');
  const questions = bank.getQuestionsForSubject(subject, 20);
  const totalInBank = bank.ALL_VERIFIED_QUESTIONS.filter((q) => q.subject === subject).length;
  return {
    subject: getSubjectMeta(subject),
    totalInBank,
    questions: questions.map(stripQuestionForClient),
  };
}

export async function gradeSubjectPracticeQuiz(
  subject: PaperOneSubjectSlug,
  questionIds: string[],
  answers: Record<string, OptionKey | null>,
  authToken?: string,
  telemetry?: PaperTelemetryReport
): Promise<GradedQuizResult> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (authToken) headers.Authorization = `Bearer ${authToken}`;

  const body: Record<string, unknown> = { subject, questionIds, answers };
  if (telemetry) body.telemetry = telemetry;

  const remote = await fetchJsonIfAvailable<{ result: GradedQuizResult }>(
    '/api/practice/subject/grade',
    {
      method: 'POST',
      headers,
      body: JSON.stringify(body),
    }
  );
  if (remote.ok) {
    if (!remote.data.result) throw new Error('Server grading returned an empty result.');
    return remote.data.result;
  }
  if (!remote.staticFallback) {
    throw new Error(remote.error || 'Subject practice grading failed.');
  }

  const bank = await import('../data/questions');
  const questionMap = new Map(bank.ALL_VERIFIED_QUESTIONS.map((q) => [q.id, q]));
  const matched = questionIds
    .map((id) => questionMap.get(id))
    .filter((q): q is QuestionRecord => Boolean(q && q.subject === subject));

  if (matched.length === 0) {
    throw new Error('No verified questions found for this subject practice session.');
  }
  const meta = getSubjectMeta(subject);
  const nowIso = new Date().toISOString();
  const base = gradeSession(matched, answers, nowIso, {
    dayOverride: 0,
    practiceSubject: subject,
    sessionLabel: `${meta.name} Practice`,
  });
  return telemetry
    ? attachTelemetryToGradedResult(
        base,
        computeAuthoritativePaperTelemetry(matched, telemetry, answers, nowIso)
      )
    : base;
}

export async function gradeDayQuiz(
  day: number,
  answers: Record<string, OptionKey | null>,
  authToken?: string,
  subject: PracticeTrackSlug = 'general-science',
  telemetry?: PaperTelemetryReport
): Promise<GradedQuizResult> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (authToken) headers.Authorization = `Bearer ${authToken}`;

  const isCds = subject === 'cds-english';
  const payload: Record<string, unknown> = isCds ? { day, answers } : { day, subject, answers };
  if (telemetry) payload.telemetry = telemetry;

  const remote = await fetchJsonIfAvailable<{ result: GradedQuizResult }>(
    isCds ? '/api/cds/english/grade' : '/api/quiz/grade',
    {
      method: 'POST',
      headers,
      body: JSON.stringify(payload),
    }
  );
  if (remote.ok) {
    if (!remote.data.result) throw new Error('Server grading returned an empty result.');
    return remote.data.result;
  }
  if (!remote.staticFallback) {
    throw new Error(remote.error || 'Server grading failed.');
  }

  const nowIso = new Date().toISOString();
  if (isCds) {
    const cds = await import('../data/cds/cdsEnglishBank');
    const questions = cds.getCdsEnglishQuestionsForDay(day);
    if (questions.length === 0) {
      throw new Error(`CDS English Day ${day} is unavailable and cannot be graded yet.`);
    }
    const base = gradeSession(questions, answers, nowIso, {
      dayOverride: day,
      examId: 'cds',
      practiceSubject: 'cds-english',
      sessionLabel: `CDS English · Day ${String(day).padStart(2, '0')}`,
    });
    return telemetry
      ? attachTelemetryToGradedResult(
          base,
          computeAuthoritativePaperTelemetry(questions, telemetry, answers, nowIso)
        )
      : base;
  }

  const bank = await import('../data/questions');
  const questions = bank.getQuestionsForSubjectDay(subject, day);
  if (questions.length === 0) {
    throw new Error(`Day ${day} is unavailable and cannot be graded yet.`);
  }
  const meta = getSubjectMeta(subject);
  const base = gradeSession(questions, answers, nowIso, {
    dayOverride: day,
    practiceSubject: subject,
    sessionLabel: `${meta.shortName} · Day ${String(day).padStart(2, '0')}`,
  });
  return telemetry
    ? attachTelemetryToGradedResult(
        base,
        computeAuthoritativePaperTelemetry(questions, telemetry, answers, nowIso)
      )
    : base;
}

export async function reviewHistoricalDayQuiz(
  day: number,
  answers: Record<string, OptionKey | null>,
  authToken?: string,
  options?: { practiceSubject?: PracticeTrackSlug; questionIds?: string[] }
): Promise<GradedQuizResult> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (authToken) headers.Authorization = `Bearer ${authToken}`;

  const isCds = options?.practiceSubject === 'cds-english';
  if (isCds) {
    const remote = await fetchJsonIfAvailable<{ result: GradedQuizResult }>(
      '/api/cds/english/review',
      {
        method: 'POST',
        headers,
        body: JSON.stringify({ day, answers }),
      }
    );
    if (remote.ok) {
      if (!remote.data.result) throw new Error('Unable to load explanations for this attempt.');
      return remote.data.result;
    }
    if (!remote.staticFallback) {
      throw new Error(remote.error || 'Unable to load explanations for this attempt.');
    }

    const cds = await import('../data/cds/cdsEnglishBank');
    const questions = cds.getCdsEnglishQuestionsForDay(day);
    if (questions.length === 0) {
      throw new Error(`No verified CDS English questions exist for Day ${day}.`);
    }
    return gradeSession(questions, answers, new Date().toISOString(), {
      dayOverride: day,
      examId: 'cds',
      practiceSubject: 'cds-english',
      sessionLabel: `CDS English · Day ${String(day).padStart(2, '0')}`,
    });
  }

  const payload: {
    day: number;
    answers: Record<string, OptionKey | null>;
    practiceSubject?: PracticeTrackSlug;
    questionIds?: string[];
  } = { day, answers };
  if (options?.practiceSubject) payload.practiceSubject = options.practiceSubject;
  if (options?.questionIds && options.questionIds.length > 0) {
    payload.questionIds = options.questionIds;
  }

  const remote = await fetchJsonIfAvailable<{ result: GradedQuizResult }>('/api/quiz/review', {
    method: 'POST',
    headers,
    body: JSON.stringify(payload),
  });
  if (remote.ok) {
    if (!remote.data.result) throw new Error('Unable to load explanations for this attempt.');
    return remote.data.result;
  }
  if (!remote.staticFallback) {
    throw new Error(remote.error || 'Unable to load explanations for this attempt.');
  }

  const bank = await import('../data/questions');
  if (day === 0) {
    const questionMap = new Map(bank.ALL_VERIFIED_QUESTIONS.map((q) => [q.id, q]));
    const questions =
      options?.questionIds && options.questionIds.length > 0
        ? options.questionIds
            .map((id) => questionMap.get(id))
            .filter((q): q is QuestionRecord => Boolean(q))
        : options?.practiceSubject
        ? bank.getQuestionsForSubject(options.practiceSubject as PaperOneSubjectSlug, 20)
        : Object.keys(answers)
            .map((id) => questionMap.get(id))
            .filter((q): q is QuestionRecord => Boolean(q));

    if (questions.length === 0) {
      throw new Error('No verified questions exist for this subject attempt.');
    }
    const meta = options?.practiceSubject ? getSubjectMeta(options.practiceSubject) : null;
    return gradeSession(questions, answers, new Date().toISOString(), {
      dayOverride: 0,
      practiceSubject: options?.practiceSubject,
      sessionLabel: meta ? `${meta.name} Practice` : 'Subject Practice',
    });
  }

  const subject = (options?.practiceSubject ?? 'general-science') as PaperOneSubjectSlug;
  const questions = bank.getQuestionsForSubjectDay(subject, day);
  if (questions.length === 0) {
    throw new Error(`No verified questions exist for Day ${day}.`);
  }
  const meta = getSubjectMeta(subject);
  return gradeSession(questions, answers, new Date().toISOString(), {
    dayOverride: day,
    practiceSubject: subject,
    sessionLabel: `${meta.shortName} · Day ${String(day).padStart(2, '0')}`,
  });
}

export async function fetchAuditLogRecords(
  filters: { subject: string; source: string; day: string; search: string },
  signal?: AbortSignal
): Promise<AuditLogRow[]> {
  const params = new URLSearchParams();
  if (filters.subject) params.set('subject', filters.subject);
  if (filters.source) params.set('source', filters.source);
  if (filters.day) params.set('day', filters.day);
  if (filters.search.trim()) params.set('q', filters.search.trim());

  const remote = await fetchJsonIfAvailable<{ records: AuditLogRow[] }>(
    `/api/audit/log?${params.toString()}`,
    { signal }
  );
  if (remote.ok) return Array.isArray(remote.data.records) ? remote.data.records : [];
  if (!remote.staticFallback) {
    throw new Error(remote.error || 'Unable to load question audit registry.');
  }

  const bank = await import('../data/questions');
  auditQuestionBank(bank.ALL_VERIFIED_QUESTIONS);

  let records: AuditLogRow[] = bank.ALL_VERIFIED_QUESTIONS.map((q): AuditLogRow => ({
    id: q.id,
    day: q.day,
    order: q.order,
    subject: q.subject,
    subtopic: q.subtopic,
    topic: q.topic,
    difficulty: q.difficulty,
    difficultyTier: q.difficultyTier,
    sourceClassification: q.sourceClassification,
    sourceYear: q.sourceYear,
    pyqYear: q.pyqYear,
    sourceReference: q.sourceReference,
    verificationStatus: q.verificationStatus,
    stemPreview: q.stem.length > 135 ? `${q.stem.slice(0, 132)}...` : q.stem,
    audit: q.audit,
  }));

  if (filters.subject) {
    records = records.filter((r) => r.subject === filters.subject);
  }
  if (filters.source) {
    records = records.filter((r) => r.sourceClassification === filters.source);
  }
  if (filters.day) {
    const dayNum = Number(filters.day);
    if (Number.isInteger(dayNum)) {
      records = records.filter((r) => r.day === dayNum);
    }
  }
  if (filters.search.trim()) {
    const needle = filters.search.trim().toLowerCase();
    records = records.filter(
      (r) =>
        r.id.toLowerCase().includes(needle) ||
        r.subtopic.toLowerCase().includes(needle) ||
        r.topic.toLowerCase().includes(needle) ||
        r.sourceReference.toLowerCase().includes(needle) ||
        r.stemPreview.toLowerCase().includes(needle)
    );
  }

  return records;
}

export async function resolveMistakesAndBookmarks(
  attempts: StoredQuizAttempt[],
  extras: StudyExtrasState,
  signal?: AbortSignal
): Promise<MistakeBookmarkItem[]> {
  const compactAttempts = [...attempts]
    .sort(compareAttemptsChronologically)
    .slice(-300)
    .map((att) => ({
      day: att.day,
      ...(att.practiceSubject ? { practiceSubject: att.practiceSubject } : {}),
      answers: att.answers,
      submittedAt: att.submittedAt,
    }));

  const remote = await fetchJsonIfAvailable<{ items: MistakeBookmarkItem[] }>(
    '/api/mistakes/resolve',
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        attempts: compactAttempts,
        bookmarkedIds: extras.bookmarkedIds,
        masteredMistakeIds: extras.masteredMistakeIds,
        masteredAt: extras.masteredAt,
      }),
      signal,
    }
  );
  if (remote.ok) return Array.isArray(remote.data.items) ? remote.data.items : [];
  if (!remote.staticFallback) {
    throw new Error(remote.error || 'Unable to load mistakes and bookmarks.');
  }

  const [bank, cds] = await Promise.all([
    import('../data/questions'),
    import('../data/cds/cdsEnglishBank'),
  ]);
  return aggregateMistakesAndBookmarks(
    [...bank.ALL_VERIFIED_QUESTIONS, ...cds.CDS_ENGLISH_QUESTIONS],
    compactAttempts,
    extras
  );
}

export async function gradeMistakesDrill(
  questionIds: string[],
  answers: Record<string, OptionKey | null>,
  authToken?: string,
  telemetry?: PaperTelemetryReport
): Promise<MistakesDrillResult> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (authToken) headers.Authorization = `Bearer ${authToken}`;

  const body: Record<string, unknown> = { questionIds, answers };
  if (telemetry) body.telemetry = telemetry;

  const remote = await fetchJsonIfAvailable<{ result: MistakesDrillResult }>(
    '/api/mistakes/drill-grade',
    {
      method: 'POST',
      headers,
      body: JSON.stringify(body),
    }
  );
  if (remote.ok) {
    if (!remote.data.result) throw new Error('Drill grading returned an empty result.');
    return remote.data.result;
  }
  if (!remote.staticFallback) {
    throw new Error(remote.error || 'Unable to grade mistakes drill.');
  }

  const [bank, cds] = await Promise.all([
    import('../data/questions'),
    import('../data/cds/cdsEnglishBank'),
  ]);
  const questionMap = new Map(
    [...bank.ALL_VERIFIED_QUESTIONS, ...cds.CDS_ENGLISH_QUESTIONS].map((q) => [q.id, q])
  );
  const seen = new Set<string>();
  const matched: QuestionRecord[] = [];
  for (const id of questionIds) {
    if (seen.has(id)) continue;
    seen.add(id);
    const q = questionMap.get(id);
    if (q) matched.push(q);
  }
  if (matched.length === 0) {
    throw new Error('No verified questions found for this mistakes drill.');
  }
  const base = gradeMistakesDrillSession(matched, answers);
  return telemetry
    ? attachTelemetryToMistakesDrillResult(
        base,
        computeAuthoritativePaperTelemetry(matched, telemetry, answers, new Date().toISOString())
      )
    : base;
}

export async function analyzeTelemetry(params: {
  practiceSubject?: PracticeTrackSlug;
  day?: number;
  questionIds?: string[];
  answers: Record<string, OptionKey | null>;
  telemetry: PaperTelemetryReport;
  authToken?: string;
}): Promise<PaperTelemetryReport> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (params.authToken) headers.Authorization = `Bearer ${params.authToken}`;

  const payload: Record<string, unknown> = {
    answers: params.answers,
    telemetry: params.telemetry,
  };
  if (params.practiceSubject) payload.practiceSubject = params.practiceSubject;
  if (typeof params.day === 'number') payload.day = params.day;
  if (params.questionIds && params.questionIds.length > 0) {
    payload.questionIds = params.questionIds;
  }

  const remote = await fetchJsonIfAvailable<{ telemetry: PaperTelemetryReport }>(
    '/api/telemetry/analyze',
    {
      method: 'POST',
      headers,
      body: JSON.stringify(payload),
    }
  );
  if (remote.ok) {
    if (!remote.data.telemetry) {
      throw new Error('Telemetry analysis returned an empty result.');
    }
    return remote.data.telemetry;
  }
  if (!remote.staticFallback) {
    throw new Error(remote.error || 'Unable to verify telemetry analysis.');
  }

  const [bank, cds] = await Promise.all([
    import('../data/questions'),
    import('../data/cds/cdsEnglishBank'),
  ]);
  const combined = [...bank.ALL_VERIFIED_QUESTIONS, ...cds.CDS_ENGLISH_QUESTIONS];
  let matched: QuestionRecord[] = [];
  if (params.questionIds && params.questionIds.length > 0) {
    const qMap = new Map(combined.map((q) => [q.id, q]));
    matched = params.questionIds
      .map((id) => qMap.get(id))
      .filter((q): q is QuestionRecord => Boolean(q));
  } else if (typeof params.day === 'number' && params.day >= 1 && params.day <= 50) {
    matched =
      params.practiceSubject === 'cds-english'
        ? cds.getCdsEnglishQuestionsForDay(params.day)
        : bank.getQuestionsForSubjectDay(params.practiceSubject ?? 'general-science', params.day);
  }
  return computeAuthoritativePaperTelemetry(
    matched,
    params.telemetry,
    params.answers,
    new Date().toISOString()
  );
}

export async function fetchNcertWeakChapters(
  attempts: StoredQuizAttempt[],
  signal?: AbortSignal
): Promise<NcertChapterWeakness[]> {
  if (attempts.length === 0) return [];

  const compactAttempts = [...attempts]
    .sort(compareAttemptsChronologically)
    .slice(-300)
    .map((att) => ({
      day: att.day,
      ...(att.practiceSubject ? { practiceSubject: att.practiceSubject } : {}),
      answers: att.answers,
      submittedAt: att.submittedAt,
    }));

  const remote = await fetchJsonIfAvailable<{ chapters: NcertChapterWeakness[] }>(
    '/api/progress/ncert-weak-chapters',
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ attempts: compactAttempts }),
      signal,
    }
  );
  if (remote.ok) return Array.isArray(remote.data.chapters) ? remote.data.chapters : [];
  if (!remote.staticFallback) {
    throw new Error(remote.error || 'Unable to load NCERT chapter revision mapping.');
  }

  const bank = await import('../data/questions');
  return groupWeakAreasByNcertChapter(bank.ALL_VERIFIED_QUESTIONS, compactAttempts);
}

export async function fetchGardenPreset(
  signal?: AbortSignal,
  options?: { species?: GardenSpeciesId; seed?: number; theme?: GardenThemeId }
): Promise<GardenPresetResponse> {
  const params = new URLSearchParams();
  if (options?.species) params.set('species', options.species);
  if (typeof options?.seed === 'number') params.set('seed', String(options.seed));
  if (options?.theme) params.set('theme', options.theme);
  const query = params.toString();
  const url = query ? `/api/garden/preset?${query}` : '/api/garden/preset';

  const remote = await fetchJsonIfAvailable<GardenPresetResponse>(url, { signal });
  if (remote.ok && remote.data && typeof remote.data.seed === 'number' && remote.data.species) {
    return remote.data;
  }

  return buildDailyGardenPreset(options);
}

export async function fetchExamCatalog(signal?: AbortSignal): Promise<{
  exams: ExamCatalogEntryWithPool[];
  totalVerifiedQuestions: number;
  curatedPyqTotal?: number;
}> {
  const remote = await fetchJsonIfAvailable<{
    exams: ExamCatalogEntryWithPool[];
    totalVerifiedQuestions: number;
    curatedPyqTotal?: number;
  }>('/api/exams/catalog', { signal });
  if (remote.ok && Array.isArray(remote.data.exams) && remote.data.exams.length > 0) {
    return remote.data;
  }

  const [bank, cds, pyqs] = await Promise.all([
    import('../data/questions'),
    import('../data/cds/cdsEnglishBank'),
    import('../data/multiExamPyqs'),
  ]);
  const combined = buildFullExamPool([
    ...bank.ALL_VERIFIED_QUESTIONS,
    ...cds.CDS_ENGLISH_QUESTIONS,
  ]);
  return {
    exams: getExamCatalogWithPoolCounts(combined),
    totalVerifiedQuestions: combined.length,
    curatedPyqTotal: pyqs.CURATED_MULTI_EXAM_PYQS.length,
  };
}

export async function fetchCompetitionMock(
  slug: CompetitionExamSlug,
  seed?: number,
  signal?: AbortSignal
): Promise<{
  exam: ExamCatalogEntry;
  seed: number;
  questions: PublicQuestion[];
}> {
  const resolvedSeed = seed ?? Math.floor(100000 + Math.random() * 899999);
  const remote = await fetchJsonIfAvailable<{
    exam: ExamCatalogEntry;
    seed: number;
    questions: PublicQuestion[];
  }>(`/api/exams/${encodeURIComponent(slug)}/mock?seed=${resolvedSeed}`, { signal });
  if (remote.ok && remote.data.exam && Array.isArray(remote.data.questions)) {
    return remote.data;
  }
  if (!remote.ok && !remote.staticFallback) {
    throw new Error(remote.error || 'Unable to load competition mock test.');
  }

  const entry = getExamCatalogEntry(slug);
  if (!entry) {
    throw new Error('Competition exam not found.');
  }
  const [bank, cds] = await Promise.all([
    import('../data/questions'),
    import('../data/cds/cdsEnglishBank'),
  ]);
  const combined = buildFullExamPool([
    ...bank.ALL_VERIFIED_QUESTIONS,
    ...cds.CDS_ENGLISH_QUESTIONS,
  ]);
  const questions = buildCompetitionMockQuestions(entry, combined, resolvedSeed);
  return {
    exam: entry,
    seed: resolvedSeed,
    questions: questions.map(stripQuestionForClient),
  };
}

export async function gradeCompetitionMock(
  slug: CompetitionExamSlug,
  questionIds: string[],
  answers: Record<string, OptionKey | null>,
  authToken?: string,
  telemetry?: PaperTelemetryReport
): Promise<{ exam: ExamCatalogEntry; result: GradedQuizResult }> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (authToken) headers.Authorization = `Bearer ${authToken}`;

  const body: Record<string, unknown> = { questionIds, answers };
  if (telemetry) body.telemetry = telemetry;

  const remote = await fetchJsonIfAvailable<{
    exam: ExamCatalogEntry;
    result: GradedQuizResult;
  }>(`/api/exams/${encodeURIComponent(slug)}/grade`, {
    method: 'POST',
    headers,
    body: JSON.stringify(body),
  });
  if (remote.ok && remote.data.result && remote.data.exam) {
    return { exam: remote.data.exam, result: remote.data.result };
  }
  if (!remote.ok && !remote.staticFallback) {
    throw new Error(remote.error || 'Unable to grade competition mock test.');
  }

  const entry = getExamCatalogEntry(slug);
  if (!entry) {
    throw new Error('Competition exam not found.');
  }
  const [bank, cds] = await Promise.all([
    import('../data/questions'),
    import('../data/cds/cdsEnglishBank'),
  ]);
  const combined = buildFullExamPool([
    ...bank.ALL_VERIFIED_QUESTIONS,
    ...cds.CDS_ENGLISH_QUESTIONS,
  ]);
  const qMap = new Map(combined.map((q) => [q.id, q]));
  const allowedSubjects = new Set<string>(entry.subjects);
  const seen = new Set<string>();
  const matched: QuestionRecord[] = [];
  for (const id of questionIds) {
    if (seen.has(id)) continue;
    seen.add(id);
    const q = qMap.get(id);
    if (q && allowedSubjects.has(q.subject)) matched.push(q);
  }
  if (matched.length === 0) {
    throw new Error('No verified questions matched this exam mock.');
  }

  const nowIso = new Date().toISOString();
  const base = gradeCompetitionMockSession(entry, matched, answers, nowIso);
  const result = telemetry
    ? attachTelemetryToGradedResult(
        base,
        computeAuthoritativePaperTelemetry(matched, telemetry, answers, nowIso)
      )
    : base;
  return { exam: entry, result };
}

export async function fetchExam50DayPlan(
  slug: CompetitionExamSlug,
  signal?: AbortSignal
): Promise<{
  exam: ExamCatalogEntry;
  days: ExamDayPlanBlueprint[];
  curatedPyqCount: number;
}> {
  const remote = await fetchJsonIfAvailable<{
    exam: ExamCatalogEntry;
    days: ExamDayPlanBlueprint[];
    curatedPyqCount: number;
  }>(`/api/exams/${encodeURIComponent(slug)}/plan`, { signal });
  if (remote.ok && Array.isArray(remote.data.days)) {
    return remote.data;
  }
  if (!remote.ok && !remote.staticFallback) {
    throw new Error(remote.error || 'Unable to load 50-day exam plan.');
  }

  const entry = getExamCatalogEntry(slug);
  if (!entry) throw new Error('Competition exam not found.');
  const days = buildExam50DayPlan(slug);
  return {
    exam: entry,
    days,
    curatedPyqCount: days.reduce((m, d) => Math.max(m, d.curatedPyqCount), 0),
  };
}

export async function fetchExamDaySession(
  slug: CompetitionExamSlug,
  day: number,
  intensity: PlanIntensity = 'tough',
  signal?: AbortSignal
): Promise<{
  exam: ExamCatalogEntry;
  day: number;
  intensity: PlanIntensity;
  questions: PublicQuestion[];
}> {
  const safeDay = Math.max(1, Math.min(50, Math.trunc(day)));
  const remote = await fetchJsonIfAvailable<{
    exam: ExamCatalogEntry;
    day: number;
    intensity: PlanIntensity;
    questions: PublicQuestion[];
  }>(`/api/exams/${encodeURIComponent(slug)}/day/${safeDay}?intensity=${intensity}`, {
    signal,
  });
  if (remote.ok && remote.data.exam && Array.isArray(remote.data.questions)) {
    return remote.data;
  }
  if (!remote.ok && !remote.staticFallback) {
    throw new Error(remote.error || 'Unable to load exam day session.');
  }

  const entry = getExamCatalogEntry(slug);
  if (!entry) throw new Error('Competition exam not found.');
  const [bank, cds] = await Promise.all([
    import('../data/questions'),
    import('../data/cds/cdsEnglishBank'),
  ]);
  const combined = buildFullExamPool([
    ...bank.ALL_VERIFIED_QUESTIONS,
    ...cds.CDS_ENGLISH_QUESTIONS,
  ]);
  const questions = buildExamDayQuestions(slug, safeDay, combined, intensity);
  return {
    exam: entry,
    day: safeDay,
    intensity,
    questions: questions.map(stripQuestionForClient),
  };
}

export async function gradeExamDaySession(
  slug: CompetitionExamSlug,
  day: number,
  questionIds: string[],
  answers: Record<string, OptionKey | null>,
  authToken?: string,
  telemetry?: PaperTelemetryReport
): Promise<{ exam: ExamCatalogEntry; day: number; result: GradedQuizResult }> {
  const safeDay = Math.max(1, Math.min(50, Math.trunc(day)));
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (authToken) headers.Authorization = `Bearer ${authToken}`;
  const body: Record<string, unknown> = { questionIds, answers };
  if (telemetry) body.telemetry = telemetry;

  const remote = await fetchJsonIfAvailable<{
    exam: ExamCatalogEntry;
    day: number;
    result: GradedQuizResult;
  }>(`/api/exams/${encodeURIComponent(slug)}/day/${safeDay}/grade`, {
    method: 'POST',
    headers,
    body: JSON.stringify(body),
  });
  if (remote.ok && remote.data.result && remote.data.exam) {
    return { exam: remote.data.exam, day: safeDay, result: remote.data.result };
  }
  if (!remote.ok && !remote.staticFallback) {
    throw new Error(remote.error || 'Unable to grade exam day session.');
  }

  const entry = getExamCatalogEntry(slug);
  if (!entry) throw new Error('Competition exam not found.');
  const [bank, cds] = await Promise.all([
    import('../data/questions'),
    import('../data/cds/cdsEnglishBank'),
  ]);
  const combined = buildFullExamPool([
    ...bank.ALL_VERIFIED_QUESTIONS,
    ...cds.CDS_ENGLISH_QUESTIONS,
  ]);
  const qMap = new Map(combined.map((q) => [q.id, q]));
  const allowedSubjects = new Set<string>(entry.subjects);
  const seen = new Set<string>();
  const matched: QuestionRecord[] = [];
  for (const id of questionIds) {
    if (seen.has(id)) continue;
    seen.add(id);
    const q = qMap.get(id);
    if (q && allowedSubjects.has(q.subject)) matched.push(q);
  }
  if (matched.length === 0) {
    throw new Error('No verified questions matched this exam day.');
  }
  const nowIso = new Date().toISOString();
  const base = {
    ...gradeCompetitionMockSession(entry, matched, answers, nowIso),
    day: safeDay,
    sessionLabel: `${entry.shortName} · Day ${String(safeDay).padStart(2, '0')}`,
  };
  const result = telemetry
    ? attachTelemetryToGradedResult(
        base,
        computeAuthoritativePaperTelemetry(matched, telemetry, answers, nowIso)
      )
    : base;
  return { exam: entry, day: safeDay, result };
}

