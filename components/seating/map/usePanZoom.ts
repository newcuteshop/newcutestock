'use client'
// ===== ร้านผังงานแต่ง: เลื่อน/ซูมแผนที่ SVG ด้วยเมาส์ ทัชแพด และนิ้ว (เขียนเอง ไม่ใช้ไลบรารี) =====
// - ลากนิ้วเดียว / ลากเมาส์ = เลื่อน (panFilter ตัดสินว่าจุดเริ่มลากนี้เลื่อนแผนที่ได้ไหม — ตัวแก้ผังใช้ลากของแทนเมื่อแตะโดนชิ้น)
// - สองนิ้ว = ถ่างซูม (จุดกึ่งกลางนิ้วอยู่กับที่) · แตะสองครั้ง / ดับเบิลคลิก = ซูมเข้า 2 เท่า
// - ล้อเมาส์: ค่าเริ่มต้นซูมเฉพาะตอนกด Ctrl/⌘ หรือถ่างบนทัชแพด (ทัชแพดส่ง ctrlKey) — เลื่อนล้อปกติ = เลื่อนหน้าเว็บตามเดิม
// - touch-action: none เฉพาะที่ตัว <svg> (ปัดนิ้วนอกแผนที่ยังเลื่อนหน้าได้ปกติ)
// - ลากจนเลื่อนไปแล้ว → กันคลิกที่ปล่อยนิ้ว (ไม่เปิดโต๊ะโดยไม่ตั้งใจ)
// viewBox อยู่ในพิกัดเดียวกับ LayoutSvg (พิกัดมุมมอง หน่วยเมตร) ; ใช้คู่กับ preserveAspectRatio="xMidYMid meet"
//
// 07/12/2569 บอสแจ้ง "ถ่าง 2 นิ้วแรกๆ ได้ หลังๆ ค้าง" (iPhone) — นิ้วที่ไม่ได้รับเหตุการณ์ปล่อยเคยค้างในรายการตลอดไป
// ตอนนี้การนับนิ้ว/คำนวณท่าอยู่ใน lib/seatingPanZoomCore.ts (มีชุดทดสอบ) และซ่อมตัวเองได้หลายชั้น:
//   รายชื่อนิ้วจริงบนจอ (TouchEvent.touches ทุกตัวในหน้า) = ทิ้งนิ้วที่ไม่อยู่ในรายชื่อ (เทียบตำแหน่ง ไม่ใช่แค่จำนวน ; นิ้วที่เพิ่งวางไม่นับให้นิ้วเก่า)
//   · lostpointercapture ที่ <svg> = จบนิ้วนั้น · pointerup/cancel ที่ไม่มาถึง <svg> (ฟังที่ window) = จบนิ้วนั้น
//   · เมาส์/ปากกา isPrimary ลง = ล้างตัวชนิดเดียวกันที่ค้าง · เมาส์/ปากกาขยับโดยไม่กดปุ่ม (ในหรือนอกแผนที่) = จบ
//   · ตัวอีกชนิดลง/หมุนล้อ = ทิ้งตัวต่างชนิดที่เงียบเกิน 2 วินาที (นิ้วค้างแล้วใช้แต่ทัชแพด / ปากกาค้างแล้วใช้นิ้ว)
//   · touchstart ทิ้งนิ้วค้างแล้วเหลือแค่นิ้วที่เพิ่งวาง (pointerdown มาก่อน touchstart — ตอนลงนิ้วใหม่ถูกนับเป็นนิ้วที่สอง)
//     = เริ่มท่าใหม่จริง: ตรวจ panFilter ของนิ้วนั้นใหม่ + เลิกกันคลิก (เดิมแตะครั้งแรกหลังนิ้วค้างหาย/เลื่อนแผนที่แทนลากของ)
//     onTouchJudge ให้ผู้ใช้ที่มีรายการนิ้วของตัวเอง (ตัวแก้ผัง) ซ่อมรายการตามรายชื่อเดียวกัน
//   · รุ่นของรายชื่อนับต่อรายงานนิ้วของเครื่อง (TouchEvent แยกต่อชิ้นที่นิ้วแตะ เวลาเดียวกัน = รุ่นเดียว — noteTouches ในแกน)
//     เดิมนิ้วบนแผนที่ + นิ้วนอกแผนที่ (หรือสองนิ้วบนคนละชิ้นของตัวแก้ผัง) ลงเฟรมเดียวกัน = นิ้วจริงถูกทิ้ง ถ่างกลายเป็นเลื่อน
// - นิ้วขยับ = จดตำแหน่งทันที แต่คำนวณมุมมองตอนเฟรม (touchmove ทิ้งนิ้วค้างก่อน → ไม่มีเฟรมที่ถ่างคู่กับนิ้วค้าง)
// - detail (ระดับรายละเอียด) + cullBox (ช่วงที่วาดชื่อ/เก้าอี้) คงที่ตลอดที่นิ้วยังแตะแผนที่ → ตัวอักษร/เก้าอี้ไม่ถูกถอด/เพิ่มใต้นิ้วระหว่างถ่าง
//   (iOS ส่งเหตุการณ์ของนิ้วไปที่ชิ้นที่ถูกแตะ — ชิ้นถูกถอดออกกลางท่า = เหตุการณ์ปล่อยหายได้) และไม่ต้องวาดทุกชิ้นใหม่ทุกเฟรม ; ปล่อยนิ้ว = อัปเดตครั้งเดียว
//   settleMs (หน้าแขก — ของในแผนที่แตะไม่ได้): นิ้วยังแตะแต่นิ่งครบเวลา = อัปเดตให้ (ชื่อโต๊ะขึ้นโดยไม่ต้องยกนิ้ว)
// - ปุ่ม/แตะสองครั้ง/fit ตั้งมุมมองทันทีและทิ้งเฟรมที่รออยู่ (เดิมเฟรมของการเลื่อนที่รออยู่เขียนทับผลซูม)
// - outsideTouches (หน้าแขก): นิ้วที่วางนอกแผนที่ร่วมถ่างได้ — แผนที่บนมือถือเตี้ย ถ่างออกนิ้วมักเลยขอบ (เดิมแผนที่แค่เลื่อน ไม่ซูม)
//   07/12/2569 (คู่กับผัง 3 มิติ): นิ้วนอกแผนที่ที่ร่วมท่าติดป้าย outside — นิ้วบนแผนที่ถูกทิ้งเพราะค้างจนเหลือแต่นิ้วนอกแผนที่ = ทิ้งด้วย
//   (เดิมนิ้วค้าง + ปัดข้อความใต้แผนที่/แตะปุ่ม "ดู 3 มิติ"/ลากในผัง 3 มิติ = นิ้วนั้นเลื่อนแผนที่) ; นิ้วในหน้าต่าง modal ที่เปิดทับไม่ร่วมถ่าง
//   ; releaseAll() = ทิ้งทุกนิ้วตอนเปิดหน้าต่างทับแผนที่ (นิ้วที่แตะค้างบนแผนที่ไม่เลื่อนแผนที่ที่ถูกบังต่อ)
import { useCallback, useEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent, type MouseEvent as ReactMouseEvent } from 'react'
import { fitViewBox, type BBox, type Pt } from '@/lib/seatingGeo'
import {
  addPointer, afterPointerUp, afterTouchEnd, clampViewBox, createCore, cullBoxFor, dropIdle, dropPointers, endPointer, freezeView, hasTouch,
  healTouches, isActive, isHolding, joinOutside, meet, noteOutsideDown, noteOutsideMove, noteOutsideUp, notePointer, noteTouches, purgeOnDown,
  quantizeDetail, restart, settleMoved, stepGesture, touchesAhead, viewPointAt,
  type ScreenRect, type TouchPt, type TouchSnap, type ViewLimits,
} from '@/lib/seatingPanZoomCore'

/**
 * รายชื่อนิ้วจริงที่ usePanZoom ตัดสินแล้ว (onTouchJudge): นิ้วที่ลงก่อนรุ่น version แต่ไม่อยู่ใน touches = นิ้วค้าง
 * restarted = นิ้วที่เริ่มท่าใหม่หลังทิ้งนิ้วค้าง (เฉพาะ touchstart) ; touchmove/touchend ส่งหลังจบเหตุการณ์ชุดนั้น
 */
export interface TouchJudge { touches: readonly TouchPt[]; version: number; restarted: readonly number[] }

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
  /**
   * นิ้วที่วางนอก <svg> ร่วมถ่างซูมได้ (เมื่อมีนิ้วบนแผนที่อยู่แล้ว หรือวางก่อนนิ้วบนแผนที่ไม่เกิน 350ms และยังไม่ขยับ) — หน้าแขก
   * หลังร้านไม่เปิด: หน้าจัดที่นั่งลากชื่อแขกจากรายการมาวางบนผัง (นิ้วนอกแผนที่ต้องไม่ไปเลื่อนผัง)
   */
  outsideTouches?: boolean
  /**
   * นิ้วยังแตะแต่มุมมองนิ่งครบเท่านี้ (มิลลิวินาที) → อัปเดต detail/cullBox ตามซูมตอนนั้น (ไม่ส่ง = รอปล่อยนิ้ว)
   * เปิดได้เฉพาะแผนที่ที่ของข้างในแตะไม่ได้ (pointer-events: none — หน้าแขก) : ชิ้นที่ถูกถอด/เพิ่มไม่มีทางเป็นเป้าของนิ้ว
   */
  settleMs?: number
  /** ปรับมุมมองหลังซูมด้วยการแตะสองครั้ง/ดับเบิลคลิก (หน้าแขก: ขยับให้กรอบ + ป้ายโต๊ะยังอยู่ในจอเหมือนปุ่มซูม) */
  adjustZoom?: (next: BBox, size: { w: number; h: number }) => BBox
  /**
   * หลังตัดสินรายชื่อนิ้วจริงแต่ละครั้ง — ผู้ใช้ที่มีรายการนิ้วของตัวเอง (ตัวแก้ผัง) ซ่อมรายการตามรายชื่อเดียวกัน
   * เรียกก่อน usePanZoom ตรวจ panFilter ของนิ้วที่เริ่มท่าใหม่ (ตัดสินนิ้วนั้นใหม่ได้ ; ใช้นิ้วเองเรียก forgetPointer)
   */
  onTouchJudge?: (j: TouchJudge) => void
}

export interface PanZoomBind {
  ref: (el: SVGSVGElement | null) => void
  onPointerDown: (e: ReactPointerEvent<SVGSVGElement>) => void
  onPointerMove: (e: ReactPointerEvent<SVGSVGElement>) => void
  onPointerUp: (e: ReactPointerEvent<SVGSVGElement>) => void
  onPointerCancel: (e: ReactPointerEvent<SVGSVGElement>) => void
  onLostPointerCapture: (e: ReactPointerEvent<SVGSVGElement>) => void
  onDoubleClick: (e: ReactMouseEvent<SVGSVGElement>) => void
  onClickCapture: (e: ReactMouseEvent<SVGSVGElement>) => void
  style: { touchAction: 'none' }
}

export interface PanZoom {
  viewBox: BBox
  /** ข้อความสำหรับ attribute viewBox */
  viewBoxAttr: string
  /** พิกเซลบนจอต่อ 1 เมตร ณ ตอนนี้ (ใช้วัดระยะบนจอ เช่น ระยะแตะพลาด / ขนาดที่จับ / ขนาดขั้นต่ำของเก้าอี้ที่เน้น) */
  pxPerM: number
  /**
   * ระดับรายละเอียดสำหรับวาด (ส่งให้ LayoutSvg.pxPerM) — pxPerM ปัดเป็นขั้น 1/4 อ็อกเทฟ และคงที่ตลอดที่นิ้ว/เมาส์ยังกดแผนที่อยู่
   * (ไม่ถอด/เพิ่มชิ้นใต้นิ้วระหว่างถ่าง ; ปล่อยแล้ว (หรือนิ่งครบ settleMs) ค่อยแสดงตัวอักษร/เก้าอี้ตามซูมใหม่)
   */
  detail: number
  /** ช่วงที่วาดชื่อ/เก้าอี้ (ส่งให้ LayoutSvg.cullBox — พิกัดมุมมอง) คงที่เหมือน detail ; ยังไม่รู้ขนาดจอ = null (วาดทุกชิ้น) */
  cullBox: BBox | null
  /**
   * กำลังถ่างนิ้วอยู่ (ซูมเปลี่ยนเกิน 1 ขั้นของ detail ระหว่างที่ detail ถูกคงไว้) — ส่งให้ LayoutSvg.zooming
   * หน้าแขกซ่อนป้ายชื่อ/รหัสบนชิประหว่างนั้น (ตัวอักษรที่ต้องจัดใหม่ทุกเฟรมคือต้นทุนหลักของการถ่างนิ้วบนมือถือรุ่นเก่า)
   */
  zooming: boolean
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
  /** รายชื่อนิ้วจริงบนจอจาก TouchEvent ล่าสุด (null = ยังไม่เคยได้รับ) — ตัวแก้ผังใช้ล้างนิ้วค้างในรายการของตัวเอง */
  touchSnapshot: () => TouchSnap | null
  /** เอานิ้วนี้ออกจากการเลื่อน/ถ่าง โดยไม่ปล่อยการจับ pointer (ผู้เรียกใช้นิ้วนี้เอง — ตัวแก้ผังตัดสินนิ้วใหม่เป็นลากของ) */
  forgetPointer: (id: number) => void
  /**
   * ทิ้งนิ้ว/เมาส์ที่กดแผนที่อยู่ทั้งหมด + ปล่อยการจับ (ไม่นับเป็นแตะ) — มีหน้าต่างเปิดทับแผนที่ (หน้าแขก: ผัง 3 มิติ)
   * นิ้วที่ยังแตะค้างบนแผนที่ตอนเปิดไม่เลื่อน/ซูมแผนที่ที่ถูกบังอยู่ต่อ
   */
  releaseAll: () => void
}

type Size = { w: number; h: number }
type EndInfo = { t: number; x: number; y: number; type: string; cancelled: boolean }
type Shown = { detail: number; cull: BBox | null }

const round3 = (n: number) => Math.round(n * 1000) / 1000
/** dblclick ที่ตามหลังการแตะสองครั้งด้วยนิ้ว (ซูมไปแล้ว) ภายในเวลานี้ = ไม่ซูมซ้ำ (เดิมซูม 2 รอบ = 4 เท่า) */
const DBLCLICK_AFTER_TAP_MS = 700
const NO_RECT: ScreenRect = { left: 0, top: 0, w: 0, h: 0 }

function attr(b: BBox): string {
  return `${round3(b.x)} ${round3(b.y)} ${round3(b.w)} ${round3(b.h)}`
}

function rectOf(el: Element | null): ScreenRect {
  if (!el) return NO_RECT
  const r = el.getBoundingClientRect()
  return { left: r.left, top: r.top, w: r.width, h: r.height }
}

export default function usePanZoom(opts: PanZoomOptions): PanZoom {
  const { content, pad = 1, initial = null, doubleTapZoom = true, wheel = 'ctrl', disabled = false } = opts
  const [el, setEl] = useState<SVGSVGElement | null>(null)
  const [size, setSize] = useState<Size>({ w: 0, h: 0 })
  const [vb, setVb] = useState<BBox>(() => initial ?? fitViewBox(content, 0, pad))
  // มีนิ้ว/เมาส์กดแผนที่อยู่ไหม (คงระดับรายละเอียดไว้ระหว่างนั้น) ; settled = นิ้วยังแตะแต่นิ่งครบ settleMs
  const [holding, setHolding] = useState(false)
  const [settled, setSettled] = useState(false)
  // รายการนิ้ว + ท่าปัจจุบัน (ฟังก์ชันล้วนใน lib/seatingPanZoomCore.ts แก้ค่าในก้อนนี้)
  const [core] = useState(createCore)

  const frame = useRef<number | null>(null)
  // มุมมองที่คำนวณแล้วแต่ยังไม่ได้ตั้ง (ตั้งตอนเฟรม) — vbRef = มุมมองล่าสุดที่รู้ (รวมที่รออยู่)
  const pending = useRef<BBox | null>(null)
  const vbRef = useRef(vb)
  vbRef.current = pending.current ?? vb
  const sizeRef = useRef(size)
  sizeRef.current = size
  const optsRef = useRef(opts)
  optsRef.current = opts
  const elRef = useRef(el)
  elRef.current = el
  const touched = useRef(initial !== null) // ผู้ใช้เลื่อน/ซูมเองแล้ว → ไม่ fit ใหม่เองตอนขนาดจอเปลี่ยน
  const suppressClick = useRef(false)
  const tapZoomAt = useRef(-Infinity)
  const holdRef = useRef(false)
  const settledRef = useRef(false)
  const settleTimer = useRef<number | null>(null)
  const settleFrom = useRef<BBox | null>(null)
  // นิ้วที่ลงตอนมีตัวอื่นกดอยู่ (ไม่ได้ผ่าน panFilter) — เผื่อตัวอื่นเป็นของค้าง: touchstart ทิ้งแล้วนิ้วนี้เริ่มท่าใหม่ = ตรวจ panFilter ตอนนั้น
  const unfiltered = useRef(new Map<number, { target: Element; e: ReactPointerEvent<SVGSVGElement> }>())
  // touchmove ที่รอตัดสินหลัง pointermove ของเฟรมเดียวกัน (เบราว์เซอร์ที่ส่ง TouchEvent ก่อน) — ตัดสินตอนเฟรมหรือหลังจบเหตุการณ์ แล้วแต่อันไหนก่อน
  const pendingJudge = useRef<(() => void) | null>(null)

  const limits = useCallback((): ViewLimits => {
    const o = optsRef.current
    const c = o.content
    return { content: c, minW: o.minWidth ?? 3, maxW: o.maxWidth ?? Math.max(c.w, c.h, 10) * 3 }
  }, [])

  const clampVb = useCallback((b: BBox): BBox => clampViewBox(b, limits()), [limits])

  const clearSettle = useCallback(() => {
    if (settleTimer.current !== null) window.clearTimeout(settleTimer.current)
    settleTimer.current = null
  }, [])

  /** เริ่มนับเวลานิ่งใหม่: ครบ ms แล้วนิ้วยังแตะ = settled (แสดงรายละเอียดตามซูมตอนนั้น) */
  const armSettle = useCallback((ms: number) => {
    clearSettle()
    settleTimer.current = window.setTimeout(() => {
      settleTimer.current = null
      if (!holdRef.current) return
      settledRef.current = true
      setSettled(true)
    }, ms)
  }, [clearSettle])

  /**
   * มุมมองเปลี่ยนเพราะนิ้วที่ยังแตะ → เริ่มนับเวลานิ่งใหม่ (นิ่งครบ settleMs = แสดงรายละเอียดตามซูมตอนนั้น) ; สั่นนิดเดียวไม่นับ
   * 07/12/2569 (ตรวจรอบรวม): สั่นนิดเดียวแต่ยังไม่เคยเริ่มนับในท่านี้ = เริ่มนับ — ถ่างไม่ถึง 1% ที่ข้ามขั้นรายละเอียดพอดี
   *   เดิมไม่มีตัวนับเลย → zooming ค้าง (ป้ายโซน/รหัสบนชิปหายจนยกนิ้ว ; เหตุการณ์ปล่อยหายหมด = ค้างจนแตะครั้งถัดไปยกนิ้ว)
   */
  const noteGestureView = useCallback((b: BBox) => {
    const ms = optsRef.current.settleMs
    if (!ms || !holdRef.current) return
    if (settleFrom.current && !settleMoved(settleFrom.current, b, sizeRef.current)) {
      if (settleTimer.current === null && !settledRef.current) armSettle(ms)
      return
    }
    settleFrom.current = b
    if (settledRef.current) {
      settledRef.current = false
      setSettled(false)
    }
    armSettle(ms)
  }, [armSettle])

  /** ท่าที่ขยับแล้วแต่ยังไม่ได้คำนวณ → มุมมองใหม่ (รอตั้งตอนเฟรม) ; เรียกตอนเฟรม และก่อนนิ้วลง/ปล่อย (ท่าเดิมได้ระยะครบ) */
  const stepNow = useCallback(() => {
    if (!core.dirty) return
    const node = elRef.current
    if (!node) {
      core.dirty = false
      return
    }
    const res = stepGesture(core, rectOf(node), limits())
    if (res.moved) suppressClick.current = true
    if (res.vb) {
      touched.current = true
      pending.current = res.vb
      vbRef.current = res.vb
      noteGestureView(res.vb)
    }
  }, [core, limits, noteGestureView])

  // อัปเดตมุมมองไม่เกิน 1 ครั้งต่อเฟรม (รายชื่อนิ้วที่รอตัดสิน — touchmove มาก่อน pointermove — ตัดสินก่อนคำนวณ: เฟรมไม่ถ่างคู่กับนิ้วค้าง)
  const requestFrame = useCallback(() => {
    if (frame.current !== null) return
    frame.current = window.requestAnimationFrame(() => {
      frame.current = null
      const judge = pendingJudge.current
      pendingJudge.current = null
      if (judge) judge()
      stepNow()
      const b = pending.current
      pending.current = null
      if (b) setVb(b)
    })
  }, [stepNow])

  const schedule = useCallback((b: BBox) => {
    pending.current = b
    vbRef.current = b
    requestFrame()
  }, [requestFrame])

  /**
   * ตั้งมุมมองทันที (ปุ่มซูม/แตะสองครั้ง/fit/focus) — ทิ้งเฟรมที่รออยู่ (เดิมเฟรมของการเลื่อนที่รออยู่เขียนทับผลซูม)
   * ยังมีนิ้วเลื่อน/ถ่างอยู่ = เริ่มท่าใหม่จากมุมมองนี้ (ขยับนิ้วต่อไม่ดึงกลับไปมุมมองเดิม)
   * settleMs (หน้าแขก) + นิ้วยังแตะ: มุมมองนี้ไม่ได้มาจากนิ้ว = นับว่านิ่งแล้ว แสดงรายละเอียดตามซูมใหม่ทันที
   *   (07/12/2569: วางนิ้วค้างบนแผนที่แล้วกดปุ่ม +/กลับไปที่โต๊ะ = เดิม zooming ค้าง ป้ายหายจนยกนิ้ว — ตัวนับนิ่งเริ่มจากนิ้วขยับเท่านั้น)
   *   นิ้วขยับต่อเกินเกณฑ์ (settleMoved จากมุมมองนี้) = กลับไปคงค่าระหว่างถ่างตามปกติ
   */
  const setNow = useCallback((next: BBox) => {
    if (frame.current !== null) window.cancelAnimationFrame(frame.current)
    frame.current = null
    pending.current = null
    vbRef.current = next
    if (isActive(core)) restart(core, next, rectOf(elRef.current))
    else core.dirty = false
    setVb(next)
    if (optsRef.current.settleMs && holdRef.current) {
      clearSettle()
      settleFrom.current = next
      if (!settledRef.current) {
        settledRef.current = true
        setSettled(true)
      }
    }
  }, [core, clearSettle])

  useEffect(() => () => {
    if (frame.current !== null) window.cancelAnimationFrame(frame.current)
    frame.current = null
    if (settleTimer.current !== null) window.clearTimeout(settleTimer.current)
    settleTimer.current = null
  }, [])

  /** มีนิ้วกดแผนที่อยู่ไหม → คงระดับรายละเอียดระหว่างนั้น (เริ่ม/จบ = เริ่มนับนิ่งใหม่) */
  const syncHold = useCallback(() => {
    const h = isHolding(core)
    if (h === holdRef.current) return
    holdRef.current = h
    setHolding(h)
    clearSettle()
    settleFrom.current = h ? vbRef.current : null
    if (settledRef.current) {
      settledRef.current = false
      setSettled(false)
    }
  }, [core, clearSettle])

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
    setNow(fitViewBox(optsRef.current.content, aspect, optsRef.current.pad ?? 1))
  }, [setNow])

  // ขนาดจอรู้ครั้งแรก/เปลี่ยน และผู้ใช้ยังไม่ได้เลื่อนเอง → fit ให้พอดีสัดส่วนจอ
  const contentKey = `${content.x}|${content.y}|${content.w}|${content.h}`
  useEffect(() => {
    if (!touched.current && size.w > 0 && size.h > 0) fit()
  }, [size.w, size.h, contentKey, fit])

  const focus = useCallback((b: BBox) => {
    touched.current = true
    setNow(clampVb(b))
  }, [clampVb, setNow])

  const clientToViewWith = useCallback((b: BBox, clientX: number, clientY: number): Pt | null => {
    if (!el) return null
    return viewPointAt(b, rectOf(el), clientX, clientY)
  }, [el])

  const clientToView = useCallback((clientX: number, clientY: number) => clientToViewWith(vbRef.current, clientX, clientY), [clientToViewWith])

  const zoomed = useCallback((factor: number, center?: Pt): BBox | null => {
    if (!(factor > 0)) return null
    const cur = vbRef.current
    const c = center ?? { x: cur.x + cur.w / 2, y: cur.y + cur.h / 2 }
    return clampVb({ x: c.x - (c.x - cur.x) * factor, y: c.y - (c.y - cur.y) * factor, w: cur.w * factor, h: cur.h * factor })
  }, [clampVb])

  const zoomBy = useCallback((factor: number, center?: Pt) => {
    const next = zoomed(factor, center)
    if (!next) return
    touched.current = true
    setNow(next)
  }, [zoomed, setNow])

  /** ซูมเข้า 2 เท่าที่จุดแตะสองครั้ง/ดับเบิลคลิก (+ adjustZoom ของผู้เรียก) */
  const tapZoom = (center: Pt | undefined) => {
    const next = zoomed(0.5, center)
    if (!next) return
    const adjust = optsRef.current.adjustZoom
    touched.current = true
    setNow(adjust ? clampVb(adjust(next, sizeRef.current)) : next)
  }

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

  const release = (ids: readonly number[]) => {
    const node = elRef.current
    for (const id of ids) {
      try { node?.releasePointerCapture(id) } catch { /* ปล่อยไปแล้ว / ไม่ได้จับ */ }
    }
  }

  /** นิ้ว (หรือเมาส์) ขยับ → จดตำแหน่ง ; นิ้วของท่าปัจจุบัน = คำนวณมุมมองตอนเฟรม */
  const applyMove = (id: number, x: number, y: number, t: number) => {
    if (notePointer(core, id, x, y, t)) requestFrame()
  }

  /** นิ้วปล่อย/ยกเลิก/หาย → ออกจากรายการ (ลบก่อนปล่อยการจับ — lostpointercapture ที่ตามมาจึงไม่ทำซ้ำ) ; แตะสองครั้ง = ซูมเข้า */
  const finish = (id: number, info: EndInfo) => {
    if (!core.pointers.has(id)) return
    stepNow()
    unfiltered.current.delete(id)
    const res = endPointer(core, id, { ...info, taps: doubleTapZoom && !optsRef.current.disabled }, vbRef.current, rectOf(elRef.current))
    release([id])
    if (res.doubleTap) {
      tapZoomAt.current = performance.now()
      const node = elRef.current
      tapZoom(node ? viewPointAt(vbRef.current, rectOf(node), res.doubleTap.x, res.doubleTap.y) : undefined)
    }
    syncHold()
  }

  /** นิ้วที่แกนทิ้งไปแล้ว (รู้ว่าไม่ได้กดอยู่ — ไม่นับเป็นแตะ): ปล่อยการจับ + อัปเดตสถานะกด */
  const dropped = (ids: readonly number[]) => {
    if (ids.length === 0) return
    for (const id of ids) unfiltered.current.delete(id)
    release(ids)
    syncHold()
  }
  const drop = (ids: readonly number[]) => dropped(dropPointers(core, ids, vbRef.current, rectOf(elRef.current)))

  /** เอานิ้วออกจากท่า โดยไม่ปล่อยการจับ (ผู้ใช้ hook ใช้นิ้วนี้เอง — เช่น ตัวแก้ผังลากของ) */
  const forget = (ids: readonly number[]) => {
    for (const id of ids) unfiltered.current.delete(id)
    if (dropPointers(core, ids, vbRef.current, rectOf(elRef.current)).length > 0) syncHold()
  }

  /**
   * touchstart ทิ้งนิ้วค้างแล้วเหลือแค่นิ้วที่เพิ่งวาง (restarted) = ท่าใหม่จริง: นิ้วเหล่านี้ไม่เคยผ่าน panFilter (ตอนลงนิ้วค้างยังอยู่)
   * → ตรวจตอนนี้ (ไม่ผ่าน = เอาออก ไม่ปล่อยการจับ — ผู้ใช้ hook จัดการนิ้วนั้นเอง) + เลิกกันคลิกที่ค้างจากท่าเก่า
   */
  const restarted = (ids: readonly number[]) => {
    if (ids.length === 0) return
    suppressClick.current = false
    const filter = optsRef.current.panFilter
    const reject: number[] = []
    for (const id of ids) {
      const d = unfiltered.current.get(id)
      unfiltered.current.delete(id)
      if (d && filter && core.pointers.has(id) && !filter(d.target, d.e)) reject.push(id)
    }
    forget(reject)
  }

  const onPointerDown = (e: ReactPointerEvent<SVGSVGElement>) => {
    if (disabled) return
    if (e.pointerType === 'mouse' && e.button !== 0) return
    const node = e.currentTarget
    const r = rectOf(node)
    const type = e.pointerType || 'mouse'
    // ล้างของค้างก่อน (touch: เทียบรายชื่อนิ้วจริงล่าสุด ; เมาส์/ปากกา: isPrimary ; ตัวต่างชนิดที่เงียบนาน) แล้วค่อยให้ท่าเดิมได้ระยะที่ค้างคำนวณ
    dropped(purgeOnDown(core, { primary: e.isPrimary, type }, vbRef.current, r))
    dropped(dropIdle(core, type, e.timeStamp, vbRef.current, r))
    stepNow()
    const filter = optsRef.current.panFilter
    // ตัวแรกของชนิดนี้ = เริ่มท่าใหม่ (ตัวต่างชนิดที่ยังค้างไม่ถ่างคู่ด้วยอยู่แล้ว — ไม่ให้มันทำให้ข้าม panFilter/การเลิกกันคลิก)
    let first = true
    core.pointers.forEach(p => { if (p.type === type) first = false })
    if (first) {
      if (filter && !filter(e.target as Element, e)) {
        syncHold()
        return
      }
      suppressClick.current = false
    } else if (filter) unfiltered.current.set(e.pointerId, { target: e.target as Element, e })
    addPointer(core, { id: e.pointerId, type, x: e.clientX, y: e.clientY, t: e.timeStamp }, vbRef.current, r)
    if (core.pointers.size === 1 && type === 'touch' && optsRef.current.outsideTouches) joinOutside(core, e.timeStamp, vbRef.current, r)
    try { node.setPointerCapture(e.pointerId) } catch { /* บางเบราว์เซอร์จับ pointer ไม่ได้ — ยังเลื่อนได้ */ }
    syncHold()
  }

  const onPointerMove = (e: ReactPointerEvent<SVGSVGElement>) => {
    if (!core.pointers.has(e.pointerId)) return
    // เมาส์/ปากกาขยับโดยไม่กดแล้ว (ปากกาลอยเหนือจอ) = ปล่อยไปแล้วแต่เหตุการณ์ปล่อยไม่มาถึง → จบ (ไม่ลากต่อเอง)
    if ((e.pointerType === 'mouse' || e.pointerType === 'pen') && e.buttons === 0) {
      drop([e.pointerId])
      return
    }
    applyMove(e.pointerId, e.clientX, e.clientY, e.timeStamp)
  }

  const onEnd = (e: ReactPointerEvent<SVGSVGElement>, cancelled: boolean) => {
    finish(e.pointerId, { t: e.timeStamp, x: e.clientX, y: e.clientY, type: e.pointerType || 'mouse', cancelled })
  }

  // <svg> เสียการจับ pointer ทั้งที่ยังไม่ได้รับ pointerup → จบนิ้วนั้น (ปกติเกิดหลัง pointerup ซึ่งลบออกไปแล้ว = ไม่ทำอะไร)
  // เฉพาะที่ <svg> เสียเอง — ชิ้นในผังที่เสียการจับ (เบราว์เซอร์ย้ายการจับมาที่ <svg>) ไม่นับ
  const onLostPointerCapture = (e: ReactPointerEvent<SVGSVGElement>) => {
    if (e.target !== e.currentTarget) return
    drop([e.pointerId])
  }

  // ตัวจัดการล่าสุด (ตัวฟังที่ window ด้านล่างผูกครั้งเดียวต่อ <svg>)
  const live = useRef({ finish, applyMove, dropped, stepNow, syncHold, restarted })
  live.current = { finish, applyMove, dropped, stepNow, syncHold, restarted }

  // ตัวฟังที่ window: เหตุการณ์ของนิ้วที่ไม่ได้มาถึง <svg> + รายชื่อนิ้วจริงบนจอ (ชั้นซ่อมตัวเองของรายการนิ้ว)
  useEffect(() => {
    if (!el) return
    const inside = (t: EventTarget | null) => t instanceof Node && el.contains(t)
    const timers = new Set<number>()
    const later = (fn: () => void) => {
      const id = window.setTimeout(() => {
        timers.delete(id)
        fn()
      }, 0)
      timers.add(id)
    }
    // touchstart: นิ้วที่เพิ่งวาง (changedTouches) ติดป้าย fresh — นิ้วค้างเก่าจับคู่กับนิ้วใหม่ที่วางใกล้ๆ ไม่ได้
    const touchList = (list: TouchList, fresh?: TouchList): TouchPt[] => {
      const ids = new Set(fresh ? Array.from(fresh, t => t.identifier) : [])
      return Array.from(list, t => (ids.has(t.identifier) ? { x: t.clientX, y: t.clientY, fresh: true } : { x: t.clientX, y: t.clientY }))
    }

    // เป้าอยู่ในหน้าต่างซ้อนแบบ modal ที่ไม่มีแผนที่นี้อยู่ข้างใน (เช่น ผัง 3 มิติเปิดทับ) = นิ้วของหน้าต่างนั้น ไม่ใช่ของแผนที่
    const inForeignModal = (t: EventTarget | null) => {
      const m = (t as Element | null)?.closest?.('[aria-modal="true"]')
      return !!m && !m.contains(el)
    }

    const onDownAny = (e: PointerEvent) => {
      if (inside(e.target)) return
      const r = rectOf(el)
      // ลงนอกแผนที่ (เช่น ปุ่มซูม): ทิ้งตัวต่างชนิดที่เงียบนาน (นิ้วค้างแล้วใช้แต่เมาส์/ทัชแพด ฯลฯ)
      live.current.dropped(dropIdle(core, e.pointerType || 'mouse', e.timeStamp, vbRef.current, r))
      if (e.pointerType !== 'touch') return
      // นิ้วลงนอกแผนที่: ล้างนิ้วค้างที่ไม่อยู่ในรายชื่อนิ้วจริงล่าสุด
      live.current.dropped(purgeOnDown(core, { primary: e.isPrimary, type: 'touch' }, vbRef.current, r))
      const o = optsRef.current
      if (!o.outsideTouches || o.disabled) return
      // นิ้วในหน้าต่างที่เปิดทับ (ผัง 3 มิติ) ไม่ร่วมถ่างแผนที่ที่ถูกบัง (เดิมลากในผัง 3 มิติ = เลื่อน/ซูมแผนที่ 2 มิติด้วย)
      if (inForeignModal(e.target)) return
      if (hasTouch(core) && isActive(core)) {
        // มีนิ้วบนแผนที่อยู่แล้ว → นิ้วนี้ร่วมถ่าง (ท่าเดิมได้ระยะที่ค้างก่อน) ; ติดป้าย outside — นิ้วบนแผนที่หายหมด (ค้าง) = นิ้วนี้ไม่เลื่อนแผนที่เอง
        live.current.stepNow()
        addPointer(core, { id: e.pointerId, type: 'touch', x: e.clientX, y: e.clientY, t: e.timeStamp, outside: true }, vbRef.current, r)
        live.current.syncHold()
      } else noteOutsideDown(core, e.pointerId, e.clientX, e.clientY, e.timeStamp)
    }
    const onMoveAny = (e: PointerEvent) => {
      if (inside(e.target)) return
      if (e.pointerType !== 'touch') {
        // เมาส์/ปากกาที่ค้าง (ปล่อยนอกแผนที่แต่เหตุการณ์ปล่อยไม่มาถึง) ขยับโดยไม่กดปุ่ม = จบ
        if (e.buttons === 0 && core.pointers.get(e.pointerId)?.type === (e.pointerType || 'mouse')) {
          live.current.dropped(dropPointers(core, [e.pointerId], vbRef.current, rectOf(el)))
        }
        return
      }
      if (core.pointers.has(e.pointerId)) live.current.applyMove(e.pointerId, e.clientX, e.clientY, e.timeStamp)
      else noteOutsideMove(core, e.pointerId, e.clientX, e.clientY)
    }
    const onUpAny = (e: PointerEvent) => {
      noteOutsideUp(core, e.pointerId)
      const p = core.pointers.get(e.pointerId)
      if (!p) return
      if (!inside(e.target)) {
        // นิ้วนอกแผนที่ที่ร่วมถ่าง / เป้าหลุดออกนอกแผนที่ → <svg> จะไม่ได้รับ จบตรงนี้
        live.current.finish(e.pointerId, { t: e.timeStamp, x: e.clientX, y: e.clientY, type: e.pointerType || 'mouse', cancelled: e.type === 'pointercancel' })
        return
      }
      // เป้าอยู่ในแผนที่: ตัวจัดการของ <svg> ควรได้รับระหว่างเหตุการณ์นี้ — จบเหตุการณ์แล้วยังค้าง (มีตัวอื่นหยุดเหตุการณ์ไว้) = ทิ้ง
      const id = e.pointerId
      const seq = p.seq
      later(() => live.current.dropped(afterPointerUp(core, id, seq, vbRef.current, rectOf(el))))
    }
    // ผู้ใช้ hook ที่มีรายการนิ้วของตัวเอง (ตัวแก้ผัง) ซ่อมรายการตามรายชื่อเดียวกัน
    const judged = (touches: readonly TouchPt[], version: number, restartedIds: readonly number[]) => {
      optsRef.current.onTouchJudge?.({ touches, version, restarted: restartedIds })
    }
    /** หลังเหตุการณ์ชุดนี้จบ (pointer event ของเฟรมนี้มาครบแล้ว): นิ้วที่ลงก่อนรายชื่อรุ่นนี้แต่ไม่อยู่ในรายชื่อ = นิ้วค้าง ทิ้ง */
    const judgeLater = (touches: readonly TouchPt[], version: number) => {
      if (!hasTouch(core) && !optsRef.current.onTouchJudge) return
      later(() => {
        live.current.dropped(afterTouchEnd(core, touches, version, vbRef.current, rectOf(el)))
        judged(touches, version, [])
      })
    }
    const onTouches = (e: TouchEvent) => {
      // จดรายชื่อนิ้วจริงทุกครั้ง (นิ้วลงครั้งถัดไปใช้ล้างของค้าง) ; มีนิ้วบนแผนที่ = ทิ้งตัวที่ไม่อยู่ในรายชื่อ
      const start = e.type === 'touchstart'
      const list = touchList(e.touches, start ? e.changedTouches : undefined)
      // touchmove มาก่อน pointermove ของเฟรมนี้ (ตำแหน่งที่เก็บยังเก่า — นิ้วที่ลากเร็วจะดูเหมือนนิ้วค้าง)
      // → ตัดสินเมื่อ pointermove ของเฟรมนี้มาครบ: ตอนเฟรม (ก่อนคำนวณมุมมอง) หรือหลังจบเหตุการณ์ แล้วแต่อันไหนก่อน
      if (!start && touchesAhead(core, e.timeStamp)) {
        const version = noteTouches(core, list, e.timeStamp)
        let done = false
        const run = () => {
          if (done) return
          done = true
          live.current.dropped(afterTouchEnd(core, list, version, vbRef.current, rectOf(el)))
          judged(list, version, [])
        }
        pendingJudge.current = run
        later(() => {
          if (pendingJudge.current === run) pendingJudge.current = null
          run()
        })
        return
      }
      const res = healTouches(core, list, vbRef.current, rectOf(el), e.timeStamp)
      live.current.dropped(res.dropped)
      const version = core.snap ? core.snap.version : 0
      if (start) {
        // ผู้ใช้ hook ตัดสินนิ้วที่เริ่มท่าใหม่ก่อน (ตัวแก้ผัง: ลากของ/เลื่อนผัง) แล้วจึงตรวจ panFilter + เลิกกันคลิก
        judged(list, version, res.restarted)
        live.current.restarted(res.restarted)
      } else if (optsRef.current.onTouchJudge) later(() => judged(list, version, []))
    }
    const onTouchEnd = (e: TouchEvent) => {
      const list = touchList(e.touches)
      // หลังเหตุการณ์ชุดนี้จบ (pointerup ของนิ้วที่ยกได้ถูกจัดการแล้ว): นิ้วที่ลงก่อนรายชื่อนี้แต่ไม่อยู่ในรายชื่อ = ไม่ได้รับ pointerup ทิ้ง
      judgeLater(list, noteTouches(core, list, e.timeStamp))
    }
    // หมุนล้อ/ถ่างทัชแพด = ใช้เมาส์อยู่: ทิ้งนิ้ว/ปากกาที่ค้างเงียบนาน (ไม่งั้นระดับรายละเอียดคงที่ตลอดที่ซูมด้วยทัชแพด)
    const onWheelAny = (e: WheelEvent) => {
      live.current.dropped(dropIdle(core, 'mouse', e.timeStamp, vbRef.current, rectOf(el)))
    }

    const cap = { capture: true }
    const pas = { capture: true, passive: true }
    window.addEventListener('pointerdown', onDownAny, cap)
    window.addEventListener('pointermove', onMoveAny, cap)
    window.addEventListener('pointerup', onUpAny, cap)
    window.addEventListener('pointercancel', onUpAny, cap)
    window.addEventListener('touchstart', onTouches, pas)
    window.addEventListener('touchmove', onTouches, pas)
    window.addEventListener('touchend', onTouchEnd, pas)
    window.addEventListener('touchcancel', onTouchEnd, pas)
    window.addEventListener('wheel', onWheelAny, pas)
    return () => {
      window.removeEventListener('pointerdown', onDownAny, cap)
      window.removeEventListener('pointermove', onMoveAny, cap)
      window.removeEventListener('pointerup', onUpAny, cap)
      window.removeEventListener('pointercancel', onUpAny, cap)
      window.removeEventListener('touchstart', onTouches, pas)
      window.removeEventListener('touchmove', onTouches, pas)
      window.removeEventListener('touchend', onTouchEnd, pas)
      window.removeEventListener('touchcancel', onTouchEnd, pas)
      window.removeEventListener('wheel', onWheelAny, pas)
      timers.forEach(id => window.clearTimeout(id))
      timers.clear()
      pendingJudge.current = null
    }
  }, [el, core])

  const onDoubleClick = (e: ReactMouseEvent<SVGSVGElement>) => {
    if (disabled || !doubleTapZoom) return
    // แตะสองครั้งด้วยนิ้วซูมไปแล้ว — เบราว์เซอร์ยังส่ง dblclick ตามมาอีก (เดิมซูม 2 รอบ = 4 เท่า)
    if (performance.now() - tapZoomAt.current < DBLCLICK_AFTER_TAP_MS) return
    const filter = optsRef.current.panFilter
    if (filter && !filter(e.target as Element, e as unknown as ReactPointerEvent<SVGSVGElement>)) return
    const p = clientToViewWith(vbRef.current, e.clientX, e.clientY)
    tapZoom(p ?? undefined)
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
  // ระดับรายละเอียด + ช่วงที่วาด คงที่ตลอดที่ยังกดแผนที่อยู่ (ค่าก่อนกด) — ปล่อยแล้ว/นิ่งครบ settleMs ค่อยใช้ค่าตามซูมใหม่
  const shown = useRef<Shown | null>(null)
  const liveShown: Shown = { detail: quantizeDetail(pxPerM), cull: cullBoxFor(vb, size) }
  const view = freezeView(shown.current ?? liveShown, liveShown, holding, settled)
  shown.current = view
  // กำลังถ่างนิ้ว: นิ้วยังแตะ (ยังไม่นิ่ง) และซูมห่างจากตอนเริ่มท่าจนระดับรายละเอียดที่ปัดแล้วไม่ตรงกับที่วาดอยู่ — ค้างไว้จนนิ่ง/ปล่อยนิ้ว
  //   (ลากนิ้วเดียวไม่นับ ; ถ่างกลับมาที่เดิมกลางท่าไม่สลับไปมา)
  const zoomLatch = useRef(false)
  if (!holding || settled) zoomLatch.current = false
  else if (liveShown.detail !== view.detail) zoomLatch.current = true

  const bind: PanZoomBind = {
    ref: refCb,
    onPointerDown,
    onPointerMove,
    onPointerUp: e => onEnd(e, false),
    onPointerCancel: e => onEnd(e, true),
    onLostPointerCapture,
    onDoubleClick,
    onClickCapture,
    style: { touchAction: 'none' },
  }

  const viewBoxAttr = useMemo(() => attr(vb), [vb])

  return {
    viewBox: vb,
    viewBoxAttr,
    pxPerM,
    detail: view.detail,
    cullBox: view.cull,
    zooming: zoomLatch.current,
    size,
    bind,
    fit: () => { touched.current = false; fit() },
    focus,
    zoomBy,
    clientToView,
    isGesturing: () => isActive(core),
    touchSnapshot: () => core.snap,
    forgetPointer: id => forget([id]),
    releaseAll: () => {
      core.outside.clear()
      // แตะก่อนเปิดหน้าต่าง + แตะหลังปิดภายใน 320ms ไม่นับเป็นแตะสองครั้ง ; ไม่กันคลิกแรกหลังปิด
      core.lastTap = null
      suppressClick.current = false
      drop(Array.from(core.pointers.keys()))
    },
  }
}
