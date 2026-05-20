-- packages/db/tests/data/seed_math_m1_m3.spec.sql
-- pgTAP tests for Math KC seed data (migration 0008)
-- These tests validate that after running db:seed, >= 20 IPST-aligned Math KCs
-- exist with all required components for grade levels 7-9 (ม.1–ม.3).

\i ../setup.sql

BEGIN;

SELECT plan(8);

--------------------------------------------------------------------------------
-- Test 1: At least 20 Math KCs exist (ม.1–ม.3, grade_level 7–9)
--------------------------------------------------------------------------------
SELECT is(
  GREATEST(
    (SELECT count(*) FROM knowledge_components kc
       JOIN courses c ON c.id = kc.course_id
       WHERE c.subject = 'math' AND kc.grade_level BETWEEN 7 AND 9),
    0
  ),
  20::bigint,
  'T051-01: At least 20 Math KCs exist for grade levels 7-9 (ม.1–ม.3)'
);

--------------------------------------------------------------------------------
-- Test 2: All Math KCs have non-null ipst_standard_code
--------------------------------------------------------------------------------
SELECT is(
  (SELECT count(*) FROM knowledge_components kc
     JOIN courses c ON c.id = kc.course_id
     WHERE c.subject = 'math'
       AND kc.grade_level BETWEEN 7 AND 9
       AND kc.ipst_standard_code IS NULL),
  0::bigint,
  'T051-02: All Math KCs have non-null ipst_standard_code'
);

--------------------------------------------------------------------------------
-- Test 3: All Math KCs have non-empty ipst_standard_code
--------------------------------------------------------------------------------
SELECT is(
  (SELECT count(*) FROM knowledge_components kc
     JOIN courses c ON c.id = kc.course_id
     WHERE c.subject = 'math'
       AND kc.grade_level BETWEEN 7 AND 9
       AND kc.ipst_standard_code = ''),
  0::bigint,
  'T051-03: All Math KCs have non-empty ipst_standard_code'
);

--------------------------------------------------------------------------------
-- Test 4: All Math KCs have valid BKT params (all four params between 0 and 1)
--------------------------------------------------------------------------------
SELECT is(
  (SELECT count(*) FROM knowledge_components kc
     JOIN courses c ON c.id = kc.course_id
     WHERE c.subject = 'math'
       AND kc.grade_level BETWEEN 7 AND 9
       AND (
         (kc.bkt_params->>'prior')::numeric < 0
         OR (kc.bkt_params->>'prior')::numeric > 1
         OR (kc.bkt_params->>'learn')::numeric < 0
         OR (kc.bkt_params->>'learn')::numeric > 1
         OR (kc.bkt_params->>'slip')::numeric < 0
         OR (kc.bkt_params->>'slip')::numeric > 1
         OR (kc.bkt_params->>'guess')::numeric < 0
         OR (kc.bkt_params->>'guess')::numeric > 1
       )),
  0::bigint,
  'T051-04: All Math KCs have BKT params (prior, learn, slip, guess) in range [0, 1]'
);

--------------------------------------------------------------------------------
-- Test 5: All Math KCs have at least 1 lesson_template
--------------------------------------------------------------------------------
SELECT is(
  (SELECT count(*) FROM knowledge_components kc
     JOIN courses c ON c.id = kc.course_id
     LEFT JOIN lesson_templates lt ON lt.kc_id = kc.id
     WHERE c.subject = 'math'
       AND kc.grade_level BETWEEN 7 AND 9
     GROUP BY kc.id
     HAVING count(lt.id) < 1),
  0::bigint,
  'T051-05: All Math KCs have at least 1 lesson_template'
);

--------------------------------------------------------------------------------
-- Test 6: All Math KCs have at least 1 quiz_item
--------------------------------------------------------------------------------
SELECT is(
  (SELECT count(*) FROM knowledge_components kc
     JOIN courses c ON c.id = kc.course_id
     LEFT JOIN quiz_items qi ON qi.kc_id = kc.id
     WHERE c.subject = 'math'
       AND kc.grade_level BETWEEN 7 AND 9
     GROUP BY kc.id
     HAVING count(qi.id) < 1),
  0::bigint,
  'T051-06: All Math KCs have at least 1 quiz_item'
);

--------------------------------------------------------------------------------
-- Test 7: IPST standard codes follow expected prefix pattern (M1, M2, M3)
-- M1.x = grade 7 (ม.1), M2.x = grade 8 (ม.2), M3.x = grade 9 (ม.3)
--------------------------------------------------------------------------------
SELECT is(
  (SELECT count(*) FROM knowledge_components kc
     JOIN courses c ON c.id = kc.course_id
     WHERE c.subject = 'math'
       AND kc.grade_level BETWEEN 7 AND 9
       AND kc.ipst_standard_code !~ '^M[123]\.[0-9]+$'),
  0::bigint,
  'T051-07: All Math KCs have IPST codes matching pattern M1.x / M2.x / M3.x'
);

--------------------------------------------------------------------------------
-- Test 8: Each grade level (7, 8, 9) has at least 5 Math KCs
-- This ensures balanced distribution across ม.1, ม.2, ม.3
--------------------------------------------------------------------------------
SELECT is(
  (SELECT count(*) FROM (
    SELECT kc.grade_level
    FROM knowledge_components kc
      JOIN courses c ON c.id = kc.course_id
    WHERE c.subject = 'math'
      AND kc.grade_level BETWEEN 7 AND 9
    GROUP BY kc.grade_level
    HAVING count(*) < 5
  ) AS underfilled_grades),
  0::bigint,
  'T051-08: Each grade level (7, 8, 9) has at least 5 Math KCs'
);

SELECT * FROM finish();

ROLLBACK;