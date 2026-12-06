'use client'
// ===== ร้านผังงานแต่ง: เลื่อน/ซูมแผนที่ SVG ด้วยเมาส์ ทัชแพด และนิ้ว (เขียนเอง ไม่ใช้ไลบรารี) =====
// - ลากนิ้วเดียว / ลากเมาส์ = เลื่อน (panFilter ตัดสินว่าจุดเริ่มลากนี้เลื่อนแผนที่ได้ไหม — ตัวแก้ผังใช้ลากของแทนเมื่อแตะโดนชิ้น)
// - สองนิ้ว = ถ่างซูม (จุดกึ่งกลางนิ้วอยู่กับที่) · แตะสองครั้ง / ดับเบิลคลิก = ซูมเข้า
// - ล้อเมาส์: ค่าเริ่มต้นซูมเฉพาะตอนกด Ctrl/⌘ หรือถ่างบนทัชแพด (ทัชแพดส่ง ctrlKey) — เลื่อนล้อปกติ = เลื่อนหน้าเว็บตามเดิม
// - touch-action: none เฉพาะที่ตัว <svg> (ปัดนิ้วนอกแผนที่ยังเลื่อนหน้าได้ปกติ)
// - ลากจนเลื่อนไปแล้ว → กันคลิกที่ปล่อยนิ้ว (ไม่เปิดโต๊ะโดยไม่ตั้งใจ)
// viewBox อยู่ในพิกัดเดียวกับ LayoutSvg (พิกัดมุมมอง หน่วยเมตร) ; ใช้คู่กับ preserveAspectRatio="xMidYMid meet"
import { useCallback, useEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent, type MouseEvent as ReactMouseEvent } from 'react'
import { fitViewBox, type BBox, type Pt } from '@/lib/seatingGeo'

export interface PanZoomOptions {
  /** พื้นที่ที่ fit() แสดงเต็มจอ (พิกัดมุมมอง) */
  content: BBox
  /** ขอบรอบ content ตอน fit (เมตร) — ค่าเริ่มต้น 1 */
  pad?: number
  /** ซูมเข้าได้สุด: ความกว้างมุมมองเล็กสุด (เมตร) — ค่าเริ่มต้น 3 */
  minWidth?: number
  /** ซูมออกได้สุด: ความกว้างมุมมองใหญ่สุด (เมตร) — ค่าเริ่มต้น 3 เท่าของด้านยาวของ content */
  maxWidth?: number
  /** มุมมองเริ่มต้น (ไม่ส่ง = fit) */
  initial?: BBox | null
  /** จุดที่เริ่มกดนี้เริ่มเลื่อนแผนที่ได้ไหม (ค่าเริ่มต้น ได้ทุกจุด) */
  panFilter?: (target: Element, e: ReactPointerEvent<SVGSVGElement>) => boolean
  doubleTapZoom?: boolean
  wheel?: 'ctrl' | 'always' | 'none'
  disabled?: boolean
}

export interface PanZoomBind {
  ref: (el: SVGSVGElement | null) => void
  onPointerDown: (e: ReactPointerEvent<SVGSVGElement>) => void
  onPointerMove: (e: ReactPointerEvent<SVGSVGElement>) => void
  onPointerUp: (e: ReactPointerEvent<SVGSVGElement>) => void
  onPointerCancel: (e: ReactPointerEvent<SVGSVGElement>) => void
  onDoubleClick: (e: ReactMouseEvent<SVGSVGElement>) => void
  onClickCapture: (e: ReactMouseEvent<SVGSVGElement>) => void
  style: { touchAction: 'none' }
}

export interface PanZoom {
  viewBox: BBox
  /** ข้อความสำหรับ attribute viewBox */
  viewBoxAttr: string
  /** พิกเซลบนจอต่อ 1 เมตร (ส่งให้ LayoutSvg.pxPerM) */
  pxPerM: number
  /** ขนาดจริงของ <svg> บนจอ (พิกเซล) — ยังไม่รู้ = 0 × 0 */
  size: { w: number; h: number }
  /** props ที่ต้องกระจายใส่ <svg> (รวม ref) */
  bind: PanZoomBind
  fit: () => void
  focus: (vb: BBox) => void
  /** factor < 1 = ซูมเข้า (มุมมองเล็กลง) ; center = จุดในพิกัดมุมมองที่อยู่กับที่ (ไม่ส่ง = กึ่งกลาง) */
  zoomBy: (factor: number, center?: Pt) => void
  /** พิกัดจอ (clientX/Y) → พิกัดมุมมอง ; ยังไม่มี <svg> → null */
  clientToView: (clientX: number, clientY: number) => Pt | null
  /** กำลังเลื่อน/ถ่างอยู่ไหม */
  isGesturing: () => boolean
}

type Size = { w: number; h: number }
type Gesture =
  | { kind: 'pan'; startClient: Pt; startVb: BBox; moved: boolean }
  | { kind: 'pinch'; startDist: number; startMid: Pt; startVb: BBox; anchor: Pt }

const round3 = (n: number) => Math.round(n * 1000) / 1000

function attr(b: BBox): string {
  return `${round3(b.x)} ${round3(b.y)} ${round3(b.w)} ${round3(b.h)}`
}

/** มาตราส่วนจริงของ preserveAspectRatio meet: พิกเซลต่อเมตร + ระยะขอบที่เว้นไว้ */
function meet(vb: BBox, size: Size): { s: number; ox: number; oy: number } {
  if (!(size.w > 0) || !(size.h > 0) || !(vb.w > 0) || !(vb.h > 0)) return { s: 1, ox: 0, oy: 0 }
  const s = Math.min(size.w / vb.w, size.h / vb.h)
  return { s, ox: (size.w - vb.w * s) / 2, oy: (size.h - vb.h * s) / 2 }
}

export default function usePanZoom(opts: PanZoomOptions): PanZoom {
  const { content, pad = 1, initial = null, doubleTapZoom = true, wheel = 'ctrl', disabled = false } = opts
  const [el, setEl] = useState<SVGSVGElement | null>(null)
  const [size, setSize] = useState<Size>({ w: 0, h: 0 })
  const [vb, setVb] = useState<BBox>(() => initial ?? fitViewBox(content, 0, pad))

  const vbRef = useRef(vb)
  vbRef.current = vb
  const sizeRef = useRef(size)
  sizeRef.current = size
  const optsRef = useRef(opts)
  optsRef.current = opts
  const touched = useRef(initial !== null) // ผู้ใช้เลื่อน/ซูมเองแล้ว → ไม่ fit ใหม่เองตอนขนาดจอเปลี่ยน
  const pointers = useRef(new Map<number, Pt>())
  const gesture = useRef<Gesture | null>(null)
  const suppressClick = useRef(false)
  const lastTap = useRef<{ t: number; x: number; y: number } | null>(null)
  const downAt = useRef<{ t: number; x: number; y: number } | null>(null)
  const frame = useRef<number | null>(null)
  const pending = useRef<BBox | null>(null)

  const clampVb = useCallback((b: BBox): BBox => {
    const c = optsRef.current.content
    const maxW = optsRef.current.maxWidth ?? Math.max(c.w, c.h, 10) * 3
    const minW = optsRef.current.minWidth ?? 3
    let w = b.w
    let h = b.h
    if (w < minW) { h = (h * minW) / w; w = minW }
    if (w > maxW) { h = (h * maxW) / w; w = maxW }
    // ไม่ให้เลื่อนจนแผนที่หลุดจอ: กึ่งกลางมุมมองต้องอยู่ในกรอบ content (ขยายออกครึ่งมุมมอง)
    let cx = b.x + b.w / 2
    let cy = b.y + b.h / 2
    cx = Math.min(Math.max(cx, c.x - w / 2 + 1), c.x + c.w + w / 2 - 1)
    cy = Math.min(Math.max(cy, c.y - h / 2 + 1), c.y + c.h + h / 2 - 1)
    return { x: round3(cx - w / 2), y: round3(cy - h / 2), w: round3(w), h: round3(h) }
  }, [])

  // อัปเดตมุมมองไม่เกิน 1 ครั้งต่อเฟรม
  const schedule = useCallback((b: BBox) => {
    pending.current = b
    vbRef.current = b
    if (frame.current !== null) return
    frame.current = window.requestAnimationFrame(() => {
      frame.current = null
      if (pending.current) setVb(pending.current)
      pending.current = null
    })
  }, [])

  useEffect(() => () => {
    if (frame.current !== null) window.cancelAnimationFrame(frame.current)
  }, [])

  // ขนาดจริงของ <svg> (คำนวณพิกเซลต่อเมตร + สัดส่วนตอน fit)
  useEffect(() => {
    if (!el) return
    const read = () => {
      const r = el.getBoundingClientRect()
      setSize(prev => (prev.w === r.width && prev.h === r.height ? prev : { w: r.width, h: r.height }))
    }
    read()
    if (typeof ResizeObserver === 'undefined') return
    const ro = new ResizeObserver(read)
    ro.observe(el)
    return () => ro.disconnect()
  }, [el])

  const fit = useCallback(() => {
    const s = sizeRef.current
    const aspect = s.w > 0 && s.h > 0 ? s.w / s.h : 0
    const next = fitViewBox(optsRef.current.content, aspect, optsRef.current.pad ?? 1)
    vbRef.current = next
    setVb(next)
  }, [])

  // ขนาดจอรู้ครั้งแรก/เปลี่ยน และผู้ใช้ยังไม่ได้เลื่อนเอง → fit ให้พอดีสัดส่วนจอ
  const contentKey = `${content.x}|${content.y}|${content.w}|${content.h}`
  useEffect(() => {
    if (!touched.current && size.w > 0 && size.h > 0) fit()
  }, [size.w, size.h, contentKey, fit])

  const focus = useCallback((b: BBox) => {
    touched.current = true
    const next = clampVb(b)
    vbRef.current = next
    setVb(next)
  }, [clampVb])

  const clientToViewWith = useCallback((b: BBox, clientX: number, clientY: number): Pt | null => {
    if (!el) return null
    const r = el.getBoundingClientRect()
    const m = meet(b, { w: r.width, h: r.height })
    return { x: b.x + (clientX - r.left - m.ox) / m.s, y: b.y + (clientY - r.top - m.oy) / m.s }
  }, [el])

  const clientToView = useCallback((clientX: number, clientY: number) => clientToViewWith(vbRef.current, clientX, clientY), [clientToViewWith])

  const zoomBy = useCallback((factor: number, center?: Pt) => {
    if (!(factor > 0)) return
    touched.current = true
    const cur = vbRef.current
    const c = center ?? { x: cur.x + cur.w / 2, y: cur.y + cur.h / 2 }
    const next = clampVb({
      x: c.x - (c.x - cur.x) * factor,
      y: c.y - (c.y - cur.y) * factor,
      w: cur.w * factor,
      h: cur.h * factor,
    })
    vbRef.current = next
    setVb(next)
  }, [clampVb])

  // ล้อเมาส์ (ต้องเป็นตัวฟังแบบ passive: false จึงกันหน้าเลื่อนได้ — React onWheel เป็น passive)
  useEffect(() => {
    if (!el || wheel === 'none') return
    const onWheel = (e: WheelEvent) => {
      if (optsRef.current.disabled) return
      if (wheel === 'ctrl' && !e.ctrlKey && !e.metaKey) return
      e.preventDefault()
      const p = clientToViewWith(vbRef.current, e.clientX, e.clientY)
      const k = e.ctrlKey ? 0.01 : 0.0015
      const factor = Math.min(2, Math.max(0.5, Math.exp(e.deltaY * k)))
      touched.current = true
      const cur = vbRef.current
      const c = p ?? { x: cur.x + cur.w / 2, y: cur.y + cur.h / 2 }
      schedule(clampVb({ x: c.x - (c.x - cur.x) * factor, y: c.y - (c.y - cur.y) * factor, w: cur.w * factor, h: cur.h * factor }))
    }
    el.addEventListener('wheel', onWheel, { passive: false })
    return () => el.removeEventListener('wheel', onWheel)
  }, [el, wheel, clientToViewWith, clampVb, schedule])

  function startFromPointers() {
    const pts = Array.from(pointers.current.values())
    if (pts.length === 1) {
      gesture.current = { kind: 'pan', startClient: pts[0], startVb: vbRef.current, moved: false }
    } else if (pts.length >= 2) {
      const [a, b] = pts
      const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }
      const anchor = clientToViewWith(vbRef.current, mid.x, mid.y) ?? { x: 0, y: 0 }
      gesture.current = { kind: 'pinch', startDist: Math.max(1, Math.hypot(a.x - b.x, a.y - b.y)), startMid: mid, startVb: vbRef.current, anchor }
    } else gesture.current = null
  }

  const onPointerDown = (e: ReactPointerEvent<SVGSVGElement>) => {
    if (disabled) return
    if (e.pointerType === 'mouse' && e.button !== 0) return
    if (pointers.current.size === 0) {
      const filter = optsRef.current.panFilter
      if (filter && !filter(e.target as Element, e)) return
      suppressClick.current = false
      downAt.current = { t: e.timeStamp, x: e.clientX, y: e.clientY }
    }
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY })
    try { e.currentTarget.setPointerCapture(e.pointerId) } catch { /* บางเบราว์เซอร์จับ pointer ไม่ได้ — ยังเลื่อนได้ */ }
    startFromPointers()
  }

  const onPointerMove = (e: ReactPointerEvent<SVGSVGElement>) => {
    if (!pointers.current.has(e.pointerId)) return
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY })
    const g = gesture.current
    if (!g || !el) return
    const r = el.getBoundingClientRect()
    const sz = { w: r.width, h: r.height }
    if (g.kind === 'pan') {
      const dx = e.clientX - g.startClient.x
      const dy = e.clientY - g.startClient.y
      if (!g.moved && Math.hypot(dx, dy) < 4) return
      if (!g.moved) {
        g.moved = true
        suppressClick.current = true
      }
      touched.current = true
      const m = meet(g.startVb, sz)
      schedule(clampVb({ ...g.startVb, x: g.startVb.x - dx / m.s, y: g.startVb.y - dy / m.s }))
      return
    }
    const pts = Array.from(pointers.current.values())
    if (pts.length < 2) return
    const [a, b] = pts
    const dist = Math.max(1, Math.hypot(a.x - b.x, a.y - b.y))
    const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }
    suppressClick.current = true
    touched.current = true
    const ratio = g.startDist / dist
    const w = g.startVb.w * ratio
    const h = g.startVb.h * ratio
    const m = meet({ x: 0, y: 0, w, h }, sz)
    schedule(clampVb({ x: g.anchor.x - (mid.x - r.left - m.ox) / m.s, y: g.anchor.y - (mid.y - r.top - m.oy) / m.s, w, h }))
  }

  const endPointer = (e: ReactPointerEvent<SVGSVGElement>, cancelled: boolean) => {
    if (!pointers.current.has(e.pointerId)) return
    pointers.current.delete(e.pointerId)
    try { e.currentTarget.releasePointerCapture(e.pointerId) } catch { /* ปล่อยไปแล้ว */ }
    // แตะสองครั้ง (นิ้ว) = ซูมเข้า 2 เท่าที่จุดนั้น
    if (!cancelled && doubleTapZoom && e.pointerType !== 'mouse' && pointers.current.size === 0 && downAt.current) {
      const d = downAt.current
      const tap = e.timeStamp - d.t < 300 && Math.hypot(e.clientX - d.x, e.clientY - d.y) < 10
      if (tap) {
        const last = lastTap.current
        if (last && e.timeStamp - last.t < 320 && Math.hypot(e.clientX - last.x, e.clientY - last.y) < 30) {
          lastTap.current = null
          const p = clientToViewWith(vbRef.current, e.clientX, e.clientY)
          zoomBy(0.5, p ?? undefined)
        } else lastTap.current = { t: e.timeStamp, x: e.clientX, y: e.clientY }
      } else lastTap.current = null
    }
    if (pointers.current.size === 0) {
      gesture.current = null
      downAt.current = null
    } else startFromPointers()
  }

  const onDoubleClick = (e: ReactMouseEvent<SVGSVGElement>) => {
    if (disabled || !doubleTapZoom) return
    const filter = optsRef.current.panFilter
    if (filter && !filter(e.target as Element, e as unknown as ReactPointerEvent<SVGSVGElement>)) return
    const p = clientToViewWith(vbRef.current, e.clientX, e.clientY)
    zoomBy(0.5, p ?? undefined)
  }

  // คลิกที่เกิดตอนปล่อยหลังลาก/ถ่าง = ไม่ใช่การแตะเลือก
  const onClickCapture = (e: ReactMouseEvent<SVGSVGElement>) => {
    if (suppressClick.current) {
      suppressClick.current = false
      e.stopPropagation()
      e.preventDefault()
    }
  }

  const refCb = useCallback((node: SVGSVGElement | null) => setEl(node), [])
  const m = meet(vb, size)
  const pxPerM = size.w > 0 ? m.s : 12

  const bind: PanZoomBind = {
    ref: refCb,
    onPointerDown,
    onPointerMove,
    onPointerUp: e => endPointer(e, false),
    onPointerCancel: e => endPointer(e, true),
    onDoubleClick,
    onClickCapture,
    style: { touchAction: 'none' },
  }

  const viewBoxAttr = useMemo(() => attr(vb), [vb])

  return {
    viewBox: vb,
    viewBoxAttr,
    pxPerM,
    size,
    bind,
    fit: () => { touched.current = false; fit() },
    focus,
    zoomBy,
    clientToView,
    isGesturing: () => gesture.current !== null && pointers.current.size > 0,
  }
}
