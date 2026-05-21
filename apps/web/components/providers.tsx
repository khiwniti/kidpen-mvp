/**
 * ================================================================
 * KIDPEN.SPACE — Combined Providers Component
 * ================================================================
 *
 * Server-compatible provider composition for the Next.js 15 App Router.
 * Wraps all client-side providers needed by the app.
 *
 * Provider order (inside-out):
 * 1. ThemeProvider — dark/light mode (outer for body styling)
 * 2. I18nProvider — internationalization (needs locale detection)
 * 3. TelemetryProvider — Sentry/analytics (outer for error capture)
 *
 * @see apps/web/components/theme-provider.tsx
 * @see apps/web/components/i18n-provider.tsx
 * @see apps/web/components/telemetry-provider.tsx
 */

import { ThemeProvider } from './theme-provider';
import { I18nProvider } from './i18n-provider';
import { TelemetryProvider } from './telemetry-provider';
import { ConvexAuthProvider } from './convex-provider';
import type { ReactNode } from 'react';

/**
 * Root provider composition for kidpen.space
 *
 * Provider order (inside-out):
 * 1. ThemeProvider — dark/light mode
 * 2. I18nProvider — internationalization
 * 3. TelemetryProvider — Sentry/analytics
 * 4. ConvexAuthProvider — Convex React context (queries, mutations, auth)
 *
 * Note: ConvexAuthProvider is innermost because it depends on the client
 * and should wrap all components that use Convex hooks.
 */
export function Providers({ children }: { children: ReactNode }) {
  return (
    <ThemeProvider
      attribute="class"
      defaultTheme="system"
      enableSystem
      disableTransitionOnChange={false}
    >
      <I18nProvider>
        <TelemetryProvider>
          <ConvexAuthProvider>
            {children}
          </ConvexAuthProvider>
        </TelemetryProvider>
      </I18nProvider>
    </ThemeProvider>
  );
}