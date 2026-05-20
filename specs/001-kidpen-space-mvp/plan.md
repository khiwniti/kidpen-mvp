# Implementation Plan: kidpen.space MVP — Socratic AI Tutor for Thai Secondary Students

**Branch**: `001-kidpen-space-mvp` | **Date**: 2026-05-18 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `specs/001-kidpen-space-mvp/spec.md`

## Summary

Build a production-grade, enterprise-ready MVP of **kidpen.space (คิดเป็น)** — a free, IPST-aligned Socratic AI tutor for Thai ม.1–ม.3 students — by **scaffolding a fresh pnpm + Turborepo monorepo** rather than hardening the existing prototype (whose dual-database and mocked-agent issues are architectural, not incremental). The runtime is a **Next.js 15 PWA** (web), a **FastAPI 0.115+** backend forked from **Suna v1** (frozen) implementing the **Supervisor → Math sub-agent → MCP tool servers** topology, **Supabase Postgres 15** as the single source of truth (with RLS on every learner table), **pyBKT** for mastery tracking, **LiteLLM** routing **Qwen3 (primary, Thai-strong) → Gemini 2.5-Flash (fallback)**, **Redis** for streaming/caching, **Daytona** for code-runner sandboxing, and **OpenTelemetry → Sentry/Grafana** for observability. Reusable assets (Auth wrapper, DashboardLayout, ConsentModal — re-pointed to Postgres, SetBuilder widget, design tokens v2 "Spark of Joy", and the seeded SQL schema) port over from `kidpen.space---prototype/` into `packages/ui` and `apps/web`. The prototype's `/api/index.ts` mock orchestration is **discarded**; agents are implemented as Suna `AgentRunner` instances behind a Supervisor with seven structured tools.

## Technical Context

**Language/Version**:
- Web: TypeScript 5.6+ (`strict: true`), Node.js 20 LTS
- Backend: Python 3.11 (FastAPI / Suna v1 fork), `mypy --strict`
- Mobile: PWA only in MVP (no native)

**Primary Dependencies**:
- **Web**: Next.js 15 (App Router), React 19, Tailwind v4, shadcn/ui (Radix primitives), TanStack Query v5, Zustand v5, Framer Motion 12, KaTeX, Mafs, JSXGraph, Lucide React, next-themes, Workbox, Zod, react-hook-form, i18next + `react-i18next`, MCP-UI client (UIResourceRenderer), `@supabase/supabase-js`.
- **Backend**: FastAPI, Pydantic v2, LiteLLM ≥ 1.80.11, Suna v1 (`AgentRunner`, `ThreadManager`, `ResponseProcessor`, `MCPManager`, `PromptManager`), Dramatiq, `redis-py`, `supabase-py` + `asyncpg`, `pyBKT`, `SymPy`, `PyThaiNLP`, `spaCy`, `sentence-transformers`, `langchain` (RAG only), `pgvector` (curriculum embeddings), Daytona SDK ≥ 0.115.0, OpenTelemetry SDK, `sentry-sdk`.
- **MCP servers** (services/): `math-validator` (Python+SymPy), `ipst-curriculum` (Python+Postgres), `pybkt-mastery` (Python+pyBKT), `thai-nlp` (Python+PyThaiNLP), `lesson-gen` (Python+Jinja2+SymPy), `safety-mod` (Python; OpenAI Moderation + custom rules + Thai PII regex), `rag-curriculum` (Python+pgvector), `code-runner` (Daytona), `analytics` (Python+TimescaleDB read-only).
- **Infra**: Docker + docker-compose for local; Terraform for AWS staging/prod; GitHub Actions for CI/CD.

**Storage**:
- **Single source of truth**: Supabase-managed Postgres 15 (`ap-southeast-1` Bangkok or Singapore). RLS on every learner table.
- Extensions: `pgcrypto` (column encryption), `pgvector` (embeddings), `timescaledb` (event analytics — Phase 2 — but schema-compatible now).
- **Cache / Pub-Sub / Streaming**: Redis 7 (Upstash or self-hosted on Hetzner/AWS). Agent config TTL 3600s; user context TTL 900s; SSE pub/sub channels per session.
- **Object storage**: Supabase Storage (S3-compatible) for lesson assets, Rive files, user-uploaded scratch work.
- **Auth**: Supabase Auth (email/password + Google OAuth + magic links). Firebase Auth from prototype is **deprecated**; existing prototype users (closed beta) migrated via one-shot script.

**Testing**:
- **Web**: Vitest (unit), React Testing Library, Playwright (E2E + a11y axe-core), Storybook 8 (visual regression).
- **Backend**: pytest + `pytest-asyncio`, `pytest-cov` (≥80% on agent/BKT/MCP paths, 100% on safety/consent/RLS), `respx` for HTTP mocks, `pgtap` for Postgres RLS policy tests.
- **Contracts**: OpenAPI generated from FastAPI; schemas validated with Spectral; client SDK regen check in CI.
- **Load**: k6 against staging (target: 50 concurrent learners, p95 first-token ≤ 1.5 s).

**Target Platform**:
- Learner client: Modern mobile browsers (Chrome ≥ 110, Safari iOS ≥ 16) on Android 9+ / iOS 15+. Installable PWA. Desktop browsers supported but not optimized.
- Teacher/admin client: Desktop browsers primary.
- Server: Linux (Ubuntu 22.04 LTS) on AWS ECS Fargate in `ap-southeast-1` (Singapore today; Bangkok region once GA) for MVP, or EC2 + docker-compose (cost-light early staging).

**Project Type**: Web application (Next.js frontend + FastAPI backend + MCP microservices) inside a **pnpm + Turborepo monorepo**.

**Performance Goals**:
- Chat first-token p95 ≤ **1.5 s**, full-response p95 ≤ **6 s**.
- Web TTI ≤ **3.0 s** on Moto G Power (Fast 3G); initial JS ≤ **250 KB gzipped** per route.
- Lighthouse Performance ≥ **85** mobile on every learner route.
- Per-LLM-call cost recorded; per-student daily cap enforced.

**Constraints**:
- 100% Thai default UI; English opt-in.
- WCAG 2.1 AA; honor `prefers-reduced-motion`, `prefers-color-scheme`.
- Offline pre-cache ≥ next 3 lessons; reconcile interactions on reconnect.
- All learner PII encrypted at rest (column-level for direct identifiers via `pgcrypto`); TLS 1.3 in transit.
- No third-party analytics/ads SDK on learner surfaces.
- Single-region (`ap-southeast-1`) for MVP.
- Unit cost ≤ **US$1 / active learner / month** at MVP scale.

**Scale/Scope**:
- ≤ **1,000 weekly active learners**, ≤ **50 concurrent**, ≥ **10 teachers**, **1+ partner institution** in closed beta (90 days post-launch).
- Catalog: ≥ **20 IPST-aligned Math KCs** (ม.1–ม.3) seeded with prerequisites + BKT priors + lessons + parameterized quizzes + reviewer sign-off.
- Repo footprint: ~6 packages + ~9 MCP services + 2 apps. ~30k LOC at MVP completion.

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| Principle | Plan Compliance | Notes |
|-----------|-----------------|-------|
| **I. Pedagogy First — Socratic, Never Telling (NON-NEGOTIABLE)** | ✅ PASS | Supervisor-only learner addressing; `Pedagogy Agent` system prompt forbids final answer above "Atomic Steps"; pyBKT mastery signal mandatory per turn; gamification restrained to streak + XP, no dark patterns. |
| **II. Thai-Native, IPST-Aligned, Mobile-First** | ✅ PASS | Thai default; IBM Plex Sans Thai + Outfit; Qwen3 primary; `ipst_standard_code NOT NULL` enforced by migration constraint and CI; Lighthouse ≥ 85 budget; PWA + Workbox offline pre-cache. |
| **III. Safety, Privacy & Compliance by Design (NON-NEGOTIABLE)** | ✅ PASS | Postgres `consent_records` (append-only) replaces localStorage; Safety Guard runs before Pedagogy on every turn; RLS mandatory and tested via pgtap; AES-256 column encryption via `pgcrypto`; DSR export/delete workflow scheduled in P1. |
| **IV. Spec-Driven, Test-First, Type-Safe (NON-NEGOTIABLE)** | ✅ PASS | This very plan is the artifact; TDD enforced for agents/BKT/MCP/RLS; tsc + mypy strict in CI; Vitest + pytest with coverage floors; Playwright happy-path Socratic E2E required to ship. |
| **V. Observability, Reliability & Cost Control** | ✅ PASS | OpenTelemetry traces span HTTP→Supervisor→sub-agent→MCP→LLM→DB; LiteLLM cost rows persisted; per-student daily cap enforced server-side; Sentry + Grafana dashboards; SLOs encoded as alerts. |
| **VI. Architectural Discipline — One Source of Truth, Modular Agents** | ✅ PASS | Supabase Postgres single SoT; Firebase relegated to migration history (or removed entirely); Supervisor→sub-agent→MCP topology; widgets emitted via versioned `ui://` resources rendered by registry dispatcher; pnpm + Turborepo monorepo. |
| **VII. Brand Integrity — "Spark of Joy"** | ✅ PASS | Design System v2 tokens consumed via `packages/ui/tokens.css` + Tailwind v4 theme; v1 archived; subject color worlds enforced; a11y verified by axe-core in CI. |

**Gate result**: ✅ All gates pass. No violations to justify in Complexity Tracking.

## Project Structure

### Documentation (this feature)

```text
specs/001-kidpen-space-mvp/
├── plan.md                    # This file
├── spec.md                    # Feature specification
├── research.md                # Phase 0: tech-stack research & decisions
├── data-model.md              # Phase 1: entities + Postgres DDL outline
├── quickstart.md              # Phase 1: local dev & smoke-test runbook
├── contracts/                 # Phase 1: REST + SSE + MCP + widget schemas
│   ├── openapi.yaml           # FastAPI HTTP contracts
│   ├── sse-events.md          # Streamed event schema
│   ├── mcp-tools.md           # MCP server tool contracts
│   └── ui-widgets.schema.json # Generative-UI widget schemas
├── checklists/
│   └── requirements.md        # Spec-quality validation
└── tasks.md                   # Phase 2: dependency-ordered tasks
```

### Source Code (repository root)

```text
kidpen-mvp/                           # Repo root (this directory)
├── pnpm-workspace.yaml
├── turbo.json
├── package.json                      # Root scripts (lint, test, build, dev)
├── tsconfig.base.json
├── pyproject.toml                    # Top-level Python tooling (ruff/mypy)
├── docker-compose.yml                # Local: Postgres, Redis, Daytona, MCPs
├── .github/workflows/                # CI: lint, test, type-check, RLS tests, deploy
├── AGENTS.md                         # Runtime guidance for AI agents (this file kept in sync)
│
├── apps/
│   ├── web/                          # Next.js 15 PWA (learner + teacher)
│   │   ├── app/                      # App Router
│   │   │   ├── (marketing)/          # Landing
│   │   │   ├── (auth)/               # Sign-in/up, consent flows
│   │   │   ├── (student)/            # Dashboard, subjects, /learn/:kc
│   │   │   ├── (teacher)/            # Dashboard, classes, safety queue
│   │   │   ├── (parent)/             # Consent verify, child progress, DSR
│   │   │   └── api/                  # Edge/serverless adapters (thin)
│   │   ├── components/
│   │   ├── lib/                      # supabase client, telemetry, i18n
│   │   ├── widgets/                  # Generative-UI registry + components
│   │   ├── public/                   # Manifest, icons, Workbox SW
│   │   └── tests/                    # Vitest + Playwright
│   │
│   └── api/                          # FastAPI backend (Suna v1 fork)
│       ├── core/
│       │   ├── agentpress/           # ThreadManager, ResponseProcessor (from Suna)
│       │   ├── agents/               # Supervisor + Math sub-agent
│       │   │   ├── supervisor/
│       │   │   │   ├── prompt.md
│       │   │   │   └── tools.py      # 7 routing tools
│       │   │   ├── math/
│       │   │   │   ├── prompt.md
│       │   │   │   └── tools.py
│       │   │   └── safety_guard/
│       │   ├── mcp/                  # MCPManager
│       │   ├── models/               # LiteLLM registry, fallbacks, cost
│       │   └── runner/
│       ├── routes/                   # /chat (SSE), /consent, /teacher, /admin
│       ├── middleware/               # auth, rate-limit, cost-cap, telemetry
│       ├── lib/
│       │   ├── supabase.py
│       │   ├── pybkt_engine.py
│       │   └── thai_redact.py
│       └── tests/                    # pytest, contract tests, RLS pgtap harness
│
├── services/                         # MCP server fleet (microservices)
│   ├── math-validator/
│   ├── ipst-curriculum/
│   ├── pybkt-mastery/
│   ├── thai-nlp/
│   ├── lesson-gen/
│   ├── safety-mod/
│   ├── rag-curriculum/
│   ├── code-runner/
│   └── analytics/
│
├── packages/
│   ├── db/                           # Supabase migrations + seed + RLS policies
│   │   ├── migrations/
│   │   │   ├── 0001_init_schema.sql              # Refined from prototype
│   │   │   ├── 0002_rls_policies.sql
│   │   │   ├── 0003_pgcrypto_pii.sql
│   │   │   ├── 0004_consent_audit.sql
│   │   │   ├── 0005_safety_log.sql
│   │   │   ├── 0006_cost_usage.sql
│   │   │   ├── 0007_pgvector_curriculum.sql
│   │   │   └── 0008_seed_math_kcs_m1_m3.sql
│   │   ├── seeds/                    # YAML KC bundles + reviewer sign-offs
│   │   └── tests/                    # pgtap RLS tests
│   │
│   ├── ui/                           # Design System v2 "Spark of Joy"
│   │   ├── tokens.css                # CSS custom properties
│   │   ├── tailwind-preset.ts
│   │   ├── components/               # Buttons, cards, chat bubble, modal, …
│   │   ├── widgets/                  # Reusable Gen-UI primitives (10 from research)
│   │   └── icons/
│   │
│   ├── shared/                       # Shared TS types + Zod schemas
│   │   ├── chat.ts
│   │   ├── kc.ts
│   │   ├── widget.ts
│   │   └── telemetry.ts
│   │
│   ├── i18n/                         # Locales (th default, en fallback)
│   │   ├── th/
│   │   └── en/
│   │
│   └── config/                       # eslint, biome, tsconfig presets
│
├── infra/
│   ├── terraform/                    # AWS ap-southeast-1
│   ├── k6/                           # Load tests
│   └── runbooks/
│
└── kidpen.space---prototype/         # Kept read-only as reference; not built
```

**Structure Decision**: **pnpm + Turborepo monorepo** with two apps (`web`, `api`), nine MCP services, and five shared packages (`db`, `ui`, `shared`, `i18n`, `config`). Justification: enables atomic cross-cutting changes (e.g., adding a widget requires schema in `packages/shared`, renderer in `packages/ui`, MCP emitter in `services/lesson-gen`, agent emit in `apps/api`, consumer in `apps/web` — all in one PR with one CI pipeline). Suna v1 backend lives at `apps/api` with the original Suna directory layout preserved inside it to minimize merge cost when pulling upstream patches. The legacy prototype is preserved read-only in `kidpen.space---prototype/` as a reference and asset-extraction source; it is excluded from `turbo`/`pnpm` builds.

## Phase 0 — Research

> Output: [research.md](./research.md) — All "NEEDS CLARIFICATION" resolved.

**Open questions resolved by research (see `research.md` for full Decision/Rationale/Alternatives entries):**

- **Agent framework**: Suna v1 fork (vs. LangGraph / AutoGen / CrewAI / Kortix v0.8.x) — chosen for `AgentRunner` reuse and proven streaming.
- **Primary LLM**: Qwen3-32B via LiteLLM (vs. Gemini-only / GPT-4o / Typhoon) — chosen for Thai quality + cost; Gemini 2.5-Flash is fallback.
- **Mastery engine**: pyBKT (vs. DKT / IRT / custom Bayesian) — chosen for transparency, low compute, well-known parameterization.
- **DB**: Supabase-managed Postgres (vs. self-hosted PG / PlanetScale / Firebase-only) — chosen for RLS, Storage, Realtime, Auth bundle.
- **Auth**: Supabase Auth (vs. SuperTokens / Clerk / Firebase Auth) — chosen to consolidate on Supabase and avoid a 4th service for MVP.
- **Generative UI**: MCP-UI `ui://` resources rendered by a typed React registry (vs. ad-hoc JSON / Vercel AI SDK UI) — chosen for spec compliance and forward-portability.
- **Mobile**: PWA only for MVP (vs. React Native / Expo / Capacitor) — chosen for time-to-market; Phase 3 revisits.
- **Observability**: OpenTelemetry + Sentry + Grafana (vs. Datadog / New Relic) — chosen for cost and self-hosting optionality.
- **Hosting**: AWS ECS Fargate `ap-southeast-1` (Singapore today; Bangkok region once GA) for MVP (vs. EKS / GCP / Hetzner) — chosen for managed simplicity and Thai-region latency.
- **Consent law default**: Minor threshold = age 13, configurable to 20 — chosen as a defensible Thai PDPA reading without blocking the legal team.
- **Reusable prototype assets**: AuthContext (refactored), DashboardLayout, ConsentModal (re-pointed to Supabase), SetBuilderWidget, design tokens v2, schema baseline. Discarded: dual-DB code, mock `/api/index.ts`, hardcoded toxic-word list.

## Phase 1 — Design & Contracts

> Outputs (all in this spec dir):
> - [data-model.md](./data-model.md) — entities + Postgres DDL outline + RLS sketch.
> - [contracts/openapi.yaml](./contracts/openapi.yaml) — REST surface (auth, chat init, teacher, parent, admin).
> - [contracts/sse-events.md](./contracts/sse-events.md) — streamed `chat`, `widget`, `mastery`, `safety`, `done`, `error` event schema.
> - [contracts/mcp-tools.md](./contracts/mcp-tools.md) — tool signatures for all nine MCP servers.
> - [contracts/ui-widgets.schema.json](./contracts/ui-widgets.schema.json) — versioned schema for Generative-UI widget payloads.
> - [quickstart.md](./quickstart.md) — `pnpm i && pnpm dev` runbook + smoke test.

### Key design decisions (full detail in linked files)

1. **Agent topology**: 1 Supervisor (with 7 tools: `route_to_math`, `route_to_functional`, `respond_directly`, `safety_check`, `update_mastery`, `gen_ui`, `escalate_to_human`) + 1 Math sub-agent + 9 MCP services. All agents are Suna `AgentRunner` instances; sub-agents are exposed to the Supervisor as `MCPManager`-registered tools.
2. **Streaming protocol**: Server-Sent Events with frames typed as `{type: "text"|"widget"|"mastery"|"safety"|"done"|"error", payload: …}`. Reconnect via `Last-Event-ID`.
3. **Widget protocol**: Server emits MCP `ui://kidpen/<widget-type>/<id>` resources with a `mimeType: text/html;profile=mcp-app` body OR a `application/json;profile=kidpen-widget+v1` JSON body. Client `<UIResourceRenderer/>` looks up the widget renderer by `type` and `schemaVersion` in a typed registry (`packages/ui/widgets/registry.ts`).
4. **Mastery write path**: `safety-mod` → Pedagogy → `math-validator` → `pybkt-mastery` (BKT update) → Postgres write inside one transaction; failure rolls back the mastery row but logs the interaction.
5. **Cost cap**: middleware reads per-student daily cost from Redis (TTL 24h, replicated to Postgres at midnight Bangkok time); blocks if over cap; emits a friendly Thai 429.
6. **RLS policy pattern**: every learner table has `(student_id = auth.uid())` for students and `(student_id IN (SELECT student_id FROM class_members WHERE class_id IN (SELECT class_id FROM teacher_classes WHERE teacher_id = auth.uid())))` for teachers. Admins bypass via `auth.role() = 'admin'` audited via Postgres trigger.
7. **AGENTS.md** is updated to point to this plan (between `<!-- SPECKIT START -->` / `<!-- SPECKIT END -->`) so AI coding agents pick up the plan automatically.

### Re-evaluation of Constitution gates after Phase 1 design

All seven principles still PASS. The Generative-UI registry, the widget schema versioning, and the MCP-tool contracts each strengthen Principles I, VI, and VII rather than risk them.

## Complexity Tracking

> Fill ONLY if Constitution Check has violations that must be justified.

*(No violations. Section intentionally empty.)*

| Violation | Why Needed | Simpler Alternative Rejected Because |
|-----------|------------|-------------------------------------|
| *(none)*  | *(none)*   | *(none)*                             |

## Next Step

Run `/speckit-tasks` to generate the dependency-ordered, MVP-shippable task list (`tasks.md`) from this plan + spec.
