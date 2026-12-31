// ลิงก์ลูกค้าระหว่างส่ง-รับรถ: ส่งความคืบหน้าขึ้นไปเมื่อข้อมูลนิ่ง แล้วคอยดูว่าลูกค้าเซ็นหรือแชร์ตำแหน่งแล้วหรือยัง (car_handover)
// ส่งไม่ถึง = ลองใหม่รอบถัดไป งานบนเครื่องพนักงานทำต่อได้เสมอ ; ฐานข้อมูลยังไม่มีเรื่องนี้ = หยุดถาม
import { useCallback, useEffect, useRef, useState } from 'react'
import { linkUrl } from '@/components/cars/link/linkModel'
import { CARS_MISSING_MSG } from '@/lib/cars'
import { parseHandover, type HandoverState, type LiveDoc, type LiveSide, type LiveView } from '@/lib/carsLive'
import { carRpc } from '@/lib/carsRpc'

const FAST_MS = 4_000        // ขั้นที่รอลูกค้า
const SLOW_MS = 20_000
const NO_LINK_MS = 60_000
const FAST_FOR_MS = 10 * 60_000 // วางเครื่องทิ้งไว้ที่ขั้นนั้นนานๆ = ถามช้าลง
const SETTLE_MS = 1_000

export interface LiveLink {
  state: HandoverState | null
  status: 'load' | 'ready' | 'missing' | 'error' // error = รอบล่าสุดไม่สำเร็จ (state เดิมยังอยู่)
  url: string                                     // '' = ลูกค้ายังเปิดไม่ได้
  busy: boolean                                   // กำลังสร้างลิงก์
  other: boolean                                  // ลูกค้าเห็นข้อมูลจากเครื่องอื่นที่ทำใบเดียวกัน
  claim: (() => void) | null                      // ให้ลูกค้าเห็นข้อมูลจากเครื่องนี้แทน (null = เครื่องนี้ยังไม่ได้ทำอะไร)
  make(): Promise<void>
  poke(): void                                    // ถามเดี๋ยวนี้
}
/** งานบนลิงก์เป็นของเครื่องอื่น : k ไม่ได้ขึ้นต้นด้วยร่างที่เครื่องนี้ใช้หรือเคยใช้ */
export const isOther = (k: string, mine: ReadonlySet<string>) => k !== '' && !Array.from(mine).some(m => k.startsWith(m))

/** body = สิ่งที่ลูกค้าเห็น (null = พนักงานยังไม่ได้เริ่ม) ; draft = draftKey ของร่างนี้ ; touched = พนักงานกดอะไรบนเครื่องนี้แล้ว (แค่เปิดดูร่างเก่าไม่ทับงานของเครื่องอื่น)
 *  fast = ขั้นที่รอลูกค้า ; got = เวลาของลายเซ็นที่เครื่องนี้มีแล้ว */
export function useLiveLink(id: string, body: { side: LiveSide; view: LiveView; doc: LiveDoc } | null, { draft, touched, fast, got }: { draft: string; touched: boolean; fast: boolean; got: string | null }): LiveLink {
  const [state, setState] = useState<HandoverState | null>(null)
  const [status, setStatus] = useState<LiveLink['status']>('load')
  const [busy, setBusy] = useState(false)
  const json = body ? JSON.stringify(body) : ''
  const want = useRef(json), have = useRef(got), sent = useRef(''), open = useRef(false), alive = useRef(true)
  const mine = useRef(new Set<string>()), may = useRef(false)
  const unsure = useRef(false) // รอบก่อนต่อไม่ได้ = ไม่รู้ว่าอีกเครื่องทำต่อไปแล้วหรือยัง ต้องอ่านก่อนส่ง
  want.current = json
  have.current = got
  mine.current.add(draft)
  const other = isOther(state?.k ?? '', mine.current)
  may.current = touched || !other
  const line = useRef<Promise<void>>(Promise.resolve()) // ทีละคำสั่ง: ชุดเก่าถึงทีหลังไม่ทับชุดใหม่
  const inLine = useRef(0)

  const ask = useCallback((make = false): Promise<void> => {
    if (!make && inLine.current > 1) return line.current // มีรอบที่ยังไม่ได้เริ่มอยู่แล้ว รอบนั้นใช้ข้อมูลล่าสุดเอง
    inLine.current++
    const once = async (): Promise<boolean> => { // true = อ่านแล้วงานยังเป็นของเครื่องนี้ ส่งต่อได้เลย
      const send = want.current, push = send !== '' && send !== sent.current && (make || (open.current && may.current && !unsure.current))
      const res = await carRpc('car_handover', { p_id: id, p: push ? JSON.parse(send) : null, p_make: make, p_got: have.current })
      if (!alive.current) return false
      setStatus(res.ok ? 'ready' : res.error === CARS_MISSING_MSG ? 'missing' : 'error')
      if (!res.ok) { unsure.current = true; return false }
      const next = parseHandover(res.data), was = unsure.current
      open.current = next.link === 'open'
      unsure.current = false
      if (push) sent.current = send
      setState(next)
      return was && !push && may.current && want.current !== sent.current && !isOther(next.k, mine.current)
    }
    const run = async () => {
      if (alive.current && await once()) await once()
      inLine.current--
    }
    line.current = line.current.then(run)
    return line.current
  }, [id])

  const link = state?.link, off = status === 'missing'
  useEffect(() => { // ส่งเมื่อหยุดพิมพ์
    if (off || link !== 'open' || !json || json === sent.current || !may.current) return
    const t = setTimeout(() => void ask(), SETTLE_MS)
    return () => clearTimeout(t)
  }, [json, link, off, touched, other, ask])
  useEffect(() => {
    if (off) return
    const from = Date.now()
    let t: ReturnType<typeof setTimeout>
    const next = () => { t = setTimeout(async () => { if (document.visibilityState === 'visible') await ask(); if (alive.current && !dead) next() }, link !== 'open' ? NO_LINK_MS : fast && Date.now() - from < FAST_FOR_MS ? FAST_MS : SLOW_MS) }
    let dead = false
    const back = () => { if (document.visibilityState === 'visible') void ask(); else unsure.current = true } // ล็อกจอไปนาน = อ่านก่อนส่งเหมือนเน็ตหลุด
    next()
    document.addEventListener('visibilitychange', back)
    window.addEventListener('online', back)
    return () => { dead = true; clearTimeout(t); document.removeEventListener('visibilitychange', back); window.removeEventListener('online', back) }
  }, [off, link, fast, ask])
  useEffect(() => {
    alive.current = true
    void ask()
    return () => { alive.current = false }
  }, [ask])

  const make = useCallback(async () => { setBusy(true); await ask(true); if (alive.current) setBusy(false) }, [ask])
  const poke = useCallback(() => void ask(), [ask])
  const claim = useCallback(() => { sent.current = ''; may.current = true; unsure.current = false; void ask() }, [ask])
  return { state, status, busy, make, poke, other, claim: json ? claim : null, url: state?.link === 'open' && state.token ? linkUrl(state) : '' }
}
