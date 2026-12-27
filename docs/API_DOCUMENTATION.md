# API Documentation

Base URL: `/api`

## Health

- `GET /api/health` — Returns service health and dependency checks for MongoDB, Redis, and `java-tracer`.

## Authentication (`/api/auth`)

- `POST /api/auth/register` — Registers a new user (`role` forced to `student`), returns user + JWT access/refresh tokens.
- `POST /api/auth/login` — Authenticates email/password and returns user + JWT tokens.
- `POST /api/auth/refresh` — Rotates a valid Redis-tracked refresh token.
- `POST /api/auth/logout` — Revokes the provided refresh token in Redis.
- `POST /api/auth/verify-email` — Verifies a user's email using `{ token }`.
- `POST /api/auth/resend-verification` _(Auth required)_ — Generates a fresh verification token.
- `POST /api/auth/forgot-password` / `POST /api/auth/reset-password` — Password reset lifecycle.
- `GET /api/auth/google/status`, `GET /api/auth/google`, `GET /api/auth/google/callback` — Google OAuth2 integration.

## Users & Workspace (`/api/users`, `/api/workspace`, Auth required)

- `GET /api/users/me`, `PATCH /api/users/me`, `GET /api/users/dashboard`
- `GET /api/workspace/draft`, `PUT /api/workspace/draft`

## Executions & Tracing (`/api/executions`, Auth required)

- `POST /api/executions/partial-recover` — Recovers missing braces or wraps bare statements in a temporary copy for preview/simulation (returns `canSimulate: false` on unfinished expressions).
- `POST /api/executions` — Queues a `run` or `visualize` (optionally `partialSimulation: true`) job in BullMQ (`202`).
- `GET /api/executions/:id`, `DELETE /api/executions/:id`, `GET /api/executions/:id/events`

## Problem Bank & Online Judge (`/api/problems`, Auth required)

- `GET /api/problems` — Lists seeded Java challenges (`difficulty`, `topic`, `challengeType`, `q`, `bookmarked` filters) + daily challenge & streak metrics. Never exposes `hiddenTestCases`.
- `GET /api/problems/:slug` — Returns problem details & visible samples only.
- `POST /api/problems`, `PATCH /api/problems/:slug` _(`problem_setter` or `admin`)_ — Author or update problems.
- `POST /api/problems/:slug/bookmark` — Toggles user bookmark.
- `POST /api/problems/:slug/prepare-run` — Composes `function_signature` solution with server `Main` driver for Run/Visualize.
- `POST /api/problems/:slug/submit` — Judges against visible + hidden test suites (or `predict_output` text match) without generating full traces; updates solvedProblems & UTC streak.
- `GET /api/problems/:slug/submissions` — Recent user submissions for this problem.

## AI Mentor & Learning (`/api/mentor`, Auth required)

- `POST /api/mentor/hint` — Generates trace-grounded progressive hints (`hintLevel: 1..5`, `language: 'en' | 'ta'`) with explicit complexity uncertainty labels. Blocked (`403`) if active `contestId` has `allowAiMentor: false`.
- `GET /api/mentor/progress` — Returns topic mastery, weak topics, 4-stage DSA roadmap, and practice recommendations.

## Contests & 1v1 Battles (`/api/contests`, Auth required)

- `GET /api/contests`, `POST /api/contests` — List contests or host private/weekly contests.
- `POST /api/contests/:id/register`, `POST /api/contests/:id/submit` (enforces server `startTime`/`endTime` deadlines), `GET /api/contests/:id/leaderboard`.
- `GET /api/contests/battles`, `POST /api/contests/battles`, `POST /api/contests/battles/:battleId/join`, `POST /api/contests/battles/:battleId/submit`.

## Campus Ecosystem & Plagiarism Moderation (`/api/campus`, Auth required)

- `GET /api/campus/communities`, `POST /api/campus/communities`, `POST /api/campus/communities/:id/join`, `GET /api/campus/intercollege-leaderboard`.
- `GET /api/campus/assignments`, `POST /api/campus/assignments` _(`educator` or `admin`)_.
- `GET /api/campus/profile-card` — Shareable user profile card metrics.
- `POST /api/campus/plagiarism/scan` _(`educator`, `moderator`, or `admin`)_ — Runs k-gram Jaccard similarity scan creating `pending_review` reports.
- `GET /api/campus/reports`, `POST /api/campus/reports/:id/appeal`, `PATCH /api/campus/reports/:id/review` _(`moderator` or `admin`)_.

## Feedback, Roles & Admin (`/api/feedback`, `/api/roles`, `/api/admin`)

- `POST /api/feedback` _(Auth required)_ — Submits user feedback.
- `GET /api/roles/educator/overview`, `GET /api/roles/problem-setter/overview`, `GET /api/roles/moderator/overview`
- `GET /api/admin/users`, `PATCH /api/admin/users/:id/role`, `GET /api/admin/queues`, `GET /api/admin/feedback` _(`admin` only)_.
