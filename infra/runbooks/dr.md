# Disaster Recovery Runbook — kidpen.space MVP

**Document Date**: 2026-05-19  
**Version**: 1.0  
**RPO Target**: ≤ 5 minutes  
**RTO Target**: ≤ 30 minutes  

---

## 1. Overview

This runbook defines disaster recovery procedures for kidpen.space MVP infrastructure, including database PITR (Point-In-Time Recovery), service restoration, and post-incident procedures.

**RPO (Recovery Point Objective)**: ≤ 5 minutes — maximum acceptable data loss
**RTO (Recovery Time Objective)**: ≤ 30 minutes — maximum acceptable downtime

---

## 2. Infrastructure Components

### 2.1 Critical Components

| Component | Criticality | Backup Strategy | RTO |
|-----------|-------------|-----------------|-----|
| Supabase PostgreSQL | CRITICAL | PITR (WAL archiving) | 15 min |
| Redis (ElastiCache) | HIGH | AOF persistence | 10 min |
| MCP Services (ECS) | HIGH | Auto-scaling, multi-AZ | 5 min |
| Application Load Balancer | HIGH | AWS-managed | 2 min |
| S3 (static assets) | MEDIUM | Versioning, cross-region | 15 min |
| Frontend (CloudFront) | MEDIUM | Deploy from git | 5 min |

### 2.2 Dependencies

```
Internet → CloudFront → ALB → ECS (MCP Services)
                              ↓
                        Supabase (DB)
                              ↓
                        ElastiCache (Redis)
```

---

## 3. Database Disaster Recovery

### 3.1 Point-In-Time Recovery (PITR)

Supabase provides continuous WAL archiving enabling PITR to any point within the retention period.

**Prerequisites**:
- Supabase Pro plan (7-day PITR retention)
- WAL archiving enabled
- Backup configured in Supabase dashboard

### 3.2 PITR Restore Procedure

```bash
#!/bin/bash
# restore-pitr.sh - Point-in-time recovery procedure

set -e

# Configuration
SUPABASE_PROJECT_REF="your-project-ref"
TARGET_TIME="2026-05-19 14:30:00+07"  # Time in Thailand timezone
RESTORE_DB_NAME="kidpen_restore_$(date +%Y%m%d_%H%M%S)"

echo "=== PITR Restore Procedure ==="
echo "Target time: $TARGET_TIME"
echo "New database name: $RESTORE_DB_NAME"

# Step 1: Create pre-restore backup (latest state)
echo "[1/7] Creating pre-restore backup..."
# Use Supabase dashboard or CLI for this step
npx supabase db dump --db-url "postgresql://postgres:[PASSWORD]@db.[PROJECT].supabase.co:5432/postgres" \
  --file="pre_restore_backup_$(date +%Y%m%d_%H%M%S).sql"

# Step 2: Fork the database to target time
echo "[2/7] Forking database to target time..."
# This creates a new database instance at the specified time
# Note: Use Supabase dashboard or API for this operation
# POST /v1/projects/{ref}/database/restore
# {
#   "target_time": "2026-05-19T14:30:00Z"
# }

# Step 3: Verify restored data
echo "[3/7] Verifying restored data..."
# Connect to restored database and verify:
# - Row counts match expected values
# - Critical data (students, teachers, consent) present
# - Recent sessions captured

# Step 4: Run verification queries
echo "[4/7] Running verification queries..."
psql "$RESTORE_DB_URL" << 'EOF'
-- Check student count
SELECT COUNT(*) FROM students;

-- Check recent sessions (should be before target time)
SELECT COUNT(*) FROM sessions
WHERE created_at < '2026-05-19 14:30:00+07';

-- Check consent records
SELECT COUNT(*) FROM consent_records
WHERE consented_at < '2026-05-19 14:30:00+07';
EOF

# Step 5: Migrate to production
echo "[5/7] Migrating restored data to production..."
# This step depends on architecture:
# Option A: Switch DNS/repoint connection
# Option B: Replicate restored data to existing instance
# Option C: Promote restored instance

# Step 6: Verify application functionality
echo "[6/7] Verifying application functionality..."
# Run smoke tests against restored environment

# Step 7: Update DNS/switchover
echo "[7/7] Completing switchover..."
# Final DNS update if needed
# Notify stakeholders

echo "=== PITR Restore Complete ==="
```

### 3.3 PITR Verification Test

Run quarterly to verify backup integrity:

```bash
#!/bin/bash
# test-pitr.sh - Quarterly PITR verification test

set -e

echo "=== Quarterly PITR Test ==="
echo "Date: $(date)"
echo ""

# Create test data
echo "[1/5] Creating test data..."
TEST_EMAIL="pitr_test_$(date +%s)@test.kidpen.space"
# INSERT test student (will be deleted after test)

# Note current time
TEST_TIME=$(date -u +"%Y-%m-%d %H:%M:%S+00:00")
echo "Test time recorded: $TEST_TIME"

# Wait 60 seconds
echo "[2/5] Waiting 60 seconds..."
sleep 60

# Simulate disaster - delete test data
echo "[3/5] Simulating data loss..."
# DELETE test student (use with caution in test env!)

# Perform PITR restore to TEST_TIME
echo "[4/5] Performing PITR restore to: $TEST_TIME"
# ... (execute restore procedure)

# Verify test data recovered
echo "[5/5] Verifying data recovery..."
# SELECT * FROM students WHERE email = '$TEST_EMAIL'
# Should return the deleted record

# Cleanup
echo "Test complete. Cleanup test data."

echo "=== PITR Test Complete ==="
```

---

## 4. Redis (ElastiCache) Disaster Recovery

### 4.1 AOF Persistence

Redis is configured with AOF (Append-Only File) persistence for durability.

**Configuration** (Redis 7):
```
appendonly yes
appendfsync everysec
dir /var/lib/redis
```

### 4.2 Redis Recovery Procedure

```bash
#!/bin/bash
# redis-recovery.sh - Redis disaster recovery

set -e

echo "=== Redis Disaster Recovery ==="

# Step 1: Check Redis status
echo "[1/4] Checking Redis status..."
redis-cli ping
redis-cli info persistence

# Step 2: If AOF corrupted, restore from backup
echo "[2/4] Restoring from AOF backup..."
# AWS: Create new ElastiCache from latest backup
aws elasticache restore-cache-cluster \
  --cache-cluster-id kidpen-redis-restore \
  --snapshot-arn arn:aws:elasticache:ap-southeast-1:ACCOUNT:cluster:kidpen-redis-snapshot-LATEST \
  --engine-version 7.0

# Step 3: Verify data integrity
echo "[3/4] Verifying data integrity..."
redis-cli dbsize
redis-cli info keyspace

# Step 4: Update application connection
echo "[4/4] Application should reconnect automatically..."
# Redis clients auto-reconnect

echo "=== Redis Recovery Complete ==="
```

---

## 5. Service Restoration

### 5.1 MCP Services (ECS Fargate)

**Auto-scaling Configuration**:
- Minimum: 2 tasks per service
- Maximum: 10 tasks per service
- Scaling policy: CPU > 70% or Memory > 80%

**Recovery Procedure**:

```bash
#!/bin/bash
# mcp-service-recovery.sh

set -e

echo "=== MCP Service Recovery ==="

# List all MCP services
SERVICES=("math-validator" "pybkt-mastery" "ipst-curriculum" "thai-nlp" "lesson-gen" "safety-mod" "rag-curriculum" "analytics" "code-runner")

for SERVICE in "${SERVICES[@]}"; do
    echo "Checking $SERVICE..."

    # Get service status
    STATUS=$(aws ecs describe-services \
      --cluster kidpen-prod \
      --services "$SERVICE" \
      --query 'services[0].status')

    if [ "$STATUS" != "ACTIVE" ]; then
        echo "  $SERVICE is not ACTIVE, force new deployment..."
        aws ecs update-service \
          --cluster kidpen-prod \
          --service "$SERVICE" \
          --force-new-deployment
    else
        echo "  $SERVICE is healthy"
    fi
done

echo "=== MCP Recovery Check Complete ==="
```

### 5.2 Full Stack Recovery

```bash
#!/bin/bash
# full-stack-recovery.sh - Complete infrastructure recovery

set -e

echo "=== Full Stack Disaster Recovery ==="
echo "Start time: $(date)"
echo ""

# Step 1: Verify database accessibility
echo "[1/8] Verifying database connectivity..."
supabase db ping || { echo "Database unreachable"; exit 1; }

# Step 2: Verify Redis connectivity
echo "[2/8] Verifying Redis connectivity..."
redis-cli ping || { echo "Redis unreachable"; exit 1; }

# Step 3: Verify MCP services
echo "[3/8] Checking MCP services..."
for port in 7001 7002 7003 7004 7005 7006 7007 7008 7009; do
    nc -z localhost "$port" || { echo "MCP service on port $port unreachable"; }
done

# Step 4: Force new deployment of ECS services
echo "[4/8] Forcing new deployment of ECS services..."
aws ecs update-service --cluster kidpen-prod --service api --force-new-deployment

# Step 5: Clear CDN cache
echo "[5/8] Clearing CloudFront cache..."
aws cloudfront create-invalidation --distribution-id DIST_ID --paths "/*"

# Step 6: Verify ALB health
echo "[6/8] Verifying ALB health..."
aws elbv2 describe-target-health --target-group-arn TG_ARN

# Step 7: Run smoke tests
echo "[7/8] Running smoke tests..."
curl -f https://api.kidpen.space/health || { echo "API health check failed"; }
curl -f https://kidpen.space/health || { echo "Frontend health check failed"; }

# Step 8: Send notification
echo "[8/8] Sending recovery notification..."
# Send to PagerDuty/Slack

echo ""
echo "=== Full Stack Recovery Complete ==="
echo "End time: $(date)"
```

---

## 6. Communication Plan

### 6.1 Incident Severity Levels

| Severity | Definition | Response Time | Communication |
|----------|------------|--------------|---------------|
| P1 | Full outage, data loss | Immediate | Status page + email |
| P2 | Partial outage, degraded | 30 min | Status page |
| P3 | Minor issue, no user impact | 4 hours | None required |

### 6.2 Notification Contacts

| Role | Contact | Escalation |
|------|---------|------------|
| Engineering On-Call | on-call@kidpen.space | Primary |
| CTO | [Phone] | Secondary |
| CEO | [Phone] | Executive escalation |

---

## 7. Post-Incident Procedures

### 7.1 Post-Incident Review

After each DR activation, complete a PIR within 48 hours:

1. **Timeline**: What happened and when
2. **Impact**: Users affected, data loss, duration
3. **Root Cause**: Why did it happen
4. **Action Items**: What will we do to prevent recurrence
5. **RPO/RTO Assessment**: Did we meet targets?

### 7.2 Quarterly DR Drill

```bash
#!/bin/bash
# quarterly-dr-drill.sh

echo "=== Quarterly DR Drill ==="
echo "Date: $(date)"
echo ""

# Record drill start
DRILL_START=$(date -u +"%Y-%m-%d %H:%M:%S+00:00")

# 1. Database PITR test
echo "[1/4] Running PITR test..."
./test-pitr.sh

# 2. Redis recovery test
echo "[2/4] Testing Redis recovery..."
./redis-recovery.sh --test

# 3. MCP service failover
echo "[3/4] Testing MCP service failover..."
aws ecs update-service --cluster kidpen-staging --service math-validator --force-new-deployment

# 4. DNS failover (if configured)
echo "[4/4] Testing DNS failover..."

# Record drill end
DRILL_END=$(date -u +"%Y-%m-%d %H:%M:%S+00:00")

# Document results
cat > "dr-drill-$(date +%Y%m%d).md" << EOF
# DR Drill Results

**Date**: $(date)
**Drill Start**: $DRILL_START
**Drill End**: $DRILL_END

## Results

| Test | Status | Notes |
|------|--------|-------|
| PITR | [PASS/FAIL] | Details... |
| Redis | [PASS/FAIL] | Details... |
| MCP Failover | [PASS/FAIL] | Details... |
| DNS Failover | [PASS/FAIL] | Details... |

## RPO Assessment
[Did we meet 5-minute RPO target?]

## RTO Assessment
[Did we meet 30-minute RTO target?]

## Issues Found
[List any issues discovered during drill]

## Action Items
[Required follow-up actions]
EOF

echo "=== Quarterly DR Drill Complete ==="
```

---

## 8. RPO/RTO Verification

### 8.1 RPO Verification

**Target**: ≤ 5 minutes

**Method**: Monthly verification by checking WAL gap

```sql
-- Check WAL retention
SELECT
    now() - pg_last_xact_replay_timestamp() AS replication_lag;

-- If lag > 5 minutes, alert
-- This should be automated in monitoring
```

### 8.2 RTO Verification

**Target**: ≤ 30 minutes

**Method**: Quarterly full DR drill with stopwatch

1. Start timer
2. Simulate complete database loss
3. Execute PITR restore
4. Verify application functional
5. Stop timer

**Acceptance Criteria**: Timer shows ≤ 30 minutes

---

## 9. DR Drill Results Log

| Date | Drill Type | RPO Achieved | RTO Achieved | Issues | Sign-off |
|------|------------|--------------|--------------|--------|----------|
| 2026-05-19 | Initial | [TBD] | [TBD] | None | [Name] |
| 2026-08-19 | Quarterly | | | | |
| 2026-11-19 | Quarterly | | | | |

---

## 10. Document History

| Version | Date | Author | Changes |
|---------|------|--------|---------|
| 1.0 | 2026-05-19 | [Name] | Initial DR runbook |