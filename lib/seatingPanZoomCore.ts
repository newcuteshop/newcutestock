// ===== ร้านผังงานแต่ง: แกนของการเลื่อน/ถ่างซูมแผนที่ (ฟังก์ชันล้วน — usePanZoom เป็นแค่ตัวต่อกับเหตุการณ์ของเบราว์เซอร์) =====
// บอสแจ้ง 07/12/2569 (iPhone เปิดจาก QR): "ใช้ 2 นิ้วซูมเข้าออกแรกๆ ทำได้ แต่หลังๆ เริ่มค้าง"
// สาเหตุที่ตรวจพบ: ตัวเดิมเก็บนิ้วที่กดอยู่ในรายการ แล้วลบออกเฉพาะตอน pointerup/pointercancel มาถึง <svg> เท่านั้น
//   ถ้านิ้วไหนไม่ได้รับเหตุการณ์ปล่อย (iOS ส่งไปที่ชิ้นที่ถูกถอดออกจากหน้าแล้ว ฯลฯ) นิ้วนั้นค้างในรายการตลอดไป
//   ค้าง 1 นิ้ว = ลากนิ้วเดียวกลายเป็นซูมรอบจุดที่ไม่มีนิ้วอยู่ ; ค้าง 2 นิ้ว = ถ่างใช้สองนิ้วค้าง → แผนที่ไม่ขยับเลยจนโหลดหน้าใหม่
// หลักของไฟล์นี้: เหตุการณ์หายได้ แต่ต้องเสียหายไม่เกินท่าที่กำลังทำ — ท่าถัดไปต้องกลับมาปกติเอง
//   1) รายชื่อนิ้วจริงบนจอ (TouchEvent.touches — ทุก TouchEvent ในหน้า) = ตัวตัดสินว่านิ้ว (touch) ไหนยังอยู่:
//      จับคู่นิ้วที่เก็บกับนิ้วจริงที่ใกล้ที่สุดทีละคู่ ไม่มีคู่ / คู่ห่างเกิน TOUCH_MATCH_PX = นิ้วค้าง ทิ้ง (staleTouches)
//      นิ้วที่เพิ่งวาง (changedTouches ของ touchstart) จับคู่ได้เฉพาะนิ้วที่ยังรอ touchstart ของตัวเอง — นิ้วค้างไม่ "ยืม" นิ้วใหม่ที่วางใกล้ๆ
//      (Chrome/iOS Safari ส่ง pointer event ก่อน TouchEvent ; ถ้าเบราว์เซอร์ส่ง touchmove มาก่อน pointermove ของเฟรมเดียวกัน (touchesAhead)
//       ตำแหน่งที่เก็บยังเป็นของเฟรมก่อน → ตัดสิน touchmove นั้นหลังจบเหตุการณ์ (afterTouchEnd) แทน นิ้วที่ลากเร็วไม่ถูกทิ้ง)
//      ทิ้งนิ้วค้างแล้วเหลือแค่นิ้วที่เพิ่งวาง = เริ่มท่าใหม่จากนิ้วนั้น (healTouches.restarted — usePanZoom ตรวจ panFilter ใหม่ + เลิกกันคลิก)
//      ไม่ใช้แค่ "จำนวน" (นิ้ววางพักนอกแผนที่ 1 นิ้วเคยทำให้นิ้วค้างอยู่รอดตลอด) และไม่เชื่อ isPrimary ของ touch
//      (ถ้าเบราว์เซอร์ตั้ง isPrimary ผิดสเปกตอนยกนิ้วแล้ววางใหม่ ตัวเดิมลบนิ้วจริงที่ยังถ่างอยู่ทิ้ง → ถ่างไม่ได้จนยกทุกนิ้ว)
//      isPrimary ใช้กับเมาส์/ปากกา และกับ touch เฉพาะเบราว์เซอร์ที่ไม่เคยส่ง TouchEvent มาเลย
//      ชนิดอื่นลง (เมาส์/ปากกา ↔ นิ้ว) = ทิ้งตัวต่างชนิดที่เงียบนานเกิน IDLE_OTHER_MS (dropIdle — ของค้างที่ชนิดตัวเองไม่มาซ่อมให้)
//      รุ่นของรายชื่อนับต่อ "รายงานนิ้ว" ของเครื่อง ไม่ใช่ต่อ TouchEvent (noteTouches): เบราว์เซอร์ส่ง TouchEvent แยก 1 ตัวต่อชิ้นที่นิ้วแตะ
//      เวลาเดียวกัน (นิ้วบนแผนที่ + นิ้วนอกแผนที่ลงเฟรมเดียวกัน / สองนิ้วบนคนละชิ้นของตัวแก้ผัง / ยกนิ้วหนึ่ง+วางอีกนิ้วในเฟรมเดียว)
//      — 07/12/2569 เดิมนับทุกตัว: นิ้วที่เพิ่งวางกลายเป็น "นิ้วเก่า" ในตัวที่สอง จับคู่นิ้วที่เพิ่งวางไม่ได้ ถูกทิ้งทั้งที่ยังแตะ (ถ่างกลายเป็นเลื่อน/ไม่ขยับ)
//   2) ถ่างใช้ "สองนิ้วล่าสุด" ตามลำดับที่ลง ไม่ใช่สองตัวแรกในรายการ (นิ้วค้างเป็นของเก่าเสมอ)
//   3) นิ้วขยับ = จดตำแหน่งทันที (notePointer) แต่คำนวณมุมมองรวมทีเดียวตอนเฟรม (stepGesture) —
//      touchmove ที่ตามหลัง pointermove ได้ทิ้งนิ้วค้างก่อน → ไม่มีเฟรมที่ถ่างคู่กับนิ้วค้าง (เดิมซูมกระตุก ~4%)
//   4) แตะ (ซูมสองครั้ง) นับเฉพาะท่านิ้วเดียว — ถ่างสั้นๆ สองครั้งไม่กลายเป็นแตะสองครั้ง
//   5) ชนขอบซูม/ขอบเลื่อน → ตั้งจุดเริ่มท่าใหม่ ณ ตำแหน่งนั้น (ถ่างกลับ/ลากกลับขยับทันที ไม่มีช่วงนิ่งที่ดูเหมือนค้าง)
//   6) นิ้วที่วางนอกแผนที่ (แผนที่บนมือถือเล็ก — ถ่างออกนิ้วมักเลยขอบ) เข้าร่วมท่าถ่างได้ (outside*)
//   7) ช่วงที่วาดรายละเอียด (cullBoxFor) — ซูมใกล้แล้วไม่วาดชื่อ/เก้าอี้ของชิ้นที่อยู่ไกลนอกจอ (ผังเต็ม ~1,300 ชิ้นเหลือเฉพาะรอบจอ)
// ไฟล์นี้ไม่มี import ตอนรัน (ใช้แค่ import type) — Node โหลดตรงในชุดทดสอบได้ (tools/seat-tests/panzoom.test.mjs)
import type { BBox, Pt } from './seatingGeo'

/** กล่องของ <svg> บนจอ (getBoundingClientRect) */
export interface ScreenRect { left: number; top: number; w: number; h: number }
/** ขอบเขตมุมมอง: content = พื้นที่ของผัง ; minW/maxW = ความกว้างมุมมองเล็กสุด/ใหญ่สุด (เมตร) */
export interface ViewLimits { content: BBox; minW: number; maxW: number }
/**
 * นิ้ว/เมาส์ที่เก็บไว้: seq = ลำดับการลง (ใหม่ = มาก) ; ver = รุ่นของรายชื่อนิ้วจริงตอนลง (รายชื่อรุ่นหลังจากนี้ต้องมีนิ้วนี้)
 * seen = touchstart ของนิ้วนี้มาก่อน pointerdown แล้ว (นิ้วนี้จะไม่เป็น "นิ้วที่เพิ่งวาง" ในรายชื่อรุ่นหลัง) ; t0/x0/y0 = ตอนลง
 * tm = เวลาของ pointer event ล่าสุดของนิ้วนี้ (ลง/ขยับ ; ไม่รู้ = NaN)
 * out = นิ้วที่ลงนอกแผนที่แล้วเข้าร่วมท่า (outsideTouches) — เลื่อน/ถ่างแผนที่เองไม่ได้ถ้าไม่มีนิ้วที่ลงบนแผนที่เหลืออยู่ (dropPointers)
 */
export interface TrackedPointer { x: number; y: number; type: string; seq: number; ver: number; seen: boolean; t0: number; x0: number; y0: number; tm: number; out?: boolean }
/** นิ้วที่วางนอกแผนที่ (ยังไม่ได้เข้าร่วมท่า) */
export interface OutsideTouch { x: number; y: number; x0: number; y0: number; t: number }
/** นิ้วจริงบนจอ 1 นิ้ว (TouchEvent.touches) ; fresh = เพิ่งวางในเหตุการณ์นี้ (อยู่ใน changedTouches ของ touchstart) */
export type TouchPt = Pt & { fresh?: boolean }
/**
 * รายชื่อนิ้วจริงบนจอจาก TouchEvent ล่าสุด (touchstart/move/end/cancel ที่ใดก็ได้ในหน้า) — version เพิ่มทีละ 1 ต่อรายงานนิ้วของเครื่อง
 * (TouchEvent หลายตัวเวลาเดียวกัน = รายงานเดียวกัน รุ่นเดียวกัน ; fresh รวมทุกตัวของรายงาน) — ดู noteTouches
 * t = เวลาของเหตุการณ์ (event.timeStamp ; ไม่รู้ = NaN)
 */
export interface TouchSnap { touches: TouchPt[]; version: number; t: number }

export type CoreGesture =
  | { kind: 'pan'; id: number; startClient: Pt; startVb: BBox; moved: boolean }
  | { kind: 'pinch'; a: number; b: number; startDist: number; startVb: BBox; anchor: Pt }

export interface PanZoomCore {
  pointers: Map<number, TrackedPointer>
  gesture: CoreGesture | null
  /** ลำดับการกดลง (นิ้วใหม่ = เลขมาก) */
  seq: number
  /** ลำดับนิ้วชุดนี้เคยมี ≥ 2 นิ้วพร้อมกัน → ไม่ใช่การแตะ */
  multi: boolean
  downAt: { t: number; x: number; y: number } | null
  lastTap: { t: number; x: number; y: number } | null
  outside: Map<number, OutsideTouch>
  /** null = ยังไม่เคยได้รับ TouchEvent (เบราว์เซอร์ไม่มี touch events → ใช้ isPrimary แทน) */
  snap: TouchSnap | null
  /** นิ้วในท่าขยับแล้วแต่ยังไม่ได้คำนวณมุมมอง (stepGesture ตอนเฟรมถัดไป / ก่อนนิ้วลง-ปล่อย) */
  dirty: boolean
}

/** ลากเกินกี่พิกเซลจึงนับว่าเลื่อน (น้อยกว่านี้ = ยังเป็นแตะ) */
export const PAN_SLOP_PX = 4
const TAP_MS = 300
const TAP_SLOP_PX = 10
const DOUBLE_TAP_MS = 320
const DOUBLE_TAP_SLOP_PX = 30
/** นิ้วนอกแผนที่ที่วางก่อนนิ้วบนแผนที่ไม่เกินเท่านี้ (มิลลิวินาที) และยังไม่ขยับ = ตั้งใจถ่างพร้อมกัน */
export const OUTSIDE_JOIN_MS = 350
const OUTSIDE_JOIN_SLOP_PX = 12
/**
 * นิ้วที่เก็บกับนิ้วจริงห่างกันเกินนี้ (พิกเซล) = ไม่ใช่นิ้วเดียวกัน — ตำแหน่งที่เก็บมาจาก pointermove ของเฟรมเดียวกับ TouchEvent
 * (ต่างกันแค่ไม่กี่พิกเซล ; เผื่อนิ้วสะบัดเร็วมากที่เบราว์เซอร์ส่ง TouchEvent ก่อน pointermove) — นิ้วค้างคือจุดที่ยกนิ้วไปแล้ว มักห่างจากนิ้วจริงทุกนิ้ว
 */
export const TOUCH_MATCH_PX = 96
/** ช่วงที่วาดรายละเอียด = ส่วนที่เห็นบนจอ + ขยายออกด้านละเท่านี้ของขนาดจอ (ลากเลื่อนได้ราว 1 จอโดยชื่อ/เก้าอี้ไม่หายระหว่างนิ้วแตะ) */
export const CULL_MARGIN = 1
/** "นิ้วนิ่ง" (settle): มุมมองเปลี่ยนไม่เกินนี้ไม่นับว่าขยับ — นิ้ววางบนกระจกสั่นเล็กน้อยตลอด */
const SETTLE_SHIFT_PX = 2
const SETTLE_ZOOM = 0.01
/** นิ้วที่เพิ่งวางในรายชื่อห่างจาก pointerdown ไม่เกินนี้ (พิกเซล / มิลลิวินาที) = เหตุการณ์เดียวกัน (ต่างแค่การปัดเศษ) */
const SAME_EVENT_PX = 1
const SAME_EVENT_MS = 4
/** ถือว่าขนาด/ตำแหน่งถูกขอบบังคับเมื่อต่างจากที่ขอเกินเท่านี้ (เมตร — ค่าถูกปัด 3 ตำแหน่ง) */
const CLAMP_EPS = 0.002
/**
 * ตัวต่างชนิดที่เงียบ (ไม่มี pointer event ของตัวเอง และนิ้ว: ไม่มี TouchEvent) นานเท่านี้ (มิลลิวินาที) แล้วมีตัวอีกชนิดลง/หมุนล้อ = ของค้าง
 * (ปากกาค้างแล้วใช้นิ้ว / นิ้วค้างแล้วใช้เมาส์-ทัชแพด — ชนิดตัวเองไม่มาซ่อมให้ ; เดิมคงระดับรายละเอียดไว้ตลอด)
 */
export const IDLE_OTHER_MS = 2000

const round3 = (n: number) => Math.round(n * 1000) / 1000

export function createCore(): PanZoomCore {
  return { pointers: new Map(), gesture: null, seq: 0, multi: false, downAt: null, lastTap: null, outside: new Map(), snap: null, dirty: false }
}

/** มาตราส่วนจริงของ preserveAspectRatio meet: พิกเซลต่อเมตร + ระยะขอบที่เว้นไว้ */
export function meet(vb: Pick<BBox, 'w' | 'h'>, size: { w: number; h: number }): { s: number; ox: number; oy: number } {
  if (!(size.w > 0) || !(size.h > 0) || !(vb.w > 0) || !(vb.h > 0)) return { s: 1, ox: 0, oy: 0 }
  const s = Math.min(size.w / vb.w, size.h / vb.h)
  return { s, ox: (size.w - vb.w * s) / 2, oy: (size.h - vb.h * s) / 2 }
}

/** พิกัดจอ → พิกัดมุมมอง */
export function viewPointAt(vb: BBox, r: ScreenRect, clientX: number, clientY: number): Pt {
  const m = meet(vb, r)
  return { x: vb.x + (clientX - r.left - m.ox) / m.s, y: vb.y + (clientY - r.top - m.oy) / m.s }
}

function clampWidth(w: number, h: number, lim: ViewLimits): { w: number; h: number } {
  if (w < lim.minW) return { w: lim.minW, h: (h * lim.minW) / w }
  if (w > lim.maxW) return { w: lim.maxW, h: (h * lim.maxW) / w }
  return { w, h }
}

/** บังคับมุมมองให้อยู่ในขอบ: กว้าง minW..maxW และกึ่งกลางมุมมองอยู่ในกรอบ content (ขยายออกครึ่งมุมมอง) — แผนที่ไม่หลุดจอ */
export function clampViewBox(b: BBox, lim: ViewLimits): BBox {
  const c = lim.content
  const { w, h } = clampWidth(b.w, b.h, lim)
  let cx = b.x + b.w / 2
  let cy = b.y + b.h / 2
  cx = Math.min(Math.max(cx, c.x - w / 2 + 1), c.x + c.w + w / 2 - 1)
  cy = Math.min(Math.max(cy, c.y - h / 2 + 1), c.y + c.h + h / 2 - 1)
  return { x: round3(cx - w / 2), y: round3(cy - h / 2), w: round3(w), h: round3(h) }
}

/**
 * ระดับรายละเอียดที่ใช้วาด (พิกเซลต่อเมตร ปัดเป็นขั้น 1/4 อ็อกเทฟ) — ซูมนิดหน่อยไม่ทำให้ทุกชิ้นวาดใหม่
 * (ItemShape ซ่อน/แสดงตัวอักษรและเก้าอี้ตามค่านี้)
 */
export function quantizeDetail(px: number): number {
  if (!(px > 0)) return 12
  return Math.round(Math.pow(2, Math.round(Math.log2(px) * 4) / 4) * 100) / 100
}

/** ส่วนของผังที่เห็นบนจอจริง (preserveAspectRatio meet — กว้าง/สูงกว่า viewBox ด้านใดด้านหนึ่ง) */
export function visibleViewBox(vb: BBox, size: { w: number; h: number }): BBox {
  const m = meet(vb, size)
  return { x: vb.x - m.ox / m.s, y: vb.y - m.oy / m.s, w: size.w / m.s, h: size.h / m.s }
}

/**
 * ช่วงที่วาดรายละเอียด (พิกัดมุมมอง): ส่วนที่เห็นบนจอ + ขยายด้านละ margin เท่าของขนาดจอ ; ยังไม่รู้ขนาดจอ = null (วาดทุกชิ้น)
 * usePanZoom คงค่านี้ไว้ระหว่างนิ้วแตะเหมือน detail → ไม่มีชิ้นถูกถอด/เพิ่มใต้นิ้วระหว่างท่า
 */
export function cullBoxFor(vb: BBox, size: { w: number; h: number }, margin = CULL_MARGIN): BBox | null {
  if (!(size.w > 0) || !(size.h > 0) || !(vb.w > 0) || !(vb.h > 0)) return null
  const v = visibleViewBox(vb, size)
  return { x: round3(v.x - v.w * margin), y: round3(v.y - v.h * margin), w: round3(v.w * (1 + 2 * margin)), h: round3(v.h * (1 + 2 * margin)) }
}

/** กล่องสองกล่องทับกันไหม (ชิดขอบพอดีนับว่าทับ) */
export function boxesOverlap(a: BBox, b: BBox): boolean {
  return a.x <= b.x + b.w && b.x <= a.x + a.w && a.y <= b.y + b.h && b.y <= a.y + a.h
}

/**
 * ค่าที่แสดง (ระดับรายละเอียด/ช่วงที่วาด) — ปล่อยนิ้วแล้ว หรือนิ้วนิ่งครบเวลา (settled) = ค่าตามซูมตอนนี้ ;
 * นิ้วยังแตะและกำลังขยับ = ค่าเดิมก่อนแตะ (ไม่ถอด/เพิ่มชิ้นใต้นิ้ว + ไม่วาดทุกชิ้นใหม่ทุกเฟรม)
 */
export function freezeView<T>(shown: T, live: T, holding: boolean, settled: boolean): T {
  return !holding || settled ? live : shown
}

/** มุมมองเปลี่ยนจาก a เป็น b มากพอจะนับว่า "นิ้วยังขยับ" ไหม (เลื่อน > 2px บนจอ หรือซูม > 1%) */
export function settleMoved(a: BBox, b: BBox, size: { w: number; h: number }): boolean {
  if (!(a.w > 0) || !(b.w > 0)) return true
  if (Math.abs(b.w / a.w - 1) > SETTLE_ZOOM) return true
  const s = meet(a, size).s
  return Math.hypot((b.x - a.x) * s, (b.y - a.y) * s) > SETTLE_SHIFT_PX
}

function differs(a: BBox, b: BBox): boolean {
  return Math.abs(a.x - b.x) > CLAMP_EPS || Math.abs(a.y - b.y) > CLAMP_EPS || Math.abs(a.w - b.w) > CLAMP_EPS || Math.abs(a.h - b.h) > CLAMP_EPS
}

/**
 * เริ่มท่าใหม่จากนิ้วที่กดอยู่ตอนนี้: นิ้วที่ลงล่าสุด + นิ้วชนิดเดียวกันที่ลงล่าสุดรองลงมา = ถ่าง ; ไม่มีคู่ = เลื่อนด้วยนิ้วล่าสุด
 * (นิ้วค้างเป็นของเก่าเสมอ → ไม่ถูกเลือกเมื่อมีนิ้วจริงพอ ; เมาส์ไม่ถ่างคู่กับนิ้ว) — ระยะที่ขยับแต่ยังไม่ได้คำนวณของท่าเดิมทิ้งไป
 */
export function restart(s: PanZoomCore, vb: BBox, r: ScreenRect): void {
  s.dirty = false
  const list = Array.from(s.pointers.entries()).sort((p, q) => q[1].seq - p[1].seq)
  if (list.length === 0) {
    s.gesture = null
    return
  }
  const [a, pa] = list[0]
  const partner = list.slice(1).find(([, p]) => p.type === pa.type)
  if (!partner || pa.type === 'mouse') {
    s.gesture = { kind: 'pan', id: a, startClient: { x: pa.x, y: pa.y }, startVb: vb, moved: false }
    return
  }
  const [b, pb] = partner
  const mid = { x: (pa.x + pb.x) / 2, y: (pa.y + pb.y) / 2 }
  s.gesture = {
    kind: 'pinch', a, b, startDist: Math.max(1, Math.hypot(pa.x - pb.x, pa.y - pb.y)), startVb: vb, anchor: viewPointAt(vb, r, mid.x, mid.y),
  }
}

/**
 * นิ้ว/เมาส์ isPrimary ลง = ไม่มีตัวชนิดเดียวกันกดอยู่จริง (ตามที่เบราว์เซอร์รู้ — isPrimary นับแยกตามชนิด touch/pen/mouse)
 * → ตัวชนิดเดียวกันที่ยังค้างในรายการคือตัวที่ไม่ได้รับเหตุการณ์ปล่อย ล้างทิ้ง แล้วเริ่มท่าใหม่จากที่เหลือ
 * คืนรหัสที่ล้าง (ว่าง = ไม่มีอะไรค้าง) ; primary ไม่ได้ส่งมา (เหตุการณ์ปลอมของตัวแก้ผัง) = ไม่ล้าง
 * touch ใช้ผ่าน purgeOnDown เท่านั้น (เฉพาะเบราว์เซอร์ที่ไม่เคยส่ง TouchEvent)
 */
export function purgeOnPrimary(s: PanZoomCore, primary: boolean | undefined, type: string, vb: BBox, r: ScreenRect): number[] {
  if (primary !== true || s.pointers.size === 0) return []
  const ids = Array.from(s.pointers.entries()).filter(([, p]) => p.type === type).map(([id]) => id)
  if (ids.length === 0) return []
  return dropPointers(s, ids, vb, r)
}

/**
 * นิ้ว/เมาส์ใหม่ลง (บนแผนที่หรือนอกแผนที่) — ล้างของค้างก่อนเพิ่มตัวใหม่:
 * touch + เคยได้รับ TouchEvent = เทียบกับรายชื่อนิ้วจริงล่าสุด (เฉพาะนิ้วที่ลงก่อนรายชื่อนั้น) ; อื่นๆ = isPrimary
 * (ข้อจำกัด: ถ้า TouchEvent หยุดมาทั้งที่เคยได้รับ นิ้วค้างอยู่จนมี TouchEvent ถัดไป — ไม่พบในเบราว์เซอร์จริง: usePanZoom ฟังที่ window
 *  ขาจับ เห็นทุก TouchEvent ในหน้า ; ไม่ถอยไปใช้ isPrimary ของ touch เพราะบางเบราว์เซอร์ตั้งผิดตอนวางนิ้วใหม่ระหว่างถ่าง)
 */
export function purgeOnDown(s: PanZoomCore, d: { primary: boolean | undefined; type: string }, vb: BBox, r: ScreenRect): number[] {
  if (d.type === 'touch' && s.snap) return dropPointers(s, staleTouches(s, s.snap.touches, s.snap.version), vb, r)
  return purgeOnPrimary(s, d.primary, d.type, vb, r)
}

/**
 * เก็บนิ้วใหม่ (ไม่เริ่มท่า) — seen: รายชื่อล่าสุดมาจากเหตุการณ์เดียวกัน (เวลาเท่ากัน) และมี "นิ้วที่เพิ่งวาง" ตรงจุดนี้พอดี
 * ซึ่งยังไม่มีนิ้วที่เก็บไว้ตรงนั้น = เบราว์เซอร์ส่ง touchstart ของนิ้วนี้มาก่อน pointerdown แล้ว
 * (ไม่แน่ใจ = ไม่ seen : แย่สุดนิ้วค้างจับคู่นิ้วนี้ได้จนถึง TouchEvent ถัดไป — ไม่ทิ้งนิ้วจริง)
 */
function track(s: PanZoomCore, id: number, p: { type: string; x: number; y: number; t: number; outside?: boolean }, seq: number): void {
  let seen = false
  if (p.type === 'touch' && s.snap && Math.abs(s.snap.t - p.t) <= SAME_EVENT_MS) {
    for (const t of s.snap.touches) {
      if (!t.fresh || Math.hypot(t.x - p.x, t.y - p.y) > SAME_EVENT_PX) continue
      let claimed = false
      s.pointers.forEach(q => { if (q.type === 'touch' && Math.hypot(q.x - t.x, q.y - t.y) <= SAME_EVENT_PX) claimed = true })
      if (!claimed) seen = true
    }
  }
  const tp: TrackedPointer = { x: p.x, y: p.y, type: p.type, seq, ver: s.snap ? s.snap.version : 0, seen, t0: p.t, x0: p.x, y0: p.y, tm: p.t }
  if (p.outside) tp.out = true
  s.pointers.set(id, tp)
}

/** นิ้วลงบนแผนที่ (ผ่าน panFilter แล้ว) ; outside = นิ้วนอกแผนที่ที่เข้าร่วมท่า (outsideTouches — ดู TrackedPointer.out) */
export function addPointer(s: PanZoomCore, p: { id: number; type: string; x: number; y: number; t: number; outside?: boolean }, vb: BBox, r: ScreenRect): void {
  if (s.pointers.size === 0) {
    s.downAt = { t: p.t, x: p.x, y: p.y }
    s.multi = false
  }
  s.seq += 1
  track(s, p.id, p, s.seq)
  s.outside.delete(p.id)
  if (s.pointers.size >= 2) s.multi = true
  restart(s, vb, r)
}

/** นิ้วขยับ: จดตำแหน่ง (+ เวลา t) — คืน true ถ้าเป็นนิ้วของท่าปัจจุบัน (ต้องคำนวณมุมมองใหม่ด้วย stepGesture ; ตั้ง dirty) */
export function notePointer(s: PanZoomCore, id: number, x: number, y: number, t = NaN): boolean {
  const cur = s.pointers.get(id)
  if (!cur) return false
  cur.x = x
  cur.y = y
  if (Number.isFinite(t)) cur.tm = t
  const g = s.gesture
  const part = !!g && (g.kind === 'pan' ? g.id === id : id === g.a || id === g.b)
  if (part) s.dirty = true
  return part
}

/**
 * คำนวณมุมมองจากตำแหน่งนิ้วล่าสุดของท่าปัจจุบัน (null = ไม่ต้องเปลี่ยน) ; moved = ผู้ใช้เลื่อน/ถ่างจริง (กันคลิกตอนปล่อย)
 * ชนขอบ (ซูมสุด/เลื่อนสุด) → ตั้งจุดเริ่มของท่าใหม่ ณ ตำแหน่งนั้น ถ่างกลับ/ลากกลับจึงขยับทันที
 */
export function stepGesture(s: PanZoomCore, r: ScreenRect, lim: ViewLimits): { vb: BBox | null; moved: boolean } {
  s.dirty = false
  const g = s.gesture
  if (!g) return { vb: null, moved: false }
  if (g.kind === 'pan') {
    const p = s.pointers.get(g.id)
    if (!p) return { vb: null, moved: false }
    const dx = p.x - g.startClient.x
    const dy = p.y - g.startClient.y
    if (!g.moved && Math.hypot(dx, dy) < PAN_SLOP_PX) return { vb: null, moved: false }
    g.moved = true
    const m = meet(g.startVb, r)
    const raw = { ...g.startVb, x: g.startVb.x - dx / m.s, y: g.startVb.y - dy / m.s }
    const out = clampViewBox(raw, lim)
    if (differs(out, raw)) {
      g.startClient = { x: p.x, y: p.y }
      g.startVb = out
    }
    return { vb: out, moved: true }
  }
  const pa = s.pointers.get(g.a)
  const pb = s.pointers.get(g.b)
  if (!pa || !pb) return { vb: null, moved: false }
  const dist = Math.max(1, Math.hypot(pa.x - pb.x, pa.y - pb.y))
  const mid = { x: (pa.x + pb.x) / 2, y: (pa.y + pb.y) / 2 }
  const ratio = g.startDist / dist
  const want = { w: g.startVb.w * ratio, h: g.startVb.h * ratio }
  // บังคับความกว้างก่อน แล้วค่อยวางให้จุดใต้นิ้วอยู่ใต้นิ้ว (ตัวเดิมวางจากขนาดก่อนบังคับ → มุมมองไหลไปเองตอนถ่างเลยขีดจำกัด)
  const { w, h } = clampWidth(want.w, want.h, lim)
  const m = meet({ w, h }, r)
  const placed = { x: g.anchor.x - (mid.x - r.left - m.ox) / m.s, y: g.anchor.y - (mid.y - r.top - m.oy) / m.s, w, h }
  const out = clampViewBox(placed, lim)
  if (Math.abs(w - want.w) > CLAMP_EPS || differs(out, placed)) {
    g.startDist = dist
    g.startVb = out
    g.anchor = viewPointAt(out, r, mid.x, mid.y)
  }
  return { vb: out, moved: true }
}

/** notePointer + stepGesture ทันที (นิ้วที่ไม่อยู่ในท่า = ไม่เปลี่ยน) */
export function movePointer(s: PanZoomCore, id: number, x: number, y: number, r: ScreenRect, lim: ViewLimits): { vb: BBox | null; moved: boolean } {
  if (!notePointer(s, id, x, y)) return { vb: null, moved: false }
  return stepGesture(s, r, lim)
}

/**
 * นิ้วปล่อย/ยกเลิก — known = เป็นนิ้วที่เก็บไว้ ; doubleTap = จุดบนจอที่แตะสองครั้ง (ให้ซูมเข้า)
 * แตะนับเฉพาะ: ไม่ใช่เมาส์ ไม่ถูกยกเลิก เป็นท่านิ้วเดียวตลอด (ไม่เคยถ่าง) สั้นกว่า 300ms และขยับไม่เกิน 10px
 * (ผู้เรียกต้อง stepGesture ระยะที่ค้างคำนวณก่อน — ท่าเดิมได้ระยะครบก่อนเริ่มท่าใหม่)
 */
export function endPointer(
  s: PanZoomCore,
  id: number,
  e: { t: number; x: number; y: number; type: string; cancelled: boolean; taps: boolean },
  vb: BBox,
  r: ScreenRect,
): { known: boolean; doubleTap: Pt | null } {
  if (!s.pointers.has(id)) return { known: false, doubleTap: null }
  s.pointers.delete(id)
  let doubleTap: Pt | null = null
  if (!e.cancelled && e.taps && e.type !== 'mouse' && s.pointers.size === 0 && s.downAt && !s.multi) {
    const d = s.downAt
    const tap = e.t - d.t < TAP_MS && Math.hypot(e.x - d.x, e.y - d.y) < TAP_SLOP_PX
    if (tap) {
      const last = s.lastTap
      if (last && e.t - last.t < DOUBLE_TAP_MS && Math.hypot(e.x - last.x, e.y - last.y) < DOUBLE_TAP_SLOP_PX) {
        s.lastTap = null
        doubleTap = { x: e.x, y: e.y }
      } else s.lastTap = { t: e.t, x: e.x, y: e.y }
    } else s.lastTap = null
  }
  if (s.pointers.size === 0) {
    s.gesture = null
    s.downAt = null
    s.dirty = false
  } else restart(s, vb, r)
  return { known: true, doubleTap }
}

/**
 * ทิ้งนิ้วที่รู้ว่าไม่ได้กดอยู่แล้ว (ไม่นับเป็นแตะ) แล้วเริ่มท่าใหม่จากนิ้วที่เหลือ
 * เหลือแต่นิ้วนอกแผนที่ที่เข้าร่วมท่า (out) = ทิ้งด้วย (คืนรหัสรวมกัน) — นิ้วพวกนี้เข้าร่วมเพราะ "มีนิ้วบนแผนที่อยู่" ซึ่งอาจเป็นนิ้วค้าง
 *   (07/12/2569: นิ้วค้างบนแผนที่ แล้วปัดข้อความใต้แผนที่ / แตะปุ่ม "ดู 3 มิติ" / ลากในผัง 3 มิติ = นิ้วนั้นเลื่อนแผนที่ 2 มิติแทน)
 *   ปล่อยนิ้วบนแผนที่ตามปกติ (endPointer) ไม่ผ่านทางนี้ — นิ้วนอกแผนที่ที่ถ่างอยู่ยังเลื่อนต่อได้เหมือนเดิม
 */
export function dropPointers(s: PanZoomCore, ids: readonly number[], vb: BBox, r: ScreenRect): number[] {
  const out: number[] = []
  for (const id of ids) if (s.pointers.delete(id)) out.push(id)
  if (out.length === 0) return out
  let orphans = s.pointers.size > 0
  s.pointers.forEach(p => { if (!p.out) orphans = false })
  if (orphans) {
    s.pointers.forEach((_, id) => out.push(id))
    s.pointers.clear()
  }
  if (s.pointers.size === 0) {
    s.gesture = null
    s.downAt = null
    s.dirty = false
  } else restart(s, vb, r)
  return out
}

/**
 * จับคู่นิ้วที่เก็บไว้กับนิ้วจริงบนจอทีละคู่ที่ใกล้ที่สุด (ระยะเท่ากัน = นิ้วที่ลงล่าสุดก่อน) — คืนรหัสที่ไม่มีคู่ภายใน far พิกเซล (= นิ้วค้าง)
 * old = นิ้วนี้กดอยู่ตั้งแต่ก่อนรายชื่อครั้งก่อน → จับคู่กับนิ้วที่เพิ่งวาง (fresh) ไม่ได้
 * ใช้ทั้งในแกนนี้และตัวแก้ผัง (รายการนิ้วของตัวเอง)
 */
export function unmatchedTouches(
  tracked: readonly { id: number; x: number; y: number; seq?: number; old?: boolean }[],
  touches: readonly TouchPt[],
  far = TOUCH_MATCH_PX,
): number[] {
  return judgeTouchList(tracked, touches, far).stale
}

/**
 * ตัดสินรายการนิ้วที่เก็บไว้เทียบรายชื่อนิ้วจริง (แบบ unmatchedTouches): stale = ไม่มีคู่ (นิ้วค้าง) ;
 * landed = คู่เป็นนิ้วที่เพิ่งวางในรายชื่อนี้ (fresh — นิ้วนี้เพิ่งลงในท่านี้) — ตัวแก้ผังใช้กับรายการนิ้วของตัวเอง
 */
export function judgeTouchList(
  tracked: readonly { id: number; x: number; y: number; seq?: number; old?: boolean }[],
  touches: readonly TouchPt[],
  far = TOUCH_MATCH_PX,
): { stale: number[]; landed: Set<number> } {
  const hit = matchTouches(tracked, touches, far)
  const landed = new Set<number>()
  hit.forEach((ti, id) => { if (touches[ti].fresh) landed.add(id) })
  return { stale: tracked.map(p => p.id).filter(id => !hit.has(id)), landed }
}

/** จับคู่ (รหัส → ลำดับนิ้วจริง) ดู unmatchedTouches */
function matchTouches(
  tracked: readonly { id: number; x: number; y: number; seq?: number; old?: boolean }[],
  touches: readonly TouchPt[],
  far: number,
): Map<number, number> {
  const pairs: { id: number; ti: number; d: number; seq: number }[] = []
  for (const p of tracked) {
    touches.forEach((t, ti) => {
      if (p.old && t.fresh) return
      const d = Math.hypot(p.x - t.x, p.y - t.y)
      if (d <= far) pairs.push({ id: p.id, ti, d, seq: p.seq ?? 0 })
    })
  }
  pairs.sort((p, q) => p.d - q.d || q.seq - p.seq)
  const hit = new Map<number, number>()
  const usedTouch = new Set<number>()
  for (const p of pairs) {
    if (hit.has(p.id) || usedTouch.has(p.ti)) continue
    hit.set(p.id, p.ti)
    usedTouch.add(p.ti)
  }
  return hit
}

/**
 * ตัดสินนิ้ว (touch) ที่เก็บไว้ซึ่งลงก่อนรายชื่อรุ่น version: stale = ไม่อยู่ในรายชื่อ (นิ้วค้าง) ; landed = ตรงกับนิ้วที่เพิ่งวางในรายชื่อนี้
 * นิ้วที่จะเป็น "นิ้วที่เพิ่งวาง" ได้ = ลงหลังรายชื่อก่อนหน้า (ver = version − 1) และ touchstart ของมันยังไม่มา (ไม่ seen)
 */
function judgeTouches(s: PanZoomCore, touches: readonly TouchPt[], version: number): { stale: number[]; landed: Set<number> } {
  const tracked: { id: number; x: number; y: number; seq: number; old: boolean }[] = []
  s.pointers.forEach((p, id) => {
    if (p.type === 'touch' && p.ver < version) tracked.push({ id, x: p.x, y: p.y, seq: p.seq, old: p.seen || p.ver < version - 1 })
  })
  if (tracked.length === 0) return { stale: [], landed: new Set() }
  return judgeTouchList(tracked, touches, TOUCH_MATCH_PX)
}

/** นิ้ว (touch) ที่เก็บไว้ซึ่งลงก่อนรายชื่อรุ่น version แต่ไม่อยู่ในรายชื่อนั้น = นิ้วค้าง (ยังไม่ทิ้ง — แค่บอกรหัส) */
export function staleTouches(s: PanZoomCore, touches: readonly TouchPt[], version: number): number[] {
  return judgeTouches(s, touches, version).stale
}

/**
 * จดรายชื่อนิ้วจริงจาก TouchEvent (ทุก touchstart/move/end/cancel ในหน้า ; t = event.timeStamp) — คืนเลขรุ่นของรายชื่อนี้
 * รุ่นนับต่อ "รายงานนิ้ว" ของเครื่อง: Safari/Chrome ส่ง pointer event ของรายงานก่อน แล้วส่ง TouchEvent แยก 1 ตัวต่อชิ้นที่นิ้วแตะ ทุกตัวเวลาเดียวกัน
 * → เวลาเท่ากับรายชื่อล่าสุด = รายงานเดียวกัน: รุ่นเดิม และนิ้วที่เพิ่งวาง (fresh) ของตัวก่อนๆ รวมไว้ด้วย
 *   (รายชื่อของรายงานเดียวกันเหมือนกันทุกตัว เรียงเหมือนกัน → รวมตามลำดับ เฉพาะเมื่อจำนวน/ตำแหน่งตรงกันทุกนิ้ว ; ไม่ตรง = ไม่รวม)
 * (นับต่อตัวแบบเดิม = นิ้วที่เพิ่งลงในรายงานนี้กลายเป็น "นิ้วเก่า" ในตัวที่สอง จับคู่นิ้วที่เพิ่งวางไม่ได้ ถูกทิ้งทั้งที่ยังแตะ)
 * ไม่รู้เวลา (NaN) = นับทุกตัวแบบเดิม
 */
export function noteTouches(s: PanZoomCore, touches: readonly TouchPt[], t = NaN): number {
  const prev = s.snap
  const list: TouchPt[] = touches.map(p => (p.fresh ? { x: p.x, y: p.y, fresh: true } : { x: p.x, y: p.y }))
  // รายงานเดียวกัน = เวลาเท่ากัน "และ" รายชื่อนิ้วเหมือนกันทุกนิ้ว (เวลาอย่างเดียวไม่พอ: เบราว์เซอร์ที่เวลาค้าง/ปัดหยาบ เช่น Firefox
  //   resistFingerprinting รุ่นจะไม่ขึ้นเลย → ไม่ตัดสินนิ้วที่ลงทีหลัง = นิ้วค้างไม่ถูกล้าง)
  const same = !!prev && Number.isFinite(t) && prev.t === t && prev.touches.length === list.length &&
    list.every((p, i) => Math.hypot(p.x - prev.touches[i].x, p.y - prev.touches[i].y) <= SAME_EVENT_PX)
  const version = prev ? (same ? prev.version : prev.version + 1) : 1
  if (same && prev) list.forEach((p, i) => { if (prev.touches[i].fresh) p.fresh = true })
  s.snap = { touches: list, version, t }
  return version
}

/**
 * touchstart/touchmove: จดรายชื่อนิ้วจริงแล้วทิ้งนิ้วที่เก็บไว้ซึ่งไม่อยู่ในรายชื่อ (ไม่สนจำนวน — นิ้ววางพักนอกแผนที่ไม่บังนิ้วค้าง)
 * ตอน touchend อย่าใช้ (ลำดับ pointerup/touchend ต่างกันได้ — อย่าตัดนิ้วที่กำลังปล่อย) → noteTouches + afterTouchEnd หลังจบเหตุการณ์
 */
export function reconcileTouches(s: PanZoomCore, touches: readonly TouchPt[], vb: BBox, r: ScreenRect, t = NaN): number[] {
  return healTouches(s, touches, vb, r, t).dropped
}

/**
 * reconcileTouches + บอกว่าเริ่มท่าใหม่ไหม: restarted = นิ้วที่เหลือ เมื่อทิ้งนิ้วค้างแล้วเหลือแค่นิ้วที่เพิ่งวางในรายชื่อนี้
 * (Chrome/iOS ส่ง pointerdown ก่อน touchstart — ตอน pointerdown รายชื่อล่าสุดยังมีนิ้วค้าง นิ้วใหม่จึงถูกนับเป็น "นิ้วที่สอง"
 *  ข้าม panFilter/การเลิกกันคลิกของนิ้วแรก ; usePanZoom ทำสองอย่างนั้นใหม่ให้นิ้วใน restarted) — นับแตะใหม่จากนิ้วเหล่านี้ด้วย
 */
export function healTouches(s: PanZoomCore, touches: readonly TouchPt[], vb: BBox, r: ScreenRect, t = NaN): { dropped: number[]; restarted: number[] } {
  const v = noteTouches(s, touches, t)
  // ตัดสินกับรายชื่อของทั้งรายงาน (TouchEvent ตัวก่อนๆ ที่เวลาเดียวกันรวม "นิ้วที่เพิ่งวาง" ไว้แล้ว) — รายงานเดียว = ตัวเดียว ผลเหมือนเดิม
  const snap = s.snap
  const { stale, landed } = judgeTouches(s, snap ? snap.touches : touches, v)
  const dropped = dropPointers(s, stale, vb, r)
  const rest = Array.from(s.pointers.entries())
  if (dropped.length === 0 || rest.length === 0 || !rest.every(([id]) => landed.has(id))) return { dropped, restarted: [] }
  // นิ้วค้างไม่ได้อยู่บนจอพร้อมนิ้วเหล่านี้เลย: เริ่มนับแตะใหม่จากนิ้วแรกของชุดนี้ (แตะสองครั้งยังซูมได้)
  const first = rest.reduce((a, b) => (b[1].seq < a[1].seq ? b : a))[1]
  s.multi = rest.length >= 2
  s.downAt = { t: first.t0, x: first.x0, y: first.y0 }
  return { dropped, restarted: rest.map(([id]) => id) }
}

/**
 * touchmove นี้มาก่อน pointermove ของเฟรมเดียวกันไหม: มีนิ้ว (touch) ที่เก็บไว้ แต่ไม่มีตัวไหนได้ pointer event เวลาเดียวกับ touchmove นี้
 * → ตำแหน่งที่เก็บยังเป็นของเฟรมก่อน (นิ้วที่ลากเร็วห่างเกิน TOUCH_MATCH_PX ได้ — เดิมถูกทิ้งเป็นนิ้วค้าง เลื่อน/ถ่างหยุดจนยกนิ้ว)
 * ผู้เรียกจดรายชื่อ (noteTouches) แล้วตัดสินหลังจบเหตุการณ์ชุดนี้ด้วย afterTouchEnd แทน ; ไม่รู้เวลา (NaN) = false (ตัดสินทันทีแบบเดิม)
 * Chrome/iOS Safari ส่ง pointermove ก่อน (เวลาเดียวกัน) → ตัดสินทันที ทิ้งนิ้วค้างก่อนเฟรมถัดไปเสมอ
 */
export function touchesAhead(s: PanZoomCore, t: number): boolean {
  if (!Number.isFinite(t)) return false
  let tracked = false
  let current = false
  s.pointers.forEach(p => {
    if (p.type !== 'touch') return
    tracked = true
    if (Math.abs(p.tm - t) <= SAME_EVENT_MS) current = true
  })
  return tracked && !current
}

/**
 * ตัวชนิด type ลง (หรือหมุนล้อ — type 'mouse') ตอนเวลา now: ทิ้งตัวต่างชนิดที่เงียบมาแล้วอย่างน้อย ms
 * (เงียบ = ไม่มี pointer event ของตัวเอง ; นิ้ว: และไม่มี TouchEvent ใดๆ ในหน้าตั้งแต่นั้น) — ของค้างที่ชนิดตัวเองไม่มาซ่อมให้
 * เวลาไม่รู้ (NaN) = ไม่ทิ้ง
 */
export function dropIdle(s: PanZoomCore, type: string, now: number, vb: BBox, r: ScreenRect, ms = IDLE_OTHER_MS): number[] {
  if (!Number.isFinite(now)) return []
  const ids: number[] = []
  s.pointers.forEach((p, id) => {
    if (p.type === type) return
    const last = p.type === 'touch' && s.snap && s.snap.t > p.tm ? s.snap.t : p.tm
    if (now - last >= ms) ids.push(id)
  })
  return dropPointers(s, ids, vb, r)
}

/**
 * หลัง touchend/touchcancel (รายชื่อนิ้วที่เหลือรุ่น version) และเหตุการณ์ชุดนั้นจบแล้ว: นิ้วที่ลงก่อนรายชื่อนั้นแต่ไม่อยู่ในรายชื่อ
 * และ pointerup ยังไม่มา = ไม่ได้รับเหตุการณ์ปล่อย ทิ้ง (นิ้วที่ลงหลังรายชื่อนั้นไม่ถูกแตะ)
 */
export function afterTouchEnd(s: PanZoomCore, touches: readonly TouchPt[], version: number, vb: BBox, r: ScreenRect): number[] {
  return dropPointers(s, staleTouches(s, touches, version), vb, r)
}

/**
 * pointerup/pointercancel ที่ window มีเป้าในแผนที่ แต่จบเหตุการณ์แล้วนิ้วยังค้าง (มีตัวอื่นหยุดเหตุการณ์ไว้ก่อนถึง <svg>) → ทิ้ง
 * seq = ลำดับของนิ้วนั้นตอนเหตุการณ์ (รหัสเดิมถูกใช้กับนิ้วใหม่ที่ลงทีหลัง = ไม่ทิ้ง)
 */
export function afterPointerUp(s: PanZoomCore, id: number, seq: number, vb: BBox, r: ScreenRect): number[] {
  const p = s.pointers.get(id)
  if (!p || p.seq !== seq) return []
  return dropPointers(s, [id], vb, r)
}

/** มีท่าเลื่อน/ถ่างอยู่ไหม */
export function isActive(s: PanZoomCore): boolean {
  return s.gesture !== null && s.pointers.size > 0
}

/** มีนิ้ว/เมาส์กดแผนที่อยู่ไหม (usePanZoom คงระดับรายละเอียด/ช่วงที่วาดไว้ระหว่างนี้) */
export function isHolding(s: PanZoomCore): boolean {
  return s.pointers.size > 0
}

/** มีนิ้ว (ชนิด touch) บนแผนที่อยู่ไหม — นิ้วนอกแผนที่ที่ลงตอนนี้ร่วมถ่างได้ */
export function hasTouch(s: PanZoomCore): boolean {
  let yes = false
  s.pointers.forEach(p => { if (p.type === 'touch') yes = true })
  return yes
}

/** นิ้วลงนอกแผนที่ (ยังไม่มีนิ้วบนแผนที่) — จำไว้เผื่อนิ้วถัดไปลงบนแผนที่ภายใน OUTSIDE_JOIN_MS */
export function noteOutsideDown(s: PanZoomCore, id: number, x: number, y: number, t: number): void {
  // ของเก่าที่ไม่ได้รับเหตุการณ์ปล่อย ไม่ให้สะสม
  s.outside.forEach((o, k) => { if (t - o.t > 10_000) s.outside.delete(k) })
  s.outside.set(id, { x, y, x0: x, y0: y, t })
}

export function noteOutsideMove(s: PanZoomCore, id: number, x: number, y: number): void {
  const o = s.outside.get(id)
  if (o) {
    o.x = x
    o.y = y
  }
}

export function noteOutsideUp(s: PanZoomCore, id: number): void {
  s.outside.delete(id)
}

/**
 * นิ้วบนแผนที่เพิ่งลง (นิ้วแรกของท่า) → ดึงนิ้วนอกแผนที่ที่วางก่อนหน้าไม่เกิน OUTSIDE_JOIN_MS และยังไม่ขยับ (ไม่ได้กำลังเลื่อนหน้า)
 * เข้าร่วมเป็นท่าถ่าง ; คืนรหัสที่เข้าร่วม
 */
export function joinOutside(s: PanZoomCore, t: number, vb: BBox, r: ScreenRect): number[] {
  const out: number[] = []
  s.outside.forEach((o, id) => {
    if (t - o.t > OUTSIDE_JOIN_MS || Math.hypot(o.x - o.x0, o.y - o.y0) > OUTSIDE_JOIN_SLOP_PX) return
    out.push(id)
  })
  // ลำดับการลงจริง: นิ้วนอกแผนที่ลงก่อน → seq น้อยกว่านิ้วบนแผนที่ (ไม่สำคัญกับการถ่าง แต่ให้ "ล่าสุด" ถูกต้อง)
  for (const id of out) {
    const o = s.outside.get(id)
    s.outside.delete(id)
    if (!o) continue
    track(s, id, { type: 'touch', x: o.x, y: o.y, t: o.t, outside: true }, 0)
  }
  if (out.length > 0) {
    if (s.pointers.size >= 2) s.multi = true
    restart(s, vb, r)
  }
  return out
}
