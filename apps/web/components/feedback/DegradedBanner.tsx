"use client";

/**
 * DegradedBanner - T117
 * Single component for displaying degraded mode states in Thai only
 *
 * Variants:
 * - cost_cap: Budget exhausted (Thai only)
 * - model_timeout: LLM not responding (Thai only)
 * - mcp_unreachable: MCP service down (Thai only)
 * - bkt_unavailable: BKT engine unavailable (Thai only)
 * - sse_broken: SSE stream broken with reconnect banner (Thai only)
 * - offline: Offline mode via Workbox (Thai only)
 * - prerequisite_locked: KC locked (Thai only)
 */

import { useEffect, useState, useCallback } from "react";
import { AlertTriangle, WifiOff, RefreshCw, AlertCircle, X } from "lucide-react";
import { type DegradedState, type DegradedReason } from "@/lib/degraded-mode";

/** Icon mapping for each degraded reason */
const REASON_ICONS: Record<DegradedReason, React.ReactNode> = {
  cost_cap: <AlertTriangle className="h-5 w-5" aria-hidden="true" />,
  model_timeout: <RefreshCw className="h-5 w-5" aria-hidden="true" />,
  mcp_unreachable: <AlertCircle className="h-5 w-5" aria-hidden="true" />,
  bkt_unavailable: <AlertCircle className="h-5 w-5" aria-hidden="true" />,
  sse_broken: <RefreshCw className="h-5 w-5" aria-hidden="true" />,
  offline: <WifiOff className="h-5 w-5" aria-hidden="true" />,
  prerequisite_locked: <AlertTriangle className="h-5 w-5" aria-hidden="true" />,
};

/** Background color classes for each variant */
const VARIANT_STYLES: Record<DegradedReason, { bg: string; border: string; text: string }> = {
  cost_cap: {
    bg: "bg-red-50",
    border: "border-red-200",
    text: "text-red-800",
  },
  model_timeout: {
    bg: "bg-amber-50",
    border: "border-amber-200",
    text: "text-amber-800",
  },
  mcp_unreachable: {
    bg: "bg-orange-50",
    border: "border-orange-200",
    text: "text-orange-800",
  },
  bkt_unavailable: {
    bg: "bg-orange-50",
    border: "border-orange-200",
    text: "text-orange-800",
  },
  sse_broken: {
    bg: "bg-blue-50",
    border: "border-blue-200",
    text: "text-blue-800",
  },
  offline: {
    bg: "bg-gray-100",
    border: "border-gray-300",
    text: "text-gray-800",
  },
  prerequisite_locked: {
    bg: "bg-purple-50",
    border: "border-purple-200",
    text: "text-purple-800",
  },
};

export interface DegradedBannerProps {
  /** The degraded state to display */
  state: DegradedState;
  /** Callback when banner is dismissed */
  onDismiss?: () => void;
  /** Auto-dismiss after N milliseconds (0 = never) */
  autoDismissMs?: number;
  /** CSS class for container */
  className?: string;
}

/**
 * Single degraded banner component with variant prop
 */
export function DegradedBanner({
  state,
  onDismiss,
  autoDismissMs = 0,
  className = "",
}: DegradedBannerProps) {
  const [visible, setVisible] = useState(true);
  const [countdown, setCountdown] = useState(autoDismissMs / 1000);

  // Auto-dismiss countdown
  useEffect(() => {
    if (autoDismissMs <= 0 || !state.isDegraded) {
      return;
    }

    setCountdown(autoDismissMs / 1000);
    const interval = setInterval(() => {
      setCountdown((prev) => {
        if (prev <= 1) {
          clearInterval(interval);
          setVisible(false);
          onDismiss?.();
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    return () => clearInterval(interval);
  }, [autoDismissMs, state.isDegraded, onDismiss]);

  // Reset visibility when state changes
  useEffect(() => {
    setVisible(true);
  }, [state.reason]);

  const handleDismiss = useCallback(() => {
    setVisible(false);
    onDismiss?.();
  }, [onDismiss]);

  if (!state.isDegraded || !visible || !state.reason) {
    return null;
  }

  const styles = VARIANT_STYLES[state.reason];
  const icon = REASON_ICONS[state.reason];

  return (
    <div
      role="alert"
      aria-live="polite"
      className={`
        relative w-full px-4 py-3
        border rounded-lg
        ${styles.bg} ${styles.border}
        ${className}
      `}
    >
      <div className="flex items-start gap-3">
        {/* Icon */}
        <div className={`flex-shrink-0 mt-0.5 ${styles.text}`}>
          {icon}
        </div>

        {/* Message content */}
        <div className="flex-1 min-w-0">
          <p className={`text-sm font-medium ${styles.text}`}>
            {state.messageTh}
          </p>

          {/* Action button */}
          {state.action && (
            <button
              onClick={state.action.onClick}
              className={`
                mt-2 inline-flex items-center gap-1.5
                px-3 py-1.5 rounded-md text-sm font-medium
                transition-colors
                ${
                  state.reason === "offline"
                    ? "bg-gray-200 text-gray-700 hover:bg-gray-300"
                    : "bg-white bg-opacity-80 text-gray-700 hover:bg-opacity-100"
                }
              `}
            >
              {state.reason === "sse_broken" && (
                <RefreshCw className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
              )}
              {state.action.labelTh}
            </button>
          )}

          {/* Retry countdown */}
          {state.reason === "sse_broken" && countdown > 0 && (
            <p className={`mt-1 text-xs ${styles.text} opacity-75`}>
              กำลังเชื่อมต่อใหม่ใน {countdown} วินาที...
            </p>
          )}

          {/* Cost cap retry info */}
          {state.reason === "cost_cap" && state.retryAfter && (
            <p className={`mt-1 text-xs ${styles.text} opacity-75`}>
              กรุณารอ {state.retryAfter} วินาทีก่อนลองใหม่
            </p>
          )}
        </div>

        {/* Dismiss button */}
        {onDismiss && (
          <button
            onClick={handleDismiss}
            aria-label="ปิด"
            className={`
              flex-shrink-0 p-1 rounded
              ${styles.text} hover:bg-black hover:bg-opacity-10
              transition-colors
            `}
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        )}
      </div>
    </div>
  );
}

/**
 * Full-screen degraded overlay for critical errors
 */
export interface DegradedOverlayProps {
  state: DegradedState;
  onDismiss?: () => void;
}

export function DegradedOverlay({ state, onDismiss }: DegradedOverlayProps) {
  if (!state.isDegraded || !state.reason) {
    return null;
  }

  const isOffline = state.reason === "offline";
  const styles = VARIANT_STYLES[state.reason];

  return (
    <div
      className={`
        fixed inset-0 z-50
        flex items-center justify-center
        bg-white bg-opacity-95
        ${isOffline ? "bg-gray-50" : ""}
      `}
      role="alert"
      aria-live="assertive"
    >
      <div className={`
        max-w-md w-full mx-4 p-6
        border-2 border-dashed rounded-xl
        ${styles.border} ${styles.bg}
        text-center
      `}>
        {/* Large icon */}
        <div className={`flex justify-center mb-4 ${styles.text}`}>
          {REASON_ICONS[state.reason]}
        </div>

        {/* Title */}
        <h2 className={`text-lg font-bold mb-2 ${styles.text}`}>
          {state.reason === "cost_cap" && "งบประมาณหมดแล้ว"}
          {state.reason === "model_timeout" && "ระบบไม่ตอบสนอง"}
          {state.reason === "mcp_unreachable" && "บริการไม่พร้อมใช้งาน"}
          {state.reason === "bkt_unavailable" && "ระบบวิเคราะห์ไม่พร้อม"}
          {state.reason === "sse_broken" && "การเชื่อมต่อขาดหาย"}
          {state.reason === "offline" && "คุณออฟไลน์อยู่"}
          {state.reason === "prerequisite_locked" && "เนื้อหาถูกล็อก"}
        </h2>

        {/* Message */}
        <p className={`text-sm mb-6 ${styles.text}`}>
          {state.messageTh}
        </p>

        {/* Action */}
        {state.action && (
          <button
            onClick={state.action.onClick}
            className={`
              w-full py-3 rounded-lg font-medium
              ${styles.text} bg-white bg-opacity-80
              hover:bg-opacity-100 transition-colors
              border ${styles.border}
            `}
          >
            {state.action.labelTh}
          </button>
        )}

        {/* Dismiss for offline */}
        {state.reason === "offline" && onDismiss && (
          <button
            onClick={onDismiss}
            className="mt-3 text-sm text-gray-500 hover:text-gray-700"
          >
            ปิด
          </button>
        )}
      </div>
    </div>
  );
}

export default DegradedBanner;