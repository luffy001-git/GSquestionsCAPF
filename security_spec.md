# Security Specification & Payload-First TDD — CAPF General Science

## 1. Data Invariants
1. **Strict Owner Isolation (PII Protection)**: Every document under `/users/{userId}`, `/users/{userId}/sessionDrafts/{dayId}`, and `/users/{userId}/quizAttempts/{attemptId}` is readable and writable strictly by the verified owner (`request.auth.uid == userId && request.auth.token.email_verified == true`).
2. **Historical Attempt Immutability**: Once a `QuizAttempt` document is created under `/users/{userId}/quizAttempts/{attemptId}`, it is terminal and immutable (`allow update, delete: if false`). Retakes always append a new attempt document.
3. **Parent Integrity**: Creating a `sessionDraft` or `quizAttempt` verifies parent user document existence (`exists(/databases/$(database)/documents/users/$(userId))`) and binds `userId == request.auth.uid`.
4. **Volumetric & Type Safety**: All document IDs pass `isValidId()`, all strings enforce strict `.size()` limits, `answers` map has `<= 25` keys, `subjectBreakdown` has `<= 10` items, `topicBreakdown` has `<= 25` items, and numeric counters stay within CAPF session bounds (`day` 1..50, `totalQuestions` 1..20, `score` -20..40, `accuracyPct` 0..100).
5. **Temporal Integrity**: `createdAt` on creates and `updatedAt` on creates/updates must equal `request.time`.

## 2. The Dirty Dozen Adversarial Payloads (All Must Return PERMISSION_DENIED)
1. **Cross-User PII Read**: Authenticated user `uid_B` attempts `get /users/uid_A`.
2. **Unverified Email Write**: Authenticated user with `email_verified: false` attempts to create `/users/uid_A`.
3. **Identity Spoofing on Attempt**: User `uid_A` creates `/users/uid_A/quizAttempts/att_1` with `userId: "uid_B"`.
4. **Shadow Field Injection (User)**: User `uid_A` creates `/users/uid_A` with extra ghost field `isAdmin: true`.
5. **Shadow Field Injection (Draft)**: User `uid_A` updates `/users/uid_A/sessionDrafts/day-1` adding `role: "examiner"`.
6. **Attempt Tampering (Update)**: User `uid_A` tries to `update` an existing `/users/uid_A/quizAttempts/att_1` to change `score` from `12` to `40`.
7. **Attempt Erasure (Delete)**: User `uid_A` tries to `delete` `/users/uid_A/quizAttempts/att_1`.
8. **ID Poisoning**: User `uid_A` creates `/users/uid_A/quizAttempts/bad..id$with/chars`.
9. **Client Timestamp Forgery**: User `uid_A` creates `/users/uid_A/quizAttempts/att_2` with backdated `createdAt` not equal to `request.time`.
10. **Out-of-Bounds Score/Day Injection**: User `uid_A` creates a `QuizAttempt` with `day: 999` or `score: 5000`.
11. **Array Flood / Denial of Wallet**: User `uid_A` submits `topicBreakdown` with 500 items or `displayName` exceeding 120 chars.
12. **Blanket List Query Scraping**: User `uid_B` attempts `list /users/uid_A/quizAttempts` without owning `uid_A`.
