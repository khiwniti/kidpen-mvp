/**
 * Student mastery tracking with Bayesian Knowledge Tracing (BKT)
 *
 * Replaces Supabase student_kc_mastery and student_interactions tables
 * Integrates with pybkt-mastery MCP service for BKT calculations
 */

import { query, mutation, action } from "./_generated/server";
import { v } from "convex/values";
import { Id } from "./_generated/dataModel";

// ============================================================================
// BKT Parameters and Types
// ============================================================================

/**
 * Default BKT parameters (can be overridden per student/KC)
 */
const DEFAULT_BKT_PARAMS = {
  prior: 0.5,   // P(L0) - prior probability of knowing
  learn: 0.1,   // P(T) - probability of learning
  slip: 0.1,    // P(S) - probability of slipping
  guess: 0.25,  // P(G) - probability of guessing
};

/**
 * Calculate mastery probability using BKT formula
 * P(L) = P(L|correct) or P(L|incorrect)
 */
function calculateBKT(
  prior: number,
  learn: number,
  slip: number,
  guess: number,
  correct: boolean
): { mastery: number; newParams: { prior: number; learn: number; slip: number; guess: number } } {
  // BKT update formula
  const pL = prior;
  const pT = learn;
  pS = slip;
  pG = guess;

  if (correct) {
    // P(L|correct) = P(L) * (1 - pS) / [P(L) * (1 - pS) + (1 - P(L)) * pG]
    const numerator = pL * (1 - pS);
    const denominator = pL * (1 - pS) + (1 - pL) * pG;
    const pLGivenCorrect = numerator / denominator;

    // P(L_new) = P(L|correct) + (1 - P(L|correct)) * pT
    const newMastery = pLGivenCorrect + (1 - pLGivenCorrect) * pT;

    return {
      mastery: newMastery,
      newParams: { prior: newMastery, learn: pT, slip: pS, guess: pG },
    };
  } else {
    // P(L|incorrect) = P(L) * pS / [P(L) * pS + (1 - P(L)) * (1 - pG)]
    const numerator = pL * pS;
    const denominator = pL * pS + (1 - pL) * (1 - pG);
    const pLGivenIncorrect = numerator / denominator;

    // P(L_new) = P(L|incorrect) + (1 - P(L|incorrect)) * pT
    const newMastery = pLGivenIncorrect + (1 - pLGivenIncorrect) * pT;

    return {
      mastery: newMastery,
      newParams: { prior: newMastery, learn: pT, slip: pS, guess: pG },
    };
  }
}

// ============================================================================
// Student KC Mastery
// ============================================================================

/**
 * Get mastery for a student-KC pair
 */
export const getMastery = query({
  args: {
    studentId: v.id("userProfiles"),
    kcId: v.id("knowledgeComponents"),
  },
  handler: async (ctx, args) => {
    return await ctx.db
      .query("studentKcMastery")
      .withIndex("by_student_kc", (q) =>
        q.eq("studentId", args.studentId).eq("kcId", args.kcId)
      )
      .unique();
  },
});

/**
 * Get all mastery records for a student
 */
export const getStudentMastery = query({
  args: { studentId: v.id("userProfiles") },
  handler: async (ctx, args) => {
    return await ctx.db
      .query("studentKcMastery")
      .withIndex("by_student", (q) => q.eq("studentId", args.studentId))
      .collect();
  },
});

/**
 * Get mastery summary for a student (average by grade level)
 */
export const getMasterySummary = query({
  args: { studentId: v.id("userProfiles") },
  handler: async (ctx, args) => {
    const masteryRecords = await ctx.db
      .query("studentKcMastery")
      .withIndex("by_student", (q) => q.eq("studentId", args.studentId))
      .collect();

    if (masteryRecords.length === 0) {
      return {
        totalKCs: 0,
        masteredKCs: 0,
        averageMastery: 0,
        byGrade: {},
      };
    }

    const masteredCount = masteryRecords.filter((r) => r.mastery >= 0.8).length;
    const averageMastery =
      masteryRecords.reduce((sum, r) => sum + r.mastery, 0) /
      masteryRecords.length;

    return {
      totalKCs: masteryRecords.length,
      masteredKCs: masteredCount,
      averageMastery,
      byGrade: {}, // Would aggregate by grade in production
    };
  },
});

/**
 * Update mastery after an interaction
 * This is called by the learning system when a student answers a question
 */
export const updateMastery = mutation({
  args: {
    studentId: v.id("userProfiles"),
    kcId: v.id("knowledgeComponents"),
    correct: v.boolean(),
  },
  handler: async (ctx, args) => {
    const now = Date.now();

    // Get existing mastery record
    const existing = await ctx.db
      .query("studentKcMastery")
      .withIndex("by_student_kc", (q) =>
        q.eq("studentId", args.studentId).eq("kcId", args.kcId)
      )
      .unique();

    if (existing) {
      // Update existing record
      const { mastery, newParams } = calculateBKT(
        existing.prior,
        existing.learn,
        existing.slip,
        existing.guess,
        args.correct
      );

      await ctx.db.patch(existing._id, {
        ...newParams,
        mastery,
        lastInteractionAt: now,
        updatedAt: now,
      });
    } else {
      // Create new record with default params
      const { mastery, newParams } = calculateBKT(
        DEFAULT_BKT_PARAMS.prior,
        DEFAULT_BKT_PARAMS.learn,
        DEFAULT_BKT_PARAMS.slip,
        DEFAULT_BKT_PARAMS.guess,
        args.correct
      );

      await ctx.db.insert("studentKcMastery", {
        studentId: args.studentId,
        kcId: args.kcId,
        ...newParams,
        mastery,
        lastInteractionAt: now,
        createdAt: now,
        updatedAt: now,
      });
    }
  },
});

/**
 * Reset mastery for a student-KC pair (e.g., for re-learning)
 */
export const resetMastery = mutation({
  args: {
    studentId: v.id("userProfiles"),
    kcId: v.id("knowledgeComponents"),
  },
  handler: async (ctx, args) => {
    const existing = await ctx.db
      .query("studentKcMastery")
      .withIndex("by_student_kc", (q) =>
        q.eq("studentId", args.studentId).eq("kcId", args.kcId)
      )
      .unique();

    if (existing) {
      await ctx.db.patch(existing._id, {
        prior: DEFAULT_BKT_PARAMS.prior,
        learn: DEFAULT_BKT_PARAMS.learn,
        slip: DEFAULT_BKT_PARAMS.slip,
        guess: DEFAULT_BKT_PARAMS.guess,
        mastery: DEFAULT_BKT_PARAMS.prior,
        updatedAt: Date.now(),
      });
    }
  },
});

// ============================================================================
// Student Interactions
// ============================================================================

/**
 * Log a student interaction
 */
export const logInteraction = mutation({
  args: {
    studentId: v.id("userProfiles"),
    kcId: v.id("knowledgeComponents"),
    sessionId: v.optional(v.string()),
    interactionType: v.union(
      v.literal("chat_message"),
      v.literal("quiz_attempt"),
      v.literal("widget_interaction"),
      v.literal("navigation")
    ),
    correct: v.optional(v.boolean()),
    timeSpentSeconds: v.optional(v.number()),
    metadata: v.optional(v.any()),
  },
  handler: async (ctx, args) => {
    await ctx.db.insert("studentInteractions", {
      ...args,
      createdAt: Date.now(),
    });
  },
});

/**
 * Get interactions for a student
 */
export const getStudentInteractions = query({
  args: {
    studentId: v.id("userProfiles"),
    limit: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    const limit = args.limit || 100;

    return await ctx.db
      .query("studentInteractions")
      .withIndex("by_student", (q) => q.eq("studentId", args.studentId))
      .take(limit);
  },
});

/**
 * Get interactions for a KC
 */
export const getKcInteractions = query({
  args: {
    kcId: v.id("knowledgeComponents"),
    limit: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    const limit = args.limit || 100;

    return await ctx.db
      .query("studentInteractions")
      .withIndex("by_kc", (q) => q.eq("kcId", args.kcId))
      .take(limit);
  },
});

// ============================================================================
// Mastery Actions (External Calls)
// ============================================================================

/**
 * Sync mastery with external BKT service
 * This action would call the pybkt-mastery MCP service
 */
export const syncWithExternalBKT = action({
  args: {
    studentId: v.id("userProfiles"),
    kcId: v.id("knowledgeComponents"),
  },
  handler: async (ctx, args) => {
    // Placeholder: In production, call the pybkt-mastery MCP service
    // const bktService = await ctx.fetch("http://localhost:3001/mcp/pybkt-mastery", {
    //   method: "POST",
    //   body: JSON.stringify({ studentId: args.studentId, kcId: args.kcId }),
    // });

    console.log(
      `Syncing mastery for student ${args.studentId}, KC ${args.kcId}`
    );

    // Update local mastery based on external service response
    // This would involve calling updateMastery mutation
  },
});

/**
 * Bulk update mastery from batch of interactions
 */
export const bulkUpdateMastery = action({
  args: {
    updates: v.array(
      v.object({
        studentId: v.id("userProfiles"),
        kcId: v.id("knowledgeComponents"),
        correct: v.boolean(),
      })
    ),
  },
  handler: async (ctx, args) => {
    for (const update of args.updates) {
      await ctx.runMutation(ctx.modules.mastery.updateMastery, {
        studentId: update.studentId,
        kcId: update.kcId,
        correct: update.correct,
      });
    }
  },
});

// ============================================================================
// Teacher Views (for dashboard)
// ============================================================================

/**
 * Get class mastery summary (for teacher dashboard)
 */
export const getClassMasterySummary = query({
  args: {
    classId: v.id("classes"),
    kcId: v.id("knowledgeComponents"),
  },
  handler: async (ctx, args) => {
    // Get all students in the class
    const studentClasses = await ctx.db
      .query("studentClasses")
      .withIndex("by_class", (q) => q.eq("classId", args.classId))
      .collect();

    const masteryData = [];

    for (const sc of studentClasses) {
      const mastery = await ctx.db
        .query("studentKcMastery")
        .withIndex("by_student_kc", (q) =>
          q.eq("studentId", sc.studentId).eq("kcId", args.kcId)
        )
        .unique();

      if (mastery) {
        masteryData.push({
          studentId: sc.studentId,
          mastery: mastery.mastery,
          lastInteractionAt: mastery.lastInteractionAt,
        });
      }
    }

    return {
      kcId: args.kcId,
      classId: args.classId,
      students: masteryData,
      averageMastery:
        masteryData.length > 0
          ? masteryData.reduce((sum, s) => sum + s.mastery, 0) /
            masteryData.length
          : 0,
    };
  },
});
