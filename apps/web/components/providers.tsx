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
import type { ReactNode } from 'react';

export function Providers({ children }: { children: ReactNode }) {
  return (
    <ThemeProvider
      attribute="class"
      defaultTheme="system"
      enableSystem
      disableTransitionOnChange={false}
    >
      <I18nProvider>
        <TelemetryProvider>{children}</TelemetryProvider>
      </I18nProvider>
    </ThemeProvider>
  );
}