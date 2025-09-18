#!/bin/bash
set -euo pipefail

umask 077

ENV_FILE="${ENV_FILE:-/opt/qyzmetai/infra/.env}"
BACKUP_DIR="${BACKUP_DIR:-/opt/qyzmetai/backups/postgres}"
RETENTION_DAYS="${RETENTION_DAYS:-7}"
PROJECT_NAME="${COMPOSE_PROJECT_NAME:-qyzmetai}"
COMPOSE_FILE="${COMPOSE_FILE:-/opt/qyzmetai/infra/docker-compose.yml}"
DOCKER_BIN="${DOCKER_BIN:-/usr/bin/docker}"

if [[ -f "$ENV_FILE" ]]; then
  set -a
  # shellcheck disable=SC1090
  source "$ENV_FILE"
  set +a
fi

: "${POSTGRES_USER:?POSTGRES_USER is required}"
: "${POSTGRES_DB:?POSTGRES_DB is required}"
: "${POSTGRES_PASSWORD:?POSTGRES_PASSWORD is required}"

mkdir -p "$BACKUP_DIR"
TIMESTAMP="$(date +%Y%m%d_%H%M%S)"
OUTPUT_FILE="${BACKUP_DIR}/postgres_${TIMESTAMP}.dump"
export PGPASSWORD="$POSTGRES_PASSWORD"

${DOCKER_BIN} compose --project-name "$PROJECT_NAME" -f "$COMPOSE_FILE" exec -T postgres pg_dump \
  -U "$POSTGRES_USER" \
  -d "$POSTGRES_DB" \
  -F c \
  -f "/tmp/${TIMESTAMP}.dump"

${DOCKER_BIN} compose --project-name "$PROJECT_NAME" -f "$COMPOSE_FILE" cp postgres:/tmp/${TIMESTAMP}.dump "$OUTPUT_FILE"
${DOCKER_BIN} compose --project-name "$PROJECT_NAME" -f "$COMPOSE_FILE" exec -T postgres rm -f "/tmp/${TIMESTAMP}.dump"

unset PGPASSWORD

find "$BACKUP_DIR" -type f -name 'postgres_*.dump' -mtime +"$RETENTION_DAYS" -delete
