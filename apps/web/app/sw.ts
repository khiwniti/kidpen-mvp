/// <reference lib="webworker" />

import { precacheAndRoute, cleanupOutdatedCaches } from 'workbox-precaching';
import { registerRoute, NavigationRoute, Route } from 'workbox-routing';
import { CacheFirst, StaleWhileRevalidate, NetworkFirst } from 'workbox-strategies';
import { ExpirationPlugin } from 'workbox-expiration';
import { CacheableResponsePlugin } from 'workbox-cacheable-response';

declare let self: ServiceWorkerGlobalScope;

// ============================================================================
// Precache Static Assets
// ============================================================================
// Workbox will replace 'self.__WB_MANIFEST' with the list of static assets
// during the build process
precacheAndRoute(self.__WB_MANIFEST);

// Clean up old caches from previous service worker versions
cleanupOutdatedCaches();

// ============================================================================
// Cache Strategies
// ============================================================================

// App Shell - Network First (for HTML pages)
const appShellStrategy = new NetworkFirst({
  cacheName: 'app-shell-v1',
  plugins: [
    new ExpirationPlugin({
      maxEntries: 10,
      maxAgeSeconds: 60 * 60 * 24, // 24 hours
    }),
  ],
});

// API Calls - Network First with fallback
const apiStrategy = new NetworkFirst({
  cacheName: 'api-cache-v1',
  networkTimeoutSeconds: 10,
  plugins: [
    new ExpirationPlugin({
      maxEntries: 50,
      maxAgeSeconds: 60 * 5, // 5 minutes
    }),
    new CacheableResponsePlugin({
      statuses: [0, 200],
    }),
  ],
});

// Static Assets (JS, CSS) - Stale While Revalidate
const staticAssetStrategy = new StaleWhileRevalidate({
  cacheName: 'static-assets-v1',
  plugins: [
    new ExpirationPlugin({
      maxEntries: 100,
      maxAgeSeconds: 60 * 60 * 24 * 30, // 30 days
    }),
    new CacheableResponsePlugin({
      statuses: [0, 200],
    }),
  ],
});

// Images - Cache First
const imageStrategy = new CacheFirst({
  cacheName: 'images-v1',
  plugins: [
    new ExpirationPlugin({
      maxEntries: 200,
      maxAgeSeconds: 60 * 60 * 24 * 30, // 30 days
    }),
    new CacheableResponsePlugin({
      statuses: [0, 200],
    }),
  ],
});

// Fonts - Cache First
const fontStrategy = new CacheFirst({
  cacheName: 'fonts-v1',
  plugins: [
    new ExpirationPlugin({
      maxEntries: 20,
      maxAgeSeconds: 60 * 60 * 24 * 365, // 1 year
    }),
    new CacheableResponsePlugin({
      statuses: [0, 200],
    }),
  ],
});

// ============================================================================
// Route Registrations
// ============================================================================

// HTML pages (navigation routes) - App Shell strategy
registerRoute(
  new NavigationRoute(appShellStrategy, {
    cacheName: 'pages-v1',
    denylist: [
      /\/offline\//, // Don't cache offline page
    ],
  })
);

// API routes - Network First
registerRoute(
  ({ url }) => url.pathname.startsWith('/api/'),
  apiStrategy
);

// Static JS and CSS files
registerRoute(
  ({ request }) =>
    request.destination === 'script' ||
    request.destination === 'style',
  staticAssetStrategy
);

// Images (png, jpg, jpeg, gif, svg, webp, avif)
registerRoute(
  ({ request }) => request.destination === 'image',
  imageStrategy
);

// Google Fonts
registerRoute(
  ({ url }) =>
    url.origin === 'https://fonts.googleapis.com' ||
    url.origin === 'https://fonts.gstatic.com',
  fontStrategy
);

// Third-party fonts (e.g., fonts.bunny.net, etc.)
registerRoute(
  ({ url }) =>
    url.hostname.includes('fonts.') ||
    url.hostname.endsWith('.fontself.com'),
  fontStrategy
);

// ============================================================================
// Offline Fallback
// ============================================================================

// Handle fetch errors with offline fallback
self.addEventListener('fetch', (event) => {
  const { request } = event;

  // Only handle navigation requests
  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request).catch(() => {
        // Return offline page for navigation failures
        return caches.match('/offline') || caches.match('/');
      })
    );
  }
});

// ============================================================================
// Push Notifications (Placeholder)
// ============================================================================

// self.addEventListener('push', (event) => {
//   if (event.data) {
//     const data = event.data.json();
//     // Handle push notification
//   }
// });

// ============================================================================
// Service Worker Lifecycle
// ============================================================================

// Activate immediately
self.addEventListener('activate', (event) => {
  event.waitUntil(
    Promise.all([
      // Take control of all clients immediately
      self.clients.claim(),
      // Clean up old caches
      caches.delete('app-shell-v0'),
      caches.delete('api-cache-v0'),
      caches.delete('static-assets-v0'),
      caches.delete('images-v0'),
    ])
  );
  console.log('[SW] Activated');
});

// Skip waiting and claim clients immediately
self.skipWaiting();
self.clients.claim();

export {};