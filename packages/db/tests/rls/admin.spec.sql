-- packages/db/tests/rls/admin.spec.sql
\i ./setup.sql

BEGIN;
SELECT plan(2);

INSERT INTO schools(id, name_th) VALUES ('10000000-0000-0000-0000-000000000001', 'โรงเรียนทดสอบ')
ON CONFLICT (id) DO NOTHING;

INSERT INTO user_profiles(id, role, school_id, display_name, locale, birth_year, grade_level, account_status)
VALUES
  ('00000000-0000-0000-0000-000000000004', 'admin', '10000000-0000-0000-0000-000000000001', 'Admin A', 'th', 1980, NULL, 'active'),
  ('00000000-0000-0000-0000-000000000001', 'student', '10000000-0000-0000-0000-000000000001', 'Student A', 'th', 2012, 8, 'active')
ON CONFLICT (id) DO NOTHING;

SELECT test.set_auth('00000000-0000-0000-0000-000000000004', 'authenticated');

-- T019 expectation: admin reads succeed AND insert a row in auth_audit_log via trigger.
SELECT is(
  (SELECT count(*) FROM user_profiles),
  2::bigint,
  'admin can read user_profiles'
);

SELECT ok(
  (SELECT count(*) FROM auth_audit_log) >= 1,
  'admin read is audit-logged (trigger required)'
);

SELECT * FROM finish();
ROLLBACK;
