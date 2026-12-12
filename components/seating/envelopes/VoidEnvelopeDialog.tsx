'use client'
// ยกเลิกซอง (ไม่ลบจริง — เลขซองและประวัติยังอยู่ ไม่นับในยอด) / กู้คืนซอง (ผู้จัดการ) — ต้องมีเหตุผล 2–300 ตัวอักษรเสมอ
// ทำซ้ำ (ยกเลิกไปแล้ว) = ถือว่าสำเร็จ ; เครื่องอื่นแก้ก่อน = บอก + ปุ่มโหลดล่าสุด
// 11/12/2569: ส่ง updated_at ตอนเปิดหน้าต่าง (เดิมใช้ค่าสด → ไม่เคยชน) — ฐานข้อมูลตอบ "ทำไปแล้ว" ก่อนตรวจเวอร์ชัน กดซ้ำจึงไม่ชนกับตัวเอง
import { useMemo, useRef, useState } from 'react'
import { AlertTriangle, Ban, Loader2, RotateCcw } from 'lucide-react'
import DialogShell, { DialogMessage } from '@/components/rental/booking/DialogShell'
import { ICON_SM } from '@/components/theme/icons'
import { createClient } from '@/lib/supabase/client'
import { ENV_LIMITS, envBaht, parseEnvWriteResult, type SeatEnvelope } from '@/lib/seatingEnvelopes'
import { UNSURE_MSG, seatErrorText, seatRpc } from '@/components/seating/rpc'
import type { EnvBookState } from './useEnvelopeBook'
import { isEnvConflict } from './envUi'

export default function VoidEnvelopeDialog({
  book, envelope, mode, onClose, onDone,
}: {
  book: EnvBookState
  envelope: SeatEnvelope
  mode: 'void' | 'unvoid'
  onClose(): void
  onDone(text: string): void
}) {
  const sb = useMemo(() => createClient(), [])
  const busyRef = useRef(false)
  const [busy, setBusy] = useState(false)
  const [reason, setReason] = useState('')
  const [msg, setMsg] = useState<{ tone: 'err' | 'warn'; text: string } | null>(null)
  const [conflict, setConflict] = useState(false)
  const [baseUpdatedAt] = useState(envelope.updated_at)
  const isVoid = mode === 'void'
  const what = isVoid ? 'ยกเลิกซอง' : 'กู้คืนซอง'
  // ซองถูกแก้จากเครื่องอื่นหลังเปิดหน้าต่าง (และยังไม่ได้ยกเลิก/กู้คืนไปแล้ว) — ต้องโหลดล่าสุดก่อน
  const stale = envelope.updated_at !== baseUpdatedAt && envelope.voided !== isVoid

  async function submit() {
    if (busyRef.current) return
    const r = reason.trim()
    if (r.length < ENV_LIMITS.reasonMin || r.length > ENV_LIMITS.reasonMax) {
      setMsg({ tone: 'err', text: `กรุณาระบุเหตุผลที่${what} (2–300 ตัวอักษร)` })
      return
    }
    busyRef.current = true
    setBusy(true)
    setMsg(null)
    try {
      const res = await seatRpc(sb, 'seat_env_set_void', {
        p_id: envelope.id, p_void: isVoid, p_reason: r, p_updated_at: baseUpdatedAt,
      })
      if (!res.ok) {
        if (!res.answered) {
          setMsg({ tone: 'warn', text: UNSURE_MSG })
          void book.sync()
          return
        }
        const text = seatErrorText(res.error)
        setConflict(isEnvConflict(text))
        setMsg({ tone: 'err', text })
        return
      }
      const w = parseEnvWriteResult(res.data)
      if (w) book.applyEnvelope(w.envelope, w.totals)
      else void book.sync()
      onDone(isVoid ? `ยกเลิกซองเลขที่ ${envelope.no} แล้ว` : `กู้คืนซองเลขที่ ${envelope.no} แล้ว`)
    } finally {
      busyRef.current = false
      setBusy(false)
    }
  }

  return (
    <DialogShell
      title={`${what}เลขที่ ${envelope.no}`}
      subtitle={`${envelope.giver_name} · ${envBaht(envelope.amount)}`}
      icon={isVoid ? <Ban {...ICON_SM} /> : <RotateCcw {...ICON_SM} />}
      tone="warn"
      busy={busy}
      onClose={onClose}
      footer={
        <>
          <DialogMessage tone={msg?.tone ?? 'err'} text={msg?.text ?? ''} />
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            {conflict || stale ? (
              <button type="button" className="btn-secondary" disabled={busy} onClick={() => { void book.reload(); onClose() }}>
                โหลดล่าสุด
              </button>
            ) : (
              <button type="button" className="btn-secondary" onClick={onClose} disabled={busy}>ปิด</button>
            )}
            <button type="button" className={isVoid ? 'btn-danger' : 'btn-primary'} onClick={() => void submit()} disabled={busy}>
              {busy ? <Loader2 {...ICON_SM} className="animate-spin" /> : isVoid ? <Ban {...ICON_SM} /> : <RotateCcw {...ICON_SM} />}
              {isVoid ? 'ยกเลิกซองนี้' : 'กู้คืนซองนี้'}
            </button>
          </div>
        </>
      }
    >
      {stale && (
        <p role="alert" className="alert-warn">
          <AlertTriangle {...ICON_SM} />
          <span>ซองนี้ถูกแก้จากเครื่องอื่นระหว่างที่เปิดหน้าต่างนี้ — กด “โหลดล่าสุด” ตรวจข้อมูลแล้วทำใหม่</span>
        </p>
      )}
      <p className="text-sm text-gray-800">
        {isVoid
          ? 'ซองนี้จะไม่ถูกนับในยอดรวม แต่เลขซองและประวัติยังอยู่ (ไม่ลบจริง)'
          : `ซองนี้จะกลับมานับในยอดรวม${envelope.void_reason ? ` · เหตุผลที่ยกเลิกเดิม: ${envelope.void_reason}` : ''}`}
      </p>
      <div>
        <label className="field-label" htmlFor="env-void-reason">เหตุผล *</label>
        <textarea
          id="env-void-reason"
          className="input min-h-[72px]"
          rows={2}
          maxLength={ENV_LIMITS.reasonMax}
          value={reason}
          placeholder={isVoid ? 'เช่น บันทึกซ้ำกับเลข 12 / บันทึกผิดงาน' : 'เช่น ยกเลิกผิดซอง'}
          disabled={busy}
          onChange={e => setReason(e.target.value)}
        />
        <p className="field-hint">อย่างน้อย 2 ตัวอักษร — เก็บไว้ในประวัติ</p>
      </div>
    </DialogShell>
  )
}
