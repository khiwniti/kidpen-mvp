/**
 * ================================================================
 * CHILD SUMMARY COMPONENT — Parent Portal
 * ================================================================
 *
 * Displays a child's learning summary for parent review.
 * Shows subjects, time-on-platform, and mastery progress.
 *
 * @see apps/web/app/(parent)/page.tsx for usage
 */

'use client';

import { useTranslations } from 'next-intl';
import { Card } from '@kidpen/ui/components/Card';
import { Badge } from '@kidpen/ui/components/Badge';
import { ProgressBar } from '@kidpen/ui/components/ProgressBar';
import {
  Clock,
  BookOpen,
  TrendingUp,
  AlertCircle,
} from 'lucide-react';

export interface ChildSummaryProps {
  childId: string;
  displayName: string | null;
  gradeLevel: number | null;
  accountStatus: string;
  consentScope: Record<string, boolean>;
  verifiedAt: string | null;
  subjects?: {
    name: string;
    mastery: number;
    timeSpent: number; // minutes
    kcsAttempted: number;
    kcsTotal: number;
  }[];
  totalTimeOnPlatform?: number; // minutes
  averageMastery?: number;
  pendingVerification?: boolean;
  className?: string;
}

/**
 * Get subject color variant based on subject name
 */
function getSubjectVariant(subjectName: string): 'math' | 'science' | 'coding' | 'physics' | 'data' | 'default' {
  const name = subjectName.toLowerCase();
  if (name.includes('math') || name.includes('คณิต')) return 'math';
  if (name.includes('science') || name.includes('วิทยาศาสตร์')) return 'science';
  if (name.includes('coding') || name.includes('programming') || name.includes('เขียนโปรแกรม')) return 'coding';
  if (name.includes('physics') || name.includes('ฟิสิกส์')) return 'physics';
  if (name.includes('data') || name.includes('สถิติ')) return 'data';
  return 'default';
}

/**
 * Format minutes to human-readable time
 */
function formatTime(minutes: number): string {
  if (minutes < 60) return `${minutes}m`;
  const hours = Math.floor(minutes / 60);
  const mins = minutes % 60;
  return mins > 0 ? `${hours}h ${mins}m` : `${hours}h`;
}

export function ChildSummary({
  childId,
  displayName,
  gradeLevel,
  accountStatus,
  consentScope,
  verifiedAt,
  subjects = [],
  totalTimeOnPlatform = 0,
  averageMastery = 0,
  pendingVerification = false,
  className = '',
}: ChildSummaryProps) {
  const t = useTranslations('parent');
  const tStudent = useTranslations('student');

  const isVerified = accountStatus === 'active';
  const isPending = accountStatus === 'pending_parental_consent' || pendingVerification;
  const isSuspended = accountStatus === 'suspended';

  return (
    <Card
      variant="elevated"
      padding="lg"
      className={`${className}`}
      data-child-id={childId}
    >
      {/* Header */}
      <div className="flex items-start justify-between mb-6">
        <div>
          <h3 className="text-xl font-display font-bold text-[var(--text-primary)]">
            {displayName || tStudent('default_name')}
          </h3>
          {gradeLevel && (
            <p className="text-sm text-[var(--text-secondary)] mt-1">
              {t('child.grade')} {gradeLevel}
            </p>
          )}
        </div>
        <div className="flex items-center gap-2">
          {isVerified && (
            <Badge variant="success" icon={<TrendingUp size={12} />}>
              {t('consent.status.verified')}
            </Badge>
          )}
          {isPending && (
            <Badge variant="warning" icon={<AlertCircle size={12} />}>
              {t('consent.status.pending')}
            </Badge>
          )}
          {isSuspended && (
            <Badge variant="error">
              {t('errors.consent_required')}
            </Badge>
          )}
        </div>
      </div>

      {/* Pending Verification CTA */}
      {isPending && (
        <div
          className="
            mb-6 p-4 rounded-xl
            bg-[var(--warning-bg)] border border-[var(--warning-border)]
          "
          role="alert"
        >
          <p className="text-sm text-[var(--warning-text)]">
            {t('consent.description')}
          </p>
        </div>
      )}

      {/* Overview Stats */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-6">
        {/* Time on Platform */}
        <div
          className="
            p-4 rounded-xl bg-[var(--bg-tertiary)]
            text-center
          "
        >
          <Clock
            size={24}
            className="mx-auto mb-2 text-[var(--brand-gold)]"
            aria-hidden="true"
          />
          <p className="text-2xl font-bold text-[var(--text-primary)]">
            {formatTime(totalTimeOnPlatform)}
          </p>
          <p className="text-xs text-[var(--text-muted)]">
            {t('reports.time_spent')}
          </p>
        </div>

        {/* Average Mastery */}
        <div
          className="
            p-4 rounded-xl bg-[var(--bg-tertiary)]
            text-center
          "
        >
          <TrendingUp
            size={24}
            className="mx-auto mb-2 text-[var(--success)]"
            aria-hidden="true"
          />
          <p className="text-2xl font-bold text-[var(--text-primary)]">
            {Math.round(averageMastery * 100)}%
          </p>
          <p className="text-xs text-[var(--text-muted)]">
            {t('reports.strengths')}
          </p>
        </div>

        {/* Subjects Count */}
        <div
          className="
            p-4 rounded-xl bg-[var(--bg-tertiary)]
            text-center
          "
        >
          <BookOpen
            size={24}
            className="mx-auto mb-2 text-[var(--brand-secondary)]"
            aria-hidden="true"
          />
          <p className="text-2xl font-bold text-[var(--text-primary)]">
            {subjects.length}
          </p>
          <p className="text-xs text-[var(--text-muted)]">
            {t('reports.subjects')}
          </p>
        </div>

        {/* KCs Attempted */}
        <div
          className="
            p-4 rounded-xl bg-[var(--bg-tertiary)]
            text-center
          "
        >
          <div
            className="
              w-6 h-6 mx-auto mb-2
              rounded-lg bg-[var(--math-100)]
              flex items-center justify-center
              text-[var(--math-600)] font-bold text-sm
            "
          >
            ✓
          </div>
          <p className="text-2xl font-bold text-[var(--text-primary)]">
            {subjects.reduce((sum, s) => sum + s.kcsAttempted, 0)}
          </p>
          <p className="text-xs text-[var(--text-muted)]">
            {t('reports.topics_covered')}
          </p>
        </div>
      </div>

      {/* Subject Breakdown */}
      {subjects.length > 0 && (
        <div className="space-y-4">
          <h4 className="text-sm font-semibold text-[var(--text-secondary)] uppercase tracking-wide">
            {t('reports.subjects')}
          </h4>
          {subjects.map((subject) => (
            <div
              key={subject.name}
              className="
                p-4 rounded-xl
                bg-[var(--bg-secondary)]
                border border-[var(--border-light)]
              "
            >
              <div className="flex items-center justify-between mb-2">
                <div className="flex items-center gap-2">
                  <Badge variant={getSubjectVariant(subject.name)} size="sm">
                    {subject.name}
                  </Badge>
                  <span className="text-xs text-[var(--text-muted)]">
                    {subject.kcsAttempted}/{subject.kcsTotal} {t('reports.topics_covered')}
                  </span>
                </div>
                <span className="text-sm font-medium text-[var(--text-primary)]">
                  {Math.round(subject.mastery * 100)}%
                </span>
              </div>
              <ProgressBar
                value={subject.mastery * 100}
                max={100}
                size="sm"
                color={subject.mastery >= 0.9 ? 'success' : subject.mastery >= 0.6 ? 'brand' : 'warning'}
                animated
              />
              <p className="text-xs text-[var(--text-muted)] mt-2">
                {formatTime(subject.timeSpent)} {t('reports.time_spent')}
              </p>
            </div>
          ))}
        </div>
      )}

      {/* Consent Scope (PDPA Compliance) */}
      <div className="mt-6 pt-6 border-t border-[var(--border-light)]">
        <h4 className="text-sm font-semibold text-[var(--text-secondary)] uppercase tracking-wide mb-3">
          {t('consent.title')}
        </h4>
        <div className="flex flex-wrap gap-2">
          {Object.entries(consentScope).map(([key, value]) => (
            <Badge
              key={key}
              variant={value ? 'success' : 'default'}
              size="sm"
            >
              {key}: {value ? '✓' : '✗'}
            </Badge>
          ))}
        </div>
        {verifiedAt && (
          <p className="text-xs text-[var(--text-muted)] mt-3">
            {t('consent.status.verified')}: {new Date(verifiedAt).toLocaleDateString()}
          </p>
        )}
      </div>
    </Card>
  );
}

export default ChildSummary;