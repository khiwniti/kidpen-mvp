# Runbook: SLO Breach Response

## Trigger

**Grafana Alert**: `first_token_p95 > 1.5s for 5 minutes`
**PagerDuty**: SLO breach notification to on-call

## Severity

**P1** - Degraded user experience, learning disruption

## Response Timeline

### 0-5 Minutes: Acknowledge & Assess

1. **Acknowledge the alert**
   ```bash
   # Acknowledge in PagerDuty
   pd incident ack <incident_id>

   # Post in #incidents Slack
   /incident ack "Investigating SLO breach"
   ```

2. **Check current state**
   ```bash
   # View real-time metrics
   open http://grafana.kidpen.space/d/slo-compliance

   # Check if breach is still active
   kubectl top pods -n production | head -20
   ```

3. **Identify affected regions**
   - Check if latency is global or regional
   - Check if specific model providers are affected

### 5-10 Minutes: Diagnose

1. **Check LLM provider status**
   ```bash
   # Check liteLLM proxy logs
   kubectl logs -n ml -l app=liteLLM --tail=100 | grep -E "(error|timeout|latency)"

   # Check provider-specific metrics
   open http://grafana.kidpen.space/d/mcp-latency
   ```

2. **Check database latency**
   ```sql
   -- Check active connections
   SELECT count(*), state FROM pg_stat_activity GROUP BY state;

   -- Check slow queries
   SELECT query, calls, total_time, mean_time
   FROM pg_stat_statements
   ORDER BY mean_time DESC LIMIT 10;
   ```

3. **Check Redis health**
   ```bash
   redis-cli -h redis.production info stats | grep -E "(cmd|evicted|blocked)"
   ```

4. **Check MCP service health**
   ```bash
   curl http://math-validator:7001/health
   curl http://pybkt-mastery:7002/health
   curl http://safety-mod:7003/health
   ```

### 10-20 Minutes: Mitigate

#### If LLM Provider Issue
```bash
# Check fallback model availability
curl -X POST http://api:8000/v1/admin/models/fallback-status

# Force fallback model
curl -X POST http://api:8000/v1/admin/models/switch \
  -H "Authorization: Bearer $ADMIN_KEY" \
  -d '{"target_model": "gemini-2.5-flash"}'
```

#### If Database Issue
```bash
# Increase connection pool
kubectl patch deployment/api -p '{"spec":{"template":{"spec":{"containers":[{"name":"api","env":[{"name":"DB_POOL_SIZE","value":"20"}]}]}}}}'

# Kill idle connections
psql $DATABASE_URL -c "SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE state = 'idle' AND query_start < now() - interval '5 minutes';"
```

#### If Redis Issue
```bash
# Check memory
redis-cli -h redis.production info memory | grep used

# If memory pressure, evict old keys
redis-cli -h redis.production MEMORY PURGE

# Or restart if needed
kubectl rollout restart deployment/redis -n cache
```

#### If MCP Service Down
```bash
# Restart affected service
kubectl rollout restart deployment/math-validator -n ml
kubectl rollout restart deployment/pybkt-mastery -n ml
```

### 20-30 Minutes: Resolve & Document

1. **Verify SLO restored**
   ```bash
   # Monitor for 2 minutes
   watch -n 5 'curl -s http://api:8000/metrics | grep first_token'
   ```

2. **Clear alert**
   - Mark resolved in Grafana
   - Mark resolved in PagerDuty

3. **Document incident**
   ```
   Incident: SLO Breach - First Token Latency
   Time: <timestamp>
   Duration: <X> minutes
   Root Cause: <identified cause>
   Resolution: <steps taken>
   Action Items: <follow-up tasks>
   ```

## Common Causes & Fixes

| Cause | Symptoms | Fix |
|-------|----------|-----|
| LLM provider slow | p95 > 2s, increasing | Switch fallback model |
| DB connection pool | Timeout errors | Increase pool, kill idle |
| Redis memory | Latency spike | Evict old keys, restart |
| MCP service crash | Health check fails | Restart service |
| Network partition | All services slow | Check VPC routing |

## Escalation

After 30 minutes unresolved:
1. Escalate to engineering lead
2. Consider enabling degraded mode UI
3. Notify partner schools if impact > 15 minutes

## Contacts

- **On-call**: [PagerDuty schedule]
- **Infrastructure**: @infra-team
- **Database**: @db-team
- **LLM Provider**: support@anthropic.com / support@google.com