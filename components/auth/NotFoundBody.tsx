'use client'
import { useEffect, useState } from 'react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { CalendarHeart, Home, Search, SearchX } from 'lucide-react'
import { ICON_SM } from '@/components/theme/icons'
import EntryGate from '@/components/auth/EntryGate'
import { notFoundAudience, unlockEntryGate, type NotFoundAudience } from '@/lib/auth/entry-gate'

// เนื้อหาหน้า 404 ราก (app/not-found.tsx) — 12/12/2569 ผลตรวจ R1-L3/R1-L16
// เดิม: หน้า 404 รากมีประตูเข้าระบบ (EntryGate) + ปุ่ม "กลับหน้าภาพรวม" เสมอ → แขกที่เปิดลิงก์หาโต๊ะ/ติดตามงานที่ขาดหรือพิมพ์ผิด
//   (เช่น /seat/<รหัสงาน>/p ที่โทเคนหาย) ถูกออกจากระบบแล้วพาไปหน้าเข้าสู่ระบบของร้าน
// ตอนนี้: ดูที่อยู่หน้า (notFoundAudience ใน lib/auth/entry-gate.ts)
//   - หน้าระบบ → ประตูเข้าระบบ + ปุ่มกลับหน้าภาพรวม (แบบเดิมทุกอย่าง)
//   - หน้าแขก/ลูกค้า → การ์ดบอกว่าลิงก์ไม่ครบ + ปุ่มกลับหน้าหาโต๊ะ/หน้าติดตามงาน (ถ้ารู้รหัส) ไม่มีประตูเข้าระบบ ไม่มีลิงก์หลังร้าน
// ตัดสินหลังเปิดหน้าในเบราว์เซอร์เท่านั้น: หน้า 404 ถูกสร้างล่วงหน้าแบบเดียวทุกที่อยู่ (เซิร์ฟเวอร์ไม่รู้ path)
//   → เฟรมแรกเป็นการ์ดกลางๆ ไม่มีปุ่ม (เหมือนกันทั้งเซิร์ฟเวอร์/เบราว์เซอร์ ไม่เกิด hydration ไม่ตรง)
//   หน้าระบบที่หน้าต่างนี้ยังไม่ได้เข้าสู่ระบบ ถูกสคริปต์ใน <head> ล็อกหน้าจอไว้ตั้งแต่ก่อนวาดอยู่แล้ว (ไม่เห็นการ์ดก่อนไปหน้าเข้าสู่ระบบ)
export default function NotFoundBody({ publicHosts }: { publicHosts: readonly string[] }) {
  const pathname = usePathname()
  const hostsKey = publicHosts.join(',')
  const [audience, setAudience] = useState<NotFoundAudience | null>(null)

  useEffect(() => {
    const next = notFoundAudience(pathname ?? window.location.pathname, window.location.hostname, hostsKey ? hostsKey.split(',') : [])
    setAudience(next)
    // ไม่ใช่หน้าระบบ → ปลดแผ่นล็อกที่สคริปต์ใน <head> อาจตั้งไว้ (แก้ตามผลรีวิว 12/12/2569)
    //   สคริปต์ข้ามแค่ /book /wedding-status /seat /api/seat/ และชื่อเว็บเฉพาะงาน — /api/book/<ผิด> ที่เปิดในหน้าต่างใหม่ยังถูกล็อก
    //   ไม่มี EntryGate มาปลด/พาไปหน้าเข้าสู่ระบบ → ค้างที่ "กำลังตรวจสอบการเข้าระบบ..." · หน้า 404 นี้ไม่มีอะไรของหลังร้านให้ซ่อน
    if (next.kind !== 'staff') unlockEntryGate()
    // ชื่อแท็บของแขกไม่มีคำว่า NEWCUTE (กติกาเดียวกับหน้าแขก)
    if (next.kind === 'seat') document.title = 'หาโต๊ะของคุณ'
    else if (next.kind === 'wedding') document.title = 'ติดตามงาน'
  }, [pathname, hostsKey])

  const kind = audience ? audience.kind : null
  const guestHref = audience && (audience.kind === 'seat' || audience.kind === 'wedding') ? audience.href : null
  const message = kind === 'seat'
    ? 'ลิงก์อาจไม่ครบหรือพิมพ์ผิด — สแกนคิวอาร์โค้ดที่หน้างาน หรือเปิดลิงก์ที่เจ้าภาพส่งให้ทางไลน์อีกครั้ง'
    : kind === 'wedding'
      ? 'ลิงก์อาจไม่ครบหรือพิมพ์ผิด — เปิดลิงก์ติดตามงานที่ร้านส่งให้ทาง LINE อีกครั้ง หรือติดต่อร้าน'
      : 'ลิงก์อาจพิมพ์ผิด หรือหน้านี้ถูกย้ายไปแล้ว'

  return (
    <>
      {kind === 'staff' && <EntryGate />}
      <div className="card w-full max-w-md p-5 sm:p-6 flex flex-col items-center text-center">
        <span className="icon-bubble icon-bubble-lg mb-3" aria-hidden="true">
          <SearchX size={28} strokeWidth={1.75} aria-hidden="true" />
        </span>
        <h1 className="text-lg sm:text-xl font-semibold text-gray-900">ไม่พบหน้านี้</h1>
        <p className="text-sm text-gray-600 mt-2 break-words">{message}</p>
        {kind === 'staff' && (
          <Link href="/dashboard" className="btn-primary mt-5 w-full sm:w-auto">
            <Home {...ICON_SM} />
            กลับหน้าภาพรวม
          </Link>
        )}
        {/* แขก: ลิงก์ธรรมดา (โหลดหน้าเต็ม — หน้าแขกมี layout/ธีมของตัวเอง) */}
        {guestHref && (
          <a href={guestHref} className="btn-primary mt-5 w-full sm:w-auto">
            {kind === 'seat' ? <Search {...ICON_SM} /> : <CalendarHeart {...ICON_SM} />}
            {kind === 'seat' ? 'ไปหน้าหาโต๊ะ' : 'ไปหน้าติดตามงาน'}
          </a>
        )}
      </div>
    </>
  )
}
