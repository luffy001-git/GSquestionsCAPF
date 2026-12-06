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
  getFiftyDayBlueprints,
  getQuestionsForDay,
} from './src/data/questions/index';
import { gradeSession, stripQuestionForClient } from './src/lib/scoring';
import {
  aggregateMistakesAndBookmarks,
  gradeMistakesDrillSession,
} from './src/lib/mistakesLogic';
import { groupWeakAreasByNcertChapter } from './src/lib/ncertMapping';
import {
  AuditLogQuerySchema,
  DayParamSchema,
  GradePayloadSchema,
  MistakesDrillGradePayloadSchema,
  MistakesResolvePayloadSchema,
  NcertWeakChaptersPayloadSchema,
  SlidingWindowRateLimiter,
  createBasicBotProtectionMiddleware,
  createCorsMiddleware,
  createRateLimitMiddleware,
  createSecurityHeadersMiddleware,
  parseAllowedOrigins,
  requireJsonContentType,
  safeApiErrorHandler,
} from './src/lib/serverSecurity';
import type { OptionKey, QuestionRecord } from './src/types/quiz';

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
  const readMax = Math.max(10, Number(process.env.RATE_LIMIT_MAX_REQUESTS) || 60);
  const quizWriteMax = Math.max(
    5,
    Math.min(readMax, Number(process.env.QUIZ_RATE_LIMIT_MAX_REQUESTS) || 20)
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
  app.use('/api/progress/ncert-weak-chapters', express.json({ limit: '128kb', strict: true }));
  app.use('/api', express.json({ limit: '16kb', strict: true }));

  // 1. Bank Summary & Marking Scheme
  app.get('/api/bank/summary', (_req: Request, res: Response) => {
    try {
      res.json(getBankSummary());
    } catch {
      res.status(500).json({ error: 'Unable to load question bank summary.' });
    }
  });

  // 2. All 50 Daily Curriculum Sessions
  app.get('/api/sessions', (_req: Request, res: Response) => {
    try {
      res.json({ sessions: getFiftyDayBlueprints() });
    } catch {
      res.status(500).json({ error: 'Unable to load 50-day curriculum sessions.' });
    }
  });

  // 3. Specific Daily Session (stripped of correctOption & explanation)
  app.get('/api/sessions/:day', (req: Request, res: Response) => {
    const parsedDay = DayParamSchema.safeParse(req.params.day);
    if (!parsedDay.success) {
      return res.status(400).json({ error: 'Day must be an integer between 1 and 50.' });
    }

    const dayNum = parsedDay.data;
    const blueprints = getFiftyDayBlueprints();
    const blueprint = blueprints[dayNum - 1];
    const questions = getQuestionsForDay(dayNum);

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

  // 4. Server-Side Quiz Grading (Official UPSC CAPF Paper-I Marking Scheme)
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

      const { day, answers } = parsed.data;
      const questions = getQuestionsForDay(day);
      if (questions.length !== 20) {
        return res.status(404).json({
          error: `Day ${day} is currently pending source verification and cannot be graded yet.`,
        });
      }

      const sanitizedAnswers = sanitizeAnswersForQuestions(questions, answers);
      const graded = gradeSession(questions, sanitizedAnswers);
      return res.json({
        verifiedByServer: true,
        authenticatedUid: authResult.uid,
        result: graded,
      });
    }
  );

  // 5. Server-Side Historical Attempt Review (rehydrates explanations & NCERT references)
  app.post(
    '/api/quiz/review',
    createRateLimitMiddleware(quizWriteRateLimiter, 'quiz-review'),
    async (req: Request, res: Response) => {
      const authResult = await verifyOptionalBearerToken(req);
      if (authResult.invalid) {
        return res.status(401).json({ error: 'Invalid authentication token.' });
      }

      const parsed = GradePayloadSchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({ error: 'Invalid review request payload.' });
      }

      const { day, answers } = parsed.data;
      const questions = getQuestionsForDay(day);
      if (questions.length !== 20) {
        return res.status(404).json({ error: `Day ${day} questions are not yet verified.` });
      }

      const sanitizedAnswers = sanitizeAnswersForQuestions(questions, answers);
      const graded = gradeSession(questions, sanitizedAnswers);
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
      topic: item.topic,
      difficulty: item.difficulty,
      sourceClassification: item.sourceClassification,
      sourceYear: item.sourceYear,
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
    const items = aggregateMistakesAndBookmarks(ALL_VERIFIED_QUESTIONS, attempts, {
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

      const { questionIds, answers } = parsed.data;
      const questionMap = new Map(ALL_VERIFIED_QUESTIONS.map((q) => [q.id, q]));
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
      const result = gradeMistakesDrillSession(matchedQuestions, sanitizedAnswers);
      return res.json({
        verifiedByServer: true,
        authenticatedUid: authResult.uid,
        result,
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
    console.log(`CAPF General Science server running on http://0.0.0.0:${PORT}`);
  });
}

createServer().catch(() => {
  console.error('Failed to start server.');
  process.exit(1);
});
