#!/bin/bash
set -euo pipefail

umask 077

ENV_FILE="${ENV_FILE:-/opt/qyzmetai/infra/.env}"
BACKUP_DIR="${BACKUP_DIR:-/opt/qyzmetai/backups/minio}"
RETENTION_DAYS="${RETENTION_DAYS:-7}"
MINIO_ALIAS="${MINIO_ALIAS:-qyzmetai}"
MC_BIN="${MC_BIN:-/usr/local/bin/mc}"
MINIO_SCHEME="${MINIO_SCHEME:-http}"
MINIO_HOST="${MINIO_HOST:-127.0.0.1}"

if [[ ! -x "$MC_BIN" ]]; then
  echo "mc binary not found at $MC_BIN" >&2
  exit 1
fi

if [[ -f "$ENV_FILE" ]]; then
  set -a
  # shellcheck disable=SC1090
  source "$ENV_FILE"
  set +a
fi

: "${MINIO_ROOT_USER:?MINIO_ROOT_USER is required}"
: "${MINIO_ROOT_PASSWORD:?MINIO_ROOT_PASSWORD is required}"
: "${MINIO_SERVER_PORT:?MINIO_SERVER_PORT is required}"

MINIO_ENDPOINT="${MINIO_SCHEME}://${MINIO_HOST}:${MINIO_SERVER_PORT}"

mkdir -p "$BACKUP_DIR"
TIMESTAMP="$(date +%Y%m%d_%H%M%S)"
TARGET_DIR="${BACKUP_DIR}/${TIMESTAMP}"

"$MC_BIN" alias set "$MINIO_ALIAS" "$MINIO_ENDPOINT" "$MINIO_ROOT_USER" "$MINIO_ROOT_PASSWORD" >/dev/null
"$MC_BIN" mirror --overwrite "$MINIO_ALIAS" "$TARGET_DIR"

tar -C "$BACKUP_DIR" -czf "${TARGET_DIR}.tar.gz" "$TIMESTAMP"
rm -rf "$TARGET_DIR"

find "$BACKUP_DIR" -maxdepth 1 -type f -name '*.tar.gz' -mtime +"$RETENTION_DAYS" -delete
