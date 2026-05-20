# kidpen.space MVP — คิดเป็น

**Socratic AI Tutor for Thai Secondary Students**

> **Status**: MVP Development (v0.1.0)  
> **Target**: Thai ม.2 (Grade 8) Mathematics  
> **Pedagogy**: Socratic method, never tell final answers above Atomic Steps scaffolding

---

## Quick Start

```bash
# 1. Clone and setup
git clone https://github.com/kidpen-space/kidpen-mvp.git
cd kidpen-mvp
make setup

# 2. Configure environment
cp .env.example .env
# Edit .env with your API keys

# 3. Start development
make dev

# 4. Open http://localhost:3000
```

For detailed instructions, see [quickstart.md](specs/001-kidpen-space-mvp/quickstart.md).

---

## What is kidpen.space?

kidpen.space (คิดเป็น - "to think critically") is a Socratic AI tutor designed for Thai secondary school students. It helps students learn mathematics through guided discovery rather than direct instruction.

### Key Features

- **Socratic Learning**: AI tutor asks questions, never reveals answers above student's scaffolding level
- **Thai-First**: Built for Thai students with full Thai language support
- **Mastery Tracking**: Bayesian Knowledge Tracing tracks per-concept mastery
- **Safety First**: PDPA/COPPA compliant with parental consent for minors
- **Offline-Ready**: PWA with offline support for low-connectivity areas

### Pedagogy Principles

1. **Never Tell**: The AI tutor never reveals the final answer when scaffolding level > Atomic
2. **Scaffolded Support**: Four scaffolding levels (Atomic Steps → Conceptual → Strategic → Full)
3. **Mastery-Based Progression**: Students advance when mastery threshold reached
4. **Culturally Responsive**: Thai language, IPST-aligned curriculum

---

## Project Structure

```
kidpen-mvp/
├── apps/
│   ├── web/                 # Next.js 15 + React 19 + Tailwind v4
│   └── api/                 # FastAPI (Suna v1 fork)
├── services/                # MCP services (Python)
│   ├── math-validator/
│   ├── pybkt-mastery/
│   ├── ipst-curriculum/
│   ├── thai-nlp/
│   ├── lesson-gen/
│   ├── safety-mod/
│   ├── rag-curriculum/
│   ├── analytics/
│   └── code-runner/
├── packages/
│   ├── ui/                  # Design system (tokens, components)
│   ├── shared/              # Shared types/schemas
│   ├── i18n/                # Thai + English translations
│   ├── db/                  # Database migrations + seeds
│   └── config/              # Shared lint/format configs
├── specs/                   # Feature specifications
│   └── 001-kidpen-space-mvp/
├── infra/                   # Infrastructure as Code
│   ├── terraform/
│   └── runbooks/
└── docker-compose.yml       # Local development orchestration
```

---

## Development

### Prerequisites

- Node.js ≥ 20 LTS
- Python 3.11
- pnpm ≥ 9
- Docker + Compose
- Supabase CLI

### Commands

```bash
make setup          # Full environment setup
make dev            # Start development servers
make test           # Run all tests
make lint           # Run linters
make db-up          # Start local PostgreSQL
make docker-up      # Start all Docker services
```

### Testing

```bash
pnpm test:unit      # Unit tests (Vitest + pytest)
pnpm test:e2e       # E2E tests (Playwright)
pnpm test:rls       # RLS policy tests (pgtap)
pnpm test:contract  # Contract tests (OpenAPI)
```

---

## Architecture

### Core Principles

1. **Constitution-Guided**: All development follows [Constitution](.specify/memory/constitution.md)
2. **Spec-Driven**: Changes require spec ID and failing test
3. **Safety First**: All AI requests go through Safety Guard
4. **Thai Default**: All user-facing strings in Thai + English

### Tech Stack

- **Frontend**: Next.js 15, React 19, Tailwind v4, TypeScript
- **Backend**: FastAPI, Python 3.11, Suna v1 (agent framework)
- **Database**: PostgreSQL (Supabase) with pgvector
- **Cache**: Redis 7
- **MCP Services**: 9 Python microservices
- **Infrastructure**: AWS (ECS Fargate, ALB, ElastiCache)

### MCP Services

| Service | Port | Purpose |
|---------|------|---------|
| math-validator | 7001 | SymPy-based math answer validation |
| pybkt-mastery | 7002 | Bayesian Knowledge Tracing |
| ipst-curriculum | 7003 | IPST curriculum lookup |
| thai-nlp | 7004 | Thai NLP (PyThaiNLP) |
| lesson-gen | 7005 | Lesson generation with Jinja2 |
| safety-mod | 7006 | Safety + PII redaction |
| rag-curriculum | 7007 | RAG over curriculum embeddings |
| analytics | 7008 | Teacher dashboard analytics |
| code-runner | 7009 | Code execution (Daytona) |

---

## Compliance

### Data Protection

- **PDPA** (Thailand Personal Data Protection Act)
- **COPPA** (Children's Online Privacy Protection Act)
- **GDPR** (where applicable)

### Safety Features

- Parental consent required for users under 13
- PII redaction before AI processing
- Audit logging for all admin actions
- Row-Level Security on all learner tables

---

## Documentation

- [Constitution](.specify/memory/constitution.md) - Seven core principles
- [Specification](specs/001-kidpen-space-mvp/spec.md) - Functional requirements
- [Plan](specs/001-kidpen-space-mvp/plan.md) - Implementation plan
- [Tasks](specs/001-kidpen-space-mvp/tasks.md) - Task breakdown
- [Quickstart](specs/001-kidpen-space-mvp/quickstart.md) - Local development guide
- [Data Model](specs/001-kidpen-space-mvp/data-model.md) - Database schema

---

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md) for guidelines.

### Code of Conduct

We follow the [Contributor Covenant](CODE_OF_CONDUCT.md). Please report violations to conduct@kidpen.space.

### Security

Report security vulnerabilities to security@kidpen.space. See [SECURITY.md](SECURITY.md).

---

## License

[MIT License](LICENSE)

---

## Contact

- **Website**: https://kidpen.space
- **Email**: hello@kidpen.space
- **Twitter**: @kidpen_space

**คิดเป็น** - Think critically, learn deeply.
