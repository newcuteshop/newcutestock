'use client'
// ===== ร้านผังงานแต่ง: ฟอร์มรับซองที่โต๊ะลงทะเบียน (แท็บ "ซอง" และโหมด "รับซอง" ในแท็บหน้างาน) =====
// ลำดับ: ผู้ให้ซอง → ฝ่าย → ยอด (ไม่ใส่ก็ได้) → วิธีรับ → หมายเหตุ → บันทึก ; Enter ในช่องยอด/หมายเหตุ = บันทึก
// - เลขซองมาจากฐานข้อมูลเท่านั้น (ไม่เดาเลขถัดไป) — บันทึกสำเร็จแล้วแสดงเลขตัวใหญ่ให้เขียนบนซอง
// - client_id เดิมทุกครั้งจนกว่าเซิร์ฟเวอร์ยืนยัน (เน็ตหลุดแล้วกดซ้ำ = ได้ซองเดิมเลขเดิม ไม่เกิดซองซ้ำ)
// - เลขซองล่าสุดอยู่เหนือฟอร์ม (จอแคบ) / ข้างฟอร์ม (จอกว้าง) — บันทึกแล้วเห็นเลขทันทีโดยไม่ต้องเลื่อนจอ
// - โฟกัสกลับช่องชื่อหลัง React วาดฟอร์มใหม่เสร็จ (useEffect) ไม่ใช่ setTimeout — ตอนนั้นช่องยังถูกปิด/ยังเป็นชิปชื่ออยู่
import { useEffect, useMemo, useRef, useState } from 'react'
import { AlertTriangle, Ban, Loader2, Mail, Pencil, Plus } from 'lucide-react'
import { ICON_SM } from '@/components/theme/icons'
import PageToast, { useToast } from '@/components/wedding/settings/PageToast'
import { DialogMessage } from '@/components/rental/booking/DialogShell'
import { createClient } from '@/lib/supabase/client'
import { newUuid } from '@/lib/products'
import { SIDE_LABEL, type SeatSide } from '@/lib/seating'
import {
  ENV_LIMITS, ENV_METHOD_LABEL, envBaht, envRound2, parseEnvRecordResult,
  type SeatEnvMethod, type SeatEnvRecordResult, type SeatEnvelope,
} from '@/lib/seatingEnvelopes'
import { UNSURE_MSG, seatErrorText, seatRpc } from '@/components/seating/rpc'
import { useSeatEvent } from '@/components/seating/store/EventStore'
import { readDeskName, saveDeskName } from '@/components/seating/onsite/onsiteModel'
import type { EnvBookState } from './useEnvelopeBook'
import AmountField from './AmountField'
import GiverPicker, { useGiverIndex, type GiverValue } from './GiverPicker'
import EditEnvelopeDialog from './EditEnvelopeDialog'
import VoidEnvelopeDialog from './VoidEnvelopeDialog'
import {
  EnvSeg, METHOD_OPTIONS, SIDE_OPTIONS, canEditEnvelope, envFormIsPending, readAmount, readLastSide, saveLastSide,
  type EnvPendingSave,
} from './envUi'

interface LastSaved { result: SeatEnvRecordResult; fromRetry: boolean }

export default function EnvelopeDesk({ book, compact = false }: { book: EnvBookState; compact?: boolean }) {
  const sb = useMemo(() => createClient(), [])
  const { event } = useSeatEvent()
  const idx = useGiverIndex()
  const readOnly = !event || event.archived || !!event.purged_at
  const giverRef = useRef<HTMLInputElement>(null)
  const amountRef = useRef<HTMLInputElement>(null)
  const lastRef = useRef<HTMLDivElement>(null)
  const wantFocusRef = useRef(false)
  const [focusTick, setFocusTick] = useState(0)
  const clientId = useRef(newUuid())
  // client_id ของคำขอที่ไม่รู้ผล (รอดูจากข้อมูลที่อัปเดตมา)
  const pendingRef = useRef<string | null>(null)
  const busyRef = useRef(false)
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState<{ tone: 'err' | 'warn'; text: string } | null>(null)
  const [giver, setGiver] = useState<GiverValue | null>(null)
  const [query, setQuery] = useState('')
  const [side, setSide] = useState<SeatSide>('both')
  const [amountText, setAmountText] = useState('')
  const [method, setMethod] = useState<SeatEnvMethod>('cash')
  const [noteOpen, setNoteOpen] = useState(false)
  const [note, setNote] = useState('')
  const [desk, setDesk] = useState('')
  const [deskEdit, setDeskEdit] = useState(false)
  const [last, setLast] = useState<LastSaved | null>(null)
  const [editId, setEditId] = useState<string | null>(null)
  const [voidId, setVoidId] = useState<string | null>(null)
  const [toast, setToast] = useToast()

  // ค่าในเครื่อง (localStorage) อ่านหลัง mount — ไม่ให้ HTML ฝั่งเซิร์ฟเวอร์ไม่ตรงกัน
  useEffect(() => {
    setSide(readLastSide())
    setDesk(readDeskName())
  }, [])

  // ผลไม่แน่ชัดครั้งก่อน: ข้อมูลที่อัปเดตมามีซองของ client_id นั้น = บันทึกสำเร็จแล้ว
  // 11/12/2569: ล้างฟอร์มเฉพาะเมื่อฟอร์มยังเป็นซองเดิม — กด "เปลี่ยน" แล้วพิมพ์ซองถัดไปอยู่ = เก็บที่พิมพ์ไว้ แค่บอกเลขของซองก่อน
  //   กำลังส่งอยู่ (กดซ้ำด้วย client_id เดิม) = ให้ผลตอบกลับจัดการเอง
  //   11/12/2569: เทียบฟอร์มกับ "ซองที่ฐานข้อมูลบันทึกไว้จริง" (hit) ไม่ใช่ซองที่กดส่งล่าสุด — client_id เดิมถูกใช้ซ้ำได้
  //   (ไม่รู้ผล → ไปซองถัดไป → กดบันทึก → ไม่รู้ผลอีก) ฐานข้อมูลคืนแต่ซองแรกของ client_id นั้น → ซองที่พิมพ์อยู่ยังไม่ถูกบันทึก ห้ามล้าง
  useEffect(() => {
    const pending = pendingRef.current
    if (!pending || busyRef.current) return
    const hit = book.envelopes.find(e => e.client_id === pending)
    if (!hit) return
    pendingRef.current = null
    clientId.current = newUuid()
    setLast({ result: { envelope: hit, already_saved: true, same_giver_nos: [], totals: null }, fromRetry: true })
    const saved: EnvPendingSave = {
      cid: pending, partyId: hit.party_id, giverName: hit.party_id ? null : hit.giver_name, amount: hit.amount,
    }
    if (envFormIsPending(saved, giver, amountText)) {
      setMsg(null)
      resetForm(hit.side)
    } else {
      setMsg({ tone: 'warn', text: `ซองที่กดก่อนหน้านี้ (${hit.giver_name}) บันทึกแล้ว เลขที่ ${hit.no} — ข้อมูลในฟอร์มตอนนี้ยังไม่ถูกบันทึก ตรวจแล้วกดบันทึกซอง` })
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [book.envelopes, busy])

  function resetForm(nextSide: SeatSide) {
    setGiver(null)
    setQuery('')
    setAmountText('')
    setMethod('cash')
    setNote('')
    setNoteOpen(false)
    setSide(nextSide)
    wantFocusRef.current = true
    setFocusTick(t => t + 1)
  }

  // หลังบันทึก: รอให้ช่องชื่อกลับมา (ไม่ใช่ชิป และไม่ถูกปิดระหว่างบันทึก) แล้วค่อยโฟกัส
  // เลื่อนจอให้เห็นเลขซองล่าสุด (อยู่เหนือช่องชื่อ) แล้วให้ช่องชื่ออยู่ในจอด้วย — โฟกัสแบบไม่เลื่อนจอเอง
  useEffect(() => {
    if (!wantFocusRef.current || busy || giver) return
    const input = giverRef.current
    if (!input || input.disabled) return
    wantFocusRef.current = false
    input.focus({ preventScroll: true })
    lastRef.current?.scrollIntoView({ block: 'nearest' })
    input.scrollIntoView({ block: 'nearest' })
  }, [focusTick, busy, giver])

  function pick(v: GiverValue | null) {
    setGiver(v)
    if (v) {
      setSide(v.party ? v.party.side : readLastSide())
      window.setTimeout(() => amountRef.current?.focus(), 0)
    }
  }

  async function submit() {
    if (busyRef.current || readOnly || !event) return
    if (!giver) {
      // พิมพ์ชื่อ/ยอดแล้ว = มีคำบอกเหนือปุ่มอยู่แล้ว ไม่ขึ้นซ้ำสองข้อความ
      setMsg(query.trim() || amountText ? null : { tone: 'err', text: 'กรุณาใส่ชื่อผู้ให้ซอง' })
      giverRef.current?.focus()
      return
    }
    const amount = readAmount(amountText)
    if (amount.error) {
      setMsg({ tone: 'err', text: amount.error })
      amountRef.current?.focus()
      return
    }
    busyRef.current = true
    setBusy(true)
    setMsg(null)
    saveDeskName(desk)
    const p: Record<string, unknown> = {
      client_id: clientId.current, side, method, amount: amount.value,
      note: note.trim() ? note.trim().slice(0, ENV_LIMITS.noteMax) : null,
      desk: desk.trim() ? desk.trim().slice(0, ENV_LIMITS.deskMax) : null,
    }
    if (giver.party) p.party_id = giver.party.id
    else p.giver_name = giver.name.slice(0, ENV_LIMITS.giverMax)
    // จำ client_id ที่ส่งไป (ผลไม่แน่ชัด → ข้อมูลอัปเดตมาแล้วเทียบซองที่บันทึกจริงกับฟอร์มตอนนั้น)
    const sentCid = clientId.current
    try {
      const res = await seatRpc(sb, 'seat_env_record', { p_event_id: event.id, p })
      if (!res.ok) {
        if (res.answered) setMsg({ tone: 'err', text: seatErrorText(res.error) })
        else {
          pendingRef.current = sentCid
          setMsg({ tone: 'warn', text: UNSURE_MSG })
          void book.sync()
        }
        return
      }
      const r = parseEnvRecordResult(res.data)
      if (!r) {
        pendingRef.current = sentCid
        setMsg({ tone: 'warn', text: UNSURE_MSG })
        void book.sync()
        return
      }
      pendingRef.current = null
      clientId.current = newUuid()
      book.applyEnvelope(r.envelope, r.totals)
      saveLastSide(r.envelope.side)
      setLast({ result: r, fromRetry: r.already_saved })
      // กดซ้ำหลังเน็ตหลุดแต่ฟอร์มถูกแก้เป็นซองอื่นแล้ว → เก็บฟอร์มไว้ให้ตรวจแล้วบันทึกใหม่ (ไม่ทิ้งข้อมูลที่พิมพ์)
      const differs = r.already_saved && (
        (giver.party ? r.envelope.party_id !== giver.party.id : r.envelope.giver_name !== giver.name.slice(0, ENV_LIMITS.giverMax))
        || !sameMoney(r.envelope.amount, amount.value))
      if (differs) {
        setMsg({ tone: 'warn', text: `ซองที่กดครั้งก่อนบันทึกไว้แล้ว (เลขที่ ${r.envelope.no}) — ข้อมูลในฟอร์มตอนนี้ยังไม่ถูกบันทึก ตรวจแล้วกดบันทึกอีกครั้งถ้าเป็นซองใหม่` })
        return
      }
      resetForm(r.envelope.side)
    } finally {
      busyRef.current = false
      setBusy(false)
    }
  }

  const mine = useMemo(() => book.envelopes.filter(e => e.mine), [book.envelopes])
  const recentMine = mine.slice(0, 5)
  const mineLive = mine.filter(e => !e.voided)
  const mineSum = envRound2(mineLive.reduce((s, e) => s + (e.amount ?? 0), 0))
  const lastCountAt = book.totals?.last_count_at ?? null
  const lastEnv = last ? book.byId.get(last.result.envelope.id) ?? last.result.envelope : null
  const editEnv = editId ? book.byId.get(editId) ?? null : null
  const voidEnv = voidId ? book.byId.get(voidId) ?? null : null
  const loading = book.status === 'idle' || book.status === 'loading'

  return (
    <div className={compact ? 'mx-auto max-w-xl space-y-4 lg:max-w-5xl' : 'max-w-xl space-y-4 lg:max-w-5xl'}>
      {/* แท็บ "ซอง" แสดงแจ้งเตือนเก็บถาวร/ลบข้อมูลส่วนตัวไว้แล้วด้านบน — ที่นี่แสดงเฉพาะโหมดรับซองในแท็บหน้างาน */}
      {compact && readOnly && event && (
        <p role="alert" className="alert-warn">
          <AlertTriangle {...ICON_SM} />
          {event.purged_at ? 'ลบข้อมูลส่วนตัวของงานนี้ไปแล้ว — รับซองเพิ่มไม่ได้' : 'งานนี้ถูกเก็บถาวรแล้ว — ดูได้อย่างเดียว'}
        </p>
      )}

      <div className="grid gap-4 lg:grid-cols-2 lg:items-start lg:gap-6">
      <div className="flex flex-wrap items-center gap-2 text-sm text-gray-700 lg:col-start-1 lg:row-start-1">
        {deskEdit ? (
          <>
            <label htmlFor="env-desk" className="sr-only">ชื่อจุดรับซอง</label>
            <input
              id="env-desk"
              className="input h-11 max-w-[16rem]"
              value={desk}
              maxLength={ENV_LIMITS.deskMax}
              placeholder="เช่น โต๊ะซองฝั่งเจ้าบ่าว"
              onChange={e => setDesk(e.target.value)}
              onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); saveDeskName(desk); setDeskEdit(false) } }}
            />
            <button type="button" className="btn-secondary" onClick={() => { saveDeskName(desk); setDeskEdit(false) }}>ตกลง</button>
          </>
        ) : (
          <>
            <span>จุดรับซอง: <span className="font-medium text-gray-900">{desk.trim() || 'ไม่ได้ตั้งชื่อ'}</span></span>
            <button type="button" className="btn-ghost" onClick={() => setDeskEdit(true)} disabled={readOnly}>
              <Pencil {...ICON_SM} />
              แก้ชื่อจุด
            </button>
          </>
        )}
      </div>

      <div ref={lastRef} role="status" aria-live="polite" className="scroll-mt-2 lg:sticky lg:top-4 lg:col-start-2 lg:row-span-3 lg:row-start-1">
        {last && lastEnv ? (
          <LastPanel
            env={lastEnv}
            fromRetry={last.fromRetry}
            sameNos={last.result.same_giver_nos}
            canEdit={canEditEnvelope(book.view, lastEnv, lastCountAt) && !readOnly}
            countLocked={!!lastCountAt && book.view !== 'manager'}
            onEdit={() => setEditId(lastEnv.id)}
            onVoid={() => setVoidId(lastEnv.id)}
          />
        ) : (
          <p className="hidden rounded-lg border border-dashed border-gray-300 p-6 text-center text-sm text-gray-600 lg:block">
            บันทึกซองแล้ว เลขซองจะแสดงตรงนี้ — เขียนเลขนั้นบนซอง
          </p>
        )}
      </div>

      <form
        className="card space-y-4 p-4 sm:p-5 lg:col-start-1 lg:row-start-2"
        aria-label="บันทึกซอง"
        onSubmit={e => { e.preventDefault(); void submit() }}
      >
        <GiverPicker
          parties={idx.parties}
          words={idx.words}
          tableCodes={idx.tableCodes}
          value={giver}
          onPick={pick}
          query={query}
          onQuery={setQuery}
          disabled={busy || readOnly}
          inputRef={giverRef}
          compact={compact}
        />
        <EnvSeg label="ฝ่าย" value={side} options={SIDE_OPTIONS} onChange={setSide} disabled={busy || readOnly} big />
        <AmountField
          id="env-desk-amount"
          value={amountText}
          onChange={setAmountText}
          onEnter={() => void submit()}
          disabled={busy || readOnly}
          inputRef={amountRef}
        />
        <EnvSeg label="วิธีรับ" value={method} options={METHOD_OPTIONS} onChange={setMethod} disabled={busy || readOnly} />
        {noteOpen ? (
          <div>
            <label htmlFor="env-desk-note" className="field-label">หมายเหตุ</label>
            <input
              id="env-desk-note"
              className="input"
              value={note}
              maxLength={ENV_LIMITS.noteMax}
              enterKeyHint="done"
              placeholder="เช่น มีทอง 1 สลึง / ฝากมากับลูก"
              disabled={busy || readOnly}
              onChange={e => setNote(e.target.value)}
              onKeyDown={e => {
                if (e.key === 'Enter' && !e.nativeEvent.isComposing) { e.preventDefault(); void submit() }
              }}
            />
          </div>
        ) : (
          <button type="button" className="btn-ghost" onClick={() => setNoteOpen(true)} disabled={busy || readOnly}>
            <Plus {...ICON_SM} />
            หมายเหตุ
          </button>
        )}
        <DialogMessage tone={msg?.tone ?? 'err'} text={msg?.text ?? ''} />
        {!giver && !readOnly && !busy && (query.trim() || amountText) && (
          <p role="status" className="text-sm text-amber-800">
            {query.trim() ? 'ยังไม่ได้เลือกผู้ให้ซอง — แตะชื่อในรายการด้านบน หรือแตะ "ไม่มีในรายชื่อ — บันทึกชื่อ…"' : 'ใส่ชื่อผู้ให้ซองก่อน'}
          </p>
        )}
        <button type="submit" className="btn-primary h-14 w-full text-lg" disabled={busy || readOnly || !giver || loading}>
          {busy ? <Loader2 {...ICON_SM} className="animate-spin" /> : <Mail {...ICON_SM} />}
          บันทึกซอง
        </button>
        {(book.status === 'error' || book.status === 'missing') && (
          <p role="alert" className="text-sm text-red-700">
            {book.error ?? 'โหลดบันทึกซองไม่สำเร็จ'}
            {book.status === 'error' && <button type="button" className="btn-ghost ml-1" onClick={() => void book.reload()}>โหลดใหม่</button>}
          </p>
        )}
      </form>

      <section className="space-y-2 lg:col-start-1 lg:row-start-3" aria-label="ซองล่าสุดที่ฉันบันทึก">
        <h3 className="section-title">ล่าสุดของฉัน</h3>
        {book.view === 'own' && book.totals && (
          <p className="text-sm text-gray-700">
            ทั้งงาน {book.totals.count.toLocaleString('en-US')} ซอง · คุณบันทึก {mineLive.length.toLocaleString('en-US')} ซอง รวม {envBaht(mineSum)}
          </p>
        )}
        {recentMine.length === 0 ? (
          <p className="text-sm text-gray-600">{loading ? 'กำลังโหลด...' : 'ยังไม่มีซองที่คุณบันทึก'}</p>
        ) : (
          <ul className="space-y-1.5">
            {recentMine.map(e => {
              const editable = canEditEnvelope(book.view, e, lastCountAt) && !readOnly
              return (
                <li key={e.id}>
                  <button
                    type="button"
                    className="flex min-h-[48px] w-full items-center gap-3 rounded-lg border border-gray-200 bg-white px-3 py-2 text-left disabled:cursor-default"
                    disabled={!editable}
                    onClick={() => setEditId(e.id)}
                    aria-label={editable ? `แก้ไขซองเลขที่ ${e.no}` : undefined}
                  >
                    <span className="w-14 shrink-0 text-lg font-bold tabular-nums text-gray-900">#{e.no}</span>
                    <span className={`min-w-0 flex-1 break-words ${e.voided ? 'text-gray-500 line-through' : 'text-gray-900'}`}>{e.giver_name}</span>
                    <span className={`shrink-0 tabular-nums ${e.amount === null ? 'text-gray-500' : 'font-semibold text-gray-900'}`}>
                      {e.voided ? 'ยกเลิก' : envBaht(e.amount)}
                    </span>
                  </button>
                </li>
              )
            })}
          </ul>
        )}
      </section>
      </div>

      {editEnv && (
        <EditEnvelopeDialog
          key={editEnv.id}
          book={book}
          envelope={editEnv}
          onClose={() => setEditId(null)}
          onDone={t => { setEditId(null); setToast({ ok: true, text: t }) }}
        />
      )}
      {voidEnv && (
        <VoidEnvelopeDialog
          key={voidEnv.id}
          book={book}
          envelope={voidEnv}
          mode="void"
          onClose={() => setVoidId(null)}
          onDone={t => { setVoidId(null); setToast({ ok: true, text: t }) }}
        />
      )}
      <PageToast toast={toast} onClose={() => setToast(null)} />
    </div>
  )
}

function LastPanel({
  env, fromRetry, sameNos, canEdit, countLocked, onEdit, onVoid,
}: {
  env: SeatEnvelope
  fromRetry: boolean
  sameNos: readonly number[]
  canEdit: boolean
  /** นับเงินปิดยอดแล้ว + ไม่ใช่ผู้จัดการ = พนักงานแก้/ยกเลิกซองเองไม่ได้ */
  countLocked: boolean
  onEdit(): void
  onVoid(): void
}) {
  return (
    <div className="card space-y-2 border-green-300 bg-green-50 p-4 text-center">
      <p className="text-sm font-medium text-green-800">{env.voided ? 'ซองนี้ถูกยกเลิกแล้ว · ซองเลขที่' : 'บันทึกแล้ว · ซองเลขที่'}</p>
      <p className={`text-6xl font-extrabold leading-none tabular-nums ${env.voided ? 'text-gray-500 line-through' : 'text-gray-900'}`}>{env.no}</p>
      <p className="text-sm text-gray-700">เขียนเลขนี้บนซอง</p>
      <p className="break-words text-base text-gray-900">
        {[env.giver_name, SIDE_LABEL[env.side], envBaht(env.amount), ENV_METHOD_LABEL[env.method]].join(' · ')}
      </p>
      {fromRetry && <p className="text-sm text-gray-700">บันทึกไว้แล้วจากการกดครั้งก่อน — ค่าที่เห็นคือค่าที่บันทึกจริง</p>}
      {/* 11/12/2569: ไม่มีปุ่มยกเลิก (นับเงินปิดยอดแล้ว/ไม่มีสิทธิ์) = บอกให้แจ้งผู้จัดการ ไม่ชี้ไปที่ปุ่มที่ไม่มี */}
      {sameNos.length > 0 && !env.voided && (
        <p className="alert-warn text-left">
          <AlertTriangle {...ICON_SM} />
          <span>
            ชื่อนี้มีซองเลขที่ {sameNos.join(', ')} อยู่แล้ว — ถ้าบันทึกซ้ำโดยไม่ตั้งใจ{' '}
            {canEdit
              ? 'กด “ยกเลิกซองนี้”'
              : `แจ้งผู้จัดการให้ยกเลิกซองเลขที่ ${env.no}${countLocked ? ' (นับเงินปิดยอดแล้ว พนักงานยกเลิกเองไม่ได้)' : ''}`}
          </span>
        </p>
      )}
      {canEdit && (
        <div className="flex flex-wrap justify-center gap-2 pt-1">
          <button type="button" className="btn-secondary" onClick={onEdit}>
            <Pencil {...ICON_SM} />
            แก้ไข
          </button>
          <button type="button" className="btn-danger-soft" onClick={onVoid}>
            <Ban {...ICON_SM} />
            ยกเลิกซองนี้
          </button>
        </div>
      )}
    </div>
  )
}

function sameMoney(a: number | null, b: number | null): boolean {
  if (a === null || b === null) return a === b
  return Math.abs(envRound2(a) - envRound2(b)) < 0.005
}
