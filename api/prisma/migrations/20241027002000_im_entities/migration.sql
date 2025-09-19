-- CreateEnum
CREATE TYPE "ImMemberRole" AS ENUM ('member', 'admin');

-- CreateEnum
CREATE TYPE "ImAttachmentType" AS ENUM ('template', 'ai_message');

-- CreateTable
CREATE TABLE "im_conversations" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "deleted_at" TIMESTAMP(3),
    "title" VARCHAR(255),
    "created_by" UUID NOT NULL,
    CONSTRAINT "im_conversations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "im_memberships" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "deleted_at" TIMESTAMP(3),
    "conversation_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "role" "ImMemberRole" NOT NULL DEFAULT 'member',
    "joined_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "im_memberships_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "im_memberships_conversation_user_uniq" UNIQUE ("conversation_id", "user_id")
);

-- CreateTable
CREATE TABLE "im_messages" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "deleted_at" TIMESTAMP(3),
    "conversation_id" UUID NOT NULL,
    "sender_id" UUID NOT NULL,
    "text" TEXT NOT NULL,
    "client_msg_id" UUID NOT NULL,
    CONSTRAINT "im_messages_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "im_messages_conversation_client_msg_uniq" UNIQUE ("conversation_id", "client_msg_id")
);

-- CreateTable
CREATE TABLE "im_attachments" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "deleted_at" TIMESTAMP(3),
    "message_id" UUID NOT NULL,
    "type" "ImAttachmentType" NOT NULL,
    "template_id" UUID,
    "chat_id" UUID,
    "chat_message_id" UUID,
    CONSTRAINT "im_attachments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "im_read_receipts" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "deleted_at" TIMESTAMP(3),
    "message_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "read_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "im_read_receipts_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "im_read_receipts_message_user_uniq" UNIQUE ("message_id", "user_id")
);

-- CreateIndexes
CREATE INDEX "im_conversations_created_by_idx" ON "im_conversations" ("created_by");

CREATE INDEX "im_memberships_user_idx" ON "im_memberships" ("user_id");

CREATE INDEX "im_messages_conversation_created_idx" ON "im_messages" ("conversation_id", "created_at");

CREATE INDEX "im_messages_sender_idx" ON "im_messages" ("sender_id");

CREATE INDEX "im_attachments_message_idx" ON "im_attachments" ("message_id");

CREATE INDEX "im_read_receipts_user_idx" ON "im_read_receipts" ("user_id");

-- AddForeignKey
ALTER TABLE "im_conversations"
  ADD CONSTRAINT "im_conversations_created_by_fkey"
  FOREIGN KEY ("created_by") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "im_memberships"
  ADD CONSTRAINT "im_memberships_conversation_id_fkey"
  FOREIGN KEY ("conversation_id") REFERENCES "im_conversations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "im_memberships"
  ADD CONSTRAINT "im_memberships_user_id_fkey"
  FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "im_messages"
  ADD CONSTRAINT "im_messages_conversation_id_fkey"
  FOREIGN KEY ("conversation_id") REFERENCES "im_conversations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "im_messages"
  ADD CONSTRAINT "im_messages_sender_id_fkey"
  FOREIGN KEY ("sender_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "im_attachments"
  ADD CONSTRAINT "im_attachments_message_id_fkey"
  FOREIGN KEY ("message_id") REFERENCES "im_messages"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "im_attachments"
  ADD CONSTRAINT "im_attachments_chat_id_fkey"
  FOREIGN KEY ("chat_id") REFERENCES "chats"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "im_attachments"
  ADD CONSTRAINT "im_attachments_chat_message_id_fkey"
  FOREIGN KEY ("chat_message_id") REFERENCES "chat_messages"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "im_read_receipts"
  ADD CONSTRAINT "im_read_receipts_message_id_fkey"
  FOREIGN KEY ("message_id") REFERENCES "im_messages"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "im_read_receipts"
  ADD CONSTRAINT "im_read_receipts_user_id_fkey"
  FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Check constraint for attachment payloads
ALTER TABLE "im_attachments"
  ADD CONSTRAINT "im_attachments_payload_check"
  CHECK (
    ("type" = 'template' AND "template_id" IS NOT NULL AND "chat_id" IS NULL AND "chat_message_id" IS NULL)
    OR ("type" = 'ai_message' AND "template_id" IS NULL AND "chat_id" IS NOT NULL AND "chat_message_id" IS NOT NULL)
  );

-- Extensions
CREATE EXTENSION IF NOT EXISTS "pg_trgm";
