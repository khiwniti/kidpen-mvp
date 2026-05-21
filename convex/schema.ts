import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";

/**
 * Kidpen.space MVP Schema
 * Migrated from Supabase Postgres (8 migrations)
 *
 * Tables organized by domain:
 * - Auth: via @convex-dev/auth (users, accounts, sessions, etc.)
 * - Core: schools, userProfiles, classes, teacherClasses, studentClasses
 * - Curriculum: courses, knowledgeComponents, lessonTemplates, quizItems
 * - Learner State: studentKcMastery, studentInteractions, chatSessions, chatMessages
 * - Safety: safetyEvents, safetyReviews
 * - Consent: consentRecords, consentAuditLog, dataSubjectRequests
 * - Tracking: costUsage, authAuditLog
 */

// ============================================================================
// Core Tables (from 0001_init_schema.sql)
// ============================================================================

/**
 * Schools table - tracks partner institutions
 */
const schools = defineTable({
  name_th: v.string(),
  name_en: v.optional(v.string()),
  region: v.optional(v.string()),
  contact_email: v.optional(v.string()),
  createdAt: v.number(), // timestamp (milliseconds since epoch)
}).index("by_region", ["region"]);

/**
 * User profiles - mirrors auth.users, one row per user
 * Note: role is now part of the profile, not auth
 */
const userProfiles = defineTable({
  // Convex Auth provides: id, email, emailVerified, name, image
  role: v.union(
    v.literal("student"),
    v.literal("teacher"),
    v.literal("admin"),
    v.literal("parent")
  ),
  schoolId: v.optional(v.id("schools")),
  displayName: v.optional(v.string()),
  locale: v.string(), // Default 'th' for Thai
  birthYear: v.optional(v.number()),
  gradeLevel: v.optional(v.number()),
  accountStatus: v.union(
    v.literal("pending_parental_consent"),
    v.literal("active"),
    v.literal("suspended"),
    v.literal("deleted")
  ),
  createdAt: v.number(),
  updatedAt: v.number(),
})
  .index("by_role", ["role"])
  .index("by_school_role", ["schoolId", "role"])
  .index("by_account_status", ["accountStatus"]);

/**
 * Classes - groups of students (e.g., "ม.2/1" = Grade 8, Class 1)
 */
const classes = defineTable({
  schoolId: v.id("schools"),
  name_th: v.string(),
  gradeLevel: v.number(),
  createdAt: v.number(),
}).index("by_school_grade", ["schoolId", "gradeLevel"]);

/**
 * Teacher-Classes M:N relationship
 */
const teacherClasses = defineTable({
  teacherId: v.id("userProfiles"),
  classId: v.id("classes"),
  assignedAt: v.number(),
})
  .index("by_teacher", ["teacherId"])
  .index("by_class", ["classId"]);

/**
 * Student-Classes M:N relationship
 */
const studentClasses = defineTable({
  studentId: v.id("userProfiles"),
  classId: v.id("classes"),
  enrolledAt: v.number(),
})
  .index("by_student", ["studentId"])
  .index("by_class", ["classId"]);

// ============================================================================
// Curriculum Tables (from 0007_pgvector_curriculum.sql)
// ============================================================================

/**
 * Courses - subject areas (e.g., "Math", "Physics")
 */
const courses = defineTable({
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
  createdAt: v.number(),
}).index("by_subject_grade", ["subject", "gradeLevel"]);

/**
 * Knowledge Components (KCs) - smallest learning units
 * Mapped from Supabase with optional vector embedding
 */
const knowledgeComponents = defineTable({
  courseId: v.id("courses"),
  code: v.string(), // e.g., "M8-1.1" per IPST curriculum
  name_th: v.string(),
  name_en: v.optional(v.string()),
  description_th: v.optional(v.string()),
  description_en: v.optional(v.string()),
  gradeLevel: v.number(),
  // Vector embedding for semantic search (optional, from pgvector migration)
  embedding: v.optional(v.array(v.number())),
  createdAt: v.number(),
})
  .index("by_course", ["courseId"])
  .index("by_code", ["code"])
  .index("by_grade", ["gradeLevel"]);

/**
 * Lesson Templates - pre-built lesson plans for KCs
 */
const lessonTemplates = defineTable({
  kcId: v.id("knowledgeComponents"),
  title: v.string(),
  description: v.optional(v.string()),
  content: v.string(), // JSON string of lesson structure
  estimatedDurationMinutes: v.optional(v.number()),
  createdAt: v.number(),
}).index("by_kc", ["kcId"]);

/**
 * Quiz Items - assessment questions for KCs
 */
const quizItems = defineTable({
  kcId: v.id("knowledgeComponents"),
  question: v.string(),
  // Multiple choice options (4 options per spec)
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
  createdAt: v.number(),
}).index("by_kc", ["kcId"]);

/**
 * Curriculum Embeddings - vector search index for RAG
 */
const curriculumEmbeddings = defineTable({
  entityType: v.union(
    v.literal("knowledgeComponent"),
    v.literal("lesson"),
    v.literal("quiz")
  ),
  entityId: v.string(), // ID of the entity (KC, lesson, etc.)
  embedding: v.array(v.number()), // 768-dim or 1536-dim vector
  text: v.string(), // Original text for context
  createdAt: v.number(),
}).index("by_entity", ["entityType", "entityId"]);

// ============================================================================
// Learner State Tables (from 0001 + 0005)
// ============================================================================

/**
 * Student-KC Mastery - Bayesian Knowledge Tracing state
 */
const studentKcMastery = defineTable({
  studentId: v.id("userProfiles"),
  kcId: v.id("knowledgeComponents"),
  // BKT parameters (from pybkt-mastery service)
  prior: v.number(), // P(L0) - prior probability of knowing
  learn: v.number(), // P(T) - probability of learning
  slip: v.number(),  // P(S) - probability of slipping
  guess: v.number(), // P(G) - probability of guessing
  mastery: v.number(), // Current mastery probability P(L)
  lastInteractionAt: v.number(),
  createdAt: v.number(),
  updatedAt: v.number(),
})
  .index("by_student", ["studentId"])
  .index("by_kc", ["kcId"])
  .index("by_student_kc", ["studentId", "kcId"]);

/**
 * Student Interactions - learning event log
 */
const studentInteractions = defineTable({
  studentId: v.id("userProfiles"),
  kcId: v.id("knowledgeComponents"),
  sessionId: v.optional(v.string()),
  interactionType: v.union(
    v.literal("chat_message"),
    v.literal("quiz_attempt"),
    v.literal("widget_interaction"),
    v.literal("navigation")
  ),
  // Result data (varies by type)
  correct: v.optional(v.boolean()),
  timeSpentSeconds: v.optional(v.number()),
  metadata: v.optional(v.any()), // JSON blob for extra context
  createdAt: v.number(),
})
  .index("by_student", ["studentId"])
  .index("by_kc", ["kcId"])
  .index("by_session", ["sessionId"]);

/**
 * Chat Sessions - learning conversation threads
 */
const chatSessions = defineTable({
  studentId: v.id("userProfiles"),
  kcId: v.optional(v.id("knowledgeComponents")),
  title: v.optional(v.string()),
  status: v.union(
    v.literal("active"),
    v.literal("paused"),
    v.literal("completed")
  ),
  startedAt: v.number(),
  lastMessageAt: v.number(),
}).index("by_student", ["studentId"]);

/**
 * Chat Messages - individual messages in sessions
 */
const chatMessages = defineTable({
  sessionId: v.id("chatSessions"),
  role: v.union(
    v.literal("user"),
    v.literal("assistant"),
    v.literal("system")
  ),
  content: v.string(),
  // Socratic guardrail metadata
  socraticCheck: v.optional(v.boolean()), // Was response checked for direct answer?
  widget: v.optional(v.any()), // Widget UI component if any
  createdAt: v.number(),
}).index("by_session", ["sessionId"]);

// ============================================================================
// Safety Tables (from 0005_safety_log.sql)
// ============================================================================

/**
 * Safety Events - flagged content or behavior
 */
const safetyEvents = defineTable({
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
  redactedContent: v.string(), // Content after PII redaction
  originalContent: v.optional(v.string()), // Encrypted original (for audit)
  status: v.union(
    v.literal("pending_review"),
    v.literal("reviewed"),
    v.literal("escalated"),
    v.literal("dismissed")
  ),
  reviewNotes: v.optional(v.string()),
  reviewedBy: v.optional(v.id("userProfiles")),
  reviewedAt: v.optional(v.number()),
  createdAt: v.number(),
})
  .index("by_user", ["userId"])
  .index("by_status", ["status"])
  .index("by_severity", ["severity"]);

/**
 * Safety Reviews - audit trail for safety event reviews
 */
const safetyReviews = defineTable({
  eventId: v.id("safetyEvents"),
  reviewerId: v.id("userProfiles"),
  decision: v.union(
    v.literal("no_action"),
    v.literal("warn_user"),
    v.literal("suspend_user"),
    v.literal("escalate_to_authorities")
  ),
  notes: v.string(),
  createdAt: v.number(),
}).index("by_event", ["eventId"]);

// ============================================================================
// Consent Tables (from 0004_consent_audit.sql)
// ============================================================================

/**
 * Consent Records - PDPA-compliant consent tracking
 * Hash-chain for audit integrity
 */
const consentRecords = defineTable({
  subjectUserId: v.id("userProfiles"),
  action: v.union(
    v.literal("granted"),
    v.literal("revised"),
    v.literal("revoked"),
    v.literal("expired")
  ),
  scope: v.object({
    dataTypes: v.optional(v.array(v.string())),
    purposes: v.optional(v.array(v.string())),
    duration: v.optional(v.string()),
  }),
  ip: v.optional(v.string()),
  userAgent: v.optional(v.string()),
  prevHash: v.optional(v.string()), // SHA256 hash of previous record
  signature: v.optional(v.string()), // HMAC signature
  createdAt: v.number(),
})
  .index("by_subject", ["subjectUserId"])
  .index("by_created", ["createdAt"]);

/**
 * Consent Audit Log - append-only log of consent changes
 */
const consentAuditLog = defineTable({
  recordId: v.id("consentRecords"),
  action: v.string(),
  timestamp: v.number(),
  metadata: v.optional(v.any()),
}).index("by_record", ["recordId"]);

/**
 * Data Subject Requests - GDPR/PDPA DSAR tracking
 */
const dataSubjectRequests = defineTable({
  userId: v.id("userProfiles"),
  requestType: v.union(
    v.literal("access"),
    v.literal("rectify"),
    v.literal("erase"),
    v.literal("portability"),
    v.literal("restrict")
  ),
  status: v.union(
    v.literal("pending"),
    v.literal("in_progress"),
    v.literal("completed"),
    v.literal("rejected")
  ),
  requestedData: v.optional(v.string()), // JSON string of requested data
  response: v.optional(v.string()), // JSON string of response
  completedAt: v.optional(v.number()),
  createdAt: v.number(),
})
  .index("by_user", ["userId"])
  .index("by_status", ["status"]);

// ============================================================================
// Cost Tracking (from 0006_cost_usage.sql)
// ============================================================================

/**
 * Cost Usage - API call cost tracking
 */
const costUsage = defineTable({
  userId: v.id("userProfiles"),
  model: v.string(), // e.g., "qwen3", "gemini-pro"
  operation: v.string(), // e.g., "chat.completion", "embedding"
  tokens: v.number(),
  costUsd: v.number(),
  metadata: v.optional(v.any()),
  createdAt: v.number(),
})
  .index("by_user", ["userId"])
  .index("by_model", ["model"])
  .index("by_created", ["createdAt"]);

// ============================================================================
// Auth Audit (from 0002 + 0004)
// ============================================================================

/**
 * Auth Audit Log - security-relevant auth events
 */
const authAuditLog = defineTable({
  userId: v.optional(v.id("userProfiles")),
  eventType: v.union(
    v.literal("login"),
    v.literal("logout"),
    v.literal("password_change"),
    v.literal("email_change"),
    v.literal("role_change")
  ),
  ip: v.optional(v.string()),
  userAgent: v.optional(v.string()),
  metadata: v.optional(v.any()),
  createdAt: v.number(),
})
  .index("by_user", ["userId"])
  .index("by_type", ["eventType"]);

// ============================================================================
// Schema Export
// ============================================================================

export default defineSchema({
  // Core tables
  schools,
  userProfiles,
  classes,
  teacherClasses,
  studentClasses,

  // Curriculum
  courses,
  knowledgeComponents,
  lessonTemplates,
  quizItems,
  curriculumEmbeddings,

  // Learner state
  studentKcMastery,
  studentInteractions,
  chatSessions,
  chatMessages,

  // Safety
  safetyEvents,
  safetyReviews,

  // Consent
  consentRecords,
  consentAuditLog,
  dataSubjectRequests,

  // Tracking
  costUsage,
  authAuditLog,
});
