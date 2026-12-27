# CodeLens Security Guidelines

## Core Security Invariants

1. **No Student Code in Main Node.js Process:** All student Java compilation and execution occurs exclusively in isolated child worker/tracer processes (`apps/execution-worker` + `services/java-tracer`).
2. **Hidden Judge Case Protection:** `hiddenTestCases`, `functionHarness`, and `referenceSolution` use `select: false` in Mongoose and are omitted from problem API responses and masked in student submission summaries.
3. **Authentication & RBAC:**
   - Passwords hashed with `bcryptjs` (cost >= 12).
   - Short-lived JWT access tokens + Redis-backed rotating refresh tokens with revocation.
   - Server-side `requireAuth` and `requireRole(...)` middleware protect all staff/admin/contest-creation/moderation endpoints.
4. **Contest Integrity & Fairness:**
   - Contest submissions enforce server UTC `startTime`/`endTime` deadlines (`403 CONTEST_CLOSED`).
   - Ranked contests with `allowAiMentor: false` enforce `403 MENTOR_DISABLED_IN_CONTEST` in `mentor.service.ts`.
   - Plagiarism reports default to `pending_review` and support appeals + human moderator review.
5. **HTTP Hardening:** `helmet` headers (`X-Content-Type-Options: nosniff`), strict CORS (`FRONTEND_URL`), JSON payload bounds (`1mb`), and rate limits on `/api/auth` and `/api/*`.
