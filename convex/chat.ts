/**
 * Chat session and message functions
 *
 * Replaces Supabase chat_sessions and chat_messages tables
 */

import { query, mutation, action } from "./_generated/server";
import { v } from "convex/values";
import { Id } from "./_generated/dataModel";

// ============================================================================
// Chat Sessions
// ============================================================================

/**
 * Get chat sessions for a student
 */
export const getSessionsByStudent = query({
  args: { studentId: v.id("userProfiles") },
  handler: async (ctx, args) => {
    return await ctx.db
      .query("chatSessions")
      .withIndex("by_student", (q) => q.eq("studentId", args.studentId))
      .collect();
  },
});

/**
 * Get active chat session for a student (most recent)
 */
export const getActiveSession = query({
  args: { studentId: v.id("userProfiles") },
  handler: async (ctx, args) => {
    const sessions = await ctx.db
      .query("chatSessions")
      .withIndex("by_student", (q) => q.eq("studentId", args.studentId))
      .filter((q) => q.eq(q.field("status"), "active"))
      .collect();

    // Return most recent
    return sessions.length > 0
      ? sessions.sort((a, b) => b.lastMessageAt - a.lastMessageAt)[0]
      : null;
  },
});

/**
 * Get chat session by ID with messages
 */
export const getSessionById = query({
  args: { id: v.id("chatSessions") },
  handler: async (ctx, args) => {
    const session = await ctx.db.get(args.id);
    if (!session) return null;

    // Get messages for this session
    const messages = await ctx.db
      .query("chatMessages")
      .withIndex("by_session", (q) => q.eq("sessionId", args.id))
      .collect();

    return {
      ...session,
      messages: messages.sort((a, b) => a.createdAt - b.createdAt),
    };
  },
});

/**
 * Create a new chat session
 */
export const createSession = mutation({
  args: {
    studentId: v.id("userProfiles"),
    kcId: v.optional(v.id("knowledgeComponents")),
    title: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const now = Date.now();
    return await ctx.db.insert("chatSessions", {
      studentId: args.studentId,
      kcId: args.kcId,
      title: args.title,
      status: "active",
      startedAt: now,
      lastMessageAt: now,
    });
  },
});

/**
 * Update chat session (e.g., change status, update title)
 */
export const updateSession = mutation({
  args: {
    id: v.id("chatSessions"),
    title: v.optional(v.string()),
    status: v.optional(
      v.union(v.literal("active"), v.literal("paused"), v.literal("completed"))
    ),
  },
  handler: async (ctx, args) => {
    const { id, ...updates } = args;
    await ctx.db.patch(args.id, updates);
  },
});

/**
 * Mark session as completed
 */
export const completeSession = mutation({
  args: { id: v.id("chatSessions") },
  handler: async (ctx, args) => {
    await ctx.db.patch(args.id, {
      status: "completed",
    });
  },
});

// ============================================================================
// Chat Messages
// ============================================================================

/**
 * Get messages for a session
 */
export const getMessagesBySession = query({
  args: { sessionId: v.id("chatSessions") },
  handler: async (ctx, args) => {
    return await ctx.db
      .query("chatMessages")
      .withIndex("by_session", (q) => q.eq("sessionId", args.sessionId))
      .collect();
  },
});

/**
 * Add a message to a chat session
 */
export const addMessage = mutation({
  args: {
    sessionId: v.id("chatSessions"),
    role: v.union(
      v.literal("user"),
      v.literal("assistant"),
      v.literal("system")
    ),
    content: v.string(),
    socraticCheck: v.optional(v.boolean()),
    widget: v.optional(v.any()),
  },
  handler: async (ctx, args) => {
    const messageId = await ctx.db.insert("chatMessages", {
      sessionId: args.sessionId,
      role: args.role,
      content: args.content,
      socraticCheck: args.socraticCheck,
      widget: args.widget,
      createdAt: Date.now(),
    });

    // Update session's lastMessageAt
    await ctx.db.patch(args.sessionId, {
      lastMessageAt: Date.now(),
    });

    return messageId;
  },
});

/**
 * Send a message and get AI response (action that calls external AI)
 * This is a simplified version - in production, integrate with your AI service
 */
export const sendMessage = action({
  args: {
    sessionId: v.id("chatSessions"),
    userMessage: v.string(),
  },
  handler: async (ctx, args) => {
    // 1. Add user message to database
    await ctx.runMutation(ctx.modules.chat.addMessage, {
      sessionId: args.sessionId,
      role: "user",
      content: args.userMessage,
    });

    // 2. Get session and messages for context
    const session = await ctx.runQuery(ctx.modules.chat.getSessionById, {
      id: args.sessionId,
    });

    if (!session) {
      throw new Error("Session not found");
    }

    // 3. Call AI service (placeholder - integrate with your AI provider)
    // In production, this would call Qwen3, Gemini, or your LLM gateway
    const aiResponse = {
      content: "AI response placeholder",
      widget: null,
    };

    // 4. Add AI response to database
    await ctx.runMutation(ctx.modules.chat.addMessage, {
      sessionId: args.sessionId,
      role: "assistant",
      content: aiResponse.content,
      socraticCheck: true,
      widget: aiResponse.widget,
    });

    return { success: true };
  },
});

/**
 * Delete a message (e.g., for safety or moderation)
 */
export const deleteMessage = mutation({
  args: { id: v.id("chatMessages") },
  handler: async (ctx, args) => {
    await ctx.db.delete(args.id);
  },
});

// ============================================================================
// Chat History for Student Dashboard
// ============================================================================

/**
 * Get student's chat history with session summaries
 */
export const getStudentChatHistory = query({
  args: { studentId: v.id("userProfiles") },
  handler: async (ctx, args) => {
    const sessions = await ctx.db
      .query("chatSessions")
      .withIndex("by_student", (q) => q.eq("studentId", args.studentId))
      .collect();

    // Get message count for each session
    const history = [];
    for (const session of sessions) {
      const messages = await ctx.db
        .query("chatMessages")
        .withIndex("by_session", (q) => q.eq("sessionId", session._id))
        .collect();

      history.push({
        ...session,
        messageCount: messages.length,
        lastMessage: messages.length > 0 ? messages[messages.length - 1] : null,
      });
    }

    return history.sort((a, b) => b.lastMessageAt - a.lastMessageAt);
  },
});
