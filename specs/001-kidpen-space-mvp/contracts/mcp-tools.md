# MCP Tool Contracts

All MCP servers expose tools using JSON-RPC over MCP, registered with Suna's `MCPManager`. Each tool below lists `name`, `inputSchema`, `outputSchema`, and behavioral notes.

---

## `services/safety-mod`

### `safety.check`
Run safety analysis on a learner message *before* Pedagogy.

- **input**:
  ```json
  { "student_id":"uuid", "kc_id":"uuid", "text":"…", "locale":"th" }
  ```
- **output**:
  ```json
  {
    "verdict": "pass" | "flag" | "block",
    "category": "pii"|"prompt_injection"|"off_topic"|"distress"|"toxicity"|"other"|null,
    "severity": 1..5,
    "redacted_text": "…",
    "reason": "machine-readable rationale"
  }
  ```
- **notes**: combines OpenAI Moderation, Thai-PII regex, Thai blocklist, and an off-topic classifier scoped to the active KC. ALWAYS returns a `redacted_text` safe to forward.

---

## `services/math-validator`

### `math.validate_answer`
- **input**:
  ```json
  { "kc_id":"uuid", "quiz_item_id":"uuid",
    "expected": { "kind":"numeric|expression|set|mc", "value":"…" },
    "submitted": "…" }
  ```
- **output**:
  ```json
  { "is_correct": true,
    "equivalence_method": "sympy.simplify" | "exact" | "set_equal" | "mc_match",
    "feedback_hint_th": "…optional Thai sub-step prompt…" }
  ```

### `math.generate_steps`
Given a problem and a target scaffolding level, return atomic steps.

- **input**: `{ "kc_id":"uuid", "problem_template":{…}, "level":"Atomic|Narrowing|Guided|Challenge" }`
- **output**: `{ "steps":[{"prompt_th":"…","answer":"…"}] }`

---

## `services/ipst-curriculum`

### `ipst.lookup_kc`
- **input**: `{ "ipst_standard_code":"M3.A.1.2" }`
- **output**: `{ "kc_id":"uuid", "name_th":"…", "prerequisites":["uuid",…] }`

### `ipst.next_recommended_kc`
- **input**: `{ "student_id":"uuid", "current_kc_id":"uuid" }`
- **output**: `{ "kc_id":"uuid", "rationale_th":"…" }`

---

## `services/pybkt-mastery`

### `bkt.get_mastery`
- **input**: `{ "student_id":"uuid", "kc_id":"uuid" }`
- **output**: `{ "p_mastery": 0.42, "scaffolding_level":"Guided" }`

### `bkt.update`
Apply a Bayesian update for a single observation.

- **input**: `{ "student_id":"uuid", "kc_id":"uuid", "is_correct": true, "response_time_ms": 8200 }`
- **output**: `{ "p_mastery_after": 0.49, "scaffolding_level":"Guided", "delta": 0.07 }`
- **notes**: writes through to Postgres `student_kc_mastery` in the same transaction; idempotent on `(trace_id, student_id, kc_id)`.

### `bkt.recommend_difficulty`
- **input**: `{ "student_id":"uuid", "kc_id":"uuid" }`
- **output**: `{ "target_difficulty": 0.45, "scaffolding_level":"Guided" }`

---

## `services/thai-nlp`

### `thai.tokenize`
- **input**: `{ "text":"…" }`
- **output**: `{ "tokens":["…"] }`

### `thai.normalize`
- **input**: `{ "text":"…" }`
- **output**: `{ "normalized":"…" }`

---

## `services/lesson-gen`

### `lesson.generate_practice`
Parameterize a quiz_item template into a concrete problem.

- **input**: `{ "quiz_item_id":"uuid", "target_difficulty": 0.4 }`
- **output**: `{ "rendered_md":"…", "answer_validator":{…}, "widget":{…|null} }`

---

## `services/rag-curriculum`

### `rag.query`
Semantic search over IPST curriculum embeddings.

- **input**: `{ "query":"…", "kc_id":"uuid", "top_k":5 }`
- **output**: `{ "passages":[{"chunk":"…","score":0.81,"source_kc_id":"uuid"}] }`

---

## `services/code-runner` *(provisioned, idle in MVP)*

### `code.run`
Execute student code in a Daytona sandbox.

- **input**: `{ "language":"python", "source":"…", "stdin":"…" }`
- **output**: `{ "stdout":"…", "stderr":"…", "exit_code":0, "duration_ms":42 }`

---

## `services/analytics`

### `analytics.kc_aggregate`
- **input**: `{ "class_id":"uuid", "kc_ids":["uuid",…] }`
- **output**: `{ "rows":[{"student_id":"uuid","kc_id":"uuid","p_mastery":0.4,"attempts":7}] }` (RLS-respecting)

---

## Supervisor's seven tools (calling the above)

1. `route_to_math({student_message, context, urgency})` → invokes the Math sub-agent (also a Suna `AgentRunner` exposed as a tool).
2. `route_to_functional({role, student_message, context})` → assessment / curriculum mapper / teacher assistant role-router.
3. `respond_directly({text_th, ui_resources?})` — Supervisor speaks (kidpen persona only).
4. `safety_check({text})` — wraps `safety.check`.
5. `update_mastery({student_id, kc_id, is_correct, response_time_ms})` — wraps `bkt.update`.
6. `gen_ui({widget_request})` — wraps `lesson.generate_practice` and produces a `ui://` resource.
7. `escalate_to_human({reason, student_id, severity})` — opens a `safety_events` row of severity ≥ 4 for teacher/admin review.

The Supervisor's system prompt enumerates these and forbids inventing new tools.
