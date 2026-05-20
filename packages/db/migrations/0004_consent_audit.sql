-- packages/db/migrations/0004_consent_audit.sql
-- Consent audit enhancements: INSERT-only trigger enforcement and consent change audit log.
-- Builds on consent_records table from 0001_init_schema.sql.
-- Adds defense-in-depth triggers at the DB level.

BEGIN;

-- consent_audit_log: append-only audit trail for consent lifecycle events
CREATE TABLE IF NOT EXISTS consent_audit_log (
  id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
  consent_record_id uuid,
  subject_user_id uuid NOT NULL,
  action text NOT NULL CHECK (action IN ('INSERT', 'UPDATE', 'DELETE', 'BLOCKED_UPDATE', 'BLOCKED_DELETE')),
  row_snapshot jsonb,
  block_reason text,
  actor_id uuid REFERENCES user_profiles(id) ON DELETE SET NULL,
  ip inet,
  user_agent text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE POLICY consent_audit_log_admin_read ON consent_audit_log
  FOR SELECT TO authenticated
  USING ((SELECT role FROM user_profiles WHERE id = auth.uid()) = 'admin');

CREATE INDEX IF NOT EXISTS consent_audit_log_subject_time_idx
  ON consent_audit_log(subject_user_id, created_at DESC);

CREATE INDEX IF NOT EXISTS consent_audit_log_action_idx
  ON consent_audit_log(action, created_at DESC);

-- consent_records INSERT-only enforcement trigger (defense-in-depth)
-- Even though RLS policies deny UPDATE/DELETE, this trigger raises an exception.
CREATE OR REPLACE FUNCTION public.consent_records_enforce_insert_only()
RETURNS TRIGGER AS $$
BEGIN
  INSERT INTO consent_audit_log (
    consent_record_id, subject_user_id, action, row_snapshot, block_reason,
    actor_id, ip, user_agent
  ) VALUES (
    COALESCE(NEW.id, OLD.id),
    COALESCE(NEW.subject_user_id, OLD.subject_user_id),
    CASE TG_OP WHEN 'UPDATE' THEN 'BLOCKED_UPDATE' WHEN 'DELETE' THEN 'BLOCKED_DELETE' ELSE TG_OP END,
    CASE WHEN TG_OP IN ('UPDATE', 'DELETE') THEN row_to_json(OLD)::jsonb ELSE NULL END,
    'consent_records is INSERT-only',
    auth.uid(),
    NULLIF(current_setting('request.header_x_forwarded_for', true), '')::inet,
    NULLIF(current_setting('request.header_user_agent', true), '')::text
  );

  IF TG_OP = 'UPDATE' THEN
    RAISE EXCEPTION 'consent_records is INSERT-only; UPDATE is not permitted';
  ELSIF TG_OP = 'DELETE' THEN
    RAISE EXCEPTION 'consent_records is INSERT-only; DELETE is not permitted';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS enforce_consent_insert_only ON consent_records;
CREATE TRIGGER enforce_consent_insert_only
  BEFORE UPDATE OR DELETE ON consent_records
  FOR EACH ROW EXECUTE FUNCTION public.consent_records_enforce_insert_only();

-- consent_records audit trigger (log ALL inserts)
CREATE OR REPLACE FUNCTION public.consent_records_audit_trigger()
RETURNS TRIGGER AS $$
BEGIN
  INSERT INTO consent_audit_log (
    consent_record_id, subject_user_id, action, row_snapshot, actor_id, ip, user_agent
  ) VALUES (
    NEW.id, NEW.subject_user_id, 'INSERT', row_to_json(NEW)::jsonb,
    auth.uid(),
    NULLIF(current_setting('request.header_x_forwarded_for', true), '')::inet,
    NULLIF(current_setting('request.header_user_agent', true), '')::text
  );
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS audit_consent_record_insert ON consent_records;
CREATE TRIGGER audit_consent_record_insert
  AFTER INSERT ON consent_records FOR EACH ROW
  EXECUTE FUNCTION public.consent_records_audit_trigger();

GRANT SELECT, INSERT ON consent_audit_log TO service_role;
GRANT USAGE ON ALL SEQUENCES IN SCHEMA public TO service_role;

COMMIT;