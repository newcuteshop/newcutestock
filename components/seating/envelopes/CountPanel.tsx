'use client'
// ===== นับเงินปิดยอด (ผู้จัดการ / พนักงานเมื่อผู้จัดการเปิดให้เห็นยอดทั้งหมด) =====
// เทียบเงินสดที่นับได้จริงกับยอด "เงินสดในซอง" ที่บันทึกไว้ (ไม่รวมโอน/อื่นๆ และซองที่ยกเลิก)
// ตัวเลขก่อนบันทึกใช้สูตรเดียวกับฐานข้อมูล (envCountPreview) — ฐานข้อมูลคิดซ้ำตอนบันทึกเสมอ ; บันทึกแล้วแก้ไม่ได้ (นับใหม่ = ครั้งใหม่)
import { useMemo, useRef, useState } from 'react'
import clsx from 'clsx'
import { AlertTriangle, Calculator, Loader2, Printer } from 'lucide-react'
import { ICON_SM } from '@/components/theme/icons'
import { DialogMessage } from '@/components/rental/booking/DialogShell'
import { createClient } from '@/lib/supabase/client'
import { newUuid } from '@/lib/products'
import { formatThaiDateTime } from '@/lib/format'
import { SIDE_LABEL, type SeatSide } from '@/lib/seating'
import {
  ENV_LIMITS, envBaht, envCountPreview, envDiff, envRecordedCash, parseEnvCountResult,
  type EnvDiffState, type SeatEnvCount, type SeatEnvCountMode,
} from '@/lib/seatingEnvelopes'
import { UNSURE_MSG, seatErrorText, seatRpc } from '@/components/seating/rpc'
import { useSeatEvent } from '@/components/seating/store/EventStore'
import type { EnvBookState } from './useEnvelopeBook'
import AmountField from './AmountField'
import { ENV_SIDES, EnvSeg, readAmount } from './envUi'

const MODE_OPTIONS: readonly { v: SeatEnvCountMode; t: string }[] = [
  { v: 'sides', t: 'แยกฝ่าย' },
  { v: 'total', t: 'รวมกล่องเดียว' },
]
const COUNTED_MAX = ENV_LIMITS.countedMax

export function diffClass(state: EnvDiffState): string {
  return state === 'match' ? 'text-green-800' : state === 'over' ? 'text-amber-800' : 'text-red-700'
}

export default function CountPanel({ book, onPrint, onDone }: { book: EnvBookState; onPrint(): void; onDone(text: string): void }) {
  const sb = useMemo(() => createClient(), [])
  const { event } = useSeatEvent()
  const readOnly = !event || event.archived || !!event.purged_at
  const clientId = useRef(newUuid())
  const busyRef = useRef(false)
  const [busy, setBusy] = useState(false)
  const [mode, setMode] = useState<SeatEnvCountMode>('sides')
  const [texts, setTexts] = useState<Record<SeatSide | 'total', string>>({ groom: '', bride: '', both: '', total: '' })
  const [witnesses, setWitnesses] = useState('')
  const [note, setNote] = useState('')
  const [msg, setMsg] = useState<{ tone: 'err' | 'warn'; text: string } | null>(null)

  const totals = book.totals
  const rec = totals ? envRecordedCash(totals) : null
  const reads = {
    groom: readAmount(texts.groom, COUNTED_MAX, 'เงินที่นับได้ ฝ่ายเจ้าบ่าว '),
    bride: readAmount(texts.bride, COUNTED_MAX, 'เงินที่นับได้ ฝ่ายเจ้าสาว '),
    both: readAmount(texts.both, COUNTED_MAX, 'เงินที่นับได้ ทั้งสองฝ่าย '),
    total: readAmount(texts.total, COUNTED_MAX, 'เงินที่นับได้ทั้งหมด '),
  }
  // ช่องนับ: ว่าง = ไม่ได้นับฝ่ายนี้ / 0 = นับได้ 0 บาท (ต่างจากยอดซองที่ 0 = ไม่ระบุยอด)
  const countedOf = (k: SeatSide | 'total'): number | null => (reads[k].empty || reads[k].error ? null : reads[k].value ?? 0)
  const counted = { groom: countedOf('groom'), bride: countedOf('bride'), both: countedOf('both'), total: countedOf('total') }
  const inputError = mode === 'total' ? reads.total.error : reads.groom.error ?? reads.bride.error ?? reads.both.error
  const preview = totals ? envCountPreview(mode, counted, totals) : null
  const ready = !!preview?.ready && !inputError && !readOnly

  async function save() {
    if (busyRef.current || !event || !ready) return
    busyRef.current = true
    setBusy(true)
    setMsg(null)
    const p: Record<string, unknown> = {
      client_id: clientId.current, mode,
      witnesses: witnesses.trim() || null, note: note.trim() || null,
    }
    if (mode === 'total') p.counted_total = counted.total
    else for (const s of ENV_SIDES) p[`counted_${s}`] = counted[s]
    try {
      const res = await seatRpc(sb, 'seat_env_save_count', { p_event_id: event.id, p })
      if (!res.ok) {
        if (res.answered) setMsg({ tone: 'err', text: seatErrorText(res.error) })
        else {
          setMsg({ tone: 'warn', text: UNSURE_MSG })
          void book.sync()
        }
        return
      }
      const r = parseEnvCountResult(res.data)
      if (!r) { setMsg({ tone: 'warn', text: UNSURE_MSG }); void book.sync(); return }
      clientId.current = newUuid()
      book.applyCount(r.count, r.totals)
      const n = book.counts.some(c => c.id === r.count.id) ? book.counts.length : book.counts.length + 1
      setTexts({ groom: '', bride: '', both: '', total: '' })
      setWitnesses('')
      setNote('')
      onDone(r.already_saved ? 'บันทึกผลการนับไว้แล้วจากการกดครั้งก่อน' : `บันทึกผลการนับแล้ว (ครั้งที่ ${n})`)
    } finally {
      busyRef.current = false
      setBusy(false)
    }
  }

  if (!totals || !rec) return <p className="empty-state">กำลังโหลด...</p>
  const noAmountCash = rec.total.no_amount

  return (
    <div className="space-y-4">
      <p className="text-sm text-gray-700">
        นับเงินสดในซองหลังจบงาน แล้วใส่ยอดที่นับได้ — ระบบเทียบกับยอด “เงินสดในซอง” ที่บันทึกไว้ (ไม่รวมโอน/อื่นๆ และซองที่ยกเลิก)
      </p>
      {readOnly && <p role="alert" className="alert-warn">งานนี้แก้ไขไม่ได้แล้ว — ดูผลการนับได้อย่างเดียว</p>}
      <div className="card space-y-4 p-4 sm:p-5">
        <EnvSeg label="แบบการนับ" value={mode} options={MODE_OPTIONS} onChange={setMode} disabled={busy || readOnly} />
        {noAmountCash > 0 && (
          <p className="alert-warn">
            <AlertTriangle {...ICON_SM} />
            <span>มีซองเงินสด {noAmountCash} ซองที่ยังไม่ใส่ยอด — ผลต่างจะรวมเงินในซองเหล่านี้ (ถ้าต้องการให้ตรงทีละซอง ใส่ยอดในแท็บ “ใส่ยอดตามเลข” ให้เสร็จก่อนบันทึกผลการนับ — หลังบันทึกแล้วพนักงานใส่ยอดเองไม่ได้)</span>
          </p>
        )}
        <div className="space-y-3">
          {(mode === 'sides' ? ENV_SIDES : (['total'] as const)).map(k => {
            const r = rec[k]
            const c = counted[k]
            const d = c === null ? null : envDiff(c, r.sum)
            const label = k === 'total' ? 'รวมทุกฝ่าย' : SIDE_LABEL[k]
            return (
              <div key={k} className="grid gap-2 rounded-lg border border-gray-200 p-3 sm:grid-cols-[1fr_minmax(0,14rem)] sm:items-start">
                <div className="min-w-0 space-y-0.5">
                  <p className="font-semibold text-gray-900">{label}</p>
                  <p className="text-sm text-gray-700">ในระบบ {envBaht(r.sum)} · {r.count} ซอง</p>
                  {r.no_amount > 0 && <p className="text-sm text-amber-800">ยังไม่ใส่ยอด {r.no_amount} ซอง</p>}
                  {d && <p className={clsx('text-sm font-semibold', diffClass(d.state))}>{d.text}</p>}
                </div>
                <AmountField
                  id={`env-count-${k}`}
                  label="นับได้จริง"
                  value={texts[k]}
                  onChange={v => setTexts(t => ({ ...t, [k]: v }))}
                  quick={false}
                  compact
                  disabled={busy || readOnly}
                  max={COUNTED_MAX}
                  errorLabel={k === 'total' ? 'เงินที่นับได้ทั้งหมด ' : `เงินที่นับได้ ${SIDE_LABEL[k]} `}
                  blankText={k === 'total' ? 'ยังไม่ได้ใส่' : 'ไม่ได้นับฝ่ายนี้'}
                  zeroText="฿0"
                />
              </div>
            )
          })}
        </div>
        {preview && preview.ready && (
          <div className="rounded-lg bg-gray-50 p-3 text-sm">
            <p className="text-gray-800">นับได้ {envBaht(preview.counted_total)} · ในระบบ {envBaht(preview.recorded_total)}</p>
            <p className={clsx('text-base font-bold', diffClass(preview.state))}>{preview.text}</p>
          </div>
        )}
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label htmlFor="env-count-w" className="field-label">ผู้นับเงิน/พยาน</label>
            <input
              id="env-count-w"
              className="input"
              value={witnesses}
              maxLength={ENV_LIMITS.witnessesMax}
              placeholder="เช่น แม่เจ้าบ่าว, น้าเจ้าสาว"
              disabled={busy || readOnly}
              onChange={e => setWitnesses(e.target.value)}
            />
          </div>
          <div>
            <label htmlFor="env-count-note" className="field-label">หมายเหตุ</label>
            <input
              id="env-count-note"
              className="input"
              value={note}
              maxLength={ENV_LIMITS.countNoteMax}
              disabled={busy || readOnly}
              onChange={e => setNote(e.target.value)}
            />
          </div>
        </div>
        <DialogMessage tone={msg?.tone ?? 'err'} text={msg?.text ?? (inputError ?? '')} />
        {/* 11/12/2569: บันทึกผลการนับ = ปิดยอด → ฐานข้อมูลล็อกพนักงาน (seat_env_check_editor) บอกก่อนกด */}
        {!readOnly && (
          <p className="text-sm text-amber-800">
            หลังบันทึกผลการนับ พนักงานจะแก้ไข/ยกเลิก/ใส่ยอดซองที่ตัวเองบันทึกไม่ได้อีก — ทำได้เฉพาะผู้จัดการ
          </p>
        )}
        <button type="button" className="btn-primary h-12 w-full sm:w-auto" disabled={busy || !ready} onClick={() => void save()}>
          {busy ? <Loader2 {...ICON_SM} className="animate-spin" /> : <Calculator {...ICON_SM} />}
          บันทึกผลการนับ
        </button>
      </div>

      <section className="space-y-2" aria-label="ประวัติการนับเงิน">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="section-title">ประวัติการนับเงิน</h3>
          <button type="button" className="btn-secondary" onClick={onPrint}>
            <Printer {...ICON_SM} />
            พิมพ์สรุปให้บ่าวสาว
          </button>
        </div>
        {book.counts.length === 0 ? (
          <p className="text-sm text-gray-600">ยังไม่เคยนับเงินปิดยอด</p>
        ) : (
          <ul className="space-y-2">
            {book.counts.map((c, i) => <CountRow key={c.id} c={c} latest={i === 0} />)}
          </ul>
        )}
      </section>
    </div>
  )
}

/** ยอดที่นับได้ของฝ่ายนี้ (null = ไม่ได้นับฝ่ายนี้) */
export function sideCounted(c: SeatEnvCount, s: SeatSide): number | null {
  return s === 'groom' ? c.counted_groom : s === 'bride' ? c.counted_bride : c.counted_both
}

function CountRow({ c, latest }: { c: SeatEnvCount; latest: boolean }) {
  const d = envDiff(c.counted_total, c.recorded_total)
  return (
    <li className="card space-y-1 p-3 text-sm">
      <p className="flex flex-wrap items-center gap-2 text-gray-800">
        {latest && <span className="chip bg-brand-50 text-brand-800">ล่าสุด</span>}
        <span>{formatThaiDateTime(c.created_at)}</span>
        <span>· โดย {c.counted_by_name ?? '-'}</span>
        <span>· {c.mode === 'sides' ? 'แยกฝ่าย' : 'รวมกล่องเดียว'}</span>
      </p>
      <p className="text-gray-900">
        นับได้ {envBaht(c.counted_total)} · ในระบบ {envBaht(c.recorded_total)} · <span className={clsx('font-semibold', diffClass(d.state))}>{d.text}</span>
      </p>
      {c.mode === 'sides' && (
        <p className="text-gray-700">
          {ENV_SIDES.filter(s => sideCounted(c, s) !== null)
            .map(s => `${SIDE_LABEL[s]} นับได้ ${envBaht(sideCounted(c, s))} / ในระบบ ${envBaht(c.recorded[s].sum)}`)
            .join(' · ')}
        </p>
      )}
      {c.witnesses && <p className="text-gray-700 break-words">พยาน: {c.witnesses}</p>}
      {c.note && <p className="text-gray-700 break-words">หมายเหตุ: {c.note}</p>}
    </li>
  )
}
