'use client'
// ===== ร้านผังงานแต่ง: ข้อมูลสมุดซองของงาน 1 งาน (แท็บ "ซอง" + โหมด "รับซอง" ในแท็บหน้างาน) =====
// - โหลดช้า: ไม่เรียกฐานข้อมูลเลยจนกว่าจะเปิดใช้ครั้งแรก (active) → เครื่องที่เช็คอินอย่างเดียวไม่โหลดข้อมูลซอง
// - อัปเดตทุก 20 วินาทีตอนแสดงอยู่และหน้าไม่ถูกซ่อน (seat_env_get + p_since = server_now ครั้งก่อน − 2 วินาที)
//   รวมรายการตาม id (updated_at ใหม่กว่าชนะ) ; ยอดรวม/การนับแทนด้วยค่าล่าสุดทุกครั้ง
// - ผู้จัดการเปลี่ยนการมองเห็น (view เปลี่ยน) → โหลดใหม่ทั้งหมด
// - ไม่ throw: อัปเดตไม่สำเร็จ = ข้อมูลเดิมอยู่ + syncError ; ยังไม่รัน fix-12 = status 'missing'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { createClient } from '@/lib/supabase/client'
import {
  mergeEnvelopes, parseSeatEnvBook,
  type SeatEnvCount, type SeatEnvSettings, type SeatEnvTotals, type SeatEnvView, type SeatEnvelope,
} from '@/lib/seatingEnvelopes'
import { seatErrorText, seatMissing, seatRpc } from '@/components/seating/rpc'

export const ENV_POLL_MS = 20000
export const ENV_SYNC_STALE_MSG = 'ข้อมูลอาจไม่ล่าสุด — แตะเพื่อลองใหม่'

export interface EnvBookState {
  status: 'idle' | 'loading' | 'ready' | 'error' | 'missing'
  error: string | null
  view: SeatEnvView
  settings: SeatEnvSettings
  /** เลขซองมากไปน้อย (ใหม่สุดก่อน) */
  envelopes: SeatEnvelope[]
  byNo: Map<number, SeatEnvelope>
  byId: Map<string, SeatEnvelope>
  totals: SeatEnvTotals | null
  counts: SeatEnvCount[]
  lastNo: number
  serverNow: string | null
  lastSyncAt: number | null
  syncError: string | null
  reload(): Promise<void>
  sync(): Promise<void>
  applyEnvelope(e: SeatEnvelope, totals: SeatEnvTotals | null): void
  applyCount(c: SeatEnvCount, totals: SeatEnvTotals | null): void
  /** บันทึกตั้งค่าสำเร็จ → ใส่ค่าใหม่แล้วโหลดใหม่ทั้งหมด (การมองเห็นของทุกคนอาจเปลี่ยน) */
  applySettings(s: SeatEnvSettings): void
}

const EMPTY_SETTINGS: SeatEnvSettings = { staff_see_all: false, settings_at: null, settings_by_name: null }

function sinceOf(serverNow: string): string {
  const t = Date.parse(serverNow)
  return Number.isFinite(t) ? new Date(t - 2000).toISOString() : serverNow
}

function byCreatedDesc(a: SeatEnvCount, b: SeatEnvCount): number {
  const ta = Date.parse(a.created_at)
  const tb = Date.parse(b.created_at)
  if (Number.isFinite(ta) && Number.isFinite(tb) && ta !== tb) return tb - ta
  return a.created_at < b.created_at ? 1 : a.created_at > b.created_at ? -1 : 0
}

export function useEnvelopeBook(eventId: string, active: boolean): EnvBookState {
  const sb = useMemo(() => createClient(), [])
  const [status, setStatus] = useState<EnvBookState['status']>('idle')
  const [error, setError] = useState<string | null>(null)
  const [view, setView] = useState<SeatEnvView>('own')
  const [settings, setSettings] = useState<SeatEnvSettings>(EMPTY_SETTINGS)
  const [envelopes, setEnvelopes] = useState<SeatEnvelope[]>([])
  const [totals, setTotals] = useState<SeatEnvTotals | null>(null)
  const [counts, setCounts] = useState<SeatEnvCount[]>([])
  const [lastNo, setLastNo] = useState(0)
  const [serverNow, setServerNow] = useState<string | null>(null)
  const [lastSyncAt, setLastSyncAt] = useState<number | null>(null)
  const [syncError, setSyncError] = useState<string | null>(null)

  const alive = useRef(true)
  const busy = useRef<'reload' | 'sync' | null>(null)
  const again = useRef<'reload' | 'sync' | null>(null)
  const hasData = useRef(false)
  const viewRef = useRef<SeatEnvView>('own')
  const serverNowRef = useRef<string | null>(null)
  const eventRef = useRef(eventId)
  eventRef.current = eventId
  const reloadRef = useRef<() => Promise<void>>(async () => {})
  const syncRef = useRef<() => Promise<void>>(async () => {})

  useEffect(() => {
    alive.current = true
    return () => { alive.current = false }
  }, [])

  const runAgain = useCallback(() => {
    const next = again.current
    again.current = null
    if (next === 'reload') void reloadRef.current()
    else if (next === 'sync') void syncRef.current()
  }, [])

  const failed = useCallback((err: unknown, kind: 'reload' | 'sync') => {
    if (seatMissing(err)) {
      setStatus('missing')
      setError(seatErrorText(err))
      return
    }
    if (hasData.current) {
      setSyncError(ENV_SYNC_STALE_MSG)
      return
    }
    if (kind === 'reload') {
      setStatus('error')
      setError(seatErrorText(err))
    }
  }, [])

  const reload = useCallback(async () => {
    const id = eventRef.current
    if (!id) return
    if (busy.current) { again.current = 'reload'; return }
    busy.current = 'reload'
    if (!hasData.current) setStatus('loading')
    try {
      const res = await seatRpc(sb, 'seat_env_get', { p_event_id: id })
      if (!alive.current || eventRef.current !== id) return
      if (!res.ok) { failed(res.error, 'reload'); return }
      const b = parseSeatEnvBook(res.data)
      if (!b) {
        if (hasData.current) setSyncError(ENV_SYNC_STALE_MSG)
        else { setStatus('error'); setError('อ่านข้อมูลซองไม่ได้ — ลองโหลดใหม่อีกครั้ง') }
        return
      }
      hasData.current = true
      viewRef.current = b.view
      serverNowRef.current = b.server_now || null
      setView(b.view)
      setSettings(b.settings)
      setEnvelopes(mergeEnvelopes([], b.envelopes))
      setTotals(b.totals)
      setCounts(b.counts.slice().sort(byCreatedDesc))
      setLastNo(b.last_no)
      setServerNow(b.server_now || null)
      setLastSyncAt(Date.now())
      setSyncError(null)
      setError(null)
      setStatus('ready')
    } finally {
      if (busy.current === 'reload') busy.current = null
      runAgain()
    }
  }, [sb, failed, runAgain])
  reloadRef.current = reload

  const sync = useCallback(async () => {
    const id = eventRef.current
    if (!id) return
    if (busy.current) { if (again.current !== 'reload') again.current = 'sync'; return }
    const since = serverNowRef.current
    if (!since) { await reload(); return }
    busy.current = 'sync'
    let needFull = false
    try {
      const res = await seatRpc(sb, 'seat_env_get', { p_event_id: id, p_since: sinceOf(since) })
      if (!alive.current || eventRef.current !== id) return
      if (!res.ok) { failed(res.error, 'sync'); return }
      const b = parseSeatEnvBook(res.data)
      if (!b) { setSyncError(ENV_SYNC_STALE_MSG); return }
      if (b.view !== viewRef.current) { needFull = true; return }
      if (b.envelopes.length > 0) setEnvelopes(cur => mergeEnvelopes(cur, b.envelopes))
      serverNowRef.current = b.server_now || since
      setSettings(b.settings)
      setTotals(b.totals)
      setCounts(b.counts.slice().sort(byCreatedDesc))
      setLastNo(n => Math.max(n, b.last_no))
      setServerNow(b.server_now || since)
      setLastSyncAt(Date.now())
      setSyncError(null)
    } finally {
      if (busy.current === 'sync') busy.current = null
      if (needFull) again.current = 'reload'
      runAgain()
    }
  }, [sb, reload, failed, runAgain])
  syncRef.current = sync

  // เปลี่ยนงาน = ล้างข้อมูล (โหลดใหม่ตอนเปิดใช้)
  useEffect(() => {
    hasData.current = false
    serverNowRef.current = null
    viewRef.current = 'own'
    setStatus('idle')
    setError(null)
    setView('own')
    setSettings(EMPTY_SETTINGS)
    setEnvelopes([])
    setTotals(null)
    setCounts([])
    setLastNo(0)
    setServerNow(null)
    setLastSyncAt(null)
    setSyncError(null)
  }, [eventId])

  // เปิดใช้ครั้งแรก = โหลดทั้งหมด ; เปิดกลับมาอีกครั้ง = อัปเดตเฉพาะที่เปลี่ยน
  useEffect(() => {
    if (!active || !eventId) return
    if (!hasData.current) void reload()
    else void sync()
  }, [active, eventId, reload, sync])

  // อัปเดตอัตโนมัติเฉพาะตอนแสดงอยู่ + หน้าไม่ถูกซ่อน ; กลับมาเห็นหน้า = อัปเดตทันที
  useEffect(() => {
    if (!active || status !== 'ready') return
    let timer: ReturnType<typeof setInterval> | null = null
    const start = () => {
      if (timer || document.hidden) return
      timer = setInterval(() => { void syncRef.current() }, ENV_POLL_MS)
    }
    const stop = () => {
      if (timer) clearInterval(timer)
      timer = null
    }
    const onVis = () => {
      if (document.hidden) stop()
      else {
        void syncRef.current()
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

  const applyEnvelope = useCallback((e: SeatEnvelope, t: SeatEnvTotals | null) => {
    setEnvelopes(cur => mergeEnvelopes(cur, [e]))
    setLastNo(n => Math.max(n, e.no))
    if (t) setTotals(t)
  }, [])

  const applyCount = useCallback((c: SeatEnvCount, t: SeatEnvTotals | null) => {
    setCounts(cur => [c, ...cur.filter(x => x.id !== c.id)].sort(byCreatedDesc))
    if (t) setTotals(t)
  }, [])

  const applySettings = useCallback((s: SeatEnvSettings) => {
    setSettings(s)
    void reloadRef.current()
  }, [])

  const byNo = useMemo(() => new Map(envelopes.map(e => [e.no, e])), [envelopes])
  const byId = useMemo(() => new Map(envelopes.map(e => [e.id, e])), [envelopes])

  return useMemo<EnvBookState>(() => ({
    status, error, view, settings, envelopes, byNo, byId, totals, counts, lastNo, serverNow, lastSyncAt, syncError,
    reload, sync, applyEnvelope, applyCount, applySettings,
  }), [
    status, error, view, settings, envelopes, byNo, byId, totals, counts, lastNo, serverNow, lastSyncAt, syncError,
    reload, sync, applyEnvelope, applyCount, applySettings,
  ])
}
