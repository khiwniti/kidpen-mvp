/**
 * ================================================================
 * KIDPEN.SPACE — Root Page (Marketing Landing)
 * ================================================================
 *
 * Root page at '/' — serves as the marketing landing page.
 * Redirects authenticated users to their dashboard.
 *
 * Route group: (marketing) is implicit at app root
 */

import Link from 'next/link';

// TODO: Replace with actual landing page component from design system
export default function HomePage() {
  return (
    <main className="min-h-screen flex flex-col items-center justify-center p-8">
      <div className="max-w-2xl text-center space-y-8">
        {/* Logo/Brand */}
        <div className="space-y-4">
          <h1 className="text-5xl font-display font-bold text-brand-gold">
            kidpen.space
          </h1>
          <p className="text-xl font-body text-text-secondary">
            คิดเป็น — Socratic AI Tutor
          </p>
        </div>

        {/* Tagline */}
        <p className="text-lg font-body text-text-primary">
          สอนนักเรียนคิด ไม่ให้คำตอบ
        </p>

        {/* CTA Buttons */}
        <div className="flex flex-col sm:flex-row gap-4 justify-center pt-4">
          <Link
            href="/(auth)/sign-in"
            className="px-6 py-3 rounded-lg bg-brand-gold text-text-inverse font-display font-semibold hover:bg-brand-gold-dark transition-colors"
          >
            เข้าสู่ระบบ
          </Link>
          <Link
            href="/(auth)/sign-up"
            className="px-6 py-3 rounded-lg border-2 border-border-strong text-text-primary font-display font-semibold hover:bg-bg-secondary transition-colors"
          >
            สมัครสมาชิก
          </Link>
        </div>

        {/* Demo notice */}
        <p className="text-sm font-body text-text-muted pt-8">
          MVP สำหรับทดสอบระบบ — ยังไม่เปิดให้บริการจริง
        </p>
      </div>
    </main>
  );
}