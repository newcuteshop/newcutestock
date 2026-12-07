'use client'
// ===== ร้านผังงานแต่ง: แผนที่ของแขก (LayoutSvg แบบสาธารณะ + เลื่อน/ถ่างซูมด้วยนิ้ว) =====
// - หมุนตาม view_rot ของผัง (ผังร้านตั้งต้น: ทางเข้าอยู่ล่างจอ) · หมุด "ทางเข้า" มาจาก LayoutSvg
// - มีโต๊ะที่ต้องเน้น → เปิดมาที่โต๊ะนั้นพร้อมหมุดทางเข้า (ไกลเกิน 50 ม. = รอบโต๊ะ 20 ม.) + กรอบสีแดงหนารอบโต๊ะ + ป้ายแดง "โต๊ะของคุณ"
//   (highlightTone="red" — บอสสั่ง 06/12/2569 ; ป้ายเปลี่ยนได้ เช่น QR โต๊ะ) ; โต๊ะอื่นจางลงเหมือนเดิม ; ภาษาไทยเท่านั้น
// - ปุ่มซูม +/− ซูมรอบโต๊ะที่เน้น (ถ้าโต๊ะอยู่ในจอ) แล้วขยับให้กรอบแดง + ป้ายยังอยู่ในจอและไม่อยู่ใต้ปุ่ม ; ไม่มีโต๊ะ/โต๊ะอยู่นอกจอ = ซูมรอบกลางจอ
//   มุมมองที่เปิดมา / "กลับไปที่โต๊ะ" ถอยออกพอให้กรอบ + ป้ายไม่ชนขอบและไม่อยู่ใต้ปุ่มซูม (มุมขวาบน)
// - ดูทั้งห้อง: กรอบที่พอดีจอรวมหมุด + คำว่า "ทางเข้า" ด้วย (ทางเข้าอยู่ริมห้อง ป้ายอยู่นอกห้อง — จอกว้างเคยตัดคำ)
// - ปุ่ม "อยู่ตรงไหน" (landmark) → เน้นทุกจุดของประเภทนั้นและขยับมุมมองให้เห็นครบ
// - ไม่มีรูปพื้นหลัง/ของที่ร้านซ่อนไว้ (ข้อมูลจาก seat_pub_event คัดมาแล้ว)
// - ตัวอักษรในแผนที่บังคับน้ำหนัก 800 (หน้าแขกใช้ Prompt แค่ 400/800)
// - fix-14: chairs = ที่นั่งของแขกเอง → เก้าอี้สีแดงพร้อมเลขที่โต๊ะที่เน้น ; กรอบแดงถอยพ้นเก้าอี้
// - 07/12/2569 (บอสแจ้งถ่างนิ้วแล้วค้างบน iPhone): ทุกอย่างที่วาดในแผนที่แตะไม่ได้ (pointer-events: none) — นิ้วโดน <svg> เองเสมอ
//   (แผนที่แขกไม่มีการแตะเลือกชิ้น) ชิ้นที่ถูกถอด/เพิ่มตามซูมจึงไม่เคยเป็นเป้าของนิ้ว ; ระดับรายละเอียดคงที่ระหว่างถ่าง (pz.detail)
//   แต่นิ้วนิ่งครบ SETTLE_MS = ชื่อโต๊ะ/เก้าอี้ขึ้นตามซูมเลย (ไม่ต้องยกนิ้ว) ; ซูมใกล้ = วาดชื่อ/เก้าอี้เฉพาะรอบจอ (pz.cullBox)
//   นิ้วที่วางนอกแผนที่ร่วมถ่างได้ (outsideTouches) — แผนที่เตี้ยกว่าจอ ถ่างออกนิ้วมักเลยขอบ
//   แตะสองครั้งใกล้โต๊ะของแขก = ซูมแล้วขยับให้กรอบแดง + ป้ายยังอยู่ในจอ (adjustZoom — เดิมป้ายหลุดขอบบน)
//   ป้าย "โต๊ะของคุณ / A21" ≥ 14px บนจอ ไปด้านที่ไม่ทับโต๊ะอื่น — markBox คิดด้วยค่าชุดเดียวกับ LayoutSvg (highlightFs/highlightLines/otherTableBoxes)
//   ป้ายชื่อโซน/อาคารเริ่มวาดหลังรู้ขนาดจอ (placeLabels) — HTML จากเซิร์ฟเวอร์ไม่มีป้ายที่ตัดบรรทัดไทยด้วย Intl.Segmenter (hydrate ไม่ผิดเพี้ยน)
//   ระหว่างถ่างนิ้ว (pz.zooming) ซ่อนตัวอักษร .zoom-hide: ป้ายชื่อโซน/อาคาร · รหัสบนชิปโต๊ะ · ชื่อในตัวของ · คำว่า "ทางเข้า"
//   (ขึ้นใหม่ตอนนิ่ง/ปล่อยนิ้ว — ตำแหน่งตามซูมใหม่อยู่แล้ว) : ตัวอักษรแต่ละขนาดต้องสร้างฟอนต์/จัดใหม่ทุกเฟรมที่ซูมเปลี่ยน = ต้นทุนหลัก
//   ซ่อนทั้งกลุ่ม .zoom-hide และ <text> ข้างในกลุ่มโดยตรง (Chrome ยังคิดตัวอักษรในกลุ่มที่ซ่อนทุกเฟรม — วัดแล้วช้าเกือบเท่าไม่ซ่อน)
//   บนมือถือรุ่นเก่า (วัด 07/12/2569 CPU ช้าลง 4 เท่า: ไม่ซ่อน = ถ่างจากทั้งผังถึงสุดช้ากว่าแบบเดิม 1.3–2 เท่า) ;
//   แบบเดิม (ก่อนผังสี) ก็ไม่มีรหัสบนโต๊ะตอนดูทั้งผัง — กรอบแดง/ป้ายโต๊ะของคุณ/เก้าอี้แดง/หมุดทางเข้ายังอยู่ตลอด
// - 07/12/2569 หน้าตาผังแบบ "2 มิติ สีสันชัด" (บอสเลือก) + คำอธิบายสีใต้ปุ่ม (MapLegend: มือถือ = แถบย่อ + ปุ่มดูทั้งหมด)
// - ปุ่ม "ดู 3 มิติ": เปิดแล้วแผนที่นี้ทิ้งนิ้วที่ยังแตะค้าง (pz.releaseAll) — นิ้วนั้นไม่เลื่อน/ซูมแผนที่ที่ถูกผัง 3 มิติบังอยู่
import { useEffect, useMemo, useRef, useState } from 'react'
import type { LayoutItem, SeatLandmark, SeatPublicChair } from '@/lib/seating'
import { itemLandmark } from '@/lib/seatingItems'
import { docBBox, fitViewBox, focusViewBox, itemBBox, mainEntrance, unionBBox, viewBBox, viewTransform, type BBox, type Pt } from '@/lib/seatingGeo'
import LayoutSvg, {
  DEFAULT_HIGHLIGHT_LABEL, framePad, highlightFs, highlightGeometry, highlightLines, mapMarkFs, type PublicMap,
} from '@/components/seating/map/LayoutSvg'
import { otherTableBoxes } from '@/components/seating/map/mapPlan'
import type { ChairMark } from '@/components/seating/map/ItemShape'
import MapLegend from '@/components/seating/map/MapLegend'
import usePanZoom from '@/components/seating/map/usePanZoom'
import { t } from './i18n'
import { BTN_SECONDARY, Icon, ICON_BTN } from './ui'
import Map3dButton from '@/components/seating/map3d/Map3dButton'

type Size = { w: number; h: number }

const MIN_W = 4
const FIT_PAD = 1
// คอลัมน์ปุ่มซูมมุมขวาบน (right-2 top-2 · ปุ่ม 44px สองปุ่ม ห่าง 6px) + ระยะเผื่อ 6px — พิกเซลบนจอ
const BTN_COL_W = 8 + 44 + 6
const BTN_COL_H = 8 + 44 + 6 + 44 + 6
const EDGE = 6
// นิ้วยังแตะแต่นิ่งเท่านี้ (มิลลิวินาที) → ชื่อโต๊ะ/เก้าอี้ขึ้นตามซูมโดยไม่ต้องยกนิ้ว (ของในแผนที่แตะไม่ได้ — ถอด/เพิ่มชิ้นใต้นิ้วไม่มีผล)
const SETTLE_MS = 280

const boxKey = (b: BBox) => `${b.x}|${b.y}|${b.w}|${b.h}`

/** พื้นที่ที่เห็นจริงบนจอ (preserveAspectRatio meet — กว้าง/สูงกว่า viewBox ด้านใดด้านหนึ่ง) */
function visibleBox(vb: BBox, size: Size): { box: BBox; s: number } {
  const s = Math.min(size.w / vb.w, size.h / vb.h)
  const ox = (size.w - vb.w * s) / 2
  const oy = (size.h - vb.h * s) / 2
  return { box: { x: vb.x - ox / s, y: vb.y - oy / s, w: size.w / s, h: size.h / s }, s }
}

/** โต๊ะที่เน้น: กล่องโต๊ะ + บรรทัดป้าย + ระยะกรอบ + โต๊ะอื่น/ขอบห้อง (ค่าชุดเดียวกับที่ส่งให้ LayoutSvg วาด) */
type Mark = { table: BBox; lines: readonly string[]; pad: number; avoid: readonly BBox[]; bounds: BBox }

/** กล่องของกรอบแดง + ป้ายข้างโต๊ะ ที่มุมมอง vb บนจอขนาด size (ตรงกับที่ LayoutSvg วาด: ขนาดป้ายตามพิกเซลจริงต่อเมตร) */
function markBox(vb: BBox, size: Size, k: Mark): BBox {
  const fs = highlightFs(vb.w, visibleBox(vb, size).s)
  const g = highlightGeometry(k.table, { fs, lines: k.lines, red: true, minPad: k.pad, avoid: k.lines.length ? k.avoid : undefined, bounds: k.bounds })
  return g.badge ? unionBBox([g.frame, g.badge]) : g.frame
}

/** ช่วง [a, b] ต้องเลื่อนเท่าไรให้อยู่ใน [lo, hi] (ยาวกว่าช่วง = ไม่เลื่อน) */
function fitShift(lo: number, hi: number, a: number, b: number): number {
  if (b - a >= hi - lo) return 0
  if (a < lo) return a - lo
  if (b > hi) return b - hi
  return 0
}

/** ต้องเลื่อนกรอบ/ป้ายไปเท่าไร (เมตร, ทิศ +x = เลื่อนมุมมองไปขวา) ให้อยู่ในจอ ไม่ชิดขอบ และไม่อยู่ใต้คอลัมน์ปุ่มซูม ; ใหญ่กว่าจอ = 0 */
function markShift(vb: BBox, size: Size, mark: Mark): { dx: number; dy: number } {
  const { box: vis, s } = visibleBox(vb, size)
  const k = markBox(vb, size, mark)
  const m = EDGE / s
  let dx = fitShift(vis.x + m, vis.x + vis.w - m, k.x, k.x + k.w)
  let dy = fitShift(vis.y + m, vis.y + vis.h - m, k.y, k.y + k.h)
  // คอลัมน์ปุ่มซูม (มุมขวาบนของจอ) หลังเลื่อนแล้ว
  const colL = vis.x + dx + vis.w - BTN_COL_W / s
  const colB = vis.y + dy + BTN_COL_H / s
  if (k.x + k.w > colL && k.y < colB) {
    const moveX = k.x + k.w - colL // เลื่อนมุมมองไปขวา = กรอบไปทางซ้าย
    const okX = k.x - (dx + moveX) >= vis.x + m
    const moveY = colB - k.y // เลื่อนมุมมองขึ้น = กรอบลงล่าง
    const okY = k.y + k.h + moveY - dy <= vis.y + vis.h - m
    if (okX && (!okY || moveX <= moveY)) dx += moveX
    else if (okY) dy -= moveY
  }
  return { dx, dy }
}

/** มุมมองที่เปิดมา/กลับไปที่โต๊ะ: ถอยออก (ไม่เลื่อน — ทางเข้ายังอยู่ในจอ) จนกรอบ + ป้ายไม่ชนขอบและไม่อยู่ใต้ปุ่มซูม */
function roomForMark(b0: BBox, size: Size, mark: Mark): BBox {
  if (!(size.w > 0 && size.h > 0)) return b0
  let b = b0
  for (let i = 0; i < 6; i++) {
    const { dx, dy } = markShift(b, size, mark)
    if (Math.abs(dx) < 0.01 && Math.abs(dy) < 0.01) return b
    const ax = Math.abs(dx)
    const ay = Math.abs(dy)
    // ขยายฝั่งที่ต้องการ (ดึงขอบด้านนั้นออกไป) — กึ่งกลางเลื่อนตาม กรอบจึงขยับเข้ามาในจอ
    b = {
      x: dx < 0 ? b.x - ax * 2 : b.x,
      y: dy < 0 ? b.y - ay * 2 : b.y,
      w: b.w + ax * 2,
      h: b.h + ay * 2,
    }
  }
  return b
}

/** กรอบของทั้งห้อง + หมุด/คำว่า "ทางเข้า" (หมุดอยู่เหนือจุด ป้ายอยู่ใต้จุด — ขนาดตามความกว้างมุมมอง) */
function withEntranceMark(c: BBox, p: Pt | null, aspect: number): BBox {
  if (!p) return c
  let out = c
  for (let i = 0; i < 3; i++) {
    const w = Math.max(out.w + FIT_PAD * 2, aspect > 0 ? (out.h + FIT_PAD * 2) * aspect : 0)
    const fs = mapMarkFs(w)
    const pin = fs * 1.5 * 1.95
    out = unionBBox([c, { x: p.x - fs * 2.6, y: p.y - pin, w: fs * 5.2, h: pin + fs * 1.75 }])
  }
  return out
}

export default function GuestMap({
  map,
  highlightId,
  highlightLabel,
  landmark,
  ariaLabel,
  showTableButton = true,
  chairs = null,
}: {
  map: PublicMap
  /** ที่นั่งของแขกเอง (fix-14) — เก้าอี้สีแดงพร้อมเลขที่โต๊ะที่เน้น */
  chairs?: readonly SeatPublicChair[] | null
  highlightId: string | null
  /** ป้ายเหนือโต๊ะที่เน้น (ไม่ส่ง = "โต๊ะของคุณ") */
  highlightLabel?: string
  landmark: SeatLandmark | null
  ariaLabel: string
  showTableButton?: boolean
}) {
  const view = useMemo(() => viewTransform(map), [map])
  // สัดส่วนจอของแผนที่ (รู้หลังวาดครั้งแรก) — ใช้คำนวณขนาดป้าย "ทางเข้า" ตอนดูทั้งห้อง
  const [aspect, setAspect] = useState(0)
  const content = useMemo(() => {
    const ent = mainEntrance(map.items)
    const room = viewBBox(docBBox({ room: map.room, items: map.items as LayoutItem[] }), view)
    return withEntranceMark(room, ent ? view.toView({ x: ent.x, y: ent.y }) : null, aspect)
  }, [map, view, aspect])
  const target = highlightId ? map.items.find(i => i.id === highlightId && i.type === 'table') ?? null : null
  const targetBox = useMemo(() => (target ? viewBBox(itemBBox(target), view) : null), [target, view])
  const label = highlightLabel ?? DEFAULT_HIGHLIGHT_LABEL
  const hasChairs = !!target && !!chairs && chairs.length > 0
  const pad = framePad(target, hasChairs)
  const mark = useMemo<Mark | null>(() => (target && targetBox ? {
    table: targetBox,
    lines: highlightLines(label, target),
    pad,
    avoid: otherTableBoxes(map.items, view, target.id),
    bounds: { x: 0, y: 0, w: view.viewRoom.w, h: view.viewRoom.d },
  } : null), [target, targetBox, label, pad, map.items, view])
  const chairMarks = useMemo(() => {
    if (!target || !chairs || chairs.length === 0) return null
    const marks: Record<string, ChairMark> = {}
    for (const c of chairs) marks[c.key] = { tone: 'mine', label: c.label }
    return { tableId: target.id, marks }
  }, [target, chairs])
  // เปิดมาให้เห็นทั้งโต๊ะและหมุดทางเข้า (แขกเห็นทางเดินจากทางเข้า) ; ทางเข้าไกลเกิน 50 ม. → เฉพาะรอบโต๊ะ (โต๊ะเล็กเกินบนมือถือ)
  const tableBox = useMemo<BBox | null>(() => {
    if (!target) return null
    const near = focusViewBox(target, 10, view)
    const ent = mainEntrance(map.items)
    if (!ent) return near
    const u = unionBBox([focusViewBox(target, 5, view), viewBBox(itemBBox(ent), view)])
    if (u.w > 50 || u.h > 50) return near
    return fitViewBox(u, 0, 2)
  }, [target, view, map.items])

  // แตะสองครั้งใกล้โต๊ะของแขก: ซูมรอบจุดที่แตะแล้วขยับให้กรอบแดง + ป้ายยังอยู่ในจอ (แบบเดียวกับปุ่มซูม) ; หลังซูมโต๊ะอยู่นอกจอ = ไม่ยุ่ง
  const adjustZoom = (next: BBox, sz: Size): BBox => {
    if (!targetBox || !mark || !(sz.w > 0 && sz.h > 0)) return next
    const vis = visibleBox(next, sz).box
    const c = { x: targetBox.x + targetBox.w / 2, y: targetBox.y + targetBox.h / 2 }
    if (c.x < vis.x || c.x > vis.x + vis.w || c.y < vis.y || c.y > vis.y + vis.h) return next
    const { dx, dy } = markShift(next, sz, mark)
    return { x: next.x + dx, y: next.y + dy, w: next.w, h: next.h }
  }

  const pz = usePanZoom({
    content, pad: FIT_PAD, initial: tableBox, minWidth: MIN_W, wheel: 'ctrl', outsideTouches: true, settleMs: SETTLE_MS, adjustZoom,
  })
  const size = pz.size

  useEffect(() => {
    const a = size.w > 0 && size.h > 0 ? Math.round((size.w / size.h) * 100) / 100 : 0
    if (a > 0) setAspect(prev => (prev === a ? prev : a))
  }, [size.w, size.h])

  /** มุมมองรอบโต๊ะที่กรอบ + ป้ายเห็นครบ (ยังไม่รู้ขนาดจอ = กรอบเดิม) */
  const tableView = (b: BBox): BBox => (mark ? roomForMark(b, size, mark) : b)

  // มุมมองรอบโต๊ะที่ตั้งให้เอง (เปิดมา / กลับไปที่โต๊ะ / เปลี่ยนโต๊ะ) — ขนาดแผนที่เปลี่ยน (หมุนจอ, แถบของ LINE ยุบ/ขยาย ฯลฯ)
  // และผู้ใช้ยังไม่ได้เลื่อน/ซูมเอง → คำนวณใหม่ให้กรอบ + ป้ายยังไม่อยู่ใต้ปุ่มซูม ; เลื่อน/ซูมเองแล้ว = ไม่ยุ่ง
  const autoView = useRef<string | null>(tableBox ? boxKey(tableBox) : null)
  const autoPending = useRef(false)
  const focusTable = (b: BBox) => {
    autoPending.current = true
    pz.focus(tableView(b))
  }
  useEffect(() => {
    if (autoPending.current) {
      autoPending.current = false
      autoView.current = boxKey(pz.viewBox)
    }
  }, [pz.viewBox])
  useEffect(() => {
    if (!tableBox || !(size.w > 0 && size.h > 0)) return
    if (autoView.current !== boxKey(pz.viewBox)) return
    focusTable(tableBox)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [size.w, size.h])

  // เปลี่ยนโต๊ะที่เน้น (ผลค้นหาใหม่/รีเฟรชแล้วย้ายโต๊ะ) → ไปที่โต๊ะนั้น
  const tableKey = tableBox ? `${tableBox.x}|${tableBox.y}` : ''
  const lastTable = useRef(tableKey)
  useEffect(() => {
    if (tableKey === lastTable.current) return
    lastTable.current = tableKey
    if (tableBox) focusTable(tableBox)
    else {
      autoView.current = null
      pz.fit()
    }
    // pz.focus/fit คงที่ (useCallback) — ขึ้นกับตำแหน่งโต๊ะเท่านั้น
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tableKey])

  // ปุ่มซูม: โต๊ะที่เน้นอยู่ในจอ → ซูมรอบโต๊ะ (โต๊ะอยู่กับที่) แล้วเลื่อนให้กรอบ + ป้ายยังเห็นครบถ้าพอดีจอ
  //   ไม่มีโต๊ะ / โต๊ะอยู่นอกจอ / ยังไม่รู้ขนาดจอ → ซูมรอบกลางจอเหมือนเดิม
  function zoomButton(factor: number) {
    const cur = pz.viewBox
    if (!targetBox || !mark || !(size.w > 0 && size.h > 0)) { pz.zoomBy(factor); return }
    const vis = visibleBox(cur, size).box
    const c = { x: targetBox.x + targetBox.w / 2, y: targetBox.y + targetBox.h / 2 }
    if (c.x < vis.x || c.x > vis.x + vis.w || c.y < vis.y || c.y > vis.y + vis.h) { pz.zoomBy(factor); return }
    const maxW = Math.max(content.w, content.h, 10) * 3
    const w = Math.min(Math.max(cur.w * factor, MIN_W), maxW)
    const f = w / cur.w
    if (Math.abs(f - 1) < 1e-6) return
    const next = { x: c.x - (c.x - cur.x) * f, y: c.y - (c.y - cur.y) * f, w, h: cur.h * f }
    const { dx, dy } = markShift(next, size, mark)
    pz.focus({ x: next.x + dx, y: next.y + dy, w: next.w, h: next.h })
  }

  // ปุ่ม "อยู่ตรงไหน" → ขยับให้เห็นทุกจุดของประเภทนั้น (+ โต๊ะของแขกถ้ามี ให้เห็นทางระหว่างกัน)
  useEffect(() => {
    if (!landmark) return
    const hits = map.items.filter(i => itemLandmark(i as LayoutItem) === landmark)
    if (hits.length === 0) return
    const boxes = hits.map(i => viewBBox(itemBBox(i), view))
    if (target) boxes.push(viewBBox(itemBBox(target), view))
    const u = unionBBox(boxes)
    const grow = Math.max(0, 14 - u.w) / 2
    const growH = Math.max(0, 14 - u.h) / 2
    pz.focus(fitViewBox({ x: u.x - grow, y: u.y - growH, w: u.w + grow * 2, h: u.h + growH * 2 }, 0, 3))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [landmark])

  const { ref, style, ...handlers } = pz.bind
  return (
    <div>
      <div className="relative overflow-hidden rounded-xl border border-gray-200 bg-gray-50">
        <LayoutSvg
          ref={ref}
          style={style}
          svgProps={handlers}
          publicMap={map}
          highlightTone="red"
          viewBox={pz.viewBox}
          pxPerM={pz.detail}
          livePxPerM={pz.pxPerM}
          cullBox={pz.cullBox}
          highlightId={target ? target.id : null}
          highlightLabel={highlightLabel}
          chairMarks={chairMarks}
          landmark={landmark}
          ariaLabel={ariaLabel}
          placeLabels={size.w > 0}
          zooming={pz.zooming}
          className="block h-[min(56dvh,560px)] min-h-[300px] w-full select-none [&_*]:pointer-events-none [&_text]:font-extrabold [&[data-zooming]_.zoom-hide]:hidden [&[data-zooming]_.zoom-hide_text]:hidden"
        />
        <div className="absolute right-2 top-2 flex flex-col gap-1.5">
          <button type="button" className={ICON_BTN} aria-label={t('zoom_in')} onClick={() => zoomButton(0.7)}>
            <Icon name="plus" />
          </button>
          <button type="button" className={ICON_BTN} aria-label={t('zoom_out')} onClick={() => zoomButton(1 / 0.7)}>
            <Icon name="minus" />
          </button>
        </div>
      </div>
      <p className="mt-1.5 text-center text-xs text-gray-500">{t('map_hint')}</p>
      <div className="mt-2 flex flex-wrap justify-center gap-2">
        <button type="button" className={BTN_SECONDARY} onClick={() => pz.fit()}>
          <Icon name="fit" />
          {t('view_all')}
        </button>
        {target && tableBox && showTableButton && (
          <button type="button" className={BTN_SECONDARY} onClick={() => focusTable(tableBox)}>
            <Icon name="target" />
            {t('back_to_table')}
          </button>
        )}
        <Map3dButton
          source={{ kind: 'guest', map, highlightId: target ? target.id : null, highlightLabel, chairs: hasChairs ? chairs : null }}
          className={BTN_SECONDARY}
          onOpen={pz.releaseAll}
        />
      </div>
      <MapLegend
        items={map.items}
        mode="guest"
        mine={!!target}
        mineText={target && highlightLabel ? `${highlightLabel} (กรอบแดง)` : undefined}
        layout="responsive"
        className="mt-3"
      />
    </div>
  )
}
