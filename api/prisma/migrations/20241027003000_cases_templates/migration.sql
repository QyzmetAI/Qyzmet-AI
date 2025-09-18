-- CreateEnum
CREATE TYPE "TemplateStatus" AS ENUM ('draft', 'published', 'archived');

-- CreateEnum
CREATE TYPE "FileType" AS ENUM ('docx', 'pdf');

-- CreateEnum
CREATE TYPE "FileScanStatus" AS ENUM ('clean', 'infected', 'unknown');

-- CreateEnum
CREATE TYPE "CaseStatus" AS ENUM ('new', 'in_work', 'waiting', 'done');

-- CreateEnum
CREATE TYPE "TaskStatus" AS ENUM ('open', 'done');

-- CreateTable
CREATE TABLE "templates" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "deleted_at" TIMESTAMP(3),
    "title_ru" VARCHAR(255) NOT NULL,
    "title_kz" VARCHAR(255) NOT NULL,
    "description_ru" TEXT,
    "description_kz" TEXT,
    "status" "TemplateStatus" NOT NULL DEFAULT 'draft',
    "version" INTEGER NOT NULL DEFAULT 1,
    "owner_id" UUID NOT NULL,
    "tags" TEXT[] NOT NULL DEFAULT '{}',
    CONSTRAINT "templates_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "template_specs" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "deleted_at" TIMESTAMP(3),
    "template_id" UUID NOT NULL,
    "lang" "LanguageCode" NOT NULL,
    "version" INTEGER NOT NULL,
    "markdown" TEXT NOT NULL,
    "front_matter" JSONB NOT NULL,
    CONSTRAINT "template_specs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "canvases" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "deleted_at" TIMESTAMP(3),
    "title" VARCHAR(255),
    "owner_id" UUID NOT NULL,
    "chat_message_id" UUID,
    "content_json" JSONB NOT NULL,
    CONSTRAINT "canvases_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "files" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "deleted_at" TIMESTAMP(3),
    "canvas_id" UUID NOT NULL,
    "type" "FileType" NOT NULL,
    "size_bytes" INTEGER NOT NULL,
    "minio_bucket" VARCHAR(63) NOT NULL,
    "minio_object_name" VARCHAR(255) NOT NULL,
    "sha256" CHAR(64) NOT NULL,
    "clamav_status" "FileScanStatus" NOT NULL DEFAULT 'unknown',
    CONSTRAINT "files_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "tips" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "deleted_at" TIMESTAMP(3),
    "title_ru" VARCHAR(255) NOT NULL,
    "title_kz" VARCHAR(255) NOT NULL,
    "body_ru" TEXT NOT NULL,
    "body_kz" TEXT NOT NULL,
    "category" VARCHAR(64),
    "display_order" INTEGER NOT NULL DEFAULT 0,
    CONSTRAINT "tips_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "cases" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "deleted_at" TIMESTAMP(3),
    "title" VARCHAR(255) NOT NULL,
    "summary" TEXT,
    "status" "CaseStatus" NOT NULL DEFAULT 'new',
    "priority" SMALLINT NOT NULL DEFAULT 3,
    "owner_id" UUID NOT NULL,
    CONSTRAINT "cases_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "tasks" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "deleted_at" TIMESTAMP(3),
    "case_id" UUID NOT NULL,
    "title" VARCHAR(255) NOT NULL,
    "assignee_id" UUID NOT NULL,
    "due_date" TIMESTAMP(3),
    "status" "TaskStatus" NOT NULL DEFAULT 'open',
    CONSTRAINT "tasks_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "analytics_snapshots" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "deleted_at" TIMESTAMP(3),
    "date" DATE NOT NULL,
    "global_total_requests" INTEGER NOT NULL,
    "complaints_rate" NUMERIC(5, 4) NOT NULL,
    "im_conversations_count" INTEGER NOT NULL,
    "im_messages_count" INTEGER NOT NULL,
    "messages_per_user" NUMERIC(8, 2) NOT NULL,
    CONSTRAINT "analytics_snapshots_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "audit_logs" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "deleted_at" TIMESTAMP(3),
    "actor_id" UUID,
    "action" VARCHAR(128) NOT NULL,
    "entity_type" VARCHAR(64),
    "entity_id" UUID,
    "data" JSONB NOT NULL,
    "ip" inet,
    CONSTRAINT "audit_logs_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "templates_status_idx" ON "templates" ("status");

CREATE INDEX "templates_search_ru_idx"
  ON "templates"
  USING GIN (to_tsvector('russian', coalesce("title_ru", '') || ' ' || coalesce("description_ru", '')));

CREATE INDEX "templates_search_kz_idx"
  ON "templates"
  USING GIN (to_tsvector('simple', coalesce("title_kz", '') || ' ' || coalesce("description_kz", '')));

CREATE UNIQUE INDEX "template_specs_template_lang_version_uniq" ON "template_specs" ("template_id", "lang", "version");

CREATE INDEX "canvases_owner_idx" ON "canvases" ("owner_id");

CREATE INDEX "files_canvas_type_idx" ON "files" ("canvas_id", "type");

CREATE INDEX "tips_category_idx" ON "tips" ("category");

CREATE INDEX "tips_display_order_idx" ON "tips" ("display_order");

CREATE INDEX "cases_owner_idx" ON "cases" ("owner_id");

CREATE INDEX "cases_status_priority_idx" ON "cases" ("status", "priority");

CREATE INDEX "tasks_assignee_idx" ON "tasks" ("assignee_id");

CREATE INDEX "tasks_due_date_idx" ON "tasks" ("due_date");

CREATE UNIQUE INDEX "analytics_snapshots_date_key" ON "analytics_snapshots" ("date");

CREATE INDEX "audit_logs_action_created_idx" ON "audit_logs" ("action", "created_at");

-- AddForeignKey
ALTER TABLE "templates"
  ADD CONSTRAINT "templates_owner_id_fkey"
  FOREIGN KEY ("owner_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "template_specs"
  ADD CONSTRAINT "template_specs_template_id_fkey"
  FOREIGN KEY ("template_id") REFERENCES "templates"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "canvases"
  ADD CONSTRAINT "canvases_owner_id_fkey"
  FOREIGN KEY ("owner_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "canvases"
  ADD CONSTRAINT "canvases_chat_message_id_fkey"
  FOREIGN KEY ("chat_message_id") REFERENCES "chat_messages"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "files"
  ADD CONSTRAINT "files_canvas_id_fkey"
  FOREIGN KEY ("canvas_id") REFERENCES "canvases"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "cases"
  ADD CONSTRAINT "cases_owner_id_fkey"
  FOREIGN KEY ("owner_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "tasks"
  ADD CONSTRAINT "tasks_case_id_fkey"
  FOREIGN KEY ("case_id") REFERENCES "cases"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "tasks"
  ADD CONSTRAINT "tasks_assignee_id_fkey"
  FOREIGN KEY ("assignee_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "audit_logs"
  ADD CONSTRAINT "audit_logs_actor_id_fkey"
  FOREIGN KEY ("actor_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "im_attachments"
  ADD CONSTRAINT "im_attachments_template_id_fkey"
  FOREIGN KEY ("template_id") REFERENCES "templates"("id") ON DELETE SET NULL ON UPDATE CASCADE;
