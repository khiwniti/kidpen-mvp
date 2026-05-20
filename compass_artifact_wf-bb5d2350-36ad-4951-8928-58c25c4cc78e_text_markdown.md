# Suna / Kortix Deep Re-Analysis — May 2026

## Executive Summary: The Previous Analysis Was Right About the Old Suna, and Wrong About the Current One

Your previous characterization of Suna as a "general-purpose AI agent" was accurate **for the version that existed up through roughly Q1 2026**, but **Kortix/Suna has since undergone a complete ground-up rewrite**. The repository at `github.com/kortix-ai/suna` is no longer the Python/FastAPI generalist agent platform with XML tool calling that DeepWiki documented in February 2026 (commit `f9a9123c`). It is now a TypeScript-dominated monorepo that wraps the OpenCode coding-agent runtime inside a Docker-based "cloud computer" abstraction, and it is officially marketed as **Kortix — The Autonomous Company Operating System**. The product name on the website, the install command, the CLI, the docker images, and the in-product branding are all "Kortix"; "Suna" is now effectively only the legacy GitHub repository name (kept for SEO and link continuity) and the name of the previous era, frozen at the `v1` tag dated 22 April 2025.

Concretely, the headline facts as of mid-May 2026:

- Repository: `kortix-ai/suna`, default branch `main`, 8,758 commits, **19.6k–19.8k stars, 3.4k forks, ~153 watchers**, 17 published releases, latest GitHub release **v0.8.37** dated **8 April 2026** ("Observability fixes and hydration stabilization"). Languages reported by GitHub: **TypeScript 85.1%, JavaScript 7.6%, HTML 3.2%, Shell 1.7%, Python 1.7%, CSS 0.4%** — a near-total inversion of the late-2025 mix that was Python/Next.js heavy.
- Repository tagline: **"The Autonomous Company Operating System"**, with the descriptor "A cloud computer where AI agents run your company. Full Linux sandbox, persistent memory, skills, integrations, cron/webhook triggers, multi-channel access. Agents work 24/7. Everything is linux, bash, files. The agent runtime is OpenCode."
- Top-level directories: `apps/`, `core/`, `packages/`, `scripts/`, `supabase/`, `docs/`, `tests/`, `test-results/`, `.github/workflows`, `.opencode`, `.vscode`. There is **no longer a top-level `backend/`** directory — the FastAPI Python backend that previously occupied that path has been demoted/replaced. Workspace is **pnpm** with `apps/*`, `packages/*`, `core/*` registered as workspace globs.
- Install model: `curl -fsSL https://kortix.com/install | bash` produces a self-hosted installation managed by a `kortix` CLI (`start/stop/restart/logs/status/update/reset/uninstall`). Docker images shipped at the v0.8.37 tag are `kortix/computer:0.8.37`, `kortix/kortix-api:0.8.37`, `kortix/kortix-frontend:0.8.37`.

The single most important architectural fact: **the agent runtime is no longer a bespoke FastAPI executor — it is [OpenCode](https://opencode.ai)** (the open-source TUI/agent framework that has its own ~160k stars and is now maintained by Anomaly, with a Kortix fork at `kortix-ai/opencode`). Agents, skills, commands, and triggers are **markdown files with YAML frontmatter living on a real Linux filesystem inside a Docker sandbox**. That is not a cosmetic relabel of the old "agent config in a database" model — it is a fundamentally different way of building, persisting, versioning, and extending agents, and it is the design decision that drives nearly every other implication for your kidpen.space fork.

---

## 1. Current State of Suna / Kortix (May 2026)

### 1.1 Brand, identity, and the Suna → Kortix transition

In April 2025 the team published a final release of the original product tagged **`v1` ("Suna v1")**, with release notes describing it exactly as your previous analysis remembered: *"Suna is a powerful, open-source generalist AI Agent platform … sandboxed Linux environment, integrated Chromium browser, Tavily web search, todo.md self-guided workflow, FastAPI-based backend with structured agent runs … Redis-powered streaming … Daytona-backed persistent sandboxes … Supabase database … multi-LLM via litellm … XML-based tool calling."* That description is the old architecture. After v1 the team stopped publishing 0.1.x point-releases and re-versioned the project from scratch as **v0.8.x of Kortix**, starting in early 2026, deliberately treating the rewrite as a separate product even though the GitHub slug remained `kortix-ai/suna`.

The brand split today:

- **Kortix** is the product name, the company, and the marketing surface (kortix.com).
- **Suna** survives only as the repository name, the historical product (frozen at the `v1` tag), and as the *example primary agent persona* that ships pre-configured inside a Kortix instance (alongside specialists like a researcher, browser-automation worker, presentation-maker, etc.). It is no longer the headline product.
- The README, the manifesto (MANIFESTO.md), the kortix.com landing page, and the LinkedIn/GitHub copy all consistently describe a **single product called Kortix**.

So when you ask "is Suna now a sub-component of a larger Kortix platform?" — the more accurate framing is the opposite: **Suna is the legacy ancestor; Kortix is the new product, of which the example-primary-agent retains the Suna name.** The autonomous-company pivot is not a relabel of the agent — it is a relabel and re-architecture of the surrounding *operating system*.

### 1.2 The "Autonomous Company Operating System" — what it actually means

Reading the MANIFESTO.md, the kortix.com landing copy, and the v0.8.x release notes together, the "Autonomous Company OS" thesis is concrete, not just marketing:

> *"A Kortix is a company. One shared machine where every agent sees the same filesystem, the same databases, the same credentials, the same history. Context isn't siloed per tool or per session — it's shared across the entire system, compounding over time."*

The architectural claim is that the **shared Linux filesystem inside a single Docker sandbox is the unit of state**, and that **all agents (markdown files), skills (markdown + scripts), tools (TS/Python), commands (markdown with frontmatter), memory (markdown in directories), and integrations (authenticated CLI/MCP/REST configs) live on that filesystem**. This is exactly the OpenCode/Anthropic-Skills-spec model (`SKILL.md` with YAML frontmatter, `AGENTS.md` for agent definitions, slash commands as markdown), generalised from "AI coding assistant" to "AI workforce". The MANIFESTO is explicit: *"the base layer is files — human-readable, git-trackable, grep-searchable. No hidden state. No black boxes. But the agent has a full computer."*

What does that imply that's different from a "generalist AI agent"?

1. **The sandbox is not ephemeral.** In v1 (old Suna) the Daytona sandbox was a per-run isolated container; state lived in Supabase tables and S3. In Kortix the sandbox is the company — long-lived, with `/workspace`, `/home/kortix/.opencode`, databases, cron, system-d services, etc. running 24/7. The README explicitly recommends Hetzner / JustAVPS / Kortix Cloud because *"Kortix works best when it can run 24/7 — even when your laptop is closed."*
2. **Agents are configuration, not code paths.** Each agent is a markdown file with frontmatter declaring identity, permissions (read/edit/glob/grep/list/bash/task/lsp/skill, often glob-scoped), allowed tools, model, temperature, max-iterations, and triggers. Adding a new "employee" is writing a `.md` file; you do not register it in a database or write Python.
3. **Skills compose downward.** Kortix ships ~60 skills covering coding, deep research, browser automation, email, DOCX/PDF/XLSX, presentations, video (Remotion), TTS (ElevenLabs), and skill-creation. Skills follow the **Anthropic Agent Skills spec** (a `SKILL.md` directory with optional `scripts/`, `references/`, `assets/`, and an `mcp.json`). The MANIFESTO mentions a four-tier memory (core/long-term/episodic/knowledge-base), all filesystem-based markdown.
4. **Autowork is a first-class loop.** The "Autowork" abstraction is described as *"The autonomous execution loop. An agent works until the task is done, self-verifies, and only stops when it can prove the result is correct."* Practically this is the OpenCode equivalent of Claude Code's iterative tool-use loop, but explicitly named and surfaced as a slash command (`/autowork`).
5. **Triggers are git-versionable frontmatter.** Cron schedules and webhooks are declared in the agent's markdown frontmatter and produce HTTP-callable webhook URLs, with **prompt / command / HTTP actions** as the three trigger payloads. v0.8.x release notes call out hardened webhook delivery and OpenCode/autowork startup recovery as ongoing work.
6. **Orchestration replaces "single agent execution".** The site copy describes *"One agent delegates to many. Projects, background sessions, parallel sub-agents. A primary orchestrator decomposes work and tracks it to completion — like departments in a company."* Practically: a primary agent uses OpenCode's `task` tool to spawn subagent sessions. The post-v0.8.37 changelog highlights *"richer project/task orchestration across web + mobile, including project selection, markdown task views, and expanded tool renderers."*
7. **Multi-channel access is built in.** Web (Next.js), iOS / Android (Expo / React Native), Slack, Microsoft Teams, Telegram, Discord — Kortix even maintains a separate repo (`kortix-ai/opencode-channels`) of chatbot adapters for OpenCode → Slack/Discord/Telegram.

### 1.3 Version history and architectural pivots — recent commits

- **Old era (Aug 2024 → Apr 2025):** v0.1.8 (Nov 2024) added dual OpenAPI/XML tool calling; v0.1.11 (Nov 2024) added SQLite as primary storage; v1 (Apr 2025) was the canonical "generalist AI agent" Suna. This is the architecture DeepWiki documented in February 2026 (its index was a few weeks behind the rewrite).
- **Transition period (mid-2025 → late 2025):** Heavy refactor to a pnpm monorepo (`apps/*`, `packages/*`, `core/*`), introduction of a mobile app, Electron desktop app, and the move to OpenCode as the agent runtime.
- **Current era (early 2026 → now):** v0.8.x point-releases shipping at high cadence. v0.8.37 (8 Apr 2026) is the most recent tagged release; **676 commits have landed on `main` since v0.8.37**, so v0.8.38+ is effectively the live HEAD. The repo activity panel reports a most-recent push on 13 May 2026.
- **Post-v0.8.37 changelog themes (verbatim from release notes that exist as draft/pre-release entries):**
  - *"richer project/task orchestration across web + mobile, including project selection, markdown task views, and expanded tool renderers"* — i.e. **Projects and Tasks as first-class objects above agents**.
  - *"hardens sandbox auth/proxy flows, Docker-in-Docker, SSH bootstrap, channel delivery, and OpenCode/autowork startup recovery"*.
  - *"polishes billing history and auto top-up flows, instance restart/update actions, … wide set of dashboard and connection-state fixes"*.
  - *"add layered health and targeted recovery"* for sandbox instances.
  - *"use direct YOLO API URLs (api-yolo.kortix.com/v1) instead of Vercel frontend"*, *"inject KORTIX_YOLO_URL and KORTIX_YOLO_API_KEY in all sync paths"* — a **"YOLO" (autonomous/no-confirmation) mode** is plumbed through as a separate API.
  - *"(mobile) add custom provider connection for OpenAI-compatible endpoints"* — mobile now supports BYO-LLM via OpenAI-compatible providers.

The pivot was therefore not a single big-bang release: it was a multi-month migration in which the FastAPI/Python backend was progressively replaced by an OpenCode-runtime + TypeScript-monorepo + Docker-cloud-computer architecture, with the old codebase preserved on the `v1` tag and the `v1` branch.

---

## 2. New Architectural Concepts (Concrete Map)

| Concept | Old Suna (v1) | Current Kortix (v0.8.x) |
|---|---|---|
| **Top-level metaphor** | "Generalist AI agent" | "Cloud computer / autonomous company" |
| **Agent definition** | DB row + system prompt + tool list | Markdown file (`*.md`) with YAML frontmatter on disk |
| **Skill** | Did not exist as a first-class concept | `SKILL.md` directory + optional `scripts/`, `references/`, `assets/`, `mcp.json`. ~60 built-in. Anthropic Agent Skills spec. |
| **Tool** | Python class registered in registry | TS or Python file invokable from sandbox; OpenCode's tool surface (`read`, `edit`, `glob`, `grep`, `list`, `bash`, `task`, `lsp`, `skill`, `external_directory`) + custom |
| **Command** | Slash command in frontend code | Markdown file with frontmatter that the agent executes as a structured workflow (e.g. `/autowork`, `/onboarding`, `/research`) |
| **Memory** | Conversation rows in Postgres + Redis cache | Filesystem-based 4-tier (core / long-term / episodic / knowledge base) markdown in `/home/kortix/.../memory/` |
| **Orchestration** | Single agent run with tool calls | Primary orchestrator delegates to background sessions and parallel subagents via OpenCode `task` tool |
| **Triggers** | Cron + webhook providers managed in DB | Declared in agent frontmatter, three action types: prompt / command / HTTP. Git-versionable. |
| **Persistence model** | Postgres (Supabase) tables + S3 | Linux filesystem inside a long-lived Docker sandbox, *plus* Supabase for accounts/billing/instance metadata |
| **Sandbox** | Daytona, per-run | A single long-lived **`kortix/computer` Docker image** (Ubuntu + KDE desktop + OpenCode + 60+ skills), per-instance not per-run |
| **Streaming** | SSE from FastAPI | OpenCode session SSE + Redis streams proxied through the new TS API |
| **Multi-tenancy** | Single workspace per account | "Instance" = one sandbox = one company. Accounts can have multiple instances; admin and dashboard surfaces include "instance restart/update actions" |
| **Marketplace** | Agent marketplace inside the app | **External GitHub registry: `kortix-ai/kortix-ocx-registry` — "Kortix Marketplace - Skills and Tools for Kortix AI Agents"** |
| **Versioning** | DB-level agent versions | Git — because every agent/skill/command is a file |

### 2.1 The "Autonomous Company" concept architecturally

The "company" metaphor is implemented, not just rhetorical. Concretely:

- **One Kortix instance ↔ one Linux machine ↔ one company.** Every agent inside that instance shares `/workspace`, the same shell history, the same installed packages, the same credentials in `~/.config`, the same memory directories.
- **Departments are folder conventions.** There is no "department" object type; the manifesto explicitly says agents-as-files, with skills as folders. A `support/`, `sales/`, `finance/`, `engineering/` layout is purely a directory choice. But the **orchestration model treats the primary agent as the "executive"** and subagents as departments because that's literally how the `task` tool is described: *"like departments in a company."*
- **Employees are agent markdown files.** The MANIFESTO ships "**7 agents** — one primary orchestrator plus specialists for research, browser automation, web development, presentations, spreadsheets, and image generation."
- **Workflows are slash commands.** The MANIFESTO ships "**10 slash commands** — memory bootstrap, project init, journaling, research, email, presentations, spreadsheets, memory search/forget." Plus `/autowork` and `/onboarding`.
- **Organisations / workspaces / teams are NOT first-class on the instance side.** There is no built-in team/org table inside the OpenCode runtime. Multi-user access to the same instance is treated as multi-user-to-one-Linux-machine (with the dashboard, channels, and mobile apps as multi-user front doors). Account-level org/team management for billing exists in Supabase (`accounts`, `credit_accounts`, Stripe), unchanged from the v1 design.

### 2.2 MCP integration

MCP is now deeply integrated at the **OpenCode runtime** layer rather than at the FastAPI backend. Two paths:

1. A skill's `mcp.json` (AmpCode-compatible) or YAML frontmatter can declare MCP servers, which get spawned for any session that loads the skill. The OpenCode skill loader and MCP client lifecycle are per-session.
2. OAuth-style integration apps (Gmail, Slack, GitHub, Stripe, Notion, HubSpot, Google Drive…) are wired through the Kortix dashboard, which the marketing site claims totals **"3,000+ integrations available, and custom ones are trivial to add"** via OAuth / MCP / REST / CLI / env vars.

This means MCP-UI integration — which was previously something you'd have to bolt onto the FastAPI backend — is now closer to "drop a skill that exposes MCP-UI" and OpenCode will surface it.

### 2.3 Computer-use / browser automation

Two relevant components live outside the main repo:

- **`kortix-ai/agent-computer-use`** (Rust, MIT, ~17 stars) — "Computer use CLI for AI agents". Last updated April 2026. This is the new computer-use shim that replaces the bespoke browser-automation Python tool from old Suna.
- **`kortix-ai/wbac`** (JS, ~18 stars) — "API Server to control Cloud Browser with natural language instructions using AI" — the cloud-browser remote-control service.

Inside the main repo, browser automation is just another skill (`agent-browser`) that uses these CLIs from inside the sandbox.

### 2.4 Knowledge base / RAG

The "knowledge base" tier of memory is **plain markdown in a directory** plus filesystem search (grep, fuzzy file search) plus a separate `kortix-ai/lss` ("Local Semantic Search CLI for AI agents", Python, ~12 stars) sister repo that gives agents a CLI for semantic search over local files. There is no fixed pgvector or Qdrant dependency baked into the Kortix runtime; agents are expected to install whatever they need (the MANIFESTO is explicit: *"If an agent needs a vector store for semantic search, it spins one up. If it needs Redis for caching, it runs it."*).

### 2.5 Authentication, team and organisation management

- **End-user auth:** Supabase Auth (email/password + OAuth providers), unchanged from v1.
- **Billing:** Stripe + a `credit_accounts` table + Stripe webhooks; Kortix Cloud is a managed instance offering. The DeepWiki (Feb 2026) documented free-tier model gating to `kortix/basic` and paid tier to `kortix/power` — these aliases still appear in the post-v1 code (see the trigger PR `#3007` example), confirming the model-alias system was preserved.
- **Org / team management:** there is *no* first-class "organisation" entity inside the agent runtime. The closest is the **"instance"** abstraction — each instance is a separate Linux machine and is the natural multi-tenancy boundary. For multi-school SaaS, **one Kortix instance per school is the architecturally intended pattern**, not "one global Kortix with N tenant tables."

---

## 3. Current Tech Stack — Verified

GitHub language breakdown, the v0.8.37 release manifest, the pnpm-workspace.yaml, and recent commit messages let me state the **current stack with high confidence**:

| Layer | Current | Notes vs. previous analysis |
|---|---|---|
| **Top-level build** | pnpm monorepo (`apps/*`, `packages/*`, `core/*`) | NEW. Previously was `frontend/` + `backend/` at root. |
| **Agent runtime** | **OpenCode** (the open-source coding agent, ~160k stars, maintained by Anomaly; Kortix fork at `kortix-ai/opencode`) | NEW. Previously was custom Python `ThreadManager` + `ExecutionEngine` + XML tool parser. |
| **Frontend (web)** | **Next.js 16, React 19** | Previously Next.js 14. App Router unchanged. TanStack Query + Zustand still in use. |
| **Mobile** | Expo / React Native, multi-platform; mobile-specific changelog entries every release | NEW (Expo) — older versions of Suna had no mobile. |
| **Desktop** | Electron app in `apps/desktop` | NEW. |
| **API layer** | TypeScript API (the `kortix/kortix-api:0.8.37` image). FastAPI/Python is **demoted/deprecated** — only 1.7% Python remains in the repo, mostly install scripts and possibly legacy migrations. | This is the biggest factual reversal from previous analysis. The DeepWiki page from Feb 2026 still describes FastAPI as the gateway, but that snapshot is **out of date** relative to the current `main`. |
| **Background jobs** | The post-v1 architecture leans on OpenCode's session/scheduler + sandbox cron + Redis streams. Dramatiq (which the older DeepWiki mentioned) is not visible in the new top-level layout. | CHANGED. |
| **LLM integration** | Still litellm-compatible behind aliases (`kortix/basic`, `kortix/power`), and mobile now also speaks **OpenAI-compatible** custom endpoints directly. OpenCode itself supports 75+ providers via Models.dev. Kortix has its own **"Kortix YOLO" API** at `api-yolo.kortix.com/v1` for autonomous (non-interactive) inference. | Largely the same conceptually, but the routing path is now via OpenCode rather than via the old Python `core/ai_models/registry.py`. |
| **Streaming** | **SSE** from the OpenCode session API, multiplexed through the TS API and through **Redis streams** (`agent_run:{id}:stream`). WebSockets used for the live browser viewport and KDE desktop stream in the sandbox. | Still SSE for chat; **WebSocket for browser viewport stream** is new. |
| **Database** | **Supabase (Postgres)** for accounts, threads, messages, agent_runs, credit_accounts, instance metadata. Migrations live under `supabase/migrations/`. **Cloud Supabase only** — local Supabase is explicitly unsupported with the Docker Compose path (long-standing limitation, tracked as issue #1920). | Same as before. |
| **Cache / queues** | Redis (5.2.1 series in the older snapshot, likely current) for cache, streams, pub/sub, stop signals. | Unchanged. |
| **Sandbox** | A **single `kortix/computer` Docker image** running Ubuntu + KDE desktop + OpenCode + 60+ skills, lifecycled per-instance. **Daytona is no longer the sandbox provider**; instead the sandbox is part of the Kortix-shipped image. The post-v0.8.37 release notes call out *"Docker-in-Docker"* and *"SSH bootstrap"* fixes — the sandbox is provisioned on a host that may itself be running Docker (Hetzner VPS, JustAVPS, your laptop). | BIG CHANGE — Daytona dependency is gone. |
| **Object storage** | Supabase Storage / S3 for artefacts. | Unchanged. |
| **Deployment** | `curl … kortix.com/install | bash` installer + a **`kortix` system CLI**; managed offering is **Kortix Cloud**; recommended self-hosting partners are **Hetzner** and **JustAVPS** (and the `pnpm image` command builds a custom JustAVPS image directly). | Completely new install UX. |
| **Observability** | "Better Stack" incident-driven fixes in v0.8.37; backend share proxy, hydration stabilization, sandbox proxy noise filtering. | New. |
| **CI / release** | GitHub Actions; `pnpm ship <version>` bumps versions, builds + pushes Docker images, seeds the JustAVPS image, and cuts a GitHub release. | New release engineering. |

**Three corrections to flag explicitly against the previous analysis you carried forward in this thread:**

- ❌ "Backend is FastAPI/Python" → ✅ **Backend is a TypeScript API; FastAPI is legacy.** Less than 2 % of the repo is Python now.
- ❌ "Sandbox is Daytona" → ✅ **Sandbox is a Kortix-built Docker image (`kortix/computer`) that runs in-place; Daytona is no longer a hard dependency.**
- ❌ "Agent runtime is bespoke" → ✅ **Agent runtime is OpenCode**, an external open-source dependency with its own large community. Kortix maintains a fork (`kortix-ai/opencode`) but it tracks upstream closely.

---

## 4. Migration Implications for kidpen.space

This is where the re-analysis genuinely changes your roadmap.

### 4.1 Does "company" extend to "school"?

**Yes, surprisingly cleanly — but only if you accept the OpenCode-as-runtime constraint.** The mapping is almost literal:

| Kortix "company" concept | kidpen.space "school" mapping |
|---|---|
| Instance (one Linux machine) | One Kortix instance **per school** (or per district, or — at the limit — one per classroom / one shared for all of Thailand depending on cost model). Each instance is the multi-tenancy boundary. |
| Departments (folder + primary agent delegation pattern) | Subjects: `math/`, `science/`, `thai/`, `english/`, `social/`, etc. — natural fit for ม.1–ม.6 curriculum. |
| Employees (agent markdown files) | Tutor agents: `algebra-tutor.md`, `physics-tutor.md`, `essay-coach.md`, plus pastoral roles (`guidance-counselor.md`, `study-planner.md`). Each is just a `.md` file. |
| Skills (60+ knowledge packs) | Pedagogy skills: `socratic-questioning/`, `worked-example-generation/`, `formative-assessment/`, `manipulative-rendering/`, `lab-simulation/`. Pluggable into any tutor agent. |
| Commands (slash workflows) | Lesson workflows: `/start-lesson`, `/practice`, `/diagnostic-quiz`, `/homework-feedback`, `/progress-report`. |
| Memory (4-tier filesystem) | Per-student long-term memory of mastered concepts, misconceptions, preferred learning style, language preference (TH/EN), motivational hooks. **This is now nearly free** versus building it yourself. |
| Triggers (cron / webhook) | Spaced-repetition scheduling, daily check-ins, parent/teacher webhook integrations, exam-week reminders. |
| Autowork (autonomous execution loop) | Long-running grading, lesson-plan generation, content authoring — runs overnight, results in the morning. |
| Orchestration (primary → subagent) | A **homeroom-agent** that routes student questions to subject specialists; a **curriculum-designer-agent** that delegates to subject-specific authors. |
| Multi-channel (web/iOS/Android/Slack/Telegram/Discord/Teams) | Students reach the system from LINE/Discord/Telegram (very high penetration in Thai teen audience), web, and a native iOS/Android app — **all already built**. |

**This is the strongest argument for forking Kortix rather than building from scratch.** Three to six engineer-months of custom platform work (multi-tenant agent storage, agent versioning, MCP plumbing, mobile app, multi-channel adapters, billing-and-credits, sandbox lifecycle, knowledge base, RAG, scheduled triggers, marketplace) is replaced by *renaming directories and writing markdown.*

### 4.2 OS-level abstractions that are now built in

Things that previously required custom development and are now free:

1. **Per-tenant sandbox isolation.** One Linux machine per school.
2. **Agent versioning & rollback.** Git on the filesystem — literally.
3. **Agent marketplace.** `kortix-ai/kortix-ocx-registry` is a public marketplace of skills/tools. You can publish kidpen-specific skills (e.g. `thai-onet-prep`, `pat1-math-prep`) and let teachers install them.
4. **MCP plug-in surface.** Drop a skill with an `mcp.json` and any agent can call it.
5. **Mobile + multi-channel + desktop.** All shipped.
6. **24/7 background workers (Autowork + triggers).** Native — perfect for "your AI tutor wakes you up at 7 a.m. with today's practice".
7. **Long-term memory of every student interaction.** Free.
8. **Persistent file artefacts.** Generated worksheets, slide decks (Remotion-based video!), TTS audio (ElevenLabs skill ships in core) — all native, no integration needed.
9. **Billing & credit metering.** If you ever want a paid/premium tier in the future, the rails are there.

### 4.3 Where the new architecture *complicates* kidpen.space

Be honest with yourself about these:

1. **Cost profile.** A Kortix instance is "one Linux VM running 24/7". For a *free* learning platform serving Thai students at scale (potentially hundreds of thousands of users), running one VM per school is a real bill (~€5–€20 / mo each at Hetzner for a small instance, more for a school with many concurrent users). The Kortix-Cloud-style model "every account = its own Linux machine" doesn't economise for free-tier education.
2. **OpenCode is a coding agent by origin.** Its system prompts, tool defaults, and skill library are heavily biased toward software engineering. You'll be replacing or muting many built-in skills and writing a corpus of education-specific skills/agents. Expect a few weeks of "deskilling" the orchestrator persona for non-developer contexts.
3. **TypeScript-heavy stack.** If your previous plan assumed Python contributions for tools, the centre of gravity has moved. Custom tools can still be Python, but the API, frontend, mobile, and most plumbing are TypeScript.
4. **The "company" framing is in *every* user-facing string.** "Workforce", "agents", "departments", "instance" — these need to be re-skinned to "school", "tutors", "subjects", "classroom" for Thai students. That is theming + i18n work, not architecture work, but it is non-trivial across web + mobile + desktop.
5. **Multi-tenancy at the user level (many students per school) is not the strong suit.** The OS metaphor is "one machine per company". You'll need to design how multiple students share one instance — likely as separate OpenCode sessions per student, sharing a school-wide knowledge base. This is doable (OpenCode supports multi-session per project), but it's a kidpen-specific design layer you'll add on top.
6. **MCP-UI integration is *easier* but not *trivial*.** Easier because OpenCode and the Anthropic Skills spec already treat MCP as a first-class extension. Not trivial because MCP-UI (the spec for rich UI surfaces returned by MCP servers) is not yet a built-in skill in Kortix — you'll write the skill that bridges your MCP-UI server (Mermaid charts, math equations, interactive worksheets) into the OpenCode tool surface. This is a clean ~1-2 week task and exactly the kind of integration the new architecture is designed for.
7. **Local Supabase is unsupported with the Docker Compose path.** You are pushed to Cloud Supabase. For a Thai-government-friendly project this *may* be acceptable but you should check data-residency requirements (PDPA in Thailand). Self-hosting Supabase outside Docker Compose is possible but unsupported.
8. **The supervisor / multi-agent pattern you previously designed needs revisiting.** You no longer need to invent a supervisor pattern — OpenCode's primary + `task`-tool subagents *is* the supervisor pattern, and the post-v0.8.37 "projects and tasks" upgrade explicitly makes orchestration first-class. **Your previous multi-agent supervisor design becomes a thin layer of prompts and skill definitions rather than a custom Python orchestrator.**

### 4.4 New files and directories you should know exist

From the current `main` repo tree:

- `apps/` — frontend (Next.js 16 web), mobile (Expo), desktop (Electron), and an internal landing/marketing app. Each is a separate pnpm workspace package.
- `core/` — the heart of the runtime. Includes `core/kortix-master/opencode/` (an embedded OpenCode profile with `skills/`, `agents/`, `commands/`), and the `kortix/computer` Dockerfile that produces the sandbox image. A confirmed example path is `core/kortix-master/opencode/skills/GENERAL-KNOWLEDGE-WORKER/pptx/EDITING.md` — this gives you the shape of the skills tree (organised by **agent persona** → **modality** → **operation**).
- `packages/` — shared TS libraries (UI, types, API clients, theming).
- `supabase/` — migrations, schema, RLS policies. Now at the top level rather than under backend.
- `scripts/` — `pnpm ship`, `pnpm image`, `pnpm nuke`, install scripts.
- `docs/` — internal documentation; not as deep as kortix.com itself.
- `tests/` and `test-results/` — E2E + benchmark harness preserved from v1.
- `.opencode` — the OpenCode configuration that loads when running the runtime locally.
- `MANIFESTO.md` — the philosophical/architectural North Star (read this carefully before forking).

Sibling repos in the Kortix org you should also be aware of:

- `kortix-ai/opencode` — Kortix's tracking fork of OpenCode (~4 commits ahead of upstream, ~19k forks of `anomalyco/opencode`).
- `kortix-ai/agent-computer-use` — Rust CLI for computer use.
- `kortix-ai/opencode-channels` — Slack/Discord/Telegram adapters.
- `kortix-ai/kortix-ocx-registry` — the marketplace of skills/tools.
- `kortix-ai/lss` — Local Semantic Search CLI.
- `kortix-ai/wbac` — Cloud Browser API server.
- `kortix-ai/fast-apply` — Python tool for fast file-edit application (~401 stars).

---

## 5. Community and Ecosystem (Verified)

- **GitHub:** 19.6k–19.8k stars (rising), 3.4k forks, 153 watchers, ~54 open PRs, very small open-issues count (often 1–7) — the maintainers run a tight ship and merge aggressively. 8,758 commits as of the latest fetch.
- **Top contributors:** `markokraemer` (Marko Krämer, the public face of the project) authored the v1 → v0.8.x transition release tags. The post-v0.8.x cadence is heavily automated (`github-actions[bot]` cuts the release tags from `pnpm ship`).
- **Discord:** Active community at `discord.com/invite/RvFhXUdZ9H`.
- **Education forks / use cases:** I did not find a major flagship education fork in May 2026. There are general-purpose forks and personal-Kortix experiments but no obvious "Kortix for schools" public project. **This is whitespace for kidpen.space.**
- **Commercial offering:** Kortix Cloud (managed) at `kortix.com`, plus paid model tiers (`kortix/power`) and credit-based billing. The OSS repo is the same code as Kortix Cloud (with cloud-specific provisioning bits). License is permissive (Apache-2.0-style — see the LICENSE file for current terms; v1 was Apache-2.0 and the manifesto language strongly implies the open-source posture is preserved).
- **Comparable projects in May 2026** (for context, since you asked about alternatives):
  - **OpenCode itself** (`anomalyco/opencode`) — ~160k stars, far larger community, but it is "the open-source AI coding agent", not an OS-level abstraction. You'd build the school metaphor yourself on top.
  - **AutoGen v0.4+** — Microsoft's actor-based multi-agent framework; mature primary/subagent patterns, no sandbox or filesystem-as-state philosophy.
  - **LangGraph** (LangChain Inc.) — graph-based agent orchestration; closer to "explicit workflow" than "company OS".
  - **Claude Agent SDK** — Anthropic's official SDK released late 2025; great for building one agent product, but no sandbox/skills/triggers infrastructure.
  - **Swarm successor (OpenAI Agents SDK)** — lightweight handoff-style multi-agent; minimal infrastructure.
  - **AgentOS / OpenClaw** — a 2026-era research-OS thread (see the recent arXiv paper "AgentOS: From Application Silos to a Natural Language-Driven Data Ecosystem") that conceptualises what Kortix is shipping in production. Worth reading philosophically; nothing comparably mature to fork.

---

## 6. Recommended Fork Strategy for kidpen.space

Given the new architecture, here is a concrete, honest recommendation.

### 6.1 Three plausible strategies, ranked

**Strategy A — Fork Kortix as-is and re-skin (highest velocity, highest enterprise overhead).**

Pros: web + mobile + desktop + multi-channel + memory + skills + triggers + orchestration + marketplace are *all already built*. You can plausibly have a working "AI tutor that students reach via LINE/Web/iOS" in 6–8 weeks of theming + i18n + curriculum content authoring + a small set of education-specific skills.

Cons: you inherit billing, credit-metering, computer-use, OAuth-to-3,000-tools, the "Autonomous Company" UX language, and the "one VM per tenant" cost profile — none of which fit a free Thai-student platform cleanly. Removing them is real work, and every Kortix upstream pull will reintroduce them.

**Strategy B — Fork the Kortix *core* + skills, ignore the consumer surfaces, rebuild a Thai-student-shaped frontend on top (recommended).**

Pros: keeps the most valuable parts — OpenCode runtime, sandbox image, skills system, triggers, memory, multi-agent orchestration, MCP — and lets you build a lightweight Next.js + React Native frontend that speaks the Kortix API. Your fork is then small enough to maintain.

Cons: you give up "free mobile app" — but the Kortix mobile app is heavily branded for the company use case and you'd be restyling it heavily anyway; building a fresh Expo app focused on Thai students is probably less work than fighting the existing one.

**Strategy C — Use OpenCode directly (not Kortix), build the school metaphor yourself.**

Pros: thinner, fewer dependencies, you control the brand, the cost profile, and the data layer entirely. OpenCode is well-documented, has 160k stars and 900 contributors, and the Anthropic Skills spec is fully open. You can use Supabase + your own Next.js + your own Expo app and just import OpenCode as a runtime.

Cons: you re-implement triggers, multi-channel adapters, the dashboard, the sandbox image, the Docker-in-Docker + SSH bootstrap, the four-tier memory convention, and the "instance" lifecycle.

**My recommendation: Strategy B**, with the option to selectively cherry-pick from A (the mobile shell, the integration registry, the billing rails if you ever monetise) and from C (where Kortix's enterprise framing actively hurts you, like the dashboard's billing-first UX).

### 6.2 What to keep, modify, drop

| Component | Action for kidpen.space |
|---|---|
| **OpenCode runtime + Kortix fork** | Keep. Track upstream. |
| **`core/kortix-master/opencode/skills/`** | Keep a small subset (memory, deep-research, browser-automation, presentation, TTS); *replace the rest* with kidpen-pedagogy skills. |
| **`apps/frontend/` (Next.js web)** | Fork and rebuild the routing + theming. Keep the SSE/streaming wiring and the model-selection components — they're solid. Replace dashboard/billing pages. |
| **`apps/mobile/` (Expo)** | Consider rebuilding from scratch with kid-friendly UX; or fork and aggressively prune. |
| **`apps/desktop/` (Electron)** | Drop for kidpen v1. Re-add if a Thai-school-laptop deployment story emerges. |
| **`packages/` (shared UI/types/api)** | Keep and extend with edu-specific types (Student, Class, Subject, Lesson, Assessment, Mastery). |
| **`supabase/migrations/`** | Keep schema for accounts/threads/messages/agent_runs. Add new tables: `students`, `classes`, `subjects`, `lessons`, `assessments`, `mastery_state`, `parents`, `teachers`. |
| **`kortix-ai/opencode-channels`** | Keep Slack/Discord/Telegram adapters and **add a LINE adapter** (highest-value channel for Thai students). |
| **Billing/Stripe/credits** | Strip out for free-tier kidpen; keep the table shapes in case you add school-district licensing later. |
| **Kortix Cloud control plane** | Don't use. Self-host on Hetzner / a Thai cloud provider with PDPA-friendly data residency. |
| **`kortix-ai/kortix-ocx-registry`** | Either consume it (install skills from it) or fork it as `kidpen-skills-registry` for curriculum content. |
| **OpenCode AGENTS.md / SKILL.md spec** | Adopt fully and unchanged. Write all your tutor agents and pedagogy skills as `.md` files. This is your single biggest leverage point. |
| **Triggers (cron/webhook)** | Keep. Use for spaced-repetition, daily quiz reminders, parent-progress webhooks. |
| **Autowork loop** | Keep. Use it for overnight homework grading and lesson-plan generation. |
| **Sandbox `kortix/computer` image** | Fork → `kidpen/computer` with pre-installed Thai language packs, Anki, math tools (SymPy, Manim, GeoGebra CLI), Thai TTS voices. |
| **Knowledge base / 4-tier memory** | Keep. Map directly to per-student long-term mastery memory. |

### 6.3 What changed in your previous plan

To be explicit, since you asked me to call this out:

1. **"Build a multi-agent supervisor pattern" is no longer a deliverable.** OpenCode's primary + `task`-tool subagents *is* the supervisor pattern. Your work shrinks to "write the homeroom-agent.md and three subject-tutor agents."
2. **"Custom Python tool registry" is no longer a deliverable.** Skills are markdown directories with optional `scripts/` (TS or Python). You write skills, not a registry.
3. **"FastAPI backend customisation" is no longer applicable** in the way the previous plan assumed. The new API is TypeScript, and most agent behaviour is configured in `.md` files rather than in backend code.
4. **"Daytona sandbox provisioning" is no longer required.** The sandbox is a Docker image you build with `pnpm image`. Long-lived, per-instance.
5. **"Custom MCP-UI bridge" is now a small skill rather than a service.** Write one `SKILL.md` with the MCP-UI server declared in `mcp.json` and any agent can use it.
6. **"Build mobile app from scratch" can be avoided** if you adopt Strategy A; under Strategy B it remains a build, but it's a lighter Expo app rather than a full native rewrite.
7. **"Build credit/billing for free tier"** is gone — you simply don't enable the existing Stripe paths.
8. **"Custom multi-tenant data model"** is replaced by "one Kortix instance per school." Cost-model this carefully against your fundraising/sponsorship plan; a single instance shared across many schools is possible but you'll add a session-routing layer on top.

### 6.4 Suggested 12-week kidpen.space MVP plan on Kortix (Strategy B)

| Weeks | Milestone |
|---|---|
| 1–2 | Fork `kortix-ai/suna` at v0.8.37 (or current HEAD after pinning a commit). Stand up a Hetzner / Thai-cloud single-instance dev environment. Verify the `pnpm dev` + `kortix start` flow works end-to-end with Cloud Supabase. Read MANIFESTO.md, deepwiki.com/kortix-ai/suna, and the OpenCode docs (`opencode.ai/docs/agents`, `/docs/skills`). |
| 3–4 | Strip Kortix-brand UI strings; replace with Thai-school i18n (TH/EN). Theme dashboard. Replace landing pages. Disable Stripe/credit UI. Confirm OpenCode primary+subagent flow with a placeholder tutor agent. |
| 5–6 | Write the first **kidpen agent set** as `.md` files: `homeroom.md` (orchestrator), `math-tutor.md`, `science-tutor.md`, `thai-language-tutor.md`, `english-tutor.md`, plus `study-planner.md` and `guidance-counselor.md`. Each gets allowed-tools, permissions, and a few cron triggers. |
| 7–8 | Write the first **kidpen skills**: `socratic-questioning/`, `worked-example-thai/`, `onet-question-bank/` (with MCP server for question retrieval), `mastery-tracker/`, `manim-animation/` (math visuals), `mcp-ui-bridge/` (rich UI rendering). |
| 9 | Curriculum content: import / curate Thai MoE ม.1–ม.6 syllabus into `core/kidpen-master/opencode/skills/curriculum/` as structured markdown. This is the biggest content lift. |
| 10 | LINE channel adapter (based on `kortix-ai/opencode-channels`). Verify end-to-end student-on-LINE → homeroom → subject tutor flow. |
| 11 | Soft-launch with one pilot school. Capture telemetry through the Supabase analytics pipeline that's already wired in. |
| 12 | Iterate on prompts and skills based on pilot data. |

---

## 7. Final Honest Verdict

The previous analysis treating Suna as "a generalist AI agent platform" was correct for the product that existed up to April 2025. Since then, Kortix has done one of the more ambitious architectural pivots I've seen in the open-source AI agent space: they rewrote the runtime on top of OpenCode, replaced their Python backend with a TypeScript monorepo, replaced the Daytona-managed ephemeral sandbox with a long-lived per-instance Linux machine, and reframed the entire product as a "company OS". They preserved the GitHub slug `kortix-ai/suna` so existing links and stars carry over, but the brand, the codebase, the install path, and the conceptual model are different.

For kidpen.space, this pivot is net-positive — possibly significantly so:

- The "company" metaphor maps to "school" with extraordinary fidelity (subjects ↔ departments, tutors ↔ employees, lessons ↔ commands, mastery ↔ memory). This is rare; most platforms force-fit.
- The plumbing you would have spent a quarter building (mobile, multi-channel, triggers, memory, orchestration, marketplace, MCP integration) is shipped.
- The architecture's bias toward "everything is a markdown file" means your curriculum content and your platform code converge — which is exactly what a STEM learning platform wants.

But it is net-negative in three honest ways: the cost profile assumes one Linux VM per tenant (uncomfortable for a free platform at Thai-population scale unless you design shared-instance multi-session early); the framing and built-in skills are coding/enterprise-flavoured and need re-skinning; and you become dependent on the OpenCode upstream (which is great today but is a single point of architectural risk).

**Net recommendation: fork at the v0.8.37 tag (or pin to a specific commit on `main` post-v0.8.37, ideally after the post-v0.8.37 "projects and tasks" wave stabilises). Adopt Strategy B from §6.1. Treat MANIFESTO.md as the design contract you're inheriting, and write your tutor agents and pedagogy skills as markdown rather than as code. Reserve a small budget (~10–15% of build time) to maintain compatibility with Kortix upstream, since the project moves at >100 commits/week and you will want bug fixes (especially the sandbox hardening and Autowork startup-recovery work that's landing post-v0.8.37).**

If you want to revisit the alternatives: AutoGen v0.4+ and LangGraph are excellent libraries but you'd be inventing the OS layer yourself; the Claude Agent SDK is a fine single-product foundation but not a platform; OpenCode-on-its-own is a reasonable Strategy C if you prefer to own everything outside the agent loop. But for the *specific* shape of kidpen.space — multi-channel access for ม.1–ม.6 Thai students, multi-subject tutoring, persistent per-student memory, lesson workflows, parent/teacher integrations, MCP-UI surfaces — **the new Kortix architecture is a remarkably close fit, and is almost certainly the fastest credible path to a working pilot.**