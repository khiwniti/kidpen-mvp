/**
 * ================================================================
 * KIDPEN.SPACE — Web App Root Layout
 * ================================================================
 *
 * Root layout for the kidpen.space Next.js 15 PWA.
 * Wraps all routes with providers for theming, i18n, and telemetry.
 *
 * Key features:
 * - Thai font preloading (IBM Plex Sans Thai, Outfit, JetBrains Mono)
 * - NextIntlClientProvider for internationalization
 * - ThemeProvider for dark/light mode
 * - TelemetryProvider for Sentry/analytics
 * - Error boundary for graceful error handling
 *
 * @see apps/web/components/providers.tsx for provider composition
 * @see apps/web/app/(auth)|(student)|(teacher)|(parent)/layout.tsx for route layouts
 */

import type { Metadata, Viewport } from 'next';
import { IBM_Plex_Sans_Thai, Outfit, JetBrains_Mono } from 'next/font/google';
import { Providers } from '@/components/providers';
import { ErrorBoundary } from '@/components/error-boundary';
import '@/app/globals.css';

// ================================================================
// FONT CONFIGURATION — Thai-first typography
// ================================================================

/**
 * IBM Plex Sans Thai — Primary Thai body font
 * Used for Thai language content throughout the app
 * @see packages/ui/tailwind-preset.ts for font-thai utility
 */
const ibmPlexSansThai = IBM_Plex_Sans_Thai({
  subsets: ['thai', 'latin'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-body',
  display: 'swap',
});

/**
 * Outfit — Display font for headings and English UI
 * Modern, friendly, matches the "Spark of Joy" brand personality
 * @see packages/ui/tailwind-preset.ts for font-display utility
 */
const outfit = Outfit({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700', '800'],
  variable: '--font-display',
  display: 'swap',
});

/**
 * JetBrains Mono — Monospace for code snippets
 * Clean, readable, ligature support
 * @see packages/ui/tailwind-preset.ts for font-mono utility
 */
const jetbrainsMono = JetBrains_Mono({
  subsets: ['latin'],
  weight: ['400', '500', '600'],
  variable: '--font-mono',
  display: 'swap',
});

// ================================================================
// METADATA
// ================================================================

export const viewport: Viewport = {
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#FEF7EC' }, // --bg-primary
    { media: '(prefers-color-scheme: dark)', color: '#1A1A2E' },  // --bg-elevated-dark
  ],
  width: 'device-width',
  initialScale: 1,
  maximumScale: 5,
  colorScheme: 'light dark',
};

export const metadata: Metadata = {
  metadataBase: new URL(process.env.NEXT_PUBLIC_SITE_URL ?? 'https://kidpen.space'),
  title: {
    default: 'kidpen.space — คิดเป็น',
    template: '%s | kidpen.space',
  },
  description:
    'Socratic AI tutor สำหรับนักเรียน ม.1–ม.3 สอนคิด ไม่ให้คำตอบ',
  keywords: [
    'AI tutor',
    'Socratic',
    'math',
    'Thai education',
    'IPST',
    'มัธยม',
    'เรียนคณิต',
  ],
  authors: [{ name: 'kidpen.space' }],
  creator: 'kidpen.space',
  publisher: 'kidpen.space',
  category: 'Education',
  applicationName: 'kidpen.space',
  formatDetection: {
    telephone: false,
    email: false,
    address: false,
  },
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      'max-video-preview': -1,
      'max-image-preview': 'large',
      'max-snippet': -1,
    },
  },
  openGraph: {
    type: 'website',
    locale: 'th_TH',
    alternateLocale: 'en_US',
    siteName: 'kidpen.space — คิดเป็น',
  },
  twitter: {
    card: 'summary_large_image',
    title: 'kidpen.space — คิดเป็น',
    description: 'Socratic AI tutor สำหรับนักเรียน ม.1–ม.3',
  },
  icons: {
    icon: '/favicon.ico',
    apple: '/apple-touch-icon.png',
  },
  manifest: '/manifest.json',
};

// ================================================================
// ROOT LAYOUT
// ================================================================

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html
      lang="th"
      suppressHydrationWarning
      className={`${ibmPlexSansThai.variable} ${outfit.variable} ${jetbrainsMono.variable}`}
    >
      <head>
        {/* Preconnect to font sources for faster loading */}
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link
          rel="preconnect"
          href="https://fonts.gstatic.com"
          crossOrigin="anonymous"
        />
      </head>

      <body className="min-h-screen bg-bg-primary text-text-primary antialiased">
        <ErrorBoundary>
          <Providers>{children}</Providers>
        </ErrorBoundary>
      </body>
    </html>
  );
}