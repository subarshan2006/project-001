# CodeLens

**Universal Code Execution and Animated Coding Learning Platform**

CodeLens enables students to write Java code, provide input, compile and execute it securely, and inspect animated representations of real recorded runtime execution states.

## Repository Structure

```text
codelens/
  apps/
    web/                 React + TypeScript + Vite + Tailwind CSS + shadcn/ui + Zustand
    api/                 Node.js + Express + TypeScript + Mongoose + Redis + Socket.IO
    execution-worker/    BullMQ + Redis job worker
  services/
    java-tracer/         Standalone JDK service (Maven + JUnit 5)
  packages/
    shared-types/        Shared user roles, auth DTOs, health contracts
    trace-schema/        Canonical Universal Execution Trace Schema (Zod)
    visualization-core/  Language-agnostic state reconstruction & playback core
  infrastructure/        Dockerfiles & infra configuration
  tests/                 Cross-service integration tests
  docs/                  Architecture, schemas, sprint plan & progress
```

## Prerequisites

- **Node.js** `>= 20` and **npm**
- **JDK** `21+` and **Apache Maven** `3.9+`
- **MongoDB** `8.x` (local on `localhost:27017` or via Docker Compose)
- **Redis** `7.x/8.x` (local on `localhost:6379` or via Docker Compose)

## Local Setup

1. Copy environment variables:
   ```bash
   cp .env.example .env
   ```
2. Install dependencies and build workspace packages:
   ```bash
   npm install
   npm run build
   ```
3. Start MongoDB and Redis (locally or via Docker Compose):
   ```bash
   docker compose up -d mongodb redis
   ```
4. Start the standalone Java Tracer service:
   ```bash
   mvn -f services/java-tracer/pom.xml compile exec:java -Dexec.mainClass=com.codelens.tracer.JavaTracerServer
   # or package and run the jar:
   mvn -f services/java-tracer/pom.xml package -DskipTests
   java -jar services/java-tracer/target/java-tracer-0.1.0.jar
   ```
5. Start the API, execution worker, and frontend in separate terminals:
   ```bash
   npm run dev:api
   npm run dev:worker
   npm run dev:web
   ```

## Scripts

- `npm run build` — Build all TypeScript packages, API, worker, and frontend
- `npm run typecheck` — Strict TypeScript check across all workspaces
- `npm run lint` — ESLint across the repository
- `npm run format:check` — Prettier formatting verification
- `npm test` — Run all Vitest unit and Supertest API tests
- `npm run test:java` — Run JUnit 5 tests for `services/java-tracer`

## Documentation

- [Master Sprint Planner](SPRINT_PLANNER.md)
- [Architecture](docs/ARCHITECTURE.md)
- [Trace Schema](docs/TRACE_SCHEMA.md)
- [Sprint Progress](docs/SPRINT_PROGRESS.md)
- [API Documentation](docs/API_DOCUMENTATION.md)
- [Database Schema](docs/DATABASE_SCHEMA.md)
- [Security](docs/SECURITY.md)
- [Known Limitations](docs/KNOWN_LIMITATIONS.md)
