import Sidebar, { type NavBadges, type NavProps } from '@/components/layout/Sidebar'
import MobileNav from '@/components/layout/MobileNav'
import EntryGate from '@/components/auth/EntryGate'
import ShopThemeSync from '@/components/theme/ShopThemeSync'
import ShopTabIcon from '@/components/theme/ShopTabIcon'
import { createClient } from '@/lib/supabase/server'
import { canSwitchShop, requireCarDriver, shopAccess } from '@/lib/auth/permissions'
import { NOSCRIPT_LOCK_HTML } from '@/lib/auth/entry-gate'
import { loadCarBadges, loadCarBrand } from '@/lib/carsServer'
import BackKeeper from '@/components/cars/kit/BackKeeper'

// layout ของหลังร้านเช่ารถ (/cars/*) — โครงเดียวกับ app/(wedding)/wedding/layout.tsx
// (ประตูเข้าระบบ + เมนูข้าง + แถบบนมือถือ)
// - ไม่ได้เข้าสู่ระบบ → /login ; ไม่มีสิทธิ์ร้านนี้ (admin / car_drive / car / car_manage) → /select (requireCarDriver)
// - ชื่อร้าน + โลโก้ร้านอ่านจาก car_brand() ในคำขอเดียว — ห้าม hardcode ; ยังไม่ได้ตั้ง = ชื่อเริ่มต้น + CarMark
//   ไม่แคชข้ามคำขอ: อัปโหลด/ลบโลโก้ในหน้าตั้งค่า → router.refresh() → เมนู/ไอคอนแท็บเปลี่ยนทันที
// - ไม่ใช้ generateMetadata ใน layout (จะอ่านตั้งค่าใหม่ทุกการเปลี่ยนหน้า) — ไอคอนแท็บใช้ ShopTabIcon ฝั่ง client
// - ตัวเลขบนเมนูจาก car_badges(): ส่ง-รับรถ = งานวันนี้ที่ยังไม่ได้ทำ, จอง/สัญญาเช่า = รายการที่ต้องจัดการ, รถ = เอกสารรถใกล้หมดอายุ — อ่านไม่ได้ = ไม่แสดงตัวเลข
//   layout ไม่ render ใหม่ตอนเปลี่ยนหน้าในแอป → หน้าที่ทำให้ตัวเลขเปลี่ยน (ส่งมอบ/รับคืน/ต่อเอกสารรถ) เรียก router.refresh()
// - ทั้งหน้าอยู่ในธีม "ทะเลใส" (data-shop="car")

function navBadges(b: { jobs: number; rentals: number; docs: number } | null): NavBadges | undefined {
  if (!b) return undefined
  return { car_jobs: b.jobs, car_rentals: b.rentals, car_docs: b.docs }
}

export default async function CarsLayout({ children }: { children: React.ReactNode }) {
  const session = await requireCarDriver()
  const access = shopAccess(session)

  const supabase = createClient()
  const [brand, badges] = await Promise.all([loadCarBrand(supabase), loadCarBadges(supabase)])

  // ส่งเฉพาะข้อมูลที่เมนูต้องใช้ไปฝั่ง client (ไม่ส่ง object user ทั้งก้อน)
  const nav: NavProps = {
    email: session.user.email ?? '',
    fullName: session.fullName,
    role: session.role,
    permissions: session.permissions,
    shop: 'car',
    shopName: brand.shopName,
    shopLogoUrl: brand.logoUrl,
    canSwitchShop: canSwitchShop(access),
    badges: navBadges(badges),
  }

  return (
    <>
      <noscript dangerouslySetInnerHTML={{ __html: NOSCRIPT_LOCK_HTML }} />
      {/* .app-shell = ตัวห่อหน้าระบบ (NOSCRIPT ซ่อนตัวนี้เมื่อปิด JavaScript)
          data-shop="car" = ทุกอย่างในกรอบนี้ได้ธีมทะเลใสจาก HTML เซิร์ฟเวอร์เลย (ป็อปอัปที่ portal ไป body ใช้ของ <html>) */}
      <div data-shop="car" className="app-shell flex h-[100dvh] overflow-hidden">
        {/* หน้าต่างใหม่ที่ยังไม่ได้เข้าสู่ระบบเอง → ออกจากระบบ + ไปหน้าเข้าสู่ระบบ */}
        <EntryGate />
        {/* เปลี่ยนหน้ามาจาก /select หรือร้านอื่น → สลับสี <html> ก่อนวาด */}
        <ShopThemeSync shop="car" />
        <BackKeeper />
        {/* มีโลโก้ร้าน → ไอคอนแท็บเป็นโลโก้ (ปิด favicon ของแอปชั่วคราวระหว่างอยู่ในร้านนี้) */}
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
