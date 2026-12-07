'use client'
// ===== แท็บผังของงาน: แถบสถานะการผูกผังกับผังสถานที่ (fix-15) =====
// - ผูกอยู่: "ผูกกับผังสถานที่ <ชื่อ> — แก้ที่นี่ ผังสถานที่เปลี่ยนตาม" + ปุ่มเลิกผูก (ถามก่อน → seat_update_event layout_linked: false)
// - ไม่ผูกแต่สร้างจากผังสถานที่ (ผู้จัดการ, งานยังไม่ปิด): ปุ่ม "ใช้ผังสถานที่ล่าสุด + ผูกไว้" → หน้าต่างใช้ผังสถานที่ (เลือกผังนั้นไว้ก่อน)
// - เลิกผูกแล้วผังของงานยังอยู่ครบ ; ชนเวอร์ชัน/ไม่รู้ผล = โหลดข้อมูลงานใหม่แล้วบอกตามจริง (ไม่บอกว่าสำเร็จถ้ายังไม่ยืนยัน)
import { useMemo, useRef, useState } from 'react'
import { Link2, Link2Off, Loader2, RefreshCw } from 'lucide-react'
import DialogShell, { DialogMessage } from '@/components/rental/booking/DialogShell'
import { ICON, ICON_SM } from '@/components/theme/icons'
import { createClient } from '@/lib/supabase/client'
import { parseSeatEvent, type SeatEvent } from '@/lib/seating'
import { isVersionConflictText, seatErrorText, seatRpc } from '@/components/seating/rpc'

export default function LayoutLinkBar({
  event, canLink, clean, openApply, onUpdated, onRecheck,
}: {
  event: SeatEvent
  /** ผู้จัดการ + งานยังไม่ปิด/ไม่ได้ลบข้อมูล */
  canLink: boolean
  /** ตัวแก้ไม่มีที่แก้ค้าง */
  clean: boolean
  openApply: (venueId?: string | null) => void
  onUpdated: (e: SeatEvent) => void
  /** ไม่รู้ผล / ชน → โหลดข้อมูลงานใหม่ */
  onRecheck: () => Promise<void> | void
}) {
  const sb = useMemo(() => createClient(), [])
  const [ask, setAsk] = useState(false)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const busyRef = useRef(false)
  const venueName = event.layout_venue_name ?? event.venue_name ?? 'ผังสถานที่'

  async function unlink() {
    if (busyRef.current) return
    busyRef.current = true
    setBusy(true)
    setErr('')
    const res = await seatRpc(sb, 'seat_update_event', { p: { id: event.id, updated_at: event.updated_at, layout_linked: false } })
    busyRef.current = false
    setBusy(false)
    if (res.ok) {
      const e = parseSeatEvent(res.data)
      if (e) { onUpdated(e); setAsk(false); return }
      await onRecheck()
      setErr('เลิกผูกแล้วแต่อ่านผลไม่ได้ — โหลดข้อมูลงานใหม่แล้ว ตรวจแถบสถานะอีกครั้ง')
      return
    }
    if (res.answered) {
      const msg = seatErrorText(res.error)
      if (isVersionConflictText(msg)) {
        await onRecheck()
        setErr('ข้อมูลงานถูกแก้จากเครื่องอื่น — โหลดล่าสุดให้แล้ว กดเลิกผูกอีกครั้ง')
      } else setErr(msg)
      return
    }
    await onRecheck()
    setErr('ไม่แน่ใจว่าเลิกผูกแล้วหรือยัง (เน็ตหลุด) — โหลดข้อมูลงานใหม่แล้ว ดูแถบสถานะก่อนกดอีกครั้ง')
  }

  if (event.layout_linked) {
    return (
      <>
        <div className="alert-info flex-wrap items-center" role="status">
          <Link2 {...ICON_SM} />
          <p className="min-w-0 flex-1 break-words">
            ผูกกับผังสถานที่ <span className="font-semibold">{venueName}</span> — แก้ที่นี่ ผังสถานที่เปลี่ยนตาม (แก้ที่ผังสถานที่ งานนี้ก็เปลี่ยนตาม)
          </p>
          <button type="button" className="btn-secondary w-full sm:w-auto" onClick={() => { setErr(''); setAsk(true) }}>
            <Link2Off {...ICON_SM} />เลิกผูก
          </button>
        </div>
        {ask && (
          <DialogShell
            title="เลิกผูกผังกับผังสถานที่"
            subtitle={`งานนี้กับ "${venueName}" จะแก้แยกกัน`}
            icon={<Link2Off {...ICON} />}
            tone="warn"
            busy={busy}
            onClose={() => setAsk(false)}
            footer={
              <>
                <DialogMessage tone="err" text={err} />
                <div className="flex flex-wrap justify-end gap-2">
                  <button type="button" className="btn-secondary" onClick={() => setAsk(false)} disabled={busy}>ยังผูกไว้</button>
                  <button type="button" className="btn-danger" onClick={() => void unlink()} disabled={busy}>
                    {busy ? <Loader2 {...ICON_SM} className="animate-spin" /> : <Link2Off {...ICON_SM} />}เลิกผูก
                  </button>
                </div>
              </>
            }
          >
            <p className="text-sm text-gray-700">ผังของงานนี้ยังอยู่ครบเหมือนเดิม แต่ต่อจากนี้แก้ที่งานนี้ ผังสถานที่จะไม่เปลี่ยนตาม และแก้ที่ผังสถานที่ งานนี้ก็จะไม่เปลี่ยนตาม</p>
            <p className="text-sm text-gray-700">ผูกใหม่ได้ภายหลังด้วยปุ่ม &quot;ใช้ผังสถานที่ล่าสุด + ผูกไว้&quot; (ผังของงานจะถูกแทนด้วยผังสถานที่ล่าสุด)</p>
          </DialogShell>
        )}
      </>
    )
  }

  if (!canLink || !event.venue_id || !event.layout_venue_name) return null
  return (
    <div className="alert-warn flex-wrap items-center" role="note">
      <Link2Off {...ICON_SM} />
      <p className="min-w-0 flex-1 break-words">
        ผังนี้ไม่ได้ผูกกับผังสถานที่ <span className="font-semibold">{venueName}</span> — แก้ฝั่งไหน อีกฝั่งไม่เปลี่ยนตาม (สองผังอาจไม่ตรงกัน)
        {!clean && <span className="block text-xs">รอให้ผังขึ้น &quot;บันทึกแล้ว&quot; ก่อน</span>}
      </p>
      <button type="button" className="btn-primary w-full sm:w-auto" onClick={() => openApply(event.venue_id)} disabled={!clean}>
        <RefreshCw {...ICON_SM} />ใช้ผังสถานที่ล่าสุด + ผูกไว้
      </button>
    </div>
  )
}
