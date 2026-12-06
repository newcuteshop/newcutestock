import type { Metadata } from 'next'
import { SEAT_ITEM_ID_RE } from '@/lib/seating'
import GuestApp from '@/components/seating/guest/GuestApp'
import { TabIcon, notReadyNotice, seatPageMetadata } from '@/components/seating/guest/pageKit'
import { cleanKey, getPubEvent } from '@/components/seating/guest/server'

// /seat/<slug>/t/<tableId> — QR บนป้ายโต๊ะ: "คุณอยู่ที่โต๊ะ A3" + แผนที่เน้นโต๊ะนี้ + ค้นชื่อถ้าไม่ใช่โต๊ะของตัวเอง
// tableId = รหัสชิ้นในผัง (uuid) — ไม่พบ/ร้านซ่อนโต๊ะนี้/ลบไปแล้ว → เนื้อหาหน้างานปกติพร้อมหมายเหตุเล็กๆ
export const dynamic = 'force-dynamic'

type PageProps = { params: { slug: string; tableId: string } }

export function generateMetadata({ params }: PageProps): Promise<Metadata> {
  return seatPageMetadata(cleanKey(params.slug))
}

export default async function SeatTablePage({ params }: PageProps) {
  const slug = cleanKey(params.slug)
  const raw = cleanKey(params.tableId)
  const tableId = SEAT_ITEM_ID_RE.test(raw) ? raw : ''
  const r = await getPubEvent(slug)
  const notReady = notReadyNotice(r)
  if (notReady) return notReady
  const ev = r.ok ? r.data : null
  return (
    <>
      <TabIcon ev={ev} />
      <GuestApp key={`${slug}/t/${raw}`} slug={slug} mode="table" initial={ev} logoUrl={ev?.shop.logo_url ?? null} tableId={tableId || null} />
    </>
  )
}
