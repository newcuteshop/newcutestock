'use client'
// ===== ร้านผังงานแต่ง: ลบแขก (ต้องระบุเหตุผล — เก็บในประวัติ 1 แถวต่อแขก) — seat_delete_parties =====
import { useMemo, useRef, useState } from 'react'
import { Trash2 } from 'lucide-react'
import DialogShell, { DialogMessage } from '@/components/rental/booking/DialogShell'
import { ICON, ICON_SM } from '@/components/theme/icons'
import { createClient } from '@/lib/supabase/client'
import type { SeatParty } from '@/lib/seating'
import { UNSURE_MSG, seatErrorText, seatRpc } from '@/components/seating/rpc'
import { useSeatEvent } from '@/components/seating/store/EventStore'
import { namesPreview } from './partyBits'
import type { Notify } from './useAssign'

export default function DeleteDialog({
  parties, onClose, onDeleted, notify,
}: {
  parties: SeatParty[]
  onClose: () => void
  onDeleted: (ids: string[]) => void
  notify: Notify
}) {
  const store = useSeatEvent()
  const sb = useMemo(() => createClient(), [])
  const [reason, setReason] = useState('')
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState<{ tone: 'err' | 'warn'; text: string } | null>(null)
  const busyRef = useRef(false)
  const ids = parties.map(p => p.id)
  const okReason = reason.trim().length >= 2

  async function run() {
    if (busyRef.current || !store.event || !okReason) return
    busyRef.current = true
    setBusy(true)
    setMsg(null)
    try {
      const res = await seatRpc(sb, 'seat_delete_parties', { p_event_id: store.event.id, p_ids: ids, p_reason: reason.trim() })
      if (res.ok) {
        const n = Number((res.data as { deleted?: unknown } | null)?.deleted) || 0
        store.removeParties(ids)
        onDeleted(ids)
        notify({ ok: true, text: `ลบแขก ${n} รายการแล้ว` })
        onClose()
        return
      }
      if (res.answered) {
        setMsg({ tone: 'err', text: seatErrorText(res.error) })
      } else {
        // ไม่รู้ผล: ดูข้อมูลล่าสุด — ถ้าหายไปหมดแล้ว = ลบสำเร็จ
        setMsg({ tone: 'warn', text: UNSURE_MSG })
        await store.sync()
      }
    } finally {
      busyRef.current = false
      setBusy(false)
    }
  }

  return (
    <DialogShell
      title={`ลบแขก ${parties.length} รายการ`}
      icon={<Trash2 {...ICON} />}
      tone="err"
      busy={busy}
      onClose={onClose}
      footer={
        <>
          {msg && <DialogMessage tone={msg.tone} text={msg.text} />}
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <button type="button" className="btn-secondary" onClick={onClose} disabled={busy}>ยกเลิก</button>
            <button type="button" className="btn-danger" onClick={() => void run()} disabled={busy || !okReason}>
              <Trash2 {...ICON_SM} />
              {busy ? 'กำลังลบ...' : 'ลบ'}
            </button>
          </div>
        </>
      }
    >
      <p className="text-sm text-gray-700 break-words">{namesPreview(parties.map(p => p.name), 10)}</p>
      <p className="text-sm text-gray-600">ลิงก์ส่วนตัวของแขกเหล่านี้จะใช้ไม่ได้ และจะหายจากผังโต๊ะ</p>
      <div>
        <label className="field-label" htmlFor="del-reason">เหตุผลที่ลบ*</label>
        <textarea
          id="del-reason"
          className="input min-h-[72px]"
          rows={2}
          maxLength={300}
          value={reason}
          placeholder="เช่น ชื่อซ้ำ รวมกับรายการเดิมแล้ว / แขกแจ้งไม่มา"
          onChange={e => setReason(e.target.value)}
        />
        <p className="field-hint">อย่างน้อย 2 ตัวอักษร — บันทึกไว้ในประวัติ</p>
      </div>
    </DialogShell>
  )
}
