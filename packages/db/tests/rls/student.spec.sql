-- packages/db/tests/rls/student.spec.sql
\i ./setup.sql

BEGIN;
SELECT plan(8);

-- Seed minimal org + users
INSERT INTO schools(id, name_th) VALUES ('10000000-0000-0000-0000-000000000001', 'โรงเรียนทดสอบ')
ON CONFLICT (id) DO NOTHING;

INSERT INTO user_profiles(id, role, school_id, display_name, locale, birth_year, grade_level, account_status)
VALUES
  ('00000000-0000-0000-0000-000000000001', 'student', '10000000-0000-0000-0000-000000000001', 'Student A', 'th', 2012, 8, 'active'),
  ('00000000-0000-0000-0000-000000000002', 'student', '10000000-0000-0000-0000-000000000001', 'Student B', 'th', 2012, 8, 'active')
ON CONFLICT (id) DO NOTHING;

INSERT INTO courses(id, subject, grade_level, name_th)
VALUES ('20000000-0000-0000-0000-000000000001', 'math', 8, 'คณิต ม.2')
ON CONFLICT (id) DO NOTHING;

INSERT INTO knowledge_components(id, course_id, ipst_standard_code, name_th, grade_level)
VALUES ('30000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000001', 'M2.TEST.1', 'เซต (ทดสอบ)', 8)
ON CONFLICT (id) DO NOTHING;

INSERT INTO student_kc_mastery(student_id, kc_id, p_mastery)
VALUES
  ('00000000-0000-0000-0000-000000000001', '30000000-0000-0000-0000-000000000001', 0.2),
  ('00000000-0000-0000-0000-000000000002', '30000000-0000-0000-0000-000000000001', 0.8)
ON CONFLICT (student_id, kc_id) DO NOTHING;

-- Impersonate student_a
SELECT test.set_auth('00000000-0000-0000-0000-000000000001', 'authenticated');

-- Expectations per tasks.md T017 (these should FAIL until RLS is implemented)
SELECT is(
  (SELECT count(*) FROM user_profiles WHERE id = auth.uid()),
  1::bigint,
  'student can read own user_profiles row'
);

SELECT is(
  (SELECT count(*) FROM user_profiles),
  1::bigint,
  'student cannot read other students\' user_profiles rows'
);

SELECT is(
  (SELECT count(*) FROM student_kc_mastery WHERE student_id = auth.uid()),
  1::bigint,
  'student can read own mastery rows'
);

SELECT is(
  (SELECT count(*) FROM student_kc_mastery),
  1::bigint,
  'student cannot read other students\' mastery rows'
);

-- Interactions table
INSERT INTO student_interactions(student_id, kc_id, student_message_redacted, tutor_response_md)
VALUES
  ('00000000-0000-0000-0000-000000000001', '30000000-0000-0000-0000-000000000001', 'hi', 'hello'),
  ('00000000-0000-0000-0000-000000000002', '30000000-0000-0000-0000-000000000001', 'hi', 'hello')
ON CONFLICT DO NOTHING;

SELECT is(
  (SELECT count(*) FROM student_interactions WHERE student_id = auth.uid()),
  1::bigint,
  'student can read own interactions'
);

SELECT is(
  (SELECT count(*) FROM student_interactions),
  1::bigint,
  'student cannot read other students\' interactions'
);

-- Consent records: student cannot read other subjects\' consent records
INSERT INTO consent_records(subject_user_id, action, scope)
VALUES
  ('00000000-0000-0000-0000-000000000001', 'granted', '{}'::jsonb),
  ('00000000-0000-0000-0000-000000000002', 'granted', '{}'::jsonb)
ON CONFLICT DO NOTHING;

SELECT is(
  (SELECT count(*) FROM consent_records),
  1::bigint,
  'student cannot read other students\' consent records'
);

SELECT * FROM finish();
ROLLBACK;
