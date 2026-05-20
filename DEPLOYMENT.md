# kidpen.space MVP Deployment Guide

**Version**: v0.1.0-mvp  
**Date**: 2026-05-20  
**Status**: ✅ Ready for Beta Launch

---

## Quick Start

### Prerequisites
- Node.js 22+ and pnpm installed
- Python 3.11+ with pip
- Supabase project (supabase.com)
- Supabase CLI installed: `npm install -g supabase`

### 1. Environment Setup

```bash
cd /teamspace/studios/this_studio/kidpen-mvp

# Copy environment template
cp .env.example .env

# Edit .env with your values:
# - SUPABASE_URL (from your Supabase project)
# - SUPABASE_ANON_KEY (from Project Settings > API)
# - SUPABASE_SERVICE_ROLE_KEY (from Project Settings > API)
# - QWEN3_API_KEY (for AI tutor)
# - GEMINI_API_KEY (fallback model)
# - REDIS_URL (redis://localhost:6379 for local)
# - SENTRY_DSN (optional, for error tracking)
```

### 2. Install Dependencies

```bash
# Node.js dependencies
pnpm install

# Python API dependencies
cd apps/api
pip install -e .
```

### 3. Database Setup

```bash
# Link to your Supabase project
supabase login  # If not already logged in
supabase link --project-ref your-project-ref

# Run migrations
pnpm db:migrate

# Seed initial data (20 Math KCs for ม.1-ม.3)
pnpm db:seed
```

### 4. Run the API

```bash
cd apps/api
uvicorn main:app --host 0.0.0.0 --port 8000 --reload
```

### 5. Run the Web App

```bash
cd apps/web
pnpm dev
```

### 6. Verify Deployment

```bash
# Run smoke tests
./scripts/smoke-test.sh

# Or manually check:
curl http://localhost:8000/health
# Expected: {"status":"healthy"}
```

---

## Production Deployment

### AWS Deployment (ECS/Fargate)

1. **Build Docker image**:
   ```bash
   docker build -t kidpen-api -f apps/api/Dockerfile .
   ```

2. **Push to ECR**:
   ```bash
   aws ecr get-login-password --region ap-southeast-1 | docker login --username AWS --password-stdin your-ecr-url
   docker tag kidpen-api:latest your-ecr-url/kidpen-api:latest
   docker push your-ecr-url/kidpen-api:latest
   ```

3. **Deploy with Terraform**:
   ```bash
   cd infra/terraform
   terraform workspace select production
   terraform apply
   ```

### Environment Variables (Production)

| Variable | Description | Required |
|----------|-------------|----------|
| `SUPABASE_URL` | Supabase project URL | Yes |
| `SUPABASE_ANON_KEY` | Supabase anon/public key | Yes |
| `SUPABASE_SERVICE_ROLE_KEY` | Supabase service role key | Yes |
| `QWEN3_API_KEY` | Qwen3 API key (primary model) | Yes |
| `GEMINI_API_KEY` | Gemini API key (fallback) | Yes |
| `OPENAI_API_KEY` | OpenAI API key (optional features) | No |
| `REDIS_URL` | Redis connection string | Yes |
| `SENTRY_DSN` | Sentry DSN for error tracking | Recommended |
| `OTEL_EXPORTER_OTLP_ENDPOINT` | OpenTelemetry endpoint | Optional |
| `COST_CAP_DAILY_USD` | Daily cost cap per user | Yes (default: 0.20) |
| `COST_CAP_DAILY_ORG_USD` | Daily org-wide cost cap | Yes (default: 20) |

---

## Monitoring

### Health Checks

- **API Health**: `GET /health`
- **Database**: Check via Supabase dashboard
- **Redis**: `redis-cli ping` → `PONG`

### Grafana Dashboards

1. **API Performance**: Latency, request rate, error rate
2. **Model Usage**: Token consumption by model
3. **Cost Tracking**: Daily/weekly cost by user/org
4. **Safety Events**: Redacted safety triggers
5. **User Engagement**: Active sessions, mastery progress

### Alerts

- **SLO Breach**: p95 latency > 2s
- **Error Rate**: > 1% of requests
- **Cost Cap**: > 80% of daily cap
- **Safety**: High-severity safety event detected

---

## Troubleshooting

### API won't start

```bash
# Check Python version
python --version  # Should be 3.11+

# Check dependencies
cd apps/api
pip install -e .

# Check environment
python -c "from apps.api.lib.config import get_settings; print(get_settings())"
```

### Database migration fails

```bash
# Check Supabase connection
supabase db pull  # Should succeed

# Check migration files exist
ls packages/db/migrations/

# Re-run migration
pnpm db:migrate
```

### MCP services not connecting

```bash
# Check MCP server logs
pm2 logs kidpen-mcp-*

# Restart MCP servers
pm2 restart kidpen-mcp-*

# Verify MCP endpoints
curl http://localhost:3001/mcp/math-validator/health
```

---

## Rollback Procedure

If deployment issues arise:

1. **Stop accepting new users** (maintenance mode via ALB)
2. **Revert Terraform**:
   ```bash
   cd infra/terraform
   terraform apply -refresh=false
   ```
3. **Restore database** from PITR (see `infra/runbooks/dr.md`)
4. **Notify stakeholders** via Slack/email

---

## Post-Deployment Checklist

- [ ] Health check returns 200
- [ ] Chat endpoint responds
- [ ] SSE stream connects
- [ ] Grafana dashboards show data
- [ ] Alerts are active
- [ ] Cost watchdog running
- [ ] Smoke tests pass
- [ ] Teacher onboarding email sent
- [ ] Parent consent flow tested

---

## Support

- **Documentation**: `/docs`
- **Architecture**: `docs/architecture.md`
- **Runbooks**: `infra/runbooks/`
- **Issues**: GitHub Issues
- **Emergency Contact**: See internal wiki
