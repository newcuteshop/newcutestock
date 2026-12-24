'use client'
// ===== ตารางงานของฉัน: ข้อมูลของหน้าจอ (โหลดทีละเดือน / ติ๊กเสร็จ / บันทึก / ลบ / เลิกทำ) =====
// - เก็บงานรายวันไว้ในหน้า: เปลี่ยนเดือนกลับมาเห็นทันที แล้วโหลดใหม่เบื้องหลังเมื่อเก่าเกิน 1 นาที
// - คำตอบของคำขอเก่าที่มาช้า ไม่ทับข้อมูลใหม่กว่า (ลำดับ seq — ดู applyList ใน model.ts)
// - กลับมาที่หน้า / ข้ามเที่ยงคืน → เลื่อน "วันนี้" + โหลดใหม่
// - ใช้ตารางร่วมกับคนอื่น → โหลดเดือนที่ดูอยู่ใหม่เบื้องหลังทุก 1 นาที (pollDue ใน model.ts)
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { isAgendaDay, type AgendaDraft, type AgendaJob, type AgendaOp, type AgendaResult } from '@/lib/agenda'
import { runAgenda, type AgendaMode } from '@/lib/agendaClient'
import { bangkokTodayKey } from '@/lib/format'
import { isMonthKey, monthGridRange, monthOfDay } from '@/components/rental/calendar/dates'
import {
  EMPTY_STORE, applyJobs, applyList, dayForMonth, isShared, liveJob, markStale, msToNextDay, pollDue, rangeAge, removeJobs, savePart, type AgendaStore,
} from './model'

/** left = วันที่ยังไม่ได้บันทึก (ชุดยาวแบ่งส่งหลายส่วน แล้วเน็ตหลุดกลางทาง) */
export type SaveResult = AgendaResult & { left?: number }
export type AgendaFail = Extract<AgendaResult, { ok: false }>
const FRESH_MS = 60_000
const NO_JOBS: readonly AgendaJob[] = []

export function useAgenda({ mode, today: today0, initialDay, range, initial, sheetOpen }: {
  mode: AgendaMode
  today: string
  initialDay: string
  range: { from: string; to: string }
  initial: AgendaResult
  /** เปิดแผ่นเพิ่ม/แก้งานอยู่ = ไม่โหลดเบื้องหลัง (แผ่นงาน b.oncloud อ่านอย่างเดียว ไม่นับ) */
  sheetOpen: boolean
}) {
  const [today, setToday] = useState(today0)
  const [day, setDay] = useState(initialDay)
  const [month, setMonthState] = useState(monthOfDay(initialDay))
  // อายุ 0 = โชว์ทันทีแล้วโหลดซ้ำหนึ่งครั้ง: กดย้อนกลับ/เมนูกลับมา Next ส่งข้อมูลชุดแรกเดิมมาให้ (งานที่เพิ่งเพิ่มจะหายไปจากจอ)
  const [store, setStore] = useState<AgendaStore>(() =>
    initial.ok ? applyList(EMPTY_STORE, 0, range.from, range.to, initial.jobs, 0).store : EMPTY_STORE)
  const [problem, setProblem] = useState<AgendaFail | null>(initial.ok ? null : initial)
  const [pending, setPending] = useState(0)
  // งานที่ติ๊กไปแล้วแต่เซิร์ฟเวอร์ยังไม่ตอบ (โชว์ตามที่ติ๊กก่อน)
  const [ticks, setTicks] = useState<ReadonlyMap<string, boolean>>(new Map())

  const storeRef = useRef(store)
  const seqRef = useRef(0)
  const listRef = useRef(0) // คำขอ list ล่าสุด
  const wantRef = useRef(new Map<string, boolean>())
  const writesRef = useRef(0) // คำสั่งแก้ข้อมูลที่ยังไม่ได้คำตอบ
  const polledRef = useRef(0) // เวลาที่โหลดเบื้องหลังครั้งล่าสุด
  const missedRef = useRef(0) // โหลดเบื้องหลังไม่สำเร็จติดกันกี่ครั้ง
  const loading = pending > 0
  const viewRef = useRef({ day, month, today, loading, sheetOpen })
  viewRef.current = { day, month, today, loading, sheetOpen }
  const alive = useRef(true)
  useEffect(() => {
    alive.current = true
    return () => { alive.current = false }
  }, [])

  const commit = useCallback((next: AgendaStore) => {
    storeRef.current = next
    setStore(next)
  }, [])

  /** ต้องเข้าสู่ระบบใหม่ / ยังไม่ได้รัน SQL → เลิกโชว์ตารางงาน เหลือกล่องบอกวิธีแก้ */
  const block = useCallback((r: AgendaFail) => {
    if (!r.signin && !r.missing) return
    setProblem(r)
    commit(EMPTY_STORE)
  }, [commit])

  const load = useCallback(async (from: string, to: string, quiet = false): Promise<void> => {
    const n = ++seqRef.current
    listRef.current = n
    if (!quiet) setPending(p => p + 1)
    const r = await runAgenda(mode, { op: 'list', from, to })
    if (!alive.current) return
    if (!quiet) setPending(p => p - 1)
    if (!r.ok) {
      // เบื้องหลัง: ของเดิมยังโชว์อยู่ เน็ตสะดุดครั้งสองครั้งไม่ต้องบอก ; พลาดติดกัน 3 ครั้ง = บอก (จอที่เปิดค้างต้องไม่ดูเหมือนเป็นปัจจุบัน)
      // ระหว่างนั้นเพิ่งเปิดแผ่นงานขึ้นมา = ยังไม่บอก (ข้อความเต็มจอจะทำให้ที่พิมพ์อยู่หาย)
      if (quiet && (++missedRef.current < 3 || viewRef.current.sheetOpen)) return
      if (r.signin || r.missing) block(r)
      else if (listRef.current === n) setProblem(r)
      return
    }
    missedRef.current = 0
    if (listRef.current === n) setProblem(null)
    const res = applyList(storeRef.current, n, from, to, r.jobs, Date.now())
    commit(res.store)
    if (res.retry) void load(from, to, quiet)
  }, [mode, block, commit])

  const refresh = useCallback(() => {
    const r = monthGridRange(viewRef.current.month)
    return load(r.from, r.to)
  }, [load])

  // เปลี่ยนเดือน: ไม่มี/เก่า → โหลด (หน่วงนิดเดียว กดเลื่อนรัวๆ ไม่ยิงทุกเดือนที่ผ่าน)
  useEffect(() => {
    const r = monthGridRange(month)
    if (Date.now() - rangeAge(storeRef.current, r.from, r.to) < FRESH_MS) return
    const t = window.setTimeout(() => void load(r.from, r.to), 120)
    return () => window.clearTimeout(t)
  }, [month, load])

  const goDay = useCallback((d: string) => {
    if (!isAgendaDay(d)) return
    setDay(d)
    setMonthState(monthOfDay(d))
  }, [])
  const goMonth = useCallback((m: string) => {
    if (!isMonthKey(m)) return
    setMonthState(m)
    setDay(dayForMonth(m, viewRef.current.today))
  }, [])

  // กลับมาที่หน้า (สลับแอป / ย้อนกลับ) และข้ามเที่ยงคืนเวลาไทย
  useEffect(() => {
    let timer = 0
    function sync(reload: boolean) {
      const v = viewRef.current
      const now = bangkokTodayKey()
      if (now !== v.today) {
        setToday(now)
        if (v.day === v.today) goDay(now) // ดู "วันนี้" ค้างไว้ → ตามไปวันใหม่
      }
      if (reload || now !== v.today) void refresh()
    }
    function arm() {
      window.clearTimeout(timer)
      timer = window.setTimeout(() => { sync(false); arm() }, Math.min(msToNextDay(Date.now()) + 500, 3_600_000))
    }
    function onVisible() {
      if (document.visibilityState !== 'visible') return
      arm()
      const r = monthGridRange(viewRef.current.month)
      sync(Date.now() - rangeAge(storeRef.current, r.from, r.to) > 5_000)
    }
    function onShow(e: PageTransitionEvent) { if (e.persisted) onVisible() }
    arm()
    sync(false)
    document.addEventListener('visibilitychange', onVisible)
    window.addEventListener('pageshow', onShow)
    return () => {
      window.clearTimeout(timer)
      document.removeEventListener('visibilitychange', onVisible)
      window.removeEventListener('pageshow', onShow)
    }
  }, [goDay, refresh])

  // ใช้ตารางร่วมกัน: จอที่เปิดค้างเห็นงานที่อีกคนเพิ่งลง (ดูทุก 5 วินาทีว่าถึงรอบหรือยัง — ถูกข้ามไปก็ได้รอบถัดไปทันที)
  const shared = useMemo(() => isShared(store), [store])
  useEffect(() => {
    if (!shared) return
    const t = window.setInterval(() => {
      const v = viewRef.current
      const r = monthGridRange(v.month)
      const due = pollDue({
        visible: document.visibilityState === 'visible',
        sheetOpen: v.sheetOpen,
        busy: v.loading || writesRef.current > 0,
        lastMs: Math.max(polledRef.current, rangeAge(storeRef.current, r.from, r.to)),
        nowMs: Date.now(),
      })
      if (!due) return
      polledRef.current = Date.now()
      void load(r.from, r.to, true)
    }, 5_000)
    return () => window.clearInterval(t)
  }, [shared, load])

  /** ส่งคำสั่งแก้ข้อมูล — ระหว่างรอคำตอบไม่โหลดเบื้องหลัง */
  const write = useCallback(async (op: AgendaOp): Promise<AgendaResult> => {
    writesRef.current++
    try { return await runAgenda(mode, op) } finally { writesRef.current-- }
  }, [mode])

  /** ติ๊ก/เอาติ๊กออก — โชว์ทันที ; ไม่สำเร็จ = กลับเป็นเดิม + คืนข้อความ */
  const tick = useCallback(async (id: string, done: boolean): Promise<AgendaFail | null> => {
    const want = wantRef.current
    const busy = want.has(id)
    want.set(id, done)
    setTicks(new Map(want))
    if (busy) return null // คำสั่งก่อนหน้ากำลังไป — วนส่งค่าล่าสุดให้เองด้านล่าง
    let fail: AgendaFail | null = null
    for (;;) {
      const sent = want.get(id) === true
      const at = seqRef.current
      const r = await write({ op: 'done', id, done: sent })
      if (!alive.current) return null
      if (!r.ok) { fail = r; break }
      commit(applyJobs(storeRef.current, ++seqRef.current, r.jobs))
      if (seqRef.current !== at + 1) void refresh() // ระหว่างรอมีการแก้/โหลดอื่น — คำตอบนี้อาจเก่ากว่า
      if (want.get(id) === sent) break
    }
    want.delete(id)
    setTicks(new Map(want))
    if (fail) {
      block(fail)
      if (!fail.signin && !fail.missing) void refresh() // ไม่รู้ผลแน่ (เน็ตหลุด) → อ่านของจริง
    }
    return fail
  }, [write, block, commit, refresh])

  /** หลังเพิ่ม/ลบ/กู้คืน: "ชุด N วัน" ของวันอื่นเปลี่ยนตาม → ทุกวันโหลดใหม่เมื่อเปิดดู */
  const settle = useCallback((next: AgendaStore) => {
    commit(markStale(next))
    void refresh()
  }, [commit, refresh])

  /** ไม่สำเร็จ: คำสั่งอาจถึงฐานข้อมูลแล้วแต่คำตอบหาย (เน็ตหลุด) หรือถูกลบจากเครื่องอื่นไปแล้ว → อ่านของจริงมาโชว์ */
  const reread = useCallback((r: AgendaFail) => {
    block(r)
    if (!r.signin && !r.missing) void refresh()
  }, [block, refresh])

  const save = useCallback(async (req: string, job: AgendaDraft, days: string[]): Promise<SaveResult> => {
    const got = new Map<string, AgendaJob>()
    let sent = 0
    for (let i = 0; ; i++) {
      const part = savePart(req, job, days, i, Array.from(got.values()).find(j => j.day === days[0]) ?? null)
      if (!part) break
      let r = await write({ op: 'save', ...part })
      // ส่วนแรกบันทึกไปแล้ว: เน็ตสะดุดส่วนถัดไป ลองซ้ำเองก่อน (รหัสคำขอเดิม ไม่เพิ่มซ้ำ)
      for (let n = 1; i > 0 && !r.ok && !r.signin && n < 4; n++) {
        await new Promise(done => window.setTimeout(done, n * 1000))
        r = await write({ op: 'save', ...part })
      }
      if (!r.ok) {
        if (i > 0) break
        if (alive.current) reread(r)
        return r
      }
      r.jobs.forEach(j => got.set(j.id, j))
      sent += part.days.length - (i > 0 ? 1 : 0)
    }
    const jobs = Array.from(got.values())
    if (alive.current) settle(applyJobs(storeRef.current, ++seqRef.current, jobs))
    return { ok: true, jobs, ids: [], left: Math.max(0, days.length - sent) }
  }, [write, settle, reread])

  const remove = useCallback(async (id: string, scope: 'one' | 'group'): Promise<AgendaResult> => {
    const r = await write({ op: 'delete', id, scope })
    if (!alive.current) return r
    if (r.ok) settle(removeJobs(storeRef.current, ++seqRef.current, r.ids))
    else reread(r)
    return r
  }, [write, settle, reread])

  const restore = useCallback(async (ids: string[]): Promise<AgendaResult> => {
    const r = await write({ op: 'restore', ids })
    if (!alive.current) return r
    if (r.ok) settle(applyJobs(storeRef.current, ++seqRef.current, r.jobs))
    else reread(r)
    return r
  }, [write, settle, reread])

  /** งานของวัน ; ยังไม่โหลด = null (ห้ามบอกว่า "ไม่มีงาน") */
  const jobsOf = useMemo(() => (d: string): readonly AgendaJob[] | null => {
    const list = store.jobs.get(d)
    if (!list) return null
    if (list.length === 0) return NO_JOBS
    return ticks.size === 0 ? list : list.map(j => {
      const t = ticks.get(j.id)
      return t === undefined || t === j.done ? j : { ...j, done: t }
    })
  }, [store, ticks])

  /** งานที่เปิดแผ่นไว้ ตามข้อมูลล่าสุด (liveJob ใน model.ts) */
  const live = useCallback((job: AgendaJob) => liveJob(store, job), [store])

  /** วันอื่นที่มีงานชุดเดียวกัน (เท่าที่โหลดไว้) */
  const groupDays = useCallback((job: AgendaJob): Set<string> => {
    const out = new Set<string>()
    if (job.group !== null) storeRef.current.jobs.forEach((list, d) => { if (d !== job.day && list.some(j => j.group === job.group)) out.add(d) })
    return out
  }, [])

  return { today, day, month, problem, loading, jobsOf, live, groupDays, goDay, goMonth, refresh, tick, save, remove, restore }
}
