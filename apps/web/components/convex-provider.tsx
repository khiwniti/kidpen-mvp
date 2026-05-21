"use client";

/**
 * Convex Provider for kidpen.space
 *
 * Wraps the application with Convex React context,
 * providing access to Convex queries, mutations, and auth.
 */

import { ReactNode } from "react";
import { ConvexProvider, ConvexReactClient } from "convex/react";
import { getConvexClient } from "@/lib/convex";

// Get the singleton client instance
const convex = getConvexClient();

interface ConvexAuthProviderProps {
  children: ReactNode;
}

/**
 * Provides Convex context to the application.
 *
 * Usage in root layout:
 * ```tsx
 * <ConvexAuthProvider>
 *   <App />
 * </ConvexAuthProvider>
 * ```
 */
export function ConvexAuthProvider({ children }: ConvexAuthProviderProps) {
  return (
    <ConvexProvider client={convex}>
      {children}
    </ConvexProvider>
  );
}

/**
 * Hook to access Convex authentication state.
 *
 * @returns Object with isAuthenticated, isLoading, and user info
 *
 * @example
 * ```tsx
 * function MyComponent() {
 *   const { isAuthenticated, isLoading, user } = useConvexAuth();
 *
 *   if (isLoading) return <LoadingSpinner />;
 *   if (!isAuthenticated) return <LoginPrompt />;
 *
 *   return <div>Welcome, {user?.email}!</div>;
 * }
 * ```
 */
export { useConvexAuth } from "convex/react";
