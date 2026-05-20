# Runbook: Cost Spike Response

## Trigger

**Grafana Alert**: `cost_rate > 1.5x 7-day average for 10 minutes`
**Grafana Alert**: `org_budget >= 80%`

## Severity

**P2** - Financial risk if not addressed

## Response Timeline

### 0-5 Minutes: Identify Source

1. **Check cost dashboard**
   ```bash
   open http://grafana.kidpen.space/d/llm-cost
   ```

2. **Identify top cost consumers**
   ```sql
   -- Top orgs by cost
   SELECT org_id, SUM(total_cost) as cost
   FROM cost_usage
   WHERE created_at >= NOW() - INTERVAL '1 hour'
   GROUP BY org_id
   ORDER BY cost DESC LIMIT 10;

   -- Top students by cost
   SELECT student_id, SUM(total_cost) as cost
   FROM cost_usage
   WHERE created_at >= NOW() - INTERVAL '1 hour'
   GROUP BY student_id
   ORDER BY cost DESC LIMIT 10;
   ```

3. **Check for anomalies**
   ```sql
   -- Sudden increase in requests per student
   SELECT student_id, COUNT(*), AVG(total_cost)
   FROM cost_usage
   WHERE created_at >= NOW() - INTERVAL '1 hour'
   GROUP BY student_id
   HAVING COUNT(*) > 100;
   ```

### 5-15 Minutes: Contain

1. **If org at 80%**
   ```bash
   # Review org budget status
   psql $DATABASE_URL -c "SELECT id, monthly_budget_limit, is_cost_blocked FROM organizations WHERE id = '<org_id>';"

   # No action needed yet - just monitor
   ```

2. **If org at 100%**
   ```bash
   # Verify block is active
   psql $DATABASE_URL -c "SELECT is_cost_blocked FROM organizations WHERE id = '<org_id>';"

   # Cost watchdog should auto-block, verify:
   curl http://api:8000/v1/admin/cost/status/<org_id>
   ```

3. **If unexpected spike (possible abuse)**
   ```sql
   -- Check for suspicious patterns
   SELECT
     student_id,
     COUNT(*) as request_count,
     SUM(total_cost) as total_cost,
     MAX(created_at) as last_request
   FROM cost_usage
   WHERE created_at >= NOW() - INTERVAL '30 minutes'
   GROUP BY student_id
   HAVING SUM(total_cost) > 100  -- threshold in THB
   ORDER BY total_cost DESC;
   ```

4. **Emergency actions for abuse**
   ```bash
   # Block student
   psql $DATABASE_URL -c "UPDATE students SET is_suspended = true WHERE id = '<student_id>';"

   # Block org temporarily
   psql $DATABASE_URL -c "UPDATE organizations SET is_cost_blocked = true WHERE id = '<org_id>';"
   ```

### 15-30 Minutes: Resolve

1. **Contact org if legitimate high usage**
   ```bash
   # Find org contact
   psql $DATABASE_URL -c "SELECT name, contact_email FROM organizations WHERE id = '<org_id>';"

   # Send notification email
   echo "การแจ้งเตือน: งบประมาณใกล้ถูกใช้หมด" | mail -s "Budget Alert" <email>
   ```

2. **Increase budget if legitimate**
   ```sql
   UPDATE organizations
   SET monthly_budget_limit = monthly_budget_limit * 2,
       updated_at = NOW()
   WHERE id = '<org_id>';
   ```

3. **Monitor cost watchdog**
   ```bash
   # Check watchdog is running
   kubectl get pods -n workers | grep cost-watchdog

   # View watchdog logs
   kubectl logs -n workers -l app=cost-watchdog --tail=50
   ```

## Root Causes & Prevention

| Cause | Symptoms | Prevention |
|-------|----------|------------|
| Organic growth | Gradual increase | Monthly budget reviews |
| Prompt abuse | Sudden spike per student | Rate limiting per student |
| Model inefficiency | High cost/token ratio | Prompt optimization |
| Loop requests | Repeated same KC | Request deduplication |

## Contacts

- **Billing**: @finance-team
- **On-call**: @oncall
- **Sales**: @sales-team (for budget increases)