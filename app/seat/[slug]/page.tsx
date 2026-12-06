import type { Metadata } from 'next'
import GuestApp from '@/components/seating/guest/GuestApp'
import { TabIcon, notReadyNotice, seatPageMetadata } from '@/components/seating/guest/pageKit'
import { cleanKey, getPubEvent } from '@/components/seating/guest/server'

// /seat/<slug> — QR หน้างาน: แขกพิมพ์ชื่อ → เห็นโต๊ะ + แผนที่ที่เน้นโต๊ะ (ไม่ต้องเข้าสู่ระบบ)
// slug ผิดรูปแบบ/ไม่พบงาน → การ์ด "ไม่พบงานนี้" (ไม่ยิงฐานข้อมูลเมื่อรูปแบบผิด · ไม่ใช้ notFound())
// ข้อมูลต้องสดทุกครั้งที่เปิด (ย้ายโต๊ะหน้างานแล้วแขกเห็นทันที) → ไม่แคชหน้า
export const dynamic = 'force-dynamic'

type PageProps = { params: { slug: string } }

export function generateMetadata({ params }: PageProps): Promise<Metadata> {
  return seatPageMetadata(cleanKey(params.slug))
}

export default async function SeatEventPage({ params }: PageProps) {
  const slug = cleanKey(params.slug)
  const r = await getPubEvent(slug)
  const notReady = notReadyNotice(r)
  if (notReady) return notReady
  const ev = r.ok ? r.data : null
  return (
    <>
      <TabIcon ev={ev} />
      <GuestApp key={slug} slug={slug} mode="event" initial={ev} logoUrl={ev?.shop.logo_url ?? null} />
    </>
  )
}
