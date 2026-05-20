# Design Specification: kidpen.space MVP — User Story 1 (Socratic Learning Loop)

**Created**: 2026-05-18  
**Status**: Approved  
**Feature Branch**: `001-kidpen-space-mvp`  
**Parent Spec**: `specs/001-kidpen-space-mvp/spec.md`

---

## Overview

This specification defines the **Minimum Viable Product (MVP)** for kidpen.space — a Socratic AI tutoring platform for Thai secondary students. The MVP focuses on **User Story 1**: A Thai ม.2 student learns "Sets" by being asked, never told.

**Core Principle**: The tutor **never gives away answers** — it guides through questions, narrows scaffolding on wrong answers, and tracks mastery via Bayesian Knowledge Tracing (BKT).

---

## Architecture

### System Diagram

```
┌──────────────────────────────────────────────────────────────────────────┐
│                          kidpen.space MVP Architecture                  │
├──────────────────────────────────────────────────────────────────────────┤
│                                                                          │
│  ┌──────────────┐      ┌───────────────┐      ┌──────────────────────┐  │
│  │ PWA Client   │─────▶│ API Gateway   │─────▶│ Supervisor Agent     │  │
│  │ (Next.js 15) │      │ (Cloudflare   │      │ (Orchestrator)       │  │
│  │              │      │  Workers)     │      │                      │  │
│  └──────────────┘      └───────────────┘      └──────────┬───────────┘  │
│                                                           │                │
│                   ┌──────────────┐                       │                │
│                   │ Widget       │◀──────────────────────┤                │
│                   │ Registry     │                       │                │
│                   │ (React)      │                       ▼                │
│                   └──────────────┘            ┌──────────────────────┐   │
│                                                │ Math Sub-Agent       │   │
│                   ┌──────────────┐            │ (Math Specialist)    │   │
│                   │ pyBKT        │◀───────────│                      │   │
│                   │ Mastery DB   │            │ Calls MCP Tools:     │   │
│                   │ (Supabase)   │            │ - math-validate      │   │
│                   └──────────────┘            │ - ipst-lookup        │   │
│                                                │ - thai-nlp           │   │
│                                                │ - pybkt-update       │   │
│                                                └──────────────────────┘   │
└──────────────────────────────────────────────────────────────────────────┘
```

### Technology Stack

| Layer | Technology | Rationale |
|-------|------------|-----------|
| **Frontend** | Next.js 15+ (App Router) | RSC, streaming, PWA support |
| **Styling** | Tailwind CSS + shadcn/ui | Rapid UI, mobile-first |
| **Backend API** | Next.js Route Handlers + Cloudflare Workers | Edge latency, cost-effective |
| **Agent Runtime** | Python 3.11 (MCP servers) | pyBKT, Thai NLP libraries |
| **Database** | Supabase (PostgreSQL) | RLS, real-time, auth integration |
| **Vector Store** | Supabase Vector + pgvector | Semantic search over curriculum |
| **LLM Gateway** | Vercel AI SDK + LiteLLM | Model fallback, cost tracking |
| **Model** | Qwen 2.5 (primary), Gemini (fallback) | Thai language capability |
| **Hosting** | Vercel (web), Fly.io (MCP servers) | Low-latency ASEAN region |

---

## Data Model

### Core Tables

#### `profiles` — User Identity
```sql
CREATE TYPE user_role AS ENUM ('student', 'teacher', 'admin');
CREATE TYPE account_status AS ENUM ('pending_parental_consent', 'active', 'suspended', 'deleted');

CREATE TABLE profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id),
  email TEXT NOT NULL,
  role user_role NOT NULL DEFAULT 'student',
  status account_status NOT NULL DEFAULT 'pending_parental_consent',
  date_of_birth DATE,
  parent_email TEXT,
  locale TEXT NOT NULL DEFAULT 'th',
  school_id UUID REFERENCES schools(id),
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);
```

#### `knowledge_components` — IPST Curriculum DAG
```sql
CREATE TABLE knowledge_components (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  ipst_standard_code TEXT NOT NULL UNIQUE,
  name_th TEXT NOT NULL,
  name_en TEXT,
  grade_level INTEGER NOT NULL,
  subject TEXT NOT NULL DEFAULT 'mathematics',
  prerequisite_ids UUID[] DEFAULT '{}',
  -- BKT priors
  p_slip REAL DEFAULT 0.1,
  p_guess REAL DEFAULT 0.05,
  p_learn REAL DEFAULT 0.3,
  p_init REAL DEFAULT 0.5,
  -- Content
  lesson_template_id UUID,
  quiz_template_id UUID,
  -- Metadata
  ipst_reviewer_approved BOOLEAN DEFAULT FALSE,
  created_at TIMESTAMPTZ DEFAULT NOW()
);
```

#### `student_mastery` — BKT State
```sql
CREATE TABLE student_mastery (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id UUID NOT NULL REFERENCES profiles(id),
  kc_id UUID NOT NULL REFERENCES knowledge_components(id),
  p_mastery REAL NOT NULL DEFAULT 0.0,
  scaffolding_level INTEGER DEFAULT 3, -- 0=Atomic, 1=Narrowing, 2=Guided, 3=Challenge
  attempt_count INTEGER DEFAULT 0,
  last_attempted_at TIMESTAMPTZ,
  UNIQUE(student_id, kc_id)
);
```

#### `chat_sessions` & `chat_interactions` — Learning History
```sql
CREATE TABLE chat_sessions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id UUID NOT NULL REFERENCES profiles(id),
  kc_id UUID NOT NULL REFERENCES knowledge_components(id),
  scaffolding_level INTEGER DEFAULT 3,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  last_activity_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE chat_interactions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id UUID NOT NULL REFERENCES chat_sessions(id),
  turn_number INTEGER NOT NULL,
  student_message TEXT,
  student_message_redacted BOOLEAN DEFAULT FALSE,
  tutor_response TEXT NOT NULL,
  widget_json JSONB,
  correctness_verdict TEXT,
  scaffolding_applied TEXT,
  response_time_ms INTEGER,
  cost_usd DECIMAL(10,6),
  model_id TEXT,
  trace_id UUID,
  created_at TIMESTAMPTZ DEFAULT NOW()
);
```

#### `safety_events` — Moderation Audit
```sql
CREATE TYPE safety_severity AS ENUM ('low', 'medium', 'high', 'critical');
CREATE TYPE safety_category AS ENUM ('pii_detected', 'off_topic', 'distress', 'prompt_injection', 'other');
CREATE TYPE safety_status AS ENUM ('open', 'reviewed', 'escalated');

CREATE TABLE safety_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  interaction_id UUID REFERENCES chat_interactions(id),
  student_id UUID REFERENCES profiles(id),
  severity safety_severity NOT NULL,
  category safety_category NOT NULL,
  redacted_preview TEXT,
  status safety_status DEFAULT 'open',
  reviewer_id UUID,
  reviewed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ DEFAULT NOW()
);
```

#### `consent_records` — Legal Compliance
```sql
CREATE TYPE consent_action AS ENUM ('granted', 'revised', 'revoked', 'expired');

CREATE TABLE consent_records (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  subject_user_id UUID NOT NULL REFERENCES profiles(id),
  parent_identifier TEXT NOT NULL,
  action consent_action NOT NULL,
  scope TEXT,
  ip_address INET,
  user_agent TEXT,
  hash_chain TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW()
);
```

#### `llm_usage` — Cost Tracking
```sql
CREATE TABLE llm_usage (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  trace_id UUID NOT NULL,
  student_id UUID REFERENCES profiles(id),
  model_id TEXT NOT NULL,
  input_tokens INTEGER,
  output_tokens INTEGER,
  cost_usd DECIMAL(10,6) NOT NULL,
  endpoint TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW()
);
```

### Row-Level Security (RLS) Policies

| Table | Policy |
|-------|--------|
| `profiles` | Users see own; teachers see their students |
| `student_mastery` | Student-only access |
| `chat_sessions` | Student-only; teacher read for their class |
| `chat_interactions` | Same as sessions |
| `safety_events` | Teacher/admin read; student cannot see |
| `consent_records` | Append-only; admin read |
| `llm_usage` | Admin only |

---

## Agent Flow

### Request Flow

1. **Student sends message** → API endpoint
2. **Safety Guard** (BEFORE any pedagogical reasoning):
   - Detect PII (phone, address, government ID)
   - Detect prompt injection ("ignore previous instructions")
   - Detect distress/off-topic
   - If flagged: log to `safety_events`, return redirect response
   - If clean: pass redacted message to Supervisor
3. **Supervisor Agent**:
   - Receives: redacted message + session context
   - Retrieves: student's current P(mastery) from BKT
   - Determines: scaffolding level from P(mastery)
   - Calls: Math sub-agent tool
4. **Math Sub-Agent**:
   - Calls MCP tools: `math-validate`, `ipst-lookup`, `thai-nlp`, `pybkt-update`
   - Returns: `{ draft_response, widget_json, mastery_delta, hint }`
5. **Response Post-Processing**:
   - Scaffolding check: if level > 0, ensure NO direct answer
   - Widget rendering: attach widget_json to response
   - Stream response to client (SSE)
   - Persist: interaction, mastery update, cost
6. **Mastery Update**:
   - Update `student_mastery` table
   - Adjust scaffolding level based on correctness

### Scaffolding Logic

| P(mastery) Range | Scaffolding Level | Tutor Behavior |
|-----------------|-------------------|----------------|
| 0.00 - 0.25 | Level 3 (Challenge) | Open-ended question, minimal hints |
| 0.26 - 0.50 | Level 2 (Guided Discovery) | Guiding questions, sub-steps |
| 0.51 - 0.75 | Level 1 (Narrowing Hints) | Narrower hints, concept pointer |
| 0.76 - 1.00 | Level 0 (Atomic Steps) | Step-by-step, may show solution |

---

## Widget System

### Widget JSON Schema (v1)

```json
{
  "$schema": "kidpen.space/widget/v1",
  "type": "set-builder" | "number-line" | "venn-diagram" | "drag-drop",
  "kc_id": "uuid",
  "data": {
    "universal_set": [1, 2, 3, 4, 5, 6, 7, 8, 9, 10],
    "set_a_condition": "จำนวนคี่",
    "set_b_condition": "จำนวนที่มากกว่า 5",
    "question_th": "เซต A ∩ B มีสมาชิกอะไรบ้าง?"
  },
  "expected_answer": {
    "intersection": [7, 9]
  },
  "interaction_limit": 3,
  "submit_label_th": "ตรวจสอบคำตอบ"
}
```

### Widget Registry (Client)

```typescript
// packages/ui/src/widgets/registry.tsx
const widgetRegistry = {
  'set-builder': SetBuilderWidget,
  'number-line': NumberLineWidget,
  'venn-diagram': VennDiagramWidget,
  'drag-drop': DragDropWidget,
} as const;

function RenderWidget({ json }: { json: WidgetJSON }) {
  const Widget = widgetRegistry[json.type as keyof typeof widgetRegistry];
  return <Widget data={json.data} onSubmit={handleSubmit} onInteract={handleInteract} />;
}
```

---

## MCP Tools

| Tool | Purpose | Input | Output |
|------|---------|-------|--------|
| `math-validate` | Check answer correctness | `{ student_answer, expected_answer, kc_id }` | `{ correct: bool, feedback_th: string }` |
| `ipst-lookup` | Get KC metadata | `{ kc_id }` | `{ kc, prerequisites[], lesson_template }` |
| `pybkt-update` | Update BKT state | `{ student_id, kc_id, correct: bool }` | `{ new_p_mastery, delta, scaffolding_level }` |
| `thai-nlp/analyze` | Sentiment analysis | `{ text }` | `{ sentiment, formality, confidence }` |
| `thai-nlp/redact-pii` | Redact PII | `{ text }` | `{ redacted_text, entities_found[] }` |
| `lesson-gen/parameterize` | Generate problem | `{ template_id, seed }` | `{ problem_json, answer_key }` |

---

## MVP Scope (User Story 1)

| Component | MVP Minimum | Deferred |
|-----------|-------------|----------|
| **Auth** | Email + Google OAuth, consent gate | Teacher SSO, school rostering |
| **Chat UI** | Basic chat + SetBuilder widget | All widget types, animations |
| **Supervisor** | Hardcoded to Math agent | Multi-subject routing |
| **Math Agent** | `math-validate`, `ipst-lookup` | Full MCP tool suite |
| **pyBKT** | Simplified: P(mastery) += 0.1 on correct | Full BKT with priors |
| **Safety** | PII detection | Distress detection, prompt injection |
| **Database** | Core tables only | Analytics, cost tables |
| **PWA** | Offline caching | Background sync |

---

## Success Criteria (User Story 1)

| Criterion | Target | Measurement |
|-----------|--------|-------------|
| **SC-001** | 70% complete 6+ turn session | Chat session analytics |
| **SC-002** | Median P(mastery) +0.20 in 7 days | `student_mastery` delta |
| **SC-003** | 95% no direct answer on wrong | Sample audit |
| **SC-007** | p95 first-token ≤ 1.5s | Latency tracking |
| **SC-008** | Lighthouse Performance ≥ 85 | Lighthouse CI |
| **SC-010** | 3 lessons offline | PWA cache test |

---

## Next Steps

1. **Invoke `writing-plans` skill** to create detailed implementation plan
2. **Create feature branch**: `001-kidpen-space-mvp`
3. **Implement in slices**:
   - Slice 1: Database schema + RLS
   - Slice 2: Auth + Consent flow
   - Slice 3: Chat UI (basic)
   - Slice 4: Supervisor agent (minimal)
   - Slice 5: Math sub-agent + MCP tools
   - Slice 6: Widget registry + SetBuilder
   - Slice 7: pyBKT integration
   - Slice 8: PWA offline support
4. **Test acceptance criteria** for User Story 1
5. **Proceed to User Story 2** (Parental Consent)
