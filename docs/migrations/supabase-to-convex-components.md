# Supabase → Convex Component Migration Guide

**Date**: 2026-05-20  
**Status**: In Progress - Frontend Integration  
**Migration**: Supabase Client → Convex React Hooks

---

## Quick Reference

### Before (Supabase)
```tsx
import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/lib/supabase';

function SchoolList() {
  const { data: schools, isLoading } = useQuery({
    queryKey: ['schools'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('schools')
        .select('*');
      if (error) throw error;
      return data;
    },
  });

  if (isLoading) return <LoadingSpinner />;
  return <div>{schools?.map(school => <SchoolCard key={school.id} school={school} />)}</div>;
}
```

### After (Convex)
```tsx
import { useQuery } from 'convex/react';
import { api } from '@/convex/_generated/api';

function SchoolList() {
  const schools = useQuery(api.schools.getAllSchools);

  if (!schools) return <LoadingSpinner />;
  return <div>{schools.map(school => <SchoolCard key={school.id} school={school} />)}</div>;
}
```

---

## Key Differences

| Aspect | Supabase | Convex |
|--------|----------|--------|
| **Client** | `@supabase/supabase-js` | `convex/react` |
| **State** | React Query + manual | Built-in reactive state |
| **Types** | Manual or generated | Auto-generated from schema |
| **Real-time** | Manual subscriptions | Automatic (hooks re-run on change) |
| **Auth** | `useAuth()` from custom hook | `useConvexAuth()` from `convex/react` |
| **Error handling** | Try/catch in queryFn | Error boundaries |
| **Loading state** | `isLoading` boolean | `data === undefined` |

---

## Migration Patterns by Use Case

### 1. Fetching a Single Record

**Supabase:**
```tsx
const { data: user } = useQuery({
  queryKey: ['user', userId],
  queryFn: async () => {
    const { data, error } = await supabase
      .from('user_profiles')
      .select('*')
      .eq('id', userId)
      .single();
    if (error) throw error;
    return data;
  },
});
```

**Convex:**
```tsx
import { useCurrentUser } from '@/lib/hooks/use-convex';

const user = useCurrentUser(userId);
```

### 2. Fetching Lists with Filters

**Supabase:**
```tsx
const { data: students } = useQuery({
  queryKey: ['students', classId],
  queryFn: async () => {
    const { data, error } = await supabase
      .from('student_classes')
      .select(`
        user_profiles (
          id,
          name,
          email
        )
      `)
      .eq('class_id', classId);
    if (error) throw error;
    return data;
  },
});
```

**Convex:**
```tsx
import { useClassStudents } from '@/lib/hooks/use-convex';

const students = useClassStudents(classId);
```

### 3. Mutations (Insert/Update/Delete)

**Supabase:**
```tsx
const mutation = useMutation({
  mutationFn: async (data) => {
    const { data: result, error } = await supabase
      .from('user_profiles')
      .update(data)
      .eq('id', userId)
      .select()
      .single();
    if (error) throw error;
    return result;
  },
  onSuccess: () => {
    queryClient.invalidateQueries(['user', userId]);
  },
});
```

**Convex:**
```tsx
import { useUpdateUser } from '@/lib/hooks/use-convex';

const updateUser = useUpdateUser();

const handleUpdate = async (data) => {
  await updateUser({ id: userId, ...data });
  // No manual invalidation needed - reactive!
};
```

### 4. Authentication State

**Supabase:**
```tsx
import { useAuth } from '@/hooks/use-auth';

function MyComponent() {
  const { user, isLoading, isAuthenticated } = useAuth();

  if (isLoading) return <LoadingSpinner />;
  if (!isAuthenticated) return <LoginPrompt />;

  return <div>Welcome, {user?.email}!</div>;
}
```

**Convex:**
```tsx
import { useConvexAuth } from 'convex/react';

function MyComponent() {
  const { isAuthenticated, isLoading, user } = useConvexAuth();

  if (isLoading) return <LoadingSpinner />;
  if (!isAuthenticated) return <LoginPrompt />;

  return <div>Welcome, {user?.email}!</div>;
}
```

---

## Component Migration Checklist

### Phase 1: Authentication Components

- [ ] `apps/web/components/auth/user-provider.tsx` → Remove (Convex handles auth)
- [ ] `apps/web/components/auth/auth-boundary.tsx` → Replace with Convex auth boundary
- [ ] `apps/web/app/(auth)/layout.tsx` → Use `useConvexAuth()` for redirect logic

### Phase 2: User Profile Components

- [ ] `apps/web/components/user/profile-form.tsx` → Use `useCurrentUser()`
- [ ] `apps/web/app/(parent)/parent-dashboard.tsx` → Use `useConsentStatus()`
- [ ] `apps/web/components/parent/ChildSummary.tsx` → Use `useStudentSessions()`

### Phase 3: School & Class Components

- [ ] `apps/web/components/school/school-select.tsx` → Use `useSchools()`
- [ ] `apps/web/components/class/class-list.tsx` → Use `useTeacherClasses()`
- [ ] `apps/web/components/class/student-list.tsx` → Use `useClassStudents()`

### Phase 4: Curriculum Components

- [ ] `apps/web/components/curriculum/course-list.tsx` → Use `useCourses()`
- [ ] `apps/web/components/curriculum/kc-tree.tsx` → Use `useCourseKCs()`
- [ ] `apps/web/components/curriculum/lesson-viewer.tsx` → Use `useKCLessons()`

### Phase 5: Chat Components

- [ ] `apps/web/components/chat/chat-list.tsx` → Use `useStudentSessions()`
- [ ] `apps/web/components/chat/message-list.tsx` → Use `useChatSession()`
- [ ] `apps/web/components/chat/chat-input.tsx` → Use `useAddMessage()`

### Phase 6: Mastery Components

- [ ] `apps/web/components/mastery/mastery-chart.tsx` → Use `useMasterySummary()`
- [ ] `apps/web/components/mastery/kc-progress.tsx` → Use `useKCMastery()`

### Phase 7: Safety Components

- [ ] `apps/web/components/teacher/SafetyQueue.tsx` → Use `usePendingSafetyEvents()`
- [ ] `apps/web/components/safety/safety-form.tsx` → Use Convex mutations

---

## Step-by-Step Migration Process

### Step 1: Identify Supabase Usage

Find all files using Supabase:
```bash
grep -r "from '@/lib/supabase'" apps/web/
grep -r "supabase\." apps/web/
grep -r "useQuery.*supabase" apps/web/
```

### Step 2: Replace Query Patterns

For each file:
1. Find the query/mutation
2. Look up equivalent Convex hook in `lib/hooks/use-convex.ts`
3. Replace the hook call
4. Update loading/error states

### Step 3: Remove Supabase Provider

Once all components migrated:
1. Remove `SupabaseProvider` from `components/providers.tsx`
2. Remove `supabase.ts` client file
3. Remove `@supabase/supabase-js` dependency

### Step 4: Test Each Flow

Test these critical paths:
- [ ] User signup/login
- [ ] Parent consent flow
- [ ] Teacher creating a class
- [ ] Student joining a class
- [ ] Chat session creation
- [ ] Safety event reporting

---

## Common Gotchas

### 1. Loading States

**Wrong:**
```tsx
const data = useQuery(api.users.getUserById, { id });
if (!data) return null; // ❌ Always renders null
```

**Right:**
```tsx
const data = useQuery(api.users.getUserById, userId ? { id: userId } : skip);
if (!data) return <LoadingSpinner />; // ✅ Proper loading state
```

### 2. Optional Queries

Use the `skip` pattern for optional queries:

```tsx
import { skip } from 'convex/react';

function MyComponent({ userId }: { userId?: string }) {
  const user = useQuery(
    api.users.getUserById,
    userId ? { id: userId } : skip
  );
  // ...
}
```

### 3. Mutation Error Handling

**Wrong:**
```tsx
const updateUser = useMutation(api.users.updateUser);
// No error handling
```

**Right:**
```tsx
const updateUser = useMutation(api.users.updateUser);

try {
  await updateUser({ id, name });
} catch (error) {
  setError('Failed to update user');
}
```

### 4. Real-time Updates

Convex automatically re-runs queries when data changes. No need for:
- Manual revalidation
- `queryClient.invalidateQueries()`
- Subscription setup

---

## Environment Variables

Add to `.env.local`:

```bash
# Convex backend
NEXT_PUBLIC_CONVEX_URL=https://your-app.convex.cloud

# For local development
CONVEX_DEPLOYMENT=dev:your-app
```

---

## Testing the Migration

### 1. Verify Convex Connection

```bash
npx convex dev
```

Should see:
```
✓ Connected to deployment
✓ Schema synced
✓ Functions ready
```

### 2. Test in Browser

Open DevTools Console, should see:
```
[Convex] Connected to wss://your-app.convex.cloud
[Convex] Auth state: authenticated
```

### 3. Check Network Tab

- No Supabase requests (`supabase.co`)
- Convex requests to `your-app.convex.cloud`

---

## Resources

- [Convex React Docs](https://docs.convex.dev/react)
- [Convex Auth Guide](https://docs.convex.dev/auth)
- [Migration Plan](./supabase-to-convex-plan.md)
- [Backend Migration Summary](../../convex/MIGRATION_SUMMARY.md)
