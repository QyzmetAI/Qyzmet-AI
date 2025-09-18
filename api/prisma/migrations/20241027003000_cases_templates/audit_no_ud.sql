CREATE OR REPLACE FUNCTION audit_logs_no_update_delete()
RETURNS trigger AS $$
BEGIN
  RAISE EXCEPTION 'AUDIT_LOGS_IMMUTABLE';
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_audit_logs_no_ud
BEFORE UPDATE OR DELETE ON "audit_logs"
FOR EACH ROW EXECUTE FUNCTION audit_logs_no_update_delete();
