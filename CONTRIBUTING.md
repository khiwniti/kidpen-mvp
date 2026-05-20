# Contributing to kidpen.space MVP

Thank you for your interest in contributing to kidpen.space! This document provides guidelines for contributing.

## Getting Started

1. Fork the repository
2. Clone your fork: `git clone https://github.com/your-username/kidpen-mvp.git`
3. Install dependencies: `pnpm install`
4. Set up environment: `cp .env.example .env` and fill in values
5. Run development: `pnpm dev`

## Development Workflow

### Branch Naming
- `feature/US1-chat-interface` - new feature
- `fix/RLS-policy-bug` - bug fix
- `docs/update-quickstart` - documentation
- `refactor/agent-prompt` - refactoring

### Commit Messages
We use [Conventional Commits](https://www.conventionalcommits.org/):

```
feat: add Socratic guardrail to Supervisor agent
fix: correct RLS policy for teacher class access
docs: update quickstart with Docker instructions
refactor: extract widget registry into separate module
test: add pgtap tests for consent audit trail
```

### Pull Request Process

1. **Create a branch** from `develop`
2. **Make your changes** following our [Constitution](.specify/memory/constitution.md)
3. **Write tests** (Constitution Principle IV)
4. **Run checks**:
   ```bash
   pnpm lint
   pnpm type-check
   pnpm test
   pnpm test:rls
   ```
5. **Update documentation** if needed
6. **Submit PR** with clear description
7. **Code review** - at least one approval required
8. **Merge** when all checks pass

## Code Style

### TypeScript/JavaScript
- Follow ESLint + Biome rules
- Use TypeScript strict mode
- No `any` types without justification

### Python
- Follow Ruff rules
- Use MyPy strict mode
- Type hints required

### CSS/Styling
- Use design tokens from `packages/ui/tokens.css`
- No hex colors in component code (Constitution VII)
- Follow Tailwind v4 conventions

## Testing

### Unit Tests
```bash
pnpm test:unit
```

### Contract Tests
```bash
pnpm test:contract
```

### RLS Tests
```bash
pnpm test:rls
```

### E2E Tests
```bash
pnpm test:e2e
```

## Architecture Principles

1. **Pedagogy First**: Never reveal final answers above Atomic Steps scaffolding
2. **Thai Default**: All user-facing strings include Thai translations
3. **Safety Always**: All AI requests go through Safety Guard
4. **Spec-Driven**: Changes require spec ID and failing test
5. **One Source of Truth**: Postgres via Supabase (no Firestore)

## Documentation

- Update `README.md` for major changes
- Add JSDoc/Python docstrings
- Update `specs/` for feature changes
- Keep `AGENTS.md` current

## Questions?

- Check existing [issues](https://github.com/kidpen-space/kidpen-mvp/issues)
- Read the [Constitution](.specify/memory/constitution.md)
- Ask in discussions

## License

By contributing, you agree that your contributions will be licensed under the project's license.
