/**
 * Convex Integration Examples
 *
 * This file demonstrates common patterns for migrating from Supabase to Convex.
 * These are example components - not used in production, just for reference.
 */

"use client";

import { useQuery, useMutation } from "convex/react";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { useCurrentUser, useSchools, useCreateSession, useAddMessage } from "@/lib/hooks/use-convex";

// ============================================================================
// Example 1: Simple Query - User Profile
// ============================================================================

/**
 * BEFORE (Supabase):
 * ```tsx
 * const { data: user, isLoading } = useQuery({
 *   queryKey: ['user', userId],
 *   queryFn: async () => {
 *     const { data, error } = await supabase
 *       .from('user_profiles')
 *       .select('*')
 *       .eq('id', userId)
 *       .single();
 *     if (error) throw error;
 *     return data;
 *   },
 * });
 * ```
 *
 * AFTER (Convex):
 */
export function UserProfileExample({ userId }: { userId?: Id<"userProfiles"> }) {
  // Use custom hook with optional parameter
  const user = useCurrentUser(userId);

  // Loading state: undefined means loading
  if (!user) {
    return <div>Loading...</div>;
  }

  return (
    <div className="p-4 border rounded">
      <h2 className="text-lg font-semibold">{user.name}</h2>
      <p className="text-gray-600">{user.email}</p>
      <p className="text-sm text-gray-500">Role: {user.role}</p>
    </div>
  );
}

// ============================================================================
// Example 2: List Query - Schools
// ============================================================================

/**
 * BEFORE (Supabase):
 * ```tsx
 * const { data: schools, isLoading } = useQuery({
 *   queryKey: ['schools'],
 *   queryFn: async () => {
 *     const { data, error } = await supabase
 *       .from('schools')
 *       .select('*')
 *       .order('created_at', { ascending: false });
 *     if (error) throw error;
 *     return data;
 *   },
 * });
 * ```
 *
 * AFTER (Convex):
 */
export function SchoolListExample() {
  // Direct use of useQuery with no arguments
  const schools = useSchools();

  // Loading state
  if (!schools) {
    return <div>Loading schools...</div>;
  }

  // Empty state
  if (schools.length === 0) {
    return <div>No schools found</div>;
  }

  return (
    <ul className="space-y-2">
      {schools.map((school) => (
        <li key={school._id} className="p-3 border rounded">
          <h3 className="font-semibold">{school.name}</h3>
          {school.description && (
            <p className="text-sm text-gray-600">{school.description}</p>
          )}
        </li>
      ))}
    </ul>
  );
}

// ============================================================================
// Example 3: Mutation - Creating a Chat Session
// ============================================================================

export function CreateSessionExample({ studentId }: { studentId: Id<"userProfiles"> }) {
  // Get mutation function
  const createSession = useCreateSession();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleCreate = async () => {
    setPending(true);
    setError(null);
    try {
      // Convex mutations return a promise
      await createSession({
        studentId,
        topic: "Math Practice",
      });
      // No need to manually invalidate - Convex auto-updates!
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to create session");
    } finally {
      setPending(false);
    }
  };

  return (
    <div>
      <button
        onClick={handleCreate}
        disabled={pending}
        className="px-4 py-2 bg-blue-500 text-white rounded disabled:opacity-50"
      >
        {pending ? "Creating..." : "New Session"}
      </button>
      {error && <p className="text-red-500 text-sm mt-2">{error}</p>}
    </div>
  );
}

// ============================================================================
// Example 4: Combined Query + Mutation - Chat Messages
// ============================================================================

export function ChatMessagesExample({ sessionId }: { sessionId: Id<"chatSessions"> }) {
  // Get session with messages
  const session = useQuery(api.chat.getSessionById, { id: sessionId });
  const addMessage = useAddMessage();
  const [message, setMessage] = useState("");

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!message.trim()) return;

    try {
      await addMessage({
        sessionId,
        content: message,
        role: "user",
      });
      setMessage("");
      // Message appears instantly due to reactivity!
    } catch (error) {
      console.error("Failed to send:", error);
    }
  };

  if (!session) return <div>Loading...</div>;

  return (
    <div className="flex flex-col h-full">
      {/* Messages */}
      <div className="flex-1 overflow-y-auto p-4 space-y-4">
        {session.messages?.map((msg, idx) => (
          <div
            key={msg._id}
            className={`p-3 rounded ${
              msg.role === "user"
                ? "bg-blue-100 ml-8"
                : "bg-gray-100 mr-8"
            }`}
          >
            {msg.content}
          </div>
        ))}
      </div>

      {/* Input */}
      <form onSubmit={handleSend} className="p-4 border-t">
        <input
          type="text"
          value={message}
          onChange={(e) => setMessage(e.target.value)}
          placeholder="Type a message..."
          className="w-full px-4 py-2 border rounded focus:outline-none focus:ring-2 focus:ring-blue-500"
        />
      </form>
    </div>
  );
}

// ============================================================================
// Example 5: Auth Gate Pattern
// ============================================================================

import { useConvexAuth } from "convex/react";

/**
 * Pattern: Protect components that require authentication
 */
export function AuthGateExample() {
  const { isAuthenticated, isLoading } = useConvexAuth();

  // Loading
  if (isLoading) {
    return <div>Authenticating...</div>;
  }

  // Not authenticated
  if (!isAuthenticated) {
    return (
      <div className="p-4 bg-yellow-50 border border-yellow-200 rounded">
        <p className="text-yellow-800">Please sign in to continue</p>
        <a href="/login" className="text-blue-600 hover:underline">
          Sign in
        </a>
      </div>
    );
  }

  // Authenticated - render children
  return <div>Authenticated content here</div>;
}

// ============================================================================
// Example 6: Conditional Query with Dependent Parameters
// ============================================================================

/**
 * Pattern: Query that depends on multiple optional parameters
 */
export function ConditionalQueryExample({
  studentId,
  kcId,
}: {
  studentId?: Id<"userProfiles">;
  kcId?: Id<"knowledgeComponents">;
}) {
  // Both parameters must be present for the query to run
  const shouldSkip = !studentId || !kcId;
  const mastery = useQuery(
    api.mastery.getMastery,
    shouldSkip ? { [Symbol.for("convex.skip")]: true } : { studentId, kcId }
  );

  if (!shouldSkip && !mastery) {
    return <div>Loading mastery...</div>;
  }

  if (!mastery) {
    return <div>No mastery data available</div>;
  }

  return (
    <div>
      <h3>Mastery Level</h3>
      <progress value={mastery.masteryLevel} max={1} />
      <p>{(mastery.masteryLevel * 100).toFixed(1)}% proficient</p>
    </div>
  );
}

// ============================================================================
// Example 7: Real-time Counter Pattern
// ============================================================================

/**
 * Pattern: Display count that updates in real-time
 *
 * Convex automatically re-runs the query when the underlying data changes.
 * No polling, no manual refetching needed.
 */
export function SafetyQueueCountExample() {
  const pendingEvents = useQuery(api.safety.getPendingEvents);

  const count = pendingEvents?.length ?? 0;

  return (
    <div className="flex items-center gap-2">
      <span>Safety Reviews</span>
      {count > 0 && (
        <span className="px-2 py-1 text-xs font-bold text-white bg-red-500 rounded-full">
          {count}
        </span>
      )}
    </div>
  );
}

// ============================================================================
// Helper Components
// ============================================================================

import { useState } from "react";
