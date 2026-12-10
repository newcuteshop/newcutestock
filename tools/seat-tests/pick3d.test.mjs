// ===== หน้าต่างเลือกโต๊ะแบบผัง 3 มิติ (แท็บแขกหลังร้าน) — 09/12/2569 บอส: "ตอนกดเลือกโต๊ะให้เด้งเป็นป็อปอัพผัง 3D ขึ้นมาครับ
//       แล้วกดเลือกตามที่นั่งได้เลย แล้วก็แสดงด้วยว่าที่นั่งนั้นมีชื่อใครแล้วบ้าง" =====
// - เก้าอี้ติดกันเริ่มที่เก้าอี้ที่แตะ (suggestChairsFrom / chairsContiguous / withChairsFrom) — ไม่ทับใคร · ไม่พอ = เท่าที่มี
// - หาเก้าอี้/โต๊ะที่แตะจากการฉายจุดลงจอ (pickChairs / pickAt) · กล้องไปที่โต๊ะ (pickFocusCam) · ชั้นสี/ป้าย "เลข ชื่อ"
// - ตัวขับจริงบน DOM ปลอม: แตะเก้าอี้ = onPick(เก้าอี้) · แตะโต๊ะ = onPick(โต๊ะ) · ลาก = ไม่ใช่แตะ · setPick สร้างป้าย
// - เรนเดอร์ TablePicker: นอกเบราว์เซอร์ = รายการเดิม (ไม่มีปุ่มสลับ) ; มี CSS 3D = ผังเป็นค่าเริ่มต้น + ปุ่ม "ผัง 3D / รายการ"
// ไม่แตะเน็ต/ฐานข้อมูล — ข้อมูลสมมติทั้งหมด
import { createRequire } from 'node:module'
import path from 'node:path'
import { Writable } from 'node:stream'
import { pathToFileURL } from 'node:url'
import { installTsxHooks } from './lib/tsx-hooks.mjs'

const range = (p, n) => Array.from({ length: n }, (_, i) => `${p}${i + 1}`)

// ---------- DOM ปลอม (เท่าที่ตัวขับใช้ — แบบเดียวกับ map3d-engine.test.mjs) ----------
class El {
  constructor(tag = 'div') {
    this.tagName = tag
    this.style = { setProperty() {}, removeProperty() {} }
    this.cls = new Set()
    this.classList = {
      add: (...c) => c.forEach(x => this.cls.add(x)),
      remove: (...c) => c.forEach(x => this.cls.delete(x)),
      toggle: (c, v) => { const on = v === undefined ? !this.cls.has(c) : v; if (on) this.cls.add(c); else this.cls.delete(c); return on },
      contains: c => this.cls.has(c),
    }
    this.ls = new Map()
    this.captured = new Set()
    this.attrs = {}
    this.kids = []
    this.innerHTML = ''
    this.textContent = ''
    this.className = ''
    this.offsetWidth = 40
    this.offsetHeight = 18
    this.offsetParent = null
    this.hidden = false
    this.rect = { left: 0, top: 0, width: 390, height: 600 }
  }
  addEventListener(t, fn) { if (!this.ls.has(t)) this.ls.set(t, new Set()); this.ls.get(t).add(fn) }
  removeEventListener(t, fn) { this.ls.get(t)?.delete(fn) }
  emit(t, e) { for (const fn of Array.from(this.ls.get(t) || [])) fn(e) }
  querySelectorAll() { return [] }
  querySelector() { return null }
  appendChild(c) { this.kids.push(c); return c }
  append() {}
  remove() {}
  setAttribute(k, v) { this.attrs[k] = String(v) }
  getAttribute(k) { return this.attrs[k] ?? null }
  getBoundingClientRect() { const r = this.rect; return { ...r, x: r.left, y: r.top, right: r.left + r.width, bottom: r.top + r.height } }
  getClientRects() { return [] }
  setPointerCapture(id) { this.captured.add(id) }
  releasePointerCapture(id) {
    if (!this.captured.delete(id)) return
    setTimeout(() => this.emit('lostpointercapture', { pointerId: id, type: 'lostpointercapture', target: this, clientX: 0, clientY: 0 }), 0)
  }
  focus() {}
  closest() { return null }
  contains() { return false }
}
const tick = () => new Promise(r => setTimeout(r, 0))
const flush = async () => { await tick(); await tick(); await tick() }

export default async function (t) {
  installTsxHooks()
  const M = await t.load('lib/seatingMap3d.ts')
  const I = await t.load('lib/seatingItems.ts')
  const C = await t.load('lib/seatingChairs.ts')
  const deps = { catalog: I.ITEM_CATALOG, chairSlots: C.chairSlots, chairRadius: C.chairRadius }

  const T = (shape, seats, w, h, extra = {}) => ({ id: `t-${shape}-${seats}`, type: 'table', x: 5, y: 5, rot: 0, shape, role: 'guest', w, h, seats, ...extra })
  const rb = T('round', 10, 1.8, 1.8)
  const R = { ...rb, seatno: C.defaultSeatNo(rb) } // r1..r10 = 1..10 วนตามเข็ม

  // ---------------------------------------------------------------------------
  t.test('เก้าอี้ติดกันเริ่มที่เก้าอี้ที่แตะ: ไปทางเลขมากขึ้น · ต่อรอบวง · ชนคนอื่น = ถอยมาทางเลขน้อย · ไม่พอ = เท่าที่มี', () => {
    const none = new Set()
    t.eq(C.suggestChairsFrom(R, none, 'r3', 3), ['r3', 'r4', 'r5'], 'เริ่ม 3 → 3–5')
    t.eq(C.suggestChairsFrom(R, none, 'r9', 3), ['r9', 'r10', 'r1'], 'ต่อรอบวง 9–10–1')
    t.eq(C.suggestChairsFrom(R, none, 'r7', 1), ['r7'], '1 คน = เก้าอี้ที่แตะ')
    t.eq(C.suggestChairsFrom(R, new Set(['r5']), 'r3', 4), ['r1', 'r2', 'r3', 'r4'], 'ข้างหน้าชน 5 → ถอยมา 1–4 (ยังมีเก้าอี้ที่แตะ)')
    t.eq(C.suggestChairsFrom(R, new Set(['r5']), 'r4', 2), ['r3', 'r4'], 'ชนทันที → 3–4')
    t.eq(C.suggestChairsFrom(R, new Set(range('r', 8)), 'r9', 4), ['r9', 'r10'], 'ว่างไม่พอ = เท่าที่ว่าง (ไม่ทับใคร)')
    const taken = new Set(['r2', 'r5', 'r8'])
    const part = C.suggestChairsFrom(R, taken, 'r3', 5)
    t.eq(part.slice(0, 2), ['r3', 'r4'], 'ช่วงที่แตะก่อน')
    t.eq(part.slice(2), C.suggestChairs(R, new Set([...taken, 'r3', 'r4']), 3), 'ที่เหลือ = ช่วงว่างอื่นแบบเดิม')
    t.ok(part.every(k => !taken.has(k)) && new Set(part).size === part.length, 'ไม่ทับ ไม่ซ้ำ')
    t.eq(C.suggestChairsFrom(R, new Set(['r3']), 'r3', 4), C.suggestChairs(R, new Set(['r3']), 4), 'เก้าอี้ที่แตะมีคนแล้ว = แบบเดิม')
    t.eq(C.suggestChairsFrom(R, none, 'zz', 2), C.suggestChairs(R, none, 2), 'รหัสไม่มีในโต๊ะ = แบบเดิม')
    t.eq(C.suggestChairsFrom(R, none, 'r3', 0), [], '0 คน = ไม่มีเก้าอี้')
    // โต๊ะยาว คี่-คู่ (ไม่วนรอบ): ลำดับตามเลข
    const base = T('rect', 18, 6, 0.9)
    const oddCfg = { scheme: 'oddeven', start: 'a1', dir: 'cw', first: 1 }
    const O = { ...base, seatno: { ...oddCfg, labels: C.generateLabels(base, oddCfg) } }
    const o3 = C.suggestChairsFrom(O, none, 'a2', 3)
    t.eq(o3.map(k => O.seatno.labels[k]), ['3', '4', '5'], `คี่-คู่ เริ่มเลข 3 → 3,4,5 (${o3})`)
    const last = Object.keys(O.seatno.labels).find(k => O.seatno.labels[k] === '18')
    t.eq(C.suggestChairsFrom(O, none, last, 2).map(k => O.seatno.labels[k]), ['17', '18'], 'เลขท้ายสุด = ถอยมา 17–18 (ไม่วนไป 1)')
  })

  t.test('ชุดเก้าอี้นั่งติดกันไหม (ใช้แจ้ง "ที่นั่งไม่ติดกัน")', () => {
    t.ok(C.chairsContiguous(R, []) && C.chairsContiguous(R, ['r4']), '0–1 ตัว = ติดกัน')
    t.ok(C.chairsContiguous(R, ['r3', 'r4', 'r5']), '3–5')
    t.ok(C.chairsContiguous(R, ['r10', 'r1', 'r9']), '9–10–1 ต่อรอบวง (ลำดับไม่สำคัญ)')
    t.ok(!C.chairsContiguous(R, ['r1', 'r3']), '1, 3 = ไม่ติด')
    t.ok(!C.chairsContiguous(R, ['r1', 'zz']), 'รหัสไม่มีในโต๊ะ = ไม่ติด')
    t.ok(C.chairsContiguous(R, range('r', 10)), 'ทั้งโต๊ะ = ติด')
    const base = T('rect', 18, 6, 0.9)
    const L = { ...base, seatno: C.defaultSeatNo(base) }
    t.ok(C.chairsContiguous(L, C.suggestChairs(L, new Set(range('a', 8)), 4)), 'อ้อมหัวโต๊ะ = ติดกัน (ลำดับเดียวกับ suggestChairs)')
  })

  // ---------------------------------------------------------------------------
  t.test('withChairsFrom: แบ่งเก้าอี้ตามลำดับรายชื่อ · ไม่ทับคนอื่น · ย้ายที่ในโต๊ะเดิม · โต๊ะไม่มีเลข = แบบเดิม', async () => {
    const CM = await t.load('components/seating/guests/chairMoves.ts')
    let n = 0
    const party = (name, o = {}) => ({
      id: `p${++n}`, event_id: 'e1', name, nickname: null, side: 'groom', group_id: null, adults: 1, kids: 0, members: null,
      rsvp: 'pending', rsvp_adults: null, rsvp_kids: null, needs_review: false, table_id: null, chairs: null,
      arrived_adults: null, arrived_kids: null, ...o,
    })
    const tid = 'tR'
    const plain = { ...rb, id: 'tP' }
    const doc = { room: { w: 30, d: 20 }, view_rot: 0, items: [{ ...R, id: tid }, plain] }
    const sit = party('นั่งอยู่ เลขห้า', { table_id: tid, chairs: ['r5'] })
    const gone = party('ไม่มา เลขแปด', { table_id: tid, chairs: ['r8'], rsvp: 'no' })
    const A = party('กลุ่มเอ', { adults: 2 })
    const B = party('กลุ่มบี')
    const Z = party('ตอบไม่มา', { rsvp: 'no' })
    const all = [sit, gone, A, B, Z]
    const mv = ids => ids.map(p => ({ party_id: p.id, table_id: tid }))

    const m1 = CM.withChairsFrom(doc, all, mv([A, B]), true, tid, 'r6')
    t.eq(m1.map(m => m.chairs), [['r6', 'r7'], ['r8']], 'A ได้ 6–7 · B ได้ 8 (เก้าอี้ของคนตอบไม่มา = ว่าง)')
    const m2 = CM.withChairsFrom(doc, all, mv([A, B]), true, tid, 'r3')
    t.eq(m2.map(m => m.chairs), [['r2', 'r3'], ['r4']], 'ข้างหน้าชน 5 → ถอยมา 2–4 (ยังรวมเก้าอี้ที่แตะ)')
    t.ok(m2.flatMap(m => m.chairs).every(k => k !== 'r5'), 'ไม่ทับเก้าอี้ของคนที่นั่งอยู่')
    const m3 = CM.withChairsFrom(doc, all, mv([A, Z, B]), true, tid, 'r9')
    t.eq(m3.map(m => m.chairs), [['r9', 'r10'], undefined, ['r1']], 'กลุ่มที่ไม่ใช้ที่นั่งไม่ได้เก้าอี้ (ไม่ส่ง chairs)')
    const m4 = CM.withChairsFrom(doc, all, mv([sit]), true, tid, 'r1')
    t.eq(m4[0].chairs, ['r1'], 'คนที่นั่งโต๊ะนี้อยู่แล้ว = ย้ายไปเก้าอี้ที่แตะ (เก้าอี้เดิมว่าง)')
    const crowd = range('c', 9).map(x => party(x))
    const m5 = CM.withChairsFrom(doc, [sit, ...crowd], mv(crowd), true, tid, 'r6')
    const got = m5.map(m => m.chairs)
    t.eq(got.flat().length, 9, 'ว่าง 9 ที่ ได้ครบ 9')
    t.ok(!got.flat().includes('r5') && new Set(got.flat()).size === 9, 'ไม่ทับ ไม่ซ้ำ')
    const m6 = CM.withChairsFrom(doc, [sit, A], [{ party_id: A.id, table_id: tid }], true, tid, 'r5')
    t.eq(m6, CM.withSuggestedChairs(doc, [sit, A], [{ party_id: A.id, table_id: tid }], true), 'เก้าอี้ที่แตะมีคนแล้ว → เก้าอี้ติดกันแบบเดิม (ผลชุดเดียวกัน)')
    const plainMoves = [{ party_id: A.id, table_id: 'tP' }]
    t.eq(CM.withChairsFrom(doc, all, plainMoves, true, 'tP', 'r1'), CM.withSuggestedChairs(doc, all, plainMoves, true), 'โต๊ะไม่มีเลขที่นั่ง = แบบเดิม')
    t.eq(CM.withChairsFrom(doc, all, mv([A]), true, tid, 'zz'), CM.withSuggestedChairs(doc, all, mv([A]), true), 'รหัสเก้าอี้ไม่มีเลข = แบบเดิม')
    const big = party('กลุ่มใหญ่', { adults: 12 })
    const m7 = CM.withChairsFrom(doc, [sit, big], [{ party_id: big.id, table_id: tid }], true, tid, 'r6')
    t.eq(m7[0].chairs.length, 9, 'คนเกินที่ว่าง = ได้เท่าที่ว่าง (ผู้เรียกแจ้งขาดกี่ที่)')
  })

  // ---------------------------------------------------------------------------
  const items = [
    { id: 't0', type: 'table', shape: 'round', role: 'guest', x: 10, y: 10, w: 1.8, h: 1.8, rot: 0, seats: 10, code: 'A1' },
    { id: 't1', type: 'table', shape: 'round', role: 'guest', x: 20, y: 12, w: 1.8, h: 1.8, rot: 0, seats: 10, code: 'A2' },
    { id: 'b1', type: 'building', x: 20, y: 12, w: 8, h: 6, rot: 0 },
    { id: 't2', type: 'table', shape: 'rect', role: 'guest', x: 5, y: 22, w: 2.4, h: 1.4, rot: 90, seats: 8, code: 'B1' },
  ]
  const scene = M.buildScene3d({ room: { w: 40, d: 30 }, viewRot: 0, items, mode: 'staff', highlightId: null, highlightLabel: null, chairs: null }, deps)
  const chairs = M.pickChairs(scene, deps)
  const chairOf = (i, key) => chairs.find(c => c.i === i && c.key === key)
  const frame = { vw: 390, vh: 600, W: scene.W, D: scene.D }

  t.test('เก้าอี้ทุกตัวในฉาก = ตำแหน่งเดียวกับที่วาด (chairSlots + หมุนตามโต๊ะ)', () => {
    t.eq(chairs.filter(c => c.i === 0).length, 10, 'โต๊ะกลม 10 ที่')
    t.eq(chairs.filter(c => c.i === 2).length, 0, 'อาคารไม่มีเก้าอี้')
    t.eq(chairs.filter(c => c.i === 3).length, 8, 'โต๊ะยาว 8 ที่')
    const slot = C.chairSlots({ type: 'table', shape: 'round', seats: 10, w: 1.8, h: 1.8 }).find(q => q.key === 'r1')
    const c = chairOf(0, 'r1')
    t.near(c.x, 10 + slot.x, 1e-3, 'x = กลางโต๊ะ + ช่อง')
    t.near(c.y, 10 + slot.y, 1e-3, 'y = กลางโต๊ะ + ช่อง')
    t.ok(c.r > 0.1 && c.r < 0.5, `รัศมีเก้าอี้ ${c.r}`)
    // โต๊ะยาวหมุน 90°: ช่อง (x, y) → (−y, x) รอบกลางโต๊ะ (5, 22)
    for (const q of C.chairSlots({ type: 'table', shape: 'rect', seats: 8, w: 2.4, h: 1.4 })) {
      const w = chairOf(3, q.key)
      t.ok(Math.abs(w.x - (5 - q.y)) < 1e-3 && Math.abs(w.y - (22 + q.x)) < 1e-3, `โต๊ะยาวหมุน 90° ช่อง ${q.key}`)
    }
  })

  t.test('แตะ: หน้าโต๊ะ = โต๊ะ · จุดเก้าอี้ = เก้าอี้นั้น · ขอบโต๊ะใกล้เก้าอี้ = โต๊ะ · ซูมไกล = โต๊ะ · ที่ว่าง = ไม่มี · ใต้หลังคา = แตะไม่ได้', () => {
    const st = { tx: 10, ty: 10, Z: 30, yaw: 0, tilt: 0 }
    const at = (x, y, z, cam = st) => M.project(x, y, z, cam, frame)
    const top = at(10, 10, M.H3.table)
    t.eq(M.pickAt(scene, chairs, st, frame, top.x, top.y), { kind: 'table', i: 0 }, 'หน้าโต๊ะ')
    for (const key of ['r1', 'r4', 'r7']) {
      const c = chairOf(0, key)
      const p = at(c.x, c.y, M.PICK_CHAIR_Z)
      t.eq(M.pickAt(scene, chairs, st, frame, p.x + 4, p.y - 3), { kind: 'chair', i: 0, key }, `เก้าอี้ ${key} (พลาด 5px ยังโดน)`)
      const q = at(c.x, c.y, 0)
      t.eq(M.pickAt(scene, chairs, st, frame, q.x, q.y, { chairZ: 0 }), { kind: 'chair', i: 0, key }, `เก้าอี้แบน ${key}`)
    }
    // ขอบหน้าโต๊ะด้านที่ใกล้เก้าอี้ r1 (ห่างเก้าอี้บนจอ < รัศมีแตะ) → ยังเป็นโต๊ะ
    const c1 = chairOf(0, 'r1')
    const L = Math.hypot(c1.x - 10, c1.y - 10)
    const e = at(10 + ((c1.x - 10) / L) * 0.82, 10 + ((c1.y - 10) / L) * 0.82, M.H3.table)
    const pc = at(c1.x, c1.y, M.PICK_CHAIR_Z)
    t.ok(Math.hypot(e.x - pc.x, e.y - pc.y) < M.PICK_RADIUS, 'จุดทดสอบอยู่ในรัศมีแตะของเก้าอี้')
    t.eq(M.pickAt(scene, chairs, st, frame, e.x, e.y), { kind: 'table', i: 0 }, 'หน้าโต๊ะมาก่อนเก้าอี้')
    // ซูมไกล: เก้าอี้เล็กเกินแตะ → แถวเก้าอี้ = โต๊ะ
    const far = { ...st, Z: 3 }
    const fp = at(c1.x, c1.y, M.PICK_CHAIR_Z, far)
    t.eq(M.pickAt(scene, chairs, far, frame, fp.x, fp.y), { kind: 'table', i: 0 }, 'ซูมไกล = โต๊ะ')
    const empty = at(30, 25, 0)
    t.eq(M.pickAt(scene, chairs, st, frame, empty.x, empty.y), null, 'ที่ว่าง = ไม่มี')
    // โต๊ะในอาคาร (หลังคาปิด = มองไม่เห็น)
    t.ok(scene.bldOf[1] >= 0, 'โต๊ะ A2 อยู่ในอาคาร')
    const st1 = { ...st, tx: 20, ty: 12 }
    const t1 = at(20, 12, M.H3.table, st1)
    t.eq(M.pickAt(scene, chairs, st1, frame, t1.x, t1.y, { hidden: () => true }), null, 'หลังคาปิด = แตะไม่ได้')
    t.eq(M.pickAt(scene, chairs, st1, frame, t1.x, t1.y, { hidden: () => false }), { kind: 'table', i: 1 }, 'เปิดหลังคา = แตะได้')
    // มุมเอียง: เก้าอี้ทุกตัวแตะได้ตัวเอง (หรือโต๊ะเมื่อถูกหน้าโต๊ะบัง) — ไม่เคยได้เก้าอี้ตัวอื่น
    const tilt = { tx: 10, ty: 10, Z: 30, yaw: 30, tilt: 45 }
    let self = 0
    for (const c of chairs.filter(q => q.i === 0)) {
      const p = at(c.x, c.y, M.PICK_CHAIR_Z, tilt)
      const h = M.pickAt(scene, chairs, tilt, frame, p.x, p.y)
      t.ok(h && (h.kind === 'table' ? h.i === 0 : h.key === c.key), `มุมเอียง ${c.key}: ${JSON.stringify(h)}`)
      if (h && h.kind === 'chair') self++
    }
    t.eq(self, 10, 'มุมเอียง: จุดเก้าอี้อยู่เหนือหน้าโต๊ะ → แตะได้ครบ 10 ตัว (ฝั่งไกลไม่ถูกหน้าโต๊ะบัง)')
  })

  t.test('กล้องไปที่โต๊ะ: ทั้งโต๊ะ + เก้าอี้อยู่เหนือการ์ด · ซูมไม่เกินความคม · มุมบนคงมุมบน · โต๊ะไม่มี = null', () => {
    const ctx = { ...frame, pad: M.safePad(390, false), viewRot: 0 }
    const card = 220
    for (const cur of [{ tx: 20, ty: 15, Z: 8, yaw: 20, tilt: 40 }, { tx: 20, ty: 15, Z: 8, yaw: 0, tilt: 0 }, { tx: 2, ty: 2, Z: 30, yaw: 0, tilt: 60 }]) {
      const c = M.pickFocusCam(scene, chairs, 0, ctx, cur, 36, card)
      t.ok(!!c, 'มีกล้อง')
      if (cur.tilt < 4) t.eq(c.tilt, 0, 'มุมบนอยู่ = มุมบนต่อ')
      else t.ok(c.tilt >= 34 && c.tilt <= 48, `มุมเอียง ${c.tilt}`)
      t.eq(c.yaw, cur.yaw, 'ทิศเดิม')
      t.ok(c.Z <= 36 && c.Z >= 4, `ซูม ${c.Z}`)
      for (const q of chairs.filter(x => x.i === 0)) {
        const p = M.project(q.x, q.y, M.PICK_CHAIR_Z, c, ctx)
        t.ok(p && p.x > 0 && p.x < ctx.vw && p.y > 0 && p.y < ctx.vh - card, `เก้าอี้ ${q.key} อยู่เหนือการ์ด (${p && p.x.toFixed(0)},${p && p.y.toFixed(0)})`)
      }
    }
    t.eq(M.pickFocusCam(scene, chairs, 99, ctx, { tx: 0, ty: 0, Z: 8, yaw: 0, tilt: 0 }, 36), null, 'โต๊ะไม่มี = null')
  })

  t.test('ชั้นสีในผัง: สีกรอง (ห้ามข้อความแปลก) · เก้าอี้มีคน 2 ชั้น (ใกล้/ไกล) · วงโต๊ะที่เลือก', () => {
    const html = M.pickOverlayHtml(scene, chairs, {
      tables: [
        { i: 0, fill: 'rgb(var(--c-brand-300))', rim: '#B45309' },
        { i: 1, fill: 'red;background:url(x)', rim: '"><script>alert(1)</script>' },
        { i: 2, fill: '#fff', rim: '#000' }, // ไม่ใช่โต๊ะ = ข้าม
      ],
      taken: [{ i: 0, key: 'r1' }, { i: 0, key: 'r2' }, { i: 0, key: 'zz' }],
      focus: 0,
    })
    t.ok(html.includes('data-pk="0"') && html.includes('data-pk="1"') && !html.includes('data-pk="2"'), 'หน้าโต๊ะเฉพาะโต๊ะ')
    t.ok(html.includes('rgb(var(--c-brand-300))') && html.includes('#B45309'), 'สีชุดเดียวกับรายการ')
    t.ok(!html.includes('url(x)') && !html.includes('<script') && !html.includes('alert'), 'สีแปลก = ค่าสำรอง')
    t.eq((html.match(/pkl/g) ?? []).length, 2, 'เก้าอี้มีคนแบนบนพื้น 2 ตัว (รหัสที่ไม่มีข้าม)')
    t.eq((html.match(/f2 rd ch/g) ?? []).length, 2, 'เก้าอี้มีคนบนที่นั่ง 2 ตัว')
    t.ok(html.includes(M.PICK_TAKEN) && html.includes(M.PICK_COLOR), 'สีเก้าอี้มีคน + วงน้ำเงิน')
    t.ok(html.includes('data-pkf="0"'), 'วงโต๊ะที่เลือก')
    t.ok(html.includes('inB i' + scene.bldOf[1]), 'ชิ้นในอาคารซ่อนพร้อมหลังคา')
    t.ok(!/NaN|undefined|Infinity/.test(html), 'ไม่มี NaN/undefined')
    const off = M.pickOverlayHtml(scene, chairs, { tables: [], taken: [], focus: -1 })
    t.eq(off, '', 'ไม่มีอะไร = ว่าง')
    t.ok(!M.pickOverlayHtml(scene, chairs, { tables: [], taken: [], focus: 99 }).includes('data-pkf'), 'โต๊ะที่เลือกไม่มี = ไม่มีวง')
  })

  t.test('10/12/2569 กรอบส้มรอบโต๊ะ (การ์ดจำนวนคน แท็บผังภาพรวมงาน): เฉพาะโต๊ะ · ใหญ่กว่าวงน้ำเงิน · กล้องให้เห็นครบ', () => {
    const html = M.pickOverlayHtml(scene, chairs, { tables: [], taken: [], focus: 0, boxes: [0, 1, 2, 99] })
    t.ok(html.includes('data-pkb="0"') && html.includes('data-pkb="1"') && !html.includes('data-pkb="2"') && !html.includes('data-pkb="99"'), 'กรอบเฉพาะโต๊ะที่มีจริง')
    t.ok(html.includes(M.PICK_BOX_COLOR) && html.includes('data-pkf="0"'), 'สีส้ม + วงน้ำเงินของโต๊ะที่เลือกยังอยู่')
    t.ok(html.indexOf('data-pkb="0"') < html.indexOf('data-pkf="0"'), 'วงน้ำเงินวาดทับกรอบ')
    t.ok(html.includes('inB i' + scene.bldOf[1]), 'กรอบโต๊ะในอาคารซ่อนพร้อมหลังคา')
    t.ok(!/NaN|undefined|Infinity/.test(html), 'ไม่มี NaN/undefined')
    t.eq(M.pickOverlayHtml(scene, chairs, { tables: [], taken: [], focus: -1, boxes: [] }), '', 'ไม่มีกรอบ = ว่าง')
    const cam = M.landmarkCam(scene, [0, 1], { ...frame, pad: M.safePad(390, false), viewRot: 0 }, { tx: 0, ty: 0, Z: 8, yaw: 0, tilt: 50 })
    t.ok(cam && Number.isFinite(cam.Z) && cam.Z > 0, 'กล้องให้เห็นโต๊ะที่มีกรอบครบ (กติกาเดียวกับ "อยู่ตรงไหน")')
  })

  t.test('ป้าย "เลข ชื่อ": รวมเก้าอี้ติดกันของกลุ่มเดียวกัน · โต๊ะที่เลือกเห็นเสมอ + เลขที่ว่าง · โต๊ะอื่นเมื่อซูมใกล้', () => {
    t.eq(M.seatRange(['5', '6', '7']), '5–7')
    t.eq(M.seatRange(['7', '5', '6', '6']), '5–7', 'เรียง + ไม่ซ้ำ')
    t.eq(M.seatRange(['1', '3']), '1, 3')
    t.eq(M.seatRange(['1', '2', '3', '5']), '1–3, 5')
    t.eq(M.seatRange(['A1', 'A2']), 'A1, A2', 'ไม่ใช่ตัวเลขล้วน = คั่นจุลภาค')
    t.eq(M.seatRange([]), '')
    const seats = [
      { i: 0, key: 'r1', label: '1', name: 'สมชาย', party: 'p1' },
      { i: 0, key: 'r2', label: '2', name: 'สมชาย', party: 'p1' },
      { i: 0, key: 'r2', label: '2', name: 'ซ้ำ', party: 'p9' },
      { i: 0, key: 'r4', label: '4', name: 'สมศักดิ์ศรีสวัสดิ์มากมายจริงๆ', party: 'p2' },
      { i: 0, key: 'r9', label: '9', name: 'สมศักดิ์ศรีสวัสดิ์มากมายจริงๆ', party: 'p2' },
      { i: 0, key: 'zz', label: '99', name: 'ไม่มีเก้าอี้', party: 'p3' },
      { i: 1, key: 'r1', label: '1', name: 'มานี', party: 'p4' },
    ]
    const nums = Object.fromEntries(range('r', 10).map((k, j) => [k, String(j + 1)]))
    const ls = M.pickSeatLabels(scene, chairs, seats, 0, nums)
    const pk = ls.filter(l => l.kind === 'pk')
    // ชื่อยาวตัดที่ 12 ตัวอักษร (นับสระ/วรรณยุกต์เป็นตัว) + "…"
    const clip = Array.from('สมศักดิ์ศรีสวัสดิ์มากมายจริงๆ').slice(0, 11).join('') + '…'
    t.eq(pk.map(l => l.text).sort(), ['1 มานี', '1–2 สมชาย', '4 ' + clip, '9 ' + clip].sort(), `ข้อความป้าย ${pk.map(l => l.text)}`)
    t.ok(pk.filter(l => l.i === 0).every(l => l.pri === 930 && l.minScale === undefined), 'โต๊ะที่เลือก: เห็นเสมอ เหนือรหัสโต๊ะ')
    const other = pk.find(l => l.i === 1)
    t.ok(other.pri < 700 && other.minScale === 22, 'โต๊ะอื่น: เมื่อซูมใกล้')
    t.eq(other.bi, scene.bldOf[1], 'ป้ายในอาคารซ่อนตามหลังคา')
    const pkf = ls.filter(l => l.kind === 'pkf')
    t.eq(pkf.map(l => l.text).sort(), ['10', '3', '5', '6', '7', '8'].sort(), 'เลขเก้าอี้ว่างของโต๊ะที่เลือก (ไม่รวม 1, 2, 4, 9)')
    t.ok(pkf.every(l => l.anchor === 'c' && l.pri === 900), 'เลขเก้าอี้ว่างอยู่กลางเก้าอี้')
    t.eq(M.pickSeatLabels(scene, chairs, seats, 0, null).filter(l => l.kind === 'pkf').length, 0, 'ไม่ส่งเลข = ไม่มีเลขที่ว่าง')
    t.ok(M.pickSeatLabels(scene, chairs, seats, -1, nums).every(l => l.kind === 'pk' && l.minScale === 22), 'ไม่มีโต๊ะที่เลือก = ทุกป้ายเมื่อซูมใกล้')
    // ป้ายกลุ่มแขกนั่งติดกันชนกัน → ป้ายที่สองลงไปใต้จุด (ไม่ทิ้ง) ; ป้ายชนิดอื่นยังที่เดิมที่เดียว
    const st = { tx: 10, ty: 10, Z: 30, yaw: 0, tilt: 40 }
    const ctxL = { st, f: frame, Pv: M.perspOf(st, frame), roofOn: false, lod0: false, xray: new Set(), hud: [] }
    const rt = spec => ({ spec, w: 90, h: 20, on: false, x: 0, y: 0, alt: -1 })
    const two = [rt({ ...pk[0], i: 0, x: 10, y: 9, kind: 'pk', minScale: undefined }), rt({ ...pk[0], i: 0, x: 10.4, y: 9, kind: 'pk', minScale: undefined })]
    M.layoutLabels(scene, two, null, ctxL)
    t.ok(two[0].on && two[1].on, 'ป้ายชื่อติดกันขึ้นทั้งคู่')
    t.ok(two[1].y > two[0].y + 10, `ป้ายที่สองอยู่ใต้ (${two[0].y.toFixed(0)} → ${two[1].y.toFixed(0)})`)
    const codes = [rt({ ...two[0].spec, kind: 'code', anchor: 'c' }), rt({ ...two[1].spec, kind: 'code', anchor: 'c' })]
    M.layoutLabels(scene, codes, null, ctxL)
    t.eq(codes.map(l => l.on), [true, false], 'ป้ายรหัสโต๊ะ: ชน = ไม่แสดง (แบบเดิม)')
    // 09/12/2569 บอส "ให้เห็นชื่อคนที่นั่งให้ครบๆ": ป้ายชื่อหลายใบที่จุดเดียวกัน → ดันออกเป็นแถว (เหนือ/ใต้สลับกัน) พร้อมเส้นโยง ไม่หายไป
    const crowd = Array.from({ length: 1 + 2 * M.STACK_ROWS }, (_, k) => rt({ ...pk[0], i: 0, x: 10 + k * 0.05, y: 9, kind: 'pk', minScale: undefined, text: 'ชื่อ ' + k }))
    M.layoutLabels(scene, crowd, null, ctxL)
    t.ok(crowd.every(l => l.on), `ป้ายชื่อ ${crowd.length} ใบขึ้นครบ (${crowd.map(l => l.on)})`)
    const over = crowd.some((a, i) => crowd.some((b, j) => j > i && a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y))
    t.ok(!over, 'ไม่ทับกัน')
    t.eq(crowd.filter(l => l.stem).length, crowd.length - 2, 'แถวแรกเหนือ/ใต้จุดไม่มีเส้นโยง ; แถวที่ดันออกไปมีเส้นโยงทุกใบ')
    const P = M.project(10, 9, crowd[0].spec.z, st, frame, M.perspOf(st, frame))
    t.ok(crowd.every(l => !l.stem || Math.abs((l.stem > 0 ? l.y + l.h + l.stem : l.y + l.stem) - P.y) <= 2), 'เส้นโยงยาวถึงจุดเก้าอี้')
    t.ok(crowd.every(l => !l.stem || Math.abs(l.x + l.sx - M.project(l.spec.x, l.spec.y, l.spec.z, st, frame, M.perspOf(st, frame)).x) <= 1), 'เส้นโยงตกตรงเก้าอี้ (แนวนอน)')
    // ป้ายเลื่อนซ้าย/ขวาในแถวได้เมื่อตรงจุดมีป้ายอื่นจองไว้ (ไม่ต้องดันไกล)
    const block = rt({ ...pk[0], i: 0, x: 10, y: 9, kind: 'pk', minScale: undefined, pri: 990 })
    const side = rt({ ...pk[0], i: 0, x: 10, y: 9, kind: 'pk', minScale: undefined })
    const narrow = { ...ctxL, hud: [{ x0: 0, y0: P.y + 1, x1: frame.vw, y1: frame.vh }] }
    block.w = 40
    M.layoutLabels(scene, [block, side], null, narrow)
    t.ok(block.on && side.on && side.y < P.y && side.y + side.h > block.y - 10, `ป้ายที่สองเลื่อนข้างในแถวแรก (y ${side.y.toFixed(0)} · x ${side.x.toFixed(0)})`)
    const more = Array.from({ length: 3 + 2 * M.STACK_ROWS }, () => rt({ ...pk[0], i: 0, x: 10, y: 9, kind: 'pk', minScale: undefined }))
    M.layoutLabels(scene, more, null, ctxL)
    t.eq(more.filter(l => !l.on).length, 1, 'เกินที่ว่าง (เหนือ+ใต้ ข้างละ STACK_ROWS+1 แถว) = ใบท้ายสุดหลบ (ซูมเข้าอีกจึงขึ้น)')
  })

  // ---------------------------------------------------------------------------
  t.test('ตัวขับจริง (DOM ปลอม): แตะเก้าอี้/โต๊ะ = onPick · ลาก = ไม่ใช่แตะ · setPick สร้างป้าย · focus ย้ายกล้อง · ไม่ส่ง pick = แบบเดิม', async () => {
    const { createEngine } = await import(pathToFileURL(path.join(t.repo, 'components/seating/map3d/engine.ts')).href)
    const KEYS = ['window', 'document', 'requestAnimationFrame', 'cancelAnimationFrame', 'matchMedia']
    const saved = KEYS.map(k => [k, Object.getOwnPropertyDescriptor(globalThis, k)])
    const win = new El('window')
    win.devicePixelRatio = 3
    win.sessionStorage = { getItem: k => (k === 'm3d-qa' ? '1' : null) }
    const doc = new El('document')
    doc.createElement = tag => new El(tag)
    doc.createDocumentFragment = () => new El('#frag')
    doc.createTextNode = s => { const e = new El('#text'); e.textContent = s; return e }
    doc.elementsFromPoint = () => []
    doc.getElementsByTagName = () => []
    const rafs = new Map()
    let rafId = 0
    const G = {
      window: win, document: doc, matchMedia: () => ({ matches: false }),
      requestAnimationFrame: cb => { rafs.set(++rafId, cb); return rafId },
      cancelAnimationFrame: id => { rafs.delete(id) },
    }
    for (const k of KEYS) Object.defineProperty(globalThis, k, { value: G[k], configurable: true, writable: true })
    const runFrames = () => { const cbs = Array.from(rafs.values()); rafs.clear(); for (const cb of cbs) cb(performance.now()) }
    const engines = []
    try {
      const make = (pick, cam) => {
        const stage = new El('div'), world = new El('div'), labels = new El('div')
        const errors = [], taps = []
        const eng = createEngine({ stage, world, labels, scene, legendOver: () => false, onView() {}, onTap: x => taps.push(x), onInteract() {}, onError: e => errors.push(e), pick, cam })
        engines.push(eng)
        const face = new El('i')
        const pe = (type, id, x, y) => stage.emit(type, { type, pointerId: id, clientX: x, clientY: y, pointerType: 'mouse', button: 0, ctrlKey: false, metaKey: false, altKey: false, target: face, preventDefault() {} })
        return { eng, stage, world, labels, errors, taps, qa: stage.m3d, pe }
      }
      const hits = []
      const E = make({ chairs, onPick: h => hits.push(h) }, { tx: 10, ty: 10, Z: 30, yaw: 0, tilt: 0 })
      runFrames()
      const s0 = E.qa.state()
      t.eq([s0.tx, s0.ty, s0.Z, s0.tilt], [10, 10, 30, 0], 'เปิดมาที่กล้องเดิม (ส่ง cam มา)')
      const p = E.qa.chairXY(0, 'r3')
      t.ok(!!p, 'จุดบนจอของเก้าอี้')
      E.pe('pointerdown', 1, p.x, p.y); E.pe('pointerup', 1, p.x, p.y)
      await flush()
      t.eq(hits.at(-1), { kind: 'chair', i: 0, key: 'r3' }, 'แตะเก้าอี้ r3')
      const c = E.qa.project(10, 10, M.H3.table)
      E.pe('pointerdown', 2, c.x, c.y); E.pe('pointerup', 2, c.x, c.y)
      await flush()
      t.eq(hits.at(-1), { kind: 'table', i: 0 }, 'แตะหน้าโต๊ะ')
      const n = hits.length
      E.pe('pointerdown', 3, p.x, p.y); E.pe('pointermove', 3, p.x + 40, p.y + 10); E.pe('pointerup', 3, p.x + 40, p.y + 10)
      await flush()
      t.eq(hits.length, n, 'ลาก = ไม่ใช่แตะ')
      E.pe('pointerdown', 4, 2, 2); E.pe('pointerup', 4, 2, 2)
      await flush()
      t.eq(hits.at(-1), null, 'แตะที่ว่าง = null (ปิดการ์ด)')
      t.eq(E.taps.length, 0, 'โหมดเลือกโต๊ะไม่เรียก onTap เดิม')

      const labels = M.pickSeatLabels(scene, chairs, [{ i: 0, key: 'r1', label: '1', name: 'สมชาย', party: 'p1' }], 0, { r2: '2', r3: '3' })
      E.eng.setPick({ tables: [{ i: 0, fill: '#FDE68A', rim: '#B45309' }], taken: [{ i: 0, key: 'r1' }], focus: 0, labels })
      runFrames()
      const pk = E.qa.pick()
      t.eq([pk.focus, pk.all], [0, 3], 'ป้าย 3 ชิ้น (ชื่อ 1 + เลขว่าง 2)')
      const ov = E.world.kids.find(k => k.className === 'g pkov')
      t.ok(ov && ov.innerHTML.includes('data-pk="0"') && ov.innerHTML.includes('data-pkf="0"'), 'ชั้นสีอยู่ในโลก')
      E.eng.setPick({ tables: [], taken: [], focus: -1, labels: [] })
      t.eq(E.qa.pick().all, 0, 'ล้างป้าย')
      t.eq(E.world.kids.filter(k => k.className === 'g pkov').length, 1, 'ชั้นสีชั้นเดียว (เขียนทับ ไม่สร้างใหม่)')

      E.eng.focus(1, 200)
      await new Promise(r => setTimeout(r, 650))
      runFrames(); runFrames()
      const s1 = E.eng.cam()
      t.ok(Math.hypot(s1.tx - 20, s1.ty - 12) < 3, `focus → กล้องไปโต๊ะ A2 (${s1.tx.toFixed(1)},${s1.ty.toFixed(1)})`)
      t.ok(s1.Z <= s0.zmax + 1e-6, 'ไม่ซูมเกินความคม')
      t.eq(E.errors, [], 'ไม่มี error')

      const P = make(undefined, null)
      runFrames()
      P.eng.setPick({ tables: [], taken: [], focus: 0, labels })
      t.eq(P.qa.pick(), null, 'ไม่ส่ง pick = setPick ไม่ทำอะไร')
      P.pe('pointerdown', 5, 100, 100); P.pe('pointerup', 5, 100, 100)
      await flush()
      t.eq(P.taps, [null], 'ไม่ส่ง pick = แตะแบบเดิม (onTap)')
      t.eq(P.errors, [], 'ไม่มี error')
    } finally {
      for (const e of engines) { try { e.destroy() } catch { /* ทำลายแล้ว */ } }
      for (const [k, d] of saved) {
        if (d) Object.defineProperty(globalThis, k, d)
        else delete globalThis[k]
      }
    }
  })

  // ---------------------------------------------------------------------------
  t.test('ตรวจโค้ด: lib ฉากใช้แค่ import type · ก้อนผังโหลดทีหลัง · สีตรงกัน · ข้อความไทยล้วน · หน้าแขกไม่ถูกแตะ', async () => {
    const lib = t.readText('lib/seatingMap3d.ts')
    t.ok(!/^import (?!type )/m.test(lib), 'lib/seatingMap3d.ts ใช้แค่ import type')
    const picker = t.readText('components/seating/guests/TablePicker.tsx')
    const host = t.readText('components/seating/guests/TablePick3d.tsx')
    for (const [f, src] of [['TablePicker', picker], ['TablePick3d', host]]) {
      t.ok(!/^import (?!type )[^\n]*(PickViewer|map3d\/engine|seatingMap3d')/m.test(src), `${f}: ไม่ import ก้อนผัง/ฉากตรงๆ (โหลดทีหลัง)`)
    }
    t.ok(/lazy\(load\)/.test(host) && /import\('@\/components\/seating\/map3d\/PickViewer'\)/.test(host), 'PickViewer โหลดแบบ lazy')
    t.ok(/PICK_GUARD_KEY/.test(host) && /chooseGuestMap/.test(host), 'ตัวกันดับซ้ำแยกช่องของหน้าต่างเลือกโต๊ะ')
    const P = await t.load('components/seating/guests/TablePicker.tsx')
    t.eq([P.PICK_COLOR_UI, P.PICK_TAKEN_UI], [M.PICK_COLOR, M.PICK_TAKEN], 'สีในรายการ/การ์ด = สีในผัง')
    const G = await t.load('lib/seatingMap3dGuard.ts')
    t.ok(G.PICK_GUARD_KEY && G.PICK_GUARD_KEY !== G.GUARD_KEY, 'ธงคนละช่องกับหน้าแขก')
    const thaiWithLatin = src => {
      const out = []
      src.split(/\r?\n/).forEach((raw, i) => {
        const s = raw.trim()
        if (s.startsWith('//') || s.startsWith('*') || s.startsWith('/*') || /\bconsole\./.test(s)) return
        const line = raw.replace(/\/\*.*?\*\//g, ' ').replace(/(^|[^:'"`])\/\/.*$/, '$1')
        for (const seg of line.split(/['"`<>{}]/)) {
          if (!/[฀-๿]/.test(seg)) continue
          const lat = seg.match(/[A-Za-z]{2,}/g)
          if (lat) out.push(`${i + 1}: ${lat.join(',')} :: ${seg.trim()}`)
        }
      })
      return out
    }
    for (const f of ['components/seating/map3d/PickViewer.tsx', 'components/seating/guests/TablePick3d.tsx', 'components/seating/guests/TablePicker.tsx']) {
      t.eq(thaiWithLatin(t.readText(f).replace(/&quot;/g, '"')), [], `${f}: ข้อความที่ผู้ใช้เห็นเป็นภาษาไทย`)
    }
    const viewer = t.readText('components/seating/map3d/PickViewer.tsx')
    t.ok(/M3D_PICK_CSS/.test(viewer), 'ใช้ CSS ของหน้าต่างเลือกโต๊ะ')
    const css = (await t.load('components/seating/map3d/styles.ts')).M3D_PICK_CSS
    for (const m of css.matchAll(/font(?:-size)?:[^;]*?(\d+(?:\.\d+)?)px/g)) t.ok(Number(m[1]) >= 12, `ตัวหนังสือ ≥ 12px (${m[0]})`)
    for (const f of ['components/seating/guest/GuestMap3d.tsx', 'components/seating/guest/MapBlock.tsx']) {
      t.ok(!/PickViewer|TablePick3d|pickAt|setPick/.test(t.readText(f)), `${f}: หน้าแขกไม่ใช้ของหน้าต่างเลือกโต๊ะ`)
    }
  })

  // ---------------------------------------------------------------------------
  t.test('เรนเดอร์หน้าต่างเลือกโต๊ะ: นอกเบราว์เซอร์ = รายการเดิม · มี CSS 3D = ผังก่อน + ปุ่ม "ผัง 3D / รายการ" · จำว่าเลือกรายการ', async () => {
    const req = createRequire(path.join(t.repo, 'package.json'))
    const React = req('react')
    const { renderToPipeableStream } = req('react-dom/server')
    const h = React.createElement
    const render = el => new Promise((resolve, reject) => {
      const chunks = []
      const sink = new Writable({
        write(chunk, _enc, cb) { chunks.push(Buffer.from(chunk)); cb() },
        final(cb) { resolve(Buffer.concat(chunks).toString('utf8').replace(/\u0000/g, '')); cb() },
      })
      const s = renderToPipeableStream(el, { onAllReady() { s.pipe(sink) }, onShellError: reject, onError(err) { reject(err) } })
      setTimeout(() => reject(new Error('render timeout')), 10000).unref()
    })
    const text = html => html.replace(/<!-- -->/g, '').replace(/<[^>]+>/g, ' ').replace(/&amp;/g, '&').replace(/\s+/g, ' ')
    const { SeatEventContext } = await t.load('components/seating/store/EventStore.tsx')
    const { default: TablePicker } = await t.load('components/seating/guests/TablePicker.tsx')
    const { tableInfoOf } = await t.load('components/seating/guests/TableButton.tsx')
    const G = await t.load('lib/seatingMap3dGuard.ts')
    const tbl = (id, code, x) => ({ id, type: 'table', x, y: 5, w: 1.8, h: 1.8, rot: 0, shape: 'round', code, seats: 10 })
    const t1 = tbl('tA1', 'A1', 4)
    const layout = { room: { w: 20, d: 12 }, view_rot: 0, items: [{ ...t1, seatno: C.defaultSeatNo(t1) }, tbl('tA2', 'A2', 9)] }
    const info = tableInfoOf(layout)
    const base = {
      event_id: 'e1', nickname: null, side: 'groom', group_id: null, adults: 1, kids: 0, members: null, phone: null, line_name: null, note: null,
      vip: false, no_pork: false, vegetarian: false, wheelchair: false, allergy: null, high_chair: 0,
      rsvp: 'pending', rsvp_adults: null, rsvp_kids: null, rsvp_message: null, rsvp_at: null, rsvp_source: null,
      needs_review: false, dup_of: null, source: 'import', token: 't', table_id: null, chairs: null,
      checked_in_at: null, arrived_adults: null, arrived_kids: null, checkin_desk: null, checked_in_by_name: null,
      created_at: '2026-12-01T00:00:00Z', updated_at: '2026-12-01T00:00:00Z',
    }
    const parties = [
      { ...base, id: 'p1', name: 'สมชาย นั่งแล้ว', table_id: 'tA1', chairs: ['r1', 'r2'], adults: 2 },
      { ...base, id: 'p2', name: 'สมศรี รอโต๊ะ' },
    ]
    const store = { event: { id: 'e1', kids_take_seat: true, layout }, parties, partiesById: new Map(parties.map(p => [p.id, p])), groups: [], fills: new Map() }
    const view = () => render(h(SeatEventContext.Provider, { value: store }, h(TablePicker, { ids: ['p2'], prio: new Map(), info, onPick() {}, onClose() {}, locked: false })))

    const v0 = text(await view())
    t.ok(v0.includes('เลือกโต๊ะ — สมศรี รอโต๊ะ'), 'หัวเรื่อง')
    t.ok(!v0.includes('ผัง 3D'), 'นอกเบราว์เซอร์ = ไม่มีปุ่มสลับ (รายการเดิม)')
    t.ok(/โต๊ะ A1/.test(v0) || v0.includes('A1'), 'รายการโต๊ะ')

    const KEYS = ['window', 'CSS']
    const saved = KEYS.map(k => [k, Object.getOwnPropertyDescriptor(globalThis, k)])
    const store2 = new Map()
    const ls = { getItem: k => (store2.has(k) ? store2.get(k) : null), setItem: (k, v) => store2.set(k, String(v)), removeItem: k => store2.delete(k) }
    Object.defineProperty(globalThis, 'window', { value: { localStorage: ls, sessionStorage: ls }, configurable: true, writable: true })
    Object.defineProperty(globalThis, 'CSS', { value: { supports: () => true }, configurable: true, writable: true })
    try {
      const html = await view()
      const v1 = text(html)
      t.ok(v1.includes('ผัง 3D') && v1.includes('รายการ'), 'มีปุ่ม "ผัง 3D / รายการ"')
      const toggles = Array.from(html.matchAll(/<button[^>]*aria-pressed="(true|false)"[^>]*>([\s\S]*?)<\/button>/g)).map(m => [m[1], text(m[2]).trim()])
      t.eq(toggles.slice(0, 2), [['true', 'ผัง 3D'], ['false', 'รายการ']], 'ผังเป็นค่าเริ่มต้น')
      t.ok(toggles.slice(2).some(([, s]) => s.startsWith('A1')), 'ชิปโต๊ะ (แตะ = กล้องไปที่โต๊ะ)')
      t.ok(html.includes('data-pick3d'), 'กล่องผัง 3 มิติ')
      t.ok(v1.includes('กำลังเปิดผัง 3 มิติ'), 'ระหว่างสร้างผัง (หลังหน้าวาดแล้ว)')
      store2.set('seat-pick-view', 'list')
      const v2 = text(await view())
      t.ok(v2.includes('ผัง 3D') && !v2.includes('กำลังเปิดผัง 3 มิติ'), 'จำว่าเลือกรายการ = เปิดมาเป็นรายการ (ยังมีปุ่มสลับ)')
      store2.delete('seat-pick-view')
      store2.set(G.PICK_GUARD_KEY, G.tryFlag(Date.now() - 1000))
      const v3 = text(await view())
      t.ok(!v3.includes('ผัง 3D'), 'ครั้งก่อนหน้าเว็บดับระหว่างสร้างผัง = รายการ (ไม่มีปุ่มสลับ)')
    } finally {
      for (const [k, d] of saved) {
        if (d) Object.defineProperty(globalThis, k, d)
        else delete globalThis[k]
      }
    }
  })
}
