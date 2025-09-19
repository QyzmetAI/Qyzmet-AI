# Бэкапы и восстановление (PG, MinIO, конфиги/секреты)

Цель: гарантировать ежедневные бэкапы БД и объектов, проверку восстановимости и чёткую процедуру возврата в строй.

## 1) Что бэкапим
- PostgreSQL (вся БД single-tenant).
- MinIO бакет с файлами (DOCX/PDF), AV‑сканы не сохраняем.
- Конфиги/секреты для инфраструктуры (env для `web`/`api`/`model`, Nginx, Compose, systemd unit, OTEL и т. п.).

Храните бэкапы отдельно от прод‑ВМ, с доступом только у админов. Рекомендуется шифрование GPG и проверка сумм.

## 2) PostgreSQL — бэкап
- Ротация: ежедневный full, хранение 14 дней.
- Формат: `pg_dump -Fc` (custom).

Команда (из хоста, используя контейнер postgres):
```bash
set -euo pipefail
BACKUP_DIR=/backups/pg
mkdir -p "$BACKUP_DIR"
DT=$(date +%F)
docker compose exec -T postgres \
  pg_dump -U "$POSTGRES_USER" -d "$POSTGRES_DB" -F c \
  > "$BACKUP_DIR/$DT.dump"
# удалить старше 14 дней
find "$BACKUP_DIR" -type f -name '*.dump' -mtime +14 -delete
```

Проверка целостности дампа (листинг):
```bash
pg_restore -l /backups/pg/2025-01-01.dump | head -n 20
```

## 3) PostgreSQL — восстановление
Подготовка: остановить API/Web, чтобы исключить запись во время восстановления.
```bash
docker compose stop api web
```

Вариант «с нуля» (пересоздание БД):
```bash
docker compose exec -T postgres dropdb -U "$POSTGRES_USER" "$POSTGRES_DB" || true
docker compose exec -T postgres createdb -U "$POSTGRES_USER" "$POSTGRES_DB"
cat /backups/pg/2025-01-01.dump \
  | docker compose exec -T postgres pg_restore -U "$POSTGRES_USER" -d "$POSTGRES_DB" --no-owner --clean
docker compose up -d api web
```

Smoke‑проверка после восстановления: миграции «в актуале», API health OK, веб‑логин OK.

## 4) MinIO — бэкап
Используем `mc mirror` для инкрементального зеркалирования с удалением.
```bash
mc alias set minio http://localhost:9000 "$MINIO_ROOT_USER" "$MINIO_ROOT_PASSWORD"
DT=$(date +%F)
mc mirror --overwrite --remove minio/$MINIO_BUCKET /backups/minio/$MINIO_BUCKET-$DT
```

Ротация (старше 14 дней):
```bash
find /backups/minio -maxdepth 1 -type d -mtime +14 -exec rm -rf {} +
```

## 5) MinIO — восстановление
Восстанавливаем требуемую «снимок‑директорию» обратно в бакет:
```bash
SNAP=/backups/minio/$MINIO_BUCKET-2025-01-01
mc mirror --overwrite "$SNAP" minio/$MINIO_BUCKET
```

Проверьте доступность файлов через API (подписи URL) и в UI «Библиотека».

## 6) Конфиги и секреты
- Храните `.env` (api/web/model/nginx) в шифрованном виде (например, `git-crypt`/GPG) и бэкапьте отдельно.
- Список критичных секретов для бэкапа и ротации: `JWT_SECRET`, `JWT_REFRESH_SECRET`, `POSTGRES_PASSWORD`, `MINIO_ROOT_*`, `MINIO_BUCKET`, TLS‑ключи/сертификаты Nginx.
- Никогда не кладите секреты в нешифрованные общие бэкапы.

## 7) Автоматизация через systemd timers (пример)
`/etc/systemd/system/qyzmetai-backup.service`:
```ini
[Unit]
Description=QyzmetAI daily backups

[Service]
Type=oneshot
EnvironmentFile=/etc/qyzmetai/env
ExecStart=/bin/bash -c '/opt/qyzmetai/scripts/backup.sh'
```

`/etc/systemd/system/qyzmetai-backup.timer`:
```ini
[Unit]
Description=Run QyzmetAI backups daily

[Timer]
OnCalendar=daily
Persistent=true

[Install]
WantedBy=timers.target
```

Проверка: `systemctl enable --now qyzmetai-backup.timer && systemctl list-timers`.

## 8) Тест восстановления (регулярно)
- Раз в 2 недели поднимайте тестовую БД из прод‑дампа (в отдельном контейнере/ВМ).
- Проверяйте вход, несколько ключевых эндпоинтов и загрузку файлов из MinIO.

## 9) Политика хранения
- 14 дней локально, дополнительно еженедельные GPG‑зашифрованные копии во внешний офф‑сайт (например, Cloud Storage с IAM).

## 10) Инцидент «бэкап не собрался»
- Срочно проверить логи таймера/скриптов, ручной запуск, уведомить владельцев.
- При повторе — эскалация, замер свободного места, прав доступов, версий `pg_dump`/`mc`.

