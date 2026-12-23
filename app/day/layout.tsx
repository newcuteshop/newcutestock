import type { Metadata } from 'next'
import ShopThemeSync from '@/components/theme/ShopThemeSync'

// /day — ตารางงานของเครื่องที่กด "จำเครื่องนี้" (widget บนไอโฟนเปิดหน้านี้) เต็มจอ ไม่มีเมนูหลังร้าน
// - ไม่มีประตูเข้าระบบ (EntryGate): หน้านี้ตรวจคุกกี้ของเครื่องเอง และเห็นได้แค่ตารางงานของเจ้าของเครื่อง (ดู page.tsx)
//   ห้ามใส่ข้อมูลหรือลิงก์ของร้านอื่นใต้โฟลเดอร์นี้
// - ไม่ให้ search engine เก็บ ไม่ส่งที่อยู่หน้านี้ให้เว็บอื่น ; ชื่อแท็บ/ชื่อตอนเพิ่มลงหน้าจอโฮม = ตารางงาน
export const metadata: Metadata = {
  title: { absolute: 'ตารางงาน' },
  applicationName: 'ตารางงาน',
  appleWebApp: { capable: true, title: 'ตารางงาน', statusBarStyle: 'default' },
  robots: { index: false, follow: false, nocache: true },
  referrer: 'no-referrer',
}

export default function DayLayout({ children }: { children: React.ReactNode }) {
  return (
    <div data-shop="agenda" className="flex h-[100dvh] flex-col overflow-hidden">
      <ShopThemeSync shop="agenda" />
      <noscript>
        <p className="mx-4 mt-3 rounded-lg bg-amber-50 px-4 py-3 text-center text-[15px] text-amber-800">
          ต้องเปิด JavaScript ก่อนจึงจะใช้ตารางงานได้
        </p>
      </noscript>
      {/* ช่องเลื่อนเดียวของหน้า — ระยะขอบเดียวกับหน้าในระบบ (app/(agenda)/agenda/layout.tsx) + เผื่อรอยบากบนไอโฟน */}
      <main className="pt-safe pb-safe pl-safe pr-safe relative min-h-0 flex-1 overflow-y-auto overscroll-y-contain">
        <div className="w-full px-3 pb-3 pt-3 sm:px-4 sm:pt-5 md:p-6 xl:p-8">{children}</div>
      </main>
    </div>
  )
}
