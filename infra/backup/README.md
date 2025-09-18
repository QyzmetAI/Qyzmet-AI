# Резервные копии QyzmetAI

Документы в каталоге `infra/backup` предназначены для настройки резервного копирования Postgres и MinIO на прод-сервере.

## Подготовка

1. Скопируйте каталог `/opt/qyzmetai/infra/backup` на сервер.
2. Убедитесь, что рядом с ним находится файл окружения `.env` с актуальными секретами.
3. Установите утилиту MinIO Client (`mc`) в `/usr/local/bin/mc` и предоставьте доступ пользователю, от имени которого будет выполняться cron/systemd таймер.

## PostgreSQL (`pg_backup.sh`)

+ Сценарий выполняет `pg_dump` внутри контейнера `postgres` и складывает архивы в `/opt/qyzmetai/backups/postgres`.
+ Переменные можно переопределить через окружение: `ENV_FILE`, `BACKUP_DIR`, `RETENTION_DAYS`, `COMPOSE_PROJECT_NAME`, `COMPOSE_FILE`, `DOCKER_BIN`.
+ Ротация: файлы старше `RETENTION_DAYS` (по умолчанию 7 суток) удаляются автоматически.

### Cron-пример

```
0 2 * * * COMPOSE_PROJECT_NAME=qyzmetai /opt/qyzmetai/infra/backup/pg_backup.sh
```

### Восстановление

1. Остановите приложение: `systemctl stop qyzmetai`.
2. Выберите архив: `postgres_YYYYMMDD_HHMMSS.dump`.
3. Запустите восстановление:
   ```bash
   export PGPASSWORD="$(grep POSTGRES_PASSWORD /opt/qyzmetai/infra/.env | cut -d= -f2)"
   /usr/bin/docker compose --project-name qyzmetai -f /opt/qyzmetai/infra/docker-compose.yml exec -T postgres dropdb qyzmet
   /usr/bin/docker compose --project-name qyzmetai -f /opt/qyzmetai/infra/docker-compose.yml exec -T postgres createdb -U qyzmet qyzmet
   /usr/bin/docker compose --project-name qyzmetai -f /opt/qyzmetai/infra/docker-compose.yml cp /opt/qyzmetai/backups/postgres/postgres_YYYYMMDD_HHMMSS.dump postgres:/tmp/restore.dump
   /usr/bin/docker compose --project-name qyzmetai -f /opt/qyzmetai/infra/docker-compose.yml exec -T postgres pg_restore -U qyzmet -d qyzmet /tmp/restore.dump
   ```
4. После завершения удалите временный файл и перезапустите сервис: `systemctl start qyzmetai`.

## MinIO (`minio_mirror.sh`)

+ Скрипт использует `mc mirror` для зеркалирования всех бакетов MinIO в директорию `/opt/qyzmetai/backups/minio`.
+ Доступные переменные: `ENV_FILE`, `BACKUP_DIR`, `RETENTION_DAYS`, `MINIO_ALIAS`, `MC_BIN`, `MINIO_SCHEME`, `MINIO_HOST`.
+ Результат каждого запуска — архив `*.tar.gz`; каталоги старше `RETENTION_DAYS` удаляются.

### Cron-пример

```
30 2 * * * MINIO_HOST=127.0.0.1 /opt/qyzmetai/infra/backup/minio_mirror.sh
```

### Восстановление

1. Распакуйте нужный архив:
   ```bash
   tar -xzf /opt/qyzmetai/backups/minio/20250115_020001.tar.gz -C /opt/qyzmetai/backups/minio
   ```
2. Подготовьте алиас с текущими учетными данными:
   ```bash
   export MINIO_USER="$(grep MINIO_ROOT_USER /opt/qyzmetai/infra/.env | cut -d= -f2)"
   export MINIO_PASS="$(grep MINIO_ROOT_PASSWORD /opt/qyzmetai/infra/.env | cut -d= -f2)"
   /usr/local/bin/mc alias set qyzmetai-restore http://127.0.0.1:9000 "$MINIO_USER" "$MINIO_PASS"
   ```
3. Верните данные:
   ```bash
   /usr/local/bin/mc mirror --overwrite /opt/qyzmetai/backups/minio/20250115_020001 qyzmetai-restore
   ```
4. Удалите временную директорию после проверки.

## Таймеры systemd (альтернатива cron)

1. Создайте сервисы `pg-backup@.service` и `minio-backup@.service`, которые вызывают соответствующие скрипты.
2. Настройте таймеры с нужной периодичностью (`OnCalendar=*-*-* 02:00:00`).
3. Активируйте таймеры: `systemctl enable --now pg-backup.timer minio-backup.timer`.

## Проверка восстановления

1. Раз в месяц выполняйте тестовое восстановление на стенде.
2. Контролируйте оставшееся место на диске (`df -h`), чтобы ротация не останавливалась из-за переполнения.
