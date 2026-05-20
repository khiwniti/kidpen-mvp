/**
 * ================================================================
 * (AUTH) ROUTE GROUP LAYOUT — Authentication Routes
 * ================================================================
 *
 * Layout for authentication pages: sign-in, sign-up, forgot-password, etc.
 * Uses route group (auth) convention from Next.js App Router.
 *
 * Routes:
 * - /(auth)/sign-in
 * - /(auth)/sign-up
 * - /(auth)/forgot-password
 * - /(auth)/consent (parental consent flow)
 *
 * @see apps/web/app/page.tsx for root marketing page
 */

import type { ReactNode } from 'react';

interface AuthLayoutProps {
  children: ReactNode;
}

/**
 * Auth layout — wraps all authentication routes
 * No special UI chrome needed, keeps auth flows clean
 */
export default function AuthLayout({ children }: AuthLayoutProps) {
  return (
    <div className="min-h-screen bg-bg-primary">
      {children}
    </div>
  );
}