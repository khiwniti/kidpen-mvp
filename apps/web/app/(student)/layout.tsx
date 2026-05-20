/**
 * ================================================================
 * (STUDENT) ROUTE GROUP LAYOUT — Learner Routes
 * ================================================================
 *
 * Layout for student-facing pages after authentication.
 * Provides the main learning interface with chat and mastery tracking.
 *
 * Routes:
 * - /(student)/dashboard
 * - /(student)/subjects
 * - /(student)/learn/[kc]
 * - /(student)/progress
 * - /(student)/settings
 *
 * Features:
 * - Chat interface for Socratic tutoring
 * - Subject/KC selection
 * - XP and streak display
 * - Mastery progress tracking
 *
 * @see apps/web/app/(auth)/layout.tsx for auth flow
 */

import type { ReactNode } from 'react';

interface StudentLayoutProps {
  children: ReactNode;
}

/**
 * Student layout — wraps all learner-facing routes
 * TODO: Add student dashboard chrome (sidebar, header, etc.)
 */
export default function StudentLayout({ children }: StudentLayoutProps) {
  return (
    <div className="min-h-screen bg-bg-primary">
      {children}
    </div>
  );
}