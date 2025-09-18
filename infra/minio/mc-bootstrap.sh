#!/bin/sh
set -eo pipefail

# Ждём MinIO
until mc alias set qyzmet http://minio:9000 "$MINIO_ROOT_USER" "$MINIO_ROOT_PASSWORD" >/dev/null 2>&1; do
  echo "waiting for minio"
  sleep 2
done

# Создаём бакеты
for bucket in "$MINIO_BUCKET_DOCUMENTS" "$MINIO_BUCKET_ATTACHMENTS"; do
  if [ -n "$bucket" ]; then
    mc mb --ignore-existing qyzmet/"$bucket"
    mc anonymous set private qyzmet/"$bucket"
  fi
done

# Включаем версии
mc version enable qyzmet/"$MINIO_BUCKET_DOCUMENTS" || true

exit 0
