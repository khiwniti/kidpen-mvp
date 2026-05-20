/**
 * ================================================================
 * REVOKE CONSENT MODAL — Double-Confirm Dialog
 * ================================================================
 *
 * Double-confirmation modal for consent revocation.
 * Prevents accidental clicks with two-step confirmation.
 *
 * @see apps/web/app/(parent)/page.tsx for usage
 * @see apps/api/routes/parent.py for API endpoint
 */

'use client';

import { useState, useCallback } from 'react';
import { useTranslations } from 'next-intl';
import { Modal } from '@kidpen/ui/components/Modal';
import { Button } from '@kidpen/ui/components/Button';
import { Input } from '@kidpen/ui/components/Input';
import {
  AlertTriangle,
  Trash2,
  Clock,
  Shield,
  CheckCircle2,
  Loader2,
  AlertCircle,
} from 'lucide-react';

export interface RevokeConsentModalProps {
  /** Whether the modal is open */
  isOpen: boolean;
  /** Callback when modal requests to close */
  onClose: () => void;
  /** Child being affected */
  childId: string;
  childName: string;
  /** Callback when revocation is confirmed */
  onRevoke?: (reason: string | null) => Promise<{ success: boolean } | null>;
  /** API endpoint for revocation */
  apiEndpoint?: string;
  className?: string;
}

type ConfirmStep = 1 | 2;

/**
 * Revoke Consent Modal with Double-Confirm Pattern
 *
 * Uses a two-step confirmation to prevent accidental revocations:
 * Step 1: Initial warning with reason input
 * Step 2: Final confirmation with explicit action
 */
export function RevokeConsentModal({
  isOpen,
  onClose,
  childId,
  childName,
  onRevoke,
  apiEndpoint = '/v1/parent/revoke',
  className = '',
}: RevokeConsentModalProps) {
  const t = useTranslations('parent');

  const [step, setStep] = useState<ConfirmStep>(1);
  const [reason, setReason] = useState('');
  const [isRevoking, setIsRevoking] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Reset state when modal opens
  const handleOpenChange = useCallback(
    (open: boolean) => {
      if (!open) {
        setStep(1);
        setReason('');
        setError(null);
      }
      if (!open && onClose) {
        onClose();
      }
    },
    [onClose]
  );

  const handleFirstConfirm = () => {
    setStep(2);
  };

  const handleBackToStep1 = () => {
    setStep(1);
    setError(null);
  };

  const handleRevoke = async () => {
    setIsRevoking(true);
    setError(null);

    try {
      if (onRevoke) {
        const result = await onRevoke(reason || null);
        if (!result?.success) {
          setError(t('errors.revocation_failed'));
          return;
        }
      } else {
        // Default API call
        const response = await fetch(apiEndpoint, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            child_id: childId,
            reason: reason || null,
          }),
        });

        if (!response.ok) {
          const data = await response.json().catch(() => ({}));
          throw new Error(data.message_en || data.message_th || 'Revocation failed');
        }
      }

      // Success - close modal
      handleOpenChange(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : t('errors.revocation_failed'));
    } finally {
      setIsRevoking(false);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={() => handleOpenChange(false)}
      title={
        step === 1
          ? t('revoke.title')
          : t('revoke.final_confirm_title')
      }
      size="md"
      closeOnOverlayClick={!isRevoking}
      closeOnEscape={!isRevoking}
    >
      {step === 1 ? (
        <StepOneContent
          t={t}
          childName={childName}
          reason={reason}
          onReasonChange={setReason}
          onConfirm={handleFirstConfirm}
          onCancel={() => handleOpenChange(false)}
        />
      ) : (
        <StepTwoContent
          t={t}
          childName={childName}
          isRevoking={isRevoking}
          error={error}
          onConfirm={handleRevoke}
          onBack={handleBackToStep1}
        />
      )}
    </Modal>
  );
}

/** Step 1: Initial warning with reason input */
function StepOneContent({
  t,
  childName,
  reason,
  onReasonChange,
  onConfirm,
  onCancel,
}: {
  t: ReturnType<typeof useTranslations>;
  childName: string;
  reason: string;
  onReasonChange: (value: string) => void;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  return (
    <div className="space-y-6">
      {/* Warning Icon */}
      <div
        className="
          w-16 h-16 mx-auto
          rounded-full bg-[var(--warning-bg)]
          flex items-center justify-center
        "
      >
        <AlertTriangle
          size={32}
          className="text-[var(--warning)]"
          aria-hidden="true"
        />
      </div>

      {/* Warning Message */}
      <div className="text-center">
        <p className="text-[var(--text-primary)]">
          {t('revoke.warning_message', { childName })}
        </p>
      </div>

      {/* Warning Details */}
      <div
        className="
          p-4 rounded-xl
          bg-[var(--error-bg)] border border-[var(--error-border)]
        "
        role="alert"
      >
        <div className="flex items-start gap-3">
          <Shield
            size={20}
            className="text-[var(--error)] flex-shrink-0 mt-0.5"
            aria-hidden="true"
          />
          <div className="text-sm space-y-2">
            <p className="font-medium text-[var(--error-text)]">
              {t('revoke.consequences')}
            </p>
            <ul className="text-[var(--error-text)] opacity-80 space-y-1 list-disc list-inside">
              <li>{t('revoke.effect_1')}</li>
              <li>{t('revoke.effect_2')}</li>
              <li>{t('revoke.effect_3')}</li>
            </ul>
          </div>
        </div>
      </div>

      {/* Reason Input */}
      <div>
        <label
          htmlFor="revoke-reason"
          className="block text-sm font-medium text-[var(--text-primary)] mb-2"
        >
          {t('revoke.reason_label')} ({t('common.optional')})
        </label>
        <textarea
          id="revoke-reason"
          value={reason}
          onChange={(e) => onReasonChange(e.target.value)}
          placeholder={t('revoke.reason_placeholder')}
          rows={3}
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

      {/* Actions */}
      <div className="flex gap-3">
        <Button
          type="button"
          variant="outline"
          onClick={onCancel}
          className="flex-1"
        >
          {t('common.cancel')}
        </Button>
        <Button
          type="button"
          variant="primary"
          onClick={onConfirm}
          className="flex-1"
          iconLeft={<Trash2 size={18} />}
        >
          {t('revoke.proceed')}
        </Button>
      </div>
    </div>
  );
}

/** Step 2: Final confirmation */
function StepTwoContent({
  t,
  childName,
  isRevoking,
  error,
  onConfirm,
  onBack,
}: {
  t: ReturnType<typeof useTranslations>;
  childName: string;
  isRevoking: boolean;
  error: string | null;
  onConfirm: () => void;
  onBack: () => void;
}) {
  return (
    <div className="space-y-6">
      {/* Confirmation Icon */}
      <div
        className="
          w-16 h-16 mx-auto
          rounded-full bg-[var(--error-bg)]
          flex items-center justify-center
        "
      >
        <Trash2
          size={32}
          className="text-[var(--error)]"
          aria-hidden="true"
        />
      </div>

      {/* Final Warning */}
      <div className="text-center">
        <p className="text-lg font-medium text-[var(--text-primary)]">
          {t('revoke.final_warning', { childName })}
        </p>
        <p className="text-sm text-[var(--text-secondary)] mt-2">
          {t('revoke.final_warning_description')}
        </p>
      </div>

      {/* Grace Period Notice */}
      <div
        className="
          flex items-start gap-3 p-4 rounded-xl
          bg-[var(--info-bg)] border border-[var(--info-border)]
        "
        role="note"
      >
        <Clock
          size={20}
          className="text-[var(--info)] flex-shrink-0 mt-0.5"
          aria-hidden="true"
        />
        <div className="text-sm">
          <p className="font-medium text-[var(--info-text)]">
            {t('revoke.grace_period')}
          </p>
          <p className="text-[var(--info-text)] opacity-80 mt-1">
            {t('revoke.grace_period_description')}
          </p>
        </div>
      </div>

      {/* Error */}
      {error && (
        <div
          className="p-4 rounded-xl bg-[var(--error-bg)] border border-[var(--error-border)]"
          role="alert"
        >
          <div className="flex items-center gap-3">
            <AlertCircle size={20} className="text-[var(--error)]" aria-hidden="true" />
            <p className="text-sm text-[var(--error-text)]">{error}</p>
          </div>
        </div>
      )}

      {/* Actions */}
      <div className="flex gap-3">
        <Button
          type="button"
          variant="outline"
          onClick={onBack}
          disabled={isRevoking}
          className="flex-1"
        >
          {t('common.back')}
        </Button>
        <Button
          type="button"
          variant="primary"
          onClick={onConfirm}
          loading={isRevoking}
          disabled={isRevoking}
          className="flex-1"
          iconLeft={isRevoking ? <Loader2 size={18} className="animate-spin" /> : <CheckCircle2 size={18} />}
        >
          {isRevoking ? t('revoke.revoking') : t('revoke.confirm')}
        </Button>
      </div>
    </div>
  );
}

export default RevokeConsentModal;