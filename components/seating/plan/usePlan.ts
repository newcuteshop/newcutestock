'use client'
// ===== แท็บ "วางแผนงาน": ข้อมูลของงาน 1 งาน + ตัวเรียก RPC (runner) =====
// - โหลดช้า: ไม่เรียกฐานข้อมูลเลยจนกว่าจะเปิดแท็บครั้งแรก (active) — แท็บอื่นของงานไม่ช้าลง
// - โหลดใหม่ทั้งชุด (wplan_get) ทุก PLAN_POLL_MS ตอนแท็บแสดงอยู่และหน้าไม่ถูกซ่อน ; กลับมาเห็นหน้า = โหลดทันที
//   โหลดไม่สำเร็จแต่มีข้อมูลเดิม = ข้อมูลเดิมอยู่ + syncError (แตะเพื่อลองใหม่)
// - ยังไม่รัน fix-33 → status 'missing' (แท็บแจ้งให้รันไฟล์ — แท็บอื่นใช้ได้ปกติ) ; ไม่มีสิทธิ์ผังงานแต่ง (42501) → 'denied'
// - run(): เรียก RPC → แปลผลด้วย PLAN_PARSERS → ใส่ผลลงข้อมูลบนจอให้เอง (แถว/สรุป/ลบ/เรียงลำดับ) — ไม่ throw
//   เครื่องอื่นแก้ก่อน (version_conflict / stale_list) / แถวถูกลบจากเครื่องอื่น (not_found) / สิทธิ์ยอดเงินเปลี่ยน (no_money)
//   / ไม่รู้ผล → โหลดใหม่ให้เอง (planShouldReload — ทุกส่วนของแท็บใช้กติกาเดียวกัน)
//   ยอดรวมทุกตัวมาจากเซิร์ฟเวอร์ (summary ของผลการบันทึก) — หน้าจอไม่คำนวณยอดเอง
//   บันทึกหลายแถวซ้อนกัน = ใส่เฉพาะแถว แล้วโหลดใหม่ครั้งเดียวเมื่อครบ (summary ไม่มีเวลากำกับ — ผลที่มาทีหลังอาจเก่ากว่า)
import { useCallback, useEffect, useMemo, useRef, useState, type Dispatch, type SetStateAction } from 'react'
import { createClient } from '@/lib/supabase/client'
import {
  UNSURE_MSG, isVersionConflictText, planErrorText, planHint, planMissing, seatRpc,
} from '@/components/seating/rpc'
import {
  FIX33_MISSING_MSG, PLAN_BAD_REPLY_MSG, PLAN_HINT, PLAN_KIT_GROUPS, PLAN_PARSERS, PLAN_PERIOD_KEYS, PLAN_POLL_MS, PLAN_SYNC_ERROR_MSG,
  type PlanBookResult, type PlanBundle, type PlanCallResult, type PlanCategoriesResult, type PlanCategory, type PlanDeleteResult,
  type PlanImportResult, type PlanKitItem, type PlanPayment, type PlanReorderResult, type PlanRpcArgs, type PlanRpcName,
  type PlanRpcReturn, type PlanRunner, type PlanSummary, type PlanTask, type PlanTimelineRow, type PlanVendor, type PlanWriteResult,
} from './contract'

export type PlanStatus = 'idle' | 'loading' | 'ready' | 'error' | 'missing' | 'denied'

/** อ่านอย่างเดียว (ไม่เปลี่ยนข้อมูล) — เน็ตหลุดตอนอ่าน = บอกให้ลองใหม่ ไม่ต้องโหลดใหม่ทั้งชุด */
export const PLAN_NET_MSG = 'เชื่อมต่อเซิร์ฟเวอร์ไม่สำเร็จ — ตรวจอินเทอร์เน็ตแล้วลองใหม่'

export interface PlanState {
  status: PlanStatus
  data: PlanBundle | null
  /** ข้อความตอนโหลดครั้งแรกไม่สำเร็จ / ยังไม่รัน fix-33 */
  error: string | null
  /** โหลดรอบหลังไม่สำเร็จ (ข้อมูลบนจออาจไม่ล่าสุด) */
  syncError: string | null
  lastSyncAt: number | null
  run: PlanRunner
  /** โหลดใหม่ทั้งชุด (ไม่ throw) */
  reload: () => Promise<void>
  setData: Dispatch<SetStateAction<PlanBundle | null>>
}

// ---------------------------------------------------------------------------
// ใส่ผลของ RPC ลงข้อมูลบนจอ (ฟังก์ชันล้วน — ชุดทดสอบเรียกตรงได้)
// ---------------------------------------------------------------------------

const PERIOD_IDX = new Map(PLAN_PERIOD_KEYS.map((k, i) => [k, i]))
const GRP_IDX = new Map(PLAN_KIT_GROUPS.map((k, i) => [k, i]))

function upsertById<T extends { id: string }>(list: readonly T[], row: T): T[] {
  const i = list.findIndex(x => x.id === row.id)
  if (i < 0) return [...list, row]
  const out = list.slice()
  out[i] = row
  return out
}

// เรียงตามกติกาเดียวกับ wplan_get (sort แบบคงลำดับเดิมเมื่อเท่ากัน — แถวใหม่ต่อท้ายกลุ่มของมัน)
export function sortCategories(list: readonly PlanCategory[]): PlanCategory[] {
  return list.slice().sort((a, b) => a.sort - b.sort || a.name.localeCompare(b.name, 'th'))
}
export function sortTasks(list: readonly PlanTask[]): PlanTask[] {
  return list.slice().sort((a, b) => (PERIOD_IDX.get(a.period) ?? 99) - (PERIOD_IDX.get(b.period) ?? 99) || a.sort - b.sort)
}
export function sortVendors(list: readonly PlanVendor[]): PlanVendor[] {
  return list.slice().sort((a, b) => a.sort - b.sort)
}
export function sortPayments(list: readonly PlanPayment[]): PlanPayment[] {
  return list.slice().sort((a, b) => {
    if (a.due_date !== b.due_date) {
      if (a.due_date === null) return 1
      if (b.due_date === null) return -1
      return a.due_date < b.due_date ? -1 : 1
    }
    return a.created_at < b.created_at ? -1 : a.created_at > b.created_at ? 1 : 0
  })
}
export function sortTimeline(list: readonly PlanTimelineRow[]): PlanTimelineRow[] {
  return list.slice().sort((a, b) => {
    if (a.time_at === b.time_at) return 0
    if (a.time_at === null) return 1
    if (b.time_at === null) return -1
    return a.time_at < b.time_at ? -1 : 1
  })
}
export function sortKit(list: readonly PlanKitItem[]): PlanKitItem[] {
  return list.slice().sort((a, b) => (GRP_IDX.get(a.grp) ?? 99) - (GRP_IDX.get(b.grp) ?? 99) || a.sort - b.sort)
}


/** RPC ที่ไม่เปลี่ยนข้อมูล (อ่านประวัติ / ตรวจนำเข้าแบบไม่บันทึก) */
export function planIsRead(fn: PlanRpcName, args: unknown): boolean {
  if (fn === 'wplan_get' || fn === 'wplan_history') return true
  if (fn === 'wplan_import') {
    const p = args && typeof args === 'object' ? (args as { p?: { dry_run?: unknown } }).p : undefined
    return !!p && p.dry_run === true
  }
  return false
}

/**
 * ตัวนับการบันทึกที่กำลังวิ่ง (ฟังก์ชันล้วน — ชุดทดสอบเรียกตรงได้)
 * summary ของผลบันทึกไม่มีเวลากำกับ: ถ้าบันทึก 2 แถวพร้อมกัน (ติ๊กเช็คลิสต์ 2 ข้อติดกัน / เปลี่ยนสถานะเวนเดอร์ 2 ร้าน)
 * ผลที่มาถึงทีหลังอาจคำนวณก่อนอีกรายการบันทึกเสร็จ → ยอดรวมบนจอถอยหลังจนถึงรอบโหลดถัดไป
 * กติกา: ช่วงที่มีการบันทึกซ้อนกัน (เริ่มรายการใหม่ระหว่างที่อีกรายการยังไม่ได้คำตอบ) = ใส่เฉพาะแถว ไม่ใส่ summary
 *        แล้วโหลดใหม่ทั้งชุด 1 ครั้งเมื่อการบันทึกทุกรายการในช่วงนั้นได้คำตอบครบ ; บันทึกทีละรายการ = ใส่ summary ตามปกติ
 */
export interface PlanWriteDone {
  /** ใส่ summary ของผลนี้ได้ (ไม่มีการบันทึกอื่นซ้อน) */
  summary: boolean
  /** การบันทึกที่ซ้อนกันจบครบแล้ว → โหลดใหม่ทั้งชุด 1 ครั้งเพื่อให้ยอดรวมตรงฐานข้อมูล */
  reload: boolean
}
export interface PlanWriteTracker {
  start: () => void
  finish: () => PlanWriteDone
  /** จำนวนที่ยังไม่ได้คำตอบ */
  inFlight: () => number
}
export function createPlanWriteTracker(): PlanWriteTracker {
  let n = 0
  let overlapped = false
  return {
    start() {
      if (n > 0) overlapped = true
      n++
    },
    finish() {
      n = Math.max(0, n - 1)
      const mixed = overlapped
      if (n === 0) overlapped = false
      return { summary: !mixed, reload: mixed && n === 0 }
    },
    inFlight: () => n,
  }
}

/**
 * ผลของ RPC → ข้อมูลบนจอชุดใหม่ (ไม่แก้ของเดิม) — ผลที่ไม่ต้องใส่ (อ่านประวัติ / ตรวจนำเข้า) คืนชุดเดิม
 * wplan_import ที่บันทึกจริง: ใส่เฉพาะ summary (runner โหลดใหม่ทั้งชุดต่อให้)
 * useSummary = false → ใส่เฉพาะแถว คง summary เดิม (มีการบันทึกอื่นซ้อน — ดู createPlanWriteTracker)
 */
export function applyPlanResult(d: PlanBundle, fn: PlanRpcName, result: unknown, useSummary = true): PlanBundle {
  const withSummary = (x: PlanBundle, s: PlanSummary | null | undefined): PlanBundle => {
    if (!s || !useSummary) return x
    return { ...x, summary: s, today: s.today || x.today }
  }
  switch (fn) {
    case 'wplan_get':
      return result as PlanBundle
    case 'wplan_history':
      return d
    case 'wplan_save_settings':
    case 'wplan_save_budget': {
      const r = result as PlanBookResult
      return withSummary({ ...d, book: r.book }, r.summary)
    }
    case 'wplan_save_category': {
      const r = result as PlanWriteResult<PlanCategory>
      return withSummary({ ...d, categories: sortCategories(upsertById(d.categories, r.row)) }, r.summary)
    }
    case 'wplan_save_category_budgets': {
      const r = result as PlanCategoriesResult
      return withSummary({ ...d, categories: sortCategories(r.categories) }, r.summary)
    }
    case 'wplan_save_task': {
      const r = result as PlanWriteResult<PlanTask>
      return withSummary({ ...d, tasks: sortTasks(upsertById(d.tasks, r.row)) }, r.summary)
    }
    case 'wplan_save_vendor': {
      const r = result as PlanWriteResult<PlanVendor>
      const v = r.row
      // ชื่อเวนเดอร์เปลี่ยน → รายการจ่ายที่ผูกอยู่แสดงชื่อใหม่ทันที (เซิร์ฟเวอร์ส่งชื่อปัจจุบันเสมอเมื่อโหลดใหม่)
      const payments = d.payments.some(p => p.vendor_id === v.id && p.vendor_name !== v.name)
        ? d.payments.map(p => (p.vendor_id === v.id ? { ...p, vendor_name: v.name } : p))
        : d.payments
      return withSummary({ ...d, vendors: sortVendors(upsertById(d.vendors, v)), payments }, r.summary)
    }
    case 'wplan_save_payment':
    case 'wplan_set_payment_cancelled':
    case 'wplan_set_payment_file': {
      const r = result as PlanWriteResult<PlanPayment>
      return withSummary({ ...d, payments: sortPayments(upsertById(d.payments, r.row)) }, r.summary)
    }
    case 'wplan_save_timeline': {
      const r = result as PlanWriteResult<PlanTimelineRow>
      return withSummary({ ...d, timeline: sortTimeline(upsertById(d.timeline, r.row)) }, r.summary)
    }
    case 'wplan_save_kit_item': {
      const r = result as PlanWriteResult<PlanKitItem>
      return withSummary({ ...d, kit: sortKit(upsertById(d.kit, r.row)) }, r.summary)
    }
    case 'wplan_delete': {
      const r = result as PlanDeleteResult
      const drop = <T extends { id: string }>(list: readonly T[]): T[] => list.filter(x => x.id !== r.id)
      let next: PlanBundle = d
      if (r.kind === 'category') next = { ...d, categories: drop(d.categories) }
      else if (r.kind === 'task') next = { ...d, tasks: drop(d.tasks) }
      else if (r.kind === 'vendor') next = { ...d, vendors: drop(d.vendors) }
      else if (r.kind === 'timeline') next = { ...d, timeline: drop(d.timeline) }
      else if (r.kind === 'kit') next = { ...d, kit: drop(d.kit) }
      return withSummary(next, r.summary)
    }
    case 'wplan_reorder': {
      const r = result as PlanReorderResult
      const byId = new Map(r.rows.map(x => [x.id, x]))
      const patch = <T extends { id: string; sort: number; updated_at: string }>(list: readonly T[]): T[] =>
        list.map(x => {
          const n = byId.get(x.id)
          return n ? { ...x, sort: n.sort, updated_at: n.updated_at || x.updated_at } : x
        })
      if (r.kind === 'category') return { ...d, categories: sortCategories(patch(d.categories)) }
      if (r.kind === 'task') return { ...d, tasks: sortTasks(patch(d.tasks)) }
      return { ...d, kit: sortKit(patch(d.kit)) }
    }
    case 'wplan_import': {
      const r = result as PlanImportResult
      return r.dry_run ? d : withSummary(d, r.summary)
    }
    default:
      return d
  }
}

function errCode(err: unknown): string {
  if (!err || typeof err !== 'object') return ''
  const c = (err as { code?: unknown }).code
  return c === null || c === undefined ? '' : String(c)
}

/** ผลของ RPC (ไม่สำเร็จ) → ข้อความ + ชนิด — แยกไว้ให้ชุดทดสอบเรียกตรงได้ */
export function planFailure(
  err: unknown, answered: boolean, read: boolean,
): { ok: false; error: string; hint: string | null; conflict: boolean; missing: boolean; answered: boolean } {
  const missing = planMissing(err)
  const hint = planHint(err)
  const text = missing ? FIX33_MISSING_MSG : !answered ? (read ? PLAN_NET_MSG : UNSURE_MSG) : planErrorText(err)
  const conflict = answered && !missing && (
    isVersionConflictText(text) || hint === PLAN_HINT.versionConflict || hint === PLAN_HINT.staleList
  )
  return { ok: false, error: text, hint, conflict, missing, answered }
}

/**
 * บันทึกไม่สำเร็จแล้วต้องโหลดใหม่ทั้งชุดไหม (ทุกส่วนของแท็บใช้กติกาเดียวกันที่ runner — ส่วนย่อยไม่ต้องสั่งเอง)
 * - เครื่องอื่นแก้ก่อน / รายการเปลี่ยน (conflict) · สิทธิ์ยอดเงินเปลี่ยน (no_money) · สิทธิ์ถูกถอน (42501)
 * - แถว/หมวด/เวนเดอร์ที่อ้างถึงถูกลบจากเครื่องอื่นแล้ว (not_found) — ไม่นับเป็น conflict เพื่อให้ป็อปอัปยังแก้ต่อได้
 *   (เช่นเลือกหมวดใหม่แทนหมวดที่ถูกลบ) แต่รายการบนจอต้องตรงกับฐานข้อมูล
 * - ไม่รู้ผล (เน็ตหลุดระหว่างบันทึก)
 * อ่านอย่างเดียว (ประวัติ / ตรวจนำเข้า) ไม่โหลดใหม่ ; ยังไม่รัน fix-33 = เปลี่ยนเป็นหน้าประกาศแทน
 */
export function planShouldReload(
  f: Pick<ReturnType<typeof planFailure>, 'conflict' | 'hint' | 'missing' | 'answered'>, read: boolean, code: string,
): boolean {
  if (read || f.missing) return false
  return f.conflict || !f.answered || code === '42501' || f.hint === PLAN_HINT.noMoney || f.hint === PLAN_HINT.notFound
}

// ---------------------------------------------------------------------------
// hook
// ---------------------------------------------------------------------------

export function usePlan(eventId: string, active: boolean): PlanState {
  const sb = useMemo(() => createClient(), [])
  const [status, setStatus] = useState<PlanStatus>('idle')
  const [data, setData] = useState<PlanBundle | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [syncError, setSyncError] = useState<string | null>(null)
  const [lastSyncAt, setLastSyncAt] = useState<number | null>(null)

  const alive = useRef(true)
  const busy = useRef(false)
  const again = useRef(false)
  const hasData = useRef(false)
  /** นับการบันทึกที่สำเร็จ — ผลโหลดที่เริ่มก่อนการบันทึกล่าสุดอาจเก่ากว่าบนจอ → ทิ้งแล้วโหลดใหม่ */
  const writeGen = useRef(0)
  const eventRef = useRef(eventId)
  eventRef.current = eventId
  const reloadRef = useRef<() => Promise<void>>(async () => {})
  /** การบันทึกที่ซ้อนกัน → ไม่ใส่ summary ที่อาจเก่า แล้วโหลดใหม่ครั้งเดียวเมื่อครบ (createPlanWriteTracker) */
  const writes = useMemo(() => createPlanWriteTracker(), [])

  useEffect(() => {
    alive.current = true
    return () => { alive.current = false }
  }, [])

  const reload = useCallback(async () => {
    const id = eventRef.current
    if (!id) return
    if (busy.current) { again.current = true; return }
    busy.current = true
    const gen = writeGen.current
    if (!hasData.current) setStatus('loading')
    try {
      const res = await seatRpc(sb, 'wplan_get', { p_event_id: id })
      if (!alive.current || eventRef.current !== id) return
      if (!res.ok) {
        if (planMissing(res.error)) {
          setStatus('missing')
          setError(FIX33_MISSING_MSG)
          return
        }
        if (res.answered && errCode(res.error) === '42501') {
          // ไม่มีสิทธิ์ใช้ระบบผังงานแต่ง (หรือสิทธิ์ถูกถอนระหว่างใช้งาน) — wplan_get ไม่ปฏิเสธเรื่องยอดเงิน
          setStatus('denied')
          setError(planErrorText(res.error))
          return
        }
        if (hasData.current) { setSyncError(PLAN_SYNC_ERROR_MSG); return }
        setStatus('error')
        setError(res.answered ? planErrorText(res.error) : PLAN_NET_MSG)
        return
      }
      const b = PLAN_PARSERS.wplan_get(res.data)
      if (!b || b.event_id !== id) {
        if (hasData.current) setSyncError(PLAN_SYNC_ERROR_MSG)
        else { setStatus('error'); setError(PLAN_BAD_REPLY_MSG) }
        return
      }
      if (gen !== writeGen.current) { again.current = true; return }
      hasData.current = true
      setData(b)
      setStatus('ready')
      setError(null)
      setSyncError(null)
      setLastSyncAt(Date.now())
    } finally {
      busy.current = false
      if (again.current) {
        again.current = false
        void reloadRef.current()
      }
    }
  }, [sb])
  reloadRef.current = reload

  const run = useCallback(async <K extends PlanRpcName>(fn: K, args: PlanRpcArgs[K]): Promise<PlanCallResult<PlanRpcReturn[K]>> => {
    const read = planIsRead(fn, args)
    if (!read) writes.start()
    let done: PlanWriteDone = { summary: true, reload: false }
    let res: Awaited<ReturnType<typeof seatRpc>>
    try {
      res = await seatRpc(sb, fn, args as unknown as Record<string, unknown>)
    } finally {
      if (!read) done = writes.finish()
    }
    if (!res.ok) {
      const f = planFailure(res.error, res.answered, read)
      if (alive.current) {
        if (f.missing) {
          setStatus('missing')
          setError(FIX33_MISSING_MSG)
        } else if (planShouldReload(f, read, errCode(res.error)) || done.reload) {
          void reloadRef.current()
        }
      }
      return f
    }
    const parsed = PLAN_PARSERS[fn](res.data) as PlanRpcReturn[K] | null
    if (parsed === null) {
      if (alive.current && !read) void reloadRef.current()
      return { ok: false, error: PLAN_BAD_REPLY_MSG, hint: null, conflict: false, missing: false, answered: true }
    }
    if (!read && alive.current) {
      writeGen.current++
      const useSummary = done.summary
      setData(cur => (cur ? applyPlanResult(cur, fn, parsed, useSummary) : cur))
      if (fn === 'wplan_import' || done.reload) void reloadRef.current()
    }
    return { ok: true, data: parsed }
  }, [sb, writes])

  // เปลี่ยนงาน = ล้างข้อมูล (โหลดใหม่ตอนเปิดใช้)
  useEffect(() => {
    hasData.current = false
    setStatus('idle')
    setData(null)
    setError(null)
    setSyncError(null)
    setLastSyncAt(null)
  }, [eventId])

  // เปิดแท็บครั้งแรก = โหลดทั้งหมด ; เปิดกลับมาอีกครั้ง = โหลดใหม่ให้ล่าสุด
  useEffect(() => {
    if (!active || !eventId) return
    void reloadRef.current()
  }, [active, eventId])

  // โหลดใหม่อัตโนมัติเฉพาะตอนแสดงอยู่ + หน้าไม่ถูกซ่อน ; กลับมาเห็นหน้า = โหลดทันที
  useEffect(() => {
    if (!active || status !== 'ready') return
    let timer: ReturnType<typeof setInterval> | null = null
    const start = () => {
      if (timer || document.visibilityState !== 'visible') return
      timer = setInterval(() => { void reloadRef.current() }, PLAN_POLL_MS)
    }
    const stop = () => {
      if (timer) clearInterval(timer)
      timer = null
    }
    const onVis = () => {
      if (document.visibilityState !== 'visible') stop()
      else {
        void reloadRef.current()
        start()
      }
    }
    start()
    document.addEventListener('visibilitychange', onVis)
    return () => {
      stop()
      document.removeEventListener('visibilitychange', onVis)
    }
  }, [active, status])

  const runner = run as PlanRunner
  return useMemo<PlanState>(() => ({
    status, data, error, syncError, lastSyncAt, run: runner, reload, setData,
  }), [status, data, error, syncError, lastSyncAt, runner, reload])
}
