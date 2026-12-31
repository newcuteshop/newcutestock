'use client'
// ข้อมูลของหน้าลูกค้า: รีเฟรชเอง ตรวจเบอร์ กรอกข้อมูลผู้เช่า และเซ็นสัญญา
// คำตอบที่มาถึงหลังจากมีคำขอใหม่กว่า หรือหลังปิดหน้า ถูกทิ้ง ; รีเฟรชไม่สำเร็จ = แสดงข้อมูลเดิมต่อ
import { useCallback, useEffect, useRef, useState } from 'react'
import { parseMyCar, type InfoPatch, type MyCarView, type PinState } from '@/lib/carsLink'
import { patchMemory, postCard, postMyCar, postSlip, readMemory, type Answer, type CardInput, type SlipInput } from './api'

const AWAY_MS = 30_000        // ออกจากหน้านานเท่านี้แล้วกลับมา = โหลดใหม่
const EVERY_MS = 5 * 60_000   // เปิดค้างไว้: โหลดใหม่ทุก 5 นาที
const SLIP_MS = 60_000       // รอร้านตรวจสลิปหรือส่งสัญญา: โหลดใหม่ทุก 1 นาที
const TICK_MS = 30_000

export type PinResult = { pin: PinState } | { error: string }
export type SignInput = { id: string; key: string; name: string; sign: string }
export type SignResult = { kind: 'signed' | 'again' } | { kind: 'stale' | 'error'; message: string }

const serverNow = (v: MyCarView) => (v.state === 'ok' && Date.parse(v.rent.now)) || 0

export function useMyCar(token: string, initial: MyCarView, preview: boolean) {
  const [view, setView] = useState(initial)
  const [failed, setFailed] = useState(false)
  const [now, setNow] = useState(() => serverNow(initial)) // เวลาของเซิร์ฟเวอร์: นาฬิกาเครื่องลูกค้าอาจเพี้ยน
  const pin = useRef('')
  const alive = useRef(true)
  const seq = useRef(0)
  const acting = useRef(0)   // ลูกค้ากดอยู่ (ตรวจเบอร์/เซ็น) — ไม่ให้รีเฟรชเบื้องหลังมาทับ
  const loading = useRef(0)
  const checking = useRef(false) // ส่งสลิปหรือข้อมูลไปแล้ว รอร้านทำต่อ
  checking.current = view.state === 'ok' && (!!view.rent.slips?.some(x => x.state === 'wait') || (!!view.rent.info?.at && view.rent.contract.state !== 'wait'))
  const last = useRef(0)
  const skew = useRef(0)

  /** เบอร์ที่จำไว้ใช้ไม่ได้แล้ว (ร้านแก้เบอร์) : ส่งซ้ำ = นับเป็นใส่ผิดจนลิงก์ล็อก ; ลูกค้าเพิ่งพิมพ์เบอร์ใหม่ = ไม่แตะ */
  const dropPin = useCallback((used: string) => {
    if (!used || used !== pin.current) return
    pin.current = ''
    patchMemory(token, { pin: undefined })
  }, [token])
  const take = useCallback((raw: unknown, used: string): MyCarView => {
    const next = parseMyCar(raw)
    last.current = Date.now()
    if (next.state === 'ok') {
      skew.current = (Date.parse(next.rent.now) || Date.now()) - Date.now()
      setNow(Date.now() + skew.current)
      if (used && next.rent.pin === 'ok') {
        pin.current = used
        patchMemory(token, { pin: used })
      } else if (next.rent.pin === 'wrong' || next.rent.pin === 'locked') dropPin(used)
    }
    setFailed(false)
    setView(next)
    return next
  }, [token, dropPin])

  /** false = ลูกค้ากำลังกดอยู่ ยังไม่ได้โหลด */
  const reload = useCallback(async (seen = false): Promise<boolean> => {
    if (acting.current > 0) return false
    const my = ++seq.current, used = pin.current
    loading.current++
    const res = await postMyCar({ op: 'open', token, ...(used ? { pin: used } : {}), seen: seen && !preview })
    loading.current--
    if (!alive.current || my !== seq.current) return true
    if (res.ok) take(res.data, used)
    else setFailed(true)
    return res.ok
  }, [token, preview, take])

  useEffect(() => {
    alive.current = true
    pin.current = readMemory(token).pin ?? ''
    if (loading.current === 0) void reload(true)
    let away = 0
    const back = () => {
      if (document.visibilityState !== 'visible') { away = Date.now(); return }
      setNow(Date.now() + skew.current)
      if (away > 0 && Date.now() - away > AWAY_MS && loading.current === 0) void reload(true)
      away = 0
    }
    const online = () => { if (loading.current === 0) void reload() }
    const timer = window.setInterval(() => {
      if (document.visibilityState !== 'visible') return
      setNow(Date.now() + skew.current)
      if (Date.now() - last.current > (checking.current ? SLIP_MS : EVERY_MS) && loading.current === 0) void reload()
    }, TICK_MS)
    document.addEventListener('visibilitychange', back)
    window.addEventListener('online', online)
    return () => {
      alive.current = false
      window.clearInterval(timer)
      document.removeEventListener('visibilitychange', back)
      window.removeEventListener('online', online)
    }
  }, [token, reload])

  /** เปิดด้วยเบอร์ที่ลูกค้าเพิ่งพิมพ์ */
  const checkPin = useCallback(async (value: string): Promise<PinResult> => {
    const my = ++seq.current
    acting.current++
    const res = await postMyCar({ op: 'open', token, pin: value, seen: !preview })
    acting.current--
    if (!res.ok) return { error: res.message }
    if (!alive.current || my !== seq.current) return { pin: '' }
    const next = take(res.data, value)
    return { pin: next.state === 'ok' ? next.rent.pin : '' }
  }, [token, preview, take])

  const sign = useCallback(async (p: SignInput): Promise<SignResult> => {
    const my = ++seq.current, used = pin.current
    acting.current++
    const res = await postMyCar({ op: 'sign', token, pin: used, ...p })
    acting.current--
    if (!alive.current || my !== seq.current) return { kind: 'again' }
    if (res.ok) {
      const next = take(res.data, used)
      return { kind: next.state === 'ok' && next.rent.contract.state === 'signed' ? 'signed' : 'again' }
    }
    if (res.stale) await reload()
    return { kind: res.stale ? 'stale' : 'error', message: res.message }
  }, [token, take, reload])

  /** ส่งของให้ร้าน → '' = ถึงร้านแล้ว ; อื่นๆ = เหตุผลที่ส่งไม่ได้ ; needPin = ต้องยืนยันเบอร์แล้วเท่านั้นจึงนับว่าถึง */
  const give = useCallback(async (call: (used: string) => Promise<Answer>, needPin: boolean): Promise<string> => {
    const my = ++seq.current, used = pin.current
    acting.current++
    const res = await call(used)
    acting.current--
    if (!alive.current) return ''
    if (!res.ok) return res.message
    const got = needPin ? parseMyCar(res.data) : null
    if (my === seq.current) take(res.data, used)
    else await reload()
    return got && !(got.state === 'ok' && got.rent.pin === 'ok') ? 'ใส่เบอร์โทร 4 ตัวท้ายอีกครั้ง แล้วกดส่งใหม่' : ''
  }, [take, reload])
  const slip = useCallback((p: SlipInput) => give(used => postSlip(token, used, p), false), [token, give])
  const card = useCallback((p: CardInput) => give(used => postCard(token, used, p), true), [token, give])
  const info = useCallback((p: InfoPatch) => give(used => postMyCar({ op: 'info', token, pin: used, p }), true), [token, give])

  /** ลิงก์รูปรับ-คืนรถ (อายุ 1 ชม.) */
  const photos = useCallback(() => postMyCar({ op: 'photos', token, pin: pin.current }), [token])

  const pinNow = useCallback(() => pin.current, [])

  return { view, failed, now, reload, pinNow, dropPin, checkPin, sign, slip, card, info, photos }
}
export type MyCarApi = ReturnType<typeof useMyCar>
