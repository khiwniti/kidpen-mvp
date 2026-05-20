# Forking Suna into kidpen.space: a complete architecture analysis and migration plan

**Suna by Kortix AI is an excellent foundation for building kidpen.space (คิดเป็น), a free interactive STEM learning platform for Thai secondary students.** The platform's Apache 2.0 license explicitly permits nonprofit educational forking, its modular four-layer architecture cleanly separates the components that need modification from those that should remain untouched, and its agent execution engine can be repurposed from a general-purpose task automator into a Socratic tutoring system with surgical changes to the system prompt layer, tool registry, and data schema. This report provides the complete technical blueprint for that transformation—from the exact files to modify, to the new database tables needed, to the funding sources that can sustain serving **4.4 million Thai ม.1–ม.6 students** at scale.

---

## Suna's four-layer architecture maps cleanly to educational needs

Suna is structured around four independent layers, each serving a distinct purpose that translates directly into educational platform components:

### Layer 1: Frontend (Next.js 15 + React 18 + TailwindCSS 4)

The frontend lives at `apps/frontend/src/` and uses **Next.js 15 App Router** with route groups: `(dashboard)` for authenticated pages and `(home)` for public marketing pages. State management uses a dual strategy—**React Query (TanStack Query v5)** for server state with 30-second stale times and optimistic updates, and **Zustand v5** for ephemeral client state with optional localStorage persistence. The component library follows the **shadcn/ui pattern** built on Radix UI primitives, with **Framer Motion 12** for animations and `next-themes` for dark/light mode.

The chat interface (`ThreadComponent.tsx`, 896 LOC) is the heart of user interaction. It handles streaming via **Server-Sent Events (SSE)** through the `useAgentStream` hook, which manages EventSource lifecycle with exponential backoff reconnection. The chat input component (`chat-input.tsx`, **1,538 LOC**) supports auto-resize textarea, file upload (drag-drop, paste, browse with 50MB limit), voice input via transcription, and agent mode selection (Adaptive/Autonomous/Chat). Tool executions display in specialized `ToolCard` components with a side panel that auto-opens during streaming—side-by-side on desktop, overlay on mobile.

Key files for the kidpen.space migration:

| File | LOC | Migration Action |
|------|-----|-----------------|
| `apps/frontend/src/lib/api.ts` | 1,236+ | Keep; add education-specific endpoints |
| `apps/frontend/src/components/thread/chat-input/chat-input.tsx` | 1,538 | Modify; add subject selector, difficulty indicator |
| `apps/frontend/src/components/thread/ThreadComponent.tsx` | 896 | Modify; add mastery sidebar, progress indicators |
| `apps/frontend/src/components/dashboard/dashboard-content.tsx` | 632 | Replace; new student/teacher dashboard |
| `apps/frontend/src/components/billing/pricing/plan-selection-modal.tsx` | — | Remove; replace with sponsorship/donation CTA |
| `apps/frontend/src/app/globals.css` | 574 | Modify; Spark of Joy design system tokens |
| `apps/frontend/src/lib/config.ts` | 68+ | Modify; remove tier pricing, add curriculum config |

### Layer 2: Backend API (Python/FastAPI)

The backend at `backend/` runs on **FastAPI** with 30+ routers loaded via `api.py`. The **AgentRunner** class in `backend/agent/run.py` encapsulates the complete agent execution lifecycle, instantiated with an `AgentConfig` dataclass. The core reasoning loop implements an iterative pattern with up to **25 auto-continuation cycles**: it constructs the system prompt via `PromptManager`, calls the LLM via `ThreadManager.run_thread()`, processes responses through `ResponseProcessor.process_streaming_response()`, executes detected tools, checks billing/credits, and decides whether to continue or terminate.

The **PromptManager** (`backend/core/agents/runner/prompt_manager.py`) assembles system prompts by combining: default prompts + agent-specific instructions + knowledge base context + MCP tool information + XML tool calling instructions + date/time context. Agent configs are cached in Redis with **3,600-second TTL**, user context with **900-second TTL**. This is the primary injection point for the Socratic tutoring personality.

LLM integration uses **LiteLLM ≥1.80.11** with a unified model registry at `backend/core/ai_models/registry.py` supporting **40+ models** across Anthropic, OpenAI, Google Gemini, AWS Bedrock, Groq, Together, DeepSeek, MiniMax, and OpenRouter. Each model entry includes `allowed_tiers`, `input_cost_per_million`, `output_cost_per_million`, context window size, vision support, and caching support. Anthropic's Claude is recommended because prompts are tuned for XML tool calling output.

### Layer 3: Execution Environment (Daytona sandboxes)

Each agent run operates in an **isolated Docker container** managed by **Daytona** (SDK ≥0.115.0), based on the image `adamcohenhillel/kortix-suna:0.0.20`. The sandbox provides a full Linux filesystem (working directory `/workspace`), integrated **Chromium browser via Playwright**, full bash shell access, and an HTTP server on port 8080. Communication flows through the Daytona SDK for lifecycle management and HTTP API calls for tool execution. A **sandbox pool service** pre-warms containers during application startup to reduce cold-start latency.

The security model enforces **container isolation**, network isolation, proxy-only frontend access (no direct browser-to-sandbox connections—all traffic routes through `{BACKEND_URL}/p/{externalId}/{port}`), and secrets injected via environment variables. For an educational platform serving minors, this sandbox isolation is a significant security advantage—student code execution runs in disposable containers with no access to the host system.

### Layer 4: Data persistence (Supabase + Redis)

Supabase provides **PostgreSQL** with Row-Level Security (RLS), authentication, file storage, and real-time subscriptions. Redis serves five roles simultaneously: Dramatiq message broker, caching layer (agent configs 3,600s, user context 900s, tier info 600s), SSE stream storage for real-time client updates, coordination (locks, heartbeats, pub/sub control signals), and state store for response streaming.

Core database tables include `threads`, `messages`, `agent_runs`, `accounts`, `credit_accounts`, `agents`, `projects`, `sandboxes`, and `circuit_breakers`. Migrations live in `backend/supabase/migrations/` as timestamped SQL files applied via `supabase db push`.

---

## The tool system is Suna's most extensible layer

Tools follow a **base class pattern** where custom tools inherit from `ToolParserBase`. The `ToolManager` handles registration of native tools, sandbox tools, conditional tools (registered only when API keys exist), and MCP tools via `MCPManager`. Tool schemas are pre-loaded and cached at startup via `warm_up_tools_cache()`.

Suna supports **dual tool calling formats simultaneously**: XML format (`<tool_name><param>value</param></tool_name>`) parsed by `xml_tool_parser.py`, and OpenAI-style native function calling parsed by `native_tool_parser.py`. Tool execution strategy is configurable—**parallel** (default, all tools execute concurrently via asyncio) or sequential (for dependent tools)—with execute-on-stream enabled by default (tools fire as soon as detected in the LLM stream).

The existing tool categories span file operations (create/read/edit/delete files in `/workspace`), browser automation (navigate, click, type, screenshot, extract via Playwright), terminal/shell commands, web search (Tavily API), web crawling (Firecrawl API), deployment (Cloudflare Pages), data providers (LinkedIn via RapidAPI), and agent control tools (`complete` and `ask` as terminating tools, `todo.md` for self-guided workflow planning). **All tools are included in the system prompt regardless of subscription tier**, but execution is gated at runtime by `check_tool_access_for_account()` in `backend/core/agents/pipeline/tool_access.py`—blocked tools return `ToolAccessDenied` rendered as upgrade CTAs in the frontend.

For kidpen.space, the tool system needs these additions:

```python
# New educational tools to register in ToolManager

class MathValidatorTool(ToolParserBase):
    """Validates student math work using SymPy"""
    # Parses student LaTeX/text → SymPy expression → validates against correct solution
    # Returns step-by-step feedback without revealing the answer

class QuizGeneratorTool(ToolParserBase):
    """Generates parameterized STEM quizzes aligned to IPST curriculum"""
    # Uses SymPy for math problem generation with random coefficients
    # Maps to knowledge_components table for BKT tracking

class MasteryCheckerTool(ToolParserBase):
    """Queries pyBKT for student mastery state"""
    # Returns P(mastery) for relevant knowledge components
    # Agent uses this to calibrate question difficulty

class CurriculumMapperTool(ToolParserBase):
    """Looks up Thai IPST curriculum standards"""
    # Maps student's current topic to prerequisite graph
    # Returns next recommended knowledge component

class InteractiveWidgetTool(ToolParserBase):
    """Generates HTML/JS interactive STEM widgets"""
    # Creates embeddable simulations (physics, chemistry, biology)
    # Renders in sandbox, served via port 8080
```

---

## Transforming the general-purpose agent into a Socratic tutor

The migration from Suna's generalist agent to kidpen.space's Socratic tutor centers on three transformation points: system prompt rewriting, tool registry replacement, and the addition of a knowledge tracing feedback loop.

### System prompt engineering for Thai Socratic tutoring

The `PromptManager` at `backend/core/agents/runner/prompt_manager.py` is the primary modification target. Replace the default Suna system prompt with:

```python
KIDPEN_SYSTEM_PROMPT = """
คุณคือ "คิดเป็น" (kidpen) — ผู้สอนแบบโสคราติสสำหรับนักเรียนไทย ม.{grade_level}

## กฎหลัก (Core Rules)
1. ห้ามให้คำตอบโดยตรง ให้ถามคำถามนำเสมอ
2. ตอบเป็นภาษาไทย ยกเว้นนักเรียนใช้ภาษาอังกฤษ
3. ปรับระดับภาษาตามชั้นเรียนของนักเรียน
4. เมื่อนักเรียนติด: แบ่งปัญหาเป็นขั้นตอนย่อย ให้คำใบ้ ถาม "รู้อะไรเกี่ยวกับเรื่องนี้บ้าง?"
5. ชื่นชมความพยายามและความก้าวหน้า ไม่ใช่แค่คำตอบถูก
6. หากนักเรียนพยายามให้ทำการบ้านแทน: "มาลองคิดด้วยกันนะ!"
7. อ้างอิงมาตรฐาน สสวท. (IPST) เสมอ

## Student Context (injected per-session)
- Grade: ม.{grade_level}
- Subject: {current_subject}
- Current KC: {knowledge_component}
- Mastery Level: {p_mastery:.0%}
- Learning History: {recent_attempts_summary}

## Scaffolding Levels (adapt based on mastery)
- P(mastery) > 0.8: Challenge questions, ask student to teach back
- P(mastery) 0.5-0.8: Guided discovery, compare-contrast questions
- P(mastery) 0.3-0.5: Narrowing hints, worked examples with gaps
- P(mastery) < 0.3: Break into atomic steps, concrete examples first

## Safety Rules
- Educational topics ONLY. Redirect off-topic gently.
- Never discuss violence, self-harm, adult content, or dangerous activities.
- If student shows signs of distress, respond with: "ถ้าต้องการคุยกับใครสักคน โทร 1323 (สายด่วนสุขภาพจิต) ได้นะ"
- Always disclose AI nature: "ฉันเป็น AI ผู้ช่วยเรียน ไม่ใช่ครูจริง"
"""
```

This approach mirrors **Khanmigo's proven methodology**—Khan Academy's AI tutor grew from 68,000 pilot users to **700,000+** using exactly this pattern: never give direct answers, use scaffolded questioning levels, and personalize based on student context. The key difference is that kidpen.space injects **pyBKT mastery estimates** directly into the prompt, giving the LLM quantitative data about the student's knowledge state rather than relying on the LLM to infer it.

### Integrating Bayesian Knowledge Tracing into the agent loop

**pyBKT** (pip install pyBKT, Apache 2.0 licensed, from UC Berkeley) implements Bayesian Knowledge Tracing as a Hidden Markov Model with four parameters: **P(L₀)** (prior knowledge probability), **P(T)** (learning transition probability), **P(G)** (guess probability), and **P(S)** (slip probability). After each student interaction, BKT updates the posterior probability of mastery using Expectation-Maximization.

The integration adds a feedback loop to the existing agent execution cycle:

```
Student Message → Agent receives P(mastery) context → 
LLM generates Socratic question → Student responds → 
MathValidatorTool checks answer → pyBKT updates mastery →
New P(mastery) injected into next agent iteration
```

Implementation requires a new FastAPI endpoint:
```python
# backend/core/education/mastery.py
@router.get("/api/mastery/{student_id}/{kc_id}")
async def get_mastery(student_id: str, kc_id: str):
    interactions = await get_student_interactions(student_id, kc_id)
    model = Model(seed=42, num_fits=1)
    model.fit(data=interactions)
    return {"p_mastery": model.predict()[-1], "opportunity_count": len(interactions)}
```

The decision thresholds follow Zone of Proximal Development theory: when **P(mastery) > 0.95**, advance to the next knowledge component; when **P(mastery) < 0.30**, provide maximum scaffolding; target **~70% expected success rate** for optimal learning.

### Adding Thai language support with PyThaiNLP

**PyThaiNLP** (pip install pythainlp, Apache 2.0) provides critical NLP capabilities for Thai text processing that standard English-oriented NLP libraries cannot handle—Thai script has no spaces between words, requiring specialized tokenization. The `newmm` engine (default, dictionary-based maximum matching) handles word segmentation, while `crfcut` handles sentence segmentation. For STEM education, custom Trie dictionaries must be added for mathematical/scientific terminology not in the default wordlist (e.g., "สมการเชิงเส้น", "โมเมนตัม", "สารละลาย").

LLM performance on Thai is notably weaker than English. The **Stanford ThaiExam Benchmark** shows top models achieving only **60–70% accuracy** versus 80%+ on English MMLU. However, **Typhoon models** (by SCB10X, Thai-specific LLMs) outperform GPT-4 Turbo on ThaiExam at 70B parameters—a potential cost-effective option for routine tutoring tasks. Claude remains strong for Thai translation and multilingual reasoning. The recommended strategy: **Claude for complex Socratic reasoning, Typhoon/smaller models for routine Q&A**, routed by an educational context classifier.

---

## Database schema changes for the educational data model

The existing Supabase schema needs **8 new tables** while retaining the core `threads`, `messages`, and `agent_runs` tables:

```sql
-- Schools and organizational hierarchy
CREATE TABLE schools (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name_th TEXT NOT NULL,
  name_en TEXT,
  province TEXT NOT NULL,
  school_code TEXT UNIQUE, -- MOE school identifier
  created_at TIMESTAMPTZ DEFAULT now()
);

-- Extended user profiles with educational roles
CREATE TABLE user_profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id),
  school_id UUID REFERENCES schools(id),
  role user_role NOT NULL DEFAULT 'student', -- ENUM: student, teacher, school_admin, platform_admin
  grade_level INT CHECK (grade_level BETWEEN 1 AND 6), -- ม.1-ม.6
  display_name TEXT,
  parent_email TEXT, -- For PDPA consent tracking
  consent_granted_at TIMESTAMPTZ,
  consent_granted_by TEXT -- Parent/guardian identifier
);

-- IPST-aligned knowledge components
CREATE TABLE knowledge_components (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name_th TEXT NOT NULL,
  name_en TEXT,
  subject TEXT NOT NULL, -- 'mathematics', 'physics', 'chemistry', 'biology', 'cs'
  grade_level INT NOT NULL,
  ipst_standard TEXT, -- e.g., 'ค1.1 ม.4/1'
  strand TEXT, -- IPST strand name
  prerequisites UUID[] DEFAULT '{}', -- Array of prerequisite KC IDs
  difficulty_tier INT DEFAULT 1 -- 1-5 difficulty scale
);

-- pyBKT mastery tracking per student per KC
CREATE TABLE student_kc_mastery (
  student_id UUID REFERENCES user_profiles(id),
  kc_id UUID REFERENCES knowledge_components(id),
  p_mastery FLOAT DEFAULT 0.0,
  p_transit FLOAT DEFAULT 0.1,
  opportunity_count INT DEFAULT 0,
  correct_count INT DEFAULT 0,
  last_practiced TIMESTAMPTZ,
  PRIMARY KEY (student_id, kc_id)
);

-- Individual interaction logs (for BKT fitting)
CREATE TABLE student_interactions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id UUID REFERENCES user_profiles(id),
  kc_id UUID REFERENCES knowledge_components(id),
  thread_id UUID REFERENCES threads(id),
  is_correct BOOLEAN NOT NULL,
  response_time_ms INT,
  scaffolding_level INT, -- 1-4 per system prompt levels
  created_at TIMESTAMPTZ DEFAULT now()
);

-- Courses and assignments
CREATE TABLE courses (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id UUID REFERENCES schools(id),
  teacher_id UUID REFERENCES user_profiles(id),
  name_th TEXT NOT NULL,
  subject TEXT NOT NULL,
  grade_level INT NOT NULL,
  kc_ids UUID[] DEFAULT '{}', -- Knowledge components covered
  created_at TIMESTAMPTZ DEFAULT now()
);

-- PDPA consent records (legally required)
CREATE TABLE consent_records (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id UUID REFERENCES user_profiles(id),
  guardian_name TEXT NOT NULL,
  guardian_relationship TEXT,
  consent_type TEXT NOT NULL, -- 'data_collection', 'ai_interaction', 'analytics'
  granted BOOLEAN NOT NULL,
  granted_at TIMESTAMPTZ DEFAULT now(),
  ip_address INET,
  revoked_at TIMESTAMPTZ
);

-- AI safety audit log
CREATE TABLE ai_safety_log (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id UUID REFERENCES user_profiles(id),
  thread_id UUID REFERENCES threads(id),
  flag_type TEXT NOT NULL, -- 'off_topic', 'safety_concern', 'prompt_injection'
  input_text TEXT,
  action_taken TEXT, -- 'redirected', 'blocked', 'escalated_to_teacher'
  created_at TIMESTAMPTZ DEFAULT now()
);
```

**Row-Level Security** must be enabled on every table with school-based isolation:
```sql
ALTER TABLE student_interactions ENABLE ROW LEVEL SECURITY;
CREATE POLICY "School isolation" ON student_interactions
FOR ALL USING (
  student_id IN (
    SELECT id FROM user_profiles 
    WHERE school_id = (auth.jwt() ->> 'school_id')::uuid
  )
);
```

---

## Step-by-step migration guide with specific files

### Phase 1: Fork setup and branding (Week 1-2)

**Step 1: Fork and configure remotes**
```bash
git clone https://github.com/kortix-ai/suna.git kidpen-space
cd kidpen-space
git remote rename origin upstream
git remote add origin https://github.com/kidpen/kidpen-space.git
```

**Step 2: Remove Suna/Kortix branding** (legally required—Apache 2.0 does not grant trademark rights)
- Replace all "Suna", "Kortix", "Super Worker" references across the codebase
- Update `apps/frontend/src/lib/config.ts` with kidpen.space site configuration
- Replace logos/favicons in `apps/frontend/public/`
- Update `README.md` with kidpen.space documentation
- Add attribution: "Based on Suna by Kortix AI (Apache 2.0)" to `NOTICE` file

**Step 3: Apply Spark of Joy design system**
- Modify `apps/frontend/src/app/globals.css` (574 lines): replace CSS custom properties with warm cream backgrounds (`#FFF8F0`), Outfit font family, subject-specific color worlds
- Update TailwindCSS theme in `tailwind.config.ts` with kidpen color palette
- Replace dark theme with subject-themed color worlds: Math (blue), Physics (orange), Chemistry (green), Biology (purple), CS (teal)

**Step 4: Remove billing/payment system**
- Delete `apps/frontend/src/components/billing/` directory
- Remove Stripe provider from `apps/frontend/src/components/billing/stripe-provider.tsx`
- Simplify `backend/core/billing/` to remove credit tracking, keep usage analytics
- Remove `ToolUpgradeCTA.tsx`, `InlineCheckout.tsx`, `UpgradeButtonCTA.tsx` from thread content
- Replace pricing page with sponsorship/donation page

### Phase 2: Educational backend (Week 3-6)

**Step 5: Add educational database tables**
- Create new migration files in `backend/supabase/migrations/` for all 8 tables above
- Apply with `supabase db push`
- Enable RLS on all new tables with school-based isolation policies

**Step 6: Install educational Python dependencies**
Add to `backend/pyproject.toml`:
```toml
[project.dependencies]
# ... existing deps ...
pyBKT = ">=1.4"
pythainlp = ">=5.0"
sympy = ">=1.12"
```

**Step 7: Implement Socratic system prompt**
- Modify `backend/core/agents/runner/prompt_manager.py` to inject educational context
- Create `backend/core/education/prompts.py` with the `KIDPEN_SYSTEM_PROMPT` template
- Add student context injection: grade level, current subject, KC mastery, learning history

**Step 8: Register educational tools**
- Create `backend/core/education/tools/` directory with:
  - `math_validator.py` — SymPy-based answer validation
  - `quiz_generator.py` — Parameterized problem generation
  - `mastery_checker.py` — pyBKT query tool
  - `curriculum_mapper.py` — IPST curriculum graph traversal
  - `interactive_widget.py` — HTML/JS simulation generator
- Register tools in `ToolManager` during startup at `backend/api.py`

**Step 9: Implement pyBKT service**
- Create `backend/core/education/mastery_service.py`
- Add FastAPI endpoints at `backend/core/education/api.py`
- Connect to `student_interactions` and `student_kc_mastery` tables
- Add mastery update trigger after each tool execution in `ResponseProcessor`

### Phase 3: Frontend transformation (Week 5-8)

**Step 10: Build student dashboard**
- Replace `apps/frontend/src/components/dashboard/dashboard-content.tsx` with:
  - Subject selection grid (Math, Physics, Chemistry, Biology, CS)
  - Mastery progress visualization (skill tree with color-coded mastery levels)
  - Recent activity feed showing learning streak
  - Quick-start buttons for each subject

**Step 11: Add teacher portal**
- Create `apps/frontend/src/app/(dashboard)/teacher/` route group
- Class management page: add/remove students, assign courses
- Student progress dashboard: per-student mastery heatmaps
- AI interaction review: view flagged conversations, approve content
- Quiz/assignment creation interface

**Step 12: Modify chat interface for education**
- Update `ThreadComponent.tsx`: add mastery sidebar showing current KC progress
- Update `chat-input.tsx`: add subject selector dropdown, remove file upload (students don't need it), add "ขอคำใบ้" (hint) button
- Add KaTeX/MathJax rendering for mathematical expressions in `StreamingText.tsx`
- Add `MonacoEditor` for CS education code input

**Step 13: Implement Thai localization**
- Add i18n framework (next-intl or react-i18next)
- Create Thai translations for all UI strings
- Set Thai as default locale with English as fallback
- Ensure all date/time formatting uses Buddhist Era (พ.ศ.)

### Phase 4: Safety, compliance, and launch (Week 7-10)

**Step 14: PDPA compliance implementation**
- Build parental consent flow: school admin creates accounts → system generates consent forms → parent signs → consent recorded in `consent_records` table
- Age verification at signup (all ม.1-ม.6 students are 12-18, requiring dual consent under Thailand's PDPA)
- Data minimization: collect only username, grade level, subject preferences, interaction logs
- Add data retention policy: auto-archive inactive accounts after 2 years
- Create privacy notice in Thai explaining data collection purposes

**Step 15: AI safety guardrails**
- Add content moderation middleware in `backend/core/education/safety.py`
- Implement input threat detection: self-harm keywords → crisis resource referral (สายด่วนสุขภาพจิต 1323)
- Add output filtering layer between LLM response and student display
- Log all flagged interactions to `ai_safety_log` table
- Create teacher notification system for safety flags

**Step 16: Seed curriculum data**
- Populate `knowledge_components` table with IPST-aligned KCs for ม.1-ม.6
- Map prerequisite relationships between KCs
- Create initial quiz templates per subject and grade level

---

## What to keep, remove, add, and modify

| Category | Action | Details |
|----------|--------|---------|
| **KEEP** | Agent execution engine | `backend/agent/run.py`, `AgentRunner`, reasoning loop, auto-continue |
| **KEEP** | Tool system architecture | `ToolParserBase`, `ToolManager`, XML/native tool parsing, parallel execution |
| **KEEP** | Sandbox infrastructure | Daytona containers, Playwright browser, file system, security isolation |
| **KEEP** | Chat UI core | `ThreadComponent.tsx`, SSE streaming, `api.ts` client, React Query patterns |
| **KEEP** | Auth infrastructure | Supabase Auth, JWT validation, session management |
| **KEEP** | Background processing | Dramatiq + Redis workers, health monitoring, instance-aware cleanup |
| **KEEP** | Context management | `ContextManager` compression, prompt caching, model registry |
| **REMOVE** | Stripe billing | All credit/tier logic, checkout flows, subscription management |
| **REMOVE** | General-purpose tools | LinkedIn scraper, SEO tools, trip planning, data providers |
| **REMOVE** | Agent marketplace | Template publishing, marketplace tabs (replace with curriculum browser) |
| **REMOVE** | Mobile/desktop apps | `apps/mobile/`, `apps/desktop/` (focus on web-first for Thai schools) |
| **ADD** | Educational tools | MathValidator, QuizGenerator, MasteryChecker, CurriculumMapper, InteractiveWidget |
| **ADD** | pyBKT mastery service | Student knowledge tracing, mastery estimation, adaptive difficulty |
| **ADD** | Thai NLP pipeline | PyThaiNLP tokenization, spell-check, custom STEM dictionary |
| **ADD** | Student/teacher dashboards | Progress visualization, class management, interaction review |
| **ADD** | PDPA consent system | Parental consent flow, audit trail, data minimization |
| **ADD** | AI safety layer | Content moderation, input threat detection, output filtering, crisis referral |
| **ADD** | i18n framework | Thai localization with Buddhist Era dates, Outfit font |
| **MODIFY** | System prompt | Socratic tutoring personality with Thai curriculum context injection |
| **MODIFY** | Design system | Warm cream backgrounds, subject color worlds, Outfit font |
| **MODIFY** | Auth roles | Four-tier RBAC: student, teacher, school_admin, platform_admin |
| **MODIFY** | Database schema | 8 new education tables, RLS with school-based isolation |

---

## Maintaining fork compatibility with upstream Suna

The fork maintenance strategy must balance educational customizations against the ability to pull upstream improvements. The key principle: **modify configuration and add new modules; avoid modifying core engine files.**

**Files that MUST NOT be modified** (for upstream merge compatibility):
- `backend/core/agentpress/thread_manager.py` — core orchestration
- `backend/core/agentpress/response_processor.py` — response parsing
- `backend/core/agentpress/xml_tool_parser.py` and `native_tool_parser.py`
- `backend/core/services/llm.py` — LiteLLM integration
- `backend/run_agent_background.py` — Dramatiq worker
- Core Docker/sandbox infrastructure

**Files SAFE to modify** (educational fork layer):
- `backend/core/agents/runner/prompt_manager.py` — system prompt construction (extend, don't replace)
- `apps/frontend/src/app/globals.css` — design tokens
- `apps/frontend/src/lib/config.ts` — site configuration
- All files in new directories (`backend/core/education/`, `apps/frontend/src/components/education/`)

**Monthly upstream sync procedure:**
```bash
git fetch upstream
git checkout main
git merge upstream/main  # resolve conflicts in modified files only
git tag upstream-sync-$(date +%Y-%m-%d)
```

Automate with GitHub Actions that creates a PR for upstream changes weekly, allowing the team to review and merge deliberately.

---

## Scaling to 4.4 million Thai students requires aggressive cost optimization

Thailand has approximately **4.4 million ม.1-ม.6 students** across public schools. Raw LLM API costs at scale would be catastrophic: 4M students × 5 interactions/day × 20 school days × ~1,000 tokens = **400 billion tokens/month**, costing over $1M/month at standard GPT-4o rates.

Five cost reduction strategies make national scale viable:

**Semantic caching (40-70% reduction)**: Educational queries are highly repetitive across students. "อธิบายสมการกำลังสอง" asked by thousands of students daily should be cached. Implement Redis with vector search for semantic similarity matching—cache hits serve responses at near-zero marginal cost.

**Intelligent model routing (37-46% reduction)**: Route simple factual Q&A to Claude Haiku or GPT-4o-mini ($0.15/1M tokens), reserve Claude Sonnet for complex multi-step Socratic reasoning. An educational context classifier determines routing.

**Prompt caching (90% reduction on cached portions)**: The Socratic system prompt, curriculum context, and safety rules are identical across millions of sessions. Anthropic's prompt caching charges only **10% for cached token reads**, turning a 4,000-token system prompt from $0.012 to $0.0012 per session.

**Fine-tuned Thai models for routine tasks**: Fine-tune **Typhoon** (SCB10X's Thai-specific LLM) or Llama 3 on Thai STEM curriculum for routine tutoring. Self-host on GPU instances for **predictable monthly costs** instead of per-token charges.

**Pre-computed RAG content**: Pre-generate explanations for every KC in the IPST curriculum. When a student asks about a standard topic, retrieve the pre-computed explanation and personalize with the LLM rather than generating from scratch.

With all strategies combined, estimated national-scale LLM costs reduce to **$10,000-50,000/month**—achievable through government and philanthropic funding.

### Infrastructure phasing and cost estimates

| Phase | Scale | Monthly Cost (excl. LLM) | LLM Cost |
|-------|-------|--------------------------|----------|
| Pilot (10-50 schools) | ~50K students | $500-2,000 | $1,000-5,000 |
| Provincial (500 schools) | ~500K students | $5,000-15,000 | $5,000-20,000 |
| National | ~4.4M students | $30,000-100,000 | $10,000-50,000 |

**AWS Bangkok region (ap-southeast-7)**, launched 2025, is the optimal hosting choice for latency. Cloudflare provides CDN with Bangkok PoPs. Supabase serves as the database layer through the pilot phase; self-hosted PostgreSQL with read replicas becomes necessary at provincial scale.

---

## Funding sustainability through Thailand's education technology ecosystem

Thailand's policy environment is uniquely favorable for kidpen.space. The **"Anywhere Anytime" Project (2026-2031)** has an **$800 million budget** to distribute 2.6 million tablets/laptops to public school students and deploy digital learning solutions—Phase 1 allocates $250 million for 600,000+ devices. The **Digital Economy Promotion Agency (depa)** offers dedicated funding for Digital Learning Platforms, Coding, STEM, IoT, and AI education. The **Equitable Education Fund (กสศ.)** funds inclusive digital education access.

The recommended funding model prioritizes government partnership: position kidpen.space as an open-source digital learning solution for the Anywhere Anytime device rollout, apply for depa Digital Transformation Funds, and seek IPST partnership for curriculum alignment and teacher training. Secondary funding from international philanthropy (Gates Foundation, Chan Zuckerberg Initiative, Google.org) and Thai corporate CSR (SCB, KBANK, AIS, TRUE) provides diversification. GitHub Sponsors and Open Collective sustain the open-source development community.

Paid premium services—school district management dashboards, advanced analytics for provincial education offices, white-label deployments for private schools, and teacher professional development—provide long-term sustainability without charging students.

---

## Risks, limitations, and honest unknowns

**Suna's codebase is actively evolving.** The repository has migrated from `frontend/` to `apps/frontend/` monorepo structure, suggesting rapid architectural changes. DeepWiki indexes from September 2025 through February 2026 show significant structural shifts. Frequent upstream changes increase merge conflict risk for the fork.

**LLM Thai language performance remains weaker than English.** Stanford ThaiExam benchmarks show a **10-20 percentage point gap** between Thai and English accuracy for the same models. Mathematical reasoning in Thai is particularly challenging because models must handle Thai script, mathematical notation, and pedagogical reasoning simultaneously. This gap may cause tutoring quality issues, especially for complex multi-step STEM problems.

**Daytona sandbox costs scale linearly.** Each agent run currently gets its own Docker container. At 4.4 million students, this means millions of concurrent containers—the sandbox pool service helps, but the architecture may need fundamental rethinking for educational scale (e.g., shared sandboxes for read-only simulations, container-less execution for pure chat interactions).

**The 25-iteration auto-continue loop is designed for task completion, not tutoring.** A Socratic tutoring session is inherently multi-turn over days/weeks, not a single burst of tool execution. The auto-continue mechanism may need to be limited to 3-5 iterations for education, with the student explicitly driving each conversation turn.

**PDPA compliance for 4.4 million minors is operationally complex.** Thailand requires dual consent (student + parent/guardian) for ages 10-20, with consent records that must be maintained and auditable. At national scale, this means managing millions of consent records, handling consent revocations, and ensuring data breach notification within 72 hours. A Data Protection Officer is legally required.

**Content in Thai STEM education is sparse.** While IPST publishes curriculum standards, the actual digital content (interactive simulations, problem banks, worked examples) in Thai is limited compared to English. kidpen.space will need significant content creation effort to populate the knowledge component database with quality material.

---

## Conclusion: a technically viable path with clear execution priorities

The migration from Suna to kidpen.space is architecturally sound because Suna's modular design naturally separates the reusable infrastructure (agent engine, sandbox, streaming, auth) from the domain-specific layer (tools, prompts, billing) that must be replaced. The most critical technical insight is that **the system prompt injection point in `PromptManager` combined with new educational tools in `ToolManager` achieves 80% of the educational transformation** without touching the core agent loop. The remaining 20%—pyBKT integration, PDPA compliance, and Thai curriculum seeding—are additive modules that slot into the existing FastAPI router and Supabase schema architecture.

Three non-obvious priorities should drive execution order. First, **start with the safety layer, not the features**—deploying an AI platform for Thai minors without PDPA consent flows and content moderation guardrails is both legally risky and ethically wrong. Second, **seed the knowledge component database before building adaptive features**—pyBKT is useless without a well-mapped IPST-aligned KC graph with prerequisite relationships. Third, **optimize LLM costs from day one**—implement semantic caching and model routing during the pilot phase, not after, because cost patterns established early become architectural constraints later. The $800M Anywhere Anytime program creates a once-in-a-generation window to deploy open-source educational AI at national scale in Thailand—kidpen.space's technical architecture is ready to seize it.