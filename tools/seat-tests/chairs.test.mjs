// ===== ทดสอบเก้าอี้ + เลขที่นั่ง (lib/seatingChairs.ts) — supabase-fix-14-seating-seatnumbers.sql =====
// รหัสเก้าอี้ต้องตรงกับ seat_chair_keys() ในฐานข้อมูล (tools/db-tests/tests/98-seat-seatnumbers.mjs ใช้ชุดเดียวกัน)
// และตำแหน่งเก้าอี้ต้องเหมือนที่ ItemShape วาดมาตั้งแต่ fix-12 (ผังเดิมหน้าตาไม่เปลี่ยน)
const range = (p, n) => Array.from({ length: n }, (_, i) => `${p}${i + 1}`)
export const CHAIR_KEY_VECTORS = [
  ['rect', 1, ['a1']],
  ['rect', 2, ['a1', 'b1']],
  ['rect', 5, ['a1', 'a2', 'a3', 'b1', 'b2']],
  ['rect', 18, [...range('a', 9), ...range('b', 9)]],
  ['rect', 60, [...range('a', 30), ...range('b', 30)]],
  ['square', 2, ['a1', 'b1']],
  ['square', 3, ['a1', 'a2', 'b1']],
  ['square', 4, ['a1', 'b1', 'c1', 'd1']],
  ['square', 6, ['a1', 'a2', 'b1', 'b2', 'c1', 'd1']],
  ['square', 7, ['a1', 'a2', 'b1', 'b2', 'c1', 'c2', 'd1']],
  ['square', 9, ['a1', 'a2', 'a3', 'b1', 'b2', 'c1', 'c2', 'd1', 'd2']],
  ['round', 1, ['r1']],
  ['round', 10, range('r', 10)],
  ['round', 60, range('r', 60)],
]

// สำเนาตัววาดเก้าอี้เดิมของ components/seating/map/ItemShape.tsx (fix-12) — ใช้เทียบว่าตำแหน่งไม่เปลี่ยน
function legacyChairs(item) {
  const r3 = n => Math.round(n * 1000) / 1000
  const seats = item.seats ?? 0
  if (seats < 1 || seats > 24) return []
  const hw = item.w / 2
  const hh = item.h / 2
  const gap = 0.22
  const out = []
  if (item.shape === 'round' || !item.shape) {
    for (let i = 0; i < seats; i++) {
      const a = (i / seats) * Math.PI * 2 - Math.PI / 2
      out.push({ x: r3(Math.cos(a) * (hw + gap)), y: r3(Math.sin(a) * (hh + gap)) })
    }
    return out
  }
  if (item.shape === 'square' && seats >= 4) {
    const per = [0, 0, 0, 0]
    for (let i = 0; i < seats; i++) per[i % 4]++
    const sides = [[-hw, -hh - gap, hw, -hh - gap], [hw + gap, -hh, hw + gap, hh], [hw, hh + gap, -hw, hh + gap], [-hw - gap, hh, -hw - gap, -hh]]
    sides.forEach(([x0, y0, x1, y1], s) => {
      for (let k = 0; k < per[s]; k++) {
        const t = (k + 1) / (per[s] + 1)
        out.push({ x: r3(x0 + (x1 - x0) * t), y: r3(y0 + (y1 - y0) * t) })
      }
    })
    return out
  }
  const long = item.w >= item.h
  const top = Math.ceil(seats / 2)
  const bottom = seats - top
  const len = long ? item.w : item.h
  const place = (n, side) => {
    for (let k = 0; k < n; k++) {
      const t = -len / 2 + (len * (k + 0.5)) / n
      out.push(long ? { x: r3(t), y: r3(side * (hh + gap)) } : { x: r3(side * (hw + gap)), y: r3(t) })
    }
  }
  place(top, -1)
  place(bottom, 1)
  return out
}

// สำเนา chairSlots()/chairRadius() ของ lib/seatingChairs.ts ก่อน 08/12/2569 (เหลี่ยมนั่งรอบโต๊ะแบ่งเก้าอี้ i % 4) —
//   ผลใหม่ต้องเหมือนตัวนี้ทุกตัวอักษร ยกเว้นโต๊ะ 'square' ≥ 4 ที่ที่กว้าง ≠ ยาว (แบ่งตามความยาวด้าน)
function legacySlots(item) {
  const r3 = n => Math.round(n * 1000) / 1000
  if (item.type !== undefined && item.type !== 'table') return []
  const n0 = item.seats ?? 0
  const seats = Number.isInteger(n0) ? n0 : Math.floor(n0)
  if (seats < 1 || seats > 60) return []
  const hw = item.w / 2
  const hh = item.h / 2
  const gap = 0.22
  const out = []
  if (item.shape === 'round' || !item.shape) {
    for (let i = 0; i < seats; i++) {
      const a = (i / seats) * Math.PI * 2 - Math.PI / 2
      out.push({ key: `r${i + 1}`, side: 'r', i: i + 1, x: r3(Math.cos(a) * (hw + gap)), y: r3(Math.sin(a) * (hh + gap)) })
    }
    return out
  }
  if (item.shape === 'square' && seats >= 4) {
    const per = [0, 0, 0, 0]
    for (let i = 0; i < seats; i++) per[i % 4]++
    const sides = [['a', -hw, -hh - gap, hw, -hh - gap], ['b', hw + gap, -hh, hw + gap, hh], ['c', hw, hh + gap, -hw, hh + gap], ['d', -hw - gap, hh, -hw - gap, -hh]]
    sides.forEach(([side, x0, y0, x1, y1], s) => {
      for (let k = 0; k < per[s]; k++) {
        const t = (k + 1) / (per[s] + 1)
        out.push({ key: `${side}${k + 1}`, side, i: k + 1, x: r3(x0 + (x1 - x0) * t), y: r3(y0 + (y1 - y0) * t) })
      }
    })
    return out
  }
  const long = item.w >= item.h
  const top = Math.ceil(seats / 2)
  const bottom = seats - top
  const len = long ? item.w : item.h
  const place = (n, sign, side) => {
    for (let k = 0; k < n; k++) {
      const t = -len / 2 + (len * (k + 0.5)) / n
      out.push(long
        ? { key: `${side}${k + 1}`, side, i: k + 1, x: r3(t), y: r3(sign * (hh + gap)) }
        : { key: `${side}${k + 1}`, side, i: k + 1, x: r3(sign * (hw + gap)), y: r3(t) })
    }
  }
  place(top, -1, 'a')
  place(bottom, 1, 'b')
  return out
}
function legacyRadius(item) {
  const r3 = n => Math.round(n * 1000) / 1000
  const n0 = item.seats ?? 0
  const seats = Number.isInteger(n0) ? n0 : Math.floor(n0)
  if (seats < 1) return 0.17
  const hw = item.w / 2
  const hh = item.h / 2
  let spacing
  if (item.shape === 'round' || !item.shape) spacing = (2 * Math.PI * Math.min(hw + 0.22, hh + 0.22)) / seats
  else if (item.shape === 'square' && seats >= 4) spacing = Math.min(item.w, item.h) / Math.ceil(seats / 4)
  else spacing = (item.w >= item.h ? item.w : item.h) / Math.ceil(seats / 2)
  return Math.max(0.05, Math.min(0.17, r3(spacing * 0.42)))
}
/** สุ่มแบบกำหนดผลได้ (ผลเดิมทุกครั้งที่รัน) */
function prng(seed) {
  let s = seed >>> 0
  return () => {
    s = (s + 0x6D2B79F5) >>> 0
    let x = Math.imul(s ^ (s >>> 15), 1 | s)
    x ^= x + Math.imul(x ^ (x >>> 7), 61 | x)
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296
  }
}

const T = (shape, seats, w, h, extra = {}) => ({ id: `t-${shape}-${seats}`, type: 'table', x: 5, y: 5, rot: 0, shape, role: 'guest', w, h, seats, ...extra })
function cyclicEq(a, b) {
  if (a.length !== b.length || a.length === 0) return false
  const s = b.indexOf(a[0])
  return s >= 0 && a.every((k, i) => k === b[(s + i) % b.length])
}

export default async function chairsTests(t) {
  const C = await t.load('lib/seatingChairs.ts')

  t.test('รหัสเก้าอี้ต่อรูปทรง/จำนวนที่นั่ง = ชุดเดียวกับฐานข้อมูล ; นอกช่วง 1–60 = ว่าง', () => {
    for (const [shape, n, keys] of CHAIR_KEY_VECTORS) t.eq(C.chairKeys(shape, n), keys, `${shape} ${n}`)
    for (const n of [0, 61, 2.5, undefined]) t.eq(C.chairKeys('rect', n), [], `rect ${n}`)
    t.eq(C.chairKeys(undefined, 3), ['r1', 'r2', 'r3'], 'ไม่ระบุรูปทรง = กลม (เหมือน ItemShape)')
  })

  t.test('ตำแหน่งเก้าอี้เหมือนที่วาดมาตั้งแต่ fix-12 ทุกจุด + รหัสตรงกับ chairKeys (ทุกรูปทรง 1–60 ที่)', () => {
    const shapes = [['round', 1.8, 1.8], ['round', 2.4, 1.6], ['rect', 6, 0.9], ['rect', 0.9, 6], ['rect', 1.6, 1.4], ['square', 1.2, 1.2]]
    for (const [shape, w, h] of shapes) {
      for (let n = 1; n <= 60; n++) {
        const item = T(shape, n, w, h)
        const slots = C.chairSlots(item)
        t.eq(slots.map(s => s.key), C.chairKeys(shape, n), `${shape} ${w}×${h} ${n} รหัส`)
        if (n <= 24) t.eq(slots.map(s => ({ x: s.x, y: s.y })), legacyChairs(item), `${shape} ${w}×${h} ${n} ตำแหน่ง`)
      }
    }
    t.eq(C.chairSlots({ ...T('rect', 4, 2, 1), type: 'stage' }), [], 'ไม่ใช่โต๊ะ = ไม่มีเก้าอี้')
    t.eq(C.chairSlots(T('rect', 61, 2, 1)), [], 'เกิน 60 = ไม่มี')
  })

  t.test('ลำดับรอบโต๊ะตามเข็มนาฬิกา (โต๊ะยาวนอน/ตั้ง, กลม, จัตุรัส)', () => {
    t.ok(cyclicEq(C.perimeterKeys(T('rect', 18, 6, 0.9)), [...range('a', 9), ...range('b', 9).reverse()]), 'โต๊ะยาวนอน: a1→a9 แล้ว b9→b1')
    t.ok(cyclicEq(C.perimeterKeys(T('rect', 6, 0.9, 3)), ['a1', 'b1', 'b2', 'b3', 'a3', 'a2']), 'โต๊ะยาวตั้ง: ขวาลง ซ้ายขึ้น')
    t.ok(cyclicEq(C.perimeterKeys(T('round', 4, 1.8, 1.8)), ['r1', 'r2', 'r3', 'r4']), 'กลม r1 บนสุด วนตามเข็ม')
    t.ok(cyclicEq(C.perimeterKeys(T('square', 8, 1.2, 1.2)), ['a1', 'a2', 'b1', 'b2', 'c1', 'c2', 'd1', 'd2']), 'จัตุรัส 4 ด้าน')
  })

  t.test('รูปแบบเลข: วนรอบโต๊ะ (ตาม/ทวนเข็ม) / ฝั่งละชุด / คี่-คู่ / อักษรนำหน้า / เลขแก้เอง / รูปแบบใช้ไม่ได้กับโต๊ะกลม = วนรอบ', () => {
    const L = T('rect', 18, 6, 0.9)
    const gen = (cfg, item = L) => C.generateLabels(item, { dir: 'cw', first: 1, ...cfg })
    const sides = gen({ scheme: 'sides', start: 'a1' })
    t.eq([sides.a1, sides.a9, sides.b1, sides.b9], ['1', '9', '10', '18'], 'ฝั่งละชุด เริ่มมุม a1')
    const sidesR = gen({ scheme: 'sides', start: 'a9' })
    t.eq([sidesR.a9, sidesR.a1, sidesR.b9, sidesR.b1], ['1', '9', '10', '18'], 'ฝั่งละชุด เริ่มปลายอีกด้าน (ทั้งสองฝั่งเริ่มปลายเดียวกัน)')
    const sidesB = gen({ scheme: 'sides', start: 'b1' })
    t.eq([sidesB.b1, sidesB.b9, sidesB.a1, sidesB.a9], ['1', '9', '10', '18'], 'ฝั่งละชุด เริ่มฝั่ง b')
    const odd = gen({ scheme: 'oddeven', start: 'a1', first: 19 })
    t.eq([odd.a1, odd.b1, odd.a2, odd.b2, odd.a9, odd.b9], ['19', '20', '21', '22', '35', '36'], 'คี่-คู่ คนละฝั่ง ต่อเลข 19')
    const odd17 = gen({ scheme: 'oddeven', start: 'b1' }, T('rect', 17, 6, 0.9))
    t.eq([odd17.b1, odd17.a1, odd17.b8, odd17.a8, odd17.a9], ['1', '2', '15', '16', '17'], 'ฝั่งยาวกว่าได้เลขท้ายสุด ไม่ข้ามเลข')
    const cw = gen({ scheme: 'around', start: 'a1' })
    t.eq([cw.a1, cw.a9, cw.b9, cw.b1], ['1', '9', '10', '18'], 'วนรอบตามเข็ม')
    const ccw = gen({ scheme: 'around', start: 'a1', dir: 'ccw' })
    t.eq([ccw.a1, ccw.b1, ccw.b9, ccw.a9, ccw.a2], ['1', '2', '10', '11', '18'], 'วนรอบทวนเข็ม')
    const R = T('round', 10, 1.8, 1.8)
    t.eq(Object.values(gen({ scheme: 'around', start: 'r1' }, R)), range('', 10).map(s => s), 'กลม r1..r10 = 1..10')
    const r3 = gen({ scheme: 'around', start: 'r3', dir: 'ccw' }, R)
    t.eq([r3.r3, r3.r2, r3.r1, r3.r10], ['1', '2', '3', '4'], 'กลม เริ่ม r3 ทวนเข็ม')
    t.eq(gen({ scheme: 'sides', start: 'r1' }, R), gen({ scheme: 'around', start: 'r1' }, R), 'ฝั่งละชุดใช้กับโต๊ะกลมไม่ได้ = วนรอบ')
    const pre = gen({ scheme: 'sides', start: 'a1', prefix: 'A', manual: { a3: 'VIP' } })
    t.eq([pre.a1, pre.a3, pre.b9], ['A1', 'VIP', 'A18'], 'อักษรนำหน้า + เลขแก้เอง')
  })

  t.test('เก้าอี้เริ่มต้นของฝั่งละชุด/คี่-คู่ = มุมโต๊ะที่ใกล้ที่สุด ; ค่าเริ่มต้นเมื่อเพิ่งเปิดเลขที่นั่ง', () => {
    const L = T('rect', 18, 6, 0.9)
    t.eq([C.normalizeStart(L, 'sides', 'a3'), C.normalizeStart(L, 'sides', 'a6'), C.normalizeStart(L, 'oddeven', 'b5'), C.normalizeStart(L, 'around', 'b5')],
      ['a1', 'a9', 'b1', 'b5'])
    t.eq(C.defaultSeatNo(L, 19), { scheme: 'sides', start: 'a1', dir: 'cw', first: 19, labels: C.generateLabels(L, { scheme: 'sides', start: 'a1', dir: 'cw', first: 19 }) })
    t.eq(C.defaultSeatNo(T('round', 8, 1.6, 1.6)).scheme, 'around')
    t.eq(C.schemesFor('rect'), ['around', 'sides', 'oddeven'])
    t.eq(C.schemesFor('square'), ['around'])
  })

  t.test('syncSeatNo: ไม่เปลี่ยน = ชิ้นเดิม ; เพิ่ม/ลดที่นั่ง เปลี่ยนรูปทรง = คำนวณเลขใหม่ (ตัดเลขแก้เองของเก้าอี้ที่หายไป)', () => {
    const base = T('rect', 18, 6, 0.9)
    const item = { ...base, seatno: C.defaultSeatNo(base) }
    t.ok(C.syncSeatNo(item) === item, 'ไม่มีอะไรเปลี่ยน = ตัวเดิม')
    const doc = { v: 1, room: { w: 30, d: 20 }, grid: 0.5, view_rot: 0, bg: null, items: [item, T('round', 8, 1.6, 1.6)] }
    t.ok(C.syncDocSeatNo(doc) === doc, 'ผังเดิม = ตัวเดิม')
    const withManual = { ...item, seatno: { ...item.seatno, manual: { b9: 'VIP' }, labels: { ...item.seatno.labels, b9: 'VIP' } } }
    t.ok(C.syncSeatNo(withManual) === withManual, 'เลขแก้เองที่ตรงอยู่แล้ว = ตัวเดิม')
    const more = C.syncSeatNo({ ...withManual, seats: 20 })
    t.eq(Object.keys(more.seatno.labels).length, 20)
    t.eq([more.seatno.labels.a10, more.seatno.labels.b9, more.seatno.labels.b10], ['10', 'VIP', '20'])
    const less = C.syncSeatNo({ ...withManual, seats: 16 })
    t.eq([Object.keys(less.seatno.labels).length, less.seatno.manual, less.seatno.labels.b8], [16, undefined, '16'])
    const round = C.syncSeatNo({ ...item, shape: 'round', w: 1.8, h: 1.8, seats: 10 })
    t.eq([round.seatno.scheme, round.seatno.start, round.seatno.labels.r10], ['around', 'r1', '10'])
    const doc2 = C.syncDocSeatNo({ ...doc, items: [{ ...item, seats: 20 }, doc.items[1]] })
    t.ok(doc2 !== doc && doc2.items[1] === doc.items[1], 'เปลี่ยนเฉพาะโต๊ะที่ต้องเปลี่ยน')
  })

  t.test('ข้อความเลขที่นั่ง + เลขซ้ำ + รหัสที่ไม่มีแล้ว', () => {
    t.eq(C.formatSeatLabels(['8', '5', '6', '7']), '5–8')
    t.eq(C.formatSeatLabels(['1', '3', '5']), '1, 3, 5')
    t.eq(C.formatSeatLabels(['A2', 'B7', 'A1']), 'A1–A2, B7')
    t.eq(C.formatSeatLabels(['10', '9', '12', 'VIP']), '9–10, 12, VIP')
    t.eq(C.formatSeatLabels([]), '')
    const item = { seatno: { labels: { a1: '1', a2: '2', a3: '3', b1: '1', b2: 'x', b3: 'X' } } }
    t.eq(C.duplicateLabels(item), ['1', 'X'])
    t.eq(C.chairsText(item, ['a3', 'a2', 'zz']), '2–3')
    t.eq(C.validChairs(item, ['a1', 'zz', 'b2']), ['a1', 'b2'])
    t.eq(C.chairsInLabelOrder({ seatno: { labels: { a1: '10', a2: '9', b1: '2' } } }), ['b1', 'a2', 'a1'])
  })

  t.test('เสนอเก้าอี้ติดกัน: ช่วงว่างแรกที่พอ / ต่อรอบหัวโต๊ะ / คี่-คู่ = หันหน้าเข้าหากัน / ว่างไม่พอ = เท่าที่มี / ผลเดิมทุกครั้ง', () => {
    const base = T('rect', 18, 6, 0.9)
    const L = { ...base, seatno: C.defaultSeatNo(base) }
    t.eq(C.suggestChairs(L, new Set(), 4), ['a1', 'a2', 'a3', 'a4'])
    t.eq(C.suggestChairs(L, new Set(range('a', 4)), 4), ['a5', 'a6', 'a7', 'a8'])
    t.eq(C.suggestChairs(L, new Set(range('a', 8)), 4), ['a9', 'b9', 'b8', 'b7'], 'อ้อมหัวโต๊ะ = นั่งติดกัน')
    const oddCfg = { scheme: 'oddeven', start: 'a1', dir: 'cw', first: 1 }
    const O = { ...base, seatno: { ...oddCfg, labels: C.generateLabels(base, oddCfg) } }
    t.eq(C.suggestChairs(O, new Set(), 4), ['a1', 'b1', 'a2', 'b2'], 'คี่-คู่: 1–4 = สองคู่หันหน้าเข้าหากัน')
    const rb = T('round', 10, 1.8, 1.8)
    const R = { ...rb, seatno: C.defaultSeatNo(rb) }
    t.eq(C.suggestChairs(R, new Set(['r3']), 2), ['r1', 'r2'])
    t.eq(C.suggestChairs(R, new Set(['r3']), 4), ['r4', 'r5', 'r6', 'r7'])
    t.eq(C.suggestChairs(R, new Set(['r3']), 8), ['r4', 'r5', 'r6', 'r7', 'r8', 'r9', 'r10', 'r1'], 'ต่อรอบวง')
    t.eq(C.suggestChairs(R, new Set(range('r', 8)), 4), ['r9', 'r10'], 'ว่างไม่พอ = เท่าที่มี')
    t.eq(C.suggestChairs(R, new Set(['r2', 'r5', 'r8']), 5), ['r9', 'r10', 'r1', 'r3', 'r4'], 'ไม่มีช่วงพอ = ช่วงยาวสุดก่อน (r9-r10-r1 ต่อรอบวง)')
    t.eq(C.suggestChairs(R, new Set(), 0), [])
    t.eq(C.suggestChairs(R, new Set(['r3']), 4), C.suggestChairs(R, new Set(['r3']), 4), 'ผลเดิมทุกครั้ง')
  })

  t.test('วางที่นั่งหลายกลุ่มที่โต๊ะเดียว: กันเก้าอี้ของคนที่นั่งอยู่แล้ว / เรียงตามลำดับ / ไม่ซ้ำกัน', () => {
    const base = T('rect', 10, 4, 0.9)
    const L = { ...base, seatno: C.defaultSeatNo(base) }
    const res = C.planChairs(L, [
      { id: 'old', need: 2, chairs: ['a2', 'a3'], keep: true },
      { id: 'p1', need: 1 },
      { id: 'p2', need: 3 },
      { id: 'p3', need: 0 },
    ])
    t.eq([...res.entries()], [['p1', ['a1']], ['p2', ['a4', 'a5', 'b5']], ['p3', []]])
    const all = [...res.values()].flat()
    t.eq(all.length, new Set(all).size, 'ไม่มีเก้าอี้ซ้ำ')
  })

  t.test('เลขแรกที่แนะนำ "ต่อจากโต๊ะก่อนหน้า" + รัศมีเก้าอี้', () => {
    const l1b = T('rect', 18, 6, 0.9, { id: 'l1', prefix: 'L', num: 1 })
    const l1 = { ...l1b, seatno: C.defaultSeatNo(l1b) }
    const l2 = T('rect', 8, 3, 0.9, { id: 'l2', prefix: 'L', num: 2 })
    const l10 = T('rect', 8, 3, 0.9, { id: 'l10', prefix: 'L', num: 10 })
    const doc = { items: [l10, l2, l1] }
    t.eq(C.nextFirstNumber(doc, l2), 19)
    t.eq(C.nextFirstNumber(doc, l10), 19, 'L10 มาหลัง L2 (ไม่มีเลข) → ต่อจาก L1')
    t.eq(C.nextFirstNumber(doc, l1), 1, 'โต๊ะแรก = 1')
    const a1b = T('rect', 4, 2, 0.9, { id: 'a1', prefix: 'A', num: 1 })
    const a1 = { ...a1b, seatno: { ...C.defaultSeatNo(a1b), prefix: 'A', labels: { a1: 'A1', a2: 'A2', b1: 'A3', b2: 'A4' } } }
    t.eq(C.nextFirstNumber({ items: [a1, l2] }, l2, 'A'), 5, 'นับเฉพาะเลขที่ขึ้นต้นด้วยอักษรเดียวกัน')
    t.eq(C.chairRadius(T('round', 10, 1.8, 1.8)), 0.17)
    t.eq(C.chairRadius(T('rect', 8, 2.4, 0.9)), 0.17)
    t.ok(C.chairRadius(T('round', 40, 1.8, 1.8)) < 0.17, 'โต๊ะเก้าอี้แน่น = เก้าอี้เล็กลง')
  })
  // ----- lib/seating.ts: สำเนารหัสเก้าอี้ + ตรวจ/อ่านเลขที่นั่งในผัง + ที่นั่งของแขก -----
  const S = await t.load('lib/seating.ts')
  const uid = n => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`
  const doc = items => ({ v: 1, room: { w: 30, d: 20 }, grid: 0.5, view_rot: 0, bg: null, items })

  t.test('lib/seating.ts: seatChairKeys = chairKeys ทุกรูปทรง 0–61 ที่', () => {
    for (const shape of ['round', 'rect', 'square', undefined]) {
      for (let n = 0; n <= 61; n++) t.eq(S.seatChairKeys(shape, n), C.chairKeys(shape, n), `${shape} ${n}`)
    }
  })

  t.test('lib/seating.ts: เลขที่ตัวแก้ผังสร้าง (ทุกรูปทรง/รูปแบบ/ทิศ 1–60 ที่) ผ่าน normalizeLayout ไม่มีข้อผิดพลาด และไม่ถูกแก้', () => {
    let n = 0
    for (const [shape, w, h] of [['round', 1.8, 1.8], ['rect', 6, 0.9], ['rect', 0.9, 6], ['square', 1.2, 1.2]]) {
      for (let seats = 1; seats <= 60; seats++) {
        for (const scheme of C.schemesFor(shape)) {
          for (const dir of ['cw', 'ccw']) {
            const base = { id: uid(++n), type: 'table', x: 5, y: 5, w, h, rot: 0, shape, role: 'guest', num: n, seats }
            const keys = C.chairKeys(shape, seats)
            const item = C.syncSeatNo({ ...base, seatno: { scheme, start: keys[keys.length - 1], dir, first: 7, labels: {} } })
            const res = S.normalizeLayout(doc([item]))
            if (res.errors.length) { t.eq(res.errors, [], `${shape} ${seats} ${scheme} ${dir}`); return }
            t.eq(res.doc.items[0].seatno, item.seatno, `${shape} ${seats} ${scheme} ${dir}`)
          }
        }
      }
    }
  })

  t.test('lib/seating.ts: normalizeLayout ตรวจเลขที่นั่งด้วยข้อความเดียวกับฐานข้อมูล ; จัดรูปเหมือนฐานข้อมูล', () => {
    const L = (seatno, over = {}) => doc([{ id: uid(1), type: 'table', x: 5, y: 5, w: 6, h: 0.9, rot: 0, shape: 'rect', role: 'guest', prefix: 'L', num: 1, seats: 4, seatno, ...over }])
    const good = { scheme: 'sides', start: 'a1', dir: 'cw', first: 1, labels: { a1: '1', a2: '2', b1: '3', b2: '4' } }
    const errs = (d) => S.normalizeLayout(d).errors
    t.eq(errs(L(good)), [])
    t.eq(S.normalizeLayout(L({ ...good, prefix: '', manual: {}, dir: undefined, junk: 1 })).doc.items[0].seatno, good, 'ตัดอักษรนำหน้าว่าง/เลขแก้เองว่าง/คีย์แปลก ทิศเริ่มต้น cw')
    t.ok(errs(L({ ...good, labels: { ...good.labels, b2: '1' } })).includes('โต๊ะ L1: เลขที่นั่ง 1 ซ้ำกัน'))
    t.ok(errs(L({ ...good, labels: { a1: 'a', a2: 'A', b1: '3', b2: '4' } })).includes('โต๊ะ L1: เลขที่นั่ง A ซ้ำกัน'))
    t.ok(errs(L(good, { seats: 5 })).includes('โต๊ะ L1: เลขที่นั่งไม่ตรงกับเก้าอี้ของโต๊ะ (ต้องมีครบ 5 ที่) — เปิดตัวแก้ผังแล้วบันทึกใหม่'))
    t.ok(errs(L({ ...good, labels: { ...good.labels, a1: '5 6' } })).includes('โต๊ะ L1: เลขที่นั่ง "5 6" ใช้ได้เฉพาะตัวอักษร/ตัวเลข 1–8 ตัว'))
    t.ok(errs(L({ ...good, labels: { ...good.labels, a1: 'ข้าว' } })).length > 0, 'สระไทยใช้ไม่ได้ (ตรงกับฐานข้อมูล)')
    t.ok(errs(L({ ...good, scheme: 'zigzag' })).includes('โต๊ะ L1: รูปแบบเลขที่นั่งไม่ถูกต้อง'))
    t.ok(errs(L({ ...good, scheme: 'sides' }, { shape: 'round', w: 1.8, h: 1.8 })).includes('โต๊ะ L1: โต๊ะกลม/สี่เหลี่ยมจัตุรัสใช้เลขแบบวนรอบโต๊ะเท่านั้น'))
    t.ok(errs(L({ ...good, first: 10000 })).includes('โต๊ะ L1: เลขที่นั่งแรกต้องเป็น 0–9999'))
    t.ok(errs(L({ ...good, prefix: 'ABCD' })).includes('โต๊ะ L1: อักษรนำหน้าเลขที่นั่งใช้ได้เฉพาะตัวอักษร/ตัวเลข ไม่เกิน 3 ตัว'))
    t.ok(errs(L({ ...good, start: 'a9' })).includes('โต๊ะ L1: เก้าอี้เริ่มต้นไม่ถูกต้อง'))
    t.ok(errs(L({ ...good, manual: { r1: 'X' } })).includes('โต๊ะ L1: เลขที่แก้เองไม่ถูกต้อง'))
    t.ok(errs(L({ ...good, labels: undefined })).includes('โต๊ะ L1: ยังไม่มีเลขของเก้าอี้ — เปิดตัวแก้ผังแล้วบันทึกใหม่'))
    t.ok(errs(L('x')).includes('โต๊ะ L1: เลขที่นั่งไม่ถูกต้อง'))
    const anon = doc([{ id: uid(2), type: 'table', x: 5, y: 5, w: 2, h: 0.9, rot: 0, shape: 'rect', role: 'guest', seats: 2,
      seatno: { scheme: 'sides', start: 'a1', first: 1, labels: { a1: '1', b1: '1' } } }])
    t.ok(errs(anon).includes('รายการที่ 1 (table): เลขที่นั่ง 1 ซ้ำกัน'), 'โต๊ะไม่มีเลข/ชื่อ = บอกลำดับรายการ')
    t.ok(!('seatno' in S.normalizeLayout(L(null)).doc.items[0]), 'null = ไม่มีเลขที่นั่ง')
  })

  t.test('lib/seating.ts: parseLayoutDoc อ่านเลขที่นั่งแบบยอมให้ผ่าน ; parseSeatParty อ่านที่นั่ง', () => {
    const raw = doc([{ id: uid(3), type: 'table', x: 5, y: 5, w: 6, h: 0.9, rot: 0, shape: 'rect', role: 'guest', seats: 4,
      seatno: { scheme: 'oddeven', start: 'b2', dir: 'ccw', first: 19, prefix: 'A', manual: { a1: 'VIP', zz: 'x' }, labels: { a1: 'VIP', a2: 'A21', b1: 'A20', zz: '9', b2: 7 } } }])
    t.eq(S.parseLayoutDoc(raw).items[0].seatno,
      { scheme: 'oddeven', start: 'b2', dir: 'ccw', first: 19, prefix: 'A', manual: { a1: 'VIP' }, labels: { a1: 'VIP', a2: 'A21', b1: 'A20' } })
    t.ok(!('seatno' in S.parseLayoutDoc(doc([{ ...raw.items[0], seatno: { scheme: 'sides' } }])).items[0]), 'ไม่มี labels = ไม่มีเลขที่นั่ง')
    const p = S.parseSeatParty({ id: 'p1', table_id: 't1', chairs: ['a1', 'a1', 'zz', 3, 'b2'] })
    t.eq(p.chairs, ['a1', 'b2'])
    t.eq(S.parseSeatParty({ id: 'p1', table_id: 't1' }).chairs, null, 'ไม่มีคีย์ = ยังไม่เลือกที่นั่ง')
    t.eq(S.parseSeatParty({ id: 'p1', table_id: null, chairs: ['a1'] }).chairs, null, 'ไม่มีโต๊ะ = ไม่มีที่นั่ง')
  })
  // ----- 08/12/2569 ฟอร์มโต๊ะ (รูปแบบโต๊ะ + ที่นั่ง + การนั่ง) + เหลี่ยมนั่งรอบโต๊ะแบ่งเก้าอี้ตามความยาวด้าน -----
  const I = await t.load('lib/seatingItems.ts')
  const sideOf = s => s.side

  t.test('08/12 เก้าอี้: ชุดรหัสเท่ากับ chairKeys() (= ฐานข้อมูล) ทุกรูปทรง/ที่นั่ง/กว้าง/ยาว (สุ่ม 3,000 แบบ + ทุกที่นั่ง 1–60 ของโต๊ะยาวมาก)', () => {
    const rnd = prng(20261208)
    let bad = 0
    for (let k = 0; k < 3000; k++) {
      const shape = ['round', 'rect', 'square', undefined][Math.floor(rnd() * 4)]
      const seats = 1 + Math.floor(rnd() * 60)
      const w = Math.round((0.1 + rnd() * 12) * 1000) / 1000
      const h = Math.round((0.1 + rnd() * (rnd() < 0.5 ? 1.5 : 12)) * 1000) / 1000
      const slots = C.chairSlots(T(shape, seats, w, h))
      const keys = C.chairKeys(shape, seats)
      if (JSON.stringify(slots.map(s => s.key).slice().sort()) !== JSON.stringify(keys.slice().sort()) || slots.length !== keys.length) bad++
    }
    t.eq(bad, 0, 'ชุดรหัสตรงทุกแบบ')
    for (const [w, h] of [[20, 0.9], [0.9, 20], [6, 0.5], [1.2, 3.6]]) {
      for (let n = 1; n <= 60; n++) {
        const slots = C.chairSlots(T('square', n, w, h))
        t.eq(slots.map(s => s.key), C.chairKeys('square', n), `square ${w}×${h} ${n}: รหัสเรียงตามฐานข้อมูล (ตามเข็มนาฬิกา)`)
        t.eq(new Set(slots.map(s => `${s.x},${s.y}`)).size, n, `square ${w}×${h} ${n}: ไม่มีเก้าอี้ทับตำแหน่งกัน`)
      }
    }
  })

  t.test('08/12 เก้าอี้: เหมือนเดิมทุกตัวอักษร (รหัส/ด้าน/ลำดับ/ตำแหน่ง/รัศมี) — กลม ยาว ทุกขนาด และเหลี่ยมนั่งรอบโต๊ะที่กว้าง = ยาว', () => {
    const rnd = prng(8122569)
    const sizes = [[1.8, 1.8], [2.4, 1.6], [6, 0.9], [0.9, 6], [1.6, 1.4], [1.2, 1.2], [0.7, 0.7], [3, 3], [1.234, 1.234]]
    for (let k = 0; k < 40; k++) {
      const a = Math.round((0.1 + rnd() * 10) * 1000) / 1000
      sizes.push([a, Math.round((0.1 + rnd() * 10) * 1000) / 1000], [a, a])
    }
    let n = 0
    let bad = 0
    for (const [w, h] of sizes) {
      for (const shape of ['round', 'rect', 'square', undefined]) {
        if (shape === 'square' && w !== h) continue
        for (let seats = 0; seats <= 61; seats++) {
          const item = T(shape, seats, w, h)
          n++
          if (JSON.stringify(C.chairSlots(item)) !== JSON.stringify(legacySlots(item))) bad++
          if (C.chairRadius(item) !== legacyRadius(item)) bad++
        }
      }
    }
    // เหลี่ยม < 4 ที่ (สองฝั่งตามด้านยาวเหมือนเดิม) ทุกขนาด
    for (const [w, h] of sizes) {
      for (let seats = 1; seats <= 3; seats++) {
        const item = T('square', seats, w, h)
        n++
        if (JSON.stringify(C.chairSlots(item)) !== JSON.stringify(legacySlots(item)) || C.chairRadius(item) !== legacyRadius(item)) bad++
      }
    }
    t.ok(n > 10000, `เทียบ ${n} แบบ`)
    t.eq(bad, 0, 'ไม่ต่างจากเดิมเลย')
  })

  t.test('08/12 เหลี่ยมนั่งรอบโต๊ะที่ยาว: จำนวนต่อด้านตามความยาวด้าน (เศษมากสุด เศษเท่ากัน = ด้านก่อน) ; side = ด้านจริง ; วนเลขตามเข็มจริง', () => {
    t.eq(C.squareSideCounts(2.4, 0.9, 10), [4, 1, 4, 1], '2.4×0.9 10 ที่ = หัวโต๊ะละ 1')
    t.eq(C.squareSideCounts(3, 1, 10), [4, 1, 4, 1])
    t.eq(C.squareSideCounts(4, 0.9, 4), [2, 0, 2, 0], '4 ที่บนโต๊ะยาว = สองด้านยาว (สัดส่วนจริง)')
    t.eq(C.squareSideCounts(1.8, 0.9, 7), [3, 1, 2, 1], 'เศษ: ด้านบนได้ก่อน')
    t.eq(C.squareSideCounts(0.9, 2.4, 10), [1, 4, 1, 4], 'โต๊ะตั้ง = ด้านขวา/ซ้ายยาว')
    t.eq(C.squareSideCounts(1.2, 1.2, 10), [3, 3, 2, 2], 'จัตุรัส = แบบเดิม (i % 4)')
    t.eq(C.squareSideCounts(1.2, 1.2, 4), [1, 1, 1, 1])
    for (let n = 4; n <= 60; n++) {
      const per = C.squareSideCounts(5, 2, n)
      t.eq(per[0] + per[1] + per[2] + per[3], n, `${n} ที่ ครบ`)
      t.ok([5, 2, 5, 2].every((len, s) => Math.abs(per[s] - (n * len) / 14) < 1), `${n} ที่ ต่างจากสัดส่วนจริงไม่ถึง 1 ตัวทุกด้าน`)
    }
    const L = T('square', 10, 2.4, 0.9)
    const slots = C.chairSlots(L)
    t.eq(slots.map(s => s.key), ['a1', 'a2', 'a3', 'b1', 'b2', 'b3', 'c1', 'c2', 'd1', 'd2'], 'รหัสลำดับฐานข้อมูล')
    t.eq(slots.map(sideOf), ['a', 'a', 'a', 'a', 'b', 'c', 'c', 'c', 'c', 'd'], 'side = ด้านที่วางจริง (b1 อยู่ด้านบน)')
    t.eq(slots.map(s => s.i), [1, 2, 3, 4, 1, 1, 2, 3, 4, 1], 'i = ลำดับในด้านนั้น')
    t.ok(slots.slice(0, 4).every(s => s.y < -0.45) && slots[4].x > 1.2 && slots.slice(5, 9).every(s => s.y > 0.45) && slots[9].x < -1.2, 'ตำแหน่งบน/ขวา/ล่าง/ซ้าย')
    t.eq([slots[4].y, slots[9].y], [0, 0], 'หัวโต๊ะ 1 ตัวอยู่กลางด้าน')
    t.eq(slots[0], { key: 'a1', side: 'a', i: 1, x: -0.72, y: -0.67 }, 'ระยะในด้าน = ยาว/(จำนวน+1) แบบเดิม')
    t.ok(cyclicEq(C.perimeterKeys(L), ['a1', 'a2', 'a3', 'b1', 'b2', 'b3', 'c1', 'c2', 'd1', 'd2']), 'รอบโต๊ะตามเข็มนาฬิกาจริง')
    const lab = C.generateLabels(L, { scheme: 'around', start: 'a1', dir: 'cw', first: 1 })
    t.eq(['a1', 'a2', 'a3', 'b1', 'b2', 'b3', 'c1', 'c2', 'd1', 'd2'].map(k => lab[k]), range('', 10), 'วนรอบโต๊ะ 1–10 ตามเข็มจริง (ด้านบน 1–4, หัวขวา 5, ล่าง 6–9, หัวซ้าย 10)')
    const sn = C.defaultSeatNo(L)
    t.eq([sn.scheme, sn.start], ['around', 'a1'])
    const old = { ...L, w: 1.2, h: 1.2, seatno: C.defaultSeatNo({ ...L, w: 1.2, h: 1.2 }) }
    const stretched = C.syncSeatNo({ ...old, w: 2.4, h: 0.9 })
    t.eq(stretched.seatno.labels, lab, 'ยืดโต๊ะ = เลขวนรอบคำนวณใหม่ตามตำแหน่งใหม่ (ชุดรหัสเดิม)')
    t.eq(Object.keys(stretched.seatno.labels).sort(), Object.keys(old.seatno.labels).sort(), 'ชุดรหัสไม่เปลี่ยน (ฐานข้อมูลรับได้ ไม่ต้องล้างที่นั่งแขก)')
    t.ok(C.chairRadius(L) === 0.17 && C.chairRadius(T('square', 40, 2.4, 0.9)) < 0.17, 'รัศมีเก้าอี้ตามด้านที่แน่นสุด')
  })

  t.test('08/12 ฟอร์มโต๊ะ: รูปแบบโต๊ะ + การนั่ง → รูปทรงเดิมในฐานข้อมูล ; ชนิด "tbl:" ; โต๊ะใหม่ ; แผงเลือกของ', () => {
    t.eq([I.tableShapeOf('round', 'facing'), I.tableShapeOf('round', 'around'), I.tableShapeOf('rect', 'facing'), I.tableShapeOf('rect', 'around')],
      ['round', 'round', 'rect', 'square'], 'กลม = round ; เหลี่ยม + สองฝั่ง = rect ; เหลี่ยม + รอบโต๊ะ = square')
    t.eq([I.tableFormOf('round'), I.tableFormOf('rect'), I.tableFormOf('square'), I.tableFormOf(undefined)],
      [{ form: 'round', seating: 'around' }, { form: 'rect', seating: 'facing' }, { form: 'rect', seating: 'around' }, { form: 'round', seating: 'around' }])
    for (const s of ['round', 'rect', 'square']) t.eq(I.tableShapeOf(I.tableFormOf(s).form, I.tableFormOf(s).seating), s, `ไป-กลับ ${s}`)
    t.eq([I.TABLE_SHAPE_LABEL.round, I.TABLE_SHAPE_LABEL.rect, I.TABLE_SHAPE_LABEL.square], ['กลม', 'เหลี่ยม · นั่งสองฝั่ง', 'เหลี่ยม · นั่งรอบโต๊ะ'])
    t.eq([I.TABLE_FORM_LABEL.round, I.TABLE_FORM_LABEL.rect, I.TABLE_SEATING_LABEL.facing, I.TABLE_SEATING_LABEL.around],
      ['กลม', 'เหลี่ยม', 'นั่งสองฝั่งตรงข้าม (ตามด้านยาว)', 'นั่งรอบโต๊ะ'])
    t.eq(I.TABLE_SEATS_MAX, S.LAYOUT_LIMITS.seatsMax, 'ที่นั่งสูงสุดตรงกับ lib/seating.ts')
    t.eq([I.tableKind('square', 10), I.tableKind('round', 0), I.tableKind('rect', 99)], ['tbl:square:10', 'tbl:round:1', 'tbl:rect:60'])
    t.eq(I.parseTableKind('tbl:rect:12'), { shape: 'rect', seats: 12 })
    for (const bad of ['tbl:oval:8', 'tbl:rect:0', 'tbl:rect:61', 'tbl:rect:', 'round10', 'table', 'tbl:rect:08', 'tbl:square:1.5']) t.eq(I.parseTableKind(bad), null, bad)
    const existing = [{ id: uid(901), type: 'table', x: 0, y: 0, w: 1, h: 1, rot: 0, num: 1 }]
    for (const [kind, shape, seats, w, h] of [['tbl:round:10', 'round', 10, 1.8, 1.8], ['tbl:rect:12', 'rect', 12, 3.6, 0.9], ['tbl:square:10', 'square', 10, 2.4, 0.9]]) {
      const it = I.newItem(kind, { x: 3, y: 4 }, existing)
      t.eq([it.type, it.shape, it.seats, it.w, it.h, it.role, it.num, it.x, it.y, it.rot], ['table', shape, seats, w, h, 'guest', 2, 3, 4, 0], kind)
      t.ok(!('stoves' in it) && !('name' in it), `${kind} ไม่มีเตา/ชื่อ`)
      t.eq(S.normalizeLayout(doc([it])).errors, [], `${kind} ผ่านการตรวจผัง`)
    }
    const tables = I.PALETTE_SECTIONS.find(s => s.category === 'tables')
    t.eq(tables.entries, [{ key: 'table', label: 'โต๊ะ', type: 'table' }], 'หมวดโต๊ะ = ฟอร์มเดียว (ไม่มีปุ่มโต๊ะสำเร็จรูป 11 แบบ)')
    t.eq(I.TABLE_PRESETS.length, 11, 'คีย์โต๊ะสำเร็จรูปยังอยู่ (ผังเก่า/ops ยังใช้ได้)')
    t.eq(I.newItem('round10', { x: 0, y: 0 }, []).w, 1.8, 'คีย์เดิม round10 ยังสร้างโต๊ะได้')
    const pal = t.readText('components/seating/editor/Palette.tsx')
    t.ok(pal.includes('tableKind(shape, n)') && pal.includes('tableShapeOf(form, seating)') && pal.includes('max={TABLE_SEATS_MAX}'), 'แผงเลือกของส่ง tbl:<รูปทรง>:<ที่นั่ง> ตามที่เลือก')
    const ed = t.readText('components/seating/editor/Editor.tsx')
    t.ok(ed.includes('parseTableKind(kind) !== null'), 'ตัวแก้ผังรับชนิด tbl:')
    const pp = t.readText('components/seating/editor/PropertiesPanel.tsx')
    t.ok(pp.includes('<TableFormControls') && !pp.includes('applyTablePreset') && !pp.includes('>รูปทรง<'), 'แผงรายละเอียด: รูปแบบโต๊ะ + การนั่ง แทนช่องรูปทรง/เปลี่ยนเป็น…')
    t.ok(/shape !== 'rect' && item\.seatno && item\.seatno\.scheme !== 'around'\) patch\.seatno = \{ \.\.\.item\.seatno, scheme: 'around' \}/.test(pp), 'เปลี่ยนเป็นนั่งรอบโต๊ะ/กลม = เลขที่นั่งวนรอบโต๊ะ')
  })

  t.test('08/12 ขนาดเริ่มต้นจากจำนวนที่นั่ง: กลมตรงกับโต๊ะสำเร็จรูปเดิม ; ยาวเดิม ; นั่งรอบโต๊ะได้หัวโต๊ะละ 1 ตัวทุกจำนวน 4–60', () => {
    const preset = k => I.TABLE_PRESETS.find(p => p.key === k)
    for (const k of ['round8', 'round10', 'round12']) {
      const p = preset(k)
      t.eq(I.defaultTableSize('round', p.seats), { w: p.w, h: p.h }, `${k} = ${p.w} ม.`)
    }
    t.eq(I.defaultTableSize('rect', 8), { w: preset('rect8').w, h: preset('rect8').h }, 'โต๊ะยาว 8 ที่ = 2.4 × 0.9')
    t.eq(I.defaultTableSize('square', 4), { w: 1.2, h: 0.9 })
    t.eq(I.defaultTableSize('square', 10), { w: 2.4, h: 0.9 })
    t.eq(I.defaultTableSize('rect', 1), { w: 1.2, h: 0.9 }, 'อย่างน้อย 1.2 ม.')
    t.eq(I.defaultTableSize('round', 1), { w: 0.8, h: 0.8 })
    t.eq(I.defaultTableSize('rect', 60), { w: 18, h: 0.9 })
    for (let n = 1; n <= 60; n++) {
      const r = I.defaultTableSize('round', n)
      t.ok(r.w === r.h && Math.abs(r.w - (0.6 + 0.12 * n)) < 0.1 && Math.round(r.w * 10) === r.w * 10, `กลม ${n}: ≈ 0.6 + 0.12×ที่นั่ง ปัดขึ้น 10 ซม.`)
      t.eq(C.chairRadius(T('round', n, r.w, r.h)), legacyRadius(T('round', n, r.w, r.h)))
      const f = I.defaultTableSize('rect', n)
      const fs = C.chairSlots(T('rect', n, f.w, f.h))
      t.ok(fs.every(s => s.side === 'a' || s.side === 'b') && f.h === 0.9 && f.w === Math.max(120, Math.ceil(n / 2) * 60) / 100, `สองฝั่ง ${n}: เก้าอี้ 2 ด้านยาว ด้านละ ≤ ${Math.ceil(n / 2)} ตัว × 0.6 ม.`)
      t.ok(C.chairRadius(T('rect', n, f.w, f.h)) === 0.17, `สองฝั่ง ${n}: เก้าอี้ไม่แน่นเกิน`)
      if (n < 4) continue
      const a = I.defaultTableSize('square', n)
      const per = C.squareSideCounts(a.w, a.h, n)
      t.ok(per[1] === 1 && per[3] === 1 && per[0] - per[2] >= 0 && per[0] - per[2] <= 1, `รอบโต๊ะ ${n}: ${per.join('-')} หัวโต๊ะละ 1`)
      t.ok(C.chairRadius(T('square', n, a.w, a.h)) === 0.17, `รอบโต๊ะ ${n}: เก้าอี้ไม่แน่นเกิน`)
    }
  })

  t.test('08/12 ผัง 3 มิติ: เหลี่ยมนั่งรอบโต๊ะจัดเก้าอี้ตามจำนวนต่อด้านเดียวกับผัง 2 มิติ', async () => {
    const M = await t.load('lib/seatingMap3d.ts')
    const deps = { catalog: I.ITEM_CATALOG, chairSlots: C.chairSlots, chairRadius: C.chairRadius }
    const strips = (w, h, seats) => {
      const tb = { id: uid(950), type: 'table', x: 10, y: 8, w, h, rot: 0, shape: 'square', role: 'guest', num: 1, seats }
      const html = M.buildScene3d({ room: { w: 20, d: 16 }, viewRot: 0, items: [tb], mode: 'staff' }, deps).worldHtml
      return [...html.matchAll(/calc\(100% \/ (\d+)\) 100% repeat-x/g)].map(m => Number(m[1])).sort((p, q) => p - q)
    }
    const want = per => per.filter(c => c > 0).flatMap(c => [c, c]).sort((p, q) => p - q)
    t.eq(strips(2.4, 0.9, 10), want([4, 1, 4, 1]), 'โต๊ะยาว 10 ที่: 4-1-4-1 (ที่นั่ง + พนักพิง)')
    t.eq(strips(1.2, 1.2, 10), want([3, 3, 2, 2]), 'จัตุรัส: แบบเดิม 3-3-2-2')
    t.eq(strips(4, 0.9, 4), want([2, 0, 2, 0]), 'ด้านที่ไม่มีเก้าอี้ไม่วาด')
    const map3d = t.readText('lib/seatingMap3d.ts')
    t.ok(!/per\[i % 4\]\+\+\r?\n/.test(map3d.split('function squareChairs')[1].split('\n').slice(0, 6).join('\n')), '3 มิติไม่แบ่ง i % 4 เองแล้ว (นับจาก deps.chairSlots)')
  })

  // 08/12/2569 บอส: "ขนาดกว้างยาวต้องเพิ่มหน่วยที่ท้ายสุด … หน่วยเดียวไปเลย" → ทุกช่องความยาว = ม. ในช่องด้านขวา ; หมุน = ° ; จำนวน = ไม่มีหน่วย
  t.test('08/12 หน่วยท้ายช่อง: ช่องเมตรทุกช่อง "ม." · หมุน "°" · จำนวนไม่มีหน่วย · ป้ายไม่มี "(เมตร)" ซ้ำ', () => {
    const fields = t.readText('components/seating/editor/fields.tsx')
    t.ok(/m: \{ short: 'ม\.', sr: 'เมตร', pad: 'pr-9' \}/.test(fields) && /deg: \{ short: '°', sr: 'องศา', pad: 'pr-7' \}/.test(fields), 'หน่วย ม./° + ข้อความอ่านจอ + เว้นขวา')
    t.ok(/<UnitBox unit=\{unit\}>\s*<input[\s\S]*?className=\{unitInputClass\(unit\)\}/.test(fields), 'NumField: ช่องอยู่ในกล่องหน่วย + เว้นขวา')
    t.ok(/aria-hidden="true" data-unit=\{unit\}[\s\S]*?pointer-events-none/.test(fields), 'หน่วยไม่บังการแตะ + โปรแกรมอ่านจอไม่อ่านซ้ำ')
    t.ok(!/suffix/.test(fields), 'เลิกใช้ป้าย "(องศา)" แบบเก่า')
    const METRE = /^(X|Y|กว้าง|ยาว|ลึก|เส้นผ่านศูนย์กลาง)$/
    const files = ['PropertiesPanel', 'RoomPanel', 'BgImageDialog', 'SeatNumbersPanel'].map(f => [f, t.readText(`components/seating/editor/${f}.tsx`)])
    let metres = 0
    for (const [f, src] of files) {
      for (const m of src.matchAll(/<NumField label="([^"]+)"([^>]*)/g)) {
        const [, label, rest] = m
        const unit = /unit="(m|deg)"/.exec(rest)?.[1] ?? null
        if (METRE.test(label)) { metres++; t.eq(unit, 'm', `${f}: ${label} = ม.`) }
        else if (label === 'หมุน') t.eq(unit, 'deg', `${f}: หมุน = °`)
        else t.eq(unit, null, `${f}: ${label} = จำนวน ไม่มีหน่วย`)
      }
      t.ok(!/\(เมตร\)/.test(src), `${f}: ไม่มี "(เมตร)" ในป้ายแล้ว (หน่วยอยู่ในช่อง)`)
    }
    t.eq(metres, 10, 'ช่องเมตรในตัวแก้ผัง 10 ช่อง (ชิ้น X Y เส้นผ่านศูนย์กลาง กว้าง ยาว · ห้อง กว้าง ลึก · รูปพื้นหลัง X Y กว้าง)')
    for (const [p, n] of [['components/seating/editor/CalibrateOverlay.tsx', 1], ['components/seating/events/NewEventForm.tsx', 2], ['components/seating/venues/NewVenueDialog.tsx', 2]]) {
      const src = t.readText(p)
      t.eq((src.match(/<UnitBox unit="m">\s*<input [^>]*className=\{unitInputClass\('m'\)\}/g) || []).length, n, `${p}: ช่องเมตร ${n} ช่องมี ม.`)
      t.ok(!/\(เมตร\)<\/label>/.test(src), `${p}: ป้ายไม่มี "(เมตร)" ซ้ำ`)
    }
  })

  // บอส 08/12/2569: "ให้แถบทางซ้ายถูกย่อเก็บไว้เป็นไอคอนเพิ่มวัตถุ แล้วสามารถกดพิมค้นหาได้ ... อยากได้การจัดผังให้เกือบเต็มจอ"
  t.test('08/12 แผงเพิ่มวัตถุ: ย่อเก็บเป็นปุ่มโดยค่าเริ่มต้น · แผงลอยค้นหาได้ (ฟอร์มโต๊ะบนสุด) · ปักข้างผังได้ · เต็มจอ · ผังเก็บถาวรไม่มีปุ่มเพิ่ม', async () => {
    const ed = t.readText('components/seating/editor/Editor.tsx')
    const tb = t.readText('components/seating/editor/Toolbar.tsx')
    const pal = t.readText('components/seating/editor/Palette.tsx')
    // ไม่มีแถบซ้ายถาวรแบบเดิม ; ค่าเริ่มต้น = ปิดแผง / ไม่ปัก / ไม่เต็มจอ ; จำในเครื่อง
    t.ok(!ed.includes('xl:grid-cols-[12rem') && !ed.includes("sheet === 'palette'"), 'ไม่มีแถบของซ้ายถาวร/ชีตแผงของเดิม')
    t.ok(/const \[paletteOpen, setPaletteOpen\] = useState\(false\)/.test(ed) && /const \[docked, setDocked\] = useState\(false\)/.test(ed) && /const \[fullscreen, setFullscreen\] = useState\(false\)/.test(ed), 'ค่าเริ่มต้น: ย่อเก็บ ไม่เต็มจอ')
    t.ok(ed.includes("PREF_PALETTE = 'seat-editor-palette'") && ed.includes("PREF_FULLSCREEN = 'seat-editor-fullscreen'") && ed.includes("readPref(PREF_PALETTE) === 'docked'"), 'จำการปัก/เต็มจอไว้ในเครื่อง')
    t.ok(ed.includes('<PalettePopover') && ed.includes('<PaletteDock') && /setSheet\(null\)\s*setPaletteOpen\(false\)/.test(ed), 'เพิ่มของแล้วแผงลอยปิด')
    t.ok(ed.includes("fixed inset-0 z-[45]") && ed.includes('{!fs && props.renderTop') && ed.includes('const fs = fullscreen && active'), 'เต็มจอ: ทับเมนูแอป (ต่ำกว่ากล่องโต้ตอบ z-60 / 3 มิติ z-1000) ซ่อนแถบบน เฉพาะแท็บที่แสดง')
    const esc = ed.indexOf("if (e.key === 'Escape' && paletteOpen)")
    t.ok(esc > 0 && esc < ed.indexOf("t.closest('input, textarea"), 'Esc ปิดแผงก่อนอย่างอื่น')
    t.ok(ed.includes("if (e.key === 'Escape') { if (sel.length) ed.select([]); else if (fs) setFull(false); return }"), 'Esc: เลิกเลือก → ออกจากเต็มจอ')
    t.ok(!/className="[^"]*xl:hidden/.test(tb) && tb.includes('เพิ่มวัตถุ') && tb.includes('aria-expanded={p.addOpen}') && tb.includes("p.addDocked && 'lg:hidden'"), 'ปุ่มเพิ่มวัตถุทุกขนาดจอ (ซ่อนเมื่อปักข้างผังบนจอกว้าง)')
    t.ok(tb.includes('aria-pressed={p.fullscreen}') && tb.includes("'ออกจากเต็มจอ' : 'เต็มจอ'"), 'ปุ่มเต็มจอ')
    t.ok(pal.includes('searchPalette(q)') && !pal.includes('TABLE_WORDS'), 'ค้นหาด้วย searchPalette (ไทย/อังกฤษ/หมวด/คำพ้อง)')
    t.ok(pal.includes("dragging && 'pointer-events-none opacity-40'") && pal.includes("addEventListener('pointerdown', onDown, true)") && pal.includes("matchMedia('(pointer: fine)')"), 'ลากแล้วแผงจาง · แตะนอกแผงปิด · โฟกัสค้นหาเฉพาะเมาส์')
    // ผังเก็บถาวร/ลบข้อมูลแล้ว: ดูอย่างเดียว ไม่มีปุ่มเพิ่ม
    const lt = t.readText('components/seating/editor/LayoutTab.tsx')
    const ro = lt.slice(lt.indexOf('if (event.archived || event.purged_at)'), lt.indexOf('<Editor'))
    t.ok(ro.includes('<LayoutSvg') && !/Palette|เพิ่ม|<Toolbar/.test(ro), 'ผังเก็บถาวร: ไม่มีปุ่ม/แผงเพิ่มวัตถุ')
    // เรนเดอร์แผงลอยจริง: ช่องค้นหา + ฟอร์มโต๊ะบนสุด + ของครบทุกชนิด (ยกเว้นโต๊ะ = ฟอร์ม)
    const { installTsxHooks } = await import('./lib/tsx-hooks.mjs')
    installTsxHooks()
    const { createRequire } = await import('node:module')
    const req = createRequire(t.repo + '/package.json')
    const React = req('react')
    const { renderToStaticMarkup } = req('react-dom/server')
    const P = await t.load('components/seating/editor/Palette.tsx')
    const { SEAT_ITEM_TYPES } = await t.load('lib/seatingItems.ts')
    const noop = () => {}
    const html = renderToStaticMarkup(React.createElement(P.PalettePopover, { id: 'p', anchorRef: { current: null }, onAdd: noop, onClose: noop, onDock: noop }))
    t.ok(html.includes('role="dialog"') && html.includes('aria-label="เพิ่มวัตถุ"') && html.includes('type="search"'), 'แผงลอยมีช่องค้นหา')
    t.ok(html.indexOf('เพิ่มโต๊ะ') > 0 && html.indexOf('เพิ่มโต๊ะ') < html.indexOf('aria-label="เพิ่ม '), 'ฟอร์มโต๊ะอยู่บนสุด')
    t.eq((html.match(/aria-label="เพิ่ม [^"]+"/g) || []).length, SEAT_ITEM_TYPES.length - 1, 'ปุ่มของครบทุกชนิด (โต๊ะ = ฟอร์ม)')
    t.ok(html.includes('ปักไว้ข้างผัง') && html.includes('aria-label="ปิดแผงเพิ่มวัตถุ"'), 'ปุ่มปักข้างผัง + ปิด')
    const dock = renderToStaticMarkup(React.createElement(P.PaletteDock, { onAdd: noop, onCollapse: noop }))
    t.ok(dock.includes('ย่อเก็บ') && dock.includes('grid-cols-1'), 'แผงปักข้างผัง: ปุ่มย่อเก็บ + คอลัมน์เดียว')
  })
}
