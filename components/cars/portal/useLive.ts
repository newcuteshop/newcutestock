// ตามงานส่ง-รับรถที่พนักงานกำลังทำ (mycar_live): ถามถี่เฉพาะตอนมีงานและเปิดหน้านี้อยู่ ; ใบเช่าเปลี่ยน = โหลดทั้งหน้าใหม่
import { useCallback, useEffect, useRef, useState } from 'react'
import type { MyCar } from '@/lib/carsLink'
import { parseMyLive, type MyLive } from '@/lib/carsLive'
import { postMyCar } from './api'
import type { MyCarApi } from './useMyCar'

const LIVE_MS = 4_000
const NEAR_MS = 15_000
const IDLE_MS = 120_000
const FRESH_MS = 30 * 60_000   // เพิ่งเปิดหน้านี้ (เช่น เพิ่งสแกน QR จากพนักงาน) = ถามถี่ไว้ก่อน
const AROUND_MS = 3 * 3600_000 // ใกล้เวลานัดรับหรือคืน

/** รอบถัดไปอีกกี่มิลลิวินาที ; 0 = ไม่ต้องถาม */
export function liveEvery(r: Pick<MyCar, 'status' | 'start_at' | 'end_at'>, on: boolean, now: number, openFor: number): number {
  if (r.status !== 'hold' && r.status !== 'booked' && r.status !== 'out') return 0
  if (on) return LIVE_MS
  return openFor < FRESH_MS || now > Date.parse(r.status === 'out' ? r.end_at : r.start_at) - AROUND_MS && now < Date.parse(r.status === 'out' ? r.end_at : r.start_at) + AROUND_MS ? NEAR_MS : IDLE_MS
}

export type ReceiveResult = { ok: true } | { ok: false; stale: boolean; message: string }
export interface LiveApi {
  live: MyLive | null
  offline: boolean
  receive(p: { key: string; name: string; sign: string }): Promise<ReceiveResult>
  shots(): ReturnType<typeof postMyCar>
}

export function useLive(token: string, rent: MyCar | null, api: Pick<MyCarApi, 'reload' | 'pinNow' | 'dropPin'>, preview: boolean): LiveApi {
  const [live, setLive] = useState<MyLive | null>(null)
  const [offline, setOffline] = useState(false)
  const { reload, pinNow, dropPin } = api
  const at = useRef({ rent, on: false, ver: '', opened: 0, seq: 0, fails: 0 })
  at.current.rent = rent
  at.current.on = live !== null
  const alive = useRef(true)

  /** used = เบอร์ที่ส่งไปกับคำขอนี้ */
  const take = useCallback((raw: unknown, used: string) => {
    const next = parseMyLive(raw)
    at.current.fails = 0
    setOffline(false)
    if (!next) { setLive(null); void reload(); return null }
    setLive(next.live)
    if (used && (next.pin === 'wrong' || next.pin === 'locked')) { dropPin(used); void reload(); return next }
    const was = at.current.ver
    if (next.ver === was) return next
    if (!was) { at.current.ver = next.ver; return next }
    void reload().then(done => { if (done) at.current.ver = next.ver }) // ลูกค้ากำลังกดอะไรอยู่ = ลองรอบหน้า
    return next
  }, [reload, dropPin])
  const ask = useCallback(async () => {
    const my = ++at.current.seq, pin = pinNow()
    const res = await postMyCar({ op: 'live', token, ...(pin ? { pin } : {}), seen: !preview })
    if (!alive.current || my !== at.current.seq) return
    if (res.ok) take(res.data, pin)
    else if (++at.current.fails > 1) setOffline(true) // หลุดรอบเดียวไม่ต้องบอก
  }, [token, preview, pinNow, take])

  const status = rent?.status ?? '', pin = rent?.pin ?? '', on = live !== null
  useEffect(() => { // ใส่เบอร์แล้ว หรือสถานะเปลี่ยน = ถามทันที
    alive.current = true
    at.current.opened ||= Date.now()
    let t: ReturnType<typeof setTimeout> | undefined, dead = false, run = 0
    const plan = () => {
      const r = at.current.rent, ms = r ? liveEvery(r, at.current.on, Date.now(), Date.now() - at.current.opened) : 0
      if (!dead && ms > 0) t = setTimeout(() => void round(), ms)
    }
    const round = async () => { const me = ++run; if (document.visibilityState === 'visible') await ask(); if (me === run) plan() } // กลับมาหน้านี้ระหว่างรอคำตอบ = รอบใหม่แทนรอบเก่า
    const back = () => {
      if (document.visibilityState !== 'visible') return
      clearTimeout(t)
      at.current.opened = Date.now()
      if (at.current.rent && liveEvery(at.current.rent, false, Date.now(), 0) > 0) void round()
    }
    if (liveEvery({ status: status as MyCar['status'], start_at: '', end_at: '' }, true, 0, 0) > 0) void round()
    else setLive(null)
    document.addEventListener('visibilitychange', back)
    return () => { dead = true; alive.current = false; at.current.seq++; clearTimeout(t); document.removeEventListener('visibilitychange', back) }
  }, [status, pin, on, ask])

  const receive = useCallback(async (p: { key: string; name: string; sign: string }): Promise<ReceiveResult> => {
    const pin = pinNow()
    const res = await postMyCar({ op: 'receive', token, pin, ...p })
    if (!res.ok) { if (res.stale) await ask(); return { ok: false, stale: res.stale, message: res.message } }
    at.current.seq++ // คำตอบของรอบถามที่ออกไปก่อนเซ็น ไม่เอาแล้ว
    const now = alive.current ? take(res.data, pin) : parseMyLive(res.data)
    if (now?.live?.sign) return { ok: true }
    return { ok: false, stale: false, message: now && now.pin !== 'ok' ? 'ใส่เบอร์โทร 4 ตัวท้ายอีกครั้ง แล้วเซ็นใหม่' : 'ยังไม่ได้รับลายเซ็น ลองอีกครั้ง' }
  }, [token, pinNow, take, ask])
  const shots = useCallback(() => postMyCar({ op: 'shots', token, pin: pinNow() }), [token, pinNow])
  return { live, offline, receive, shots }
}
