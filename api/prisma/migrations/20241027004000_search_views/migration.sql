-- Объединенное представление для поиска по источникам
-- RU/KZ: используем simple FTS (для KZ без стеммера)
CREATE OR REPLACE VIEW v_search_unified AS
  SELECT
    'chat'::text AS source,
    cm.id::uuid AS id,
    NULL::text AS title,
    cm.content_markdown::text AS body,
    cm.created_at AS created_at,
    to_tsvector('simple', COALESCE(cm.content_markdown, '')) AS tsv,
    c.owner_id::uuid AS owner_id,
    NULL::uuid AS conversation_id,
    NULL::text AS status
  FROM chat_messages cm
  JOIN chats c ON c.id = cm.chat_id
  WHERE cm.deleted_at IS NULL AND c.deleted_at IS NULL

  UNION ALL

  SELECT
    'im'::text AS source,
    im.id::uuid AS id,
    NULL::text AS title,
    im.text::text AS body,
    im.created_at AS created_at,
    to_tsvector('simple', COALESCE(im.text, '')) AS tsv,
    NULL::uuid AS owner_id,
    im.conversation_id::uuid AS conversation_id,
    NULL::text AS status
  FROM im_messages im
  WHERE im.deleted_at IS NULL

  UNION ALL

  SELECT
    'template'::text AS source,
    t.id::uuid AS id,
    COALESCE(t.title_ru, t.title_kz) AS title,
    (COALESCE(t.description_ru, '') || ' ' || COALESCE(t.description_kz, ''))::text AS body,
    t.created_at AS created_at,
    to_tsvector('simple', COALESCE(t.title_ru, '') || ' ' || COALESCE(t.title_kz, '') || ' ' || COALESCE(t.description_ru, '') || ' ' || COALESCE(t.description_kz, '')) AS tsv,
    t.owner_id::uuid AS owner_id,
    NULL::uuid AS conversation_id,
    t.status::text AS status
  FROM templates t
  WHERE t.deleted_at IS NULL

  UNION ALL

  SELECT
    'canvas'::text AS source,
    cv.id::uuid AS id,
    cv.title::text AS title,
    COALESCE(cv.content_json::text, '')::text AS body,
    cv.created_at AS created_at,
    to_tsvector('simple', COALESCE(cv.title, '') || ' ' || COALESCE(cv.content_json::text, '')) AS tsv,
    cv.owner_id::uuid AS owner_id,
    NULL::uuid AS conversation_id,
    NULL::text AS status
  FROM canvases cv
  WHERE cv.deleted_at IS NULL

  UNION ALL

  SELECT
    'case'::text AS source,
    cs.id::uuid AS id,
    cs.title::text AS title,
    COALESCE(cs.summary, '')::text AS body,
    cs.created_at AS created_at,
    to_tsvector('simple', COALESCE(cs.title, '') || ' ' || COALESCE(cs.summary, '')) AS tsv,
    cs.owner_id::uuid AS owner_id,
    NULL::uuid AS conversation_id,
    NULL::text AS status
  FROM cases cs
  WHERE cs.deleted_at IS NULL;

