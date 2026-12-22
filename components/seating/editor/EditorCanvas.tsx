'use client'
// ===== ตัวแก้ผัง: ผืนผ้าใบ SVG (หน่วยเมตร) — เลื่อน/ซูม + เลือก/ลาก/ย่อขยาย/หมุน/ลากกรอบเลือกหลายชิ้น =====
// มุมมองของตัวแก้ = พิกัดผังตรงๆ (ไม่หมุนตาม view_rot ของแขก) → พิกัดจอ ↔ พิกัดผัง ผ่าน usePanZoom.clientToView
// นิ้วเดียว/เมาส์บนที่ว่าง = เลื่อนผัง · บนของ = ลากของ · สองนิ้ว = ถ่างซูม (นิ้วที่สองมาระหว่างลากของ → ยกเลิกการลาก เปลี่ยนเป็นซูม)
// ของที่ล็อก: ลากไม่ได้ (ลากผ่าน = เลื่อนผัง) แต่แตะเพื่อเลือกได้ (ไปปลดล็อกในแผงรายละเอียด)
// ระหว่างลาก: แสดงผลชั่วคราว (อัปเดตไม่เกิน 1 ครั้งต่อเฟรม) → ปล่อยนิ้ว = commit ครั้งเดียว (ย้อนกลับได้ 1 ขั้น)
// นิ้วที่ไม่ได้รับเหตุการณ์ปล่อย (07/12/2569 — ดู usePanZoom): นิ้วลง = ล้างนิ้วในรายการของตัวแก้ที่ไม่อยู่ในรายชื่อนิ้วจริงบนจอ
//   (TouchEvent ล่าสุด — pz.touchSnapshot ; ไม่เชื่อ isPrimary ของ touch) + ยกเลิกท่าของนิ้วที่ค้าง ; เมาส์/ปากกา isPrimary = ล้างชนิดเดียวกัน
//   (เดิมนิ้วค้าง 1 ตัว = ทุกการแตะถูกนับเป็นสองนิ้ว ลากของ/แตะเลือกไม่ได้จนโหลดหน้าใหม่) ; <svg> เสียการจับ = ยกเลิกท่านั้น
//   + ทุกรายชื่อนิ้วจริงที่ usePanZoom ตัดสิน (onTouchJudge) ซ่อมรายการของตัวแก้ด้วย — touchstart ทิ้งนิ้วค้างแล้วเหลือแค่นิ้วที่เพิ่งวาง
//     = ตัดสินนิ้วนั้นใหม่เหมือนเพิ่งลง (pointerdown มาก่อน touchstart — ตอนลงนิ้วค้างยังทำให้นับเป็นนิ้วที่สอง ; เดิมแตะแรกหลังนิ้วค้างหาย)
//   เมาส์/ปากกาขยับโดยไม่กดปุ่มระหว่างลาก = ปล่อยไปแล้วแต่ pointerup หาย → เลิกท่า (ไม่บันทึก) ; กดครั้งถัดไปที่ล้างท่าค้างที่แสดงผลชั่วคราวอยู่
//   = เลื่อนผังเท่านั้น (ที่จุดกดอาจเป็นภาพชั่วคราวของท่าค้าง เช่น ที่จับของชิ้นที่ลากค้าง — เดิมกดแล้วย่อขยายชิ้นนั้นผิดตัวและบันทึกลงฐานข้อมูล)
// ซูมใกล้ = วาดชื่อ/เก้าอี้เฉพาะรอบจอ (pz.cullBox) — ระดับรายละเอียด/ช่วงที่วาดคงที่ระหว่างนิ้วแตะ
// เคอร์เซอร์เมาส์บอกว่ากดค้างแล้วลากจะทำอะไร (08/12/2569 — ดู RESIZE_CURSORS) ; ไม่มี <title> ทั้งผัง (ป้ายลอยทับผังทุกครั้งที่ชี้เมาส์) — ชื่อผังอยู่ที่ aria-label
import { useCallback, useEffect, useMemo, useRef, useState, type DragEvent, type MutableRefObject, type PointerEvent as ReactPointerEvent } from 'react'
import { mergeGroups, type LayoutDoc, type LayoutItem, type SeatTableFill } from '@/lib/seating'
import { BACKDROP_TYPES, docBBox, focusViewBox, hitTest, itemBBox, rotatePoint, snap, type BBox, type Pt } from '@/lib/seatingGeo'
import LayoutSvg from '@/components/seating/map/LayoutSvg'
import { mapPlan } from '@/components/seating/map/mapPlan'
import usePanZoom, { type TouchJudge } from '@/components/seating/map/usePanZoom'
import { moveGrip, patchItems, r3, resizeHandles } from './ops'
import { judgeTouchList, unmatchedTouches } from '@/lib/seatingPanZoomCore'
import { CHAIR_GAP, chairRadius, chairSlots } from '@/lib/seatingChairs'

export interface CanvasApi {
  fit: () => void
  zoomBy: (factor: number) => void
  focusItem: (id: string) => void
  /** จุดกึ่งกลางของมุมมองตอนนี้ (พิกัดผัง) */
  center: () => Pt
}

export interface CalibrateState {
  a: Pt | null
  b: Pt | null
}

export const PALETTE_DRAG_TYPE = 'application/x-seat-item'

type Gesture =
  | { kind: 'move'; pid: number; ids: string[]; start: Pt; startClient: Pt; moved: boolean; primary: LayoutItem; orig: Map<string, LayoutItem> }
  | { kind: 'resize'; pid: number; hx: number; hy: number; orig: LayoutItem; moved: boolean }
  | { kind: 'rotate'; pid: number; orig: LayoutItem; moved: boolean }
  | { kind: 'box'; pid: number; start: Pt; cur: Pt; additive: boolean }
  | { kind: 'tap'; pid: number; id: string | null; startClient: Pt; t: number; additive: boolean }

type Live = { items: Map<string, LayoutItem> } | { box: BBox } | null
/**
 * ค่าที่ต้องใช้ตัดสินการกด (เก็บไว้ตัดสินใหม่ตอน touchstart ทิ้งนิ้วค้าง — event ของ React ใช้ currentTarget หลังจบเหตุการณ์ไม่ได้)
 * trust = false: การกดนี้ล้างท่าค้างที่แสดงผลชั่วคราวอยู่ (เป้าที่กดอาจเป็นภาพชั่วคราว) → ไม่ตัดสินเป็นเลือก/ลากของ
 */
type DownInfo = {
  id: number; type: string; x: number; y: number; t: number; target: Element | null
  shift: boolean; ctrl: boolean; meta: boolean; trust: boolean
}

const LOCK_PATH = 'M7 11V8a5 5 0 0 1 10 0v3M5 11h14v10H5z'

// ----- เคอร์เซอร์เมาส์ (08/12/2569) บอส: "ในการที่จะคลิ๊กค้างแล้วจะเลื่อนไปในทิศทางไหน ตรงลูกศรเม้าท์ต้องเปลี่ยนเป็นสัญลักรูปมือด้วย
//   ถึงจะรู้ว่าคือตำแหน่งที่กดข้างแล้วเลื่อนวัตถุได้นะ" -----
// ของที่ลากได้ = มือ (grab) · กำลังลาก = มือกำ (grabbing) · ที่จับย่อขยาย = ลูกศรตามทิศ (คิดมุมหมุนของชิ้น) · ที่จับหมุน = ลูกศรวน
// ของที่ล็อก = ลูกศรปกติ · ที่ว่าง = มือ (ลากเลื่อนผัง) · โหมดลากกรอบ / กด Shift บนที่ว่าง / เทียบสเกล = กากบาท
const RESIZE_CURSORS = ['ew-resize', 'nwse-resize', 'ns-resize', 'nesw-resize'] as const
/** เคอร์เซอร์ของที่จับย่อขยาย (hx, hy) ของชิ้นที่หมุน rot องศา — ทิศใกล้สุดใน 4 แบบ (แกน y ชี้ลง: 0° = ew, 45° = nwse, 90° = ns, 135° = nesw) */
export function resizeCursor(hx: number, hy: number, rot: number | undefined): string {
  const deg = (Math.atan2(hy, hx) * 180) / Math.PI + (rot || 0)
  const a = ((deg % 180) + 180) % 180
  return RESIZE_CURSORS[Math.round(a / 45) % 4]
}
// ลูกศรวน (วาดเอง 24×24 เส้นดำขอบขาว เห็นได้ทุกพื้น) — เบราว์เซอร์ที่ใช้รูปไม่ได้ = มือ
const ROTATE_SVG = "<svg xmlns='http://www.w3.org/2000/svg' width='24' height='24' viewBox='0 0 24 24' fill='none' stroke-linecap='round' stroke-linejoin='round'>"
  + "<g stroke='#fff' stroke-width='4.5'><path d='M19.5 12a7.5 7.5 0 1 1-2.2-5.3'/><path d='M19.5 3.5v4.5H15'/></g>"
  + "<g stroke='#111' stroke-width='2'><path d='M19.5 12a7.5 7.5 0 1 1-2.2-5.3'/><path d='M19.5 3.5v4.5H15'/></g></svg>"
export const ROTATE_CURSOR = `url("data:image/svg+xml,${encodeURIComponent(ROTATE_SVG)}") 12 12, grab`

export default function EditorCanvas({
  doc, sel, onSelect, onCommit, snapOn, boxMode, freeRotate, stretchRound, showNames = false, fills, bgUrl,
  calibrate, onCalibratePoint, onDropKind, apiRef, className, ariaLabel,
}: {
  doc: LayoutDoc
  sel: string[]
  onSelect: (ids: string[]) => void
  onCommit: (doc: LayoutDoc, sel?: string[]) => void
  snapOn: boolean
  /** ชื่อโซน/วัตถุบนผัง (ค่าเริ่มต้นปิด — บอสสั่ง 06/12/2569 รกตา ; ชื่อดูที่แผงขวาตอนคลิก / ชี้เมาส์) */
  showNames?: boolean
  boxMode: boolean
  freeRotate: boolean
  stretchRound: boolean
  fills: ReadonlyMap<string, SeatTableFill> | null
  bgUrl: string | null
  calibrate: CalibrateState | null
  onCalibratePoint: (pt: Pt) => void
  onDropKind: (kind: string, pt: Pt) => void
  apiRef: MutableRefObject<CanvasApi | null>
  className?: string
  ariaLabel: string
}) {
  const content = useMemo(() => docBBox(doc), [doc])
  const decision = useRef<'pan' | 'mine'>('pan')
  // ขอบ 2.5 ม. = เว้นที่ให้เลขเมตรขอบซ้าย (เช่น "15") และป้ายขนาดห้องด้านบน ไม่ถูกตัดตอนพอดีจอ
  const pz = usePanZoom({
    content, pad: 2.5, minWidth: 2, panFilter: () => decision.current === 'pan', wheel: 'ctrl', onTouchJudge: j => onTouchJudge(j),
  })
  const px = pz.pxPerM
  // ระดับรายละเอียดของชิ้น (ปัดเป็นขั้น + คงที่ระหว่างเลื่อน/ถ่าง) ; ที่จับ/ไม้บรรทัดใช้ px จริง
  const detail = pz.detail

  const svgEl = useRef<SVGSVGElement | null>(null)
  // เคอร์เซอร์ที่ตั้งไว้ล่าสุด (ดู setCursor) — <svg> ที่ต่อทีหลังได้ค่านี้ทันที
  const cursorNow = useRef('')
  const pzRef = pz.bind.ref
  const setRef = useCallback((el: SVGSVGElement | null) => {
    svgEl.current = el
    if (el && cursorNow.current) el.style.cursor = cursorNow.current
    pzRef(el)
  }, [pzRef])

  const docRef = useRef(doc)
  docRef.current = doc
  const selRef = useRef(sel)
  selRef.current = sel
  const optsRef = useRef({ snapOn, boxMode, freeRotate, stretchRound, calibrate })
  optsRef.current = { snapOn, boxMode, freeRotate, stretchRound, calibrate }

  const g = useRef<Gesture | null>(null)
  // นิ้ว/เมาส์ที่กดอยู่บน <svg> (ver = รุ่นของรายชื่อนิ้วจริงตอนลง — รายชื่อรุ่นหลังจากนี้ต้องมีนิ้วนี้)
  const pointers = useRef(new Map<number, { x: number; y: number; type: string; ver: number }>())
  // การกดล่าสุด (ตัดสินใหม่ได้ตอน touchstart ทิ้งนิ้วค้าง)
  const lastDown = useRef<DownInfo | null>(null)
  const [live, setLive] = useState<Live>(null)
  const pendingLive = useRef<Live | undefined>(undefined)
  const frame = useRef<number | null>(null)

  const scheduleLive = useCallback((v: Live) => {
    pendingLive.current = v
    if (frame.current !== null) return
    frame.current = window.requestAnimationFrame(() => {
      frame.current = null
      if (pendingLive.current !== undefined) setLive(pendingLive.current)
      pendingLive.current = undefined
    })
  }, [])
  const clearLive = useCallback(() => {
    if (frame.current !== null) window.cancelAnimationFrame(frame.current)
    frame.current = null
    pendingLive.current = undefined
    setLive(null)
  }, [])
  useEffect(() => () => { if (frame.current !== null) window.cancelAnimationFrame(frame.current) }, [])

  // ปุ่มบนแถบเครื่องมือเรียกผ่าน apiRef
  const fit = pz.fit
  const zoomBy = pz.zoomBy
  const focus = pz.focus
  const viewBox = pz.viewBox
  useEffect(() => {
    apiRef.current = {
      fit,
      zoomBy: f => zoomBy(f),
      focusItem: id => {
        const it = docRef.current.items.find(i => i.id === id)
        if (!it) return
        const b = itemBBox(it)
        focus(focusViewBox(it, Math.max(6, Math.max(b.w, b.h))))
      },
      center: () => ({ x: viewBox.x + viewBox.w / 2, y: viewBox.y + viewBox.h / 2 }),
    }
  }, [apiRef, fit, zoomBy, focus, viewBox])

  const toPt = (e: { clientX: number; clientY: number }): Pt | null => pz.clientToView(e.clientX, e.clientY)

  // ชั้นการวาดของผังสี ต่อชุดของในผัง (ใช้ตัดสินการกด + เคอร์เซอร์ตอนชี้เมาส์ — ไม่คิดใหม่ทุกครั้งที่เมาส์ขยับ)
  const planCache = useRef<{ items: readonly LayoutItem[]; plan: ReturnType<typeof mapPlan> } | null>(null)
  function planOf(items: readonly LayoutItem[]) {
    if (planCache.current?.items !== items) planCache.current = { items, plan: mapPlan(items) }
    return planCache.current.plan
  }

  // ----- เคอร์เซอร์ (ดู RESIZE_CURSORS ด้านบน) — ตั้งที่ <svg> ตรงๆ ไม่ผ่าน state (ไม่วาดผังใหม่ทุกครั้งที่เมาส์ขยับ) ;
  //   ตัดสินด้วย hitTest ชุดเดียวกับ decide() → เคอร์เซอร์ตรงกับสิ่งที่การกดจะทำจริง ; ที่จับมีเคอร์เซอร์ของตัวเอง (style ของ <g data-handle>)
  function setCursor(c: string) {
    if (cursorNow.current === c) return
    cursorNow.current = c
    if (svgEl.current) svgEl.current.style.cursor = c
  }
  /** เคอร์เซอร์ตอนชี้เมาส์ (ยังไม่กด) ที่จุดนี้ */
  function hoverCursor(e: { clientX: number; clientY: number; shiftKey: boolean; target: EventTarget | null }): string {
    const o = optsRef.current
    if (o.calibrate || o.boxMode) return 'crosshair'
    const handle = (e.target as Element | null)?.closest?.('[data-handle]')?.getAttribute('data-handle') ?? null
    if (handle && selRef.current.length === 1) {
      const it = docRef.current.items.find(i => i.id === selRef.current[0])
      if (it && !it.locked) {
        if (handle === 'rot') return ROTATE_CURSOR
        if (handle === 'move') return 'grab'
        const [hx, hy] = handle.split(',').map(Number)
        return resizeCursor(hx, hy, it.rot)
      }
    }
    const pt = toPt(e)
    if (!pt) return 'grab'
    const d = docRef.current
    const plan = planOf(d.items)
    const hit = hitTest(d.items, pt, it => plan.byId.get(it.id)?.layer ?? 0)
    if (hit && !hit.locked) return 'grab'
    if (e.shiftKey) return 'crosshair'
    return hit ? 'default' : 'grab'
  }
  /** เคอร์เซอร์ระหว่างกดค้าง (หลังตัดสินการกดแล้ว) */
  function pressCursor(): string {
    if (optsRef.current.calibrate) return 'crosshair'
    const cur = g.current
    if (!cur) return decision.current === 'pan' ? 'grabbing' : cursorNow.current
    if (cur.kind === 'resize') return resizeCursor(cur.hx, cur.hy, cur.orig.rot)
    if (cur.kind === 'rotate') return ROTATE_CURSOR
    if (cur.kind === 'box') return 'crosshair'
    return 'grabbing'
  }
  useEffect(() => {
    setCursor(calibrate || boxMode ? 'crosshair' : 'grab')
    // ตั้งค่าเริ่มต้นใหม่เมื่อเปิด/ปิดโหมดเทียบสเกล/ลากกรอบ (เมาส์ขยับครั้งถัดไปตัดสินตามจุดจริง)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [calibrate, boxMode])

  function cancelGesture() {
    g.current = null
    clearLive()
  }

  // นิ้วที่สองมาระหว่างลากของ → ยกเลิกการลาก แล้วส่งนิ้วแรกให้ตัวเลื่อน/ซูมแผนที่ (ถ่างซูมต่อได้ทันที)
  function handOverToPanZoom(firstPid: number) {
    const p = pointers.current.get(firstPid)
    const el = svgEl.current
    cancelGesture()
    decision.current = 'pan'
    if (!p || !el) return
    const fake = {
      pointerId: firstPid, clientX: p.x, clientY: p.y, timeStamp: performance.now(), pointerType: 'touch', button: 0,
      target: el, currentTarget: el,
    } as unknown as ReactPointerEvent<SVGSVGElement>
    pz.bind.onPointerDown(fake)
  }

  /** ท่าของตัวแก้ที่นิ้วถูกล้างไปแล้ว → ยกเลิก ; คืน true ถ้าท่านั้นแสดงผลชั่วคราวอยู่ (ไม่ใช่แค่แตะ) */
  function dropGestureIfGone(): boolean {
    const cur = g.current
    if (!cur || pointers.current.has(cur.pid)) return false
    cancelGesture()
    return cur.kind !== 'tap'
  }

  /**
   * ล้างนิ้วค้างในรายการของตัวแก้ก่อนนับนิ้วใหม่: touch = นิ้วที่ลงก่อนรายชื่อนิ้วจริงล่าสุดแต่ไม่อยู่ในรายชื่อ (ไม่มีรายชื่อ = isPrimary) ;
   * เมาส์/ปากกา isPrimary = ตัวชนิดเดียวกันที่ค้าง — ท่าของนิ้วที่ถูกล้าง (หรือท่าที่ไม่มีนิ้วแล้ว) ยกเลิก
   * คืน true ถ้ายกเลิกท่าที่แสดงผลชั่วคราวอยู่ (ลากของ/ย่อขยาย/หมุน/ลากกรอบ)
   */
  function purgeStale(e: ReactPointerEvent<SVGSVGElement>, type: string): boolean {
    const list = Array.from(pointers.current.entries())
    const snap = type === 'touch' ? pz.touchSnapshot() : null
    const stale = snap
      ? unmatchedTouches(
        list.filter(([, p]) => p.type === 'touch' && p.ver < snap.version).map(([id, p]) => ({ id, x: p.x, y: p.y, old: p.ver < snap.version - 1 })),
        snap.touches,
      )
      : e.isPrimary ? list.filter(([, p]) => p.type === type).map(([id]) => id) : []
    for (const id of stale) pointers.current.delete(id)
    // ตัวต่างชนิดที่ยังอยู่ในรายการ (นิ้วค้างแล้วใช้เมาส์ ฯลฯ — ตัวแก้ใช้นิ้วกับเมาส์/ปากกาพร้อมกันไม่ได้) = ของค้าง
    for (const [id, p] of list) if (p.type !== type) pointers.current.delete(id)
    return dropGestureIfGone()
  }

  /**
   * usePanZoom ตัดสินรายชื่อนิ้วจริงรุ่น version แล้ว → ล้างนิ้วค้างในรายการของตัวแก้ด้วยรายชื่อเดียวกัน (นิ้วที่ลงก่อนรุ่นนั้นแต่ไม่อยู่ในรายชื่อ)
   * touchstart ทิ้งนิ้วค้างแล้วเหลือแค่นิ้วที่เพิ่งวาง (ตอนกด นิ้วค้างทำให้นับเป็นนิ้วที่สอง → เลื่อนผังเฉยๆ) = ตัดสินการกดนั้นใหม่
   * (ลากของ/ที่จับ/ลากกรอบ = เอานิ้วออกจากการเลื่อนผัง) — เรียกก่อน usePanZoom ตรวจ panFilter ของนิ้วนั้น
   */
  function onTouchJudge(j: TouchJudge) {
    const list = Array.from(pointers.current.entries()).filter(([, p]) => p.type === 'touch' && p.ver < j.version)
    if (list.length === 0) return
    const { stale, landed } = judgeTouchList(list.map(([id, p]) => ({ id, x: p.x, y: p.y, old: p.ver < j.version - 1 })), j.touches)
    if (stale.length === 0) return
    for (const id of stale) pointers.current.delete(id)
    dropGestureIfGone()
    const d = lastDown.current
    if (!d || !d.trust || g.current || pointers.current.size !== 1 || !pointers.current.has(d.id) || !landed.has(d.id)) return
    decide(d)
    if (decision.current !== 'pan') pz.forgetPointer(d.id)
  }

  function onDown(e: ReactPointerEvent<SVGSVGElement>) {
    if (e.pointerType === 'mouse' && e.button !== 0) { decision.current = 'mine'; return }
    const type = e.pointerType || 'mouse'
    const lostLive = purgeStale(e, type)
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY, type, ver: pz.touchSnapshot()?.version ?? 0 })
    const cur = g.current
    const info: DownInfo = {
      id: e.pointerId, type, x: e.clientX, y: e.clientY, t: e.timeStamp, target: e.target as Element | null,
      shift: e.shiftKey, ctrl: e.ctrlKey, meta: e.metaKey, trust: !lostLive && !(cur && cur.kind !== 'tap'),
    }
    lastDown.current = info
    if (cur && cur.kind !== 'tap') {
      handOverToPanZoom(cur.pid)
      return
    }
    if (pointers.current.size > 1 || lostLive) {
      // นิ้วที่สอง = ถ่าง/เลื่อนผัง ; การกดที่ล้างท่าค้าง (เหตุการณ์ปล่อยหาย) = เลื่อนผังเท่านั้น — ที่จุดกดอาจเป็นภาพชั่วคราวของท่านั้น
      g.current = null
      decision.current = 'pan'
      return
    }
    decide(info)
  }

  /** ตัดสินการกด (นิ้วเดียว): ที่จับของชิ้นที่เลือก = ย่อขยาย/หมุน ; ชิ้นที่ไม่ล็อก = ลาก ; โหมดกรอบ/Shift = ลากกรอบ ; อื่นๆ = เลื่อนผัง + แตะ */
  function decide(info: DownInfo) {
    const el = svgEl.current
    const capture = () => {
      try { el?.setPointerCapture(info.id) } catch { /* จับ pointer ไม่ได้ ยังลากได้ */ }
    }
    const pt = pz.clientToView(info.x, info.y)
    const o = optsRef.current
    const d = docRef.current
    if (!pt) { decision.current = 'pan'; return }
    const additive = info.shift || info.ctrl || info.meta
    const handle = info.target?.closest?.('[data-handle]')?.getAttribute('data-handle') ?? null
    if (handle && handle !== 'move' && !o.calibrate && selRef.current.length === 1) {
      const it = d.items.find(i => i.id === selRef.current[0])
      if (it && !it.locked) {
        decision.current = 'mine'
        capture()
        if (handle === 'rot') g.current = { kind: 'rotate', pid: info.id, orig: it, moved: false }
        else {
          const [hx, hy] = handle.split(',').map(Number)
          g.current = { kind: 'resize', pid: info.id, hx, hy, orig: it, moved: false }
        }
        return
      }
    }
    if (o.calibrate) {
      decision.current = 'pan'
      g.current = { kind: 'tap', pid: info.id, id: null, startClient: { x: info.x, y: info.y }, t: info.t, additive: false }
      return
    }
    // ชั้นการวาดของผังสี (โซนในอาคารอยู่บนหลังคา ฯลฯ) — แตะแล้วได้ชิ้นที่เห็นอยู่บนสุด
    const plan = planOf(d.items)
    let hit = hitTest(d.items, pt, it => plan.byId.get(it.id)?.layer ?? 0)
    // แถบกดลากย้ายของชิ้นบางที่เลือกอยู่ (ดู moveGrip) — ใต้จุดกดเป็นที่ว่าง/พื้นหลัง/ของที่ล็อก = จับชิ้นที่เลือก ; โดนโต๊ะหรือของอื่น = ชิ้นนั้น
    if (handle === 'move' && selRef.current.length === 1 && (!hit || hit.locked || BACKDROP_TYPES.has(hit.type))) {
      hit = d.items.find(i => i.id === selRef.current[0]) ?? hit
    }
    if (hit && !hit.locked && !o.boxMode) {
      decision.current = 'mine'
      if (additive) {
        const s = selRef.current
        onSelect(s.includes(hit.id) ? s.filter(x => x !== hit.id) : [...s, hit.id])
        g.current = null
        return
      }
      const selected = selRef.current.includes(hit.id) ? selRef.current : [hit.id]
      if (!selRef.current.includes(hit.id)) onSelect([hit.id])
      const ids = selected.filter(id => {
        const it = d.items.find(i => i.id === id)
        return !!it && !it.locked
      })
      const orig = new Map(d.items.filter(i => ids.includes(i.id)).map(i => [i.id, i]))
      capture()
      g.current = { kind: 'move', pid: info.id, ids, start: pt, startClient: { x: info.x, y: info.y }, moved: false, primary: hit, orig }
      return
    }
    if (o.boxMode || (info.shift && info.type === 'mouse')) {
      decision.current = 'mine'
      capture()
      g.current = { kind: 'box', pid: info.id, start: pt, cur: pt, additive: info.shift }
      return
    }
    decision.current = 'pan'
    g.current = { kind: 'tap', pid: info.id, id: hit ? hit.id : null, startClient: { x: info.x, y: info.y }, t: info.t, additive }
  }

  function onMove(e: ReactPointerEvent<SVGSVGElement>) {
    const known = pointers.current.get(e.pointerId)
    // เมาส์/ปากกาขยับโดยไม่กดปุ่มแล้ว = ปล่อยไปแล้วแต่ pointerup ไม่มาถึง → เลิกท่านั้น ไม่บันทึก
    // (เดิมของที่ลากตามเคอร์เซอร์ไปเอง แล้วกดครั้งถัดไปโดนที่จับของชิ้นนั้น = ย่อขยายผิดตัวและบันทึก)
    if ((e.pointerType === 'mouse' || e.pointerType === 'pen') && e.buttons === 0) {
      if (known || g.current?.pid === e.pointerId) {
        pointers.current.delete(e.pointerId)
        dropGestureIfGone()
      }
      // ชี้เมาส์ (ไม่ได้กด) = เคอร์เซอร์ตามสิ่งที่อยู่ใต้เมาส์
      setCursor(hoverCursor(e))
      return
    }
    if (known) {
      known.x = e.clientX
      known.y = e.clientY
    }
    const cur = g.current
    if (!cur || cur.pid !== e.pointerId || cur.kind === 'tap') return
    const pt = toPt(e)
    if (!pt) return
    const o = optsRef.current
    const grid = docRef.current.grid
    if (cur.kind === 'move') {
      if (!cur.moved) {
        const dist = Math.hypot(e.clientX - cur.startClient.x, e.clientY - cur.startClient.y)
        if (dist < (e.pointerType === 'mouse' ? 3 : 6)) return
        cur.moved = true
      }
      const p = cur.primary
      const rawX = p.x + (pt.x - cur.start.x)
      const rawY = p.y + (pt.y - cur.start.y)
      const nx = o.snapOn ? snap(rawX, grid) : r3(rawX)
      const ny = o.snapOn ? snap(rawY, grid) : r3(rawY)
      const dx = nx - p.x
      const dy = ny - p.y
      const m = new Map<string, LayoutItem>()
      cur.orig.forEach((it, id) => m.set(id, { ...it, x: r3(it.x + dx), y: r3(it.y + dy) }))
      scheduleLive({ items: m })
      return
    }
    if (cur.kind === 'resize') {
      cur.moved = true
      scheduleLive({ items: new Map([[cur.orig.id, resized(cur.orig, cur.hx, cur.hy, pt, o.snapOn ? grid : 0, o.stretchRound)]]) })
      return
    }
    if (cur.kind === 'rotate') {
      cur.moved = true
      const it = cur.orig
      let deg = (Math.atan2(pt.y - it.y, pt.x - it.x) * 180) / Math.PI + 90
      if (!o.freeRotate && !e.altKey) deg = Math.round(deg / 15) * 15
      deg = r3(((deg % 360) + 360) % 360)
      if (deg === 360) deg = 0
      scheduleLive({ items: new Map([[it.id, { ...it, rot: deg }]]) })
      return
    }
    if (cur.kind === 'box') {
      cur.cur = pt
      scheduleLive({ box: boxOf(cur.start, pt) })
    }
  }

  function onUp(e: ReactPointerEvent<SVGSVGElement>, cancelled: boolean) {
    pointers.current.delete(e.pointerId)
    const cur = g.current
    if (!cur || cur.pid !== e.pointerId) return
    g.current = null
    const d = docRef.current
    if (cancelled) { clearLive(); return }
    if (cur.kind === 'move') {
      if (cur.moved) {
        const pending = pendingLive.current !== undefined ? pendingLive.current : live
        const m = pending && 'items' in pending ? pending.items : null
        const pt = toPt(e)
        let moves = m
        if (pt) {
          // ใช้ตำแหน่งตอนปล่อยจริง (เฟรมสุดท้ายอาจยังไม่ถูกวาด)
          const o = optsRef.current
          const p = cur.primary
          const nx = o.snapOn ? snap(p.x + (pt.x - cur.start.x), d.grid) : r3(p.x + (pt.x - cur.start.x))
          const ny = o.snapOn ? snap(p.y + (pt.y - cur.start.y), d.grid) : r3(p.y + (pt.y - cur.start.y))
          const dx = nx - p.x
          const dy = ny - p.y
          moves = new Map()
          cur.orig.forEach((it, id) => moves?.set(id, { ...it, x: r3(it.x + dx), y: r3(it.y + dy) }))
        }
        if (moves && moves.size > 0) {
          const mm = moves
          onCommit(patchItems(d, new Set(mm.keys()), it => mm.get(it.id) ?? it))
        }
      } else if (selRef.current.length > 1) {
        onSelect([cur.primary.id])
      }
      clearLive()
      return
    }
    if (cur.kind === 'resize' || cur.kind === 'rotate') {
      const pending = pendingLive.current !== undefined ? pendingLive.current : live
      const it = pending && 'items' in pending ? pending.items.get(cur.orig.id) : null
      if (cur.moved && it) onCommit(patchItems(d, new Set([it.id]), () => it))
      clearLive()
      return
    }
    if (cur.kind === 'box') {
      const b = boxOf(cur.start, cur.cur)
      const ids = b.w < 0.05 && b.h < 0.05
        ? []
        : d.items.filter(it => !it.locked && it.x >= b.x && it.x <= b.x + b.w && it.y >= b.y && it.y <= b.y + b.h).map(it => it.id)
      onSelect(cur.additive ? Array.from(new Set([...selRef.current, ...ids])) : ids)
      clearLive()
      return
    }
    // แตะ (ไม่ได้เลื่อนผัง): เลือกของที่ล็อก / ล้างการเลือก / จุดเทียบสเกล
    const moved = Math.hypot(e.clientX - cur.startClient.x, e.clientY - cur.startClient.y)
    if (moved > 8 || e.timeStamp - cur.t > 600 || pointers.current.size > 0) return
    if (optsRef.current.calibrate) {
      const pt = toPt(e)
      if (pt) onCalibratePoint({ x: r3(pt.x), y: r3(pt.y) })
      return
    }
    if (cur.id) {
      const s = selRef.current
      onSelect(cur.additive ? (s.includes(cur.id) ? s.filter(x => x !== cur.id) : [...s, cur.id]) : [cur.id])
    } else if (!cur.additive) onSelect([])
  }

  const h = pz.bind
  // เมาส์/ปากกา: กดแล้วเคอร์เซอร์ตามท่าที่ตัดสินได้ (มือกำ/ลูกศรย่อขยาย/วน/กากบาท) ; ปล่อย = กลับเป็นเคอร์เซอร์ตอนชี้ตรงนั้น
  const pointerish = (e: ReactPointerEvent<SVGSVGElement>) => e.pointerType === 'mouse' || e.pointerType === 'pen'
  const svgProps = {
    onPointerDown: (e: ReactPointerEvent<SVGSVGElement>) => {
      onDown(e)
      h.onPointerDown(e)
      if (pointerish(e)) setCursor(pressCursor())
    },
    onPointerMove: (e: ReactPointerEvent<SVGSVGElement>) => { onMove(e); h.onPointerMove(e) },
    onPointerUp: (e: ReactPointerEvent<SVGSVGElement>) => {
      onUp(e, false)
      h.onPointerUp(e)
      if (pointerish(e)) setCursor(hoverCursor(e))
    },
    onPointerCancel: (e: ReactPointerEvent<SVGSVGElement>) => {
      onUp(e, true)
      h.onPointerCancel(e)
      if (pointerish(e)) setCursor(hoverCursor(e))
    },
    // <svg> เสียการจับก่อนได้รับ pointerup = ยกเลิกท่า (ปกติเกิดหลัง pointerup ซึ่งจบไปแล้ว = ไม่ทำอะไร)
    onLostPointerCapture: (e: ReactPointerEvent<SVGSVGElement>) => {
      if (e.target === e.currentTarget) onUp(e, true)
      h.onLostPointerCapture(e)
    },
    onDoubleClick: h.onDoubleClick,
    onClickCapture: h.onClickCapture,
    onContextMenu: (e: React.MouseEvent) => e.preventDefault(),
  }

  // ของที่วาด (รวมผลชั่วคราวระหว่างลาก)
  const liveItems = live && 'items' in live ? live.items : null
  const items = useMemo(
    () => (liveItems ? doc.items.map(it => liveItems.get(it.id) ?? it) : doc.items),
    [doc.items, liveItems],
  )
  const byId = useMemo(() => new Map(items.map(i => [i.id, i])), [items])
  const selItems = sel.map(id => byId.get(id)).filter((x): x is LayoutItem => !!x)
  const single = selItems.length === 1 ? selItems[0] : null
  const unit = 1 / Math.max(px, 0.01)
  // 10/12/2569 รวมโต๊ะ (fix-20): กรอบเส้นประส้ม + ป้าย "รวม C22,C23" รอบแต่ละกลุ่ม
  const merged = useMemo(() => Array.from(mergeGroups(items).values()), [items])

  const overlay = (
    <g aria-hidden="true">
      <RulerMarks w={doc.room.w} d={doc.room.d} unit={unit} />
      {merged.map(list => <MergeFrame key={`m-${list[0].merge?.g ?? list[0].id}`} list={list} unit={unit} />)}
      {items.map(it => (it.locked || it.fixed) && <LockBadge key={`l-${it.id}`} item={it} unit={unit} />)}
      {selItems.map(it => (
        <g key={`s-${it.id}`} transform={`translate(${it.x} ${it.y})${it.rot ? ` rotate(${it.rot})` : ''}`} style={{ pointerEvents: 'none' }}>
          {/* เส้นขาวใต้เส้นประ: กรอบที่เลือกเห็นชัดบนพื้นหญ้า/หลังคา/พื้นกรวดของผังสี (07/12/2569) */}
          <rect x={-it.w / 2 - 3 * unit} y={-it.h / 2 - 3 * unit} width={it.w + 6 * unit} height={it.h + 6 * unit}
            style={{ fill: 'none', stroke: '#FFFFFF' }} strokeWidth={3.5} vectorEffect="non-scaling-stroke" />
          <rect x={-it.w / 2 - 3 * unit} y={-it.h / 2 - 3 * unit} width={it.w + 6 * unit} height={it.h + 6 * unit}
            style={{ fill: 'none', stroke: 'rgb(var(--c-brand-600))' }} strokeWidth={1.5} strokeDasharray="5 3" vectorEffect="non-scaling-stroke" />
        </g>
      ))}
      {single && !single.locked && !calibrate && <Handles item={single} unit={unit} />}
      {live && 'box' in live && (
        <rect x={live.box.x} y={live.box.y} width={live.box.w} height={live.box.h}
          style={{ fill: 'rgb(var(--c-brand-400) / 0.12)', stroke: 'rgb(var(--c-brand-600))', pointerEvents: 'none' }}
          strokeWidth={1} strokeDasharray="4 3" vectorEffect="non-scaling-stroke" />
      )}
      {calibrate?.a && <CalMark p={calibrate.a} label="A" unit={unit} />}
      {calibrate?.b && <CalMark p={calibrate.b} label="B" unit={unit} />}
      {calibrate?.a && calibrate.b && (
        <line x1={calibrate.a.x} y1={calibrate.a.y} x2={calibrate.b.x} y2={calibrate.b.y}
          style={{ stroke: '#BF2B2B' }} strokeWidth={2} vectorEffect="non-scaling-stroke" />
      )}
    </g>
  )

  function onDragOver(e: DragEvent<HTMLDivElement>) {
    if (Array.from(e.dataTransfer.types).includes(PALETTE_DRAG_TYPE)) {
      e.preventDefault()
      e.dataTransfer.dropEffect = 'copy'
    }
  }
  function onDrop(e: DragEvent<HTMLDivElement>) {
    const kind = e.dataTransfer.getData(PALETTE_DRAG_TYPE)
    if (!kind) return
    e.preventDefault()
    const pt = pz.clientToView(e.clientX, e.clientY)
    if (pt) onDropKind(kind, pt)
  }

  const pzStyle = h.style

  return (
    <div className={className} onDragOver={onDragOver} onDrop={onDrop}>
      <LayoutSvg
        ref={setRef}
        doc={doc}
        items={items}
        viewRotation={0}
        fills={fills}
        bgUrl={bgUrl}
        showGrid
        showEntrance
        objectLabels={showNames}
        fitCodes={false}
        labelItems={liveItems ? doc.items : null}
        viewBox={pz.viewBox}
        pxPerM={detail}
        cullBox={pz.cullBox}
        ariaLabel={ariaLabel}
        svgTitle={false}
        className="absolute inset-0 h-full w-full select-none"
        style={pzStyle}
        svgProps={svgProps}
        roomChildren={overlay}
      />
    </div>
  )
}

function boxOf(a: Pt, b: Pt): BBox {
  return { x: Math.min(a.x, b.x), y: Math.min(a.y, b.y), w: Math.abs(a.x - b.x), h: Math.abs(a.y - b.y) }
}

/** ย่อขยายโดยขอบตรงข้ามอยู่กับที่ (ในกรอบของชิ้นก่อนหมุน) ; โต๊ะกลมคงกว้าง = ยาว เว้นแต่เปิด "ยืดได้" */
function resized(o: LayoutItem, hx: number, hy: number, pt: Pt, grid: number, stretch: boolean): LayoutItem {
  const local = rotatePoint(pt, -(o.rot || 0), { x: o.x, y: o.y })
  const lx = local.x - o.x
  const ly = local.y - o.y
  const min = 0.1
  const fit = (v: number) => Math.min(300, Math.max(min, grid > 0 ? snap(v, grid) || grid : v))
  let w = o.w
  let h = o.h
  const fx = -hx * o.w / 2
  const fy = -hy * o.h / 2
  if (hx) w = fit(hx * (lx - fx))
  if (hy) h = fit(hy * (ly - fy))
  if (o.type === 'table' && o.shape === 'round' && !stretch) {
    const s = hx && hy ? Math.max(w, h) : hx ? w : h
    w = s
    h = s
  }
  const cx = hx ? fx + hx * w / 2 : 0
  const cy = hy ? fy + hy * h / 2 : 0
  const c = rotatePoint({ x: o.x + cx, y: o.y + cy }, o.rot || 0, { x: o.x, y: o.y })
  return { ...o, x: r3(c.x), y: r3(c.y), w: r3(w), h: r3(h) }
}

function Handles({ item, unit }: { item: LayoutItem; unit: number }) {
  const hw = item.w / 2
  const hh = item.h / 2
  const vis = 6 * unit
  const hit = 22 * unit
  // วงกดของที่จับเล็กลงตามขนาดของบนจอ — กลางตัวของเหลือที่ให้ลากย้ายเสมอ (ดู resizeHandles)
  const resize = resizeHandles(item.w / unit, item.h / unit)
  const grip = moveGrip(item.w / unit, item.h / unit)
  // โต๊ะที่มีเก้าอี้ (fix-14): ปุ่มหมุนอยู่นอกแถวเก้าอี้ ไม่บังเลขที่นั่งตัวกลาง
  const chairOut = item.type === 'table' && chairSlots(item).length > 0 ? CHAIR_GAP + 2 * chairRadius(item) : 0
  const rotY = -hh - Math.max(30 * unit, chairOut + 14 * unit)
  return (
    <g transform={`translate(${item.x} ${item.y})${item.rot ? ` rotate(${item.rot})` : ''}`}>
      <line x1={0} y1={-hh - chairOut} x2={0} y2={rotY} style={{ stroke: 'rgb(var(--c-brand-600))', pointerEvents: 'none' }}
        strokeWidth={1.5} vectorEffect="non-scaling-stroke" />
      {grip && (
        <rect data-handle="move" x={-grip.w * unit / 2} y={-grip.h * unit / 2} width={grip.w * unit} height={grip.h * unit} style={{ fill: 'transparent' }} />
      )}
      {resize.list.map(([hx, hy]) => (
        <g key={`${hx},${hy}`} data-handle={`${hx},${hy}`} style={{ cursor: resizeCursor(hx, hy, item.rot) }}>
          <circle cx={hx * hw} cy={hy * hh} r={resize.r * unit} style={{ fill: 'transparent' }} />
          <rect x={hx * hw - vis} y={hy * hh - vis} width={vis * 2} height={vis * 2}
            style={{ fill: '#FFFFFF', stroke: 'rgb(var(--c-brand-600))' }} strokeWidth={1.5} vectorEffect="non-scaling-stroke" />
        </g>
      ))}
      <g data-handle="rot" style={{ cursor: ROTATE_CURSOR }}>
        <circle cx={0} cy={rotY} r={hit} style={{ fill: 'transparent' }} />
        <circle cx={0} cy={rotY} r={vis * 1.2} style={{ fill: 'rgb(var(--c-brand-400))', stroke: 'rgb(var(--c-brand-600))' }}
          strokeWidth={1.5} vectorEffect="non-scaling-stroke" />
      </g>
    </g>
  )
}

/** กรอบกลุ่มโต๊ะที่รวมกัน (เผื่อเก้าอี้รอบโต๊ะ) + ป้ายรหัสรวมมุมซ้ายบน */
function MergeFrame({ list, unit }: { list: readonly LayoutItem[]; unit: number }) {
  let x0 = Infinity
  let y0 = Infinity
  let x1 = -Infinity
  let y1 = -Infinity
  for (const t of list) {
    const b = itemBBox(t)
    x0 = Math.min(x0, b.x)
    y0 = Math.min(y0, b.y)
    x1 = Math.max(x1, b.x + b.w)
    y1 = Math.max(y1, b.y + b.h)
  }
  const pad = 0.5
  return (
    <g style={{ pointerEvents: 'none' }}>
      <rect x={x0 - pad} y={y0 - pad} width={x1 - x0 + 2 * pad} height={y1 - y0 + 2 * pad} rx={0.3}
        style={{ fill: 'rgba(234,88,12,0.06)', stroke: '#EA580C' }} strokeWidth={1.5} strokeDasharray="6 4" vectorEffect="non-scaling-stroke" />
      <text x={x0 - pad} y={y0 - pad - 4 * unit} fontSize={13 * unit} fontWeight={700}
        style={{ fill: '#9A3412', stroke: '#FFFFFF', paintOrder: 'stroke' }} strokeWidth={3 * unit}>
        {`รวม ${list[0].merge?.code ?? ''}`}
      </text>
    </g>
  )
}

function LockBadge({ item, unit }: { item: LayoutItem; unit: number }) {
  const b = itemBBox(item)
  if (Math.min(b.w, b.h) / unit < 18) return null
  const s = 14 * unit
  return (
    <g transform={`translate(${b.x + b.w - s * 1.1} ${b.y + s * 0.1}) scale(${s / 24})`} style={{ pointerEvents: 'none' }}>
      <rect x={0} y={0} width={24} height={24} rx={5} style={{ fill: 'rgb(var(--c-gray-700))', stroke: '#FFFFFF' }} strokeWidth={1.5} vectorEffect="non-scaling-stroke" />
      <path d={LOCK_PATH} transform="translate(2.4 1.6) scale(0.8)" style={{ fill: 'none', stroke: '#FFFFFF' }} strokeWidth={2.4}
        strokeLinecap="round" strokeLinejoin="round" />
    </g>
  )
}

function CalMark({ p, label, unit }: { p: Pt; label: string; unit: number }) {
  const r = 9 * unit
  return (
    <g style={{ pointerEvents: 'none' }}>
      <circle cx={p.x} cy={p.y} r={r} style={{ fill: '#BF2B2B', stroke: '#FFFFFF' }} strokeWidth={2} vectorEffect="non-scaling-stroke" />
      <text x={p.x} y={p.y + r * 0.4} textAnchor="middle" fontSize={r * 1.2} fontWeight={700} style={{ fill: '#FFFFFF' }}>{label}</text>
    </g>
  )
}

/** ตัวเลขเมตรทุก 5 ม. ที่ขอบบน/ซ้ายของห้อง + ขนาดห้อง */
function RulerMarks({ w, d, unit }: { w: number; d: number; unit: number }) {
  const fs = 11 * unit
  const step = 5 / unit >= 34 ? 5 : 10 / unit >= 34 ? 10 : 25
  const xs: number[] = []
  for (let x = 0; x <= w + 1e-6; x += step) xs.push(r3(x))
  const ys: number[] = []
  for (let y = step; y <= d + 1e-6; y += step) ys.push(r3(y))
  const color = { fill: 'rgb(var(--c-gray-500))' }
  return (
    <g style={{ pointerEvents: 'none' }}>
      <text x={0} y={-fs * 2} fontSize={fs * 1.15} fontWeight={700} style={{ fill: 'rgb(var(--c-gray-700))' }}>
        {`${r3(w)} ม. × ${r3(d)} ม.`}
      </text>
      {xs.map(x => <text key={`x${x}`} x={x} y={-fs * 0.5} textAnchor="middle" fontSize={fs} style={color}>{x}</text>)}
      {ys.map(y => <text key={`y${y}`} x={-fs * 0.4} y={y + fs * 0.35} textAnchor="end" fontSize={fs} style={color}>{y}</text>)}
    </g>
  )
}
