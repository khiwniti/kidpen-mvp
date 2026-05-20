# Ecosystem blueprint for Thailand's Brilliant.org alternative

**No Thai platform currently offers interactive, problem-solving-based STEM learning — every existing option relies on passive video lectures or static content repositories.** This represents a massive opportunity: Thailand's PISA math score hit a historic low of **394** (vs. OECD average 472), only **32%** of students reach basic math proficiency, and **64% of primary schools are critically short of teachers**. Meanwhile, **91% internet penetration** and **86% student smartphone access** make a mobile-first, AI-augmented interactive platform both viable and urgently needed. This blueprint details the complete technology ecosystem to build it.

---

## Thailand's education crisis demands a new approach

Thailand's STEM education challenges are severe and worsening. The 2022 PISA results (released December 2023) show **math at 394, reading at 379, and science at 409** — all historic lows, continuing a decline since 2012. The math score dropped 25 points from 2018 alone, equivalent to roughly three-quarters of a year of lost learning. Only **1% of Thai students are top math performers** compared to 9% across the OECD.

The root causes are structural. An estimated **84% of secondary math teachers, 86% of biology teachers, and 71% of physics teachers scored below passing** on subject knowledge assessments. Rural schools face the worst shortages — roughly **50,000 additional teachers are needed nationwide**. The national curriculum (Basic Education Core Curriculum B.E. 2551) has remained essentially unchanged for 17 years, and classroom instruction overwhelmingly emphasizes rote memorization over conceptual understanding.

Existing Thai ed-tech platforms fail to bridge this gap. **DLTV** broadcasts one-way satellite TV to 17,000 schools with zero interactivity. **Thai MOOC** targets university students, not grades 7–12. **StartDee** offers video lessons but charges 250–500 THB/month and provides no interactive problem-solving. **TruePlookpanya** is a content repository, not a learning platform. **IPST Learning Space** has the right curriculum scope but delivers static documents through a dated interface. The gap is clear: **no Thai platform implements the active, guided-discovery pedagogy** that Brilliant.org has proven works.

Thailand's digital infrastructure, however, is ready. Average mobile download speeds reach **101.6 Mbps** in urban areas, the government's Net Pracharat project has brought fiber to **24,700 rural villages**, and 5G coverage reaches 95% of the population. The platform must be mobile-first (most students access internet via smartphone), fully Thai-language (English proficiency is very low), and offline-capable for areas with intermittent connectivity.

---

## What makes Brilliant.org's model worth replicating

Brilliant.org has **10+ million registered users** learning through a model that is fundamentally different from any Thai platform. Understanding its architecture and pedagogy is essential for building an effective clone.

Brilliant's core innovation is **constructivist, active learning with zero video lectures**. Every lesson is interactive — students encounter problems before being taught procedures, manipulate visual elements, and build intuition through hands-on exploration. Each lesson focuses on a single concept, starting with the simplest version to minimize cognitive load, then scaffolding upward. Instant, custom feedback explains not just whether an answer is right but *why*, and positive messaging around mistakes encourages risk-taking. Practice sets deliberately remove scaffolding, change contexts between lesson and practice (testing transfer, not memorization), and mix problems from different concepts. The platform implements **spaced repetition** for weak areas, automaticity measurement (tracking both accuracy and speed), and adaptive difficulty powered by Bayesian Knowledge Tracing, ML recommender systems, and NLP.

Technically, Brilliant runs on **Python/Django + Vue.js** with **PostgreSQL, Redis, and Memcached**, hosted on **AWS** with Cloudflare CDN. Interactive animations use **Rive** (state-machine-driven, cross-platform, smaller than Lottie), mathematical notation renders via **MathJax**, and data visualizations use **D3.js**. Their gamification is deliberately restrained — streaks, XP, leagues, and levels exist but are designed to avoid over-gamification that distracts from learning content. A mascot character (Koji) drives engagement through notifications. Performance engineering is obsessive: "every 30ms we shave off loading times makes a difference in how much people learn."

Since January 2025, Brilliant has used **AI to generate approximately 90% of the technical implementation** of problems while humans handle 100% of creative direction, learning objectives, and progression design. Their key insight: making game engine APIs "LLM-friendly" matters more than upgrading to newer models — they achieved a 0% to 93% success rate on gear puzzles in 48 hours by redesigning representations, not switching models. Every AI-generated problem undergoes multiple rounds of human review.

---

## Recommended tech stack and architecture

The platform requires a custom-built application rather than an existing LMS, because no open-source LMS natively supports Brilliant-style interactive problem-solving. However, specific open-source projects provide critical foundations for specific subsystems.

### Frontend: Next.js with PWA

**Next.js (React)** is the recommended frontend framework for its SSR/SSG/ISR capabilities, massive ecosystem, and proven track record in education platforms. The React ecosystem provides the richest set of interactive math libraries (Mafs, JSXGraph wrappers, GeoGebra embeds). Implement as a **Progressive Web App** using Workbox for Service Worker management, IndexedDB for offline student progress storage, and Background Sync API for reconnection. Pre-cache the next 3 lessons in each student's learning path. Target under 500MB total cached content per student through aggressive compression.

**SvelteKit** is the strongest alternative if mobile performance on low-end devices proves critical — it compiles to vanilla JavaScript with no runtime overhead, producing the smallest bundles and fastest Speed Index in benchmarks.

### Backend: FastAPI + Node.js hybrid

Use **FastAPI (Python)** for the adaptive learning engine and AI services, providing direct access to the ML ecosystem (PyTorch, scikit-learn, LangChain, pyBKT). Use **Node.js** for the API gateway, real-time WebSocket features, and general application logic. This hybrid mirrors successful edtech architectures where Python handles intelligence and JavaScript handles interactivity.

### Database and caching layer

**PostgreSQL** serves as the primary database for structured student data, with **JSONB columns** for flexible content storage. Extend with **TimescaleDB** for time-series learning analytics (timestamped events like quiz attempts, time-on-task, mastery changes). Use **Redis Sorted Sets** for real-time leaderboards with O(log n) rank lookups across millions of users, plus session caching and pub/sub for real-time features.

### Content management and authentication

**Directus** is the recommended headless CMS — it wraps existing PostgreSQL schemas, auto-generates REST + GraphQL APIs, provides field-level RBAC (free), native i18n for Thai content, and a visual automation builder. For authentication, **SuperTokens** offers free self-hosted modern auth with native Next.js support, email/password + social + passwordless + MFA, without the operational complexity of Keycloak.

### Interactive content libraries

The interactive layer is the platform's core differentiator. Build a React component library using these open-source foundations:

| Library | Role | Why it wins |
|---------|------|-------------|
| **JSXGraph** | Interactive geometry, function plotting | No dependencies, LGPL/MIT, multi-touch, works everywhere |
| **Mafs** | React math visualization components | Opinionated React components for coordinate planes, plots, vectors |
| **KaTeX** | Math equation rendering | Fastest renderer, synchronous, no page reflows |
| **p5.js** | Custom STEM simulations | Creative coding for physics, biology, CS simulations |
| **Matter.js** | Physics engine | Rigid body simulation for mechanics demonstrations |
| **Three.js** | 3D visualizations | Molecular structures, astronomical models, geometric solids |
| **Rive** | Interactive animations | Cross-platform state machines, tiny file sizes (proven by Brilliant) |
| **D3.js** | Data visualization | Statistics and data science content |
| **H5P** | Structured interactive assessments | 50+ content types, no-code authoring for teachers |

Wrap these into **10 reusable React primitives**: DragDropProblem, SliderExplorer, GraphingWidget, GeometryCanvas, StepByStepReveal, MultipleChoiceVisual, FillInReasoning, BalanceScale, NumberLine, and AnimatedExplanation. This component kit enables rapid lesson creation while maintaining consistent UX.

---

## The AI engine powering adaptive learning in Thai

### Why Qwen3 is the right foundation

The **Qwen3 family (Alibaba)** is the clear winner for this platform. It **explicitly supports Thai among 119 languages**, offers sizes from 0.6B to 235B parameters, and achieves **80.4% on AIME 2024** (competitive with DeepSeek-R1) at the 235B level. Critically, **Qwen3-4B rivals Qwen2.5-72B-Instruct** on many tasks while running on a single consumer GPU — and multiple Thai-specific fine-tunes already exist on Qwen architecture: OpenThaiGPT 1.5, OpenJAI-v1.0, Chinda Thai LLM 4B, and Typhoon 2.1.

Qwen3's dual thinking/non-thinking mode is ideal for education: use thinking mode (chain-of-thought reasoning enclosed in `<think>` tags) for complex multi-step math problems, and non-thinking mode for fast responses to simple queries. This matches Brilliant's approach of varying computational depth by problem difficulty.

The recommended model deployment strategy:

- **Primary reasoning engine**: Qwen3-32B (thinking mode) for step-by-step explanations and complex problem generation — **94.3% on MATH-500** when used as DeepSeek-R1-Distill-Qwen-32B
- **Budget/edge deployment**: Qwen3-4B or Chinda Thai LLM 4B — runs on RTX 3060 (~4GB VRAM quantized), Thai-optimized
- **Multimodal (reading diagrams)**: Phi-4-reasoning-vision-15B for interpreting handwritten math and chart-based problems
- **Mobile/low-latency hints**: Phi-4-mini-flash-reasoning (3.8B) — **10× throughput** over standard models, explicitly designed for adaptive learning platforms (requires Thai fine-tuning)

### Adaptive learning architecture

Build the adaptive engine on **three proven open-source foundations**:

**OATutor** (UC Berkeley, MIT license) is the first fully open-source adaptive tutoring system. It implements Bayesian Knowledge Tracing for skill mastery estimation, scaffolded hints, step-by-step problem decomposition, and built-in A/B testing. Research shows its effect size is comparable to human tutoring, and its GenAI version demonstrates that GPT-generated hints produce learning gains equivalent to human-authored hints. Extend its algebra content library to cover the full Thai STEM curriculum.

**pyBKT** (Berkeley, open-source) provides the core knowledge tracing algorithm — estimating per-student mastery of knowledge components through learned parameters for guess, slip, and transit probabilities. **pyKT** (NeurIPS 2022) adds 10+ deep learning knowledge tracing models (DKT, SAKT, SAINT+) for when you need to capture more complex learning patterns.

The adaptive engine runs as a **FastAPI microservice** consuming learner event streams, updating mastery estimates per knowledge component, and returning next-activity recommendations. Start with rule-based difficulty adjustment (simpler, interpretable), then evolve to ML-based deep knowledge tracing as student data accumulates.

### Socratic tutoring without giving answers

Recent research provides concrete implementations for AI that guides rather than solves. **SocraticLLM** (CIKM 2024) uses a structured four-phase dialogue: review → heuristic guidance → error rectification → summarization. **SocraticLM** (NeurIPS 2024) trained on 35,000 Socratic-style multi-round teaching dialogues, simulating 6 student cognitive states from calculation errors to knowledge gaps. The system prompt must instruct the model to ask probing questions, check and rectify errors, and never provide direct answers — combined with Qwen3's thinking mode to internally reason about the student's misconception before formulating a guiding question.

### Thai NLP pipeline

Thai presents specific challenges: no word boundaries (spaces between words), 44 consonants with complex combining characters, and frequent code-switching between Thai and English mathematical notation. **PyThaiNLP** (Apache 2.0, v5.3.0) provides word tokenization (NewMM algorithm, ~71% accuracy), sentence segmentation, and POS tagging. The Typhoon project demonstrated **2.62× better tokenization efficiency** for Thai versus standard tokenizers — a critical optimization when processing thousands of student interactions.

Build a **Thai math terminology glossary** as a prompt reference for the AI model, covering IPST-standard Thai terms for mathematical concepts across all grade levels. This glossary feeds into both the content generation pipeline and the Socratic tutoring system to ensure consistent, curriculum-aligned vocabulary.

---

## Content pipeline that scales to thousands of lessons

### Authoring format: Markdoc for teachers, MDX for developers

Adopt a **dual-layer authoring approach**. **Markdoc** (by Stripe) is the teacher-facing format — fully declarative, uses `{% tag %}` syntax instead of JSX, provides built-in schema validation, and requires zero programming knowledge. Thai teachers author in familiar Markdown with simple tags like `{% quiz %}` or `{% slider min=0 max=100 %}`. **MDX** (Markdown + JSX) serves the developer-facing component layer with full React power for building widget components. A translation layer converts Markdoc tags to corresponding React components at build time.

### Block editor for Thai teachers

Build a **Notion-like block editor** using TipTap or Plate (ProseMirror-based, highly extensible) with custom educational blocks: Text/Explanation, Interactive Problem (templates for multiple choice, drag-drop, fill-in, slider), Graph/Visualization (embedded Desmos/GeoGebra), Animation (step-by-step Rive sequences), Hint (progressive scaffolding), and Solution (expandable worked examples). Include a **template library** pre-aligned to IPST curriculum topics so teachers start from proven structures rather than blank pages.

### AI-powered content generation pipeline

Following Brilliant's proven model where humans design concepts and AI generates implementations:

1. **Curriculum mapping**: Expert maps IPST standard → learning objectives → concept prerequisites (stored in PostgreSQL graph)
2. **Lesson skeleton generation**: AI (Qwen3-32B) generates explanation flow and problem sequence from learning objective + lesson template
3. **Problem generation**: AI generates **20+ variants per concept** by changing numbers, contexts, and visual arrangements while maintaining mathematical validity. Use constraint-based generation specifying grade level, concept, difficulty (1–5), and interaction type
4. **Thai localization**: AI adapts word problems to Thai cultural contexts (local foods, places, THB currency), validated by Thai teacher reviewers
5. **Automated validation**: **SymPy** symbolic math solver verifies every generated answer for mathematical correctness. Difficulty calibrated against student performance data
6. **Human review**: Subject expert review for correctness, pedagogical review for learning effectiveness, Thai language quality review for naturalness
7. **Analytics feedback loop**: Track student performance per problem → identify items that are too hard/easy → recalibrate → generate replacements

Research shows AI-generated math problems are **69% usable with no or minor modification**, but quality assurance is non-negotiable. Problems passing QA perform statistically similar to human-authored questions. AI excels at algebra, arithmetic, and programming problems but struggles with geometry requiring diagrams and open-ended proofs.

### Curriculum alignment database

Tag every content piece with **IPST standard codes** (primary), international framework mapping (TIMSS/PISA for benchmarking), prerequisite concept graph, and Bloom's taxonomy level. The IPST math curriculum covers six strands: Numbers and Operations, Measurement, Geometry, Algebra, Data Analysis and Probability, and Mathematical Skills and Processes. Science spans eight areas from Living Things to Astronomy. Map all content grade-by-grade from ม.1 through ม.6.

### Community contribution with quality gates

Implement a **tiered contribution model**: Viewers (use content) → Contributors (submit problems, corrections; requires expert review) → Authors (create full lessons via block editor; requires peer + expert review) → Reviewers (admin-appointed subject specialists who approve submissions) → Curators (core team managing curriculum alignment). License all content under **Creative Commons BY-SA 4.0** following UNESCO OER recommendations. Seed initial content through paid teacher-authors, then expand to volunteers through partnerships with IPST's existing teacher training networks.

---

## Deployment optimized for Thailand at near-zero cost

### Cloud and CDN architecture

No major cloud provider operates a Bangkok data center. Use **AWS ap-southeast-1 (Singapore)** as the primary compute region (~20–30ms latency to Bangkok). For CDN, **Cloudflare** is the clear winner: it operates a **Bangkok point of presence** for sub-5ms static content delivery, offers a generous free tier, and its **Project Galileo** program provides free enterprise-level CDN and DDoS protection for qualifying public interest organizations. Use **Cloudflare R2** for media storage (zero egress fees) and **Cloudflare Workers** for edge logic.

The architecture flows: Thai students → Cloudflare Bangkok PoP (edge cache) → Cloudflare R2 (media) → AWS Singapore (compute, database) for cache misses. Host the Next.js frontend on **Cloudflare Pages** or **Vercel** (both offer free tiers with global edge deployment).

### Offline-first via PWA and Kolibri

The primary delivery mechanism is a **Progressive Web App** with aggressive caching: app shell cached on install (Cache-First), lesson content served Stale-While-Revalidate, API data Network-First with IndexedDB fallback. Background Sync API replays queued writes (quiz answers, progress updates) when connectivity returns.

For schools without any internet, package interactive HTML5 content as **Kolibri channels** for offline distribution. Kolibri (by Learning Equality, MIT license) runs on hardware as modest as a Raspberry Pi, has been deployed in **220+ countries** serving **6 million+ learners**, and supports content distribution via USB drives and local WiFi networks. Its innovative video compression (250MB → 1MB) is critical for bandwidth-constrained environments. Use Kolibri as the **offline distribution channel** while the PWA serves connected users.

### Cost structure for a non-profit

Stack nonprofit technology programs for near-zero infrastructure costs in the first years:

- **AWS Nonprofit Credit Program**: $1,000–$5,000/year (tiered by organization budget), plus competitive Imagine Grants up to $50,000 credits
- **Google for Nonprofits**: Free Workspace + up to $10,000 research cloud credits
- **Azure for Nonprofits**: $2,000/year in Azure credits
- **Cloudflare Project Galileo**: Free enterprise CDN and security
- **Vercel/GitHub**: Free tiers for open-source projects

Estimated monthly infrastructure costs by scale:

| Scale | Compute | Database | CDN/Storage | **Total** |
|-------|---------|----------|-------------|-----------|
| 100K students | $50–100 | $50–100 | $10–30 | **$150–300/mo** |
| 500K students | $200–400 | $200–400 | $50–100 | **$500–1,000/mo** |
| 1M students | $500–1,000 | $500–1,000 | $100–200 | **$1,500–3,000/mo** |

With stacked nonprofit credits totaling **$7,000+ per year**, the platform could serve up to **500,000 students at effectively zero marginal infrastructure cost** in its first years. AI inference is the primary variable cost — Qwen3-4B quantized runs on a single A100 GPU (~$1.50/hour on cloud) and can serve hundreds of concurrent tutoring sessions.

---

## Complete technology ecosystem at a glance

| Layer | Technology | License |
|-------|-----------|---------|
| Frontend framework | Next.js (React) + PWA | MIT |
| Interactive math | JSXGraph + Mafs + KaTeX | LGPL/MIT |
| Physics/3D | Matter.js + Three.js + p5.js | MIT |
| Animations | Rive | Free tier available |
| Content authoring | Markdoc (teachers) + MDX (developers) | MIT |
| Block editor | TipTap / Plate | MIT |
| Structured assessments | H5P | MIT |
| Backend API | Node.js (Fastify) | MIT |
| AI/Adaptive engine | FastAPI (Python) | MIT |
| Primary database | PostgreSQL + TimescaleDB | PostgreSQL/Apache 2.0 |
| Cache/Leaderboards | Redis | BSD |
| Headless CMS | Directus | GPL v3 |
| Authentication | SuperTokens | Apache 2.0 |
| AI reasoning model | Qwen3-32B / Qwen3-4B | Apache 2.0 |
| Thai NLP | PyThaiNLP | Apache 2.0 |
| Knowledge tracing | pyBKT + OATutor | MIT |
| Math validation | SymPy | BSD |
| CDN | Cloudflare (Project Galileo) | — |
| Cloud hosting | AWS ap-southeast-1 | — |
| Media storage | Cloudflare R2 | — |
| Offline distribution | Kolibri | MIT |
| Content license | Creative Commons BY-SA 4.0 | — |

---

## Conclusion: a clear path from crisis to equality

The technical pieces for building Thailand's Brilliant.org exist today as mature, open-source, and largely free-to-deploy components. The platform's true innovation is not any single technology but their **integration into a coherent learning experience** — where AI generates problem variants at scale, adaptive engines personalize difficulty in real-time, interactive widgets replace passive video, and a PWA delivers it all to a student's smartphone in a village with intermittent connectivity.

Three strategic priorities should guide development. First, **build the interactive component library and content pipeline before the platform itself** — the 10 React widget primitives and AI-powered generation workflow are the hardest and highest-value elements, and they define whether the platform feels like Brilliant or like another mediocre LMS. Second, **launch with mathematics for ม.1–ม.3 only**, where the need is most acute (32% basic proficiency) and the content is most tractable for AI generation (algebra and arithmetic succeed; geometry and proofs are harder). Third, **partner with IPST from day one** for curriculum alignment, teacher network access, and institutional legitimacy — IPST has invested 60 million baht in online curriculum that received only 6 million visits due to poor delivery, making them a natural partner for better technology.

The cost barrier is remarkably low. With nonprofit credits and free tiers, the platform can serve half a million students for under $7,000 per year in infrastructure. The real investment is in content creation and the team to build it. Thailand's 60% tutoring participation rate proves the demand exists — students and parents are already spending money on supplementary education because school instruction fails them. A free, interactive, Thai-language STEM platform isn't just technically feasible. It's the highest-leverage intervention available for Thai educational equality.