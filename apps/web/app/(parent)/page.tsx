/**
 * ================================================================
 * PARENT PORTAL PAGE — T099
 * ================================================================
 *
 * Parent portal dashboard showing:
 * - Pending verification CTA (if child awaiting consent)
 * - Child summary (subjects, time-on-platform, mastery progress)
 * - DSR request form (export/delete/correct)
 * - Revoke consent button (with double-confirm modal)
 *
 * Routes:
 * - /parent - This page
 *
 * @see apps/web/components/parent/ for component definitions
 * @see apps/api/routes/parent.py for API endpoints
 */

'use client';

import { useEffect, useState, useCallback } from 'react';
import { useTranslations } from 'next-intl';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { motion } from 'framer-motion';
import { Card } from '@kidpen/ui/components/Card';
import { Button } from '@kidpen/ui/components/Button';
import { Badge } from '@kidpen/ui/components/Badge';
import { ChildSummary } from '@/components/parent/ChildSummary';
import { DSRForm } from '@/components/parent/DSRForm';
import { RevokeConsentModal } from '@/components/parent/RevokeConsentModal';
import {
  User,
  Users,
  Settings,
  FileText,
  Shield,
  LogOut,
  ChevronRight,
  Bell,
  Mail,
  Loader2,
  AlertCircle,
} from 'lucide-react';

interface Child {
  child_id: string;
  display_name: string | null;
  grade_level: number | null;
  account_status: string;
  consent_scope: Record<string, boolean>;
  verified_at: string | null;
}

interface ChildWithStats extends Child {
  subjects: {
    name: string;
    mastery: number;
    timeSpent: number;
    kcsAttempted: number;
    kcsTotal: number;
  }[];
  totalTimeOnPlatform: number;
  averageMastery: number;
}

interface ParentUser {
  display_name?: string;
  email?: string;
}

/**
 * Parent Portal Page
 */
export default function ParentPortalPage() {
  const t = useTranslations('parent');
  const router = useRouter();

  const [user, setUser] = useState<ParentUser | null>(null);
  const [children, setChildren] = useState<ChildWithStats[]>([]);
  const [selectedChild, setSelectedChild] = useState<ChildWithStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Modal state for revoke
  const [showRevokeModal, setShowRevokeModal] = useState(false);
  const [revokeChildId, setRevokeChildId] = useState<string | null>(null);

  // Fetch user and children data
  useEffect(() => {
    const loadData = async () => {
      try {
        const { supabase } = await import('@/lib/supabase');

        // Get current user
        const { data: { user: authUser } } = await supabase.auth.getUser();
        if (!authUser) {
          router.push('/(auth)/sign-in');
          return;
        }

        setUser({
          display_name: authUser.user_metadata?.display_name,
          email: authUser.email,
        });

        // Fetch children from API
        const response = await fetch('/v1/parent/children', {
          headers: {
            'Authorization': `Bearer ${authUser.session?.access_token}`,
          },
        });

        if (!response.ok) {
          throw new Error('Failed to fetch children');
        }

        const data = await response.json();

        // Enrich children with mock stats (in production, these would come from the API)
        const enrichedChildren: ChildWithStats[] = data.children.map((child: Child) => ({
          ...child,
          subjects: [
            { name: 'คณิตศาสตร์', mastery: 0.75, timeSpent: 320, kcsAttempted: 12, kcsTotal: 18 },
            { name: 'วิทยาศาสตร์', mastery: 0.62, timeSpent: 240, kcsAttempted: 8, kcsTotal: 15 },
            { name: 'การเขียนโปรแกรม', mastery: 0.88, timeSpent: 180, kcsAttempted: 6, kcsTotal: 8 },
          ],
          totalTimeOnPlatform: 740,
          averageMastery: 0.75,
        }));

        setChildren(enrichedChildren);
        if (enrichedChildren.length > 0) {
          setSelectedChild(enrichedChildren[0]);
        }
      } catch (err) {
        console.error('Failed to load parent data:', err);
        setError(t('errors.load_failed'));
      } finally {
        setLoading(false);
      }
    };

    loadData();
  }, [router, t]);

  // Handle sign out
  const handleSignOut = useCallback(async () => {
    const { supabase } = await import('@/lib/supabase');
    await supabase.auth.signOut();
    router.push('/');
  }, [router]);

  // Handle DSR submission
  const handleDSRSubmit = useCallback(async (kind: string, notes: string | null) => {
    const { supabase } = await import('@/lib/supabase');
    const { data: { user: authUser } } = await supabase.auth.getUser();

    if (!authUser) {
      throw new Error('Not authenticated');
    }

    const response = await fetch('/v1/dsr', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${authUser.session?.access_token}`,
      },
      body: JSON.stringify({ kind, notes }),
    });

    if (!response.ok) {
      const data = await response.json().catch(() => ({}));
      throw new Error(data.message_en || data.message_th || 'DSR submission failed');
    }

    const data = await response.json();
    return { requestId: data.request_id };
  }, []);

  // Handle revoke
  const handleRevoke = useCallback(async (reason: string | null) => {
    if (!revokeChildId) return null;

    const { supabase } = await import('@/lib/supabase');
    const { data: { user: authUser } } = await supabase.auth.getUser();

    if (!authUser) {
      throw new Error('Not authenticated');
    }

    const response = await fetch('/v1/parent/revoke', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${authUser.session?.access_token}`,
      },
      body: JSON.stringify({ child_id: revokeChildId, reason }),
    });

    if (!response.ok) {
      const data = await response.json().catch(() => ({}));
      throw new Error(data.message_en || data.message_th || 'Revocation failed');
    }

    // Refresh children list
    const childrenResponse = await fetch('/v1/parent/children', {
      headers: {
        'Authorization': `Bearer ${authUser.session?.access_token}`,
      },
    });

    if (childrenResponse.ok) {
      const data = await childrenResponse.json();
      setChildren(data.children);
      setSelectedChild(null);
    }

    return { success: true };
  }, [revokeChildId]);

  // Open revoke modal
  const handleOpenRevokeModal = useCallback((childId: string) => {
    setRevokeChildId(childId);
    setShowRevokeModal(true);
  }, []);

  if (loading) {
    return (
      <div className="min-h-screen bg-[var(--bg-primary)] flex items-center justify-center">
        <div className="flex flex-col items-center gap-4">
          <Loader2 size={32} className="animate-spin text-[var(--brand-gold)]" />
          <p className="text-[var(--text-muted)]">{t('common.loading')}</p>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="min-h-screen bg-[var(--bg-primary)] flex items-center justify-center">
        <Card variant="outlined" padding="lg" className="max-w-md text-center">
          <AlertCircle size={48} className="mx-auto mb-4 text-[var(--error)]" />
          <p className="text-[var(--text-primary)]">{error}</p>
          <Button variant="primary" onClick={() => router.refresh()} className="mt-4">
            {t('common.retry')}
          </Button>
        </Card>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[var(--bg-primary)]">
      {/* Top Header */}
      <header
        className="
          sticky top-0 z-10
          bg-[var(--bg-card)]/80 backdrop-blur-md
          border-b border-[var(--border-light)]
        "
      >
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="h-16 flex items-center justify-between">
            {/* Logo */}
            <Link href="/parent" className="flex items-center gap-2">
              <div
                className="
                  w-10 h-10 rounded-xl
                  bg-[var(--brand-gold)]
                  flex items-center justify-center
                  text-white font-display font-bold text-xl
                "
              >
                k
              </div>
              <span className="font-display font-bold text-xl tracking-tight text-[var(--text-primary)]">
                kidpen<span className="text-[var(--brand-gold)]">.space</span>
              </span>
            </Link>

            {/* User Menu */}
            <div className="flex items-center gap-4">
              <button
                className="
                  w-10 h-10 rounded-full
                  flex items-center justify-center
                  text-[var(--text-muted)] hover:text-[var(--text-primary)]
                  hover:bg-[var(--bg-tertiary)]
                  transition-colors
                "
                aria-label={t('dashboard.notifications')}
              >
                <Bell size={20} />
              </button>
              <div className="h-8 w-px bg-[var(--border-default)]" />
              <div className="flex items-center gap-3">
                <div className="hidden md:block text-right">
                  <div className="text-sm font-semibold text-[var(--text-primary)]">
                    {user?.display_name || t('dashboard.title')}
                  </div>
                  <div className="text-xs text-[var(--text-muted)]">
                    {user?.email}
                  </div>
                </div>
                <button
                  onClick={handleSignOut}
                  className="
                    w-10 h-10 rounded-full
                    bg-[var(--bg-tertiary)]
                    flex items-center justify-center
                    text-[var(--text-secondary)]
                    hover:bg-[var(--error-bg)] hover:text-[var(--error)]
                    transition-colors
                  "
                  aria-label={t('common.sign_out')}
                >
                  <LogOut size={18} />
                </button>
              </div>
            </div>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {/* Page Header */}
        <div className="mb-8">
          <h1 className="text-3xl font-display font-bold text-[var(--text-primary)]">
            {t('dashboard.title')}
          </h1>
          <p className="text-[var(--text-secondary)] mt-2">
            {t('dashboard.welcome', { name: user?.display_name || '' })}
          </p>
        </div>

        {/* Pending Verification CTA */}
        {selectedChild?.account_status === 'pending_parental_consent' && (
          <motion.div
            initial={{ opacity: 0, y: -10 }}
            animate={{ opacity: 1, y: 0 }}
            className="mb-8"
          >
            <Card
              variant="elevated"
              padding="lg"
              className="
                bg-[var(--warning-bg)] border-2 border-[var(--warning-border)]
              "
            >
              <div className="flex items-center gap-4">
                <div
                  className="
                    w-12 h-12 rounded-xl
                    bg-[var(--warning)]/20
                    flex items-center justify-center
                    flex-shrink-0
                  "
                >
                  <Mail size={24} className="text-[var(--warning)]" />
                </div>
                <div className="flex-1">
                  <h3 className="font-semibold text-[var(--text-primary)]">
                    {t('consent.reminder')}
                  </h3>
                  <p className="text-sm text-[var(--warning-text)] mt-1">
                    {t('consent.description')}
                  </p>
                </div>
                <Button variant="secondary" size="sm">
                  {t('consent.form.submit')}
                </Button>
              </div>
            </Card>
          </motion.div>
        )}

        <div className="grid lg:grid-cols-3 gap-8">
          {/* Left Column: Children List + Summary */}
          <div className="lg:col-span-2 space-y-6">
            {/* Children Selector */}
            {children.length > 1 && (
              <Card variant="flat" padding="md">
                <div className="flex items-center gap-2 overflow-x-auto pb-2">
                  {children.map((child) => (
                    <button
                      key={child.child_id}
                      onClick={() => setSelectedChild(child)}
                      className={`
                        flex items-center gap-2 px-4 py-2 rounded-xl
                        whitespace-nowrap transition-all
                        ${
                          selectedChild?.child_id === child.child_id
                            ? 'bg-[var(--brand-gold-light)] text-[var(--brand-gold-dark)]'
                            : 'bg-[var(--bg-tertiary)] text-[var(--text-secondary)] hover:bg-[var(--bg-secondary)]'
                        }
                      `}
                    >
                      <Users size={16} />
                      <span className="font-medium">
                        {child.display_name || t('child.name_placeholder')}
                      </span>
                    </button>
                  ))}
                </div>
              </Card>
            )}

            {/* Child Summary */}
            {selectedChild ? (
              <motion.div
                key={selectedChild.child_id}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
              >
                <ChildSummary
                  childId={selectedChild.child_id}
                  displayName={selectedChild.display_name}
                  gradeLevel={selectedChild.grade_level}
                  accountStatus={selectedChild.account_status}
                  consentScope={selectedChild.consent_scope}
                  verifiedAt={selectedChild.verified_at}
                  subjects={selectedChild.subjects}
                  totalTimeOnPlatform={selectedChild.totalTimeOnPlatform}
                  averageMastery={selectedChild.averageMastery}
                />

                {/* Actions for this child */}
                <div className="mt-4 flex gap-3">
                  <Button
                    variant="outline"
                    size="sm"
                    iconLeft={<FileText size={16} />}
                    className="flex-1"
                    onClick={() => router.push(`/parent/reports/${selectedChild.child_id}`)}
                  >
                    {t('dashboard.view_reports')}
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    iconLeft={<Settings size={16} />}
                    onClick={() => router.push(`/parent/settings/${selectedChild.child_id}`)}
                  >
                    {t('dashboard.settings')}
                  </Button>
                </div>
              </motion.div>
            ) : (
              <Card variant="outlined" padding="lg" className="text-center py-12">
                <Users size={48} className="mx-auto mb-4 text-[var(--text-hint)]" />
                <p className="text-[var(--text-secondary)]">
                  {t('dashboard.no_children')}
                </p>
                <Button variant="primary" className="mt-4">
                  {t('dashboard.add_child')}
                </Button>
              </Card>
            )}
          </div>

          {/* Right Column: DSR + Revoke */}
          <div className="space-y-6">
            {/* DSR Form */}
            <DSRForm onSubmit={handleDSRSubmit} />

            {/* Revoke Consent */}
            {selectedChild && selectedChild.account_status === 'active' && (
              <Card variant="outlined" padding="lg">
                <div className="flex items-start gap-3 mb-4">
                  <div
                    className="
                      w-10 h-10 rounded-xl
                      bg-[var(--error-bg)]
                      flex items-center justify-center
                      flex-shrink-0
                    "
                  >
                    <Shield size={20} className="text-[var(--error)]" />
                  </div>
                  <div>
                    <h3 className="font-semibold text-[var(--text-primary)]">
                      {t('revoke.title')}
                    </h3>
                    <p className="text-sm text-[var(--text-muted)] mt-1">
                      {t('revoke.description')}
                    </p>
                  </div>
                </div>
                <Button
                  variant="outline"
                  fullWidth
                  onClick={() => handleOpenRevokeModal(selectedChild.child_id)}
                  className="text-[var(--error)] border-[var(--error)] hover:bg-[var(--error-bg)]"
                >
                  {t('revoke.button')}
                </Button>
              </Card>
            )}

            {/* PDPA Information */}
            <Card variant="flat" padding="md" className="bg-[var(--info-bg)]">
              <div className="flex items-start gap-3">
                <Shield size={20} className="text-[var(--info)] flex-shrink-0 mt-0.5" />
                <div className="text-sm">
                  <p className="font-medium text-[var(--info-text)]">
                    {t('pdpa.title')}
                  </p>
                  <p className="text-[var(--info-text)] opacity-80 mt-1">
                    {t('pdpa.description')}
                  </p>
                  <Link
                    href="/privacy"
                    className="inline-flex items-center gap-1 mt-2 text-[var(--info)] hover:underline"
                  >
                    {t('pdpa.learn_more')}
                    <ChevronRight size={14} />
                  </Link>
                </div>
              </div>
            </Card>
          </div>
        </div>
      </main>

      {/* Revoke Consent Modal */}
      <RevokeConsentModal
        isOpen={showRevokeModal}
        onClose={() => setShowRevokeModal(false)}
        childId={revokeChildId || ''}
        childName={selectedChild?.display_name || ''}
        onRevoke={handleRevoke}
      />
    </div>
  );
}