## kidpen.space — Complete Multi-Agent Orchestration System Design

# kidpen.space — A Production Blueprint for an AI-Powered Thai STEM Learning Platform

**Prepared for:** Khiw Nitithadachot, Associate Solution Architect
**Stack basis:** Fork of Kortix Suna (Apache-2.0; FastAPI + Next.js + Supabase + Redis + Daytona sandboxes)
**Orchestration paradigm:** Supervisor → Sub-Agent (hybrid Subject + Functional taxonomy) with MCP servers as shared microservices and MCP-UI for inline interactive widget rendering
**Audience:** Thai students in Matthayom 1 through Matthayom 6 (ม.1–ม.6), Thai teachers, and IPST-aligned content authors

This document is structured as an actionable engineering blueprint. Every section ends with concrete file paths, code patterns, schemas, or deployment artifacts that can be lifted directly into the Suna fork. The dominant design principle: **the supervisor is the only agent that ever talks to the student; sub-agents are silent specialists that the supervisor consults and whose outputs (including MCP-UI widgets) it forwards under a unified "kidpen" persona**. This single decision shapes the entire system — streaming protocol, persona consistency, token budget, persona safety, and IPST-compliance auditing all derive from it.

---

## 1. Architectural North Star

```
                     ┌────────────────────────────────────────┐
                     │  Next.js Chat UI (forked Suna /thread) │
                     │  - SSE stream                          │
                     │  - <UIResourceRenderer/> for ui://     │
                     │  - "Spark of Joy" design tokens        │
                     └───────────────▲────────────────────────┘
                                     │ SSE frames (text, ui_resource, agent_status)
                                     │
                ┌────────────────────┴────────────────────┐
                │   FastAPI Backend (forked Suna /backend)│
                │   Dramatiq workers + Redis streams      │
                │                                         │
                │   ┌────────── Supervisor Agent ───────┐ │
                │   │ kidpen persona, IPST router,      │ │
                │   │ Socratic enforcement, persona     │ │
                │   │ unifier, safety gate              │ │
                │   └──┬─────────────┬─────────────┬────┘ │
                │      │ tool-call   │ tool-call   │      │
                │      │ (handoff)   │             │      │
                │      ▼             ▼             ▼      │
                │  ┌───────┐   ┌───────────┐  ┌────────┐  │
                │  │ Math  │   │ Physics   │  │Content │… │
                │  │ Agent │   │ Agent     │  │Creator │  │
                │  └───┬───┘   └─────┬─────┘  └────┬───┘  │
                └──────┼─────────────┼─────────────┼──────┘
                       │             │             │
              ┌────────┴─────────────┴─────────────┴────────┐
              │           MCP Server Fleet (shared)         │
              │  math-validator | ipst-curriculum |         │
              │  pybkt-mastery  | thai-nlp        |         │
              │  lesson-gen     | simulation      |         │
              │  code-runner    | rag-curriculum  |         │
              │  safety-mod     | analytics       |         │
              └─────────────────────────────────────────────┘
                       │  (each MCP server can emit
                       │   _meta.ui.resourceUri pointing
                       │   at ui:// resources — these
                       │   become inline widgets)
                       ▼
              MCP-UI rawHtml / remoteDom / externalUrl
              rendered in iframe inside the chat thread
```

**Why this shape and not LangGraph natively?** Suna's `AgentRunner` (`backend/core/run.py`) and its `ThreadManager` (`backend/core/agentpress/thread_manager.py`) already implement the iterative reasoning loop, Redis-backed SSE streaming, billing/limit checks, response processor, native + XML tool-calling, MCP `MCPManager`, and Daytona sandbox lifecycle. Reinventing those on LangGraph would mean rewriting half of Suna. Instead we **add a supervisor layer on top of Suna's existing agent loop** by treating sub-agents as **tools that happen to be other AgentRunner invocations**. This pattern is exactly what LangChain themselves now recommend in late-2025 guidance ("use the supervisor pattern directly via tools rather than the langgraph-supervisor library — the tool-calling approach gives you more control over context engineering"). It composes naturally with Suna's existing MCP integration system.

## 2. Multi-Agent Orchestration Architecture

## 2. Multi-Agent Orchestration Architecture

### 2.1 Framework comparison and the decision

| Framework | Fit for kidpen.space | Verdict |
|---|---|---|
| **LangGraph Supervisor** | Graph-based, durable execution, mature state persistence, but would require ripping out Suna's run loop. LangChain themselves now recommend tool-based supervision over the prebuilt library. | **Inspiration, not adoption** — borrow the supervisor *pattern* and the handoff-as-tool primitive. |
| **OpenAI Swarm / Agents SDK** | Handoff model is clean; Swarm is explicitly experimental and OpenAI-locked. Agents SDK has no checkpointing and ties you to OpenAI models, breaking Suna's LiteLLM model-agnosticism. | **No.** |
| **AutoGen** | Conversational group chat; Microsoft is shifting focus to the broader Agent Framework, and the group-chat manager becomes a bottleneck. Wrong model for "supervisor that never delegates conversation to the student-facing voice." | **No.** |
| **CrewAI** | Role-based, easy onboarding, but its abstraction layer fights with Suna's `Tool` class hierarchy and conflates roles with execution. | **No.** |
| **Custom on top of Suna AgentRunner** | Reuses `AgentRunner`, `ThreadManager`, `ResponseProcessor`, `MCPManager`, `make_llm_api_call`, Redis pub/sub stop-control, Daytona sandbox, and billing. The supervisor is just a Suna agent whose tools are `route_to_*` handoff functions. | **YES.** |

### 2.2 The Supervisor pattern — implementation contract

The supervisor is a Suna `AgentRunner` instance loaded with a special system prompt and **only seven tools**:

1. `route_to_math(student_message, context, urgency)` → invokes Math sub-agent
2. `route_to_physics(...)` → Physics sub-agent
3. `route_to_chemistry(...)` → Chemistry sub-agent
4. `route_to_biology(...)` → Biology sub-agent
5. `route_to_cs(...)` → Computer Science sub-agent
6. `route_to_functional(role, student_message, context)` → cross-cutting agents (Assessment, Curriculum Mapper, Teacher Assistant, etc.)
7. `respond_directly(text, ui_resources?)` → supervisor speaks to the student (always under the kidpen persona)

Critically, sub-agent routing tools **return structured payloads, not free text**, so the supervisor controls the final message. Each handoff tool returns:

```python
{
  "agent_id": "math-algebra-v2",
  "confidence": 0.93,              # used for fallback decisions
  "rationale": "Algebraic linear equation in one variable",
  "draft_response": "...",         # what the sub-agent suggests saying
  "ui_resources": [                # MCP-UI ui:// resources to forward
    {"uri": "ui://kidpen/grapher/abc", "mimeType": "text/html;profile=mcp-app", ...}
  ],
  "mastery_signal": {              # for the analytics pipeline
    "skill_id": "M3.A.1.2", "evidence": "correct_step", "weight": 0.6
  },
  "next_action_hint": "ask_followup" | "show_practice" | "complete" | "escalate_to_human"
}
```

### 2.3 Routing decisions — when does the supervisor delegate vs. handle directly?

Based on Khan Academy's published Khanmigo architecture (a supervisor with a dedicated "Math Agent" specifically introduced because the generalist tutor hallucinated calculations) and Brilliant.org's content pipeline (human-AI division: AI handles implementation, humans handle creative direction), kidpen adopts a **delegate-by-default rule with three direct-handle exceptions**:

**Direct handling** (no sub-agent invocation, ~3,000 token budget on supervisor):
- Greetings, small talk, navigation help ("How do I find my homework?")
- Affective / motivational replies ("ขอบคุณครับ", "I'm tired")
- Persona-consistency reminders ("Who are you?")
- Clarification questions to disambiguate a student message *before* routing

**Delegated** (route to sub-agent, fresh context per sub-agent):
- Any subject-specific content question
- Any answer-correctness validation
- Any new content / lesson / assessment / widget request
- Any progress-tracking, curriculum mapping, or analytics query

**Hybrid (parallel fan-out)**:
- Questions that need both a subject expert *and* a functional agent — e.g., "Show me a graph of y = sin(x) and quiz me on amplitude." → fan out to **Math Agent** (for the curriculum context + grapher widget) **and** **Assessment Agent** (for the quiz items) **in parallel**, then the supervisor merges the two `draft_response` payloads and forwards both `ui_resources` arrays as one streamed turn.

### 2.4 State management across handoffs

Three layers of shared state, all using Suna's existing primitives:

1. **Conversation thread** (Supabase `messages` table, already in Suna) — the entire user-supervisor dialogue. Sub-agents see only a *summary* injected by the supervisor (token efficiency, see §2.7).
2. **Student profile state** (new table — see §6.5) — long-term: BKT mastery vectors, IPST standard coverage, language preference (Thai/English), grade level, learning style hints. Accessed by every sub-agent via the `pybkt-mastery` and `analytics-tracker` MCP servers.
3. **Turn-scoped scratchpad** (Redis hash keyed by `agent_run:{run_id}:scratchpad`) — sub-agents can write intermediate facts here for parallel-fan-out merging; expires with the agent run.

### 2.5 Parallel sub-agent execution

Use `asyncio.gather()` inside the supervisor's `route_to_*` tool implementations. Suna's `AgentRunner` is already async and Dramatiq workers can host concurrent runs. Pattern:

```python
# backend/kidpen/supervisor/handoff.py
async def fan_out(agent_ids: list[str], message: str, thread_id: str) -> list[SubAgentResult]:
    coros = [run_subagent(aid, message, thread_id) for aid in agent_ids]
    results = await asyncio.gather(*coros, return_exceptions=True)
    return [r for r in results if not isinstance(r, Exception)]
```

The supervisor's LLM is shown both results in its next reasoning step and writes a single unified reply.

### 2.6 Hierarchical structure — sub-sub-agents?

**Recommended: two levels only** (Supervisor → Subject/Functional). Going to three levels (Math → Algebra Expert + Geometry Expert) introduces a second routing latency and doubles token spend, and the evidence from Khan Academy's "only 15% of students regularly engage with Khanmigo" disclosure suggests latency is already the dominant UX risk. Instead, **encode sub-domain expertise as Agent Skills loaded conditionally inside one Math Agent** (see §5). The Math Agent at startup pre-loads skill *names + descriptions* into its system prompt (progressive disclosure, à la Anthropic's Agent Skills design), and only loads full skill bodies on demand. This is functionally equivalent to sub-sub-agents but adds zero routing overhead.

### 2.7 Token-efficiency & context-bloat avoidance

The Suna community has publicly noted that "Suna's system prompt alone can top 10k tokens." With sub-agents this gets worse fast. Mitigations:

- **The supervisor never sees sub-agent reasoning traces** — only the structured `SubAgentResult` (~300 tokens).
- **Sub-agents never see the full conversation** — they see (a) the student's current message verbatim, (b) a supervisor-written `briefing` field (max 400 tokens), (c) the student's relevant mastery slice from BKT (only skills in the IPST topic at hand), and (d) their domain-specific system prompt.
- **MCP tool descriptions are loaded lazily** — Suna's `MCPManager` is patched to only register MCP servers that match the agent's `subject` field. The Math Agent gets `math-validator`, `ipst-curriculum`, `simulation-engine` (math subset), `code-runner`. It does *not* get `simulation-engine` (chem/bio subset) or `safety-moderator` (that's the supervisor's job).
- **Per-turn summarization fallback** — if scratchpad + briefing + system prompt exceeds 6k tokens, ContextManager (Suna's existing `context_manager.py`) summarizes prior turns before the sub-agent call.

### 2.8 Error handling and confidence-based fallback

```python
# routing logic in supervisor tool
result = await route_to_math(...)
if result.confidence < 0.5:
    # try the next-best route, or escalate
    fallback = await route_to_functional("curriculum_mapper", ...)
    if fallback.confidence < 0.5:
        return "ครูขออภัยนะ ตอนนี้ครูยังไม่แน่ใจคำตอบที่ดีที่สุด ลองช่วยเล่าให้ครูฟังเพิ่มหน่อยได้ไหมว่า..."
        # Socratic deflection — never invent an answer
```

Three fallback tiers:
1. **Sub-agent retries with a stricter prompt** (max 1 retry, different temperature)
2. **Different sub-agent** (e.g., if Math low-confidence on a word problem, route to Thai Language Tutor first to disambiguate the prompt, then back to Math)
3. **Socratic deflection** — supervisor admits uncertainty and asks the student to clarify. Never hallucinate.

This is the same lesson Khan Academy published: when Khanmigo couldn't reliably do arithmetic, they didn't try to make GPT-4 better at it — they added a specialist agent and constrained its inputs. We pre-empt this by routing all numeric validation through the `math-validator` MCP server backed by SymPy.

## 3. Agent Taxonomy for kidpen.space

## 3. Agent Taxonomy (Hybrid: Subject + Functional)

Every agent below is a Suna `AgentRunner` configuration row in the `agents` table (Suna already has agent versioning and templates — we reuse the schema). All sub-agents share four conventions:

- **System prompt structure**: `[Role]` → `[IPST Scope]` → `[Socratic Constraint]` → `[Tools Available]` → `[Output Schema]` → `[Safety Floor]`.
- **Persona**: Always third-person reflective ("ครูคิดว่า…", "the tutor suggests…"). They never sign as themselves to the student — the supervisor is the only voice. Their `draft_response` is a *suggestion* the supervisor may rewrite.
- **Confidence reporting**: Every output includes a `confidence` ∈ [0,1] (self-estimated against a 5-point rubric: factual grounding, IPST alignment, age-appropriateness, Socratic compliance, response completeness).
- **No PII**: Sub-agents receive a pseudonymous `student_hash`, never name/email. The supervisor de-references with the `analytics-tracker` MCP when it needs persona-specific framing.

### 3.1 Subject Domain Experts

#### Math Agent (`agent_id: kidpen.math`)
- **Scope**: IPST ม.1–ม.6 math standards: Numbers & Operations, Measurement, Geometry, Algebra, Data Analysis & Probability, Mathematical Skills & Processes (per the Basic Education Core Curriculum B.E. 2551 / 2008). Includes ม.4–ม.6 calculus and probability extensions.
- **Native tools**: `validate_step`, `compute_symbolic`, `compute_numeric`, `request_widget(grapher|proof|drag_drop)`.
- **MCP tools**: `math-validator`, `ipst-curriculum`, `simulation-engine` (math sims), `code-runner` (for Python-based math demos).
- **MCP-UI widgets it can emit**: `ui://kidpen/grapher/{session}` (JSXGraph), `ui://kidpen/proof-builder/{session}`, `ui://kidpen/drag-eq/{session}`, `ui://kidpen/number-line/{session}`.
- **Routing trigger**: any message classified by the supervisor's intent classifier as `subject:math` OR containing LaTeX OR containing Thai math terms validated by `thai-nlp`.
- **Handoff partners**: → Thai Language Tutor (word problems with Thai-specific ambiguity), → Assessment (post-explanation practice), → Socratic Coach (when the student asks "just tell me the answer" — the Coach takes over to redirect).
- **System prompt strategy**: "You are a silent Math specialist consulting for the kidpen tutor. The student is grade {grade}, currently working on IPST standard {standard_id}, and has mastery {bkt_vector}. NEVER give a final numeric answer in your `draft_response`; instead provide either (a) the next Socratic question, or (b) a hint that targets the smallest possible misconception. If the student has attempted ≥3 times, you may include a worked example. Always call `math-validator.verify_step` before claiming a step is correct."

#### Physics Agent (`agent_id: kidpen.physics`)
- **Scope**: Mechanics (ม.4), waves & optics (ม.5), electricity & magnetism (ม.5–ม.6), thermodynamics (ม.5), modern physics (ม.6).
- **MCP tools**: `math-validator`, `ipst-curriculum`, `simulation-engine` (Matter.js, projectile, circuits), `code-runner`.
- **MCP-UI widgets**: `ui://kidpen/sim/projectile`, `ui://kidpen/sim/circuit`, `ui://kidpen/sim/wave`, `ui://kidpen/sim/pendulum`, `ui://kidpen/vector-canvas`.
- **Special behaviour**: When a problem involves both kinematics and algebra, this agent does *not* solve the algebra itself — it builds the equation and hands the symbolic manipulation request back to the supervisor, which fans out to Math.

#### Chemistry Agent (`agent_id: kidpen.chemistry`)
- **Scope**: General chemistry (ม.4), organic & inorganic (ม.5), physical chemistry (ม.6), lab safety always.
- **MCP tools**: `ipst-curriculum`, `simulation-engine` (RDKit molecule renderer, stoichiometry), `safety-moderator` (mandatory pre-check on any procedure-like response).
- **MCP-UI widgets**: `ui://kidpen/periodic-table`, `ui://kidpen/molecule-viewer/{smiles}`, `ui://kidpen/balancer`, `ui://kidpen/ph-curve`.
- **Hard rule**: If the student message contains intent to *perform* a procedure at home, the agent's `draft_response` must include a safety preamble and the supervisor MUST forward verbatim. The Safety/Compliance Agent vetoes any response that lacks this preamble.

#### Biology Agent (`agent_id: kidpen.biology`)
- **Scope**: Cell biology, genetics, evolution, ecology, human body, plant systems.
- **MCP tools**: `ipst-curriculum`, `rag-curriculum` (heavily — biology is reading-heavy), `simulation-engine` (Punnett squares, population dynamics).
- **MCP-UI widgets**: `ui://kidpen/punnett`, `ui://kidpen/cell-explorer`, `ui://kidpen/ecosystem-sim`, `ui://kidpen/dichotomous-key`.

#### Computer Science Agent (`agent_id: kidpen.cs`)
- **Scope**: Python (the IPST-recommended language since the 2017 curriculum revision), algorithms, data structures, computational thinking, basic web.
- **MCP tools**: `code-runner` (Pyodide-based sandbox — see §4 for the security caveats), `ipst-curriculum`.
- **MCP-UI widgets**: `ui://kidpen/code-editor` (Monaco + Pyodide, with stdout streaming back as a UI Action `notify`).
- **Behaviour**: Refuses to "just write the code" unless the student has already attempted; instead returns failing test cases and asks the student to make them pass — driving toward TDD-style learning by default.

### 3.2 Functional Role Agents

#### Content Creator Agent (`agent_id: kidpen.fn.content_creator`)
- **Purpose**: Generates new lessons, problem sets, and worked examples aligned to specific IPST standard IDs.
- **Triggered by**: Teacher Assistant Agent (never the student directly), or by the platform's nightly content-coverage cron job that fills curriculum gaps detected by the Curriculum Mapper.
- **MCP tools**: `lesson-generator`, `ipst-curriculum`, `rag-curriculum`, `thai-nlp` (for Thai terminology validation), `math-validator` (to verify any math example it generates).
- **Output**: A Lesson JSON conforming to a kidpen-internal Lesson Schema (title, IPST tags, prerequisites, learning objectives, sections[], practice_problems[], assessments[]) plus a set of MCP-UI widget URIs.
- **Pattern**: Borrows directly from Brilliant.org's published pipeline — "AI handles the technical implementation; humans handle creative direction." Output goes into a `pending_review` queue, never auto-published.

#### Assessment Agent (`agent_id: kidpen.fn.assessment`)
- **Purpose**: Generate quizzes, grade open-ended responses, update BKT mastery on every observation.
- **MCP tools**: `pybkt-mastery`, `math-validator` (for short-answer math grading), `thai-nlp` (for Thai free-response grading), `rag-curriculum`.
- **MCP-UI widgets**: `ui://kidpen/quiz` (multi-question type: MCQ, multi-select, numeric, short-answer, drag-order, hotspot, drawing), `ui://kidpen/mastery-radar`.
- **Critical contract**: Every Assessment turn ends with a call to `pybkt-mastery.update_observations(student_hash, [{skill_id, correct, timestamp}, ...])`. The returned mastery vector is added to the supervisor's state.

#### Curriculum Mapper Agent (`agent_id: kidpen.fn.curriculum_mapper`)
- **Purpose**: Given a student's mastery vector, recommend next IPST standards; given a course goal, generate a learning path graph; detect prerequisite gaps.
- **MCP tools**: `ipst-curriculum` (prerequisite graph), `pybkt-mastery`, `analytics-tracker`.
- **MCP-UI widgets**: `ui://kidpen/concept-map`, `ui://kidpen/learning-path`.
- **Read-mostly agent** — does not modify the curriculum graph, only queries it.

#### Teacher Assistant Agent (`agent_id: kidpen.fn.teacher`)
- **Purpose**: Helps teachers (logged-in as `role:teacher`) create classes, build assignments from IPST tags, view classroom analytics, generate parent reports.
- **MCP tools**: `analytics-tracker`, `ipst-curriculum`, `lesson-generator`, `pybkt-mastery`.
- **MCP-UI widgets**: `ui://kidpen/class-dashboard`, `ui://kidpen/assignment-builder`, `ui://kidpen/student-report`.
- **Access control**: Supervisor refuses to route to this agent unless the JWT (Supabase auth) claims `role:teacher`. This is enforced in `route_to_functional` *before* the sub-agent is invoked.

#### Socratic Coach Agent (`agent_id: kidpen.fn.socratic`)
- **Purpose**: The persona-enforcement specialist. Never gives answers. Always returns a guiding question targeted at the student's apparent misconception.
- **Triggered when**: (a) student explicitly demands an answer ("just give me the answer please"), (b) student exhibits frustration signals (multiple "!", repeated questions, "I don't get it"), (c) a Subject Agent's `draft_response` is detected to contain a direct answer (auto-detected by a simple regex + LLM judge) — supervisor reroutes through the Coach to rephrase Socratically.
- **MCP tools**: none — pure prompt engineering.
- **System prompt**: very short (≤500 tokens), modeled on the IRT/Bloom prompting research, with a banned-phrase list ("the answer is", "คำตอบคือ", "= [number]").

#### Thai Language Tutor Agent (`agent_id: kidpen.fn.thai_tutor`)
- **Purpose**: Handle Thai-language nuance, validate Thai math/science terminology against IPST canonical terms, segment long Thai messages for the Subject Agents (Thai has no inter-word spaces — PyThaiNLP `newmm` tokenizer is the standard).
- **MCP tools**: `thai-nlp` (PyThaiNLP wrapper: `word_tokenize`, `sent_tokenize`, `pos_tag`, `correct`, `bahttext`, and a custom `ipst_term_lookup`).
- **Used as a pre-processor**: For non-trivial Thai input, the supervisor *first* invokes Thai Tutor for tokenization + intent extraction, then routes the cleaned + tagged message to a Subject Agent.

#### Safety / Compliance Agent (`agent_id: kidpen.fn.safety`)
- **Purpose**: Monitors every supervisor draft before it streams to the student. PDPA compliance, content safety, age-appropriateness, and the kidpen "harmlessness floor."
- **MCP tools**: `safety-moderator`.
- **Operates as a wrapper, not a router target**: The supervisor's `respond_directly` tool always passes through `safety_review(text, ui_resources)` before emitting SSE. If `safety_review` blocks, the supervisor must re-generate.
- **PDPA-specific checks**: (a) Refuses to surface other students' data even if asked. (b) Refuses to ask for personal info beyond what's already in the student's verified profile. (c) For students under 10 — Thai PDPA explicitly requires parental consent for collection — refuses any free-form input and falls back to consent-flow. (d) Flags any data-export request to the audit log.

## 4. MCP-UI Integration (Inline Rendering)

## 4. MCP-UI Integration — Inline Rendering in the Next.js Chat

### 4.1 The protocol, summarized

MCP-UI is the open-source SDK pioneered by Ido Salomon and Liad Yosef whose patterns were standardized in November 2025 as **MCP Apps Extension (SEP-1865)** — a joint Anthropic / OpenAI / MCP-UI proposal. A UI resource is an MCP resource with the `ui://` URI scheme, a MIME type of `text/html;profile=mcp-app` (or the legacy `text/html`), and a content block of one of three types:

| Type | Wire payload | Use it for |
|---|---|---|
| `rawHtml` | A self-contained `htmlString` rendered into an iframe via `srcdoc` | **kidpen default** — most widgets (grapher, periodic table, quiz, mastery radar). Fast, no network round-trip, totally cacheable, secure under the iframe sandbox. |
| `externalUrl` | `iframeUrl` — the host fetches and renders | **For heavy, long-lived widgets** that benefit from their own deploy (the Pyodide-based code editor, large simulations). Hosted on Cloudflare Workers for low TTFB. |
| `remoteDom` | A `script` (JavaScript) that builds host-native React components via Shopify's `remote-dom` library inside a Web Worker | **For widgets that must adopt the kidpen design tokens at render time** (Lesson cards, concept maps). They look truly "native" to the Spark of Joy theme because they emit `<kidpen-card>`, `<kidpen-button>` etc. that the host maps to actual React components. |

### 4.2 The three modes mapped to kidpen widgets

| Widget | Mode | Rationale |
|---|---|---|
| Interactive math grapher (JSXGraph) | `rawHtml` | JSXGraph is ~200KB, runs entirely in-iframe, no host integration needed. The grapher exposes "the student moved point P to (3,4)" back via postMessage `{type:'tool', toolName:'record_interaction', params:{...}}`. |
| Drag-drop algebra equation solver | `rawHtml` | Self-contained DOM manipulation. Emits step events via UI Action `tool` calls. |
| Periodic table explorer | `rawHtml` | Static data + click interactions; cached aggressively. |
| Physics simulation canvas (Matter.js) | `externalUrl` | Matter.js + assets ≈ 1.5MB; hosted at `https://sims.kidpen.space/projectile?seed=…` for byte-level cacheability. |
| Code editor (Monaco + Pyodide) | `externalUrl` | Pyodide is ~10MB; hosting it externally lets the browser cache it across sessions. |
| Step-by-step proof builder | `rawHtml` | Server-rendered HTML per problem instance; lightweight. |
| Quiz with multiple question types | `remoteDom` | Quiz styling must match the kidpen UI (radio button colors, font tokens, dark-mode awareness). Remote DOM lets the iframe describe the quiz semantically while the host renders it with the actual `<KidpenQuiz>` React component. |
| Mastery progress visualization | `remoteDom` | Same reason — must integrate with the dashboard's color scheme and accessibility settings. |
| Concept map navigator | `remoteDom` | Interactive graph; uses host's animation library. |
| Lesson card with embedded interactives | `remoteDom` | The lesson card is the "shell"; it composes other UI resources inside via the `embeddedResourceProps` MCP-UI 5.11+ feature. |

### 4.3 The `ui://` URI scheme — kidpen conventions

```
ui://kidpen/<widget_kind>/<resource_id>
e.g.
ui://kidpen/grapher/m4-sin-amplitude-7f9a
ui://kidpen/quiz/std-M5.2.A.3-set-c41e
ui://kidpen/mastery-radar/student-{hash}-{timestamp}
ui://kidpen/sim/projectile/{problem_id}
ui://kidpen/lesson/{lesson_id}/section-{n}
```

Resource IDs are deterministic where possible (so a grapher for "y = sin(x)" returns the same URI cross-session and the iframe is cached). Student-personalized resources include the student hash so cache isolation is automatic.

### 4.4 UI Action events — how widgets talk back to the agent

`UIResourceRenderer`'s `onUIAction` callback receives one of five message types (per the MCP-UI spec):

| Action | Payload | kidpen usage |
|---|---|---|
| `tool` | `{toolName, params}` | The widget asks the agent to call a tool. Example: the grapher emits `{toolName: 'check_my_graph', params: {points: […]}}` and the supervisor routes the call to the Math Agent. |
| `intent` | `{intent, params}` | High-level intent for the supervisor to interpret. Example: `{intent: 'i_need_a_hint', params: {step: 2}}`. |
| `prompt` | `{prompt}` | Inject text as if the student typed it. Example: the quiz emits `{prompt: 'I want to try again with easier numbers'}` after a wrong answer. |
| `notify` | `{message}` | One-way signal logged but not shown. Used for analytics: "student spent 47s on this step." |
| `link` | `{url}` | External link click — kidpen rewrites this through the safety moderator before opening. |

### 4.5 Streaming integration with Suna's SSE

Suna's `ResponseProcessor` already streams over Redis Pub/Sub → FastAPI SSE → Next.js `EventSource`. We add **one new frame type**:

```jsonc
// Existing Suna frames: message_delta, tool_call_start, tool_call_result, status, error
// New kidpen frame:
{
  "type": "ui_resource",
  "agent_id": "kidpen.supervisor",          // always supervisor — never sub-agent
  "resource": {
    "uri": "ui://kidpen/grapher/abc",
    "mimeType": "text/html;profile=mcp-app",
    "text": "<!doctype html>...",            // rawHtml inline, OR
    "blob": null,                            // base64 if encoding=blob
    "_meta": {
      "ui": {
        "preferredFrameSize": ["100%", "420px"],
        "kidpenTheme": "light|dark"
      }
    }
  },
  "displayMode": "inline" | "modal" | "side_panel"
}
```

On the client, the chat message component switches on `type` and renders `<UIResourceRenderer resource={frame.resource} onUIAction={handleAction} supportedContentTypes={['rawHtml','externalUrl','remoteDom']} />` inline within the assistant message bubble.

### 4.6 Frontend patch — `ThreadComponent.tsx`

```tsx
// frontend/src/components/thread/thread-component.tsx (patched)
import { UIResourceRenderer, type UIActionResult } from '@mcp-ui/client';
import { useKidpenTheme } from '@/components/kidpen/theme';

function AssistantMessage({ message }: { message: Message }) {
  const theme = useKidpenTheme();
  const sendUIAction = useUIActionDispatcher(message.threadId);

  return (
    <div className="kidpen-bubble">
      <MarkdownRenderer text={message.text} />

      {message.uiResources?.map((res) => (
        <UIResourceRenderer
          key={res.uri}
          resource={res}
          supportedContentTypes={['rawHtml', 'externalUrl', 'remoteDom']}
          onUIAction={async (action: UIActionResult) => {
            // Route ALL widget actions back through the supervisor.
            // Never let a widget directly call a sub-agent tool.
            await sendUIAction({
              messageId: message.id,
              widgetUri: res.uri,
              action,
            });
          }}
          htmlProps={{
            // CSP-hardened iframe sandbox
            sandboxPermissions: 'allow-scripts',
            style: { width: '100%', minHeight: 320, border: 'none' },
          }}
          // Pass design tokens for remoteDom widgets
          remoteDomProps={{
            library: kidpenComponentLibrary, // Map<tag-name, React.Component>
            theme,
          }}
        />
      ))}
    </div>
  );
}
```

### 4.7 Security — iframe sandboxing for student-facing UI

MCP-UI's default sandbox is `allow-scripts` only. For kidpen we harden further:

1. **`allow-scripts` only** — no `allow-same-origin`, no `allow-popups`, no `allow-forms` (forms are handled via UI Action tool calls).
2. **CSP per iframe**: For `rawHtml` widgets, the supervisor injects a `<meta http-equiv="Content-Security-Policy">` header into the htmlString that allows only `'self'` scripts, `'unsafe-inline'` styles, and pre-approved CDNs (`cdn.jsdelivr.net/npm/jsxgraph`, `cdn.jsdelivr.net/pyodide`). No `connect-src` except `null` (forces communication via postMessage only).
3. **Origin pinning on postMessage**: The host's `onUIAction` handler validates `event.origin === 'null'` (sandboxed iframes have null origin) before processing.
4. **Per-student widget URI isolation**: Any URI containing the student's hash is keyed in IndexedDB by `student_id + uri`, never shared across students even if hashes collide.
5. **`externalUrl` allow-list**: Only `*.kidpen.space` and a hard-coded list of math/science CDNs.
6. **`remoteDom` script linting**: Before sending to client, the script is parsed and any access to `globalThis`, `parent`, `top`, or non-allowlisted `import()` is rejected.

### 4.8 Spark of Joy design system

Three integration paths, one per UI mode:

- **`rawHtml`** widgets receive a shared CSS file (`https://kidpen.space/static/spark.css`) that defines CSS custom properties (`--sj-color-primary`, `--sj-radius-card`, `--sj-font-thai`) and base utility classes. Supervisor injects a `<link rel="stylesheet">` automatically. Dark/light is picked up via `prefers-color-scheme` plus an explicit override sent in `_meta.ui.kidpenTheme`.
- **`externalUrl`** widgets must be hosted on `*.kidpen.space` and use the same CSS bundle.
- **`remoteDom`** widgets render with native React components from `kidpenComponentLibrary`, so they inherit the design system automatically — this is why we use remoteDom for the dashboard-style widgets.

## 5. MCP Servers (Shared Microservices)

## 5. MCP Server Fleet — Shared Microservices for the Thai EdTech Ecosystem

All servers are built with **FastMCP** (the Python framework that became the de facto standard after being incorporated into the official MCP Python SDK; it powers ~70% of MCP servers across all languages as of late 2025). FastMCP 3.0 (released January 2026) adds OpenTelemetry instrumentation and granular authorization — both required for kidpen's PDPA audit story. Each MCP server returns standard MCP responses *and* — where appropriate — UI resources via `mcp-ui-server` (the Python MCP-UI SDK).

### 5.1 `math-validator` MCP

- **Language**: Python (FastMCP)
- **Backbone**: SymPy
- **Deployment**: Self-hosted Docker container behind an internal load balancer (math validation is hot-path; should not depend on Cloudflare Workers cold-start). Stateless.
- **Auth**: Bearer JWT issued by Supabase, scoped `mcp:math-validator:invoke`.

```python
# servers/math-validator/server.py
from fastmcp import FastMCP
import sympy as sp
from mcp_ui_server import create_ui_resource

mcp = FastMCP("math-validator")

@mcp.tool
def verify_step(prev_expr: str, next_expr: str, justification: str | None = None) -> dict:
    """Verify that next_expr is mathematically equivalent to prev_expr (after applying justification)."""
    a, b = sp.sympify(prev_expr), sp.sympify(next_expr)
    return {"equivalent": sp.simplify(a - b) == 0, "canonical": str(sp.simplify(b))}

@mcp.tool
def solve(equation: str, variable: str = "x") -> dict:
    eq = sp.sympify(equation)
    sols = sp.solve(eq, sp.Symbol(variable))
    return {"solutions": [str(s) for s in sols]}

@mcp.tool
def grade_short_answer(expected: str, given: str, tolerance: float = 1e-6) -> dict:
    """Numeric or symbolic grading; tolerates equivalent forms (2/4 == 0.5 == 1/2)."""
    try:
        e, g = sp.sympify(expected), sp.sympify(given)
        return {"correct": abs(float(sp.simplify(e - g))) < tolerance, "form_match": str(e) == str(g)}
    except Exception as ex:
        return {"correct": False, "error": str(ex)}

@mcp.tool
async def render_grapher(expression: str, x_range: tuple = (-10, 10)) -> dict:
    """Returns text + a ui:// resource for a JSXGraph plot."""
    html = JSXGRAPH_TEMPLATE.format(expression=expression, xmin=x_range[0], xmax=x_range[1])
    ui = create_ui_resource({
        "uri": f"ui://kidpen/grapher/{hash_expr(expression)}",
        "content": {"type": "rawHtml", "htmlString": html},
        "encoding": "text",
    })
    return {"text": f"Plot of {expression}", "ui_resource": ui}
```

- **Resources**: `template://math/jsxgraph-base` (the JSXGraph HTML skeleton), `template://math/proof-builder`.
- **Prompts**: `prompt://math/socratic-hint(skill_id, attempt_count)` — returns a templated hint prompt.
- **Rate limiting**: 60 req/min per student JWT; 600/min per tenant.
- **Multi-tenancy**: Tenant ID embedded in JWT; usage metering per tenant for cost accounting.

### 5.2 `ipst-curriculum` MCP

- **Backbone**: A versioned Neo4j (or in-process NetworkX for the v1) graph of IPST standards, learning objectives, and prerequisite edges. Seeded from the Basic Education Core Curriculum B.E. 2551 (2008) revision and the post-2017 STEM/IPST updates.
- **Deployment**: Docker; the graph is small (~5k nodes) so it can run on a t3.small.

```python
@mcp.tool
def lookup_standard(standard_id: str) -> dict:
    """e.g. 'M5.A.1.2' → {description_th, description_en, grade, strand, prerequisites, successors}"""

@mcp.tool
def prerequisites_of(standard_id: str, depth: int = 2) -> list[dict]: ...

@mcp.tool
def standards_for_topic(query: str, grade: int) -> list[dict]: ...

@mcp.tool
def learning_objectives(standard_id: str) -> list[str]: ...

@mcp.resource("ipst://grade/{grade}/strand/{strand}")
def grade_strand_overview(grade: int, strand: str) -> str: ...
```

- **Six learning areas** indexed (per the TIMSS-referenced IPST taxonomy): Numbers & Operations, Measurement, Geometry, Algebra, Data Analysis & Probability, Mathematical Skills & Processes; plus the four sciences (Physics, Chemistry, Biology, Earth/Astronomy) and Computing/IT.

### 5.3 `pybkt-mastery` MCP

- **Backbone**: pyBKT (Pardos et al., Berkeley) for Bayesian Knowledge Tracing. Stores parameters per skill in Postgres; observations event-sourced to a time-series table for re-fitting.
- **Why pyBKT**: 150–600× speedup over pure-Python BKT, well-validated, MIT-licensed, and the de facto standard library in the educational data mining literature.

```python
@mcp.tool
def get_mastery(student_hash: str, skill_ids: list[str]) -> dict:
    """Returns {skill_id: p_mastery ∈ [0,1]}"""

@mcp.tool
def update_observations(student_hash: str, observations: list[dict]) -> dict:
    """Each observation: {skill_id, correct: bool, timestamp, attempt_n, hint_used}"""

@mcp.tool
def recommend_next_skill(student_hash: str, candidate_skills: list[str]) -> dict:
    """Returns the skill with highest expected learning gain (mastery * (1 - mastery) heuristic + IPST graph distance)."""

@mcp.tool
def needs_review(student_hash: str, since: str) -> list[str]: ...
```

- **Important note**: BKT needs ≥50 students and sequences ≥15 observations to fit well (per the original pyBKT paper). For cold-start, kidpen seeds skill parameters from a public dataset (ASSISTments) and re-fits monthly per skill once data accumulates.

### 5.4 `thai-nlp` MCP

- **Backbone**: PyThaiNLP 5.x (Apache 2.0) + a kidpen-curated IPST terminology dictionary.

```python
@mcp.tool
def tokenize(text: str, engine: str = "newmm") -> list[str]: ...

@mcp.tool
def segment_sentences(text: str) -> list[str]: ...

@mcp.tool
def normalize_ipst_terms(text: str) -> dict:
    """Maps colloquial Thai to canonical IPST terms.
       'สมการกำลังสอง' → canonical 'สมการพหุนามดีกรีสอง' (with both forms preserved)."""

@mcp.tool
def correct_spelling(text: str) -> str: ...

@mcp.tool
def bahttext(n: float) -> str:
    """e.g., 1234.50 → 'หนึ่งพันสองร้อยสามสิบสี่บาทห้าสิบสตางค์'"""
```

### 5.5 `lesson-generator` MCP

- **Backbone**: Anthropic/OpenAI via LiteLLM, with a prompt-template library and IPST-grounded retrieval (calls `rag-curriculum`).
- **Pattern**: Multi-step pipeline (à la the Brilliant.org "AI handles implementation, humans handle direction" model and Khan Academy's Khanmigo content gathering step):
  1. `propose_outline(standard_id, grade, learning_style)` → outline JSON
  2. `expand_section(outline_node)` → full prose + worked examples
  3. `generate_practice(outline, n_problems, difficulty_curve)` → problem set, each math problem auto-validated via `math-validator`
  4. `package(...)` → Lesson JSON ready for human review queue

### 5.6 `simulation-engine` MCP

- **Backbone**: Matter.js (physics), RDKit-wasm (chemistry), Punnett/ecosystem JS modules (biology). Each simulation type has an HTML template; the MCP server fills in parameters and returns a UI resource.
- **Deployment**: Cloudflare Workers (the heavy assets are CDN-cached; the Worker just templates the HTML). This is the cheapest deployment for a nonprofit.

### 5.7 `code-runner` MCP

- **Backbone**: Pyodide running in the **browser** (not the server) for student-written code.
- **CRITICAL SECURITY DECISION**: Multiple 2025 CVEs (CVE-2025-68668 in n8n, the Grist-Core sandbox escape) have shown Pyodide is **not a hardened security sandbox** when used server-side because Python↔JavaScript interop can be abused to reach the host Node/Deno runtime. kidpen therefore runs Pyodide **only in the student's browser inside an MCP-UI `externalUrl` iframe**, where the browser sandbox is the real security boundary (per NVIDIA's published guidance on sandboxing agentic AI workflows with WebAssembly). The MCP server itself does not execute Python; it only returns the iframe URL with the student's code pre-loaded.
- **For teacher-side / Content Creator code execution** (where code is trusted authoring), kidpen uses Suna's existing Daytona sandbox (full Linux container isolation).

### 5.8 `rag-curriculum` MCP

- **Backbone**: Embeddings (OpenAI text-embedding-3-small or BGE-M3 for Thai), pgvector in Supabase.
- **Indexes**: Official IPST textbook content (where rights allow), the kidpen-authored lesson corpus, and a curated Thai Wikipedia STEM subset.
- **Multi-tenant**: each tenant's authored content lives in a separate logical index.

### 5.9 `safety-moderator` MCP

- **Backbone**: A layered pipeline — regex rules for obvious red-flags, OpenAI Moderation API, a custom Thai-language classifier (fine-tuned WangchanBERTa) for Thai-specific harms, and an LLM judge for PDPA-specific checks.

```python
@mcp.tool
def review(text: str, ui_resources: list[dict], context: dict) -> dict:
    """
    Returns {
      allowed: bool,
      reasons: [...],
      redactions: [(start, end, replacement)],
      escalate_to_human: bool
    }
    """
```

- **PDPA rules encoded** (per Thailand PDPA, Sections 19 + minors provisions):
  - If `context.student_age < 10` and any free-text input is requested → block, require parental consent flow.
  - If response contains another student's name/email/score → block.
  - If response asks for data not in the registered consent purposes → block.
  - All blocks are logged for the DPO audit trail (Thailand PDPA requires DPO oversight for schools handling sensitive student data).

### 5.10 `analytics-tracker` MCP

- **Backbone**: ClickHouse or TimescaleDB for event analytics; emits aggregate dashboards as MCP-UI resources.

```python
@mcp.tool
def track_event(student_hash: str, event_type: str, payload: dict): ...

@mcp.tool
def engagement_summary(student_hash: str, window: str) -> dict: ...

@mcp.tool
def class_dashboard(class_id: str) -> dict:
    """Returns aggregate stats + a ui://kidpen/class-dashboard resource for teachers."""

@mcp.tool
def intervention_signals(student_hash: str) -> list[dict]:
    """Returns warnings: 'inactive_5d', 'mastery_regression_M5.A.1.2', etc."""
```

### 5.11 Cross-cutting MCP conventions

- **Deployment topology**:
  - Hot-path low-latency servers (`math-validator`, `pybkt-mastery`, `thai-nlp`, `safety-moderator`, `analytics-tracker`) → Docker on the same K8s cluster as Suna's backend.
  - Bursty / heavy-asset servers (`simulation-engine`, `code-runner` iframe-hosting) → Cloudflare Workers (free tier for nonprofit volume; idosalomon.workers.dev demonstrates this pattern with the official MCP-UI reference server).
  - Stateful servers (`ipst-curriculum` graph DB, `rag-curriculum` vector DB) → Supabase + a separate pgvector-enabled Postgres on Fly.io for cost.
- **Authentication**: Every MCP request carries a Supabase-issued JWT with claims `{tenant_id, user_id, role, mcp_scopes[]}`. Servers enforce scopes via FastMCP middleware.
- **Rate limiting**: Token-bucket per `(user_id, server_name)` in Redis. Defaults: 60/min for students, 600/min for teachers, 6000/min for the Content Creator pipeline (which runs offline batched anyway).
- **Multi-tenancy**: All persistent data partitioned by `tenant_id` (school district or school). The IPST graph is shared (canonical), but per-tenant overlays (custom standards, teacher-added objectives) layer on top.
- **Observability**: FastMCP 3.0's OpenTelemetry traces feed into the same Langfuse instance Khan Academy publicly uses for Khanmigo — open API, language-agnostic.
- **Reusability across Thai EdTech**: Because all servers are pure MCP (no kidpen-specific assumptions in the protocol), any other Thai edtech platform can install them via the standard MCP client config. The `ipst-curriculum` and `thai-nlp` servers in particular fill ecosystem gaps and we recommend open-sourcing them under Apache 2.0 from day one.

## 6. Agent Skills System

## 6. Agent Skills System

### 6.1 Skills vs. tools — the distinction kidpen adopts

Following Anthropic's Agent Skills design (open-sourced as a cross-platform standard in December 2025) and the Towards Data Science synthesis: **a tool is an atomic operation (one function call); a skill is a recipe that orchestrates tools, prompts, and UI components into a higher-level capability**. Skills do *not* grant new capabilities — they teach the agent the *correct combination* of existing capabilities for a specific outcome.

Concretely, in kidpen:

- `math-validator.verify_step` is a **tool** (atomic SymPy call).
- "Teach a concept" is a **skill** that knows: how to look up prerequisites, when to emit a grapher widget, when to drop into Socratic mode, when to launch a practice quiz, how to update BKT. It calls many tools.

### 6.2 Skill packaging — the SKILL.md format

Each kidpen skill is a directory:

```
skills/
  teach-a-concept/
    SKILL.md            # name, description (loaded eagerly into system prompt)
    instructions.md     # full body (loaded only when the skill is triggered)
    references/
      socratic-patterns.md
      ipst-cross-reference.md
    scripts/
      assess_readiness.py     # callable as a tool by the skill
    widgets/
      lesson-shell.html       # rawHtml template
```

`SKILL.md` example (frontmatter + brief description, loaded eagerly):

```yaml
---
name: teach-a-concept
description: |
  Teach a specific IPST concept to a student, calibrated to their grade
  and current BKT mastery. Use when the student asks "explain", "I don't
  understand X", "what is X", or when the Curriculum Mapper recommends
  introducing a new skill. Outputs a lesson-card UI resource and ends
  with 2-3 quick check questions.
requires_tools:
  - ipst-curriculum.lookup_standard
  - ipst-curriculum.prerequisites_of
  - pybkt-mastery.get_mastery
  - rag-curriculum.search
  - lesson-generator.expand_section
  - assessment.create_quick_check
trigger_examples:
  - "อธิบายเรื่องสมการกำลังสองให้หน่อย"
  - "I don't understand photosynthesis"
  - "what is Newton's second law"
---

Progressive disclosure: Only the body below is loaded into context when
this skill is triggered. The supervisor sees only the YAML above when
deciding whether to invoke this skill.
```

### 6.3 The six core kidpen skills

| Skill | Owning agent(s) | Tools composed | UI resources emitted |
|---|---|---|---|
| **Teach a concept** | All subject agents | `ipst-curriculum.*`, `pybkt-mastery.get_mastery`, `rag-curriculum.search`, `lesson-generator.expand_section` | `ui://kidpen/lesson/{id}`, optionally embedded subject-specific widget |
| **Generate practice problems** | All subject agents | `lesson-generator.generate_practice`, `math-validator.solve` (for self-checking), `ipst-curriculum.standards_for_topic` | `ui://kidpen/quiz/{id}` |
| **Diagnose misconception** | All subject agents + Socratic Coach | `pybkt-mastery.get_mastery`, `rag-curriculum.search('common-misconceptions')`, `math-validator.verify_step` (analyze the student's wrong step) | None directly; outputs a structured diagnosis that the next skill ("teach a concept") consumes |
| **Build interactive widget** | All subject agents | `math-validator.render_grapher`, `simulation-engine.create_sim`, custom templates | The UI resource itself |
| **Plan a learning path** | Curriculum Mapper, Teacher Assistant | `ipst-curriculum.prerequisites_of`, `pybkt-mastery.recommend_next_skill`, `analytics-tracker.engagement_summary` | `ui://kidpen/learning-path/{id}` |
| **Run an experiment** | Physics, Chemistry, Biology | `simulation-engine.create_sim`, `safety-moderator.review` (mandatory), `analytics-tracker.track_event` | `ui://kidpen/sim/{type}/{id}` |

### 6.4 Skill discovery and registration

- **Registry location**: `backend/kidpen/skills/` (filesystem) — mirrors Anthropic's published pattern. The supervisor and each sub-agent on boot scan their owned-skills directory and pre-load YAML frontmatter into the system prompt.
- **Runtime invocation**: When a sub-agent decides a skill applies, it returns a special tool call `invoke_skill(skill_name, params)`. The Suna `AgentRunner` patches `ResponseProcessor` to recognize this, load `instructions.md` into the agent's *next* turn's system prompt section, and re-invoke the LLM. This is exactly Anthropic's "progressive disclosure" pattern: metadata is cheap (always present), body is loaded only when needed.
- **Cross-platform portability**: Because Anthropic published Agent Skills as an open standard, kidpen skills are portable — a teacher could load them into Claude Desktop directly to author / preview without running the kidpen backend.

### 6.5 Composition from tools + MCP-UI + prompts

The "Teach a concept" skill body is structured as a fixed procedure the LLM follows verbatim:

```markdown
## When invoked
1. Call `ipst-curriculum.lookup_standard(standard_id)` to get description, learning objectives, prerequisites.
2. Call `pybkt-mastery.get_mastery(student_hash, [standard_id, ...prerequisites])`.
3. If any prerequisite p_mastery < 0.6, STOP and emit a draft_response that suggests reviewing that prerequisite first; set next_action_hint='review_prereq'.
4. Otherwise call `rag-curriculum.search(standard_id, grade, language='th')` for 3 best-matching lesson chunks.
5. Call `lesson-generator.expand_section({outline_node, retrieved_chunks, mastery_level})` to produce the lesson prose.
6. Call `assessment.create_quick_check(standard_id, n=2, difficulty=mastery_level+0.1)` for 2 check questions.
7. Wrap everything in `ui://kidpen/lesson/{auto_id}` (remoteDom lesson-shell) with the quiz embedded.
8. Set draft_response to a short Thai introduction ("เรามาเรียนเรื่อง... กันนะ") and confidence based on retrieval quality.
```

This is a deterministic recipe — exactly the contrast with a generic prompt ("teach me X") that the Towards Data Science article describes: "in production systems, precision often matters more than flexibility."

## 7. Implementation Blueprint

## 7. Implementation Blueprint — Concrete File Structure for the Suna Fork

### 7.1 Repository layout after fork

```
kidpen-space/                         (forked from kortix-ai/suna)
├── backend/
│   ├── core/                         (Suna existing — minimal changes)
│   │   ├── run.py                    [PATCH] add supervisor mode flag to AgentRunner
│   │   ├── agentpress/
│   │   │   ├── thread_manager.py     [PATCH] new ui_resource frame type
│   │   │   ├── response_processor.py [PATCH] parse invoke_skill, recognize ui_resource
│   │   │   └── context_manager.py    [PATCH] sub-agent briefing summarizer
│   │   ├── agent_runs.py             (unchanged)
│   │   └── mcp/                      (Suna existing MCPManager)
│   │       └── manager.py            [PATCH] subject-scoped MCP server loading
│   │
│   ├── kidpen/                       [NEW — all kidpen-specific code lives here]
│   │   ├── supervisor/
│   │   │   ├── agent.py              # SupervisorAgent class
│   │   │   ├── prompt.py             # kidpen persona system prompt
│   │   │   ├── handoff.py            # route_to_* tools + fan_out
│   │   │   └── safety_gate.py        # wraps every respond_directly
│   │   ├── subagents/
│   │   │   ├── base.py               # KidpenSubAgent (extends Suna AgentRunner)
│   │   │   ├── math.py
│   │   │   ├── physics.py
│   │   │   ├── chemistry.py
│   │   │   ├── biology.py
│   │   │   ├── cs.py
│   │   │   └── functional/
│   │   │       ├── content_creator.py
│   │   │       ├── assessment.py
│   │   │       ├── curriculum_mapper.py
│   │   │       ├── teacher_assistant.py
│   │   │       ├── socratic_coach.py
│   │   │       ├── thai_tutor.py
│   │   │       └── safety.py
│   │   ├── skills/                   # Agent Skills (SKILL.md + bodies)
│   │   │   ├── teach-a-concept/
│   │   │   ├── generate-practice/
│   │   │   ├── diagnose-misconception/
│   │   │   ├── build-widget/
│   │   │   ├── plan-learning-path/
│   │   │   └── run-experiment/
│   │   ├── ui_resources/              # rawHtml/remoteDom widget templates
│   │   │   ├── grapher.html
│   │   │   ├── periodic-table.html
│   │   │   ├── proof-builder.html
│   │   │   ├── quiz.remote.js
│   │   │   ├── mastery-radar.remote.js
│   │   │   ├── concept-map.remote.js
│   │   │   └── lesson-card.remote.js
│   │   ├── streaming/
│   │   │   └── sse_frames.py          # ui_resource SSE frame helper
│   │   └── persona.py                 # "kidpen" voice utilities (Thai-first)
│   │
│   └── routers/
│       └── kidpen.py                  [NEW] /api/kidpen/* endpoints
│
├── frontend/                          (Suna existing — patch Thread component)
│   ├── src/
│   │   ├── components/
│   │   │   ├── thread/
│   │   │   │   └── thread-component.tsx  [PATCH] render UIResourceRenderer
│   │   │   └── kidpen/                   [NEW]
│   │   │       ├── theme.tsx             # Spark of Joy tokens
│   │   │       ├── remote-library.ts     # remoteDom React components
│   │   │       ├── lesson-card.tsx
│   │   │       ├── quiz.tsx
│   │   │       ├── mastery-radar.tsx
│   │   │       └── concept-map.tsx
│   │   ├── hooks/
│   │   │   ├── use-ui-action-dispatcher.ts  [NEW]
│   │   │   └── use-kidpen-stream.ts          [NEW] — extends Suna SSE
│   │   └── lib/mcp-ui-client.ts              [NEW] thin re-export of @mcp-ui/client
│   └── package.json                   [PATCH] add @mcp-ui/client, jsxgraph
│
├── mcp-servers/                       [NEW — monorepo of MCP servers]
│   ├── math-validator/                # FastMCP + SymPy + mcp-ui-server
│   ├── ipst-curriculum/               # FastMCP + NetworkX/Neo4j
│   ├── pybkt-mastery/                 # FastMCP + pyBKT
│   ├── thai-nlp/                      # FastMCP + PyThaiNLP
│   ├── lesson-generator/              # FastMCP + LiteLLM
│   ├── simulation-engine/             # TypeScript + Cloudflare Workers
│   ├── code-runner/                   # TypeScript + Pyodide-iframe host
│   ├── rag-curriculum/                # FastMCP + pgvector
│   ├── safety-moderator/              # FastMCP + WangchanBERTa
│   └── analytics-tracker/             # FastMCP + ClickHouse/Timescale
│
├── supabase/
│   └── migrations/
│       └── 20260515_kidpen_init.sql   # schema additions (§7.5)
│
└── docs/
    ├── ARCHITECTURE.md
    ├── AGENT_TAXONOMY.md
    ├── SKILLS_REGISTRY.md
    └── PDPA_COMPLIANCE.md
```

### 7.2 Supervisor in Suna's `AgentRunner` — code pattern

```python
# backend/kidpen/supervisor/agent.py
from core.run import AgentRunner
from core.agentpress.tool import Tool, tool
from kidpen.supervisor.handoff import (
    route_to_math, route_to_physics, route_to_chemistry,
    route_to_biology, route_to_cs, route_to_functional, fan_out,
)
from kidpen.supervisor.safety_gate import safety_review
from kidpen.streaming.sse_frames import emit_ui_resource

class SupervisorTools(Tool):

    @tool()
    async def route_to_math(self, student_message: str, briefing: str,
                            grade: int, ipst_hint: str | None = None) -> dict:
        """Consult the silent Math specialist. Use for any IPST math content."""
        return await route_to_math(
            thread_id=self.thread_id,
            student_message=student_message,
            briefing=briefing,
            grade=grade,
            ipst_hint=ipst_hint,
            student_hash=self.context.student_hash,
        )

    # ... route_to_physics, _chemistry, _biology, _cs analogous ...

    @tool()
    async def route_to_functional(self, role: str, student_message: str,
                                  briefing: str) -> dict:
        """Consult a cross-cutting agent: assessment, curriculum_mapper,
        teacher_assistant, socratic_coach, thai_tutor, safety, content_creator."""
        # Teacher-role guard
        if role == "teacher_assistant" and self.context.role != "teacher":
            return {"error": "forbidden", "confidence": 0.0}
        return await route_to_functional(role, student_message, briefing,
                                          self.thread_id, self.context.student_hash)

    @tool()
    async def fan_out(self, plan: list[dict]) -> list[dict]:
        """Parallel call multiple sub-agents. Plan = [{agent: 'math', briefing: '...'}, ...]"""
        return await fan_out(plan, self.thread_id, self.context.student_hash)

    @tool()
    async def respond_directly(self, text: str,
                               ui_resources: list[dict] | None = None) -> dict:
        """Speak as 'kidpen' to the student. Goes through Safety/Compliance review."""
        verdict = await safety_review(text, ui_resources, self.context)
        if not verdict["allowed"]:
            return {"blocked": True, "reasons": verdict["reasons"]}
        # Stream the SSE frames
        await emit_ui_resource(self.thread_id, text, ui_resources or [])
        return {"emitted": True}

def build_supervisor_agent(thread_id: str, user_context: dict) -> AgentRunner:
    return AgentRunner(
        thread_id=thread_id,
        system_prompt=KIDPEN_SUPERVISOR_PROMPT,    # from kidpen.supervisor.prompt
        tools=[SupervisorTools(thread_id, user_context)],
        model=user_context.get("model", "anthropic/claude-sonnet-4-5"),
        max_iterations=8,                          # bounded
        auto_continue=True,
        kidpen_mode="supervisor",                  # flag for ResponseProcessor
    )
```

### 7.3 Sub-agent registration and routing (one example)

```python
# backend/kidpen/subagents/math.py
from kidpen.subagents.base import KidpenSubAgent
from kidpen.skills.loader import load_skill_frontmatter

class MathSubAgent(KidpenSubAgent):
    AGENT_ID = "kidpen.math"
    SUBJECT = "math"
    MCP_SERVERS = [
        "math-validator",
        "ipst-curriculum",
        "rag-curriculum",
        "pybkt-mastery",        # read-only here; updates go via Assessment
        "simulation-engine.math",
    ]
    SKILLS = ["teach-a-concept", "generate-practice",
              "diagnose-misconception", "build-widget"]
    SYSTEM_PROMPT_TEMPLATE = """
You are a silent Math specialist consulting for the kidpen tutor.
You NEVER speak directly to the student — your `draft_response` is a
suggestion that the supervisor may rewrite or discard.

Student context:
- Grade: {grade}
- Current mastery slice: {mastery_slice}
- IPST hint: {ipst_hint}
- Language: {language}

Hard rules:
1. Always call math-validator.verify_step before claiming a step is correct.
2. Never include a final numeric answer in draft_response unless the
   student has attempted ≥ 3 times.
3. If the student's message is in Thai, the briefing has already been
   tokenized by Thai Tutor — trust the IPST term mapping.
4. Loaded skills: {skill_summaries}
5. Return a SubAgentResult JSON; nothing else.
"""

# Registration
from kidpen.subagents.registry import SUBAGENT_REGISTRY
SUBAGENT_REGISTRY["math"] = MathSubAgent
```

### 7.4 MCP server template (FastMCP, Python)

```python
# mcp-servers/math-validator/server.py
from fastmcp import FastMCP
from fastmcp.middleware import rate_limit, jwt_auth
from mcp_ui_server import create_ui_resource
import sympy as sp

mcp = FastMCP("math-validator", version="1.0.0")
mcp.use(jwt_auth(public_key_env="SUPABASE_JWT_PUBLIC_KEY",
                  required_scope="mcp:math-validator:invoke"))
mcp.use(rate_limit(default="60/min", per="claim:user_id"))

@mcp.tool
def verify_step(prev: str, next_: str) -> dict:
    a, b = sp.sympify(prev), sp.sympify(next_)
    return {"equivalent": bool(sp.simplify(a - b) == 0)}

@mcp.tool
async def render_grapher(expression: str, x_range: tuple[float, float] = (-10, 10),
                          theme: str = "light") -> dict:
    html = render_jsxgraph_html(expression, x_range, theme)
    ui = create_ui_resource({
        "uri": f"ui://kidpen/grapher/{stable_hash(expression, x_range)}",
        "content": {"type": "rawHtml", "htmlString": html},
        "encoding": "text",
        "uiMetadata": {"preferredFrameSize": ["100%", "420px"]},
    })
    return {"text": f"Graph of {expression}", "ui_resource": ui}

if __name__ == "__main__":
    mcp.run(transport="http", host="0.0.0.0", port=8081)
```

Dockerfile is a 4-line Python slim image; deployment uses the same Docker Compose / K8s as Suna.

### 7.5 Database schema additions (Supabase migration)

```sql
-- supabase/migrations/20260515_kidpen_init.sql

-- Student profile (PDPA-aware: minimal PII, pseudonymous hash for sub-agents)
CREATE TABLE kidpen_students (
  student_id        UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  account_id        UUID NOT NULL REFERENCES basejump.accounts(id),
  student_hash      TEXT UNIQUE NOT NULL,    -- HMAC(student_id, tenant_secret)
  display_name      TEXT NOT NULL,           -- nickname only; never legal name
  grade             SMALLINT CHECK (grade BETWEEN 1 AND 12),
  language_pref     TEXT DEFAULT 'th',
  consent_status    JSONB NOT NULL DEFAULT '{}'::jsonb,
                    -- {"parental_consent_at": "...", "scopes": ["learning","analytics"]}
  age_at_signup     SMALLINT,                -- triggers PDPA minor rules
  created_at        TIMESTAMPTZ DEFAULT NOW()
);

-- BKT mastery (mirror of pybkt-mastery server's source of truth; queried for fast UI)
CREATE TABLE kidpen_mastery (
  student_hash    TEXT NOT NULL,
  skill_id        TEXT NOT NULL,             -- IPST standard id
  p_mastery       REAL NOT NULL CHECK (p_mastery BETWEEN 0 AND 1),
  last_observed_at TIMESTAMPTZ NOT NULL,
  attempts        INT DEFAULT 0,
  PRIMARY KEY (student_hash, skill_id)
);
CREATE INDEX ON kidpen_mastery (student_hash);

-- Agent run tracking — links Suna agent_runs to which sub-agent spoke
CREATE TABLE kidpen_agent_turns (
  turn_id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  thread_id       UUID NOT NULL,
  agent_run_id    UUID NOT NULL,
  speaker         TEXT NOT NULL,             -- 'supervisor' | 'kidpen.math' | …
  confidence      REAL,
  briefing        TEXT,                      -- supervisor's briefing to the sub-agent
  draft_response  TEXT,
  ui_resource_uris TEXT[],
  mastery_signals JSONB,
  created_at      TIMESTAMPTZ DEFAULT NOW()
);
CREATE INDEX ON kidpen_agent_turns (thread_id, created_at);

-- UI Action audit (every widget callback)
CREATE TABLE kidpen_ui_actions (
  action_id     UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  thread_id     UUID NOT NULL,
  widget_uri    TEXT NOT NULL,
  action_type   TEXT NOT NULL,               -- tool | intent | prompt | notify | link
  payload       JSONB NOT NULL,
  created_at    TIMESTAMPTZ DEFAULT NOW()
);

-- PDPA audit log
CREATE TABLE kidpen_pdpa_events (
  event_id      UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id    UUID REFERENCES kidpen_students(student_id),
  event_type    TEXT NOT NULL,               -- consent_grant | consent_withdraw | data_access | data_export | safety_block
  actor         TEXT NOT NULL,               -- student | parent | teacher | dpo | system
  payload       JSONB NOT NULL,
  created_at    TIMESTAMPTZ DEFAULT NOW()
);

-- Row-level security: students see only their own data; teachers see their class
ALTER TABLE kidpen_students ENABLE ROW LEVEL SECURITY;
ALTER TABLE kidpen_mastery  ENABLE ROW LEVEL SECURITY;
ALTER TABLE kidpen_agent_turns ENABLE ROW LEVEL SECURITY;
-- (RLS policies elided for brevity; standard Supabase basejump-tenant pattern)
```

### 7.6 Streaming protocol — which agent is speaking when?

**Design decision: students see ONE voice ("kidpen"), but teachers/devtools see all of them.**

The SSE frames over the wire carry an `agent_id` field, but the chat UI's default view collapses everything under the supervisor's `kidpen.supervisor` identity. Teachers (and admins, via a feature flag) get a "trace mode" toggle that surfaces the underlying agent IDs and confidence scores — useful for debugging and pedagogy review. This decision is informed by Khan Academy's published lesson: most students don't engage when the AI feels chaotic or impersonal. Unifying the persona reduces cognitive load.

Frame protocol:

```
event: message_delta
data: {"agent_id":"kidpen.supervisor","delta":"มาลองคิดด้วยกันนะ ","trace_speaker":"math"}

event: ui_resource
data: {"agent_id":"kidpen.supervisor","resource":{...},"trace_speaker":"math"}

event: agent_status
data: {"agent_id":"kidpen.supervisor","status":"consulting","sub_agent":"math","reason":"validating step"}
       // shown to teachers only; students see a generic "ครูกำลังคิด..." spinner

event: complete
data: {"agent_id":"kidpen.supervisor","mastery_updated":["M5.A.1.2"]}
```

### 7.7 Tool/skill registry extension

```python
# backend/kidpen/registry.py
from dataclasses import dataclass

@dataclass
class SkillRegistration:
    name: str
    description: str
    body_path: str
    requires_tools: list[str]
    owner_agents: list[str]
    trigger_examples: list[str]

SKILLS: dict[str, SkillRegistration] = {}

def register_skill(skill_dir: Path):
    meta = parse_skill_md(skill_dir / "SKILL.md")
    SKILLS[meta.name] = SkillRegistration(...)

# At backend boot
for d in (BACKEND / "kidpen" / "skills").iterdir():
    if (d / "SKILL.md").exists():
        register_skill(d)
```

### 7.8 UI/UX — should students see which agent is responding?

**Recommendation: NO for students; YES for teachers/admins via a dev toggle**, for three reasons:

1. **Khan Academy data**: only 15% of students with Khanmigo access used it regularly; the redesign emphasized making the AI feel like one coherent helper rather than a panel of specialists.
2. **Trust**: A 14-year-old asking "ทำไมผมแก้สมการนี้ผิด?" should feel they have a tutor, not a help desk routing system.
3. **Cognitive load**: Switching personas mid-conversation is destabilizing for younger students.

But — and this is critical — the **trace must be visible internally** for safety audits, PDPA accountability (the DPO needs to know which agent produced what data), and for the IPST-aligned content review that teachers will demand. Hence the `trace_speaker` field present in every frame but hidden in the student view.

## 8. Real-World Patterns and Lessons Applied

## 8. Real-World Examples and Patterns Synthesized

### 8.1 Khan Academy's Khanmigo — what kidpen explicitly copies and avoids

**Copy:**
- The **specialized Math Agent** pattern. Khan Academy publicly documented that adding a dedicated Math Agent (which defers complex calculations to deterministic tools, including planned Wolfram Alpha integration) was the single biggest accuracy improvement. kidpen builds this in from day zero via `math-validator` MCP + Math sub-agent — there is no path where the LLM does arithmetic itself.
- **Context-gathering before responding**: Khan Academy described updating Khanmigo's architecture so that "Khanmigo consistently takes the additional step to gather context from these sources prior to responding back to the student" — exercises, steps, hints, solutions. kidpen's supervisor enforces this by *requiring* a `rag-curriculum.search` + `ipst-curriculum.lookup_standard` call before any subject sub-agent's first content turn for a new topic.
- **Textual representations of graphics**: Khan Academy "generates textual representations of all graphics so that Khanmigo can easily 'see' what a learner is looking at." Every kidpen MCP-UI widget emits an `aria-label` / `data-text-summary` that is captured server-side when the student takes any action on it, so the supervisor and sub-agents always have textual context for what the student is looking at.
- **Langfuse for observability** (Khan Academy is a published Langfuse enterprise customer). kidpen reuses this stack — open API, language-agnostic, fits Suna's Python + the Cloudflare Worker MCP servers.

**Avoid:**
- **The "wait for the student to initiate" pattern** that Khan Academy themselves disclosed was failing — only 15% of students with access regularly engaged. kidpen's supervisor proactively offers MCP-UI widgets and gentle nudges based on intervention signals from `analytics-tracker`.
- **English-first design**. Thai students have meaningfully different language needs (no inter-word spaces, IPST terminology drift). kidpen routes Thai input through `thai-nlp` MCP before any subject agent ever sees it.

### 8.2 Brilliant.org — the content generation pattern kidpen copies wholesale

Brilliant's published 2024–2025 blog posts (`blog.brilliant.org/hand-crafted-machine-made/`) describe their AI pipeline for ~90% of problem implementations: **"AI handles the heavy lifting of implementation, but always under human creative direction. Every generated problem also goes through multiple rounds of human review for design and correctness."**

This maps **exactly** to kidpen's Content Creator Agent + human-review queue. Specifically:
- Course authors (Thai teachers, IPST domain experts) specify learning objective, progression, and "aha moment" — the *creative direction*.
- The Content Creator Agent generates the technical implementation (the actual problem text, the JSXGraph widget, the answer key).
- Output enters a `pending_review` table; nothing publishes until a verified author approves.
- This **inverts the typical autonomous-AI playbook** and is the right move for K-12: a single wrong problem can "shake a learner's confidence or reinforce misconceptions," as Brilliant put it.

### 8.3 LangGraph Supervisor production deployments — lessons applied

Public case studies from CallSphere (HVAC dispatch, 11 micro-agents), Galileo (ConnectTel customer service), and others highlight failure modes that kidpen pre-emptively designs around:

- **Retry loops in `should_continue` cycles**: kidpen bounds the supervisor at 8 iterations per turn (Suna's `max_iterations`) and emits a `timeout_grace` event if hit.
- **Routing accuracy drops when tool descriptions are vague**: kidpen's route_to_* tools have docstrings with explicit IPST examples ("Use route_to_math for any IPST math content including arithmetic, algebra, geometry, statistics, calculus") — Galileo's published advice on improving routing.
- **Multi-agent cost spikes**: 5–10× single-agent. Mitigation in kidpen: only delegate when subject-content is detected; small talk and navigation stay supervisor-only (§2.3). Eval pipeline scores routing accuracy + token-per-task ratio every release.
- **Streaming status updates**: CallSphere surfaces "supervisor consulting research_agent…" — kidpen does the same but localized ("ครูกำลังปรึกษาผู้เชี่ยวชาญ…") and only when the trace mode flag allows.

### 8.4 MCP-UI ecosystem reference implementations

- The **MCP-UI hosted reference server** at `remote-mcp-server-authless.idosalomon.workers.dev` (Cloudflare Worker) — the canonical example of `externalUrl` + `rawHtml` + `remoteDom` modes coexisting. kidpen's `simulation-engine` and `code-runner` servers follow this exact deployment pattern.
- The **Block/Goose blog** "How to Make An MCP Server MCP-UI Compatible" (Sept 2025) — demonstrated retrofitting Cloudinary and Filesystem MCP servers with UI by simply adding `createUIResource` to existing tool returns. kidpen's MCP servers are designed to be MCP-UI-compatible from day one rather than retrofitted.
- The **`@modelcontextprotocol/ext-apps` package** for the new MCP Apps standard (SEP-1865). kidpen targets the unified MCP Apps standard (with `_meta.ui.resourceUri` linking tools to UIs), with the legacy MCP-UI `UIResourceRenderer` as a fallback for older clients.

### 8.5 Education-specific multi-agent papers and projects (2024–2026)

- **pyBKT (Pardos et al., Berkeley, 2021–2025)** — the reference implementation for production BKT. kidpen wraps it 1:1 in the `pybkt-mastery` MCP.
- **PyThaiNLP (Phatthiyaphaibun et al., NLP-OSS 2023, 5.x in 2026)** — the de facto Thai NLP toolkit. Apache 2.0, fits kidpen's licensing.
- **Juvenotes (Korir & Wechuli, 2025, Kenya)** — a published case study of an AI-driven content pipeline in a low-resource setting: Azure Document Intelligence for OCR, Azure AI Foundry for question generation, Vue/AdonisJS/Python microservices, mobile-first / bandwidth-sensitive design. Pilot at five institutions: content curation time from days to minutes; DAU +40%; 90% positive student feedback. Direct cross-references for kidpen's offline-first / low-bandwidth UI considerations (mobile-data plans dominate in rural Thailand).
- **The 2025 LangChain multi-agent guide** (which explicitly deprecates the `langgraph-supervisor` library in favor of the tool-based supervisor pattern) — kidpen's chosen pattern.
- **MCP Apps SEP-1865** (November 2025, joint Anthropic/OpenAI/MCP-UI proposal) — the spec kidpen targets.
- **Anthropic's Agent Skills** (open-sourced as cross-platform standard December 2025) — kidpen's skill format.

## 9. Risks, Open Questions, and Honest Caveats

## 9. Risks, Open Questions, and Honest Caveats

Some items in this design depend on facts that are evolving rapidly, are still speculative, or that the kidpen team will need to validate during build-out. Listing them explicitly is part of the engineering plan:

- **MCP Apps SEP-1865 is a proposal, not yet a ratified MCP standard** as of May 2026. The legacy MCP-UI `text/html` MIME type is what's actually in production today across hosts. kidpen's architecture targets both: every MCP server uses `mcp-ui-server`'s `createUIResource` (which produces output valid under both the legacy spec and the new MCP Apps draft), and the frontend uses both `<AppRenderer>` (preferred) and `<UIResourceRenderer>` (fallback). If SEP-1865 changes during ratification, only the registration of the `_meta.ui.resourceUri` linkage on the tool side needs updating.

- **Pyodide is not a server-side security sandbox**. The 2025 CVE history is unambiguous on this. kidpen's plan is to run Pyodide *only inside the student's browser via an `externalUrl` iframe* for student code, and to use Suna's existing Daytona container sandboxes for any server-side / trusted Python execution. Do not be tempted to "just run Pyodide in the MCP server" — that path leads to CVE territory.

- **BKT cold-start**. pyBKT's published guidance is ≥50 students and ≥15 observations per skill to fit reliably. For the first 6–12 months kidpen will need to either (a) seed parameters from public datasets like ASSISTments, (b) use IRT or simpler item-difficulty models, or (c) re-fit monthly per skill once data accrues. Plan for this in the Curriculum Mapper rollout sequencing.

- **PDPA enforcement intensified in late 2025**. The Thai PDPC issued THB 21.5M in fines in August 2025 and a draft notification on Data Subject Access Requests was in consultation through May 15, 2026. kidpen's PDPA design (Safety Agent gating, audit log, pseudonymous student hashes, DPO appointment, parental consent for under-10s) is the safe floor; expect sub-regulations to add specifics through 2026 and design the consent UI for editability.

- **Khan Academy 15% engagement disclosure**. Even with world-class content and an established brand, only 15% of students with Khanmigo access regularly engaged. Treat any engagement projection >25% in the first year as speculative. The MCP-UI inline-widget strategy is the kidpen team's bet on closing that gap — interactive widgets in-line beat back-and-forth text — but it is an unvalidated hypothesis until measured.

- **Token-cost reality**. Multi-agent systems run 3–10× the token cost of a single-agent system per turn (per public benchmarks from Galileo and CallSphere). For a nonprofit serving Thai students at scale, this is the dominant operational risk. kidpen's mitigations (subject-scoped MCP loading, supervisor briefing instead of full-history forwarding, skill progressive disclosure, direct-handle for small talk) are necessary but may not be sufficient — plan an early eval to measure tokens-per-resolved-question and tune routing thresholds.

- **The Spark of Joy design system is referenced but not specified here** — this report assumes the design tokens (`--sj-*` CSS custom properties) and the React component library exist. If they don't yet, the remoteDom widgets fall back to using `basicComponentLibrary` from `@mcp-ui/client` until the design system stabilizes.

- **IPST graph data is not publicly machine-readable in a single canonical format**. The official IPST Learning Space and the Basic Education Core Curriculum B.E. 2551 documents need to be parsed/curated into the `ipst-curriculum` MCP's graph database. This is real human work — budget ~3–6 months of a curriculum specialist's time. Consider partnering directly with IPST (Institute for the Promotion of Teaching Science and Technology), whose stated mission includes building open educational resources.

## 10. Closing Summary and Recommended Build Sequence

kidpen.space is well-positioned to ship a production-grade, IPST-aligned AI tutor by leaning into three architectural commitments that are now industry-validated:

1. **Supervisor-as-Suna-agent with sub-agents-as-tools.** This sidesteps a costly LangGraph migration while inheriting Suna's mature Redis-backed SSE streaming, billing, Daytona sandboxing, and MCP integration. It is also exactly the pattern LangChain themselves now recommend over the prebuilt `langgraph-supervisor` library.

2. **MCP servers as the shared microservice layer.** Building `math-validator`, `ipst-curriculum`, `pybkt-mastery`, and `thai-nlp` as standards-compliant FastMCP servers means kidpen contributes durable infrastructure to the entire Thai EdTech ecosystem (open-source under Apache 2.0), not just to one platform. The fact that ~70% of MCP servers in production already use FastMCP, and that MCP Apps was just standardized as SEP-1865 with Anthropic + OpenAI + MCP-UI co-authoring, means kidpen is targeting protocols at the moment of consolidation rather than speculation.

3. **MCP-UI for inline interactive widgets, with progressive sophistication across the three rendering modes.** `rawHtml` for the common case (graphers, periodic tables, quizzes), `externalUrl` for heavy assets (Pyodide, Matter.js simulations), and `remoteDom` for components that must inherit the Spark of Joy design system natively. This is precisely the engagement-density bet that Khan Academy's published Khanmigo redesign and Brilliant.org's content philosophy both argue for: students learn by *doing* inside the tutor, not by reading walls of text.

**Recommended phased build sequence:**

**Phase 1 (months 1–3): Foundation.** Fork Suna; implement supervisor + Math sub-agent + Socratic Coach; ship `math-validator`, `ipst-curriculum`, `thai-nlp` MCP servers; deliver one MCP-UI widget (the JSXGraph grapher) inline in the chat; lock down PDPA controls and DPO process. Soft launch with 1–2 partner schools.

**Phase 2 (months 4–7): Subject breadth.** Add Physics, Chemistry, Biology, CS sub-agents; ship `simulation-engine`, `code-runner`, `rag-curriculum`, `safety-moderator` MCPs; add Quiz, Periodic Table, Code Editor widgets; begin BKT data collection (cold-start with seeded parameters).

**Phase 3 (months 8–11): Functional layer.** Assessment, Curriculum Mapper, Teacher Assistant, Content Creator agents; `pybkt-mastery` refit pipeline; `analytics-tracker` MCP; teacher dashboard widgets (remoteDom-based); the human-in-the-loop content review queue modeled on Brilliant.org's pattern.

**Phase 4 (months 12+): Skills depth and openness.** Author the full skill registry; open-source the MCP servers and skill packages for the wider Thai EdTech community; publish a kidpen "Agent Skills for Education" reference compatible with Claude Desktop / OpenAI Apps SDK / any future MCP host; partner formally with IPST on canonical curriculum data.

Throughout: maintain the discipline that **the student hears one voice (kidpen)** and the **trace is fully observable internally** (Langfuse, the PDPA audit log, and the `kidpen_agent_turns` table). That single UX invariant — visible to students as unity, visible to operators as transparency — is what separates a chat-with-many-bots from a tutor.

The architecture in this document is production-ready guidance, not theory. Every file path, schema, code pattern, MCP server contract, and skill format here can be implemented against the current state of Suna (`kortix-ai/suna`), MCP-UI (`idosal/mcp-ui` v5.x), MCP Apps (SEP-1865), FastMCP 3.x, pyBKT, and PyThaiNLP 5.x. Build small, instrument deeply, ship to one classroom before ten — and let the Thai students themselves, through the MCP-UI interactions captured in `kidpen_ui_actions`, tell the team what to build next.