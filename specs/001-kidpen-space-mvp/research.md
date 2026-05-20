# Research & Decisions — kidpen.space MVP

**Date**: 2026-05-18 | **Spec**: [spec.md](./spec.md) | **Plan**: [plan.md](./plan.md)

This document resolves every "NEEDS CLARIFICATION" implicitly raised in the plan and records the rationale for each major technology choice. Each entry follows: **Decision → Rationale → Alternatives considered**.

---

## R-01 — Migration path: harden prototype vs. fresh monorepo

- **Decision**: Scaffold a **fresh pnpm + Turborepo monorepo** at the existing repo root and port reusable assets in. Keep `kidpen.space---prototype/` read-only as an asset source.
- **Rationale**: The prototype audit revealed two architectural conflicts that are *not* incrementally fixable without significant rewrite anyway: (a) Firebase + Supabase dual-database with neither fully wired; (b) a single-endpoint mock orchestrator at `api/index.ts` that hardcodes a "Safety Guard" via toxic-word list and fakes pyBKT with `mastery += ±0.1`. A clean monorepo lets us enforce the Constitution's Principle VI (one source of truth) and Principle IV (test-first, type-safe) from commit #1, and unblocks parallel work across `apps/web`, `apps/api`, and `services/*`.
- **Alternatives considered**:
  - *Harden prototype*: faster initial deploy but propagates dual-DB and mock-agent debt; coverage and types would be retro-fitted, not designed in.
  - *Greenfield in a new repo*: loses the existing `.devin/`, `.claude/`, `.specify/`, and the 4 brand HTMLs / 4 compass artifacts already committed here.

## R-02 — Agent framework

- **Decision**: Fork **Suna v1 (frozen)** and reuse its `AgentRunner`, `ThreadManager`, `ResponseProcessor`, `MCPManager`, `PromptManager`, Redis pub/sub, Daytona sandbox integration, and LiteLLM model registry. Add a **Supervisor agent** layer on top with 7 tools (research artifact recommends exactly this pattern).
- **Rationale**: Suna already implements every mechanical piece we'd otherwise rebuild on LangGraph: streaming, native + XML tool calling, billing/cost hooks, MCP integration, sandbox isolation. The Supervisor pattern is built by treating sub-agents as tools that invoke other `AgentRunner` instances; this is idiomatic for Suna and avoids an entire orchestration framework.
- **Alternatives considered**:
  - *LangGraph*: powerful but would require rewriting half of Suna's runtime; more code for the same behavior.
  - *AutoGen / CrewAI*: less mature streaming; debugging traces less transparent.
  - *Kortix v0.8.x (current Suna)*: the post-rewrite version uses OpenCode markdown agents on a persistent sandbox filesystem — beautiful for autonomous office work, overkill for a tutoring loop.

## R-03 — Primary LLM and routing

- **Decision**: **Qwen3-32B** primary (best Thai support, ~$0.5/M input / $1.5/M output) routed via **LiteLLM ≥ 1.80.11**, with **Gemini 2.5-Flash** as fallback (multimodal for diagrams; cheap; long context).
- **Rationale**: Qwen3 is consistently the highest-quality open-weight family on Thai-language benchmarks; LiteLLM gives unified cost/usage tracking and per-model fallbacks. Gemini 2.5-Flash provides a vision-capable, cheap fallback for outage handling and for KCs that need image understanding (e.g., geometry).
- **Alternatives considered**:
  - *Gemini-only*: simpler, but creates a single-vendor dependency; Thai-language quality on Gemini is good but Qwen3 still leads on subject-matter math reasoning in Thai per current public evals.
  - *GPT-4o*: top quality but cost and policy posture toward minors is more conservative; reserved as an escalation route only.
  - *Typhoon (Thai-trained derivative)*: promising for Thai but ecosystem and stability are nascent; revisit Phase 3.

## R-04 — Mastery engine

- **Decision**: **pyBKT** (Bayesian Knowledge Tracing) running as the `pybkt-mastery` MCP server, with per-KC priors (slip, guess, learning rate, prior) seeded in the migration and tunable via the content pipeline.
- **Rationale**: BKT is interpretable to teachers (each KC has 4 numbers a human can read), inexpensive to run, and well-studied for the K-12 use case. pyBKT in particular is mature, MIT-licensed, and easy to expose over MCP.
- **Alternatives considered**:
  - *Deep Knowledge Tracing (DKT) / SAKT*: higher accuracy ceiling but opaque; not appropriate when teachers need to defend "why is my student stuck."
  - *Item Response Theory*: complementary (use it for difficulty calibration of quiz items), not a substitute.
  - *Ad-hoc rules (current prototype)*: explicitly rejected — it does not satisfy Constitution Principle I's requirement for a *measurable* mastery signal.

## R-05 — Database and auth

- **Decision**: **Supabase-managed Postgres 15** in `ap-southeast-1` (or Singapore for managed availability) as the single source of truth + **Supabase Auth** (email/password + Google OAuth + magic link). Firebase Auth from prototype is **migrated out**; existing closed-beta users (if any) are imported via a one-shot script that mirrors them into `auth.users`.
- **Rationale**: Supabase bundles Postgres + Auth + Storage + Realtime + RLS in one managed surface and is open-source self-hostable later. Consolidating on it closes the prototype's dual-DB conflict (Constitution VI). RLS is mandatory by Principle III and Supabase's RLS tooling is excellent.
- **Alternatives considered**:
  - *Self-hosted Postgres + SuperTokens + MinIO + custom realtime*: cheaper at scale but operationally heavier; revisit if Supabase costs become a concern at 100k+ MAU.
  - *PlanetScale + Clerk*: PlanetScale (MySQL) lacks RLS-first ergonomics; Clerk is Postgres-agnostic and adds a third paid service.
  - *Firebase-only*: rejected — no first-class RLS, weak SQL ergonomics for teacher reporting.

## R-06 — Generative UI

- **Decision**: Server emits **MCP `ui://kidpen/<type>/<id>` resources** carrying either an `application/json;profile=kidpen-widget+v1` payload (data-only widget) or a `text/html;profile=mcp-app` payload (sandboxed HTML widget). Client uses **`<UIResourceRenderer/>`** to look the renderer up in a typed React registry at `packages/ui/widgets/registry.ts`. Widget schemas are versioned in `contracts/ui-widgets.schema.json`.
- **Rationale**: This matches the emerging MCP-UI convention (so we can trade widgets with other MCP-aware clients in the future), keeps the agent decoupled from the renderer (Constitution VI), and forces every widget through a typed schema (Constitution IV).
- **Alternatives considered**:
  - *Ad-hoc JSON keys on the SSE stream* (prototype's approach): no versioning, no schema, no portability.
  - *Vercel AI SDK UI*: convenient but ties us to one vendor's RSC pattern and complicates Suna's existing streaming.

## R-07 — Mobile strategy

- **Decision**: **Progressive Web App** only for MVP. Defer native iOS/Android (Expo / React Native) to Phase 3.
- **Rationale**: Thailand's smartphone access is high (86%) but installing app-store apps on family-shared, low-end Android devices has friction. A PWA installs from the browser, runs on iOS Safari, supports offline pre-cache via Workbox, and lets us ship one codebase. Deferring native saves ~3 months for MVP.
- **Alternatives considered**:
  - *Expo from day 1*: better push notifications and home-screen presence, but doubles QA surface and defers learning-loop polish.
  - *Capacitor wrap*: fine compromise; Phase 3 candidate.

## R-08 — Hosting / region

- **Decision**: **AWS `ap-southeast-1` (Singapore)** for MVP — currently the AWS region nearest to Bangkok with full-fat Fargate + RDS + ElastiCache support (note: AWS announced a Bangkok region; once GA we will migrate, no code change required). Alternatively, AWS is the region of record; **Hetzner FSN** is approved as a cheaper staging or pre-production environment.
- **Rationale**: ap-southeast-1 gives <50ms median RTT to Bangkok, has Supabase regional support, and lines up with Daytona deployment templates. Hetzner is 1/4 the cost for staging and dev.
- **Alternatives considered**:
  - *GCP `asia-southeast1`*: comparable; AWS chosen for Daytona / Suna alignment.
  - *Self-hosted on Hetzner only*: cheaper but no managed Postgres at the security/RLS bar Principle III requires.

## R-09 — Observability stack

- **Decision**: **OpenTelemetry SDK** in both apps and all MCP services, exporting to **Grafana Tempo** (traces) + **Grafana Loki** (logs) + **Grafana Mimir** (metrics) on Grafana Cloud free/pro tier. **Sentry** for application errors and release health. **PostHog (self-hosted, EU)** for first-party product analytics (consent-respecting).
- **Rationale**: Open standards, low lock-in, Grafana Cloud free tier covers MVP traffic; Sentry's free tier covers ~5k errors/mo. PostHog self-hosted keeps learner analytics on infra we control.
- **Alternatives considered**:
  - *Datadog / New Relic*: excellent products, eat the unit-cost budget at our target of <$1/student/month.
  - *Mixpanel / Segment*: third-party trackers on a minor-facing learner surface — rejected by Principle III.

## R-10 — Code execution sandbox

- **Decision**: **Daytona** (Suna's existing integration) for any code-runner MCP usage. MVP scope is Math, so heavy code execution is not required at launch; the sandbox is provisioned but largely idle until Phase 2 (CS subject).
- **Rationale**: Reuse Suna's already-wired Daytona path; no need for a new sandbox dependency. The cost of having it ready is small.
- **Alternatives considered**:
  - *Pyodide in-browser*: cheaper but less isolated; revisit for narrow client-only use cases.

## R-11 — Consent / minor threshold

- **Decision**: Minor threshold defaults to **age 13** with a single config key (`MINOR_AGE_THRESHOLD=13`) that can be raised to 20 by deploy without code changes. Verification email + parental signature flow gates account activation when under threshold.
- **Rationale**: Thai PDPA's "minor" guidance can be read up to age 20; 13 is the COPPA-style global default and the closest Thai legal practice to existing global edtech norms. Making it configurable lets the legal team move it without a release cycle.
- **Alternatives considered**:
  - *Hard-coded 20*: maximally cautious but blocks ~70% of the target audience without parent action; legal team can opt in.
  - *Hard-coded 13*: less defensible if PDPA's strictest interpretation applies; configurability removes that risk.

## R-12 — Reusable assets from prototype

| Asset | Action |
|-------|--------|
| `src/contexts/AuthContext.tsx` | Port to `apps/web/lib/auth.ts`, swap Firebase for Supabase Auth, keep token & role plumbing. |
| `src/components/DashboardLayout.tsx` | Port to `apps/web/components/DashboardLayout.tsx`, retheme via tokens v2. |
| `src/components/ConsentModal.tsx` | Port; **swap localStorage for Supabase `consent_records`** call; add parent verification email path. |
| `src/pages/Landing.tsx` | Port to `app/(marketing)/page.tsx`; keep hero animations; swap fonts to canonical token set. |
| `src/pages/Subjects.tsx` | Port; data-source becomes Postgres KC graph with prerequisite gating. |
| `src/pages/LearningSession.tsx` + SetBuilderWidget | Port chat UI to use SSE streamed events; SetBuilder → first concrete entry in widget registry. |
| `firestore.rules` | Discard (Postgres RLS replaces it). |
| `supabase/migrations/0000_initial_schema.sql` | Take as baseline → split into 0001…0008 migrations, add missing audit + cost + pgvector + RLS coverage. |
| `kidpen-design-system-v2.html` | Single source for `packages/ui/tokens.css` and Tailwind preset. |
| `api/index.ts` (mock orchestrator) | **Discard.** Replaced by `apps/api/core/agents/supervisor` + `services/*`. |
| Hard-coded toxic-word list | **Discard.** Replaced by `services/safety-mod` (OpenAI Moderation + Thai PII regex + Thai-specific block list). |

## R-13 — Test infrastructure

- **Decision**: **Vitest** (web units), **Playwright** (web E2E + axe-core a11y), **Storybook 8** (visual regression on tokens-driven components), **pytest + pytest-asyncio + respx** (Python), **pgtap** (Postgres RLS policy tests), **k6** (load).
- **Rationale**: Each tool is best-in-class and free for our scale; pgtap is the only credible RLS-policy test harness and Constitution III requires it.
- **Alternatives considered**:
  - *Cypress*: slower than Playwright; weaker mobile emulation.
  - *Locust*: fine, but k6 has better TypeScript scripting parity with the rest of the repo.

## R-14 — i18n

- **Decision**: **`i18next` + `react-i18next`** on the web with namespaces per route family (`marketing`, `auth`, `student`, `teacher`, `parent`, `admin`, `errors`, `safety`). Default locale `th`; fallback `en`. Translation files in `packages/i18n/<locale>/<namespace>.json`. Backend sends `accept-language` to model registry and uses Pydantic `Field(..., locale=...)` patterns for validation messages.
- **Rationale**: Industry standard, type-safe via `i18next-resources-for-ts`, plays well with Next.js App Router via `next-i18n-router`.
- **Alternatives considered**:
  - *next-intl*: cleaner Next.js DX; `i18next` chosen for backend compatibility and broader plugin ecosystem.

## R-15 — Accessibility

- **Decision**: WCAG 2.1 AA enforced via **axe-core** in Playwright on every learner-facing route + manual sample audit; `prefers-reduced-motion` and `prefers-color-scheme` honored via tokens; focus-visible mandatory; semantic HTML + ARIA where Radix primitives don't cover.
- **Rationale**: Constitution VII; legal exposure; significant Thai accessibility-standards alignment with WCAG.

## R-16 — Performance budget enforcement

- **Decision**: Per-route bundle budget ≤ **250 KB gzipped initial JS**, enforced by `@next/bundle-analyzer` + a CI script that fails on overage. Lighthouse CI on PRs with mobile profile (Moto G Power simulated) — fails if Performance < 85.
- **Rationale**: Principle II requires it; without CI enforcement, regressions creep in.

## R-17 — RLS test strategy

- **Decision**: Every learner table covered by a positive + negative pgtap test (a teacher cannot read other teachers' students; a student cannot read another student's mastery; an admin write is audit-logged). The CI job spins up an ephemeral Postgres, applies migrations, runs `pg_prove` against `packages/db/tests/`.
- **Rationale**: Without policy tests, RLS confidence is theoretical. Constitution III requires demonstrable isolation.

## R-18 — Cost cap design

- **Decision**: Per-student daily cap recorded in Redis (`student_cost:<id>:<YYYYMMDD>` TTL 26h, written-through to Postgres `cost_usage` for audit). Middleware reads counter pre-flight; if over, returns Thai 429. Org-wide budget alarm at 80% via Grafana on a Postgres aggregate query.
- **Rationale**: Hot path stays in Redis (sub-ms); audit trail in Postgres is non-blocking; no third-party cost-cap dependency.

## R-19 — Streaming protocol

- **Decision**: **Server-Sent Events** (HTTP/1.1 keepalive). Reconnection via `Last-Event-ID`. Frame envelope:

  ```json
  {"id": "<event-id>", "type": "text|widget|mastery|safety|done|error", "payload": { ... }}
  ```

  See [contracts/sse-events.md](./contracts/sse-events.md) for the full schema.

- **Rationale**: SSE matches Suna v1's existing streaming; works with Cloudflare and ECS ALBs without WebSocket complexity.
- **Alternatives considered**:
  - *WebSockets*: overkill for unidirectional streaming; harder to scale at the load balancer.
  - *gRPC-web*: too much overhead for one streaming endpoint.

## R-20 — Curriculum content authoring

- **Decision**: MVP uses **versioned YAML bundles** in `packages/db/seeds/` reviewed via PR with a `pedagogy-review` GitHub label gate. CI validates schema + IPST code presence + BKT prior ranges. Reviewer sign-off label is *required* for promotion to production.
- **Rationale**: Defers a CMS (P3) without compromising Principle VII's reviewer sign-off. Minimal infra, maximum auditability.
- **Alternatives considered**:
  - *Directus / Strapi*: powerful but a fourth managed service for MVP.
  - *Inline DB editing*: rejected — no audit trail.

## R-21 — Safety guard implementation

- **Decision**: `services/safety-mod` runs **OpenAI Moderation API** + a curated **Thai-language blocklist** + **regex PII detectors** (phone, ID card, email, address tokens) before every Pedagogy call. All decisions logged to `ai_safety_log` with severity and category. PII matches are redacted in-place before forwarding.
- **Rationale**: OpenAI Moderation is free, well-calibrated, and supports Thai; combined with locality-specific PII regex it covers the high-leverage cases. The "hardcoded toxic-word list" approach in the prototype is replaced.
- **Alternatives considered**:
  - *Perspective API*: solid; chosen as a Phase-2 secondary signal for triangulation.
  - *Custom Thai-trained classifier*: revisit at Phase 3 if logs justify it.

## R-22 — CI/CD

- **Decision**: **GitHub Actions** matrix per package + per-app + per-service. Required jobs: `lint`, `type-check`, `test:unit`, `test:contract`, `test:rls (pgtap)`, `test:e2e (Playwright)`, `bundle-budget`, `lighthouse-ci`, `audit (pnpm + pip-audit)`. Deploys via Terraform Cloud; staging on every `main` push, production on tagged releases.
- **Rationale**: Free for OSS / cheap for private; Terraform-Cloud-driven to keep state out of CI.

## R-23 — Secrets management

- **Decision**: **Doppler** for dev/staging convenience; **AWS Secrets Manager** for production; `.env.example` committed.
- **Rationale**: Doppler beats `.env` files for team rotation; AWS Secrets Manager is the production-grade option already in our cloud.

## R-24 — Branching, releases, environments

- **Decision**: Trunk-based on `main`; short-lived `feat/<spec-id>-…` branches; PRs require green CI + 1 approval (+ pedagogy-review label for content changes); production releases are **tagged `vX.Y.Z`**; environments are `dev` (Hetzner / local), `staging` (AWS ap-southeast-1, scaled-down), `prod` (AWS ap-southeast-1, scaled).
- **Rationale**: Constitution governance section requires it; aligns with team velocity and existing engineer expectations.

---

**All "NEEDS CLARIFICATION" entries from the plan are now resolved.** Proceed to Phase 1 design artifacts.
