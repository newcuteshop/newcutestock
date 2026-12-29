// ===== ทดสอบแกนกลางของร้านผังงานแต่ง: ค้นหาชื่อไทย / เรขาคณิต / ตรวจผัง / ที่นั่ง / แคตตาล็อก / ผังร้านตั้งต้น / กติกา path สาธารณะ =====
// ชุดคำทดสอบชื่อไทย: tools/db-tests/tests/lib/seat-norm-vectors.json (ชุดเดียวกับฝั่ง SQL) — ไม่มีไฟล์ → ใช้ path จาก env SEAT_VECTORS
// ผังร้านตั้งต้น: env SEAT_SEED_LAYOUT (ไฟล์ JSON) หรือ $seed$…$seed$ ใน supabase-fix-12-seating.sql
import fs from 'node:fs'
import path from 'node:path'

const SEED_VENUE_ID = '0c6f1d2e-5a7b-4c3d-9e8f-a1b2c3d4e5f6'

function uuidN(n) {
  const h = n.toString(16).padStart(12, '0')
  return `00000000-0000-4000-8000-${h}`
}

export default async function core(t) {
  const S = await t.load('lib/seating.ts')
  const Q = await t.load('lib/seatingSearch.ts')
  const G = await t.load('lib/seatingGeo.ts')
  const I = await t.load('lib/seatingItems.ts')

  // -------------------------------------------------------------------------
  t.test('ชื่อไทย: ชุดคำทดสอบร่วมกับฐานข้อมูล', () => {
    const rel = 'tools/db-tests/tests/lib/seat-norm-vectors.json'
    let file = path.join(t.repo, rel)
    if (!fs.existsSync(file)) file = process.env.SEAT_VECTORS || ''
    t.ok(file && fs.existsSync(file), `ไม่พบไฟล์ชุดคำทดสอบ (${rel} หรือ env SEAT_VECTORS)`)
    if (!file || !fs.existsSync(file)) return
    const V = JSON.parse(fs.readFileSync(file, 'utf8'))
    t.ok(V.norm.length > 0 && V.qkey.length > 0 && V.words.length > 0, 'ชุดคำทดสอบต้องมีครบ 3 หมวด')
    for (const [a, b] of V.norm) t.eq(Q.seatNorm(a), b, `seatNorm(${JSON.stringify(a)})`)
    for (const [a, b] of V.qkey) t.eq(Q.seatQueryKey(a), b, `seatQueryKey(${JSON.stringify(a)})`)
    for (const [args, b] of V.words) t.eq(Q.seatSearchWords(...args), b, `seatSearchWords(${JSON.stringify(args)})`)
  })

  t.test('ชื่อไทย: ระดับความตรง + ค้นหาฝั่งพนักงาน', () => {
    const words = Q.seatSearchWords('นุ่น', 'นุ่นนุ่น', '')
    t.eq(Q.matchTier(words, Q.seatQueryKey('นุ้น')), 1, 'วรรณยุกต์ผิดยังตรงทั้งคำ')
    t.eq(Q.matchTier(Q.seatSearchWords('สมศรี ใจดี', '', ''), Q.seatQueryKey('สม')), 2, 'ขึ้นต้นด้วย')
    t.eq(Q.matchTier(Q.seatSearchWords('สมศรี ใจดี', '', ''), Q.seatQueryKey('ศรี')), 3, 'มีอยู่ในคำ (≥ 3 ตัว)')
    t.eq(Q.matchTier(Q.seatSearchWords('สมศรี', '', ''), Q.seatQueryKey('ร')), 0, 'สั้นเกิน = ไม่ตรง')
    const rows = [
      { name: 'นุ่น ฝ่ายเจ้าสาว', w: Q.seatSearchWords('นุ่น ฝ่ายเจ้าสาว', 'นุ่น', '') },
      { name: 'คุณนุ่นนภา', w: Q.seatSearchWords('คุณนุ่นนภา', '', '') },
      { name: 'ต้น', w: Q.seatSearchWords('ต้น', '', 'นุ่น') },
      { name: 'ปลา', w: Q.seatSearchWords('ปลา', '', '') },
    ]
    const r = Q.searchParties(rows, x => x.w, 'นุ้น')
    t.eq(r.map(x => x.row.name), ['ต้น', 'นุ่น ฝ่ายเจ้าสาว', 'คุณนุ่นนภา'], 'เรียงระดับ 1 → 2 แล้วชื่อ ก–ฮ (ชื่อคนในกลุ่มนับด้วย)')
    t.eq(r.map(x => x.tier), [1, 1, 2], 'ระดับของแต่ละแถว')
    t.eq(Q.searchParties(rows, x => x.w, 'น'), [], 'คำค้นสั้นกว่า 2 ตัว = ไม่ค้น')
  })

  // -------------------------------------------------------------------------
  t.test('เรขาคณิต: หมุนจุด / มุมมองแขก 0-90-180-270', () => {
    t.eq(G.rotatePoint({ x: 1, y: 0 }, 90), { x: 0, y: 1 }, 'หมุน 90 (ตามเข็ม แกน y ชี้ลง)')
    t.eq(G.rotatePoint({ x: 1, y: 0 }, 180), { x: -1, y: 0 }, 'หมุน 180')
    t.eq(G.rotatePoint({ x: 1, y: 0 }, 270), { x: 0, y: -1 }, 'หมุน 270')
    t.eq(G.rotatePoint({ x: 3, y: 2 }, 90, { x: 2, y: 2 }), { x: 2, y: 3 }, 'หมุนรอบจุดกึ่งกลาง')
    const p45 = G.rotatePoint({ x: 1, y: 0 }, 45)
    t.near(p45.x, Math.SQRT1_2, 1e-9, 'หมุน 45 x')
    t.near(p45.y, Math.SQRT1_2, 1e-9, 'หมุน 45 y')
    const room = { w: 56, d: 66 }
    const exp = {
      0: [{ x: 10, y: 5 }, { w: 56, d: 66 }],
      90: [{ x: 61, y: 10 }, { w: 66, d: 56 }],
      180: [{ x: 46, y: 61 }, { w: 56, d: 66 }],
      270: [{ x: 5, y: 46 }, { w: 66, d: 56 }],
    }
    for (const rot of [0, 90, 180, 270]) {
      const v = G.viewTransform({ room, view_rot: rot })
      t.eq(v.toView({ x: 10, y: 5 }), exp[rot][0], `toView ที่ ${rot}°`)
      t.eq(v.viewRoom, exp[rot][1], `ขนาดห้องในมุมมอง ${rot}°`)
      t.eq(v.fromView(v.toView({ x: 7.5, y: 33 })), { x: 7.5, y: 33 }, `fromView กลับได้ค่าเดิม ${rot}°`)
      const corners = [{ x: 0, y: 0 }, { x: 56, y: 0 }, { x: 56, y: 66 }, { x: 0, y: 66 }].map(v.toView)
      t.ok(corners.every(c => c.x >= 0 && c.y >= 0 && c.x <= v.viewRoom.w && c.y <= v.viewRoom.d), `มุมห้องอยู่ในมุมมอง ${rot}°`)
    }
  })

  t.test('เรขาคณิต: กรอบ / แตะโดน / โฟกัส / ดูดกริด', () => {
    const rect = { id: uuidN(1), type: 'stage', x: 5, y: 5, w: 4, h: 2, rot: 90 }
    const bb = G.itemBBox(rect)
    t.eq([bb.x, bb.y, bb.w, bb.h].map(n => Math.round(n * 1000) / 1000), [4, 3, 2, 4], 'กรอบของชิ้นที่หมุน 90°')
    t.ok(G.pointInItem(rect, { x: 5, y: 6.8 }), 'จุดในชิ้นที่หมุนแล้ว')
    t.ok(!G.pointInItem(rect, { x: 6.8, y: 5 }), 'จุดนอกชิ้นที่หมุนแล้ว')
    const round = { id: uuidN(2), type: 'table', shape: 'round', x: 0, y: 0, w: 2, h: 2, rot: 0 }
    t.ok(!G.pointInItem(round, { x: 0.95, y: 0.95 }), 'โต๊ะกลม: มุมกรอบไม่นับ')
    const zone = { id: uuidN(3), type: 'zone', x: 10, y: 10, w: 20, h: 20, rot: 0 }
    const table = { id: uuidN(4), type: 'table', shape: 'round', x: 10, y: 10, w: 1.8, h: 1.8, rot: 0 }
    const plant = { id: uuidN(5), type: 'plant', x: 10, y: 10.5, w: 0.6, h: 0.6, rot: 0 }
    t.eq(G.hitTest([table, zone, plant], { x: 10, y: 10.4 })?.id, table.id, 'โต๊ะมาก่อน แม้วาดก่อน')
    t.eq(G.hitTest([zone, plant], { x: 10, y: 10.5 })?.id, plant.id, 'ของทั่วไปมาก่อนโซน')
    t.eq(G.hitTest([zone], { x: 15, y: 15 })?.id, zone.id, 'เหลือแต่โซน')
    t.eq(G.hitTest([zone], { x: 50, y: 50 }), null, 'ไม่โดนอะไร')
    // ผังสีวาดเป็นชั้น: โซนในอาคารวาดทับหลังคา → แตะแล้วได้โซน แม้อาคารอยู่ท้ายรายการ (rank = ชั้นการวาด)
    const hall = { id: uuidN(6), type: 'building', x: 10, y: 10, w: 12, h: 8, rot: 0 }
    const inner = { id: uuidN(7), type: 'zone', x: 10, y: 10, w: 6, h: 4, rot: 0 }
    const layer = { [inner.id]: 2, [hall.id]: 1 }
    t.eq(G.hitTest([inner, hall], { x: 10, y: 10 })?.id, hall.id, 'ไม่ส่ง rank = ตามลำดับรายการ (เดิม)')
    t.eq(G.hitTest([inner, hall], { x: 10, y: 10 }, x => layer[x.id] ?? 0)?.id, inner.id, 'ส่ง rank = ชั้นที่วาดบนสุดก่อน')
    t.eq(G.hitTest([inner, hall], { x: 15, y: 13 }, x => layer[x.id] ?? 0)?.id, hall.id, 'นอกโซน = อาคาร')
    t.eq(G.hitTest([table, inner, hall], { x: 10, y: 10 }, x => layer[x.id] ?? 0)?.id, table.id, 'โต๊ะยังมาก่อน')
    t.eq(G.focusViewBox({ x: 10, y: 20 }, 10), { x: 0, y: 10, w: 20, h: 20 }, 'โฟกัสรัศมี 10 ม.')
    const v180 = G.viewTransform({ room: { w: 56, d: 66 }, view_rot: 180 })
    t.eq(G.focusViewBox({ x: 10, y: 20 }, 5, v180), { x: 41, y: 41, w: 10, h: 10 }, 'โฟกัสในมุมมองที่หมุน 180°')
    const fv = G.fitViewBox({ x: 0, y: 0, w: 10, h: 10 }, 2, 0)
    t.eq(fv, { x: -5, y: 0, w: 20, h: 10 }, 'fit ตามสัดส่วน 2:1 คงจุดกึ่งกลาง')
    t.eq(G.snap(1.26, 0.5), 1.5, 'ดูดกริด 0.5')
    t.eq(G.snap(1.26, 0), 1.26, 'กริด 0 = ไม่ดูด')
  })

  // -------------------------------------------------------------------------
  t.test('ตรวจผัง normalizeLayout: เกณฑ์เดียวกับฐานข้อมูล', () => {
    const tbl = (n, extra = {}) => ({ id: uuidN(n), type: 'table', x: 5, y: 5, w: 1.8, h: 1.8, rot: 0, shape: 'round', role: 'guest', seats: 10, ...extra })
    const base = { v: 1, room: { w: 30, d: 20 }, grid: 0.5, view_rot: 0, bg: null }
    const ok = S.normalizeLayout({ ...base, items: [tbl(1, { prefix: 'A', num: 1, rot: 370, x: 1.23456, junk: 'x' })] })
    t.eq(ok.errors, [], 'ผังถูกต้อง = ไม่มีข้อผิดพลาด')
    t.eq(ok.doc.items[0].rot, 10, 'มุม mod 360')
    t.eq(ok.doc.items[0].x, 1.235, 'ปัด 3 ตำแหน่ง')
    t.ok(!('junk' in ok.doc.items[0]), 'ทิ้งช่องที่ไม่รู้จัก')
    const has = (r, re) => r.errors.some(e => re.test(e))
    t.ok(has(S.normalizeLayout({ ...base, items: [tbl(1, { seats: 0 })] }), /รายการที่ 1 \(table\): จำนวนที่นั่งต้องเป็น 1–60/), 'ที่นั่ง 0')
    t.ok(has(S.normalizeLayout({ ...base, items: [tbl(1, { seats: 61 })] }), /จำนวนที่นั่งต้องเป็น 1–60/), 'ที่นั่ง 61')
    t.ok(has(S.normalizeLayout({ ...base, items: [{ ...tbl(1), type: 'sofa' }] }), /ชนิดของไม่รู้จัก/), 'ชนิดไม่รู้จัก')
    t.ok(has(S.normalizeLayout({ ...base, items: [tbl(1), tbl(1)] }), /รหัสซ้ำ/), 'id ซ้ำ')
    t.ok(has(S.normalizeLayout({ ...base, items: [tbl(1, { x: NaN })] }), /ต้องเป็นตัวเลข/), 'NaN')
    t.ok(has(S.normalizeLayout({ ...base, items: [tbl(1, { x: 51 })] }), /นอกห้องเกิน 20 เมตร/), 'นอกห้องเกิน 20 ม.')
    t.ok(!has(S.normalizeLayout({ ...base, items: [tbl(1, { x: 50 })] }), /นอกห้อง/), 'นอกห้องพอดี 20 ม. ได้')
    t.ok(has(S.normalizeLayout({ ...base, items: [tbl(1, { w: 0.05 })] }), /กว้าง\/ยาวต้องเป็น 0.1–300/), 'ขนาดเล็กเกิน')
    t.ok(has(S.normalizeLayout({ ...base, items: [tbl(1, { prefix: 'A', num: 1 }), tbl(2, { prefix: 'A', num: 1 })] }), /เลขโต๊ะ A1 ซ้ำกัน/), 'เลขโต๊ะซ้ำ')
    t.ok(has(S.normalizeLayout({ ...base, room: { w: 1, d: 20 }, items: [] }), /ความกว้างห้อง/), 'ห้องแคบเกิน')
    t.ok(has(S.normalizeLayout({ ...base, view_rot: 45, items: [] }), /ทิศของแผนที่แขก/), 'ทิศแผนที่ผิด')
    t.ok(has(S.normalizeLayout({ ...base, items: [tbl(1, { color: 'red' })] }), /#RRGGBB/), 'สีผิดรูปแบบ')
    t.ok(has(S.normalizeLayout({ ...base, items: [tbl(1, { label: 'ก'.repeat(81) })] }), /ยาวเกิน 80/), 'ป้ายยาวเกิน 80')
    const many = Array.from({ length: 1501 }, (_, i) => ({ id: uuidN(i + 1), type: 'plant', x: 1, y: 1, w: 0.6, h: 0.6, rot: 0 }))
    t.ok(has(S.normalizeLayout({ ...base, items: many }), /มากเกินไป \(สูงสุด 1500 ชิ้น\)/), 'เกิน 1500 ชิ้น')
    t.ok(has(S.normalizeLayout(null), /ข้อมูลผังไม่ถูกต้อง/), 'ไม่ใช่ object')
    // ข้อความตัดช่องว่างหัวท้ายแบบเดียวกับ product_clean_text (ไม่งั้นผังที่ส่งไม่ตรงกับที่ฐานข้อมูลเก็บ → ชนกับตัวเองหลังเน็ตหลุด)
    const trimmed = S.normalizeLayout({ ...base, items: [{ id: uuidN(1), type: 'stage', x: 5, y: 5, w: 4, h: 2, rot: 0, label: 'เวที ' }, tbl(2, { hint: ' ใกล้ประตู', name: 'โต๊ะ ', num: 1 }), tbl(3, { label: ' ​ ' })] })
    t.eq(trimmed.errors, [], 'ช่องว่างหัวท้ายไม่ใช่ข้อผิดพลาด')
    t.eq([trimmed.doc.items[0].label, trimmed.doc.items[1].hint, trimmed.doc.items[1].name, 'label' in trimmed.doc.items[2]], ['เวที', 'ใกล้ประตู', 'โต๊ะ', false], 'ตัดช่องว่างหัวท้าย (รวม U+00A0 / U+200B) ข้อความว่าง = ไม่มีช่องนี้')
    t.eq(S.normalizeLayout({ ...base, items: [tbl(1, { label: ' ' + 'ก'.repeat(80) + ' ' })] }).errors, [], 'นับความยาวหลังตัดช่องว่าง (80 ตัว + ช่องว่างหัวท้าย = ได้)')
    const empty = S.emptyLayout()
    t.eq(empty, { v: 1, room: { w: 30, d: 20 }, grid: 0.5, view_rot: 0, bg: null, items: [] }, 'ผังเปล่าค่าเริ่มต้น')
  })

  t.test('ที่นั่งที่ใช้ partyNeed / partySize / ความเต็มโต๊ะ (§6)', () => {
    const p = (o = {}) => ({ rsvp: 'pending', needs_review: false, adults: 2, kids: 1, rsvp_adults: null, rsvp_kids: null, arrived_adults: null, arrived_kids: null, checked_in_at: null, table_id: null, ...o })
    t.eq(S.partyNeed(p(), true), 3, 'ยังไม่ตอบ = จำนวนที่เชิญ')
    t.eq(S.partyNeed(p(), false), 2, 'เด็กไม่นับที่นั่ง')
    t.eq(S.partyNeed(p({ rsvp: 'no' }), true), 0, 'ไม่มา = 0')
    t.eq(S.partyNeed(p({ needs_review: true }), true), 0, 'รอตรวจ = 0')
    t.eq(S.partyNeed(p({ rsvp: 'yes', rsvp_adults: 4, rsvp_kids: 0 }), true), 4, 'ตอบมา = จำนวนที่ตอบ')
    t.eq(S.partyNeed(p({ rsvp: 'maybe', rsvp_adults: 4, rsvp_kids: 0 }), true), 3, 'ยังไม่แน่ใจ = จำนวนที่เชิญ')
    t.eq(S.partyNeed(p({ rsvp: 'yes', rsvp_adults: 4, arrived_adults: 5, arrived_kids: 2, checked_in_at: '2026-12-06T10:00:00Z' }), true), 7, 'เช็คอินแล้ว = มาจริง')
    t.eq(S.partyNeed(p({ rsvp: 'no', arrived_adults: 5, arrived_kids: 0, checked_in_at: '2026-12-06T10:00:00Z' }), true), 5, 'ตอบไม่มาแต่มาจริง (เช็คอินแล้ว) = นั่งจริงตามที่มา')
    t.eq(S.partyNeed(p({ needs_review: true, arrived_adults: 2, arrived_kids: 1, checked_in_at: '2026-12-06T10:00:00Z' }), false), 2, 'รอตรวจแต่เช็คอินแล้ว = นับที่มาจริง')
    t.eq(S.partySize(p({ rsvp: 'no' })), 3, 'partySize ไม่สนใจไม่มา')
    t.eq(S.fillState(8, 10), 'free', '8/10 ว่าง')
    t.eq(S.fillState(9, 10), 'near', '9/10 ใกล้เต็ม')
    t.eq(S.fillState(10, 10), 'full', 'เต็ม')
    t.eq(S.fillState(11, 10), 'over', 'เกิน')
    t.eq(S.fillState(2, 4), 'free', '2/4 ว่าง (≤ seats − 2)')
    t.eq(S.fillState(3, 4), 'free', '3/4 = 75% < 80% ยังนับว่าง (ตามกติกา §6)')
    t.eq(S.fillState(5, 6), 'near', '5/6 ใกล้เต็ม')
    const doc = { items: [{ id: uuidN(1), type: 'table', x: 0, y: 0, w: 1, h: 1, rot: 0, seats: 10 }, { id: uuidN(2), type: 'table', x: 0, y: 0, w: 1, h: 1, rot: 0, seats: 4 }] }
    const fills = S.tableFills(doc, [p({ table_id: uuidN(1) }), p({ table_id: uuidN(1), adults: 6, kids: 0 }), p({ table_id: uuidN(9) })], true)
    t.eq(fills.get(uuidN(1)), { seats: 10, fill: 9, free: 1, state: 'near' }, 'รวมที่นั่งต่อโต๊ะ')
    t.eq(fills.get(uuidN(2)), { seats: 4, fill: 0, free: 4, state: 'free' }, 'โต๊ะว่าง')
    t.eq(fills.size, 2, 'แขกที่โต๊ะไม่อยู่ในผังไม่นับ')
  })

  // -------------------------------------------------------------------------
  // 08/12/2569 ของเพิ่ม 50 ชนิด — บอส: "ใส่วัตถุทุกอย่างที่เกี่ยวกับที่ดิน อาคาร ร้านอาหาร เกี่ยวกับงานแต่งเพิ่มมาให้ครบๆ"
  //   รายชื่อในแอป = supabase-fix-16 (ฐานข้อมูลรับ) ทุกตัว ลำดับเดียวกัน ; ชนิดที่ซ่อนจากแขก = pub:false ; ไม่มีชื่อไทยซ้ำ
  const NEW50 = ['road', 'garden-path', 'lawn', 'flower-bed', 'fence', 'gate', 'fountain', 'bench', 'umbrella', 'tent', 'pavilion', 'bridge',
    'lamp-post', 'string-lights', 'palm', 'window', 'stairs', 'ramp', 'elevator', 'canopy', 'partition', 'room', 'storeroom',
    'counter', 'hand-sink', 'fridge', 'water-station', 'ice-bucket', 'trash', 'staff-point', 'grill', 'service-station', 'high-chair', 'coffee',
    'money-gate', 'altar', 'elders-seat', 'bride-room', 'prewedding', 'podium', 'band', 'champagne', 'wedding-car', 'bouquet-toss',
    'first-aid', 'nursing-room', 'charging', 'security', 'generator', 'cooling-fan']
  t.test('08/12 ของเพิ่ม 50 ชนิด: รายชื่อ = supabase-fix-16 ทุกตัว ลำดับเดียวกัน ; 42 ชนิดแรก = fix-12 ; ชนิดที่ซ่อน = pub:false ; ชื่อไทยไม่ซ้ำ', () => {
    const sqlArr = (sql, fn) => {
      const i = sql.indexOf(`create or replace function public.${fn}()`)
      t.ok(i >= 0, `มีฟังก์ชัน ${fn}`)
      const body = sql.slice(i, sql.indexOf('$$;', i)).replace(/--[^\n]*/g, '')
      return [...body.slice(body.indexOf('array[')).matchAll(/'([a-z-]+)'/g)].map(m => m[1])
    }
    const f12 = t.readText('supabase-fix-12-seating.sql').replace(/\r\n/g, '\n')
    const f16 = t.readText('supabase-fix-16-seating-more-items.sql').replace(/\r\n/g, '\n')
    t.eq(I.SEAT_ITEM_TYPES.slice(42), NEW50, '50 ชนิดใหม่ต่อท้าย ลำดับตามที่ส่งบอส')
    t.eq(sqlArr(f16, 'seat_item_types'), [...I.SEAT_ITEM_TYPES], 'fix-16 seat_item_types() = SEAT_ITEM_TYPES')
    t.eq(sqlArr(f12, 'seat_item_types'), I.SEAT_ITEM_TYPES.slice(0, 42), '42 ชนิดแรกไม่เปลี่ยน (fix-12)')
    const hidden = I.SEAT_ITEM_TYPES.filter(ty => I.ITEM_CATALOG[ty].pub === false)
    t.eq(hidden.length, 12, 'ซ่อนจากแขก 12 ชนิด')
    t.eq(sqlArr(f16, 'seat_item_hidden_types'), hidden, 'fix-16 seat_item_hidden_types() = ชนิดที่ pub:false ตามลำดับ')
    t.eq(sqlArr(f12, 'seat_item_hidden_types'), ['speaker', 'kitchen', 'cashier'], 'fix-12 ซ่อน 3 ชนิดเดิม')
    const ths = I.SEAT_ITEM_TYPES.map(ty => I.ITEM_CATALOG[ty].th)
    t.eq(ths.filter((x, i) => ths.indexOf(x) !== i), [], 'ชื่อไทยไม่ซ้ำกัน')
    for (const ty of NEW50) t.ok(I.ITEM_CATALOG[ty].w <= 12 && I.ITEM_CATALOG[ty].h <= 12, `${ty} ขนาดเริ่มต้นไม่เกินห้อง`)
    t.eq(['water-station', 'coffee', 'grill', 'prewedding'].map(ty => I.ITEM_CATALOG[ty].landmark), ['drinks', 'drinks', 'food', 'photo'], 'จุดหมายตาของชนิดใหม่')
    t.eq(NEW50.filter(ty => I.ITEM_CATALOG[ty].landmark).length, 4, 'ชนิดใหม่อื่นไม่มีจุดหมายตา')
    const db = t.readText('tools/db-tests/tests/lib/seat.js')
    for (const ty of NEW50) t.ok(db.includes(`'${ty}'`), `db-tests ITEM_TYPES มี ${ty}`)
  })

  t.test('08/12 ค้นหาในแผงเพิ่มวัตถุ (searchPalette): ชื่อไทย/อังกฤษ/ชื่อหมวด/คำพ้อง ; ทุกคำต้องเจอ ; ว่าง = ครบ ; ไม่เจอ = []', () => {
    const types = q => I.searchPalette(q).flatMap(s => s.category === 'tables' ? ['<โต๊ะ>'] : s.entries.map(e => e.type))
    t.eq(I.searchPalette('').map(s => s.title), I.PALETTE_SECTIONS.map(s => s.title), 'ว่าง = ทุกหมวด')
    t.eq(I.searchPalette('   ').length, I.PALETTE_SECTIONS.length, 'ช่องว่างล้วน = ทุกหมวด')
    t.ok(types('ห้องน้ำ').includes('restroom'), 'ห้องน้ำ')
    t.ok(types('สุขา').includes('restroom') && types('toilet').includes('restroom'), 'คำพ้องห้องน้ำ')
    t.eq(types('รั้ว'), ['fence', 'gate'], 'รั้ว = รั้ว + ประตูรั้ว')
    const tb = types('โต๊ะ')
    t.eq(tb[0], '<โต๊ะ>', 'โต๊ะ = ฟอร์มโต๊ะขึ้นก่อน')
    t.ok(tb.includes('altar'), 'โต๊ะหมู่บูชาก็เจอ')
    t.eq(types('กลม'), ['<โต๊ะ>'], 'รูปแบบโต๊ะ')
    t.eq(types('TENT'), ['tent'], 'ภาษาอังกฤษไม่สนตัวพิมพ์')
    t.eq(types('เต้นท์'), ['tent'], 'สะกดผิดที่พบบ่อย')
    t.eq(types('ประตู ทอง'), ['money-gate'], 'หลายคำ = ต้องเจอทุกคำ')
    t.ok(types('ที่ดินและสวน').length >= 18, 'ชื่อหมวด = ทั้งหมวด')
    t.eq(I.searchPalette('ไม่มีของชิ้นนี้แน่นอน'), [], 'ไม่เจอ = []')
  })

  // -------------------------------------------------------------------------
  // หมายเหตุ: สเปก §4.10 เขียนว่า "45 ชนิด" แต่รายการที่ระบุจริง (และชนิด SeatItemType) มี 42 ชนิด
  // ยึดรายการจริง (ฐานข้อมูลต้องตรงกับรายการนี้ทุกตัว — db-test 92) ; 08/12/2569 เพิ่ม 50 ชนิดต่อท้าย (supabase-fix-16) = 92
  t.test('แคตตาล็อก 92 ชนิด (42 ชนิด §4.10 + 50 ชนิด 08/12/2569) + ข้อมูลที่ต้องตรงกันระหว่างไฟล์', () => {
    t.eq(I.SEAT_ITEM_TYPES.length, 92, 'SEAT_ITEM_TYPES 92 ชนิด')
    t.eq(new Set(I.SEAT_ITEM_TYPES).size, 92, 'ไม่ซ้ำ')
    t.eq([...I.SEAT_ITEM_TYPES], [...S.SEAT_ITEM_TYPE_LIST], 'lib/seating.ts มีรายการชนิดชุดเดียวกัน (ลำดับเดียวกัน)')
    for (const type of I.SEAT_ITEM_TYPES) {
      const d = I.ITEM_CATALOG[type]
      t.ok(d && d.type === type, `แคตตาล็อกมี ${type}`)
      t.ok(d && d.th && d.en && d.glyph && /^M/.test(d.glyph), `${type} มีชื่อไทย/อังกฤษ/ไอคอน`)
      t.ok(d && d.w > 0 && d.h > 0, `${type} มีขนาดเริ่มต้น`)
      t.eq(G.GEO_LANDMARK_OF[type] ?? null, d.landmark, `จุดหมายตาของ ${type} ตรงกับ lib/seatingGeo.ts`)
    }
    t.eq(Object.keys(I.ITEM_CATALOG).length, 92, 'แคตตาล็อกไม่มีชนิดเกิน')
    t.eq(I.ITEM_CATALOG.speaker.pub, false, 'ลำโพงไม่แสดงให้แขก')
    t.eq(I.ITEM_CATALOG.kitchen.pub, false, 'ครัวไม่แสดงให้แขก')
    for (const b of I.LANDMARK_BUTTONS) t.eq({ th: b.th, en: b.en }, G.GEO_LANDMARK_NAME[b.key], `ชื่อปุ่ม ${b.key} ตรงกับ lib/seatingGeo.ts`)
    t.eq(I.LANDMARK_BUTTONS.map(b => b.key), ['restroom', 'food', 'drinks', 'photo', 'stage', 'registration', 'parking', 'exit'], 'ลำดับปุ่มอยู่ตรงไหน')
    t.eq(I.PALETTE_SECTIONS.map(s => s.title), ['โต๊ะ', 'เวทีและพิธี', 'แสงสีเสียง', 'อาหารและเครื่องดื่ม', 'จุดต้อนรับ', 'สิ่งอำนวยความสะดวก', 'อาคารและโครงสร้าง', 'ที่ดินและสวน', 'อื่นๆ'], 'หัวข้อแผงเลือกของ')
    const inPalette = new Set(I.PALETTE_SECTIONS.flatMap(s => s.entries.map(e => e.type)))
    t.eq(inPalette.size, 92, 'แผงเลือกของมีครบทุกชนิด')
    t.eq(I.TABLE_PRESETS.find(p => p.key === 'grill8'), { key: 'grill8', th: 'โต๊ะหมูกระทะ', en: 'Grill table (8)', shape: 'rect', role: 'guest', w: 1.6, h: 1.4, seats: 8, stoves: 2 }, 'โต๊ะหมูกระทะ')
    const existing = [
      { id: uuidN(1), type: 'table', x: 0, y: 0, w: 1, h: 1, rot: 0, num: 1 },
      { id: uuidN(2), type: 'table', x: 0, y: 0, w: 1, h: 1, rot: 0, num: 2 },
      { id: uuidN(3), type: 'table', x: 0, y: 0, w: 1, h: 1, rot: 0, prefix: 'A', num: 3 },
    ]
    const nt = I.newItem('grill8', { x: 3, y: 4 }, existing)
    t.ok(S.SEAT_ITEM_ID_RE.test(nt.id), 'รหัสใหม่เป็น uuid')
    t.eq([nt.type, nt.num, nt.seats, nt.stoves, nt.x, nt.y], ['table', 3, 8, 2, 3, 4], 'โต๊ะใหม่ได้เลขว่างถัดไป')
    t.ok(I.newItem('table', { x: 0, y: 0 }, []).id !== I.newItem('table', { x: 0, y: 0 }, []).id, 'รหัสไม่ซ้ำ')
    const ent = I.newItem('entrance', { x: 1, y: 1 }, [])
    t.eq([ent.label, ent.main], ['ทางเข้า', true], 'ทางเข้าแรก = ทางเข้าหลัก')
    t.eq(S.normalizeLayout({ v: 1, room: { w: 30, d: 20 }, grid: 0.5, view_rot: 0, bg: null, items: [nt, ent] }).errors, [], 'ของใหม่ผ่านการตรวจผัง')
  })

  // -------------------------------------------------------------------------
  t.test('ผังร้านตั้งต้น ในวันสุข อยุธยา: 102 ชิ้น 59 โต๊ะ 490 ที่นั่ง', () => {
    let raw = null
    if (process.env.SEAT_SEED_LAYOUT && fs.existsSync(process.env.SEAT_SEED_LAYOUT)) {
      raw = JSON.parse(fs.readFileSync(process.env.SEAT_SEED_LAYOUT, 'utf8'))
    } else if (t.exists('supabase-fix-12-seating.sql')) {
      const sql = t.readText('supabase-fix-12-seating.sql')
      const m = /\$seed\$([\s\S]*?)\$seed\$/.exec(sql)
      if (m) raw = JSON.parse(m[1])
    }
    t.ok(raw, 'ไม่พบผังร้านตั้งต้น (env SEAT_SEED_LAYOUT หรือ $seed$ ใน supabase-fix-12-seating.sql)')
    if (!raw) return
    const doc = S.parseLayoutDoc(raw)
    const tables = S.tablesOf(doc)
    t.eq(doc.items.length, 102, '102 ชิ้น')
    t.eq(tables.length, 59, '59 โต๊ะ (รวมโต๊ะบ่าวสาว)')
    t.eq(tables.reduce((s, x) => s + x.seats, 0), 490, '490 ที่นั่ง')
    t.eq(doc.view_rot, 180, 'แผนที่แขกหมุน 180° (ทางเข้าอยู่ล่าง)')
    t.eq(S.normalizeLayout(raw).errors, [], 'ผ่านการตรวจผังทุกข้อ')
    t.ok(G.mainEntrance(doc.items)?.main === true, 'มีทางเข้าหลัก')
    const a1 = tables.find(x => S.tableCode(x) === 'A1')
    t.ok(!!a1, 'มีโต๊ะ A1')
    if (a1) {
      const th = G.directionText(a1, doc.items, 'th')
      const en = G.directionText(a1, doc.items, 'en')
      t.ok(/เดินจากทางเข้าประมาณ \d+ เมตร/.test(th), `คำบอกทาง TH: ${th}`)
      t.ok(/about \d+ m from the entrance/.test(en), `คำบอกทาง EN: ${en}`)
    }
    const order = G.renumberOrder(tables.filter(x => x.prefix === 'A'), 'rows', doc.items, G.viewTransform(doc))
    t.eq(order.length, tables.filter(x => x.prefix === 'A').length, 'เรียงเลขใหม่ได้ครบทุกโต๊ะ')
    t.eq(SEED_VENUE_ID.length, 36, 'รหัสผังร้านตั้งต้น')
  })

  // -------------------------------------------------------------------------
  t.test('ตัวอ่านข้อมูล + ลิงก์ + QR', () => {
    t.eq(S.parseSeatEvent(null), null, 'event ว่าง = null')
    const ev = S.parseSeatEvent({ id: 'e1', name1: 'ปลา', name2: 'ต้น', event_date: '2026-12-13T00:00:00', start_time: '18:00:00', status: 'published', layout: null, public_state: 'ok' })
    t.eq([ev.event_date, ev.start_time, ev.status, ev.layout.room], ['2026-12-13', '18:00', 'published', { w: 30, d: 20 }], 'อ่านวันที่/เวลา/สถานะ/ผัง')
    t.eq(S.coupleTitle(ev), 'ปลา & ต้น', 'ชื่อคู่บ่าวสาว')
    // fix-15: การผูกผังกับผังสถานที่ — ฐานข้อมูลเก่า (ไม่มีคีย์) = ไม่ผูก
    t.eq([ev.layout_linked, ev.layout_venue_name], [false, null], 'งานจากฐานข้อมูลก่อน fix-15 = ไม่ผูก')
    const lev = S.parseSeatEvent({ id: 'e2', name1: 'แม็ก', name2: 'บิว', event_date: '2026-12-20', layout_linked: true, layout_venue_name: 'ในวันสุข อยุธยา' })
    t.eq([lev.layout_linked, lev.layout_venue_name], [true, 'ในวันสุข อยุธยา'], 'งานที่ผูกผัง')
    t.eq(S.parseSeatEvent({ id: 'e3', layout_linked: 'yes' }).layout_linked, false, 'ค่าผิด = ไม่ผูก')
    const ven = S.parseSeatVenue({ id: 'v1', name: 'ร้าน', layout: null, linked_event: { id: 'e2', name1: 'แม็ก', name2: 'บิว', event_date: '2026-12-20T00:00:00' } })
    t.eq(ven.linked_event, { id: 'e2', name1: 'แม็ก', name2: 'บิว', event_date: '2026-12-20' }, 'ผังสถานที่บอกงานที่ผูก')
    t.eq(S.parseSeatVenue({ id: 'v2', name: 'ร้าน', layout: null }).linked_event, null, 'ไม่มีงานผูก = null')
    t.eq(S.parseSeatVenue({ id: 'v3', name: 'ร้าน', layout: null, linked_event: { name1: 'x' } }).linked_event, null, 'งานไม่มี id = null')
    t.eq(S.parseSeatEventBrief(null), null, 'งานแบบย่อว่าง = null')
    t.eq(S.seatLinkFlashKey('e2'), 'seat-link-flash:e2', 'คีย์ข้อความฝาก (ไม่มีข้อมูลส่วนตัว)')
    const party = S.parseSeatParty({ id: 'p1', name: 'นุ่น', table_id: '', rsvp: 'weird', adults: '3' })
    t.eq([party.table_id, party.rsvp, party.adults, party.side], [null, 'pending', 3, 'both'], 'ค่าผิด/ว่างได้ค่าเริ่มต้น')
    t.eq(S.parseSeatSettings('xx').shop_name, 'ผังงานแต่ง', 'ตั้งค่าอ่านไม่ได้ = ค่าเริ่มต้น')
    const ch = S.parseSeatChanges({ server_now: '2026-12-06T10:00:00Z', event: null, groups: null, parties: [{ id: 'p1' }], deleted_party_ids: ['x'] })
    t.eq([ch.event, ch.groups, ch.parties.length, ch.deleted_party_ids], [null, null, 1, ['x']], 'อ่านผลการเปลี่ยนแปลง')
    const slug = 'a'.repeat(32)
    const tok = 'b'.repeat(32)
    t.eq(S.seatEventPath(slug), `/seat/${slug}`, 'path หน้าแขก')
    t.eq(S.seatPartyPath(slug, tok), `/seat/${slug}/p/${tok}`, 'path ลิงก์ส่วนตัว')
    t.eq(S.seatTablePath(slug, uuidN(1)), `/seat/${slug}/t/${uuidN(1)}`, 'path QR โต๊ะ')
    t.eq(S.seatRsvpPath(slug), `/seat/${slug}/rsvp`, 'path ตอบรับแบบเปิด')
    t.eq(S.seatAbsUrl('https://x.app/', '/seat/1'), 'https://x.app/seat/1', 'ต่อ URL')
    t.eq(S.parseSeatQrText(`https://newcutestock.vercel.app/seat/${slug}/p/${tok}`, slug), { token: tok }, 'QR ลิงก์ส่วนตัว')
    t.eq(S.parseSeatQrText(tok.toUpperCase(), slug), { token: tok }, 'QR โทเคนเปล่า')
    t.eq(S.parseSeatQrText(`https://x/seat/${'c'.repeat(32)}/p/${tok}`, slug), { error: 'QR นี้เป็นของงานอื่น' }, 'QR งานอื่น')
    t.ok('error' in S.parseSeatQrText('hello', slug), 'ข้อความอื่น = error')
    t.eq(S.seatBaseUrlWarning('https://newcutestock.vercel.app', 'https://newcutestock.vercel.app'), null, 'ที่อยู่ที่ตั้งไว้ = ไม่เตือน')
    t.ok(!!S.seatBaseUrlWarning('https://newcutestock-git-main-team.vercel.app', 'https://newcutestock.vercel.app'), 'ที่อยู่ -git- = เตือน')
    t.ok(!!S.seatBaseUrlWarning('https://newcutestock.vercel.app', null), '.vercel.app ที่ยังไม่ได้ตั้ง = เตือน')
    t.eq(S.seatBaseUrlWarning('https://seat.example.com', null), null, 'โดเมนของร้านเอง = ไม่เตือน')
    t.eq(S.tableCode({ type: 'table', prefix: 'A', num: 1 }), 'A1', 'รหัสโต๊ะ')
    t.eq(S.tableTitle({ type: 'table', prefix: 'A', num: 1 }, 'en'), 'Table A1', 'ชื่อโต๊ะ EN')
    t.eq(S.tableTitle({ type: 'table', num: 3, name: 'โต๊ะครอบครัว' }), 'โต๊ะครอบครัว', 'ชื่อโต๊ะที่ตั้งเอง')
  })

  // -------------------------------------------------------------------------
  const EG = await t.load('lib/auth/entry-gate.ts')
  const TH = await t.load('lib/shopTheme.ts')
  const SEAT_HOSTS = Object.keys(S.SEAT_HOST_EVENTS)
  const GATE = EG.entryGateBootScript(SEAT_HOSTS)
  const THEME = TH.shopThemeBootScript(SEAT_HOSTS)
  const mw = t.readText('middleware.ts')
  const lit = /matcher:\s*\[\s*('(?:[^'\\]|\\.)*')/.exec(mw)
  t.test('กติกา path: isPublicPath / สคริปต์ประตู / matcher / ธีม', async () => {
    t.ok(!!lit, 'อ่าน matcher ใน middleware.ts ได้')
    const matcher = lit ? new RegExp(`^${Function(`return ${lit[1]}`)()}$`) : null
    const runGate = (p, hostname = 'newcutestock.vercel.app', script = GATE) => {
      const attrs = {}
      const fn = Function('location', 'window', 'document', script)
      fn({ pathname: p, hostname }, { sessionStorage: { getItem: () => null } }, { documentElement: { setAttribute: (k, v) => { attrs[k] = v } } })
      return attrs['data-gate'] !== 'locked'
    }
    const runTheme = (p, hostname = 'newcutestock.vercel.app', script = THEME) => {
      const attrs = {}
      Function('location', 'document', script)({ pathname: p, hostname }, { documentElement: { setAttribute: (k, v) => { attrs[k] = v } } })
      return attrs['data-shop']
    }
    const cases = [
      // path, สาธารณะ?, ผ่าน middleware?, ธีม
      ['/seat', true, false, 'seating'],
      ['/seat/x', true, false, 'seating'],
      ['/seat/0123456789abcdef0123456789abcdef/p/fedcba9876543210fedcba9876543210', true, false, 'seating'],
      ['/api/seat/x', true, false, 'newcute'],
      ['/api/seat/search', true, false, 'newcute'],
      ['/api/seat', false, true, 'newcute'],
      ['/seating', false, true, 'seating'],
      ['/seating/events/new', false, true, 'seating'],
      ['/seats', false, true, 'newcute'],
      ['/seatx', false, true, 'newcute'],
      ['/book', true, false, 'rental'],
      ['/wedding', false, true, 'wedding'],
      ['/wedding-status/x', true, false, 'wedding'],
      ['/dashboard', false, true, 'newcute'],
      // ร้านตารางงาน (23/12/2569): เครื่องที่จำไว้เปิด /day ได้โดยไม่เข้าสู่ระบบ — /day ผ่าน middleware เพื่อต่ออายุคุกกี้ (ไม่ตรวจ login: agenda-entry.test.mjs)
      ['/day', true, true, 'agenda'],
      ['/day/x', true, true, 'agenda'],
      ['/api/day', true, false, 'newcute'],
      ['/api/mcp/agenda/w_0123', true, false, 'newcute'],
      ['/agenda', false, true, 'agenda'],
      ['/agenda/connect', false, true, 'agenda'],
      ['/days', false, true, 'newcute'],
      ['/daily', false, true, 'newcute'],
      ['/api/days', false, true, 'newcute'],
      ['/api/daily', false, true, 'newcute'],
      ['/api/mcp', false, true, 'newcute'],
      ['/api/mcpx/agenda', false, true, 'newcute'],
      // widget ไอโฟนของแอป Scriptable (24/12/2569): API ตรวจกุญแจเอง · ไฟล์โค้ดใน public/widget
      ['/api/day/widget', true, false, 'newcute'],
      ['/widget/agenda.js', true, false, 'newcute'],
      ['/widget', false, true, 'newcute'],
      ['/widgets/x', false, true, 'newcute'],
      // ร้านเช่ารถ (26/12/2569): หลังร้าน /cars ทุกหน้าต้องเข้าสู่ระบบ
      ['/cars', false, true, 'car'],
      ['/cars/', false, true, 'car'],
      ['/cars/rentals/0123', false, true, 'car'],
      ['/car', false, true, 'newcute'],
      ['/carsx', false, true, 'newcute'],
      ['/cars-old/x', false, true, 'newcute'],
      ['/api/cars', false, true, 'newcute'],
      // หน้าลูกค้าเช่ารถ (29/12/2569): '/my-car', '/my-car/<โทเคน>' และ '/api/my-car' ตรงตัวเท่านั้น
      ['/my-car', true, false, 'car'],
      ['/my-car/', true, false, 'car'],
      ['/my-car/0123456789abcdef0123456789abcdef', true, false, 'car'],
      ['/my-car/x/y', true, false, 'car'],
      ['/api/my-car', true, false, 'newcute'],
      ['/my-cars', false, true, 'newcute'],
      ['/my-carx', false, true, 'newcute'],
      ['/my-carx/0123456789abcdef0123456789abcdef', false, true, 'newcute'],
      ['/my-car-x', false, true, 'newcute'],
      ['/api/my-car/', false, true, 'newcute'],
      ['/api/my-car/x', false, true, 'newcute'],
      ['/api/my-cars', false, true, 'newcute'],
      ['/x/my-car', false, true, 'newcute'],
      ['/cars/my-car', false, true, 'car'],
      ['/rental/items', false, true, 'rental'],
    ]
    for (const [p, pub, viaMw, theme] of cases) {
      t.eq(EG.isPublicPath(p), pub, `isPublicPath(${p})`)
      t.eq(runGate(p), pub, `entryGateBootScript ไม่ล็อก ${p} = ${pub}`)
      t.eq(runGate(p, 'newcutestock.vercel.app', EG.entryGateBootScript()), pub, `entryGateBootScript() ไม่มีชื่อเว็บงาน ไม่ล็อก ${p} = ${pub}`)
      if (matcher) t.eq(matcher.test(p), viaMw, `middleware matcher ${p} = ${viaMw ? 'ตรวจ login' : 'ข้าม'}`)
      t.eq(TH.shopThemeForPath(p), theme, `shopThemeForPath(${p})`)
      t.eq(runTheme(p), theme, `shopThemeBootScript(${p})`)
    }
    // ชื่อเว็บเฉพาะงาน (maxbewwedding.vercel.app): ทุก path = หน้าแขก → ไม่ล็อก + ธีมผังงานแต่ง (บอสสแกน QR แล้วค้างหน้าตรวจสอบการเข้าระบบ 07/12/2569)
    t.ok(SEAT_HOSTS.includes('maxbewwedding.vercel.app'), 'มีชื่อเว็บงาน แม็ก & บิว')
    for (const host of SEAT_HOSTS) {
      for (const p of ['/', '/t/abc', '/p/0123456789abcdef', '/rsvp', '/dashboard']) {
        t.eq(runGate(p, host), true, `ชื่อเว็บงาน ${host}${p} ไม่ล็อก`)
        t.eq(runGate(p, host.toUpperCase()), true, `ชื่อเว็บงานตัวพิมพ์ใหญ่ ${host}${p} ไม่ล็อก`)
        t.eq(runTheme(p, host), 'seating', `ชื่อเว็บงาน ${host}${p} = ธีม seating`)
      }
      t.eq(runGate('/', host, EG.entryGateBootScript()), false, `ไม่ส่งรายชื่อเว็บ → ${host}/ ล็อกตามเดิม (ยืนยันว่า layout ต้องส่ง)`)
    }
    // ชื่อเว็บของลูกค้าเช่ารถ (29/12/2569): ทุก path ไม่ล็อก + ธีม car ; app/layout.tsx ต้องส่งชื่อนี้
    const CAR = (await t.load('lib/carsLink.ts')).CAR_HOST, carGate = EG.entryGateBootScript([...SEAT_HOSTS, CAR]), carTheme = TH.shopThemeBootScript(SEAT_HOSTS, [CAR])
    for (const p of ['/', '/0123456789abcdef0123456789abcdef', '/dashboard']) t.eq([runGate(p, CAR, carGate), runTheme(p, CAR, carTheme), runTheme(p, SEAT_HOSTS[0], carTheme)], [true, 'car', 'seating'], p)
    t.eq([runGate('/', `x-${CAR}`, carGate), runTheme('/', `x-${CAR}`, carTheme)], [false, 'newcute'], 'ชื่อคล้าย')
    t.ok(/entryGateBootScript\(\[\.\.\.SEAT_HOSTS, CAR_HOST\]\).*shopThemeBootScript\(SEAT_HOSTS, \[CAR_HOST\]\)/.test(t.readText('app/layout.tsx')), 'layout ส่งชื่อเว็บครบ')
    // ชื่อเว็บอื่น/คล้าย ยังล็อกตามเดิม
    for (const host of ['newcutestock.vercel.app', 'evil-maxbewwedding.vercel.app', 'maxbewwedding.vercel.app.evil.com', 'localhost']) {
      t.eq(runGate('/', host), false, `${host}/ ยังล็อก`)
      t.eq(runGate('/dashboard', host), false, `${host}/dashboard ยังล็อก`)
      t.eq(runTheme('/', host), 'newcute', `${host}/ ธีม newcute`)
    }
    // ชื่อเว็บแปลก ๆ ถูกกรองทิ้ง (กันสคริปต์เสีย)
    t.eq(runGate('/', 'x', EG.entryGateBootScript(["x'];alert(1);//", 'x'])), true, 'กรองชื่อเว็บที่มีอักษรแปลก')
    t.ok(!EG.entryGateBootScript(["a'b", '</script>']).includes('</script>'), 'ไม่มี </script> ในสคริปต์')
  })
}
