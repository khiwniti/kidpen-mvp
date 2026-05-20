-- packages/db/migrations/0005_safety_log.sql
-- Safety events table enhancements and safety review workflow.
-- Builds on safety_events table from 0001_init_schema.sql.

BEGIN;

-- safety_reviews: tracks reviewer decisions on safety events
CREATE TABLE IF NOT EXISTS safety_reviews (
  id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
  event_id uuid NOT NULL REFERENCES safety_events(id) ON DELETE CASCADE,
  reviewer_id uuid NOT NULL REFERENCES user_profiles(id) ON DELETE RESTRICT,
  decision text NOT NULL CHECK (decision IN ('dismissed', 'escalated', 'false_positive', 'requires_follow_up')),
  notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT safety_reviews_reviewer_event_unique UNIQUE (reviewer_id, event_id)
);

CREATE INDEX IF NOT EXISTS safety_reviews_event_idx ON safety_reviews(event_id);
CREATE INDEX IF NOT EXISTS safety_reviews_reviewer_idx ON safety_reviews(reviewer_id);

-- Additional indexes on safety_events for queue queries
CREATE INDEX IF NOT EXISTS safety_events_teacher_queue_idx
  ON safety_events (student_id, severity DESC, created_at ASC) WHERE status = 'open';

CREATE INDEX IF NOT EXISTS safety_events_category_severity_idx
  ON safety_events (category, severity DESC, created_at DESC);

CREATE INDEX IF NOT EXISTS safety_events_open_created_idx
  ON safety_events (status, created_at DESC) WHERE status = 'open';

-- Teacher-facing view: escalated events only
CREATE OR REPLACE VIEW v_safety_escalated_events AS
SELECT
  se.id AS event_id, se.student_id, se.category, se.severity, se.reason,
  se.status, se.created_at, sr.decision AS review_decision,
  sr.notes AS review_notes, sr.reviewer_id,
  reviewer.display_name AS reviewer_name, up.display_name AS student_name, up.grade_level AS student_grade
FROM safety_events se
JOIN user_profiles up ON up.id = se.student_id
LEFT JOIN safety_reviews sr ON sr.event_id = se.id
LEFT JOIN user_profiles reviewer ON reviewer.id = sr.reviewer_id
WHERE se.status = 'escalated' OR sr.decision IN ('escalated', 'requires_follow_up');

-- Helper function: escalate a safety event (RLS-safe)
CREATE OR REPLACE FUNCTION public.escalate_safety_event(p_event_id uuid, p_reason text DEFAULT NULL)
RETURNS safety_events AS $$
DECLARE v_event safety_events; v_student_id uuid; v_is_authorized boolean;
BEGIN
  SELECT * INTO v_event FROM safety_events WHERE id = p_event_id;
  IF v_event.id IS NULL THEN RAISE EXCEPTION 'Safety event not found'; END IF;
  v_student_id := v_event.student_id;
  SELECT public.is_teacher_of_student(v_student_id) INTO v_is_authorized;
  IF NOT v_is_authorized THEN RAISE EXCEPTION 'Not authorized to escalate this event'; END IF;
  UPDATE safety_events SET status = 'escalated' WHERE id = p_event_id RETURNING * INTO v_event;
  RETURN v_event;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Helper function: get safety queue for current teacher
CREATE OR REPLACE FUNCTION public.get_teacher_safety_queue()
RETURNS TABLE (event_id uuid, student_id uuid, student_name text, category text,
  severity int, reason text, created_at timestamptz, status text) AS $$
BEGIN
  RETURN QUERY
  SELECT se.id, se.student_id, up.display_name AS student_name, se.category,
    se.severity, se.reason, se.created_at, se.status
  FROM safety_events se
  JOIN user_profiles up ON up.id = se.student_id
  WHERE se.status = 'open' AND public.is_teacher_of_student(se.student_id)
  ORDER BY se.severity DESC, se.created_at ASC;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- RLS policies for safety_reviews
ALTER TABLE safety_reviews ENABLE ROW LEVEL SECURITY;

CREATE POLICY safety_reviews_teacher_insert ON safety_reviews
  FOR INSERT TO authenticated WITH CHECK (
    (SELECT role FROM user_profiles WHERE id = auth.uid()) = 'teacher'
    AND public.is_teacher_of_student((SELECT student_id FROM safety_events WHERE id = event_id))
  );

CREATE POLICY safety_reviews_teacher_read_own ON safety_reviews
  FOR SELECT TO authenticated USING (
    (SELECT role FROM user_profiles WHERE id = auth.uid()) = 'teacher' AND reviewer_id = auth.uid()
  );

CREATE POLICY safety_reviews_teacher_read_events ON safety_reviews
  FOR SELECT TO authenticated USING (
    (SELECT role FROM user_profiles WHERE id = auth.uid()) = 'teacher'
    AND public.is_teacher_of_student((SELECT student_id FROM safety_events WHERE id = event_id))
  );

CREATE POLICY safety_reviews_teacher_update_own ON safety_reviews
  FOR UPDATE TO authenticated USING (
    (SELECT role FROM user_profiles WHERE id = auth.uid()) = 'teacher' AND reviewer_id = auth.uid()
  );

GRANT SELECT ON v_safety_escalated_events TO authenticated;
GRANT EXECUTE ON FUNCTION public.escalate_safety_event TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_teacher_safety_queue TO authenticated;
GRANT SELECT, INSERT, UPDATE ON safety_reviews TO service_role;
GRANT USAGE ON ALL SEQUENCES IN SCHEMA public TO service_role;

COMMIT;