/**
 * Lighthouse CI Configuration for Kidpen Web
 *
 * This configuration runs Lighthouse CI against key routes to ensure
 * performance, accessibility, and best practices are maintained.
 *
 * Targets:
 * - Performance score >= 85 (mobile)
 * - Accessibility score >= 90
 * - PWA compliance
 *
 * Usage: lhci autorun
 */

module.exports = {
  ci: {
    collect: {
      // URLs to run Lighthouse against
      urls: [
        'http://localhost:3000/',                    // Marketing/home page
        'http://localhost:3000/dashboard',           // Dashboard (requires auth in production)
        'http://localhost:3000/learn/kc_001',        // Learning page example
      ],

      // Number of runs per URL (median is used)
      numberOfRuns: 3,

      // Puppeteer settings for local runs
      startServerCommand: 'npm run start', // Assumes built app
      startDelay: 5000,

      // Mobile settings (emulate Pixel 2)
      settings: {
        preset: 'perf',
        throttling: {
          // Simulated mobile 4G
          rttMs: 40,
          throughputKbps: 10 * 1024, // 10 Mbps
          cpuSlowdownMultiplier: 4,
          requestLatencyMs: 0,
          downloadThroughputKbps: 0,
          uploadThroughputKbps: 0,
        },
        formFactor: 'mobile',
        screenEmulation: {
          mobile: true,
          width: 412,
          height: 823,
          deviceScaleFactor: 2.625,
          disabled: false,
        },
        onlyCategories: ['performance', 'accessibility', 'pwa', 'best-practices'],
      },
    },

    assert: {
      // Performance assertions (mobile)
      assertions: {
        // Core Performance
        'first-contentful-paint': ['warn', { maxNumericValue: 3000 }],
        'largest-contentful-paint': ['warn', { maxNumericValue: 5000 }],
        'cumulative-layout-shift': ['error', { maxNumericValue: 0.1 }],
        'total-blocking-time': ['error', { maxNumericValue: 500 }],
        'speed-index': ['error', { maxNumericValue: 5000 }],
        'interactive': ['error', { maxNumericValue: 8000 }],

        // Performance budget
        'uses-optimized-images': 'warn',
        'uses-text-compression': 'error',
        'uses-rel-preconnect': 'warn',
        'render-blocking-resources': 'warn',

        // Bundle size (warning only as actual check is in check-bundle.ts)
        'network-requests': ['warn', { maxLength: 50 }],

        // Accessibility
        'accessibility': ['error', { minScore: 0.9 }],
        'color-contrast': 'error',
        'document-title': 'error',
        'html-has-lang': 'error',
        'meta-viewport': 'error',

        // PWA
        'service-worker': 'error',
        'installable-manifest': 'error',
        'apple-touch-icon': 'warning',
        'maskable-icon': 'warning',

        // Best practices
        'uses-https': 'error',
        'no-vulnerable-libraries': 'error',
        'csp-xss': 'warn',
      },
    },

    upload: {
      // Upload target (configure for your CI environment)
      // For temporary storage during development, use 'temporary-public-storage'
      target: process.env.LHCI_UPLOAD_TARGET || 'temporary-public-storage',

      // Server endpoint (for permanent storage)
      serverBaseUrl: process.env.LHCI_SERVER_URL,
      token: process.env.LHCI_BUILD_TOKEN,

      // Ignore upload errors (collect/assert still run)
      ignoreUploadErrors: false,
    },

    // Server configuration for LHCI server
    server: {
      port: 9001,
      storage: {
        storageMethod: 'sql',
        sqlDialect: 'sqlite',
        sqlDatabasePath: '.lighthouseci',
      },
    },
  },
};