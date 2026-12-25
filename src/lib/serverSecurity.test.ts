import type { Request, Response } from 'express';
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  AuditLogQuerySchema,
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
  TelemetryReportPayloadSchema,
  createBasicBotProtectionMiddleware,
  createCorsMiddleware,
  createSecurityHeadersMiddleware,
  extractClientKey,
  isOriginAllowed,
  parseAllowedOrigins,
} from './serverSecurity';
import { classifyFirebaseAuthError } from './authErrors';

test('parseAllowedOrigins and isOriginAllowed restrict cross-origin requests strictly', () => {
  const allowed = parseAllowedOrigins({
    allowedOriginsEnv: 'https://capf.example.com, https://study.example.org/extra',
    appUrlEnv: 'https://app.run.app',
    isProd: true,
  });

  assert.equal(isOriginAllowed('https://capf.example.com', 'api.internal', allowed), true);
  assert.equal(isOriginAllowed('https://study.example.org', 'api.internal', allowed), true);
  assert.equal(isOriginAllowed('https://app.run.app', 'api.internal', allowed), true);
  // Same-host origin is allowed
  assert.equal(isOriginAllowed('https://api.internal', 'api.internal', allowed), true);

  // Untrusted origins & malformed schemes are rejected
  assert.equal(isOriginAllowed('https://evil.attacker.com', 'api.internal', allowed), false);
  assert.equal(isOriginAllowed('http://localhost:3000', 'api.internal', allowed), false);
  assert.equal(isOriginAllowed('javascript:alert(1)', 'api.internal', allowed), false);
  assert.equal(isOriginAllowed('null', 'api.internal', allowed), false);
});

test('SlidingWindowRateLimiter enforces limits, resets after window, and caps memory', () => {
  let fakeNow = 1000;
  const limiter = new SlidingWindowRateLimiter({
    windowMs: 60_000,
    maxRequests: 3,
    maxEntries: 5,
    now: () => fakeNow,
  });

  assert.equal(limiter.check('grade:1.2.3.4').allowed, true);
  assert.equal(limiter.check('grade:1.2.3.4').allowed, true);
  assert.equal(limiter.check('grade:1.2.3.4').allowed, true);
  const blocked = limiter.check('grade:1.2.3.4');
  assert.equal(blocked.allowed, false);
  assert.equal(blocked.remaining, 0);

  // Different IP is unaffected
  assert.equal(limiter.check('grade:5.6.7.8').allowed, true);

  // Window expiration restores access
  fakeNow += 61_000;
  assert.equal(limiter.check('grade:1.2.3.4').allowed, true);
});

test('extractClientKey ignores spoofed leftmost X-Forwarded-For headers and uses trusted req.ip', () => {
  const req1 = {
    ip: '::ffff:203.0.113.10',
    headers: { 'x-forwarded-for': '198.51.100.1, 203.0.113.10' },
  } as unknown as Request;
  const req2 = {
    ip: '::ffff:203.0.113.10',
    headers: { 'x-forwarded-for': '198.51.100.99, 203.0.113.10' },
  } as unknown as Request;

  assert.equal(extractClientKey(req1, 'quiz-grade'), 'quiz-grade:203.0.113.10');
  assert.equal(extractClientKey(req2, 'quiz-grade'), 'quiz-grade:203.0.113.10');
});

test('createBasicBotProtectionMiddleware blocks known scanners and cross-site non-CORS POSTs', () => {
  const middleware = createBasicBotProtectionMiddleware();

  let statusCode = 200;
  let nextCalled = false;
  const mockRes = {
    status(code: number) {
      statusCode = code;
      return this;
    },
    json() {
      return this;
    },
  } as unknown as Response;

  // Scanner UA blocked
  middleware(
    { method: 'GET', headers: { 'user-agent': 'sqlmap/1.8' } } as unknown as Request,
    mockRes,
    () => {
      nextCalled = true;
    }
  );
  assert.equal(statusCode, 403);
  assert.equal(nextCalled, false);

  // Cross-site POST without Origin blocked
  statusCode = 200;
  nextCalled = false;
  middleware(
    {
      method: 'POST',
      headers: { 'user-agent': 'Mozilla/5.0', 'sec-fetch-site': 'cross-site' },
    } as unknown as Request,
    mockRes,
    () => {
      nextCalled = true;
    }
  );
  assert.equal(statusCode, 403);
  assert.equal(nextCalled, false);

  // Legitimate browser request allowed
  statusCode = 200;
  nextCalled = false;
  middleware(
    {
      method: 'POST',
      headers: { 'user-agent': 'Mozilla/5.0', 'sec-fetch-site': 'same-origin' },
    } as unknown as Request,
    mockRes,
    () => {
      nextCalled = true;
    }
  );
  assert.equal(statusCode, 200);
  assert.equal(nextCalled, true);
});

test('createSecurityHeadersMiddleware sets CSP, nosniff, and no-store on quiz routes', () => {
  const middleware = createSecurityHeadersMiddleware(true);
  const headers: Record<string, string> = {};
  const mockRes = {
    setHeader(name: string, value: string) {
      headers[name] = value;
    },
  } as unknown as Response;

  let nextCalled = false;
  middleware({ path: '/api/quiz/grade' } as unknown as Request, mockRes, () => {
    nextCalled = true;
  });

  assert.equal(nextCalled, true);
  assert.equal(headers['X-Content-Type-Options'], 'nosniff');
  assert.equal(headers['Cross-Origin-Opener-Policy'], 'same-origin-allow-popups');
  assert.equal(headers['Cache-Control'], 'no-store');
  assert.match(headers['Content-Security-Policy'], /default-src 'self'/);
  assert.match(headers['Content-Security-Policy'], /object-src 'none'/);
  assert.match(headers['Content-Security-Policy'], /https:\/\/www\.gstatic\.com/);
  assert.match(headers['Content-Security-Policy'], /https:\/\/\*\.firebaseapp\.com/);
  assert.match(headers['Content-Security-Policy'], /https:\/\/accounts\.google\.com/);
  assert.doesNotMatch(headers['Content-Security-Policy'], /unsafe-eval/);

  const telemetryHeaders: Record<string, string> = {};
  middleware(
    { path: '/api/telemetry/analyze' } as unknown as Request,
    {
      setHeader(name: string, value: string) {
        telemetryHeaders[name] = value;
      },
    } as unknown as Response,
    () => {}
  );
  assert.equal(telemetryHeaders['Cache-Control'], 'no-store');
});

test('classifyFirebaseAuthError distinguishes popup restrictions, unauthorized domains, and manual closes', () => {
  const blocked = classifyFirebaseAuthError({ code: 'auth/popup-blocked' });
  assert.equal(blocked.shouldDisplay, true);
  assert.match(blocked.message ?? '', /pop-up/i);

  const unauth = classifyFirebaseAuthError(
    { code: 'auth/unauthorized-domain' },
    { hostname: 'example.github.io' }
  );
  assert.equal(unauth.shouldDisplay, true);
  assert.match(unauth.message ?? '', /example\.github\.io/);

  const instantClose = classifyFirebaseAuthError(
    { code: 'auth/popup-closed-by-user' },
    { elapsedMs: 300 }
  );
  assert.equal(instantClose.shouldDisplay, true);
  assert.match(instantClose.message ?? '', /closed immediately/i);

  const manualClose = classifyFirebaseAuthError(
    { code: 'auth/popup-closed-by-user' },
    { elapsedMs: 4200 }
  );
  assert.equal(manualClose.shouldDisplay, false);

  const cancelled = classifyFirebaseAuthError({ code: 'auth/cancelled-popup-request' });
  assert.equal(cancelled.shouldDisplay, false);
});

test('Strict Zod schemas reject unexpected fields, oversized queries, and invalid allowlist values', () => {
  assert.equal(DayParamSchema.safeParse('1').success, true);
  assert.equal(DayParamSchema.safeParse('50').success, true);
  assert.equal(DayParamSchema.safeParse('0').success, false);
  assert.equal(DayParamSchema.safeParse('51').success, false);
  assert.equal(DayParamSchema.safeParse('1.5').success, false);
  assert.equal(DayParamSchema.safeParse('../etc').success, false);

  // Grade payload rejects extra fields (.strict()) and invalid question IDs
  assert.equal(
    GradePayloadSchema.safeParse({
      day: 1,
      answers: { 'CAPF-D01-Q01': 'B' },
    }).success,
    true
  );
  assert.equal(
    GradePayloadSchema.safeParse({
      day: 1,
      answers: { 'CAPF-D01-Q01': 'B' },
      isAdmin: true,
    }).success,
    false
  );
  assert.equal(
    GradePayloadSchema.safeParse({
      day: 1,
      answers: JSON.parse('{"__proto__":"A"}'),
    }).success,
    false
  );

  // Audit log query accepts canonical Paper-I subject slugs and rejects invalid values
  assert.equal(
    AuditLogQuerySchema.safeParse({
      subject: 'polity-economy',
      source: 'Exact PYQ',
      day: '11',
    }).success,
    true
  );
  assert.equal(
    AuditLogQuerySchema.safeParse({
      subject: 'general-science',
    }).success,
    true
  );
  assert.equal(
    AuditLogQuerySchema.safeParse({
      subject: 'nonexistent-subject',
    }).success,
    false
  );
  assert.equal(
    AuditLogQuerySchema.safeParse({
      source: 'Unverified Rumor',
    }).success,
    false
  );
  assert.equal(
    AuditLogQuerySchema.safeParse({
      q: 'a'.repeat(81),
    }).success,
    false
  );

  // Subject Practice & Review schemas enforce strict allowlists
  assert.equal(SubjectSlugParamSchema.safeParse('mental-ability').success, true);
  assert.equal(SubjectSlugParamSchema.safeParse('geography').success, true);
  assert.equal(SubjectSlugParamSchema.safeParse('invalid').success, false);

  assert.equal(
    SubjectPracticeGradePayloadSchema.safeParse({
      subject: 'polity-economy',
      questionIds: ['CAPF-D11-Q01'],
      answers: { 'CAPF-D11-Q01': 'A' },
    }).success,
    true
  );
  assert.equal(
    SubjectPracticeGradePayloadSchema.safeParse({
      subject: 'polity-economy',
      questionIds: [],
      answers: {},
    }).success,
    false
  );

  assert.equal(
    ReviewPayloadSchema.safeParse({
      day: 0,
      practiceSubject: 'history',
      questionIds: ['CAPF-D11-Q02'],
      answers: { 'CAPF-D11-Q02': 'C' },
    }).success,
    true
  );
  assert.equal(
    ReviewPayloadSchema.safeParse({
      day: 51,
      answers: {},
    }).success,
    false
  );

  // Mistakes resolve & drill schemas accept valid payloads and reject unexpected/malicious fields
  assert.equal(
    MistakesResolvePayloadSchema.safeParse({
      attempts: [
        {
          day: 1,
          answers: { 'CAPF-D01-Q01': 'A' },
          submittedAt: '2026-01-01T10:00:00.000Z',
        },
      ],
      bookmarkedIds: ['CAPF-D01-Q02'],
      masteredMistakeIds: [],
      masteredAt: {},
    }).success,
    true
  );
  assert.equal(
    MistakesResolvePayloadSchema.safeParse({
      attempts: [],
      bookmarkedIds: ['../bad'],
      masteredMistakeIds: [],
    }).success,
    false
  );
  assert.equal(
    MistakesDrillGradePayloadSchema.safeParse({
      questionIds: ['CAPF-D01-Q01'],
      answers: { 'CAPF-D01-Q01': 'B' },
    }).success,
    true
  );
  assert.equal(
    MistakesDrillGradePayloadSchema.safeParse({
      questionIds: [],
      answers: {},
    }).success,
    false
  );

  // NCERT weak chapters payload schema accepts valid attempts and rejects unknown fields/invalid days
  assert.equal(
    NcertWeakChaptersPayloadSchema.safeParse({
      attempts: [
        {
          day: 2,
          answers: { 'CAPF-D02-Q01': 'A' },
          submittedAt: '2026-01-02T10:00:00.000Z',
        },
      ],
    }).success,
    true
  );
  assert.equal(
    NcertWeakChaptersPayloadSchema.safeParse({
      attempts: [
        {
          day: 99,
          answers: { 'CAPF-D02-Q01': 'A' },
          submittedAt: '2026-01-02T10:00:00.000Z',
        },
      ],
      unexpected: true,
    }).success,
    false
  );

  // Ambient ASCII garden preset query schema
  assert.equal(GardenPresetQuerySchema.safeParse({}).success, true);
  assert.equal(
    GardenPresetQuerySchema.safeParse({
      species: 'bonsai',
      seed: '482910',
      theme: 'matcha',
    }).success,
    true
  );
  assert.equal(
    GardenPresetQuerySchema.safeParse({
      species: 'sakura',
      theme: 'sakura',
    }).success,
    true
  );
  const parsedPreset = GardenPresetQuerySchema.safeParse({ seed: '100001', species: 'oak' });
  assert.equal(parsedPreset.success, true);
  if (parsedPreset.success) {
    assert.equal(parsedPreset.data.seed, 100001);
  }
  assert.equal(GardenPresetQuerySchema.safeParse({ species: 'palm' }).success, false);
  assert.equal(GardenPresetQuerySchema.safeParse({ seed: '12345' }).success, false);
  assert.equal(GardenPresetQuerySchema.safeParse({ seed: '012345' }).success, false);
  assert.equal(GardenPresetQuerySchema.safeParse({ theme: 'neon' }).success, false);
  assert.equal(GardenPresetQuerySchema.safeParse({ extra: 'nope' }).success, false);
});

test('Telemetry Zod schemas accept valid reports and reject out-of-range or spoofed payloads', () => {
  const validReport = {
    perQuestion: [
      {
        questionId: 'CAPF-D01-Q01',
        pointerMode: 'mouse',
        timing: {
          totalActiveSec: 18.5,
          firstVisitSec: 18.5,
          revisitSec: 0,
          visitCount: 1,
          awaySec: 0,
          idleSec: 0,
          timeToFirstInteractionSec: 10.2,
          timeToFirstSelectionSec: 15.1,
          commitLatencySec: 3.4,
          paceRatio: 0.37,
        },
        behavior: {
          optionSwitchCount: 0,
          hadPingPongLoop: false,
          clearCount: 0,
          reviewToggleCount: 0,
          hoverOscillations: 0,
          postSelectionHoverCount: 0,
          stemRevisitCount: 0,
          wasSubReadingTimeRush: false,
          firstSelectedOption: 'B',
          finalSelectedOption: 'B',
        },
        confidence: {
          score: 84,
          tier: 'HIGH',
          breakdown: { stability: 100, pace: 100, exploration: 100, commitment: 90 },
        },
        diagnosis: 'CONFIDENT_MASTERY',
      },
    ],
    summary: {
      avgConfidence: 84,
      rightToWrongSwitches: 0,
      dangerousMisconceptions: 0,
      luckyGuesses: 0,
      timeTrapSinks: 0,
      smartSkips: 0,
    },
  };

  assert.equal(TelemetryReportPayloadSchema.safeParse(validReport).success, true);
  assert.equal(
    GradePayloadSchema.safeParse({
      day: 1,
      answers: { 'CAPF-D01-Q01': 'B' },
      telemetry: validReport,
    }).success,
    true
  );
  assert.equal(
    TelemetryAnalyzePayloadSchema.safeParse({
      practiceSubject: 'general-science',
      day: 1,
      answers: { 'CAPF-D01-Q01': 'B' },
      telemetry: validReport,
    }).success,
    true
  );

  // Reject impossible negative timing / >100 confidence score / invalid diagnosis enum
  const badTiming = structuredClone(validReport);
  badTiming.perQuestion[0].timing.totalActiveSec = -5;
  assert.equal(TelemetryReportPayloadSchema.safeParse(badTiming).success, false);

  const badConfidence = structuredClone(validReport);
  badConfidence.perQuestion[0].confidence.score = 150;
  assert.equal(TelemetryReportPayloadSchema.safeParse(badConfidence).success, false);

  const badDiag = structuredClone(validReport);
  (badDiag.perQuestion[0] as { diagnosis: string }).diagnosis = 'ADMIN_OVERRIDE';
  assert.equal(TelemetryReportPayloadSchema.safeParse(badDiag).success, false);
});

test('compact attempt schemas preserve optional practiceSubject and CORS ignores untrusted x-forwarded-host', () => {
  assert.equal(
    MistakesResolvePayloadSchema.safeParse({
      attempts: [
        {
          day: 3,
          practiceSubject: 'polity-economy',
          answers: {},
          submittedAt: '2026-12-08T10:00:00.000Z',
        },
      ],
      bookmarkedIds: [],
      masteredMistakeIds: [],
      masteredAt: {},
    }).success,
    true
  );
  assert.equal(
    NcertWeakChaptersPayloadSchema.safeParse({
      attempts: [
        {
          day: 3,
          practiceSubject: 'history',
          answers: {},
          submittedAt: '2026-12-08T10:00:00.000Z',
        },
      ],
    }).success,
    true
  );

  // When trust proxy is disabled, spoofed X-Forwarded-Host must NOT bypass CORS allowlist
  const cors = createCorsMiddleware(new Set(['https://allowed.example.com']));
  let status = 200;
  let nextCalled = false;
  const reqUntrusted = {
    method: 'POST',
    headers: {
      origin: 'https://evil.example.com',
      host: 'localhost:3000',
      'x-forwarded-host': 'evil.example.com',
    },
    app: { get: () => false },
  } as unknown as Request;
  const resMock = {
    setHeader() {},
    status(code: number) {
      status = code;
      return this;
    },
    json() {
      return this;
    },
    end() {
      return this;
    },
  } as unknown as Response;

  cors(reqUntrusted, resMock, () => {
    nextCalled = true;
  });
  assert.equal(status, 403);
  assert.equal(nextCalled, false);
});

test('multi-exam schemas and /api/exams no-store header enforce strict bounds', () => {
  assert.equal(CompetitionExamSlugSchema.safeParse('ssc-cgl').success, true);
  assert.equal(CompetitionExamSlugSchema.safeParse('rrb-ntpc').success, true);
  assert.equal(CompetitionExamSlugSchema.safeParse('capf-ac').success, true);
  assert.equal(CompetitionExamSlugSchema.safeParse('invalid-exam').success, false);
  assert.equal(CompetitionExamSlugSchema.safeParse('../ssc-cgl').success, false);

  assert.equal(CompetitionMockQuerySchema.safeParse({ seed: '12345', count: '20' }).success, true);
  assert.equal(CompetitionMockQuerySchema.safeParse({ seed: '0', count: '20' }).success, false);
  assert.equal(CompetitionMockQuerySchema.safeParse({ count: '4' }).success, false);
  assert.equal(CompetitionMockQuerySchema.safeParse({ count: '26' }).success, false);
  assert.equal(CompetitionMockQuerySchema.safeParse({ seed: '123', extra: '1' }).success, false);

  assert.equal(
    CompetitionMockGradePayloadSchema.safeParse({
      questionIds: ['CAPF-D01-Q01'],
      answers: { 'CAPF-D01-Q01': 'B' },
    }).success,
    true
  );
  assert.equal(
    CompetitionMockGradePayloadSchema.safeParse({
      questionIds: [],
      answers: {},
    }).success,
    false
  );
  assert.equal(
    CompetitionMockGradePayloadSchema.safeParse({
      questionIds: ['CAPF-D01-Q01'],
      answers: { 'CAPF-D01-Q01': 'B' },
      overrideScore: 100,
    }).success,
    false
  );

  const middleware = createSecurityHeadersMiddleware(true);
  const examHeaders: Record<string, string> = {};
  middleware(
    { path: '/api/exams/ssc-cgl/mock' } as unknown as Request,
    {
      setHeader(name: string, value: string) {
        examHeaders[name] = value;
      },
    } as unknown as Response,
    () => {}
  );
  assert.equal(examHeaders['Cache-Control'], 'no-store');
});

test('ExamDayIntensityQuerySchema accepts tough/standard or empty and rejects unknown keys', () => {
  assert.equal(ExamDayIntensityQuerySchema.safeParse({}).success, true);
  assert.equal(ExamDayIntensityQuerySchema.safeParse({ intensity: 'tough' }).success, true);
  assert.equal(ExamDayIntensityQuerySchema.safeParse({ intensity: 'standard' }).success, true);
  assert.equal(ExamDayIntensityQuerySchema.safeParse({ intensity: 'easy' }).success, false);
  assert.equal(
    ExamDayIntensityQuerySchema.safeParse({ intensity: 'tough', extra: 'x' }).success,
    false
  );
});

