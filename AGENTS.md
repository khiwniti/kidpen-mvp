# AGENTS.md — Runtime Guidance for AI Coding Agents

This file is read by AI coding agents (Devin, Claude, Cursor, etc.) at the start
of every session. It complements — but never overrides — the project
[Constitution](.specify/memory/constitution.md).

<!-- SPECKIT START -->
**Active feature plan**: [specs/001-kidpen-space-mvp/plan.md](specs/001-kidpen-space-mvp/plan.md)

**Active feature spec**: [specs/001-kidpen-space-mvp/spec.md](specs/001-kidpen-space-mvp/spec.md)

**Active feature tasks**: [specs/001-kidpen-space-mvp/tasks.md](specs/001-kidpen-space-mvp/tasks.md)

When working on the kidpen.space MVP, treat the plan + spec + tasks above as
the single source of truth. The Constitution's seven principles are NON-NEGOTIABLE
and are checked in CI via the `Constitution Check` block in plan.md.
<!-- SPECKIT END -->

## Quick rules

1. **Pedagogy first**: in any learner surface, never have an agent reveal the
   final answer above the "Atomic Steps" scaffolding floor. (Constitution I)
2. **Thai default**: any new user-facing string ships with a Thai translation
   in `packages/i18n/th/<namespace>.json` and an English fallback. (Constitution II)
3. **One source of truth**: persistence goes to Postgres via Supabase; never
   reintroduce Firestore as a runtime DB. (Constitution VI)
4. **Spec-driven**: a change without a spec ID and a failing test is a bug.
   (Constitution IV)
5. **Tokens, not hex**: never paste a hex color into a learner surface; consume
   `packages/ui/tokens.css` or the Tailwind preset. (Constitution VII)
6. **Safety always first**: every learner-facing AI request goes through the
   Safety Guard before Pedagogy; both decisions are audit-logged.
   (Constitution III)

## Project layout (high-level)

See [specs/001-kidpen-space-mvp/plan.md § Project Structure](specs/001-kidpen-space-mvp/plan.md#project-structure) for the canonical tree.

## When in doubt

- Read the relevant section of `specs/001-kidpen-space-mvp/spec.md`.
- Check `specs/001-kidpen-space-mvp/research.md` for "why" decisions.
- Re-read `.specify/memory/constitution.md` and verify your change is consistent.
- Add or update a test before touching production code.

<!-- convex-ai-start -->

This project uses [Convex](https://convex.dev) as its backend.

When working on Convex code, **always read
`convex/_generated/ai/guidelines.md` first** for important guidelines on
how to correctly use Convex APIs and patterns. The file contains rules that
override what you may have learned about Convex from training data.

Convex agent skills for common tasks can be installed by running
`npx convex ai-files install`.

<!-- convex-ai-end -->
