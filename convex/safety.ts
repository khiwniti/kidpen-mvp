/**
 * Safety event handling and moderation
 *
 * Replaces Supabase safety_events and safety_reviews tables
 */

import { query, mutation, action } from "./_generated/server";
import { v } from "convex/values";
import { Id } from "./_generated/dataModel";

// ============================================================================
// Safety Events - Queries
// ============================================================================

/**
 * Get safety events for a user
 */
export const getEventsByUser = query({
  args: { userId: v.id("userProfiles") },
  handler: async (ctx, args) => {
    return await ctx.db
      .query("safetyEvents")
      .withIndex("by_user", (q) => q.eq("userId", args.userId))
      .collect();
  },
});

/**
 * Get safety events by status (for review queue)
 */
export const getEventsByStatus = query({
  args: {
    status: v.union(
      v.literal("pending_review"),
      v.literal("reviewed"),
      v.literal("escalated"),
      v.literal("dismissed")
    ),
  },
  handler: async (ctx, args) => {
    return await ctx.db
      .query("safetyEvents")
      .withIndex("by_status", (q) => q.eq("status", args.status))
      .collect();
  },
});

/**
 * Get safety event by ID
 */
export const getEventById = query({
  args: { id: v.id("safetyEvents") },
  handler: async (ctx, args) => {
    return await ctx.db.get(args.id);
  },
});

/**
 * Get pending safety events (for teacher/admin dashboard)
 */
export const getPendingEvents = query({
  args: {},
  handler: async (ctx) => {
    return await ctx.db
      .query("safetyEvents")
      .withIndex("by_status", (q) => q.eq("status", "pending_review"))
      .collect();
  },
});

/**
 * Get high severity events
 */
export const getHighSeverityEvents = query({
  args: {},
  handler: async (ctx) => {
    const allEvents = await ctx.db.query("safetyEvents").collect();
    return allEvents.filter(
      (e) => e.severity === "high" || e.severity === "critical"
    );
  },
});

// ============================================================================
// Safety Events - Mutations
// ============================================================================

/**
 * Create a new safety event
 * Called when content is flagged by safety-mod service
 */
export const createEvent = mutation({
  args: {
    userId: v.id("userProfiles"),
    sessionId: v.optional(v.id("chatSessions")),
    eventType: v.union(
      v.literal("pii_detected"),
      v.literal("harmful_content"),
      v.literal("self_harm"),
      v.literal("bullying"),
      v.literal("other")
    ),
    severity: v.union(
      v.literal("low"),
      v.literal("medium"),
      v.literal("high"),
      v.literal("critical")
    ),
    redactedContent: v.string(),
    originalContent: v.optional(v.string()),
    status: v.optional(
      v.union(
        v.literal("pending_review"),
        v.literal("reviewed"),
        v.literal("escalated"),
        v.literal("dismissed")
      )
    ),
  },
  handler: async (ctx, args) => {
    return await ctx.db.insert("safetyEvents", {
      ...args,
      status: args.status || "pending_review",
      createdAt: Date.now(),
    });
  },
});

/**
 * Update safety event status
 */
export const updateEvent = mutation({
  args: {
    id: v.id("safetyEvents"),
    status: v.optional(
      v.union(
        v.literal("pending_review"),
        v.literal("reviewed"),
        v.literal("escalated"),
        v.literal("dismissed")
      )
    ),
    reviewNotes: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const { id, ...updates } = args;
    await ctx.db.patch(args.id, updates);
  },
});

/**
 * Review a safety event (mark as reviewed with decision)
 */
export const reviewEvent = mutation({
  args: {
    eventId: v.id("safetyEvents"),
    reviewerId: v.id("userProfiles"),
    decision: v.union(
      v.literal("no_action"),
      v.literal("warn_user"),
      v.literal("suspend_user"),
      v.literal("escalate_to_authorities")
    ),
    notes: v.string(),
  },
  handler: async (ctx, args) => {
    // Update the safety event
    await ctx.db.patch(args.eventId, {
      status: "reviewed",
      reviewedBy: args.reviewerId,
      reviewedAt: Date.now(),
    });

    // Create a review record
    await ctx.db.insert("safetyReviews", {
      eventId: args.eventId,
      reviewerId: args.reviewerId,
      decision: args.decision,
      notes: args.notes,
      createdAt: Date.now(),
    });
  },
});

/**
 * Escalate a safety event
 */
export const escalateEvent = mutation({
  args: { eventId: v.id("safetyEvents") },
  handler: async (ctx, args) => {
    await ctx.db.patch(args.eventId, {
      status: "escalated",
    });
  },
});

/**
 * Dismiss a safety event
 */
export const dismissEvent = mutation({
  args: { eventId: v.id("safetyEvents") },
  handler: async (ctx, args) => {
    await ctx.db.patch(args.eventId, {
      status: "dismissed",
    });
  },
});

// ============================================================================
// Safety Reviews - Queries
// ============================================================================

/**
 * Get reviews for an event
 */
export const getReviewsByEvent = query({
  args: { eventId: v.id("safetyEvents") },
  handler: async (ctx, args) => {
    return await ctx.db
      .query("safetyReviews")
      .withIndex("by_event", (q) => q.eq("eventId", args.eventId))
      .collect();
  },
});

/**
 * Get all reviews by a reviewer
 */
export const getReviewsByReviewer = query({
  args: { reviewerId: v.id("userProfiles") },
  handler: async (ctx, args) => {
    const allReviews = await ctx.db.query("safetyReviews").collect();
    return allReviews.filter((r) => r.reviewerId === args.reviewerId);
  },
});

// ============================================================================
// Safety Actions (External)
// ============================================================================

/**
 * Auto-moderate content using safety-mod service
 * This action would call the safety-mod MCP service
 */
export const moderateContent = action({
  args: {
    content: v.string(),
    userId: v.id("userProfiles"),
    sessionId: v.optional(v.id("chatSessions")),
  },
  handler: async (ctx, args) => {
    // Placeholder: In production, call safety-mod MCP service
    // const safetyResult = await ctx.fetch("http://localhost:3001/mcp/safety-mod/moderate", {
    //   method: "POST",
    //   body: JSON.stringify({ content: args.content }),
    // });

    // For now, just log that moderation was requested
    console.log(`Moderating content for user ${args.userId}`);

    // If PII or harmful content detected, create safety event
    // This would be based on the safety-mod service response
  },
});

/**
 * Notify teachers/admins of high severity events
 */
export const notifyAdmins = action({
  args: {
    eventId: v.id("safetyEvents"),
  },
  handler: async (ctx, args) => {
    // Get the event
    const event = await ctx.runQuery(ctx.modules.safety.getEventById, {
      id: args.eventId,
    });

    if (!event || (event.severity !== "high" && event.severity !== "critical")) {
      return;
    }

    // Placeholder: Send notification to admins
    // In production, this would:
    // 1. Query for admin users
    // 2. Send email/SMS/push notification
    // 3. Log the notification

    console.log(`Notifying admins of safety event ${args.eventId}`);
  },
});

// ============================================================================
// Safety Dashboard Helpers
// ============================================================================

/**
 * Get safety statistics for dashboard
 */
export const getSafetyStats = query({
  args: {},
  handler: async (ctx) => {
    const allEvents = await ctx.db.query("safetyEvents").collect();

    const stats = {
      total: allEvents.length,
      pending: allEvents.filter((e) => e.status === "pending_review").length,
      reviewed: allEvents.filter((e) => e.status === "reviewed").length,
      escalated: allEvents.filter((e) => e.status === "escalated").length,
      dismissed: allEvents.filter((e) => e.status === "dismissed").length,
      bySeverity: {
        low: allEvents.filter((e) => e.severity === "low").length,
        medium: allEvents.filter((e) => e.severity === "medium").length,
        high: allEvents.filter((e) => e.severity === "high").length,
        critical: allEvents.filter((e) => e.severity === "critical").length,
      },
      byType: {
        pii_detected: allEvents.filter((e) => e.eventType === "pii_detected")
          .length,
        harmful_content: allEvents.filter(
          (e) => e.eventType === "harmful_content"
        ).length,
        self_harm: allEvents.filter((e) => e.eventType === "self_harm").length,
        bullying: allEvents.filter((e) => e.eventType === "bullying").length,
        other: allEvents.filter((e) => e.eventType === "other").length,
      },
    };

    return stats;
  },
});
