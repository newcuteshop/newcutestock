import type { Metadata } from 'next'
import { redirect } from 'next/navigation'
import { Lock } from 'lucide-react'
import { createClient } from '@/lib/supabase/server'
import { getSession, shopAccess, shopCount, singleShopHome } from '@/lib/auth/permissions'
import { displayLogin } from '@/lib/auth/credentials'
import { loadRentalShopName } from '@/lib/rental'
import { loadWeddingBrand } from '@/lib/weddingServer'
import { loadSeatingBrand } from '@/lib/seatingServer'
import { loadCarBrand } from '@/lib/carsServer'
import LogoutButton from './LogoutButton'
import ShopPicker from './ShopPicker'

export const metadata: Metadata = { title: 'เลือกร้าน' }
// สิทธิ์ของผู้ใช้เปลี่ยนได้ตลอด (และหน้านี้ redirect ตามสิทธิ์) — ห้ามแคช
export const dynamic = 'force-dynamic'

// หน้าเลือกร้านหลังเข้าสู่ระบบ (ระบบมี 6 ร้าน: NEWCUTE / ร้านเช่าชุด / ร้าน b.oncloud คอนเทนต์งานแต่ง / ร้านผังงานแต่ง / ตารางงานของฉัน / ร้านเช่ารถ):
// - เข้าได้ตั้งแต่ 2 ร้าน → การ์ดเฉพาะร้านที่เข้าได้ (ชื่อร้านเช่าชุด/b.oncloud/ผังงานแต่ง/เช่ารถ จากการตั้งค่าของร้านนั้น ห้าม hardcode)
//   การ์ดทุกใบ + หัวเรื่อง + ปุ่มออกจากระบบ อยู่ในจอเดียว ไม่ต้องเลื่อน (ShopPicker.tsx + select.css)
// - เข้าได้ร้านเดียว → พาเข้าร้านนั้นทันที (/dashboard, /rental, /wedding, /seating, /agenda หรือ /cars)
// - ยังไม่มีสิทธิ์ร้านไหนเลย → การ์ดแจ้ง "ยังไม่ได้รับสิทธิ์" + ปุ่มออกจากระบบ
export default async function SelectShopPage() {
  const session = await getSession()
  if (!session) redirect('/login')

  const access = shopAccess(session)
  const home = singleShopHome(access)
  if (home) redirect(home)

  const who = session.fullName || displayLogin(session.user.email ?? '')
  if (shopCount(access) < 2) return <NoAccess who={who} />

  // โหลดชื่อ + โลโก้เฉพาะร้านที่เข้าได้ (ไม่มีสิทธิ์ = ไม่อ่าน ; อ่านไม่ได้ = ชื่อเริ่มต้น ไม่ทำให้หน้านี้พัง)
  // NEWCUTE / ตารางงานของฉัน ชื่อคงที่ ไม่ต้องอ่าน
  const supabase = createClient()
  const [rentalName, wedding, seating, car] = await Promise.all([
    access.rental ? loadRentalShopName(supabase) : Promise.resolve(''),
    access.wedding ? loadWeddingBrand(supabase) : Promise.resolve({ shopName: '', logoUrl: '' }),
    access.seating ? loadSeatingBrand(supabase) : Promise.resolve({ shopName: '', logoUrl: '' }),
    access.car ? loadCarBrand(supabase) : Promise.resolve({ shopName: '', logoUrl: '' }),
  ])
  return (
    <ShopPicker
      who={who}
      access={access}
      rentalName={rentalName}
      weddingName={wedding.shopName}
      weddingLogoUrl={wedding.logoUrl}
      seatingName={seating.shopName}
      seatingLogoUrl={seating.logoUrl}
      carName={car.shopName}
      carLogoUrl={car.logoUrl}
      logout={<LogoutButton className="sel-logout" />}
    />
  )
}

// ยังไม่มีสิทธิ์ร้านใดเลย — การ์ดแจ้งใหญ่ขึ้นให้เข้ากับหน้าเลือกร้าน (จอตั้งแต่แท็บเล็ต: หัวข้อ 28px ไอคอน 80px ปุ่มสูง 48px)
function NoAccess({ who }: { who: string }) {
  return (
    // .sel-none = เต็มจอเผื่อรอยบาก (select.css)
    <main className="sel-none flex items-center justify-center">
      <div className="card w-full max-w-md sm:max-w-xl md:max-w-2xl">
        <div className="empty-state py-12 sm:px-8 md:py-16">
          <span className="icon-bubble icon-bubble-lg icon-bubble-warn md:!h-20 md:!w-20 md:!rounded-2xl">
            <Lock size={28} strokeWidth={1.75} aria-hidden="true" className="md:h-10 md:w-10" />
          </span>
          <h1 className="empty-state-title mt-2 max-w-xl text-xl sm:text-2xl md:text-[28px] md:leading-snug">ยังไม่ได้รับสิทธิ์ใช้งานร้านใด</h1>
          <p className="mt-1 max-w-lg break-words text-base text-gray-600 md:text-lg">
            บัญชี {who} ยังไม่ได้รับสิทธิ์ใช้งานร้านใดในระบบ กรุณาติดต่อผู้ดูแลระบบเพื่อกำหนดสิทธิ์
          </p>
          <div className="mt-5 md:mt-6">
            <LogoutButton variant="secondary" className="md:min-h-12 md:px-6 md:text-lg" />
          </div>
        </div>
      </div>
    </main>
  )
}
