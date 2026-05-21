/**
 * Convex client for kidpen.space web app.
 *
 * Replaces Supabase client for backend communication.
 * Convex provides:
 * - Real-time database subscriptions
 * - Built-in authentication
 * - Server-side function calls
 * - Automatic caching and revalidation
 */

import { ConvexReactClient } from "convex/react";

/**
 * Convex client singleton for use in Client Components.
 * Created once and reused across the application.
 */
const convexUrl = process.env.NEXT_PUBLIC_CONVEX_URL!;

if (!convexUrl) {
  throw new Error(
    "Missing NEXT_PUBLIC_CONVEX_URL environment variable. " +
    "Please add it to your .env.local file."
  );
}

export const convex = new ConvexReactClient(convexUrl, {
  // Optimize for interactivity - reduces latency for user actions
  unsavedChangesTimeout: 500,
});

/**
 * Get the Convex client instance.
 * Use this in Client Components and providers.
 */
export function getConvexClient(): ConvexReactClient {
  return convex;
}

/**
 * Convex authentication helper types.
 */
export type ConvexUser = {
  id?: string;
  email?: string;
  name?: string;
  image?: string;
  isLoading: boolean;
  isAuthenticated: boolean;
};
