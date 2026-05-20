-- packages/db/migrations/0001_init_schema.sql
-- Initial schema for kidpen.space MVP (STRUCTURE ONLY)
-- Per spec: no RLS policies in this migration (RLS comes in 0003_rls_policies.sql).
-- Per spec: *_enc PII columns and pgcrypto helpers come in 0002_pgcrypto_pii.sql.

BEGIN;

-- -------------------------------------------------------------------
-- Extensions
-- -------------------------------------------------------------------
-- We use uuid-ossp for UUID defaults in 0001 to avoid depending on pgcrypto
-- before 0002. Later migrations may switch defaults to gen_random_uuid().
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- -------------------------------------------------------------------
-- Core tables
-- -------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS schools (
  id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
  name_th text NOT NULL,
  name_en text,
  region text,
  contact_email text,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- Mirrors auth.users; one row per Supabase user.
CREATE TABLE IF NOT EXISTS user_profiles (
  id uuid PRIMARY KEY,
  role text NOT NULL CHECK (role IN ('student', 'teacher', 'admin', 'parent')),
  school_id uuid REFERENCES schools(id) ON DELETE SET NULL,
  display_name text,
  locale text NOT NULL DEFAULT 'th',
  birth_year int,
  grade_level int,
  account_status text NOT NULL DEFAULT 'active'
    CHECK (account_status IN ('pending_parental_consent', 'active', 'suspended', 'deleted')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS user_profiles_role_idx ON user_profiles(role);
CREATE INDEX IF NOT EXISTS user_profiles_school_role_idx ON user_profiles(school_id, role);
CREATE INDEX IF NOT EXISTS user_profiles_account_status_idx ON user_profiles(account_status);

-- Append-only consent log. Insert-only enforcement + hash-chain comes later.
CREATE TABLE IF NOT EXISTS consent_records (
  id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
  subject_user_id uuid NOT NULL REFERENCES user_profiles(id) ON DELETE CASCADE,
  action text NOT NULL CHECK (action IN ('granted', 'revised', 'revoked', 'expired')),
  scope jsonb NOT NULL DEFAULT '{}'::jsonb,
  ip inet,
  user_agent text,
  prev_hash bytea,
  signature bytea,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS consent_records_subject_idx ON consent_records(subject_user_id);
CREATE INDEX IF NOT EXISTS consent_records_created_at_idx ON consent_records(created_at);

CREATE TABLE IF NOT EXISTS classes (
  id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
  school_id uuid NOT NULL REFERENCES schools(id) ON DELETE CASCADE,
  name_th text NOT NULL,
  grade_level int NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS classes_school_grade_idx ON classes(school_id, grade_level);

-- M:N teacher↔class
CREATE TABLE IF NOT EXISTS teacher_classes (
  teacher_id uuid NOT NULL REFERENCES user_profiles(id) ON DELETE CASCADE,
  class_id uuid NOT NULL REFERENCES classes(id) ON DELETE CASCADE,
  assigned_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (teacher_id, class_id)
);

CREATE INDEX IF NOT EXISTS teacher_classes_class_idx ON teacher_classes(class_id);

-- M:N student↔class
CREATE TABLE IF NOT EXISTS student_classes (
  student_id uuid NOT NULL REFERENCES user_profiles(id) ON DELETE CASCADE,
  class_id uuid NOT NULL REFERENCES classes(id) ON DELETE CASCADE,
  enrolled_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (student_id, class_id)
);

CREATE INDEX IF NOT EXISTS student_classes_class_idx ON student_classes(class_id);

-- -------------------------------------------------------------------
-- Curriculum
-- -------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS courses (
  id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
  subject text NOT NULL CHECK (subject IN ('math', 'physics', 'chem', 'bio', 'cs')),
  grade_level int NOT NULL,
  name_th text NOT NULL,
  name_en text,
  is_active boolean NOT NULL DEFAULT true
);

CREATE INDEX IF NOT EXISTS courses_subject_grade_idx ON courses(subject, grade_level);

CREATE TABLE IF NOT EXISTS knowledge_components (
  id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
  course_id uuid NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
  ipst_standard_code text NOT NULL,
  name_th text NOT NULL,
  name_en text,
  description_th text,
  description_en text,
  grade_level int NOT NULL,
  prerequisite_kc_ids uuid[] NOT NULL DEFAULT '{}'::uuid[],
  bkt_params jsonb NOT NULL DEFAULT '{"prior":0.1,"learn":0.2,"slip":0.1,"guess":0.2}'::jsonb,
  difficulty numeric(3,2) NOT NULL DEFAULT 0.50 CHECK (difficulty >= 0 AND difficulty <= 1),
  reviewer_signoff_at timestamptz,
  reviewer_user_id uuid REFERENCES user_profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT knowledge_components_ipst_nonempty CHECK (ipst_standard_code <> ''),
  CONSTRAINT knowledge_components_bkt_params_range CHECK (
    (bkt_params ? 'prior') AND (bkt_params ? 'learn') AND (bkt_params ? 'slip') AND (bkt_params ? 'guess')
    AND ((bkt_params->>'prior')::numeric BETWEEN 0 AND 1)
    AND ((bkt_params->>'learn')::numeric BETWEEN 0 AND 1)
    AND ((bkt_params->>'slip')::numeric BETWEEN 0 AND 1)
    AND ((bkt_params->>'guess')::numeric BETWEEN 0 AND 1)
  ),
  CONSTRAINT knowledge_components_prereqs_no_self CHECK (NOT (id = ANY (prerequisite_kc_ids)))
);

CREATE INDEX IF NOT EXISTS knowledge_components_course_grade_idx ON knowledge_components(course_id, grade_level);
CREATE INDEX IF NOT EXISTS knowledge_components_ipst_idx ON knowledge_components(ipst_standard_code);
CREATE INDEX IF NOT EXISTS knowledge_components_prereq_gin ON knowledge_components USING gin(prerequisite_kc_ids);

CREATE TABLE IF NOT EXISTS lesson_templates (
  id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
  kc_id uuid NOT NULL REFERENCES knowledge_components(id) ON DELETE CASCADE,
  body_md text NOT NULL,
  widget_refs jsonb NOT NULL DEFAULT '[]'::jsonb,
  version int NOT NULL DEFAULT 1
);

CREATE INDEX IF NOT EXISTS lesson_templates_kc_idx ON lesson_templates(kc_id);

CREATE TABLE IF NOT EXISTS quiz_items (
  id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
  kc_id uuid NOT NULL REFERENCES knowledge_components(id) ON DELETE CASCADE,
  template jsonb NOT NULL,
  answer_kind text NOT NULL CHECK (answer_kind IN ('numeric', 'expression', 'multiple_choice', 'set_construction')),
  answer_validator jsonb NOT NULL DEFAULT '{}'::jsonb,
  difficulty numeric(3,2) NOT NULL DEFAULT 0.50 CHECK (difficulty >= 0 AND difficulty <= 1)
);

CREATE INDEX IF NOT EXISTS quiz_items_kc_idx ON quiz_items(kc_id);

-- -------------------------------------------------------------------
-- Learner state
-- -------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS student_kc_mastery (
  id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
  student_id uuid NOT NULL REFERENCES user_profiles(id) ON DELETE CASCADE,
  kc_id uuid NOT NULL REFERENCES knowledge_components(id) ON DELETE CASCADE,
  p_mastery numeric(4,3) NOT NULL DEFAULT 0.000 CHECK (p_mastery >= 0 AND p_mastery <= 1),
  scaffolding_level text NOT NULL DEFAULT 'Guided'
    CHECK (scaffolding_level IN ('Atomic', 'Narrowing', 'Guided', 'Challenge')),
  attempts int NOT NULL DEFAULT 0,
  correct_attempts int NOT NULL DEFAULT 0,
  last_updated timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT student_kc_mastery_student_kc_unique UNIQUE (student_id, kc_id)
);

CREATE INDEX IF NOT EXISTS student_kc_mastery_student_idx ON student_kc_mastery(student_id);
CREATE INDEX IF NOT EXISTS student_kc_mastery_kc_idx ON student_kc_mastery(kc_id);

CREATE TABLE IF NOT EXISTS student_interactions (
  id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
  student_id uuid NOT NULL REFERENCES user_profiles(id) ON DELETE CASCADE,
  kc_id uuid NOT NULL REFERENCES knowledge_components(id) ON DELETE CASCADE,
  session_id uuid NOT NULL DEFAULT uuid_generate_v4(),
  trace_id text,
  student_message_redacted text,
  tutor_response_md text,
  widget_resources jsonb NOT NULL DEFAULT '[]'::jsonb,
  is_correct boolean,
  scaffolding_applied text,
  model_id text,
  tokens_in int,
  tokens_out int,
  cost_usd numeric(10,6),
  response_time_ms int,
  escalated_safety_event_id uuid,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS student_interactions_student_created_idx ON student_interactions(student_id, created_at);
CREATE INDEX IF NOT EXISTS student_interactions_kc_created_idx ON student_interactions(kc_id, created_at);
CREATE INDEX IF NOT EXISTS student_interactions_trace_idx ON student_interactions(trace_id);

CREATE TABLE IF NOT EXISTS safety_events (
  id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
  student_id uuid NOT NULL REFERENCES user_profiles(id) ON DELETE CASCADE,
  interaction_id uuid REFERENCES student_interactions(id) ON DELETE SET NULL,
  category text NOT NULL CHECK (category IN ('pii', 'prompt_injection', 'off_topic', 'distress', 'toxicity', 'other')),
  severity int NOT NULL CHECK (severity BETWEEN 1 AND 5),
  reason text,
  redacted_preview text,
  status text NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'reviewed', 'escalated')),
  reviewed_by uuid REFERENCES user_profiles(id) ON DELETE SET NULL,
  reviewed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS safety_events_student_created_idx ON safety_events(student_id, created_at);
CREATE INDEX IF NOT EXISTS safety_events_status_idx ON safety_events(status);

-- Per LLM call ledger
CREATE TABLE IF NOT EXISTS cost_usage (
  id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
  trace_id text,
  student_id uuid REFERENCES user_profiles(id) ON DELETE SET NULL,
  agent text NOT NULL,
  model_id text,
  tokens_in int,
  tokens_out int,
  cost_usd numeric(10,6) NOT NULL DEFAULT 0 CHECK (cost_usd >= 0),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS cost_usage_trace_idx ON cost_usage(trace_id);
CREATE INDEX IF NOT EXISTS cost_usage_student_created_idx ON cost_usage(student_id, created_at);

CREATE TABLE IF NOT EXISTS data_subject_requests (
  id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
  subject_user_id uuid NOT NULL REFERENCES user_profiles(id) ON DELETE CASCADE,
  kind text NOT NULL CHECK (kind IN ('export', 'delete', 'correct')),
  status text NOT NULL DEFAULT 'received' CHECK (status IN ('received', 'processing', 'fulfilled', 'rejected')),
  evidence_url text,
  created_at timestamptz NOT NULL DEFAULT now(),
  fulfilled_at timestamptz
);

CREATE INDEX IF NOT EXISTS data_subject_requests_subject_idx ON data_subject_requests(subject_user_id);
CREATE INDEX IF NOT EXISTS data_subject_requests_status_idx ON data_subject_requests(status);

CREATE TABLE IF NOT EXISTS auth_audit_log (
  id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
  actor_id uuid REFERENCES user_profiles(id) ON DELETE SET NULL,
  action text NOT NULL,
  target_id uuid,
  meta jsonb NOT NULL DEFAULT '{}'::jsonb,
  ip inet,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS auth_audit_log_actor_created_idx ON auth_audit_log(actor_id, created_at);

COMMIT;
