// ===== ทดสอบแกนเลื่อน/ถ่างซูมแผนที่ (lib/seatingPanZoomCore.ts) — บอสแจ้ง 07/12/2569 "ถ่าง 2 นิ้วแรกๆ ได้ หลังๆ ค้าง" (iPhone) =====
// ตัวเดิมเก็บนิ้วที่กดอยู่แล้วลบเฉพาะตอน pointerup/pointercancel มาถึง <svg> → นิ้วที่เหตุการณ์ปล่อยหายค้างตลอดไป
//   ค้าง 1 นิ้ว = ลากนิ้วเดียวกลายเป็นซูม ; ค้าง 2 นิ้ว = แผนที่ไม่ขยับเลยจนโหลดหน้าใหม่
// ชุดนี้จำลองเบราว์เซอร์: pointer events + TouchEvent.touches (รายชื่อนิ้วจริง) + เฟรม (rAF) แล้ว "ทำเหตุการณ์ปล่อยหาย" ตามจุดต่างๆ
// เงื่อนไข: เหตุการณ์หายได้ แต่ท่าถัดไปต้องกลับมาปกติเอง (เลื่อน = เลื่อนตามนิ้วพอดี, ถ่าง = ซูมตามอัตราส่วนนิ้วพอดี)
// ส่วนท้าย: usePanZoom จริงบน React/DOM ปลอม (lib/hook-harness.mjs) + LayoutSvg ตัดรายละเอียดนอกจอ (react-dom/server)
//   + ตัวแก้ผัง (EditorCanvas จริง — usePanZoom ข้างในก็ตัวจริง ; <svg> ปลอมส่ง lostpointercapture หลังปล่อยการจับ)
import { createRequire } from 'node:module'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import { installTsxHooks } from './lib/tsx-hooks.mjs'
import * as H from './lib/hook-harness.mjs'

// <svg> 300×450 พิกเซล ที่ (0,100) ; ผัง 40×60 ม. → 7.5 พิกเซลต่อเมตร
const R = { left: 0, top: 100, w: 300, h: 450 }
const SIZE = { w: 300, h: 450 }
const VB0 = { x: 0, y: 0, w: 40, h: 60 }
const LIM = { content: { x: 0, y: 0, w: 40, h: 60 }, minW: 4, maxW: 180 }

// สำเนาของเดิม (usePanZoom.clampVb / EditorCanvas.quantize ก่อน 07/12/2569) — ใช้เทียบว่าผลไม่เปลี่ยน
function legacyClamp(b, c, minW, maxW) {
  const round3 = n => Math.round(n * 1000) / 1000
  let w = b.w
  let h = b.h
  if (w < minW) { h = (h * minW) / w; w = minW }
  if (w > maxW) { h = (h * maxW) / w; w = maxW }
  let cx = b.x + b.w / 2
  let cy = b.y + b.h / 2
  cx = Math.min(Math.max(cx, c.x - w / 2 + 1), c.x + c.w + w / 2 - 1)
  cy = Math.min(Math.max(cy, c.y - h / 2 + 1), c.y + c.h + h / 2 - 1)
  return { x: round3(cx - w / 2), y: round3(cy - h / 2), w: round3(w), h: round3(h) }
}
function legacyQuantize(px) {
  if (!(px > 0)) return 12
  return Math.round(Math.pow(2, Math.round(Math.log2(px) * 4) / 4) * 100) / 100
}

export default async function (t) {
  const C = await t.load('lib/seatingPanZoomCore.ts')

  /**
   * ตัวขับเหมือนเบราว์เซอร์ + usePanZoom:
   *   real = นิ้วที่อยู่บนจอจริง (คิด isPrimary และ TouchEvent.touches — รวมนิ้วนอกแผนที่)
   *   ลำดับเหตุการณ์ต่อนิ้ว: pointerdown/move/up (ที่ <svg>) → touchstart/move/end (ที่ window) → เฟรม (คำนวณมุมมอง)
   *   touchEvents=false = เบราว์เซอร์ไม่มี TouchEvent (ใช้ isPrimary) ; touchFirst = TouchEvent มาก่อน pointer event
   *   เวลา: ลง/ปล่อยใช้ t ที่ส่งมา (ค่าเริ่มต้น 0) ; ขยับใช้นาฬิกาแยก (ฐาน 1e6 ทีละ 16) — pointermove/touchmove ของเฟรมเดียวกันเวลาเท่ากัน
   *   touchmove ที่มาก่อน pointermove (touchesAhead) ตัดสินหลังจบเหตุการณ์ชุดนั้น (settle ก่อนเฟรม) แบบเดียวกับ usePanZoom
   *   lose(id) = ยกนิ้วจริงแต่เหตุการณ์ปล่อยไม่มาถึงเลย ; lose(id, { touchEnd: true }) = pointerup หาย แต่ touchend มา
   */
  function driver({ vb = VB0, touchEvents = true, touchFirst = false, noPrimary = false } = {}) {
    const s = C.createCore()
    const real = new Map()
    const later = []
    let clock = 1e6
    const d = {
      s,
      vb: { ...vb },
      doubleTaps: [],
      /** TouchEvent.touches ; fresh = รหัสนิ้วที่เพิ่งวาง (changedTouches ของ touchstart) */
      touches(fresh = []) {
        return [...real.entries()].filter(([, p]) => p.type === 'touch').map(([id, p]) => (fresh.includes(id) ? { x: p.x, y: p.y, fresh: true } : { x: p.x, y: p.y }))
      },
      /** TouchEvent ที่ window (แบบ usePanZoom) — คืนรหัสที่ทิ้งทันที */
      touchEv(kind, fresh = [], t = NaN) {
        if (!touchEvents) return []
        const list = d.touches(kind === 'start' ? fresh : [])
        if (kind === 'move' && C.touchesAhead(s, t)) {
          const v = C.noteTouches(s, list, t)
          if (C.hasTouch(s)) later.push(() => C.afterTouchEnd(s, list, v, d.vb, R))
          return []
        }
        if (kind === 'end') {
          const v = C.noteTouches(s, list, t)
          if (C.hasTouch(s)) later.push(() => C.afterTouchEnd(s, list, v, d.vb, R))
          return []
        }
        if (!C.hasTouch(s)) {
          C.noteTouches(s, list, t)
          return []
        }
        return C.reconcileTouches(s, list, d.vb, R, t)
      },
      reconcile() { return d.touchEv('move') },
      /** เฟรม: คำนวณมุมมองจากตำแหน่งนิ้วที่จดไว้ */
      step() {
        if (!s.dirty) return
        const r = C.stepGesture(s, R, LIM)
        if (r.vb) d.vb = r.vb
      },
      /** จบเหตุการณ์ชุดนี้ (setTimeout 0 ของ usePanZoom) */
      settle() {
        const out = []
        while (later.length) out.push(...later.shift()())
        return out
      },
      outside(id, x, y) { real.set(id, { x, y, type: 'touch' }) },
      down(id, x, y, { type = 'touch', t = 0, primary, touch = true } = {}) {
        const p = noPrimary ? undefined : primary ?? ![...real.values()].some(q => q.type === type)
        real.set(id, { x, y, type })
        if (touch && type === 'touch' && touchFirst) d.touchEv('start', [id], t)
        C.purgeOnDown(s, { primary: p, type }, d.vb, R)
        d.step()
        C.addPointer(s, { id, type, x, y, t }, d.vb, R)
        if (touch && type === 'touch' && !touchFirst) d.touchEv('start', [id], t)
      },
      move(id, x, y, { frame = true } = {}) {
        const p = real.get(id)
        const t = (clock += 16)
        if (p) { p.x = x; p.y = y }
        if (p && p.type === 'touch' && touchFirst) d.touchEv('move', [], t)
        C.notePointer(s, id, x, y, t)
        if (p && p.type === 'touch' && !touchFirst) d.touchEv('move', [], t)
        d.settle()
        const before = d.vb
        if (frame) d.step()
        return { vb: d.vb === before ? null : d.vb }
      },
      up(id, { t = 0, cancelled = false } = {}) {
        const p = real.get(id)
        real.delete(id)
        if (p.type === 'touch' && touchFirst) d.touchEv('end', [], t)
        d.step()
        const r = C.endPointer(s, id, { t, x: p.x, y: p.y, type: p.type, cancelled, taps: true }, d.vb, R)
        if (r.doubleTap) d.doubleTaps.push(r.doubleTap)
        if (p.type === 'touch' && !touchFirst) d.touchEv('end', [], t)
        d.settle()
        return r
      },
      lose(id, { touchEnd = false } = {}) {
        const p = real.get(id)
        real.delete(id)
        if (touchEnd && p && p.type === 'touch') return d.touchEv('end')
        return []
      },
      ids() { return [...s.pointers.keys()].sort((a, b) => a - b) },
    }
    return d
  }
  /** ลากนิ้ว id จาก (x,y) ไป (x+dx, y+dy) เป็น n ขั้น */
  function drag(d, id, x, y, dx, dy, n = 5) {
    for (let i = 1; i <= n; i++) d.move(id, x + (dx * i) / n, y + (dy * i) / n)
  }
  /** ถ่างสองนิ้วรอบ (cx,cy) แนวนอน ระยะ d0 → d1 */
  function pinch(d, a, b, cx, cy, d0, d1, { lift = true, n = 6 } = {}) {
    d.down(a, cx - d0 / 2, cy)
    d.down(b, cx + d0 / 2, cy)
    for (let i = 1; i <= n; i++) {
      const dist = d0 + ((d1 - d0) * i) / n
      d.move(a, cx - dist / 2, cy)
      d.move(b, cx + dist / 2, cy)
    }
    if (lift) { d.up(a); d.up(b) }
  }
  const pxAt = vb => C.meet(vb, SIZE).s

  t.test('ไฟล์แกนไม่มี import ตอนรัน (Node โหลดตรงได้)', () => {
    const src = t.readText('lib/seatingPanZoomCore.ts')
    const runtime = src.split(/\r?\n/).filter(l => /^\s*import\s/.test(l) && !/^\s*import\s+type\s/.test(l))
    t.eq(runtime, [], 'มีแต่ import type')
  })

  t.test('ฟังก์ชันที่ย้ายมาให้ผลเท่าของเดิม (clampViewBox / quantizeDetail)', () => {
    const boxes = [
      { x: 0, y: 0, w: 40, h: 60 }, { x: -100, y: 5, w: 2, h: 3 }, { x: 50, y: 90, w: 500, h: 750 },
      { x: -30.1234, y: -40.98, w: 12.5, h: 18.75 }, { x: 39, y: 59, w: 4.0004, h: 6 },
    ]
    for (const b of boxes) t.eq(C.clampViewBox(b, LIM), legacyClamp(b, LIM.content, LIM.minW, LIM.maxW), `clamp ${JSON.stringify(b)}`)
    for (const px of [0, -1, NaN, 0.5, 3, 7.5, 9.99, 10, 12, 17.6, 33.3, 75, 240]) {
      t.eq(C.quantizeDetail(px), legacyQuantize(px), `quantize ${px}`)
    }
    // ซูมนิดเดียวไม่เปลี่ยนขั้น (ItemShape ที่ memo ไว้ไม่ต้องวาดใหม่ทุกเฟรม)
    t.eq(C.quantizeDetail(10.6), C.quantizeDetail(10.9), 'ขั้นเดียวกัน')
  })

  t.test('ปกติ: ลากนิ้วเดียว = เลื่อนตามนิ้วพอดี ; ถ่าง = ซูมรอบจุดกึ่งกลางนิ้ว (ทั้งสองลำดับเหตุการณ์)', () => {
    for (const touchFirst of [false, true]) {
      const tag = touchFirst ? 'TouchEvent ก่อน' : 'pointer ก่อน'
      const d = driver({ touchFirst })
      d.down(1, 150, 325)
      t.eq(d.s.gesture.kind, 'pan', `${tag}: นิ้วเดียว = เลื่อน`)
      t.eq(d.move(1, 152, 325).vb, null, `${tag}: ขยับไม่ถึง 4px ยังไม่เลื่อน (ยังเป็นแตะ)`)
      drag(d, 1, 150, 325, 75, 0)
      t.near(d.vb.x, -10, 1e-6, `${tag}: ลากขวา 75px = มุมมองไปซ้าย 10 ม.`)
      t.eq(d.vb.w, 40, `${tag}: ความกว้างไม่เปลี่ยน`)
      d.up(1)
      t.eq(d.ids(), [], `${tag}: ปล่อยแล้วรายการว่าง`)

      const p = driver({ touchFirst })
      pinch(p, 1, 2, 150, 325, 100, 200)
      t.near(p.vb.w, 20, 1e-6, `${tag}: นิ้วห่างขึ้น 2 เท่า = ซูมเข้า 2 เท่า`)
      t.near(p.vb.x, 10, 1e-6, `${tag}: จุดใต้กึ่งกลางนิ้ว (20,30) อยู่กับที่ — x`)
      t.near(p.vb.y, 15, 1e-6, `${tag}: จุดใต้กึ่งกลางนิ้ว (20,30) อยู่กับที่ — y`)
      t.eq(p.ids(), [], `${tag}: ปล่อยแล้วรายการว่าง`)
      t.eq(p.doubleTaps.length, 0, `${tag}: ถ่างไม่ใช่แตะ`)
    }
  })

  t.test('pointerup + touchend ของนิ้วเดียวหาย → นิ้วใหม่ลากเลื่อนได้ตามปกติ (ไม่กลายเป็นซูม)', () => {
    for (const opt of [{}, { touchFirst: true }, { touchEvents: false }]) {
      const tag = JSON.stringify(opt)
      const d = driver(opt)
      d.down(1, 150, 325)
      drag(d, 1, 150, 325, 40, 0)
      d.lose(1)
      t.eq(d.ids(), [1], `${tag}: นิ้วที่หายยังค้างในรายการ (ก่อนนิ้วถัดไปลง)`)
      const before = { ...d.vb }
      d.down(2, 100, 300)
      t.eq(d.ids(), [2], `${tag}: นิ้วใหม่ลง → ล้างนิ้วค้าง (รายชื่อนิ้วจริง / isPrimary)`)
      t.eq(d.s.gesture.kind, 'pan', `${tag}: นิ้วเดียว = เลื่อน`)
      drag(d, 2, 100, 300, -30, 15)
      t.near(d.vb.x, before.x + 4, 1e-6, `${tag}: เลื่อนตามนิ้ว x (30px / 7.5)`)
      t.near(d.vb.y, before.y - 2, 1e-6, `${tag}: เลื่อนตามนิ้ว y (15px / 7.5)`)
      t.eq(d.vb.w, before.w, `${tag}: ไม่ซูม`)
      d.up(2)
      t.eq(d.ids(), [], `${tag}: ปล่อยแล้วรายการว่าง`)
    }
  })

  t.test('pointerup ของนิ้วหนึ่งในท่าถ่างหาย: touchend ของนิ้วที่เหลือซ่อมทันที ; ไม่มี TouchEvent = ซ่อมตอนนิ้วถัดไปลง', () => {
    const d = driver()
    d.down(1, 100, 325)
    d.down(2, 200, 325)
    d.move(2, 260, 325)
    d.lose(2)
    d.up(1)
    t.eq(d.ids(), [], 'touchend ของนิ้ว 1 (ไม่มีนิ้วเหลือบนจอ) ทิ้งนิ้ว 2 ที่ค้างหลังจบเหตุการณ์')
    const before = { ...d.vb }
    pinch(d, 3, 4, 150, 325, 80, 160, { lift: false })
    t.near(d.vb.w, before.w / 2, 1e-3, 'ถ่างครั้งใหม่ซูมตามอัตราส่วนนิ้ว')
    d.up(3)
    d.up(4)
    t.eq(d.ids(), [], 'ปล่อยแล้วรายการว่าง')

    const n = driver({ touchEvents: false })
    n.down(1, 100, 325)
    n.down(2, 200, 325)
    n.move(2, 260, 325)
    n.lose(2)
    n.up(1)
    t.eq(n.ids(), [2], 'ไม่มี TouchEvent: นิ้ว 2 ค้างจนนิ้วถัดไปลง')
    const b2 = { ...n.vb }
    pinch(n, 3, 4, 150, 325, 80, 160, { lift: false })
    t.eq(n.ids(), [3, 4], 'นิ้วค้างถูกล้างตอนนิ้ว 3 (isPrimary) ลง')
    t.near(n.vb.w, b2.w / 2, 1e-3, 'ซูมตามอัตราส่วนนิ้ว')
  })

  t.test('เหตุการณ์ปล่อยหายทั้งสองนิ้ว (ตัวเดิม = แผนที่ค้างถาวร) → ลากและถ่างครั้งถัดไปใช้ได้', () => {
    for (const opt of [{}, { touchFirst: true }, { touchEvents: false }]) {
      const tag = JSON.stringify(opt)
      const d = driver(opt)
      pinch(d, 1, 2, 150, 325, 100, 180, { lift: false })
      d.lose(1)
      d.lose(2)
      t.eq(d.ids(), [1, 2], `${tag}: ค้างสองนิ้ว`)
      let before = { ...d.vb }
      d.down(5, 150, 300)
      t.eq(d.ids(), [5], `${tag}: นิ้วใหม่ลง = ล้างทั้งสองนิ้วค้าง`)
      drag(d, 5, 150, 300, 30, 0)
      t.ok(d.vb.x < before.x && d.vb.w === before.w, `${tag}: ลากนิ้วเดียวเลื่อนได้`)
      d.up(5)
      before = { ...d.vb }
      pinch(d, 6, 7, 150, 325, 200, 100)
      t.near(d.vb.w, Math.min(before.w * 2, LIM.maxW), 1e-3, `${tag}: ถ่างออกซูมออก 2 เท่า`)
      t.eq(d.ids(), [], `${tag}: รายการว่าง`)
    }
  })

  t.test('ไม่มี isPrimary → รายชื่อนิ้วจริง (touches) ทิ้งนิ้วค้างได้ ทั้งระหว่างท่าและท่าถัดไป', () => {
    const d = driver({ noPrimary: true })
    d.down(1, 100, 325)
    d.down(2, 200, 325)
    d.lose(2)
    // ระหว่างท่าเดิม: นิ้ว 1 ยังอยู่ → touchmove รายงาน 1 นิ้ว → ทิ้งนิ้ว 2
    t.eq(d.reconcile(), [2], 'ทิ้งนิ้วที่ไม่มีบนจอ')
    t.eq(d.s.gesture.kind, 'pan', 'เหลือนิ้วเดียว = เลื่อน (ท่านี้เสียแค่ส่วนที่หาย)')
    const before = { ...d.vb }
    drag(d, 1, 100, 325, 15, 0)
    t.near(d.vb.x, before.x - 2, 1e-6, 'นิ้วที่เหลือเลื่อนได้ตามนิ้ว')
    d.up(1)
    // ท่าถัดไป: นิ้วค้าง + นิ้วใหม่ (pointerdown มาก่อน touchstart)
    d.down(3, 150, 325)
    d.lose(3)
    d.down(4, 60, 200, { touch: false })
    t.eq(d.s.gesture.kind, 'pinch', 'ก่อน touchstart: รายชื่อล่าสุดยังมีนิ้ว 3 → นิ้วค้าง + นิ้วใหม่ = ถ่าง (ชั่วคราว)')
    t.eq(d.touchEv('start', [4]), [3], 'touchstart: ทิ้งนิ้วค้าง')
    t.eq(d.s.gesture.kind, 'pan', 'กลับเป็นเลื่อน')
    t.eq(d.reconcile(), [], 'นิ้วครบแล้วไม่ทิ้งอะไรเพิ่ม')
  })

  t.test('เทียบรายชื่อนิ้วจริงด้วยตำแหน่ง (ไม่ใช่จำนวน): นิ้ววางพักนอกแผนที่ไม่บังนิ้วค้าง', () => {
    const s = C.createCore()
    C.addPointer(s, { id: 1, type: 'touch', x: 100, y: 300, t: 0 }, VB0, R)
    C.addPointer(s, { id: 2, type: 'touch', x: 220, y: 380, t: 0 }, VB0, R)
    C.addPointer(s, { id: 3, type: 'touch', x: 40, y: 140, t: 0 }, VB0, R)
    // นิ้วจริงบนจอ: นิ้ว 1 (ขยับไปนิดหน่อยตั้งแต่ pointermove ล่าสุด) + นิ้วนอกแผนที่ (ไม่ได้อยู่ในรายการ)
    const gone = C.reconcileTouches(s, [{ x: 103, y: 302 }, { x: 260, y: 620 }], VB0, R)
    t.eq(gone.sort(), [2, 3], 'ทิ้งนิ้ว 2, 3 (ไม่มีนิ้วจริงใกล้) — ตัวเดิมนับจำนวนแล้วทิ้งแค่ 1 ตัว')
    t.eq([...s.pointers.keys()], [1], 'นิ้ว 1 (ตรงกับนิ้วจริง) ยังอยู่')
    t.eq(C.reconcileTouches(s, [{ x: 104, y: 303 }, { x: 0, y: 0 }], VB0, R), [], 'นิ้วที่ตรงนิ้วจริงไม่ถูกทิ้ง')
    // เมาส์ไม่ถูกแตะต้อง
    const m = C.createCore()
    C.addPointer(m, { id: 1, type: 'mouse', x: 10, y: 10, t: 0 }, VB0, R)
    t.eq(C.reconcileTouches(m, [], VB0, R), [], 'เมาส์ไม่เกี่ยวกับรายชื่อนิ้ว')
    t.eq([...m.pointers.keys()], [1], 'เมาส์ยังอยู่')

    // ผ่านตัวขับ: นิ้ว 1 ถ่างอยู่ + นิ้ว 9 วางพักนอกแผนที่ → นิ้ว 2 ยกแต่เหตุการณ์หาย (ตัวเดิม: 2 นิ้วจริง ≥ 2 ที่เก็บ = ไม่ทิ้ง ค้างตลอดที่นิ้ว 9 ยังวาง)
    const d = driver()
    d.outside(9, 260, 620)
    d.down(1, 100, 325)
    d.down(2, 200, 325)
    d.lose(2)
    t.eq(d.reconcile(), [2], 'ทิ้งนิ้ว 2 แม้นิ้วจริงบนจอมี 2 นิ้ว')
    t.eq(d.s.gesture.kind, 'pan', 'นิ้ว 1 เลื่อนต่อ')
  })

  t.test('นิ้วใหม่วางใกล้จุดนิ้วค้าง: นิ้วค้างไม่ "ยืม" นิ้วใหม่ (ทั้งสองลำดับเหตุการณ์)', () => {
    for (const touchFirst of [false, true]) {
      const tag = touchFirst ? 'TouchEvent ก่อน' : 'pointer ก่อน'
      const d = driver({ touchFirst })
      d.down(1, 150, 325)
      d.lose(1)
      // คนละรายงานนิ้ว = คนละเวลา (เวลาเท่ากัน = TouchEvent แยกต่อชิ้นของรายงานเดียวกัน — ดู noteTouches)
      d.down(2, 170, 330, { t: 10 })
      t.eq(d.ids(), [2], `${tag}: นิ้วค้างถูกทิ้งตั้งแต่นิ้วใหม่ลง (ห่าง 20px)`)
      t.eq([d.s.gesture.kind, d.s.gesture.id], ['pan', 2], `${tag}: เลื่อนด้วยนิ้วใหม่`)
      d.up(2, { t: 50 })
      d.down(3, 170, 330, { t: 100 })
      d.up(3, { t: 150 })
      t.eq(d.doubleTaps.length, 1, `${tag}: แตะสองครั้งหลังนิ้วค้างยังซูมได้ทันที`)
    }
    // แตะแล้วเหตุการณ์ปล่อยหายทั้งหมด (รายชื่อล่าสุดยังเป็น touchstart ของนิ้วนั้น) → นิ้วถัดไปวางจุดเดิมพอดี = ยังเป็นนิ้วจริง
    for (const touchFirst of [false, true]) {
      const tag = touchFirst ? 'TouchEvent ก่อน' : 'pointer ก่อน'
      const d = driver({ touchFirst })
      d.down(1, 150, 325, { t: 0 })
      d.lose(1)
      d.down(2, 150, 325, { t: 200 })
      t.eq(d.ids(), [2], `${tag}: จุดเดิมพอดี — นิ้วใหม่ยังอยู่ นิ้วค้างถูกทิ้ง`)
      const before = { ...d.vb }
      drag(d, 2, 150, 325, 30, 0)
      t.near(d.vb.x, before.x - 4, 1e-6, `${tag}: เลื่อนตามนิ้วใหม่`)
    }
    // ตัวจับคู่: นิ้วเก่าจับนิ้วที่เพิ่งวางไม่ได้ ; นิ้วที่ลงหลังรายชื่อก่อนหน้าจับได้
    t.eq(C.unmatchedTouches([{ id: 1, x: 0, y: 0, old: true }], [{ x: 5, y: 0, fresh: true }]), [1], 'นิ้วเก่า × นิ้วที่เพิ่งวาง = ไม่ตรง')
    t.eq(C.unmatchedTouches([{ id: 1, x: 0, y: 0 }], [{ x: 5, y: 0, fresh: true }]), [], 'นิ้วที่เพิ่งลง × นิ้วที่เพิ่งวาง = ตรง')
  })

  t.test('isPrimary ผิดสเปกตอนวางนิ้วใหม่ (เช่น ยกนิ้วแล้ววางใหม่ระหว่างถ่าง) ไม่ทิ้งนิ้วจริงที่ยังถ่างอยู่', () => {
    const d = driver()
    d.down(1, 100, 325)
    d.down(2, 200, 325, { primary: true })
    t.eq(d.ids(), [1, 2], 'นิ้ว 1 ยังอยู่ (อยู่ในรายชื่อนิ้วจริง)')
    t.eq(d.s.gesture.kind, 'pinch', 'ถ่าง')
    d.up(2)
    d.down(3, 220, 325, { primary: true })
    t.eq(d.ids(), [1, 3], 'วางนิ้วใหม่ซ้ำ: ยังถ่างกับนิ้ว 1')
    const before = { ...d.vb }
    d.move(3, 340, 325) // ระยะ 120 → 240
    t.near(d.vb.w, before.w / 2, 1e-3, 'ซูมตามอัตราส่วนนิ้ว')
  })

  t.test('คำนวณมุมมองตอนเฟรม: touchmove ทิ้งนิ้วค้างก่อน → ไม่มีเฟรมที่ถ่างคู่กับนิ้วค้าง (เดิมซูมกระตุก)', () => {
    const setup = () => {
      const d = driver()
      d.down(1, 100, 325)
      d.down(2, 200, 325)
      d.move(2, 230, 325)
      d.lose(2) // pointerup + touchend หายทั้งคู่
      return d
    }
    // ตัวเดิม: pointermove ของนิ้ว 1 คำนวณทันที → ถ่างกับนิ้วค้าง (ระยะ 130 → 120 = ซูมออก ~8%) ก่อน touchmove มาทิ้ง
    const old = setup()
    const wOld = old.vb.w
    const r = C.movePointer(old.s, 1, 110, 325, R, LIM)
    t.ok(r.vb && Math.abs(r.vb.w - wOld) > 0.5, 'ยืนยันว่าสถานการณ์นี้ทำให้ตัวคำนวณทันทีซูมกระตุก')

    const d = setup()
    const before = { ...d.vb }
    d.move(1, 110, 325)
    t.eq(d.vb, before, 'เฟรมแรกหลังนิ้วค้าง: มุมมองไม่กระโดด')
    t.eq(d.ids(), [1], 'นิ้วค้างถูกทิ้ง')
    d.move(1, 140, 325)
    t.near(d.vb.x, before.x - 30 / pxAt(before), 1e-3, 'เลื่อนตามนิ้วพอดี')
    t.eq(d.vb.w, before.w, 'ไม่ซูม')
  })

  t.test('touchend/pointerup ที่ซ่อมทีหลัง: ไม่ทิ้งนิ้วที่ลงหลังรายชื่อนั้น ; รหัสนิ้วซ้ำ (นิ้วใหม่) ไม่ถูกทิ้ง', () => {
    const s = C.createCore()
    C.noteTouches(s, [])
    C.addPointer(s, { id: 1, type: 'touch', x: 100, y: 325, t: 0 }, VB0, R)
    C.addPointer(s, { id: 2, type: 'touch', x: 200, y: 325, t: 0 }, VB0, R)
    C.reconcileTouches(s, [{ x: 100, y: 325 }, { x: 200, y: 325 }], VB0, R)
    // นิ้ว 2 ยก: pointerup มาตามปกติ แล้ว touchend (เหลือนิ้ว 1)
    C.endPointer(s, 2, { t: 0, x: 200, y: 325, type: 'touch', cancelled: false, taps: true }, VB0, R)
    const v = C.noteTouches(s, [{ x: 100, y: 325 }])
    // ก่อนตัวซ่อมทำงาน นิ้ว 3 ลง (ไม่อยู่ในรายชื่อรุ่น v เพราะลงทีหลัง)
    t.eq(C.purgeOnDown(s, { primary: false, type: 'touch' }, VB0, R), [], 'นิ้ว 3 ลง: ไม่มีนิ้วค้าง')
    C.addPointer(s, { id: 3, type: 'touch', x: 220, y: 325, t: 0 }, VB0, R)
    t.eq(C.afterTouchEnd(s, [{ x: 100, y: 325 }], v, VB0, R), [], 'นิ้ว 3 ลงหลังรายชื่อ = ไม่ถูกทิ้ง')
    t.eq([...s.pointers.keys()].sort(), [1, 3], 'ถ่างด้วยนิ้ว 1 + 3')
    // นิ้ว 3 ยกแต่ pointerup หาย → touchend รุ่นถัดไปทิ้ง
    const v2 = C.noteTouches(s, [{ x: 100, y: 325 }])
    t.eq(C.afterTouchEnd(s, [{ x: 100, y: 325 }], v2, VB0, R), [3], 'pointerup หาย → ทิ้งหลัง touchend')

    const p = C.createCore()
    C.addPointer(p, { id: 5, type: 'touch', x: 10, y: 10, t: 0 }, VB0, R)
    const seq = p.pointers.get(5).seq
    C.endPointer(p, 5, { t: 0, x: 10, y: 10, type: 'touch', cancelled: false, taps: false }, VB0, R)
    C.addPointer(p, { id: 5, type: 'touch', x: 50, y: 50, t: 1 }, VB0, R)
    t.eq(C.afterPointerUp(p, 5, seq, VB0, R), [], 'รหัสเดิมแต่เป็นนิ้วใหม่ = ไม่ทิ้ง')
    t.eq(C.afterPointerUp(p, 5, p.pointers.get(5).seq, VB0, R), [5], 'นิ้วเดิมยังค้างหลังจบ pointerup = ทิ้ง')
    t.eq(p.gesture, null, 'ไม่มีท่าค้าง')
  })

  t.test('สองนิ้วลงพร้อมกัน (pointerdown ทั้งคู่ก่อน touchstart) = ถ่าง ไม่ทิ้งกันเอง', () => {
    const d = driver()
    d.down(1, 150, 325)
    d.up(1)
    d.down(2, 100, 325, { touch: false })
    d.down(3, 200, 325, { touch: false })
    t.eq(d.ids(), [2, 3], 'นิ้วแรกไม่ถูกทิ้งตอนนิ้วที่สองลง (รายชื่อล่าสุดเก่ากว่านิ้วแรก)')
    t.eq(d.s.gesture.kind, 'pinch', 'ถ่าง')
    t.eq(d.touchEv('start', [2, 3]), [], 'touchstart ที่ตามมามีครบสองนิ้ว')
  })

  t.test('pointercancel: ยกเลิกนิ้วหนึ่ง = ท่าต่อด้วยนิ้วที่เหลือไม่กระโดด ; ยกเลิกทั้งหมด = ไม่นับเป็นแตะ', () => {
    const d = driver()
    pinch(d, 1, 2, 150, 325, 100, 150, { lift: false })
    const mid = { ...d.vb }
    d.up(2, { cancelled: true })
    t.eq(d.s.gesture.kind, 'pan', 'เหลือนิ้วเดียว = เลื่อน')
    t.eq(d.vb, mid, 'มุมมองไม่กระโดด')
    t.eq(d.move(1, 76, 325).vb, null, 'ขยับนิ้วที่เหลือไม่ถึง 4px ยังนิ่ง')
    d.up(1, { cancelled: true })
    t.eq(d.ids(), [], 'รายการว่าง')
    // แตะแล้วถูกยกเลิกสองครั้ง ≠ แตะสองครั้ง
    const c = driver()
    c.down(1, 150, 325, { t: 0 }); c.up(1, { t: 50, cancelled: true })
    c.down(2, 150, 325, { t: 100 }); c.up(2, { t: 150, cancelled: true })
    t.eq(c.doubleTaps.length, 0, 'ไม่ซูม')
    t.eq(C.endPointer(c.s, 99, { t: 0, x: 0, y: 0, type: 'touch', cancelled: false, taps: true }, VB0, R).known, false, 'นิ้วที่ไม่รู้จัก = ไม่ทำอะไร')
    t.eq(C.dropPointers(c.s, [99], VB0, R), [], 'ทิ้งนิ้วที่ไม่รู้จัก = ไม่ทำอะไร')
  })

  t.test('สามนิ้ว: ถ่างด้วยสองนิ้วล่าสุด ; ยกทีละนิ้วไม่ค้าง', () => {
    const d = driver()
    d.down(11, 100, 325)
    d.down(12, 200, 325)
    d.down(13, 150, 200)
    const g = d.s.gesture
    t.eq([g.kind, g.a, g.b], ['pinch', 13, 12], 'คู่ถ่าง = สองนิ้วที่ลงล่าสุด')
    t.eq(d.move(11, 90, 330).vb, null, 'นิ้วที่ไม่อยู่ในคู่ขยับ = ไม่ซูม')
    t.ok(d.move(13, 150, 150).vb !== null, 'นิ้วในคู่ขยับ = ซูม')
    d.up(13)
    t.eq([d.s.gesture.kind, d.s.gesture.a, d.s.gesture.b], ['pinch', 12, 11], 'ยกนิ้วล่าสุด → ถ่างด้วยสองนิ้วที่เหลือ')
    d.up(12)
    t.eq([d.s.gesture.kind, d.s.gesture.id], ['pan', 11], 'เหลือนิ้วเดียว = เลื่อน')
    d.up(11)
    t.eq(d.s.gesture, null, 'ไม่มีท่าค้าง')
    t.eq(d.ids(), [], 'รายการว่าง')
  })

  t.test('เมาส์: ลากเลื่อนเหมือนเดิม ไม่นับแตะสองครั้ง ไม่ถ่างคู่กับนิ้วค้าง', () => {
    const d = driver()
    d.down(1, 150, 325, { type: 'mouse', t: 0 })
    drag(d, 1, 150, 325, -75, 0)
    t.near(d.vb.x, 10, 1e-6, 'ลากซ้าย 75px = มุมมองไปขวา 10 ม.')
    d.up(1, { t: 50 })
    d.down(1, 150, 325, { type: 'mouse', t: 100 })
    d.up(1, { t: 150 })
    d.down(1, 150, 325, { type: 'mouse', t: 200 })
    d.up(1, { t: 250 })
    t.eq(d.doubleTaps.length, 0, 'คลิกเมาส์ไม่ใช่แตะ (ดับเบิลคลิกจัดการแยก)')
    // เมาส์ค้าง (pointerup หาย) → คลิกถัดไป isPrimary ล้างของค้าง
    const k = driver()
    k.down(1, 150, 325, { type: 'mouse' })
    k.lose(1)
    k.down(2, 100, 325, { type: 'mouse' })
    t.eq(k.ids(), [2], 'เมาส์ค้างถูกล้างด้วย isPrimary')
    // นิ้วค้าง 1 ตัว แล้วใช้เมาส์ → เมาส์เลื่อน ไม่กลายเป็นถ่าง ; นิ้วค้างไม่ถูกล้างด้วยเมาส์ (isPrimary นับแยกชนิด)
    const m = driver()
    m.down(1, 100, 325)
    m.lose(1)
    m.down(2, 150, 325, { type: 'mouse' })
    t.eq([m.s.gesture.kind, m.s.gesture.id], ['pan', 2], 'เมาส์ = เลื่อน')
    t.eq(m.ids(), [1, 2], 'นิ้วค้างยังอยู่จนนิ้วถัดไปลง/รายชื่อนิ้วจริงมาถึง')
    const before = { ...m.vb }
    drag(m, 2, 150, 325, 0, 30)
    t.near(m.vb.y, before.y - 4, 1e-6, 'เลื่อนตามเมาส์')
    t.eq(m.vb.w, before.w, 'ไม่ซูม')
  })

  t.test('แตะสองครั้ง = ซูม ; ถ่างสั้นๆ สองครั้งไม่นับเป็นแตะสองครั้ง', () => {
    const d = driver()
    d.down(1, 150, 325, { t: 0 }); d.up(1, { t: 90 })
    d.down(2, 152, 327, { t: 200 }); d.up(2, { t: 280 })
    t.eq(d.doubleTaps, [{ x: 152, y: 327 }], 'แตะสองครั้ง')
    const p = driver()
    for (const t0 of [0, 200]) {
      p.down(1, 140, 325, { t: t0 })
      p.down(2, 160, 325, { t: t0 + 10 })
      p.up(2, { t: t0 + 60 })
      p.up(1, { t: t0 + 80 })
    }
    t.eq(p.doubleTaps.length, 0, 'สองนิ้วไม่ใช่แตะ')
  })

  t.test('ถ่างเลยขีดซูมสุดแล้วถ่างกลับ = ซูมออกทันที (ไม่มีช่วงนิ่งเหมือนค้าง)', () => {
    const d = driver()
    d.down(1, 100, 325)
    d.down(2, 200, 325)
    d.move(2, 1600, 325) // ระยะ 100 → 1500 = ขอซูม 15 เท่า เกินกว้างสุด 4 ม.
    t.eq(d.vb.w, 4, 'ชนขีดซูมสุด')
    d.move(2, 1400, 325) // ระยะ 1300 — ตัวเดิม: 40×100/1300 = 3.08 < 4 → ยังนิ่ง
    t.near(d.vb.w, (4 * 1500) / 1300, 2e-3, 'ถ่างกลับนิดเดียวก็ซูมออกแล้ว')
    const k = C.viewPointAt(d.vb, R, 750, 325)
    t.near(k.x, 20, 2e-3, 'จุดใต้กึ่งกลางนิ้วยังเป็นจุดเดิม (x)')
    t.near(k.y, 30, 2e-3, 'จุดใต้กึ่งกลางนิ้วยังเป็นจุดเดิม (y)')
  })

  t.test('ลากเลยขอบผังแล้วลากกลับ = เลื่อนกลับทันที', () => {
    const d = driver()
    d.down(1, 150, 325)
    drag(d, 1, 150, 325, 400, 0)
    t.eq(d.vb.x, -39, 'ชนขอบ (กึ่งกลางมุมมองห่างขอบผังได้ไม่เกินครึ่งมุมมอง − 1 ม.)')
    d.move(1, 520, 325) // ตัวเดิม: ยังเลยขอบอยู่ → นิ่ง
    t.near(d.vb.x, -35, 1e-6, 'ลากกลับ 30px = เลื่อนกลับ 4 ม. ทันที')
  })

  t.test('นิ้วนอกแผนที่ร่วมถ่าง: วางก่อนไม่เกิน 350ms และยังไม่ขยับ', () => {
    const s = C.createCore()
    C.noteOutsideDown(s, 50, 150, 640, 0)
    C.addPointer(s, { id: 51, type: 'touch', x: 150, y: 300, t: 120 }, VB0, R)
    t.eq(C.joinOutside(s, 120, VB0, R), [50], 'เข้าร่วม')
    t.eq(s.gesture.kind, 'pinch', 'เป็นท่าถ่าง')
    t.eq(s.multi, true, 'ไม่ใช่แตะ')
    const late = C.createCore()
    C.noteOutsideDown(late, 50, 150, 640, 0)
    C.addPointer(late, { id: 51, type: 'touch', x: 150, y: 300, t: 400 }, VB0, R)
    t.eq(C.joinOutside(late, 400, VB0, R), [], 'วางนานแล้ว (กำลังเลื่อนหน้า/แตะอย่างอื่น) = ไม่ร่วม')
    const moved = C.createCore()
    C.noteOutsideDown(moved, 50, 150, 640, 0)
    C.noteOutsideMove(moved, 50, 150, 600)
    C.addPointer(moved, { id: 51, type: 'touch', x: 150, y: 300, t: 100 }, VB0, R)
    t.eq(C.joinOutside(moved, 100, VB0, R), [], 'นิ้วนอกแผนที่ขยับไปแล้ว (เลื่อนหน้าอยู่) = ไม่ร่วม')
    const lifted = C.createCore()
    C.noteOutsideDown(lifted, 50, 150, 640, 0)
    C.noteOutsideUp(lifted, 50)
    C.addPointer(lifted, { id: 51, type: 'touch', x: 150, y: 300, t: 100 }, VB0, R)
    t.eq(C.joinOutside(lifted, 100, VB0, R), [], 'ยกไปแล้ว = ไม่ร่วม')
    // นิ้วที่ร่วมแล้วใช้ถ่างได้จริง
    const before = { ...s.gesture.startVb }
    C.movePointer(s, 50, 150, 700, R, LIM)
    const r = C.movePointer(s, 51, 150, 240, R, LIM)
    t.near(r.vb.w, before.w * (340 / 460), 1e-3, 'ถ่างออก = ซูมเข้าตามอัตราส่วนนิ้ว')
    // นิ้วที่ร่วมแล้วอยู่ในรายชื่อนิ้วจริง → ไม่ถูกทิ้ง ; ยกแล้ว touchend ไม่มีมัน = ทิ้ง
    t.eq(C.reconcileTouches(s, [{ x: 150, y: 700 }, { x: 150, y: 240 }], VB0, R), [], 'นิ้วนอกแผนที่ที่ร่วมแล้วไม่ถูกทิ้ง')
  })

  t.test('นิ้วนอกแผนที่ที่ร่วมท่า: นิ้วบนแผนที่ถูกทิ้ง (ค้าง) จนเหลือแต่นิ้วนอกแผนที่ = ทิ้งด้วย ; ปล่อยนิ้วบนแผนที่ตามปกติ = เลื่อนต่อได้เหมือนเดิม', () => {
    // นิ้ว 1 บนแผนที่ค้าง (เหตุการณ์ปล่อยหายทั้งหมด — รายชื่อล่าสุดยังมีมัน) → นิ้ว 2 ลงนอกแผนที่ (pointerdown มาก่อน touchstart) ร่วมถ่างกับนิ้วค้าง
    const s = C.createCore()
    C.noteTouches(s, [{ x: 150, y: 325 }], 0)
    C.addPointer(s, { id: 1, type: 'touch', x: 150, y: 325, t: 0 }, VB0, R)
    C.noteTouches(s, [{ x: 170, y: 325 }], 16)
    C.notePointer(s, 1, 170, 325, 16)
    t.eq(C.purgeOnDown(s, { primary: true, type: 'touch' }, VB0, R), [], 'ตอน pointerdown ของนิ้วใหม่ รายชื่อล่าสุดยังมีนิ้วค้าง')
    C.addPointer(s, { id: 2, type: 'touch', x: 150, y: 640, t: 900, outside: true }, VB0, R)
    t.eq([s.gesture.kind, s.pointers.get(2).out], ['pinch', true], 'ร่วมถ่างกับนิ้วค้าง (ติดป้ายนิ้วนอกแผนที่)')
    t.eq(C.healTouches(s, [{ x: 150, y: 640, fresh: true }], VB0, R, 900), { dropped: [1, 2], restarted: [] },
      'touchstart: ทิ้งนิ้วค้าง + นิ้วนอกแผนที่ที่เหลือ (ไม่เริ่มท่าใหม่จากนิ้วนอกแผนที่ — เดิม restarted [2] แล้วเลื่อนแผนที่)')
    t.eq([s.pointers.size, s.gesture, s.dirty], [0, null, false], 'ไม่มีท่าค้าง')
    // afterTouchEnd / dropPointers ทางอื่นก็ทิ้งนิ้วนอกแผนที่ที่เหลือเหมือนกัน ; นิ้วที่ joinOutside ดึงเข้ามาก็ติดป้าย
    const j = C.createCore()
    C.noteOutsideDown(j, 50, 150, 640, 0)
    C.addPointer(j, { id: 51, type: 'touch', x: 150, y: 300, t: 120 }, VB0, R)
    t.eq(C.joinOutside(j, 120, VB0, R), [50], 'เข้าร่วม')
    t.eq([j.pointers.get(50).out, j.pointers.get(51).out], [true, undefined], 'นิ้วที่ joinOutside ดึงเข้ามาติดป้าย ; นิ้วบนแผนที่ไม่ติด')
    t.eq(C.afterTouchEnd(j, [{ x: 150, y: 640 }], 5, VB0, R), [51, 50], 'นิ้วบนแผนที่ไม่อยู่ในรายชื่อ (ค้าง) → ทิ้งพร้อมนิ้วนอกแผนที่')
    t.eq(j.gesture, null, 'ไม่มีท่า')
    // ยังมีนิ้วบนแผนที่อีกนิ้ว = นิ้วนอกแผนที่อยู่ต่อ (ถ่างกับนิ้วที่เหลือ)
    const k = C.createCore()
    C.addPointer(k, { id: 1, type: 'touch', x: 100, y: 300, t: 0 }, VB0, R)
    C.addPointer(k, { id: 2, type: 'touch', x: 200, y: 300, t: 0 }, VB0, R)
    C.addPointer(k, { id: 3, type: 'touch', x: 150, y: 640, t: 10, outside: true }, VB0, R)
    t.eq(C.dropPointers(k, [1], VB0, R), [1], 'ทิ้งเฉพาะนิ้วค้าง')
    t.eq([k.gesture.kind, [...k.pointers.keys()].sort()], ['pinch', [2, 3]], 'ถ่างต่อด้วยนิ้วบนแผนที่ + นิ้วนอกแผนที่')
    // ปล่อยนิ้วบนแผนที่ตามปกติ (endPointer) = นิ้วนอกแผนที่ที่ถ่างอยู่เลื่อนต่อได้ (พฤติกรรมเดิม ไม่เปลี่ยน)
    const n = C.createCore()
    C.addPointer(n, { id: 1, type: 'touch', x: 150, y: 300, t: 0 }, VB0, R)
    C.addPointer(n, { id: 2, type: 'touch', x: 150, y: 640, t: 10, outside: true }, VB0, R)
    t.eq(C.endPointer(n, 1, { t: 400, x: 150, y: 300, type: 'touch', cancelled: false, taps: true }, VB0, R).known, true, 'ปล่อยนิ้วบนแผนที่')
    t.eq([[...n.pointers.keys()], n.gesture.kind], [[2], 'pan'], 'นิ้วนอกแผนที่เลื่อนต่อ')
  })

  t.test('ช่วงที่วาดรายละเอียด / คงค่าระหว่างแตะ / นิ้วนิ่ง (ฟังก์ชันล้วน)', () => {
    t.eq(C.visibleViewBox({ x: 0, y: 0, w: 40, h: 40 }, SIZE), { x: 0, y: -10, w: 40, h: 60 }, 'meet: เห็นสูงกว่ากรอบ')
    t.eq(C.cullBoxFor(VB0, { w: 0, h: 0 }), null, 'ยังไม่รู้ขนาดจอ = วาดทุกชิ้น')
    t.eq(C.cullBoxFor(VB0, SIZE), { x: -40, y: -60, w: 120, h: 180 }, 'ขยายด้านละ 1 จอ')
    t.eq(C.cullBoxFor(VB0, SIZE, 0), VB0, 'margin 0 = ส่วนที่เห็นพอดี')
    t.ok(C.boxesOverlap({ x: 0, y: 0, w: 1, h: 1 }, { x: 1, y: 1, w: 1, h: 1 }), 'ชิดมุมพอดี = ทับ')
    t.ok(!C.boxesOverlap({ x: 0, y: 0, w: 1, h: 1 }, { x: 1.01, y: 0, w: 1, h: 1 }), 'ห่างกัน = ไม่ทับ')
    t.ok(C.boxesOverlap({ x: -5, y: -5, w: 50, h: 50 }, { x: 1, y: 1, w: 1, h: 1 }), 'ครอบทั้งกล่อง = ทับ')
    t.eq(C.freezeView('ก่อน', 'ตอนนี้', false, false), 'ตอนนี้', 'ไม่แตะ = ค่าตอนนี้')
    t.eq(C.freezeView('ก่อน', 'ตอนนี้', true, false), 'ก่อน', 'แตะและขยับ = ค่าเดิม')
    t.eq(C.freezeView('ก่อน', 'ตอนนี้', true, true), 'ตอนนี้', 'แตะแต่นิ่งครบ = ค่าตอนนี้')
    const b = { x: 10, y: 10, w: 20, h: 30 }
    t.ok(!C.settleMoved(b, { ...b, x: 10 + 1 / 15 }, SIZE), 'เลื่อน 1px = นิ่ง (นิ้วสั่น)')
    t.ok(C.settleMoved(b, { ...b, x: 10 + 3 / 15 }, SIZE), 'เลื่อน 3px = ขยับ')
    t.ok(!C.settleMoved(b, { ...b, w: 20.1, h: 30.15 }, SIZE), 'ซูม 0.5% = นิ่ง')
    t.ok(C.settleMoved(b, { ...b, w: 20.4, h: 30.6 }, SIZE), 'ซูม 2% = ขยับ')
  })

  t.test('จับคู่นิ้วที่เก็บกับนิ้วจริง: ใกล้สุดก่อน · ไกลเกิน 96px = ไม่ใช่นิ้วเดียวกัน · ระยะเท่ากัน = นิ้วล่าสุดได้ก่อน', () => {
    t.eq(C.unmatchedTouches([{ id: 1, x: 0, y: 0 }], [{ x: 96, y: 0 }]), [], '96px = ยังนับว่าตรง')
    t.eq(C.unmatchedTouches([{ id: 1, x: 0, y: 0 }], [{ x: 97, y: 0 }]), [1], '97px = ไม่ตรง')
    t.eq(C.unmatchedTouches([{ id: 1, x: 0, y: 0 }, { id: 2, x: 10, y: 0 }], [{ x: 9, y: 0 }]), [1], 'นิ้วจริงหนึ่งนิ้วจับคู่ได้ตัวเดียว (ตัวที่ใกล้)')
    t.eq(C.unmatchedTouches([{ id: 1, x: 0, y: 0, seq: 1 }, { id: 2, x: 0, y: 0, seq: 2 }], [{ x: 5, y: 0 }]), [1], 'ตำแหน่งเดียวกัน = นิ้วที่ลงล่าสุดได้คู่')
    t.eq(C.unmatchedTouches([{ id: 1, x: 0, y: 0 }], [{ x: 500, y: 500 }, { x: 1, y: 1 }]), [], 'นิ้วจริงมากกว่า = ไม่ทิ้ง')
    t.eq(C.unmatchedTouches([{ id: 1, x: 0, y: 0 }, { id: 2, x: 50, y: 50 }], []), [1, 2], 'ไม่มีนิ้วบนจอ = ทิ้งทั้งหมด')
    // นิ้วที่ลงหลังรายชื่อล่าสุด (ver ไม่น้อยกว่ารุ่น) ไม่ถูกตัดสินด้วยรายชื่อนั้น
    const s = C.createCore()
    const v = C.noteTouches(s, [])
    C.addPointer(s, { id: 1, type: 'touch', x: 0, y: 0, t: 0 }, VB0, R)
    t.eq(C.staleTouches(s, [], v), [], 'นิ้วที่ลงหลังรายชื่อ = ยังตัดสินไม่ได้')
    t.eq(C.staleTouches(s, [], v + 1), [1], 'รายชื่อรุ่นหลังไม่มีนิ้วนี้ = ค้าง')
  })

  t.test('touchstart ทิ้งนิ้วค้างแล้วเหลือแค่นิ้วที่เพิ่งวาง = เริ่มท่าใหม่ (restarted) ; touchesAhead ; dropIdle', () => {
    const s = C.createCore()
    C.noteTouches(s, [{ x: 150, y: 325 }], 0)
    C.addPointer(s, { id: 1, type: 'touch', x: 150, y: 325, t: 0 }, VB0, R)
    C.addPointer(s, { id: 2, type: 'touch', x: 60, y: 200, t: 500 }, VB0, R)
    t.eq(s.multi, true, 'ตอน pointerdown นิ้วค้างทำให้นับเป็นสองนิ้ว')
    const res = C.healTouches(s, [{ x: 60, y: 200, fresh: true }], VB0, R, 500)
    t.eq(res, { dropped: [1], restarted: [2] }, 'ทิ้งนิ้วค้าง → นิ้วใหม่เริ่มท่าใหม่')
    t.eq([s.multi, s.downAt], [false, { t: 500, x: 60, y: 200 }], 'นับแตะใหม่จากนิ้วนี้')
    t.eq(C.healTouches(s, [{ x: 61, y: 200 }], VB0, R, 520), { dropped: [], restarted: [] }, 'ไม่มีอะไรทิ้ง = ไม่เริ่มใหม่')
    // นิ้วจริงที่ลงไว้ก่อน + นิ้วค้าง + นิ้วใหม่ → ทิ้งนิ้วค้างแต่ยังเป็นท่าเดิม (นิ้วที่ลงก่อนไม่ใช่ "นิ้วที่เพิ่งวาง")
    const k = C.createCore()
    C.noteTouches(k, [{ x: 100, y: 300 }, { x: 200, y: 300 }], 0)
    C.addPointer(k, { id: 1, type: 'touch', x: 100, y: 300, t: 0 }, VB0, R)
    C.addPointer(k, { id: 2, type: 'touch', x: 200, y: 300, t: 0 }, VB0, R)
    C.noteTouches(k, [{ x: 100, y: 300 }, { x: 200, y: 300 }], 10)
    C.addPointer(k, { id: 3, type: 'touch', x: 250, y: 400, t: 20 }, VB0, R)
    t.eq(C.healTouches(k, [{ x: 100, y: 300 }, { x: 250, y: 400, fresh: true }], VB0, R, 20), { dropped: [2], restarted: [] }, 'มีนิ้วเก่าอยู่ = ไม่เริ่มใหม่')
    t.eq(k.multi, true, 'ยังเป็นท่าหลายนิ้ว')

    const a = C.createCore()
    C.addPointer(a, { id: 1, type: 'touch', x: 100, y: 300, t: 100 }, VB0, R)
    t.eq(C.touchesAhead(a, 100), false, 'pointer event เวลาเดียวกับ touchmove = ตำแหน่งเป็นของเฟรมนี้แล้ว')
    t.eq(C.touchesAhead(a, 116), true, 'touchmove มาก่อน pointermove ของเฟรมนี้')
    C.notePointer(a, 1, 120, 300, 116)
    t.eq(C.touchesAhead(a, 116), false, 'pointermove มาแล้ว')
    t.eq(C.touchesAhead(a, NaN), false, 'ไม่รู้เวลา = ตัดสินทันที')
    t.eq(C.touchesAhead(C.createCore(), 116), false, 'ไม่มีนิ้วที่เก็บไว้')

    const d = C.createCore()
    C.addPointer(d, { id: 7, type: 'pen', x: 100, y: 300, t: 0 }, VB0, R)
    C.addPointer(d, { id: 1, type: 'touch', x: 150, y: 300, t: 1000 }, VB0, R)
    t.eq(C.dropIdle(d, 'touch', 1500, VB0, R), [], 'ปากกาเงียบ 1.5 วินาที = ยังไม่ทิ้ง')
    t.eq(C.dropIdle(d, 'touch', 2000, VB0, R), [7], 'ปากกาเงียบ 2 วินาที แล้วนิ้วลง = ทิ้ง')
    t.eq(C.dropIdle(d, 'mouse', 2900, VB0, R), [], 'นิ้วเพิ่งเงียบ 1.9 วินาที = ยังไม่ทิ้ง')
    C.noteTouches(d, [{ x: 150, y: 300 }], 2500)
    t.eq(C.dropIdle(d, 'mouse', 4000, VB0, R), [], 'มี TouchEvent เมื่อ 1.5 วินาทีก่อน = นิ้วยังไม่เงียบ')
    t.eq(C.dropIdle(d, 'mouse', 4500, VB0, R), [1], 'เงียบครบ 2 วินาที = ทิ้ง')
    t.eq(C.dropIdle(d, 'mouse', NaN, VB0, R), [], 'ไม่รู้เวลา = ไม่ทิ้ง')
  })

  t.test('TouchEvent มาก่อน pointer event + ลากเร็ว ≥ 60px ต่อเหตุการณ์: นิ้วจริงไม่ถูกทิ้ง (เดิมถูกทิ้ง → เลื่อน/ถ่างหยุด)', () => {
    for (const touchFirst of [false, true]) {
      const tag = touchFirst ? 'TouchEvent ก่อน' : 'pointer ก่อน'
      const d = driver({ touchFirst })
      d.down(1, 20, 325)
      for (let i = 1; i <= 3; i++) d.move(1, 20 + 70 * i, 325)
      t.eq(d.ids(), [1], `${tag}: นิ้วยังอยู่`)
      t.near(d.vb.x, -28, 1e-6, `${tag}: เลื่อนตามนิ้วพอดี (210px = 28 ม.)`)
      // สองนิ้วถ่างพร้อมเลื่อน 70px ต่อเหตุการณ์ (จับคู่ใกล้สุดแบบเดิมสลับนิ้ว แล้วทิ้งนิ้วจริง)
      const p = driver({ touchFirst })
      p.down(1, 60, 325)
      p.down(2, 160, 325)
      for (let i = 1; i <= 3; i++) {
        p.move(1, 60 + 60 * i, 325, { frame: false })
        p.move(2, 160 + 80 * i, 325)
      }
      t.eq(p.ids(), [1, 2], `${tag}: สองนิ้วยังอยู่`)
      t.near(p.vb.w, 40 * 100 / 160, 1e-3, `${tag}: ซูมตามอัตราส่วนนิ้ว (100 → 160)`)
    }
  })

  // 07/12/2569: เบราว์เซอร์ส่ง TouchEvent แยก 1 ตัวต่อชิ้นที่นิ้วแตะ (เวลาเดียวกัน) — เดิมนับรุ่นทุกตัว นิ้วที่เพิ่งวางกลายเป็น "นิ้วเก่า" ในตัวที่สอง → ถูกทิ้ง
  t.test('รุ่นของรายชื่อนับต่อรายงานนิ้ว: TouchEvent เวลาเดียวกัน = รุ่นเดียว ; fresh รวมเฉพาะรายชื่อที่ตรงกันทุกนิ้ว ; ไม่รู้เวลา = นับทุกตัว', () => {
    const s = C.createCore()
    const a = { x: 150, y: 300 }, b = { x: 150, y: 640 }
    const v1 = C.noteTouches(s, [{ ...a, fresh: true }, b], 100)
    t.eq(C.noteTouches(s, [a, { ...b, fresh: true }], 100), v1, 'เวลาเดียวกัน = รุ่นเดียวกัน')
    t.eq(s.snap.touches, [{ ...a, fresh: true }, { ...b, fresh: true }], 'นิ้วที่เพิ่งวางของทั้งรายงานรวมกัน')
    t.eq(C.noteTouches(s, [a, b], 116), v1 + 1, 'เวลาใหม่ = รุ่นถัดไป')
    t.eq(s.snap.touches, [a, b], 'รายงานใหม่ไม่พก fresh ของรายงานก่อน')
    // รายงานเดียวกัน = เวลาเท่ากัน "และ" รายชื่อตรงกันทุกนิ้ว — เวลาค้าง/ปัดหยาบ (รายชื่อเปลี่ยน) ต้องนับรุ่นใหม่ ไม่งั้นนิ้วค้างไม่ถูกล้าง
    t.eq(C.noteTouches(s, [a, { x: 151.5, y: 640 }], 116), v1 + 2, 'เวลาเดียวกันแต่ตำแหน่งไม่ตรง = รุ่นใหม่')
    t.eq(C.noteTouches(s, [{ ...a, fresh: true }], 116), v1 + 3, 'จำนวนนิ้วไม่ตรง = รุ่นใหม่')
    t.eq(C.noteTouches(s, [a], 116), v1 + 3, 'เวลา + รายชื่อตรงกัน = รุ่นเดียวกัน')
    t.eq(s.snap.touches, [{ ...a, fresh: true }], 'รายชื่อตรงกัน → รวม fresh')
    t.eq(C.noteTouches(s, [{ x: 152, y: 300 }], 116), v1 + 4, 'ห่างเกิน 1px = รุ่นใหม่')
    t.eq(s.snap.touches, [{ x: 152, y: 300 }], 'ไม่ตรง = ไม่รวม fresh')
    const z = C.createCore()
    t.eq([C.noteTouches(z, [a], 0), C.noteTouches(z, [a, b], 0), C.noteTouches(z, [b], 0), C.noteTouches(z, [b], 0)], [1, 2, 3, 3],
      'เวลาค้างที่ 0: รุ่นขึ้นทุกครั้งที่รายชื่อเปลี่ยน')
    const n = C.createCore()
    t.eq([C.noteTouches(n, [a]), C.noteTouches(n, [a]), C.noteTouches(n, [a], NaN)], [1, 2, 3], 'ไม่รู้เวลา = นับทุกตัวแบบเดิม')

    // นิ้วบนแผนที่ (1) + นิ้วนอกแผนที่ (2) ลงในรายงานเดียวกัน: pointerdown ทั้งคู่ → touchstart แยกต่อชิ้น
    for (const changed of ['own', 'all']) {
      const k = C.createCore()
      C.noteTouches(k, [], 50)
      C.addPointer(k, { id: 1, type: 'touch', x: a.x, y: a.y, t: 100 }, VB0, R)
      C.addPointer(k, { id: 2, type: 'touch', x: b.x, y: b.y, t: 100, outside: true }, VB0, R)
      const first = changed === 'all' ? [{ ...a, fresh: true }, { ...b, fresh: true }] : [{ ...a, fresh: true }, b]
      const second = changed === 'all' ? first : [a, { ...b, fresh: true }]
      t.eq(C.healTouches(k, first, VB0, R, 100), { dropped: [], restarted: [] }, `${changed}: touchstart ตัวแรก`)
      t.eq(C.healTouches(k, second, VB0, R, 100), { dropped: [], restarted: [] }, `${changed}: touchstart ตัวที่สอง ไม่ทิ้งนิ้วจริง (เดิมทิ้งนิ้ว 2)`)
      t.eq([[...k.pointers.keys()], k.gesture.kind], [[1, 2], 'pinch'], `${changed}: ยังถ่างสองนิ้ว`)
    }

    // นิ้วค้างเก่า (9) อยู่ใกล้จุดที่นิ้วใหม่ลง → ยังถูกทิ้งในรายงานแยกต่อชิ้น (นิ้วเก่าจับคู่นิ้วที่เพิ่งวางไม่ได้)
    const g = C.createCore()
    C.noteTouches(g, [a], 0)
    C.addPointer(g, { id: 9, type: 'touch', x: a.x, y: a.y, t: 0 }, VB0, R)
    C.noteTouches(g, [a], 16) // นิ้ว 9 ยังอยู่ แล้วเหตุการณ์ปล่อยหายทั้งหมด
    C.addPointer(g, { id: 1, type: 'touch', x: a.x + 10, y: a.y, t: 500 }, VB0, R)
    C.addPointer(g, { id: 2, type: 'touch', x: b.x, y: b.y, t: 500, outside: true }, VB0, R)
    const h1 = C.healTouches(g, [{ x: a.x + 10, y: a.y, fresh: true }, b], VB0, R, 500)
    const h2 = C.healTouches(g, [{ x: a.x + 10, y: a.y }, { ...b, fresh: true }], VB0, R, 500)
    t.eq([...h1.dropped, ...h2.dropped], [9], 'ทิ้งเฉพาะนิ้วค้าง')
    t.eq([[...g.pointers.keys()].sort(), g.gesture.kind], [[1, 2], 'pinch'], 'ถ่างด้วยนิ้วจริงสองนิ้ว')

    // ยกนิ้ว 1 + วางนิ้ว 3 ในรายงานเดียวกัน (touchend + touchstart เวลาเดียวกัน ทั้งสองลำดับ)
    for (const endLast of [false, true]) {
      const tag = endLast ? 'touchstart ก่อน' : 'touchend ก่อน'
      const l = C.createCore()
      C.noteTouches(l, [], 0)
      C.addPointer(l, { id: 1, type: 'touch', x: 100, y: 300, t: 10 }, VB0, R)
      C.addPointer(l, { id: 2, type: 'touch', x: 200, y: 300, t: 10 }, VB0, R)
      C.noteTouches(l, [{ x: 100, y: 300 }, { x: 200, y: 300 }], 10)
      C.endPointer(l, 1, { t: 200, x: 100, y: 300, type: 'touch', cancelled: false, taps: false }, VB0, R)
      C.addPointer(l, { id: 3, type: 'touch', x: 120, y: 400, t: 200 }, VB0, R)
      const list = [{ x: 200, y: 300 }, { x: 120, y: 400 }]
      const later = []
      const end = () => { const v = C.noteTouches(l, list, 200); later.push(() => C.afterTouchEnd(l, list, v, VB0, R)) }
      const start = () => C.healTouches(l, [list[0], { ...list[1], fresh: true }], VB0, R, 200).dropped
      const dropped = []
      if (endLast) { dropped.push(...start()); end() } else { end(); dropped.push(...start()) }
      for (const f of later) dropped.push(...f())
      t.eq(dropped, [], `${tag}: ไม่ทิ้งนิ้วที่เพิ่งวาง (เดิม touchend ก่อน = ทิ้งนิ้ว 3)`)
      t.eq([[...l.pointers.keys()].sort(), l.gesture.kind], [[2, 3], 'pinch'], `${tag}: ถ่างด้วยนิ้ว 2 + 3`)
    }
  })

  // ---------- usePanZoom จริง (React/DOM ปลอม) ----------
  installTsxHooks()
  H.installHookHarness()
  const { default: usePanZoom } = await import(`${pathToFileURL(path.join(t.repo, 'components/seating/map/usePanZoom.ts')).href}?harness`)

  /**
   * ตัวขับนิ้ว/เมาส์/ปากกาแบบเบราว์เซอร์ (Chrome/iOS: pointer event ก่อน TouchEvent ; touchFirst = กลับกัน) บน <svg> ปลอม
   *   on() = ตัวจัดการของ <svg> ตอนนี้ (bind ของ usePanZoom หรือ svgProps ของตัวแก้ผัง) ; หลังทุกเหตุการณ์ส่ง lostpointercapture ที่ค้างคิว
   *   ขยับ: pointermove/touchmove เวลาเดียวกัน → เฟรม (rAF) → setTimeout 0 (ลำดับแบบ Chrome ; timersFirst = ตัวจับเวลาก่อนเฟรม)
   *   ปล่อย: pointerup → (ถึง <svg> = ปล่อยการจับเอง) → touchend → setTimeout 0
   */
  function rig(dom, svg, m, on, after = () => {}) {
    const fingers = new Map()
    let ts = 1000
    const list = () => [...fingers.entries()].filter(([, p]) => p.type === 'touch').map(([id, p]) => ({ identifier: id, clientX: p.x, clientY: p.y }))
    const ev = (id, type, x, y, extra = {}) => ({
      pointerId: id, pointerType: type, button: 0, buttons: 1, isPrimary: [...fingers.values()].filter(p => p.type === type).length <= 1,
      clientX: x, clientY: y, timeStamp: ts, target: svg.child, currentTarget: svg, shiftKey: false, ctrlKey: false, metaKey: false, altKey: false,
      ...extra,
    })
    const sync = () => {
      m.flush()
      for (let n = 0; n < 10; n++) {
        const lost = svg.takeLost()
        if (lost.length === 0) break
        for (const id of lost) { on().onLostPointerCapture({ pointerId: id, target: svg, currentTarget: svg, type: 'lostpointercapture' }); m.flush() }
      }
      after()
    }
    const f = {
      m, svg, dom,
      get r() { return m.result },
      get now() { return ts },
      down(id, x, y, { type = 'touch', touch = true, touchFirst = false, target = svg.child, ...extra } = {}) {
        ts += 16
        fingers.set(id, { x, y, type })
        const e = ev(id, type, x, y, { target, ...extra })
        const tstart = () => {
          if (!touch || type !== 'touch') return
          dom.emit('touchstart', { touches: list(), changedTouches: list().filter(q => q.identifier === id), timeStamp: ts })
          sync()
        }
        if (touchFirst) tstart()
        dom.emit('pointerdown', e)
        if (svg.contains(target)) on().onPointerDown(e)
        sync()
        if (!touchFirst) tstart()
      },
      move(id, x, y, { touch = true, frame = true, touchFirst = false, timersFirst = false, target = svg.child } = {}) {
        ts += 16
        const p = fingers.get(id)
        p.x = x
        p.y = y
        const e = ev(id, p.type, x, y, { target })
        const tmove = () => {
          if (!touch || p.type !== 'touch') return
          dom.emit('touchmove', { touches: list(), timeStamp: ts })
          sync()
        }
        if (touchFirst) tmove()
        dom.emit('pointermove', e)
        if (svg.contains(target) || svg.captured.has(id)) on().onPointerMove(e)
        sync()
        if (!touchFirst) tmove()
        const fr = () => { if (frame) { dom.frame(); sync() } }
        if (!timersFirst) fr()
        dom.tick(0)
        sync()
        if (timersFirst) fr()
      },
      /** หลายนิ้วขยับในเฟรมเดียว: pointermove ทีละนิ้ว + touchmove เดียวที่มีทุกนิ้ว (touchFirst = touchmove มาก่อน) */
      moveMany(moves, { touchFirst = false, timersFirst = false } = {}) {
        ts += 16
        for (const [id, x, y] of moves) { const p = fingers.get(id); p.x = x; p.y = y }
        const tmove = () => { dom.emit('touchmove', { touches: list(), timeStamp: ts }); sync() }
        if (touchFirst) tmove()
        for (const [id, x, y] of moves) {
          const e = ev(id, 'touch', x, y)
          dom.emit('pointermove', e)
          on().onPointerMove(e)
          sync()
        }
        if (!touchFirst) tmove()
        if (!timersFirst) { dom.frame(); sync() }
        dom.tick(0)
        sync()
        if (timersFirst) { dom.frame(); sync() }
      },
      /**
       * หลายนิ้วเปลี่ยนใน "รายงานนิ้ว" เดียวของเครื่อง (เวลาเดียวกัน): pointerup ของ ups → pointerdown ของ downs ทีละนิ้ว → TouchEvent
       *   split = แยก TouchEvent 1 ตัวต่อชิ้นที่นิ้วแตะ แบบ Chrome/Safari (เวลาเดียวกันทุกตัว) ; false = ตัวเดียวรวม
       *   changed = 'own' (changedTouches เฉพาะนิ้วของชิ้นนั้น) | 'all' (ทุกนิ้วที่เปลี่ยนในรายงาน)
       *   endLast = touchstart มาก่อน touchend (ค่าเริ่มต้น touchend ก่อน)
       *   downs = [[id, x, y, target?]] ; ups = [id] (ยกนิ้วนั้นในรายงานเดียวกัน)
       */
      report(downs, { ups = [], split = true, changed = 'own', endLast = false } = {}) {
        ts += 16
        const lifted = ups.map(id => { const p = fingers.get(id); fingers.delete(id); return [id, p] })
        for (const [id, p] of lifted) {
          const target = p.target ?? svg.child
          const e = { ...ev(id, 'touch', p.x, p.y, { buttons: 0, target }), isPrimary: true }
          dom.emit('pointerup', e)
          if (svg.contains(target) || svg.captured.has(id)) { on().onPointerUp(e); svg.implicitRelease(id) }
          sync()
        }
        for (const [id, x, y, target = svg.child] of downs) {
          fingers.set(id, { x, y, type: 'touch', target })
          const e = ev(id, 'touch', x, y, { target })
          dom.emit('pointerdown', e)
          if (svg.contains(target)) on().onPointerDown(e)
          sync()
        }
        const fire = (kind, group) => {
          if (group.length === 0) return
          const all = group.map(([id, x, y]) => ({ identifier: id, clientX: x, clientY: y }))
          const targets = split ? [...new Set(group.map(g => g[3]))] : [null]
          for (const tg of targets) {
            const own = split ? all.filter((_, i) => group[i][3] === tg) : all
            dom.emit(kind, { touches: list(), changedTouches: changed === 'all' ? all : own, timeStamp: ts, target: tg ?? svg.child })
            sync()
          }
        }
        const ends = () => fire('touchend', lifted.map(([id, p]) => [id, p.x, p.y, p.target ?? svg.child]))
        const starts = () => fire('touchstart', downs.map(([id, x, y, target = svg.child]) => [id, x, y, target]))
        if (endLast) { starts(); ends() } else { ends(); starts() }
        dom.tick(0)
        sync()
      },
      /** เมาส์/ปากกาขยับโดยไม่กดปุ่ม (ลอยผ่าน) */
      hover(id, x, y, { type = 'mouse', target = svg.child } = {}) {
        ts += 16
        const e = { ...ev(id, type, x, y, { target }), buttons: 0, isPrimary: true }
        dom.emit('pointermove', e)
        if (svg.contains(target)) on().onPointerMove(e)
        sync()
      },
      up(id, { svgGets = true, windowGets = true, touch = true, target = svg.child, cancelled = false } = {}) {
        ts += 16
        const p = fingers.get(id)
        fingers.delete(id)
        const e = { ...ev(id, p.type, p.x, p.y, { buttons: 0, target }), isPrimary: true }
        if (windowGets) dom.emit(cancelled ? 'pointercancel' : 'pointerup', e)
        if (svgGets && (svg.contains(target) || svg.captured.has(id))) {
          on()[cancelled ? 'onPointerCancel' : 'onPointerUp'](e)
          svg.implicitRelease(id)
        }
        sync()
        if (touch && p.type === 'touch') { dom.emit(cancelled ? 'touchcancel' : 'touchend', { touches: list(), timeStamp: ts }); sync() }
        dom.tick(0)
        sync()
      },
      /** คลิกที่เบราว์เซอร์ส่งหลังแตะ — คืน true ถ้าถูกกันไว้ (onClickCapture หยุดไว้) */
      click() {
        let stopped = false
        on().onClickCapture({ stopPropagation() { stopped = true }, preventDefault() {} })
        sync()
        return stopped
      },
      wheel() { ts += 16; dom.emit('wheel', { timeStamp: ts, target: svg.child }); sync() },
      /** ยกนิ้ว/ปล่อยปุ่มจริง แต่เหตุการณ์ปล่อยไม่มาถึงเลย (pointerup, touchend, lostpointercapture) */
      lose(id) { fingers.delete(id) },
      tick(ms) { dom.tick(ms); sync() },
      /** เวลาผ่านไป ms (ทั้งเวลาของเหตุการณ์และตัวจับเวลา) */
      wait(ms) { ts += ms; dom.tick(ms); sync() },
    }
    return f
  }

  /** รัน usePanZoom บน <svg> ปลอม 300×450 ที่ (0,100) แล้วให้ fn ขับนิ้ว */
  function withHook(opts, fn) {
    return H.withDom(async dom => {
      const svg = new H.FakeSvg(R)
      const m = H.mountHook(usePanZoom, { content: LIM.content, pad: 0, minWidth: 4, maxWidth: 180, initial: VB0, wheel: 'none', ...opts })
      m.result.bind.ref(svg)
      m.flush()
      const f = rig(dom, svg, m, () => m.result.bind)
      try {
        return await fn(f)
      } finally {
        m.unmount()
      }
    })
  }
  const q = px => C.quantizeDetail(px)

  t.test('usePanZoom: ต่อตัวฟังที่ window ครบ ; ถอดออกเมื่อเลิกใช้', async () => {
    let dom
    await withHook({}, async f => {
      dom = f.dom
      for (const ev of ['pointerdown', 'pointermove', 'pointerup', 'pointercancel', 'touchstart', 'touchmove', 'touchend', 'touchcancel']) {
        t.eq(f.dom.count(ev), 1, `ฟัง ${ev}`)
      }
      t.eq(f.r.pxPerM, 7.5, 'พิกเซลต่อเมตร')
      t.eq(f.r.detail, q(7.5), 'ระดับรายละเอียด')
      t.eq(f.r.cullBox, C.cullBoxFor(VB0, SIZE), 'ช่วงที่วาดรายละเอียด')
    })
    t.eq(dom.count('touchstart') + dom.count('pointerup'), 0, 'ถอดตัวฟังแล้ว')
  })

  t.test('usePanZoom: นิ้วค้าง + pointermove มาก่อน touchmove ในเฟรมเดียวกัน → ไม่ซูมกระตุก แล้วเลื่อนตามนิ้ว', async () => {
    await withHook({}, async f => {
      f.down(1, 100, 325)
      f.down(2, 200, 325)
      f.move(2, 230, 325)
      t.near(f.r.viewBox.w, 40 * 100 / 130, 2e-3, 'ถ่างตามอัตราส่วนนิ้ว')
      f.lose(2) // pointerup + touchend หาย
      const before = { ...f.r.viewBox }
      f.move(1, 110, 325)
      t.eq(f.r.viewBox, before, 'เฟรมแรกหลังนิ้วค้าง: มุมมองไม่กระโดด')
      f.move(1, 140, 325)
      t.near(f.r.viewBox.x, before.x - 30 / pxAt(before), 2e-3, 'เลื่อนตามนิ้วพอดี')
      t.eq(f.r.viewBox.w, before.w, 'ไม่ซูม')
      f.up(1)
      t.eq(f.r.isGesturing(), false, 'ปล่อยแล้วไม่มีท่าค้าง')
      t.eq(f.svg.captured.size, 0, 'ปล่อยการจับ pointer ครบ')
    })
  })

  t.test('usePanZoom: pointerup หายแต่ touchend มา → ทิ้งหลังจบเหตุการณ์ ; รายละเอียดอัปเดตตามซูม (เดิมค้างที่ค่าก่อนแตะ)', async () => {
    await withHook({}, async f => {
      f.down(1, 100, 325)
      f.down(2, 200, 325)
      f.move(2, 300, 325)
      t.near(f.r.pxPerM, 15, 1e-3, 'ซูมเข้า 2 เท่า')
      t.eq(f.r.detail, q(7.5), 'ระหว่างแตะ: ระดับรายละเอียดคงที่')
      t.eq(f.r.cullBox, C.cullBoxFor(VB0, SIZE), 'ระหว่างแตะ: ช่วงที่วาดคงที่')
      f.up(1)
      t.eq(f.r.detail, q(7.5), 'ยังมีนิ้ว 2 = ยังคงที่')
      f.up(2, { svgGets: false, windowGets: false }) // pointerup ของนิ้ว 2 หายทั้งที่ <svg> และ window
      t.eq(f.r.isGesturing(), false, 'touchend (ไม่มีนิ้วบนจอ) ทิ้งนิ้ว 2')
      t.eq(f.r.detail, q(15), 'ระดับรายละเอียดตามซูมใหม่')
      t.eq(f.r.cullBox, C.cullBoxFor(f.r.viewBox, SIZE), 'ช่วงที่วาดตามมุมมองใหม่')
      t.eq(f.svg.captured.size, 0, 'ปล่อยการจับ pointer')
    })
  })

  t.test('usePanZoom: pointerup ถึง window แต่ไม่ถึง <svg> (ถูกหยุดกลางทาง) → ทิ้งหลังจบเหตุการณ์ ; lostpointercapture ของชิ้นข้างในไม่นับ', async () => {
    await withHook({}, async f => {
      f.down(1, 150, 325)
      f.up(1, { svgGets: false, touch: false })
      t.eq(f.r.isGesturing(), false, 'ทิ้งนิ้วที่ค้าง')
      f.down(2, 150, 325)
      f.r.bind.onLostPointerCapture({ pointerId: 2, target: f.svg.child, currentTarget: f.svg })
      f.m.flush()
      t.eq(f.r.isGesturing(), true, 'ชิ้นข้างในเสียการจับ = ไม่จบนิ้ว')
      f.r.bind.onLostPointerCapture({ pointerId: 2, target: f.svg, currentTarget: f.svg })
      f.m.flush()
      t.eq(f.r.isGesturing(), false, '<svg> เสียการจับ = จบนิ้ว')
    })
  })

  t.test('usePanZoom: ปุ่มซูมระหว่างลาก (มีเฟรมรออยู่) → ผลซูมไม่ถูกเฟรมเขียนทับ ; ลากต่อจากมุมมองที่ซูมแล้ว', async () => {
    await withHook({}, async f => {
      f.down(1, 150, 325)
      f.move(1, 190, 325, { frame: false })
      t.eq(f.dom.pendingFrames(), 1, 'มีเฟรมรออยู่')
      f.r.zoomBy(0.5)
      f.m.flush()
      f.dom.frame()
      f.m.flush()
      t.eq(f.r.viewBox, { x: 10, y: 15, w: 20, h: 30 }, 'ซูมรอบกึ่งกลางเดิม ไม่ถูกเฟรมของการลากเขียนทับ')
      f.move(1, 205, 325)
      t.eq(f.r.viewBox, { x: 9, y: 15, w: 20, h: 30 }, 'ลากต่อ 15px = 1 ม. ที่ซูมใหม่ (ไม่ดึงกลับไปมุมมองเดิม)')
    })
    // มุมมองที่คำนวณแล้วรอเฟรม (นิ้วที่สองลงหลังนิ้วแรกขยับ) ก็ไม่เขียนทับผลซูม
    await withHook({}, async f => {
      f.down(1, 150, 325)
      f.move(1, 190, 325, { frame: false })
      f.down(2, 250, 325)
      t.eq(f.dom.pendingFrames(), 1, 'มีมุมมองรอเฟรม')
      f.r.zoomBy(0.5)
      f.m.flush()
      f.dom.frame()
      f.m.flush()
      t.eq(f.r.viewBox.w, 20, 'ผลซูมไม่ถูกเฟรมเขียนทับ')
      t.near(f.r.viewBox.x, 20 - 40 / 7.5 - 10, 2e-3, 'ซูมรอบกึ่งกลางของมุมมองล่าสุด (รวมระยะที่ลากแล้ว)')
    })
  })

  t.test('usePanZoom: settleMs (หน้าแขก) — นิ้วนิ่งครบเวลา = รายละเอียดตามซูม ; ไม่ตั้ง = รอปล่อยนิ้ว', async () => {
    await withHook({ settleMs: 280 }, async f => {
      f.down(1, 100, 325)
      f.down(2, 200, 325)
      f.move(2, 300, 325)
      f.tick(279)
      t.eq(f.r.detail, q(7.5), 'ยังไม่ครบเวลา = คงที่')
      f.tick(1)
      t.eq(f.r.detail, q(15), 'นิ่งครบ 280ms = ตามซูม (ยังไม่ยกนิ้ว)')
      t.eq(f.r.cullBox, C.cullBoxFor(f.r.viewBox, SIZE), 'ช่วงที่วาดตามมุมมองตอนนั้น')
      f.move(2, 301, 325)
      f.tick(300)
      t.eq(f.r.detail, q(15), 'นิ้วสั่นนิดเดียวไม่นับว่าขยับ')
      f.move(2, 400, 325)
      t.eq(f.r.detail, q(15), 'ขยับต่อ = คงค่าที่แสดงล่าสุด')
      f.tick(280)
      t.near(f.r.pxPerM, 22.5, 1e-3, 'ซูม 3 เท่า')
      t.eq(f.r.detail, q(22.5), 'นิ่งอีกครั้ง = ตามซูม')
    })
    await withHook({}, async f => {
      f.down(1, 100, 325)
      f.down(2, 200, 325)
      f.move(2, 300, 325)
      f.tick(2000)
      t.eq(f.r.detail, q(7.5), 'ไม่ตั้ง settleMs (หลังร้าน) = คงที่จนปล่อยนิ้ว')
      f.up(1)
      f.up(2)
      t.eq(f.r.detail, q(15), 'ปล่อยแล้วตามซูม')
    })
  })

  // 07/12/2569 ตรวจรอบรวม (ผังสีแบบ 1 + ผัง 3 มิติ): zooming (หน้าแขกซ่อนป้ายโซน/รหัสบนชิประหว่างถ่าง) ต้องไม่ค้างตอนนิ้วยังแตะ/เหตุการณ์ปล่อยหาย
  t.test('usePanZoom: zooming ไม่ค้าง — ถ่างไม่ถึง 1% ข้ามขั้นรายละเอียด (นิ่ง / เหตุการณ์ปล่อยหาย) ; ปุ่มซูมตอนวางนิ้ว = รายละเอียดใหม่ทันที', async () => {
    const G = { outsideTouches: true, settleMs: 280 }
    // 7.34 พิกเซล/เมตร — เหนือเส้นแบ่งขั้นรายละเอียด (7.336) นิดเดียว : ถ่างออก 0.6% = ข้ามขั้นแต่ไม่นับว่า "ขยับ" (เกณฑ์นิ่ง 1%)
    const w = 300 / 7.34
    const NEAR = { ...G, initial: { x: 0, y: 0, w, h: w * 1.5 } }
    await withHook(NEAR, async f => {
      t.eq(f.r.detail, q(7.34), 'เริ่ม: ระดับรายละเอียดตามซูม')
      f.down(1, 100, 325)
      f.down(2, 200, 325)
      f.move(2, 199.4, 325)
      t.ok(q(f.r.pxPerM) !== q(7.34), `ข้ามขั้นรายละเอียด (${q(7.34)} → ${q(f.r.pxPerM)})`)
      t.eq(f.r.zooming, true, 'ระหว่างถ่าง = ซ่อนป้าย')
      f.tick(279)
      t.eq(f.r.zooming, true, 'ยังไม่ครบเวลานิ่ง')
      f.tick(1)
      t.eq(f.r.zooming, false, 'นิ่งครบ 280ms = ป้ายกลับมา (เดิมค้างจนยกนิ้ว)')
      t.eq(f.r.detail, q(f.r.pxPerM), 'รายละเอียดตามซูมตอนนั้น')
      f.up(1)
      f.up(2)
      t.eq([f.r.zooming, f.r.isGesturing()], [false, false], 'ยกนิ้วแล้วไม่มีท่าค้าง')
    })
    await withHook(NEAR, async f => {
      f.down(1, 100, 325)
      f.down(2, 200, 325)
      f.move(2, 199.4, 325)
      t.eq(f.r.zooming, true, 'ถ่าง = ซ่อนป้าย')
      f.lose(1) // pointerup / touchend / lostpointercapture หายหมด
      f.lose(2)
      f.wait(280)
      t.eq(f.r.zooming, false, 'เหตุการณ์ปล่อยหายหมด = ป้ายกลับมาเมื่อครบเวลานิ่ง (เดิมค้างจนแตะครั้งถัดไปยกนิ้ว)')
      f.down(3, 150, 350)
      t.eq(f.r.zooming, false, 'แตะครั้งถัดไปไม่ซ่อนป้าย')
      f.up(3)
      t.eq(f.r.isGesturing(), false, 'นิ้วค้างถูกล้าง')
    })
    // นิ้วโป้งวางนิ่งบนแผนที่ แล้วอีกมือกดปุ่ม + (นิ้วนั้นร่วมท่าแบบนิ้วนอกแผนที่แล้วยก) → ซูมด้วยปุ่ม
    await withHook(G, async f => {
      f.down(1, 150, 325)
      f.down(2, 290, 50, { target: f.dom.page })
      f.up(2, { target: f.dom.page })
      f.r.zoomBy(0.7)
      f.m.flush()
      t.eq(f.r.zooming, false, 'ปุ่มซูมตอนนิ้ววางอยู่ = ไม่ซ่อนป้าย (เดิมซ่อนจนยกนิ้ว)')
      t.eq(f.r.detail, q(f.r.pxPerM), 'รายละเอียดตามซูมใหม่ทันที')
      t.eq(f.r.cullBox, C.cullBoxFor(f.r.viewBox, SIZE), 'ช่วงที่วาดตามมุมมองใหม่')
      f.tick(5000)
      t.eq(f.r.zooming, false, 'วางต่อ 5 วินาทียังไม่ซ่อน')
      // นิ้วที่สองลงแล้วถ่างต่อจากมุมมองนี้ = กลับไปคงรายละเอียดระหว่างถ่างตามปกติ
      const d0 = f.r.detail
      f.down(3, 250, 325)
      f.move(3, 350, 325)
      t.eq(f.r.detail, d0, 'ถ่างต่อ = คงรายละเอียดที่แสดงล่าสุด')
      t.eq(f.r.zooming, true, 'ถ่างข้ามขั้น = ซ่อนป้ายระหว่างถ่าง')
      f.tick(280)
      t.eq([f.r.zooming, f.r.detail], [false, q(f.r.pxPerM)], 'นิ่งครบเวลา = ตามซูม')
      f.up(3)
      f.up(1)
      t.eq(f.r.isGesturing(), false, 'ไม่มีท่าค้าง')
    })
    // หลังร้าน (ไม่ตั้ง settleMs): ปุ่มซูมระหว่างกดแผนที่ยังคงรายละเอียดจนปล่อยเหมือนเดิม (ชิ้นใต้นิ้วไม่ถูกถอด)
    await withHook({}, async f => {
      f.down(1, 150, 325)
      f.r.zoomBy(0.5)
      f.m.flush()
      t.eq(f.r.detail, q(7.5), 'ไม่ตั้ง settleMs = คงที่ระหว่างกด')
      f.up(1)
      t.eq(f.r.detail, q(15), 'ปล่อยแล้วตามซูม')
    })
  })

  t.test('usePanZoom: releaseAll ลืมการแตะก่อนหน้า (แตะก่อน + หลังเปิดหน้าต่างไม่เป็นแตะสองครั้ง) และเลิกกันคลิก', async () => {
    await withHook({ outsideTouches: true, settleMs: 280 }, async f => {
      const vb0 = { ...f.r.viewBox }
      f.down(1, 150, 325)
      f.up(1)
      f.r.releaseAll()
      f.m.flush()
      f.down(2, 150, 325)
      f.up(2)
      t.eq(f.r.viewBox, vb0, 'ไม่ซูม 2 เท่า (เดิมนับแตะก่อนเปิดหน้าต่าง 3 มิติเป็นแตะครั้งแรก)')
      f.down(3, 150, 325)
      f.up(3)
      t.eq(f.r.viewBox.w, vb0.w / 2, 'แตะสองครั้งปกติยังซูมได้')
    })
    await withHook({ outsideTouches: true, settleMs: 280 }, async f => {
      f.down(1, 150, 325)
      f.move(1, 200, 325) // ลากแล้ว = กันคลิกตอนปล่อย
      f.r.releaseAll()
      f.m.flush()
      f.up(1)
      t.eq(f.click(), false, 'หลัง releaseAll ไม่กันคลิกแรก')
    })
  })

  t.test('usePanZoom: แตะสองครั้ง = ซูม 2 เท่าที่จุดแตะ + adjustZoom ของผู้เรียก', async () => {
    let calls = 0
    const adjustZoom = (next, sz) => {
      calls++
      t.eq(sz, SIZE, 'ได้ขนาดจอ')
      return { ...next, x: next.x + 1 }
    }
    await withHook({ adjustZoom }, async f => {
      f.down(1, 150, 325)
      f.up(1)
      f.down(2, 150, 325)
      f.up(2)
      t.eq(calls, 1, 'เรียก adjustZoom ครั้งเดียว')
      t.eq(f.r.viewBox, { x: 11, y: 15, w: 20, h: 30 }, 'ซูมรอบจุดแตะ (20,30) แล้วขยับตาม adjustZoom')
    })
  })

  t.test('usePanZoom: outsideTouches — นิ้วที่ลงนอกแผนที่ระหว่างมีนิ้วบนแผนที่ร่วมถ่าง แล้วปล่อยนอกแผนที่ได้', async () => {
    await withHook({ outsideTouches: true }, async f => {
      f.down(1, 150, 400)
      f.down(2, 150, 600, { target: f.dom.page })
      f.move(2, 150, 800, { target: f.dom.page })
      t.near(f.r.viewBox.w, 40 * 200 / 400, 2e-3, 'ถ่างกับนิ้วนอกแผนที่ (ระยะ 200 → 400)')
      f.up(2, { target: f.dom.page })
      f.up(1)
      t.eq(f.r.isGesturing(), false, 'ไม่มีนิ้วค้าง')
    })
  })

  // 07/12/2569 (QA ผัง 3 มิติบนหน้าแขก): นิ้วค้างบนแผนที่ + นิ้วถัดไปลงนอกแผนที่ (ข้อความใต้แผนที่ / ปุ่ม "ดู 3 มิติ" / ผัง 3 มิติ)
  //   เดิม: pointerdown ร่วมถ่างกับนิ้วค้าง → touchstart ทิ้งนิ้วค้างแล้วให้นิ้วนอกแผนที่เริ่มท่าใหม่ → ลากนิ้วนั้น = เลื่อนแผนที่ 2 มิติ
  t.test('usePanZoom: นิ้วค้างบนแผนที่ แล้วนิ้วใหม่ลงนอกแผนที่ → ไม่มีท่า ไม่เลื่อนแผนที่ ; นิ้วถัดไปบนแผนที่ใช้ได้ปกติ', async () => {
    await withHook({ outsideTouches: true }, async f => {
      f.down(1, 150, 325)
      f.move(1, 170, 325)
      f.move(1, 200, 325)
      f.lose(1) // pointerup / touchend / lostpointercapture หายหมด
      const vb0 = { ...f.r.viewBox }
      f.down(2, 150, 600, { target: f.dom.page })
      t.eq(f.r.isGesturing(), false, 'touchstart (มีแต่นิ้วใหม่) ทิ้งนิ้วค้าง + นิ้วนอกแผนที่ = ไม่มีท่า')
      f.move(2, 110, 600, { target: f.dom.page })
      f.move(2, 60, 596, { target: f.dom.page })
      t.eq(f.r.viewBox, vb0, 'ปัดนิ้วนอกแผนที่ = แผนที่ไม่เลื่อน (เดิมเลื่อนตามนิ้ว 90px)')
      f.up(2, { target: f.dom.page })
      t.eq(f.svg.captured.size, 0, 'ไม่มีการจับค้าง')
      f.down(3, 100, 325)
      f.move(3, 175, 325)
      t.near(f.r.viewBox.x, vb0.x - 10, 1e-3, 'นิ้วถัดไปบนแผนที่เลื่อนได้ตามปกติ')
      f.up(3)
      t.eq(f.r.isGesturing(), false, 'ไม่มีท่าค้าง')
    })
  })

  // 07/12/2569 (ตรวจรอบผัง 3 มิติ): Chrome/Safari ส่ง TouchEvent แยก 1 ตัวต่อชิ้นที่นิ้วแตะ เวลาเดียวกัน
  //   เดิมนับรุ่นรายชื่อทุกตัว → ตัวที่สองเห็นนิ้วที่เพิ่งวางเป็น "นิ้วเก่า" แล้วทิ้งนิ้วจริง (ถ่างกลายเป็นเลื่อน / ไม่ขยับ)
  t.test('usePanZoom: หลายนิ้วเปลี่ยนในรายงานนิ้วเดียว (TouchEvent แยกต่อชิ้น เวลาเดียวกัน) → ไม่ทิ้งนิ้วจริง ถ่างได้', async () => {
    for (const changed of ['own', 'all']) for (const mapFirst of [true, false]) {
      const tag = `${changed} ${mapFirst ? 'นิ้วบนแผนที่ก่อน' : 'นิ้วนอกแผนที่ก่อน'}`
      await withHook({ outsideTouches: true }, async f => {
        const map = [1, 150, 400, f.svg.child], out = [2, 150, 600, f.dom.page]
        f.report(mapFirst ? [map, out] : [out, map], { changed })
        t.eq(f.r.isGesturing(), true, `${tag}: มีท่า`)
        f.move(2, 150, 800, { target: f.dom.page })
        t.near(f.r.viewBox.w, 40 * 200 / 400, 2e-3, `${tag}: นิ้วบนแผนที่ + นิ้วนอกแผนที่ลงเฟรมเดียวกัน = ถ่าง`)
        f.up(2, { target: f.dom.page })
        f.up(1)
        t.eq([f.r.isGesturing(), f.svg.captured.size], [false, 0], `${tag}: ไม่มีนิ้วค้าง`)
      })
    }
    for (const changed of ['own', 'all']) {
      await withHook({}, async f => {
        const other = new H.FakeEl('g', f.svg)
        f.report([[1, 100, 325, f.svg.child], [2, 200, 325, other]], { changed })
        f.move(2, 300, 325, { target: other })
        t.near(f.r.viewBox.w, 40 * 100 / 200, 2e-3, `${changed}: สองนิ้วบนคนละชิ้นของแผนที่ลงพร้อมกัน = ถ่าง`)
        f.up(2, { target: other })
        f.up(1)
        t.eq(f.r.isGesturing(), false, `${changed}: ไม่มีนิ้วค้าง`)
      })
    }
    for (const endLast of [false, true]) {
      const tag = endLast ? 'touchstart ก่อน touchend' : 'touchend ก่อน touchstart'
      await withHook({}, async f => {
        f.down(1, 100, 325)
        f.down(2, 200, 325)
        f.report([[3, 300, 325]], { ups: [1], endLast })
        t.eq(f.r.isGesturing(), true, `${tag}: มีท่า`)
        const w0 = f.r.viewBox.w
        f.move(3, 400, 325)
        t.near(f.r.viewBox.w, w0 / 2, 2e-3, `${tag}: ยกนิ้ว 1 + วางนิ้ว 3 ในเฟรมเดียว = ถ่างด้วยนิ้ว 2 + 3`)
        f.up(3)
        f.up(2)
        t.eq(f.r.isGesturing(), false, `${tag}: ไม่มีนิ้วค้าง`)
      })
    }
    // นิ้วค้างยังถูกทิ้ง: นิ้วค้างเก่า + สองนิ้วใหม่ลงพร้อมกันบนคนละชิ้น
    await withHook({ outsideTouches: true }, async f => {
      f.down(9, 150, 400)
      f.move(9, 160, 400)
      f.lose(9)
      f.report([[1, 165, 400, f.svg.child], [2, 165, 600, f.dom.page]])
      t.eq(f.r.isGesturing(), true, 'มีท่า')
      const w0 = f.r.viewBox.w
      f.move(2, 165, 800, { target: f.dom.page })
      t.near(f.r.viewBox.w, w0 / 2, 2e-3, 'นิ้วค้างถูกทิ้ง ถ่างด้วยสองนิ้วใหม่ (ระยะ 200 → 400)')
      f.up(2, { target: f.dom.page })
      f.up(1)
      t.eq([f.r.isGesturing(), f.svg.captured.size], [false, 0], 'ไม่มีนิ้วค้าง')
    })
  })

  t.test('usePanZoom: นิ้วในหน้าต่าง modal ที่เปิดทับ (ผัง 3 มิติ) ไม่ร่วมถ่าง ; modal ที่มีแผนที่อยู่ข้างในร่วมได้ ; releaseAll ทิ้งนิ้วที่แตะค้าง', async () => {
    await withHook({ outsideTouches: true }, async f => {
      const modal = new H.FakeEl('div', f.dom.page)
      const inModal = new H.FakeEl('div', modal)
      inModal.closest = sel => (sel === '[aria-modal="true"]' ? modal : null)
      f.down(1, 150, 400) // นิ้วจริงที่แตะแผนที่ค้างไว้
      const vb0 = { ...f.r.viewBox }
      f.down(2, 150, 600, { target: inModal })
      f.move(2, 150, 800, { target: inModal })
      t.eq(f.r.viewBox, vb0, 'นิ้วในผัง 3 มิติไม่ถ่างแผนที่ 2 มิติที่ถูกบัง (เดิมซูมตามระยะนิ้ว)')
      f.up(2, { target: inModal })
      t.eq(f.r.isGesturing(), true, 'นิ้วบนแผนที่ยังอยู่ (ไม่ถูกทิ้งเพราะนิ้วใน modal)')
      // releaseAll (ปุ่ม "ดู 3 มิติ" เรียกตอนเปิด): นิ้วที่แตะค้างไม่เลื่อนแผนที่ที่ถูกบังต่อ
      f.r.releaseAll()
      f.m.flush()
      t.eq(f.r.isGesturing(), false, 'releaseAll ทิ้งนิ้วที่แตะค้าง')
      t.eq(f.svg.captured.size, 0, 'ปล่อยการจับ pointer')
      const vb1 = { ...f.r.viewBox }
      f.move(1, 260, 420)
      f.move(1, 300, 430)
      t.eq(f.r.viewBox, vb1, 'นิ้วเดิมขยับต่อ = แผนที่ไม่เลื่อน')
      f.up(1)
      t.eq(f.r.isGesturing(), false, 'ไม่มีท่าค้าง')
      t.eq(f.r.detail, q(f.r.pxPerM), 'ระดับรายละเอียดกลับมาตามซูม (ไม่ค้างสถานะกด)')
    })
    // หน้าต่าง modal ที่มีแผนที่นี้อยู่ข้างใน (แผนที่อยู่ในแผ่นเลื่อน) = นิ้วนอก <svg> ร่วมถ่างได้ตามเดิม
    await withHook({ outsideTouches: true }, async f => {
      const host = new H.FakeEl('div', f.dom.page)
      f.svg.parent = host
      const inHost = new H.FakeEl('div', host)
      inHost.closest = sel => (sel === '[aria-modal="true"]' ? host : null)
      f.down(1, 150, 400)
      f.down(2, 150, 600, { target: inHost })
      f.move(2, 150, 800, { target: inHost })
      t.near(f.r.viewBox.w, 40 * 200 / 400, 2e-3, 'ถ่างกับนิ้วนอก <svg> ใน modal เดียวกัน')
      f.up(2, { target: inHost })
      f.up(1)
    })
  })

  t.test('usePanZoom: นิ้วค้าง (pointerup + touchend หาย) แล้วแตะ → คลิกแรกไม่ถูกกัน ; touchstart ตรวจ panFilter ของนิ้วใหม่', async () => {
    await withHook({}, async f => {
      f.down(1, 150, 325)
      f.move(1, 170, 325)
      f.move(1, 200, 325)
      f.lose(1)
      f.down(2, 60, 200)
      f.up(2)
      t.eq(f.click(), false, 'คลิกของแตะแรกหลังนิ้วค้างไม่ถูกกัน (ผังจัดที่นั่ง: แตะโต๊ะเปิดหน้าต่างได้)')
      t.eq(f.r.isGesturing(), false, 'ไม่มีท่าค้าง')
      f.down(3, 150, 325, { type: 'mouse' })
      f.move(3, 190, 325)
      f.up(3)
      t.eq(f.click(), true, 'คลิกหลังลากเมาส์ยังถูกกันเหมือนเดิม')
    })
    let accept = true
    const calls = []
    await withHook({ panFilter: (target, e) => { calls.push(e.pointerId); return accept } }, async f => {
      f.down(1, 150, 325)
      f.move(1, 170, 325)
      f.lose(1)
      accept = false // นิ้วถัดไปลงบนของ (ตัวแก้ผัง: ลากของ)
      const vb0 = { ...f.r.viewBox }
      f.down(2, 60, 200)
      t.ok(calls.includes(2), 'ตรวจ panFilter ของนิ้วใหม่หลังทิ้งนิ้วค้าง')
      t.eq(f.r.isGesturing(), false, 'panFilter ไม่รับ = ไม่ใช่ท่าเลื่อน')
      t.ok(f.svg.captured.has(2), 'ไม่ปล่อยการจับ (ผู้ใช้ hook ใช้นิ้วนี้เอง)')
      f.move(2, 100, 230)
      f.move(2, 140, 260)
      t.eq(f.r.viewBox, vb0, 'ลากนิ้วนั้น = แผนที่ไม่ขยับ (เดิมเลื่อน 80×60px)')
      f.up(2)
      accept = true
      f.down(3, 60, 200)
      f.move(3, 135, 200)
      t.near(f.r.viewBox.x, vb0.x - 10, 1e-3, 'นิ้วถัดไปเลื่อนได้ตามปกติ')
      f.up(3)
      // นิ้วค้าง แล้วใช้เมาส์ภายใน 2 วินาที: เมาส์ตัวแรกยังผ่าน panFilter (ตัวต่างชนิดไม่ทำให้ข้าม)
      f.down(4, 150, 325)
      f.move(4, 170, 325)
      f.lose(4)
      accept = false
      const vb1 = { ...f.r.viewBox }
      f.down(5, 100, 300, { type: 'mouse' })
      f.move(5, 160, 330)
      t.eq(f.r.viewBox, vb1, 'เมาส์ที่ panFilter ไม่รับ = ไม่เลื่อน')
      f.up(5)
    })
  })

  t.test('usePanZoom: TouchEvent มาก่อน + สองนิ้วลากเร็ว (≥ 60px ต่อเหตุการณ์) → ไม่ทิ้งนิ้วจริง ; นิ้วค้างยังถูกทิ้ง', async () => {
    for (const touchFirst of [false, true]) {
      for (const timersFirst of [false, true]) {
        const tag = `${touchFirst ? 'TouchEvent ก่อน' : 'pointer ก่อน'}${timersFirst ? ' / ตัวจับเวลาก่อนเฟรม' : ''}`
        await withHook({}, async f => {
          f.down(1, 60, 325, { touchFirst })
          f.down(2, 160, 325, { touchFirst })
          for (let i = 1; i <= 3; i++) f.moveMany([[1, 60 + 60 * i, 325], [2, 160 + 80 * i, 325]], { touchFirst, timersFirst })
          t.eq(f.r.isGesturing(), true, `${tag}: ยังถ่างอยู่`)
          t.near(f.r.viewBox.w, 40 * 100 / 160, 2e-3, `${tag}: ซูมตามอัตราส่วนนิ้ว`)
          f.lose(2)
          const before = { ...f.r.viewBox }
          f.move(1, 260, 325, { touchFirst, timersFirst })
          f.move(1, 290, 325, { touchFirst, timersFirst })
          t.eq(f.r.viewBox.w, before.w, `${tag}: นิ้วค้างถูกทิ้ง — ลากนิ้วที่เหลือไม่ซูม`)
          t.ok(f.r.viewBox.x < before.x, `${tag}: เลื่อนตามนิ้วที่เหลือ`)
        })
      }
    }
  })

  t.test('usePanZoom: ปากกา/เมาส์ค้าง ลอยผ่าน (ไม่กด) = จบ ; นิ้วค้างแล้วใช้แต่เมาส์/ทัชแพด หรือปากกาค้างแล้วใช้นิ้ว = ทิ้งเมื่อเงียบ 2 วินาที', async () => {
    await withHook({}, async f => {
      f.down(7, 150, 325, { type: 'pen' })
      f.lose(7)
      f.r.zoomBy(0.25)
      f.m.flush()
      t.eq(f.r.detail, q(7.5), 'ปากกาค้าง = ระดับรายละเอียดยังคงที่')
      f.hover(7, 160, 330, { type: 'pen' })
      t.eq([f.r.isGesturing(), f.r.detail], [false, q(30)], 'ปากกาลอยเหนือแผนที่ = จบ → รายละเอียดตามซูม')
      f.down(7, 150, 325, { type: 'pen' })
      f.lose(7)
      f.hover(7, 10, 700, { type: 'pen', target: f.dom.page })
      t.eq(f.r.isGesturing(), false, 'ปากกาลอยนอกแผนที่ = จบ')
      f.down(1, 150, 325, { type: 'mouse' })
      f.lose(1)
      f.hover(1, 10, 700, { type: 'mouse', target: f.dom.page })
      t.eq(f.r.isGesturing(), false, 'เมาส์ขยับนอกแผนที่โดยไม่กด = จบ')
    })
    await withHook({}, async f => {
      f.down(1, 150, 325)
      f.move(1, 170, 325)
      f.lose(1)
      f.r.zoomBy(0.25)
      f.m.flush()
      f.wait(500)
      f.down(2, 100, 300, { type: 'mouse' })
      f.up(2)
      t.eq(f.r.detail, q(7.5), 'นิ้วเพิ่งเงียบ 0.5 วินาที = ยังไม่ทิ้ง')
      f.wait(2000)
      f.down(3, 100, 300, { type: 'mouse' })
      f.up(3)
      t.eq([f.r.isGesturing(), f.r.detail], [false, q(30)], 'เงียบเกิน 2 วินาทีแล้วเมาส์กด = ทิ้งนิ้วค้าง (เดิมรายละเอียดคงที่ตลอด)')
    })
    await withHook({}, async f => {
      f.down(1, 150, 325)
      f.lose(1)
      f.r.zoomBy(0.25)
      f.m.flush()
      f.wait(2500)
      f.wheel()
      t.eq([f.r.isGesturing(), f.r.detail], [false, q(30)], 'หมุนล้อ/ถ่างทัชแพด = ทิ้งนิ้วค้างที่เงียบนาน')
    })
    await withHook({}, async f => {
      f.down(7, 150, 325, { type: 'pen' })
      f.lose(7)
      f.r.zoomBy(0.25)
      f.m.flush()
      f.wait(2500)
      f.down(2, 280, 120, { target: f.dom.page }) // แตะปุ่มซูม (นอกแผนที่)
      f.up(2, { target: f.dom.page })
      t.eq([f.r.isGesturing(), f.r.detail], [false, q(30)], 'ปากกาค้างแล้วแตะด้วยนิ้ว = ทิ้ง (เดิมค้างจนปากกาลงใหม่)')
    })
  })

  // ---------- LayoutSvg: ชิ้นนอกช่วง cullBox วาดแค่ตัวชิ้น ----------
  const req = createRequire(path.join(t.repo, 'package.json'))
  const React = req('react')
  const { renderToStaticMarkup } = req('react-dom/server')
  const { default: LayoutSvg } = await t.load('components/seating/map/LayoutSvg.tsx')

  t.test('LayoutSvg cullBox: ชิ้นไกลไม่มีชื่อ/เก้าอี้ ; โต๊ะที่เน้น/เก้าอี้ที่เน้น/จุดหมายตาครบ ; ไม่ส่ง cullBox = เหมือนเดิม', () => {
    const items = []
    let k = 0
    for (let r = 0; r < 4; r++) {
      for (let c = 0; c < 4; c++) items.push({ id: `t${r}${c}`, type: 'table', x: 4 + c * 10, y: 4 + r * 14, w: 1.8, h: 1.8, rot: 0, shape: 'round', code: `A${++k}`, seats: 10 })
    }
    items.push({ id: 'e1', type: 'table', x: 15.2, y: 8, w: 1.8, h: 1.8, rot: 0, shape: 'round', code: 'B1', seats: 10 })
    items.push({ id: 'w1', type: 'restroom', x: 35, y: 3, w: 3, h: 3, rot: 0, label: 'ห้องน้ำ' })
    items.push({ id: 'w2', type: 'restroom', x: 35, y: 57, w: 3, h: 3, rot: 0, label: 'ห้องน้ำ' })
    items.push({ id: 'zz', type: 'pillar', x: 1, y: 1, w: 0.5, h: 0.5, rot: 0 }) // ชิ้นสุดท้าย (ส่วนท้าย svg ต่อท้ายชิ้นนี้ตอนแบ่งข้อความ)
    const publicMap = { room: { w: 40, d: 60 }, view_rot: 0, items }
    const base = {
      publicMap, ariaLabel: 'ผัง', pxPerM: 40, viewBox: { x: 0, y: 0, w: 15, h: 15 }, highlightId: 't33', highlightTone: 'red',
      chairMarks: { tableId: 't33', marks: { r1: { tone: 'mine', label: '1' } } }, landmark: null,
    }
    const cull = { x: 0, y: 0, w: 15, h: 15 }
    const html = p => renderToStaticMarkup(React.createElement(LayoutSvg, p))
    const segs = s => {
      const out = {}
      const parts = s.split('<g data-item-id="')
      for (const part of parts.slice(1)) out[part.slice(0, part.indexOf('"'))] = part
      return out
    }
    const chairs = s => (s.match(/data-chair-key=/g) ?? []).length
    const full = segs(html(base))
    const cut = segs(html({ ...base, cullBox: cull }))
    t.eq(Object.keys(cut).sort(), Object.keys(full).sort(), 'ทุกชิ้นยังวาด (ตัวชิ้น + data-item-id)')
    t.eq(Object.values(cut).filter(s => s.includes('data-table-id=')).length, 17, 'ทุกโต๊ะยังมี data-table-id (วางชิปบนโต๊ะนอกจอได้)')
    t.ok(full.t11.includes('<text') && chairs(full.t11) === 10, 'ไม่ส่ง cullBox: โต๊ะไกลมีรหัส + เก้าอี้ 10 ตัว')
    t.ok(!cut.t11.includes('<text') && chairs(cut.t11) === 0, 'ส่ง cullBox: โต๊ะไกลไม่มีรหัส/เก้าอี้')
    t.ok(full.w2.includes('<text'), 'ไม่ส่ง cullBox: ห้องน้ำไกลมีชื่อ')
    t.ok(!cut.w2.includes('<text') && !cut.w2.includes('aria-hidden="true"'), 'ส่ง cullBox: ของไกลไม่มีชื่อ/ไอคอน')
    t.eq(cut.t00, full.t00, 'ชิ้นในช่วงเหมือนเดิมทุกตัวอักษร')
    t.eq(cut.e1, full.e1, 'ชิ้นที่ทับขอบช่วงเหมือนเดิม')
    t.eq(cut.t33, full.t33, 'โต๊ะของแขก (เน้น + เก้าอี้แดง) ครบแม้อยู่นอกช่วง')
    t.ok(chairs(cut.t33) === 10 && cut.t33.includes('<text'), 'โต๊ะของแขกมีเก้าอี้และรหัส')
    const lm = segs(html({ ...base, cullBox: cull, highlightId: null, chairMarks: null, landmark: 'restroom' }))
    t.ok(lm.w2.includes('<text'), 'จุดหมายตาที่เน้น (ห้องน้ำ) ครบแม้อยู่นอกช่วง')
  })

  // ---------- ตัวแก้ผัง (EditorCanvas จริงบน React/DOM ปลอม — usePanZoom ข้างในก็ตัวจริง) ----------
  const { default: EditorCanvas } = await import(`${pathToFileURL(path.join(t.repo, 'components/seating/editor/EditorCanvas.tsx')).href}?harness`)

  /** ตัวแก้ผังบน <svg> ปลอม 300×450 — ห้อง 20×30 ม. โต๊ะกลม A (5,5) และ B (14,20) กว้าง 2 ม. (+ extra) ; onSelect/onCommit ตั้ง props ใหม่แบบ React */
  function withEditor(fn, { extra = [] } = {}) {
    return H.withDom(async dom => {
      const svg = new H.FakeSvg(R)
      const table = (id, x, y, num) => ({ id, type: 'table', x, y, w: 2, h: 2, rot: 0, shape: 'round', prefix: 'A', num, seats: 10 })
      const log = { selects: [], commits: [] }
      let dirty = false
      let props = null
      props = {
        doc: { v: 1, room: { w: 20, d: 30 }, grid: 0.5, view_rot: 0, bg: null, items: [table('A', 5, 5, 1), table('B', 14, 20, 2), ...extra] },
        sel: [], snapOn: false, boxMode: false, freeRotate: false, stretchRound: false, fills: null, bgUrl: null, calibrate: null,
        onSelect: ids => { log.selects.push(ids); props = { ...props, sel: ids }; dirty = true },
        onCommit: d => { log.commits.push(d); props = { ...props, doc: d }; dirty = true },
        onCalibratePoint() {}, onDropKind() {}, apiRef: { current: null }, ariaLabel: 'ผัง',
      }
      const m = H.mountHook(EditorCanvas, props)
      const lsv = () => m.result.props.children
      lsv().ref(svg)
      m.flush()
      const f = rig(dom, svg, m, () => lsv().props.svgProps, () => { if (dirty) { dirty = false; m.update(props) } })
      Object.assign(f, {
        log,
        vb: () => ({ ...lsv().props.viewBox }),
        /** ตำแหน่งบนจอของจุดในผัง (ตามมุมมองตอนนี้) */
        at(x, y) {
          const vb = lsv().props.viewBox
          const k = C.meet(vb, SIZE)
          return [R.left + k.ox + (x - vb.x) * k.s, R.top + k.oy + (y - vb.y) * k.s]
        },
        /** ชิ้นตามที่วาดอยู่ (รวมผลชั่วคราวระหว่างลาก) */
        item: id => lsv().props.items.find(i => i.id === id),
        /** เป้าที่เป็นที่จับย่อขยายมุมขวาล่าง (data-handle="1,1") */
        handle: () => new H.FakeEl('rect', new H.FakeEl('g', svg, { handle: '1,1' })),
      })
      try {
        return await fn(f)
      } finally {
        m.unmount()
      }
    })
  }

  t.test('ตัวแก้ผัง (เมาส์): pointerup ของการลากหาย → ขยับโดยไม่กด = เลิกลาก ไม่บันทึก ; กดที่ที่จับค้างของชิ้นนั้นไม่ย่อขยายผิดตัว', async () => {
    await withEditor(async f => {
      const [ax, ay] = f.at(5, 5)
      f.down(1, ax, ay, { type: 'mouse' })
      t.eq(f.log.selects.at(-1), ['A'], 'กดโต๊ะ A = เลือก')
      f.move(1, ax + 24, ay + 12)
      f.move(1, ax + 48, ay + 24)
      t.eq([f.item('A').x, f.item('A').y], [9, 7], 'ลากอยู่: A ตามเมาส์')
      f.lose(1)
      f.hover(1, ax + 60, ay + 30)
      t.eq([f.item('A').x, f.item('A').y], [5, 5], 'ขยับโดยไม่กดปุ่ม = เลิกลาก (เดิม A ตามเคอร์เซอร์ต่อ)')
      t.eq(f.log.commits.length, 0, 'ไม่บันทึก')
    })
    await withEditor(async f => {
      const [ax, ay] = f.at(5, 5)
      f.down(1, ax, ay, { type: 'mouse' })
      f.move(1, ax + 48, ay + 24)
      f.lose(1)
      // ไม่มีการขยับระหว่างนั้น (เช่น สลับหน้าต่างแล้วกลับมาคลิก) — ที่จับของ A (ภาพชั่วคราว) อยู่ใต้เคอร์เซอร์
      const [hx, hy] = f.at(10, 8)
      f.down(1, hx, hy, { type: 'mouse', target: f.handle() })
      t.eq(f.item('A').x, 5, 'กดใหม่ = เลิกท่าค้าง')
      f.move(1, hx + 120, hy + 120)
      f.up(1)
      t.eq(f.log.commits.length, 0, 'ไม่ย่อขยาย A (เดิม: กว้าง 2 → หลายสิบเมตร แล้วบันทึก)')
      t.eq(f.item('A').w, 2, 'A กว้างเท่าเดิม')
      const [bx, by] = f.at(14, 20)
      f.down(1, bx, by, { type: 'mouse' })
      f.move(1, bx + 24, by)
      f.up(1)
      t.eq(f.log.commits.length, 1, 'กดครั้งถัดไปลากโต๊ะ B ได้ตามปกติ')
      t.eq(f.item('B').x, 16, 'B ย้าย 2 ม.')
    })
  })

  t.test('ตัวแก้ผัง (นิ้ว): นิ้วค้าง (pointerup + touchend หาย) → แตะแรกเลือกได้ · ลากโต๊ะได้ไม่เลื่อนผัง · แตะที่ว่างล้างการเลือก', async () => {
    await withEditor(async f => {
      const [ex, ey] = f.at(10, 12)
      f.down(1, ex, ey)
      f.move(1, ex + 20, ey)
      f.move(1, ex + 40, ey)
      f.lose(1)
      const vb0 = f.vb()
      const [bx, by] = f.at(14, 20)
      f.down(2, bx, by)
      f.up(2)
      t.eq(f.log.selects.at(-1), ['B'], 'แตะแรกหลังนิ้วค้างเลือกโต๊ะ B (เดิมต้องแตะสองครั้ง)')
      f.down(3, bx, by)
      f.move(3, bx + 24, by)
      f.move(3, bx + 48, by)
      f.up(3)
      t.eq(f.vb(), vb0, 'ลากโต๊ะไม่เลื่อนผัง')
      t.eq(f.item('B').x, 18, 'B ย้าย 4 ม. และบันทึก')
      t.eq(f.log.commits.length, 1, 'บันทึกครั้งเดียว')
    })
    await withEditor(async f => {
      const [ax, ay] = f.at(5, 5)
      f.down(1, ax, ay)
      f.up(1)
      t.eq(f.log.selects.at(-1), ['A'], 'เลือก A')
      const [ex, ey] = f.at(10, 12)
      f.down(2, ex, ey)
      f.move(2, ex + 30, ey)
      f.lose(2)
      // นิ้วค้างแล้วลากโต๊ะ A ทันที (นิ้วใหม่ลงก่อน touchstart ทิ้งนิ้วค้าง)
      const [ax2, ay2] = f.at(5, 5)
      const vb0 = f.vb()
      f.down(3, ax2, ay2)
      f.move(3, ax2 + 24, ay2)
      f.up(3)
      t.eq(f.vb(), vb0, 'ลากโต๊ะหลังนิ้วค้าง: ผังไม่เลื่อน (เดิมกลายเป็นเลื่อนผัง)')
      t.eq(f.item('A').x, 7, 'A ย้าย 2 ม.')
      f.down(4, ex, ey)
      f.move(4, ex + 10, ey)
      f.lose(4)
      const [zx, zy] = f.at(3, 25)
      f.down(5, zx, zy)
      f.up(5)
      t.eq(f.log.selects.at(-1), [], 'แตะที่ว่างแรกหลังนิ้วค้าง = ล้างการเลือก')
    })
  })

  t.test('ตัวแก้ผัง (นิ้ว): นิ้วที่สองลงระหว่างลากโต๊ะ = เลิกลาก แล้วถ่างซูมต่อ ; การปล่อยการจับ (lostpointercapture) ไม่ทำให้ท่าพัง', async () => {
    await withEditor(async f => {
      const [ax, ay] = f.at(5, 5)
      f.down(1, ax, ay)
      f.move(1, ax + 24, ay)
      t.eq(f.item('A').x, 7, 'ลากอยู่')
      f.down(2, ax + 124, ay)
      t.eq(f.item('A').x, 5, 'นิ้วที่สองลง = เลิกลาก A กลับที่เดิม')
      const w0 = f.vb().w
      f.move(2, ax + 224, ay)
      t.near(f.vb().w, w0 / 2, 1e-2, 'ถ่างซูมตามอัตราส่วนนิ้ว (100 → 200px)')
      f.up(2)
      const x1 = f.vb().x
      f.move(1, ax + 54, ay)
      t.near(f.vb().x, x1 - 30 / C.meet(f.vb(), SIZE).s, 1e-2, 'ยกนิ้วที่สอง → นิ้วแรกเลื่อนผังต่อ')
      f.up(1)
      t.eq(f.log.commits.length, 0, 'ไม่บันทึก')
      t.eq(f.svg.captured.size, 0, 'ปล่อยการจับครบ')
      const [bx, by] = f.at(14, 20)
      f.down(3, bx, by)
      f.up(3)
      t.eq(f.log.selects.at(-1), ['B'], 'แตะถัดไปเลือกได้ปกติ')
    })
    // ลากโต๊ะแล้วเหตุการณ์ปล่อยหายทั้งหมด → นิ้วถัดไป = เลื่อนผังเท่านั้น 1 ครั้ง (ที่จุดนั้นอาจเป็นภาพชั่วคราวของการลากค้าง) แล้วกลับมาปกติ
    await withEditor(async f => {
      const [ax, ay] = f.at(5, 5)
      f.down(1, ax, ay)
      f.move(1, ax + 24, ay)
      f.lose(1)
      const [bx, by] = f.at(14, 20)
      f.down(2, bx, by)
      f.up(2)
      t.eq(f.item('A').x, 5, 'เลิกลากที่ค้าง')
      t.eq(f.log.commits.length, 0, 'ไม่บันทึก')
      t.eq(f.log.selects.at(-1), ['A'], 'แตะนี้ไม่เลือก (เลื่อนผังเท่านั้น)')
      f.down(3, bx, by)
      f.up(3)
      t.eq(f.log.selects.at(-1), ['B'], 'แตะถัดไปเลือกได้')
    })
  })

  // 07/12/2569: สองนิ้วลงบนโต๊ะคนละตัวในเฟรมเดียวกัน → เบราว์เซอร์ส่ง touchstart แยกต่อชิ้น เวลาเดียวกัน (เดิมตัวที่สองทิ้งนิ้วจริง)
  t.test('ตัวแก้ผัง (นิ้ว): สองนิ้วลงบนโต๊ะคนละตัวพร้อมกัน (TouchEvent แยกต่อชิ้น) = ถ่างซูม ไม่ลากโต๊ะ', async () => {
    for (const changed of ['own', 'all']) {
      await withEditor(async f => {
        const [ax, ay] = f.at(5, 5)
        const [bx, by] = f.at(14, 20)
        const ta = new H.FakeEl('g', f.svg), tb = new H.FakeEl('g', f.svg)
        f.report([[1, ax, ay, ta], [2, bx, by, tb]], { changed })
        const w0 = f.vb().w
        f.move(2, bx + (bx - ax), by + (by - ay), { target: tb })
        t.near(f.vb().w, w0 / 2, 1e-2, `${changed}: ถ่างซูมตามอัตราส่วนนิ้ว (ระยะ ×2)`)
        f.up(2, { target: tb })
        f.up(1, { target: ta })
        t.eq([f.item('A').x, f.item('B').x, f.log.commits.length], [5, 14, 0], `${changed}: ไม่ลาก/ไม่บันทึกโต๊ะ`)
        t.eq(f.svg.captured.size, 0, `${changed}: ปล่อยการจับครบ`)
      })
    }
  })

  t.test('ตัวแก้ผัง: นิ้วค้างแล้วใช้เมาส์ → คลิก/ลากโต๊ะได้ทันที ไม่เลื่อนผัง ; ปากกาค้างแล้วใช้นิ้ว → แตะเลือกได้', async () => {
    await withEditor(async f => {
      const [ex, ey] = f.at(10, 12)
      f.down(1, ex, ey)
      f.move(1, ex + 20, ey)
      f.lose(1)
      const vb0 = f.vb()
      const [bx, by] = f.at(14, 20)
      f.down(9, bx, by, { type: 'mouse' })
      f.move(9, bx + 24, by)
      f.up(9)
      t.eq(f.log.selects.at(-1), ['B'], 'เมาส์กดโต๊ะ B = เลือก')
      t.eq(f.vb(), vb0, 'ผังไม่เลื่อนตามเมาส์')
      t.eq(f.item('B').x, 16, 'B ย้ายตามเมาส์')
      f.down(7, ex, ey, { type: 'pen' })
      f.move(7, ex + 20, ey)
      f.lose(7)
      const [ax, ay] = f.at(5, 5)
      f.down(10, ax, ay)
      f.up(10)
      t.eq(f.log.selects.at(-1), ['A'], 'นิ้วแตะโต๊ะ A หลังปากกาค้าง = เลือก')
    })
  })

  t.test('ตัวแก้ผัง (เมาส์) 08/12/2569: เคอร์เซอร์บอกว่ากดค้างแล้วลากจะทำอะไร — มือ/มือกำ/ลูกศรย่อขยายตามมุมหมุน/ลูกศรวน/ปกติบนของที่ล็อก', async () => {
    const locked = { id: 'L', type: 'stage', x: 10, y: 26, w: 4, h: 2, rot: 0, locked: true, label: 'เวที' }
    await withEditor(async f => {
      const cur = () => f.svg.style.cursor
      t.eq(cur(), 'grab', 'เริ่มต้น = มือ (ลากที่ว่างเลื่อนผัง)')
      const [ax, ay] = f.at(5, 5)
      f.hover(1, ax, ay)
      t.eq(cur(), 'grab', 'ชี้โต๊ะ A (ลากได้) = มือ')
      f.down(1, ax, ay, { type: 'mouse' })
      t.eq(cur(), 'grabbing', 'กดค้างบนโต๊ะ = มือกำ')
      f.move(1, ax + 24, ay)
      t.eq(cur(), 'grabbing', 'ระหว่างลาก = มือกำ')
      f.up(1)
      t.eq(cur(), 'grab', 'ปล่อยแล้ว = มือ')
      t.eq(f.log.commits.length, 1, 'ลากโต๊ะแล้วบันทึก 1 ครั้ง (พฤติกรรมเดิม)')
      const [lx, ly] = f.at(10, 26)
      f.hover(1, lx, ly)
      t.eq(cur(), 'default', 'ของที่ล็อก = ลูกศรปกติ')
      const [ex, ey] = f.at(10, 12)
      f.hover(1, ex, ey)
      t.eq(cur(), 'grab', 'ที่ว่าง = มือ')
      f.down(2, ex, ey, { type: 'mouse' })
      t.eq(cur(), 'grabbing', 'กดค้างที่ว่าง = มือกำ (เลื่อนผัง)')
      f.up(2)
      t.eq(cur(), 'grab', 'ปล่อยที่ว่าง = มือ')
    }, { extra: [locked] })
    await withEditor(async f => {
      const cur = () => f.svg.style.cursor
      const [ax, ay] = f.at(5, 5)
      f.down(1, ax, ay, { type: 'mouse' })
      f.up(1)
      t.eq(f.log.selects.at(-1), ['A'], 'คลิก A = เลือก (มีที่จับ)')
      f.hover(1, ax + 30, ay + 30, { target: f.handle() })
      t.eq(cur(), 'nwse-resize', 'ชี้ที่จับมุมขวาล่าง = ลูกศรทแยง')
      f.down(3, ax + 30, ay + 30, { type: 'mouse', target: f.handle() })
      t.eq(cur(), 'nwse-resize', 'กำลังย่อขยาย = ลูกศรเดิม (ลากออกนอกที่จับก็ไม่เปลี่ยน)')
      f.move(3, ax + 50, ay + 50)
      t.eq(cur(), 'nwse-resize')
      f.up(3)
    })
    const E = await import(`${pathToFileURL(path.join(t.repo, 'components/seating/editor/EditorCanvas.tsx')).href}?harness`)
    t.eq([E.resizeCursor(1, 1, 0), E.resizeCursor(1, -1, 0), E.resizeCursor(0, -1, 0), E.resizeCursor(-1, 0, 0)],
      ['nwse-resize', 'nesw-resize', 'ns-resize', 'ew-resize'], 'ไม่หมุน = แบบเดิม')
    t.eq([E.resizeCursor(1, 1, 90), E.resizeCursor(0, -1, 90), E.resizeCursor(1, 0, 45), E.resizeCursor(1, 0, 20), E.resizeCursor(1, 0, 30), E.resizeCursor(0, 1, 180)],
      ['nesw-resize', 'ew-resize', 'nwse-resize', 'ew-resize', 'nwse-resize', 'ns-resize'], 'หมุนแล้ว = ทิศใกล้สุดตามมุมหมุน')
    t.ok(E.ROTATE_CURSOR.startsWith('url("data:image/svg+xml,') && E.ROTATE_CURSOR.endsWith(') 12 12, grab'), 'ที่จับหมุน = ลูกศรวน (สำรอง = มือ)')
    const canvas = t.readText('components/seating/editor/EditorCanvas.tsx')
    t.ok(canvas.includes('svgTitle={false}'), 'ตัวแก้ผังไม่มี <title> ลอยทับผัง')
    t.ok(canvas.includes('ariaLabel={ariaLabel}'), 'ยังมีชื่อผังสำหรับโปรแกรมอ่านจอ (aria-label)')
  })

  t.test('ต่อสายแล้ว: hook / แผนที่แขก / ผังจัดที่นั่ง / ตัวแก้ผัง', () => {
    const hook = t.readText('components/seating/map/usePanZoom.ts')
    t.ok(hook.includes("from '@/lib/seatingPanZoomCore'"), 'usePanZoom ใช้แกนนี้')
    t.ok(/purgeOnDown\(core, \{ primary: e\.isPrimary, type \}/.test(hook), 'นิ้วลง = ล้างนิ้วค้างด้วยรายชื่อนิ้วจริง/isPrimary')
    t.ok(/freezeView\(shown\.current \?\? liveShown, liveShown, holding, settled\)/.test(hook), 'detail/cullBox คงที่ระหว่างกด')

    const guest = t.readText('components/seating/guest/GuestMap.tsx')
    t.ok(guest.includes('pxPerM={pz.detail}') && guest.includes('livePxPerM={pz.pxPerM}') && guest.includes('cullBox={pz.cullBox}'), 'แผนที่แขกใช้ detail + ขนาดจริง + ช่วงที่วาด')
    t.ok(/\[&(_|>)\*\]:pointer-events-none/.test(guest), 'ของในแผนที่แขกแตะไม่ได้ (นิ้วโดน <svg> เสมอ)')
    t.ok(guest.includes('outsideTouches: true') && guest.includes('settleMs: SETTLE_MS') && guest.includes('adjustZoom'), 'นิ้วนอกแผนที่ร่วมถ่าง + นิ้วนิ่ง + แตะสองครั้งใกล้โต๊ะ')
    t.ok(!guest.includes('onItemClick'), 'แผนที่แขกไม่มีการแตะเลือกชิ้น (จึงปิดการแตะของในแผนที่ได้)')

    const assign = t.readText('components/seating/guests/AssignMap.tsx')
    t.ok(assign.includes('pxPerM={pz.detail}') && assign.includes('cullBox={pz.cullBox}'), 'ผังจัดที่นั่งใช้ detail + ช่วงที่วาด')
    t.ok(assign.includes('TAP_SLOP_PX / pz.pxPerM'), 'ระยะแตะพลาดยังใช้ pxPerM จริง')
    t.ok(!assign.includes('pointer-events-none') && !assign.includes('outsideTouches') && !assign.includes('settleMs'), 'ผังจัดที่นั่งยังแตะโต๊ะ/วางชิปได้ ไม่ดึงนิ้วนอกผัง ไม่ถอดชิ้นใต้นิ้ว')

    const editor = t.readText('components/seating/editor/EditorCanvas.tsx')
    t.ok(editor.includes('const detail = pz.detail') && editor.includes('cullBox={pz.cullBox}'), 'ตัวแก้ผังใช้ detail + ช่วงที่วาด')
    t.ok(/purgeStale\(e, type\)/.test(editor) && editor.includes('unmatchedTouches(') && editor.includes('pz.touchSnapshot()'), 'ตัวแก้ผังล้างนิ้วค้างของตัวเองด้วยรายชื่อนิ้วจริง')
    t.ok(editor.includes('onLostPointerCapture') && !editor.includes('settleMs'), 'ตัวแก้ผังต่อ onLostPointerCapture ; ไม่ถอดชิ้นใต้นิ้ว')

    const svg = t.readText('components/seating/map/LayoutSvg.tsx')
    t.ok(/fill=\{f && showFill \? f : null/.test(svg), 'ส่งก้อนความเต็มเดิม (memo ของ ItemShape ไม่หลุด)')
  })
}
