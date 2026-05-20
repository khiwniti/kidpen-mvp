# SSE Event Schema — `/v1/chat/stream`

The chat endpoint streams **Server-Sent Events** (`Content-Type: text/event-stream`). Reconnection is supported via the `Last-Event-ID` request header; the server replays from that id (deduplicated by `id`).

## Frame envelope

```
id: <ULID, monotonically increasing within session>
event: <type>            // text | widget | mastery | safety | done | error
data: <JSON payload>
```

The JSON payload schemas below are the source of truth. Every payload includes a top-level `trace_id` so the client can correlate to backend telemetry.

---

## Event types

### `text`
Incremental tutor message in Thai (default) or English.

```json
{
  "trace_id": "0HMVRJN5...",
  "session_id": "uuid",
  "kc_id": "uuid",
  "delta_md": "ลองคิดดูสิว่า…",
  "is_final": false
}
```

- The client appends `delta_md` to the live tutor bubble.
- The last `text` frame for a turn carries `is_final: true`.

---

### `widget`
A Generative-UI resource emitted by the Pedagogy/Gen-UI agent.

```json
{
  "trace_id": "...",
  "uri": "ui://kidpen/SetBuilder/8c9c…",
  "type": "SetBuilder",
  "schema_version": 1,
  "mime_type": "application/json;profile=kidpen-widget+v1",
  "data": {
    "options": [1, 2, 3, 4, 5, 6],
    "target_set_size": 3,
    "prompt_th": "เลือกตัวเลขที่อยู่ในเซต A ∩ B"
  }
}
```

- Client looks up `type` (+ `schema_version`) in `packages/ui/widgets/registry.ts` and renders that React component with `data` as props.
- Unknown widget types render a graceful Thai fallback ("ครูกำลังเตรียมเครื่องมืออยู่").

---

### `mastery`
Persisted mastery delta for the active (student, KC).

```json
{
  "trace_id": "...",
  "kc_id": "uuid",
  "p_mastery": 0.42,
  "scaffolding_level": "Guided",
  "delta": 0.07,
  "is_correct": true
}
```

---

### `safety`
The Safety Guard intercepted the turn. Pedagogy did NOT run.

```json
{
  "trace_id": "...",
  "category": "off_topic",
  "severity": 2,
  "message_md": "ตอนนี้เราคุยเรื่องเซตกันก่อนนะ ลองคิดดูสิว่า…"
}
```

- `text`/`widget`/`mastery` events MUST NOT appear in the same turn after a `safety` event.

---

### `done`
End of the turn (always sent).

```json
{
  "trace_id": "...",
  "session_id": "uuid",
  "tokens_in": 312,
  "tokens_out": 188,
  "cost_usd": 0.0021
}
```

---

### `error`
A degraded-mode error the client should show to the learner in Thai.

```json
{
  "trace_id": "...",
  "code": "model_timeout",
  "message_th": "ครูยังตื่นไม่ค่อยทัน, ลองอีกครั้งใน 1 นาทีนะ",
  "retry_after_s": 60
}
```

Stack traces, raw upstream errors, and English-only messages MUST NOT appear in this frame.

---

## Ordering & guarantees

- Within a turn, frames are delivered in the order: zero or more `text` → optional `widget` (zero or more) → optional `mastery` → exactly one `done` (terminal). On Safety Guard intervention: `safety` → `done`. On error: `error` → `done`.
- Idempotent retries: clients may include `idempotency_key` on `/v1/chat/stream`; the server replays the original event sequence rather than re-running the agents.
- Heartbeats: a comment line `: keepalive` is sent every 15 s while a turn is in flight.
