/**
 * Test page for Convex integration
 *
 * This page verifies that:
 * 1. Convex provider is working
 * 2. Queries are executing
 * 3. Auth state is available
 *
 * Access at: /test-convex
 */

"use client";

import { useConvexAuth } from "convex/react";
import { useQuery } from "convex/react";
import { api } from "@/convex/_generated/api";
import Link from "next/link";

export default function TestConvexPage() {
  const { isAuthenticated, isLoading, user } = useConvexAuth();

  // Test a simple query - get all schools
  const schools = useQuery(api.schools.getAllSchools);

  // Test loading state
  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-brand-gold mx-auto"></div>
          <p className="mt-4 text-lg">Loading Convex...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen p-8">
      <div className="max-w-4xl mx-auto space-y-8">
        <header className="border-b pb-4">
          <h1 className="text-2xl font-bold text-brand-gold">Convex Integration Test</h1>
          <p className="text-sm text-gray-600">
            Testing Convex React client connection
          </p>
        </header>

        {/* Auth Status */}
        <section className="p-4 border rounded bg-gray-50">
          <h2 className="text-lg font-semibold mb-2">Authentication Status</h2>
          <div className="space-y-2 text-sm">
            <div className="flex items-center gap-2">
              <span className="font-medium">Authenticated:</span>
              <span className={isAuthenticated ? "text-green-600" : "text-red-600"}>
                {isAuthenticated ? "Yes ✓" : "No ✗"}
              </span>
            </div>
            <div className="flex items-center gap-2">
              <span className="font-medium">User:</span>
              {user ? (
                <span>{user.email || user.name || "Unknown"}</span>
              ) : (
                <span className="text-gray-500">Not logged in</span>
              )}
            </div>
          </div>
        </section>

        {/* Schools Query Test */}
        <section className="p-4 border rounded bg-gray-50">
          <h2 className="text-lg font-semibold mb-2">Schools Query Test</h2>
          {!schools ? (
            <p className="text-gray-500">Loading schools...</p>
          ) : schools.length === 0 ? (
            <p className="text-yellow-600">No schools found (empty database)</p>
          ) : (
            <ul className="space-y-2">
              {schools.map((school) => (
                <li key={school._id} className="p-2 bg-white rounded border">
                  <strong>{school.name}</strong>
                  {school.description && (
                    <p className="text-sm text-gray-600">{school.description}</p>
                  )}
                </li>
              ))}
            </ul>
          )}
        </section>

        {/* Quick Links */}
        <section className="p-4 border rounded bg-blue-50">
          <h2 className="text-lg font-semibold mb-2">Quick Links</h2>
          <ul className="space-y-2">
            <li>
              <Link
                href="/"
                className="text-blue-600 hover:underline"
              >
                ← Back to Home
              </Link>
            </li>
            <li>
              <Link
                href="/(auth)/sign-in"
                className="text-blue-600 hover:underline"
              >
                Sign In
              </Link>
            </li>
          </ul>
        </section>

        {/* Debug Info */}
        <section className="p-4 border rounded bg-gray-900 text-gray-100">
          <h2 className="text-lg font-semibold mb-2">Debug Information</h2>
          <pre className="text-xs overflow-auto max-h-64">
            {JSON.stringify(
              {
                auth: { isAuthenticated, user },
                schools: schools
                  ? { count: schools.length, data: schools }
                  : { loading: true },
              },
              null,
              2
            )}
          </pre>
        </section>
      </div>
    </div>
  );
}
