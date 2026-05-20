"use client";

/**
 * ReportIssueButton - T125
 * UI for reporting content/learning issues
 * Creates safety_events row with category='other', severity=1
 * Surfaces in safety queue for teacher review
 */

import { useState, useCallback } from "react";
import { Flag, X, Loader2, Send } from "lucide-react";
import { createClient } from "@/lib/supabase/client";

interface ReportIssueButtonProps {
  /** Student ID creating the report */
  studentId: string;
  /** Optional: interaction ID to associate with the report */
  interactionId?: string;
  /** KC being reported (if content issue) */
  kcId?: string;
  /** CSS class for container */
  className?: string;
  /** Button variant */
  variant?: "default" | "minimal" | "inline";
}

/**
 * Content issue reporter button
 * Opens dialog to submit issue description
 */
export function ReportIssueButton({
  studentId,
  interactionId,
  kcId,
  className = "",
  variant = "default",
}: ReportIssueButtonProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [issueDescription, setIssueDescription] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleOpen = useCallback(() => {
    setIsOpen(true);
    setIssueDescription("");
    setSubmitted(false);
    setError(null);
  }, []);

  const handleClose = useCallback(() => {
    if (isSubmitting) return;
    setIsOpen(false);
  }, [isSubmitting]);

  const handleSubmit = useCallback(async (e: React.FormEvent) => {
    e.preventDefault();

    if (!issueDescription.trim()) {
      setError("กรุณาอธิบายปัญหาที่พบ");
      return;
    }

    setIsSubmitting(true);
    setError(null);

    try {
      const supabase = createClient();

      // Create safety_event with category='other', severity=1
      const { error: insertError } = await supabase
        .from("safety_events")
        .insert({
          student_id: studentId,
          interaction_id: interactionId || null,
          category: "other",
          severity: 1,
          reason: issueDescription.trim(),
          status: "open",
        });

      if (insertError) {
        throw insertError;
      }

      setSubmitted(true);

      // Auto-close after success
      setTimeout(() => {
        setIsOpen(false);
        setSubmitted(false);
      }, 2000);
    } catch (err) {
      console.error("Failed to submit issue report:", err);
      setError("ไม่สามารถส่งรายงานได้ กรุณาลองใหม่");
    } finally {
      setIsSubmitting(false);
    }
  }, [studentId, interactionId, issueDescription]);

  const buttonContent = (
    <>
      <Flag className="h-4 w-4" aria-hidden="true" />
      <span>รายงานปัญหา</span>
    </>
  );

  return (
    <>
      {/* Trigger Button */}
      <button
        onClick={handleOpen}
        className={`
          inline-flex items-center gap-2
          font-medium rounded-lg transition-colors
          ${variant === "default"
            ? "px-4 py-2 bg-amber-50 text-amber-700 border border-amber-200 hover:bg-amber-100"
            : variant === "minimal"
            ? "px-2 py-1 text-sm text-gray-500 hover:text-gray-700 hover:bg-gray-100"
            : "text-sm text-gray-500 hover:text-gray-700 underline"
          }
          ${className}
        `}
        aria-label="รายงานปัญหาเนื้อหา"
      >
        {buttonContent}
      </button>

      {/* Dialog */}
      {isOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center"
          role="dialog"
          aria-modal="true"
          aria-labelledby="report-issue-title"
        >
          {/* Backdrop */}
          <div
            className="absolute inset-0 bg-black bg-opacity-50"
            onClick={handleClose}
          />

          {/* Dialog Content */}
          <div className="
            relative bg-white rounded-xl shadow-2xl
            w-full max-w-md mx-4 p-6
          ">
            {/* Header */}
            <div className="flex items-center justify-between mb-4">
              <h2
                id="report-issue-title"
                className="text-lg font-semibold text-gray-900"
              >
                รายงานปัญหาเนื้อหา
              </h2>
              <button
                onClick={handleClose}
                disabled={isSubmitting}
                className="p-1 text-gray-400 hover:text-gray-600 rounded-lg hover:bg-gray-100"
                aria-label="ปิด"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {submitted ? (
              /* Success State */
              <div className="text-center py-8">
                <div className="w-12 h-12 bg-green-100 text-green-600 rounded-full flex items-center justify-center mx-auto mb-4">
                  <Send className="h-6 w-6" />
                </div>
                <h3 className="text-lg font-medium text-gray-900 mb-2">
                  รายงานปัญหาแล้ว
                </h3>
                <p className="text-sm text-gray-500">
                  ขอบคุณที่ช่วยปรับปรุงเนื้อหา ครูผู้สอนจะตรวจสอบและดำเนินการ
                </p>
              </div>
            ) : (
              /* Form */
              <form onSubmit={handleSubmit}>
                <div className="mb-4">
                  <label
                    htmlFor="issue-description"
                    className="block text-sm font-medium text-gray-700 mb-2"
                  >
                    อธิบายปัญหาที่พบ
                  </label>
                  <textarea
                    id="issue-description"
                    value={issueDescription}
                    onChange={(e) => setIssueDescription(e.target.value)}
                    placeholder="เช่น คำตอบที่ถูกต้องไม่แสดง, แบบฝึกหัดยากเกินไป, คำอธิบายไม่ชัดเจน..."
                    rows={4}
                    className="
                      w-full px-3 py-2
                      border border-gray-300 rounded-lg
                      text-gray-900 placeholder-gray-400
                      focus:outline-none focus:ring-2 focus:ring-amber-500 focus:border-transparent
                      resize-none
                    "
                    disabled={isSubmitting}
                  />
                  {error && (
                    <p className="mt-2 text-sm text-red-600" role="alert">
                      {error}
                    </p>
                  )}
                </div>

                <div className="flex items-center justify-between">
                  <p className="text-xs text-gray-500">
                    ปัญหาจะถูกส่งไปให้ครูผู้สอนตรวจสอบ
                  </p>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={handleClose}
                      disabled={isSubmitting}
                      className="
                        px-4 py-2 text-sm font-medium
                        text-gray-700 bg-gray-100 rounded-lg
                        hover:bg-gray-200 transition-colors
                        disabled:opacity-50
                      "
                    >
                      ยกเลิก
                    </button>
                    <button
                      type="submit"
                      disabled={isSubmitting || !issueDescription.trim()}
                      className="
                        px-4 py-2 text-sm font-medium
                        text-white bg-amber-600 rounded-lg
                        hover:bg-amber-700 transition-colors
                        disabled:opacity-50 disabled:cursor-not-allowed
                        inline-flex items-center gap-2
                      "
                    >
                      {isSubmitting ? (
                        <>
                          <Loader2 className="h-4 w-4 animate-spin" />
                          กำลังส่ง...
                        </>
                      ) : (
                        <>
                          <Send className="h-4 w-4" />
                          ส่งรายงาน
                        </>
                      )}
                    </button>
                  </div>
                </div>
              </form>
            )}
          </div>
        </div>
      )}
    </>
  );
}

/**
 * Inline issue reporter for embedding in lesson/quiz content
 */
export function InlineReportIssue({
  studentId,
  interactionId,
  kcId,
}: Omit<ReportIssueButtonProps, "variant">) {
  return (
    <ReportIssueButton
      studentId={studentId}
      interactionId={interactionId}
      kcId={kcId}
      variant="inline"
    />
  );
}

export default ReportIssueButton;