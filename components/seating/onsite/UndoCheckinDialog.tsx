'use client'
// ยกเลิกเช็คอิน (กดผิดกลุ่ม ฯลฯ) — ต้องใส่เหตุผล 2–300 ตัวอักษร (เก็บในประวัติ) · seat_undo_checkin
import { useMemo, useRef, useState } from 'react'
import { Loader2, Undo2 } from 'lucide-react'
import DialogShell, { DialogMessage } from '@/components/rental/booking/DialogShell'
import { ICON_SM } from '@/components/theme/icons'
import { createClient } from '@/lib/supabase/client'
import { parseSeatParty, type SeatParty } from '@/lib/seating'
import { UNSURE_MSG, seatErrorText, seatRpc } from '@/components/seating/rpc'
import { useSeatEvent } from '@/components/seating/store/EventStore'

export default function UndoCheckinDialog({
  party, onClose, onDone,
}: {
  party: SeatParty
  onClose(): void
  onDone(text: string): void
}) {
  const store = useSeatEvent()
  const sb = useMemo(() => createClient(), [])
  const busyRef = useRef(false)
  const [busy, setBusy] = useState(false)
  const [reason, setReason] = useState('')
  const [msg, setMsg] = useState<{ tone: 'err' | 'warn'; text: string } | null>(null)
  const ok = reason.trim().length >= 2

  async function submit() {
    if (busyRef.current || !ok || !store.event) return
    busyRef.current = true
    setBusy(true)
    setMsg(null)
    try {
      const res = await seatRpc(sb, 'seat_undo_checkin', {
        p_event_id: store.event.id, p_party_id: party.id, p_reason: reason.trim().slice(0, 300),
      })
      if (!res.ok) {
        if (res.answered) setMsg({ tone: 'err', text: seatErrorText(res.error) })
        else {
          setMsg({ tone: 'warn', text: UNSURE_MSG })
          void store.sync()
        }
        return
      }
      const fresh = parseSeatParty(res.data)
      if (fresh) store.applyParties([fresh])
      else void store.sync()
      onDone(`ยกเลิกเช็คอินของ ${party.name} แล้ว`)
    } finally {
      busyRef.current = false
      setBusy(false)
    }
  }

  return (
    <DialogShell
      title="ยกเลิกเช็คอิน"
      subtitle={party.name}
      icon={<Undo2 {...ICON_SM} />}
      tone="warn"
      busy={busy}
      onClose={onClose}
      footer={
        <>
          <DialogMessage tone={msg?.tone ?? 'err'} text={msg?.text ?? ''} />
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <button type="button" className="btn-secondary" onClick={onClose} disabled={busy}>ไม่ยกเลิก</button>
            <button type="button" className="btn-danger" onClick={() => void submit()} disabled={busy || !ok}>
              {busy ? <Loader2 {...ICON_SM} className="animate-spin" /> : <Undo2 {...ICON_SM} />}
              ยกเลิกเช็คอิน
            </button>
          </div>
        </>
      }
    >
      <p className="text-gray-700">จำนวนที่มาจริงของกลุ่มนี้จะถูกล้าง และนับเป็นยังไม่มา — บันทึกเหตุผลไว้ในประวัติ</p>
      <div>
        <label htmlFor="undo-reason" className="field-label">เหตุผล *</label>
        <textarea
          id="undo-reason"
          className="input min-h-[88px]"
          value={reason}
          maxLength={300}
          placeholder="เช่น กดเช็คอินผิดคน"
          onChange={e => setReason(e.target.value)}
          disabled={busy}
        />
      </div>
    </DialogShell>
  )
}
