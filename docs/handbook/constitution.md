# kidpen.space (คิดเป็น) Constitution

> **คิดเป็น** — "to think, to be capable of thinking." A free, Socratic, IPST-aligned
> AI tutoring platform for Thai secondary students (ม.1–ม.6). Every decision in this
> repository must serve a Thai child sitting on a low-end smartphone in a rural
> classroom, learning STEM by being *asked* the right question — never *told* the
> answer.

## Core Principles

### I. Pedagogy First — Socratic, Never Telling (NON-NEGOTIABLE)
Every learner-facing feature MUST embody guided-discovery pedagogy modeled on
Brilliant.org and the Socratic method. Concretely:

- The **Supervisor agent** is the ONLY agent that addresses the student; sub-agents
  return structured payloads, never free text shown verbatim.
- The system prompt MUST forbid revealing the final answer except when the
  scaffolding level is "Atomic Steps" (mastery floor breached).
- Every learning interaction MUST produce a measurable mastery signal feeding the
  pyBKT model; UI without an associated Knowledge Component is forbidden in
  learning surfaces.
- Video lectures, passive reading walls, and gamification-as-distraction
  (slot-machine streaks, dark patterns) are PROHIBITED. Restrained celebration
  of progress is allowed.

**Rationale:** Thailand's PISA crisis (math 394 vs. OECD 472, only 1% top
performers) is rooted in rote, transmissive instruction. Replicating that on a
new substrate would waste the opportunity. Active learning is the entire reason
this product exists.

### II. Thai-Native, IPST-Aligned, Mobile-First
The product MUST be fully usable in **Thai language** on a **low-end Android
smartphone over an intermittent 4G connection**, with **every lesson mapped to
an IPST curriculum standard**.

- All learner UI strings MUST ship in Thai by default; English is opt-in only.
- Fonts: IBM Plex Sans Thai (body) and Outfit (display) are mandatory; no font
  that lacks Thai glyph coverage may be used in learner surfaces.
- LLM model selection MUST prioritize Thai-language quality (Qwen3 primary,
  Gemini secondary via LiteLLM) and be routed through a registry, never
  hard-coded.
- Every Knowledge Component row MUST carry a non-null `ipst_standard_code`
  (e.g., `M3.A.1.2`); CI fails if learner content references a KC without it.
- Performance budget: **Time-to-Interactive ≤ 3.0 s on a Moto G Power-class
  device over Fast 3G**; bundle ≤ 250 KB gzipped initial JS; lazy-load widgets.
- PWA + offline cache (Workbox + IndexedDB) MUST cover at least the next 3
  lessons in the learner's path.

**Rationale:** 86% of Thai students access primarily by smartphone; rural
connectivity is intermittent; English proficiency is low. Failing any of these
constraints excludes the majority of the target population.

### III. Safety, Privacy & Compliance by Design (NON-NEGOTIABLE)
PDPA (Thai Personal Data Protection Act) and COPPA-equivalent protections for
minors are foundational, not bolt-on.

- Age-gating, parental consent (for users <13), and consent revocation MUST be
  persisted in PostgreSQL `consent_records` with audit trail; localStorage-only
  consent is FORBIDDEN.
- Every learner-facing AI request MUST pass through the Safety Guard agent
  *before* the Pedagogy agent and be logged to `ai_safety_log`.
- Row-Level Security (RLS) MUST be enabled on every table containing PII or
  learning data. A migration that adds such a table without an RLS policy fails
  CI.
- All PII MUST be encrypted at rest (AES-256 column encryption for direct
  identifiers; pgcrypto) and in transit (TLS 1.3); no third-party analytics for
  users <13 without explicit parental consent.
- A documented **Data Subject Request** workflow (export + delete) MUST exist
  before any production launch. PDPA breach notification target: ≤ 72 h.
- Behavioral advertising and selling/sharing learner data are PERMANENTLY
  PROHIBITED.

**Rationale:** We serve children. The cost of a single privacy incident — to
families, to the mission, to the org — is unrecoverable.

### IV. Spec-Driven, Test-First, Type-Safe (NON-NEGOTIABLE)
No code merges to `main` without a spec, a failing test, and types.

- Every feature begins with a `specs/<NNN>-<slug>/spec.md` (via
  `/speckit-specify`) → `plan.md` → `tasks.md` workflow. Implementation PRs
  reference the spec ID.
- TDD is mandatory for backend agents, BKT logic, MCP servers, RLS policies,
  and pricing/consent flows: Red → Green → Refactor.
- Static typing is mandatory: TypeScript `strict: true` for the web app;
  Python with `mypy --strict` (or `pyright`) for the backend; Pydantic for all
  external boundaries; Zod for all API I/O on the web.
- Coverage floors: backend ≥ 80% lines on agents/BKT/MCP servers; web ≥ 70%
  on pure logic and hooks; **100% on safety, consent, and RLS-policy paths**.
- Contract tests (REST + SSE) and at least one Playwright E2E "happy-path
  Socratic loop" MUST exist before a learner feature can ship.

**Rationale:** A product that scales to 4.4 M students cannot rely on manual
QA. Thai children deserve the same engineering rigor as any enterprise SaaS.

### V. Observability, Reliability & Cost Control
The platform MUST be operable, debuggable, and within unit-economics from
day one.

- Structured JSON logs with `trace_id`, `student_id` (hashed for non-admins),
  `kc_id`, `agent_id`, and `model` are required on every backend request.
- OpenTelemetry traces MUST cover: HTTP → Supervisor → sub-agent → tool/MCP
  call → LLM call → DB write.
- Every LLM call MUST record input/output token counts and cost via LiteLLM;
  per-student daily and monthly budget caps MUST be enforced server-side.
- Required SLOs at MVP: chat-stream first-token p95 ≤ 1.5 s; full-response p95
  ≤ 6 s; `/api/chat` availability ≥ 99.5%; PDPA Data Subject Request honored
  ≤ 30 days.
- Error tracking (Sentry or equivalent), uptime monitoring, and a runbook
  per critical path MUST exist before public launch.
- Target unit cost: **≤ US$1 / active student / month** at scale.

**Rationale:** Free-to-students + sponsorship-funded only works if we can
*prove* low unit cost and high reliability to funders.

### VI. Architectural Discipline — One Source of Truth, Modular Agents
We will not repeat the prototype's dual-database / mock-agent confusion.

- **PostgreSQL via Supabase is the single source of truth** for learner data,
  curriculum, mastery, consent, and safety logs. Firebase Auth may be used
  *only* as an authentication provider feeding a Supabase user row; Firestore
  is NOT a runtime database.
- The agent topology is **Supervisor → per-subject sub-agents → MCP tool
  servers**. Sub-agents MUST be addressable as tools; MCP servers
  (math-validator, ipst-curriculum, pybkt-mastery, thai-nlp, lesson-gen,
  simulation, code-runner, rag-curriculum, safety-mod, analytics) are
  shared microservices, never inlined into a single endpoint.
- Generative-UI widgets MUST be emitted as MCP `ui://` resources with a
  versioned JSON schema; the React dispatcher renders them via a registry.
  Hard-coded widget switches in agent code are FORBIDDEN.
- A monorepo (pnpm + Turborepo) hosts `apps/web`, `apps/api`, `packages/db`,
  `packages/shared`, `packages/ui`, `services/<mcp-name>`. New top-level
  directories require a constitution amendment.

**Rationale:** Modularity is what lets us add Physics, Chemistry, Biology, and
CS without rewriting the core. The prototype's monolithic `/api/chat` endpoint
is a clear anti-pattern we must not repeat.

### VII. Brand Integrity — "Spark of Joy"
The product's voice and visual system are part of the product, not decoration.

- **Design System v2 ("Spark of Joy")** is the ONLY canonical source of design
  tokens. v1 (`kidpen-design-system.html`) is archived for reference only.
- Tokens MUST be consumed from a single shared package
  (`packages/ui/tokens.css` + Tailwind v4 theme); inline hex values, ad-hoc
  shadows, or sharp-cornered components in learner surfaces are FORBIDDEN.
- Subject color worlds (Math blue, Science green, Coding purple, Physics
  orange, Data teal) MUST be respected in every subject-scoped surface.
- Accessibility: WCAG 2.1 AA minimum; AAA where contrast permits (text on
  primary backgrounds). `prefers-reduced-motion` and `prefers-color-scheme`
  MUST be honored.

**Rationale:** Thai children deserve a product that feels delightful and
trustworthy. Inconsistency erodes both.

## Product & Compliance Constraints

- **Mission economic model:** Free for all Thai students. Funded by
  government grants, international donors (World Bank, ADB, UNICEF), corporate
  sponsorship, and optional B2B school licensing. Subscription paywalls for
  individual learners are PROHIBITED.
- **MVP scope is Math (ม.1–ม.3 algebra + basic geometry)** with one
  Supervisor + one Math sub-agent + the full MCP stack. Physics, Chemistry,
  Biology, and CS are deferred to Phase 2.
- **Forking strategy:** The MVP forks **Suna v1** (frozen, FastAPI + Next.js +
  Supabase + Daytona + Redis). Adoption of Kortix v0.8.x (OpenCode/markdown
  agents) requires a constitution amendment.
- **Hosting:** AWS `ap-southeast-1` (Bangkok) primary; data residency in
  Thailand or Singapore for PDPA-comfortable jurisdiction.
- **Content provenance:** Every lesson MUST credit IPST curriculum sources
  and pass a Thai pedagogy reviewer's sign-off before reaching learners.

## Engineering Standards & Quality Gates

- **Branching:** Trunk-based with short-lived feature branches; PRs reference
  a `specs/<NNN>` ID; no direct pushes to `main`.
- **CI gates (must all pass to merge):** lint (ESLint/Biome + ruff) →
  type-check (`tsc --noEmit`, `mypy --strict`) → unit + contract tests → RLS
  policy test (`pgtap` or equivalent) → bundle-size budget → a11y check
  (axe-core on changed routes) → constitution-check (presence of spec,
  passing tests, no forbidden patterns).
- **Definition of Done for a learner-facing change:**
  1. Spec + plan + tasks committed.
  2. Failing test(s) added first; now passing.
  3. Telemetry (logs + metric + trace span) added.
  4. Strings localizable (Thai default + English fallback).
  5. Tokens-only styling; no inline hex.
  6. Lighthouse Performance ≥ 85 mobile on changed route.
  7. Manual smoke on a Moto G-class emulator profile.
  8. Reviewed by ≥ 1 engineer + (for pedagogy changes) ≥ 1 IPST-literate
     reviewer.
- **Secrets:** Never committed; AWS Secrets Manager or Doppler in production;
  `.env.example` updated with every new variable.
- **Dependency hygiene:** `pnpm audit` and `pip-audit` run weekly;
  high-severity CVEs blocked from merging.

## Governance

This Constitution supersedes any conflicting README, ADR, or convention. In
case of conflict, the Constitution wins until amended.

- **Amendments** require: (a) a PR modifying this file with a Sync Impact
  Report header, (b) approval from at least one Engineering Lead **and** one
  Pedagogy/Product Lead, and (c) updates to all dependent templates and
  guidance docs in the same PR.
- **Versioning:** Semantic. MAJOR for backward-incompatible governance or
  principle removal/redefinition; MINOR for new principle/section or material
  expansion; PATCH for clarifications and typos.
- **Compliance reviews:** Every PR review MUST verify the change is
  consistent with Principles I–VII; the `Constitution Check` block in
  `plan-template.md` is the formal gate.
- **Complexity justification:** Any deviation (e.g., adding a second runtime
  database, introducing a UI component without tokens, shipping a learner
  feature without an IPST code) MUST be recorded in the spec's
  "Complexity Tracking" section with rationale and rollback plan.
- **Runtime guidance:** Day-to-day implementation conventions live in
  `AGENTS.md` (root) and `docs/` (when added); they MUST defer to this
  Constitution on any conflict.

**Version**: 1.0.0 | **Ratified**: 2026-05-18 | **Last Amended**: 2026-05-18

---

## Handbook Navigation

This constitution document is the foundational document for kidpen.space.
For specific workflows, see:

- [Quick Start Guide](../../specs/001-kidpen-space-mvp/quickstart.md)
- [Architecture Documentation](architecture.md)
- [Runbooks](../../infra/runbooks/)
- [Spec Workflow](../../.specify/templates/)