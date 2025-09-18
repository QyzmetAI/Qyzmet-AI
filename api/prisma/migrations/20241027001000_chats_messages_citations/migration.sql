-- CreateEnum
CREATE TYPE "ChatMessageRole" AS ENUM ('user', 'assistant', 'system');

-- CreateTable
CREATE TABLE "chats" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "deleted_at" TIMESTAMP(3),
    "owner_id" UUID NOT NULL,
    "archived" BOOLEAN NOT NULL DEFAULT FALSE,
    "lang" "LanguageCode" NOT NULL,
    CONSTRAINT "chats_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "chat_messages" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "deleted_at" TIMESTAMP(3),
    "chat_id" UUID NOT NULL,
    "author_id" UUID,
    "role" "ChatMessageRole" NOT NULL,
    "content_markdown" TEXT NOT NULL,
    "meta" JSONB,
    "reported" BOOLEAN NOT NULL DEFAULT FALSE,
    CONSTRAINT "chat_messages_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "citations" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "deleted_at" TIMESTAMP(3),
    "chat_message_id" UUID NOT NULL,
    "doc_code" VARCHAR(128) NOT NULL,
    "doc_name" VARCHAR(255) NOT NULL,
    "effective_from" TIMESTAMP(3),
    "article_num" VARCHAR(64),
    "article_title" VARCHAR(512),
    "pages" INTEGER[] NOT NULL DEFAULT '{}',
    "score" DECIMAL(5, 4) NOT NULL,
    CONSTRAINT "citations_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "chats_owner_archived_idx" ON "chats" ("owner_id", "archived");

-- CreateIndex
CREATE INDEX "chat_messages_chat_created_idx" ON "chat_messages" ("chat_id", "created_at");

-- CreateIndex
CREATE INDEX "chat_messages_author_idx" ON "chat_messages" ("author_id");

-- CreateIndex
CREATE INDEX "citations_message_idx" ON "citations" ("chat_message_id");

-- Full-text search index
CREATE INDEX "chat_messages_content_fts_idx"
  ON "chat_messages"
  USING GIN (to_tsvector('simple', coalesce("content_markdown", '')));

-- Foreign keys
ALTER TABLE "chats"
  ADD CONSTRAINT "chats_owner_id_fkey" FOREIGN KEY ("owner_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "chat_messages"
  ADD CONSTRAINT "chat_messages_chat_id_fkey" FOREIGN KEY ("chat_id") REFERENCES "chats"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "chat_messages"
  ADD CONSTRAINT "chat_messages_author_id_fkey" FOREIGN KEY ("author_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "citations"
  ADD CONSTRAINT "citations_chat_message_id_fkey" FOREIGN KEY ("chat_message_id") REFERENCES "chat_messages"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Trigger: enforce 10 user messages per chat
CREATE OR REPLACE FUNCTION enforce_user_msg_limit()
RETURNS trigger AS $$
BEGIN
  IF NEW.role = 'user' THEN
    IF (
      SELECT COUNT(*)
      FROM chat_messages
      WHERE chat_id = NEW.chat_id
        AND role = 'user'
        AND deleted_at IS NULL
    ) >= 10 THEN
      RAISE EXCEPTION 'CHAT_MSG_LIMIT_REACHED';
    END IF;
  END IF;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_chat_user_limit
BEFORE INSERT ON chat_messages
FOR EACH ROW EXECUTE FUNCTION enforce_user_msg_limit();

