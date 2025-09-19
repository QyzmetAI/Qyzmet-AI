CREATE EXTENSION IF NOT EXISTS "pg_trgm";

CREATE INDEX "im_messages_text_simple_fts_idx"
  ON "im_messages"
  USING GIN (to_tsvector('simple', coalesce("text", '')));

CREATE INDEX "im_messages_text_russian_fts_idx"
  ON "im_messages"
  USING GIN (to_tsvector('russian', coalesce("text", '')));

CREATE INDEX "im_messages_text_trgm_idx"
  ON "im_messages"
  USING GIN ("text" gin_trgm_ops);
