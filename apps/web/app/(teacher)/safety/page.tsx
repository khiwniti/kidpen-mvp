/**
 * ================================================================
 * TEACHER SAFETY QUEUE PAGE — T110
 * ================================================================
 *
 * Displays escalated safety events for teacher review.
 * Features:
 * - List escalated safety events only (severity >= 3)
 * - Student name (anonymized if not escalated)
 * - Event type, severity, timestamp
 * - Actions: Mark Reviewed, Escalate to Admin
 * - Add review notes
 * - Filter by severity, event type
 * - Audit-log reviewer actions
 *
 * Routes:
 * - /safety - This page
 *
 * @see apps/web/components/teacher/SafetyQueue.tsx for component
 * @see apps/api/routes/teacher.py for API endpoints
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
import { SafetyQueue, type SafetyEvent } from '@/components/teacher/SafetyQueue';
import {
  ArrowLeft,
  Shield,
  AlertTriangle,
  Settings,
  Loader2,
  CheckCircle,
} from 'lucide-react';

/**
 * Teacher Safety Queue Page
 */
export default function TeacherSafetyPage() {
  const t = useTranslations('teacher');
  const router = useRouter();

  // State
  const [events, setEvents] = useState<SafetyEvent[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<{
    severity?: number;
    category?: string;
    status?: string;
  }>({});

  // Fetch safety events on mount
  useEffect(() => {
    const loadEvents = async () => {
      try {
        const { supabase } = await import('@/lib/supabase');
        const { data: { user } } = await supabase.auth.getUser();

        if (!user) {
          router.push('/(auth)/sign-in');
          return;
        }

        // Build query params
        const params = new URLSearchParams();
        if (filter.severity) params.set('severity_filter', filter.severity.toString());
        if (filter.category) params.set('category_filter', filter.category);
        if (filter.status) params.set('status_filter', filter.status);

        const response = await fetch(`/v1/teacher/safety?${params.toString()}`, {
          headers: {
            'Authorization': `Bearer ${user.session?.access_token}`,
          },
        });

        if (!response.ok) {
          throw new Error('Failed to fetch safety events');
        }

        const data = await response.json();
        setEvents(data);
      } catch (err) {
        console.error('Failed to load safety events:', err);
        setError(t('errors.load_failed'));
      } finally {
        setLoading(false);
      }
    };

    loadEvents();
  }, [router, t, filter]);

  // Handle mark as reviewed
  const handleMarkReviewed = useCallback(async (eventId: string, notes: string) => {
    const { supabase } = await import('@/lib/supabase');
    const { data: { user } } = await supabase.auth.getUser();

    if (!user) {
      throw new Error('Not authenticated');
    }

    const response = await fetch(`/v1/teacher/safety/${eventId}`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${user.session?.access_token}`,
      },
      body: JSON.stringify({
        event_id: eventId,
        status: 'reviewed',
        notes,
      }),
    });

    if (!response.ok) {
      const data = await response.json().catch(() => ({}));
      throw new Error(data.message_en || data.message_th || 'Failed to update event');
    }

    // Refresh events list
    setEvents((prev) =>
      prev.map((e) =>
        e.id === eventId
          ? { ...e, status: 'reviewed' as const, review_notes: notes }
          : e
      )
    );
  }, []);

  // Handle escalate to admin
  const handleEscalate = useCallback(async (eventId: string, notes: string) => {
    const { supabase } = await import('@/lib/supabase');
    const { data: { user } } = await supabase.auth.getUser();

    if (!user) {
      throw new Error('Not authenticated');
    }

    const response = await fetch(`/v1/teacher/safety/${eventId}`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${user.session?.access_token}`,
      },
      body: JSON.stringify({
        event_id: eventId,
        status: 'escalated',
        notes,
      }),
    });

    if (!response.ok) {
      const data = await response.json().catch(() => ({}));
      throw new Error(data.message_en || data.message_th || 'Failed to update event');
    }

    // Refresh events list
    setEvents((prev) =>
      prev.map((e) =>
        e.id === eventId
          ? { ...e, status: 'escalated' as const, review_notes: notes }
          : e
      )
    );
  }, []);

  // Count events by status
  const openCount = events.filter((e) => e.status === 'open').length;
  const reviewedCount = events.filter((e) => e.status === 'reviewed').length;
  const escalatedCount = events.filter((e) => e.status === 'escalated').length;

  if (loading) {
    return (
      <div className="min-h-screen bg-[var(--bg-primary)] flex items-center justify-center">
        <div className="flex flex-col items-center gap-4">
          <Loader2 size={32} className="animate-spin text-[var(--brand-gold)]" />
          <p className="text-[var(--text-muted)]">กำลังโหลดเหตุการณ์ความปลอดภัย...</p>
        </div>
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
            {/* Logo + Back */}
            <div className="flex items-center gap-4">
              <Link
                href="/dashboard"
                className="flex items-center gap-2 text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              >
                <ArrowLeft size={20} />
              </Link>
              <div className="flex items-center gap-2">
                <div
                  className="
                    w-10 h-10 rounded-xl
                    bg-[var(--warning)]
                    flex items-center justify-center
                    text-white
                  "
                >
                  <Shield size={20} />
                </div>
                <span className="font-display font-bold text-xl tracking-tight text-[var(--text-primary)]">
                  kidpen<span className="text-[var(--brand-gold)]">.space</span>
                </span>
              </div>
            </div>

            {/* Nav Links */}
            <nav className="hidden md:flex items-center gap-6">
              <Link
                href="/dashboard"
                className="text-sm font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] pb-1"
              >
                {t('nav.dashboard', 'แดชบอร์ด')}
              </Link>
              <Link
                href="/classes"
                className="text-sm font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] pb-1"
              >
                {t('nav.classes', 'ชั้นเรียน')}
              </Link>
              <Link
                href="/safety"
                className="text-sm font-medium text-[var(--warning)] border-b-2 border-[var(--warning)] pb-1 flex items-center gap-1"
              >
                <Shield size={14} />
                {t('nav.safety', 'ความปลอดภัย')}
                {openCount > 0 && (
                  <Badge variant="error" size="sm" className="ml-1">
                    {openCount}
                  </Badge>
                )}
              </Link>
            </nav>

            {/* Settings */}
            <Button variant="ghost" size="sm" iconLeft={<Settings size={18} />}>
              <span className="hidden sm:inline">{t('nav.settings', 'ตั้งค่า')}</span>
            </Button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {/* Page Header */}
        <div className="mb-8">
          <div className="flex items-center gap-3 mb-2">
            <div className="w-10 h-10 rounded-xl bg-[var(--warning-bg)] flex items-center justify-center">
              <Shield size={24} className="text-[var(--warning)]" />
            </div>
            <h1 className="text-3xl font-display font-bold text-[var(--text-primary)]">
              {t('safety.title', 'คิวความปลอดภัย')}
            </h1>
          </div>
          <p className="text-[var(--text-secondary)]">
            {t('safety.subtitle', 'ตรวจสอบเหตุการณ์ที่ได้รับการรายงานจากนักเรียนในชั้นเรียนของคุณ')}
          </p>
        </div>

        {/* Error State */}
        {error && (
          <Card variant="outlined" padding="lg" className="mb-6 text-center border-[var(--error)]">
            <AlertTriangle size={48} className="mx-auto mb-4 text-[var(--error)]" />
            <p className="text-[var(--error)]">{error}</p>
            <Button variant="primary" onClick={() => router.refresh()} className="mt-4">
              {t('common.retry', 'ลองใหม่')}
            </Button>
          </Card>
        )}

        {/* Status Summary */}
        {events.length > 0 && (
          <div className="grid grid-cols-3 gap-4 mb-6">
            <Card
              variant="flat"
              padding="md"
              className={`
                text-center cursor-pointer transition-all
                ${!filter.status ? 'ring-2 ring-[var(--brand-gold)]' : ''}
                ${filter.status === 'open' ? 'ring-2 ring-[var(--warning)]' : ''}
              `}
              onClick={() => setFilter((f) => ({ ...f, status: f.status === 'open' ? undefined : 'open' }))}
            >
              <div className="flex items-center justify-center gap-2 mb-1">
                <AlertTriangle size={18} className="text-[var(--warning)]" />
                <span className="text-2xl font-bold text-[var(--text-primary)]">{openCount}</span>
              </div>
              <p className="text-xs text-[var(--text-muted)]">
                {t('safety.status_open', 'รอดำเนินการ')}
              </p>
            </Card>

            <Card
              variant="flat"
              padding="md"
              className={`
                text-center cursor-pointer transition-all
                ${filter.status === 'reviewed' ? 'ring-2 ring-[var(--success)]' : ''}
              `}
              onClick={() => setFilter((f) => ({ ...f, status: f.status === 'reviewed' ? undefined : 'reviewed' }))}
            >
              <div className="flex items-center justify-center gap-2 mb-1">
                <CheckCircle size={18} className="text-[var(--success)]" />
                <span className="text-2xl font-bold text-[var(--text-primary)]">{reviewedCount}</span>
              </div>
              <p className="text-xs text-[var(--text-muted)]">
                {t('safety.status_reviewed', 'ตรวจสอบแล้ว')}
              </p>
            </Card>

            <Card
              variant="flat"
              padding="md"
              className={`
                text-center cursor-pointer transition-all
                ${filter.status === 'escalated' ? 'ring-2 ring-[var(--error)]' : ''}
              `}
              onClick={() => setFilter((f) => ({ ...f, status: f.status === 'escalated' ? undefined : 'escalated' }))}
            >
              <div className="flex items-center justify-center gap-2 mb-1">
                <Shield size={18} className="text-[var(--error)]" />
                <span className="text-2xl font-bold text-[var(--text-primary)]">{escalatedCount}</span>
              </div>
              <p className="text-xs text-[var(--text-muted)]">
                {t('safety.status_escalated', 'ส่งต่อแล้ว')}
              </p>
            </Card>
          </div>
        )}

        {/* Safety Queue Component */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.3 }}
        >
          <SafetyQueue
            events={events}
            loading={loading}
            onMarkReviewed={handleMarkReviewed}
            onEscalate={handleEscalate}
            initialSeverity={filter.severity}
            initialCategory={filter.category}
          />
        </motion.div>

        {/* Help Text */}
        <Card variant="flat" padding="md" className="mt-6 bg-[var(--info-bg)]">
          <div className="flex items-start gap-3">
            <Shield size={20} className="text-[var(--info)] flex-shrink-0 mt-0.5" />
            <div className="text-sm">
              <p className="font-medium text-[var(--info-text)]">
                {t('safety.help_title', 'ต้องการความช่วยเหลือ?')}
              </p>
              <p className="text-[var(--info-text)] opacity-80 mt-1">
                {t('safety.help_description', 'หากเหตุการณ์มีความรุนแรงสูง (ระดับ 4-5) หรือต้องการความช่วยเหลือเร่งด่วน กรุณาติดต่อผู้ดูแลระบบทันที')}
              </p>
            </div>
          </div>
        </Card>
      </main>
    </div>
  );
}