'use client'
// ===== ร้านผังงานแต่ง: นำเข้ารายชื่อแขก (วางข้อความ LINE / วางตารางจาก Excel-Google Sheets / ไฟล์ CSV) =====
// ขั้นตอน: วาง/เลือกไฟล์ → อ่าน (importParse) → ตัวอย่าง + ตรวจกับฐานข้อมูลแบบไม่บันทึก (seat_import_parties dry run)
//          → แก้ในตารางได้ / ข้ามแถว / ยืนยันนำเข้าชื่อซ้ำ → นำเข้า (ทั้งหมดหรือไม่บันทึกเลย)
// รหัสคำขอ (p_client_id) เดิมจนกว่าจะสำเร็จ — กดซ้ำหลังเน็ตหลุดไม่สร้างแขกซ้ำ
import { useCallback, useEffect, useMemo, useRef, useState, type ChangeEvent } from 'react'
import clsx from 'clsx'
import { ArrowLeft, FileUp, ListChecks, RefreshCw, Upload } from 'lucide-react'
import DialogShell, { DialogMessage } from '@/components/rental/booking/DialogShell'
import { ICON, ICON_SM } from '@/components/theme/icons'
import { createClient } from '@/lib/supabase/client'
import { newUuid } from '@/lib/products'
import { looksMisencoded, parseCsvRecords } from '@/lib/csvCore'
import { SIDE_LABEL, partyNeed, tableCode, tablesOf, type SeatSide } from '@/lib/seating'
import { UNSURE_MSG, seatErrorText, seatRpc } from '@/components/seating/rpc'
import { useSeatEvent } from '@/components/seating/store/EventStore'
import {
  IMPORT_COLUMNS, IMPORT_COLUMN_LABEL, IMPORT_MAX_ROWS, detectImportFormat, guessMapping, parseLineText, rowsFromTable,
  type ImportColumn, type ImportFormat, type ImportRow, type ParsedRow,
} from './importParse'
import type { Notify } from './useAssign'

interface UiRow { data: ImportRow; problems: string[]; skip: boolean }
interface CheckRow { status: 'ok' | 'duplicate' | 'error'; message: string | null; existing_id: string | null }
interface CheckState { byRow: Map<number, CheckRow>; groupsCreated: string[] }

const PAGE = 200
const EXAMPLE = 'ฝ่ายเจ้าบ่าว:\nเพื่อนมหาลัย:\n- นุ่น +1\n- บอย (2)\nเจ้าสาว:\nป้าแดง +3 เด็ก 2\nลุงชัย ไม่ทานหมู'

function validate(d: ImportRow): string[] {
  const out: string[] = []
  if (!d.name.trim()) out.push('ไม่มีชื่อ')
  else if (d.name.length > 120) out.push('ชื่อยาวเกิน 120 ตัวอักษร')
  if (d.adults !== undefined && (d.adults < 0 || d.adults > 50)) out.push('ผู้ใหญ่ต้องเป็น 0–50')
  if (d.kids !== undefined && (d.kids < 0 || d.kids > 50)) out.push('เด็กต้องเป็น 0–50')
  return out
}

function parseCheck(raw: unknown): CheckState | null {
  if (!raw || typeof raw !== 'object') return null
  const o = raw as Record<string, unknown>
  if (!Array.isArray(o.rows)) return null
  const byRow = new Map<number, CheckRow>()
  for (const r of o.rows) {
    if (!r || typeof r !== 'object') continue
    const x = r as Record<string, unknown>
    const row = Number(x.row)
    const status = x.status === 'ok' || x.status === 'duplicate' || x.status === 'error' ? x.status : 'error'
    byRow.set(row, {
      status,
      message: typeof x.message === 'string' ? x.message : null,
      existing_id: typeof x.existing_id === 'string' ? x.existing_id : null,
    })
  }
  const groupsCreated = Array.isArray(o.groups_created) ? o.groups_created.filter((g): g is string => typeof g === 'string') : []
  return { byRow, groupsCreated }
}

type RowStatus = { kind: 'skip' | 'error' | 'duplicate' | 'ok' | 'wait'; text: string }

function statusOf(r: UiRow, check: CheckState | null, stale: boolean, checking: boolean, partiesById: ReadonlyMap<string, { name: string }>): RowStatus {
  if (r.skip) return { kind: 'skip', text: 'ข้าม' }
  if (r.problems.length > 0) return { kind: 'error', text: `ผิด: ${r.problems.join(' · ')}` }
  const c = check?.byRow.get(r.data.row)
  if (!c || stale) return { kind: 'wait', text: checking ? 'กำลังตรวจ...' : 'ยังไม่ตรวจ' }
  if (c.status === 'error') return { kind: 'error', text: `ผิด: ${c.message ?? 'ข้อมูลไม่ถูกต้อง'}` }
  if (c.status === 'duplicate') {
    const ex = c.existing_id ? partiesById.get(c.existing_id) : undefined
    return { kind: 'duplicate', text: ex ? `ซ้ำกับ "${ex.name}"` : c.message ?? 'ชื่อซ้ำ' }
  }
  return { kind: 'ok', text: 'พร้อมนำเข้า' }
}

export default function ImportDialog({ onClose, notify, locked }: { onClose: () => void; notify: Notify; locked: boolean }) {
  const store = useSeatEvent()
  const { event, partiesById } = store
  const sb = useMemo(() => createClient(), [])
  const [stage, setStage] = useState<'input' | 'preview'>('input')
  const [text, setText] = useState('')
  const [fileName, setFileName] = useState<string | null>(null)
  const [format, setFormat] = useState<ImportFormat>('line')
  const [table, setTable] = useState<string[][] | null>(null)
  const [hasHeader, setHasHeader] = useState(false)
  const [mapping, setMapping] = useState<ImportColumn[]>([])
  const [rows, setRows] = useState<UiRow[]>([])
  const [check, setCheck] = useState<CheckState | null>(null)
  const [stale, setStale] = useState(true)
  const [checking, setChecking] = useState(false)
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState<{ tone: 'err' | 'warn' | 'ok' | 'info'; text: string } | null>(null)
  const [limit, setLimit] = useState(PAGE)
  const clientId = useRef(newUuid())
  const reqSeq = useRef(0)
  const ver = useRef(0)
  const busyRef = useRef(false)

  const included = useMemo(() => rows.filter(r => !r.skip), [rows])
  const sendable = useMemo(() => included.filter(r => r.problems.length === 0), [included])

  const finish = useCallback(async (created: number, already: boolean) => {
    await store.reload()
    notify({ ok: true, text: already ? `รายชื่อชุดนี้นำเข้าไว้แล้ว (${created} รายการ)` : `นำเข้าแขก ${created} รายการแล้ว` })
    onClose()
  }, [store, notify, onClose])

  const runCheck = useCallback(async () => {
    if (!event) return
    const seq = ++reqSeq.current
    const v = ver.current
    if (sendable.length === 0) {
      setCheck({ byRow: new Map(), groupsCreated: [] })
      setStale(false)
      return
    }
    setChecking(true)
    try {
      const res = await seatRpc(sb, 'seat_import_parties', {
        p_event_id: event.id, p_rows: sendable.map(r => r.data), p_client_id: clientId.current, p_dry_run: true,
      })
      if (seq !== reqSeq.current) return
      if (res.ok) {
        const d = (res.data ?? {}) as Record<string, unknown>
        if (d.already_saved === true) { await finish(Number(d.created) || 0, true); return }
        const c = parseCheck(res.data)
        if (c) {
          setCheck(c)
          // ระหว่างรอผลมีการแก้รายการ → ผลนี้เก่าแล้ว รอบตรวจถัดไปจะทำต่อเอง
          if (v === ver.current) setStale(false)
          setMsg(null)
        } else {
          setMsg({ tone: 'err', text: 'อ่านผลการตรวจไม่ได้ — กด "ตรวจอีกครั้ง"' })
        }
      } else {
        setMsg({ tone: res.answered ? 'err' : 'warn', text: res.answered ? seatErrorText(res.error) : 'ตรวจรายชื่อไม่สำเร็จ (เน็ตหลุด) — กด "ตรวจอีกครั้ง"' })
      }
    } finally {
      if (seq === reqSeq.current) setChecking(false)
    }
  }, [event, sb, sendable, finish])

  // แก้ในตาราง → ตรวจใหม่อัตโนมัติ (รอพิมพ์เสร็จ 0.8 วินาที)
  useEffect(() => {
    if (stage !== 'preview' || !stale) return
    const t = window.setTimeout(() => { void runCheck() }, 800)
    return () => window.clearTimeout(t)
  }, [stage, stale, runCheck])

  function load(parsed: ParsedRow[]) {
    if (parsed.length === 0) { setMsg({ tone: 'err', text: 'ไม่พบรายชื่อในข้อความที่วาง' }); return false }
    if (parsed.length > IMPORT_MAX_ROWS) { setMsg({ tone: 'err', text: `นำเข้าได้ครั้งละไม่เกิน ${IMPORT_MAX_ROWS} รายการ (มี ${parsed.length})` }); return false }
    ver.current++
    setRows(parsed.map(p => ({ data: p.data, problems: p.problems, skip: false })))
    setCheck(null)
    setStale(true)
    setLimit(PAGE)
    return true
  }

  function read() {
    setMsg(null)
    const src = text.trim()
    if (!src) { setMsg({ tone: 'err', text: 'วางรายชื่อหรือเลือกไฟล์ก่อน' }); return }
    const fmt = detectImportFormat(text, fileName)
    setFormat(fmt)
    if (fmt === 'line') {
      setTable(null)
      if (load(parseLineText(text))) setStage('preview')
      return
    }
    const t = parseCsvRecords(text, fmt === 'tsv' ? { delimiter: '\t' } : {}).map(r => r.cells.map(c => c.trim()))
    const g = guessMapping(t)
    setTable(t)
    setHasHeader(g.hasHeader)
    setMapping(g.mapping)
    if (load(rowsFromTable(t, g.mapping, g.hasHeader))) setStage('preview')
  }

  function remap(nextMap: ImportColumn[], nextHeader: boolean) {
    if (!table) return
    setMapping(nextMap)
    setHasHeader(nextHeader)
    load(rowsFromTable(table, nextMap, nextHeader))
  }

  async function onFile(e: ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0]
    e.target.value = ''
    if (!f) return
    if (f.size > 2 * 1024 * 1024) { setMsg({ tone: 'err', text: 'ไฟล์ใหญ่เกิน 2 MB' }); return }
    try {
      const t = await f.text()
      setText(t)
      setFileName(f.name)
      setMsg(looksMisencoded(t)
        ? { tone: 'warn', text: 'ภาษาไทยในไฟล์อาจเพี้ยน — ใน Excel ให้บันทึกเป็น "CSV UTF-8" แล้วเลือกไฟล์ใหม่' }
        : { tone: 'info', text: `เลือกไฟล์ ${f.name} แล้ว — กด "อ่านรายชื่อ"` })
    } catch {
      setMsg({ tone: 'err', text: 'อ่านไฟล์ไม่ได้ — ลองคัดลอกตารางมาวางแทน' })
    }
  }

  function edit(row: number, patch: Partial<ImportRow>, ui?: Partial<Pick<UiRow, 'skip'>>) {
    setRows(cur => cur.map(r => {
      if (r.data.row !== row) return r
      const data = { ...r.data, ...patch }
      return { data, problems: Object.keys(patch).some(k => k !== 'allow_dup') ? validate(data) : r.problems, skip: ui?.skip ?? r.skip }
    }))
    // ยืนยันชื่อซ้ำไม่ต้องตรวจใหม่ ; แก้ข้อมูล/ข้ามแถว = ตรวจใหม่ (ชื่อซ้ำในรายการเองอาจเปลี่ยน)
    if (Object.keys(patch).some(k => k !== 'allow_dup') || ui?.skip !== undefined) {
      ver.current++
      setStale(true)
    }
  }

  const status = (r: UiRow) => statusOf(r, check, stale, checking, partiesById)

  const counts = useMemo(() => {
    const c = { ok: 0, dup: 0, dupAllowed: 0, err: 0, skip: 0, wait: 0 }
    for (const r of rows) {
      const s = statusOf(r, check, stale, checking, partiesById)
      if (s.kind === 'skip') c.skip++
      else if (s.kind === 'error') c.err++
      else if (s.kind === 'duplicate') { c.dup++; if (r.data.allow_dup) c.dupAllowed++ }
      else if (s.kind === 'wait') c.wait++
      else c.ok++
    }
    return c
  }, [rows, check, stale, checking, partiesById])

  // โต๊ะที่จะเกินที่นั่งหลังนำเข้า (แถวที่จะนำเข้าจริงที่ระบุโต๊ะ) — ต้องติ๊กยืนยัน "จัดเกิน" ก่อนนำเข้า แบบเดียวกับกระดานจัดโต๊ะ
  const overs = useMemo(() => {
    const ev = store.event
    if (!ev || stale || checking) return []
    const kts = ev.kids_take_seat
    const byCode = new Map<string, { id: string; code: string; seats: number }>()
    for (const t of tablesOf(ev.layout)) {
      const code = tableCode(t)
      if (code && !byCode.has(code.toUpperCase())) byCode.set(code.toUpperCase(), { id: t.id, code, seats: t.seats ?? 0 })
    }
    const add = new Map<string, number>()
    for (const r of rows) {
      const k = statusOf(r, check, stale, checking, partiesById).kind
      if (!(k === 'ok' || (k === 'duplicate' && r.data.allow_dup)) || !r.data.table_code) continue
      const t = byCode.get(r.data.table_code.trim().toUpperCase())
      if (!t) continue
      const need = partyNeed({ rsvp: 'pending', needs_review: false, adults: r.data.adults ?? 1, kids: r.data.kids ?? 0,
        rsvp_adults: null, rsvp_kids: null, arrived_adults: null, arrived_kids: null }, kts)
      add.set(t.id, (add.get(t.id) ?? 0) + need)
    }
    const out: { id: string; code: string; seats: number; need: number }[] = []
    byCode.forEach(t => {
      const plus = add.get(t.id) ?? 0
      const total = (store.fills.get(t.id)?.fill ?? 0) + plus
      if (plus > 0 && total > t.seats) out.push({ id: t.id, code: t.code, seats: t.seats, need: total })
    })
    return out
  }, [store.event, store.fills, rows, check, stale, checking, partiesById])
  const overKey = overs.map(o => `${o.id}:${o.need}`).join('|')
  const [overOk, setOverOk] = useState<string | null>(null)
  const overConfirmed = overs.length === 0 || overOk === overKey

  const ready = !stale && !checking && counts.err === 0 && counts.wait === 0 && counts.dup === counts.dupAllowed && counts.ok + counts.dupAllowed > 0
    && overConfirmed

  async function doImport() {
    if (busyRef.current || !event || !ready || locked) return
    busyRef.current = true
    setBusy(true)
    setMsg(null)
    try {
      const res = await seatRpc(sb, 'seat_import_parties', {
        p_event_id: event.id, p_rows: sendable.map(r => r.data), p_client_id: clientId.current, p_dry_run: false,
      }, 60000)
      if (res.ok) {
        const d = (res.data ?? {}) as Record<string, unknown>
        await finish(Number(d.created) || 0, d.already_saved === true)
        return
      }
      if (res.answered) {
        setMsg({ tone: 'err', text: seatErrorText(res.error) })
        setStale(true)
      } else {
        setMsg({ tone: 'warn', text: `${UNSURE_MSG}` })
      }
    } finally {
      busyRef.current = false
      setBusy(false)
    }
  }

  const groupNames = useMemo(() => store.groups.map(g => g.name), [store.groups])
  const shown = rows.slice(0, limit)

  return (
    <DialogShell
      title="นำเข้ารายชื่อแขก"
      subtitle={stage === 'input' ? 'วางจาก LINE / Excel / Google Sheets หรือเลือกไฟล์ CSV' : `${rows.length} รายการ${format === 'line' ? ' (ข้อความ)' : ' (ตาราง)'}`}
      icon={<Upload {...ICON} />}
      busy={busy}
      wide
      onClose={onClose}
      footer={
        <>
          {msg && <DialogMessage tone={msg.tone} text={msg.text} />}
          {stage === 'input' ? (
            <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
              <button type="button" className="btn-secondary" onClick={onClose}>ยกเลิก</button>
              <button type="button" className="btn-primary" onClick={read} disabled={locked}>
                <ListChecks {...ICON_SM} />
                อ่านรายชื่อ
              </button>
            </div>
          ) : (
            <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
              <button type="button" className="btn-secondary" onClick={() => { setStage('input'); setMsg(null) }} disabled={busy}>
                <ArrowLeft {...ICON_SM} />
                แก้ข้อความ
              </button>
              <button type="button" className="btn-secondary" onClick={() => void runCheck()} disabled={busy || checking}>
                <RefreshCw {...ICON_SM} className={checking ? 'animate-spin' : undefined} />
                ตรวจอีกครั้ง
              </button>
              <button type="button" className="btn-primary" onClick={() => void doImport()} disabled={!ready || busy || locked}>
                <Upload {...ICON_SM} />
                {busy ? 'กำลังนำเข้า...' : `นำเข้า ${counts.ok + counts.dupAllowed} รายการ`}
              </button>
            </div>
          )}
        </>
      }
    >
      {stage === 'input' ? (
        <>
          <div>
            <label className="field-label" htmlFor="imp-text">วางรายชื่อ</label>
            <textarea id="imp-text" className="input min-h-[200px] font-normal" rows={9} value={text} placeholder={EXAMPLE}
              onChange={e => { setText(e.target.value); setFileName(null) }} />
            <p className="field-hint">
              ข้อความ LINE: 1 บรรทัด = 1 กลุ่ม · &quot;+3&quot; = มาเพิ่มอีก 3 คน · &quot;เด็ก 2&quot; · (กลุ่ม) · บรรทัดลงท้าย &quot;:&quot; = หัวข้อฝ่าย/กลุ่ม ·
              ตารางจาก Excel วางได้ทั้งแผ่น (มีหัวตารางหรือไม่ก็ได้)
            </p>
          </div>
          <label className="btn-secondary w-fit cursor-pointer">
            <FileUp {...ICON_SM} />
            เลือกไฟล์ CSV
            <input type="file" accept=".csv,text/csv" className="sr-only" onChange={e => void onFile(e)} />
          </label>
        </>
      ) : (
        <>
          {table && (
            <section className="space-y-2">
              <h4 className="section-title">คอลัมน์ในตาราง</h4>
              <label className="flex min-h-[44px] items-center gap-2 text-sm text-gray-800">
                <input type="checkbox" className="h-5 w-5" checked={hasHeader} onChange={e => remap(mapping, e.target.checked)} />
                แถวแรกเป็นหัวตาราง (ไม่นำเข้า)
              </label>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                {mapping.map((col, j) => (
                  <div key={j} className="min-w-0">
                    <label className="field-label truncate" htmlFor={`imp-col-${j}`}>
                      คอลัมน์ {j + 1}: {(table[0]?.[j] ?? '').slice(0, 30) || '(ว่าง)'}
                    </label>
                    <select id={`imp-col-${j}`} className="input" value={col}
                      onChange={e => {
                        const next = mapping.slice()
                        const v = e.target.value as ImportColumn
                        // คอลัมน์เดียวกันห้ามซ้ำ (ยกเว้น "ไม่ใช้")
                        if (v !== 'skip') next.forEach((c, k) => { if (c === v) next[k] = 'skip' })
                        next[j] = v
                        remap(next, hasHeader)
                      }}>
                      {IMPORT_COLUMNS.map(c => <option key={c} value={c}>{IMPORT_COLUMN_LABEL[c]}</option>)}
                    </select>
                  </div>
                ))}
              </div>
              {!mapping.includes('name') && <DialogMessage tone="err" text={'เลือกคอลัมน์ "ชื่อ*" ก่อน'} />}
            </section>
          )}

          <p className="text-sm text-gray-700" aria-live="polite">
            พร้อม {counts.ok} · ซ้ำ {counts.dup}{counts.dup > 0 ? ` (ยืนยันแล้ว ${counts.dupAllowed})` : ''} · ผิด {counts.err} · ข้าม {counts.skip}
            {checking ? ' · กำลังตรวจกับรายชื่อเดิม...' : ''}
          </p>
          {check && !stale && check.groupsCreated.length > 0 && (
            <p className="text-sm text-gray-600 break-words">จะสร้างกลุ่มใหม่: {check.groupsCreated.join(', ')}</p>
          )}
          {counts.dup > counts.dupAllowed && (
            <DialogMessage tone="warn" text={'มีชื่อซ้ำ — กด "นำเข้าซ้ำด้วย" ถ้าเป็นคนละคน หรือ "ข้าม" ถ้าเป็นคนเดิม'} />
          )}
          {overs.length > 0 && (
            <div className="alert-warn flex-col items-stretch">
              <ul className="space-y-1">
                {overs.map(o => (
                  <li key={o.id} className="min-w-0 break-words">โต๊ะ {o.code} จะมี {o.need} คน (นั่งได้ {o.seats}) — จัดเกินไหม?</li>
                ))}
              </ul>
              <label className="flex min-h-[44px] items-center gap-2 text-sm">
                <input type="checkbox" className="h-5 w-5" checked={overOk === overKey}
                  onChange={e => setOverOk(e.target.checked ? overKey : null)} />
                จัดเกิน (เตรียมเก้าอี้เสริมไว้แล้ว) — หรือแก้/ลบช่องโต๊ะของแถวนั้นในตารางด้านล่าง
              </label>
            </div>
          )}

          <datalist id="imp-groups">
            {groupNames.map(g => <option key={g} value={g} />)}
          </datalist>
          <div className="table-wrap">
            <table className="table-soft w-full text-sm">
              <thead>
                <tr>
                  <th className="w-10">#</th>
                  <th className="min-w-[10rem]">ชื่อ</th>
                  <th className="min-w-[8rem]">ฝ่าย</th>
                  <th className="min-w-[8rem]">กลุ่ม</th>
                  <th className="w-20 min-w-[5rem]">ผู้ใหญ่</th>
                  <th className="w-20 min-w-[5rem]">เด็ก</th>
                  <th className="min-w-[12rem]">สถานะ</th>
                </tr>
              </thead>
              <tbody>
                {shown.map(r => {
                  const s = status(r)
                  const d = r.data
                  return (
                    <tr key={d.row} className={clsx(r.skip && 'opacity-60')}>
                      <td className="text-gray-600">{d.row}</td>
                      <td>
                        <input className="input" aria-label={`ชื่อแถว ${d.row}`} value={d.name} maxLength={120}
                          onChange={e => edit(d.row, { name: e.target.value })} />
                        <span className="mt-1 flex flex-wrap gap-1 text-xs text-gray-600">
                          {d.nickname && <span>ชื่อเล่น {d.nickname}</span>}
                          {d.vip && <span className="chip">VIP</span>}
                          {d.no_pork && <span className="chip">ไม่ทานหมู</span>}
                          {d.vegetarian && <span className="chip">มังสวิรัติ</span>}
                          {d.phone && <span>โทร {d.phone}</span>}
                          {d.table_code && <span>โต๊ะ {d.table_code}</span>}
                        </span>
                      </td>
                      <td>
                        <select className="input" aria-label={`ฝ่ายแถว ${d.row}`} value={d.side ?? ''}
                          onChange={e => edit(d.row, { side: (e.target.value || undefined) as SeatSide | undefined })}>
                          <option value="">ทั้งสองฝ่าย (ค่าเริ่มต้น)</option>
                          {(['groom', 'bride', 'both'] as SeatSide[]).map(x => <option key={x} value={x}>{SIDE_LABEL[x]}</option>)}
                        </select>
                      </td>
                      <td>
                        <input className="input" list="imp-groups" aria-label={`กลุ่มแถว ${d.row}`} value={d.group_name ?? ''} maxLength={60}
                          onChange={e => edit(d.row, { group_name: e.target.value.trim() ? e.target.value : undefined })} />
                      </td>
                      <td>
                        <input className="input min-w-[4.5rem]" type="number" inputMode="numeric" min={0} max={50} aria-label={`ผู้ใหญ่แถว ${d.row}`}
                          value={d.adults ?? ''} placeholder="1"
                          onChange={e => edit(d.row, { adults: e.target.value === '' ? undefined : Math.floor(Number(e.target.value)) })} />
                      </td>
                      <td>
                        <input className="input min-w-[4.5rem]" type="number" inputMode="numeric" min={0} max={50} aria-label={`เด็กแถว ${d.row}`}
                          value={d.kids ?? ''} placeholder="0"
                          onChange={e => edit(d.row, { kids: e.target.value === '' ? undefined : Math.floor(Number(e.target.value)) })} />
                      </td>
                      <td>
                        <p className={clsx(
                          'text-sm break-words',
                          s.kind === 'error' && 'text-red-700',
                          s.kind === 'duplicate' && 'text-amber-800',
                          s.kind === 'ok' && 'text-green-700',
                          (s.kind === 'wait' || s.kind === 'skip') && 'text-gray-600',
                        )}>{s.text}</p>
                        <div className="mt-1 flex flex-wrap gap-1">
                          {s.kind === 'duplicate' && (
                            <button type="button" className="chip-toggle" aria-pressed={!!d.allow_dup}
                              onClick={() => edit(d.row, { allow_dup: !d.allow_dup })}>
                              นำเข้าซ้ำด้วย
                            </button>
                          )}
                          <button type="button" className="chip-toggle" aria-pressed={r.skip} onClick={() => edit(d.row, {}, { skip: !r.skip })}>
                            ข้าม
                          </button>
                        </div>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
          {rows.length > limit && (
            <button type="button" className="btn-secondary w-full" onClick={() => setLimit(l => l + PAGE)}>
              แสดงเพิ่ม ({rows.length - limit} รายการ)
            </button>
          )}
        </>
      )}
    </DialogShell>
  )
}
