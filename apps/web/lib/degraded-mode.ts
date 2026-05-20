/**
 * Degraded Mode Types and Utilities - T117
 * Scenarios: 429 cost cap, model timeout, MCP unreachable, BKT unavailable,
 *            SSE broken, offline mode, prerequisite locked KC
 */

export type DegradedReason =
  | "cost_cap"
  | "model_timeout"
  | "mcp_unreachable"
  | "bkt_unavailable"
  | "sse_broken"
  | "offline"
  | "prerequisite_locked";

export interface DegradedState {
  isDegraded: boolean;
  reason: DegradedReason | null;
  messageTh: string;
  messageEn?: string;
  action?: DegradedAction;
  retryAfter?: number;
}

export interface DegradedAction {
  labelTh: string;
  labelEn?: string;
  onClick: () => void;
  variant: "retry" | "reload" | "contact" | "dismiss";
}

/**
 * Thai-only messages for each degraded scenario
 * No English fallback per requirements
 */
export const DEGRADED_MESSAGES: Record<DegradedReason, string> = {
  cost_cap:
    "คำขอของคุณถูกระงับเนื่องจากใช้งบประมาณครบตามขีดจำกัดแล้ว กรุณาติดต่อผู้ดูแลระบบของคุณเพื่อขอเพิ่มงบประมาณ",
  model_timeout:
    "ระบบตอบสนองช้าเกินไป กรุณาลองใหม่อีกครั้ง หรือติดต่อฝ่ายสนับสนุนหากปัญหายังคงเกิดขึ้น",
  mcp_unreachable:
    "บริการต่างๆ ไม่สามารถเข้าถึงได้ในขณะนี้ กรุณารอสักครู่แล้วลองอีกครั้ง",
  bkt_unavailable:
    "ระบบวิเคราะห์ความเข้าใจไม่พร้อมใช้งาน กรุณาลองใหม่อีกครั้ง",
  sse_broken:
    "การเชื่อมต่อถูกตัดขาด ระบบจะพยายามเชื่อมต่อใหม่โดยอัตโนมัติ",
  offline:
    "คุณออฟไลน์อยู่ กรุณาเชื่อมต่ออินเทอร์เน็ตเพื่อใช้งานต่อ",
  prerequisite_locked:
    "คุณต้องเรียนให้จบเนื้อหาก่อนหน้านี้ก่อน กรุณากลับไปทำแบบฝึกหัดที่ยังไม่เสร็จ",
};

export const ACTION_LABELS: Record<DegradedAction["variant"], string> = {
  retry: "ลองใหม่",
  reload: "รีเฟรชหน้า",
  contact: "ติดต่อฝ่ายสนับสนุน",
  dismiss: "ปิด",
};

/**
 * Create degraded state for cost cap scenario
 */
export function createCostCapState(retryAfter?: number): DegradedState {
  return {
    isDegraded: true,
    reason: "cost_cap",
    messageTh: DEGRADED_MESSAGES.cost_cap,
    action: retryAfter
      ? {
          labelTh: `รอ ${retryAfter} วินาทีแล้วลองใหม่`,
          onClick: () => window.location.reload(),
          variant: "retry",
        }
      : {
          labelTh: "ติดต่อผู้ดูแลระบบ",
          onClick: () => (window.location.href = "/contact"),
          variant: "contact",
        },
    retryAfter,
  };
}

/**
 * Create degraded state for model timeout
 */
export function createTimeoutState(): DegradedState {
  return {
    isDegraded: true,
    reason: "model_timeout",
    messageTh: DEGRADED_MESSAGES.model_timeout,
    action: {
      labelTh: "ลองใหม่",
      onClick: () => window.location.reload(),
      variant: "retry",
    },
  };
}

/**
 * Create degraded state for MCP service unreachable
 */
export function createMCPUnreachableState(serviceName?: string): DegradedState {
  const baseMessage = DEGRADED_MESSAGES.mcp_unreachable;
  const serviceMessage = serviceName
    ? `${baseMessage} (บริการ: ${serviceName})`
    : baseMessage;

  return {
    isDegraded: true,
    reason: "mcp_unreachable",
    messageTh: serviceMessage,
    action: {
      labelTh: "ลองใหม่",
      onClick: () => window.location.reload(),
      variant: "retry",
    },
  };
}

/**
 * Create degraded state for BKT engine unavailable
 */
export function createBKTUnavailableState(): DegradedState {
  return {
    isDegraded: true,
    reason: "bkt_unavailable",
    messageTh: DEGRADED_MESSAGES.bkt_unavailable,
    action: {
      labelTh: "ลองใหม่",
      onClick: () => window.location.reload(),
      variant: "retry",
    },
  };
}

/**
 * Create degraded state for SSE stream broken
 */
export function createSSEBrokenState(): DegradedState {
  return {
    isDegraded: true,
    reason: "sse_broken",
    messageTh: DEGRADED_MESSAGES.sse_broken,
    action: {
      labelTh: "เชื่อมต่อใหม่",
      onClick: () => window.location.reload(),
      variant: "reload",
    },
  };
}

/**
 * Create degraded state for offline mode
 */
export function createOfflineState(): DegradedState {
  return {
    isDegraded: true,
    reason: "offline",
    messageTh: DEGRADED_MESSAGES.offline,
    action: {
      labelTh: "ลองใหม่เมื่อออนไลน์",
      onClick: () => {},
      variant: "dismiss",
    },
  };
}

/**
 * Create degraded state for prerequisite locked KC
 */
export function createPrerequisiteLockedState(prerequisiteName?: string): DegradedState {
  const message = prerequisiteName
    ? `คุณต้องเรียนให้จบ "${prerequisiteName}" ก่อน`
    : DEGRADED_MESSAGES.prerequisite_locked;

  return {
    isDegraded: true,
    reason: "prerequisite_locked",
    messageTh: message,
    action: {
      labelTh: "กลับไปทำแบบฝึกหัด",
      onClick: () => (window.location.href = "/dashboard"),
      variant: "dismiss",
    },
  };
}

/**
 * Parse HTTP error to degraded state
 */
export function errorToDegradedState(error: Response | Error): DegradedState | null {
  if (error instanceof Response) {
    switch (error.status) {
      case 429: {
        // Cost cap
        const retryAfter = error.headers?.get("Retry-After");
        return createCostCapState(
          retryAfter ? parseInt(retryAfter, 10) : undefined
        );
      }
      case 503:
        // Service unavailable - could be MCP or model
        return createMCPUnreachableState();
      case 504:
        // Gateway timeout
        return createTimeoutState();
      default:
        return null;
    }
  }

  // Network errors
  if (error.name === "TypeError" && error.message.includes("fetch")) {
    return createOfflineState();
  }

  return null;
}

/**
 * Subscribe to online/offline events
 */
export function subscribeToNetworkStatus(
  onOnline: () => void,
  onOffline: () => void
): () => void {
  if (typeof window === "undefined") {
    return () => {};
  }

  window.addEventListener("online", onOnline);
  window.addEventListener("offline", onOffline);

  return () => {
    window.removeEventListener("online", onOnline);
    window.removeEventListener("offline", onOffline);
  };
}

/**
 * Check if we should show degraded banner
 * Avoids showing duplicates or conflicting states
 */
export function shouldShowBanner(
  currentState: DegradedState | null,
  newState: DegradedState
): boolean {
  if (!currentState) {
    return newState.isDegraded;
  }

  // Don't show if already showing same reason
  if (currentState.reason === newState.reason) {
    return false;
  }

  // Offline takes priority
  if (newState.reason === "offline") {
    return true;
  }

  // Don't override offline with other states
  if (currentState.reason === "offline") {
    return false;
  }

  // Cost cap takes priority over timeout
  if (currentState.reason === "cost_cap" && newState.reason === "model_timeout") {
    return false;
  }

  return newState.isDegraded;
}