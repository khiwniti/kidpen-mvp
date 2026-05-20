/**
 * ================================================================
 * KIDPEN.SPACE — Marketing Landing Page
 * ================================================================
 *
 * Thai-first landing page with animated hero, sign-in/sign-up CTAs,
 * and key value propositions.
 */

'use client';

import { useState } from 'react';
import Link from 'next/link';
import { motion, AnimatePresence } from 'framer-motion';
import { Brain, Sparkles, Shield, ArrowRight, CheckCircle2 } from 'lucide-react';

const fadeInUp = {
  initial: { opacity: 0, y: 20 },
  animate: { opacity: 1, y: 0 },
  transition: { duration: 0.6, ease: 'easeOut' },
};

const staggerContainer = {
  animate: {
    transition: {
      staggerChildren: 0.15,
    },
  },
};

export default function MarketingPage() {
  const [showDemo, setShowDemo] = useState(false);

  return (
    <main className="min-h-screen bg-gradient-to-b from-[#FEF7EC] to-white">
      {/* Header */}
      <header className="fixed top-0 left-0 right-0 z-50 bg-white/80 backdrop-blur-md border-b border-amber-100/50">
        <div className="max-w-6xl mx-auto px-6 h-16 flex items-center justify-between">
          <Link href="/" className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-lg bg-amber-500 flex items-center justify-center text-white font-display font-bold text-xl">
              k
            </div>
            <span className="font-display font-bold text-xl tracking-tight text-slate-900">
              kidpen<span className="text-amber-500">.space</span>
            </span>
          </Link>

          <nav className="hidden md:flex items-center gap-8">
            <Link href="#features" className="text-sm text-slate-600 hover:text-amber-600 transition-colors">
              คุณสมบัติ
            </Link>
            <Link href="#how" className="text-sm text-slate-600 hover:text-amber-600 transition-colors">
              วิธีการใช้
            </Link>
            <Link href="#pricing" className="text-sm text-slate-600 hover:text-amber-600 transition-colors">
              ราคา
            </Link>
          </nav>

          <div className="flex items-center gap-3">
            <Link
              href="/(auth)/sign-in"
              className="px-4 py-2 text-sm font-medium text-slate-600 hover:text-amber-600 transition-colors"
            >
              เข้าสู่ระบบ
            </Link>
            <Link
              href="/(auth)/sign-up"
              className="px-4 py-2 rounded-lg bg-amber-500 text-white text-sm font-semibold hover:bg-amber-600 transition-colors shadow-sm shadow-amber-200"
            >
              สมัครฟรี
            </Link>
          </div>
        </div>
      </header>

      {/* Hero Section */}
      <section className="pt-32 pb-20 px-6">
        <div className="max-w-4xl mx-auto text-center">
          <motion.div
            initial="initial"
            animate="animate"
            variants={staggerContainer}
            className="space-y-8"
          >
            {/* Badge */}
            <motion.div
              variants={fadeInUp}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-amber-100 text-amber-700 text-sm font-medium"
            >
              <Sparkles size={16} />
              <span>AI Tutor สำหรับนักเรียน ม.1–ม.6</span>
            </motion.div>

            {/* Headline */}
            <motion.h1
              variants={fadeInUp}
              className="text-5xl md:text-6xl font-display font-bold text-slate-900 leading-tight"
            >
              สอนนักเรียน
              <br />
              <span className="text-amber-500">คิดเป็น</span>
              <br />
              ไม่ให้คำตอบ
            </motion.h1>

            {/* Subheadline */}
            <motion.p
              variants={fadeInUp}
              className="text-xl text-slate-600 max-w-2xl mx-auto leading-relaxed"
            >
              kidpen.space ใช้วิธีการสอนแบบ Socratic ที่ถามนำไม่ตอบตรง
              เพื่อให้นักเรียนเข้าใจอย่างแท้จริง
              ผ่าน AI ที่พูดภาษาไทยได้เป็นธรรมชาติ
            </motion.p>

            {/* CTAs */}
            <motion.div
              variants={fadeInUp}
              className="flex flex-col sm:flex-row gap-4 justify-center pt-4"
            >
              <Link
                href="/(auth)/sign-up"
                className="inline-flex items-center justify-center gap-2 px-8 py-4 rounded-2xl bg-amber-500 text-white font-display font-bold text-lg hover:bg-amber-600 transition-all shadow-lg shadow-amber-200 hover:shadow-xl hover:shadow-amber-300 hover:-translate-y-0.5"
              >
                เริ่มเรียนฟรี
                <ArrowRight size={20} />
              </Link>
              <button
                onClick={() => setShowDemo(true)}
                className="inline-flex items-center justify-center gap-2 px-8 py-4 rounded-2xl border-2 border-slate-200 text-slate-700 font-display font-semibold text-lg hover:border-amber-300 hover:bg-amber-50 transition-all"
              >
                ดูตัวอย่าง
              </button>
            </motion.div>

            {/* Trust badges */}
            <motion.div
              variants={fadeInUp}
              className="flex items-center justify-center gap-6 pt-8 text-sm text-slate-500"
            >
              <div className="flex items-center gap-2">
                <Shield size={16} className="text-green-500" />
                <span>ข้อมูลปลอดภัย 100%</span>
              </div>
              <div className="flex items-center gap-2">
                <Brain size={16} className="text-purple-500" />
                <span>AI ปรับระดับให้เหมาะ</span>
              </div>
              <div className="flex items-center gap-2">
                <CheckCircle2 size={16} className="text-blue-500" />
                <span>ตามหลักสูตร สสวท.</span>
              </div>
            </motion.div>
          </motion.div>

          {/* Hero illustration (placeholder) */}
          <motion.div
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ delay: 0.4, duration: 0.6 }}
            className="mt-16 relative"
          >
            <div className="bg-white rounded-3xl shadow-2xl shadow-amber-200/50 border border-amber-100 p-8 max-w-2xl mx-auto">
              <div className="flex items-center gap-4 mb-6">
                <div className="w-12 h-12 rounded-2xl bg-amber-500 text-white flex items-center justify-center font-display font-bold text-2xl">
                  k
                </div>
                <div>
                  <p className="font-semibold text-slate-800">คิดเป็น (kidpen)</p>
                  <p className="text-sm text-slate-500">AI Tutor</p>
                </div>
              </div>

              <div className="bg-slate-50 rounded-2xl p-4 text-left">
                <p className="text-slate-700">
                  มาลองดูโจทย์นี้กันดีกว่า:
                  <br />
                  <br />
                  <strong className="text-slate-900">
                    ถ้า 3x + 7 = 22 แล้ว x มีค่าเท่าไหร่?
                  </strong>
                </p>
              </div>

              <div className="mt-4 bg-blue-50 rounded-xl p-3 text-left border border-blue-100">
                <p className="text-blue-800 text-sm">
                  <strong>แนะนำ:</strong> ลองนึกดูว่า ถ้าเราย้าย 7 ไปอีกฝั่ง...
                  จะเกิดอะไรขึ้นกับสมการ?
                </p>
              </div>
            </div>

            {/* Floating elements */}
            <motion.div
              animate={{ y: [0, -10, 0] }}
              transition={{ duration: 3, repeat: Infinity, ease: 'easeInOut' }}
              className="absolute -left-8 top-1/4 bg-white rounded-xl shadow-lg p-3 text-xs"
            >
              <div className="text-green-600 font-medium">ถูกต้อง! 🎉</div>
            </motion.div>

            <motion.div
              animate={{ y: [0, 10, 0] }}
              transition={{ duration: 2.5, repeat: Infinity, ease: 'easeInOut', delay: 0.5 }}
              className="absolute -right-8 top-1/3 bg-white rounded-xl shadow-lg p-3 text-xs"
            >
              <div className="text-amber-600 font-medium">+15% Mastery 📈</div>
            </motion.div>
          </motion.div>
        </div>
      </section>

      {/* Features Section */}
      <section id="features" className="py-20 px-6 bg-white">
        <div className="max-w-5xl mx-auto">
          <div className="text-center mb-16">
            <h2 className="text-3xl md:text-4xl font-display font-bold text-slate-900 mb-4">
              ทำไมต้องคิดเป็น?
            </h2>
            <p className="text-lg text-slate-600 max-w-2xl mx-auto">
              เพราะการสอนที่ดีไม่ใช่การให้คำตอบ แต่เป็นการถามคำถามที่ดี
            </p>
          </div>

          <div className="grid md:grid-cols-3 gap-8">
            {[
              {
                icon: Brain,
                color: 'bg-purple-100 text-purple-600',
                title: 'AI ถามนำ ไม่ตอบแทน',
                description:
                  'ใช้วิธีการ Socratic ที่ช่วยให้นักเรียนค้นพบคำตอบด้วยตนเอง สร้างความเข้าใจที่ลึกซึ้ง',
              },
              {
                icon: Sparkles,
                color: 'bg-amber-100 text-amber-600',
                title: 'ปรับระดับอัตโนมัติ',
                description:
                  'ระบบ BKT ติดตามความเข้าใจของนักเรียน และปรับระดับความยากและการช่วยเหลือให้เหมาะสม',
              },
              {
                icon: Shield,
                color: 'bg-green-100 text-green-600',
                title: 'ปลอดภัยสำหรับเด็ก',
                description:
                  'มีระบบ PDPA consent, กรองเนื้อหา, และไม่เก็บข้อมูลส่วนตัวโดยไม่จำเป็น',
              },
            ].map((feature, i) => (
              <motion.div
                key={i}
                initial={{ opacity: 0, y: 20 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true }}
                transition={{ delay: i * 0.1 }}
                className="bg-slate-50 rounded-2xl p-6 hover:shadow-lg transition-shadow"
              >
                <div className={`w-12 h-12 rounded-xl ${feature.color} flex items-center justify-center mb-4`}>
                  <feature.icon size={24} />
                </div>
                <h3 className="text-lg font-display font-bold text-slate-900 mb-2">
                  {feature.title}
                </h3>
                <p className="text-slate-600 leading-relaxed">
                  {feature.description}
                </p>
              </motion.div>
            ))}
          </div>
        </div>
      </section>

      {/* How it works */}
      <section id="how" className="py-20 px-6 bg-gradient-to-b from-white to-amber-50">
        <div className="max-w-4xl mx-auto">
          <div className="text-center mb-16">
            <h2 className="text-3xl md:text-4xl font-display font-bold text-slate-900 mb-4">
              เริ่มเรียนได้ใน 3 ขั้นตอน
            </h2>
          </div>

          <div className="space-y-8">
            {[
              {
                step: 1,
                title: 'สมัครสมาชิก',
                description: 'ใช้อีเมลหรือ Google เพื่อสร้างบัญชีฟรี ใช้เวลาแค่ 30 วินาที',
              },
              {
                step: 2,
                title: 'เลือกบทเรียน',
                description:
                  'เลือกจากหลักสูตร สสวท. ตามระดับชั้นของคุณ หรือให้ AI แนะนำ',
              },
              {
                step: 3,
                title: 'เริ่มสนทนา',
                description:
                  'ถามโจทย์หรือขอคำอธิบายได้ตลอดเวลา AI จะถามนำจนกว่าคุณจะเข้าใจ',
              },
            ].map((item) => (
              <motion.div
                key={item.step}
                initial={{ opacity: 0, x: -20 }}
                whileInView={{ opacity: 1, x: 0 }}
                viewport={{ once: true }}
                className="flex items-start gap-6"
              >
                <div className="w-12 h-12 rounded-full bg-amber-500 text-white flex items-center justify-center font-display font-bold text-xl shrink-0">
                  {item.step}
                </div>
                <div className="pt-2">
                  <h3 className="text-xl font-display font-bold text-slate-900 mb-1">
                    {item.title}
                  </h3>
                  <p className="text-slate-600">{item.description}</p>
                </div>
              </motion.div>
            ))}
          </div>

          <div className="text-center mt-12">
            <Link
              href="/(auth)/sign-up"
              className="inline-flex items-center gap-2 px-8 py-4 rounded-2xl bg-amber-500 text-white font-display font-bold text-lg hover:bg-amber-600 transition-all shadow-lg shadow-amber-200"
            >
              เริ่มเรียนฟรี
              <ArrowRight size={20} />
            </Link>
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="py-12 px-6 bg-slate-900 text-slate-400">
        <div className="max-w-5xl mx-auto">
          <div className="flex flex-col md:flex-row justify-between items-center gap-6">
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-lg bg-amber-500 flex items-center justify-center text-white font-display font-bold text-xl">
                k
              </div>
              <span className="font-display font-bold text-xl text-white">
                kidpen<span className="text-amber-500">.space</span>
              </span>
            </div>

            <div className="flex gap-6 text-sm">
              <Link href="/privacy" className="hover:text-white transition-colors">
                นโยบายความเป็นส่วนตัว
              </Link>
              <Link href="/terms" className="hover:text-white transition-colors">
                ข้อกำหนดการใช้งาน
              </Link>
              <Link href="/contact" className="hover:text-white transition-colors">
                ติดต่อ
              </Link>
            </div>
          </div>

          <div className="mt-8 pt-8 border-t border-slate-800 text-center text-sm">
            <p>&copy; 2025 kidpen.space — สงวนลิขสิทธิ์</p>
            <p className="mt-2 text-xs text-slate-500">
              ระบบนี้ยังอยู่ในช่วง MVP สำหรับทดสอบเท่านั้น
            </p>
          </div>
        </div>
      </footer>

      {/* Demo Modal */}
      <AnimatePresence>
        {showDemo && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 backdrop-blur-sm"
            onClick={() => setShowDemo(false)}
          >
            <motion.div
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              className="bg-white rounded-3xl shadow-2xl p-8 max-w-md w-full"
              onClick={(e) => e.stopPropagation()}
            >
              <h3 className="text-xl font-display font-bold text-slate-900 mb-4">
                ตัวอย่างการสนทนา
              </h3>
              <p className="text-slate-600 mb-6">
                กดที่ปุ่ม "เริ่มเรียนฟรี" เพื่อทดลองใช้งานจริงกับ AI Tutor ของเรา
              </p>
              <button
                onClick={() => setShowDemo(false)}
                className="w-full py-3 rounded-xl bg-amber-500 text-white font-semibold hover:bg-amber-600 transition-colors"
              >
                เข้าใจแล้ว
              </button>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </main>
  );
}