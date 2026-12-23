import Sidebar, { type NavProps } from '@/components/layout/Sidebar'
import MobileNav from '@/components/layout/MobileNav'
import EntryGate from '@/components/auth/EntryGate'
import ShopThemeSync from '@/components/theme/ShopThemeSync'
import { canSwitchShop, requireAgenda, shopAccess } from '@/lib/auth/permissions'
import { NOSCRIPT_LOCK_HTML } from '@/lib/auth/entry-gate'

// layout ของตารางงานประจำตัวในระบบ (/agenda/*) — โครงเดียวกับ app/(seating)/seating/layout.tsx
// (ประตูเข้าระบบ + เมนูข้าง + แถบบนมือถือ)
// - ไม่ได้เข้าสู่ระบบ → /login ; ไม่มีสิทธิ์ (admin / agenda) → /select (requireAgenda)
// - ชื่อ/สัญลักษณ์คงที่ (lib/agenda.ts, AgendaMark) ไม่มีหน้าตั้งค่าร้าน → ไม่อ่านฐานข้อมูลเพิ่มจาก session
// - หน้า /day (เครื่องที่จำไว้ / widget) ไม่อยู่ใต้ layout นี้ — ไม่มีเมนูและไม่มีประตูเข้าระบบ
// - ทั้งหน้าอยู่ในธีม "คราม–ไอริส" (data-shop="agenda")

export default async function AgendaLayout({ children }: { children: React.ReactNode }) {
  const session = await requireAgenda()

  // ส่งเฉพาะข้อมูลที่เมนูต้องใช้ไปฝั่ง client (ไม่ส่ง object user ทั้งก้อน)
  const nav: NavProps = {
    email: session.user.email ?? '',
    fullName: session.fullName,
    role: session.role,
    permissions: session.permissions,
    shop: 'agenda',
    canSwitchShop: canSwitchShop(shopAccess(session)),
  }

  return (
    <>
      <noscript dangerouslySetInnerHTML={{ __html: NOSCRIPT_LOCK_HTML }} />
      {/* .app-shell = ตัวห่อหน้าระบบ (NOSCRIPT ซ่อนตัวนี้เมื่อปิด JavaScript)
          data-shop="agenda" = ทุกอย่างในกรอบนี้ได้ธีมคราม–ไอริสจาก HTML เซิร์ฟเวอร์เลย (ป็อปอัปที่ portal ไป body ใช้ของ <html>) */}
      <div data-shop="agenda" className="app-shell flex h-[100dvh] overflow-hidden">
        {/* หน้าต่างใหม่ที่ยังไม่ได้เข้าสู่ระบบเอง → ออกจากระบบ + ไปหน้าเข้าสู่ระบบ */}
        <EntryGate />
        {/* เปลี่ยนหน้ามาจาก /select หรือร้านอื่น → สลับสี <html> ก่อนวาด */}
        <ShopThemeSync shop="agenda" />

        {/* เดสก์ท็อป/iPad แนวนอน (md+) */}
        <Sidebar {...nav} />

        <div className="flex-1 min-w-0 flex flex-col">
          {/* มือถือ: แถบบน + ลิ้นชักเมนู */}
          <MobileNav {...nav} />

          {/* โปร่งใสเสมอ (ห้ามใส่ bg-*) · relative = กรอบอ้างอิงของ position:absolute ข้างใน */}
          <main className="relative flex-1 overflow-y-auto overscroll-y-contain pb-safe pl-safe pr-safe md:pl-0">
            <div className="w-full px-3 pt-4 pb-3 sm:px-4 sm:pt-5 sm:pb-4 md:p-6 xl:p-8">
              {children}
            </div>
          </main>
        </div>
      </div>
    </>
  )
}
