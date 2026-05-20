# Runbook: DSR Deletion Job Failure

## Trigger

**Grafana Alert**: `dsr_job_failure == 1`
**Sentry Issue**: `DSR deletion job failed`
**Manual Check**: Pending DSRs older than SLA

## Severity

**P1** - Compliance risk if deletions not completed

## What is DSR?

Data Subject Request (DSR) - requests from parents/students to delete their data.
Under PDPA, we must complete deletions within 30 days.

## Response Timeline

### 0-5 Minutes: Assess Impact

1. **Check DSR dashboard**
   ```bash
   open http://grafana.kidpen.space/d/dsr-status
   ```

2. **Identify failed jobs**
   ```sql
   -- Check job status
   SELECT
     id,
     request_type,
     status,
     error_message,
     created_at,
     updated_at,
     attempts
   FROM dsr_requests
   WHERE status = 'failed'
      OR (status = 'processing' AND updated_at < NOW() - INTERVAL '1 hour')
   ORDER BY created_at DESC;
   ```

3. **Check worker logs**
   ```bash
   kubectl logs -n workers -l app=dsr-worker --since=30m | grep -E "(ERROR|failed|exception)"
   ```

### 5-15 Minutes: Diagnose

1. **Identify failure type**

   a. **Database constraint violation**
   ```sql
   -- Try manual deletion to see error
   DO $$
   BEGIN
     DELETE FROM student_interactions
     WHERE student_id = '<student_id>';
   EXCEPTION WHEN OTHERS THEN
     RAISE NOTICE 'Error: %', SQLERRM;
   END $$;
   ```

   b. **Cascade deletion failure**
   ```sql
   -- Check foreign key constraints
   SELECT
     tc.table_name,
     tc.constraint_name,
     tc.delete_rule
   FROM information_schema.table_constraints tc
   JOIN information_schema.tables t ON tc.table_name = t.table_name
   WHERE tc.constraint_type = 'FOREIGN KEY'
     AND t.table_schema = 'public';
   ```

   c. **External service timeout**
   ```bash
   # Check if Supabase Storage is accessible
   curl -I https://<project>.supabase.co/storage/v1/object/public
   ```

2. **Check job queue**
   ```bash
   # Check for stuck jobs
   psql $DATABASE_URL -c "
     SELECT COUNT(*) as stuck_jobs
     FROM dsr_requests
     WHERE status = 'processing'
       AND updated_at < NOW() - INTERVAL '30 minutes';
   "

   # Check retry count
   psql $DATABASE_URL -c "
     SELECT id, attempts, max_attempts, status
     FROM dsr_requests
     WHERE attempts >= max_attempts - 1;
   "
   ```

### 15-30 Minutes: Fix

#### Option A: Retry individual job
```bash
# Manually trigger retry via API
curl -X POST http://api:8000/v1/admin/dsr/<dsr_id>/retry \
  -H "Authorization: Bearer $ADMIN_KEY"
```

#### Option B: Reset and reprocess
```sql
-- Reset job status
UPDATE dsr_requests
SET status = 'pending',
    attempts = 0,
    error_message = NULL,
    updated_at = NOW()
WHERE id = '<dsr_id>'
  AND attempts < max_attempts;

-- Re-queue
SELECT enqueue_dsr_processing('<dsr_id>');
```

#### Option C: Fix underlying data issue
```sql
-- Find blocking records
SELECT
  'student_interactions' as table_name,
  COUNT(*) as count
FROM student_interactions si
WHERE si.student_id = '<student_id>'
GROUP BY 'student_interactions'

UNION ALL

SELECT
  'cached_responses' as table_name,
  COUNT(*) as count
FROM cached_responses cr
WHERE cr.student_id = '<student_id>'
GROUP BY 'cached_responses';

-- Delete specific blocking records
DELETE FROM student_interactions WHERE student_id = '<student_id>';
DELETE FROM cached_responses WHERE student_id = '<student_id>';
```

#### Option D: Partial deletion if full fails
```sql
-- For severe cases, anonymize instead of delete
UPDATE students
SET
  name = 'DELETED',
  email = 'deleted_' || id || '@anonymized.local',
  phone = NULL,
  deleted_at = NOW()
WHERE id = '<student_id>';
```

### 30-60 Minutes: Verify Completion

1. **Check deletion completion**
   ```sql
   -- Verify student data deleted
   SELECT
     'students' as table_name,
     COUNT(*) as remaining
   FROM students WHERE id = '<student_id>'

   UNION ALL

   SELECT
     'student_interactions' as table_name,
     COUNT(*) as remaining
   FROM student_interactions WHERE student_id = '<student_id>';
   ```

2. **Update DSR status**
   ```sql
   UPDATE dsr_requests
   SET status = 'completed',
       completed_at = NOW(),
       updated_at = NOW()
   WHERE id = '<dsr_id>';
   ```

3. **Send completion notification**
   ```bash
   # Notify requester
   curl -X POST http://api:8000/v1/admin/dsr/<dsr_id>/notify-completion \
     -H "Authorization: Bearer $ADMIN_KEY"
   ```

## DSR Workflow

```
Request Received
      ↓
Validation (24h)
      ↓
Processing (7 days max)
  ├── Delete student_interactions
  ├── Delete cached_responses
  ├── Delete student profile
  ├── Delete from auth.users
  └── Anonymize audit logs
      ↓
Completion Notification
```

## SLA Tracking

- **Validation**: 24 hours
- **Processing**: 7 days (extendable to 30 days max)
- **Completion**: Notify requester within 72 hours of completion

## Prevention

1. **Monitor job health**
   - Alert if processing > 24 hours
   - Alert if failure rate > 5%

2. **Set up dead letter queue**
   ```sql
   -- After 3 failures, move to manual review
   UPDATE dsr_requests
   SET status = 'manual_review_required',
       updated_at = NOW()
   WHERE attempts >= 3 AND status = 'failed';
   ```

3. **Weekly DSR audit**
   ```bash
   # Run weekly report
   psql $DATABASE_URL -c "
     SELECT
       status,
       COUNT(*) as count,
       MIN(created_at) as oldest,
       MAX(created_at) as newest
     FROM dsr_requests
     GROUP BY status;
   "
   ```

## Compliance Contacts

- **Data Protection Officer**: dpo@kidpen.space
- **Legal/Compliance**: @legal-team
- **On-call**: @oncall

## Emergency Escalation

If DSR backlog threatens SLA compliance:
1. Notify DPO immediately
2. Consider emergency processing batch
3. Document reason for delay
4. Notify affected requesters of delay