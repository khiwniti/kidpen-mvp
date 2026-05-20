/**
 * Sentry Client-Side Configuration for Kidpen Web
 *
 * This file configures Sentry for client-side error tracking and performance monitoring.
 * Environment variables:
 *   NEXT_PUBLIC_SENTRY_DSN: Your Sentry DSN (optional, will skip init if not set)
 *   NEXT_PUBLIC_SENTRY_ENVIRONMENT: Environment name (defaults to 'development')
 */

import * as Sentry from '@sentry/nextjs';

const SENTRY_DSN = process.env.NEXT_PUBLIC_SENTRY_DSN;
const SENTRY_ENVIRONMENT = process.env.NEXT_PUBLIC_SENTRY_ENVIRONMENT ||
  process.env.NODE_ENV === 'production' ? 'production' : 'development';

// Only initialize if DSN is provided
const isSentryEnabled = Boolean(SENTRY_DSN);

if (isSentryEnabled) {
  Sentry.init({
    dsn: SENTRY_DSN,

    // Set environment
    environment: SENTRY_ENVIRONMENT,

    // Enable debugging in development
    debug: SENTRY_ENVIRONMENT === 'development',

    // Performance monitoring
    tracesSampleRate: SENTRY_ENVIRONMENT === 'production' ? 0.1 : 1.0,

    // Enable replay on errors in production
    replaysSessionSampleRate: SENTRY_ENVIRONMENT === 'production' ? 0.1 : 0,
    replaysOnErrorSampleRate: SENTRY_ENVIRONMENT === 'production' ? 1.0 : 0,

    // Core Sentry options
    sendClientReports: true,
    attachStacktrace: true,
    normalizeDepth: 10,

    // Ignore common noise in development
    ignoreErrors: [
      'ResizeObserver loop',
      'Non-Error promise rejection captured',
      'Network request failed', // Let axios/http clients handle this
    ],

    // Breadcrumbs behavior
    maxBreadcrumbs: 50,
    attachHints: true,

    // Before send hook for filtering PII
    beforeSend: (event, hint) => {
      // Filter out potential PII in development
      if (SENTRY_ENVIRONMENT === 'development') {
        // Remove query params that might contain sensitive data
        if (event.request?.query_string) {
          // Keep URL but strip query parameters
          const urlParts = (event.request.url || '').split('?');
          event.request.url = urlParts[0];
        }
      }
      return event;
    },

    // Before send transaction hook
    beforeSendTransaction: (transaction) => {
      // Filter out health check endpoints
      if (transaction.tags?.path === '/api/health') {
        return null;
      }
      return transaction;
    },
  });

  console.log(`Sentry initialized (${SENTRY_ENVIRONMENT})`);
}

export { isSentryEnabled };
export default Sentry;