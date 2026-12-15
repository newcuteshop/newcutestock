'use client'
// ===== แท็บวางแผนงาน: หน้าต่าง "นำเข้าจากชีต" (วางตารางจาก Google Sheets / Excel หรือเลือกไฟล์ CSV) =====
// ขั้นตอน: 1) วาง + เลือกชนิด → 2) จับคู่คอลัมน์ (เดาหัวตารางให้) + ดูตัวอย่าง → 3) ตรวจ (อ่านทีละช่องในเครื่อง + wplan_import dry run
//          ที่เซิร์ฟเวอร์: ซ้ำ / หมวดใหม่ / เวนเดอร์ใหม่) → 4) นำเข้าจริง (ทั้งชุดหรือไม่บันทึกเลย) → สรุปผล
// รหัสคำขอ (client_id) สร้างตอนเข้าขั้นตรวจ และใช้เดิมจนสำเร็จ — กดซ้ำ/เน็ตหลุดแล้วกดใหม่ ไม่นำเข้าซ้ำ (already_imported)
// รายการจ่ายเงิน/ราคาเวนเดอร์: เฉพาะผู้มีสิทธิ์ยอดเงิน (ไม่มีสิทธิ์ = ไม่มีชนิด "รายการจ่ายเงิน" และคอลัมน์ราคาไม่นำเข้า)
import { useCallback, useEffect, useMemo, useRef, useState, type ChangeEvent } from 'react'
import clsx from 'clsx'
import { ArrowLeft, ArrowRight, CheckCircle2, FileUp, ListChecks, RefreshCw, Upload } from 'lucide-react'
import DialogShell, { DialogMessage } from '@/components/rental/booking/DialogShell'
import { ICON, ICON_SM } from '@/components/theme/icons'
import { newUuid } from '@/lib/products'
import { detectCsvDelimiter, looksMisencoded, parseCsvRecords } from '@/lib/csvCore'
import { formatThaiDate } from '@/lib/format'
import {
  PLAN_HINT, PLAN_IMPORT_KINDS, PLAN_IMPORT_KIND_LABEL, PLAN_KIT_GROUP_LABEL, PLAN_LOCKED_ARCHIVED_MSG, PLAN_LOCKED_PURGED_MSG,
  PLAN_NO_MONEY_MSG, PLAN_OWNER_LABEL, PLAN_PAY_METHOD_LABEL, PLAN_PERIOD_LABEL, PLAN_TASK_STATUS_LABEL, PLAN_VENDOR_STATUS_LABEL,
  planMoney, planMoneyValue,
  type PlanBundle, type PlanImportDialogProps, type PlanImportInput, type PlanImportKitRow, type PlanImportPaymentRow,
  type PlanImportResult, type PlanImportRowResult, type PlanImportTaskRow, type PlanImportTimelineRow, type PlanImportVendorRow,
} from '../contract'
import {
  PLAN_IMPORT_TOO_MANY_MSG, PLAN_IMPORT_UNUSED, planBuildImport, planColumnLetter, planGuessMapping, planImportFields,
  planImportWidth, planMappingFromHeader, planMissingRequired, planSetMapping,
  type PlanBuiltRow, type PlanImportUiKind, type PlanSheetRecord,
} from './planImportParse'

type Stage = 'input' | 'map' | 'check' | 'done'
type Msg = { tone: 'err' | 'warn' | 'info' | 'ok'; text: string } | null
type RowKind = 'ok' | 'dup' | 'bad' | 'skip' | 'ignored' | 'wait'
type Filter = 'all' | 'ok' | 'dup' | 'bad' | 'skip'

const PAGE = 100
const PREVIEW_ROWS = 5
const FILE_MAX_BYTES = 2 * 1024 * 1024

const FILTER_LABEL: Record<Filter, string> = {
  all: 'ทั้งหมด',
  ok: 'พร้อมนำเข้า',
  dup: 'ซ้ำ (ข้าม)',
  bad: 'มีปัญหา',
  skip: 'ไม่นำเข้า',
}

/** ตัวอย่างในช่องวาง (ชื่อสมมุติ — คั่นด้วยแท็บแบบที่คัดลอกจากชีต) */
const EXAMPLE: Record<PlanImportUiKind, string> = {
  tasks: 'สิ่งที่ต้องทำ\tช่วงเวลา\tหมวด\tผู้รับผิดชอบ\tวันครบกำหนด\tสถานะ\nจองสถานที่จัดงาน\t12 เดือน\tสถานที่และอาหาร\tทั้งคู่\t\tเสร็จแล้ว\nนัดลองชุด\t6 เดือน\tชุดและการแต่งหน้า\tเจ้าสาว\t15/06/2570\t',
  vendors: 'ชื่อเวนเดอร์\tหมวด\tสถานะ\tผู้ติดต่อ\tเบอร์โทร\tLINE\tราคา\nร้านดอกไม้สมมุติ\tดอกไม้และตกแต่ง\tจองแล้ว\tคุณทดสอบ ก\t081-234-5678\t@flowertest\t45,000',
  payments: 'ชื่อรายการ\tเวนเดอร์\tหมวด\tยอดเงิน\tวันครบกำหนด\tจ่ายแล้ว\nมัดจำสถานที่\tโรงแรมสมมุติ\tสถานที่และอาหาร\t50,000\t01/02/2570\tTRUE\nค่าช่างภาพงวดสุดท้าย\tทีมภาพทดสอบ\tภาพนิ่งและวิดีโอ\t25,000.50\t10/12/2570\tFALSE',
  timeline: 'เวลา\tกิจกรรม\tผู้ดูแล\tเบอร์โทร\n06:00\tช่างแต่งหน้าเริ่มงาน\tคุณทดสอบ ข\t089-000-0000\n18.30-19.00 น.\tเริ่มงานเลี้ยง\tพิธีกรสมมุติ\t',
  kit: 'กลุ่ม\tของที่ต้องเตรียม\tจำนวน\tเตรียมแล้ว\nชุดฉุกเฉิน\tพลาสเตอร์ปิดแผล\t1\t✓\nเอกสารและเงิน\tบัตรประชาชน\t2\t',
}

const KIND_GOES_TO: Record<PlanImportUiKind, string> = {
  tasks: 'เช็คลิสต์',
  vendors: 'เวนเดอร์',
  payments: 'งบ & การจ่ายเงิน',
  timeline: 'ลำดับงานวันจริง',
  kit: 'ของที่ต้องเตรียม',
}

function emptyResult(kind: PlanImportUiKind): PlanImportResult {
  return {
    dry_run: true, kind, rows: [], counts: { ok: 0, duplicate: 0, error: 0 }, new_categories: [], new_vendors: [],
    created: 0, already_imported: false, summary: null,
  }
}

/** ชื่อรายการเดิมที่ซ้ำ (หาในข้อมูลที่โหลดไว้) */
function existingName(data: PlanBundle, kind: PlanImportUiKind, id: string | null): string | null {
  if (!id) return null
  switch (kind) {
    case 'tasks': return data.tasks.find(x => x.id === id)?.title ?? null
    case 'vendors': return data.vendors.find(x => x.id === id)?.name ?? null
    case 'payments': return data.payments.find(x => x.id === id)?.title ?? null
    case 'timeline': return data.timeline.find(x => x.id === id)?.activity ?? null
    default: return data.kit.find(x => x.id === id)?.name ?? null
  }
}

/** หัวเรื่อง + รายละเอียดสั้นๆ ของแถวที่อ่านได้ (ไว้แสดงในขั้นตรวจ) */
function describe(kind: PlanImportUiKind, r: PlanBuiltRow, canMoney: boolean): { title: string; details: string } {
  const parts: (string | null | undefined | false)[] = []
  if (kind === 'tasks') {
    const d = r.data as PlanImportTaskRow
    parts.push(PLAN_PERIOD_LABEL[d.period], d.category && `หมวด ${d.category}`,
      d.owner && (d.owner === 'other' ? d.owner_other : PLAN_OWNER_LABEL[d.owner]),
      d.due_date && `ครบกำหนด ${formatThaiDate(d.due_date)}`, d.status && PLAN_TASK_STATUS_LABEL[d.status], d.note)
    return { title: d.title || '(ไม่มีชื่อ)', details: parts.filter(Boolean).join(' · ') }
  }
  if (kind === 'vendors') {
    const d = r.data as PlanImportVendorRow
    parts.push(d.category && `หมวด ${d.category}`, d.status && PLAN_VENDOR_STATUS_LABEL[d.status], d.contact_name && `ติดต่อ ${d.contact_name}`,
      d.phone && `โทร ${d.phone}`, d.line_id && `LINE ${d.line_id}`, d.website, d.capacity != null && `รับแขกได้ ${d.capacity} คน`,
      canMoney && d.price != null && `ราคา ${planMoney(planMoneyValue(d.price))}`)
    return { title: d.name || '(ไม่มีชื่อ)', details: parts.filter(Boolean).join(' · ') }
  }
  if (kind === 'payments') {
    const d = r.data as PlanImportPaymentRow
    const amount = planMoneyValue(d.amount)
    parts.push(d.vendor && `เวนเดอร์ ${d.vendor}`, d.category && `หมวด ${d.category}`, d.due_date && `ครบกำหนด ${formatThaiDate(d.due_date)}`,
      d.paid ? `จ่ายแล้ว${d.paid_date ? ` ${formatThaiDate(d.paid_date)}` : ''}${d.paid_method ? ` (${PLAN_PAY_METHOD_LABEL[d.paid_method]})` : ''}` : 'ยังไม่จ่าย',
      d.note)
    return { title: `${d.title || '(ไม่มีชื่อ)'}${amount !== null ? ` · ${planMoney(amount)}` : ''}`, details: parts.filter(Boolean).join(' · ') }
  }
  if (kind === 'timeline') {
    const d = r.data as PlanImportTimelineRow
    const time = d.time_at ? `${d.time_at}${d.time_end ? `–${d.time_end}` : ''}` : 'ไม่ระบุเวลา'
    parts.push(d.person && `ผู้ดูแล ${d.person}`, d.phone && `โทร ${d.phone}`, d.note)
    return { title: `${time} · ${d.activity || '(ไม่มีกิจกรรม)'}`, details: parts.filter(Boolean).join(' · ') }
  }
  const d = r.data as PlanImportKitRow
  parts.push(d.grp ? PLAN_KIT_GROUP_LABEL[d.grp] : PLAN_KIT_GROUP_LABEL.other, d.qty != null && `× ${d.qty}`, d.prepared && 'เตรียมแล้ว', d.note)
  return { title: d.name || '(ไม่มีชื่อ)', details: parts.filter(Boolean).join(' · ') }
}

export default function PlanImportDialog({ event, data, locked, initialKind, run, onClose, onDone }: PlanImportDialogProps) {
  const canMoney = data.access.can_money
  const kinds = useMemo(() => PLAN_IMPORT_KINDS.filter(k => canMoney || k !== 'payments'), [canMoney])
  const [kind, setKind] = useState<PlanImportUiKind>(() => (initialKind === 'payments' && !canMoney ? 'tasks' : initialKind))
  const [stage, setStage] = useState<Stage>('input')
  const [text, setText] = useState('')
  const [allRecords, setAllRecords] = useState<PlanSheetRecord[]>([])
  const [skipTop, setSkipTop] = useState(0)
  const [hasHeader, setHasHeader] = useState(false)
  const [mapping, setMapping] = useState<string[]>([])
  const [moneyHidden, setMoneyHidden] = useState<number[]>([])
  const [createCats, setCreateCats] = useState(true)
  const [createVendors, setCreateVendors] = useState(true)
  const [skipBad, setSkipBad] = useState(false)
  const [skipRows, setSkipRows] = useState<ReadonlySet<number>>(new Set())
  const [check, setCheck] = useState<{ key: string; result: PlanImportResult } | null>(null)
  const [failedKey, setFailedKey] = useState<string | null>(null)
  const [checking, setChecking] = useState(false)
  const [result, setResult] = useState<PlanImportResult | null>(null)
  const [msg, setMsg] = useState<Msg>(initialKind === 'payments' && !canMoney ? { tone: 'info', text: PLAN_NO_MONEY_MSG } : null)
  const [busy, setBusy] = useState(false)
  const [filter, setFilter] = useState<Filter>('all')
  const [limit, setLimit] = useState(PAGE)
  const busyRef = useRef(false)
  const reqSeq = useRef(0)
  const clientId = useRef(newUuid())
  /** นำเข้าจริงไปแล้วแต่ไม่รู้ผล (เน็ตหลุด) — ห้ามเปลี่ยนรหัสคำขอจนกว่าจะรู้ผล */
  const pendingReal = useRef(false)

  const lockText = locked ? (event.purged_at ? PLAN_LOCKED_PURGED_MSG : PLAN_LOCKED_ARCHIVED_MSG) : null
  const records = useMemo(() => allRecords.slice(skipTop), [allRecords, skipTop])
  const width = useMemo(() => planImportWidth(records), [records])
  const fields = useMemo(() => planImportFields(kind, canMoney), [kind, canMoney])
  const missing = useMemo(() => planMissingRequired(kind, mapping), [kind, mapping])

  const build = useMemo(() => planBuildImport(kind, records, mapping, hasHeader, {
    eventDate: event.event_date,
    today: data.today,
    canMoney,
    categoryNames: data.categories.map(c => c.name),
  }), [kind, records, mapping, hasHeader, event.event_date, data.today, canMoney, data.categories])

  const sendable = useMemo(
    () => build.rows.filter(r => r.ignored === null && r.problems.length === 0 && !skipRows.has(r.row)),
    [build, skipRows],
  )
  const wantVendors = kind === 'payments' && createVendors
  const payloadKey = useMemo(
    () => JSON.stringify({ kind, rows: sendable.map(r => r.data), c: createCats, v: wantVendors }),
    [kind, sendable, createCats, wantVendors],
  )
  const stale = !check || check.key !== payloadKey
  const byRow = useMemo(() => {
    const m = new Map<number, PlanImportRowResult>()
    if (check && !stale) check.result.rows.forEach(r => m.set(r.row, r))
    return m
  }, [check, stale])

  const statusOf = useCallback((r: PlanBuiltRow): { kind: RowKind; text: string } => {
    if (r.ignored) return { kind: 'ignored', text: `ไม่นำเข้า — ${r.ignored}` }
    if (skipRows.has(r.row)) return { kind: 'skip', text: 'ข้ามแถวนี้' }
    if (r.problems.length > 0) return { kind: 'bad', text: r.problems.join(' · ') }
    const c = byRow.get(r.row)
    if (!c) return { kind: 'wait', text: checking ? 'กำลังตรวจ...' : 'ยังไม่ได้ตรวจ' }
    if (c.status === 'error') return { kind: 'bad', text: c.message ?? 'ข้อมูลไม่ถูกต้อง' }
    if (c.status === 'duplicate') {
      const ex = existingName(data, kind, c.existing_id)
      return { kind: 'dup', text: ex ? `ซ้ำ — ข้าม (มีอยู่แล้ว: "${ex}")` : c.message ? `ซ้ำ — ข้าม (${c.message})` : 'ซ้ำ — ข้าม' }
    }
    return { kind: 'ok', text: 'พร้อมนำเข้า' }
  }, [skipRows, byRow, checking, data, kind])

  const counts = useMemo(() => {
    const c = { ok: 0, dup: 0, bad: 0, skip: 0, wait: 0 }
    for (const r of build.rows) {
      const k = statusOf(r).kind
      if (k === 'ignored' || k === 'skip') c.skip++
      else c[k]++
    }
    return c
  }, [build, statusOf])

  const shownRows = useMemo(() => build.rows.filter(r => {
    if (filter === 'all') return true
    const k = statusOf(r).kind
    if (filter === 'skip') return k === 'skip' || k === 'ignored'
    return k === filter
  }), [build, filter, statusOf])

  const ready = stage === 'check' && !stale && !checking && !locked && !build.tooMany && counts.wait === 0
    && (counts.bad === 0 || skipBad) && counts.ok > 0

  // ----- ตรวจกับเซิร์ฟเวอร์ (ไม่บันทึก) -----
  const runCheck = useCallback(async () => {
    const key = payloadKey
    const seq = ++reqSeq.current
    setFailedKey(null)
    if (sendable.length === 0) {
      setCheck({ key, result: emptyResult(kind) })
      return
    }
    setChecking(true)
    try {
      const input: PlanImportInput = {
        client_id: clientId.current, kind, rows: sendable.map(r => r.data), dry_run: true,
        create_categories: createCats, create_vendors: wantVendors,
      }
      const res = await run('wplan_import', { p_event_id: event.id, p: input })
      if (seq !== reqSeq.current) return
      if (res.ok) {
        setCheck({ key, result: res.data })
        setMsg(null)
      } else {
        setFailedKey(key)
        setMsg({ tone: res.answered ? 'err' : 'warn', text: res.answered ? res.error : 'ตรวจข้อมูลไม่สำเร็จ (เน็ตหลุด) — กด "ตรวจอีกครั้ง"' })
      }
    } finally {
      if (seq === reqSeq.current) setChecking(false)
    }
  }, [payloadKey, sendable, kind, createCats, wantVendors, run, event.id])

  // เข้าขั้นตรวจ / เปลี่ยนตัวเลือกที่มีผลกับผลตรวจ → ตรวจใหม่อัตโนมัติ (ล้มเหลวแล้วรอกดเอง)
  useEffect(() => {
    if (stage !== 'check' || !stale || checking || locked || build.tooMany || failedKey === payloadKey) return
    const t = window.setTimeout(() => { void runCheck() }, 300)
    return () => window.clearTimeout(t)
  }, [stage, stale, checking, locked, build.tooMany, failedKey, payloadKey, runCheck])

  // ----- ขั้นที่ 1: อ่านข้อความ -----
  function read() {
    setMsg(null)
    if (locked) return
    if (!text.trim()) { setMsg({ tone: 'err', text: 'วางข้อมูลจากชีตก่อน (คัดลอกทั้งตารางจาก Google Sheets / Excel แล้ววาง)' }); return }
    const delimiter = text.includes('\t') ? '\t' : detectCsvDelimiter(text)
    const recs: PlanSheetRecord[] = parseCsvRecords(text, { delimiter }).map(r => ({ line: r.line, cells: r.cells }))
    if (recs.length === 0) { setMsg({ tone: 'err', text: 'ไม่พบข้อมูลในข้อความที่วาง' }); return }
    const g = planGuessMapping(kind, recs, canMoney)
    setAllRecords(recs)
    setSkipTop(g.skipTop)
    setHasHeader(g.hasHeader)
    setMapping(g.mapping)
    setMoneyHidden(g.moneyHidden)
    setSkipRows(new Set())
    setCheck(null)
    setFilter('all')
    setLimit(PAGE)
    setStage('map')
  }

  async function onFile(e: ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0]
    e.target.value = ''
    if (!f) return
    if (f.size > FILE_MAX_BYTES) { setMsg({ tone: 'err', text: 'ไฟล์ใหญ่เกิน 2 MB — แบ่งเป็นหลายไฟล์' }); return }
    try {
      const t = await f.text()
      setText(t)
      setMsg(looksMisencoded(t)
        ? { tone: 'warn', text: 'ภาษาไทยในไฟล์อาจเพี้ยน — ใน Excel ให้บันทึกเป็น "CSV UTF-8" แล้วเลือกไฟล์ใหม่ (หรือคัดลอกตารางมาวางแทน)' }
        : { tone: 'info', text: `เลือกไฟล์ ${f.name} แล้ว — กด "อ่านข้อมูล"` })
    } catch {
      setMsg({ tone: 'err', text: 'อ่านไฟล์ไม่ได้ — คัดลอกตารางมาวางแทน' })
    }
  }

  // ----- ขั้นที่ 2: จับคู่คอลัมน์ -----
  function toggleHeader(next: boolean) {
    setHasHeader(next)
    setCheck(null)
    if (next) {
      const m = planMappingFromHeader(kind, records[0]?.cells ?? [], width, canMoney)
      if (m.mapping.some(k => k !== PLAN_IMPORT_UNUSED)) {
        setMapping(m.mapping)
        setMoneyHidden(m.moneyHidden)
      }
    } else {
      setMoneyHidden([])
    }
  }

  function readFromTop() {
    setSkipTop(0)
    setHasHeader(false)
    setMoneyHidden([])
    setCheck(null)
  }

  function goCheck() {
    if (missing.length > 0 || build.tooMany || locked) return
    if (!pendingReal.current) clientId.current = newUuid()
    setMsg(null)
    setFilter('all')
    setLimit(PAGE)
    setStage('check')
  }

  // ----- ขั้นที่ 4: นำเข้าจริง -----
  async function doImport() {
    if (busyRef.current || !ready) return
    busyRef.current = true
    setBusy(true)
    setMsg(null)
    const rows = sendable.filter(r => byRow.get(r.row)?.status !== 'error').map(r => r.data)
    pendingReal.current = true
    try {
      const input: PlanImportInput = {
        client_id: clientId.current, kind, rows, dry_run: false, create_categories: createCats, create_vendors: wantVendors,
      }
      const res = await run('wplan_import', { p_event_id: event.id, p: input })
      if (res.ok) {
        pendingReal.current = false
        setResult(res.data)
        setStage('done')
        return
      }
      if (res.answered) pendingReal.current = false
      if (res.hint === PLAN_HINT.importInvalid) {
        // ระหว่างนี้ข้อมูลเปลี่ยน (เช่น มีคนเพิ่มรายการเดียวกัน) → ตรวจใหม่ให้เห็นแถวที่ต้องแก้
        setMsg({ tone: 'err', text: res.error })
        setCheck(null)
      } else {
        setMsg({ tone: res.answered ? 'err' : 'warn', text: res.error })
      }
    } finally {
      busyRef.current = false
      setBusy(false)
    }
  }

  const finish = () => { if (result) onDone(result) }
  const close = stage === 'done' ? finish : onClose

  // ----- หน้าตา -----
  const headerCells = records[0]?.cells ?? []
  const body = hasHeader ? records.slice(1) : records
  const preview = body.slice(0, PREVIEW_ROWS)
  const fieldLabel = (key: string) => fields.find(f => f.key === key)?.label ?? key

  const subtitle = stage === 'input'
    ? 'คัดลอกทั้งตารางจาก Google Sheets / Excel แล้ววาง'
    : stage === 'done'
      ? `${PLAN_IMPORT_KIND_LABEL[kind]} — เสร็จแล้ว`
      : `${PLAN_IMPORT_KIND_LABEL[kind]} · ${build.dataRows.toLocaleString('en-US')} แถว`

  let footer: JSX.Element
  if (stage === 'input') {
    footer = (
      <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <button type="button" className="btn-secondary" onClick={onClose}>ยกเลิก</button>
        <button type="button" className="btn-primary" onClick={read} disabled={locked}>
          <ListChecks {...ICON_SM} />
          อ่านข้อมูล
        </button>
      </div>
    )
  } else if (stage === 'map') {
    footer = (
      <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <button type="button" className="btn-secondary" onClick={() => { setStage('input'); setMsg(null) }}>
          <ArrowLeft {...ICON_SM} />
          แก้ข้อความ
        </button>
        <button type="button" className="btn-primary" onClick={goCheck} disabled={locked || missing.length > 0 || build.tooMany || build.rows.length === 0}>
          ถัดไป: ตรวจข้อมูล
          <ArrowRight {...ICON_SM} />
        </button>
      </div>
    )
  } else if (stage === 'check') {
    footer = (
      <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <button type="button" className="btn-secondary" onClick={() => { setStage('map'); setMsg(null) }} disabled={busy}>
          <ArrowLeft {...ICON_SM} />
          จับคู่คอลัมน์
        </button>
        <button type="button" className="btn-secondary" onClick={() => void runCheck()} disabled={busy || checking || locked}>
          <RefreshCw {...ICON_SM} className={checking ? 'animate-spin' : undefined} />
          ตรวจอีกครั้ง
        </button>
        <button type="button" className="btn-primary" onClick={() => void doImport()} disabled={!ready || busy}>
          <Upload {...ICON_SM} />
          {busy ? 'กำลังนำเข้า...' : `นำเข้า ${counts.ok.toLocaleString('en-US')} รายการ`}
        </button>
      </div>
    )
  } else {
    footer = (
      <div className="flex justify-end">
        <button type="button" className="btn-primary" onClick={finish}>
          <CheckCircle2 {...ICON_SM} />
          เสร็จ
        </button>
      </div>
    )
  }

  return (
    <DialogShell
      title="นำเข้าจากชีต"
      subtitle={subtitle}
      icon={<Upload {...ICON} />}
      busy={busy}
      wide
      onClose={close}
      footer={
        <>
          {lockText && stage !== 'done' && <DialogMessage tone="warn" text={lockText} />}
          {msg && <DialogMessage tone={msg.tone} text={msg.text} />}
          {footer}
        </>
      }
    >
      {stage === 'input' && (
        <>
          <fieldset className="space-y-1.5">
            <legend className="field-label">นำเข้าเป็น</legend>
            <div className="flex flex-wrap gap-1.5">
              {kinds.map(k => (
                <button
                  key={k}
                  type="button"
                  className="chip-toggle lift-hover lift-seg min-h-[44px]"
                  aria-pressed={kind === k}
                  onClick={() => { setKind(k); setMsg(null) }}
                >
                  {PLAN_IMPORT_KIND_LABEL[k]}
                </button>
              ))}
            </div>
            <p className="field-hint">
              คอลัมน์ที่อ่านได้: {fields.map(f => `${f.label}${f.required ? ' *' : ''}`).join(' · ')}
              {kind === 'tasks' && ' — ไม่มีช่วงเวลาแต่มีวันครบกำหนด ระบบเลือกช่วงให้ ; แถวหัวข้ออย่าง "ล่วงหน้า 6 เดือน" ใช้กับแถวถัดไป'}
              {kind === 'payments' && ' — ช่อง "จ่ายแล้ว" ใส่ TRUE/FALSE, ✓ หรือ "จ่ายแล้ว"/"ค้างจ่าย" ได้ ; แถว "รวม" ท้ายตารางไม่นำเข้า'}
            </p>
          </fieldset>
          <div>
            <label className="field-label" htmlFor="plan-import-text">วางข้อมูลจากชีต (คัดลอกทั้งตารางจาก Google Sheets / Excel แล้ววาง)</label>
            <textarea
              id="plan-import-text"
              className="input min-h-[200px] font-normal"
              rows={9}
              value={text}
              placeholder={EXAMPLE[kind]}
              spellCheck={false}
              onChange={e => setText(e.target.value)}
            />
            <p className="field-hint">
              มีหัวตารางหรือไม่ก็ได้ (ระบบเดาให้ แล้วปรับเองได้) · วันที่ใส่ได้ทั้ง 11/12/2569, 2026-12-11, 11-Dec-2026, 11 ธ.ค. 69 ·
              นำเข้าได้ครั้งละไม่เกิน 500 แถว · รายการที่มีอยู่แล้วจะถูกข้าม ไม่เพิ่มซ้ำ
            </p>
          </div>
          <label className="btn-secondary w-fit cursor-pointer">
            <FileUp {...ICON_SM} />
            หรือเลือกไฟล์ CSV
            <input type="file" accept=".csv,.tsv,.txt,text/csv,text/tab-separated-values,text/plain" className="sr-only" onChange={e => void onFile(e)} />
          </label>
        </>
      )}

      {stage === 'map' && (
        <>
          <section className="space-y-2">
            <h4 className="section-title">จับคู่คอลัมน์</h4>
            <p className="text-sm text-gray-700">
              {build.dataRows.toLocaleString('en-US')} แถว · {width} คอลัมน์ — เลือกว่าแต่ละคอลัมน์คือช่องไหน (คอลัมน์ที่ไม่ใช้ = ไม่นำเข้า)
            </p>
            {skipTop > 0 && (
              <div className="alert-info flex-wrap">
                <span className="min-w-0 break-words">ข้าม {skipTop} บรรทัดบนสุด (อยู่เหนือหัวตาราง)</span>
                <button type="button" className="btn-ghost min-h-[44px]" onClick={readFromTop}>อ่านตั้งแต่บรรทัดแรก</button>
              </div>
            )}
            <button
              type="button"
              role="switch"
              aria-checked={hasHeader}
              onClick={() => toggleHeader(!hasHeader)}
              className="flex min-h-[44px] w-full items-center justify-between gap-3 text-left text-sm font-semibold text-gray-900"
            >
              <span className="min-w-0">มีหัวตาราง (แถวแรกเป็นชื่อคอลัมน์ ไม่นำเข้า)</span>
              <span aria-hidden="true" className={clsx('switch', hasHeader && 'switch-on')}>
                <span className="switch-knob" />
              </span>
            </button>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {Array.from({ length: width }, (_, j) => {
                const head = hasHeader ? (headerCells[j] ?? '').trim() : ''
                const sample = (body.find(r => (r.cells[j] ?? '').trim() !== '')?.cells[j] ?? '').trim()
                const label = head ? `“${head.slice(0, 30)}”` : sample ? `เช่น ${sample.slice(0, 30)}` : '(ว่าง)'
                return (
                  <div key={j} className="min-w-0">
                    <label className="field-label truncate" htmlFor={`plan-import-col-${j}`}>
                      คอลัมน์ {planColumnLetter(j)} · {label}
                    </label>
                    <select
                      id={`plan-import-col-${j}`}
                      className="input"
                      value={mapping[j] ?? PLAN_IMPORT_UNUSED}
                      onChange={e => { setMapping(m => planSetMapping(m, j, e.target.value)); setCheck(null) }}
                    >
                      <option value={PLAN_IMPORT_UNUSED}>ไม่ใช้</option>
                      {fields.map(f => <option key={f.key} value={f.key}>{f.label}{f.required ? ' *' : ''}</option>)}
                    </select>
                  </div>
                )
              })}
            </div>
            {moneyHidden.length > 0 && (
              <DialogMessage
                tone="info"
                text={`คอลัมน์ ${moneyHidden.map(planColumnLetter).join(', ')} เป็นยอดเงิน — ไม่นำเข้า: ${PLAN_NO_MONEY_MSG}`}
              />
            )}
            {missing.length > 0 && (
              <DialogMessage tone="err" text={`เลือกคอลัมน์ของช่อง ${missing.map(f => `"${f.label}"`).join(', ')} ก่อน`} />
            )}
            {build.tooMany && (
              <DialogMessage tone="err" text={`${PLAN_IMPORT_TOO_MANY_MSG} (ตอนนี้มี ${build.sendRows.toLocaleString('en-US')} แถว)`} />
            )}
          </section>

          {preview.length > 0 && (
            <section className="space-y-2">
              <h4 className="section-title">ตัวอย่าง {preview.length} แถวแรก</h4>
              <div className="table-wrap rounded-lg border border-gray-200">
                <table className="table-soft text-sm">
                  <thead>
                    <tr>
                      <th className="w-12">บรรทัด</th>
                      {Array.from({ length: width }, (_, j) => (
                        <th key={j} className={clsx(!mapping[j] && 'text-gray-400')}>
                          {planColumnLetter(j)} · {mapping[j] ? fieldLabel(mapping[j]) : 'ไม่ใช้'}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {preview.map(r => (
                      <tr key={r.line}>
                        <td className="text-gray-500">{r.line}</td>
                        {Array.from({ length: width }, (_, j) => (
                          <td key={j} className={clsx('whitespace-nowrap', !mapping[j] && 'text-gray-400')}>
                            {(r.cells[j] ?? '').trim().slice(0, 40)}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          )}
        </>
      )}

      {stage === 'check' && (
        <>
          <p className="text-sm text-gray-800" aria-live="polite">
            พร้อมนำเข้า {counts.ok.toLocaleString('en-US')} · ซ้ำ (ข้าม) {counts.dup.toLocaleString('en-US')} · มีปัญหา {counts.bad.toLocaleString('en-US')}
            {' '}· ไม่นำเข้า {counts.skip.toLocaleString('en-US')}
            {checking ? ' · กำลังตรวจกับข้อมูลเดิม...' : ''}
          </p>
          {build.warnings.map(w => <DialogMessage key={w} tone="warn" text={w} />)}

          {/* ใช้ผลตรวจล่าสุดแม้กำลังตรวจใหม่ — ช่องติ๊กไม่หายไประหว่างตรวจ */}
          {check && check.result.new_categories.length > 0 && (
            <label className="flex min-h-[44px] items-start gap-2 text-sm text-gray-800">
              <input type="checkbox" className="mt-0.5 h-5 w-5 shrink-0" checked={createCats} onChange={e => setCreateCats(e.target.checked)} />
              <span className="min-w-0 break-words">
                สร้างหมวดใหม่ {check.result.new_categories.length} หมวด: {check.result.new_categories.join(', ')}
                {!createCats && ' — ไม่สร้าง = แถวของหมวดเหล่านี้นำเข้าไม่ได้'}
              </span>
            </label>
          )}
          {kind === 'payments' && check && check.result.new_vendors.length > 0 && (
            <label className="flex min-h-[44px] items-start gap-2 text-sm text-gray-800">
              <input type="checkbox" className="mt-0.5 h-5 w-5 shrink-0" checked={createVendors} onChange={e => setCreateVendors(e.target.checked)} />
              <span className="min-w-0 break-words">
                สร้างเวนเดอร์ใหม่ {check.result.new_vendors.length} ราย (สถานะ &quot;{PLAN_VENDOR_STATUS_LABEL.booked}&quot;): {check.result.new_vendors.join(', ')}
              </span>
            </label>
          )}
          {counts.bad > 0 && (
            <div className="alert-warn flex-col items-stretch">
              <p className="min-w-0 break-words">
                มี {counts.bad.toLocaleString('en-US')} แถวที่ต้องแก้ — แก้ในชีตแล้ววางใหม่ หรือข้ามแถวเหล่านั้นแล้วนำเข้าที่เหลือ
              </p>
              <label className="flex min-h-[44px] items-center gap-2 text-sm">
                <input type="checkbox" className="h-5 w-5 shrink-0" checked={skipBad} onChange={e => setSkipBad(e.target.checked)} />
                ข้ามแถวที่มีปัญหา ({counts.bad.toLocaleString('en-US')} แถว) แล้วนำเข้าที่เหลือ
              </label>
            </div>
          )}
          {!stale && !checking && counts.ok === 0 && counts.dup > 0 && counts.bad === 0 && (
            <DialogMessage tone="info" text="ทุกแถวมีอยู่แล้ว — ไม่มีรายการใหม่ให้นำเข้า" />
          )}

          <div className="flex flex-wrap gap-1.5" role="group" aria-label="กรองแถว">
            {(Object.keys(FILTER_LABEL) as Filter[]).map(f => (
              <button
                key={f}
                type="button"
                className="chip-toggle lift-hover lift-seg min-h-[44px]"
                aria-pressed={filter === f}
                onClick={() => { setFilter(f); setLimit(PAGE) }}
              >
                {FILTER_LABEL[f]} ({(f === 'all' ? build.rows.length : counts[f]).toLocaleString('en-US')})
              </button>
            ))}
          </div>

          {shownRows.length === 0 ? (
            <p className="empty-state">ไม่มีแถวในหมวดนี้</p>
          ) : (
            <ul className="space-y-2">
              {shownRows.slice(0, limit).map(r => {
                const s = statusOf(r)
                const d = describe(kind, r, canMoney)
                const muted = s.kind === 'skip' || s.kind === 'ignored'
                return (
                  <li key={r.row} className={clsx('card space-y-1 p-3', muted && 'opacity-70')}>
                    <div className="flex items-start justify-between gap-2">
                      <p className={clsx('min-w-0 break-words font-semibold', muted ? 'text-gray-600' : 'text-gray-900')}>
                        {s.kind === 'ignored' ? (r.data as { title?: string; name?: string }).title ?? (r.data as { name?: string }).name ?? '' : d.title}
                      </p>
                      <span className="shrink-0 text-xs text-gray-500">บรรทัด {r.row}</span>
                    </div>
                    {s.kind !== 'ignored' && d.details && <p className="break-words text-sm text-gray-600">{d.details}</p>}
                    <p className={clsx(
                      'break-words text-sm',
                      s.kind === 'bad' && 'text-red-700',
                      s.kind === 'dup' && 'text-amber-800',
                      s.kind === 'ok' && 'text-green-700',
                      (s.kind === 'wait' || muted) && 'text-gray-600',
                    )}>
                      {s.text}
                    </p>
                    {r.notes.map(n => <p key={n} className="break-words text-xs text-gray-600">• {n}</p>)}
                    {s.kind !== 'ignored' && (
                      <button
                        type="button"
                        className="chip-toggle min-h-[44px]"
                        aria-pressed={skipRows.has(r.row)}
                        onClick={() => setSkipRows(cur => {
                          const next = new Set(cur)
                          if (next.has(r.row)) next.delete(r.row)
                          else next.add(r.row)
                          return next
                        })}
                      >
                        ข้ามแถวนี้
                      </button>
                    )}
                  </li>
                )
              })}
            </ul>
          )}
          {shownRows.length > limit && (
            <button type="button" className="btn-secondary w-full" onClick={() => setLimit(l => l + PAGE)}>
              แสดงเพิ่ม ({(shownRows.length - limit).toLocaleString('en-US')} แถว)
            </button>
          )}
        </>
      )}

      {stage === 'done' && result && (
        <section className="card space-y-2 p-4" aria-live="polite">
          <p className="flex items-center gap-2 text-lg font-semibold text-gray-900">
            <CheckCircle2 {...ICON} className="shrink-0 text-green-700" />
            {result.already_imported
              ? `ชุดนี้นำเข้าไปแล้วก่อนหน้า (${result.created.toLocaleString('en-US')} รายการ) — ไม่ได้เพิ่มซ้ำ`
              : `นำเข้า ${result.created.toLocaleString('en-US')} รายการแล้ว`}
          </p>
          <p className="text-sm text-gray-700">
            ข้ามรายการที่ซ้ำ {result.counts.duplicate.toLocaleString('en-US')} รายการ
            {skipBad && counts.bad > 0 ? ` · ไม่นำเข้าแถวที่มีปัญหา ${counts.bad.toLocaleString('en-US')} แถว` : ''}
          </p>
          {createCats && result.new_categories.length > 0 && (
            <p className="break-words text-sm text-gray-700">หมวดใหม่: {result.new_categories.join(', ')}</p>
          )}
          {wantVendors && result.new_vendors.length > 0 && (
            <p className="break-words text-sm text-gray-700">เวนเดอร์ใหม่ (จองแล้ว): {result.new_vendors.join(', ')}</p>
          )}
          <p className="text-sm text-gray-600">ดูรายการได้ที่ส่วน &quot;{KIND_GOES_TO[kind]}&quot;</p>
        </section>
      )}
    </DialogShell>
  )
}
