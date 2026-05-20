# Beta-Launch Checklist — kidpen.space MVP v0.1.0

**Version**: 1.0  
**Target Launch Date**: TBD  
**Document Status**: READY FOR SIGN-OFF

---

## Pre-Launch Verification

### Environment Configuration

| Item | Status | Notes |
|------|--------|-------|
| Environment keys rotated | [ ] | All default API keys replaced |
| ANTHROPIC_API_KEY | [ ] | Production key only in prod |
| SUPABASE_DB_PASSWORD | [ ] | Strong password, in Secrets Manager |
| REDIS_PASSWORD | [ ] | Strong password, in Secrets Manager |
| SENTRY_DSN | [ ] | Production DSN configured |
| OTEL_EXPORTER | [ ] | Production endpoint configured |

### Infrastructure Readiness

| Item | Status | Notes |
|------|--------|-------|
| Terraform apply complete | [ ] | All resources provisioned |
| Database migrations applied | [ ] | `supabase db push` successful |
| Seed data loaded | [ ] | 20 Math KCs ม.1-ม.3 |
| PITR enabled | [ ] | WAL archiving active |
| Redis cluster healthy | [ ] | AOF persistence enabled |
| MCP services deployed | [ ] | All 9 services running |
| ALB health checks passing | [ ] | All targets healthy |
| WAF rules active | [ ] | Geo-blocking + rate limiting |
| SSL certificates valid | [ ] | Auto-renewal configured |

### Observability & Monitoring

| Item | Status | Notes |
|------|--------|-------|
| Grafana dashboards deployed | [ ] | 5 dashboards active |
| SLO alerts configured | [ ] | p95 latency + error rate |
| Cost alerts configured | [ ] | 80% threshold alerts |
| On-call schedule configured | [ ] | PagerDuty integration |
| Alert channels tested | [ ] | Slack + PagerDuty verified |
| Log aggregation active | [ ] | Structured JSON logs |
| Trace collection active | [ ] | OTel traces flowing |

### Security & Compliance

| Item | Status | Notes |
|------|--------|-------|
| Penetration test completed | [ ] | No CRITICAL/HIGH issues |
| PII encryption verified | [ ] | All `*_enc` columns encrypted |
| RLS policies tested | [ ] | All denial wave tests pass |
| Audit logging functional | [ ] | All PII access logged |
| Parental consent flow tested | [ ] | End-to-end tested |
| DSR process documented | [ ] | Export + delete workflows |
| Legal sign-off obtained | [ ] | DPO + Legal approval |

---

## Beta Enrollment Targets

| Metric | Target | Current | Status |
|--------|--------|---------|--------|
| Institutions | >= 1 | [TBD] | PENDING |
| Teachers | >= 10 | [TBD] | PENDING |
| Student Seats | >= 1,000 | [TBD] | PENDING |

---

## On-Call Schedule

| Week | Primary | Secondary | Escalation |
|------|---------|-----------|------------|
| 1 | [Name] | [Name] | CTO |
| 2 | [Name] | [Name] | CTO |
| 3 | [Name] | [Name] | CTO |
| 4 | [Name] | [Name] | CTO |

On-call rotation starts: [DATE]

---

## Rollback Procedure

### Quick Rollback (5 minutes)

```bash
# 1. Identify the issue via Grafana
# 2. If database issue: restore from PITR
supabase db restore --target-time="2026-05-19T14:30:00+07"

# 3. If application issue: rollback ECS
aws ecs update-service \
  --cluster kidpen-prod \
  --service api \
  --task-definition kidpen-api:PREVIOUS_VERSION \
  --force-new-deployment

# 4. If config issue: revert env
# Use AWS Secrets Manager to roll back to previous version

# 5. Verify health
curl -f https://api.kidpen.space/health
curl -f https://kidpen.space/health
```

### Rollback Decision Tree

```
ISSUE DETECTED
     │
     ├── Error Rate > 5%
     │   ├── Check Supabase status
     │   ├── Check MCP services health
     │   └── Check ECS task status
     │
     ├── Latency Spike
     │   ├── Check Redis cache hit rate
     │   ├── Check MCP service latency
     │   └── Check database query performance
     │
     ├── Data Issue
     │   ├── Check PITR restore needed
     │   └── Contact DPO if PII involved
     │
     └── Security Incident
         ├── Isolate affected systems
         ├── Notify security team
         └── Begin incident response
```

---

## Launch Day Timeline

### T-24 Hours

| Time | Task | Owner | Status |
|------|------|-------|--------|
| -24h | Final smoke test | [Name] | [ ] |
| -24h | Verify backups | [Name] | [ ] |
| -24h | Confirm on-call | [Name] | [ ] |
| -24h | Freeze deployments | [Name] | [ ] |

### T-0 (Launch)

| Time | Task | Owner | Status |
|------|------|-------|--------|
| 08:00 | Deploy final version | [Name] | [ ] |
| 08:15 | Health check | [Name] | [ ] |
| 08:30 | Verify WAF rules | [Name] | [ ] |
| 09:00 | Announce to beta schools | [Name] | [ ] |
| 09:00 | Monitor dashboard | [Name] | [ ] |

### T+1 Hour

| Time | Task | Owner | Status |
|------|------|-------|--------|
| +1h | Check error rates | on-call | [ ] |
| +1h | Check latency (p95) | on-call | [ ] |
| +1h | Check student logins | on-call | [ ] |
| +1h | Verify consent flow | on-call | [ ] |

### T+1 Day

| Time | Task | Owner | Status |
|------|------|-------|--------|
| +24h | Review metrics | [Name] | [ ] |
| +24h | Collect feedback | [Name] | [ ] |
| +24h | Check safety events | [Name] | [ ] |
| +24h | Document issues | [Name] | [ ] |

---

## Success Metrics

| Metric | Target | Day 1 Actual |
|--------|--------|--------------|
| Error Rate | < 1% | [TBD] |
| p95 First Token | < 1.5s | [TBD] |
| p95 Full Response | < 6s | [TBD] |
| Consent Completion | > 80% | [TBD] |
| Session Completion | > 60% | [TBD] |
| Teachers Active | >= 10 | [TBD] |
| Students Active | >= 100 | [TBD] |

---

## Legal Sign-Off

| Role | Name | Date | Signature |
|------|------|------|-----------|
| CEO | [Name] | TBD | _______________ |
| CTO | [Name] | TBD | _______________ |
| DPO | [Name] | TBD | _______________ |
| Legal Counsel | [Name] | TBD | _______________ |

---

## Partner School MoU

| Partner | Status | Sign-off Date |
|---------|--------|---------------|
| [School Name] | [Signed/Pending] | [Date] |

---

## Document History

| Version | Date | Author | Changes |
|---------|------|--------|---------|
| 1.0 | 2026-05-19 | [Name] | Initial launch checklist |