/**
 * Classes queries and mutations
 *
 * Replaces Supabase classes, teacher_classes, and student_classes table access
 */

import { query, mutation } from "./_generated/server";
import { v } from "convex/values";

// ============================================================================
// Classes CRUD
// ============================================================================

/**
 * Get class by ID with teacher and student counts
 */
export const getClassById = query({
  args: { id: v.id("classes") },
  handler: async (ctx, args) => {
    const classData = await ctx.db.get(args.id);
    if (!classData) return null;

    // Count teachers
    const teachers = await ctx.db
      .query("teacherClasses")
      .withIndex("by_class", (q) => q.eq("classId", args.id))
      .collect();

    // Count students
    const students = await ctx.db
      .query("studentClasses")
      .withIndex("by_class", (q) => q.eq("classId", args.id))
      .collect();

    return {
      ...classData,
      teacherCount: teachers.length,
      studentCount: students.length,
    };
  },
});

/**
 * Get all classes for a school
 */
export const getClassesBySchool = query({
  args: { schoolId: v.id("schools") },
  handler: async (ctx, args) => {
    // Note: We need to filter manually since we don't have a direct school index
    const allClasses = await ctx.db.query("classes").collect();
    return allClasses.filter((c) => c.schoolId === args.schoolId);
  },
});

/**
 * Create a new class
 */
export const createClass = mutation({
  args: {
    schoolId: v.id("schools"),
    name_th: v.string(),
    gradeLevel: v.number(),
  },
  handler: async (ctx, args) => {
    return await ctx.db.insert("classes", {
      ...args,
      createdAt: Date.now(),
    });
  },
});

/**
 * Update class
 */
export const updateClass = mutation({
  args: {
    id: v.id("classes"),
    name_th: v.optional(v.string()),
    gradeLevel: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    const { id, ...updates } = args;
    await ctx.db.patch(args.id, updates);
  },
});

/**
 * Delete a class (and associated teacher/student relationships)
 */
export const deleteClass = mutation({
  args: { id: v.id("classes") },
  handler: async (ctx, args) => {
    // Note: In a real implementation, you'd need to handle cascading deletes
    // or prevent deletion if relationships exist
    await ctx.db.delete(args.id);
  },
});

// ============================================================================
// Teacher-Class Relationships
// ============================================================================

/**
 * Assign a teacher to a class
 */
export const assignTeacherToClass = mutation({
  args: {
    teacherId: v.id("userProfiles"),
    classId: v.id("classes"),
  },
  handler: async (ctx, args) => {
    await ctx.db.insert("teacherClasses", {
      teacherId: args.teacherId,
      classId: args.classId,
      assignedAt: Date.now(),
    });
  },
});

/**
 * Remove a teacher from a class
 */
export const removeTeacherFromClass = mutation({
  args: {
    teacherId: v.id("userProfiles"),
    classId: v.id("classes"),
  },
  handler: async (ctx, args) => {
    const teacherClass = await ctx.db
      .query("teacherClasses")
      .filter((q) =>
        q.and(
          q.eq(q.field("teacherId"), args.teacherId),
          q.eq(q.field("classId"), args.classId)
        )
      )
      .unique();

    if (teacherClass) {
      await ctx.db.delete(teacherClass._id);
    }
  },
});

/**
 * Get all classes for a teacher
 */
export const getClassesByTeacher = query({
  args: { teacherId: v.id("userProfiles") },
  handler: async (ctx, args) => {
    const teacherClasses = await ctx.db
      .query("teacherClasses")
      .withIndex("by_teacher", (q) => q.eq("teacherId", args.teacherId))
      .collect();

    const classes = [];
    for (const tc of teacherClasses) {
      const classData = await ctx.db.get(tc.classId);
      if (classData) {
        classes.push({
          ...classData,
          assignedAt: tc.assignedAt,
        });
      }
    }

    return classes;
  },
});

// ============================================================================
// Student-Class Relationships
// ============================================================================

/**
 * Enroll a student in a class
 */
export const enrollStudentInClass = mutation({
  args: {
    studentId: v.id("userProfiles"),
    classId: v.id("classes"),
  },
  handler: async (ctx, args) => {
    await ctx.db.insert("studentClasses", {
      studentId: args.studentId,
      classId: args.classId,
      enrolledAt: Date.now(),
    });
  },
});

/**
 * Remove a student from a class
 */
export const removeStudentFromClass = mutation({
  args: {
    studentId: v.id("userProfiles"),
    classId: v.id("classes"),
  },
  handler: async (ctx, args) => {
    const studentClass = await ctx.db
      .query("studentClasses")
      .filter((q) =>
        q.and(
          q.eq(q.field("studentId"), args.studentId),
          q.eq(q.field("classId"), args.classId)
        )
      )
      .unique();

    if (studentClass) {
      await ctx.db.delete(studentClass._id);
    }
  },
});

/**
 * Get all classes for a student
 */
export const getClassesByStudent = query({
  args: { studentId: v.id("userProfiles") },
  handler: async (ctx, args) => {
    const studentClasses = await ctx.db
      .query("studentClasses")
      .withIndex("by_student", (q) => q.eq("studentId", args.studentId))
      .collect();

    const classes = [];
    for (const sc of studentClasses) {
      const classData = await ctx.db.get(sc.classId);
      if (classData) {
        classes.push({
          ...classData,
          enrolledAt: sc.enrolledAt,
        });
      }
    }

    return classes;
  },
});
