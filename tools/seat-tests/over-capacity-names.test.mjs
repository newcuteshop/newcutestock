// ===== โต๊ะเกิน: เห็นชื่อทุกคนในผัง — 09/12/2569 =====
// บอส: "ทำให้โต๊ะใส่จำนวนคนเกินจำนวนที่นั่งได้ และต้องเห็นชื่ออยู่ในโต๊ะให้ครบทุกคน"
// เดิมคนที่เกินเก้าอี้ไม่มีป้ายในผัง 3 มิติของหน้าต่างเลือกโต๊ะ → ตอนนี้ป้าย "เสริม ชื่อ" กลางโต๊ะ
// ข้อมูลสมมติทั้งหมด (ห้ามใช้ชื่อแขกจริง)
import fs from 'node:fs'
import path from 'node:path'
import { installTsxHooks } from './lib/tsx-hooks.mjs'

installTsxHooks()

export default async function (t) {
  const C = await t.load('lib/seatingChairs.ts')
  const CM = await t.load('components/seating/guests/chairMoves.ts')
  const M = await t.load('lib/seatingMap3d.ts')
  let n = 0
  const party = (name, o = {}) => ({
    id: `p${++n}`, event_id: 'e1', name, nickname: null, side: 'groom', group_id: null, adults: 1, kids: 0, members: null,
    phone: null, line_name: null, note: null, vip: false, no_pork: false, vegetarian: false, wheelchair: false, allergy: null, high_chair: 0,
    rsvp: 'pending', rsvp_adults: null, rsvp_kids: null, rsvp_message: null, rsvp_at: null, rsvp_source: null,
    needs_review: false, dup_of: null, source: 'import', token: 't', table_id: 'tC', chairs: null,
    checked_in_at: null, arrived_adults: null, arrived_kids: null, checkin_desk: null, checked_in_by_name: null,
    created_at: '2026-12-01T00:00:00Z', updated_at: '2026-12-01T00:00:00Z', ...o,
  })
  const rb = { id: 'tC', type: 'table', x: 5, y: 5, rot: 0, shape: 'round', role: 'guest', w: 1.8, h: 1.8, seats: 4, code: 'C6' }
  const R = { ...rb, seatno: C.defaultSeatNo(rb, 1) } // r1..r4 = 1..4
  const names = new Map()
  const chairMap = list => { const m = new Map(); for (const p of list) for (const k of CM.partyChairs(R, p, true)) if (!m.has(k)) m.set(k, p); return m }

  t.test('โต๊ะมีเลข 4 ที่ 5 คน: คนที่ 5 = เสริม 1 ที่ (full) ; คนที่มีเก้าอี้ไม่ซ้ำ', () => {
    const list = [party('มานี', { chairs: ['r1'] }), party('ปิติ', { chairs: ['r2'] }), party('ชูใจ', { chairs: ['r3'] }), party('วีระ', { chairs: ['r4'] }), party('มานะ')]
    const marks = CM.tableSeatMarks(R, chairMap(list), list, true, names)
    t.eq(marks.length, 4, 'เก้าอี้ 4 ตัว')
    t.eq(CM.tableSeatExtras(marks, list, 'tC', 4, true, names), [{ name: 'มานะ', party: list[4].id, n: 1, full: true }], 'คนเกิน')
  })
  t.test('กลุ่ม 3 คนได้เก้าอี้ตัวเดียว (โต๊ะเต็ม) = เสริม 2 ที่ ; ยังมีเก้าอี้ว่าง = รอที่นั่ง (ไม่ใช่เสริม)', () => {
    const list = [party('มานี', { chairs: ['r1'] }), party('ปิติ', { chairs: ['r2'] }), party('ชูใจ', { chairs: ['r3'] }), party('ดวงใจ', { adults: 3, chairs: ['r4'] })]
    const ex = CM.tableSeatExtras(CM.tableSeatMarks(R, chairMap(list), list, true, names), list, 'tC', 4, true, names)
    t.eq(ex, [{ name: 'ดวงใจ', party: list[3].id, n: 2, full: true }])
    const l2 = [party('มานี', { chairs: ['r1'] }), party('สมใจ')]
    const e2 = CM.tableSeatExtras(CM.tableSeatMarks(R, chairMap(l2), l2, true, names), l2, 'tC', 4, true, names)
    t.eq(e2.map(x => [x.n, x.full]), [[1, false]], 'มีเก้าอี้ว่าง 3 ตัว')
  })
  t.test('ไม่ใช้ที่นั่ง (ตอบไม่มา) / โต๊ะอื่น = ไม่มีป้าย ; ชื่อสั้นจาก names', () => {
    const list = [party('มานี', { chairs: ['r1'] }), party('ไม่มา', { rsvp: 'no' }), party('อีกโต๊ะ', { table_id: 'tX' }), party('สมศรี ใจงาม')]
    const nm = new Map([[list[3].id, 'สมศรี']])
    const ex = CM.tableSeatExtras(CM.tableSeatMarks(R, chairMap(list), list, true, nm), list, 'tC', 4, true, nm)
    t.eq(ex.map(x => x.name), ['สมศรี'])
  })
  t.test('โต๊ะไม่มีเลข 4 ที่ 6 คน: 4 คนได้เก้าอี้ในผัง 2 คนเป็นเสริม', () => {
    const list = ['ก', 'ข', 'ค', 'ง', 'จ', 'ฉ'].map(x => party('คน' + x))
    const marks = CM.tableSeatMarks(rb, new Map(), list, true, names)
    t.eq(marks.length, 4)
    t.eq(CM.tableSeatExtras(marks, list, 'tC', 4, true, names).map(x => [x.name, x.n, x.full]), [['คนจ', 1, true], ['คนฉ', 1, true]])
  })

  t.test('pickSeatLabels: ป้ายเสริมกลางโต๊ะ · โต๊ะที่เลือกเห็นเสมอ (ต่ำกว่ารหัสโต๊ะนิดเดียว) · โต๊ะอื่นเมื่อซูมใกล้ · ค้นเจอ = เหลือง', () => {
    const scene = { items: [{ i: 0, type: 'table', x: 5, y: 5 }, { i: 1, type: 'table', x: 9, y: 5 }], bldOf: [-1, 2] }
    const ex = [
      { i: 0, name: 'มานะ', party: 'p5', n: 1, full: true },
      { i: 0, name: 'ดวงใจ', party: 'p6', n: 2, full: true },
      { i: 1, name: 'สมใจ', party: 'p7', n: 1, full: false },
    ]
    const L = M.pickSeatLabels(scene, [], [], 0, null, ex)
    t.eq(L.map(l => l.text), ['เสริม มานะ', 'เสริม ×2 ดวงใจ', 'รอที่นั่ง สมใจ'])
    t.ok(L.every(l => l.kind === 'pk' && !l.key && l.anchor === 'b'), 'ป้ายชื่อที่นั่ง ไม่ผูกเก้าอี้ (แตะ = แตะโต๊ะ)')
    t.ok(L.slice(0, 2).every(l => l.x === 5 && l.y === 5 && l.pri === 699 && l.minScale === undefined), 'โต๊ะที่เลือก: กลางโต๊ะ เห็นเสมอ')
    t.ok(L[2].pri === 689 && L[2].minScale === 22 && L[2].bi === 2, 'โต๊ะอื่น: เมื่อซูมใกล้ ซ่อนตามหลังคา')
    const H = M.pickSeatLabels(scene, [], [], -1, null, [{ ...ex[2], hit: true }])
    t.ok(H[0].hit && H[0].pri === 889 && H[0].minScale === undefined, 'ค้นเจอ (น้อย) = เหลือง ไม่ต้องซูม')
    t.eq(M.pickSeatLabels(scene, [], [], 0, null).length, 0, 'ไม่ส่ง extras = เหมือนเดิม')
  })

  t.test('ต่อสายครบ: TablePicker → marks.extra → PickViewer → pickSeatLabels ; การ์ดบอกเก้าอี้เสริม + คำอธิบายสี', () => {
    const src = f => fs.readFileSync(path.join(t.repo, f), 'utf8')
    const tp = src('components/seating/guests/TablePicker.tsx')
    t.ok(/tableSeatExtras\(all, at\.list, t\.id, t\.seats, kts, nm\)/.test(tp), 'TablePicker คิดคนเกิน')
    t.ok(tp.includes("'นั่งเก้าอี้เสริม (โต๊ะเต็ม)'") && tp.includes('คนเกินที่นั่ง (เก้าอี้เสริม)'), 'การ์ด + คำอธิบาย')
    const pv = src('components/seating/map3d/PickViewer.tsx')
    t.ok(pv.includes('m.extra ??') && pv.includes('focusI, nums, extras)'), 'PickViewer ส่งต่อ')
  })
}
