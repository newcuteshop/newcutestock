'use client'
// แก้ไขซอง 1 ซอง: ชื่อผู้ให้ (เชื่อม/ไม่เชื่อมรายชื่อแขก) · ฝ่าย · ยอด · วิธีรับ · หมายเหตุ
// ส่งเฉพาะช่องที่เปลี่ยน + updated_at ที่โหลดมา (เครื่องอื่นแก้ก่อน = ปฏิเสธ ไม่เขียนทับ)
// หลังนับเงินปิดยอดแล้ว แก้ยอด/วิธีรับ/ฝ่าย ต้องใส่เหตุผล (ฐานข้อมูลบังคับซ้ำ)
// 11/12/2569: "ที่โหลดมา" = ภาพซองตอนเปิดหน้าต่าง (ไม่ใช่ค่าสดที่อัปเดตทุก 20 วิ) — เดิมเทียบ/ส่งจากค่าสด
//   เครื่องอื่นแก้ระหว่างเปิดอยู่ → ฟอร์มค่าเก่าถูกส่งไปทับเงียบๆ ; ตอนนี้เตือน + ปุ่มโหลดล่าสุด และฐานข้อมูลปฏิเสธถ้ากดบันทึก
import { useEffect, useMemo, useRef, useState } from 'react'
import { AlertTriangle, Link2Off, Loader2, Pencil, Save } from 'lucide-react'
import DialogShell, { DialogMessage } from '@/components/rental/booking/DialogShell'
import { ICON_SM } from '@/components/theme/icons'
import { createClient } from '@/lib/supabase/client'
import type { SeatSide } from '@/lib/seating'
import { ENV_LIMITS, envRound2, parseEnvWriteResult, type SeatEnvMethod, type SeatEnvelope } from '@/lib/seatingEnvelopes'
import { UNSURE_MSG, seatErrorText, seatRpc } from '@/components/seating/rpc'
import type { EnvBookState } from './useEnvelopeBook'
import AmountField from './AmountField'
import GiverPicker, { useGiverIndex, type GiverValue } from './GiverPicker'
import { EnvSeg, METHOD_OPTIONS, SIDE_OPTIONS, amountInputText, envMatchesSent, isEnvConflict, readAmount } from './envUi'

export default function EditEnvelopeDialog({
  book, envelope, onClose, onDone,
}: {
  book: EnvBookState
  envelope: SeatEnvelope
  onClose(): void
  onDone(text: string): void
}) {
  const sb = useMemo(() => createClient(), [])
  const idx = useGiverIndex()
  // ภาพซองตอนเปิด: ฟอร์ม/การเทียบ/updated_at ที่ส่ง ใช้ภาพนี้เท่านั้น (envelope = ค่าสดจากการอัปเดตอัตโนมัติ)
  const [base] = useState(envelope)
  // ส่งแล้วไม่รู้ผล = จำช่องที่ส่งไว้ (ข้อมูลอัปเดตมาตรงทุกช่อง = บันทึกสำเร็จแล้ว ไม่ใช่เครื่องอื่นแก้)
  const sentRef = useRef<Record<string, unknown> | null>(null)
  const busyRef = useRef(false)
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState<{ tone: 'err' | 'warn' | 'info'; text: string } | null>(null)
  const [conflict, setConflict] = useState(false)
  const [name, setName] = useState(base.giver_name)
  const [nameTouched, setNameTouched] = useState(false)
  const [partyId, setPartyId] = useState<string | null>(base.party_id)
  const [linking, setLinking] = useState(false)
  const [linkQuery, setLinkQuery] = useState('')
  const [side, setSide] = useState<SeatSide>(base.side)
  const [amountText, setAmountText] = useState(amountInputText(base.amount))
  const [method, setMethod] = useState<SeatEnvMethod>(base.method)
  const [note, setNote] = useState(base.note ?? '')
  const [reason, setReason] = useState('')

  const amount = readAmount(amountText)
  const linkedParty = partyId ? idx.parties.find(p => p.id === partyId) ?? null : null
  const moneyChanged = (!amount.error && !sameAmount(amount.value, base.amount)) || method !== base.method || side !== base.side
  const needReason = !!book.totals?.last_count_at && moneyChanged
  // ซองนี้ถูกแก้ (จากเครื่องอื่น) หลังเปิดหน้าต่างนี้ — ฟอร์มยังเป็นค่าเก่า ต้องโหลดล่าสุดก่อน
  const stale = envelope.updated_at !== base.updated_at

  // กดบันทึกครั้งก่อนไม่รู้ผล แล้วข้อมูลที่อัปเดตมาตรงกับที่ส่งไป = สำเร็จแล้ว → ปิดแบบสำเร็จ (ไม่ฟ้องว่าเครื่องอื่นแก้)
  useEffect(() => {
    const sent = sentRef.current
    if (!sent || busy || !stale || !envMatchesSent(envelope, sent)) return
    sentRef.current = null
    onDone(`แก้ไขซองเลขที่ ${base.no} แล้ว`)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [envelope, busy])

  function pickParty(v: GiverValue | null) {
    if (!v || !v.party) {
      if (v && !v.party) { setName(v.name); setNameTouched(true) }
      setLinking(false)
      return
    }
    setPartyId(v.party.id)
    setName(v.name)
    setNameTouched(false)
    setLinking(false)
    setLinkQuery('')
  }

  async function submit() {
    if (busyRef.current) return
    if (amount.error) { setMsg({ tone: 'err', text: amount.error }); return }
    const p: Record<string, unknown> = { id: base.id, updated_at: base.updated_at }
    const nm = name.trim()
    if (partyId !== base.party_id) p.party_id = partyId
    // เปลี่ยนแขกที่เชื่อมโดยไม่ได้แก้ชื่อเอง → ไม่ส่งชื่อ ฐานข้อมูลใช้ "ชื่อ (ชื่อเล่น)" ของแขกให้
    if (nm !== base.giver_name && (nameTouched || partyId === base.party_id)) {
      if (!nm) { setMsg({ tone: 'err', text: 'กรุณาใส่ชื่อผู้ให้ซอง' }); return }
      p.giver_name = nm
    }
    if (side !== base.side) p.side = side
    if (!sameAmount(amount.value, base.amount)) p.amount = amount.value
    if (method !== base.method) p.method = method
    const nt = note.trim()
    if ((nt || null) !== (base.note ?? null)) p.note = nt || null
    if (Object.keys(p).length === 2) { setMsg({ tone: 'info', text: 'ไม่มีอะไรเปลี่ยน' }); return }
    const r = reason.trim()
    if (needReason && (r.length < ENV_LIMITS.reasonMin || r.length > ENV_LIMITS.reasonMax)) {
      setMsg({ tone: 'err', text: 'กรุณาระบุเหตุผลที่แก้ยอดหลังปิดยอด (2–300 ตัวอักษร)' })
      return
    }
    if (r) p.reason = r
    busyRef.current = true
    setBusy(true)
    setMsg(null)
    try {
      const res = await seatRpc(sb, 'seat_env_update', { p })
      if (!res.ok) {
        if (!res.answered) {
          sentRef.current = p
          setMsg({ tone: 'warn', text: UNSURE_MSG })
          void book.sync()
          return
        }
        const text = seatErrorText(res.error)
        setConflict(isEnvConflict(text))
        setMsg({ tone: 'err', text })
        return
      }
      sentRef.current = null
      const w = parseEnvWriteResult(res.data)
      if (!w) { void book.sync(); onDone(`แก้ไขซองเลขที่ ${base.no} แล้ว`); return }
      book.applyEnvelope(w.envelope, w.totals)
      if (!w.changed) { setMsg({ tone: 'info', text: 'ไม่มีอะไรเปลี่ยน' }); return }
      onDone(`แก้ไขซองเลขที่ ${base.no} แล้ว`)
    } finally {
      busyRef.current = false
      setBusy(false)
    }
  }

  return (
    <DialogShell
      title={`แก้ไขซองเลขที่ ${base.no}`}
      subtitle={base.edit_count > 0 ? `แก้ไขแล้ว ${base.edit_count} ครั้ง` : undefined}
      icon={<Pencil {...ICON_SM} />}
      busy={busy}
      wide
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
              <button type="button" className="btn-secondary" onClick={onClose} disabled={busy}>ยกเลิก</button>
            )}
            <button type="button" className="btn-primary" onClick={() => void submit()} disabled={busy}>
              {busy ? <Loader2 {...ICON_SM} className="animate-spin" /> : <Save {...ICON_SM} />}
              บันทึกการแก้ไข
            </button>
          </div>
        </>
      }
    >
      {stale && (
        <p role="alert" className="alert-warn">
          <AlertTriangle {...ICON_SM} />
          <span>ซองนี้ถูกแก้จากเครื่องอื่นระหว่างที่เปิดหน้าต่างนี้ — กด “โหลดล่าสุด” แล้วเปิดแก้ใหม่ (กดบันทึกตอนนี้ ระบบจะไม่ยอมเขียนทับ)</span>
        </p>
      )}
      <div>
        <label htmlFor="env-edit-name" className="field-label">ผู้ให้ซอง *</label>
        <input
          id="env-edit-name"
          className="input"
          value={name}
          maxLength={ENV_LIMITS.giverMax}
          autoComplete="off"
          disabled={busy}
          onChange={e => { setName(e.target.value); setNameTouched(true) }}
        />
        <div className="mt-2 flex flex-wrap items-center gap-2 text-sm">
          {partyId ? (
            <>
              <span className="chip bg-brand-50 text-brand-800">ในรายชื่อแขก{linkedParty ? `: ${linkedParty.name}` : ''}</span>
              <button type="button" className="btn-ghost" disabled={busy} onClick={() => setPartyId(null)}>
                <Link2Off {...ICON_SM} />
                ไม่เชื่อม
              </button>
            </>
          ) : (
            <span className="text-gray-600">ไม่ได้เชื่อมกับรายชื่อแขก</span>
          )}
          {!linking && (
            <button type="button" className="btn-ghost" disabled={busy} onClick={() => setLinking(true)}>
              เชื่อมกับรายชื่อแขก
            </button>
          )}
        </div>
        {linking && (
          <div className="mt-2">
            <GiverPicker
              parties={idx.parties}
              words={idx.words}
              tableCodes={idx.tableCodes}
              value={null}
              onPick={pickParty}
              query={linkQuery}
              onQuery={setLinkQuery}
              disabled={busy}
              label="ค้นหาแขกเพื่อเชื่อม"
              compact
            />
          </div>
        )}
      </div>
      <EnvSeg label="ฝ่าย" value={side} options={SIDE_OPTIONS} onChange={setSide} disabled={busy} />
      <AmountField id="env-edit-amount" value={amountText} onChange={setAmountText} compact disabled={busy} onEnter={() => void submit()} />
      <EnvSeg label="วิธีรับ" value={method} options={METHOD_OPTIONS} onChange={setMethod} disabled={busy} />
      <div>
        <label htmlFor="env-edit-note" className="field-label">หมายเหตุ</label>
        <input id="env-edit-note" className="input" value={note} maxLength={ENV_LIMITS.noteMax} disabled={busy} onChange={e => setNote(e.target.value)} />
      </div>
      <div>
        <label htmlFor="env-edit-reason" className="field-label">{needReason ? 'เหตุผล *' : 'เหตุผล (ไม่บังคับ)'}</label>
        <input
          id="env-edit-reason"
          className="input"
          value={reason}
          maxLength={ENV_LIMITS.reasonMax}
          disabled={busy}
          placeholder={needReason ? 'นับเงินปิดยอดแล้ว — ต้องบอกเหตุผลที่แก้ยอด/วิธีรับ/ฝ่าย' : 'เช่น สะกดชื่อผิด'}
          onChange={e => setReason(e.target.value)}
        />
      </div>
    </DialogShell>
  )
}

function sameAmount(a: number | null, b: number | null): boolean {
  if (a === null || b === null) return a === b
  return Math.abs(envRound2(a) - envRound2(b)) < 0.005
}
