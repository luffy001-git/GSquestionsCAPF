import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { z } from 'zod';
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
import { ALLOWED_SUBJECTS, type OptionKey, type ScienceSubject } from './src/types/quiz';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Initialize Firebase Admin strictly for verifyIdToken(token) — requires no IAM roles
if (
  firebaseConfig?.projectId &&
  firebaseConfig.projectId !== 'remixed-project-id' &&
  !getApps().length
) {
  initializeApp({ projectId: firebaseConfig.projectId });
}

const adminAuth = getApps().length ? getAuth(getApp()) : null;

const GradePayloadSchema = z.object({
  day: z.number().int().min(1).max(50),
  answers: z
    .record(z.string().max(40), z.enum(['A', 'B', 'C', 'D']).nullable())
    .refine((obj) => Object.keys(obj).length <= 25, 'Too many answer entries'),
});

async function verifyOptionalBearerToken(req: Request): Promise<{ uid: string | null; invalid: boolean }> {
  const header = req.headers.authorization;
  if (!header) return { uid: null, invalid: false };
  if (!header.startsWith('Bearer ')) return { uid: null, invalid: true };

  const token = header.slice('Bearer '.length).trim();
  if (!token || !adminAuth) return { uid: null, invalid: true };

  try {
    const decoded = await adminAuth.verifyIdToken(token);
    return { uid: decoded.uid, invalid: false };
  } catch {
    return { uid: null, invalid: true };
  }
}

async function createServer() {
  const app = express();
  const isProd = process.env.NODE_ENV === 'production';

  app.disable('x-powered-by');
  app.use(express.json({ limit: '64kb' }));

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
    const dayNum = Number(req.params.day);
    if (!Number.isInteger(dayNum) || dayNum < 1 || dayNum > 50) {
      return res.status(400).json({ error: 'Day must be an integer between 1 and 50.' });
    }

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
  app.post('/api/quiz/grade', async (req: Request, res: Response) => {
    const authResult = await verifyOptionalBearerToken(req);
    if (authResult.invalid) {
      return res.status(401).json({ error: 'Invalid authentication token.' });
    }

    const parsed = GradePayloadSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({
        error: 'Invalid quiz submission payload.',
        details: parsed.error.issues.map((i) => i.message),
      });
    }

    const { day, answers } = parsed.data;
    const questions = getQuestionsForDay(day);
    if (questions.length !== 20) {
      return res.status(404).json({
        error: `Day ${day} is currently pending source verification and cannot be graded yet.`,
      });
    }

    const validQuestionIds = new Set(questions.map((q) => q.id));
    const sanitizedAnswers: Record<string, OptionKey | null> = {};
    for (const qId of validQuestionIds) {
      sanitizedAnswers[qId] = answers[qId] ?? null;
    }

    const graded = gradeSession(questions, sanitizedAnswers);
    return res.json({
      verifiedByServer: true,
      authenticatedUid: authResult.uid,
      result: graded,
    });
  });

  // 5. Server-Side Historical Attempt Review (rehydrates explanations & NCERT references)
  app.post('/api/quiz/review', async (req: Request, res: Response) => {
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

    const graded = gradeSession(questions, answers);
    return res.json({ result: graded });
  });

  // 6. Transparent Source & Audit Pipeline Registry (no answer-key leakage)
  app.get('/api/audit/log', (req: Request, res: Response) => {
    const subjectParam = typeof req.query.subject === 'string' ? req.query.subject.trim() : '';
    const sourceParam = typeof req.query.source === 'string' ? req.query.source.trim() : '';
    const dayParam = typeof req.query.day === 'string' ? Number(req.query.day) : null;
    const searchParam = typeof req.query.q === 'string' ? req.query.q.trim().toLowerCase() : '';

    let filtered = ALL_VERIFIED_QUESTIONS;

    if (subjectParam && ALLOWED_SUBJECTS.includes(subjectParam as ScienceSubject)) {
      filtered = filtered.filter((q) => q.subject === subjectParam);
    }

    if (sourceParam) {
      filtered = filtered.filter((q) => q.sourceClassification === sourceParam);
    }

    if (dayParam && Number.isInteger(dayParam) && dayParam >= 1 && dayParam <= 50) {
      filtered = filtered.filter((q) => q.day === dayParam);
    }

    if (searchParam) {
      filtered = filtered.filter(
        (q) =>
          q.id.toLowerCase().includes(searchParam) ||
          q.topic.toLowerCase().includes(searchParam) ||
          q.sourceReference.toLowerCase().includes(searchParam) ||
          q.audit.referenceText.toLowerCase().includes(searchParam) ||
          q.stem.toLowerCase().includes(searchParam)
      );
    }

    const records = filtered.map((q) => ({
      id: q.id,
      day: q.day,
      order: q.order,
      subject: q.subject,
      topic: q.topic,
      difficulty: q.difficulty,
      sourceClassification: q.sourceClassification,
      sourceYear: q.sourceYear,
      sourceReference: q.sourceReference,
      verificationStatus: q.verificationStatus,
      stemPreview: q.stem.length > 130 ? `${q.stem.slice(0, 127)}...` : q.stem,
      audit: q.audit,
    }));

    return res.json({
      totalMatched: records.length,
      summary: getBankSummary(),
      records,
    });
  });

  // Unknown API route handler
  app.use('/api', (_req: Request, res: Response) => {
    res.status(404).json({ error: 'API route not found.' });
  });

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

createServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
