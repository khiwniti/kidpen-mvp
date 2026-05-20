# Runbook: RLS Denial Wave Response

## Trigger

**Grafana Alert**: `rls_denial_rate > 1% for 5 minutes`

## Severity

**P2** - Potential data access issues for users

## What is RLS?

Row Level Security (RLS) policies in Supabase control which rows users can access.
Denials mean a user is being blocked from data they should legitimately access.

## Response Timeline

### 0-5 Minutes: Confirm & Identify

1. **Check RLS dashboard**
   ```bash
   open http://grafana.kidpen.space/d/error-rate
   # Look at "RLS Denial Rate" panel
   ```

2. **Identify affected tables**
   ```sql
   -- Check denial rate by table
   SELECT
     schemaname,
     tablename,
     policyname,
     cmd,
     count(*)
   FROM pg_stat_rls_policies
   GROUP BY schemaname, tablename, policyname, cmd;
   ```

3. **Check recent deployments**
   ```bash
   # Check if new RLS policies were added
   git log --oneline -10 -- "supabase/migrations/*"

   # Check RLS policy definitions
   psql $DATABASE_URL -c "SELECT schemaname, tablename, policyname, cmd, qual FROM pg_policies WHERE policyname != 'authenticated_user_policy';"
   ```

### 5-15 Minutes: Diagnose

1. **Common causes**

   a. **New migration added restrictive policy**
   ```sql
   -- Find recently added policies
   SELECT policy_name, table_name, cmd
   FROM information_schema.routine_usage
   WHERE routine_name LIKE '%rls%'
   ORDER BY last_used DESC;
   ```

   b. **User role change without policy update**
   ```sql
   -- Check user roles
   SELECT id, email, role, org_id
   FROM users
   WHERE id = '<affected_user_id>';
   ```

   c. **RLS policy referencing stale data**
   ```sql
   -- Check if org relationship is correct
   SELECT s.id, s.org_id, o.id as actual_org_id
   FROM students s
   JOIN organizations o ON o.id = s.org_id
   WHERE s.id = '<affected_student_id>';
   ```

2. **Test specific denials**
   ```sql
   -- As admin, test what user can see
   SET ROLE authenticated;
   SET request.jwt.claim_id = '<user_id>';

   -- Try the failing query
   SELECT * FROM student_interactions WHERE student_id = '<student_id>';
   ```

### 15-30 Minutes: Fix

#### Option A: Rollback problematic migration
```bash
# Revert the migration
npx supabase db reset --linked --backup

# Or manually disable policy temporarily
psql $DATABASE_URL -c "ALTER TABLE <table> DISABLE ROW LEVEL SECURITY;"
```

#### Option B: Fix the policy
```sql
-- Analyze the failing policy
SELECT policyname, cmd, qual, with_check
FROM pg_policies
WHERE tablename = '<affected_table>';

-- Fix policy (example: add org check)
CREATE OR REPLACE POLICY "user_student_interactions"
ON student_interactions
FOR ALL
TO authenticated
USING (
  student_id IN (
    SELECT id FROM students
    WHERE org_id = (
      SELECT org_id FROM users WHERE id = request.jwt.claim('sub')
    )
  )
);
```

#### Option C: Add missing index
```sql
-- RLS denials can be slow without indexes
CREATE INDEX CONCURRENTLY idx_student_interactions_student_id
ON student_interactions(student_id);
```

### 30-60 Minutes: Verify & Document

1. **Verify fix**
   ```sql
   -- Check denial rate drops
   SELECT
     time,
     sum(rate) as denial_rate
   FROM prometheus_metric
   WHERE name = 'supabase_rls_denial_total'
   GROUP BY time
   ORDER BY time DESC
   LIMIT 10;
   ```

2. **Re-enable RLS if disabled**
   ```sql
   ALTER TABLE <table> ENABLE ROW LEVEL SECURITY;
   ```

3. **Document incident**
   ```
   Incident: RLS Denial Wave
   Time: <timestamp>
   Tables affected: <list>
   Root Cause: <migration/policy issue>
   Resolution: <steps taken>
   ```

## Common Patterns

| Pattern | Cause | Fix |
|---------|-------|-----|
| After migration | New restrictive policy | Review policy with_check |
| Single user | Corrupted role | Reset user role |
| All users on table | Missing index or broken policy | Add index/fix policy |
| Gradual increase | Data drift | Check org relationships |

## Prevention

1. Test RLS policies with real data before deploy
2. Add indexes on frequently-filtered columns
3. Monitor RLS denial rate in dashboard
4. Document org relationships in code

## Contacts

- **Database**: @db-team
- **On-call**: @oncall
- **Backend**: @backend-team