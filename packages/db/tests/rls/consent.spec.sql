-- packages/db/tests/rls/consent.spec.sql
\i ./setup.sql

BEGIN;
SELECT plan(3);

INSERT INTO schools(id, name_th) VALUES ('10000000-0000-0000-0000-000000000001', 'โรงเรียนทดสอบ')
ON CONFLICT (id) DO NOTHING;

INSERT INTO user_profiles(id, role, school_id, display_name, locale, birth_year, grade_level, account_status)
VALUES ('00000000-0000-0000-0000-000000000001', 'student', '10000000-0000-0000-0000-000000000001', 'Student A', 'th', 2012, 8, 'active')
ON CONFLICT (id) DO NOTHING;

-- Insert should be allowed (subject or service role will insert via API later)
INSERT INTO consent_records(subject_user_id, action, scope)
VALUES ('00000000-0000-0000-0000-000000000001', 'granted', '{}'::jsonb);

-- T020 expectation: consent_records is INSERT-only (UPDATE/DELETE denied)
SELECT throws_ok(
  $$UPDATE consent_records SET action='revoked' WHERE subject_user_id='00000000-0000-0000-0000-000000000001';$$,
  '42501',
  'permission denied',
  'UPDATE should be denied (insert-only)'
);

SELECT throws_ok(
  $$DELETE FROM consent_records WHERE subject_user_id='00000000-0000-0000-0000-000000000001';$$,
  '42501',
  'permission denied',
  'DELETE should be denied (insert-only)'
);

-- T020 expectation: trigger populates prev_hash chaining
SELECT ok(
  (SELECT prev_hash IS NOT NULL FROM consent_records ORDER BY created_at DESC LIMIT 1),
  'prev_hash should be auto-populated'
);

SELECT * FROM finish();
ROLLBACK;
