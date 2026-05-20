/**
 * Supabase client for kidpen.space web app.
 *
 * Uses @supabase/ssr for proper Next.js 15 integration with Server Components,
 * Route Handlers, and Client Components.
 */

import { createBrowserClient } from "@supabase/ssr";
import type { Database } from "@/types/database";

/**
 * Create a Supabase client for use in Client Components.
 * This client is used in 'use client' components and context providers.
 */
export function createClient() {
  return createBrowserClient<Database>(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
  );
}

/**
 * React hook for accessing Supabase client in Client Components.
 *
 * Usage:
 * ```typescript
 * 'use client';
 *
 * import { useSupabase } from '@/lib/supabase';
 *
 * export function MyComponent() {
 *   const supabase = useSupabase();
 *   // use supabase client...
 * }
 * ```
 */
export function useSupabase() {
  return createClient();
}

/**
 * Type for authenticated Supabase session.
 */
export type Session = Awaited<ReturnType<typeof createClient>["auth"]["getSession"]> extends Promise<infer T>
  ? T
  : never;

/**
 * Type for authenticated Supabase user.
 */
export type User = Session["data"]["session"]["user"];