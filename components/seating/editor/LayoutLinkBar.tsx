'use client'
// ===== แท็บผังของงาน: แถบผังสถานที่ =====
// 10/12/2569 บอส: "การแก้ไขผังต่างๆได้ จะต้องเข้าไปที่เมนูผังสถานที่อย่างเดียว" — แท็บผังของงานดูอย่างเดียว
// - ผูกอยู่: บอกว่าผังมาจากผังสถานที่ไหน + ปุ่ม "แก้ผังที่ผังสถานที่" (ไปหน้าแก้ผังสถานที่นั้น — แก้แล้วงานนี้เปลี่ยนตามทันที)
// - ไม่ผูก: บอกว่าแก้ที่ผังสถานที่แล้วงานนี้ไม่เปลี่ยนตาม ; ผู้จัดการ (งานยังไม่ปิด) = "ใช้ผังสถานที่ล่าสุด + ผูกไว้" / "เลือกผังสถานที่ + ผูกไว้"
// - ปุ่ม "เลิกผูก" เอาออกแล้ว (เดิม fix-15): หน้านี้แก้ผังไม่ได้ — เลิกผูกแล้วผังของงานนี้จะแก้ที่ไหนไม่ได้อีก
import Link from 'next/link'
import { Link2, Link2Off, Pencil, RefreshCw } from 'lucide-react'
import { ICON_SM } from '@/components/theme/icons'
import type { SeatEvent } from '@/lib/seating'

export default function LayoutLinkBar({
  event, canManage, canLink, openApply,
}: {
  event: SeatEvent
  /** ผู้จัดการ = เปิดเมนู "ผังสถานที่" ได้ (พนักงานกดแล้วโดนส่งกลับ จึงไม่โชว์ปุ่ม) */
  canManage: boolean
  /** ผู้จัดการ + งานยังไม่ปิด/ไม่ได้ลบข้อมูล */
  canLink: boolean
  /** เปิดหน้าต่างใช้ผังสถานที่ (เลือกผังนี้ไว้ก่อน ; null = ให้เลือกเอง) */
  openApply: (venueId: string | null) => void
}) {
  const venueName = event.layout_venue_name ?? event.venue_name ?? 'ผังสถานที่'
  if (event.layout_linked && event.venue_id) {
    return (
      <div className="alert-info flex-wrap items-center" role="status">
        <Link2 {...ICON_SM} />
        <p className="min-w-0 flex-1 break-words">
          ผังของงานนี้ผูกกับผังสถานที่ <span className="font-semibold">{venueName}</span> — หน้านี้ไว้ดูและจัดแขกตามโต๊ะ ·{' '}
          {canManage ? <>แก้ผังได้ที่เมนู &quot;ผังสถานที่&quot; เท่านั้น (แก้แล้วงานนี้เปลี่ยนตามทันที)</> : 'ถ้าต้องแก้ผัง ให้แจ้งผู้จัดการ'}
        </p>
        {canManage && (
          <Link href={`/seating/venues/${event.venue_id}`} className="btn-primary w-full sm:w-auto">
            <Pencil {...ICON_SM} />แก้ผังที่ผังสถานที่
          </Link>
        )}
      </div>
    )
  }
  const known = !!(event.venue_id && event.layout_venue_name)
  return (
    <div className="alert-warn flex-wrap items-center" role="note">
      <Link2Off {...ICON_SM} />
      <p className="min-w-0 flex-1 break-words">
        {known
          ? <>ผังของงานนี้ไม่ได้ผูกกับผังสถานที่ <span className="font-semibold">{venueName}</span> — แก้ที่ผังสถานที่แล้วงานนี้จะไม่เปลี่ยนตาม</>
          : canManage ? <>งานนี้ยังไม่ได้ผูกกับผังสถานที่ — แก้ผังได้ที่เมนู &quot;ผังสถานที่&quot; แล้วผูกกับงานนี้</> : 'งานนี้ยังไม่ได้ผูกกับผังสถานที่'}
        {!canLink && <span className="block text-xs">ให้ผู้จัดการกดผูกผังสถานที่</span>}
      </p>
      {canLink && (
        <button type="button" className="btn-primary w-full sm:w-auto" onClick={() => openApply(known ? event.venue_id : null)}>
          <RefreshCw {...ICON_SM} />{known ? 'ใช้ผังสถานที่ล่าสุด + ผูกไว้' : 'เลือกผังสถานที่ + ผูกไว้'}
        </button>
      )}
    </div>
  )
}
