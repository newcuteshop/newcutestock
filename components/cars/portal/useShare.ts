'use client'
// แชร์ตำแหน่งให้ร้าน: ส่งเฉพาะตอนที่เปิดหน้านี้และลูกค้ากดยอมแล้วเท่านั้น
// - ไม่ขอสิทธิ์ตอนเปิดหน้า ; กลับมาครั้งหน้าส่งต่อเองเฉพาะเมื่อเบราว์เซอร์จำว่าอนุญาตแล้ว และร้านยังเปิดรับ
// - กดหยุด = หยุดในเครื่องทันที แม้แจ้งร้านไม่สำเร็จ แล้วลองแจ้งซ้ำจนกว่าจะได้
import { useCallback, useEffect, useRef, useState } from 'react'
import { SHARE_EVERY_S, type MyCar } from '@/lib/carsLink'
import { patchMemory, postMyCar, readMemory } from './api'
import { shouldSend, type SendGate } from './shareRule'

export type ShareFail = 'unsupported' | 'insecure' | 'denied' | 'unavailable' | 'timeout' | 'network' | 'ended'
const FIND: PositionOptions = { enableHighAccuracy: true, timeout: 20_000, maximumAge: 10_000 }
const ASK_LIMIT_MS = 60_000 // ปิดหน้าต่างขออนุญาตทิ้งไว้ บางเครื่องไม่ตอบกลับเลย
const visible = () => document.visibilityState === 'visible'

function support(): ShareFail | null {
  if (!window.isSecureContext) return 'insecure'
  return 'geolocation' in navigator ? null : 'unsupported'
}

function locate(exact: boolean): Promise<GeolocationPosition | ShareFail> {
  return new Promise(done => {
    const timer = window.setTimeout(() => done('timeout'), ASK_LIMIT_MS)
    const end = (v: GeolocationPosition | ShareFail) => { window.clearTimeout(timer); done(v) }
    try {
      navigator.geolocation.getCurrentPosition(end, e => end(e.code === 1 ? 'denied' : e.code === 3 ? 'timeout' : 'unavailable'), { ...FIND, enableHighAccuracy: exact })
    } catch {
      end('unavailable')
    }
  })
}

export function useShare(token: string, share: MyCar['share'] | null, reload: () => Promise<void>, preview: boolean) {
  const can = share?.can === true && !preview
  const [on, setOn] = useState(share?.on === true)       // ร้านยังเปิดรับตำแหน่งของใบนี้อยู่
  const [agreed, setAgreed] = useState(false)            // เคยกดยอมแชร์จากเครื่องนี้เอง (ไม่ใช่จากอีกเครื่อง)
  const [live, setLive] = useState(false)                // เครื่องนี้กำลังส่ง
  const [asking, setAsking] = useState(false)
  const [fail, setFail] = useState<ShareFail | null>(null)
  const [trouble, setTrouble] = useState<'' | 'find' | 'send'>('') // ยังแชร์อยู่ แต่รอบล่าสุดไม่สำเร็จ
  const [sentAt, setSentAt] = useState<string | null>(null)
  const [stopping, setStopping] = useState<'' | 'now' | 'wait'>('') // wait = แจ้งร้านไม่สำเร็จ รอลองใหม่
  const gate = useRef<SendGate>({ sentAt: null, triedAt: null, busy: false })
  const alive = useRef(true)
  const lock = useRef(false)
  const resumed = useRef(false)
  useEffect(() => { alive.current = true; return () => { alive.current = false } }, [])

  // ข้อมูลใหม่จากร้าน (share เป็นชุดใหม่ทุกครั้งที่โหลด)
  useEffect(() => { setOn(share?.on === true) }, [share])
  // คืนรถแล้ว / ร้านปิดลิงก์ / ใบถูกยกเลิก
  useEffect(() => { if (!can) setLive(false) }, [can])

  const send = useCallback(async (pos: GeolocationPosition, start: boolean): Promise<'on' | 'off' | 'fail'> => {
    const g = gate.current
    g.busy = true
    g.triedAt = Date.now()
    const { latitude: lat, longitude: lng, accuracy: acc } = pos.coords
    const res = await postMyCar({ op: 'point', token, lat, lng, acc, ...(start ? { start } : {}) })
    g.busy = false
    if (!res.ok) return 'fail'
    const d = (res.data ?? {}) as { on?: unknown; at?: unknown }
    if (d.on !== true) return 'off'
    g.sentAt = Date.now()
    if (alive.current) setSentAt(typeof d.at === 'string' ? d.at : new Date().toISOString())
    return 'on'
  }, [token])

  // กำลังแชร์: รถขยับ = watchPosition ; รถจอดนิ่งหรือเพิ่งกลับมาที่หน้านี้ = ขอตำแหน่งใหม่เอง (ไม่ส่งจุดเก่าที่ค้างอยู่)
  useEffect(() => {
    if (!live) return
    const geo = navigator.geolocation
    let running = true
    const due = () => running && visible() && shouldSend(Date.now(), gate.current, SHARE_EVERY_S)
    const got = async (pos: GeolocationPosition) => {
      if (!due()) return
      const r = await send(pos, false)
      if (!running) return
      setTrouble(r === 'fail' ? 'send' : '')
      if (r !== 'off') return
      setLive(false)
      setFail('ended')
      setAgreed(false)
      patchMemory(token, { share: undefined })
      void reload()
    }
    const lost = (e: GeolocationPositionError) => {
      if (!running) return
      if (e.code === 1) { setLive(false); setFail('denied') } else if (due()) setTrouble('find')
    }
    const ask = () => { if (due()) geo.getCurrentPosition(p => void got(p), lost, FIND) }
    const watch = geo.watchPosition(p => void got(p), lost, { enableHighAccuracy: true, maximumAge: FIND.maximumAge })
    const timer = window.setInterval(ask, 15_000)
    document.addEventListener('visibilitychange', ask)
    window.addEventListener('online', ask)
    ask()
    return () => {
      running = false
      geo.clearWatch(watch)
      window.clearInterval(timer)
      document.removeEventListener('visibilitychange', ask)
      window.removeEventListener('online', ask)
      setTrouble('')
    }
  }, [live, token, send, reload])

  // เคยแชร์จากเครื่องนี้และร้านยังเปิดรับ: ส่งต่อเองได้เมื่อเบราว์เซอร์อนุญาตไว้แล้วเท่านั้น (ไม่ถามใหม่)
  useEffect(() => {
    if (!can || share?.on !== true || resumed.current) return
    resumed.current = true
    const m = readMemory(token)
    if (!m.share || m.stop || support()) return
    void navigator.permissions?.query({ name: 'geolocation' }).then(p => { if (alive.current && p.state === 'granted') setLive(true) }, () => {})
  }, [can, share, token])

  // แจ้งร้านว่าหยุดแล้ว (ลองซ้ำจนสำเร็จ รวมถึงครั้งก่อนที่ปิดหน้าไปก่อนแจ้งเสร็จ)
  useEffect(() => { const m = readMemory(token); setAgreed(m.share === true); if (m.stop) setStopping('now') }, [token])
  const waiting = stopping !== ''
  useEffect(() => {
    if (!waiting) return
    let running = true, busy = false
    const tell = async () => {
      if (busy) return
      busy = true
      const res = await postMyCar({ op: 'stop', token })
      busy = false
      if (res.ok) patchMemory(token, { stop: undefined })
      if (!running) return
      setStopping(res.ok ? '' : 'wait')
      if (res.ok) { setOn(false); void reload() }
    }
    const again = () => void tell()
    const timer = window.setInterval(again, 20_000)
    window.addEventListener('online', again)
    again()
    return () => { running = false; window.clearInterval(timer); window.removeEventListener('online', again) }
  }, [waiting, token, reload])

  async function start() {
    if (lock.current || live || waiting || !can) return
    const no = support()
    if (no) { setFail(no); return }
    lock.current = true
    setAsking(true)
    setFail(null)
    const pos = await locate(fail !== 'timeout') // หาแบบละเอียดไม่ทัน ครั้งต่อไปหาแบบคร่าวๆ (เช่นอยู่ในอาคาร)
    const r = typeof pos === 'string' ? pos : alive.current ? await send(pos, true) : 'fail'
    lock.current = false
    if (!alive.current) return
    setAsking(false)
    if (r === 'on') {
      patchMemory(token, { share: true })
      setAgreed(true)
      setOn(true)
      setLive(true)
    } else setFail(r === 'off' ? 'ended' : r === 'fail' ? 'network' : r)
    // fail = ส่งตำแหน่งออกไปแล้วแต่ไม่ได้คำตอบ ร้านอาจได้รับแล้ว: โหลดสถานะใหม่ ปุ่มหยุดแชร์จะได้ขึ้น
    if (r === 'on' || r === 'off' || r === 'fail') void reload()
  }

  function stop() {
    setLive(false)
    setFail(null)
    setAgreed(false)
    patchMemory(token, { share: undefined, stop: true })
    setStopping('now')
  }

  const at = [sentAt, share?.at ?? null].filter((x): x is string => x !== null).sort((a, b) => Date.parse(b) - Date.parse(a))[0] ?? null
  return { can, on, agreed, live, asking, fail, trouble, stopping, sentAt: at, start, stop }
}
export type ShareApi = ReturnType<typeof useShare>
