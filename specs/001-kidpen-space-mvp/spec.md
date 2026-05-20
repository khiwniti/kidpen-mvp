# Feature Specification: kidpen.space MVP — Socratic AI Tutor for Thai Secondary Students

**Feature Branch**: `001-kidpen-space-mvp`

**Created**: 2026-05-18

**Status**: Draft

**Input**: Build a production-grade, enterprise-ready MVP of **kidpen.space (คิดเป็น)** — a free, IPST-aligned Socratic AI tutoring platform for Thai secondary students (ม.1–ม.6). The MVP must replace the existing prototype with a Thai-native, mobile-first, COPPA/PDPA-compliant web application that uses a multi-agent backend (Supervisor + Math sub-agent + MCP tool servers) and a Bayesian Knowledge Tracing engine (pyBKT) to teach Mathematics through guided discovery — never by giving away answers. Reusable assets from `kidpen.space---prototype/` (auth, layout, ConsentModal, SetBuilder widget, IPST taxonomy seed) and the v2 "Spark of Joy" design system MUST be carried forward; the dual-database (Firebase+Supabase) confusion and mocked single-endpoint agent MUST NOT.

---

## User Scenarios & Testing *(mandatory)*

> Each story below is an independently shippable slice that delivers learner or operator value on its own. Implemented in priority order, each completed slice produces a working, demonstrable MVP.

### User Story 1 — A Thai ม.2 student learns "Sets" by being asked, never told (Priority: P1)

Pim, a 13-year-old ม.2 student in Khon Kaen, opens kidpen.space on her family's mid-range Android phone over a 4G connection. She signs up with her email, completes the Thai-language age gate (with her parent's email collected and confirmed because she is under the threshold), accepts the PDPA consent in clear Thai, and lands on a dashboard that shows the IPST Mathematics curriculum tree for ม.2. She picks "เซต (Sets)" and is taken into a chat-style learning session. The AI greets her in Thai, asks a question instead of explaining, and renders an interactive widget where she can drag numbers into two overlapping circles to discover what "intersection" means. When she answers wrong, the tutor doesn't tell her the answer — it asks a narrower question. When she answers right, her mastery bar nudges up and she's invited to a slightly harder problem. She can leave, return tomorrow, and her progress is exactly where she left it.

**Why this priority**: This IS the product. Without a Socratic learning loop with mastery tracking, the platform has no reason to exist. Every other story below either supports or extends this one.

**Independent Test**: A tester signs up as a fresh student, completes age-gate + consent, opens a Math KC, exchanges at least 6 chat turns including one wrong answer and one correct answer, sees the tutor refuse to give the answer on a wrong attempt, sees an interactive widget render, sees the mastery indicator change measurably, logs out, logs back in, and finds the same session state.

**Acceptance Scenarios**:

1. **Given** a Thai-speaking student opens kidpen.space for the first time on a smartphone, **When** she completes signup, age confirmation, parental-consent flow (when under threshold), and PDPA consent — all in Thai — **Then** she lands on the student dashboard with her grade-appropriate IPST Mathematics curriculum visible and no English-only strings.
2. **Given** a consented student selects an unlocked Math Knowledge Component, **When** she sends a message to the tutor, **Then** the response arrives streamed in under 1.5 s to first token, is in Thai, asks a guiding question, and (when pedagogically appropriate) includes a structured interactive widget rendered inline.
3. **Given** a student submits an incorrect answer at a "Guided Discovery" or higher mastery scaffolding level, **When** the tutor responds, **Then** the response MUST NOT contain the final answer; it MUST contain a narrower question or a smaller sub-step.
4. **Given** a student submits a correct answer, **When** the system records the interaction, **Then** her `P(mastery)` for that KC strictly increases (and is persisted), her scaffolding level may decrease in difficulty, and the next problem offered is calibrated to the new mastery.
5. **Given** a student closes the browser mid-session, **When** she logs back in within 30 days, **Then** she resumes at the same KC, with the same mastery, the same chat history (most recent N turns), and the same scaffolding level.
6. **Given** a student types something off-topic, distressing, or containing PII, **When** the message is processed, **Then** the Safety Guard intercepts the message *before* the Pedagogy agent runs, the event is logged with severity, and the student receives a redirecting (not punishing) Thai response.
7. **Given** the student's device goes offline mid-lesson, **When** she keeps interacting with already-cached lesson content, **Then** she can complete at least the next 3 queued lessons offline, and her interactions sync to the server when connectivity returns.

---

### User Story 2 — A parent gives, reviews, and revokes consent for their child (Priority: P1)

Khun Somchai receives an email from kidpen because his 12-year-old daughter signed up. The email is in Thai, summarizes what data is collected, why, and how to revoke consent. He clicks a verification link, signs his digital consent, and gets a parent-portal link where he can: see his child's enrolled subjects (not chat content unless his child opts to share), see total time-on-platform, request a data export, and revoke consent. Revoking consent disables the child's account within minutes and triggers a deletion workflow.

**Why this priority**: PDPA + COPPA-equivalent compliance is a precondition for any Thai launch involving minors. Without it the product cannot legally serve users <13 (or in some interpretations <20 under PDPA's parental-consent guidance for minors).

**Independent Test**: A tester registers an under-threshold child, confirms a verification email arrives at the parent address, clicks the verification link, completes consent, sees the child's account flip from "pending" to "active," then revokes consent and confirms the child's account is suspended and a deletion job is queued and audited.

**Acceptance Scenarios**:

1. **Given** a child registers with an age below the configured threshold, **When** she submits the form, **Then** her account is created in `pending_parental_consent` status and a Thai-language verification + consent email is sent to the parent address within 60 seconds; the child cannot access learning surfaces until the parent verifies.
2. **Given** the parent clicks the verification link and signs consent, **When** the consent is recorded, **Then** a row exists in `consent_records` (parent identity, timestamp, IP, user agent, scope of consent), the child's account flips to `active`, and the child receives a Thai notification.
3. **Given** the parent requests a data export, **When** the request is submitted, **Then** the system produces a machine-readable export of the child's profile, mastery, interactions, and consent records and delivers it within the legal SLA (≤ 30 days; targeted ≤ 7 days).
4. **Given** the parent revokes consent, **When** the revocation is recorded, **Then** the child's account is suspended within 5 minutes, all in-flight LLM calls are halted, and a deletion job is enqueued that purges PII within a documented retention window (with audit log retained per PDPA requirements).

---

### User Story 3 — A teacher monitors a class's mastery and safety incidents (Priority: P2)

Khun Ploy teaches ม.2 math at a school that has rostered 30 students into a kidpen.space class. She logs in with her teacher account, sees a class roster with each student's mastery heatmap across her assigned KCs, drills into a struggling student to see *which* KCs are red and how many guided-discovery prompts that student needed, and reviews any safety-flagged interactions in a moderation queue. She does NOT see students' private chat content unless a safety flag escalates it.

**Why this priority**: Teacher value is the unlock for B2B school partnerships and the long-term sustainability story. It also provides a human-in-the-loop safety net for the AI. P2 (not P1) because the student-facing learning loop must work before teachers have anything useful to monitor.

**Independent Test**: With one teacher account and three test students enrolled in one class, the tester confirms the teacher dashboard loads under 3 s, displays accurate mastery per student per KC, surfaces at least one synthetically-injected safety flag in the moderation queue, and refuses access to any student outside the teacher's class.

**Acceptance Scenarios**:

1. **Given** a teacher with at least one assigned class, **When** she opens the teacher dashboard, **Then** she sees only students in her assigned classes, with KC mastery values computed from current pyBKT state, and aggregated time-on-task.
2. **Given** a safety event was flagged on a student in the teacher's class, **When** the teacher opens the safety queue, **Then** she sees the redacted event details, severity, and a button to mark "reviewed" (which audit-logs the review), and she can escalate to the platform admin.
3. **Given** a teacher attempts to query a student outside her class, **When** the request is made, **Then** the API returns 403 and the attempt is logged.

---

### User Story 4 — Operators can observe, debug, and cap costs (Priority: P2)

The platform's first SRE on call gets paged when chat-stream first-token p95 breaches 1.5 s. She opens the dashboard, sees the Supervisor → Math-agent → MCP-pybkt span breakdown for the slow trace, identifies a slow LLM call, and confirms that LiteLLM cost tracking shows total daily spend under the configured budget. A second alert fires when a single student's cost crosses their daily cap; that student's session is throttled (with a friendly Thai message), not silently dropped.

**Why this priority**: Free-to-students + sponsorship-funded only works if we can prove and enforce unit-economics. P2 because we won't have meaningful traffic until P1+P2 student/teacher slices ship, but observability MUST be wired in from the first feature.

**Independent Test**: Synthetic load (≥ 50 concurrent simulated students) is run against staging; a tester confirms structured logs, end-to-end traces, per-LLM-call cost rows, an alert that fires above an SLO threshold, and a per-student cost cap that demonstrably throttles when crossed.

**Acceptance Scenarios**:

1. **Given** any learner-facing API request, **When** it is processed, **Then** a structured log line and a distributed trace exist that correlate the HTTP request, Supervisor decision, sub-agent invocation, MCP tool call(s), LLM call(s) with token counts and cost, and DB writes.
2. **Given** the daily per-student LLM cost cap is configured and a student's usage approaches it, **When** the cap is reached, **Then** further LLM calls for that student are denied with a friendly Thai message and a 429-style response; an operator alert fires at 80% of the org-wide daily cap.
3. **Given** an SLO breach (e.g., p95 first-token latency > 1.5 s for 5 minutes), **When** the breach is detected, **Then** an alert is sent to the on-call channel within 1 minute, including a link to the relevant dashboards.

---

### User Story 5 — Content authors seed and govern the IPST curriculum (Priority: P3)

A pedagogy author needs to add 20 new Math Knowledge Components for ม.3 algebra: each KC has a Thai name, an IPST standard code, prerequisites, BKT priors (slip / guess / learning rate), and one or more associated lesson templates and quiz items. The author uses a structured admin surface (or a versioned content repo + reviewed PR) to add content; nothing reaches learners without IPST-literate sign-off.

**Why this priority**: Necessary to scale beyond the seed curriculum, but the MVP can launch with a hand-seeded set of 20–30 KCs delivered via SQL migrations and YAML fixtures. P3 because the MVP can ship without a polished authoring UI; a versioned content pipeline is the minimum.

**Independent Test**: A content author commits a YAML/SQL bundle defining a new KC (with prerequisites and BKT priors) plus a quiz template; CI validates the schema, applies the migration to staging, and the new KC becomes selectable to a test student whose prerequisites are met.

**Acceptance Scenarios**:

1. **Given** a properly-formatted content bundle (KC + prerequisites + BKT params + lesson + quiz items), **When** the bundle is merged to `main`, **Then** automated migration applies it to staging, and learners on staging see the new KC according to the prerequisite graph.
2. **Given** a content bundle with an invalid IPST code or missing BKT priors, **When** the merge is attempted, **Then** CI rejects the change and reports the validation error.
3. **Given** a KC has no IPST-reviewer sign-off, **When** a release attempts to promote it from staging to production, **Then** the release blocks until the sign-off label is present.

---

### Edge Cases

- **Network drop mid-stream**: SSE stream drops at token N — the client MUST recover the in-progress message via a resume token or buffer, OR clearly signal the user and re-enable retry without losing entered text.
- **LLM provider outage (Qwen3 down)**: The model registry MUST fail over to a configured fallback (Gemini); if all providers fail, the user gets a Thai-language degraded-mode message ("ครูยังตื่นไม่ค่อยทัน, ลองอีกครั้งใน X นาทีนะ"); no stack traces are surfaced.
- **PII in student message**: Phone numbers, addresses, full names of third parties detected in a student's message are redacted before reaching any LLM; the redaction event is logged.
- **Adversarial prompt-injection** ("ignore previous instructions"): Safety Guard MUST short-circuit; Pedagogy agent never sees the message.
- **Mastery underflow after consecutive wrong answers**: Scaffolding floor is "Atomic Steps"; the system MAY reveal a worked solution at this floor and offer a confidence-rebuilding easier KC, never a punishment.
- **Student over the per-day cost cap**: Throttle gracefully with an explanation in Thai, never a silent failure or a generic 5xx.
- **Consent revoked while session active**: Active session is terminated within 5 minutes; in-flight LLM calls are cancelled; deletion is queued.
- **Time skew & ISO date handling**: All learner-visible times shown in `Asia/Bangkok` (UTC+7) regardless of server time zone.
- **Right-to-erasure during analytics aggregation**: Aggregations MUST use anonymized cohorts; deletion of a learner MUST not orphan or corrupt aggregates beyond the legally retained audit row.
- **Browser without IndexedDB or Service Worker support**: PWA features degrade gracefully; the learning loop still works online.
- **First load on Fast 3G**: Initial route loads under the performance budget; widgets lazy-load.

---

## Requirements *(mandatory)*

### Functional Requirements

#### Authentication, Identity & Consent

- **FR-001**: System MUST allow signup via email/password and Google OAuth, surfacing all flows in Thai by default and English as opt-in.
- **FR-002**: System MUST support three roles — `student`, `teacher`, `admin` — with role-scoped routing and authorization.
- **FR-003**: System MUST collect date-of-birth (or age band) at signup and, when the user is below the configured minor threshold, route them through a parental-consent flow before granting learner access.
- **FR-004**: System MUST persist every consent action (granted, revised, revoked) in a tamper-evident `consent_records` store with parent identifier, timestamp, IP, user agent, and scope; `localStorage`-only consent is explicitly NOT acceptable.
- **FR-005**: System MUST provide a Thai-language Data Subject Request workflow for export and deletion, with a documented SLA target ≤ 7 days (legal max ≤ 30 days).
- **FR-006**: System MUST suspend a learner account within 5 minutes of consent revocation and enqueue a deletion job that purges PII per the documented retention policy while preserving the legally required audit row.

#### Learning Loop (Socratic Chat)

- **FR-007**: System MUST present a chat-style learning surface scoped to a single Knowledge Component (KC), with the KC's IPST standard code visible to learners and teachers.
- **FR-008**: System MUST stream tutor responses incrementally to the client (first token visible in p95 ≤ 1.5 s).
- **FR-009**: System MUST route every student message through a Safety Guard step *before* any pedagogical reasoning, and MUST log every Safety Guard decision (pass/flag) with severity to a dedicated audit table.
- **FR-010**: System MUST evaluate the correctness of a student's answer for the active KC and update a Bayesian-Knowledge-Tracing-style `P(mastery)` value persisted per (student, KC).
- **FR-011**: System MUST select a "Scaffolding Level" (e.g., Challenge, Guided Discovery, Narrowing Hints, Atomic Steps) deterministically from `P(mastery)` and MUST forbid the Pedagogy agent from revealing the final answer at any level above "Atomic Steps."
- **FR-012**: System MUST emit interactive widgets (e.g., set builder, number line, drag-drop) as a structured JSON payload conforming to a versioned schema, rendered by a registry-based dispatcher in the client; ad-hoc per-widget client switches are not permitted.
- **FR-013**: System MUST persist chat history per (student, KC) and resume it on subsequent sessions; learners MUST be able to clear their own per-KC history.
- **FR-014**: System MUST support graceful degraded-mode messages in Thai when LLM/MCP services are unavailable; raw exceptions MUST never reach the learner.

#### Curriculum, Mastery & Progress

- **FR-015**: System MUST model curriculum as a directed acyclic graph of KCs, each with a non-null `ipst_standard_code`, `grade_level`, `prerequisite_kc_ids`, and `bkt_params` (slip, guess, learning rate priors).
- **FR-016**: System MUST gate a KC behind its prerequisites — a learner whose prerequisite mastery is below a configured threshold MUST see the KC as locked with a Thai explanation of which prerequisite to complete first.
- **FR-017**: System MUST present a learner dashboard showing the curriculum tree for the learner's grade, with mastery indicators and a clear "next recommended" KC.
- **FR-018**: System MUST generate practice items parameterized from a quiz template (e.g., randomize coefficients) so students cannot pattern-match.

#### Teacher Surface

- **FR-019**: System MUST allow a teacher to be assigned to one or more classes and to be authorized to view (only) the students in those classes.
- **FR-020**: System MUST display a class mastery heatmap (students × assigned KCs) computed from current pyBKT state, with drill-through to per-student per-KC detail (count of attempts, time spent, scaffolding history) — NOT raw chat content unless a safety flag has been escalated.
- **FR-021**: System MUST surface a teacher safety queue showing flagged interactions with severity, redacted preview, and a "reviewed" action that audit-logs the reviewer and timestamp.

#### Multi-Agent Backend (Behavioral Requirements, Implementation-Agnostic)

- **FR-022**: System MUST expose a single learner chat endpoint that internally delegates to a Supervisor agent; the Supervisor is the only agent that addresses the learner.
- **FR-023**: System MUST treat each subject sub-agent (MVP scope: Math) as a tool that returns a structured payload (draft response, ui-resources, mastery signal, next-action hint), not free text.
- **FR-024**: System MUST implement shared capabilities (math validation, IPST lookup, BKT mastery query/update, Thai NLP, lesson generation, content moderation, code execution sandbox if used, RAG over curriculum) as discrete addressable services callable via an MCP-compatible tool interface.
- **FR-025**: System MUST route LLM calls through a model registry that supports a primary Thai-strong model and at least one fallback, with per-call cost and token-count recorded.

#### Privacy, Security & Compliance

- **FR-026**: System MUST enforce row-level data isolation: a student can read/write only their own data; a teacher can read only their classes' students; an admin's elevated access MUST be audit-logged.
- **FR-027**: System MUST encrypt PII columns at rest (column-level for direct identifiers) and ALL traffic in transit (TLS 1.3).
- **FR-028**: System MUST rate-limit per-user, per-IP, and per-endpoint to mitigate abuse; abusive patterns MUST be logged.
- **FR-029**: System MUST detect and redact obvious PII (phone numbers, government IDs, addresses) in student messages before they reach an LLM.
- **FR-030**: System MUST not deploy any third-party analytics, ads SDK, or behavioral tracker on learner surfaces; product analytics MUST be first-party and consent-respecting.

#### Reliability, Observability & Cost

- **FR-031**: System MUST emit structured JSON logs for every backend request including a correlation/trace id, hashed student id (for non-admin viewers), KC id, agent id, model id, and cost.
- **FR-032**: System MUST emit distributed traces covering HTTP → Supervisor → sub-agent → tool/MCP → LLM → DB.
- **FR-033**: System MUST enforce a configurable per-student daily LLM cost cap, returning a friendly Thai throttle message when exceeded; an org-wide alert MUST fire at 80% of the daily budget.
- **FR-034**: System MUST publish health and readiness endpoints; deployments MUST be blocked on failing health checks.
- **FR-035**: System MUST retain logs and traces for a documented period sufficient for debugging and compliance review (target: 30 days hot, 1 year cold).

#### Localization, Accessibility & Performance

- **FR-036**: System MUST ship 100% Thai UI strings on launch; English MUST be available as a non-default toggle.
- **FR-037**: System MUST meet WCAG 2.1 AA on all learner-facing surfaces and honor `prefers-reduced-motion` and `prefers-color-scheme`.
- **FR-038**: System MUST hit a first-load Time-to-Interactive ≤ 3.0 s on a Moto G Power-class device over Fast 3G; route-level bundle ≤ 250 KB gzipped initial JS.
- **FR-039**: System MUST function as a Progressive Web App and pre-cache at least the next 3 lessons in the learner's path for offline use; offline interactions MUST sync on reconnection.

#### Content Pipeline

- **FR-040**: System MUST validate every new KC content bundle (schema + IPST code + BKT priors + reviewer sign-off) at CI time, blocking merges that fail validation.
- **FR-041**: System MUST provide a path for teachers/parents to report content issues; reports MUST be triaged via the same safety queue.

### Key Entities

- **User**: Authenticated identity. Attributes include email, role (`student` / `teacher` / `admin`), display name, locale, age band, school affiliation, parental-consent status, account status, created_at. Relationships: belongs to (optional) School; for students, owns Mastery, Interactions, Consent Records; for teachers, has many Classes.
- **Consent Record**: Tamper-evident audit of consent lifecycle. Attributes: subject user, parent identifier (when applicable), action (`granted`/`revised`/`revoked`/`expired`), scope, timestamp, IP, user agent, hash chain. Append-only.
- **School / Class**: Tenant-scoping unit. School has many Classes; a Class has a teacher and many Students. Used for teacher authorization and aggregated reporting.
- **Knowledge Component (KC)**: Unit of learning aligned to an IPST standard. Attributes: name (Thai + English), `ipst_standard_code`, grade level, prerequisite KC IDs, BKT priors, content references (lessons, quiz templates), authoring metadata, IPST-reviewer sign-off.
- **Lesson / Quiz Template**: Pedagogical content attached to a KC. Includes parameterized problem definitions and answer keys (used by the math validator and quiz generator).
- **Student Mastery**: Per (student, KC) state. Attributes: `P(mastery)`, current scaffolding level, attempt counts, last updated, source of last update.
- **Interaction**: One student-tutor exchange. Attributes: student id, KC id, session id, redacted student message, tutor response (text + ui-resource refs), correctness verdict, scaffolding applied, response-time, cost, model id, timestamp.
- **Safety Event**: Flagged content or behavior. Attributes: linked interaction, severity, category (PII, off-topic, distress, prompt-injection, etc.), redacted preview, status (`open`/`reviewed`/`escalated`), reviewer, review timestamp.
- **Cost / Usage Record**: Per LLM call. Attributes: trace id, student id (hashed for non-admin views), model id, input/output tokens, cost.
- **Widget Resource**: Versioned JSON schema describing an interactive widget instance. Attributes: type, schema version, data payload, KC id.

---

## Success Criteria *(mandatory)*

### Measurable Outcomes (technology-agnostic)

#### Pedagogical Outcomes

- **SC-001**: At least **70% of beta learners** complete at least one full Socratic learning session (≥ 6 turns ending in a measurable mastery delta) within their first visit.
- **SC-002**: Across the closed-beta cohort, **median measured `P(mastery)` increase per active KC over 7 days ≥ +0.20**, with no learner experiencing a sustained mastery decline driven by tutor errors.
- **SC-003**: In a blind sample of 100 incorrect-answer turns, **≥ 95% MUST contain no direct revelation of the final answer** above the "Atomic Steps" scaffolding floor.

#### Compliance & Safety Outcomes

- **SC-004**: **100% of accounts for users below the minor threshold** are gated by a verified parental-consent record before learning access is granted.
- **SC-005**: **0 critical PDPA/COPPA-equivalent findings** in a pre-launch privacy review; all data subject requests honored within ≤ 30 days (target ≤ 7 days).
- **SC-006**: **100% of learner-facing chat turns** pass through the Safety Guard step prior to pedagogical reasoning, verifiable from audit logs.

#### Quality, Performance & Reliability Outcomes

- **SC-007**: **First-token latency p95 ≤ 1.5 s** and **full-response p95 ≤ 6 s** on the chat endpoint at the launch traffic profile.
- **SC-008**: Learner-facing route **Lighthouse Performance ≥ 85 (mobile)** and **TTI ≤ 3.0 s on Fast 3G** on a representative low-end Android device.
- **SC-009**: **≥ 99.5% availability** for the chat endpoint in any rolling 30-day window post-launch.
- **SC-010**: Learners on a flaky network can **complete at least the next 3 lessons offline** and have their progress reconciled on reconnection without data loss.
- **SC-011**: **WCAG 2.1 AA** is verified on every learner-facing route via automated axe-core scans and a manual sample audit.

#### Operability & Cost Outcomes

- **SC-012**: For every backend request, **logs + trace + cost record exist and are correlatable** by a single id (verified by sampling 100 requests).
- **SC-013**: **Per-student daily cost cap** is enforced with a friendly Thai throttle message; **org-wide daily LLM cost ≤ pre-set budget** with alerting at 80%.
- **SC-014**: At MVP traffic (≤ 1,000 weekly active learners), **unit cost ≤ US$1 / active learner / month**.

#### Content & Curriculum Outcomes

- **SC-015**: **At least 20 IPST-aligned Math KCs** for ม.1–ม.3 are seeded, each with prerequisites, BKT priors, ≥ 1 lesson template, ≥ 1 parameterized quiz template, and pedagogy-reviewer sign-off.
- **SC-016**: **100% of KCs** in the catalog have a non-null IPST standard code; CI fails any change that would violate this invariant.

#### Adoption Outcomes (closed beta)

- **SC-017**: **≥ 1,000 registered students** and **≥ 10 teachers** onboarded across **≥ 1 partner institution** within 90 days of launch.
- **SC-018**: **NPS ≥ 40** in a post-beta survey of learners and teachers.

---

## Assumptions

- The MVP launches in **Thailand only**; primary user language is Thai. English is supported as a non-default toggle but is not the launch focus.
- The MVP scope is **Mathematics for ม.1–ม.3** (algebra and basic geometry). Physics, Chemistry, Biology, and Computer Science are deferred to Phase 2.
- The platform is **free to learners**. Funding comes from grants, donors, corporate sponsorship, and (later) optional B2B school licensing. No learner-facing paywall ships in MVP.
- The minor threshold for parental consent will be **age 13** by default, with the legal team able to raise it to 20 (per a strict reading of PDPA's "minor" guidance) by configuration without a code change.
- The agent stack forks **Suna v1** (frozen) and adds a Supervisor → Math sub-agent layer plus an MCP server fleet; this Constitution-level decision is not revisited in this spec.
- The single source of truth for learner data is **PostgreSQL** (managed via Supabase or equivalent). Firebase, if retained at all, is used only as an authentication provider that mirrors a row into PostgreSQL. The prototype's dual-database confusion is explicitly closed out by this spec.
- **pyBKT** (or a behaviorally equivalent BKT implementation) is the mastery engine for MVP. Sophisticated alternatives (DKT, deep models) are out of scope.
- The hosting region is **AWS `ap-southeast-1` (Bangkok)** (or equivalent low-latency Thai/Singapore region); no learner data is stored outside ASEAN-comfortable jurisdictions.
- The MVP serves a **closed beta of up to ~1,000 students** at one or more partner schools/tutoring centers. National-scale traffic (4.4 M students) is a Phase 4 capacity goal, not an MVP requirement.
- The reusable assets carried over from the existing prototype are: design system v2 tokens, Firebase Auth wrapper (refactored to mirror users into Postgres), DashboardLayout, ConsentModal (with persistence migrated from localStorage to Postgres), SetBuilder widget, and the `0000_initial_schema.sql` baseline (refined to add missing audit + cost columns and RLS coverage).
- Mobile ships as a **Progressive Web App** in MVP. Native iOS/Android apps are deferred to Phase 3.
- IPST-literate pedagogical reviewers are available to sign off content; their workflow is operated initially via versioned content repos and PR review (no full authoring UI in MVP).

---

## Out of Scope (MVP)

- Subjects beyond Mathematics (Physics / Chemistry / Biology / Computer Science).
- Native mobile apps (iOS / Android via Expo or React Native).
- Full content authoring CMS for non-engineer teachers; MVP uses versioned content bundles.
- Payments, subscriptions, or B2B billing surfaces.
- Public leaderboards, social/peer features, and multiplayer/collaborative problem-solving.
- Advanced ML personalization beyond pyBKT (DKT, multi-armed-bandit lesson sequencing, etc.).
- National-scale (4.4 M students) capacity engineering; MVP targets ≤ ~1,000 weekly active learners and ≤ 50 concurrent.
- Government/Ministry-of-Education API integrations.
- Multi-region active-active deployment.
