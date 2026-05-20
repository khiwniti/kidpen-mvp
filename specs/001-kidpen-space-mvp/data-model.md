# Data Model — kidpen.space MVP

**Date**: 2026-05-18 | **Spec**: [spec.md](./spec.md) | **Plan**: [plan.md](./plan.md)

Single source of truth: **PostgreSQL 15** (Supabase-managed). Extensions: `pgcrypto`, `pgvector`, `uuid-ossp`. RLS enabled on every learner table.

> Notation: `*` = primary key, `→ Table.col` = FK, `enc` = encrypted column (`pgcrypto`), `idx` = indexed.

---

## Entity overview

```
schools ──< user_profiles ──< student_classes >── classes >── teacher_classes >── user_profiles
                  │                                                │
                  ├── consent_records (append-only, parent_signed)
                  ├── student_kc_mastery >── knowledge_components >── courses
                  ├── student_interactions >── kc + safety_events + cost_usage
                  ├── data_subject_requests
                  └── auth_audit_log
knowledge_components ──< lesson_templates ──< quiz_items
knowledge_components ──< prerequisites (self-FK array)
knowledge_components ──< curriculum_embeddings (pgvector)
```

---

## Tables

### `schools`
| col | type | notes |
|---|---|---|
| `id*` | `uuid` | `gen_random_uuid()` |
| `name_th` | `text` |  |
| `name_en` | `text` |  |
| `region` | `text` | Thai region/province |
| `contact_email` | `text` |  |
| `created_at` | `timestamptz` | `default now()` |

### `user_profiles`
Mirrors `auth.users`; one row per Supabase user.

| col | type | notes |
|---|---|---|
| `id*` | `uuid` | `→ auth.users(id)` |
| `role` | `text` | enum: `student` / `teacher` / `admin` / `parent` |
| `school_id` | `uuid` | `→ schools.id`, nullable |
| `display_name` | `text` |  |
| `display_name_enc` | `bytea` | `enc` — direct identifier when collected |
| `locale` | `text` | default `'th'` |
| `birth_year` | `int` | year only; precise DOB never stored |
| `grade_level` | `int` | 7..12 (ม.1..ม.6) for students |
| `account_status` | `text` | `pending_parental_consent` / `active` / `suspended` / `deleted` |
| `parent_email_enc` | `bytea` | `enc`, nullable; only if minor |
| `created_at`,`updated_at` | `timestamptz` |  |
| **RLS** | | student: own row; teacher: students in own classes; admin: all (logged) |
| **idx** | | `(role)`, `(school_id, role)`, `(account_status)` |

### `consent_records` (append-only)
| col | type | notes |
|---|---|---|
| `id*` | `uuid` |  |
| `subject_user_id` | `uuid` | `→ user_profiles.id` |
| `actor_email_enc` | `bytea` | `enc` — parent or self |
| `action` | `text` | `granted` / `revised` / `revoked` / `expired` |
| `scope` | `jsonb` | which permissions |
| `ip` | `inet` |  |
| `user_agent` | `text` |  |
| `prev_hash` | `bytea` | hash chain to prior record (tamper-evidence) |
| `signature` | `bytea` | server HMAC over canonical fields |
| `created_at` | `timestamptz` | `default now()`, `idx` |
| **RLS** | | subject: read own; admin: read all (logged) |
| **Triggers** | | INSERT-only (no UPDATE/DELETE); compute `prev_hash` automatically |

### `classes`
| col | type | notes |
|---|---|---|
| `id*` | `uuid` |  |
| `school_id` | `uuid` | `→ schools.id` |
| `name_th` | `text` |  |
| `grade_level` | `int` |  |
| `created_at` | `timestamptz` |  |

### `teacher_classes` (M:N teacher↔class)
| col | type | notes |
|---|---|---|
| `teacher_id*` | `uuid` | `→ user_profiles.id` |
| `class_id*` | `uuid` | `→ classes.id` |
| `assigned_at` | `timestamptz` |  |

### `student_classes` (M:N student↔class)
| col | type | notes |
|---|---|---|
| `student_id*` | `uuid` | `→ user_profiles.id` |
| `class_id*` | `uuid` | `→ classes.id` |
| `enrolled_at` | `timestamptz` |  |

### `courses`
| col | type | notes |
|---|---|---|
| `id*` | `uuid` |  |
| `subject` | `text` | `math`/`physics`/`chem`/`bio`/`cs` (MVP: math only) |
| `grade_level` | `int` |  |
| `name_th`,`name_en` | `text` |  |
| `is_active` | `bool` | default `true` |

### `knowledge_components`
The core curriculum unit.

| col | type | notes |
|---|---|---|
| `id*` | `uuid` |  |
| `course_id` | `uuid` | `→ courses.id` |
| `ipst_standard_code` | `text` | **NOT NULL**, e.g. `M3.A.1.2`; `idx` |
| `name_th`,`name_en` | `text` |  |
| `description_th`,`description_en` | `text` |  |
| `grade_level` | `int` |  |
| `prerequisite_kc_ids` | `uuid[]` | DAG; CHECK no self-cycle |
| `bkt_params` | `jsonb` | `{prior, learn, slip, guess}`, all in [0,1] |
| `difficulty` | `numeric(3,2)` | 0..1 calibration parameter |
| `reviewer_signoff_at` | `timestamptz` | nullable; production deploy gate |
| `reviewer_user_id` | `uuid` | `→ user_profiles.id` |
| `created_at`,`updated_at` | `timestamptz` |  |
| **CHECK** | | `ipst_standard_code IS NOT NULL` |
| **idx** | | `(course_id, grade_level)`, `gin(prerequisite_kc_ids)` |

### `lesson_templates`
| col | type | notes |
|---|---|---|
| `id*` | `uuid` |  |
| `kc_id` | `uuid` | `→ knowledge_components.id` |
| `body_md` | `text` | Thai-first markdown |
| `widget_refs` | `jsonb` | array of `{type, schemaVersion, data}` |
| `version` | `int` |  |

### `quiz_items` (parameterized templates)
| col | type | notes |
|---|---|---|
| `id*` | `uuid` |  |
| `kc_id` | `uuid` | `→ knowledge_components.id` |
| `template` | `jsonb` | parameterized problem definition (e.g., coefficients ranges) |
| `answer_kind` | `text` | `numeric` / `expression` / `multiple_choice` / `set_construction` |
| `answer_validator` | `jsonb` | passed to `math-validator` MCP |
| `difficulty` | `numeric(3,2)` |  |

### `student_kc_mastery`
| col | type | notes |
|---|---|---|
| `id*` | `uuid` |  |
| `student_id` | `uuid` | `→ user_profiles.id` |
| `kc_id` | `uuid` | `→ knowledge_components.id` |
| `p_mastery` | `numeric(4,3)` | 0..1 |
| `scaffolding_level` | `text` | enum: `Atomic` / `Narrowing` / `Guided` / `Challenge` |
| `attempts` | `int` |  |
| `correct_attempts` | `int` |  |
| `last_updated` | `timestamptz` |  |
| **UNIQUE** | | `(student_id, kc_id)` |
| **RLS** | | student: own; teacher: students in own classes |

### `student_interactions`
| col | type | notes |
|---|---|---|
| `id*` | `uuid` |  |
| `student_id` | `uuid` |  |
| `kc_id` | `uuid` |  |
| `session_id` | `uuid` |  |
| `trace_id` | `text` | OTel trace id |
| `student_message_redacted` | `text` | post-PII-redaction |
| `tutor_response_md` | `text` |  |
| `widget_resources` | `jsonb` | array of `{uri, type, schemaVersion, data}` |
| `is_correct` | `bool` | nullable (e.g., for greetings) |
| `scaffolding_applied` | `text` |  |
| `model_id` | `text` |  |
| `tokens_in`,`tokens_out` | `int` |  |
| `cost_usd` | `numeric(10,6)` |  |
| `response_time_ms` | `int` |  |
| `created_at` | `timestamptz` |  |
| **RLS** | | student: own; teacher: NEVER raw content unless `escalated_safety_event_id IS NOT NULL` |

### `safety_events`
| col | type | notes |
|---|---|---|
| `id*` | `uuid` |  |
| `student_id` | `uuid` |  |
| `interaction_id` | `uuid` | `→ student_interactions.id` |
| `category` | `text` | `pii` / `prompt_injection` / `off_topic` / `distress` / `toxicity` / `other` |
| `severity` | `int` | 1..5 |
| `reason` | `text` | machine-generated rationale |
| `redacted_preview` | `text` |  |
| `status` | `text` | `open` / `reviewed` / `escalated` |
| `reviewed_by` | `uuid` |  |
| `reviewed_at` | `timestamptz` |  |
| `created_at` | `timestamptz` |  |

### `cost_usage` (per LLM call ledger)
| col | type | notes |
|---|---|---|
| `id*` | `uuid` |  |
| `trace_id` | `text` | `idx` |
| `student_id` | `uuid` | nullable (system calls) |
| `agent` | `text` | `supervisor` / `math` / `safety` / `mcp:<name>` |
| `model_id` | `text` |  |
| `tokens_in`,`tokens_out` | `int` |  |
| `cost_usd` | `numeric(10,6)` |  |
| `created_at` | `timestamptz` | `idx` |

### `data_subject_requests`
| col | type | notes |
|---|---|---|
| `id*` | `uuid` |  |
| `subject_user_id` | `uuid` |  |
| `kind` | `text` | `export` / `delete` / `correct` |
| `status` | `text` | `received` / `processing` / `fulfilled` / `rejected` |
| `requested_by_email_enc` | `bytea` | `enc` |
| `evidence_url` | `text` | signed Supabase Storage URL |
| `created_at`,`fulfilled_at` | `timestamptz` |  |

### `auth_audit_log`
| col | type | notes |
|---|---|---|
| `id*` | `uuid` |  |
| `actor_id` | `uuid` |  |
| `action` | `text` | `login`, `role_change`, `admin_read_pii`, … |
| `target_id` | `uuid` |  |
| `meta` | `jsonb` |  |
| `ip` | `inet` |  |
| `created_at` | `timestamptz` |  |

### `curriculum_embeddings` (pgvector)
| col | type | notes |
|---|---|---|
| `id*` | `uuid` |  |
| `kc_id` | `uuid` |  |
| `chunk` | `text` |  |
| `embedding` | `vector(1024)` | `ivfflat` |

---

## State transitions

### `user_profiles.account_status`
```
register → pending_parental_consent (if minor) → active
register → active                              (if not minor)
active → suspended    (consent revoked / admin / abuse)
suspended → active    (admin reinstate)
* → deleted           (DSR fulfilled; PII purged; row retained as anonymized audit shell)
```

### `safety_events.status`
```
open → reviewed
open → escalated → reviewed
```

### `data_subject_requests.status`
```
received → processing → fulfilled
                     ↘ rejected (with reason)
```

---

## RLS policy sketch (illustrative)

```sql
-- student_kc_mastery
ALTER TABLE student_kc_mastery ENABLE ROW LEVEL SECURITY;

CREATE POLICY mastery_student_self ON student_kc_mastery
  FOR ALL TO authenticated
  USING (student_id = auth.uid());

CREATE POLICY mastery_teacher_class ON student_kc_mastery
  FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM teacher_classes tc
      JOIN student_classes sc ON sc.class_id = tc.class_id
      WHERE tc.teacher_id = auth.uid()
        AND sc.student_id = student_kc_mastery.student_id
    )
  );

CREATE POLICY mastery_admin_audited ON student_kc_mastery
  FOR SELECT TO authenticated
  USING ( (SELECT role FROM user_profiles WHERE id = auth.uid()) = 'admin' );
```

Equivalent policies are mandatory on: `user_profiles`, `consent_records`, `student_interactions`, `safety_events`, `cost_usage`, `data_subject_requests`, `auth_audit_log`. **A migration that adds a learner table without RLS fails CI** (per Constitution III).

---

## Validation rules from requirements

| Source | Rule |
|---|---|
| FR-015 | `knowledge_components.ipst_standard_code IS NOT NULL` (DB CHECK + CI lint) |
| FR-015 | `bkt_params` has all four numeric fields in [0,1] (CHECK on JSONB shape) |
| FR-016 | `prerequisite_kc_ids` is a DAG (validated in CI by topo-sort job + DB trigger preventing self-reference) |
| FR-004 | `consent_records` is INSERT-only via grant-revoke pattern; UPDATE/DELETE revoked at role level |
| FR-006 | account suspension propagates within 5 minutes (cron sweep + SUPABASE Realtime listener) |
| FR-027 | direct identifier columns end in `_enc` and use `pgp_sym_encrypt` with key from Secrets Manager |
| FR-029 | PII redaction runs *before* `student_message_redacted` is written (enforced by API layer; DB has CHECK that the column doesn't match common PII regexes — best-effort second line) |
| FR-033 | per-student daily LLM cost cap reads from Redis hot path; written to `cost_usage` for audit |

---

## Seed plan (MVP)

Migrations `0001_init_schema.sql` … `0007_pgvector_curriculum.sql` are structural. `0008_seed_math_kcs_m1_m3.sql` seeds:

- **3 courses** (Math ม.1, ม.2, ม.3).
- **20 KCs** spanning ม.1 algebra (number sense, integers, fractions, ratios) → ม.2 (linear equations, sets, basic stats) → ม.3 (quadratics, exponents, basic geometry).
- For each KC: prerequisites, BKT priors `{prior:0.1, learn:0.2, slip:0.1, guess:0.2}` (tuned per KC), 1+ lesson template, 2+ quiz items, reviewer-signoff column populated by a known seed reviewer user.
- Embeddings populated by a one-shot job using `sentence-transformers/paraphrase-multilingual-mpnet-base-v2`.

---

This data model satisfies all FR-001 through FR-041 entity-relevant requirements. Concrete DDL ships in `packages/db/migrations/` per the Tasks plan.
