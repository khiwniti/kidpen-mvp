'use client';

/**
 * ================================================================
 * THEME PROVIDER — Dark/Light Mode Support
 * ================================================================
 *
 * Wraps next-themes for consistent theming across the app.
 * Uses 'class' attribute strategy for Tailwind dark mode.
 *
 * @see packages/ui/tokens.css for --bg-primary, --text-primary etc.
 */

import { ThemeProvider as NextThemesProvider } from 'next-themes';
import type { ThemeProviderProps } from 'next-themes';

export function ThemeProvider({ children, ...props }: ThemeProviderProps) {
  return <NextThemesProvider {...props}>{children}</NextThemesProvider>;
}