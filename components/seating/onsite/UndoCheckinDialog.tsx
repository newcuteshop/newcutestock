'use client'
// ยกเลิกเช็คอิน (กดผิดกลุ่ม ฯลฯ) — ต้องใส่เหตุผล 2–300 ตัวอักษร (เก็บในประวัติ) · seat_undo_checkin
// 11/12/2569 แขกไม่มีชื่อ (walk-in) ที่เพิ่มผิด: ยกเลิกเช็คอินอย่างเดียว = รายการยังอยู่เป็นแขกที่ "คาดว่ามา" กันที่นั่งที่โต๊ะ และแขกคนอื่นยังเห็นชื่อนี้
//   → ปุ่มหลักของ walk-in = "ลบรายการ walk-in นี้" (seat_delete_parties ตัวเดียวกับแท็บจัดการแขก — ทีมงานผังงานแต่งทุกคนลบได้ ใช้เหตุผลที่พิมพ์)
//   ปุ่มรอง = ยกเลิกเช็คอินอย่างเดียว (บอกผลที่ตามมาให้ชัด)
import { useMemo, useRef, useState } from 'react'
import { Loader2, Trash2, Undo2 } from 'lucide-react'
import DialogShell, { DialogMessage } from '@/components/rental/booking/DialogShell'
import { ICON_SM } from '@/components/theme/icons'
import { createClient } from '@/lib/supabase/client'
import { parseSeatParty, partyNeed, tableCode, type SeatParty } from '@/lib/seating'
import { UNSURE_MSG, seatErrorText, seatRpc } from '@/components/seating/rpc'
import { useSeatEvent } from '@/components/seating/store/EventStore'

/** ข้อความเมื่อลบรายการ walk-in ไม่สำเร็จ — ไม่มีสิทธิ์ลบ = บอกทางอื่น (ยังยกเลิกเช็คอินอย่างเดียวได้ / ให้ผู้ดูแลลบที่แท็บ "จัดการแขก") */
export function walkinDeleteErrorText(err: unknown): string {
  const text = seatErrorText(err)
  const code = err && typeof err === 'object' ? (err as { code?: unknown }).code : undefined
  if (code === '42501' && /ไม่มีสิทธิ์|เฉพาะผู้จัดการ/.test(text)) {
    return `ลบรายการไม่สำเร็จ — ${text} · ให้ผู้ดูแลลบรายการนี้ที่แท็บ "จัดการแขก" แทน`
  }
  return `ลบรายการไม่สำเร็จ — ${text}`
}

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
  const [busy, setBusy] = useState<'undo' | 'delete' | null>(null)
  const [reason, setReason] = useState('')
  const [msg, setMsg] = useState<{ tone: 'err' | 'warn'; text: string } | null>(null)
  const ok = reason.trim().length >= 2
  const walkin = party.source === 'walkin'
  const table = party.table_id ? store.event?.layout.items.find(i => i.id === party.table_id && i.type === 'table') ?? null : null
  const code = table ? tableCode(table) : ''
  const expected = partyNeed({ ...party, checked_in_at: null, arrived_adults: null, arrived_kids: null }, true)

  async function submit() {
    if (busyRef.current || !ok || !store.event) return
    busyRef.current = true
    setBusy('undo')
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
      setBusy(null)
    }
  }

  async function removeWalkin() {
    if (busyRef.current || !ok || !store.event || !walkin) return
    busyRef.current = true
    setBusy('delete')
    setMsg(null)
    try {
      const res = await seatRpc(sb, 'seat_delete_parties', {
        p_event_id: store.event.id, p_ids: [party.id], p_reason: reason.trim().slice(0, 300),
      })
      if (!res.ok) {
        if (res.answered) setMsg({ tone: 'err', text: walkinDeleteErrorText(res.error) })
        else {
          // ไม่รู้ผล: ดูข้อมูลล่าสุด — ถ้ารายการหายไปแล้ว = ลบสำเร็จ
          setMsg({ tone: 'warn', text: UNSURE_MSG })
          void store.sync()
        }
        return
      }
      const n = Number((res.data as { deleted?: unknown } | null)?.deleted) || 0
      store.removeParties([party.id])
      onDone(n > 0 ? `ลบรายการ walk-in ${party.name} แล้ว` : `รายการ walk-in ${party.name} ถูกลบไปแล้วจากเครื่องอื่น`)
    } finally {
      busyRef.current = false
      setBusy(null)
    }
  }

  return (
    <DialogShell
      title={walkin ? 'ยกเลิกเช็คอิน / ลบ walk-in' : 'ยกเลิกเช็คอิน'}
      subtitle={party.name}
      icon={<Undo2 {...ICON_SM} />}
      tone="warn"
      busy={!!busy}
      onClose={onClose}
      footer={
        <>
          <DialogMessage tone={msg?.tone ?? 'err'} text={msg?.text ?? ''} />
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <button type="button" className="btn-secondary" onClick={onClose} disabled={!!busy}>ไม่ยกเลิก</button>
            <button type="button" className={walkin ? 'btn-secondary' : 'btn-danger'} onClick={() => void submit()} disabled={!!busy || !ok}>
              {busy === 'undo' ? <Loader2 {...ICON_SM} className="animate-spin" /> : <Undo2 {...ICON_SM} />}
              {walkin ? 'ยกเลิกเช็คอินอย่างเดียว' : 'ยกเลิกเช็คอิน'}
            </button>
            {walkin && (
              <button type="button" className="btn-danger" onClick={() => void removeWalkin()} disabled={!!busy || !ok}>
                {busy === 'delete' ? <Loader2 {...ICON_SM} className="animate-spin" /> : <Trash2 {...ICON_SM} />}
                ลบรายการ walk-in นี้
              </button>
            )}
          </div>
        </>
      }
    >
      {walkin ? (
        <>
          <p className="text-gray-700">
            รายการนี้เป็นแขกไม่มีชื่อ (walk-in) ที่เพิ่มหน้างาน — ถ้าเพิ่มผิด (เช่น เจอชื่อในรายการแล้ว) กด &quot;ลบรายการ walk-in นี้&quot;
          </p>
          <p role="note" className="alert-warn">
            ถ้ากด &quot;ยกเลิกเช็คอินอย่างเดียว&quot; รายการนี้ยังอยู่ในระบบเป็นแขกที่คาดว่าจะมา {expected} คน
            {code ? ` ยังกันที่นั่งที่โต๊ะ ${code}` : ''} และแขกคนอื่นยังเห็นชื่อนี้ในหน้าหาโต๊ะ
          </p>
        </>
      ) : (
        <p className="text-gray-700">จำนวนที่มาจริงของกลุ่มนี้จะถูกล้าง และนับเป็นยังไม่มา — บันทึกเหตุผลไว้ในประวัติ</p>
      )}
      <div>
        <label htmlFor="undo-reason" className="field-label">เหตุผล *</label>
        <textarea
          id="undo-reason"
          className="input min-h-[88px]"
          value={reason}
          maxLength={300}
          placeholder={walkin ? 'เช่น เพิ่ม walk-in ผิด เจอชื่อในรายการแล้ว' : 'เช่น กดเช็คอินผิดคน'}
          onChange={e => setReason(e.target.value)}
          disabled={!!busy}
        />
        {walkin && <p className="field-hint">อย่างน้อย 2 ตัวอักษร — ใช้เป็นเหตุผลของการลบหรือยกเลิกเช็คอิน (เก็บในประวัติ)</p>}
      </div>
    </DialogShell>
  )
}
