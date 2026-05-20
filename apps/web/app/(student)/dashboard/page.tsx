/**
 * ================================================================
 * KIDPEN.SPACE — Student Dashboard
 * ================================================================
 *
 * Shows:
 * - IPST curriculum tree
 * - Mastery indicators per KC
 * - Prerequisite gating
 * - Recent sessions
 */

'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { motion } from 'framer-motion';
import {
  BookOpen,
  Brain,
  ChevronRight,
  Home,
  Settings,
  TrendingUp,
  Search,
  Bell,
  LogOut,
  Lock,
  CheckCircle2,
  Activity,
  Sparkles,
} from 'lucide-react';

interface Course {
  id: string;
  name_th: string;
  subject: string;
  grade_level: number;
  mastery_summary: {
    total_kcs: number;
    attempted: number;
    avg_mastery: number;
  } | null;
}

interface KCNav {
  id: string;
  ipst_standard_code: string;
  name_th: string;
  is_unlocked: boolean;
  mastery?: {
    p_mastery: number;
  };
}

export default function StudentDashboard() {
  const router = useRouter();
  const [courses, setCourses] = useState<Course[]>([]);
  const [selectedCourse, setSelectedCourse] = useState<string | null>(null);
  const [kcs, setKcs] = useState<KCNav[]>([]);
  const [loading, setLoading] = useState(true);
  const [user, setUser] = useState<{ display_name?: string; email?: string } | null>(null);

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

        // Load courses
        const { data: coursesData } = await supabase
          .from('courses')
          .select('id, name_th, subject, grade_level')
          .eq('is_active', true)
          .order('grade_level');

        if (coursesData) {
          // For each course, get mastery summary
          const coursesWithMastery = await Promise.all(
            coursesData.map(async (course) => {
              const { data: kcsData } = await supabase
                .from('knowledge_components')
                .select('id')
                .eq('course_id', course.id);

              const kcIds = kcsData?.map((k) => k.id) ?? [];

              if (kcIds.length === 0) {
                return {
                  ...course,
                  mastery_summary: null,
                };
              }

              const { data: masteryData } = await supabase
                .from('student_kc_mastery')
                .select('p_mastery')
                .eq('student_id', authUser.id)
                .in('kc_id', kcIds);

              const attempted = masteryData?.length ?? 0;
              const avgMastery =
                attempted > 0
                  ? masteryData!.reduce((sum, m) => sum + m.p_mastery, 0) / attempted
                  : 0;

              return {
                ...course,
                mastery_summary: {
                  total_kcs: kcIds.length,
                  attempted,
                  avg_mastery: avgMastery,
                },
              };
            })
          );

          setCourses(coursesWithMastery);
        }
      } catch (err) {
        console.error('Failed to load dashboard:', err);
      } finally {
        setLoading(false);
      }
    };

    loadData();
  }, [router]);

  useEffect(() => {
    const loadKCs = async () => {
      if (!selectedCourse) {
        setKcs([]);
        return;
      }

      try {
        const { supabase } = await import('@/lib/supabase');
        const { data: { user: authUser } } = await supabase.auth.getUser();

        if (!authUser) return;

        const { data: kcsData } = await supabase
          .from('knowledge_components')
          .select('id, ipst_standard_code, name_th, prerequisite_kc_ids')
          .eq('course_id', selectedCourse)
          .order('ipst_standard_code');

        if (kcsData) {
          // Get mastery for each KC
          const kcsWithMastery = await Promise.all(
            kcsData.map(async (kc) => {
              const { data: masteryData } = await supabase
                .from('student_kc_mastery')
                .select('p_mastery')
                .eq('student_id', authUser.id)
                .eq('kc_id', kc.id)
                .single();

              return {
                id: kc.id,
                ipst_standard_code: kc.ipst_standard_code,
                name_th: kc.name_th,
                is_unlocked: true, // Simplified - in production check prerequisites
                mastery: masteryData
                  ? { p_mastery: masteryData.p_mastery }
                  : undefined,
              };
            })
          );

          setKcs(kcsWithMastery);
        }
      } catch (err) {
        console.error('Failed to load KCs:', err);
      }
    };

    loadKCs();
  }, [selectedCourse]);

  const getMasteryColor = (p: number | undefined) => {
    if (!p) return 'bg-slate-200';
    if (p >= 0.95) return 'bg-green-500';
    if (p >= 0.7) return 'bg-amber-500';
    if (p >= 0.4) return 'bg-blue-500';
    return 'bg-purple-500';
  };

  const getMasteryLabel = (p: number | undefined) => {
    if (!p) return 'ยังไม่เริ่ม';
    if (p >= 0.95) return 'ผ่านแล้ว';
    if (p >= 0.7) return 'คล่อง';
    if (p >= 0.4) return 'กำลังเรียน';
    return 'เริ่มต้น';
  };

  return (
    <div className="min-h-screen bg-[#FFFCF7] flex font-sans text-[#1A1B2E]">
      {/* Sidebar */}
      <aside className="w-64 bg-white border-r border-black/5 flex flex-col fixed h-full">
        <div className="p-6">
          <Link href="/" className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-lg bg-amber-500 flex items-center justify-center text-white font-display font-bold text-xl">
              k
            </div>
            <span className="font-display font-bold text-xl tracking-tight">
              kidpen<span className="text-amber-500">.space</span>
            </span>
          </Link>
        </div>

        <nav className="flex-1 px-4 py-6 space-y-1">
          <Link
            href="/dashboard"
            className="flex items-center gap-3 px-4 py-3 rounded-xl bg-[#FFF0D4] text-[#C47A06] font-medium"
          >
            <Home size={20} className="text-amber-500" />
            <span className="text-sm">หน้าหลัก</span>
          </Link>
          <Link
            href="/dashboard/subjects"
            className="flex items-center gap-3 px-4 py-3 rounded-xl text-[#5C5E7A] hover:bg-black/5 hover:text-[#1A1B2E] transition-colors"
          >
            <BookOpen size={20} />
            <span className="text-sm">วิชาเรียน</span>
          </Link>
          <Link
            href="/dashboard/progress"
            className="flex items-center gap-3 px-4 py-3 rounded-xl text-[#5C5E7A] hover:bg-black/5 hover:text-[#1A1B2E] transition-colors"
          >
            <TrendingUp size={20} />
            <span className="text-sm">ความก้าวหน้า</span>
          </Link>
          <Link
            href="/dashboard/settings"
            className="flex items-center gap-3 px-4 py-3 rounded-xl text-[#5C5E7A] hover:bg-black/5 hover:text-[#1A1B2E] transition-colors"
          >
            <Settings size={20} />
            <span className="text-sm">ตั้งค่า</span>
          </Link>
        </nav>

        <div className="p-4 border-t border-black/5">
          <button
            onClick={async () => {
              const { supabase } = await import('@/lib/supabase');
              await supabase.auth.signOut();
              router.push('/');
            }}
            className="flex items-center gap-3 px-4 py-3 w-full rounded-xl text-[#5C5E7A] hover:bg-red-50 hover:text-red-600 transition-colors cursor-pointer"
          >
            <LogOut size={20} />
            <span className="text-sm font-medium">ออกจากระบบ</span>
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <main className="flex-1 ml-64 flex flex-col min-h-screen">
        {/* Top Header */}
        <header className="h-16 bg-white/80 backdrop-blur-md border-b border-black/5 sticky top-0 z-10 flex items-center justify-between px-8">
          <div className="relative w-96">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" size={18} />
            <input
              type="text"
              placeholder="ค้นหาบทเรียน, หัวข้อ..."
              className="w-full pl-10 pr-4 py-2 bg-gray-50 border border-gray-200 rounded-full text-sm focus:outline-none focus:ring-2 focus:ring-amber-500/20 focus:border-amber-500 transition-all"
            />
          </div>

          <div className="flex items-center gap-4">
            <button className="w-10 h-10 rounded-full flex items-center justify-center text-gray-500 hover:bg-gray-100 transition-colors relative">
              <Bell size={20} />
              <span className="absolute top-2 right-2 w-2 h-2 bg-red-500 rounded-full border-2 border-white" />
            </button>
            <div className="h-8 w-px bg-gray-200 mx-2" />
            <div className="flex items-center gap-3">
              <div className="text-right hidden md:block">
                <div className="text-sm font-semibold text-[#1A1B2E]">
                  {user?.display_name || 'นักเรียน'}
                </div>
                <div className="text-xs text-[#5C5E7A]">{user?.email}</div>
              </div>
              <div className="w-10 h-10 rounded-full bg-gradient-to-tr from-amber-500 to-amber-300 flex items-center justify-center text-white font-bold">
                {user?.display_name?.[0] ?? 'น'}
              </div>
            </div>
          </div>
        </header>

        {/* Page Content */}
        <div className="flex-1 p-8">
          {/* Welcome */}
          <div className="mb-8">
            <h1 className="text-2xl font-display font-bold text-[#1A1B2E]">
              สวัสดี, {user?.display_name || 'นักเรียน'}! 👋
            </h1>
            <p className="text-[#5C5E7A] mt-1">
              วันนี้อยากเรียนอะไรดี?
            </p>
          </div>

          {loading ? (
            <div className="flex items-center justify-center h-64">
              <div className="animate-spin w-8 h-8 border-2 border-amber-500 border-t-transparent rounded-full" />
            </div>
          ) : (
            <div className="grid lg:grid-cols-3 gap-8">
              {/* Course List */}
              <div className="lg:col-span-2 space-y-6">
                <h2 className="text-lg font-display font-bold text-[#1A1B2E]">
                  หลักสูตรของฉัน
                </h2>

                <div className="grid sm:grid-cols-2 gap-4">
                  {courses.map((course) => (
                    <button
                      key={course.id}
                      onClick={() => setSelectedCourse(course.id)}
                      className={`p-4 rounded-2xl border text-left transition-all ${
                        selectedCourse === course.id
                          ? 'border-amber-400 bg-amber-50 shadow-md'
                          : 'border-gray-200 bg-white hover:border-amber-300 hover:shadow-sm'
                      }`}
                    >
                      <div className="flex items-center gap-3 mb-3">
                        <div className="w-10 h-10 rounded-xl bg-amber-100 text-amber-600 flex items-center justify-center">
                          <BookOpen size={20} />
                        </div>
                        <div>
                          <h3 className="font-semibold text-[#1A1B2E]">{course.name_th}</h3>
                          <p className="text-xs text-[#5C5E7A]">ม.{course.grade_level}</p>
                        </div>
                      </div>

                      {course.mastery_summary && (
                        <div className="space-y-2">
                          <div className="flex items-center justify-between text-xs">
                            <span className="text-[#5C5E7A]">
                              {course.mastery_summary.attempted}/{course.mastery_summary.total_kcs} บท
                            </span>
                            <span className="font-medium text-amber-600">
                              {Math.round(course.mastery_summary.avg_mastery * 100)}%
                            </span>
                          </div>
                          <div className="h-2 bg-gray-100 rounded-full overflow-hidden">
                            <div
                              className="h-full bg-gradient-to-r from-amber-400 to-amber-500 rounded-full transition-all"
                              style={{ width: `${course.mastery_summary.avg_mastery * 100}%` }}
                            />
                          </div>
                        </div>
                      )}
                    </button>
                  ))}
                </div>
              </div>

              {/* KC Tree */}
              {selectedCourse && (
                <motion.div
                  initial={{ opacity: 0, y: 20 }}
                  animate={{ opacity: 1, y: 0 }}
                  className="bg-white rounded-2xl border border-gray-200 p-6"
                >
                  <h3 className="font-display font-bold text-[#1A1B2E] mb-4">
                    บทเรียน
                  </h3>

                  <div className="space-y-2">
                    {kcs.map((kc) => (
                      <Link
                        key={kc.id}
                        href={kc.is_unlocked ? `/student/learn/${kc.id}` : '#'}
                        className={`flex items-center gap-3 p-3 rounded-xl transition-all ${
                          kc.is_unlocked
                            ? 'hover:bg-gray-50 cursor-pointer'
                            : 'opacity-60 cursor-not-allowed'
                        }`}
                        onClick={(e) => !kc.is_unlocked && e.preventDefault()}
                      >
                        <div className={`w-8 h-8 rounded-lg flex items-center justify-center text-white text-xs font-bold ${getMasteryColor(kc.mastery?.p_mastery)}`}>
                          {kc.ipst_standard_code.split('.').pop()}
                        </div>
                        <div className="flex-1 min-w-0">
                          <p className="text-sm font-medium text-[#1A1B2E] truncate">
                            {kc.name_th}
                          </p>
                          <p className="text-xs text-[#5C5E7A]">
                            {kc.ipst_standard_code}
                          </p>
                        </div>
                        {kc.is_unlocked ? (
                          kc.mastery ? (
                            <span className="text-xs font-medium text-green-600">
                              {getMasteryLabel(kc.mastery.p_mastery)}
                            </span>
                          ) : (
                            <Sparkles size={14} className="text-amber-500" />
                          )
                        ) : (
                          <Lock size={14} className="text-gray-400" />
                        )}
                        <ChevronRight size={16} className="text-gray-400" />
                      </Link>
                    ))}
                  </div>
                </motion.div>
              )}

              {/* Recent Activity */}
              {!selectedCourse && (
                <div className="bg-white rounded-2xl border border-gray-200 p-6">
                  <h3 className="font-display font-bold text-[#1A1B2E] mb-4">
                    กิจกรรมล่าสุด
                  </h3>
                  <div className="text-center py-8 text-[#5C5E7A]">
                    <Activity size={32} className="mx-auto mb-2 opacity-50" />
                    <p className="text-sm">ยังไม่มีกิจกรรม</p>
                    <p className="text-xs mt-1">เริ่มเรียนบทแรกเพื่อติดตามความก้าวหน้า</p>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </main>
    </div>
  );
}