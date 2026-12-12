import NotFoundBody from '@/components/auth/NotFoundBody'
import { PathShopThemeSync } from '@/components/theme/ShopThemeSync'
import { SEAT_HOST_EVENTS } from '@/lib/seating'

// ที่อยู่เว็บที่ไม่มีอยู่จริง — แทนหน้า 404 ภาษาอังกฤษของ Next.js
// หน้าเดี่ยว (ไม่มีเมนู) หน้าตาชุดเดียวกับหน้าเข้าสู่ระบบ: การ์ดขาวเรียบบนพื้นเทาอ่อน
// หน้านี้ไม่อยู่ใต้ layout ของระบบ จึงต้องมีประตูเข้าระบบเอง — ไม่งั้นหน้าต่างใหม่ที่เปิดลิงก์ผิดจะค้างที่หน้าล็อก
// 12/12/2569 (ผลตรวจ R1-L3/R1-L16): ที่อยู่ใต้หน้าสาธารณะ (/seat/…, /wedding-status/…) หรือชื่อเว็บเฉพาะงาน = แขก
//   → ไม่มีประตูเข้าระบบ ไม่มีปุ่มหลังร้าน (เดิมแขกที่ลิงก์ขาดถูกพาไปหน้าเข้าสู่ระบบของร้าน) — ดู components/auth/NotFoundBody.tsx
const SEAT_HOSTS = Object.keys(SEAT_HOST_EVENTS)

export default function NotFound() {
  return (
    <div className="min-h-[100dvh] flex items-center justify-center px-4 pt-[max(1rem,env(safe-area-inset-top))] pb-[max(1rem,env(safe-area-inset-bottom))]">
      {/* ไม่อยู่ใต้ layout ร้านไหน → ตั้ง <html data-shop> ตามที่อยู่เว็บเอง (ไม่งั้นเปลี่ยนหน้ามาจากร้านเช่าแล้วค้างสีฟ้า) */}
      <PathShopThemeSync />
      <NotFoundBody publicHosts={SEAT_HOSTS} />
    </div>
  )
}
