# CodeLens Architecture

## Monorepo Layout

- `apps/web` — React + TypeScript + Vite + Tailwind CSS + shadcn/ui + Zustand + Socket.IO client
- `apps/api` — Node.js + Express.js + TypeScript + Mongoose (MongoDB) + Redis + Socket.IO + Zod
- `apps/execution-worker` — Node.js + TypeScript + BullMQ + Redis worker delegating execution/tracing to isolated Java workers
- `services/java-tracer` — Standalone Java (JDK) service using Maven + JUnit + JavaParser/JDI (expanded in Sprints 4–5)
- `packages/trace-schema` — Canonical Universal Trace Schema (Zod + TypeScript)
- `packages/shared-types` — Shared DTOs, user roles, health & API response contracts
- `packages/visualization-core` — Language-agnostic state reconstruction & renderer interfaces
- `infrastructure/` — Container definitions and local infrastructure configuration
- `tests/` — Cross-service integration tests
- `docs/` — Engineering documentation

## Data & Execution Pipeline

```text
apps/web (React Workspace)
   │ HTTP / Socket.IO
   ▼
apps/api (Express API + MongoDB + Redis)
   │ BullMQ Queue (Sprint 4+)
   ▼
apps/execution-worker (BullMQ Consumer)
   │ Isolated Runner / HTTP / Container Bridge
   ▼
services/java-tracer (JDK / JDI)
   │ Normalized Trace JSON (packages/trace-schema)
   ▼
apps/web (packages/visualization-core)
```
