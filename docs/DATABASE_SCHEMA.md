# Database Schema

## MongoDB Collections

- **`users`** (`apps/api/src/models/User.ts`): `name`, `email` (unique), `passwordHash`, `role`, `emailVerified`, token hashes, `preferredLanguage` (`'en'|'ta'`), `themePreference`, `bookmarkedProblems`, `solvedProblems`, `streakCount`, `lastSolvedDate`, `rating`.
- **`workspacedrafts`** (`apps/api/src/models/WorkspaceDraft.ts`): `{ userId, draftKey }` unique compound index, code, stdin, custom test cases, Monaco preferences.
- **`executions`** (`apps/api/src/models/Execution.ts`): Execution status, stdout/stderr, `partialSimulation`, `repairs`, Universal Trace Schema v1.0 `trace`, compound `{ userId, createdAt: -1 }`, and TTL `{ expiresAt: 1 }` (`expireAfterSeconds: 0`, 7-day default).
- **`problems`** (`apps/api/src/models/Problem.ts`): `slug` (unique), `title`, `difficulty`, `topics`, `challengeType` (`standard | function_signature | reverse_coding | predict_output`), `starterCode`, `visibleTestCases`; `hiddenTestCases`, `functionHarness`, `referenceSolution` marked `select: false`.
- **`submissions`** (`apps/api/src/models/Submission.ts`): Judge verdict (`Accepted | Wrong answer | Compilation error | Runtime error | Time limit exceeded | Memory limit exceeded`), `passedCount`, `totalCount`, `runtimeMs`, masked hidden test summaries.
- **`contests`** (`apps/api/src/models/Contest.ts`): Server `startTime`/`endTime`, `problemSlugs`, `allowAiMentor`, `participantIds`.
- **`battles`** (`apps/api/src/models/Battle.ts`): 1v1 coding match state (`waiting | active | completed`), `winnerId`.
- **`communities` & `assignments`** (`Community.ts`, `Assignment.ts`): College chapters, members, faculty classroom assignments.
- **`plagiarismreports`** (`PlagiarismReport.ts`): Token k-gram Jaccard similarity score, `status` (`pending_review | cleared | confirmed`), `appealNote`, `reviewerNote`.
- **`feedbacks`** (`Feedback.ts`): In-app bug/feature/visualizer feedback items.

## Redis Keys & Channels

- `refresh:<userId>:<jti>`: Rotating refresh token allowance key
- `oauth:state:<state>`: Google OAuth CSRF state key
- BullMQ queue `codelens-executions`: Execution & tracing job queue
- Pub/Sub `codelens:execution:events` & `codelens:execution:cancel`
