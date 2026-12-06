// ===== ทดสอบการวางแผนจัดที่นั่ง (components/seating/guests/plan.ts) =====
export default async function planTests(t) {
  const P = await t.load('components/seating/guests/plan.ts')

  const table = (id, order, x, y, seats = 10, extra = {}) => ({
    id, code: id, seats, x, y, order, fill: 0, groups: [], sides: [], ...extra,
  })
  const party = (id, need, extra = {}) => ({ id, name: id, need, vip: false, side: 'groom', group: null, ...extra })
  const sumByTable = (res, parties) => {
    const need = new Map(parties.map(p => [p.id, p.need]))
    const out = {}
    for (const [tid, ids] of Object.entries(res.byTable)) out[tid] = ids.reduce((s, id) => s + need.get(id), 0)
    return out
  }

  t.test('ไม่แยกกลุ่มแขก + เว้นที่ว่างตามที่ตั้ง', () => {
    const tables = [table('T1', 1, 0, 0, 10), table('T2', 2, 5, 0, 10)]
    const parties = [party('a', 6), party('b', 6), party('c', 6)]
    const res = P.planAutoSeat({ parties, tables, spare: 1, stage: null })
    const placed = res.moves.map(m => m.party_id).sort()
    t.eq(placed, ['a', 'b'], 'จัดได้ a กับ b — โต๊ะละ 9 ที่หลังเว้น 1 เหลือโต๊ะละ 3')
    t.eq(res.unplaced, ['c'], 'c จัดไม่ลง ไม่ถูกแบ่งเป็น 3+3')
    for (const [tid, n] of Object.entries(sumByTable(res, parties))) t.ok(n <= 9, `โต๊ะ ${tid} ใช้ไม่เกิน 10 − 1`)
    const zero = P.planAutoSeat({ parties: parties.slice(0, 2).concat(party('d', 4)), tables, spare: 0, stage: null })
    t.eq(zero.unplaced, [], 'ไม่เว้นที่ = 6+4 ลงโต๊ะเดียวได้')
  })

  t.test('กลุ่มใหญ่เกินทุกโต๊ะ = รายงานว่าจัดไม่ลง', () => {
    const res = P.planAutoSeat({ parties: [party('big', 12)], tables: [table('T1', 1, 0, 0, 10)], spare: 0, stage: null })
    t.eq(res.unplaced, ['big'], 'กลุ่ม 12 คน โต๊ะ 10 ที่')
    t.eq(res.moves, [], 'ไม่มีการจัด')
  })

  t.test('VIP ได้โต๊ะใกล้เวทีที่สุด', () => {
    const tables = [table('far', 1, 0, 30), table('mid', 2, 0, 15), table('near', 3, 0, 3)]
    const parties = [party('n1', 4), party('v1', 3, { vip: true }), party('n2', 4)]
    const res = P.planAutoSeat({ parties, tables, spare: 0, stage: { x: 0, y: 0 } })
    const at = Object.fromEntries(res.moves.map(m => [m.party_id, m.table_id]))
    t.eq(at.v1, 'near', 'VIP นั่งโต๊ะใกล้เวที')
  })

  t.test('กลุ่มเดียวกันนั่งด้วยกัน / ฝ่ายไม่ปนกัน', () => {
    const tables = [table('T1', 1, 0, 0, 10), table('T2', 2, 3, 0, 10), table('T3', 3, 6, 0, 10)]
    const parties = [
      party('g1', 3, { group: 'G' }), party('g2', 3, { group: 'G' }), party('g3', 3, { group: 'G' }),
      party('h1', 4, { group: 'H' }), party('h2', 4, { group: 'H' }),
      party('b1', 2, { side: 'bride' }),
    ]
    const res = P.planAutoSeat({ parties, tables, spare: 0, stage: null })
    const at = Object.fromEntries(res.moves.map(m => [m.party_id, m.table_id]))
    t.ok(at.g1 === at.g2 && at.g2 === at.g3, 'กลุ่ม G โต๊ะเดียวกัน')
    t.ok(at.h1 === at.h2, 'กลุ่ม H โต๊ะเดียวกัน')
    t.ok(at.h1 !== at.g1, 'กลุ่ม H ไม่แทรกโต๊ะกลุ่ม G')
    t.ok(at.b1 !== at.g1 && at.b1 !== at.h1, 'ฝ่ายเจ้าสาวไม่ไปนั่งโต๊ะฝ่ายเจ้าบ่าว')
    t.eq(res.unplaced, [], 'จัดครบ')
  })

  t.test('ต่อโต๊ะที่มีกลุ่มเดียวกันนั่งอยู่แล้ว', () => {
    const tables = [table('T1', 1, 0, 0, 10), table('T2', 2, 3, 0, 10, { fill: 4, groups: ['G'], sides: ['groom'] })]
    const res = P.planAutoSeat({ parties: [party('g4', 3, { group: 'G' })], tables, spare: 1, stage: null })
    t.eq(res.moves, [{ party_id: 'g4', table_id: 'T2' }], 'ไปโต๊ะที่กลุ่ม G นั่งอยู่')
  })

  t.test('ผลเหมือนเดิมทุกครั้ง (ลำดับข้อมูลไม่มีผล)', () => {
    const tables = [table('A1', 1, 0, 0, 8), table('A2', 2, 3, 0, 8), table('A3', 3, 6, 0, 8)]
    const parties = [
      party('p1', 3, { group: 'X' }), party('p2', 2, { group: 'Y', side: 'bride' }), party('p3', 4),
      party('p4', 1, { vip: true }), party('p5', 2, { group: 'X' }), party('p6', 0),
    ]
    const a = P.planAutoSeat({ parties, tables, spare: 1, stage: { x: 6, y: 0 } })
    const b = P.planAutoSeat({ parties: parties.slice().reverse(), tables: tables.slice().reverse(), spare: 1, stage: { x: 6, y: 0 } })
    const key = r => r.moves.map(m => `${m.party_id}>${m.table_id}`).sort().join(',')
    t.eq(key(a), key(b), 'ลำดับรายการไม่เปลี่ยนผล')
    t.eq(a.skipped, ['p6'], 'need 0 = ไม่ต้องจัด')
  })

  t.test('จัดทั้งกลุ่มตามโต๊ะที่เลือก', () => {
    const tables = [table('T1', 1, 0, 0, 6), table('T2', 2, 0, 0, 6)]
    const parties = [party('a', 4), party('b', 3), party('c', 2), party('d', 7)]
    const res = P.planGroupAssign(parties, tables, 1)
    t.eq(res.moves, [{ party_id: 'a', table_id: 'T1' }, { party_id: 'b', table_id: 'T2' }, { party_id: 'c', table_id: 'T2' }], 'เต็มแล้วไปโต๊ะถัดไป')
    t.eq(res.unplaced, ['d'], 'ใหญ่เกินโต๊ะ')
  })

  t.test('เรียงรหัสโต๊ะแบบมีตัวเลข', () => {
    const codes = ['A10', 'B1', 'A2', '12', 'A1', '3', '']
    t.eq(codes.slice().sort(P.naturalCompare), ['3', '12', 'A1', 'A2', 'A10', 'B1', ''], 'A2 < A10, ว่างไปท้าย')
  })
}
