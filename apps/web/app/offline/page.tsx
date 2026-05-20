'use client';

import Link from 'next/link';
import { buttonVariants } from '@kidpen/ui/components/button';

export default function OfflinePage() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center p-8 bg-neutral-50">
      <div className="max-w-md text-center space-y-6">
        {/* Offline Icon */}
        <div className="flex justify-center">
          <svg
            className="w-24 h-24 text-neutral-300"
            fill="none"
            viewBox="0 0 24 24"
            stroke="currentColor"
            strokeWidth={1.5}
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              d="M12 9v3.75m9-.75a9 9 0 11-18 0 9 9 0 0118 0zm-9 3.75h.008v.008H12v-.008z"
            />
          </svg>
        </div>

        {/* Heading */}
        <h1 className="text-3xl font-bold text-neutral-900">
          ไม่มีการเชื่อมต่อ
        </h1>

        {/* Description */}
        <p className="text-lg text-neutral-600">
          ดูเหมือนว่าคุณไม่ได้เชื่อมต่ออินเทอร์เน็ต กรุณาตรวจสอบการเชื่อมต่อของคุณ แล้วลองอีกครั้ง
        </p>

        {/* Suggestion */}
        <p className="text-sm text-neutral-500">
          ลองรีเฟรชหน้าเว็บหรือกลับไปยังหน้าหลัก
        </p>

        {/* Action Buttons */}
        <div className="flex flex-col sm:flex-row gap-3 justify-center pt-4">
          <button
            onClick={() => window.location.reload()}
            className={buttonVariants({ variant: 'primary', size: 'lg' })}
          >
            ลองอีกครั้ง
          </button>
          <Link
            href="/"
            className={buttonVariants({ variant: 'secondary', size: 'lg' })}
          >
            กลับหน้าหลัก
          </Link>
        </div>

        {/* Tips */}
        <div className="mt-8 p-4 bg-white rounded-xl shadow-sm border border-neutral-200">
          <h2 className="font-semibold text-neutral-800 mb-2">เคล็ดลับ</h2>
          <ul className="text-sm text-neutral-600 space-y-1 text-left">
            <li className="flex items-start gap-2">
              <span className="text-orange-500">•</span>
              ตรวจสอบว่า Wi-Fi หรือข้อมูลเซลลูลาร์ของคุณเปิดอยู่
            </li>
            <li className="flex items-start gap-2">
              <span className="text-orange-500">•</span>
              ลองย้ายไปยังตำแหน่งที่มีสัญญาณดีกว่า
            </li>
            <li className="flex items-start gap-2">
              <span className="text-orange-500">•</span>
              เชื่อมต่อกับเครือข่ายอื่นแล้วลองอีกครั้ง
            </li>
          </ul>
        </div>
      </div>
    </div>
  );
}