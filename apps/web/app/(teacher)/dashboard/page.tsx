/**
 * ================================================================
 * TEACHER DASHBOARD PAGE — T108
 * ================================================================
 *
 * Teacher dashboard showing:
 * - Mastery heatmap (students x KCs grid)
 * - Color-coded mastery levels (red < 50%, yellow 50-80%, green > 80%)
 * - Click student cell for detail view
 * - Filter by class, KC
 * - Thai + English labels
 *
 * Routes:
 * - /dashboard - This page
 *
 * @see apps/web/components/teacher/Heatmap.tsx for component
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
import { Heatmap, type HeatmapCell } from '@/components/teacher/Heatmap';
import {
  ArrowLeft,
  Users,
  BookOpen,
  TrendingUp,
  AlertTriangle,
  Settings,
  Loader2,
  ChevronDown,
  Filter,
  BarChart3,
} from 'lucide-react';

interface ClassInfo {
  class_id: string;
  name_th: string;
  grade_level: number;
  student_count: number;
}

interface DashboardStats {
  totalClasses: number;
  totalStudents: number;
  avgMastery: number;
  pendingSafetyEvents: number;
}

/**
 * Teacher Dashboard Page
 */
export default function TeacherDashboardPage() {
  const t = useTranslations('teacher');
  const router = useRouter();

  // State
  const [classes, setClasses] = useState<ClassInfo[]>([]);
  const [selectedClassId, setSelectedClassId] = useState<string | null>(null);
  const [heatmapData, setHeatmapData] = useState<HeatmapCell[]>([]);
  const [loading, setLoading] = useState(true);
  const [heatmapLoading, setHeatmapLoading] = useState(false);
  const [stats, setStats] = useState<DashboardStats>({
    totalClasses: 0,
    totalStudents: 0,
    avgMastery: 0,
    pendingSafetyEvents: 0,
  });
  const [error, setError] = useState<string | null>(null);

  // Fetch classes on mount
  useEffect(() => {
    const loadClasses = async () => {
      try {
        const { supabase } = await import('@/lib/supabase');
        const { data: { user } } = await supabase.auth.getUser();

        if (!user) {
          router.push('/(auth)/sign-in');
          return;
        }

        const response = await fetch('/v1/teacher/classes', {
          headers: {
            'Authorization': `Bearer ${user.session?.access_token}`,
          },
        });

        if (!response.ok) {
          throw new Error('Failed to fetch classes');
        }

        const data = await response.json();
        setClasses(data);

        // Auto-select first class if available
        if (data.length > 0) {
          setSelectedClassId(data[0].class_id);
        }

        // Calculate stats
        const totalStudents = data.reduce((sum: number, c: ClassInfo) => sum + c.student_count, 0);
        setStats({
          totalClasses: data.length,
          totalStudents,
          avgMastery: 0, // Would come from separate API
          pendingSafetyEvents: 0,
        });
      } catch (err) {
        console.error('Failed to load classes:', err);
        setError(t('errors.load_failed'));
      } finally {
        setLoading(false);
      }
    };

    loadClasses();
  }, [router, t]);

  // Fetch heatmap when class changes
  useEffect(() => {
    if (!selectedClassId) return;

    const loadHeatmap = async () => {
      setHeatmapLoading(true);
      try {
        const { supabase } = await import('@/lib/supabase');
        const { data: { user } } = await supabase.auth.getUser();

        if (!user) return;

        const response = await fetch(`/v1/teacher/classes/${selectedClassId}/heatmap`, {
          headers: {
            'Authorization': `Bearer ${user.session?.access_token}`,
          },
        });

        if (!response.ok) {
          throw new Error('Failed to fetch heatmap');
        }

        const data = await response.json();
        setHeatmapData(data);
      } catch (err) {
        console.error('Failed to load heatmap:', err);
        setError(t('errors.heatmap_load_failed'));
      } finally {
        setHeatmapLoading(false);
      }
    };

    loadHeatmap();
  }, [selectedClassId, t]);

  // Handle cell click for detail view
  const handleCellClick = useCallback((studentId: string, kcId: string, mastery: number) => {
    // Navigate to student detail or open modal
    console.log('Cell clicked:', studentId, kcId, mastery);
    // TODO: Open student detail modal or navigate to student page
  }, []);

  // Handle student row click
  const handleStudentClick = useCallback((studentId: string) => {
    // TODO: Navigate to student detail page
    console.log('Student clicked:', studentId);
  }, []);

  // Handle KC header click
  const handleKcClick = useCallback((kcId: string) => {
    // TODO: Filter by KC or show KC detail
    console.log('KC clicked:', kcId);
  }, []);

  if (loading) {
    return (
      <div className="min-h-screen bg-[var(--bg-primary)] flex items-center justify-center">
        <div className="flex flex-col items-center gap-4">
          <Loader2 size={32} className="animate-spin text-[var(--brand-gold)]" />
          <p className="text-[var(--text-muted)]">กำลังโหลดข้อมูล...</p>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="min-h-screen bg-[var(--bg-primary)] flex items-center justify-center">
        <Card variant="outlined" padding="lg" className="max-w-md text-center">
          <AlertTriangle size={48} className="mx-auto mb-4 text-[var(--error)]" />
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
            {/* Logo + Back */}
            <div className="flex items-center gap-4">
              <Link
                href="/"
                className="flex items-center gap-2 text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              >
                <ArrowLeft size={20} />
              </Link>
              <div className="flex items-center gap-2">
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
              </div>
            </div>

            {/* Nav Links */}
            <nav className="hidden md:flex items-center gap-6">
              <Link
                href="/dashboard"
                className="text-sm font-medium text-[var(--brand-gold)] border-b-2 border-[var(--brand-gold)] pb-1"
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
                className="text-sm font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] pb-1 flex items-center gap-1"
              >
                <Shield size={14} />
                {t('nav.safety', 'ความปลอดภัย')}
                {stats.pendingSafetyEvents > 0 && (
                  <Badge variant="error" size="sm" className="ml-1">
                    {stats.pendingSafetyEvents}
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
          <h1 className="text-3xl font-display font-bold text-[var(--text-primary)]">
            {t('dashboard.title', 'แดชบอร์ดครู')}
          </h1>
          <p className="text-[var(--text-secondary)] mt-2">
            {t('dashboard.subtitle', 'ติดตามความก้าวหน้าของนักเรียนในชั้นเรียน')}
          </p>
        </div>

        {/* Stats Overview */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-8">
          <Card variant="elevated" padding="md" className="text-center">
            <div className="flex items-center justify-center mb-2">
              <div className="w-10 h-10 rounded-xl bg-[var(--brand-gold-light)] flex items-center justify-center">
                <BookOpen size={20} className="text-[var(--brand-gold)]" />
              </div>
            </div>
            <p className="text-2xl font-bold text-[var(--text-primary)]">{stats.totalClasses}</p>
            <p className="text-xs text-[var(--text-muted)]">{t('dashboard.classes', 'ชั้นเรียน')}</p>
          </Card>

          <Card variant="elevated" padding="md" className="text-center">
            <div className="flex items-center justify-center mb-2">
              <div className="w-10 h-10 rounded-xl bg-[var(--brand-secondary-light)] flex items-center justify-center">
                <Users size={20} className="text-[var(--brand-secondary)]" />
              </div>
            </div>
            <p className="text-2xl font-bold text-[var(--text-primary)]">{stats.totalStudents}</p>
            <p className="text-xs text-[var(--text-muted)]">{t('dashboard.students', 'นักเรียน')}</p>
          </Card>

          <Card variant="elevated" padding="md" className="text-center">
            <div className="flex items-center justify-center mb-2">
              <div className="w-10 h-10 rounded-xl bg-[var(--success-light)] flex items-center justify-center">
                <TrendingUp size={20} className="text-[var(--success)]" />
              </div>
            </div>
            <p className="text-2xl font-bold text-[var(--text-primary)]">
              {stats.avgMastery > 0 ? `${Math.round(stats.avgMastery * 100)}%` : '-'}
            </p>
            <p className="text-xs text-[var(--text-muted)]">{t('dashboard.avg_mastery', 'ความเชี่ยวชาญเฉลี่ย')}</p>
          </Card>

          <Card variant="elevated" padding="md" className="text-center">
            <div className="flex items-center justify-center mb-2">
              <div className="w-10 h-10 rounded-xl bg-[var(--warning-bg)] flex items-center justify-center">
                <Shield size={20} className="text-[var(--warning)]" />
              </div>
            </div>
            <p className="text-2xl font-bold text-[var(--text-primary)]">{stats.pendingSafetyEvents}</p>
            <p className="text-xs text-[var(--text-muted)]">{t('dashboard.safety_queue', 'เหตุการณ์ความปลอดภัย')}</p>
          </Card>
        </div>

        {/* Class Selector */}
        {classes.length > 0 && (
          <Card variant="flat" padding="md" className="mb-6 bg-[var(--bg-secondary)]">
            <div className="flex items-center gap-4">
              <div className="flex items-center gap-2">
                <Filter size={16} className="text-[var(--text-muted)]" />
                <span className="text-sm text-[var(--text-secondary)]">
                  {t('dashboard.select_class', 'เลือกชั้นเรียน')}:
                </span>
              </div>

              <div className="relative">
                <select
                  value={selectedClassId || ''}
                  onChange={(e) => setSelectedClassId(e.target.value || null)}
                  className="
                    appearance-none pl-4 pr-10 py-2 rounded-xl text-sm
                    bg-[var(--bg-card)] border border-[var(--border-default)]
                    text-[var(--text-primary)]
                    focus:outline-none focus:ring-2 focus:ring-[var(--brand-gold)]
                    cursor-pointer
                  "
                  aria-label={t('dashboard.select_class', 'เลือกชั้นเรียน')}
                >
                  {classes.map((cls) => (
                    <option key={cls.class_id} value={cls.class_id}>
                      {cls.name_th} (ม.{cls.grade_level}) - {cls.student_count} {t('dashboard.students', 'นักเรียน')}
                    </option>
                  ))}
                </select>
                <ChevronDown
                  size={16}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-[var(--text-muted)] pointer-events-none"
                />
              </div>
            </div>
          </Card>
        )}

        {/* Mastery Heatmap */}
        {selectedClassId ? (
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.3 }}
          >
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-xl font-semibold text-[var(--text-primary)]">
                {t('dashboard.heatmap', 'แผนที่ความเชี่ยวชาญ')}
              </h2>
              <Button
                variant="ghost"
                size="sm"
                iconLeft={<BarChart3 size={16} />}
                onClick={() => router.push(`/class/${selectedClassId}`)}
              >
                {t('dashboard.view_details', 'ดูรายละเอียด')}
              </Button>
            </div>

            <Heatmap
              data={heatmapData}
              loading={heatmapLoading}
              classId={selectedClassId}
              onCellClick={handleCellClick}
              onStudentClick={handleStudentClick}
              onKcClick={handleKcClick}
            />
          </motion.div>
        ) : (
          <Card variant="outlined" padding="lg" className="text-center py-12">
            <BookOpen size={48} className="mx-auto mb-4 text-[var(--text-hint)]" />
            <p className="text-[var(--text-secondary)]">
              {t('dashboard.no_classes', 'ยังไม่มีชั้นเรียนที่ได้รับมอบหมาย')}
            </p>
            <Button variant="primary" className="mt-4" onClick={() => router.push('/classes')}>
              {t('dashboard.add_class', 'เพิ่มชั้นเรียน')}
            </Button>
          </Card>
        )}
      </main>
    </div>
  );
}