import type { Metadata } from 'next'
import GuestApp from '@/components/seating/guest/GuestApp'
import { TabIcon, notReadyNotice, seatPageMetadata } from '@/components/seating/guest/pageKit'
import { cleanKey, getPubEvent, getPubParty } from '@/components/seating/guest/server'

// /seat/<slug>/p/<token> — ลิงก์ส่วนตัวของแขกหนึ่งกลุ่ม: เห็นโต๊ะทันทีไม่ต้องพิมพ์ + QR ให้โต๊ะลงทะเบียน + ตอบรับ (ถ้าเปิด)
// โทเคนผิด/ถูกเปลี่ยนแล้ว → "ลิงก์นี้ใช้ไม่ได้แล้ว ลองค้นหาด้วยชื่อแทน" + ปุ่มไปหน้าค้นหา
// ไม่ส่ง referrer (หน้านี้มีโทเคน — layout ตั้ง no-referrer แล้ว) · ไม่แคชหน้า
export const dynamic = 'force-dynamic'

type PageProps = { params: { slug: string; token: string } }

export function generateMetadata({ params }: PageProps): Promise<Metadata> {
  return seatPageMetadata(cleanKey(params.slug))
}

export default async function SeatPartyPage({ params }: PageProps) {
  const slug = cleanKey(params.slug)
  const token = cleanKey(params.token)
  const [r, p] = await Promise.all([getPubEvent(slug), getPubParty(slug, token)])
  const notReady = notReadyNotice(r)
  if (notReady) return notReady
  const ev = r.ok ? r.data : null
  const party = p.ok && p.data.state === 'ok' ? p.data.party : null
  return (
    <>
      <TabIcon ev={ev} />
      <GuestApp
        key={`${slug}/${token}`}
        slug={slug}
        mode="party"
        initial={ev}
        logoUrl={ev?.shop.logo_url ?? null}
        token={token}
        initialParty={party}
        partyFailed={!p.ok}
      />
    </>
  )
}
