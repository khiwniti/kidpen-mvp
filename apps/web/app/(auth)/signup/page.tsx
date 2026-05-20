/**
 * ================================================================
 * KIDPEN.SPACE — Signup Page with Age-Gated Consent
 * ================================================================
 *
 * Signup flow with:
 * - Age verification (under 13 requires parent consent)
 * - PDPA consent modal (port from prototype)
 * - Supabase auth integration
 */

'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { motion, AnimatePresence } from 'framer-motion';
import { ShieldCheck, CheckCircle2, ChevronLeft } from 'lucide-react';

interface SignupFormData {
  email: string;
  password: string;
  displayName: string;
  gradeLevel: number;
  schoolName: string;
  isUnder13: boolean;
  parentEmail: string;
  consentGiven: boolean;
}

const gradeOptions = [
  { value: 7, label: 'มัธยมศึกษาปีที่ 1 (ม.1)' },
  { value: 8, label: 'มัธยมศึกษาปีที่ 2 (ม.2)' },
  { value: 9, label: 'มัธยมศึกษาปีที่ 3 (ม.3)' },
  { value: 10, label: 'มัธยมศึกษาปีที่ 4 (ม.4)' },
  { value: 11, label: 'มัธยมศึกษาปีที่ 5 (ม.5)' },
  { value: 12, label: 'มัธยมศึกษาปีที่ 6 (ม.6)' },
];

export default function SignupPage() {
  const router = useRouter();
  const [step, setStep] = useState(1);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [formData, setFormData] = useState<SignupFormData>({
    email: '',
    password: '',
    displayName: '',
    gradeLevel: 7,
    schoolName: '',
    isUnder13: false,
    parentEmail: '',
    consentGiven: false,
  });

  const updateField = <K extends keyof SignupFormData>(
    field: K,
    value: SignupFormData[K],
  ) => {
    setFormData((prev) => ({ ...prev, [field]: value }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);
    setError(null);

    try {
      const { supabase } = await import('@/lib/supabase');

      // Step 1: Create auth user
      const { data: authData, error: authError } = await supabase.auth.signUp({
        email: formData.email,
        password: formData.password,
        options: {
          data: {
            display_name: formData.displayName,
            grade_level: formData.gradeLevel,
            school_name: formData.schoolName,
            role: 'student',
          },
        },
      });

      if (authError) throw authError;

      if (!authData.user) {
        throw new Error('No user returned from signup');
      }

      // Step 2: Save consent record to Supabase
      const { error: consentError } = await supabase.from('consent_records').insert({
        user_id: authData.user.id,
        consent_type: 'pdpa',
        consent_given: true,
        is_under_13: formData.isUnder13,
        parent_email: formData.isUnder13 ? formData.parentEmail : null,
        ip_address: null, // Will be set by RLS
      });

      if (consentError) {
        console.error('Failed to save consent record:', consentError);
        // Don't fail the whole signup for this
      }

      // Redirect to dashboard
      router.push('/dashboard');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Signup failed');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <main className="min-h-screen bg-gradient-to-b from-[#FEF7EC] to-white flex flex-col">
      {/* Header */}
      <header className="p-6">
        <Link
          href="/"
          className="inline-flex items-center gap-2 text-slate-600 hover:text-amber-600 transition-colors"
        >
          <ChevronLeft size={20} />
          <span className="text-sm font-medium">กลับไปหน้าหลัก</span>
        </Link>
      </header>

      {/* Form */}
      <div className="flex-1 flex items-center justify-center px-6 py-12">
        <div className="w-full max-w-md">
          {/* Logo */}
          <div className="text-center mb-8">
            <div className="w-16 h-16 rounded-2xl bg-amber-500 flex items-center justify-center text-white font-display font-bold text-3xl mx-auto mb-4 shadow-lg shadow-amber-200">
              k
            </div>
            <h1 className="text-2xl font-display font-bold text-slate-900">
              สมัครสมาชิกฟรี
            </h1>
            <p className="text-slate-600 mt-2">เริ่มเรียนกับคิดเป็นวันนี้</p>
          </div>

          {/* Steps indicator */}
          <div className="flex items-center justify-center gap-2 mb-8">
            {[1, 2, 3].map((s) => (
              <div
                key={s}
                className={`w-3 h-3 rounded-full transition-colors ${
                  s <= step ? 'bg-amber-500' : 'bg-slate-200'
                }`}
              />
            ))}
          </div>

          <form onSubmit={handleSubmit} className="space-y-6">
            {/* Step 1: Basic Info */}
            <AnimatePresence mode="wait">
              {step === 1 && (
                <motion.div
                  key="step1"
                  initial={{ opacity: 0, x: 20 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: -20 }}
                  className="space-y-4"
                >
                  <div>
                    <label className="block text-sm font-medium text-slate-700 mb-1">
                      ชื่อ-นามสกุล
                    </label>
                    <input
                      type="text"
                      value={formData.displayName}
                      onChange={(e) => updateField('displayName', e.target.value)}
                      required
                      className="w-full px-4 py-3 rounded-xl border border-slate-200 focus:border-amber-400 focus:ring-2 focus:ring-amber-100 outline-none transition-all"
                      placeholder="ชื่อของคุณ"
                    />
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-slate-700 mb-1">
                      อีเมล
                    </label>
                    <input
                      type="email"
                      value={formData.email}
                      onChange={(e) => updateField('email', e.target.value)}
                      required
                      className="w-full px-4 py-3 rounded-xl border border-slate-200 focus:border-amber-400 focus:ring-2 focus:ring-amber-100 outline-none transition-all"
                      placeholder="your@email.com"
                    />
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-slate-700 mb-1">
                      รหัสผ่าน
                    </label>
                    <input
                      type="password"
                      value={formData.password}
                      onChange={(e) => updateField('password', e.target.value)}
                      required
                      minLength={8}
                      className="w-full px-4 py-3 rounded-xl border border-slate-200 focus:border-amber-400 focus:ring-2 focus:ring-amber-100 outline-none transition-all"
                      placeholder="อย่างน้อย 8 ตัวอักษร"
                    />
                  </div>

                  <button
                    type="button"
                    onClick={() => setStep(2)}
                    disabled={!formData.displayName || !formData.email || !formData.password}
                    className="w-full py-3 rounded-xl bg-amber-500 text-white font-semibold hover:bg-amber-600 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    ต่อไป
                  </button>
                </motion.div>
              )}

              {/* Step 2: School Info + Age */}
              {step === 2 && (
                <motion.div
                  key="step2"
                  initial={{ opacity: 0, x: 20 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: -20 }}
                  className="space-y-4"
                >
                  <div>
                    <label className="block text-sm font-medium text-slate-700 mb-1">
                      ระดับชั้น
                    </label>
                    <select
                      value={formData.gradeLevel}
                      onChange={(e) => updateField('gradeLevel', parseInt(e.target.value))}
                      className="w-full px-4 py-3 rounded-xl border border-slate-200 focus:border-amber-400 focus:ring-2 focus:ring-amber-100 outline-none transition-all bg-white"
                    >
                      {gradeOptions.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-slate-700 mb-1">
                      ชื่อโรงเรียน
                    </label>
                    <input
                      type="text"
                      value={formData.schoolName}
                      onChange={(e) => updateField('schoolName', e.target.value)}
                      className="w-full px-4 py-3 rounded-xl border border-slate-200 focus:border-amber-400 focus:ring-2 focus:ring-amber-100 outline-none transition-all"
                      placeholder="โรงเรียนของคุณ"
                    />
                  </div>

                  {/* Age check */}
                  <div className="bg-orange-50 p-4 rounded-xl border border-orange-100">
                    <p className="text-sm font-bold text-orange-800 mb-3">
                      คุณอายุต่ำกว่า 13 ปี หรือไม่?
                    </p>
                    <div className="flex gap-3">
                      <button
                        type="button"
                        onClick={() => updateField('isUnder13', true)}
                        className={`flex-1 py-2 rounded-lg border text-sm font-medium transition-colors ${
                          formData.isUnder13
                            ? 'bg-orange-500 text-white border-orange-500'
                            : 'bg-white text-slate-700 border-gray-200 hover:bg-orange-50'
                        }`}
                      >
                        ใช่ (ต่ำกว่า 13 ปี)
                      </button>
                      <button
                        type="button"
                        onClick={() => updateField('isUnder13', false)}
                        className={`flex-1 py-2 rounded-lg border text-sm font-medium transition-colors ${
                          formData.isUnder13 === false
                            ? 'bg-orange-500 text-white border-orange-500'
                            : 'bg-white text-slate-700 border-gray-200 hover:bg-orange-50'
                        }`}
                      >
                        ไม่ใช่ (13 ปีขึ้นไป)
                      </button>
                    </div>

                    {formData.isUnder13 && (
                      <motion.div
                        initial={{ opacity: 0, height: 0 }}
                        animate={{ opacity: 1, height: 'auto' }}
                        className="mt-4"
                      >
                        <label className="block text-sm font-medium text-slate-700 mb-1">
                          อีเมลผู้ปกครอง (เพื่อส่งสำเนาความยินยอม)
                        </label>
                        <input
                          type="email"
                          value={formData.parentEmail}
                          onChange={(e) => updateField('parentEmail', e.target.value)}
                          required
                          className="w-full px-4 py-3 rounded-xl border border-slate-200 focus:border-amber-400 focus:ring-2 focus:ring-amber-100 outline-none transition-all"
                          placeholder="parent@example.com"
                        />
                      </motion.div>
                    )}
                  </div>

                  <div className="flex gap-3">
                    <button
                      type="button"
                      onClick={() => setStep(1)}
                      className="flex-1 py-3 rounded-xl bg-slate-100 text-slate-700 font-semibold hover:bg-slate-200 transition-colors"
                    >
                      กลับ
                    </button>
                    <button
                      type="button"
                      onClick={() => setStep(3)}
                      disabled={formData.isUnder13 && !formData.parentEmail}
                      className="flex-1 py-3 rounded-xl bg-amber-500 text-white font-semibold hover:bg-amber-600 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                      ต่อไป
                    </button>
                  </div>
                </motion.div>
              )}

              {/* Step 3: Consent */}
              {step === 3 && (
                <motion.div
                  key="step3"
                  initial={{ opacity: 0, x: 20 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: -20 }}
                  className="space-y-4"
                >
                  {/* Consent Card */}
                  <div className="bg-gradient-to-r from-amber-500 to-amber-400 rounded-2xl p-6 text-white">
                    <div className="flex items-center gap-3 mb-4">
                      <ShieldCheck size={28} className="text-white" />
                      <h3 className="text-lg font-display font-bold">
                        นโยบายความเป็นส่วนตัว (PDPA)
                      </h3>
                    </div>

                    <ul className="space-y-3 text-sm text-white/90">
                      <li className="flex items-start gap-2">
                        <CheckCircle2 size={16} className="shrink-0 mt-0.5" />
                        <span>
                          <strong>ข้อมูลการเรียนรู้:</strong> ประวัติการตอบคำถาม
                          เพื่อให้ AI ปรับระดับความยากให้พอดีกับคุณ
                        </span>
                      </li>
                      <li className="flex items-start gap-2">
                        <CheckCircle2 size={16} className="shrink-0 mt-0.5" />
                        <span>
                          <strong>ข้อมูลพื้นฐาน:</strong> ชื่อ, ระดับชั้น,
                          โรงเรียน เพื่อการแสดงผลใน Dashboard
                        </span>
                      </li>
                      <li className="flex items-start gap-2">
                        <CheckCircle2 size={16} className="shrink-0 mt-0.5" />
                        <span>
                          <strong>ความปลอดภัย:</strong> บันทึกการสนทนากับ AI
                          เพื่อป้องกันเนื้อหาที่ไม่เหมาะสม
                        </span>
                      </li>
                    </ul>
                  </div>

                  {/* Full policy (expandable) */}
                  <details className="bg-slate-50 rounded-xl p-4 text-sm text-slate-600">
                    <summary className="font-medium text-slate-700 cursor-pointer">
                      อ่านนโยบายฉบับเต็ม
                    </summary>
                    <div className="mt-4 space-y-3 text-slate-600">
                      <p>
                        <strong>1. วัตถุประสงค์การเก็บข้อมูล:</strong> เราเก็บข้อมูลเพื่อพัฒนาประสบการณ์การเรียนรู้แบบปรับบุคคล (Personalized Learning) ผ่านระบบ AI Tutor
                      </p>
                      <p>
                        <strong>2. การรักษาความปลอดภัย:</strong> ข้อมูลของคุณถูกเข้ารหัสและจัดเก็บอย่างปลอดภัยบนเซิร์ฟเวอร์ที่ได้มาตรฐาน เราจะไม่ขายข้อมูลของคุณให้กับบุคคลที่สามเด็ดขาด
                      </p>
                      <p>
                        <strong>3. สิทธิ์ของคุณ:</strong> คุณสามารถขอดู แก้ไข หรือลบข้อมูลส่วนบุคคลของคุณได้ตลอดเวลาผ่านเมนู "ตั้งค่า"
                      </p>
                      <p>
                        <strong>4. สำหรับผู้ปกครอง:</strong> หากนักเรียนอายุต่ำกว่า 13 ปี เราจำเป็นต้องได้รับความยินยอมจากผู้ปกครองก่อนเริ่มใช้งานระบบ
                      </p>
                    </div>
                  </details>

                  {/* Consent checkbox */}
                  <label className="flex items-start gap-3 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={formData.consentGiven}
                      onChange={(e) => updateField('consentGiven', e.target.checked)}
                      className="mt-1 w-5 h-5 rounded border-slate-300 text-amber-500 focus:ring-amber-400"
                    />
                    <span className="text-sm text-slate-700">
                      ฉันเข้าใจและยอมรับ{' '}
                      <Link href="/privacy" className="text-amber-600 hover:underline">
                        นโยบายความเป็นส่วนตัว
                      </Link>{' '}
                      และ{' '}
                      <Link href="/terms" className="text-amber-600 hover:underline">
                        ข้อกำหนดการใช้งาน
                      </Link>
                    </span>
                  </label>

                  {error && (
                    <div className="p-3 bg-red-50 border border-red-200 rounded-xl text-sm text-red-700">
                      {error}
                    </div>
                  )}

                  <div className="flex gap-3">
                    <button
                      type="button"
                      onClick={() => setStep(2)}
                      className="flex-1 py-3 rounded-xl bg-slate-100 text-slate-700 font-semibold hover:bg-slate-200 transition-colors"
                    >
                      กลับ
                    </button>
                    <button
                      type="submit"
                      disabled={!formData.consentGiven || isSubmitting}
                      className="flex-1 py-3 rounded-xl bg-amber-500 text-white font-semibold hover:bg-amber-600 transition-colors disabled:opacity-50 disabled:cursor-not-allowed shadow-lg shadow-amber-200"
                    >
                      {isSubmitting ? 'กำลังสมัคร...' : 'สมัครสมาชิก'}
                    </button>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </form>

          {/* Sign in link */}
          <p className="text-center text-sm text-slate-600 mt-8">
            มีบัญชีอยู่แล้ว?{' '}
            <Link
              href="/(auth)/sign-in"
              className="text-amber-600 font-medium hover:underline"
            >
              เข้าสู่ระบบ
            </Link>
          </p>
        </div>
      </div>
    </main>
  );
}