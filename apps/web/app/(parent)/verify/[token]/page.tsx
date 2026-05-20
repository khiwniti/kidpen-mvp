/**
 * ================================================================
 * PARENT VERIFICATION LANDING — T100
 * ================================================================
 *
 * Handles verification of parental consent via signed token from email.
 * Displays verification status (success/failure) and shows child info.
 *
 * Route: /parent/verify/[token]
 *
 * @see apps/api/routes/consent.py for token validation endpoint
 */

'use client';

import { useEffect, useState } from 'react';
import { useParams, useRouter, useSearchParams } from 'next/navigation';
import { useTranslations } from 'next-intl';
import Link from 'next/link';
import { Card } from '@kidpen/ui/components/Card';
import { Button } from '@kidpen/ui/components/Button';
import { Badge } from '@kidpen/ui/components/Badge';
import {
  CheckCircle2,
  XCircle,
  Loader2,
  User,
  Mail,
  Shield,
  AlertTriangle,
  Clock,
  Home,
  ArrowRight,
} from 'lucide-react';

type VerificationStatus = 'loading' | 'success' | 'invalid' | 'expired' | 'error';

interface VerificationResult {
  verified: boolean;
  childId?: string;
  accountStatus?: string;
  childDisplayName?: string;
}

/**
 * Parent Verification Landing Page
 */
export default function ParentVerificationPage() {
  const t = useTranslations('parent');
  const router = useRouter();
  const params = useParams();
  const searchParams = useSearchParams();

  const [status, setStatus] = useState<VerificationStatus>('loading');
  const [result, setResult] = useState<VerificationResult | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Get token from URL
  const token = searchParams.get('token');

  useEffect(() => {
    const verifyToken = async () => {
      if (!token) {
        setStatus('invalid');
        setErrorMessage(t('verify.no_token'));
        return;
      }

      try {
        // Call the verification API
        const response = await fetch('/v1/parent/verify', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({ token }),
        });

        if (!response.ok) {
          const data = await response.json().catch(() => ({}));

          if (response.status === 401) {
            // Check if expired or invalid
            if (data.code === 'invalid_or_expired_token') {
              setStatus('expired');
            } else {
              setStatus('invalid');
            }
            setErrorMessage(data.message_en || data.message_th || t('verify.failed'));
          } else {
            setStatus('error');
            setErrorMessage(data.message_en || data.message_th || t('errors.verification_failed'));
          }
          return;
        }

        const data = await response.json();

        setResult({
          verified: data.verified,
          childId: data.child_id,
          accountStatus: data.account_status,
          childDisplayName: data.child_display_name,
        });
        setStatus('success');

        // Redirect to parent portal after a delay
        setTimeout(() => {
          router.push('/parent');
        }, 5000);
      } catch (err) {
        console.error('Verification error:', err);
        setStatus('error');
        setErrorMessage(t('errors.verification_failed'));
      }
    };

    verifyToken();
  }, [token, router, t]);

  return (
    <div className="min-h-screen bg-[var(--bg-primary)] flex flex-col">
      {/* Header */}
      <header className="p-4">
        <Link
          href="/"
          className="inline-flex items-center gap-2 text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors"
        >
          <Home size={18} />
          <span className="text-sm font-medium">{t('verify.back_to_home')}</span>
        </Link>
      </header>

      {/* Main Content */}
      <main className="flex-1 flex items-center justify-center p-4">
        <div className="w-full max-w-md">
          {/* Loading State */}
          {status === 'loading' && (
            <LoadingContent t={t} />
          )}

          {/* Success State */}
          {status === 'success' && (
            <SuccessContent t={t} result={result} />
          )}

          {/* Invalid Token State */}
          {status === 'invalid' && (
            <ErrorContent
              t={t}
              title={t('verify.invalid.title')}
              message={errorMessage || t('verify.invalid.description')}
              showRetry={true}
            />
          )}

          {/* Expired Token State */}
          {status === 'expired' && (
            <ErrorContent
              t={t}
              title={t('verify.expired.title')}
              message={errorMessage || t('verify.expired.description')}
              showRetry={true}
            />
          )}

          {/* Error State */}
          {status === 'error' && (
            <ErrorContent
              t={t}
              title={t('errors.verification_failed')}
              message={errorMessage || t('verify.error_description')}
              showRetry={false}
            />
          )}
        </div>
      </main>

      {/* Footer */}
      <footer className="p-4 text-center">
        <p className="text-xs text-[var(--text-muted)]">
          {t('verify.footer')}
        </p>
      </footer>
    </div>
  );
}

/** Loading State */
function LoadingContent({ t }: { t: ReturnType<typeof useTranslations> }) {
  return (
    <Card variant="elevated" padding="xl" className="text-center">
      <div
        className="
          w-20 h-20 mx-auto mb-6
          rounded-full bg-[var(--brand-gold-light)]
          flex items-center justify-center
        "
      >
        <Loader2
          size={40}
          className="animate-spin text-[var(--brand-gold)]"
        />
      </div>
      <h1 className="text-2xl font-display font-bold text-[var(--text-primary)] mb-2">
        {t('verify.verifying')}
      </h1>
      <p className="text-[var(--text-secondary)]">
        {t('verify.verifying_description')}
      </p>
    </Card>
  );
}

/** Success State */
function SuccessContent({
  t,
  result,
}: {
  t: ReturnType<typeof useTranslations>;
  result: VerificationResult | null;
}) {
  return (
    <Card variant="elevated" padding="xl" className="text-center">
      {/* Success Icon */}
      <div
        className="
          w-20 h-20 mx-auto mb-6
          rounded-full bg-[var(--success-bg)]
          flex items-center justify-center
        "
      >
        <CheckCircle2
          size={48}
          className="text-[var(--success)]"
        />
      </div>

      {/* Success Message */}
      <Badge variant="success" size="lg" className="mb-4">
        {t('verify.verified')}
      </Badge>

      <h1 className="text-2xl font-display font-bold text-[var(--text-primary)] mb-2">
        {t('verify.success.title')}
      </h1>
      <p className="text-[var(--text-secondary)] mb-6">
        {t('verify.success.description')}
      </p>

      {/* Child Info */}
      {result?.childDisplayName && (
        <div
          className="
            p-4 rounded-xl mb-6
            bg-[var(--bg-tertiary)]
            text-left
          "
        >
          <div className="flex items-center gap-3">
            <div
              className="
                w-12 h-12 rounded-full
                bg-[var(--brand-secondary-light)]
                flex items-center justify-center
              "
            >
              <User size={24} className="text-[var(--brand-secondary)]" />
            </div>
            <div>
              <p className="text-sm text-[var(--text-muted)]">
                {t('verify.child_linked')}
              </p>
              <p className="font-semibold text-[var(--text-primary)]">
                {result.childDisplayName}
              </p>
            </div>
          </div>
        </div>
      )}

      {/* PDPA Notice */}
      <div
        className="
          flex items-start gap-3 p-4 rounded-xl mb-6
          bg-[var(--info-bg)] border border-[var(--info-border)]
          text-left
        "
        role="note"
      >
        <Shield
          size={20}
          className="text-[var(--info)] flex-shrink-0 mt-0.5"
          aria-hidden="true"
        />
        <div className="text-sm">
          <p className="font-medium text-[var(--info-text)]">
            {t('pdpa.title')}
          </p>
          <p className="text-[var(--info-text)] opacity-80 mt-1">
            {t('pdpa.verification_notice')}
          </p>
        </div>
      </div>

      {/* Redirect Notice */}
      <div
        className="
          flex items-center justify-center gap-2
          text-sm text-[var(--text-muted)]
        "
      >
        <Clock size={14} />
        <span>{t('verify.redirecting', { seconds: 5 })}</span>
      </div>

      {/* Go to Portal Button */}
      <Link href="/parent" className="block mt-4">
        <Button
          variant="primary"
          size="lg"
          fullWidth
          iconRight={<ArrowRight size={18} />}
        >
          {t('verify.go_to_portal')}
        </Button>
      </Link>
    </Card>
  );
}

/** Error State */
function ErrorContent({
  t,
  title,
  message,
  showRetry,
}: {
  t: ReturnType<typeof useTranslations>;
  title: string;
  message: string;
  showRetry: boolean;
}) {
  return (
    <Card variant="elevated" padding="xl" className="text-center">
      {/* Error Icon */}
      <div
        className="
          w-20 h-20 mx-auto mb-6
          rounded-full bg-[var(--error-bg)]
          flex items-center justify-center
        "
      >
        {showRetry ? (
          <AlertTriangle size={40} className="text-[var(--warning)]" />
        ) : (
          <XCircle size={40} className="text-[var(--error)]" />
        )}
      </div>

      {/* Error Title */}
      <h1 className="text-2xl font-display font-bold text-[var(--text-primary)] mb-2">
        {title}
      </h1>

      {/* Error Message */}
      <p className="text-[var(--text-secondary)] mb-6">
        {message}
      </p>

      {/* What to do next */}
      <div
        className="
          p-4 rounded-xl mb-6
          bg-[var(--bg-tertiary)]
          text-left
        "
      >
        <h3 className="font-medium text-[var(--text-primary)] mb-2">
          {t('verify.what_to_do')}
        </h3>
        <ul className="text-sm text-[var(--text-secondary)] space-y-2">
          <li className="flex items-start gap-2">
            <Mail size={16} className="mt-0.5 text-[var(--text-muted)]" />
            <span>{t('verify.solution_1')}</span>
          </li>
          <li className="flex items-start gap-2">
            <AlertTriangle size={16} className="mt-0.5 text-[var(--text-muted)]" />
            <span>{t('verify.solution_2')}</span>
          </li>
        </ul>
      </div>

      {/* Actions */}
      <div className="flex gap-3">
        <Link href="/" className="flex-1">
          <Button variant="outline" fullWidth>
            {t('verify.back_to_home')}
          </Button>
        </Link>
        <Link href="/parent" className="flex-1">
          <Button variant="primary" fullWidth>
            {t('verify.go_to_portal')}
          </Button>
        </Link>
      </div>
    </Card>
  );
}