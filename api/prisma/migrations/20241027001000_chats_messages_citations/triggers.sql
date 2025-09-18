-- CHAT_MSG_LIMIT_REACHED trigger helper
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

