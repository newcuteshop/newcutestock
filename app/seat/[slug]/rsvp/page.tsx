import type { Metadata } from 'next'
import GuestApp from '@/components/seating/guest/GuestApp'
import { TabIcon, notReadyNotice, seatPageMetadata } from '@/components/seating/guest/pageKit'
import { cleanKey, getPubEvent } from '@/components/seating/guest/server'

// /seat/<slug>/rsvp — ตอบรับแบบเปิดสำหรับแขกที่ยังไม่มีชื่อ (เปิดได้เฉพาะงานที่เจ้าภาพเปิด rsvp_open)
// รายการที่ส่งเข้า "รอตรวจ" ของเจ้าภาพ ไม่แก้รายชื่อเดิม และหน้านี้ไม่แสดงข้อมูลของแขกคนอื่นเลย
export const dynamic = 'force-dynamic'

type PageProps = { params: { slug: string } }

export function generateMetadata({ params }: PageProps): Promise<Metadata> {
  return seatPageMetadata(cleanKey(params.slug))
}

export default async function SeatOpenRsvpPage({ params }: PageProps) {
  const slug = cleanKey(params.slug)
  const r = await getPubEvent(slug)
  const notReady = notReadyNotice(r)
  if (notReady) return notReady
  const ev = r.ok ? r.data : null
  return (
    <>
      <TabIcon ev={ev} />
      <GuestApp key={`${slug}/rsvp`} slug={slug} mode="rsvp" initial={ev} logoUrl={ev?.shop.logo_url ?? null} />
    </>
  )
}
