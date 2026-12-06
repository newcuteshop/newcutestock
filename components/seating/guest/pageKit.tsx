// ===== ร้านผังงานแต่ง: ส่วนร่วมของหน้าแขก /seat/<slug>/** (server component เท่านั้น) =====
// - ชื่อแท็บ: "<บ่าว> & <สาว> · หาโต๊ะของคุณ" เมื่องานเปิดอยู่ ไม่งั้นชื่อร้าน ; ไอคอนแท็บ = โลโก้ร้าน (ถ้ามี)
// - ระบบยังไม่พร้อม (ยังไม่รัน SQL/ยังไม่ตั้ง env) → การ์ดแจ้งจากเซิร์ฟเวอร์เลย ; เซิร์ฟเวอร์ต่อฐานข้อมูลไม่ได้ชั่วคราว → GuestApp ลองใหม่เอง
import type { Metadata } from 'next'
import { DEFAULT_SEATING_SHOP_NAME, coupleTitle, type SeatPublicEvent } from '@/lib/seating'
import { seatingTabIcons } from '@/lib/seatingServer'
import ShopTabIcon from '@/components/theme/ShopTabIcon'
import Notice, { GuestPlainShell } from './Notice'
import { getPubEvent, type ServerLoad } from './server'

export async function seatPageMetadata(slug: string): Promise<Metadata> {
  const r = await getPubEvent(slug)
  const ev = r.ok ? r.data : null
  const shop = ev?.shop.name || DEFAULT_SEATING_SHOP_NAME
  const couple = ev && ev.state === 'ok' ? coupleTitle(ev.names) : ''
  const icons = ev?.shop.logo_url ? seatingTabIcons(ev.shop.logo_url) : undefined
  return {
    ...(icons ? { icons } : {}),
    title: { absolute: couple ? `${couple} · หาโต๊ะของคุณ` : shop },
    description: couple ? `ค้นหาโต๊ะของคุณในงาน ${couple}` : `ค้นหาโต๊ะของคุณ · ${shop}`,
    applicationName: shop,
    robots: { index: false, follow: false, nocache: true },
    referrer: 'no-referrer',
  }
}

/** ระบบยังไม่พร้อม → การ์ดแจ้ง (คืน null = ไปต่อได้) */
export function notReadyNotice(r: ServerLoad<SeatPublicEvent>) {
  if (r.ok || !r.missing) return null
  return (
    <GuestPlainShell>
      <Notice
        tone="warn"
        title="ระบบหาโต๊ะยังไม่พร้อมใช้งาน · Not available yet"
        message={
          <>
            กรุณาสอบถามที่โต๊ะลงทะเบียน
            <br />
            Please ask at the registration desk.
          </>
        }
      />
    </GuestPlainShell>
  )
}

/** ไอคอนแท็บ = โลโก้ร้าน (ไม่มีโลโก้ = ไอคอนแอปเดิม) */
export function TabIcon({ ev }: { ev: SeatPublicEvent | null }) {
  return ev?.shop.logo_url ? <ShopTabIcon href={ev.shop.logo_url} /> : null
}
