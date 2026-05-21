/**
 * Convex Auth Configuration for Kidpen.space
 *
 * Simple auth configuration - to be extended with Google OAuth later
 */

// For now, we're not using @convex-dev/auth directly
// User profiles are managed manually in the userProfiles table
// This file is a placeholder for future auth configuration

export const authTables = {};

// Helper type for authenticated context
export type AuthContext = {
  userId?: string;
  userEmail?: string;
};
