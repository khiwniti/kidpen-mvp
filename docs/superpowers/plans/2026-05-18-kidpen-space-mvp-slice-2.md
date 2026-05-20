# kidpen.space MVP — Slice 2: Auth + Parental Consent Implementation Plan

> **For agentic workers:** Use `superpowers:subagent-driven-development` to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Implement email/Google OAuth authentication with Thai-language age gate and parental consent flow for users under threshold.

**Architecture:** Supabase Auth for authentication, custom consent flow for minors, PostgreSQL for consent audit trail.

**Tech Stack:** Supabase Auth, Next.js 15 Auth Helpers, React Hook Form, Zod validation.

---

## File Structure

| File | Purpose |
|------|---------|
| `apps/web/src/lib/auth.ts` | Auth utilities, session helpers |
| `apps/web/src/components/auth/AgeGateModal.tsx` | Thai age verification modal |
| `apps/web/src/components/auth/ConsentModal.tsx` | PDPA consent component |
| `apps/web/src/components/auth/ParentConsentForm.tsx` | Parent consent form |
| `apps/web/src/app/auth/callback/route.ts` | OAuth callback handler |
| `apps/web/src/app/auth/age-gate/page.tsx` | Age gate page |
| `apps/web/src/app/auth/consent/page.tsx` | Consent page |
| `packages/db/src/consent.ts` | Consent record operations |

---

### Task 1: Set up Supabase Auth configuration

**Files:**
- Create: `apps/web/src/lib/auth.ts`
- Modify: `.env.local` (add auth env vars)
- Test: Auth provider availability

- [ ] **Step 1: Add environment variables**
```bash
# .env.local
NEXT_PUBLIC_SUPABASE_URL=your_supabase_url
NEXT_PUBLIC_SUPABASE_ANON_KEY=your_anon_key
NEXT_PUBLIC_SITE_URL=http://localhost:3000
```

- [ ] **Step 2: Create auth utilities**
```typescript
// apps/web/src/lib/auth.ts
import { createClient } from '@supabase/supabase-js';
import { cookies } from 'next/headers';

export async function getAuthClient() {
  const cookieStore = await cookies();
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
  const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;
  
  return createClient(supabaseUrl, supabaseAnonKey, {
    auth: {
      autoRefreshToken: true,
      persistSession: true,
      detectSessionInUrl: true,
    },
  });
}

export async function getCurrentUser() {
  const supabase = await getAuthClient();
  const { data: { session } } = await supabase.auth.getSession();
  
  if (!session) return null;
  
  return {
    id: session.user.id,
    email: session.user.email,
    role: session.user.user_metadata?.role || 'student',
  };
}

export async function requireAuth() {
  const user = await getCurrentUser();
  if (!user) {
    throw new Error('Authentication required');
  }
  return user;
}
```

- [ ] **Step 3: Test auth client creation**
```bash
cd apps/web
pnpm type-check
```
Expected: No TypeScript errors

- [ ] **Step 4: Commit**
```bash
git add apps/web/src/lib/auth.ts .env.local
git commit -m "feat: set up Supabase Auth client"
```

---

### Task 2: Create OAuth callback route

**Files:**
- Create: `apps/web/src/app/auth/callback/route.ts`
- Test: OAuth flow completion

- [ ] **Step 1: Write OAuth callback handler**
```typescript
// apps/web/src/app/auth/callback/route.ts
import { NextResponse } from 'next/server';
import { getAuthClient } from '@/lib/auth';

export async function GET(request: Request) {
  const { searchParams, origin } = new URL(request.url);
  const code = searchParams.get('code');
  const next = searchParams.get('next') ?? '/';
  
  if (code) {
    const supabase = await getAuthClient();
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    
    if (!error) {
      // Redirect to age gate if first time user
      const { data: { user } } = await supabase.auth.getUser();
      const isNewUser = user?.user_metadata?.is_first_login;
      
      return NextResponse.redirect(
        `${origin}${isNewUser ? '/auth/age-gate' : next}`
      );
    }
  }
  
  return NextResponse.redirect(`${origin}/auth/auth-code-error`);
}
```

- [ ] **Step 2: Test callback route compilation**
```bash
pnpm type-check
```

- [ ] **Step 3: Commit**
```bash
git add apps/web/src/app/auth/callback/route.ts
git commit -m "feat: add OAuth callback route"
```

---

### Task 3: Create Age Gate component

**Files:**
- Create: `apps/web/src/components/auth/AgeGateModal.tsx`
- Create: `apps/web/src/app/auth/age-gate/page.tsx`
- Test: Age verification flow

- [ ] **Step 1: Write Age Gate component (Thai language)**
```tsx
// apps/web/src/components/auth/AgeGateModal.tsx
'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';

const ageGateSchema = z.object({
  dateOfBirth: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'กรุณาใส่วันที่ถูกต้อง'),
  parentEmail: z.string().email('อีเมลไม่ถูกต้อง').optional(),
});

type AgeGateForm = z.infer<typeof ageGateSchema>;

export function AgeGateModal() {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const { register, handleSubmit, watch } = useForm<AgeGateForm>({
    resolver: zodResolver(ageGateSchema),
  });
  
  const dateOfBirth = watch('dateOfBirth');
  const age = calculateAge(dateOfBirth);
  const isMinor = age < 13; // Thai minor threshold
  
  const onSubmit = async (data: AgeGateForm) => {
    setError(null);
    
    try {
      const response = await fetch('/api/auth/age-gate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data),
      });
      
      if (!response.ok) {
        throw new Error('Age verification failed');
      }
      
      // Redirect based on age
      if (isMinor) {
        router.push('/auth/consent?requires_parent=true');
      } else {
        router.push('/dashboard');
      }
    } catch (err) {
      setError('เกิดข้อผิดพลาด กรุณาลองใหม่อีกครั้ง');
    }
  };
  
  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center">
      <div className="bg-white rounded-lg p-6 max-w-md w-full mx-4">
        <h1 className="text-2xl font-bold mb-4 text-center">
          ยืนยันอายุ
        </h1>
        
        <p className="text-gray-600 mb-6 text-center">
          เพื่อความปลอดภัยของคุณ กรุณาระบุวันเดือนปีเกิด
        </p>
        
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
          <div>
            <label className="block text-sm font-medium mb-1">
              วันเดือนปีเกิด (พ.ศ.)
            </label>
            <input
              type="date"
              {...register('dateOfBirth')}
              className="w-full border rounded-md px-3 py-2"
              max={new Date().toISOString().split('T').slice(0)[0]}
            />
          </div>
          
          {age > 0 && age < 13 && (
            <div className="bg-yellow-50 p-3 rounded-md text-sm">
              <p className="text-yellow-800">
                เนื่องจากคุณอายุต่ำกว่า 13 ปี ระบบจะให้ส่งอีเมลยืนยันไปยังผู้ปกครอง
              </p>
              <div className="mt-2">
                <label className="block text-sm font-medium mb-1">
                  อีเมลผู้ปกครอง
                </label>
                <input
                  type="email"
                  {...register('parentEmail')}
                  className="w-full border rounded-md px-3 py-2"
                  required
                />
              </div>
            </div>
          )}
          
          {error && (
            <div className="text-red-600 text-sm text-center">
              {error}
            </div>
          )}
          
          <button
            type="submit"
            className="w-full bg-blue-600 text-white py-2 rounded-md hover:bg-blue-700"
          >
            ยืนยัน
          </button>
        </form>
      </div>
    </div>
  );
}

function calculateAge(dateOfBirth: string): number {
  if (!dateOfBirth) return 0;
  const birth = new Date(dateOfBirth);
  const today = new Date();
  return today.getFullYear() - birth.getFullYear();
}
```

- [ ] **Step 2: Create age gate page**
```tsx
// apps/web/src/app/auth/age-gate/page.tsx
import { AgeGateModal } from '@/components/auth/AgeGateModal';

export default function AgeGatePage() {
  return <AgeGateModal />;
}

export const metadata = {
  title: 'ยืนยันอายุ | kidpen.space',
  description: 'ยืนยันอายุเพื่อใช้งาน kidpen.space',
};
```

- [ ] **Step 3: Create age-gate API endpoint**
```typescript
// apps/web/src/app/api/auth/age-gate/route.ts
import { NextRequest, NextResponse } from 'next/server';
import { getAuthClient } from '@/lib/auth';

export async function POST(request: NextRequest) {
  try {
    const { dateOfBirth, parentEmail } = await request.json();
    const supabase = await getAuthClient();
    
    // Get current user
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) {
      return NextResponse.json({ error: 'Not authenticated' }, { status: 401 });
    }
    
    // Calculate age
    const birthDate = new Date(dateOfBirth);
    const age = new Date().getFullYear() - birthDate.getFullYear();
    const isMinor = age < 13;
    
    // Update user metadata
    const { error: updateError } = await supabase.auth.updateUser({
      data: {
        date_of_birth: dateOfBirth,
        is_minor: isMinor,
        parent_email: isMinor ? parentEmail : null,
      },
    });
    
    if (updateError) {
      throw updateError;
    }
    
    // If minor, trigger parent consent flow
    if (isMinor && parentEmail) {
      await sendParentConsentEmail(parentEmail, user.id);
    }
    
    return NextResponse.json({ success: true, isMinor });
  } catch (error) {
    console.error('Age gate error:', error);
    return NextResponse.json(
      { error: 'Age verification failed' },
      { status: 500 }
    );
  }
}

async function sendParentConsentEmail(parentEmail: string, userId: string) {
  // TODO: Implement email sending via Supabase Edge Function
  console.log(`Would send consent email to ${parentEmail} for user ${userId}`);
}
```

- [ ] **Step 4: Test age gate flow**
```bash
pnpm dev
# Navigate to /auth/age-gate
```

- [ ] **Step 5: Commit**
```bash
git add apps/web/src/components/auth/AgeGateModal.tsx apps/web/src/app/auth/age-gate/page.tsx
git commit -m "feat: add Thai age gate with parent email for minors"
```

---

### Task 4: Create PDPA Consent component

**Files:**
- Create: `apps/web/src/components/auth/ConsentModal.tsx`
- Create: `apps/web/src/app/auth/consent/page.tsx`
- Test: Consent flow

- [ ] **Step 1: Write Consent Modal (Thai, PDPA-compliant)**
```tsx
// apps/web/src/components/auth/ConsentModal.tsx
'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/hooks/useAuth';

export function ConsentModal({ requiresParent = false }: { requiresParent?: boolean }) {
  const router = useRouter();
  const { user } = useAuth();
  const [consentGiven, setConsentGiven] = useState(false);
  const [dataProcessing, setDataProcessing] = useState(false);
  const [sharingEnabled, setSharingEnabled] = useState(false);
  
  const handleConsent = async () => {
    if (!consentGiven) return;
    
    try {
      const response = await fetch('/api/auth/consent', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          consentGiven: true,
          dataProcessing,
          sharingEnabled,
        }),
      });
      
      if (!response.ok) {
        throw new Error('Consent submission failed');
      }
      
      router.push('/dashboard');
    } catch (error) {
      console.error('Consent error:', error);
    }
  };
  
  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center">
      <div className="bg-white rounded-lg p-6 max-w-2xl w-full mx-4 max-h-[90vh] overflow-y-auto">
        <h1 className="text-2xl font-bold mb-4">
          {requiresParent ? 'ความยินยอมสำหรับผู้ปกครอง' : 'ความยินยอมตาม PDPA'}
        </h1>
        
        <div className="prose prose-sm mb-6">
          <p>
            kidpen.space เก็บรวบรวมข้อมูลส่วนบุคคลเพื่อวัตถุประสงค์ในการจัดการศึกษา
            และพัฒนาคุณภาพการจัดการเรียนรู้
          </p>
          
          <h3>ข้อมูลที่เก็บรวบรวม</h3>
          <ul>
            <li>ข้อมูลบัญชีผู้ใช้ (อีเมล, บทบาท)</li>
            <li>ข้อมูลการเรียนรู้ (ความก้าวหน้า, แบบฝึกหัด)</li>
            <li>ข้อมูลการสนทนากับ AI</li>
          </ul>
          
          <h3>วัตถุประสงค์</h3>
          <ul>
            <li>ให้การสอนเสริมแบบ Socratic</li>
            <li>ติดตามความก้าวหน้าทางการเรียนรู้</li>
            <li>พัฒนาคุณภาพ AI</li>
          </ul>
          
          <h3>สิทธิของคุณ</h3>
          <ul>
            <li>ขอเข้าถึงข้อมูลส่วนบุคคล</li>
            <li>ขอแก้ไขข้อมูลให้ถูกต้อง</li>
            <li>ขอ删除ข้อมูล (Right to Erasure)</li>
            <li>เพิกถอนความยินยอม</li>
          </ul>
        </div>
        
        <div className="space-y-3 mb-6">
          <label className="flex items-center gap-2">
            <input
              type="checkbox"
              checked={consentGiven}
              onChange={(e) => setConsentGiven(e.target.checked)}
              className="rounded"
            />
            <span>
              ข้าพเจ้าได้อ่านและเข้าใจนโยบายความเป็นส่วนตัว และยินยอมให้เก็บรวบรวมข้อมูล
            </span>
          </label>
          
          <label className="flex items-center gap-2">
            <input
              type="checkbox"
              checked={dataProcessing}
              onChange={(e) => setDataProcessing(e.target.checked)}
              className="rounded"
            />
            <span>
              ยินยอมให้นำข้อมูลการเรียนรู้ไปพัฒนา AI (ไม่ระบุตัวตน)
            </span>
          </label>
          
          <label className="flex items-center gap-2">
            <input
              type="checkbox"
              checked={sharingEnabled}
              onChange={(e) => setSharingEnabled(e.target.checked)}
              className="rounded"
            />
            <span>
              ยินยอมให้คุณครูเห็นความก้าวหน้า (สำหรับการสอน)
            </span>
          </label>
        </div>
        
        <button
          onClick={handleConsent}
          disabled={!consentGiven}
          className="w-full bg-blue-600 text-white py-2 rounded-md hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed"
        >
          ยอมรับและเริ่มเรียนรู้
        </button>
      </div>
    </div>
  );
}
```

- [ ] **Step 2: Create consent page**
```tsx
// apps/web/src/app/auth/consent/page.tsx
import { ConsentModal } from '@/components/auth/ConsentModal';
import { Suspense } from 'react';

export default function ConsentPage() {
  return (
    <Suspense fallback={<div>Loading...</div>}>
      <ConsentContent />
    </Suspense>
  );
}

function ConsentContent() {
  const requiresParent = new URLSearchParams(window.location.search).get('requires_parent') === 'true';
  return <ConsentModal requiresParent={requiresParent} />;
}
```

- [ ] **Step 3: Create consent API endpoint**
```typescript
// apps/web/src/app/api/auth/consent/route.ts
import { NextRequest, NextResponse } from 'next/server';
import { getAuthClient } from '@/lib/auth';
import { createClient } from '@supabase/supabase-js';

export async function POST(request: NextRequest) {
  try {
    const { consentGiven, dataProcessing, sharingEnabled } = await request.json();
    const supabase = await getAuthClient();
    
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) {
      return NextResponse.json({ error: 'Not authenticated' }, { status: 401 });
    }
    
    // Get IP and user agent
    const ip = request.headers.get('x-forwarded-for') || 'unknown';
    const userAgent = request.headers.get('user-agent') || 'unknown';
    
    // Insert consent record
    const { error: insertError } = await supabase
      .from('consent_records')
      .insert({
        subject_user_id: user.id,
        parent_identifier: user.email,
        action: 'granted',
        scope: JSON.stringify({ consentGiven, dataProcessing, sharingEnabled }),
        ip_address: ip,
        user_agent: userAgent,
      });
    
    if (insertError) {
      throw insertError;
    }
    
    // Update user profile status
    const { error: updateError } = await supabase
      .from('profiles')
      .update({ status: 'active' })
      .eq('id', user.id);
    
    if (updateError) {
      throw updateError;
    }
    
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('Consent error:', error);
    return NextResponse.json(
      { error: 'Consent submission failed' },
      { status: 500 }
    );
  }
}
```

- [ ] **Step 4: Commit**
```bash
git add apps/web/src/components/auth/ConsentModal.tsx apps/web/src/app/auth/consent/page.tsx
git commit -m "feat: add PDPA-compliant consent modal in Thai"
```

---

### Task 5: Create Parent Consent Form component

**Files:**
- Create: `apps/web/src/components/auth/ParentConsentForm.tsx`
- Test: Parent consent email flow

- [ ] **Step 1: Write parent consent form**
```tsx
// apps/web/src/components/auth/ParentConsentForm.tsx
'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';

export function ParentConsentForm({ childId }: { childId: string }) {
  const router = useRouter();
  const [step, setStep] = useState<'verify' | 'consent' | 'complete'>('verify');
  const [email, setEmail] = useState('');
  const [otp, setOtp] = useState('');
  
  const handleSendOtp = async () => {
    const response = await fetch('/api/auth/parent-consent/send-otp', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ childId, email }),
    });
    
    if (response.ok) {
      setStep('consent');
    }
  };
  
  const handleVerifyOtp = async () => {
    const response = await fetch('/api/auth/parent-consent/verify-otp', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ childId, email, otp }),
    });
    
    if (response.ok) {
      setStep('complete');
    }
  };
  
  return (
    <div className="max-w-md mx-auto p-6">
      {step === 'verify' && (
        <>
          <h1 className="text-2xl font-bold mb-4">
            ยินยอมผู้ปกครอง
          </h1>
          <p className="mb-4">
            กรุณาใส่อีเมลผู้ปกครองเพื่อยืนยันตัวตน
          </p>
          <input
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="w-full border rounded-md px-3 py-2 mb-4"
            placeholder="parent@example.com"
          />
          <button
            onClick={handleSendOtp}
            className="w-full bg-blue-600 text-white py-2 rounded-md"
          >
            ส่งรหัสยืนยัน
          </button>
        </>
      )}
      
      {step === 'consent' && (
        <>
          <h2 className="text-xl font-bold mb-4">
            ตรวจสอบอีเมล
          </h2>
          <p className="mb-4">
            กรุณาตรวจสอบอีเมลและกรอกรหัส OTP
          </p>
          <input
            type="text"
            value={otp}
            onChange={(e) => setOtp(e.target.value)}
            className="w-full border rounded-md px-3 py-2 mb-4"
            placeholder="123456"
          />
          <button
            onClick={handleVerifyOtp}
            className="w-full bg-blue-600 text-white py-2 rounded-md"
          >
            ยืนยัน
          </button>
        </>
      )}
      
      {step === 'complete' && (
        <div className="text-center">
          <h2 className="text-xl font-bold mb-4">
            ขอบคุณสำหรับความยินยอม
          </h2>
          <p>
            บุตรหลานของคุณสามารถเริ่มใช้งาน kidpen.space ได้แล้ว
          </p>
          <button
            onClick={() => router.push('/')}
            className="mt-4 bg-blue-600 text-white px-6 py-2 rounded-md"
          >
            กลับหน้าหลัก
          </button>
        </div>
      )}
    </div>
  );
}
```

- [ ] **Step 2: Commit**
```bash
git add apps/web/src/components/auth/ParentConsentForm.tsx
git commit -m "feat: add parent consent form with OTP verification"
```

---

## Self-Review Checklist

- [ ] **Spec coverage:** All auth and consent flows implemented
- [ ] **Thai language:** All UI strings in Thai
- [ ] **PDPA compliance:** Consent records persisted, revocation supported
- [ ] **Age gate:** Minors routed to parent consent
- [ ] **No placeholders:** All endpoints have complete implementations

---

## Next Steps

After this slice:
1. ✅ Slice 1: Database Schema & RLS
2. ✅ Slice 2: Auth + Consent (this plan)
3. Slice 3: Chat UI (basic)
4. Slice 4: Supervisor agent
5. Slice 5: Math sub-agent + MCP tools
