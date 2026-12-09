'use client'
// ===== ร้านผังงานแต่ง (แท็บแขก): กล่องผัง 3 มิติของหน้าต่างเลือกโต๊ะ — โหลดก้อนผังทีหลัง + สำรองเป็นรายการโต๊ะเองเงียบๆ =====
// 09/12/2569 บอส: "ตอนกดเลือกโต๊ะให้เด้งเป็นป็อปอัพผัง 3D ขึ้นมาครับ แล้วกดเลือกตามที่นั่งได้เลย แล้วก็แสดงด้วยว่าที่นั่งนั้นมีชื่อใครแล้วบ้าง"
// - ตัวผัง (map3d/PickViewer.tsx + ตัวขับ + ฉาก) อยู่ในก้อน JS ที่โหลดเมื่อเปิดแบบผังเท่านั้น (ลองใหม่เอง 1 ครั้งหลัง 700ms)
// - ใช้ผังไม่ได้ = กลับไปรายการโต๊ะแบบเดิม (onFail) และซ่อนปุ่มสลับจนกว่าจะโหลดหน้าใหม่: เบราว์เซอร์ไม่รองรับ CSS 3D ·
//   โหลดก้อนไม่ได้ · สร้างฉาก/ตัวขับพัง · error ระหว่างใช้ · หน้าเว็บดับระหว่างสร้างผังครั้งก่อน (ใช้รายการบนเครื่องนั้น 24 ชม.)
//   — ตัวเลือก + ตัวกันดับซ้ำชุดเดียวกับหน้าแขก (lib/seatingMap3dGuard.ts) แต่ธงแยกช่อง PICK_GUARD_KEY ; ลำดับตั้ง/ล้างธงแบบ GuestMap3d
// - แบบที่เลือกล่าสุด (ผัง / รายการ) จำไว้ในเครื่อง (localStorage seat-pick-view) ; ค่าเริ่มต้น = ผัง
import { Component, Suspense, lazy, useCallback, useEffect, useRef, type ReactNode } from 'react'
import { chooseGuestMap, GUARD_CLEAR_MS, PICK_GUARD_KEY, tryFlag } from '@/lib/seatingMap3dGuard'
import { css3d } from '@/components/seating/map3d/load'
import type { PickViewerProps } from '@/components/seating/map3d/PickViewer'

const wait = (ms: number): Promise<unknown> => new Promise(res => setTimeout(res, ms))
const load = () => import('@/components/seating/map3d/PickViewer').catch(() => wait(700).then(() => import('@/components/seating/map3d/PickViewer')))
const PickViewer = lazy(load)

const VIEW_KEY = 'seat-pick-view'
export type PickView = '3d' | 'list'

/** ผังพังแล้วในหน้านี้ → ใช้รายการจนกว่าจะโหลดหน้าใหม่ */
let failedThisPage = false

function readKey(k: string): string | null {
  try { return window.localStorage.getItem(k) } catch { return null }
}
function writeKey(k: string, v: string | null): void {
  try {
    if (v === null) window.localStorage.removeItem(k)
    else window.localStorage.setItem(k, v)
  } catch { /* ไม่มีที่เก็บ — ใช้ได้ตามปกติ แค่ไม่จำ */ }
}

/** เครื่องนี้ใช้ผัง 3 มิติในหน้าต่างเลือกโต๊ะได้ไหม (นอกเบราว์เซอร์ = ไม่ได้ → รายการ) — ธงเก่า/ธงดับ เขียนตามตัวเลือก */
export function pick3dAvailable(): boolean {
  if (typeof window === 'undefined' || failedThisPage) return false
  try {
    const c = chooseGuestMap({ css3d: css3d(), raw: readKey(PICK_GUARD_KEY), now: Date.now() })
    if (c.write !== undefined) writeKey(PICK_GUARD_KEY, c.write)
    return c.mode === '3d'
  } catch {
    return false
  }
}
/** แบบที่เลือกไว้ล่าสุด (ไม่เคยเลือก = ผัง) */
export function savedPickView(): PickView {
  return readKey(VIEW_KEY) === 'list' ? 'list' : '3d'
}
export function savePickView(v: PickView): void {
  writeKey(VIEW_KEY, v)
}

class Boundary extends Component<{ onError: (e: unknown) => void; children: ReactNode }, { failed: boolean }> {
  state = { failed: false }
  static getDerivedStateFromError(): { failed: boolean } { return { failed: true } }
  componentDidCatch(e: unknown): void { this.props.onError(e) }
  render(): ReactNode { return this.state.failed ? null : this.props.children }
}

type HostProps = Omit<PickViewerProps, 'onError' | 'onBuild' | 'onFirstFrame'> & {
  onFail: () => void
  /** สูงเต็มที่เหลือของหน้าต่าง (fitBox fill) */
  fill?: boolean
  /** เปลี่ยน = วัดความสูงใหม่ (ของเหนือผังถูกสลับ เช่นโต๊ะแนะนำ ↔ "ไม่พบโต๊ะ") */
  fitKey?: string
  /** 10/12/2569 ความสูงคงที่ (แท็บผังของงาน — อยู่ในหน้า ไม่ใช่หน้าต่าง) ; มี = ไม่วัดตามหน้าต่าง */
  height?: string
}

/** กล่องสูงพอดีจอ (มือถือ ~460px · คอมพิวเตอร์ ≤ 560px) — ช่องค้นหา/โต๊ะแนะนำ/คำอธิบายสียังเห็นในหน้าต่างเดียวกัน */
const BOX_H = 'clamp(300px, calc(94dvh - 360px), 560px)'
/** 09/12/2569 (ตรวจทาน) เดิม 300 — iPhone จริง (แถบ Safari + ปุ่ม "ทั้งกลุ่ม") ที่เหลือแค่ ~180–220px กล่อง 300 จมใต้ขอบ ; ต่ำกว่านี้ผังเล็กเกินใช้ */
export const BOX_MIN = 200
/**
 * fill (หน้าต่างเกือบเต็มจอ) = สูงเต็มที่เหลือพอดี ทั้งขยายและลด ; ไม่ fill = แบบเดิมด้านล่าง
 * หน้าต่างล้นจอ (มือถือแนวตั้ง + ปุ่ม "ทั้งกลุ่ม") = ลดความสูงกล่องให้จบพอดีส่วนที่เห็นของหน้าต่าง (เหนือแถบปุ่มล่าง)
 * — การ์ด "ใครนั่งที่ไหน" ที่ลอยล่างผังไม่จมใต้แถบปุ่ม (ตรวจในเบราว์เซอร์ 09/12/2569: 390×844 ล้น ~60px) ; คำอธิบายสีเลื่อนดูด้านล่าง
 * — ไม่พอแม้ลดถึง BOX_MIN = การ์ดเปิดแล้วเลื่อนหน้าต่างให้เห็นการ์ดเอง (PickViewer) ; export ให้ชุดทดสอบ
 */
export function fitBox(box: HTMLElement, fill = false): void {
  let sc = box.parentElement
  while (sc && !/(auto|scroll)/.test(getComputedStyle(sc).overflowY)) sc = sc.parentElement
  if (fill && sc) {
    // 09/12/2569 บอส: "ขยายป็อปอัพนี้ให้เกือบเต็มจอ" — กล่องผังสูงเต็มที่เหลือของหน้าต่าง (เว้นที่ให้ของใต้ผัง เช่นคำอธิบายสี)
    const scTop = sc.getBoundingClientRect().top
    const top = box.getBoundingClientRect().top - scTop + sc.scrollTop
    const pad = parseFloat(getComputedStyle(sc).paddingBottom) || 0
    const last = sc.lastElementChild
    const end = last ? last.getBoundingClientRect().bottom - scTop + sc.scrollTop : top + box.offsetHeight
    const after = Math.max(0, end - (top + box.offsetHeight))
    box.style.height = Math.max(BOX_MIN, Math.floor(sc.clientHeight - top - pad - after)) + 'px'
    return
  }
  box.style.height = BOX_H
  if (!sc || sc.scrollHeight <= sc.clientHeight + 1) return
  const top = box.getBoundingClientRect().top - sc.getBoundingClientRect().top + sc.scrollTop
  const pad = parseFloat(getComputedStyle(sc).paddingBottom) || 0
  const room = Math.floor(sc.clientHeight - top - pad)
  if (room < box.offsetHeight) box.style.height = Math.max(BOX_MIN, room) + 'px'
}

export default function TablePick3d({ onFail, fill = false, fitKey = '', height, ...viewer }: HostProps) {
  const failRef = useRef(onFail)
  failRef.current = onFail
  // ----- ตัวกันดับซ้ำ (แบบ GuestMap3d) -----
  const armed = useRef(false)
  const framed = useRef(false)
  const away = useRef(false)
  const clearT = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const disarm = useCallback((): void => {
    clearTimeout(clearT.current)
    clearT.current = undefined
    if (armed.current) {
      armed.current = false
      writeKey(PICK_GUARD_KEY, null)
    }
  }, [])
  const onBuild = useCallback((): void => {
    clearTimeout(clearT.current)
    clearT.current = undefined
    framed.current = false
    away.current = false
    armed.current = true
    writeKey(PICK_GUARD_KEY, tryFlag(Date.now()))
  }, [])
  const onFirstFrame = useCallback((): void => {
    framed.current = true
    clearTimeout(clearT.current)
    clearT.current = setTimeout(disarm, GUARD_CLEAR_MS)
  }, [disarm])
  const fail = useCallback((e: unknown): void => {
    console.error('[map3d] ผัง 3 มิติของหน้าต่างเลือกโต๊ะใช้ไม่ได้ ใช้รายการโต๊ะแทน', e)
    failedThisPage = true
    disarm()
    failRef.current()
  }, [disarm])

  // ออกจากหน้า/สลับแอป = ล้างธง ; กลับมาก่อนครบเวลา = ตั้งธงใหม่ ; ปิดหน้าต่าง = ล้าง
  useEffect(() => {
    const hide = (): void => {
      if (!armed.current) return
      disarm()
      away.current = true
    }
    const show = (): void => {
      if (!away.current) return
      away.current = false
      armed.current = true
      writeKey(PICK_GUARD_KEY, tryFlag(Date.now()))
      if (framed.current) clearT.current = setTimeout(disarm, GUARD_CLEAR_MS)
    }
    const onVis = (): void => { if (document.visibilityState === 'hidden') hide(); else show() }
    document.addEventListener('visibilitychange', onVis)
    window.addEventListener('pagehide', hide)
    window.addEventListener('pageshow', show)
    return () => {
      document.removeEventListener('visibilitychange', onVis)
      window.removeEventListener('pagehide', hide)
      window.removeEventListener('pageshow', show)
      away.current = false
      disarm()
    }
  }, [disarm])

  // ความสูงกล่อง: พอดีส่วนที่เห็นของหน้าต่าง (เปิด/หมุนจอ/เปลี่ยนขนาด)
  const boxRef = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const box = boxRef.current
    if (!box) return
    if (height) { box.style.height = height; return }
    const fit = (): void => { try { fitBox(box, fill) } catch { /* วัดไม่ได้ = ความสูงเดิม */ } }
    fit()
    window.addEventListener('resize', fit)
    // fill: ของเหนือ/ใต้ผังเปลี่ยนสูง (ช่องค้นหา โต๊ะแนะนำ คำเตือน) = วัดใหม่ — ไม่ดูกล่องที่มีผังเอง (กันวนไม่จบ)
    let ro: ResizeObserver | null = null
    if (fill && typeof ResizeObserver !== 'undefined') {
      let sc = box.parentElement
      while (sc && !/(auto|scroll)/.test(getComputedStyle(sc).overflowY)) sc = sc.parentElement
      if (sc) {
        ro = new ResizeObserver(() => fit())
        ro.observe(sc)
        for (const el of Array.from(sc.children)) if (!el.contains(box)) ro.observe(el)
      }
    }
    return () => { window.removeEventListener('resize', fit); ro?.disconnect() }
  }, [fill, fitKey, height])

  const loading = <div className="flex flex-1 items-center justify-center text-[15px] text-gray-600" role="status">กำลังเปิดผัง 3 มิติ</div>
  return (
    <div ref={boxRef} className="relative flex flex-col overflow-hidden rounded-xl border border-gray-200 bg-[#FAF7F3]" style={{ height: BOX_H }} data-pick3d="">
      <Boundary onError={fail}>
        <Suspense fallback={loading}>
          <PickViewer {...viewer} onError={fail} onBuild={onBuild} onFirstFrame={onFirstFrame} />
        </Suspense>
      </Boundary>
    </div>
  )
}
