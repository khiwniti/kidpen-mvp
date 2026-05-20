---
description: "Dependency-ordered task list for the kidpen.space MVP — Socratic AI Tutor for Thai Secondary Students."
---

# Tasks: kidpen.space MVP — Socratic AI Tutor for Thai Secondary Students

**Input**: Design documents from `specs/001-kidpen-space-mvp/`

**Prerequisites**: [plan.md](./plan.md), [spec.md](./spec.md), [research.md](./research.md), [data-model.md](./data-model.md), [contracts/](./contracts/), [quickstart.md](./quickstart.md), [.specify/memory/constitution.md](../../.specify/memory/constitution.md)

**Tests**: REQUIRED. Constitution Principle IV mandates Test-First Development. Tests are explicitly **NOT optional** for this feature.

**Organization**: Tasks are grouped first by phase (Setup → Foundational → US1 → US2 → US3 → US4 → US5 → Polish). Within user-story phases, the strict order is: contract/data tests → model/migration → service → endpoint → UI → integration test. `[P]` = parallelizable (different files, no incomplete prereqs). `[USn]` ties the task to a user story from spec.md.

## Path Conventions

Per [plan.md § Project Structure](./plan.md#project-structure), this is a **pnpm + Turborepo monorepo** with:

- Web app: `apps/web/` (Next.js 15 + React 19 + Tailwind v4)
- Backend: `apps/api/` (FastAPI fork of Suna v1)
- MCP services: `services/<name>/` (Python)
- Database: `packages/db/` (migrations + seeds + pgtap)
- UI library: `packages/ui/` (Design System v2 tokens + components)
- Shared types/schemas: `packages/shared/`
- i18n: `packages/i18n/`
- Config presets: `packages/config/`
- Infra: `infra/`
- Reference (read-only): `kidpen.space---prototype/`

---

## User Story Index

| ID | Story | Priority | Phase |
|----|-------|----------|-------|
| US1 | Thai ม.2 student learns "Sets" by being asked, never told | P1 | Phase 3 |
| US2 | Parent gives, reviews, and revokes consent for their child | P1 | Phase 4 |
| US3 | Teacher monitors a class's mastery and safety incidents | P2 | Phase 5 |
| US4 | Operators can observe, debug, and cap costs | P2 | Phase 6 |
| US5 | Content authors seed and govern the IPST curriculum | P3 | Phase 7 |

---

## Phase 1 — Setup (Shared Infrastructure)

**Purpose**: Bring up the monorepo, tooling, and dev environment that all subsequent work depends on. No business logic.

- [ ] T001 Initialize pnpm + Turborepo monorepo at repo root with `pnpm-workspace.yaml`, `turbo.json`, root `package.json` (scripts: `dev`, `build`, `test`, `lint`, `type-check`), `tsconfig.base.json`, `pyproject.toml`, `Makefile`, `.gitignore`, `.editorconfig`, `.nvmrc`, `mise.toml`.
- [ ] T002 [P] Add `packages/config/` with shared **ESLint flat config**, **Biome** config, **Prettier** rules, **stylelint**, root `tsconfig.base.json`, **ruff** + **mypy** (`strict: true`) configs, **commitlint** + **husky** + **lint-staged** for conventional commits.
- [ ] T003 [P] Scaffold `apps/web/` with Next.js 15 (App Router), React 19, TypeScript `strict`, Tailwind v4, `next-themes`, `next-i18n-router`, default Thai locale. Initial `app/layout.tsx`, `app/page.tsx`, `vitest.config.ts`, `playwright.config.ts`.
- [ ] T004 [P] Scaffold `apps/api/` as a FastAPI project that vendors **Suna v1 (frozen)** as a sub-tree at `apps/api/vendor/suna/` and re-exports `AgentRunner`, `ThreadManager`, `ResponseProcessor`, `MCPManager`, `PromptManager`. Include `pyproject.toml` (uv), `pytest.ini`, `mypy.ini`.
- [ ] T005 [P] Scaffold `packages/db/` with Supabase CLI integration (`supabase/config.toml`), `migrations/` and `seeds/` directories, `tests/` for pgtap, npm script `db:migrate` / `db:seed` / `db:reset` / `db:test:rls`.
- [ ] T006 [P] Scaffold `packages/ui/` with empty `tokens.css`, `tailwind-preset.ts`, `components/`, `widgets/`, `icons/`, Storybook 8 setup.
- [ ] T007 [P] Scaffold `packages/shared/` (Zod schemas + TS types), `packages/i18n/` (`th/` and `en/` namespace dirs).
- [ ] T008 [P] Scaffold `services/{math-validator,ipst-curriculum,pybkt-mastery,thai-nlp,lesson-gen,safety-mod,rag-curriculum,code-runner,analytics}/` each as a Python MCP server skeleton (`server.py`, `pyproject.toml`, `Dockerfile`, `tests/`).
- [ ] T009 [P] Add `docker-compose.yml` at root with services: `postgres` (Supabase image), `redis:7`, `daytona`, all 9 `services/*` containers, with healthchecks and a shared `kidpen-net` network.
- [ ] T010 [P] Create `.env.example` enumerating every required env var (`SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `QWEN3_API_KEY`, `GEMINI_API_KEY`, `OPENAI_API_KEY`, `LITELLM_GATEWAY_URL`, `MINOR_AGE_THRESHOLD=13`, `COST_CAP_DAILY_USD`, `COST_CAP_DAILY_ORG_USD`, `SENTRY_DSN`, `OTEL_EXPORTER_OTLP_ENDPOINT`, `REDIS_URL`, `DAYTONA_URL`).
- [ ] T011 [P] Add `.github/workflows/ci.yml` with jobs: `lint`, `type-check`, `test:unit`, `test:contract`, `test:rls`, `test:e2e`, `bundle-budget`, `lighthouse-ci`, `audit`. Required-checks block merging without all green.
- [ ] T012 Add `infra/terraform/` skeleton (state in Terraform Cloud) targeting AWS `ap-southeast-1` with placeholders for ECS Fargate, ALB, ElastiCache, Supabase project link, Cloudflare CDN.
- [ ] T013 Add `infra/runbooks/README.md`, `infra/k6/` placeholders, root `SECURITY.md`, `CODE_OF_CONDUCT.md`, `CONTRIBUTING.md` referencing the Constitution.

**Checkpoint**: `pnpm install && pnpm dev` boots all apps and services; CI runs (and may legitimately fail at this stage on missing tests).

---

## Phase 2 — Foundational (Blocking Prerequisites)

**Purpose**: Core infrastructure that MUST be complete before ANY user story can be implemented. Database schema, auth, design tokens, agent skeleton, telemetry — none of it user-visible yet, all of it required by every user story.

### Database & Persistence

- [ ] T014 [P] Write **pgtap RLS test harness** in `packages/db/tests/setup.sql` that creates synthetic `auth.users`, students, teachers, admins, and exposes helper functions for impersonation; ensure `pnpm db:test:rls` runs `pg_prove` against ephemeral Postgres in CI.
- [ ] T015 Author `packages/db/migrations/0001_init_schema.sql` per [data-model.md](./data-model.md) — all tables with PKs, FKs, types, defaults, indexes (NO data; NO RLS yet — that's a separate migration to keep RLS tests focused).
- [ ] T016 Author `packages/db/migrations/0002_pgcrypto_pii.sql` enabling `pgcrypto`, adding `*_enc bytea` columns and `pgp_sym_encrypt`/`pgp_sym_decrypt` helper functions keyed off a Supabase Vault secret.
- [ ] T017 [P] Write failing pgtap tests in `packages/db/tests/rls/student.spec.sql` asserting: a student can read own `user_profiles`, `student_kc_mastery`, `student_interactions`; cannot read another student's rows; cannot SELECT `consent_records` of others.
- [ ] T018 [P] Write failing pgtap tests in `packages/db/tests/rls/teacher.spec.sql` asserting: a teacher can read mastery rows of students in own classes only; cannot read raw `student_interactions.tutor_response_md` unless `escalated_safety_event_id IS NOT NULL`.
- [ ] T019 [P] Write failing pgtap tests in `packages/db/tests/rls/admin.spec.sql` asserting: admin reads succeed AND insert a row in `auth_audit_log` via trigger.
- [ ] T020 [P] Write failing pgtap tests in `packages/db/tests/rls/consent.spec.sql` asserting: `consent_records` is INSERT-only (UPDATE/DELETE denied at role level), and a trigger populates `prev_hash` chaining.
- [ ] T021 Author `packages/db/migrations/0003_rls_policies.sql` implementing all RLS policies and triggers from [data-model.md § RLS policy sketch](./data-model.md#rls-policy-sketch-illustrative); confirm T017–T020 now PASS.
- [ ] T022 [P] Author `packages/db/migrations/0004_consent_audit.sql` adding insert-only role grant, hash-chain trigger, and append-only constraints on `consent_records` and `auth_audit_log`.
- [ ] T023 [P] Author `packages/db/migrations/0005_safety_log.sql`, `0006_cost_usage.sql` (include `CHECK (cost_usd IS NOT NULL AND cost_usd >= 0)` on the per-LLM-call ledger per Constitution V), `0007_pgvector_curriculum.sql`.
- [ ] T024 Add CI lint script `packages/db/lint-migration.ts` that fails any migration adding a learner table without a corresponding RLS policy in the same PR (Constitution III enforcement).

### Auth & Identity

- [ ] T025 [P] Implement `apps/web/lib/supabase.ts` and server-side `apps/web/lib/supabase-server.ts` (cookie-bound) using `@supabase/ssr`.
- [ ] T026 Implement Supabase Auth handlers in `apps/web/app/(auth)/` for sign-up (email/password + Google OAuth), sign-in, sign-out, magic link, password reset. All UI strings via i18n `auth` namespace.
- [ ] T027 Implement post-signup hook (Postgres function + Edge Function trigger) in `packages/db/migrations/0008_user_profile_sync.sql` that mirrors `auth.users` → `user_profiles` with `account_status='pending_parental_consent'` when `birth_year` indicates minor.
- [ ] T028 [P] Implement `apps/api/middleware/auth.py` that verifies Supabase JWT, loads `user_profiles`, attaches role + class memberships to the request context.
- [ ] T029 Write contract tests in `apps/api/tests/contract/test_auth_me.py` asserting `GET /v1/auth/me` returns the OpenAPI-shaped `UserProfile` for a valid JWT and 401 otherwise; ensure tests fail before implementation.
- [ ] T030 Implement `GET /v1/auth/me` in `apps/api/routes/auth.py`; T029 turns green.

### Design system & i18n foundation

- [ ] T031 [P] Port the canonical "Spark of Joy" v2 design tokens into `packages/ui/tokens.css` (CSS custom properties for color, spacing, radius, shadow, typography, motion, z-index, plus dark-mode block via `prefers-color-scheme`). Source: `kidpen-design-system-v2.html`.
- [ ] T032 [P] Author `packages/ui/tailwind-preset.ts` exposing tokens as Tailwind v4 theme tokens; consumed by `apps/web/tailwind.config.ts`.
- [ ] T033 [P] Add `packages/ui/components/` baseline: `Button`, `Card`, `Input`, `Modal`, `Badge`, `ChatBubble`, `ProgressBar` — all consuming tokens only. Storybook stories per component.
- [ ] T034 [P] Add Storybook visual-regression CI job that fails on token drift (Chromatic or Storybook test-runner).
- [ ] T035 [P] Initialize `packages/i18n/th/{common,auth,marketing,student,teacher,parent,admin,errors,safety}.json` and English fallback. Add CI script `pnpm i18n:check` that fails if a key exists in `th/` but not `en/` (or vice versa).

### Agent runtime & MCP scaffolding

- [ ] T036 Configure LiteLLM model registry in `apps/api/core/models/registry.py` with Qwen3-32B (primary) + Gemini-2.5-Flash (fallback) + OpenAI Moderation client; per-call cost recording into Postgres `cost_usage`.
- [ ] T037 Implement Supervisor agent skeleton at `apps/api/core/agents/supervisor/{prompt.md,tools.py,runner.py}` with the seven tools from [contracts/mcp-tools.md](./contracts/mcp-tools.md) registered but stubbed.
- [ ] T038 [P] Implement Math sub-agent skeleton at `apps/api/core/agents/math/{prompt.md,tools.py,runner.py}`; expose it as a tool to the Supervisor via `MCPManager`.
- [ ] T039 [P] Implement minimal MCP server stubs (health endpoints + tool registration) in each `services/*/server.py` matching tool signatures in [contracts/mcp-tools.md](./contracts/mcp-tools.md). Each service has its own `tests/test_health.py`.
- [ ] T040 Implement SSE streaming infrastructure in `apps/api/lib/sse.py` with frame envelope, `Last-Event-ID` resume, Redis pub/sub backbone, 15s `: keepalive` heartbeats; matches [contracts/sse-events.md](./contracts/sse-events.md).
- [ ] T041 Write contract tests in `apps/api/tests/contract/test_sse_envelope.py` validating frame schema for `text|widget|mastery|safety|done|error`.

### Observability & cost

- [ ] T042 [P] Add OpenTelemetry SDK initialization in `apps/api/lib/telemetry.py` and each `services/*/telemetry.py`; auto-instrument FastAPI, httpx, asyncpg, redis. Exporter via `OTEL_EXPORTER_OTLP_ENDPOINT`.
- [ ] T043 [P] Add Sentry init (`sentry-sdk`) in both `apps/web/instrumentation.ts` and `apps/api/lib/sentry.py`; release health enabled.
- [ ] T044 Implement structured logger in `apps/api/lib/logging.py` emitting JSON with `trace_id`, hashed `student_id`, `kc_id`, `agent`, `model`, `cost_usd`. Use it from middleware so every request is logged.
- [ ] T045 Implement per-student daily cost cap middleware in `apps/api/middleware/cost_cap.py` (Redis hot path, write-through to `cost_usage`); returns Thai 429 with `Error` schema when over cap; tests in `apps/api/tests/unit/test_cost_cap.py`.

### Bootstrapping the web app shell

- [ ] T046 Build root `apps/web/app/layout.tsx` with Thai font preload (Outfit + IBM Plex Sans Thai + JetBrains Mono), `<NextIntlClientProvider>`, `<ThemeProvider>` honoring `prefers-color-scheme`, `<TelemetryProvider>`, error boundary.
- [ ] T047 [P] Implement PWA manifest + Workbox service worker scaffold in `apps/web/public/manifest.json`, `apps/web/app/sw.ts`; offline boilerplate page in `apps/web/app/offline/page.tsx`.
- [ ] T048 [P] Implement performance-budget CI script `apps/web/scripts/check-bundle.ts` failing routes > 250 KB gzipped; wire into `bundle-budget` job.
- [ ] T049 [P] Add Lighthouse CI config (`lighthouserc.js`) asserting `performance ≥ 85` mobile on `/`, `/dashboard`, `/learn/[kcId]`.
- [ ] T050 [P] Add Playwright + axe-core a11y harness in `apps/web/tests/e2e/a11y.spec.ts` running against marketing page (initial check; expanded per story).

**Checkpoint**: All foundational tests (RLS, contracts, a11y, bundle-size) exist and pass on a `Hello World` shell. No user-visible learning behavior yet. We can now implement user stories in priority order.

---

## Phase 3 — User Story 1 (P1): Socratic Math Learning Loop

**Story goal**: A Thai ม.2 student opens kidpen.space, signs up with consent, picks a Math KC ("Sets"), and engages in a Socratic learning loop with mastery tracking and an interactive widget — without ever being told the final answer above the Atomic-Steps floor.

**Independent test**: Run `pnpm --filter @kidpen/web test:e2e -- --grep "happy path: socratic loop"`. Must pass: signup → consent → curriculum tree → Sets KC → 6+ chat turns including one wrong + one correct → widget renders → mastery delta verifiable in Postgres → resume on relogin.

**Maps to**: spec.md FR-001, FR-002, FR-007–FR-018, FR-022–FR-025, FR-029, FR-036–FR-039 + SC-001..SC-003, SC-007..SC-011, SC-015, SC-016.

### US1 — Tests first (Red)

- [ ] T051 [P] [US1] Write failing pgtap test `packages/db/tests/data/seed_math_m1_m3.spec.sql` asserting that after `db:seed`, ≥ 20 KCs exist with `course.subject='math'`, all have non-null `ipst_standard_code`, all have valid `bkt_params` ranges, all have ≥ 1 `lesson_template` and ≥ 1 `quiz_item`.
- [ ] T052 [P] [US1] Write failing contract test `apps/api/tests/contract/test_curriculum_endpoints.py` for `GET /v1/curriculum/courses` and `GET /v1/curriculum/kcs/{kcId}` matching [openapi.yaml](./contracts/openapi.yaml).
- [ ] T053 [P] [US1] Write failing contract test `apps/api/tests/contract/test_chat_init.py` for `POST /v1/chat/init` (returns session_id + history + mastery).
- [ ] T054 [P] [US1] Write failing contract test `apps/api/tests/contract/test_chat_stream.py` exercising `POST /v1/chat/stream` end-to-end and asserting frame ordering (`text*` → optional `widget*` → optional `mastery` → exactly one `done`) and that NO `text` frame contains the literal expected answer when scaffolding ≠ `Atomic` (uses an injected expected-answer fixture).
- [ ] T055 [P] [US1] Write failing unit test `apps/api/tests/unit/test_supervisor_socratic_guardrail.py` running 50 synthetic incorrect-answer turns at scaffolding levels above `Atomic`; asserts ≥ 95% of tutor responses do NOT contain the answer string (SC-003).
- [ ] T056 [P] [US1] Write failing unit test `services/pybkt-mastery/tests/test_bkt_update.py` asserting Bayesian update math against known fixtures and idempotency on `(trace_id, student_id, kc_id)`.
- [ ] T057 [P] [US1] Write failing unit test `services/math-validator/tests/test_validate.py` covering numeric, expression (sympy.simplify), set-equality, and MC validators.
- [ ] T058 [P] [US1] Write failing unit test `services/safety-mod/tests/test_pii_redaction.py` covering Thai phone numbers, ID cards, emails, addresses; asserts `redacted_text` masks PII while preserving sentence structure.
- [ ] T059 [P] [US1] Write failing Playwright E2E `apps/web/tests/e2e/us1-socratic-loop.spec.ts` covering the full Independent Test scenario.

### US1 — Database & seed

- [ ] T060 [US1] Implement `packages/db/migrations/0008_seed_math_kcs_m1_m3.sql` (or YAML→SQL build) seeding 20 IPST-aligned Math KCs (ม.1–ม.3) with prerequisites, BKT priors, lesson templates (Sets, linear equations, fractions, ratios, etc.), and ≥ 2 parameterized quiz items each. Confirm T051 turns green.
- [ ] T061 [P] [US1] Generate curriculum embeddings in `services/rag-curriculum/scripts/index_curriculum.py` (sentence-transformers multilingual-mpnet) and write into `curriculum_embeddings` table.

### US1 — MCP services (real implementations)

- [ ] T062 [P] [US1] Implement `services/math-validator/server.py` with `math.validate_answer` (SymPy) and `math.generate_steps`. Confirm T057 turns green.
- [ ] T063 [P] [US1] Implement `services/pybkt-mastery/server.py` with `bkt.get_mastery`, `bkt.update`, `bkt.recommend_difficulty`. pyBKT model warmed at startup; idempotency keyed on `trace_id`. Confirm T056 turns green.
- [ ] T064 [P] [US1] Implement `services/ipst-curriculum/server.py` with `ipst.lookup_kc`, `ipst.next_recommended_kc` reading Postgres directly via service-role.
- [ ] T065 [P] [US1] Implement `services/thai-nlp/server.py` with PyThaiNLP `thai.tokenize`, `thai.normalize`.
- [ ] T066 [P] [US1] Implement `services/lesson-gen/server.py` with `lesson.generate_practice` rendering Jinja2 + SymPy parameterization, returning a Markdown body and an optional widget payload conforming to [ui-widgets.schema.json](./contracts/ui-widgets.schema.json).
- [ ] T067 [P] [US1] Implement `services/safety-mod/server.py` with `safety.check`: OpenAI Moderation + Thai blocklist + PII regex; deterministic redaction. Confirm T058 turns green.
- [ ] T068 [P] [US1] Implement `services/rag-curriculum/server.py` with `rag.query` over `curriculum_embeddings` (pgvector cosine).

### US1 — Backend agents & endpoints

- [ ] T069 [US1] Author Supervisor system prompt at `apps/api/core/agents/supervisor/prompt.md` codifying: Socratic enforcement, never-tell rule above Atomic, Thai persona, 7 tools enumeration, refusal patterns. (Constitution Principle I.)
- [ ] T070 [US1] Implement Supervisor `runner.py` orchestration: `safety.check` → if pass, `bkt.get_mastery` → choose scaffolding → call Math sub-agent or `respond_directly` → maybe `gen_ui` → `bkt.update` (if answer evaluable) → emit SSE frames.
- [ ] T071 [US1] Author Math sub-agent prompt at `apps/api/core/agents/math/prompt.md` and implement `runner.py` with structured-output mode that returns `{draft_response, ui_resources?, mastery_signal, next_action_hint}` rather than free text.
- [ ] T072 [US1] Implement `apps/api/routes/curriculum.py` with `GET /v1/curriculum/courses`, `GET /v1/curriculum/kcs/{kcId}`. Confirm T052 turns green.
- [ ] T073 [US1] Implement `apps/api/routes/chat.py` with `POST /v1/chat/init` and `POST /v1/chat/stream` (SSE). Confirm T053, T054 turn green.
- [ ] T074 [US1] Implement `GET /v1/student/mastery` in `apps/api/routes/student.py`.
- [ ] T075 [US1] Implement PII redaction layer `apps/api/lib/thai_redact.py` and wire it into the chat ingress before any LLM call (FR-029); add unit test.
- [ ] T076 [US1] Confirm Supervisor Socratic guardrail (T055) is now green; if not, iterate prompt + structured-output schema until ≥ 95% pass on the 50-turn fixture.

### US1 — Web app: learner surfaces

- [ ] T077 [P] [US1] Implement marketing landing at `apps/web/app/(marketing)/page.tsx` — port hero/animations from `kidpen.space---prototype/src/pages/Landing.tsx`, retheme via tokens, Thai-first copy.
- [ ] T078 [US1] Implement age-gated signup + parental-consent modal at `apps/web/app/(auth)/signup/page.tsx`, porting `kidpen.space---prototype/src/components/ConsentModal.tsx` but **persisting to Supabase `consent_records`** via `POST /v1/consent` (replaces localStorage).
- [ ] T079 [US1] Implement student dashboard at `apps/web/app/(student)/dashboard/page.tsx` showing IPST curriculum tree for the learner's grade with mastery indicators and prerequisite gating; data via React Query against `/v1/curriculum/courses` + `/v1/student/mastery`.
- [ ] T080 [US1] Implement `apps/web/app/(student)/learn/[kcId]/page.tsx`: chat layout with input, streaming bubble renderer, mastery indicator, scaffolding badge, KaTeX for math, react-markdown.
- [ ] T081 [US1] Implement SSE client hook `apps/web/lib/use-chat-stream.ts` consuming the SSE protocol from [contracts/sse-events.md](./contracts/sse-events.md), with `Last-Event-ID` reconnect and per-frame typed handlers.
- [ ] T082 [P] [US1] Build Generative-UI widget registry at `packages/ui/widgets/registry.ts` (typed dispatcher keyed on `type` + `schema_version`, with graceful unknown fallback).
- [ ] T083 [P] [US1] Port `SetBuilderWidget` from `kidpen.space---prototype/src/pages/LearningSession.tsx` to `packages/ui/widgets/SetBuilder.tsx` — schema-validated against [ui-widgets.schema.json](./contracts/ui-widgets.schema.json).
- [ ] T084 [P] [US1] Implement additional widgets `MultipleChoiceVisual.tsx`, `NumberLine.tsx`, `VennDiagram.tsx` per the schema (sufficient widget vocabulary for the seeded 20 KCs).
- [ ] T085 [US1] Wire `<UIResourceRenderer/>` into the chat surface so MCP `ui://` resources are dispatched to the registry.
- [ ] T086 [P] [US1] Implement Workbox runtime caching: pre-cache shell routes; runtime-cache the next 3 KCs in the learner's path; queue interactions while offline and sync on reconnect (FR-039).
- [ ] T087 [P] [US1] Implement i18n strings (Thai + English) for all US1 routes (`marketing`, `auth`, `student`, `errors`).
- [ ] T088 [US1] Confirm Playwright E2E (T059) and a11y (axe-core on `/`, `/dashboard`, `/learn/[kcId]`) are green; Lighthouse mobile ≥ 85 on those routes.

**US1 Checkpoint**: A new student can sign up with consent, open the Sets KC, complete a Socratic dialogue with widget interaction, and have mastery persist across sessions. **The MVP is shippable to a closed-beta learner cohort at this checkpoint** (US2 still required for under-13 onboarding completeness).

---

## Phase 4 — User Story 2 (P1): Parental Consent

**Story goal**: A parent receives a Thai-language verification email, confirms consent, can request data export, and can revoke consent — all with PostgreSQL-persisted audit trail and SLA-bound deletion.

**Independent test**: Register a child below threshold; confirm parent email is sent and contains a verification link; click link → consent recorded → child account flips to `active`. Then revoke → child account suspends within 5 minutes; deletion job queued and audited.

**Maps to**: FR-001, FR-003–FR-006, FR-027 + SC-004, SC-005.

### US2 — Tests first

- [ ] T089 [P] [US2] Write failing pgtap test `packages/db/tests/rls/parent_verification.spec.sql` covering parent email flow + hash-chain integrity of `consent_records`.
- [ ] T090 [P] [US2] Write failing contract test `apps/api/tests/contract/test_consent_endpoints.py` for `POST /v1/consent`, `POST /v1/parent/verify`, `POST /v1/dsr`.
- [ ] T091 [P] [US2] Write failing unit test `apps/api/tests/unit/test_consent_revocation.py` asserting that revocation suspends the account within 5 minutes (using time-skipping fixture) and enqueues a deletion Dramatiq job.
- [ ] T092 [P] [US2] Write failing E2E `apps/web/tests/e2e/us2-parent-consent.spec.ts` simulating: minor signup → parent verifies via test email-trap → child active → parent revokes → child suspended.

### US2 — Implementation

- [ ] T093 [US2] Implement `POST /v1/consent` in `apps/api/routes/consent.py` with HMAC-signed `consent_records` row + `prev_hash` chaining (delegates to `0004_consent_audit.sql` triggers).
- [ ] T094 [US2] Implement `POST /v1/parent/verify` validating signed token from email, marking child account `active`, idempotent.
- [ ] T095 [US2] Implement parent verification email template (Thai + English) using Supabase Auth Email Hook or a dedicated SMTP service; rendered via React Email.
- [ ] T096 [US2] Implement `POST /v1/dsr` (export/delete/correct) creating a `data_subject_requests` row and enqueueing a Dramatiq worker.
- [ ] T097 [US2] Implement Dramatiq worker `apps/api/workers/dsr_worker.py` performing export (signed Supabase Storage URL with anonymized JSON bundle) and deletion (PII purge with audit-row preservation).
- [ ] T098 [US2] Implement Dramatiq worker `apps/api/workers/consent_revocation_worker.py` that suspends the account, terminates active sessions (Redis pub/sub `force_disconnect`), cancels in-flight LLM calls, and enqueues PII deletion.
- [ ] T099 [P] [US2] Implement parent portal at `apps/web/app/(parent)/page.tsx` with: pending verification CTA, child summary (subjects, time-on-platform), DSR request form, revoke-consent button (with double-confirm).
- [ ] T100 [P] [US2] Implement parent verification landing at `apps/web/app/(parent)/verify/[token]/page.tsx`.
- [ ] T101 [P] [US2] i18n strings (`parent` namespace) — Thai default, English fallback.
- [ ] T102 [US2] Confirm T089–T092 green and SC-004 measurable: 100% under-threshold accounts gated by verified consent before any learner endpoint succeeds.

**US2 Checkpoint**: PDPA + COPPA-equivalent compliance demonstrably enforced; closed beta can onboard under-threshold learners.

---

## Phase 5 — User Story 3 (P2): Teacher Class Monitoring

**Story goal**: A teacher sees their class's mastery heatmap, drills into per-student per-KC detail, and reviews safety incidents — without seeing raw chat content unless an event is escalated.

**Independent test**: Provision a teacher with one class of 3 students; teacher dashboard renders heatmap < 3 s, attempts to access an out-of-class student return 403, and the safety queue shows synthetically injected events.

**Maps to**: FR-002, FR-019–FR-021, FR-026.

### US3 — Tests first

- [ ] T103 [P] [US3] Write failing pgtap test `packages/db/tests/rls/teacher_class.spec.sql` with positive + negative cases (teacher can SELECT mastery of students in own class only; raw `tutor_response_md` denied unless escalated).
- [ ] T104 [P] [US3] Write failing contract test `apps/api/tests/contract/test_teacher_endpoints.py` covering `GET /v1/teacher/classes`, `/heatmap`, `/safety`, `PATCH /v1/teacher/safety`.
- [ ] T105 [P] [US3] Write failing E2E `apps/web/tests/e2e/us3-teacher-dashboard.spec.ts`.

### US3 — Implementation

- [ ] T106 [US3] Implement `apps/api/routes/teacher.py` with the four endpoints; authorization derives from `teacher_classes` join.
- [ ] T107 [P] [US3] Implement `services/analytics/server.py` with `analytics.kc_aggregate` (RLS-respecting Postgres queries, no admin escalation).
- [ ] T108 [US3] Implement teacher dashboard at `apps/web/app/(teacher)/dashboard/page.tsx` (mastery heatmap, students × KCs).
- [ ] T109 [P] [US3] Implement teacher classes page at `apps/web/app/(teacher)/classes/page.tsx`.
- [ ] T110 [P] [US3] Implement teacher safety queue at `apps/web/app/(teacher)/safety/page.tsx` with `Mark Reviewed` and `Escalate` actions; audit-logs reviewer.
- [ ] T111 [P] [US3] i18n strings (`teacher` namespace).
- [ ] T112 [US3] Confirm a11y + Lighthouse on teacher routes; tests T103–T105 green.

---

## Phase 6 — User Story 4 (P2): Operator Observability & Cost

**Story goal**: An SRE can correlate any chat turn end-to-end via a single trace id; per-student cost cap throttles gracefully; org-wide cost alarms fire at 80%.

**Independent test**: Run k6 load (50 concurrent simulated learners); confirm logs+traces+cost rows correlate by `trace_id` for a 100-request sample; force a synthetic student over the daily cap and confirm Thai 429 response and friendly UI; force org-wide budget over 80% and confirm a Grafana alert fires.

**Maps to**: FR-031–FR-035 + SC-007, SC-009, SC-012, SC-013, SC-014.

- [ ] T113 [P] [US4] Build Grafana dashboards (Tempo traces, Loki logs, Mimir metrics) for: chat first-token p95, full-response p95, per-MCP latency, LLM cost rolling 24h, error rate, RLS denial rate.
- [ ] T114 [P] [US4] Configure Grafana alerting rules: SLO breach (first-token p95 > 1.5s for 5m), org-wide cost ≥ 80%, Sentry release-health degradation; alert channel = on-call.
- [ ] T115 [P] [US4] Implement `infra/k6/socratic-loop.k6.ts` simulating 50 concurrent learners; runnable in CI nightly + pre-release.
- [ ] T116 [US4] Implement org-wide cost-cap watchdog as a periodic Dramatiq job summing `cost_usage`; at 80% raises a metric for Grafana to alert on.
- [ ] T117 [P] [US4] Implement client-side fallback UI for ALL degraded-mode paths in Thai (per FR-014): `429 cost_cap`, `error model_timeout`, MCP-server unreachable, BKT-engine unavailable, SSE-stream broken (reconnect banner), offline mode (Workbox), and prerequisite-locked-KC. Single `<DegradedBanner/>` component in `apps/web/components/feedback/`; each variant has a Thai string + retry/help CTA; no English fallback strings; no stack traces leaked. Unit-tested in `apps/web/tests/unit/degraded-banner.spec.ts`.
- [ ] T118 [US4] Author runbooks in `infra/runbooks/`: SLO breach, cost spike, RLS denial wave, model fallback failure, parent-email delivery failures, deletion-job failure.
- [ ] T119 [US4] Confirm trace-correlation sampling test: pick 100 random `student_interactions` rows; for each, confirm matching log + Tempo trace + `cost_usage` row exist (SC-012).

---

## Phase 7 — User Story 5 (P3): Content Pipeline

**Story goal**: A pedagogy author commits a YAML KC bundle; CI validates schema + IPST + BKT priors + reviewer-signoff label; staging applies it; production promotion is blocked without sign-off.

**Independent test**: Open a PR adding a new KC with deliberately invalid `bkt_params` → CI fails with a clear error. Fix → CI green → after `pedagogy-review` label is added, deploy promotes.

**Maps to**: FR-040, FR-041 + SC-015, SC-016.

- [ ] T120 [P] [US5] Define content bundle schema at `packages/db/seeds/schema.json` (KC + lessons + quizzes + reviewer metadata).
- [ ] T121 [P] [US5] Implement `packages/db/seeds/build.ts` that compiles YAML bundles → SQL migration; CI fails on schema mismatch, missing IPST code, BKT params out of range.
- [ ] T122 [US5] Implement GitHub Actions workflow `.github/workflows/content.yml` that requires the `pedagogy-review` label before merging changes under `packages/db/seeds/` and before promoting from staging to prod.
- [ ] T123 [P] [US5] Add a content-author quickstart at `infra/runbooks/authoring.md` and a sample YAML KC bundle as a template.
- [ ] T124 [P] [US5] Implement `packages/db/tests/data/ipst_invariant.spec.sql` asserting: every row in `knowledge_components` has a non-null `ipst_standard_code` (SC-016).
- [ ] T125 [US5] Implement a "report content issue" UI on learner + teacher routes that creates a `safety_events` row of category `other`, severity 1; surfaces in the safety queue.

---

## Phase 8 — Polish & Cross-Cutting Concerns

**Purpose**: Production readiness — performance, security, documentation, deploy runbook, beta launch checklist.

### Security & compliance hardening

- [ ] T126 [P] Run a Privacy Impact Assessment (PIA) using `infra/runbooks/pia-template.md`; document residual risks; legal sign-off captured in `docs/compliance/pia-2026-q3.md`.
- [ ] T127 [P] Pen-test target list (auth, RLS bypass, injection, prompt-injection, SSRF on widget assets, MCP tool tampering); engage external auditor or run with OWASP ZAP CI.
- [ ] T128 [P] Implement WAF rules + rate limits at the ALB (`infra/terraform/alb.tf`) per FR-028.
- [ ] T129 [P] Verify all PII columns (`*_enc`) are encrypted at rest; rotate the `pgcrypto` master key via Supabase Vault and document procedure.
- [ ] T130 [P] Backup + DR drill: simulate Postgres restore from PITR; document RPO ≤ 5 min, RTO ≤ 30 min in `infra/runbooks/dr.md`.

### Performance & scale

- [ ] T131 [P] Load-test target: 50 concurrent learners sustained 10 min, p95 first-token ≤ 1.5s. Capture results in `infra/k6/results-mvp.md`.
- [ ] T132 [P] Cache audit: ensure agent configs hit Redis (TTL 3600s) and user context (TTL 900s) per Suna conventions; verify no N+1 queries on dashboard load.
- [ ] T133 [P] Bundle audit on every learner route ≤ 250 KB gzip; refactor any offender to lazy boundary.

### Accessibility & i18n

- [ ] T134 [P] Manual a11y audit on every learner-facing route by a screen-reader user (NVDA + VoiceOver iOS); fix issues; record evidence in `docs/a11y/audit-2026-q3.md`.
- [ ] T135 [P] Translation review by a Thai pedagogy reviewer for all user-facing strings; sign-off captured in `packages/i18n/REVIEW.md`.

### Documentation & onboarding

- [ ] T136 [P] Update root `README.md`, finalize `quickstart.md`, write `docs/architecture.md` mirroring [plan.md](./plan.md), publish a public `docs/handbook/` with the Constitution and key flows.
- [ ] T137 [P] Record a 5-minute teacher-onboarding video; add to onboarding email.
- [ ] T138 [P] Beta-launch checklist in `infra/runbooks/launch.md`: env keys rotated, alerts wired, on-call schedule, rollback procedure (Terraform + Supabase migration revert), legal sign-off, partner-school MoU.

### Final validation

- [ ] T139 Run `/speckit-analyze` (cross-artifact consistency) and address every reported drift.
- [ ] T140 Run `/speckit-checklist` to generate per-principle compliance checklists; tick every item or document a reasoned waiver.
- [ ] T141 Tag `v0.1.0-mvp`; deploy to production via Terraform; smoke-test the full Independent-Test scenario from US1–US5 in production with a synthetic test user; archive the test plan in `infra/runbooks/v0.1.0-mvp-validation.md`.
- [ ] T142 Closed-beta partner enrollment: ≥ 1 institution, ≥ 10 teachers, ≥ 1,000 student seats provisioned (SC-017 baseline).

### Post-analyze polish additions (A3, A6, A14, A4)

- [ ] T143 [P] [US1] Write failing unit test `services/lesson-gen/tests/test_parameterization_variance.py` asserting that `lesson.generate_practice(kc_id, seed=A)` and `…seed=B)` produce different rendered problems over N=50 samples with the same KC (covers FR-018; closes analyzer finding A3). Implementation: `lesson-gen` MUST accept a `seed` argument and route it into Jinja2 + SymPy parameter sampling.
- [ ] T144 [P] Implement a first-party, consent-respecting NPS micro-survey in `apps/web/components/feedback/NpsBanner.tsx`: server-side eligibility check (only after ≥ 5 completed sessions; per-user max 1 prompt / 90 days), Thai copy, stores response in a new `nps_responses` table (RLS: subject reads own; admin reads all audit-logged); admin dashboard tile aggregates score (closes analyzer finding A6; supports SC-018). Add `packages/db/migrations/0009_nps_responses.sql`.
- [ ] T145 [P] Add stylelint rules `color-no-hex` and `declaration-property-value-disallowed-list` (banning raw hex / `rgb(` / `hsl(` in component CSS) to `packages/config/stylelint.config.js`; wire into the `lint` CI job so CI fails on inline hex in `apps/web/**` and `packages/ui/components/**` (Constitution VII enforcement; closes analyzer finding A14).
- [ ] T146 [P] Configure log + trace retention in `infra/terraform/observability.tf` to **30 days hot / 1 year cold** per FR-035 (Loki retention policy + S3 lifecycle on the cold tier); document in `infra/runbooks/observability.md` (closes analyzer finding A4).

**MVP Done** when every Phase 8 task (T126–T146) is checked AND every SC in [spec.md § Success Criteria](./spec.md#success-criteria-mandatory) has a measured baseline recorded in `infra/runbooks/v0.1.0-mvp-validation.md`.

---

## Dependencies & Story Completion Order

```
Phase 1 (Setup)  ──►  Phase 2 (Foundational)  ──►  Phase 3 (US1 P1)  ──►  Phase 4 (US2 P1)
                                                                          │
                                                                          ▼
                                              ┌──────────────────────  Phase 5 (US3 P2)
                                              │                            │
                                              ▼                            ▼
                                       Phase 6 (US4 P2)             Phase 7 (US5 P3)
                                              │                            │
                                              └──────────►  Phase 8 (Polish)  ◄─┘
```

- Phase 2 strictly blocks Phases 3–7.
- US1 blocks US3 (no teacher dashboard without learner data) and US4 (no traffic to observe).
- US2 is independent of US1's chat loop but must complete before recruiting under-threshold learners; recommended to ship US1 + US2 together as the public MVP.
- US3, US4, US5 are independent of each other.

## Parallel Execution Opportunities

Within Phase 1: **T002–T011 are all `[P]`** and can ship in parallel.

Within Phase 2:

- **DB authoring** (T015, T016, T021–T023) is sequential within itself, but **RLS test authoring** (T017–T020) is `[P]` against each other.
- **Auth** (T025–T030) is sequential.
- **Design system + i18n** (T031–T035) is `[P]` and parallel to **agent runtime** (T036–T041).
- **Observability** (T042–T045) is `[P]` and can run alongside any of the above.
- **Web shell** (T046–T050) is `[P]` and parallel to all of the above except T032 (Tailwind preset).

Within US1:

- All "tests first" tasks (T051–T059) are `[P]`.
- All MCP service implementations (T062–T068) are `[P]` once T060 lands.
- Web tasks (T077, T082–T087) are `[P]` against each other once T080–T081 (chat surface skeleton) land.

Within US2: T099–T101 are `[P]`. Within US3: T108–T112 are `[P]`. Within US5: T120–T125 are `[P]`.

Phase 8 polish tasks are nearly all `[P]`.

## Implementation Strategy — Recommended Cadence

| Sprint (2-week) | Phases | Outcome |
|---|---|---|
| 0 | Phase 1 + start Phase 2 | Monorepo green, CI red but running, schema + RLS tests authored |
| 1 | Finish Phase 2 | Auth, design tokens, agent skeleton, observability all wired |
| 2 | US1 tests + DB seed + MCP services | Phase 3 backend complete |
| 3 | US1 web surfaces + E2E green | **Internal MVP demo** |
| 4 | US2 (parental consent) + closed-beta legal sign-off | **Public MVP demo** |
| 5 | US3 + US4 polish | Teachers & SREs onboard |
| 6 | US5 + Phase 8 hardening | **v0.1.0-mvp tag → production beta launch** |

> Total: **~12 weeks** from monorepo init to closed-beta production launch with 1,000 students (146 tasks). This matches the research artifact's 6-month MVP envelope, with margin for IPST review cycles and partner-school onboarding.

## Format Validation

All tasks above strictly follow `- [ ] Tnnn [P?] [USn?] Description with file path`. Setup, Foundational, and Polish tasks intentionally have **no** `[USn]` label per the spec-kit rule.

## Next Step

Run `/speckit-analyze` to cross-check this `tasks.md` against `plan.md`, `spec.md`, and the Constitution before any `/speckit-implement` invocation.
