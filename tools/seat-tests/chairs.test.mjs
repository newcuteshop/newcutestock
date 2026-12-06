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
}
