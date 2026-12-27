#!/usr/bin/env bash
set -euo pipefail

BACKUP_DIR="${1:-./backups/$(date +%Y%m%d_%H%M%S)}"
MONGODB_URI="${MONGODB_URI:-mongodb://localhost:27017/codelens}"
REDIS_URL="${REDIS_URL:-redis://localhost:6379}"

mkdir -p "$BACKUP_DIR/mongo"

echo "[backup] Dumping MongoDB from $MONGODB_URI to $BACKUP_DIR/mongo"
mongodump --uri="$MONGODB_URI" --out="$BACKUP_DIR/mongo"

echo "[backup] Triggering Redis BGSAVE via $REDIS_URL"
redis-cli -u "$REDIS_URL" BGSAVE || true

echo "[backup] Completed cleanly at $BACKUP_DIR"
