/**
 * ================================================================
 * (PARENT) ROUTE GROUP LAYOUT — Parental Guardian Routes
 * ================================================================
 *
 * Layout for parent/guardian pages for consent and child monitoring.
 * Provides consent verification, child progress, and DSR tools.
 *
 * Routes:
 * - /(parent)/dashboard
 * - /(parent)/consent
 * - /(parent)/child/[id]/progress
 * - /(parent)/dsr (data subject request)
 *
 * Features:
 * - Parental consent management
 * - View child's learning progress
 * - Safety concern reporting
 * - Data export/delete (DSR)
 *
 * @see apps/web/app/(auth)/layout.tsx for auth flow
 */

import type { ReactNode } from 'react';

interface ParentLayoutProps {
  children: ReactNode;
}

/**
 * Parent layout — wraps all parent-facing routes
 * TODO: Add parent dashboard chrome (sidebar, child selector, etc.)
 */
export default function ParentLayout({ children }: ParentLayoutProps) {
  return (
    <div className="min-h-screen bg-bg-primary">
      {children}
    </div>
  );
}