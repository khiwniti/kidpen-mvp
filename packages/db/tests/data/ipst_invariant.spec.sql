-- packages/db/tests/data/ipst_invariant.spec.sql
-- pgtap test: Assert every row in knowledge_components has non-null ipst_standard_code
-- Run in CI on every migration

BEGIN;

-- Create the test
SELECT plan(2);

-- Test 1: knowledge_components table exists
SELECT ok(
  EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'public'
    AND table_name = 'knowledge_components'
  ),
  'knowledge_components table exists'
);

-- Test 2: All knowledge_components have non-null ipst_standard_code
SELECT is(
  (SELECT COUNT(*) FROM knowledge_components WHERE ipst_standard_code IS NULL),
  0::bigint,
  'All knowledge_components have non-null ipst_standard_code'
);

-- Additional invariant: ipst_standard_code should not be empty string
SELECT is(
  (SELECT COUNT(*) FROM knowledge_components WHERE ipst_standard_code = ''),
  0::bigint,
  'No knowledge_components have empty ipst_standard_code'
);

-- Additional invariant: ipst_standard_code should match expected pattern
-- Pattern: [A-Z]{1,2}[0-9]+\.[0-9]+ (e.g., M1.1, P2.3)
SELECT is(
  (SELECT COUNT(*) FROM knowledge_components
   WHERE ipst_standard_code !~ '^[A-Z]{1,2}[0-9]+\.[0-9]+$'),
  0::bigint,
  'All ipst_standard_codes match expected pattern [A-Z]{1,2}[0-9]+\.[0-9]+'
);

-- Report all failures
SELECT * FROM finish();

ROLLBACK;