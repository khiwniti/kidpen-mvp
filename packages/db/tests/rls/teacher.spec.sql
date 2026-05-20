-- packages/db/tests/rls/teacher.spec.sql
\i ./setup.sql

BEGIN;
SELECT plan(4);

-- Seed school + teacher + 2 students + class mapping
INSERT INTO schools(id, name_th) VALUES ('10000000-0000-0000-0000-000000000001', 'โรงเรียนทดสอบ')
ON CONFLICT (id) DO NOTHING;

INSERT INTO user_profiles(id, role, school_id, display_name, locale, birth_year, grade_level, account_status)
VALUES
  ('00000000-0000-0000-0000-000000000003', 'teacher', '10000000-0000-0000-0000-000000000001', 'Teacher A', 'th', 1990, NULL, 'active'),
  ('00000000-0000-0000-0000-000000000001', 'student', '10000000-0000-0000-0000-000000000001', 'Student A', 'th', 2012, 8, 'active'),
  ('00000000-0000-0000-0000-000000000002', 'student', '10000000-0000-0000-0000-000000000001', 'Student B', 'th', 2012, 8, 'active')
ON CONFLICT (id) DO NOTHING;

INSERT INTO classes(id, school_id, name_th, grade_level)
VALUES ('40000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000001', 'ม.2/1', 8)
ON CONFLICT (id) DO NOTHING;

INSERT INTO teacher_classes(teacher_id, class_id)
VALUES ('00000000-0000-0000-0000-000000000003', '40000000-0000-0000-0000-000000000001')
ON CONFLICT DO NOTHING;

INSERT INTO student_classes(student_id, class_id)
VALUES ('00000000-0000-0000-0000-000000000001', '40000000-0000-0000-0000-000000000001')
ON CONFLICT DO NOTHING;

-- curriculum + mastery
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

-- Interactions: teacher must NOT see tutor_response_md unless escalated
INSERT INTO student_interactions(id, student_id, kc_id, student_message_redacted, tutor_response_md, escalated_safety_event_id)
VALUES
  ('50000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000001', '30000000-0000-0000-0000-000000000001', 'hi', 'SECRET_RESPONSE', NULL)
ON CONFLICT (id) DO NOTHING;

SELECT test.set_auth('00000000-0000-0000-0000-000000000003', 'authenticated');

SELECT is(
  (SELECT count(*) FROM student_kc_mastery),
  1::bigint,
  'teacher can read mastery rows of students in own classes only'
);

SELECT is(
  (SELECT count(*) FROM student_interactions WHERE tutor_response_md IS NOT NULL),
  0::bigint,
  'teacher cannot read raw tutor_response_md unless escalated'
);

-- Negative: teacher should not be able to see mastery for Student B (not in class)
SELECT is(
  (SELECT count(*) FROM student_kc_mastery WHERE student_id = '00000000-0000-0000-0000-000000000002'),
  0::bigint,
  'teacher cannot read mastery rows for students not in own classes'
);

SELECT is(
  (SELECT count(*) FROM user_profiles WHERE role = 'student'),
  1::bigint,
  'teacher can only see students in own classes'
);

SELECT * FROM finish();
ROLLBACK;
