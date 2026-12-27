#!/usr/bin/env bash
set -euo pipefail

if [ $# -lt 1 ]; then
  echo "Usage: $0 <backup_dir>" >&2
  exit 1
fi

BACKUP_DIR="$1"
MONGODB_URI="${MONGODB_URI:-mongodb://localhost:27017/codelens}"

if [ ! -d "$BACKUP_DIR/mongo" ]; then
  echo "Missing Mongo backup directory: $BACKUP_DIR/mongo" >&2
  exit 1
fi

echo "[restore] Restoring MongoDB from $BACKUP_DIR/mongo into $MONGODB_URI"
mongorestore --uri="$MONGODB_URI" --drop "$BACKUP_DIR/mongo"
echo "[restore] Completed successfully"
