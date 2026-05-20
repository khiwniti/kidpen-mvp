# kidpen.space MVP — Slice 1: Database Schema & RLS Implementation Plan

> **For agentic workers:** Use `superpowers:subagent-driven-development` to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Create the core database schema with Row-Level Security (RLS) policies for multi-tenant isolation.

**Architecture:** PostgreSQL via Supabase with auth.users extension. All tables use UUID primary keys. RLS enforced on every table with policies matching user roles.

**Tech Stack:** Supabase PostgreSQL, Supabase Auth, SQL migrations, `supabase db` CLI.

---

## File Structure

| File | Purpose |
|------|---------|
| `supabase/migrations/0001_initial_schema.sql` | Core tables: profiles, knowledge_components, student_mastery |
| `supabase/migrations/0002_chat_history.sql` | chat_sessions, chat_interactions |
| `supabase/migrations/0003_safety_consent.sql` | safety_events, consent_records |
| `supabase/migrations/0004_cost_tracking.sql` | llm_usage table |
| `supabase/migrations/0005_rls_policies.sql` | RLS policies for all tables |
| `packages/db/src/schema.ts` | TypeScript types for database |
| `packages/db/src/index.ts` | Database client exports |

---

### Task 1: Set up Supabase migration infrastructure

**Files:**
- Create: `supabase/migrations/.gitkeep`
- Modify: `supabase/config.toml` (if exists)
- Test: `supabase/migrations/` directory structure

- [ ] **Step 1: Verify Supabase CLI is available**
```bash
supabase --version
```
Expected: Version number (e.g., `2.81.3`)

- [ ] **Step 2: Initialize Supabase if not already done**
```bash
cd /teamspace/studios/this_studio/kidpen-mvp
supabase init
```
Expected: `supabase/config.toml` created

- [ ] **Step 3: Create migrations directory structure**
```bash
mkdir -p supabase/migrations
```
Expected: Directory exists

- [ ] **Step 4: Commit migration scaffold**
```bash
git add supabase/migrations/.gitkeep
git commit -m "chore: initialize Supabase migrations directory"
```

---

### Task 2: Create `profiles` table and types

**Files:**
- Create: `supabase/migrations/0001_initial_schema.sql`
- Test: `supabase db reset` + `psql` verification

- [ ] **Step 1: Write migration for user_role and account_status types**
```sql
-- supabase/migrations/0001_initial_schema.sql

-- User role enum
CREATE TYPE user_role AS ENUM ('student', 'teacher', 'admin');

-- Account status enum
CREATE TYPE account_status AS ENUM ('pending_parental_consent', 'active', 'suspended', 'deleted');

-- Profiles table (extends auth.users)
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

-- Index for email lookups
CREATE INDEX idx_profiles_email ON profiles(email);

-- Trigger for updated_at
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER update_profiles_updated_at
  BEFORE UPDATE ON profiles
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at_column();
```

- [ ] **Step 2: Apply migration to local database**
```bash
supabase db reset
```
Expected: Database reset with new schema

- [ ] **Step 3: Verify table creation**
```bash
supabase db query "SELECT table_name FROM information_schema.tables WHERE table_schema = 'public';"
```
Expected: `profiles` listed

- [ ] **Step 4: Commit migration**
```bash
git add supabase/migrations/0001_initial_schema.sql
git commit -m "feat: add profiles table with user_role and account_status types"
```

---

### Task 3: Create `knowledge_components` table

**Files:**
- Modify: `supabase/migrations/0001_initial_schema.sql` (append)
- Test: `supabase db reset` + insert test data

- [ ] **Step 1: Add knowledge_components table to migration**
```sql
-- Knowledge Components (IPST-aligned curriculum)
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
  -- Content references
  lesson_template_id UUID,
  quiz_template_id UUID,
  -- Metadata
  ipst_reviewer_approved BOOLEAN DEFAULT FALSE,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Index for IPST code lookups
CREATE INDEX idx_kc_ipst_code ON knowledge_components(ipst_standard_code);

-- Index for grade/subject filtering
CREATE INDEX idx_kc_grade_subject ON knowledge_components(grade_level, subject);
```

- [ ] **Step 2: Insert seed data for Sets curriculum (ม.2 Math)**
```sql
-- Seed: Introduction to Sets (เซต) - ม.2
INSERT INTO knowledge_components (ipst_standard_code, name_th, name_en, grade_level, subject, prerequisite_ids, p_slip, p_guess, p_learn, p_init)
VALUES 
  ('M2-A-001', 'ความรู้เบื้องต้นเกี่ยวกับเซต', 'Introduction to Sets', 8, 'mathematics', '{}', 0.1, 0.05, 0.3, 0.5),
  ('M2-A-002', 'ยูเนียนและอินเตอร์เซกชัน', 'Union and Intersection', 8, 'mathematics', ARRAY[(SELECT id FROM knowledge_components WHERE ipst_standard_code = 'M2-A-001')], 0.1, 0.05, 0.3, 0.5),
  ('M2-A-003', 'แผนภาพเวนน์', 'Venn Diagrams', 8, 'mathematics', ARRAY[(SELECT id FROM knowledge_components WHERE ipst_standard_code = 'M2-A-002')], 0.1, 0.05, 0.3, 0.5);
```

- [ ] **Step 3: Apply and verify**
```bash
supabase db reset
supabase db query "SELECT ipst_standard_code, name_th FROM knowledge_components;"
```
Expected: 3 rows with Thai names

- [ ] **Step 4: Commit**
```bash
git add supabase/migrations/0001_initial_schema.sql
git commit -m "feat: add knowledge_components table with Sets curriculum seed data"
```

---

### Task 4: Create `student_mastery` table

**Files:**
- Create: `supabase/migrations/0002_student_mastery.sql`
- Test: Insert/update mastery records

- [ ] **Step 1: Write migration for student_mastery**
```sql
-- supabase/migrations/0002_student_mastery.sql

-- Student Mastery (BKT state per student-KC pair)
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

-- Index for student lookups
CREATE INDEX idx_mastery_student ON student_mastery(student_id);

-- Index for KC lookups (teacher dashboard)
CREATE INDEX idx_mastery_kc ON student_mastery(kc_id);

-- Composite index for student+KC queries
CREATE INDEX idx_mastery_student_kc ON student_mastery(student_id, kc_id);
```

- [ ] **Step 2: Apply migration**
```bash
supabase db reset
```

- [ ] **Step 3: Test mastery record creation**
```bash
supabase db query "INSERT INTO student_mastery (student_id, kc_id, p_mastery) VALUES ('00000000-0000-0000-0000-000000000001', (SELECT id FROM knowledge_components WHERE ipst_standard_code = 'M2-A-001'), 0.5);"
```

- [ ] **Step 4: Commit**
```bash
git add supabase/migrations/0002_student_mastery.sql
git commit -m "feat: add student_mastery table for BKT tracking"
```

---

### Task 5: Create `chat_sessions` and `chat_interactions` tables

**Files:**
- Create: `supabase/migrations/0003_chat_history.sql`
- Test: Session creation, interaction logging

- [ ] **Step 1: Write migration for chat history**
```sql
-- supabase/migrations/0003_chat_history.sql

-- Chat Sessions (one per student-KC pair)
CREATE TABLE chat_sessions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id UUID NOT NULL REFERENCES profiles(id),
  kc_id UUID NOT NULL REFERENCES knowledge_components(id),
  scaffolding_level INTEGER DEFAULT 3,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  last_activity_at TIMESTAMPTZ DEFAULT NOW()
);

-- Chat Interactions (full audit trail)
CREATE TABLE chat_interactions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id UUID NOT NULL REFERENCES chat_sessions(id) ON DELETE CASCADE,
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

-- Indexes for session lookups
CREATE INDEX idx_sessions_student ON chat_sessions(student_id);
CREATE INDEX idx_sessions_kc ON chat_sessions(kc_id);
CREATE INDEX idx_interactions_session ON chat_interactions(session_id);
CREATE INDEX idx_interactions_created ON chat_interactions(created_at);
```

- [ ] **Step 2: Apply and test**
```bash
supabase db reset
supabase db query "SELECT COUNT(*) FROM chat_sessions;"
```
Expected: 0 (empty table)

- [ ] **Step 3: Commit**
```bash
git add supabase/migrations/0003_chat_history.sql
git commit -m "feat: add chat_sessions and chat_interactions tables"
```

---

### Task 6: Create `safety_events` and `consent_records` tables

**Files:**
- Create: `supabase/migrations/0004_safety_consent.sql`
- Test: Event logging, consent audit trail

- [ ] **Step 1: Write migration for safety and consent**
```sql
-- supabase/migrations/0004_safety_consent.sql

-- Safety event severity
CREATE TYPE safety_severity AS ENUM ('low', 'medium', 'high', 'critical');

-- Safety event category
CREATE TYPE safety_category AS ENUM ('pii_detected', 'off_topic', 'distress', 'prompt_injection', 'other');

-- Safety event status
CREATE TYPE safety_status AS ENUM ('open', 'reviewed', 'escalated');

-- Safety Events (moderation audit trail)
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

-- Consent actions
CREATE TYPE consent_action AS ENUM ('granted', 'revised', 'revoked', 'expired');

-- Consent Records (tamper-evident audit)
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

-- Indexes
CREATE INDEX idx_safety_student ON safety_events(student_id);
CREATE INDEX idx_safety_status ON safety_events(status);
CREATE INDEX idx_consent_subject ON consent_records(subject_user_id);
```

- [ ] **Step 2: Apply and test**
```bash
supabase db reset
supabase db query "SELECT COUNT(*) FROM consent_records;"
```

- [ ] **Step 3: Commit**
```bash
git add supabase/migrations/0004_safety_consent.sql
git commit -m "feat: add safety_events and consent_records tables"
```

---

### Task 7: Create `llm_usage` table for cost tracking

**Files:**
- Create: `supabase/migrations/0005_cost_tracking.sql`
- Test: Cost record insertion

- [ ] **Step 1: Write migration for LLM usage tracking**
```sql
-- supabase/migrations/0005_cost_tracking.sql

-- LLM Usage (cost tracking per call)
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

-- Indexes for cost queries
CREATE INDEX idx_llm_usage_student ON llm_usage(student_id);
CREATE INDEX idx_llm_usage_created ON llm_usage(created_at);
CREATE INDEX idx_llm_usage_trace ON llm_usage(trace_id);
```

- [ ] **Step 2: Apply and test**
```bash
supabase db reset
```

- [ ] **Step 3: Commit**
```bash
git add supabase/migrations/0005_cost_tracking.sql
git commit -m "feat: add llm_usage table for cost tracking"
```

---

### Task 8: Create RLS policies for all tables

**Files:**
- Create: `supabase/migrations/0006_rls_policies.sql`
- Test: RLS policy enforcement

- [ ] **Step 1: Enable RLS on all tables**
```sql
-- supabase/migrations/0006_rls_policies.sql

-- Enable RLS on all tables
ALTER TABLE profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE knowledge_components ENABLE ROW LEVEL SECURITY;
ALTER TABLE student_mastery ENABLE ROW LEVEL SECURITY;
ALTER TABLE chat_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE chat_interactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE safety_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE consent_records ENABLE ROW LEVEL SECURITY;
ALTER TABLE llm_usage ENABLE ROW LEVEL SECURITY;
```

- [ ] **Step 2: Add policies for profiles table**
```sql
-- Profiles: Users can see their own profile
CREATE POLICY "Users can view own profile"
  ON profiles FOR SELECT
  USING (auth.uid() = id);

-- Profiles: Users can update their own profile
CREATE POLICY "Users can update own profile"
  ON profiles FOR UPDATE
  USING (auth.uid() = id);

-- Teachers can view their students' profiles (via school association)
CREATE POLICY "Teachers can view student profiles"
  ON profiles FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM schools 
      WHERE schools.id = profiles.school_id 
      AND schools.teacher_id = auth.uid()
    )
  );
```

- [ ] **Step 3: Add policies for student_mastery table**
```sql
-- Student Mastery: Students can view their own mastery
CREATE POLICY "Students can view own mastery"
  ON student_mastery FOR SELECT
  USING (student_id = auth.uid());

-- Student Mastery: Students can insert/update their own mastery
CREATE POLICY "Students can insert own mastery"
  ON student_mastery FOR INSERT
  WITH CHECK (student_id = auth.uid());

CREATE POLICY "Students can update own mastery"
  ON student_mastery FOR UPDATE
  USING (student_id = auth.uid());

-- Teachers can view their students' mastery
CREATE POLICY "Teachers can view student mastery"
  ON student_mastery FOR SELECT
  USING (
    student_id IN (
      SELECT id FROM profiles 
      WHERE school_id IN (
        SELECT id FROM schools WHERE teacher_id = auth.uid()
      )
    )
  );
```

- [ ] **Step 4: Add policies for chat_sessions and chat_interactions**
```sql
-- Chat Sessions: Students can view their own sessions
CREATE POLICY "Students can view own sessions"
  ON chat_sessions FOR SELECT
  USING (student_id = auth.uid());

CREATE POLICY "Students can insert own sessions"
  ON chat_sessions FOR INSERT
  WITH CHECK (student_id = auth.uid());

CREATE POLICY "Students can update own sessions"
  ON chat_sessions FOR UPDATE
  USING (student_id = auth.uid());

-- Chat Interactions: Same pattern
CREATE POLICY "Students can view own interactions"
  ON chat_interactions FOR SELECT
  USING (
    session_id IN (
      SELECT id FROM chat_sessions WHERE student_id = auth.uid()
    )
  );

CREATE POLICY "Students can insert own interactions"
  ON chat_interactions FOR INSERT
  WITH CHECK (
    session_id IN (
      SELECT id FROM chat_sessions WHERE student_id = auth.uid()
    )
  );
```

- [ ] **Step 5: Add policies for safety_events**
```sql
-- Safety Events: Students cannot view (no SELECT policy)
-- Safety Events: System can insert (via service role)
CREATE POLICY "System can insert safety events"
  ON safety_events FOR INSERT
  WITH CHECK (true);

-- Teachers can view safety events for their students
CREATE POLICY "Teachers can view student safety events"
  ON safety_events FOR SELECT
  USING (
    student_id IN (
      SELECT id FROM profiles 
      WHERE school_id IN (
        SELECT id FROM schools WHERE teacher_id = auth.uid()
      )
    )
  );

-- Admins can view all
CREATE POLICY "Admins can view all safety events"
  ON safety_events FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM profiles 
      WHERE id = auth.uid() AND role = 'admin'
    )
  );
```

- [ ] **Step 6: Add policies for consent_records**
```sql
-- Consent Records: Append-only (INSERT only)
CREATE POLICY "System can insert consent records"
  ON consent_records FOR INSERT
  WITH CHECK (true);

-- Users can view their own consent records
CREATE POLICY "Users can view own consent records"
  ON consent_records FOR SELECT
  USING (subject_user_id = auth.uid());

-- Parents can view their child's consent records
CREATE POLICY "Parents can view child consent records"
  ON consent_records FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM profiles 
      WHERE id = auth.uid() 
      AND parent_email = profiles.parent_email
    )
  );
```

- [ ] **Step 7: Add policies for llm_usage**
```sql
-- LLM Usage: Admin only
CREATE POLICY "Admins can view llm usage"
  ON llm_usage FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM profiles 
      WHERE id = auth.uid() AND role = 'admin'
    )
  );

-- System can insert
CREATE POLICY "System can insert llm usage"
  ON llm_usage FOR INSERT
  WITH CHECK (true);
```

- [ ] **Step 8: Apply and test RLS**
```bash
supabase db reset
supabase db query "SELECT schemaname, tablename, policyname FROM pg_policies WHERE schemaname = 'public';"
```
Expected: List of all policies

- [ ] **Step 9: Commit**
```bash
git add supabase/migrations/0006_rls_policies.sql
git commit -m "feat: add RLS policies for all tables"
```

---

### Task 9: Generate TypeScript types from schema

**Files:**
- Create: `packages/db/src/schema.ts`
- Create: `packages/db/src/index.ts`
- Test: Type imports in application

- [ ] **Step 1: Run Supabase type generation**
```bash
cd /teamspace/studios/this_studio/kidpen-mvp
supabase gen types typescript --local > packages/db/src/schema.ts
```
Expected: TypeScript types generated

- [ ] **Step 2: Create database client index**
```typescript
// packages/db/src/index.ts
import { createClient } from '@supabase/supabase-js';
import type { Database } from './schema';

export type { Database } from './schema';

export function createDbClient() {
  if (!process.env.NEXT_PUBLIC_SUPABASE_URL) {
    throw new Error('Missing NEXT_PUBLIC_SUPABASE_URL');
  }
  if (!process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY) {
    throw new Error('Missing NEXT_PUBLIC_SUPABASE_ANON_KEY');
  }

  return createClient<Database>(
    process.env.NEXT_PUBLIC_SUPABASE_URL,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
  );
}

// Re-export types
export type { 
  profiles, 
  knowledge_components, 
  student_mastery,
  chat_sessions,
  chat_interactions,
  safety_events,
  consent_records,
  llm_usage
} from './schema';
```

- [ ] **Step 3: Verify types compile**
```bash
cd packages/db
pnpm type-check
```
Expected: No errors

- [ ] **Step 4: Commit**
```bash
git add packages/db/src/schema.ts packages/db/src/index.ts
git commit -m "feat: generate TypeScript types from Supabase schema"
```

---

### Task 10: Test RLS policies

**Files:**
- Create: `packages/db/test/rls.test.ts`
- Test: Policy enforcement

- [ ] **Step 1: Write RLS test for student_mastery**
```typescript
// packages/db/test/rls.test.ts
import { describe, it, expect, beforeAll } from 'vitest';
import { createClient } from '@supabase/supabase-js';

describe('RLS Policies', () => {
  let supabase;

  beforeAll(() => {
    supabase = createClient(
      process.env.TEST_SUPABASE_URL!,
      process.env.TEST_SUPABASE_ANON_KEY!
    );
  });

  it('students can only view their own mastery', async () => {
    // Sign in as student1
    await supabase.auth.signInWithPassword({
      email: 'student1@test.com',
      password: 'testpassword',
    });

    // Try to view own mastery - should work
    const { data: ownMastery } = await supabase
      .from('student_mastery')
      .select('*')
      .eq('student_id', auth.uid());
    
    expect(ownMastery).toBeDefined();

    // Try to view another student's mastery - should return empty
    const { data: otherMastery } = await supabase
      .from('student_mastery')
      .select('*')
      .eq('student_id', 'other-student-uuid');
    
    expect(otherMastery).toEqual([]);
  });
});
```

- [ ] **Step 2: Run RLS tests**
```bash
pnpm test:rls
```
Expected: All tests pass

- [ ] **Step 3: Commit**
```bash
git add packages/db/test/rls.test.ts
git commit -m "test: add RLS policy tests"
```

---

## Self-Review Checklist

- [ ] **Spec coverage:** All tables from design spec are implemented
- [ ] **No placeholders:** All migrations have complete SQL
- [ ] **Type consistency:** TypeScript types match SQL schema
- [ ] **RLS complete:** Every table has appropriate policies
- [ ] **Seed data:** Initial curriculum data present for testing

---

## Next Steps

After this slice:
1. Slice 2: Auth + Consent flow
2. Slice 3: Chat UI (basic)
3. Slice 4: Supervisor agent
4. Slice 5: Math sub-agent + MCP tools
