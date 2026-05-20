# Quickstart — kidpen.space MVP (Local Dev)

> Goal: from a fresh clone, run a working chat turn end-to-end (web → API → Supervisor → Math sub-agent → MCP fleet → Postgres → SSE) in ≤ 10 minutes.

## 1. Prerequisites

| Tool | Version | Notes |
|---|---|---|
| Node.js | ≥ 20 LTS | Use `mise` or `fnm` |
| pnpm | ≥ 9 | `corepack enable` |
| Python | 3.11.x | `mise use python@3.11` |
| `uv` | latest | Python deps |
| Docker + Compose | latest | local Postgres / Redis / MCP servers |
| Daytona CLI | ≥ 0.115.0 | required for `code-runner` MCP (idle in MVP, but health-checked) |
| Supabase CLI | latest | local studio + migrations |
| `mkcert` | latest | local TLS certs |

## 2. One-command setup

```bash
make setup
# equivalent to:
# pnpm install
# uv sync --all-extras            # installs apps/api + services/* venvs
# supabase start                  # local Postgres + Studio + Realtime
# pnpm db:migrate                 # applies packages/db/migrations
# pnpm db:seed                    # loads packages/db/seeds (20 Math KCs ม.1–ม.3)
# docker compose up -d redis daytona
```

## 3. Configure env

```bash
cp .env.example .env
# minimum required:
#   SUPABASE_URL, SUPABASE_ANON_KEY, SUPABASE_SERVICE_ROLE_KEY
#   QWEN3_API_KEY            (or LiteLLM gateway key)
#   GEMINI_API_KEY           (fallback)
#   OPENAI_API_KEY           (Moderation only, not generation)
#   PYBKT_PARAMS_DEFAULT_JSON
#   MINOR_AGE_THRESHOLD=13
#   COST_CAP_DAILY_USD=0.20
#   COST_CAP_DAILY_ORG_USD=20
```

## 4. Run dev

```bash
pnpm dev
# starts (via Turborepo):
#   apps/web        next dev   on :3000
#   apps/api        uvicorn    on :8000  (FastAPI / Suna fork)
#   services/*      mcp serve  on :7001..:7009
```

Open <https://localhost:3000>. The dev banner indicates which MCPs are healthy.

## 5. Smoke test

```bash
# 1) Health
curl -k https://localhost:8000/v1/health
# 2) Sign up a test student via Studio:
open http://localhost:54323            # Supabase Studio; create user, set role=student, grade_level=8
# 3) Run the smoke playwright spec
pnpm --filter @kidpen/web test:e2e -- --grep "happy path: socratic loop"
```

The spec exercises:
1. Sign-in → consent flow → dashboard renders Math curriculum tree.
2. Open a Sets KC → chat session initializes (`POST /v1/chat/init`).
3. Send a wrong answer → SSE stream contains `text` + `mastery` (delta < 0) + `done`; tutor response contains NO final answer; widget rendered.
4. Send a right answer → `mastery.delta > 0`; scaffolding may decrease in difficulty.
5. Refresh page → session resumes with prior messages.

## 6. Common tasks

```bash
pnpm lint                  # eslint + biome + ruff
pnpm type-check            # tsc + mypy --strict
pnpm test                  # vitest + pytest
pnpm test:rls              # pgtap RLS policy suite
pnpm test:e2e              # Playwright + axe-core
pnpm test:contract         # OpenAPI + SSE schema + widget schema fixtures
pnpm bundle:check          # fail if any route > 250KB gzipped
pnpm db:reset              # drop, migrate, seed
pnpm i18n:sync             # ensure th/en parity for translation keys
```

## 7. Troubleshooting

- **`safety-mod` returns `block` for everything**: ensure `OPENAI_API_KEY` is set; in offline mode, `safety-mod` falls back to regex+blocklist (more conservative).
- **`pybkt-mastery` slow**: pyBKT model warms on first call; pre-warm by calling `bkt.get_mastery` once at boot (already done by the app's startup task).
- **SSE stream stalls**: confirm Redis is reachable (`redis-cli ping`); the stream uses Redis pub/sub.
- **RLS denies a query you expected to succeed**: run `pnpm test:rls` to see which policy fired; check the `auth_audit_log`.

## 8. What "done" looks like for the MVP

Open `specs/001-kidpen-space-mvp/tasks.md` after running `/speckit-tasks`. Every checkbox in **Phase 5 — Beta launch** ticked = MVP shipped.
