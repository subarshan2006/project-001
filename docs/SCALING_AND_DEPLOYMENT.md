# Scaling & Production Deployment Guide

## 1. Service Topology

CodeLens separates traffic into four horizontally scalable tiers:

1. **Web (`apps/web`)**: Static Vite/React bundle served via Nginx with reverse proxy `/api` & `/socket.io`.
2. **API (`apps/api`)**: Stateless Express + Socket.IO cluster behind Redis Pub/Sub. Rate-limited with `helmet` headers and JWT + Redis session validation.
3. **Execution Workers (`apps/execution-worker`)**: Stateless BullMQ consumers (`WORKER_CONCURRENCY=8` recommended per vCPU pair) pulling from `codelens-executions`.
4. **Java Tracer (`services/java-tracer`)**: Isolated JVM sandbox orchestrator compiling student code per temp execution workspace and recording JDI traces in separate child JVMs.

## 2. Database Indexes & Trace Retention

- `ExecutionModel` enforces a MongoDB TTL index on `expiresAt` (`expireAfterSeconds: 0`, defaulting to 7 days) so large trace documents expire automatically.
- `User`, `Problem`, `Submission`, `Contest`, and `Execution` carry compound indexes matching query hot paths (`userId + createdAt`, `slug`, `contestId + userId`).

## 3. Monitoring & Backups

- Queue health & backlog counts: `GET /api/admin/queues` (`admin` role) exposes BullMQ waiting/active/failed counts.
- Backups: run `./infrastructure/scripts/backup.sh` before releases; restore via `./infrastructure/scripts/restore.sh <backup_dir>`.

## 4. Production Launch Checklist

1. Provide strong 32+ char `JWT_ACCESS_SECRET` and `JWT_REFRESH_SECRET` via secrets manager.
2. Deploy with `docker compose -f docker-compose.prod.yml up -d --build`.
3. Scale workers independently: `docker compose -f docker-compose.prod.yml up -d --scale execution-worker=3 --scale java-tracer=2`.
