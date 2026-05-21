/**
 * Curriculum queries and mutations
 *
 * Replaces Supabase courses, knowledge_components, lesson_templates, quiz_items
 */

import { query, mutation, action } from "./_generated/server";
import { v } from "convex/values";
import { Id } from "./_generated/dataModel";

// ============================================================================
// Courses
// ============================================================================

/**
 * Get all courses
 */
export const getCourses = query({
  args: {},
  handler: async (ctx) => {
    return await ctx.db.query("courses").collect();
  },
});

/**
 * Get course by ID
 */
export const getCourseById = query({
  args: { id: v.id("courses") },
  handler: async (ctx, args) => {
    return await ctx.db.get(args.id);
  },
});

/**
 * Get courses by subject and grade
 */
export const getCoursesBySubjectGrade = query({
  args: {
    subject: v.union(
      v.literal("math"),
      v.literal("physics"),
      v.literal("chem"),
      v.literal("bio"),
      v.literal("cs")
    ),
    gradeLevel: v.number(),
  },
  handler: async (ctx, args) => {
    return await ctx.db
      .query("courses")
      .withIndex("by_subject_grade", (q) =>
        q.eq("subject", args.subject).eq("gradeLevel", args.gradeLevel)
      )
      .collect();
  },
});

/**
 * Create a new course
 */
export const createCourse = mutation({
  args: {
    subject: v.union(
      v.literal("math"),
      v.literal("physics"),
      v.literal("chem"),
      v.literal("bio"),
      v.literal("cs")
    ),
    gradeLevel: v.number(),
    name_th: v.string(),
    name_en: v.optional(v.string()),
    description_th: v.optional(v.string()),
    description_en: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    return await ctx.db.insert("courses", {
      ...args,
      createdAt: Date.now(),
    });
  },
});

// ============================================================================
// Knowledge Components (KCs)
// ============================================================================

/**
 * Get all KCs for a course
 */
export const getKCsByCourse = query({
  args: { courseId: v.id("courses") },
  handler: async (ctx, args) => {
    return await ctx.db
      .query("knowledgeComponents")
      .withIndex("by_course", (q) => q.eq("courseId", args.courseId))
      .collect();
  },
});

/**
 * Get KC by code (e.g., "M8-1.1")
 */
export const getKCByCode = query({
  args: { code: v.string() },
  handler: async (ctx, args) => {
    return await ctx.db
      .query("knowledgeComponents")
      .withIndex("by_code", (q) => q.eq("code", args.code))
      .unique();
  },
});

/**
 * Get KCs by grade level
 */
export const getKCsByGrade = query({
  args: { gradeLevel: v.number() },
  handler: async (ctx, args) => {
    return await ctx.db
      .query("knowledgeComponents")
      .withIndex("by_grade", (q) => q.eq("gradeLevel", args.gradeLevel))
      .collect();
  },
});

/**
 * Search KCs by text (semantic search via embeddings)
 */
export const searchKCs = query({
  args: { query: v.string(), limit: v.optional(v.number()) },
  handler: async (ctx, args) => {
    const limit = args.limit || 10;

    // Simple text search (in production, use vector similarity with embeddings)
    const allKCs = await ctx.db.query("knowledgeComponents").collect();
    const queryLower = args.query.toLowerCase();

    const matches = allKCs.filter((kc) => {
      return (
        kc.name_th?.toLowerCase().includes(queryLower) ||
        kc.name_en?.toLowerCase().includes(queryLower) ||
        kc.description_th?.toLowerCase().includes(queryLower) ||
        kc.description_en?.toLowerCase().includes(queryLower) ||
        kc.code.toLowerCase().includes(queryLower)
      );
    });

    return matches.slice(0, limit);
  },
});

/**
 * Create a new KC
 */
export const createKC = mutation({
  args: {
    courseId: v.id("courses"),
    code: v.string(),
    name_th: v.string(),
    name_en: v.optional(v.string()),
    description_th: v.optional(v.string()),
    description_en: v.optional(v.string()),
    gradeLevel: v.number(),
  },
  handler: async (ctx, args) => {
    return await ctx.db.insert("knowledgeComponents", {
      ...args,
      createdAt: Date.now(),
    });
  },
});

// ============================================================================
// Lesson Templates
// ============================================================================

/**
 * Get lessons for a KC
 */
export const getLessonsByKC = query({
  args: { kcId: v.id("knowledgeComponents") },
  handler: async (ctx, args) => {
    return await ctx.db
      .query("lessonTemplates")
      .withIndex("by_kc", (q) => q.eq("kcId", args.kcId))
      .collect();
  },
});

/**
 * Get lesson by ID
 */
export const getLessonById = query({
  args: { id: v.id("lessonTemplates") },
  handler: async (ctx, args) => {
    return await ctx.db.get(args.id);
  },
});

/**
 * Create a new lesson template
 */
export const createLesson = mutation({
  args: {
    kcId: v.id("knowledgeComponents"),
    title: v.string(),
    description: v.optional(v.string()),
    content: v.string(), // JSON string of lesson structure
    estimatedDurationMinutes: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    return await ctx.db.insert("lessonTemplates", {
      ...args,
      createdAt: Date.now(),
    });
  },
});

/**
 * Update a lesson template
 */
export const updateLesson = mutation({
  args: {
    id: v.id("lessonTemplates"),
    title: v.optional(v.string()),
    description: v.optional(v.string()),
    content: v.optional(v.string()),
    estimatedDurationMinutes: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    const { id, ...updates } = args;
    await ctx.db.patch(args.id, updates);
  },
});

/**
 * Delete a lesson template
 */
export const deleteLesson = mutation({
  args: { id: v.id("lessonTemplates") },
  handler: async (ctx, args) => {
    await ctx.db.delete(args.id);
  },
});

// ============================================================================
// Quiz Items
// ============================================================================

/**
 * Get quiz items for a KC
 */
export const getQuizItemsByKC = query({
  args: { kcId: v.id("knowledgeComponents") },
  handler: async (ctx, args) => {
    return await ctx.db
      .query("quizItems")
      .withIndex("by_kc", (q) => q.eq("kcId", args.kcId))
      .collect();
  },
});

/**
 * Get random quiz items for a KC (for quiz generation)
 */
export const getRandomQuizItems = query({
  args: {
    kcId: v.id("knowledgeComponents"),
    limit: v.number(),
    difficulty: v.optional(
      v.union(v.literal("easy"), v.literal("medium"), v.literal("hard"))
    ),
  },
  handler: async (ctx, args) => {
    const allItems = await ctx.db
      .query("quizItems")
      .withIndex("by_kc", (q) => q.eq("kcId", args.kcId))
      .collect();

    // Filter by difficulty if specified
    const filtered = args.difficulty
      ? allItems.filter((item) => item.difficulty === args.difficulty)
      : allItems;

    // Shuffle and take limit
    const shuffled = filtered.sort(() => Math.random() - 0.5);
    return shuffled.slice(0, args.limit);
  },
});

/**
 * Create a new quiz item
 */
export const createQuizItem = mutation({
  args: {
    kcId: v.id("knowledgeComponents"),
    question: v.string(),
    optionA: v.string(),
    optionB: v.string(),
    optionC: v.string(),
    optionD: v.string(),
    correctAnswer: v.union(
      v.literal("A"),
      v.literal("B"),
      v.literal("C"),
      v.literal("D")
    ),
    explanation: v.string(),
    difficulty: v.union(
      v.literal("easy"),
      v.literal("medium"),
      v.literal("hard")
    ),
  },
  handler: async (ctx, args) => {
    return await ctx.db.insert("quizItems", {
      ...args,
      createdAt: Date.now(),
    });
  },
});

/**
 * Update a quiz item
 */
export const updateQuizItem = mutation({
  args: {
    id: v.id("quizItems"),
    question: v.optional(v.string()),
    optionA: v.optional(v.string()),
    optionB: v.optional(v.string()),
    optionC: v.optional(v.string()),
    optionD: v.optional(v.string()),
    correctAnswer: v.optional(
      v.union(
        v.literal("A"),
        v.literal("B"),
        v.literal("C"),
        v.literal("D")
      )
    ),
    explanation: v.optional(v.string()),
    difficulty: v.optional(
      v.union(v.literal("easy"), v.literal("medium"), v.literal("hard"))
    ),
  },
  handler: async (ctx, args) => {
    const { id, ...updates } = args;
    await ctx.db.patch(args.id, updates);
  },
});

/**
 * Delete a quiz item
 */
export const deleteQuizItem = mutation({
  args: { id: v.id("quizItems") },
  handler: async (ctx, args) => {
    await ctx.db.delete(args.id);
  },
});

// ============================================================================
// Curriculum Embeddings (Vector Search)
// ============================================================================

/**
 * Search curriculum by vector similarity
 * Note: This is a placeholder - in production, use Convex's vector search
 * or an external vector database like Pinecone/Weaviate
 */
export const searchCurriculumByVector = query({
  args: {
    embedding: v.array(v.number()),
    entityType: v.union(
      v.literal("knowledgeComponent"),
      v.literal("lesson"),
      v.literal("quiz")
    ),
    limit: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    // Placeholder: Simple text-based fallback
    // In production, use cosine similarity with stored embeddings
    const allEmbeddings = await ctx.db
      .query("curriculumEmbeddings")
      .filter((q) => q.eq(q.field("entityType"), args.entityType))
      .collect();

    // Return top results (in production, use actual vector similarity)
    const limit = args.limit || 5;
    return allEmbeddings.slice(0, limit);
  },
});

/**
 * Add or update embedding for an entity
 */
export const updateEmbedding = mutation({
  args: {
    entityType: v.union(
      v.literal("knowledgeComponent"),
      v.literal("lesson"),
      v.literal("quiz")
    ),
    entityId: v.string(),
    embedding: v.array(v.number()),
    text: v.string(),
  },
  handler: async (ctx, args) => {
    // Check if embedding exists
    const existing = await ctx.db
      .query("curriculumEmbeddings")
      .withIndex("by_entity", (q) =>
        q.eq("entityType", args.entityType).eq("entityId", args.entityId)
      )
      .unique();

    if (existing) {
      await ctx.db.patch(existing._id, {
        embedding: args.embedding,
        text: args.text,
      });
    } else {
      await ctx.db.insert("curriculumEmbeddings", {
        entityType: args.entityType,
        entityId: args.entityId,
        embedding: args.embedding,
        text: args.text,
        createdAt: Date.now(),
      });
    }
  },
});

// ============================================================================
// Bulk Operations (for data migration)
// ============================================================================

/**
 * Seed curriculum data (courses, KCs, lessons, quizzes)
 * Used for initial data load or reset
 */
export const seedCurriculum = mutation({
  args: {
    courses: v.array(
      v.object({
        subject: v.union(
          v.literal("math"),
          v.literal("physics"),
          v.literal("chem"),
          v.literal("bio"),
          v.literal("cs")
        ),
        gradeLevel: v.number(),
        name_th: v.string(),
        name_en: v.optional(v.string()),
      })
    ),
  },
  handler: async (ctx, args) => {
    // This is a simplified seed - in production, use a proper migration script
    for (const courseData of args.courses) {
      await ctx.db.insert("courses", {
        ...courseData,
        createdAt: Date.now(),
      });
    }
  },
});
