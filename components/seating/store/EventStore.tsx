'use client'
// ===== ร้านผังงานแต่ง: ข้อมูลของงาน 1 งานที่ทุกแท็บใช้ร่วมกัน (ผัง/แขก/หน้างาน/พิมพ์/สรุป) =====
// <SeatEventProvider eventId canManage> ครอบหน้างาน ; แท็บอ่านด้วย useSeatEvent()
// - โหลดครั้งแรก/โหลดใหม่ทั้งหมด = seat_get_event ; อัปเดตเป็นระยะ = seat_event_changes (ตั้งแต่ server_now ครั้งก่อน − 15 วินาที)
//   (12/12/2569: เดิม − 2 วินาที — แถวที่เขียนในรายการยาวได้เวลา = ตอนเริ่มรายการ เช่นนำเข้าหลายร้อยรายชื่อ → เครื่องอื่นพลาดถาวร ดู SEAT_SYNC_OVERLAP_MS)
//   รวมข้อมูลตาม id: updated_at ใหม่กว่าชนะ ; รายการที่ถูกลบหายไปจากรายการ
// - ระยะอัปเดต (setPollMs): แท็บที่กำลังแสดงตั้งเอง (หน้างาน 15 วิ / แท็บอื่น 60 วิ) ; หยุดตอนซ่อนหน้า ; กลับมาเห็นหน้า = อัปเดตทันที
// - ไม่ throw: อัปเดตไม่สำเร็จ = ข้อมูลเดิมอยู่ครบ + syncError (หน้าบอก "ข้อมูลอาจไม่ล่าสุด — แตะเพื่อลองใหม่")
// - ผลของ RPC ที่เขียนสำเร็จแล้ว ให้แท็บส่งเข้ามาทันที (applyParties/applyGroups/applyEvent/setLayoutLocal) ไม่ต้องรออัปเดตรอบหน้า
// - ตั้งค่าร้าน (seat_get_settings) โหลดครั้งเดียว — อ่านไม่ได้ = null
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { createClient } from '@/lib/supabase/client'
import {
  parseSeatBundle, parseSeatChanges, parseSeatSettings, tableFills,
  type LayoutDoc, type SeatEvent, type SeatGroup, type SeatParty, type SeatSettings, type SeatTableFill,
} from '@/lib/seating'
import { seatErrorText, seatMissing, seatRpc } from '@/components/seating/rpc'
import { byFileOrder } from '@/lib/seatingSearch'

export type SeatStoreStatus = 'loading' | 'ready' | 'error' | 'missing' | 'gone'

/** ข้อความเมื่ออัปเดตข้อมูลรอบล่าสุดไม่สำเร็จ (ข้อมูลที่เห็นยังเป็นชุดเดิม) */
export const SEAT_SYNC_STALE_MSG = 'ข้อมูลอาจไม่ล่าสุด — แตะเพื่อลองใหม่'

export interface SeatEventStore {
  status: SeatStoreStatus
  error: string | null
  event: SeatEvent | null
  groups: SeatGroup[]
  parties: SeatParty[]
  partiesById: Map<string, SeatParty>
  settings: SeatSettings | null
  canManage: boolean
  serverNow: string | null
  lastSyncAt: number | null
  syncError: string | null
  /** โหลดใหม่ทั้งหมด (seat_get_event) */
  reload: () => Promise<void>
  /** อัปเดตเฉพาะที่เปลี่ยน (seat_event_changes) */
  sync: () => Promise<void>
  /** ตั้งระยะอัปเดตอัตโนมัติ (มิลลิวินาที) ; null = หยุด */
  setPollMs: (ms: number | null) => void
  applyParties: (rows: SeatParty[]) => void
  removeParties: (ids: string[]) => void
  applyGroups: (rows: SeatGroup[]) => void
  /** (เพิ่มจากสเปก) เอากลุ่มที่ลบสำเร็จแล้วออกทันที — แขกของกลุ่มนั้นจะได้ group_id ใหม่ (null) จากรอบอัปเดตถัดไป */
  removeGroups: (ids: string[]) => void
  applyEvent: (e: SeatEvent) => void
  /** ตัวแก้ผังบันทึกสำเร็จแล้ว → ผัง + rev ใหม่ */
  setLayoutLocal: (doc: LayoutDoc, rev: number, savedAt: string) => void
  /** ความเต็มของทุกโต๊ะ (คำนวณจากผัง + แขก) */
  fills: Map<string, SeatTableFill>
}

const Ctx = createContext<SeatEventStore | null>(null)
/** ตัวบริบทของข้อมูลงาน — แอปใช้ SeatEventProvider ; ชุดทดสอบเรนเดอร์ (tools/seat-tests) ใส่ข้อมูลสมมติตรงนี้ */
export const SeatEventContext = Ctx

/** อ่านข้อมูลงาน (ต้องอยู่ใน <SeatEventProvider>) */
export function useSeatEvent(): SeatEventStore {
  const v = useContext(Ctx)
  if (!v) throw new Error('useSeatEvent ต้องใช้ภายใน SeatEventProvider')
  return v
}

/** a ใหม่กว่า b ไหม (เวลา ISO ของ Postgres — ละเอียดถึงไมโครวินาที: เทียบเวลาก่อน เท่ากันจึงเทียบข้อความ) */
export function seatNewer(a: string | null | undefined, b: string | null | undefined): boolean {
  if (!a) return false
  if (!b) return true
  if (a === b) return false
  const ta = Date.parse(a)
  const tb = Date.parse(b)
  if (Number.isFinite(ta) && Number.isFinite(tb) && ta !== tb) return ta > tb
  return a > b
}

/** รวมข้อมูลงาน: ข้อมูลงาน (updated_at) และผัง (layout_rev) ตัดสินแยกกัน — เครื่องนี้มีผังใหม่กว่าอยู่แล้ว ไม่ถูกผังเก่าทับ */
function mergeEvent(cur: SeatEvent | null, inc: SeatEvent): SeatEvent {
  if (!cur || cur.id !== inc.id) return inc
  const infoNewer = !seatNewer(cur.updated_at, inc.updated_at)
  const layoutNewer = inc.layout_rev > cur.layout_rev || (inc.layout_rev === cur.layout_rev && !seatNewer(cur.layout_saved_at, inc.layout_saved_at))
  const base = infoNewer ? inc : cur
  const lay = layoutNewer ? inc : cur
  return { ...base, layout: lay.layout, layout_rev: lay.layout_rev, layout_saved_at: lay.layout_saved_at }
}

/**
 * ขอการเปลี่ยนแปลงย้อนก่อน server_now ครั้งก่อนกี่มิลลิวินาที (12/12/2569 — เดิม 2000)
 * แถวที่เขียนได้ updated_at = เวลาเริ่มรายการ (now() ของ Postgres) แต่เครื่องอื่นเห็นตอนรายการจบ
 * รายการที่นานกว่าช่วงนี้ (นำเข้าหลายร้อยรายชื่อเข้างานใหญ่ / รอคิวล็อก) = เดิมเครื่องอื่นไม่เคยได้แถวเหล่านั้นจนโหลดหน้าใหม่
 * 15 วินาที > เวลาสูงสุดของคำสั่งผู้ใช้ที่ล็อกอิน (Supabase ตัดที่ 8 วินาที) ; ได้แถวเดิมซ้ำไม่เป็นไร (updated_at ใหม่กว่าเท่านั้นที่ทับ / ที่ถูกลบลบซ้ำได้)
 */
export const SEAT_SYNC_OVERLAP_MS = 15000

/** p_since ของ seat_event_changes จาก server_now ครั้งก่อน */
export function seatSyncSince(serverNow: string): string {
  const t = Date.parse(serverNow)
  return Number.isFinite(t) ? new Date(t - SEAT_SYNC_OVERLAP_MS).toISOString() : serverNow
}

const GONE_RE = /ไม่พบงานนี้/

export function SeatEventProvider({ eventId, canManage = false, children }: { eventId: string; canManage?: boolean; children: ReactNode }) {
  const sb = useMemo(() => createClient(), [])
  const [status, setStatus] = useState<SeatStoreStatus>('loading')
  const [error, setError] = useState<string | null>(null)
  const [event, setEvent] = useState<SeatEvent | null>(null)
  const [groupsById, setGroupsById] = useState<Map<string, SeatGroup>>(() => new Map())
  const [partiesById, setPartiesById] = useState<Map<string, SeatParty>>(() => new Map())
  const [settings, setSettings] = useState<SeatSettings | null>(null)
  const [serverNow, setServerNow] = useState<string | null>(null)
  const [lastSyncAt, setLastSyncAt] = useState<number | null>(null)
  const [syncError, setSyncError] = useState<string | null>(null)
  const [pollMs, setPollMsState] = useState<number | null>(null)

  const serverNowRef = useRef<string | null>(null)
  const busy = useRef<'reload' | 'sync' | null>(null)
  // เรียก sync ตอนกำลังโหลดอยู่ = จองไว้อีก 1 รอบ (ไม่ทิ้งคำขอ — เช่นแก้หลายแถวพร้อมกันแล้วต้องเห็นผลทันที)
  const syncAgain = useRef(false)
  const syncRef = useRef<() => Promise<void>>(async () => {})
  const hasData = useRef(false)
  const alive = useRef(true)
  const eventIdRef = useRef(eventId)
  eventIdRef.current = eventId

  useEffect(() => {
    alive.current = true
    return () => { alive.current = false }
  }, [])

  const handleFailure = useCallback((err: unknown, kind: 'reload' | 'sync') => {
    if (seatMissing(err)) {
      setStatus('missing')
      setError(seatErrorText(err))
      return
    }
    const msg = seatErrorText(err)
    if (GONE_RE.test(msg)) {
      setStatus('gone')
      setError(msg)
      return
    }
    if (hasData.current) {
      setSyncError(SEAT_SYNC_STALE_MSG)
      return
    }
    if (kind === 'reload') {
      setStatus('error')
      setError(msg)
    }
  }, [])

  const reload = useCallback(async () => {
    if (busy.current === 'reload') return
    busy.current = 'reload'
    const id = eventIdRef.current
    try {
      const res = await seatRpc(sb, 'seat_get_event', { p_id: id })
      if (!alive.current || eventIdRef.current !== id) return
      if (!res.ok) { handleFailure(res.error, 'reload'); return }
      const bundle = parseSeatBundle(res.data)
      if (!bundle) {
        if (hasData.current) setSyncError(SEAT_SYNC_STALE_MSG)
        else { setStatus('error'); setError('อ่านข้อมูลงานไม่ได้ — ลองโหลดใหม่อีกครั้ง') }
        return
      }
      hasData.current = true
      setEvent(bundle.event)
      setGroupsById(new Map(bundle.groups.map(g => [g.id, g])))
      setPartiesById(new Map(bundle.parties.map(p => [p.id, p])))
      serverNowRef.current = bundle.server_now || null
      setServerNow(bundle.server_now || null)
      setLastSyncAt(Date.now())
      setSyncError(null)
      setError(null)
      setStatus('ready')
    } finally {
      if (busy.current === 'reload') busy.current = null
      if (syncAgain.current) { syncAgain.current = false; void syncRef.current() }
    }
  }, [sb, handleFailure])

  const sync = useCallback(async () => {
    if (busy.current) { syncAgain.current = true; return }
    const since = serverNowRef.current
    if (!since) { await reload(); return }
    busy.current = 'sync'
    const id = eventIdRef.current
    try {
      const res = await seatRpc(sb, 'seat_event_changes', { p_id: id, p_since: seatSyncSince(since) })
      if (!alive.current || eventIdRef.current !== id) return
      if (!res.ok) { handleFailure(res.error, 'sync'); return }
      const ch = parseSeatChanges(res.data)
      if (!ch) { setSyncError(SEAT_SYNC_STALE_MSG); return }
      if (ch.event) {
        const inc = ch.event
        setEvent(cur => mergeEvent(cur, inc))
      }
      if (ch.groups) {
        const gs = ch.groups
        setGroupsById(new Map(gs.map(g => [g.id, g])))
      }
      if (ch.parties.length > 0 || ch.deleted_party_ids.length > 0) {
        setPartiesById(cur => {
          const next = new Map(cur)
          for (const p of ch.parties) {
            const old = next.get(p.id)
            if (!old || !seatNewer(old.updated_at, p.updated_at)) next.set(p.id, p)
          }
          for (const d of ch.deleted_party_ids) next.delete(d)
          return next
        })
      }
      serverNowRef.current = ch.server_now
      setServerNow(ch.server_now)
      setLastSyncAt(Date.now())
      setSyncError(null)
    } finally {
      if (busy.current === 'sync') busy.current = null
      if (syncAgain.current) { syncAgain.current = false; void syncRef.current() }
    }
  }, [sb, reload, handleFailure])
  syncRef.current = sync

  // โหลดครั้งแรก / เปลี่ยนงาน
  useEffect(() => {
    hasData.current = false
    serverNowRef.current = null
    setStatus('loading')
    setError(null)
    setEvent(null)
    setGroupsById(new Map())
    setPartiesById(new Map())
    setServerNow(null)
    setSyncError(null)
    void reload()
  }, [eventId, reload])

  // ตั้งค่าร้าน (ครั้งเดียว)
  useEffect(() => {
    let cancelled = false
    void seatRpc(sb, 'seat_get_settings', {}).then(res => {
      if (!cancelled && res.ok) setSettings(parseSeatSettings(res.data))
    })
    return () => { cancelled = true }
  }, [sb])

  // อัปเดตอัตโนมัติ: เฉพาะตอนหน้าแสดงอยู่ ; กลับมาเห็นหน้า = อัปเดตทันที
  useEffect(() => {
    if (status !== 'ready') return
    let timer: ReturnType<typeof setInterval> | null = null
    const start = () => {
      if (timer || !pollMs || document.hidden) return
      timer = setInterval(() => { void sync() }, pollMs)
    }
    const stop = () => {
      if (timer) clearInterval(timer)
      timer = null
    }
    const onVis = () => {
      if (document.hidden) stop()
      else {
        void sync()
        start()
      }
    }
    start()
    document.addEventListener('visibilitychange', onVis)
    return () => {
      stop()
      document.removeEventListener('visibilitychange', onVis)
    }
  }, [status, pollMs, sync])

  const setPollMs = useCallback((ms: number | null) => {
    setPollMsState(ms && ms > 0 ? Math.max(3000, ms) : null)
  }, [])

  const applyParties = useCallback((rows: SeatParty[]) => {
    if (rows.length === 0) return
    setPartiesById(cur => {
      const next = new Map(cur)
      for (const p of rows) {
        const old = next.get(p.id)
        if (!old || !seatNewer(old.updated_at, p.updated_at)) next.set(p.id, p)
      }
      return next
    })
  }, [])

  const removeParties = useCallback((ids: string[]) => {
    if (ids.length === 0) return
    setPartiesById(cur => {
      const next = new Map(cur)
      for (const id of ids) next.delete(id)
      return next
    })
  }, [])

  const applyGroups = useCallback((rows: SeatGroup[]) => {
    if (rows.length === 0) return
    setGroupsById(cur => {
      const next = new Map(cur)
      for (const g of rows) next.set(g.id, g)
      return next
    })
  }, [])

  const removeGroups = useCallback((ids: string[]) => {
    if (ids.length === 0) return
    setGroupsById(cur => {
      const next = new Map(cur)
      for (const id of ids) next.delete(id)
      return next
    })
  }, [])

  const applyEvent = useCallback((e: SeatEvent) => {
    setEvent(cur => mergeEvent(cur, e))
  }, [])

  const setLayoutLocal = useCallback((doc: LayoutDoc, rev: number, savedAt: string) => {
    setEvent(cur => (cur ? { ...cur, layout: doc, layout_rev: rev, layout_saved_at: savedAt } : cur))
  }, [])

  const groups = useMemo(
    () => Array.from(groupsById.values()).sort((a, b) => a.sort - b.sort || a.name.localeCompare(b.name, 'th')),
    [groupsById],
  )
  // เรียงตามไฟล์รายชื่อ (byFileOrder) ตั้งแต่ต้น — การ์ดโต๊ะ/หน้าต่างเลือกโต๊ะ/ผลที่ไม่เรียงเอง ตามลำดับนี้ (09/12/2569)
  const parties = useMemo(() => Array.from(partiesById.values()).sort(byFileOrder), [partiesById])
  const layout = event?.layout ?? null
  const kidsTakeSeat = event?.kids_take_seat ?? true
  const fills = useMemo(() => tableFills(layout, parties, kidsTakeSeat), [layout, parties, kidsTakeSeat])

  const value = useMemo<SeatEventStore>(() => ({
    status, error, event, groups, parties, partiesById, settings, canManage, serverNow, lastSyncAt, syncError,
    reload, sync, setPollMs, applyParties, removeParties, applyGroups, removeGroups, applyEvent, setLayoutLocal, fills,
  }), [
    status, error, event, groups, parties, partiesById, settings, canManage, serverNow, lastSyncAt, syncError,
    reload, sync, setPollMs, applyParties, removeParties, applyGroups, removeGroups, applyEvent, setLayoutLocal, fills,
  ])

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}
