import Sidebar, { type NavBadges, type NavProps } from '@/components/layout/Sidebar'
import MobileNav from '@/components/layout/MobileNav'
import EntryGate from '@/components/auth/EntryGate'
import ShopThemeSync from '@/components/theme/ShopThemeSync'
import ShopTabIcon from '@/components/theme/ShopTabIcon'
import { createClient } from '@/lib/supabase/server'
import { canSwitchShop, requireSeating, shopAccess } from '@/lib/auth/permissions'
import { NOSCRIPT_LOCK_HTML } from '@/lib/auth/entry-gate'
import { loadSeatingBadges, loadSeatingBrand } from '@/lib/seatingServer'

// layout ของหลังร้านผังงานแต่ง (/seating/*) — โครงเดียวกับ app/(wedding)/wedding/layout.tsx
// (ประตูเข้าระบบ + เมนูข้าง + แถบบนมือถือ)
// - ไม่ได้เข้าสู่ระบบ → /login ; ไม่มีสิทธิ์ร้านนี้ (admin / seating / seating_manage) → /select (requireSeating)
// - ชื่อร้าน + โลโก้อ่านจาก seat_settings (shop_name, logo_path) ในคำขอเดียว — ห้าม hardcode ; ยังไม่ได้ตั้ง = ชื่อเริ่มต้น + SeatingMark
//   ไม่แคชข้ามคำขอ: อัปโหลด/ลบโลโก้ในหน้าตั้งค่า → router.refresh() → เมนู/ไอคอนแท็บเปลี่ยนทันที
// - ไม่ใช้ generateMetadata ใน layout (จะอ่านตั้งค่าใหม่ทุกการเปลี่ยนหน้า) — ไอคอนแท็บใช้ ShopTabIcon ฝั่ง client
// - ตัวเลขบนเมนู "งานทั้งหมด" = คำตอบรับแบบเปิดที่รอตรวจ (seat_badges) — อ่านไม่ได้ = ไม่แสดงตัวเลข
//   layout ไม่ render ใหม่ตอนเปลี่ยนหน้าในแอป → หน้าที่ทำให้ตัวเลขเปลี่ยน (อนุมัติ/ลบรายการรอตรวจ) เรียก router.refresh()
// - ทั้งหน้าอยู่ในธีม "ไม้สักกับทองเหลือง" (data-shop="seating") แถบเมนูแก้วใสโทนสว่างเหมือนทุกร้าน

function navBadges(b: { rsvp_review: number } | null): NavBadges | undefined {
  if (!b) return undefined
  return { seatReview: b.rsvp_review }
}

export default async function SeatingLayout({ children }: { children: React.ReactNode }) {
  const session = await requireSeating()
  const access = shopAccess(session)

  const supabase = createClient()
  const [brand, badges] = await Promise.all([loadSeatingBrand(supabase), loadSeatingBadges(supabase)])

  // ส่งเฉพาะข้อมูลที่เมนูต้องใช้ไปฝั่ง client (ไม่ส่ง object user ทั้งก้อน)
  const nav: NavProps = {
    email: session.user.email ?? '',
    fullName: session.fullName,
    role: session.role,
    permissions: session.permissions,
    shop: 'seating',
    shopName: brand.shopName,
    shopLogoUrl: brand.logoUrl,
    canSwitchShop: canSwitchShop(access),
    badges: navBadges(badges),
  }

  return (
    <>
      <noscript dangerouslySetInnerHTML={{ __html: NOSCRIPT_LOCK_HTML }} />
      {/* .app-shell = ตัวห่อหน้าระบบ (NOSCRIPT ซ่อนตัวนี้เมื่อปิด JavaScript)
          data-shop="seating" = ทุกอย่างในกรอบนี้ได้ธีมไม้สักกับทองเหลืองจาก HTML เซิร์ฟเวอร์เลย (ป็อปอัปที่ portal ไป body ใช้ของ <html>) */}
      <div data-shop="seating" className="app-shell flex h-[100dvh] overflow-hidden">
        {/* หน้าต่างใหม่ที่ยังไม่ได้เข้าสู่ระบบเอง → ออกจากระบบ + ไปหน้าเข้าสู่ระบบ */}
        <EntryGate />
        {/* เปลี่ยนหน้ามาจาก /select หรือร้านอื่น → สลับสี <html> ก่อนวาด */}
        <ShopThemeSync shop="seating" />
        {brand.logoUrl && <ShopTabIcon href={brand.logoUrl} />}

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
