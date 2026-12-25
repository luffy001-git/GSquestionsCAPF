import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { getApp, getApps, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import firebaseConfig from './firebase-applet-config.json';
import {
  ALL_VERIFIED_QUESTIONS,
  getBankSummary,
  getQuestionsForSubject,
  getQuestionsForSubjectDay,
  getSubjectBlueprints,
} from './src/data/questions/index';
import {
  CDS_ENGLISH_BLUEPRINTS,
  CDS_ENGLISH_QUESTIONS,
  getCdsEnglishBlueprintForDay,
  getCdsEnglishQuestionsForDay,
} from './src/data/cds/cdsEnglishBank';
import { getSubjectMeta } from './src/data/subjects';
import { gradeSession, stripQuestionForClient } from './src/lib/scoring';
import {
  aggregateMistakesAndBookmarks,
  gradeMistakesDrillSession,
} from './src/lib/mistakesLogic';
import { groupWeakAreasByNcertChapter } from './src/lib/ncertMapping';
import { buildDailyGardenPreset } from './src/lib/asciiGarden';
import {
  attachTelemetryToGradedResult,
  attachTelemetryToMistakesDrillResult,
  computeAuthoritativePaperTelemetry,
  type PaperTelemetryReport,
} from './src/lib/behavioralTelemetry';
import {
  buildCompetitionMockQuestions,
  getExamCatalogEntry,
  getExamCatalogWithPoolCounts,
  gradeCompetitionMockSession,
} from './src/data/examCatalog';
import {
  buildExam50DayPlan,
  buildExamDayQuestions,
  buildFullExamPool,
} from './src/data/multiExamPlans';
import { CURATED_MULTI_EXAM_PYQS } from './src/data/multiExamPyqs';
import {
  AuditLogQuerySchema,
  CdsGradePayloadSchema,
  CdsReviewPayloadSchema,
  CompetitionExamSlugSchema,
  CompetitionMockGradePayloadSchema,
  CompetitionMockQuerySchema,
  DayParamSchema,
  ExamDayIntensityQuerySchema,
  GardenPresetQuerySchema,
  GradePayloadSchema,
  MistakesDrillGradePayloadSchema,
  MistakesResolvePayloadSchema,
  NcertWeakChaptersPayloadSchema,
  ReviewPayloadSchema,
  SlidingWindowRateLimiter,
  SubjectPracticeGradePayloadSchema,
  SubjectSlugParamSchema,
  TelemetryAnalyzePayloadSchema,
  createBasicBotProtectionMiddleware,
  createCorsMiddleware,
  createRateLimitMiddleware,
  createSecurityHeadersMiddleware,
  parseAllowedOrigins,
  requireJsonContentType,
  safeApiErrorHandler,
} from './src/lib/serverSecurity';
import type { OptionKey, QuestionRecord } from './src/types/quiz';

const COMBINED_PLATFORM_QUESTIONS: QuestionRecord[] = [
  ...ALL_VERIFIED_QUESTIONS,
  ...CDS_ENGLISH_QUESTIONS,
];
const MULTI_EXAM_POOL_QUESTIONS: QuestionRecord[] = buildFullExamPool(
  COMBINED_PLATFORM_QUESTIONS
);

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Prefer explicit server env var for Firebase project ID; never read browser API keys server-side
const firebaseProjectId =
  process.env.FIREBASE_PROJECT_ID?.trim() || firebaseConfig?.projectId || '';

// Initialize Firebase Admin strictly for verifyIdToken(token) — requires no IAM roles
if (firebaseProjectId && firebaseProjectId !== 'remixed-project-id' && !getApps().length) {
  initializeApp({ projectId: firebaseProjectId });
}

const adminAuth = getApps().length ? getAuth(getApp()) : null;

async function verifyOptionalBearerToken(
  req: Request
): Promise<{ uid: string | null; invalid: boolean }> {
  const header = req.headers.authorization;
  if (!header) return { uid: null, invalid: false };
  if (!header.startsWith('Bearer ')) return { uid: null, invalid: true };

  const token = header.slice('Bearer '.length).trim();
  if (!token || token.length > 4096 || !adminAuth) return { uid: null, invalid: true };

  try {
    const decoded = await adminAuth.verifyIdToken(token);
    return { uid: decoded.uid, invalid: false };
  } catch {
    return { uid: null, invalid: true };
  }
}

function sanitizeAnswersForQuestions(
  questions: QuestionRecord[],
  answers: Record<string, OptionKey | null>
): Record<string, OptionKey | null> {
  const sanitized: Record<string, OptionKey | null> = {};
  for (const q of questions) {
    const val = Object.prototype.hasOwnProperty.call(answers, q.id) ? answers[q.id] : null;
    sanitized[q.id] = val === 'A' || val === 'B' || val === 'C' || val === 'D' ? val : null;
  }
  return sanitized;
}

async function createServer() {
  const app = express();
  const isProd = process.env.NODE_ENV === 'production';

  app.disable('x-powered-by');
  if (process.env.TRUST_PROXY_HOPS !== undefined && process.env.TRUST_PROXY_HOPS.trim() !== '') {
    const hops = Math.max(0, Math.min(3, Number(process.env.TRUST_PROXY_HOPS) || 0));
    app.set('trust proxy', hops);
  } else {
    app.set('trust proxy', isProd ? ['loopback', 'linklocal', 'uniquelocal'] : false);
  }

  // Security headers (including CSP) across all responses
  app.use(createSecurityHeadersMiddleware(isProd));

  // Strict trusted-origin CORS, basic bot protection, and rate limiting on /api routes
  const allowedOrigins = parseAllowedOrigins({
    allowedOriginsEnv: process.env.ALLOWED_ORIGINS,
    appUrlEnv: process.env.APP_URL,
    isProd,
  });

  const windowMs = Math.max(10_000, Number(process.env.RATE_LIMIT_WINDOW_MS) || 60_000);
  const readMax = Math.max(20, Number(process.env.RATE_LIMIT_MAX_REQUESTS) || 240);
  const quizWriteMax = Math.max(
    10,
    Math.min(readMax, Number(process.env.QUIZ_RATE_LIMIT_MAX_REQUESTS) || 60)
  );
  const readRateLimiter = new SlidingWindowRateLimiter({
    windowMs,
    maxRequests: readMax,
  });
  const quizWriteRateLimiter = new SlidingWindowRateLimiter({
    windowMs,
    maxRequests: quizWriteMax,
  });

  app.use('/api', createBasicBotProtectionMiddleware());
  app.use('/api', createCorsMiddleware(allowedOrigins));
  app.use('/api', createRateLimitMiddleware(readRateLimiter, 'api-read'));
  app.use('/api', requireJsonContentType);
  app.use('/api/mistakes/resolve', express.json({ limit: '128kb', strict: true }));
  app.use('/api/mistakes/drill-grade', express.json({ limit: '128kb', strict: true }));
  app.use('/api/progress/ncert-weak-chapters', express.json({ limit: '128kb', strict: true }));
  app.use('/api/telemetry/analyze', express.json({ limit: '128kb', strict: true }));
  app.use('/api/quiz/grade', express.json({ limit: '64kb', strict: true }));
  app.use('/api/cds/english/grade', express.json({ limit: '64kb', strict: true }));
  app.use('/api/practice/subject/grade', express.json({ limit: '64kb', strict: true }));
  app.use('/api', express.json({ limit: '16kb', strict: true }));

  // 1. Bank Summary & Marking Scheme
  app.get('/api/bank/summary', (_req: Request, res: Response) => {
    try {
      res.json(getBankSummary());
    } catch {
      res.status(500).json({ error: 'Unable to load question bank summary.' });
    }
  });

  // 1b. Multi-Exam Competition Catalog (live question pool + curated PYQ counts per exam)
  app.get('/api/exams/catalog', (_req: Request, res: Response) => {
    try {
      res.json({
        exams: getExamCatalogWithPoolCounts(MULTI_EXAM_POOL_QUESTIONS),
        totalVerifiedQuestions: MULTI_EXAM_POOL_QUESTIONS.length,
        curatedPyqTotal: CURATED_MULTI_EXAM_PYQS.length,
      });
    } catch {
      res.status(500).json({ error: 'Unable to load exam catalog.' });
    }
  });

  // 1b2. Multi-Exam 50-Day Study Plan Blueprints
  app.get('/api/exams/:slug/plan', (req: Request, res: Response) => {
    const parsedSlug = CompetitionExamSlugSchema.safeParse(req.params.slug);
    if (!parsedSlug.success) {
      return res.status(400).json({ error: 'Invalid competition exam identifier.' });
    }
    const exam = getExamCatalogEntry(parsedSlug.data);
    if (!exam) {
      return res.status(404).json({ error: 'Competition exam not found.' });
    }
    const days = buildExam50DayPlan(parsedSlug.data, MULTI_EXAM_POOL_QUESTIONS);
    return res.json({
      exam,
      days,
      curatedPyqCount: CURATED_MULTI_EXAM_PYQS.filter((q) =>
        q.targetExams.includes(parsedSlug.data)
      ).length,
    });
  });

  // 1b3. Multi-Exam Day 1..50 Questions (stripped of answers & explanations)
  app.get('/api/exams/:slug/day/:day', (req: Request, res: Response) => {
    const parsedSlug = CompetitionExamSlugSchema.safeParse(req.params.slug);
    const parsedDay = DayParamSchema.safeParse(req.params.day);
    const parsedQuery = ExamDayIntensityQuerySchema.safeParse(req.query);
    if (!parsedSlug.success || !parsedDay.success || !parsedQuery.success) {
      return res.status(400).json({ error: 'Invalid exam day request parameters.' });
    }
    const exam = getExamCatalogEntry(parsedSlug.data);
    if (!exam) {
      return res.status(404).json({ error: 'Competition exam not found.' });
    }
    const day = parsedDay.data;
    const intensity = parsedQuery.data.intensity;
    const questions = buildExamDayQuestions(
      parsedSlug.data,
      day,
      MULTI_EXAM_POOL_QUESTIONS,
      intensity
    );
    return res.json({
      exam,
      day,
      intensity,
      questions: questions.map(stripQuestionForClient),
    });
  });

  // 1b4. Authoritative Multi-Exam Day 1..50 Grading
  app.post(
    '/api/exams/:slug/day/:day/grade',
    createRateLimitMiddleware(quizWriteRateLimiter, 'exam-day-grade'),
    async (req: Request, res: Response) => {
      const authResult = await verifyOptionalBearerToken(req);
      if (authResult.invalid) {
        return res.status(401).json({ error: 'Invalid authentication token.' });
      }
      const parsedSlug = CompetitionExamSlugSchema.safeParse(req.params.slug);
      const parsedDay = DayParamSchema.safeParse(req.params.day);
      if (!parsedSlug.success || !parsedDay.success) {
        return res.status(400).json({ error: 'Invalid exam day identifier.' });
      }
      const exam = getExamCatalogEntry(parsedSlug.data);
      if (!exam) {
        return res.status(404).json({ error: 'Competition exam not found.' });
      }
      const parsedBody = CompetitionMockGradePayloadSchema.safeParse(req.body);
      if (!parsedBody.success) {
        return res.status(400).json({ error: 'Invalid day submission payload.' });
      }

      const { questionIds, answers, telemetry: rawTelemetry } = parsedBody.data;
      const questionMap = new Map(MULTI_EXAM_POOL_QUESTIONS.map((q) => [q.id, q]));
      const allowedSubjects = new Set<string>(exam.subjects);
      const seen = new Set<string>();
      const matched: QuestionRecord[] = [];
      for (const id of questionIds) {
        if (seen.has(id)) continue;
        seen.add(id);
        const found = questionMap.get(id);
        if (found && allowedSubjects.has(found.subject)) {
          matched.push(found);
        }
      }
      if (matched.length === 0) {
        return res.status(404).json({ error: 'No verified questions matched this exam day.' });
      }

      const day = parsedDay.data;
      const sanitizedAnswers = sanitizeAnswersForQuestions(matched, answers);
      const nowIso = new Date().toISOString();
      const baseGraded = {
        ...gradeCompetitionMockSession(exam, matched, sanitizedAnswers, nowIso),
        day,
        sessionLabel: `${exam.shortName} · Day ${String(day).padStart(2, '0')}`,
      };
      const verifiedTelemetry = rawTelemetry
        ? computeAuthoritativePaperTelemetry(
            matched,
            rawTelemetry as Partial<PaperTelemetryReport>,
            sanitizedAnswers,
            nowIso
          )
        : undefined;
      const graded = verifiedTelemetry
        ? attachTelemetryToGradedResult(baseGraded, verifiedTelemetry)
        : baseGraded;

      return res.json({
        verifiedByServer: true,
        authenticatedUid: authResult.uid,
        exam,
        day,
        result: graded,
      });
    }
  );

  // 1c. Competition Exam Mock Session (stripped of correctOption & explanation)
  app.get('/api/exams/:slug/mock', (req: Request, res: Response) => {
    const parsedSlug = CompetitionExamSlugSchema.safeParse(req.params.slug);
    if (!parsedSlug.success) {
      return res.status(400).json({ error: 'Invalid competition exam identifier.' });
    }
    const parsedQuery = CompetitionMockQuerySchema.safeParse(req.query);
    if (!parsedQuery.success) {
      return res.status(400).json({ error: 'Invalid mock session parameters.' });
    }
    const exam = getExamCatalogEntry(parsedSlug.data);
    if (!exam) {
      return res.status(404).json({ error: 'Competition exam not found.' });
    }
    const seed = parsedQuery.data.seed ?? Math.floor(100000 + Math.random() * 899999);
    const questions = buildCompetitionMockQuestions(
      exam,
      MULTI_EXAM_POOL_QUESTIONS,
      seed,
      parsedQuery.data.count
    );
    return res.json({
      exam,
      seed,
      questions: questions.map(stripQuestionForClient),
    });
  });

  // 1d. Authoritative Competition Mock Grading (exam-specific marking scheme + telemetry)
  app.post(
    '/api/exams/:slug/grade',
    createRateLimitMiddleware(quizWriteRateLimiter, 'competition-mock-grade'),
    async (req: Request, res: Response) => {
      const authResult = await verifyOptionalBearerToken(req);
      if (authResult.invalid) {
        return res.status(401).json({ error: 'Invalid authentication token.' });
      }
      const parsedSlug = CompetitionExamSlugSchema.safeParse(req.params.slug);
      if (!parsedSlug.success) {
        return res.status(400).json({ error: 'Invalid competition exam identifier.' });
      }
      const exam = getExamCatalogEntry(parsedSlug.data);
      if (!exam) {
        return res.status(404).json({ error: 'Competition exam not found.' });
      }
      const parsedBody = CompetitionMockGradePayloadSchema.safeParse(req.body);
      if (!parsedBody.success) {
        return res.status(400).json({ error: 'Invalid mock submission payload.' });
      }

      const { questionIds, answers, telemetry: rawTelemetry } = parsedBody.data;
      const questionMap = new Map(MULTI_EXAM_POOL_QUESTIONS.map((q) => [q.id, q]));
      const allowedSubjects = new Set<string>(exam.subjects);
      const seen = new Set<string>();
      const matched: QuestionRecord[] = [];
      for (const id of questionIds) {
        if (seen.has(id)) continue;
        seen.add(id);
        const found = questionMap.get(id);
        if (found && allowedSubjects.has(found.subject)) {
          matched.push(found);
        }
      }
      if (matched.length === 0) {
        return res.status(404).json({ error: 'No verified questions matched this exam mock.' });
      }

      const sanitizedAnswers = sanitizeAnswersForQuestions(matched, answers);
      const nowIso = new Date().toISOString();
      const baseGraded = gradeCompetitionMockSession(exam, matched, sanitizedAnswers, nowIso);
      const verifiedTelemetry = rawTelemetry
        ? computeAuthoritativePaperTelemetry(
            matched,
            rawTelemetry as Partial<PaperTelemetryReport>,
            sanitizedAnswers,
            nowIso
          )
        : undefined;
      const graded = verifiedTelemetry
        ? attachTelemetryToGradedResult(baseGraded, verifiedTelemetry)
        : baseGraded;

      return res.json({
        verifiedByServer: true,
        authenticatedUid: authResult.uid,
        exam,
        result: graded,
      });
    }
  );

  // 2. All 50 Daily Curriculum Sessions (accepts optional ?subject=<slug>)
  app.get('/api/sessions', (req: Request, res: Response) => {
    try {
      const rawSubj = typeof req.query.subject === 'string' ? req.query.subject : 'general-science';
      const parsedSubj = SubjectSlugParamSchema.safeParse(rawSubj);
      const subject = parsedSubj.success ? parsedSubj.data : 'general-science';
      res.json({ subject, sessions: getSubjectBlueprints(subject) });
    } catch {
      res.status(500).json({ error: 'Unable to load 50-day curriculum sessions.' });
    }
  });

  // 2b. Subject-Specific 50-Day Blueprints (Continuous Day 1..50 for each of the 6 subjects)
  app.get('/api/subjects/:slug/sessions', (req: Request, res: Response) => {
    const parsedSlug = SubjectSlugParamSchema.safeParse(req.params.slug);
    if (!parsedSlug.success) {
      return res.status(400).json({ error: 'Invalid UPSC CAPF Paper-I subject identifier.' });
    }
    const subject = parsedSlug.data;
    return res.json({
      subject,
      sessions: getSubjectBlueprints(subject),
    });
  });

  // 2c. Specific Subject-Day Session (stripped of correctOption & explanation)
  app.get('/api/subjects/:slug/sessions/:day', (req: Request, res: Response) => {
    const parsedSlug = SubjectSlugParamSchema.safeParse(req.params.slug);
    if (!parsedSlug.success) {
      return res.status(400).json({ error: 'Invalid UPSC CAPF Paper-I subject identifier.' });
    }
    const parsedDay = DayParamSchema.safeParse(req.params.day);
    if (!parsedDay.success) {
      return res.status(400).json({ error: 'Day must be an integer between 1 and 50.' });
    }

    const subject = parsedSlug.data;
    const dayNum = parsedDay.data;
    const blueprints = getSubjectBlueprints(subject);
    const blueprint = blueprints[dayNum - 1];
    const questions = getQuestionsForSubjectDay(subject, dayNum);

    return res.json({
      blueprint,
      pendingAudit: questions.length === 0,
      questions: questions.map(stripQuestionForClient),
    });
  });

  // 3. Specific Daily Session (backward-compatible default General Science or ?subject=<slug>)
  app.get('/api/sessions/:day', (req: Request, res: Response) => {
    const parsedDay = DayParamSchema.safeParse(req.params.day);
    if (!parsedDay.success) {
      return res.status(400).json({ error: 'Day must be an integer between 1 and 50.' });
    }
    const rawSubj = typeof req.query.subject === 'string' ? req.query.subject : 'general-science';
    const parsedSubj = SubjectSlugParamSchema.safeParse(rawSubj);
    const subject = parsedSubj.success ? parsedSubj.data : 'general-science';

    const dayNum = parsedDay.data;
    const blueprints = getSubjectBlueprints(subject);
    const blueprint = blueprints[dayNum - 1];
    const questions = getQuestionsForSubjectDay(subject, dayNum);

    if (questions.length === 0) {
      return res.json({
        blueprint,
        pendingAudit: true,
        questions: [],
      });
    }

    return res.json({
      blueprint,
      pendingAudit: false,
      questions: questions.map(stripQuestionForClient),
    });
  });

  // 3b. Subject-Focused Practice Session (up to 20 verified questions for a single Paper-I subject)
  app.get('/api/practice/subject/:slug', (req: Request, res: Response) => {
    const parsedSlug = SubjectSlugParamSchema.safeParse(req.params.slug);
    if (!parsedSlug.success) {
      return res.status(400).json({ error: 'Invalid UPSC CAPF Paper-I subject identifier.' });
    }

    const slug = parsedSlug.data;
    const subjectMeta = getSubjectMeta(slug);
    const questions = getQuestionsForSubject(slug, 20);
    const totalInBank = ALL_VERIFIED_QUESTIONS.filter((q) => q.subject === slug).length;

    return res.json({
      subject: subjectMeta,
      totalInBank,
      questions: questions.map(stripQuestionForClient),
    });
  });

  // 3c. Server-Side Grading for Subject-Focused Practice Session
  app.post(
    '/api/practice/subject/grade',
    createRateLimitMiddleware(quizWriteRateLimiter, 'subject-practice-grade'),
    async (req: Request, res: Response) => {
      const authResult = await verifyOptionalBearerToken(req);
      if (authResult.invalid) {
        return res.status(401).json({ error: 'Invalid authentication token.' });
      }

      const parsed = SubjectPracticeGradePayloadSchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({ error: 'Invalid subject practice submission payload.' });
      }

      const { subject, questionIds, answers, telemetry: rawTelemetry } = parsed.data;
      const questionMap = new Map(ALL_VERIFIED_QUESTIONS.map((q) => [q.id, q]));
      const seen = new Set<string>();
      const matched: QuestionRecord[] = [];
      for (const id of questionIds) {
        if (seen.has(id)) continue;
        seen.add(id);
        const found = questionMap.get(id);
        if (found && found.subject === subject) {
          matched.push(found);
        }
      }

      if (matched.length === 0) {
        return res.status(404).json({ error: 'No verified questions matched this subject session.' });
      }

      const subjectMeta = getSubjectMeta(subject);
      const sanitizedAnswers = sanitizeAnswersForQuestions(matched, answers);
      const nowIso = new Date().toISOString();
      const baseGraded = gradeSession(matched, sanitizedAnswers, nowIso, {
        dayOverride: 0,
        practiceSubject: subject,
        sessionLabel: `${subjectMeta.name} Practice`,
      });
      const verifiedTelemetry = rawTelemetry
        ? computeAuthoritativePaperTelemetry(
            matched,
            rawTelemetry as Partial<PaperTelemetryReport>,
            sanitizedAnswers,
            nowIso
          )
        : undefined;
      const graded = verifiedTelemetry
        ? attachTelemetryToGradedResult(baseGraded, verifiedTelemetry)
        : baseGraded;

      return res.json({
        verifiedByServer: true,
        authenticatedUid: authResult.uid,
        result: graded,
      });
    }
  );

  // 4. Server-Side Quiz Grading (Official UPSC CAPF Paper-I Marking Scheme for any Subject + Day 1..50)
  app.post(
    '/api/quiz/grade',
    createRateLimitMiddleware(quizWriteRateLimiter, 'quiz-grade'),
    async (req: Request, res: Response) => {
      const authResult = await verifyOptionalBearerToken(req);
      if (authResult.invalid) {
        return res.status(401).json({ error: 'Invalid authentication token.' });
      }

      const parsed = GradePayloadSchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({ error: 'Invalid quiz submission payload.' });
      }

      const { day, answers, telemetry: rawTelemetry } = parsed.data;
      const subject = parsed.data.subject ?? 'general-science';
      const questions = getQuestionsForSubjectDay(subject, day);
      if (questions.length !== 20) {
        return res.status(404).json({
          error: `Day ${day} is currently unavailable and cannot be graded.`,
        });
      }

      const meta = getSubjectMeta(subject);
      const sanitizedAnswers = sanitizeAnswersForQuestions(questions, answers);
      const nowIso = new Date().toISOString();
      const baseGraded = gradeSession(questions, sanitizedAnswers, nowIso, {
        dayOverride: day,
        practiceSubject: subject,
        sessionLabel: `${meta.shortName} · Day ${String(day).padStart(2, '0')}`,
      });
      const verifiedTelemetry = rawTelemetry
        ? computeAuthoritativePaperTelemetry(
            questions,
            rawTelemetry as Partial<PaperTelemetryReport>,
            sanitizedAnswers,
            nowIso
          )
        : undefined;
      const graded = verifiedTelemetry
        ? attachTelemetryToGradedResult(baseGraded, verifiedTelemetry)
        : baseGraded;
      return res.json({
        verifiedByServer: true,
        authenticatedUid: authResult.uid,
        result: graded,
      });
    }
  );

  // 5. Server-Side Historical Attempt Review (supports all 6 subjects × Days 1..50 & legacy Day 0)
  app.post(
    '/api/quiz/review',
    createRateLimitMiddleware(quizWriteRateLimiter, 'quiz-review'),
    async (req: Request, res: Response) => {
      const authResult = await verifyOptionalBearerToken(req);
      if (authResult.invalid) {
        return res.status(401).json({ error: 'Invalid authentication token.' });
      }

      const parsed = ReviewPayloadSchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({ error: 'Invalid review request payload.' });
      }

      const { day, answers, practiceSubject, questionIds } = parsed.data;

      if (day === 0) {
        const questionMap = new Map(ALL_VERIFIED_QUESTIONS.map((q) => [q.id, q]));
        let questions: QuestionRecord[] = [];
        if (questionIds && questionIds.length > 0) {
          const seen = new Set<string>();
          questions = questionIds
            .filter((id) => {
              if (seen.has(id)) return false;
              seen.add(id);
              return true;
            })
            .map((id) => questionMap.get(id))
            .filter((q): q is QuestionRecord => Boolean(q));
        } else if (practiceSubject && practiceSubject !== 'cds-english') {
          questions = getQuestionsForSubject(practiceSubject, 20);
        } else {
          questions = Object.keys(answers)
            .map((id) => questionMap.get(id))
            .filter((q): q is QuestionRecord => Boolean(q));
        }

        if (questions.length === 0) {
          return res.status(404).json({ error: 'No verified questions found for this review.' });
        }

        const subjectMeta = practiceSubject ? getSubjectMeta(practiceSubject) : null;
        const sanitizedAnswers = sanitizeAnswersForQuestions(questions, answers);
        const graded = gradeSession(questions, sanitizedAnswers, new Date().toISOString(), {
          dayOverride: 0,
          practiceSubject,
          sessionLabel: subjectMeta ? `${subjectMeta.name} Practice` : 'Subject Practice',
        });
        return res.json({ result: graded });
      }

      const subject = practiceSubject ?? 'general-science';
      if (subject === 'cds-english') {
        const questions = getCdsEnglishQuestionsForDay(day);
        if (questions.length !== 20) {
          return res.status(404).json({ error: `CDS English Day ${day} questions are not available.` });
        }
        const sanitizedAnswers = sanitizeAnswersForQuestions(questions, answers);
        const graded = gradeSession(questions, sanitizedAnswers, new Date().toISOString(), {
          dayOverride: day,
          examId: 'cds',
          practiceSubject: 'cds-english',
          sessionLabel: `CDS English · Day ${String(day).padStart(2, '0')}`,
        });
        return res.json({ result: graded });
      }

      const questions = getQuestionsForSubjectDay(subject, day);
      if (questions.length !== 20) {
        return res.status(404).json({ error: `Day ${day} questions are not available.` });
      }

      const meta = getSubjectMeta(subject);
      const sanitizedAnswers = sanitizeAnswersForQuestions(questions, answers);
      const graded = gradeSession(questions, sanitizedAnswers, new Date().toISOString(), {
        dayOverride: day,
        practiceSubject: subject,
        sessionLabel: `${meta.shortName} · Day ${String(day).padStart(2, '0')}`,
      });
      return res.json({ result: graded });
    }
  );

  // 5b. UPSC CDS English — All 50 Daily Curriculum Sessions
  app.get('/api/cds/english/sessions', (_req: Request, res: Response) => {
    return res.json({
      examId: 'cds',
      subject: 'cds-english',
      totalQuestions: CDS_ENGLISH_QUESTIONS.length,
      sessions: CDS_ENGLISH_BLUEPRINTS,
    });
  });

  // 5c. UPSC CDS English — Specific Day Session (stripped of correctOption & explanation)
  app.get('/api/cds/english/sessions/:day', (req: Request, res: Response) => {
    const parsedDay = DayParamSchema.safeParse(req.params.day);
    if (!parsedDay.success) {
      return res.status(400).json({ error: 'Day must be an integer between 1 and 50.' });
    }

    const dayNum = parsedDay.data;
    const blueprint = getCdsEnglishBlueprintForDay(dayNum);
    const questions = getCdsEnglishQuestionsForDay(dayNum);
    if (!blueprint) {
      return res.status(404).json({ error: `CDS English Day ${dayNum} not found.` });
    }

    return res.json({
      blueprint,
      pendingAudit: questions.length === 0,
      questions: questions.map(stripQuestionForClient),
    });
  });

  // 5d. UPSC CDS English — Server-Side Grading (+0.833 / -0.277 / 0 + Projected 100-Mark Score)
  app.post(
    '/api/cds/english/grade',
    createRateLimitMiddleware(quizWriteRateLimiter, 'cds-english-grade'),
    async (req: Request, res: Response) => {
      const authResult = await verifyOptionalBearerToken(req);
      if (authResult.invalid) {
        return res.status(401).json({ error: 'Invalid authentication token.' });
      }

      const parsed = CdsGradePayloadSchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({ error: 'Invalid CDS English submission payload.' });
      }

      const { day, answers, telemetry: rawTelemetry } = parsed.data;
      const questions = getCdsEnglishQuestionsForDay(day);
      if (questions.length !== 20) {
        return res.status(404).json({
          error: `CDS English Day ${day} is currently unavailable and cannot be graded.`,
        });
      }

      const sanitizedAnswers = sanitizeAnswersForQuestions(questions, answers);
      const nowIso = new Date().toISOString();
      const baseGraded = gradeSession(questions, sanitizedAnswers, nowIso, {
        dayOverride: day,
        examId: 'cds',
        practiceSubject: 'cds-english',
        sessionLabel: `CDS English · Day ${String(day).padStart(2, '0')}`,
      });
      const verifiedTelemetry = rawTelemetry
        ? computeAuthoritativePaperTelemetry(
            questions,
            rawTelemetry as Partial<PaperTelemetryReport>,
            sanitizedAnswers,
            nowIso
          )
        : undefined;
      const graded = verifiedTelemetry
        ? attachTelemetryToGradedResult(baseGraded, verifiedTelemetry)
        : baseGraded;

      return res.json({
        verifiedByServer: true,
        authenticatedUid: authResult.uid,
        result: graded,
      });
    }
  );

  // 5e. UPSC CDS English — Historical Attempt Review
  app.post(
    '/api/cds/english/review',
    createRateLimitMiddleware(quizWriteRateLimiter, 'cds-english-review'),
    async (req: Request, res: Response) => {
      const authResult = await verifyOptionalBearerToken(req);
      if (authResult.invalid) {
        return res.status(401).json({ error: 'Invalid authentication token.' });
      }

      const parsed = CdsReviewPayloadSchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({ error: 'Invalid CDS English review request payload.' });
      }

      const { day, answers } = parsed.data;
      const questions = getCdsEnglishQuestionsForDay(day);
      if (questions.length !== 20) {
        return res.status(404).json({ error: `CDS English Day ${day} questions are not available.` });
      }

      const sanitizedAnswers = sanitizeAnswersForQuestions(questions, answers);
      const graded = gradeSession(questions, sanitizedAnswers, new Date().toISOString(), {
        dayOverride: day,
        examId: 'cds',
        practiceSubject: 'cds-english',
        sessionLabel: `CDS English · Day ${String(day).padStart(2, '0')}`,
      });
      return res.json({ result: graded });
    }
  );

  // 6. Transparent Source & Audit Pipeline Registry (strict allowlists, no answer-key leakage)
  app.get('/api/audit/log', (req: Request, res: Response) => {
    const parsedQuery = AuditLogQuerySchema.safeParse({
      subject: typeof req.query.subject === 'string' ? req.query.subject : '',
      source: typeof req.query.source === 'string' ? req.query.source : '',
      day: typeof req.query.day === 'string' ? req.query.day : '',
      q: typeof req.query.q === 'string' ? req.query.q : '',
    });

    if (!parsedQuery.success) {
      return res.status(400).json({ error: 'Invalid audit filter parameters.' });
    }

    const { subject, source, day, q: searchRaw } = parsedQuery.data;
    const searchParam = searchRaw.toLowerCase();
    const dayNum = day ? Number(day) : null;

    let filtered = ALL_VERIFIED_QUESTIONS;

    if (subject) {
      filtered = filtered.filter((item) => item.subject === subject);
    }

    if (source) {
      filtered = filtered.filter((item) => item.sourceClassification === source);
    }

    if (dayNum !== null) {
      filtered = filtered.filter((item) => item.day === dayNum);
    }

    if (searchParam) {
      filtered = filtered.filter(
        (item) =>
          item.id.toLowerCase().includes(searchParam) ||
          item.subtopic.toLowerCase().includes(searchParam) ||
          item.topic.toLowerCase().includes(searchParam) ||
          item.sourceReference.toLowerCase().includes(searchParam) ||
          item.audit.referenceText.toLowerCase().includes(searchParam) ||
          item.stem.toLowerCase().includes(searchParam)
      );
    }

    const records = filtered.map((item) => ({
      id: item.id,
      day: item.day,
      order: item.order,
      subject: item.subject,
      subtopic: item.subtopic,
      topic: item.topic,
      difficulty: item.difficulty,
      difficultyTier: item.difficultyTier,
      sourceClassification: item.sourceClassification,
      sourceYear: item.sourceYear,
      pyqYear: item.pyqYear,
      sourceReference: item.sourceReference,
      verificationStatus: item.verificationStatus,
      stemPreview: item.stem.length > 130 ? `${item.stem.slice(0, 127)}...` : item.stem,
      audit: item.audit,
    }));

    return res.json({
      totalMatched: records.length,
      summary: getBankSummary(),
      records,
    });
  });

  // 7. Mistakes & Bookmarks Aggregation (withholds answers for unsubmitted bookmarked days)
  app.post('/api/mistakes/resolve', (req: Request, res: Response) => {
    const parsed = MistakesResolvePayloadSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Invalid mistakes resolution payload.' });
    }

    const { attempts, bookmarkedIds, masteredMistakeIds, masteredAt } = parsed.data;
    const items = aggregateMistakesAndBookmarks(COMBINED_PLATFORM_QUESTIONS, attempts, {
      bookmarkedIds,
      masteredMistakeIds,
      masteredAt,
    });

    return res.json({ items });
  });

  // 8. Focused Mistakes Drill Grading
  app.post(
    '/api/mistakes/drill-grade',
    createRateLimitMiddleware(quizWriteRateLimiter, 'mistakes-drill-grade'),
    async (req: Request, res: Response) => {
      const authResult = await verifyOptionalBearerToken(req);
      if (authResult.invalid) {
        return res.status(401).json({ error: 'Invalid authentication token.' });
      }

      const parsed = MistakesDrillGradePayloadSchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({ error: 'Invalid mistakes drill payload.' });
      }

      const { questionIds, answers, telemetry: rawTelemetry } = parsed.data;
      const questionMap = new Map(COMBINED_PLATFORM_QUESTIONS.map((q) => [q.id, q]));
      const seen = new Set<string>();
      const matchedQuestions: QuestionRecord[] = [];
      for (const id of questionIds) {
        if (seen.has(id)) continue;
        seen.add(id);
        const found = questionMap.get(id);
        if (found) matchedQuestions.push(found);
      }

      if (matchedQuestions.length === 0) {
        return res.status(404).json({ error: 'No matching verified questions found for drill.' });
      }

      const sanitizedAnswers = sanitizeAnswersForQuestions(matchedQuestions, answers);
      const nowIso = new Date().toISOString();
      const baseResult = gradeMistakesDrillSession(matchedQuestions, sanitizedAnswers);
      const verifiedTelemetry = rawTelemetry
        ? computeAuthoritativePaperTelemetry(
            matchedQuestions,
            rawTelemetry as Partial<PaperTelemetryReport>,
            sanitizedAnswers,
            nowIso
          )
        : undefined;
      const result = verifiedTelemetry
        ? attachTelemetryToMistakesDrillResult(baseResult, verifiedTelemetry)
        : baseResult;
      return res.json({
        verifiedByServer: true,
        authenticatedUid: authResult.uid,
        result,
      });
    }
  );

  // 8b. Dedicated Server-Side Behavioral Telemetry Verification & Section Timing Analysis
  app.post(
    '/api/telemetry/analyze',
    createRateLimitMiddleware(quizWriteRateLimiter, 'telemetry-analyze'),
    async (req: Request, res: Response) => {
      const authResult = await verifyOptionalBearerToken(req);
      if (authResult.invalid) {
        return res.status(401).json({ error: 'Invalid authentication token.' });
      }

      const parsed = TelemetryAnalyzePayloadSchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({ error: 'Invalid telemetry analysis payload.' });
      }

      const { practiceSubject, day, questionIds, answers, telemetry: rawTelemetry } = parsed.data;
      let questions: QuestionRecord[] = [];

      if (questionIds && questionIds.length > 0) {
        const questionMap = new Map(COMBINED_PLATFORM_QUESTIONS.map((q) => [q.id, q]));
        const seen = new Set<string>();
        for (const id of questionIds) {
          if (seen.has(id)) continue;
          seen.add(id);
          const found = questionMap.get(id);
          if (found) questions.push(found);
        }
      } else if (typeof day === 'number' && day >= 1 && day <= 50) {
        if (practiceSubject === 'cds-english') {
          questions = getCdsEnglishQuestionsForDay(day);
        } else {
          questions = getQuestionsForSubjectDay(practiceSubject ?? 'general-science', day);
        }
      } else {
        const questionMap = new Map(COMBINED_PLATFORM_QUESTIONS.map((q) => [q.id, q]));
        const seen = new Set<string>();
        for (const entry of rawTelemetry.perQuestion) {
          const id = String(entry.questionId);
          if (seen.has(id)) continue;
          seen.add(id);
          const found = questionMap.get(id);
          if (found) questions.push(found);
        }
      }

      if (questions.length === 0) {
        return res.status(404).json({ error: 'No matching verified questions found for telemetry analysis.' });
      }

      const sanitizedAnswers = sanitizeAnswersForQuestions(questions, answers);
      const telemetry = computeAuthoritativePaperTelemetry(
        questions,
        rawTelemetry as Partial<PaperTelemetryReport>,
        sanitizedAnswers,
        new Date().toISOString()
      );

      return res.json({
        verifiedByServer: true,
        authenticatedUid: authResult.uid,
        telemetry,
      });
    }
  );

  // 9. NCERT Quick-Revision Weak Chapter Grouping
  app.post('/api/progress/ncert-weak-chapters', (req: Request, res: Response) => {
    const parsed = NcertWeakChaptersPayloadSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Invalid NCERT weak chapters request payload.' });
    }

    const chapters = groupWeakAreasByNcertChapter(ALL_VERIFIED_QUESTIONS, parsed.data.attempts);
    return res.json({ chapters });
  });

  // 10. Ambient ASCII Garden Daily Preset
  app.get('/api/garden/preset', (req: Request, res: Response) => {
    const rawQuery: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(req.query)) {
      if (value === undefined) continue;
      if (Array.isArray(value)) {
        rawQuery[key] = value[0];
      } else {
        rawQuery[key] = value;
      }
    }

    const parsed = GardenPresetQuerySchema.safeParse(rawQuery);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Invalid garden preset query parameters.' });
    }

    res.setHeader('Cache-Control', 'public, max-age=300');
    return res.json(buildDailyGardenPreset(parsed.data));
  });

  // Unknown API route handler
  app.use('/api', (_req: Request, res: Response) => {
    res.status(404).json({ error: 'API route not found.' });
  });

  // Centralized safe error handler for all API errors (never leaks stack traces or paths)
  app.use('/api', safeApiErrorHandler);

  if (isProd) {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  const PORT = 3000;
  app.listen(PORT, '0.0.0.0', () => {
    console.log(`UPSC CAPF (AC) Paper-I server running on http://0.0.0.0:${PORT}`);
  });
}

createServer().catch(() => {
  console.error('Failed to start server.');
  process.exit(1);
});
