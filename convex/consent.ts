/**
 * PDPA-compliant consent management
 *
 * Replaces Supabase consent_records, consent_audit_log, and data_subject_requests tables
 * Implements hash-chain audit trail for tamper-evident logging
 */

import { query, mutation, action } from "./_generated/server";
import { v } from "convex/values";
import { Id } from "./_generated/dataModel";

// ============================================================================
// Crypto utilities for hash chain
// ============================================================================

/**
 * Simple hash function for consent chain
 * In production, use proper SHA-256 via Web Crypto API
 */
function simpleHash(input: string): string {
  // Placeholder - in production use: crypto.subtle.digest('SHA-256', ...)
  let hash = 0;
  for (let i = 0; i < input.length; i++) {
    const char = input.charCodeAt(i);
    hash = (hash << 5) - hash + char;
    hash = hash & hash; // Convert to 32bit integer
  }
  return hash.toString(16).padStart(8, "0");
}

// ============================================================================
// Consent Records - Queries
// ============================================================================

/**
 * Get consent records for a user
 */
export const getConsentByUser = query({
  args: { subjectUserId: v.id("userProfiles") },
  handler: async (ctx, args) => {
    return await ctx.db
      .query("consentRecords")
      .withIndex("by_subject", (q) => q.eq("subjectUserId", args.subjectUserId))
      .collect();
  },
});

/**
 * Get current consent status for a user
 * Returns the most recent consent record
 */
export const getCurrentConsentStatus = query({
  args: { subjectUserId: v.id("userProfiles") },
  handler: async (ctx, args) => {
    const records = await ctx.db
      .query("consentRecords")
      .withIndex("by_subject", (q) => q.eq("subjectUserId", args.subjectUserId))
      .collect();

    if (records.length === 0) {
      return { hasConsent: false, status: "no_consent" };
    }

    const latest = records.sort((a, b) => b.createdAt - a.createdAt)[0];

    return {
      hasConsent: latest.action === "granted" || latest.action === "revised",
      status: latest.action,
      scope: latest.scope,
      createdAt: latest.createdAt,
    };
  },
});

/**
 * Get consent record by ID
 */
export const getConsentById = query({
  args: { id: v.id("consentRecords") },
  handler: async (ctx, args) => {
    return await ctx.db.get(args.id);
  },
});

/**
 * Verify consent chain integrity
 * Checks that the hash chain is unbroken
 */
export const verifyConsentChain = query({
  args: { subjectUserId: v.id("userProfiles") },
  handler: async (ctx, args) => {
    const records = await ctx.db
      .query("consentRecords")
      .withIndex("by_subject", (q) => q.eq("subjectUserId", args.subjectUserId))
      .collect();

    if (records.length === 0) {
      return { valid: true, message: "No records to verify" };
    }

    // Sort by creation time
    const sorted = records.sort((a, b) => a.createdAt - b.createdAt);

    // Verify hash chain
    let prevHash: string | null = null;
    const issues: string[] = [];

    for (let i = 0; i < sorted.length; i++) {
      const record = sorted[i];

      if (i === 0) {
        // First record should have no prev_hash or null
        if (record.prevHash !== null && record.prevHash !== undefined) {
          issues.push(`First record has unexpected prev_hash: ${record.prevHash}`);
        }
      } else {
        // Check hash matches previous
        if (record.prevHash !== prevHash) {
          issues.push(
            `Record ${record._id} has broken chain: expected ${prevHash}, got ${record.prevHash}`
          );
        }
      }

      // Calculate hash for next iteration
      prevHash = simpleHash(JSON.stringify(record));
    }

    return {
      valid: issues.length === 0,
      issues,
      recordCount: sorted.length,
    };
  },
});

// ============================================================================
// Consent Records - Mutations
// ============================================================================

/**
 * Grant consent (PDPA-compliant)
 * Creates a new consent record with hash chain
 */
export const grantConsent = mutation({
  args: {
    subjectUserId: v.id("userProfiles"),
    scope: v.object({
      dataTypes: v.optional(v.array(v.string())),
      purposes: v.optional(v.array(v.string())),
      duration: v.optional(v.string()),
    }),
    ip: v.optional(v.string()),
    userAgent: v.optional(v.string()),
    signature: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const now = Date.now();

    // Get latest record to calculate prev_hash
    const latestRecords = await ctx.db
      .query("consentRecords")
      .withIndex("by_subject", (q) => q.eq("subjectUserId", args.subjectUserId))
      .order("desc")
      .take(1);

    const prevHash =
      latestRecords.length > 0
        ? simpleHash(JSON.stringify(latestRecords[0]))
        : undefined;

    // Create consent record
    const recordId = await ctx.db.insert("consentRecords", {
      subjectUserId: args.subjectUserId,
      action: "granted",
      scope: args.scope,
      ip: args.ip,
      userAgent: args.userAgent,
      prevHash,
      signature: args.signature,
      createdAt: now,
    });

    // Log to audit trail
    await ctx.db.insert("consentAuditLog", {
      recordId,
      action: "grant",
      timestamp: now,
      metadata: { scope: args.scope },
    });

    return recordId;
  },
});

/**
 * Revoke consent (PDPA right to withdraw)
 */
export const revokeConsent = mutation({
  args: {
    subjectUserId: v.id("userProfiles"),
    ip: v.optional(v.string()),
    userAgent: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const now = Date.now();

    // Get latest record to calculate prev_hash
    const latestRecords = await ctx.db
      .query("consentRecords")
      .withIndex("by_subject", (q) => q.eq("subjectUserId", args.subjectUserId))
      .order("desc")
      .take(1);

    const prevHash =
      latestRecords.length > 0
        ? simpleHash(JSON.stringify(latestRecords[0]))
        : undefined;

    // Create revocation record
    const recordId = await ctx.db.insert("consentRecords", {
      subjectUserId: args.subjectUserId,
      action: "revoked",
      scope: {},
      ip: args.ip,
      userAgent: args.userAgent,
      prevHash,
      createdAt: now,
    });

    // Log to audit trail
    await ctx.db.insert("consentAuditLog", {
      recordId,
      action: "revoke",
      timestamp: now,
    });

    return recordId;
  },
});

/**
 * Revise consent (update scope)
 */
export const reviseConsent = mutation({
  args: {
    subjectUserId: v.id("userProfiles"),
    scope: v.object({
      dataTypes: v.optional(v.array(v.string())),
      purposes: v.optional(v.array(v.string())),
      duration: v.optional(v.string()),
    }),
    ip: v.optional(v.string()),
    userAgent: v.optional(v.string()),
    signature: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const now = Date.now();

    // Get latest record to calculate prev_hash
    const latestRecords = await ctx.db
      .query("consentRecords")
      .withIndex("by_subject", (q) => q.eq("subjectUserId", args.subjectUserId))
      .order("desc")
      .take(1);

    const prevHash =
      latestRecords.length > 0
        ? simpleHash(JSON.stringify(latestRecords[0]))
        : undefined;

    // Create revision record
    const recordId = await ctx.db.insert("consentRecords", {
      subjectUserId: args.subjectUserId,
      action: "revised",
      scope: args.scope,
      ip: args.ip,
      userAgent: args.userAgent,
      prevHash,
      signature: args.signature,
      createdAt: now,
    });

    // Log to audit trail
    await ctx.db.insert("consentAuditLog", {
      recordId,
      action: "revise",
      timestamp: now,
      metadata: { scope: args.scope },
    });

    return recordId;
  },
});

// ============================================================================
// Data Subject Requests (DSAR) - Queries
// ============================================================================

/**
 * Get DSAR requests for a user
 */
export const getDSARByUser = query({
  args: { userId: v.id("userProfiles") },
  handler: async (ctx, args) => {
    return await ctx.db
      .query("dataSubjectRequests")
      .withIndex("by_user", (q) => q.eq("userId", args.userId))
      .collect();
  },
});

/**
 * Get DSAR by ID
 */
export const getDSARById = query({
  args: { id: v.id("dataSubjectRequests") },
  handler: async (ctx, args) => {
    return await ctx.db.get(args.id);
  },
});

/**
 * Get pending DSAR requests
 */
export const getPendingDSARs = query({
  args: {},
  handler: async (ctx) => {
    return await ctx.db
      .query("dataSubjectRequests")
      .withIndex("by_status", (q) => q.eq("status", "pending"))
      .collect();
  },
});

// ============================================================================
// Data Subject Requests (DSAR) - Mutations
// ============================================================================

/**
 * Create a new DSAR (Data Subject Access Request)
 */
export const createDSAR = mutation({
  args: {
    userId: v.id("userProfiles"),
    requestType: v.union(
      v.literal("access"),
      v.literal("rectify"),
      v.literal("erase"),
      v.literal("portability"),
      v.literal("restrict")
    ),
    requestedData: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    return await ctx.db.insert("dataSubjectRequests", {
      userId: args.userId,
      requestType: args.requestType,
      status: "pending",
      requestedData: args.requestedData,
      createdAt: Date.now(),
    });
  },
});

/**
 * Update DSAR status
 */
export const updateDSAR = mutation({
  args: {
    id: v.id("dataSubjectRequests"),
    status: v.union(
      v.literal("pending"),
      v.literal("in_progress"),
      v.literal("completed"),
      v.literal("rejected")
    ),
    response: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const updates: { status: typeof args.status; response?: typeof args.response; completedAt?: number } = {
      status: args.status,
    };

    if (args.status === "completed" || args.status === "rejected") {
      updates.completedAt = Date.now();
    }

    if (args.response) {
      updates.response = args.response;
    }

    await ctx.db.patch(args.id, updates);
  },
});

/**
 * Complete a DSAR with response data
 */
export const completeDSAR = mutation({
  args: {
    id: v.id("dataSubjectRequests"),
    response: v.string(),
  },
  handler: async (ctx, args) => {
    await ctx.db.patch(args.id, {
      status: "completed",
      response: args.response,
      completedAt: Date.now(),
    });
  },
});

/**
 * Reject a DSAR
 */
export const rejectDSAR = mutation({
  args: {
    id: v.id("dataSubjectRequests"),
    reason: v.string(),
  },
  handler: async (ctx, args) => {
    await ctx.db.patch(args.id, {
      status: "rejected",
      response: args.reason,
      completedAt: Date.now(),
    });
  },
});

// ============================================================================
// Consent Actions (External)
// ============================================================================

/**
 * Process DSAR automatically (for simple requests)
 */
export const processDSAR = action({
  args: {
    dsarId: v.id("dataSubjectRequests"),
  },
  handler: async (ctx, args) => {
    // Get the DSAR
    const dsar = await ctx.runQuery(ctx.modules.consent.getDSARById, {
      id: args.dsarId,
    });

    if (!dsar) {
      throw new Error("DSAR not found");
    }

    // Update status to in_progress
    await ctx.runMutation(ctx.modules.consent.updateDSAR, {
      id: args.dsarId,
      status: "in_progress",
    });

    // Placeholder: Process based on request type
    // - access: Gather all user data
    // - rectify: Update user data
    // - erase: Delete user data (soft delete)
    // - portability: Export user data in standard format
    // - restrict: Limit data processing

    console.log(`Processing DSAR ${args.dsarId} of type ${dsar.requestType}`);

    // In production, this would:
    // 1. Gather/modify/delete data based on request type
    // 2. Generate response document
    // 3. Update DSAR with response
    // 4. Send notification to user
  },
});

/**
 * Expire old consent records (scheduled task)
 */
export const expireOldConsent = action({
  args: {
    subjectUserId: v.id("userProfiles"),
  },
  handler: async (ctx, args) => {
    // Placeholder: Check for consent that has expired based on duration
    // and create expiration record

    console.log(`Checking expired consent for user ${args.subjectUserId}`);
  },
});

// ============================================================================
// Consent Dashboard Helpers
// ============================================================================

/**
 * Get consent statistics for dashboard
 */
export const getConsentStats = query({
  args: {},
  handler: async (ctx) => {
    const allRecords = await ctx.db.query("consentRecords").collect();
    const allDSARs = await ctx.db.query("dataSubjectRequests").collect();

    return {
      totalRecords: allRecords.length,
      byAction: {
        granted: allRecords.filter((r) => r.action === "granted").length,
        revoked: allRecords.filter((r) => r.action === "revoked").length,
        revised: allRecords.filter((r) => r.action === "revised").length,
        expired: allRecords.filter((r) => r.action === "expired").length,
      },
      dsars: {
        total: allDSARs.length,
        pending: allDSARs.filter((r) => r.status === "pending").length,
        completed: allDSARs.filter((r) => r.status === "completed").length,
        rejected: allDSARs.filter((r) => r.status === "rejected").length,
      },
    };
  },
});
