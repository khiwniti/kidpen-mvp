/**
 * Custom hooks for Convex integration
 *
 * These hooks provide typed access to Convex queries and mutations
 * for the kidpen.space application.
 */

import { useQuery, useMutation, useAction } from "convex/react";
import { api } from "../../../convex/_generated/api";
import type { Id } from "../../../convex/_generated/dataModel";

// ============================================================================
// User Hooks
// ============================================================================

/**
 * Get current user's profile
 */
export function useCurrentUser(userId?: Id<"userProfiles">) {
  return useQuery(
    api.users.getUserById,
    userId ? { id: userId } : skip
  );
}

/**
 * Get users by role (student, teacher, admin, parent)
 */
export function useUsersByRole(role: "student" | "teacher" | "admin" | "parent") {
  return useQuery(api.users.getUsersByRole, { role });
}

// ============================================================================
// School Hooks
// ============================================================================

/**
 * Get all schools
 */
export function useSchools() {
  return useQuery(api.schools.getAllSchools);
}

/**
 * Get school by ID
 */
export function useSchool(schoolId?: Id<"schools">) {
  return useQuery(
    api.schools.getSchoolById,
    schoolId ? { id: schoolId } : skip
  );
}

// ============================================================================
// Class Hooks
// ============================================================================

/**
 * Get classes for a teacher
 */
export function useTeacherClasses(teacherId?: Id<"userProfiles">) {
  return useQuery(
    api.classes.getClassesByTeacher,
    teacherId ? { teacherId } : skip
  );
}

/**
 * Get students in a class
 */
export function useClassStudents(classId?: Id<"classes">) {
  return useQuery(
    api.classes.getStudentsByClass,
    classId ? { classId } : skip
  );
}

/**
 * Get class by ID
 */
export function useClass(classId?: Id<"classes">) {
  return useQuery(
    api.classes.getClassById,
    classId ? { id: classId } : skip
  );
}

// ============================================================================
// Curriculum Hooks
// ============================================================================

/**
 * Get all courses
 */
export function useCourses() {
  return useQuery(api.curriculum.getCourses);
}

/**
 * Get KCs for a course
 */
export function useCourseKCs(courseId?: Id<"courses">) {
  return useQuery(
    api.curriculum.getKCsByCourse,
    courseId ? { courseId } : skip
  );
}

/**
 * Get KC by code (e.g., "M8-1.1")
 */
export function useKCByCode(code: string) {
  return useQuery(api.curriculum.getKCByCode, { code });
}

/**
 * Get lessons for a KC
 */
export function useKCLessons(kcId?: Id<"knowledgeComponents">) {
  return useQuery(
    api.curriculum.getLessonsByKC,
    kcId ? { kcId } : skip
  );
}

/**
 * Get quiz items for a KC
 */
export function useKCQuizzes(kcId?: Id<"knowledgeComponents">) {
  return useQuery(
    api.curriculum.getQuizItemsByKC,
    kcId ? { kcId } : skip
  );
}

// ============================================================================
// Chat Hooks
// ============================================================================

/**
 * Get chat sessions for a student
 */
export function useStudentSessions(studentId?: Id<"userProfiles">) {
  return useQuery(
    api.chat.getSessionsByStudent,
    studentId ? { studentId } : skip
  );
}

/**
 * Get active chat session
 */
export function useActiveSession(studentId?: Id<"userProfiles">) {
  return useQuery(
    api.chat.getActiveSession,
    studentId ? { studentId } : skip
  );
}

/**
 * Get chat session with messages
 */
export function useChatSession(sessionId?: Id<"chatSessions">) {
  return useQuery(
    api.chat.getSessionById,
    sessionId ? { id: sessionId } : skip
  );
}

// ============================================================================
// Mastery Hooks
// ============================================================================

/**
 * Get student's mastery summary
 */
export function useMasterySummary(studentId?: Id<"userProfiles">) {
  return useQuery(
    api.mastery.getMasterySummary,
    studentId ? { studentId } : skip
  );
}

/**
 * Get mastery for a specific KC
 */
export function useKCMastery(studentId?: Id<"userProfiles">, kcId?: Id<"knowledgeComponents">) {
  return useQuery(
    api.mastery.getMastery,
    studentId && kcId ? { studentId, kcId } : skip
  );
}

// ============================================================================
// Safety Hooks
// ============================================================================

/**
 * Get pending safety events (for teachers/admins)
 */
export function usePendingSafetyEvents() {
  return useQuery(api.safety.getPendingEvents);
}

/**
 * Get safety events for a user
 */
export function useUserSafetyEvents(userId?: Id<"userProfiles">) {
  return useQuery(
    api.safety.getEventsByUser,
    userId ? { userId } : skip
  );
}

// ============================================================================
// Consent Hooks
// ============================================================================

/**
 * Get consent status for a user
 */
export function useConsentStatus(userId?: Id<"userProfiles">) {
  return useQuery(
    api.consent.getCurrentConsentStatus,
    userId ? { subjectUserId: userId } : skip
  );
}

// ============================================================================
// Mutation Hooks
// ============================================================================

/**
 * Hook for updating mastery
 */
export function useUpdateMastery() {
  return useMutation(api.mastery.updateMastery);
}

/**
 * Hook for logging interactions
 */
export function useLogInteraction() {
  return useMutation(api.mastery.logInteraction);
}

/**
 * Hook for adding chat messages
 */
export function useAddMessage() {
  return useMutation(api.chat.addMessage);
}

/**
 * Hook for creating chat sessions
 */
export function useCreateSession() {
  return useMutation(api.chat.createSession);
}

// ============================================================================
// Utility
// ============================================================================

/**
 * Skip token for optional queries
 */
const skip = { [Symbol.for("convex.skip")]: true } as const;
