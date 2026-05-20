'use client';

/**
 * ================================================================
 * SENTRY PROVIDER — Error Tracking
 * ================================================================
 *
 * Initializes Sentry for frontend error tracking and performance monitoring.
 * Only active in production builds.
 *
 * @see https://docs.sentry.io/platforms/javascript/nextjs/
 */

import * as Sentry from '@sentry/nextjs';
import { useEffect } from 'react';
import type { ReactNode } from 'react';

interface SentryProviderProps {
  children: ReactNode;
}

export function SentryProvider({ children }: SentryProviderProps) {
  useEffect(() => {
    // Initialize Sentry only on client side
    if (process.env.NODE_ENV === 'production' && process.env.NEXT_PUBLIC_SENTRY_DSN) {
      Sentry.init({
        dsn: process.env.NEXT_PUBLIC_SENTRY_DSN,
        // Enable debug mode in development
        debug: process.env.NODE_ENV === 'development',
        // Normalize paths across deployments
        normalizeDepth: 5,
        // CaptureUnhandledRejections
        unhandledRejection: true,
        // Performance monitoring
        tracesSampleRate: process.env.NODE_ENV === 'production' ? 0.1 : 1.0,
        // Replay for debugging session issues
        replaysSessionSampleRate: 0.1,
        replaysOnErrorSampleRate: 1.0,
      });
    }
  }, []);

  return <>{children}</>;
}