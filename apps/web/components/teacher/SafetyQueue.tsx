/**
 * ================================================================
 * SAFETY QUEUE COMPONENT — Teacher Dashboard
 * ================================================================
 *
 * Displays escalated safety events for teacher review.
 * Shows only events with severity >= 3.
 *
 * Features:
 * - List of escalated safety events
 * - Student name (anonymized if not escalated)
 * - Event type, severity, timestamp
 * - Actions: Mark Reviewed, Escalate to Admin
 * - Add review notes
 * - Filter by severity, event type
 * - Audit-log reviewer actions
 *
 * @see apps/web/app/(teacher)/safety/page.tsx for usage
 */

'use client';

import { useState, useCallback } from 'react';
import { useTranslations } from 'next-intl';
import { Card } from '@kidpen/ui/components/Card';
import { Badge } from '@kidpen/ui/components/Badge';
import { Button } from '@kidpen/ui/components/Button';
import { Textarea } from '@kidpen/ui/components/Input';
import {
  AlertTriangle,
  Shield,
  Eye,
  ChevronRight,
  Loader2,
  Filter,
  User,
  Clock,
  MessageSquare,
} from 'lucide-react';

export interface SafetyEvent {
  id: string;
  student_id: string;
  student_name: string;
  category: string;
  severity: number;
  redacted_preview: string;
  status: 'open' | 'reviewed' | 'escalated';
  created_at: string;
  interaction_id?: string;
  reviewed_at?: string;
  reviewed_by?: string;
  review_notes?: string;
}

export interface SafetyQueueProps {
  /** Safety events from API */
  events: SafetyEvent[];
  /** Loading state */
  loading?: boolean;
  /** Called when event is marked as reviewed */
  onMarkReviewed?: (eventId: string, notes: string) => Promise<void>;
  /** Called when event is escalated to admin */
  onEscalate?: (eventId: string, notes: string) => Promise<void>;
  /** Initial severity filter */
  initialSeverity?: number;
  /** Initial category filter */
  initialCategory?: string;
  className?: string;
}

/**
 * Get severity badge variant
 */
function getSeverityVariant(severity: number): 'error' | 'warning' | 'default' {
  if (severity >= 4) return 'error';
  if (severity >= 3) return 'warning';
  return 'default';
}

/**
 * Get severity color classes
 */
function getSeverityClasses(severity: number): {
  bg: string;
  border: string;
  icon: string;
} {
  if (severity >= 4) {
    return {
      bg: 'bg-red-50 dark:bg-red-950',
      border: 'border-red-200 dark:border-red-800',
      icon: 'text-red-500',
    };
  }
  if (severity >= 3) {
    return {
      bg: 'bg-orange-50 dark:bg-orange-950',
      border: 'border-orange-200 dark:border-orange-800',
      icon: 'text-orange-500',
    };
  }
  return {
    bg: 'bg-yellow-50 dark:bg-yellow-950',
    border: 'border-yellow-200 dark:border-yellow-800',
    icon: 'text-yellow-500',
  };
}

/**
 * Get category display name
 */
function getCategoryDisplay(category: string): string {
  const categoryMap: Record<string, string> = {
    distress: 'ความทุกข์ทรมาน',
    unsafe_content: 'เนื้อหาไม่ปลอดภัย',
    self_harm: 'ทำร้ายตนเอง',
    harassment: 'การคุกคาม',
    inappropriate: 'ไม่เหมาะสม',
    unknown: 'ไม่ทราบ',
  };
  return categoryMap[category] || category;
}

/**
 * Format timestamp for display
 */
function formatTimestamp(timestamp: string): string {
  const date = new Date(timestamp);
  const now = new Date();
  const diffMs = now.getTime() - date.getTime();
  const diffMins = Math.floor(diffMs / 60000);
  const diffHours = Math.floor(diffMins / 60);
  const diffDays = Math.floor(diffHours / 24);

  if (diffMins < 60) return `${diffMins} นาทีที่แล้ว`;
  if (diffHours < 24) return `${diffHours} ชั่วโมงที่แล้ว`;
  if (diffDays < 7) return `${diffDays} วันที่แล้ว`;
  return date.toLocaleDateString('th-TH', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
}

/**
 * Safety Queue Component
 */
export function SafetyQueue({
  events,
  loading = false,
  onMarkReviewed,
  onEscalate,
  initialSeverity,
  initialCategory,
  className = '',
}: SafetyQueueProps) {
  const t = useTranslations('teacher');

  // Filter state
  const [severityFilter, setSeverityFilter] = useState<number | undefined>(initialSeverity);
  const [categoryFilter, setCategoryFilter] = useState<string | undefined>(initialCategory);
  const [statusFilter, setStatusFilter] = useState<string | undefined>(undefined);

  // Review modal state
  const [selectedEvent, setSelectedEvent] = useState<SafetyEvent | null>(null);
  const [reviewNotes, setReviewNotes] = useState('');
  const [actionType, setActionType] = useState<'reviewed' | 'escalated' | null>(null);
  const [submitting, setSubmitting] = useState(false);

  // Get unique categories from events
  const categories = [...new Set(events.map((e) => e.category))];

  // Apply filters
  const filteredEvents = events.filter((event) => {
    if (severityFilter && event.severity < severityFilter) return false;
    if (categoryFilter && event.category !== categoryFilter) return false;
    if (statusFilter && event.status !== statusFilter) return false;
    return true;
  });

  // Handle action button click
  const handleActionClick = useCallback((event: SafetyEvent, action: 'reviewed' | 'escalated') => {
    setSelectedEvent(event);
    setActionType(action);
    setReviewNotes('');
  }, []);

  // Handle submit review
  const handleSubmitReview = useCallback(async () => {
    if (!selectedEvent || !actionType) return;

    setSubmitting(true);
    try {
      if (actionType === 'reviewed' && onMarkReviewed) {
        await onMarkReviewed(selectedEvent.id, reviewNotes);
      } else if (actionType === 'escalated' && onEscalate) {
        await onEscalate(selectedEvent.id, reviewNotes);
      }
      setSelectedEvent(null);
      setActionType(null);
      setReviewNotes('');
    } catch (error) {
      console.error('Failed to submit review:', error);
    } finally {
      setSubmitting(false);
    }
  }, [selectedEvent, actionType, reviewNotes, onMarkReviewed, onEscalate]);

  // Cancel review modal
  const handleCancelReview = useCallback(() => {
    setSelectedEvent(null);
    setActionType(null);
    setReviewNotes('');
  }, []);

  if (loading) {
    return (
      <Card variant="elevated" padding="lg" className={className}>
        <div className="flex items-center justify-center h-64">
          <Loader2 size={32} className="animate-spin text-[var(--brand-gold)]" />
          <span className="ml-3 text-[var(--text-muted)]">กำลังโหลดเหตุการณ์ความปลอดภัย...</span>
        </div>
      </Card>
    );
  }

  return (
    <div className={`space-y-4 ${className}`} data-testid="safety-queue">
      {/* Filter Bar */}
      <Card variant="flat" padding="md" className="bg-[var(--bg-secondary)]">
        <div className="flex flex-wrap items-center gap-4">
          <div className="flex items-center gap-2">
            <Filter size={16} className="text-[var(--text-muted)]" />
            <span className="text-sm text-[var(--text-secondary)]">{t('safety.filter', 'กรอง:')}</span>
          </div>

          {/* Severity Filter */}
          <select
            value={severityFilter || ''}
            onChange={(e) => setSeverityFilter(e.target.value ? Number(e.target.value) : undefined)}
            className="
              px-3 py-1.5 rounded-lg text-sm
              bg-[var(--bg-card)] border border-[var(--border-default)]
              text-[var(--text-primary)]
              focus:outline-none focus:ring-2 focus:ring-[var(--brand-gold)]
            "
            aria-label={t('safety.filter_severity', 'กรองตามระดับความรุนแรง')}
          >
            <option value="">{t('safety.all_severity', 'ทุกระดับ')}</option>
            <option value="3">{t('safety.severity_3plus', 'ระดับ 3+')}</option>
            <option value="4">{t('safety.severity_4plus', 'ระดับ 4+')}</option>
            <option value="5">{t('safety.severity_5', 'ระดับ 5 เท่านั้น')}</option>
          </select>

          {/* Category Filter */}
          <select
            value={categoryFilter || ''}
            onChange={(e) => setCategoryFilter(e.target.value || undefined)}
            className="
              px-3 py-1.5 rounded-lg text-sm
              bg-[var(--bg-card)] border border-[var(--border-default)]
              text-[var(--text-primary)]
              focus:outline-none focus:ring-2 focus:ring-[var(--brand-gold)]
            "
            aria-label={t('safety.filter_category', 'กรองตามประเภท')}
          >
            <option value="">{t('safety.all_categories', 'ทุกประเภท')}</option>
            {categories.map((cat) => (
              <option key={cat} value={cat}>
                {getCategoryDisplay(cat)}
              </option>
            ))}
          </select>

          {/* Status Filter */}
          <select
            value={statusFilter || ''}
            onChange={(e) => setStatusFilter(e.target.value || undefined)}
            className="
              px-3 py-1.5 rounded-lg text-sm
              bg-[var(--bg-card)] border border-[var(--border-default)]
              text-[var(--text-primary)]
              focus:outline-none focus:ring-2 focus:ring-[var(--brand-gold)]
            "
            aria-label={t('safety.filter_status', 'กรองตามสถานะ')}
          >
            <option value="">{t('safety.all_status', 'ทุกสถานะ')}</option>
            <option value="open">{t('safety.status_open', 'รอดำเนินการ')}</option>
            <option value="reviewed">{t('safety.status_reviewed', 'ตรวจสอบแล้ว')}</option>
            <option value="escalated">{t('safety.status_escalated', 'ส่งต่อแล้ว')}</option>
          </select>

          {/* Results count */}
          <div className="ml-auto text-sm text-[var(--text-muted)]">
            {filteredEvents.length} {t('safety.events', 'เหตุการณ์')}
          </div>
        </div>
      </Card>

      {/* Events List */}
      {filteredEvents.length === 0 ? (
        <Card variant="outlined" padding="lg" className="text-center py-12">
          <Shield size={48} className="mx-auto mb-4 text-[var(--success)]" />
          <p className="text-[var(--text-secondary)]">
            {events.length === 0
              ? t('safety.no_events', 'ไม่มีเหตุการณ์ความปลอดภัยที่ต้องตรวจสอบ')
              : t('safety.no_matching_events', 'ไม่มีเหตุการณ์ที่ตรงกับการกรอง')}
          </p>
        </Card>
      ) : (
        <div className="space-y-3" role="list" aria-label={t('safety.event_list', 'รายการเหตุการณ์')}>
          {filteredEvents.map((event) => {
            const severityClasses = getSeverityClasses(event.severity);

            return (
              <Card
                key={event.id}
                variant="elevated"
                padding="md"
                className={`
                  border-l-4
                  ${severityClasses.bg} ${severityClasses.border}
                  hover:shadow-md transition-shadow
                `}
                data-event-id={event.id}
                role="listitem"
              >
                <div className="flex items-start gap-4">
                  {/* Severity Icon */}
                  <div
                    className={`
                      w-10 h-10 rounded-xl flex items-center justify-center flex-shrink-0
                      ${severityClasses.bg} border ${severityClasses.border}
                    `}
                  >
                    <AlertTriangle size={20} className={severityClasses.icon} />
                  </div>

                  {/* Content */}
                  <div className="flex-1 min-w-0">
                    <div className="flex items-start justify-between gap-4">
                      <div>
                        {/* Student name + Category */}
                        <div className="flex items-center gap-2 mb-1">
                          <span className="font-semibold text-[var(--text-primary)]">
                            {event.student_name}
                          </span>
                          <Badge variant={getSeverityVariant(event.severity)} size="sm">
                            {t('safety.severity', 'ระดับ')} {event.severity}
                          </Badge>
                          <Badge
                            variant={
                              event.status === 'open'
                                ? 'warning'
                                : event.status === 'reviewed'
                                ? 'success'
                                : 'error'
                            }
                            size="sm"
                          >
                            {event.status === 'open'
                              ? t('safety.status_open', 'รอดำเนินการ')
                              : event.status === 'reviewed'
                              ? t('safety.status_reviewed', 'ตรวจสอบแล้ว')
                              : t('safety.status_escalated', 'ส่งต่อแล้ว')}
                          </Badge>
                        </div>

                        {/* Category */}
                        <p className="text-sm text-[var(--text-secondary)]">
                          {getCategoryDisplay(event.category)}
                        </p>

                        {/* Preview */}
                        <p className="mt-2 text-sm text-[var(--text-primary)] bg-[var(--bg-tertiary)] p-2 rounded-lg">
                          {event.redacted_preview}
                        </p>

                        {/* Meta */}
                        <div className="flex items-center gap-4 mt-2 text-xs text-[var(--text-muted)]">
                          <span className="flex items-center gap-1">
                            <Clock size={12} />
                            {formatTimestamp(event.created_at)}
                          </span>
                          {event.interaction_id && (
                            <span className="flex items-center gap-1">
                              <MessageSquare size={12} />
                              ID: {event.interaction_id.substring(0, 8)}...
                            </span>
                          )}
                        </div>

                        {/* Review info if already reviewed */}
                        {event.reviewed_at && (
                          <div className="mt-2 text-xs text-[var(--text-muted)] bg-[var(--bg-secondary)] p-2 rounded">
                            <p>
                              {t('safety.reviewed_at', 'ตรวจสอบเมื่อ')}: {formatTimestamp(event.reviewed_at)}
                            </p>
                            {event.review_notes && (
                              <p className="mt-1">
                                {t('safety.notes', 'หมายเหตุ')}: {event.review_notes}
                              </p>
                            )}
                          </div>
                        )}
                      </div>

                      {/* Actions */}
                      {event.status === 'open' && (
                        <div className="flex flex-col gap-2">
                          <Button
                            variant="outline"
                            size="sm"
                            iconLeft={<Eye size={14} />}
                            onClick={() => handleActionClick(event, 'reviewed')}
                          >
                            {t('safety.mark_reviewed', 'ตรวจสอบแล้ว')}
                          </Button>
                          <Button
                            variant="ghost"
                            size="sm"
                            iconLeft={<Shield size={14} />}
                            onClick={() => handleActionClick(event, 'escalated')}
                            className="text-[var(--warning)]"
                          >
                            {t('safety.escalate', 'ส่งต่อ')}
                          </Button>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              </Card>
            );
          })}
        </div>
      )}

      {/* Review Modal */}
      {selectedEvent && actionType && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50"
          onClick={handleCancelReview}
          role="dialog"
          aria-modal="true"
          aria-labelledby="review-modal-title"
        >
          <Card
            variant="elevated"
            padding="lg"
            className="max-w-md w-full mx-4"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 id="review-modal-title" className="text-lg font-semibold text-[var(--text-primary)] mb-4">
              {actionType === 'reviewed'
                ? t('safety.modal_review_title', 'ทำเครื่องหมายว่าตรวจสอบแล้ว')
                : t('safety.modal_escalate_title', 'ส่งต่อไปยังผู้ดูแลระบบ')}
            </h3>

            <div className="space-y-4">
              {/* Event summary */}
              <div className="p-3 bg-[var(--bg-secondary)] rounded-lg">
                <p className="text-sm text-[var(--text-secondary)]">{selectedEvent.student_name}</p>
                <p className="text-sm text-[var(--text-muted)]">
                  {getCategoryDisplay(selectedEvent.category)} - {t('safety.severity', 'ระดับ')} {selectedEvent.severity}
                </p>
              </div>

              {/* Notes textarea */}
              <div>
                <label htmlFor="review-notes" className="block text-sm font-medium text-[var(--text-primary)] mb-1">
                  {t('safety.review_notes', 'หมายเหตุการตรวจสอบ')}
                </label>
                <Textarea
                  id="review-notes"
                  value={reviewNotes}
                  onChange={(e) => setReviewNotes(e.target.value)}
                  placeholder={t('safety.notes_placeholder', 'เพิ่มหมายเหตุ (ไม่บังคับ)...')}
                  rows={3}
                  className="w-full"
                />
              </div>

              {/* Buttons */}
              <div className="flex gap-3 justify-end">
                <Button variant="ghost" onClick={handleCancelReview}>
                  {t('common.cancel', 'ยกเลิก')}
                </Button>
                <Button
                  variant={actionType === 'reviewed' ? 'primary' : 'secondary'}
                  onClick={handleSubmitReview}
                  disabled={submitting}
                  iconLeft={submitting ? <Loader2 size={14} className="animate-spin" /> : undefined}
                >
                  {actionType === 'reviewed'
                    ? t('safety.confirm_reviewed', 'ยืนยันตรวจสอบ')
                    : t('safety.confirm_escalate', 'ยืนยันส่งต่อ')}
                </Button>
              </div>
            </div>
          </Card>
        </div>
      )}
    </div>
  );
}

export default SafetyQueue;