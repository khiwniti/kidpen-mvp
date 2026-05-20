/**
 * ================================================================
 * TEACHER CLASSES PAGE — T109
 * ================================================================
 *
 * Displays all classes assigned to the teacher with student counts.
 * Features:
 * - List all classes with student counts
 * - Class name, grade level, subject
 * - Link to heatmap view
 * - Empty state if no classes
 *
 * Routes:
 * - /classes - This page
 *
 * @see apps/web/app/(teacher)/dashboard/page.tsx for heatmap view
 * @see apps/api/routes/teacher.py for API endpoints
 */

'use client';

import { useEffect, useState } from 'react';
import { useTranslations } from 'next-intl';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { motion } from 'framer-motion';
import { Card } from '@kidpen/ui/components/Card';
import { Button } from '@kidpen/ui/components/Button';
import { Badge } from '@kidpen/ui/components/Badge';
import {
  ArrowLeft,
  Plus,
  Users,
  BookOpen,
  BarChart3,
  Settings,
  Loader2,
  GraduationCap,
} from 'lucide-react';

interface ClassInfo {
  class_id: string;
  name_th: string;
  grade_level: number;
  student_count: number;
}

/**
 * Teacher Classes Page
 */
export default function TeacherClassesPage() {
  const t = useTranslations('teacher');
  const router = useRouter();

  const [classes, setClasses] = useState<ClassInfo[]>([]);
  const [loading, setLoading] = useState(true);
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
      } catch (err) {
        console.error('Failed to load classes:', err);
        setError(t('errors.load_failed'));
      } finally {
        setLoading(false);
      }
    };

    loadClasses();
  }, [router, t]);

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
                className="text-sm font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] pb-1"
              >
                {t('nav.dashboard', 'แดชบอร์ด')}
              </Link>
              <Link
                href="/classes"
                className="text-sm font-medium text-[var(--brand-gold)] border-b-2 border-[var(--brand-gold)] pb-1"
              >
                {t('nav.classes', 'ชั้นเรียน')}
              </Link>
              <Link
                href="/safety"
                className="text-sm font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] pb-1"
              >
                {t('nav.safety', 'ความปลอดภัย')}
              </Link>
            </nav>

            {/* Actions */}
            <Button variant="primary" size="sm" iconLeft={<Plus size={18} />}>
              {t('class.add', 'เพิ่มชั้นเรียน')}
            </Button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {/* Page Header */}
        <div className="mb-8">
          <h1 className="text-3xl font-display font-bold text-[var(--text-primary)]">
            {t('class.title', 'ชั้นเรียน')}
          </h1>
          <p className="text-[var(--text-secondary)] mt-2">
            {t('class.subtitle', 'จัดการชั้นเรียนและติดตามความก้าวหน้าของนักเรียน')}
          </p>
        </div>

        {/* Classes List */}
        {error && (
          <Card variant="outlined" padding="lg" className="mb-6 text-center border-[var(--error)]">
            <p className="text-[var(--error)]">{error}</p>
            <Button variant="primary" onClick={() => router.refresh()} className="mt-4">
              {t('common.retry', 'ลองใหม่')}
            </Button>
          </Card>
        )}

        {classes.length === 0 && !loading && !error ? (
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.3 }}
          >
            <Card variant="outlined" padding="lg" className="text-center py-16">
              <GraduationCap size={64} className="mx-auto mb-4 text-[var(--text-hint)]" />
              <h2 className="text-xl font-semibold text-[var(--text-primary)] mb-2">
                {t('class.empty_title', 'ยังไม่มีชั้นเรียน')}
              </h2>
              <p className="text-[var(--text-secondary)] mb-6 max-w-md mx-auto">
                {t('class.empty_description', 'เริ่มต้นโดยการเพิ่มชั้นเรียนเพื่อติดตามความก้าวหน้าของนักเรียน')}
              </p>
              <Button variant="primary" iconLeft={<Plus size={18} />}>
                {t('class.add_first', 'เพิ่มชั้นเรียนแรก')}
              </Button>
            </Card>
          </motion.div>
        ) : (
          <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-6">
            {classes.map((cls, index) => (
              <motion.div
                key={cls.class_id}
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.3, delay: index * 0.05 }}
              >
                <Card
                  variant="elevated"
                  padding="lg"
                  className="
                    h-full flex flex-col
                    hover:shadow-lg transition-shadow cursor-pointer
                    group
                  "
                  onClick={() => router.push(`/dashboard?class=${cls.class_id}`)}
                >
                  {/* Class Header */}
                  <div className="flex items-start justify-between mb-4">
                    <div className="flex items-center gap-3">
                      <div
                        className="
                          w-12 h-12 rounded-xl
                          bg-[var(--brand-gold-light)]
                          flex items-center justify-center
                          group-hover:scale-110 transition-transform
                        "
                      >
                        <BookOpen size={24} className="text-[var(--brand-gold)]" />
                      </div>
                      <div>
                        <h3 className="text-lg font-semibold text-[var(--text-primary)] group-hover:text-[var(--brand-gold)] transition-colors">
                          {cls.name_th}
                        </h3>
                        <p className="text-sm text-[var(--text-muted)]">
                          {t('class.grade', 'ระดับชั้น')} {cls.grade_level}
                        </p>
                      </div>
                    </div>
                    <Badge variant="default" size="sm">
                      ม.{cls.grade_level}
                    </Badge>
                  </div>

                  {/* Stats */}
                  <div className="flex items-center gap-6 mb-6">
                    <div className="flex items-center gap-2">
                      <Users size={18} className="text-[var(--text-muted)]" />
                      <span className="text-sm text-[var(--text-secondary)]">
                        {cls.student_count} {t('class.students', 'นักเรียน')}
                      </span>
                    </div>
                  </div>

                  {/* Actions */}
                  <div className="mt-auto flex gap-2">
                    <Button
                      variant="outline"
                      size="sm"
                      iconLeft={<BarChart3 size={14} />}
                      className="flex-1"
                      onClick={(e) => {
                        e.stopPropagation();
                        router.push(`/dashboard?class=${cls.class_id}`);
                      }}
                    >
                      {t('class.view_heatmap', 'ดูแผนที่')}
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      iconLeft={<Settings size={14} />}
                      onClick={(e) => {
                        e.stopPropagation();
                        // TODO: Navigate to class settings
                      }}
                      aria-label={t('class.settings', 'ตั้งค่า')}
                    />
                  </div>
                </Card>
              </motion.div>
            ))}
          </div>
        )}

        {/* Summary Stats */}
        {classes.length > 0 && (
          <div className="mt-8 p-4 bg-[var(--bg-secondary)] rounded-xl">
            <div className="flex items-center justify-between text-sm">
              <div className="flex items-center gap-6">
                <span className="text-[var(--text-secondary)]">
                  {t('class.total_classes', 'ทั้งหมด')}: <strong className="text-[var(--text-primary)]">{classes.length}</strong>
                </span>
                <span className="text-[var(--text-secondary)]">
                  {t('class.total_students', 'นักเรียนทั้งหมด')}: <strong className="text-[var(--text-primary)]">
                    {classes.reduce((sum, c) => sum + c.student_count, 0)}
                  </strong>
                </span>
              </div>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}