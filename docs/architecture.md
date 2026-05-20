# Architecture Documentation — kidpen.space MVP

**Version**: 1.0  
**Last Updated**: 2026-05-19

---

## 1. System Overview

kidpen.space is a Socratic AI tutoring platform for Thai secondary students. The system employs a modular microservices architecture with MCP (Model Context Protocol) services, a Supervisor agent orchestrating sub-agents, and a React/Next.js frontend.

### 1.1 High-Level Architecture

```
┌─────────────────────────────────────────────────────────────────────┐
│                           CLIENTS                                    │
│  ┌──────────────────┐  ┌──────────────────┐  ┌──────────────────┐  │
│  │   Web (Next.js)  │  │   PWA (Offline)   │  │   Mobile (TBD)   │  │
│  └────────┬─────────┘  └────────┬─────────┘  └────────┬─────────┘  │
└───────────┼────────────────────┼────────────────────┼──────────────┘
            │                    │                    │
            └────────────────────┼────────────────────┘
                                 │ HTTPS
                                 ▼
┌─────────────────────────────────────────────────────────────────────┐
│                     AWS ap-southeast-1                               │
│  ┌─────────────────────────────────────────────────────────────────┐ │
│  │                     CloudFront CDN                               │ │
│  └─────────────────────────────────────────────────────────────────┘ │
│                                 │                                     │
│                                 ▼                                     │
│  ┌─────────────────────────────────────────────────────────────────┐ │
│  │                  Application Load Balancer                       │ │
│  │  ┌───────────┐ ┌───────────┐ ┌───────────┐ ┌───────────┐        │ │
│  │  │  WAF      │ │ Rate Lim  │ │ SSL Term │ │  Health   │        │ │
│  │  │  (Geo+SQL│ │  100/min  │ │  TLS 1.3 │ │  Checks   │        │ │
│  │  │   XSS)   │ │           │ │           │ │           │        │ │
│  │  └───────────┘ └───────────┘ └───────────┘ └───────────┘        │ │
│  └─────────────────────────────────────────────────────────────────┘ │
│                                 │                                     │
│            ┌────────────────────┴────────────────────┐              │
│            │                                         │              │
│            ▼                                         ▼              │
│  ┌─────────────────┐                       ┌─────────────────┐       │
│  │  Next.js (SSR)   │                       │   FastAPI        │       │
│  │  apps/web       │                       │   apps/api       │       │
│  │  Port 3000      │                       │   Port 8000      │       │
│  └────────┬────────┘                       └────────┬────────┘       │
│           │                                        │                │
└───────────┼────────────────────────────────────────┼────────────────┘
            │                                        │
            │          ┌─────────────────────────────┼────────────────┐
            │          │                             │                 │
            │          ▼                             ▼                 │
            │  ┌───────────────┐           ┌─────────────────┐          │
            │  │  Supabase     │           │  Redis (Elasti  │          │
            │  │  PostgreSQL   │           │  Cache 7.2)    │          │
            │  │  Port 5432   │           │  Port 6379     │          │
            │  │  pgvector    │           │  AOF persist   │          │
            │  └───────────────┘           └─────────────────┘          │
            │                                        │                   │
            │                                        │                   │
            └────────────────────────────────────────┴───────────────────┘
                                             │
                                             │ MCP (HTTP)
                                             ▼
              ┌──────────────────────────────────────────────────────────────────┐
              │                    MCP SERVICES (ECS Fargate)                    │
              │  ┌────────────┐ ┌────────────┐ ┌────────────┐ ┌────────────┐       │
              │  │ math-      │ │ pybkt-     │ │ ipst-     │ │ thai-nlp  │       │
              │  │ validator  │ │ mastery    │ │ curriculum│ │           │       │
              │  │ :7001     │ │ :7002      │ │ :7003     │ │ :7004     │       │
              │  └────────────┘ └────────────┘ └────────────┘ └────────────┘       │
              │  ┌────────────┐ ┌────────────┐ ┌────────────┐ ┌────────────┐       │
              │  │ lesson-gen │ │ safety-mod │ │ rag-       │ │ analytics │       │
              │  │ :7005      │ │ :7006      │ │ curriculum:│ │ :7008     │       │
              │  │            │ │            │ │ :7007      │ │           │       │
              │  └────────────┘ └────────────┘ └────────────┘ └────────────┘       │
              │  ┌────────────┐                                                   │
              │  │ code-runner│                                                   │
              │  │ :7009      │                                                   │
              │  └────────────┘                                                   │
              └──────────────────────────────────────────────────────────────────┘
                                             │
                                             │ SSE/WebSocket
                                             ▼
              ┌──────────────────────────────────────────────────────────────────┐
              │                         ANTHROPIC API                            │
              │                      (Claude via LiteLLM)                        │
              └──────────────────────────────────────────────────────────────────┘
```

---

## 2. Component Details

### 2.1 Frontend (apps/web)

| Attribute | Value |
|-----------|-------|
| Framework | Next.js 15 (App Router) |
| React Version | React 19 |
| Language | TypeScript (strict mode) |
| Styling | Tailwind CSS v4 + Design Tokens |
| State | React Context + SWR |
| Testing | Vitest + Playwright |
| Bundle Budget | ≤ 250 KB gzipped |

**Key Routes**:

| Route | Description | Scaffolding |
|-------|-------------|-------------|
| / | Landing page | SSG |
| /login | Student login | SSG |
| /signup | Student registration | SSG |
| /consent | Parent consent flow | SSG |
| /dashboard | Student dashboard | SSR |
| /learn | KC selection | SSR |
| /learn/{kc_id} | Chat session | Client (SSE) |
| /teacher/dashboard | Teacher dashboard | SSR |
| /parent/dashboard | Parent dashboard | SSR |

### 2.2 Backend (apps/api)

| Attribute | Value |
|-----------|-------|
| Framework | FastAPI (Suna v1 fork) |
| Python Version | 3.11 |
| Auth | Supabase Auth + JWT |
| ORM | SQLAlchemy + Supabase client |
| Agent Framework | LangChain / LangGraph |
| LLM Gateway | LiteLLM |

**Key Endpoints**:

| Endpoint | Method | Description |
|----------|--------|-------------|
| /api/auth/login | POST | Authenticate student |
| /api/auth/signup | POST | Register student |
| /api/auth/consent | POST | Parent consent |
| /api/kc/list | GET | List knowledge components |
| /api/kc/{id} | GET | Get KC details |
| /api/chat/init | POST | Initialize chat session |
| /api/chat/stream | POST | SSE chat stream |
| /api/mastery/{student_id} | GET | Get mastery state |
| /api/teacher/dashboard | GET | Teacher dashboard data |

### 2.3 Database (Supabase PostgreSQL)

| Attribute | Value |
|-----------|-------|
| Version | PostgreSQL 15 |
| Extensions | pgcrypto, pgvector, uuid-ossp |
| Connection Pool | 50 connections max |
| Backup | PITR (7-day retention) |

**Key Tables**:

| Table | Description | RLS |
|-------|-------------|-----|
| profiles | User identity (encrypted PII) | YES |
| students | Student-specific data | YES |
| teachers | Teacher-specific data | YES |
| consent_records | Parental consent | YES |
| knowledge_components | Curriculum KCs | NO |
| sessions | Chat sessions | YES |
| chat_messages | Chat messages (PII-redacted) | YES |
| mastery_state | BKT mastery per student/KC | YES |
| ai_safety_log | Safety moderation log | YES |

### 2.4 MCP Services

| Service | Port | Purpose | Language |
|---------|------|---------|----------|
| math-validator | 7001 | SymPy math validation | Python |
| pybkt-mastery | 7002 | Bayesian Knowledge Tracing | Python |
| ipst-curriculum | 7003 | IPST curriculum lookup | Python |
| thai-nlp | 7004 | Thai NLP processing | Python |
| lesson-gen | 7005 | Jinja2 lesson generation | Python |
| safety-mod | 7006 | PII redaction + safety | Python |
| rag-curriculum | 7007 | Curriculum embeddings | Python |
| analytics | 7008 | Teacher dashboard analytics | Python |
| code-runner | 7009 | Code execution (sandboxed) | Python |

---

## 3. Data Flow

### 3.1 Student Chat Flow

```
1. Student sends message via /learn/{kc_id}
        │
        ▼
2. Web client → /api/chat/stream (SSE)
        │
        ▼
3. API: Safety check (safety-mod MCP)
   - PII redaction
   - Content classification
        │
        ▼ (passed)
4. Supervisor agent (LiteLLM → Claude)
   - Generates Socratic response
   - Determines scaffolding level
        │
        ▼
5. Sub-agent: Math sub-agent
   - Validates math via math-validator
   - Updates mastery via pybkt-mastery
        │
        ▼
6. Response streamed to client (SSE)
        │
        ▼
7. Session logged to PostgreSQL
```

### 3.2 Parental Consent Flow

```
1. Student signs up → consent_status = pending
        │
        ▼
2. Parent email sent with consent link
        │
        ▼ (parent clicks link)
3. /api/auth/consent validates token
        │
        ▼ (valid)
4. consent_records created
        │
        ▼
5. students.consent_status = approved
        │
        ▼
6. Student account activated
```

---

## 4. Security Architecture

### 4.1 Authentication & Authorization

| Layer | Implementation |
|-------|----------------|
| Auth Provider | Supabase Auth (email/password) |
| Token Type | JWT (access + refresh) |
| Session Duration | 1 hour (configurable) |
| Authorization | Row-Level Security (RLS) |

### 4.2 Data Protection

| Protection | Implementation |
|------------|----------------|
| PII Encryption | pgcrypto AES-256-CBC |
| In Transit | TLS 1.3 (ALB termination) |
| Key Management | PostgreSQL settings (app.pg_enc_key) |
| Audit Logging | All PII access logged |

### 4.3 WAF Rules

| Rule | Action |
|------|--------|
| Rate Limiting | 100 req/min per IP |
| Geo-Blocking | APAC only (Thailand primary) |
| SQL Injection | Block + 400 response |
| XSS | Block + 400 response |
| AWS Managed Rules | Count mode (logging) |

---

## 5. Observability Architecture

### 5.1 Logging

| Field | Description |
|-------|-------------|
| trace_id | UUID for request tracing |
| student_id | Hashed (non-admin views) |
| kc_id | Knowledge Component |
| agent_id | Agent that processed request |
| model | LLM model used |
| input_tokens | Token count |
| output_tokens | Token count |
| cost_usd | Calculated cost |

### 5.2 Metrics (Prometheus)

| Metric | Type | Description |
|--------|------|-------------|
| http_request_duration_seconds | Histogram | Request latency |
| chat_first_token_latency_seconds | Histogram | Time to first token |
| chat_full_response_latency_seconds | Histogram | Full response time |
| mcp_call_duration_seconds | Histogram | MCP service latency |
| active_sessions_count | Gauge | Current chat sessions |
| llm_tokens_total | Counter | Token usage |
| llm_cost_usd_total | Counter | Cumulative LLM cost |

### 5.3 Dashboards

| Dashboard | Purpose |
|-----------|---------|
| chat-latency | First token + full response SLOs |
| error-rate | 5xx errors, safety blocks |
| llm-cost | Token usage + cost burn |
| mcp-latency | MCP service performance |
| slo-compliance | SLO summary |

---

## 6. Infrastructure

### 6.1 AWS Resources

| Resource | Type | Purpose |
|----------|------|---------|
| ECS Fargate | Compute | MCP services |
| ALB | Load Balancer | Traffic + SSL |
| ElastiCache | Redis | Session/context cache |
| CloudFront | CDN | Static assets |
| S3 | Storage | Backups, static |
| Secrets Manager | Secrets | API keys, DB passwords |
| Route53 | DNS | Domain management |

### 6.2 Terraform State

| Environment | Backend | Workspace |
|-------------|---------|-----------|
| Staging | Terraform Cloud | kidpen-staging |
| Production | Terraform Cloud | kidpen-prod |

---

## 7. Deployment

### 7.1 CI/CD Pipeline

```
GitHub Actions
     │
     ├── lint (ESLint + ruff)
     ├── type-check (tsc + mypy)
     ├── test (vitest + pytest)
     ├── RLS tests (pgtap)
     ├── bundle-size (check-bundle.ts)
     ├── a11y (axe-core)
     │
     ▼ (merge to main)
     │
Terraform Cloud
     │
     ├── plan
     ├── apply
     │
     ▼
GitHub Actions
     │
     ├── e2e tests (Playwright)
     ├── smoke tests
     └── deploy
```

### 7.2 Environment Configuration

| Variable | Staging | Production |
|----------|---------|------------|
| SUPABASE_URL | staging-ref.supabase.co | prod-ref.supabase.co |
| ANTHROPIC_API_KEY | [staging key] | [prod key] |
| REDIS_URL | redis://cache:6379 | elasticache endpoint |
| LOG_LEVEL | debug | info |

---

## 8. Disaster Recovery

### 8.1 RPO/RTO Targets

| Metric | Target | Current |
|--------|--------|---------|
| RPO | ≤ 5 minutes | WAL-based |
| RTO | ≤ 30 minutes | PITR restore |

### 8.2 Backup Strategy

| Component | Strategy | Retention |
|-----------|----------|-----------|
| Database | PITR (WAL) | 7 days |
| Database | Daily snapshot | 30 days |
| Redis AOF | everysec | Rolling |
| S3 | Versioning | 90 days |

### 8.3 Runbooks

| Runbook | Purpose |
|---------|---------|
| dr.md | Full DR procedures |
| slo-breach.md | SLO violation response |
| cost-spike.md | Cost anomaly response |
| rls-denial-wave.md | RLS issue response |

---

## 9. Compliance

### 9.1 Data Protection

| Regulation | Implementation |
|------------|----------------|
| PDPA | Full compliance (Thailand) |
| COPPA | Parental consent for <13 |
| GDPR | EU users (if applicable) |

### 9.2 Documentation

| Document | Location |
|----------|----------|
| PIA | docs/compliance/pia-2026-q3.md |
| Encryption | docs/security/encryption.md |
| Pentest | docs/security/pentest-checklist.md |
| WAF | infra/terraform/main.tf |

---

## 10. Glossary

| Term | Definition |
|------|------------|
| KC | Knowledge Component |
| BKT | Bayesian Knowledge Tracing |
| RLS | Row-Level Security |
| MCP | Model Context Protocol |
| PII | Personally Identifiable Information |
| PITR | Point-In-Time Recovery |
| SLO | Service Level Objective |
| PDPA | Personal Data Protection Act (Thailand) |
| COPPA | Children's Online Privacy Protection Act |
| IPST | Institute for Promotion of Teaching Science and Technology (Thailand) |