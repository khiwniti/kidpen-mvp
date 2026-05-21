# Convex Backend for Kidpen.space MVP

This directory contains the Convex backend functions and schema for the Kidpen.space MVP, migrated from Supabase (Postgres + Auth).

## Migration Status

| Component | Status | Notes |
|-----------|--------|-------|
| **Schema** | ✅ Complete | 18 tables defined in `schema.ts` |
| **Auth** | ✅ Complete | Convex Auth with email + Google |
| **Core Functions** | ✅ Partial | users, schools, classes implemented |
| **Curriculum Functions** | ⏳ Pending | courses, KCs, lessons, quizzes |
| **Chat Functions** | ⏳ Pending | sessions, messages, mastery tracking |
| **Safety Functions** | ⏳ Pending | safety events, reviews |
| **Consent Functions** | ⏳ Pending | consent records, DSAR |

## Project Structure

```
convex/
├── schema.ts           # Database schema (18 tables)
├── auth.ts             # Auth configuration
├── users.ts            # User profile queries/mutations
├── schools.ts          # School CRUD operations
├── classes.ts          # Classes + teacher/student assignments
├── auth/               # Auth-related functions
├── curriculum/         # (TODO) Courses, KCs, lessons
├── chat/               # (TODO) Chat sessions, messages
├── mastery/            # (TODO) BKT mastery tracking
├── safety/             # (TODO) Safety events
└── consent/            # (TODO) Consent management
```

## Getting Started

### 1. Install Dependencies

```bash
pnpm add convex @convex-dev/auth @auth/core@0.37.0
```

### 2. Initialize Convex

```bash
npx convex dev
```

This will:
- Create a new Convex project
- Generate TypeScript types from your schema
- Start the Convex dev server

### 3. Configure Environment

Create `.env.local` in the project root:

```env
CONVEX_DEPLOYMENT=your-deployment-id
NEXT_PUBLIC_CONVEX_URL=https://your-deployment-id.convex.cloud
```

### 4. Set Up Auth Providers

For Google OAuth:
1. Create a project in [Google Cloud Console](https://console.cloud.google.com/)
2. Enable Google Sign-In
3. Create OAuth credentials
4. Add to Convex auth settings in dashboard

## Schema Overview

### Core Tables
- `userProfiles` - User accounts (linked to Convex Auth)
- `schools` - Partner institutions
- `classes` - Class groups
- `teacherClasses` - Teacher assignments (M:N)
- `studentClasses` - Student enrollments (M:N)

### Curriculum Tables
- `courses` - Subject areas (Math, Physics, etc.)
- `knowledgeComponents` - Learning objectives (KCs)
- `lessonTemplates` - Pre-built lesson plans
- `quizItems` - Assessment questions
- `curriculumEmbeddings` - Vector embeddings for RAG

### Learner State Tables
- `studentKcMastery` - BKT mastery tracking
- `studentInteractions` - Learning event log
- `chatSessions` - Chat threads
- `chatMessages` - Individual messages

### Safety Tables
- `safetyEvents` - Flagged content
- `safetyReviews` - Review audit trail

### Consent Tables
- `consentRecords` - PDPA consent tracking
- `consentAuditLog` - Append-only audit
- `dataSubjectRequests` - DSAR tracking

### Tracking Tables
- `costUsage` - API cost tracking
- `authAuditLog` - Auth security log

## Function Categories

### Queries (Read)
```typescript
import { useQuery } from "convex/react";

const users = useQuery(api.users.getUsersByRole, { role: "student" });
const school = useQuery(api.schools.getSchoolById, { id: schoolId });
const classes = useQuery(api.classes.getClassesByTeacher, { teacherId });
```

### Mutations (Write)
```typescript
import { useMutation } from "convex/react";

const enrollStudent = useMutation(api.classes.enrollStudentInClass);
await enrollStudent({ studentId, classId });
```

### Actions (External)
```typescript
import { useAction } from "convex/react";

const sendEmail = useAction(api.auth.sendVerificationEmail);
await sendEmail({ email: "student@example.com" });
```

## Migration from Supabase

### Auth Migration
| Supabase | Convex |
|----------|--------|
| `createClient(SUPABASE_URL, SUPABASE_ANON_KEY)` | `new ConvexReactClient(CONVEX_URL)` |
| `supabase.auth.getUser()` | `useAuth()` hook |
| `user_profiles` table | `userProfiles` + Convex Auth |
| RLS policies | Function-level authorization |

### Data Migration
1. Export from Supabase:
   ```bash
   psql -c "COPY (SELECT * FROM user_profiles) TO STDOUT WITH CSV HEADER"
   ```
2. Transform to Convex format
3. Import via Convex action or dashboard

## Authorization Patterns

### Require Authentication
```typescript
import { query } from "./_generated/server";

export const getMyProfile = query({
  args: {},
  handler: async (ctx) => {
    const identity = await ctx.auth.getUserIdentity();
    if (!identity) {
      throw new Error("Unauthorized");
    }
    return await ctx.db.get(identity.subject as Id<"userProfiles">);
  },
});
```

### Require Role
```typescript
export const getTeacherClasses = query({
  args: {},
  handler: async (ctx) => {
    const identity = await ctx.auth.getUserIdentity();
    const profile = await ctx.db.get(identity.subject as Id<"userProfiles">);

    if (profile?.role !== "teacher") {
      throw new Error("Teacher only");
    }

    return await ctx.db
      .query("teacherClasses")
      .withIndex("by_teacher", (q) => q.eq("teacherId", identity.subject))
      .collect();
  },
});
```

## Testing

```bash
# Run Convex functions in dev mode
npx convex dev

# Run tests
npx convex test
```

## Deployment

```bash
# Deploy to production
npx convex deploy

# Deploy with specific environment
npx convex deploy --prod
```

## Resources

- [Convex Docs](https://docs.convex.dev/)
- [Convex Auth](https://docs.convex.dev/auth)
- [Convex React SDK](https://docs.convex.dev/react)
- [Migration Plan](../docs/migrations/supabase-to-convex-plan.md)
