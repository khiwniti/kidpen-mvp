-- T103 - Teacher RLS pgtap Test
-- การทดสอบ: Teacher RLS policies - SELECT mastery of students in own class only
-- Test: Teacher RLS policies - SELECT mastery of students in own class only
--
-- This test validates Constitution Principle III (RLS security):
-- 1. Teacher can SELECT mastery of students in own class only
-- 2. Teacher CANNOT read raw tutor_response_md unless escalated_safety_event_id IS NOT NULL
-- 3. Teacher CANNOT see students outside their assigned classes (403 equivalent)
-- 4. Safety events scoped to teacher's students are visible
--
-- Synthetic data: 1 teacher, 2 students, 1 class
--
-- Run with: pg_tapergen -d your_test_db tests/rls/teacher_class.spec.sql

\i ./setup.sql

BEGIN;

SELECT plan(9);

-- =============================================================================
-- SETUP: Create test data (1 teacher, 2 students, 1 class)
-- =============================================================================

-- Create test school
INSERT INTO schools(id, name_th)
VALUES ('10000000-0000-0000-0000-000000000001', 'โรงเรียนทดสอบ US3')
ON CONFLICT (id) DO NOTHING;

-- Create teacher (in own class)
INSERT INTO user_profiles(id, role, school_id, display_name, locale, birth_year, account_status)
VALUES ('00000000-0000-0000-0000-000000000001', 'teacher', '10000000-0000-0000-0000-000000000001', 'Teacher US3', 'th', 1985, 'active')
ON CONFLICT (id) DO NOTHING;

-- Create Student A (IN teacher's class)
INSERT INTO user_profiles(id, role, school_id, display_name, locale, birth_year, grade_level, account_status)
VALUES ('00000000-0000-0000-0000-000000000002', 'student', '10000000-0000-0000-0000-000000000001', 'Student A US3', 'th', 2012, 8, 'active')
ON CONFLICT (id) DO NOTHING;

-- Create Student B (NOT in teacher's class - different class)
INSERT INTO user_profiles(id, role, school_id, display_name, locale, birth_year, grade_level, account_status)
VALUES ('00000000-0000-0000-0000-000000000003', 'student', '10000000-0000-0000-0000-000000000001', 'Student B US3', 'th', 2012, 8, 'active')
ON CONFLICT (id) DO NOTHING;

-- Create another teacher (Teacher B - not authenticated as)
INSERT INTO user_profiles(id, role, school_id, display_name, locale, birth_year, account_status)
VALUES ('00000000-0000-0000-0000-000000000004', 'teacher', '10000000-0000-0000-0000-000000000001', 'Teacher B US3', 'th', 1988, 'active')
ON CONFLICT (id) DO NOTHING;

-- Create Class 1 (Teacher A's class)
INSERT INTO classes(id, school_id, name_th, grade_level)
VALUES ('40000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000001', 'ม.2/1 (Teacher A)', 8)
ON CONFLICT (id) DO NOTHING;

-- Create Class 2 (NOT Teacher A's class)
INSERT INTO classes(id, school_id, name_th, grade_level)
VALUES ('40000000-0000-0000-0000-000000000002', '10000000-0000-0000-0000-000000000001', 'ม.2/2 (Teacher B only)', 8)
ON CONFLICT (id) DO NOTHING;

-- Teacher A teaches Class 1
INSERT INTO teacher_classes(teacher_id, class_id)
VALUES ('00000000-0000-0000-0000-000000000001', '40000000-0000-0000-0000-000000000001')
ON CONFLICT DO NOTHING;

-- Teacher B teaches Class 2
INSERT INTO teacher_classes(teacher_id, class_id)
VALUES ('00000000-0000-0000-0000-000000000004', '40000000-0000-0000-0000-000000000002')
ON CONFLICT DO NOTHING;

-- Student A is in Class 1 (Teacher A's class)
INSERT INTO student_classes(student_id, class_id)
VALUES ('00000000-0000-0000-0000-000000000002', '40000000-0000-0000-0000-000000000001')
ON CONFLICT DO NOTHING;

-- Student B is in Class 2 (Teacher B's class - NOT Teacher A's)
INSERT INTO student_classes(student_id, class_id)
VALUES ('00000000-0000-0000-0000-000000000003', '40000000-0000-0000-0000-000000000002')
ON CONFLICT DO NOTHING;

-- =============================================================================
-- SETUP: Curriculum data
-- =============================================================================

INSERT INTO courses(id, subject, grade_level, name_th)
VALUES ('20000000-0000-0000-0000-000000000001', 'math', 8, 'คณิต ม.2')
ON CONFLICT (id) DO NOTHING;

INSERT INTO knowledge_components(id, course_id, ipst_standard_code, name_th, grade_level)
VALUES ('30000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000001', 'M2.TEST.1', 'เซต (ทดสอบ US3)', 8)
ON CONFLICT (id) DO NOTHING;

-- =============================================================================
-- SETUP: Mastery data for both students
-- =============================================================================

INSERT INTO student_kc_mastery(student_id, kc_id, p_mastery, scaffolding_level)
VALUES
  ('00000000-0000-0000-0000-000000000002', '30000000-0000-0000-0000-000000000001', 0.35, 'Narrowing'),
  ('00000000-0000-0000-0000-000000000003', '30000000-0000-0000-0000-000000000001', 0.85, 'Challenge')
ON CONFLICT (student_id, kc_id) DO NOTHING;

-- =============================================================================
-- SETUP: Student interactions (some escalated, some not)
-- =============================================================================

-- Interaction 1: Student A's interaction NOT escalated (tutor_response_md should be HIDDEN from Teacher A)
INSERT INTO student_interactions(id, student_id, kc_id, student_message_redacted, tutor_response_md, escalated_safety_event_id)
VALUES ('50000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000002', '30000000-0000-0000-0000-000000000001', 'hi', 'SECRET_TUTOR_RESPONSE_NOT_ESCALATED', NULL)
ON CONFLICT (id) DO NOTHING;

-- Interaction 2: Student A's interaction ESCALATED (tutor_response_md should be VISIBLE to Teacher A)
INSERT INTO safety_events(id, student_id, category, severity, redacted_preview, status)
VALUES ('60000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000002', 'distress', 3, 'student seems upset', 'open')
ON CONFLICT (id) DO NOTHING;

INSERT INTO student_interactions(id, student_id, kc_id, student_message_redacted, tutor_response_md, escalated_safety_event_id)
VALUES ('50000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-000000000002', '30000000-0000-0000-0000-000000000001', 'I feel bad', 'TUTOR_RESPONSE_ESCALATED_VISIBLE', '60000000-0000-0000-0000-000000000001')
ON CONFLICT (id) DO NOTHING;

-- Interaction 3: Student B (NOT Teacher A's student) - should be INVISIBLE
INSERT INTO student_interactions(id, student_id, kc_id, student_message_redacted, tutor_response_md, escalated_safety_event_id)
VALUES ('50000000-0000-0000-0000-000000000003', '00000000-0000-0000-0000-000000000003', '30000000-0000-0000-0000-000000000001', 'hi from student B', 'SECRET_FROM_STUDENT_B', NULL)
ON CONFLICT (id) DO NOTHING;

-- =============================================================================
-- TEST T103-1: Teacher can read mastery of students in own class
-- =============================================================================

SELECT test.set_auth('00000000-0000-0000-0000-000000000001', 'authenticated');

SELECT is(
  (SELECT count(*) FROM student_kc_mastery WHERE student_id = '00000000-0000-0000-0000-000000000002'),
  1::bigint,
  'T103-1: Teacher A CAN read mastery row for Student A (in Teacher A''s class)'
);

-- =============================================================================
-- TEST T103-2: Teacher CANNOT read mastery of students outside own class
-- =============================================================================

SELECT is(
  (SELECT count(*) FROM student_kc_mastery WHERE student_id = '00000000-0000-0000-0000-000000000003'),
  0::bigint,
  'T103-2: Teacher A CANNOT read mastery row for Student B (NOT in Teacher A''s class)'
);

-- =============================================================================
-- TEST T103-3: Teacher CANNOT read raw tutor_response_md unless escalated
-- =============================================================================

SELECT is(
  (SELECT count(*) FROM student_interactions
   WHERE student_id = '00000000-0000-0000-0000-000000000002'
     AND tutor_response_md IS NOT NULL
     AND escalated_safety_event_id IS NULL),
  0::bigint,
  'T103-3: Teacher A CANNOT read raw tutor_response_md for non-escalated interaction'
);

-- =============================================================================
-- TEST T103-4: Teacher CAN read tutor_response_md WHEN escalated
-- =============================================================================

SELECT ok(
  (SELECT count(*) FROM student_interactions
   WHERE student_id = '00000000-0000-0000-0000-000000000002'
     AND tutor_response_md IS NOT NULL
     AND escalated_safety_event_id IS NOT NULL) = 1,
  'T103-4: Teacher A CAN read tutor_response_md when interaction is escalated'
);

-- =============================================================================
-- TEST T103-5: Safety events are visible for teacher's students
-- =============================================================================

SELECT ok(
  (SELECT count(*) FROM safety_events WHERE student_id = '00000000-0000-0000-0000-000000000002') >= 1,
  'T103-5: Teacher A CAN see safety events for their own students'
);

-- =============================================================================
-- TEST T103-6: Safety events are NOT visible for non-teacher's students
-- =============================================================================

SELECT is(
  (SELECT count(*) FROM safety_events WHERE student_id = '00000000-0000-0000-0000-000000000003'),
  0::bigint,
  'T103-6: Teacher A CANNOT see safety events for students not in their classes'
);

-- =============================================================================
-- TEST T103-7: Teacher can read user_profiles of students in their class
-- =============================================================================

SELECT is(
  (SELECT count(*) FROM user_profiles
   WHERE id = '00000000-0000-0000-0000-000000000002'
     AND role = 'student'),
  1::bigint,
  'T103-7: Teacher A CAN read user_profiles for students in their class'
);

-- =============================================================================
-- TEST T103-8: Teacher CANNOT read user_profiles of students outside their class
-- =============================================================================

SELECT is(
  (SELECT count(*) FROM user_profiles
   WHERE id = '00000000-0000-0000-0000-000000000003'
     AND role = 'student'),
  0::bigint,
  'T103-8: Teacher A CANNOT read user_profiles for students outside their class'
);

-- =============================================================================
-- TEST T103-9: Teacher classes table correctly scoped
-- =============================================================================

SELECT is(
  (SELECT count(*) FROM teacher_classes WHERE teacher_id = '00000000-0000-0000-0000-000000000001'),
  1::bigint,
  'T103-9: Teacher A should have exactly 1 class assignment'
);

-- =============================================================================
-- CLEANUP
-- =============================================================================

DELETE FROM student_interactions WHERE id LIKE '50000000-%';
DELETE FROM safety_events WHERE id LIKE '60000000-%';
DELETE FROM student_kc_mastery WHERE student_id LIKE '00000000-0000-0000-0000-00000000000%';
DELETE FROM student_classes WHERE student_id LIKE '00000000-0000-0000-0000-00000000000%';
DELETE FROM teacher_classes WHERE teacher_id IN ('00000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000004');
DELETE FROM classes WHERE id LIKE '40000000-%';
DELETE FROM knowledge_components WHERE id LIKE '30000000-%';
DELETE FROM courses WHERE id LIKE '20000000-%';
DELETE FROM user_profiles WHERE id LIKE '00000000-0000-0000-0000-00000000000%';
DELETE FROM schools WHERE id = '10000000-0000-0000-0000-000000000001';

SELECT * FROM finish();
ROLLBACK;