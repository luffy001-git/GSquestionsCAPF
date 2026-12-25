import type { NextFunction, Request, Response } from 'express';
import { z } from 'zod';
import { ALLOWED_SUBJECTS, type SourceClassification } from '../types/quiz';

export const ALLOWED_SOURCE_CLASSIFICATIONS: readonly SourceClassification[] = [
  'Exact PYQ',
  'PYQ-based variation',
  'Frequently tested concept',
  'Supplementary practice',
] as const;

export const DayParamSchema = z
  .string()
  .regex(/^(?:[1-9]|[1-4]\d|50)$/, 'Day must be an integer between 1 and 50.')
  .transform((v) => Number(v));

const QUESTION_ID_REGEX = /^[A-Z0-9-]{3,40}$/;

function createAnswersMapSchema(maxKeys: number) {
  return z
    .unknown()
    .refine(
      (val): val is Record<string, unknown> =>
        Boolean(val) &&
        typeof val === 'object' &&
        !Array.isArray(val) &&
        Object.keys(val as Record<string, unknown>).length <= maxKeys &&
        Object.keys(val as Record<string, unknown>).every((k) => QUESTION_ID_REGEX.test(k)),
      'Invalid answers map.'
    )
    .pipe(
      z.record(
        z.string().regex(QUESTION_ID_REGEX, 'Invalid question identifier format.'),
        z.enum(['A', 'B', 'C', 'D']).nullable()
      )
    );
}

export const SubjectSlugParamSchema = z.enum([
  'mental-ability',
  'general-science',
  'polity-economy',
  'history',
  'geography',
]);

export const PracticeTrackParamSchema = z.enum([
  'mental-ability',
  'general-science',
  'polity-economy',
  'history',
  'geography',
  'cds-english',
]);

const PointerModeSchema = z.enum(['mouse', 'touch', 'pen', 'unknown']);
const ConfidenceTierSchema = z.enum(['HIGH', 'MEDIUM', 'LOW', 'SKIPPED']);
const BehavioralDiagnosisSchema = z.enum([
  'CONFIDENT_MASTERY',
  'SOLVED_WITH_EFFORT',
  'OVERTHINKING_SABOTAGE',
  'DANGEROUS_MISCONCEPTION',
  'FRAGILE_LUCKY_GUESS',
  'BLIND_RUSH_GUESS',
  'TIME_TRAP_SINK',
  'SMART_STRATEGIC_SKIP',
  'UNCERTAIN_WRONG',
]);

const QuestionTelemetryPayloadSchema = z
  .object({
    questionId: z.union([z.string().regex(QUESTION_ID_REGEX), z.number().int().min(0).max(999999)]),
    pointerMode: PointerModeSchema.optional().default('unknown'),
    timing: z
      .object({
        totalActiveSec: z.number().finite().min(0).max(7200),
        firstVisitSec: z.number().finite().min(0).max(7200),
        revisitSec: z.number().finite().min(0).max(7200),
        visitCount: z.number().int().min(0).max(200),
        awaySec: z.number().finite().min(0).max(7200),
        idleSec: z.number().finite().min(0).max(7200),
        timeToFirstInteractionSec: z.number().finite().min(0).max(7200).nullable(),
        timeToFirstSelectionSec: z.number().finite().min(0).max(7200).nullable(),
        commitLatencySec: z.number().finite().min(0).max(7200),
        paceRatio: z.number().finite().min(0).max(500),
      })
      .strict(),
    behavior: z
      .object({
        optionSwitchCount: z.number().int().min(0).max(100),
        hadPingPongLoop: z.boolean(),
        clearCount: z.number().int().min(0).max(100),
        reviewToggleCount: z.number().int().min(0).max(100),
        hoverOscillations: z.number().int().min(0).max(200),
        postSelectionHoverCount: z.number().int().min(0).max(200),
        stemRevisitCount: z.number().int().min(0).max(200),
        wasSubReadingTimeRush: z.boolean(),
        firstSelectedOption: z.enum(['A', 'B', 'C', 'D']).nullable(),
        finalSelectedOption: z.enum(['A', 'B', 'C', 'D']).nullable(),
      })
      .strict(),
    confidence: z
      .object({
        score: z.number().finite().min(0).max(100),
        tier: ConfidenceTierSchema,
        breakdown: z
          .object({
            stability: z.number().finite().min(0).max(100),
            pace: z.number().finite().min(0).max(100),
            exploration: z.number().finite().min(0).max(100),
            commitment: z.number().finite().min(0).max(100),
          })
          .strict(),
      })
      .strict(),
    diagnosis: BehavioralDiagnosisSchema.optional(),
  })
  .strict();

function createTelemetryReportSchema(maxQuestions: number) {
  return z
    .object({
      perQuestion: z.array(QuestionTelemetryPayloadSchema).max(maxQuestions),
      summary: z
        .object({
          avgConfidence: z.number().finite().min(0).max(100),
          rightToWrongSwitches: z.number().int().min(0).max(maxQuestions),
          dangerousMisconceptions: z.number().int().min(0).max(maxQuestions),
          luckyGuesses: z.number().int().min(0).max(maxQuestions),
          timeTrapSinks: z.number().int().min(0).max(maxQuestions),
          smartSkips: z.number().int().min(0).max(maxQuestions),
        })
        .strict(),
    })
    .passthrough();
}

export const TelemetryReportPayloadSchema = createTelemetryReportSchema(25);
export const DrillTelemetryReportPayloadSchema = createTelemetryReportSchema(200);

export const GradePayloadSchema = z
  .object({
    day: z.number().int().min(1).max(50),
    subject: SubjectSlugParamSchema.optional(),
    answers: createAnswersMapSchema(25),
    telemetry: TelemetryReportPayloadSchema.optional(),
  })
  .strict();

export const CdsGradePayloadSchema = z
  .object({
    day: z.number().int().min(1).max(50),
    answers: createAnswersMapSchema(25),
    telemetry: TelemetryReportPayloadSchema.optional(),
  })
  .strict();

export const CdsReviewPayloadSchema = z
  .object({
    day: z.number().int().min(1).max(50),
    answers: createAnswersMapSchema(25),
  })
  .strict();

export const SubjectPracticeGradePayloadSchema = z
  .object({
    subject: SubjectSlugParamSchema,
    questionIds: z.array(z.string().regex(QUESTION_ID_REGEX)).min(1).max(25),
    answers: createAnswersMapSchema(25),
    telemetry: TelemetryReportPayloadSchema.optional(),
  })
  .strict();

export const TelemetryAnalyzePayloadSchema = z
  .object({
    practiceSubject: PracticeTrackParamSchema.optional(),
    day: z.number().int().min(0).max(50).optional(),
    questionIds: z.array(z.string().regex(QUESTION_ID_REGEX)).max(200).optional(),
    answers: createAnswersMapSchema(200),
    telemetry: DrillTelemetryReportPayloadSchema,
  })
  .strict();

export const ReviewPayloadSchema = z
  .object({
    day: z.number().int().min(0).max(50),
    answers: createAnswersMapSchema(25),
    practiceSubject: PracticeTrackParamSchema.optional(),
    questionIds: z.array(z.string().regex(QUESTION_ID_REGEX)).max(25).optional(),
  })
  .strict();

export const CompetitionExamSlugSchema = z.enum([
  'capf-ac',
  'cds-english',
  'afcat',
  'nda-gat',
  'upsc-cse',
  'ssc-cgl',
  'ssc-chsl',
  'rrb-ntpc',
  'state-psc',
]);

export const CompetitionMockQuerySchema = z
  .object({
    seed: z
      .string()
      .trim()
      .regex(/^[1-9]\d{0,8}$/, 'Seed must be a positive integer.')
      .transform(Number)
      .optional(),
    count: z
      .string()
      .trim()
      .regex(/^(?:[5-9]|1\d|2[0-5])$/, 'Count must be between 5 and 25.')
      .transform(Number)
      .optional(),
  })
  .strict();

export const CompetitionMockGradePayloadSchema = z
  .object({
    questionIds: z.array(z.string().regex(QUESTION_ID_REGEX)).min(1).max(25),
    answers: createAnswersMapSchema(25),
    telemetry: TelemetryReportPayloadSchema.optional(),
  })
  .strict();

export const ExamDayIntensityQuerySchema = z
  .object({
    intensity: z.enum(['tough', 'standard']).optional().default('tough'),
  })
  .strict();

export const MistakesResolvePayloadSchema = z
  .object({
    attempts: z
      .array(
        z
          .object({
            day: z.number().int().min(0).max(50),
            practiceSubject: PracticeTrackParamSchema.optional(),
            answers: createAnswersMapSchema(25),
            submittedAt: z.string().min(4).max(40),
          })
          .strict()
      )
      .max(300),
    bookmarkedIds: z.array(z.string().regex(QUESTION_ID_REGEX)).max(1000),
    masteredMistakeIds: z.array(z.string().regex(QUESTION_ID_REGEX)).max(1000),
    masteredAt: z
      .unknown()
      .optional()
      .default({})
      .refine(
        (val): val is Record<string, unknown> =>
          Boolean(val) &&
          typeof val === 'object' &&
          !Array.isArray(val) &&
          Object.keys(val as Record<string, unknown>).length <= 1000 &&
          Object.keys(val as Record<string, unknown>).every((k) => QUESTION_ID_REGEX.test(k)),
        'Invalid masteredAt map.'
      )
      .pipe(z.record(z.string().regex(QUESTION_ID_REGEX), z.string().max(40))),
  })
  .strict();

export const MistakesDrillGradePayloadSchema = z
  .object({
    questionIds: z.array(z.string().regex(QUESTION_ID_REGEX)).min(1).max(200),
    answers: createAnswersMapSchema(200),
    telemetry: DrillTelemetryReportPayloadSchema.optional(),
  })
  .strict();

export const NcertWeakChaptersPayloadSchema = z
  .object({
    attempts: z
      .array(
        z
          .object({
            day: z.number().int().min(0).max(50),
            practiceSubject: PracticeTrackParamSchema.optional(),
            answers: createAnswersMapSchema(25),
            submittedAt: z.string().min(4).max(40),
          })
          .strict()
      )
      .max(300),
  })
  .strict();

export const AuditLogQuerySchema = z
  .object({
    subject: z
      .string()
      .trim()
      .max(60)
      .refine(
        (v) => v === '' || (ALLOWED_SUBJECTS as readonly string[]).includes(v),
        'Invalid subject filter.'
      )
      .optional()
      .default(''),
    source: z
      .string()
      .trim()
      .max(60)
      .refine(
        (v) => v === '' || (ALLOWED_SOURCE_CLASSIFICATIONS as readonly string[]).includes(v),
        'Invalid source classification filter.'
      )
      .optional()
      .default(''),
    day: z
      .string()
      .trim()
      .refine((v) => v === '' || /^(?:[1-9]|[1-4]\d|50)$/.test(v), 'Invalid day filter.')
      .optional()
      .default(''),
    q: z.string().trim().max(80, 'Search query too long.').optional().default(''),
  })
  .strict();

export const GardenPresetQuerySchema = z
  .object({
    species: z.enum(['sakura', 'bonsai', 'willow', 'oak', 'pine']).optional(),
    seed: z
      .string()
      .trim()
      .regex(/^[1-9]\d{5}$/, 'Seed must be a 6-digit integer between 100000 and 999999.')
      .transform(Number)
      .optional(),
    theme: z.enum(['matcha', 'sakura', 'autumn', 'winter', 'terminal']).optional(),
  })
  .strict();

export function parseAllowedOrigins(options: {
  allowedOriginsEnv?: string;
  appUrlEnv?: string;
  isProd: boolean;
}): Set<string> {
  const origins = new Set<string>();

  const addOrigin = (raw: string | undefined) => {
    if (!raw) return;
    const trimmed = raw.trim();
    if (!trimmed) return;
    try {
      const parsed = new URL(trimmed);
      if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
        origins.add(parsed.origin);
      }
    } catch {
      // Ignore malformed origin strings
    }
  };

  if (options.allowedOriginsEnv) {
    for (const entry of options.allowedOriginsEnv.split(',')) {
      addOrigin(entry);
    }
  }
  addOrigin(options.appUrlEnv);

  if (!options.isProd) {
    origins.add('http://localhost:3000');
    origins.add('http://127.0.0.1:3000');
  }

  return origins;
}

export function isOriginAllowed(
  originHeader: string | undefined,
  reqHost: string | undefined,
  allowedOrigins: Set<string>
): boolean {
  if (!originHeader) {
    // Non-CORS same-origin GETs or server/CLI requests have no Origin header
    return true;
  }

  let parsedOrigin: URL;
  try {
    parsedOrigin = new URL(originHeader);
  } catch {
    return false;
  }

  if (parsedOrigin.protocol !== 'http:' && parsedOrigin.protocol !== 'https:') {
    return false;
  }

  if (allowedOrigins.has(parsedOrigin.origin)) {
    return true;
  }

  // Allow exact same-host origin (handles Cloud Run / AI Studio dynamic hostnames safely)
  if (reqHost && parsedOrigin.host.toLowerCase() === reqHost.toLowerCase()) {
    return true;
  }

  return false;
}

export function createCorsMiddleware(allowedOrigins: Set<string>) {
  return (req: Request, res: Response, next: NextFunction) => {
    const origin = req.headers.origin;
    const trustProxyEnabled = Boolean(req.app && typeof req.app.get === 'function' && req.app.get('trust proxy'));
    const forwardedHost =
      trustProxyEnabled && typeof req.headers['x-forwarded-host'] === 'string'
        ? req.headers['x-forwarded-host'].split(',')[0].trim()
        : undefined;
    const host = forwardedHost || req.headers.host;

    res.setHeader('Vary', 'Origin');

    if (origin) {
      if (!isOriginAllowed(origin, host, allowedOrigins)) {
        res.status(403).json({ error: 'Cross-origin request denied.' });
        return;
      }

      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
      res.setHeader('Access-Control-Allow-Headers', 'Authorization, Content-Type');
      res.setHeader('Access-Control-Max-Age', '600');
    }

    if (req.method === 'OPTIONS') {
      res.status(204).end();
      return;
    }

    next();
  };
}

export function createSecurityHeadersMiddleware(isProd = false) {
  const firebaseAuthScriptHosts =
    'https://apis.google.com https://accounts.google.com https://www.gstatic.com https://*.firebaseapp.com https://*.web.app';
  const scriptSrc = isProd
    ? `script-src 'self' ${firebaseAuthScriptHosts}`
    : `script-src 'self' 'unsafe-inline' 'unsafe-eval' ${firebaseAuthScriptHosts}`;
  const firebaseConnectHosts =
    'https://identitytoolkit.googleapis.com https://securetoken.googleapis.com https://firestore.googleapis.com https://*.googleapis.com https://apis.google.com https://accounts.google.com https://www.gstatic.com https://*.firebaseapp.com https://*.web.app https://*.firebaseio.com wss://*.firebaseio.com';
  const connectSrc = isProd
    ? `connect-src 'self' ${firebaseConnectHosts}`
    : `connect-src 'self' ws://localhost:* ws://127.0.0.1:* ${firebaseConnectHosts}`;

  const cspDirectives = [
    "default-src 'self'",
    "base-uri 'self'",
    "object-src 'none'",
    "form-action 'self' https://accounts.google.com",
    scriptSrc,
    "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com https://accounts.google.com",
    "font-src 'self' https://fonts.gstatic.com data:",
    "img-src 'self' data: https://*.googleusercontent.com https://www.gstatic.com https://*.google.com",
    connectSrc,
    "frame-src 'self' https://*.firebaseapp.com https://*.web.app https://accounts.google.com https://apis.google.com https://*.google.com",
  ].join('; ');

  return (req: Request, res: Response, next: NextFunction) => {
    res.setHeader('Content-Security-Policy', cspDirectives);
    res.setHeader('Cross-Origin-Opener-Policy', 'same-origin-allow-popups');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
    res.setHeader('X-DNS-Prefetch-Control', 'off');

    if (
      req.path.startsWith('/api/quiz') ||
      req.path.startsWith('/api/cds') ||
      req.path.startsWith('/api/exams') ||
      req.path.startsWith('/api/practice') ||
      req.path.startsWith('/api/mistakes') ||
      req.path.startsWith('/api/progress') ||
      req.path.startsWith('/api/telemetry')
    ) {
      res.setHeader('Cache-Control', 'no-store');
    }

    next();
  };
}

const BLOCKED_BOT_UA_PATTERN =
  /\b(sqlmap|nikto|nmap|masscan|zgrab|gobuster|dirbuster|wfuzz|acunetix|nessus|nuclei|wpscan)\b/i;

export function createBasicBotProtectionMiddleware() {
  return (req: Request, res: Response, next: NextFunction) => {
    const ua = req.headers['user-agent'];
    if (typeof ua === 'string' && BLOCKED_BOT_UA_PATTERN.test(ua)) {
      res.status(403).json({ error: 'Automated scanning traffic is not permitted.' });
      return;
    }

    // Reject cross-site state-changing browser requests unless already explicitly validated via CORS
    const secFetchSite = req.headers['sec-fetch-site'];
    if (
      (req.method === 'POST' || req.method === 'PUT' || req.method === 'PATCH' || req.method === 'DELETE') &&
      secFetchSite === 'cross-site' &&
      !req.headers.origin
    ) {
      res.status(403).json({ error: 'Cross-site request blocked.' });
      return;
    }

    next();
  };
}

export interface RateLimiterOptions {
  windowMs: number;
  maxRequests: number;
  maxEntries?: number;
  now?: () => number;
}

interface RateBucket {
  count: number;
  resetAt: number;
}

export class SlidingWindowRateLimiter {
  private readonly buckets = new Map<string, RateBucket>();
  private readonly windowMs: number;
  private readonly maxRequests: number;
  private readonly maxEntries: number;
  private readonly now: () => number;

  constructor(options: RateLimiterOptions) {
    this.windowMs = options.windowMs;
    this.maxRequests = options.maxRequests;
    this.maxEntries = options.maxEntries ?? 5000;
    this.now = options.now ?? (() => Date.now());
  }

  check(key: string): { allowed: boolean; remaining: number; resetSeconds: number } {
    const currentTime = this.now();
    const existing = this.buckets.get(key);

    if (!existing || currentTime >= existing.resetAt) {
      if (this.buckets.size >= this.maxEntries) {
        this.pruneExpired(currentTime);
        if (this.buckets.size >= this.maxEntries) {
          const oldestKey = this.buckets.keys().next().value;
          if (oldestKey !== undefined) {
            this.buckets.delete(oldestKey);
          }
        }
      }

      const resetAt = currentTime + this.windowMs;
      this.buckets.set(key, { count: 1, resetAt });
      return {
        allowed: true,
        remaining: Math.max(0, this.maxRequests - 1),
        resetSeconds: Math.ceil(this.windowMs / 1000),
      };
    }

    if (existing.count >= this.maxRequests) {
      return {
        allowed: false,
        remaining: 0,
        resetSeconds: Math.max(1, Math.ceil((existing.resetAt - currentTime) / 1000)),
      };
    }

    existing.count += 1;
    return {
      allowed: true,
      remaining: Math.max(0, this.maxRequests - existing.count),
      resetSeconds: Math.max(1, Math.ceil((existing.resetAt - currentTime) / 1000)),
    };
  }

  private pruneExpired(currentTime: number): void {
    for (const [k, v] of this.buckets.entries()) {
      if (currentTime >= v.resetAt) {
        this.buckets.delete(k);
      }
    }
  }
}

export function extractClientKey(req: Request, scope: string): string {
  // Rely strictly on Express's trusted req.ip (respects `app.set('trust proxy', N)`)
  // Never parse raw leftmost X-Forwarded-For headers, which callers can trivially spoof.
  const rawIp =
    (typeof req.ip === 'string' && req.ip.trim()) ||
    req.socket?.remoteAddress ||
    'unknown';
  const normalizedIp = rawIp.replace(/^::ffff:/, '').slice(0, 64);
  return `${scope}:${normalizedIp}`;
}

export function createRateLimitMiddleware(limiter: SlidingWindowRateLimiter, scope: string) {
  return (req: Request, res: Response, next: NextFunction) => {
    if (req.method === 'OPTIONS') {
      next();
      return;
    }

    const key = extractClientKey(req, scope);
    const result = limiter.check(key);

    res.setHeader('RateLimit-Remaining', String(result.remaining));
    res.setHeader('RateLimit-Reset', String(result.resetSeconds));

    if (!result.allowed) {
      res.setHeader('Retry-After', String(result.resetSeconds));
      res.status(429).json({
        error: 'Too many requests. Please wait briefly before trying again.',
      });
      return;
    }

    next();
  };
}

export function requireJsonContentType(req: Request, res: Response, next: NextFunction): void {
  if (req.method === 'POST' || req.method === 'PUT' || req.method === 'PATCH') {
    const contentType = req.headers['content-type'] || '';
    if (!contentType.toLowerCase().includes('application/json')) {
      res.status(415).json({ error: 'Content-Type must be application/json.' });
      return;
    }
  }
  next();
}

export function safeApiErrorHandler(
  err: unknown,
  _req: Request,
  res: Response,
  next: NextFunction
): void {
  if (res.headersSent) {
    next(err);
    return;
  }

  const candidate = err as { type?: string; status?: number; statusCode?: number } | null;

  if (candidate?.type === 'entity.too.large' || candidate?.status === 413) {
    res.status(413).json({ error: 'Request payload exceeds the maximum allowed size.' });
    return;
  }

  if (
    err instanceof SyntaxError &&
    (candidate?.status === 400 || candidate?.statusCode === 400 || 'body' in err)
  ) {
    res.status(400).json({ error: 'Malformed JSON request body.' });
    return;
  }

  // Never leak stack traces, file paths, or environment values to callers
  console.error('Unhandled API error:', candidate?.type || (err instanceof Error ? err.name : 'UnknownError'));
  res.status(500).json({ error: 'An internal server error occurred.' });
}
