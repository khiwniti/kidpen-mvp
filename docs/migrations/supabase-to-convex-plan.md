# Supabase to Convex Migration Plan

**Kidpen.space MVP**  
**Date:** 2026-05-20  
**Status:** Draft

---

## Executive Summary

This document outlines a comprehensive migration plan from Supabase (Postgres + Auth) to Convex for the Kidpen.space MVP. The migration follows a **widen-migrate-narrow** zero-downtime strategy, enabling parallel operation and gradual traffic shifting.

### Key Migration Benefits

| Aspect | Supabase | Convex |
|--------|----------|--------|
| Database | PostgreSQL with RLS | Convex built-in (document DB) |
| Auth | Supabase Auth (JWT) | Convex Auth (built-in) |
| Real-time | Limited | Native real-time subscriptions |
| Type-safety | Manual | Auto-generated from schema |
| Edge deploy | No | Yes |

---

## Phase 0: Pre-Migration Assessment

### Current Architecture

```
┌─────────────────┐     ┌─────────────────┐     ┌─────────────────┐
│   Next.js 15    │────▶│   FastAPI       │────▶│   Supabase     │
│   (Web App)     │     │   (25 routes)   │     │   Postgres     │
└─────────────────┘     └─────────────────┘     └─────────────────┘
        │                                               │
        │                  ┌─────────────────┐           │
        └─────────────────▶│   Supabase     │◀──────────┘
                           │   Auth (JWT)   │
                           └─────────────────┘
```

### Target Architecture

```
┌─────────────────┐     ┌─────────────────┐
│   Next.js 15    │────▶│   Convex        │
│   (Web App)     │     │   (Backend)     │
└─────────────────┘     └─────────────────┘
```

### Tables/Entities to Migrate (from 8 Migrations)

| Table | Row Count Est. | Complexity | Priority |
|-------|---------------|------------|----------|
| `schools` | Low | Low | P1 |
| `user_profiles` | Medium | Medium | P1 |
| `classes` | Low | Low | P1 |
| `teacher_classes` | Low | Low | P1 |
| `student_classes` | Medium | Low | P1 |
| `consent_records` | Medium | High (hash chain) | P2 |
| `safety_events` | Medium | Medium | P2 |
| `safety_reviews` | Low | Low | P2 |
| `courses` | Low | Low | P1 |
| `knowledge_components` | 20+ seeded | Medium | P1 |
| `lesson_templates` | ~20 | Low | P1 |
| `quiz_items` | ~20 | Low | P1 |
| `student_kc_mastery` | High | Medium | P2 |
| `student_interactions` | High | High | P3 |
| `cost_usage` | High | Low | P3 |
| `data_subject_requests` | Low | Medium | P2 |
| `auth_audit_log` | Medium | Low | P3 |
| `consent_audit_log` | Medium | Medium | P3 |
| `chat_sessions` | Medium | Medium | P2 |
| `chat_messages` | High | Low | P3 |

---

## Phase 1: Convex Project Setup

### 1.1 Initialize Convex Project

```bash
cd /teamspace/studios/this_studio/kidpen-mvp

# Create Convex project structure
mkdir -p convex

# Install Convex dependencies
npm install convex @convex-dev/auth @auth/core@0.37.0
npm install --save-dev @types/node
```

### 1.2 Convex Configuration

Create `convex.json`:

```json
{
  "functions": "convex/",
  "auth": {
    "providers": ["email", "google"],
    "allowedDomains": ["kidpen.space", "gmail.com"]
  }
}
```

### 1.3 Initialize Convex Auth

```bash
npx @convex-dev/auth
```

This creates:
- `convex/auth.config.ts`
- `convex/auth.ts`
- `convex/http.ts`

---

## Phase 2: Convex Schema Design

### 2.1 Complete Convex Schema (`convex/schema.ts`)

```typescript
import { defineSchema, authTables } from "@convex-dev/auth/server";
import { type Infer, v } from "convex/values";

export default defineSchema({
  // ========== Auth Tables (from @convex-dev/auth) ==========
  ...authTables,

  // ========== Core Entity Tables ==========
  
  schools: v.object({
    nameTh: v.string(),
    nameEn: v.optional(v.string()),
    region: v.optional(v.string()),
    contactEmail: v.optional(v.string()),
  }),

  userProfiles: v.object({
    // Links to auth.users (identity)
    role: v.union(
      v.literal("student"),
      v.literal("teacher"),
      v.literal("admin"),
      v.literal("parent")
    ),
    schoolId: v.optional(v.id("schools")),
    displayName: v.optional(v.string()),
    locale: v.string(), // 'th' | 'en'
    birthYear: v.optional(v.number()),
    gradeLevel: v.optional(v.number()),
    accountStatus: v.union(
      v.literal("pending_parental_consent"),
      v.literal("active"),
      v.literal("suspended"),
      v.literal("deleted")
    ),
  }),

  classes: v.object({
    schoolId: v.id("schools"),
    nameTh: v.string(),
    gradeLevel: v.number(),
  }),

  teacherClasses: v.object({
    teacherId: v.id("userProfiles"),
    classId: v.id("classes"),
  }),

  studentClasses: v.object({
    studentId: v.id("userProfiles"),
    classId: v.id("classes"),
  }),

  // ========== Consent & Audit ==========
  
  consentRecords: v.object({
    subjectUserId: v.id("userProfiles"),
    action: v.union(
      v.literal("granted"),
      v.literal("revised"),
      v.literal("revoked"),
      v.literal("expired")
    ),
    scope: v.record(v.string(), v.boolean()),
    prevHash: v.optional(v.bytes()),
    signature: v.optional(v.bytes()),
    ipAddress: v.optional(v.string()),
    userAgent: v.optional(v.string()),
  }),

  consentAuditLog: v.object({
    consentRecordId: v.optional(v.id("consentRecords")),
    subjectUserId: v.id("userProfiles"),
    action: v.string(),
    rowSnapshot: v.optional(v.string()), // JSON stringified
    blockReason: v.optional(v.string()),
    actorId: v.optional(v.id("userProfiles")),
  }),

  dataSubjectRequests: v.object({
    subjectUserId: v.id("userProfiles"),
    kind: v.union(v.literal("export"), v.literal("delete"), v.literal("correct")),
    status: v.union(
      v.literal("received"),
      v.literal("processing"),
      v.literal("fulfilled"),
      v.literal("rejected")
    ),
    evidenceUrl: v.optional(v.string()),
    fulfilledAt: v.optional(v.number()), // Unix timestamp
  }),

  authAuditLog: v.object({
    actorId: v.optional(v.id("userProfiles")),
    action: v.string(),
    targetId: v.optional(v.id("userProfiles")),
    meta: v.record(v.string(), v.any()),
    ipAddress: v.optional(v.string()),
  }),

  // ========== Curriculum ==========
  
  courses: v.object({
    subject: v.union(
      v.literal("math"),
      v.literal("physics"),
      v.literal("chem"),
      v.literal("bio"),
      v.literal("cs")
    ),
    gradeLevel: v.number(),
    nameTh: v.string(),
    nameEn: v.optional(v.string()),
    isActive: v.boolean(),
  }),

  knowledgeComponents: v.object({
    courseId: v.id("courses"),
    ipstStandardCode: v.string(),
    nameTh: v.string(),
    nameEn: v.optional(v.string()),
    descriptionTh: v.optional(v.string()),
    descriptionEn: v.optional(v.string()),
    gradeLevel: v.number(),
    prerequisiteKcIds: v.array(v.id("knowledgeComponents")),
    bktParams: v.object({
      prior: v.number(),
      learn: v.number(),
      slip: v.number(),
      guess: v.number(),
    }),
    difficulty: v.number(), // 0-1
    reviewerSignoffAt: v.optional(v.number()),
    reviewerUserId: v.optional(v.id("userProfiles")),
  }),

  lessonTemplates: v.object({
    kcId: v.id("knowledgeComponents"),
    bodyMd: v.string(),
    widgetRefs: v.array(v.string()),
    version: v.number(),
  }),

  quizItems: v.object({
    kcId: v.id("knowledgeComponents"),
    template: v.any(), // JSON
    answerKind: v.union(
      v.literal("numeric"),
      v.literal("expression"),
      v.literal("multiple_choice"),
      v.literal("set_construction")
    ),
    answerValidator: v.any(), // JSON
    difficulty: v.number(),
  }),

  // ========== Learner State ==========
  
  studentKcMastery: v.object({
    studentId: v.id("userProfiles"),
    kcId: v.id("knowledgeComponents"),
    pMastery: v.number(), // 0-1
    scaffoldingLevel: v.union(
      v.literal("Atomic"),
      v.literal("Narrowing"),
      v.literal("Guided"),
      v.literal("Challenge")
    ),
    attempts: v.number(),
    correctAttempts: v.number(),
    lastUpdated: v.number(), // Unix timestamp
  }),

  studentInteractions: v.object({
    studentId: v.id("userProfiles"),
    kcId: v.id("knowledgeComponents"),
    sessionId: v.id("chatSessions"),
    traceId: v.optional(v.string()),
    studentMessageRedacted: v.optional(v.string()),
    tutorResponseMd: v.optional(v.string()), // SENSITIVE - teachers blocked
    widgetResources: v.array(v.any()),
    isCorrect: v.optional(v.boolean()),
    scaffoldingApplied: v.optional(v.string()),
    modelId: v.optional(v.string()),
    tokensIn: v.optional(v.number()),
    tokensOut: v.optional(v.number()),
    costUsd: v.optional(v.number()),
    responseTimeMs: v.optional(v.number()),
    escalatedSafetyEventId: v.optional(v.id("safetyEvents")),
  }),

  // ========== Chat ==========
  
  chatSessions: v.object({
    studentId: v.id("userProfiles"),
    kcId: v.optional(v.id("knowledgeComponents")),
    courseId: v.optional(v.id("courses")),
    scaffoldingLevel: v.string(),
    isActive: v.boolean(),
  }),

  chatMessages: v.object({
    sessionId: v.id("chatSessions"),
    role: v.union(v.literal("user"), v.literal("assistant")),
    content: v.string(),
  }),

  // ========== Safety ==========
  
  safetyEvents: v.object({
    studentId: v.id("userProfiles"),
    interactionId: v.optional(v.id("studentInteractions")),
    category: v.union(
      v.literal("pii"),
      v.literal("prompt_injection"),
      v.literal("off_topic"),
      v.literal("distress"),
      v.literal("toxicity"),
      v.literal("other")
    ),
    severity: v.number(), // 1-5
    reason: v.optional(v.string()),
    redactedPreview: v.optional(v.string()),
    status: v.union(
      v.literal("open"),
      v.literal("reviewed"),
      v.literal("escalated")
    ),
    reviewedBy: v.optional(v.id("userProfiles")),
    reviewedAt: v.optional(v.number()),
  }),

  safetyReviews: v.object({
    eventId: v.id("safetyEvents"),
    reviewerId: v.id("userProfiles"),
    decision: v.union(
      v.literal("dismissed"),
      v.literal("escalated"),
      v.literal("false_positive"),
      v.literal("requires_follow_up")
    ),
    notes: v.optional(v.string()),
  }),

  // ========== Cost Tracking ==========
  
  costUsage: v.object({
    traceId: v.optional(v.string()),
    studentId: v.optional(v.id("userProfiles")),
    agent: v.string(),
    modelId: v.optional(v.string()),
    tokensIn: v.optional(v.number()),
    tokensOut: v.optional(v.number()),
    costUsd: v.number(),
  }),

  // ========== Vector Embeddings (RAG) ==========
  
  curriculumEmbeddings: v.object({
    kcId: v.id("knowledgeComponents"),
    embedding: v.array(v.number()), // vector(1536) - stored as array
    metadata: v.record(v.string(), v.any()),
    sourceText: v.optional(v.string()),
  }),
});
```

### 2.2 Indexes

Add indexes via Convex's `withIndex()` in queries:

```typescript
// In schema.ts - define indexes
export default defineSchema({
  // ... tables ...
}, {
  indexed: {
    // userProfiles indexes
    userProfiles: ["role", "schoolId", "accountStatus"],
    
    // Class relationships
    teacherClasses: ["classId"],
    studentClasses: ["classId"],
    
    // Curriculum
    knowledgeComponents: ["courseId", "gradeLevel", "ipstStandardCode"],
    
    // Learner state
    studentKcMastery: ["studentId", "kcId"],
    studentInteractions: ["studentId", "kcId", "createdAt"],
    
    // Safety
    safetyEvents: ["studentId", "status", "severity"],
    
    // Consent
    consentRecords: ["subjectUserId", "createdAt"],
    
    // Chat
    chatSessions: ["studentId", "isActive"],
    chatMessages: ["sessionId", "createdAt"],
    
    // Cost
    costUsage: ["studentId", "createdAt", "traceId"],
  }
});
```

---

## Phase 3: Auth Migration Strategy

### 3.1 Convex Auth Configuration

**Recommendation:** Use Convex Auth with email OTP + Google OAuth

Create `convex/auth.ts`:

```typescript
import { convexAuth } from "@convex-dev/auth";
import { Google } from "@auth/core/providers/google";
import { Password } from "@convex-dev/auth/passkey"; // Optional

export const { auth, signIn, signOut, store } = convexAuth({
  providers: [
    Google({
      clientId: process.env.GOOGLE_CLIENT_ID!,
      clientSecret: process.env.GOOGLE_CLIENT_SECRET!,
    }),
    // Password({
    //   credentials: {
    //     email: { label: "Email" },
    //     password: { label: "Password" },
    //   },
    //   async authorize(credentials) {
    //     // Custom DB lookup
    //   },
    // }),
  ],
  callbacks: {
    async afterUserCreation(identity) {
      // Auto-create userProfile on first sign-in
      const db = await useDB();
      const existing = await db
        .query("userProfiles")
        .withIndex("by_userId", (q) => q.eq("userId", identity.id))
        .first();
      
      if (!existing) {
        await db.insert("userProfiles", {
          userId: identity.id as string,
          role: "student", // Default role
          locale: "th",
          accountStatus: "pending_parental_consent",
        });
      }
    },
  },
});
```

Create `convex/auth.config.ts`:

```typescript
import { getAuthConfig } from "@convex-dev/auth";
import {convex} from "convex/server";

export default getAuthConfig(convex);
```

### 3.2 Auth Middleware Porting

**Current Supabase JWT verification:**

```typescript
// apps/api/middleware/auth.ts (current)
async def _verify_jwt(token: str) -> AuthUser:
    payload = jwt.decode(token, supabase_anon_key, audience="authenticated")
    # ... extract user info
```

**Convex Auth equivalent:**

```typescript
// convex/auth.ts - use ctx.auth.getUserIdentity()
export const myQuery = query({
  args: {},
  handler: async (ctx) => {
    const identity = await ctx.auth.getUserIdentity();
    if (!identity) throw new Error("Not authenticated");
    
    // Get app-level user record
    const user = await ctx.db
      .query("userProfiles")
      .withIndex("by_tokenIdentifier", (q) => 
        q.eq("tokenIdentifier", identity.tokenIdentifier)
      )
      .first();
    
    return user;
  },
});
```

### 3.3 Role-Based Access Pattern

```typescript
// convex/lib/auth.ts
export async function requireUser(ctx: QueryCtx) {
  const identity = await ctx.auth.getUserIdentity();
  if (!identity) throw new Error("Unauthorized");
  
  const user = await ctx.db
    .query("userProfiles")
    .withIndex("by_tokenIdentifier", (q) => 
      q.eq("tokenIdentifier", identity.tokenIdentifier)
    )
    .first();
    
  if (!user) throw new Error("User profile not found");
  return user;
}

export async function requireRole(ctx: QueryCtx, role: UserProfile["role"]) {
  const user = await requireUser(ctx);
  if (user.role !== role) throw new Error("Forbidden");
  return user;
}

export async function requireTeacherOrAdmin(ctx: QueryCtx) {
  const user = await requireUser(ctx);
  if (!["teacher", "admin"].includes(user.role)) {
    throw new Error("Forbidden");
  }
  return user;
}
```

---

## Phase 4: API Migration Mapping

### 4.1 Route-to-Function Mapping

| Current Route | Convex Function Type | New Location |
|--------------|---------------------|--------------|
| `GET /v1/auth/me` | `query` | `convex/auth.ts` |
| `GET /v1/auth/me/full` | `query` | `convex/auth.ts` |
| `GET /v1/student/mastery` | `query` | `convex/student.ts` |
| `POST /v1/chat/init` | `mutation` | `convex/chat.ts` |
| `POST /v1/chat/stream` | `mutation` + SSE | `convex/chat.ts` |
| `GET /v1/chat/sessions` | `query` | `convex/chat.ts` |
| `GET /v1/curriculum/courses` | `query` | `convex/curriculum.ts` |
| `GET /v1/curriculum/kcs/{id}` | `query` | `convex/curriculum.ts` |
| `GET /v1/curriculum/kcs` | `query` | `convex/curriculum.ts` |
| `GET /v1/teacher/classes` | `query` | `convex/teacher.ts` |
| `GET /v1/teacher/classes/{id}/heatmap` | `query` | `convex/teacher.ts` |
| `GET /v1/teacher/safety` | `query` | `convex/teacher.ts` |
| `PATCH /v1/teacher/safety/{id}` | `mutation` | `convex/teacher.ts` |
| `POST /v1/consent` | `mutation` | `convex/consent.ts` |
| `POST /v1/parent/verify` | `mutation` | `convex/consent.ts` |
| `POST /v1/dsr` | `mutation` | `convex/consent.ts` |
| `POST /v1/parent/send-verification` | `mutation` | `convex/parent.ts` |
| `GET /v1/parent/children` | `query` | `convex/parent.ts` |
| `POST /v1/parent/revoke` | `mutation` | `convex/parent.ts` |

### 4.2 Example Query Migration

**Before (FastAPI + Supabase):**

```python
# apps/api/routes/student.py
@router.get("/mastery")
async def get_student_mastery(
    client: Annotated[AsyncClient, Depends(get_supabase_client)],
    current_user: AuthUser = Depends(get_current_user),
):
    mastery_result = await (
        client.table("student_kc_mastery")
        .select("*, knowledge_components!inner(*, courses!inner(*))")
        .eq("student_id", current_user.id)
        .execute()
    )
    return mastery_result.data
```

**After (Convex):**

```typescript
// convex/student.ts
export const getMastery = query({
  args: {
    subject: v.optional(v.string()),
    courseId: v.optional(v.id("courses")),
    limit: v.optional(v.number(),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx);
    if (user.role !== "student") {
      return {
        studentId: user._id,
        gradeLevel: user.gradeLevel ?? 7,
        summary: { totalKcs: 0, attemptedKcs: 0, masteredKcs: 0, avgMastery: 0 },
        kcDetails: [],
      };
    }

    let masteryQuery = ctx.db
      .query("studentKcMastery")
      .withIndex("by_student", (q) => q.eq("studentId", user._id));

    const masteryRecords = await masteryQuery.collect();

    // Filter by subject/course if needed
    let filtered = masteryRecords;
    if (args.subject || args.courseId) {
      // Join with KCs and filter
      const kcIds = filtered.map((m) => m.kcId);
      const kcs = await Promise.all(kcIds.map((id) => ctx.db.get(id)));
      // ... filtering logic
    }

    // Compute summary
    const attempted = filtered.length;
    const mastered = filtered.filter((m) => m.pMastery >= 0.95).length;
    const avgMastery = attempted > 0
      ? filtered.reduce((sum, m) => sum + m.pMastery, 0) / attempted
      : 0;

    return {
      studentId: user._id,
      gradeLevel: user.gradeLevel ?? 7,
      summary: {
        totalKcs: await countKCsForGrade(ctx, user.gradeLevel ?? 7),
        attemptedKcs: attempted,
        masteredKcs: mastered,
        avgMastery: Math.round(avgMastery * 1000) / 1000,
      },
      kcDetails: await Promise.all(filtered.slice(0, args.limit ?? 50).map(
        async (m) => {
          const kc = await ctx.db.get(m.kcId);
          return {
            kcId: m.kcId,
            kcNameTh: kc?.nameTh ?? "Unknown",
            ipstStandardCode: kc?.ipstStandardCode ?? "",
            pMastery: m.pMastery,
            scaffoldingLevel: m.scaffoldingLevel,
            attempts: m.attempts,
            isMastered: m.pMastery >= 0.95,
          };
        }
      )),
    };
  },
});
```

### 4.3 Real-time Subscriptions

Convex natively supports real-time. Replace SSE polling with Convex subscriptions:

```typescript
// convex/chat.ts - Real-time message subscription
export const watchMessages = query({
  args: { sessionId: v.id("chatSessions") },
  handler: async (ctx, args) => {
    return ctx.db
      .query("chatMessages")
      .withIndex("by_session", (q) => q.eq("sessionId", args.sessionId))
      .order("asc")
      .collect();
  },
});
```

**Frontend subscription:**

```typescript
// apps/web/lib/chat.ts
import { useQuery } from "convex/react";

export function useChatMessages(sessionId: Id<"chatSessions">) {
  return useQuery(api.chat.watchMessages, { sessionId });
}
```

---

## Phase 5: Data Migration

### 5.1 Export Scripts

Create `scripts/migrate-export.ts`:

```typescript
// scripts/migrate-export.ts
// Run against Supabase to export data as JSON

import { createClient } from "@supabase/supabase-js";

const supabase = createClient(
  process.env.SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!
);

async function exportTable(tableName: string) {
  const { data, error } = await supabase.from(tableName).select("*");
  if (error) throw error;
  
  // Write to scripts/data/{tableName}.json
  const fs = await import("fs/promises");
  await fs.writeFile(
    `scripts/data/${tableName}.json`,
    JSON.stringify(data, null, 2)
  );
  console.log(`Exported ${data.length} rows from ${tableName}`);
}

async function main() {
  const tables = [
    "schools",
    "user_profiles",
    "classes",
    "teacher_classes",
    "student_classes",
    "courses",
    "knowledge_components",
    "lesson_templates",
    "quiz_items",
    "student_kc_mastery",
    "student_interactions",
    "chat_sessions",
    "chat_messages",
    "safety_events",
    "safety_reviews",
    "consent_records",
    "consent_audit_log",
    "cost_usage",
    "data_subject_requests",
    "auth_audit_log",
  ];
  
  for (const table of tables) {
    await exportTable(table);
  }
}

main();
```

### 5.2 Import Scripts

Create `scripts/migrate-import.ts`:

```typescript
// scripts/migrate-import.ts
// Run against Convex to import data

import { ConvexHttpClient } from "convex/browser";

const client = new ConvexHttpClient(process.env.CONVEX_DEPLOYMENT_URL!);

async function importTable(tableName: string, data: any[]) {
  const mutations = data.map((row) => ({
    name: `migrate/${tableName}` as const,
    args: { row },
  }));
  
  await client.mutate({
    name: "migrate/importAll",
    args: { tableName, rows: data },
  });
  
  console.log(`Imported ${data.length} rows to ${tableName}`);
}
```

### 5.3 Hash Chain Migration (Consent Records)

Consent records use SHA256 hash chaining that must be preserved:

```typescript
// convex/migrations/consent.ts
export const migrateConsentRecords = mutation({
  args: { rows: v.array(v.any()) },
  handler: async (ctx, args) => {
    for (const row of args.rows) {
      await ctx.db.insert("consentRecords", {
        subjectUserId: row.subject_user_id, // UUID mapping
        action: row.action,
        scope: row.scope,
        prevHash: row.prev_hash ? Buffer.from(row.prev_hash) : undefined,
        signature: row.signature ? Buffer.from(row.signature) : undefined,
        ipAddress: row.ip,
        userAgent: row.user_agent,
      });
    }
  },
});
```

---

## Phase 6: Multi-Deploy Zero-Downtime Migration

### 6.1 Widen-Migrate-Narrow Strategy

```
Timeline:
─────────────────────────────────────────────────────────────
Week 1-2    │  Week 3        │  Week 4        │  Week 5     │
────────────┼────────────────┼────────────────┼─────────────│
WIDEN       │   MIGRATE      │   NARROW      │   CUTOVER   │
            │                │               │             │
Dual-write  │  Read from     │  90% Convex   │  Remove     │
both DBs    │  Convex        │  10% Supabase │  Supabase   │
            │                │               │             │
Parallel    │  Traffic       │  Traffic      │  Full       │
ops         │  shifting      │  balancing    │  Convex     │
```

### 6.2 Phase Details

**Phase A: Widen (Days 1-14)**
- Deploy Convex with schema only (no data)
- Enable dual-write in FastAPI: write to Supabase AND Convex
- Run export/import scripts to seed Convex
- Monitor data consistency

**Phase B: Migrate (Days 15-21)**
- Shift read traffic gradually (10% -> 50% -> 90%)
- Continue dual-write for writes
- Monitor error rates and latency

**Phase C: Narrow (Days 22-28)**
- Shift to 100% Convex reads
- Stop Supabase writes (except for audit)
- Run final reconciliation checks

**Phase D: Cutover (Day 29+)**
- Decommission Supabase backend routes
- Remove Supabase dependencies from frontend
- Archive Supabase Postgres (maintain for 90 days)

### 6.3 Traffic Splitting

```typescript
// apps/api/lib/multi-backend.ts
import { ConvexHttpClient } from "convex/browser";

const convex = new ConvexHttpClient(process.env.CONVEX_DEPLOYMENT_URL!);
const USE_CONVEX_RATIO = parseFloat(process.env.CONVEX_TRAFFIC_RATIO ?? "0");

export async function getMasteryFromConvex(studentId: string) {
  return convex.mutation("api/student/mastery", { studentId });
}

// Route selection
export async function routeToBackend<T>(
  supabaseFn: () => Promise<T>,
  convexFn: () => Promise<T>
): Promise<T> {
  if (Math.random() < USE_CONVEX_RATIO) {
    return convexFn();
  }
  return supabaseFn();
}
```

---

## Phase 7: Code Changes Required

### 7.1 Frontend Changes

**File: `apps/web/lib/supabase.ts`**

Replace with Convex client:

```typescript
// apps/web/lib/convex.ts
import { createConvexClient } from "convex/browser";
import { ConvexProvider } from "convex/react";

const convexUrl = process.env.NEXT_PUBLIC_CONVEX_URL!;
export const convex = createConvexClient(convexUrl);

export function ConvexClientProvider({ children }: { children: React.ReactNode }) {
  return <ConvexProvider client={convex}>{children}</ConvexProvider>;
}
```

**File: `apps/web/components/providers.tsx`**

```typescript
// Replace SupabaseProvider with ConvexProvider
import { ConvexClientProvider } from "@/lib/convex";

export function Providers({ children }: { children: React.ReactNode }) {
  return (
    <ConvexClientProvider>
      {/* other providers */}
    </ConvexClientProvider>
  );
}
```

**File: `apps/web/lib/use-chat-stream.ts`**

```typescript
// apps/web/lib/use-chat-stream.ts
import { useQuery, useMutation } from "convex/react";

export function useChatStream(sessionId: string) {
  const messages = useQuery(api.chat.watchMessages, { sessionId });
  const sendMessage = useMutation(api.chat.sendMessage);
  
  // Real-time updates automatically
  return { messages, sendMessage };
}
```

### 7.2 Backend Changes

**File: `apps/api/routes/student.py`**

Migrate to Convex query:

```typescript
// convex/student.ts
import { query, mutation } from "./_generated/server";
import { v } from "convex/values";

export const getMastery = query({
  args: {},
  handler: async (ctx) => {
    const identity = await ctx.auth.getUserIdentity();
    if (!identity) throw new Error("Unauthorized");
    // ... implementation
  },
});
```

### 7.3 Dependency Changes

**Remove:**
- `supabase` (PyPI)
- `@supabase/ssr` (npm)
- `@supabase/supabase-js` (npm)

**Add:**
- `convex` (npm)
- `@convex-dev/auth` (npm)

---

## Phase 8: Rollback Plan

### 8.1 Rollback Triggers

- Convex error rate > 1% for 5 minutes
- P99 latency increase > 500ms
- Data corruption detected
- Critical bug in Convex functions

### 8.2 Rollback Procedure

```bash
# 1. Stop Convex traffic
export CONVEX_TRAFFIC_RATIO=0

# 2. Verify Supabase connections work
curl -f https://api.kidpen.space/health

# 3. Revert frontend to Supabase
git revert <frontend_commit>

# 4. Verify all routes via Supabase
curl https://api.kidpen.space/v1/student/mastery

# 5. Post-incident review
```

### 8.3 Data Reconciliation

```typescript
// scripts/verify-migration.ts
// Compare Supabase and Convex data counts

const supabaseCounts = await supabase.rpc("get_table_counts").single();
const convexCounts = await convex.query("admin/getTableCounts");

const discrepancies = [];
for (const [table, count] of Object.entries(supabaseCounts)) {
  if (Math.abs(count - (convexCounts[table] ?? -1)) > 0) {
    discrepancies.push({ table, supabase: count, convex: convexCounts[table] });
  }
}

if (discrepancies.length > 0) {
  console.error("Data discrepancies found:", discrepancies);
  process.exit(1);
}
```

---

## Phase 9: Testing Plan

### 9.1 Unit Tests

```typescript
// convex/__tests__/student.test.ts
import { expect, test } from "vitest";
import { api } from "./api";
import { useUser, useMutation, useQuery } from "convex/react";
import { fakeUser } from "../testUtils";

test("getMastery returns mastery for student", async () => {
  const student = await fakeUser({ role: "student" });
  
  // Create mastery record
  await useMutation(api.mastery.update, {
    studentId: student._id,
    kcId: testKC._id,
    isCorrect: true,
  });
  
  const mastery = await useQuery(api.student.getMastery, {}, student._id);
  
  expect(mastery.attemptedKcs).toBeGreaterThan(0);
});
```

### 9.2 Integration Tests

```typescript
// convex/__tests__/chat.test.ts
test("chat roundtrip maintains message history", async () => {
  const student = await fakeUser({ role: "student" });
  const sessionId = await useMutation(api.chat.createSession, {
    studentId: student._id,
    kcId: testKC._id,
  });
  
  await useMutation(api.chat.sendMessage, {
    sessionId,
    content: "What is M1.1?",
  });
  
  const messages = await useQuery(api.chat.getMessages, { sessionId });
  expect(messages.length).toBe(2); // user + assistant
});
```

### 9.3 Contract Tests (Existing)

Keep existing pgtap tests running against Supabase during migration:

```bash
# Run Supabase contract tests
cd packages/db && pnpm test

# Run Convex contract tests (new)
cd convex && npx vitest
```

---

## Implementation Timeline

| Week | Tasks | Deliverables |
|------|-------|--------------|
| 1 | Setup Convex project, auth config | Convex project structure |
| 2 | Schema translation, seed data | Import scripts |
| 3 | API function implementation | 25 Convex functions |
| 4 | Dual-write mode, parallel ops | Working dual-DB |
| 5 | Traffic shifting (10% -> 50%) | 50% Convex traffic |
| 6 | Traffic shifting (50% -> 100%) | 100% Convex |
| 7 | Cleanup, remove Supabase deps | Final cutover |
| 8 | Decommission, archive | Supabase archived |

---

## Open Questions

1. **Vector embeddings**: pgvector -> Convex vector storage. Need to convert 1536-dim float arrays.
2. **PII encryption**: `pgcrypto` encrypted fields need decryption before Convex import, then rely on Convex ACLs.
3. **Chat sessions**: FastAPI creates `chat_sessions` table - this needs migration + real-time sync.
4. **Workers**: `consent_revocation_worker`, `dsr_worker` - convert to Convex actions/schedulers.

---

## Appendix A: Convex Schema File

```typescript
// convex/schema.ts
import { defineSchema, authTables } from "@convex-dev/auth/server";
import { type Infer, v } from "convex/values";

export default defineSchema({
  ...authTables,

  // Core tables (see Phase 2.1 above)
  
}, { indexes: {} });
```

## Appendix B: Auth Tables

Add to schema per `@convex-dev/auth`:

```typescript
import { authTables } from "@convex-dev/auth/server";

// In schema definition:
...authTables,
```

This adds:
- `identities` - auth provider identities
- `sessions` - user sessions

## Appendix C: Required Environment Variables

```bash
# Convex
CONVEX_DEPLOYMENT=your-deployment
NEXT_PUBLIC_CONVEX_URL=https://your-project.convex.cloud

# Convex Auth
GOOGLE_CLIENT_ID=xxx
GOOGLE_CLIENT_SECRET=xxx

# Migration
SUPABASE_URL=https://xxx.supabase.co
SUPABASE_SERVICE_ROLE_KEY=xxx
```

---

**Document Status:** Draft  
**Author:** Claude (AI Assistant)  
**Reviewers:** TBD
