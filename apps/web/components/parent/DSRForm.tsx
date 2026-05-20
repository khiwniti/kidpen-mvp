/**
 * ================================================================
 * DSR FORM COMPONENT — Data Subject Request Form
 * ================================================================
 *
 * Form for parents to submit Data Subject Requests (DSR):
 * - Export: Request data export
 * - Delete: Request data deletion
 * - Correct: Request data correction
 *
 * @see apps/web/app/(parent)/page.tsx for usage
 * @see apps/api/routes/consent.py for API endpoint
 */

'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';
import { Card } from '@kidpen/ui/components/Card';
import { Button } from '@kidpen/ui/components/Button';
import { Input } from '@kidpen/ui/components/Input';
import { Badge } from '@kidpen/ui/components/Badge';
import {
  Download,
  Trash2,
  Edit3,
  FileText,
  Shield,
  CheckCircle2,
  AlertCircle,
  Loader2,
} from 'lucide-react';

export type DSRKind = 'export' | 'delete' | 'correct';

export interface DSRFormProps {
  onSubmit?: (kind: DSRKind, notes: string | null) => Promise<{ requestId: string } | null>;
  className?: string;
}

interface DSRKindOption {
  value: DSRKind;
  labelKey: string;
  descriptionKey: string;
  icon: React.ReactNode;
  variant: 'default' | 'info' | 'warning' | 'error';
}

const DSR_KIND_OPTIONS: DSRKindOption[] = [
  {
    value: 'export',
    labelKey: 'dsr.export',
    descriptionKey: 'dsr.export_description',
    icon: <Download size={24} />,
    variant: 'info',
  },
  {
    value: 'delete',
    labelKey: 'dsr.delete',
    descriptionKey: 'dsr.delete_description',
    icon: <Trash2 size={24} />,
    variant: 'error',
  },
  {
    value: 'correct',
    labelKey: 'dsr.correct',
    descriptionKey: 'dsr.correct_description',
    icon: <Edit3 size={24} />,
    variant: 'warning',
  },
];

/**
 * DSR Form Component
 *
 * Allows parents to submit Data Subject Requests for:
 * - Export: Download all child data
 * - Delete: Request data deletion (with grace period)
 * - Correct: Request data correction
 */
export function DSRForm({ onSubmit, className = '' }: DSRFormProps) {
  const t = useTranslations('parent');

  const [selectedKind, setSelectedKind] = useState<DSRKind | null>(null);
  const [notes, setNotes] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState<{ requestId: string; kind: DSRKind } | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!selectedKind) {
      setError(t('dsr.select_type'));
      return;
    }

    setIsSubmitting(true);
    setError(null);

    try {
      if (onSubmit) {
        const result = await onSubmit(selectedKind, notes || null);
        if (result) {
          setSubmitted({ requestId: result.requestId, kind: selectedKind });
        } else {
          setError(t('errors.dsr_submission_failed'));
        }
      } else {
        // Default API call
        const response = await fetch('/v1/dsr', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            kind: selectedKind,
            notes: notes || null,
          }),
        });

        if (!response.ok) {
          const data = await response.json().catch(() => ({}));
          throw new Error(data.message_en || data.message_th || 'DSR submission failed');
        }

        const data = await response.json();
        setSubmitted({ requestId: data.request_id, kind: selectedKind });
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : t('errors.dsr_submission_failed'));
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleReset = () => {
    setSelectedKind(null);
    setNotes('');
    setSubmitted(null);
    setError(null);
  };

  // Success State
  if (submitted) {
    return (
      <Card variant="elevated" padding="lg" className={className}>
        <div className="text-center py-8">
          <div
            className="
              w-16 h-16 mx-auto mb-4
              rounded-full bg-[var(--success-bg)]
              flex items-center justify-center
            "
          >
            <CheckCircle2
              size={32}
              className="text-[var(--success)]"
              aria-hidden="true"
            />
          </div>
          <h3 className="text-xl font-display font-bold text-[var(--text-primary)] mb-2">
            {t('dsr.submitted')}
          </h3>
          <p className="text-[var(--text-secondary)] mb-4">
            {t('dsr.submitted_description')}
          </p>
          <Badge variant="success" size="lg">
            {t('dsr.request_id')}: {submitted.requestId.slice(0, 8)}...
          </Badge>

          <div className="mt-6 p-4 rounded-xl bg-[var(--bg-tertiary)] text-left">
            <div className="flex items-start gap-3">
              <Shield
                size={20}
                className="text-[var(--info)] flex-shrink-0 mt-0.5"
                aria-hidden="true"
              />
              <div className="text-sm text-[var(--text-secondary)]">
                <p className="font-medium text-[var(--text-primary)] mb-1">
                  {t('dsr.pdpa_notice')}
                </p>
                <p>{t('dsr.pdpa_description')}</p>
              </div>
            </div>
          </div>

          <Button
            variant="outline"
            onClick={handleReset}
            className="mt-6"
          >
            {t('dsr.submit_another')}
          </Button>
        </div>
      </Card>
    );
  }

  return (
    <Card variant="elevated" padding="lg" className={className}>
      <div className="mb-6">
        <h3 className="text-xl font-display font-bold text-[var(--text-primary)]">
          {t('dsr.title')}
        </h3>
        <p className="text-sm text-[var(--text-secondary)] mt-1">
          {t('dsr.description')}
        </p>
      </div>

      {/* PDPA Notice */}
      <div
        className="
          mb-6 p-4 rounded-xl
          bg-[var(--info-bg)] border border-[var(--info-border)]
        "
        role="note"
      >
        <div className="flex items-start gap-3">
          <Shield
            size={20}
            className="text-[var(--info)] flex-shrink-0 mt-0.5"
            aria-hidden="true"
          />
          <div className="text-sm">
            <p className="font-medium text-[var(--info-text)]">
              {t('dsr.pdpa_rights')}
            </p>
            <p className="text-[var(--info-text)] opacity-80 mt-1">
              {t('dsr.pdpa_notice')}
            </p>
          </div>
        </div>
      </div>

      <form onSubmit={handleSubmit}>
        {/* DSR Type Selection */}
        <fieldset className="mb-6">
          <legend className="text-sm font-medium text-[var(--text-primary)] mb-3">
            {t('dsr.select_type')}
          </legend>
          <div className="grid gap-3">
            {DSR_KIND_OPTIONS.map((option) => (
              <label
                key={option.value}
                className={`
                  relative flex items-start gap-4 p-4 rounded-xl
                  border-2 cursor-pointer
                  transition-all
                  ${
                    selectedKind === option.value
                      ? 'border-[var(--brand-gold)] bg-[var(--brand-gold-light)]'
                      : 'border-[var(--border-default)] bg-[var(--bg-card)] hover:border-[var(--brand-gold-light)]'
                  }
                `}
              >
                <input
                  type="radio"
                  name="dsr-kind"
                  value={option.value}
                  checked={selectedKind === option.value}
                  onChange={() => setSelectedKind(option.value)}
                  className="sr-only"
                />
                <div
                  className={`
                    w-12 h-12 rounded-xl
                    flex items-center justify-center
                    flex-shrink-0
                    ${
                      option.variant === 'info'
                        ? 'bg-[var(--info-bg)] text-[var(--info)]'
                        : option.variant === 'error'
                        ? 'bg-[var(--error-bg)] text-[var(--error)]'
                        : option.variant === 'warning'
                        ? 'bg-[var(--warning-bg)] text-[var(--warning)]'
                        : 'bg-[var(--bg-tertiary)] text-[var(--text-secondary)]'
                    }
                  `}
                >
                  {option.icon}
                </div>
                <div className="flex-1">
                  <p className="font-medium text-[var(--text-primary)]">
                    {t(option.labelKey)}
                  </p>
                  <p className="text-sm text-[var(--text-muted)] mt-1">
                    {t(option.descriptionKey)}
                  </p>
                </div>
                <div
                  className={`
                    w-6 h-6 rounded-full border-2
                    flex items-center justify-center
                    flex-shrink-0
                    ${
                      selectedKind === option.value
                        ? 'border-[var(--brand-gold)] bg-[var(--brand-gold)]'
                        : 'border-[var(--border-default)]'
                    }
                  `}
                >
                  {selectedKind === option.value && (
                    <CheckCircle2
                      size={16}
                      className="text-white"
                      aria-hidden="true"
                    />
                  )}
                </div>
              </label>
            ))}
          </div>
        </fieldset>

        {/* Notes */}
        <div className="mb-6">
          <label
            htmlFor="dsr-notes"
            className="block text-sm font-medium text-[var(--text-primary)] mb-2"
          >
            {t('dsr.notes')} ({t('common.optional')})
          </label>
          <textarea
            id="dsr-notes"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder={t('dsr.notes_placeholder')}
            rows={4}
            className="
              w-full px-4 py-3
              bg-[var(--bg-input)]
              border-2 border-[var(--border-default)]
              rounded-xl
              text-[var(--text-primary)]
              font-body
              placeholder:text-[var(--text-hint)]
              focus:outline-none focus:ring-2 focus:ring-[var(--brand-gold-light)] focus:border-[var(--brand-gold)]
              transition-all
              resize-none
            "
          />
        </div>

        {/* Error */}
        {error && (
          <div
            className="mb-6 p-4 rounded-xl bg-[var(--error-bg)] border border-[var(--error-border)]"
            role="alert"
          >
            <div className="flex items-center gap-3">
              <AlertCircle size={20} className="text-[var(--error)]" aria-hidden="true" />
              <p className="text-sm text-[var(--error-text)]">{error}</p>
            </div>
          </div>
        )}

        {/* Submit */}
        <Button
          type="submit"
          variant="primary"
          size="lg"
          fullWidth
          loading={isSubmitting}
          disabled={!selectedKind || isSubmitting}
          iconLeft={<FileText size={20} />}
        >
          {isSubmitting ? t('dsr.submitting') : t('dsr.submit')}
        </Button>
      </form>
    </Card>
  );
}

export default DSRForm;