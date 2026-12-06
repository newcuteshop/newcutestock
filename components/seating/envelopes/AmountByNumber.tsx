'use client'
// ===== ใส่ยอดตามเลขซอง (ทีมนับเงินหลังงาน — ที่โต๊ะเขียนแค่ชื่อกับเลข แล้วครอบครัวเปิดซองทีหลัง) =====
// พิมพ์เลขซอง → Enter → พิมพ์ยอด → Enter = บันทึก แล้วกลับไปช่องเลขซองทันที (ไม่ต้องใช้เมาส์)
// หลังนับเงินปิดยอดแล้ว แก้ยอด/วิธีรับต้องมีเหตุผล ; พนักงานแก้ได้เฉพาะซองที่ตัวเองบันทึกก่อนปิดยอด
import { useEffect, useMemo, useRef, useState } from 'react'
import { Loader2, Save } from 'lucide-react'
import { ICON_SM } from '@/components/theme/icons'
import { DialogMessage } from '@/components/rental/booking/DialogShell'
import { createClient } from '@/lib/supabase/client'
import { formatThaiTime } from '@/lib/format'
import { SIDE_LABEL } from '@/lib/seating'
import {
  ENV_LIMITS, ENV_METHOD_LABEL, envBaht, envRecordedCash, envRound2, envTotalsOf, parseEnvWriteResult,
  type SeatEnvMethod,
} from '@/lib/seatingEnvelopes'
import { UNSURE_MSG, seatErrorText, seatRpc } from '@/components/seating/rpc'
import { useSeatEvent } from '@/components/seating/store/EventStore'
import type { EnvBookState } from './useEnvelopeBook'
import AmountField from './AmountField'
import { EnvSeg, METHOD_OPTIONS, amountInputText, canEditEnvelope, isEnvConflict, readAmount } from './envUi'

export default function AmountByNumber({ book }: { book: EnvBookState }) {
  const sb = useMemo(() => createClient(), [])
  const { event } = useSeatEvent()
  const readOnly = !event || event.archived || !!event.purged_at
  const noRef = useRef<HTMLInputElement>(null)
  const amountRef = useRef<HTMLInputElement>(null)
  const busyRef = useRef(false)
  const [busy, setBusy] = useState(false)
  const [noText, setNoText] = useState('')
  const [currentNo, setCurrentNo] = useState<number | null>(null)
  const [lookupMsg, setLookupMsg] = useState<string | null>(null)
  const [amountText, setAmountText] = useState('')
  const [method, setMethod] = useState<SeatEnvMethod>('cash')
  const [reason, setReason] = useState('')
  const [msg, setMsg] = useState<{ tone: 'err' | 'warn'; text: string } | null>(null)
  const [log, setLog] = useState<string[]>([])
  const wantFocusRef = useRef(false)
  const [focusTick, setFocusTick] = useState(0)

  // กลับไปช่องเลขซองหลัง React วาดใหม่และช่องไม่ถูกปิดแล้ว (setTimeout หลังบันทึกจะโฟกัสตอนช่องยังถูกปิดอยู่ → หลุดไปที่ body)
  useEffect(() => {
    if (!wantFocusRef.current || busy) return
    const input = noRef.current
    if (!input || input.disabled) return
    wantFocusRef.current = false
    input.focus()
  }, [focusTick, busy])

  const env = currentNo !== null ? book.byNo.get(currentNo) ?? null : null
  const lastCountAt = book.totals?.last_count_at ?? null
  const editable = !!env && !readOnly && canEditEnvelope(book.view, env, lastCountAt)
  const amount = readAmount(amountText)
  const changed = !!env && ((!amount.error && !sameAmount(amount.value, env.amount)) || method !== env.method)
  const needReason = !!lastCountAt && changed

  function lookup() {
    const raw = noText.trim().replace(/^#/, '')
    setMsg(null)
    if (!/^\d{1,5}$/.test(raw)) {
      setCurrentNo(null)
      setLookupMsg('กรุณาพิมพ์เลขซองเป็นตัวเลข')
      return
    }
    const n = Number(raw)
    const e = book.byNo.get(n)
    if (!e) {
      setCurrentNo(null)
      setLookupMsg(`ไม่พบซองเลขที่ ${n}${book.view === 'own' ? ' หรือไม่ใช่ซองที่คุณบันทึก' : ''}`)
      return
    }
    if (e.voided) {
      setCurrentNo(null)
      setLookupMsg(`ซองเลขที่ ${n} ถูกยกเลิกแล้ว`)
      return
    }
    setLookupMsg(null)
    setCurrentNo(n)
    setAmountText(amountInputText(e.amount))
    setMethod(e.method)
    setReason('')
    window.setTimeout(() => { amountRef.current?.focus(); amountRef.current?.select() }, 0)
  }

  function nextNumber() {
    setCurrentNo(null)
    setNoText('')
    setAmountText('')
    setReason('')
    wantFocusRef.current = true
    setFocusTick(t => t + 1)
  }

  async function save() {
    if (busyRef.current || !env || !editable) return
    if (amount.error) { setMsg({ tone: 'err', text: amount.error }); return }
    if (!changed) { setMsg(null); setLog(l => [`เลข ${env.no} · ${env.giver_name} · ไม่มีอะไรเปลี่ยน`, ...l].slice(0, 10)); nextNumber(); return }
    const r = reason.trim()
    if (needReason && (r.length < ENV_LIMITS.reasonMin || r.length > ENV_LIMITS.reasonMax)) {
      setMsg({ tone: 'err', text: 'กรุณาระบุเหตุผลที่แก้ยอดหลังปิดยอด (2–300 ตัวอักษร)' })
      return
    }
    const p: Record<string, unknown> = { id: env.id, updated_at: env.updated_at }
    if (!sameAmount(amount.value, env.amount)) p.amount = amount.value
    if (method !== env.method) p.method = method
    if (r) p.reason = r
    busyRef.current = true
    setBusy(true)
    setMsg(null)
    try {
      const res = await seatRpc(sb, 'seat_env_update', { p })
      if (!res.ok) {
        if (!res.answered) {
          setMsg({ tone: 'warn', text: UNSURE_MSG })
          void book.sync()
          return
        }
        const text = seatErrorText(res.error)
        if (isEnvConflict(text)) {
          await book.sync()
          setMsg({ tone: 'err', text: 'ซองนี้ถูกแก้จากเครื่องอื่น — โหลดล่าสุดแล้ว ลองอีกครั้ง' })
          return
        }
        setMsg({ tone: 'err', text })
        return
      }
      const w = parseEnvWriteResult(res.data)
      if (w) book.applyEnvelope(w.envelope, w.totals)
      else void book.sync()
      const saved = w?.envelope ?? env
      setLog(l => [`เลข ${saved.no} · ${saved.giver_name} · ${envBaht(saved.amount)} · บันทึกแล้ว ${formatThaiTime(new Date())}`, ...l].slice(0, 10))
      nextNumber()
    } finally {
      busyRef.current = false
      setBusy(false)
    }
  }

  // ความคืบหน้า: ผู้จัดการ/เห็นทั้งหมด = จากยอดรวมของงาน ; เห็นของตัวเอง = จากซองที่ตัวเองบันทึก
  const progress = useMemo(() => {
    const t = book.view === 'own' ? envTotalsOf(book.envelopes) : book.totals
    if (!t) return null
    const cash = envRecordedCash(t).total
    return { done: cash.count - cash.no_amount, all: cash.count, sum: cash.sum }
  }, [book.view, book.envelopes, book.totals])

  return (
    <div className="max-w-xl space-y-4">
      {progress && (
        <p className="text-sm text-gray-700">
          ใส่ยอดแล้ว {progress.done.toLocaleString('en-US')}/{progress.all.toLocaleString('en-US')} ซองเงินสด · รวม {envBaht(progress.sum)}
          {book.view === 'own' ? ' (เฉพาะซองที่คุณบันทึก)' : ''}
        </p>
      )}
      <div className="card space-y-4 p-4 sm:p-5">
        <div>
          <label htmlFor="env-by-no" className="field-label">เลขซอง</label>
          <input
            id="env-by-no"
            ref={noRef}
            className="input h-14 !text-2xl font-bold tabular-nums"
            inputMode="numeric"
            enterKeyHint="go"
            autoComplete="off"
            autoFocus
            value={noText}
            maxLength={6}
            placeholder="เช่น 12"
            disabled={busy}
            onChange={e => setNoText(e.target.value)}
            onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); lookup() } }}
          />
          {lookupMsg && <p role="alert" className="mt-1 text-sm font-medium text-red-700">{lookupMsg}</p>}
        </div>

        {env && (
          <div className="space-y-4 border-t border-gray-200 pt-4">
            <div>
              <p className="text-lg font-semibold text-gray-900 break-words">#{env.no} · {env.giver_name}</p>
              <p className="text-sm text-gray-600">
                {SIDE_LABEL[env.side]} · {ENV_METHOD_LABEL[env.method]} · {env.amount === null ? 'ยังไม่ใส่ยอด' : `มียอดแล้ว ${envBaht(env.amount)}${editable ? ' — พิมพ์ยอดใหม่เพื่อแก้' : ''}`}
              </p>
            </div>
            {editable ? (
              <>
                <AmountField id="env-by-no-amount" value={amountText} onChange={setAmountText} onEnter={() => void save()} inputRef={amountRef} disabled={busy} quick={false} />
                <EnvSeg label="วิธีรับ" value={method} options={METHOD_OPTIONS} onChange={setMethod} disabled={busy} />
                {needReason && (
                  <div>
                    <label htmlFor="env-by-no-reason" className="field-label">เหตุผล *</label>
                    <input
                      id="env-by-no-reason"
                      className="input"
                      value={reason}
                      maxLength={ENV_LIMITS.reasonMax}
                      placeholder="นับเงินปิดยอดแล้ว — เช่น เปิดซองแล้วนับได้ 490"
                      disabled={busy}
                      onChange={e => setReason(e.target.value)}
                      onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); void save() } }}
                    />
                  </div>
                )}
                <DialogMessage tone={msg?.tone ?? 'err'} text={msg?.text ?? ''} />
                <div className="flex flex-col gap-2 sm:flex-row">
                  <button type="button" className="btn-primary h-12 sm:flex-1" onClick={() => void save()} disabled={busy}>
                    {busy ? <Loader2 {...ICON_SM} className="animate-spin" /> : <Save {...ICON_SM} />}
                    บันทึกยอด
                  </button>
                  <button type="button" className="btn-secondary h-12" onClick={nextNumber} disabled={busy}>ซองถัดไป</button>
                </div>
              </>
            ) : (
              <p className="alert-warn">{readOnly ? 'งานนี้แก้ไขไม่ได้แล้ว (เก็บถาวร/ลบข้อมูลส่วนตัวแล้ว)' : 'ซองนี้แก้ได้เฉพาะผู้จัดการ'}</p>
            )}
          </div>
        )}
      </div>

      {log.length > 0 && (
        <section aria-label="ที่บันทึกล่าสุด" className="space-y-1">
          <h3 className="section-title">บันทึกล่าสุด</h3>
          <ul className="space-y-1 text-sm text-gray-800" aria-live="polite">
            {log.map((t, i) => <li key={`${i}-${t}`} className="break-words">{t}</li>)}
          </ul>
        </section>
      )}
    </div>
  )
}

function sameAmount(a: number | null, b: number | null): boolean {
  if (a === null || b === null) return a === b
  return Math.abs(envRound2(a) - envRound2(b)) < 0.005
}
