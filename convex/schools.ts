/**
 * Schools queries and mutations
 *
 * Replaces Supabase schools table access
 */

import { query, mutation } from "./_generated/server";
import { v } from "convex/values";

/**
 * Get school by ID
 */
export const getSchoolById = query({
  args: { id: v.id("schools") },
  handler: async (ctx, args) => {
    return await ctx.db.get(args.id);
  },
});

/**
 * Get all schools
 */
export const getAllSchools = query({
  args: {},
  handler: async (ctx) => {
    return await ctx.db.query("schools").collect();
  },
});

/**
 * Get schools by region
 */
export const getSchoolsByRegion = query({
  args: { region: v.string() },
  handler: async (ctx, args) => {
    return await ctx.db
      .query("schools")
      .withIndex("by_region", (q) => q.eq("region", args.region))
      .collect();
  },
});

/**
 * Create a new school
 */
export const createSchool = mutation({
  args: {
    name_th: v.string(),
    name_en: v.optional(v.string()),
    region: v.optional(v.string()),
    contact_email: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    return await ctx.db.insert("schools", {
      ...args,
      createdAt: Date.now(),
    });
  },
});

/**
 * Update school
 */
export const updateSchool = mutation({
  args: {
    id: v.id("schools"),
    name_th: v.optional(v.string()),
    name_en: v.optional(v.string()),
    region: v.optional(v.string()),
    contact_email: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const { id, ...updates } = args;
    await ctx.db.patch(args.id, updates);
  },
});
