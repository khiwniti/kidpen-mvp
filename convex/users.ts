/**
 * User profile queries and mutations
 *
 * Replaces Supabase user_profiles table access
 */

import { query, mutation, action } from "./_generated/server";
import { v } from "convex/values";
import { api } from "./_generated/api";

/**
 * Get current user's profile
 * Replaces: SELECT FROM user_profiles WHERE id = current_user_id
 */
export const getCurrentUser = query({
  args: { userId: v.id("userProfiles") },
  handler: async (ctx, args) => {
    return await ctx.db.get(args.userId);
  },
});

/**
 * Get user profile by ID
 */
export const getUserById = query({
  args: { id: v.id("userProfiles") },
  handler: async (ctx, args) => {
    return await ctx.db.get(args.id);
  },
});

/**
 * Get users by role
 */
export const getUsersByRole = query({
  args: { role: v.union(
    v.literal("student"),
    v.literal("teacher"),
    v.literal("admin"),
    v.literal("parent")
  ) },
  handler: async (ctx, args) => {
    return await ctx.db
      .query("userProfiles")
      .withIndex("by_role", (q) => q.eq("role", args.role))
      .collect();
  },
});

/**
 * Update user profile
 */
export const updateUser = mutation({
  args: {
    id: v.id("userProfiles"),
    displayName: v.optional(v.string()),
    locale: v.optional(v.string()),
    gradeLevel: v.optional(v.number()),
    accountStatus: v.optional(v.union(
      v.literal("pending_parental_consent"),
      v.literal("active"),
      v.literal("suspended"),
      v.literal("deleted")
    )),
  },
  handler: async (ctx, args) => {
    const { id, ...updates } = args;

    await ctx.db.patch(args.id, {
      ...updates,
      updatedAt: Date.now(),
    });
  },
});

/**
 * Assign user to a school (for students and teachers)
 */
export const assignUserToSchool = mutation({
  args: {
    userId: v.id("userProfiles"),
    schoolId: v.id("schools"),
  },
  handler: async (ctx, args) => {
    await ctx.db.patch(args.userId, {
      schoolId: args.schoolId,
      updatedAt: Date.now(),
    });
  },
});

/**
 * Soft delete user (marks as deleted)
 */
export const deleteUser = mutation({
  args: { userId: v.id("userProfiles") },
  handler: async (ctx, args) => {
    await ctx.db.patch(args.userId, {
      accountStatus: "deleted",
      updatedAt: Date.now(),
    });
  },
});

/**
 * List students in a class
 * Replaces: SELECT up.* FROM user_profiles up JOIN student_classes sc ON ...
 */
export const getStudentsByClass = query({
  args: { classId: v.id("classes") },
  handler: async (ctx, args) => {
    const studentClasses = await ctx.db
      .query("studentClasses")
      .withIndex("by_class", (q) => q.eq("classId", args.classId))
      .collect();

    const students = [];
    for (const sc of studentClasses) {
      const profile = await ctx.db.get(sc.studentId);
      if (profile) {
        students.push({
          ...profile,
          enrolledAt: sc.enrolledAt,
        });
      }
    }

    return students;
  },
});

/**
 * Get teachers for a class
 */
export const getTeachersByClass = query({
  args: { classId: v.id("classes") },
  handler: async (ctx, args) => {
    const teacherClasses = await ctx.db
      .query("teacherClasses")
      .withIndex("by_class", (q) => q.eq("classId", args.classId))
      .collect();

    const teachers = [];
    for (const tc of teacherClasses) {
      const profile = await ctx.db.get(tc.teacherId);
      if (profile) {
        teachers.push({
          ...profile,
          assignedAt: tc.assignedAt,
        });
      }
    }

    return teachers;
  },
});
