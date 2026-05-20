'use client';

/**
 * ================================================================
 * TELEMETRY PROVIDER — Sentry + Analytics
 * ================================================================
 *
 * Wraps Sentry error tracking and optional analytics.
 * Captures both frontend errors and performance metrics.
 *
 * Environment variables:
 * - NEXT_PUBLIC_SENTRY_DSN — Sentry data source
 * - NEXT_PUBLIC_VERCEL_ANALYTICS — Vercel analytics ID
 *
 * @see apps/web/lib/telemetry.ts for OpenTelemetry setup
 */

import { SentryProvider } from './sentry-provider';
import type { ReactNode } from 'react';

interface TelemetryProviderProps {
  children: ReactNode;
}

export function TelemetryProvider({ children }: TelemetryProviderProps) {
  // Wrap with Sentry for error tracking in production
  return <SentryProvider>{children}</SentryProvider>;
}