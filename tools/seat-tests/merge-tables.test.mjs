// ===== รวมโต๊ะ / แยกโต๊ะ (lib/seatingMerge.ts + ส่วน merge ของ lib/seating.ts) — supabase-fix-20 (10/12/2569) =====
// บอส: "เพิ่มปุ่มรวมโต๊ะด้วย โดยคลิกที่โต๊ะที่จะรวม การรวมโต๊ะได้ต้องเป็นโต๊ะรูปทรงเดียวกัน ส่วนหมายเลขโต๊ะก็จะขึ้นว่า c22,c23
//   แล้วสามารถกดแยกโต๊ะได้อีกครั้ง" — เลือก: ย้ายมาต่อกัน (แยก = กลับที่เดิม) · เลขที่นั่ง/แขกของแต่ละโต๊ะไม่เปลี่ยน · รวมได้หลายโต๊ะ
// ข้อมูลสมมติทั้งหมด
import { installTsxHooks } from './lib/tsx-hooks.mjs'

installTsxHooks()

export default async function (t) {
  const S = await t.load('lib/seating.ts')
  const M = await t.load('lib/seatingMerge.ts')
  const id = n => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`
  const tb = (n, num, x, y, o = {}) => ({ id: id(n), type: 'table', x, y, w: 1.8, h: 1.8, rot: 0, shape: 'round', role: 'guest', prefix: 'C', num, seats: 10, ...o })
  const doc = items => ({ v: 1, room: { w: 30, d: 20 }, grid: 0.5, view_rot: 0, bg: null, items })
  const by = (d, n) => d.items.find(i => i.id === id(n))
  const ok = r => { if ('error' in r) throw new Error(r.error); return r.doc }

  t.test('รวม 2 โต๊ะกลม: โต๊ะที่เลือกย้ายมาต่อทางขวา (เว้นที่ให้เก้าอี้) ; รหัส "C22,C23" ทั้งสองตัว ; ตำแหน่งเดิมเก็บไว้', () => {
    const d0 = doc([tb(1, 22, 5, 5), tb(2, 23, 12, 9, { rot: 30 })])
    const d1 = ok(M.mergeTables(d0, id(1), id(2)))
    const a = by(d1, 1), b = by(d1, 2)
    t.eq([a.x, a.y, a.rot], [5, 5, 0], 'โต๊ะหลักไม่ขยับ')
    t.eq(b.y, 5, 'แนวเดียวกับโต๊ะหลัก')
    t.ok(b.x > 5 + 1.8 && b.x < 5 + 1.8 + 1.2, `ต่อทางขวาพอดีเก้าอี้ (x=${b.x})`)
    t.eq(b.rot, 0, 'หมุนตามโต๊ะหลัก')
    t.eq(a.merge, { g: id(1), ox: 5, oy: 5, orot: 0, code: 'C22,C23' })
    t.eq(b.merge, { g: id(1), ox: 12, oy: 9, orot: 30, code: 'C22,C23' })
    t.eq([S.displayCode(a), S.displayCode(b), S.tableCode(b)], ['C22,C23', 'C22,C23', 'C23'], 'เลขโต๊ะจริงไม่เปลี่ยน')
    t.eq([b.seats, b.num, b.shape], [10, 23, 'round'])
  })

  t.test('ต่างทรง = รวมไม่ได้ (ข้อความไทยบอกทรง) ; รวมกับตัวเอง/ซ้ำ = ไม่ได้', () => {
    const d0 = doc([tb(1, 22, 5, 5), tb(2, 23, 12, 9, { shape: 'rect', w: 2.4, h: 0.9 })])
    const r = M.mergeTables(d0, id(1), id(2))
    t.ok('error' in r && r.error.includes('ทรงเดียวกัน') && r.error.includes('โต๊ะยาว') && r.error.includes('โต๊ะกลม'), JSON.stringify(r))
    t.ok('error' in M.mergeTables(d0, id(1), id(1)))
    const d1 = ok(M.mergeTables(doc([tb(1, 22, 5, 5), tb(2, 23, 12, 9)]), id(1), id(2)))
    const again = M.mergeTables(d1, id(2), id(1))
    t.ok('error' in again && again.error.includes('รวมอยู่กับโต๊ะนี้แล้ว'))
  })

  t.test('โต๊ะยาวต่อหัวท้ายชนกัน ; โต๊ะยาวที่ตั้งอยู่หมุนให้แนวยาวตรงกัน', () => {
    const d0 = doc([tb(1, 1, 5, 5, { shape: 'rect', w: 2.4, h: 0.9, prefix: 'L' }), tb(2, 2, 15, 10, { shape: 'rect', w: 0.9, h: 2.4, prefix: 'L' })])
    const d1 = ok(M.mergeTables(d0, id(1), id(2)))
    const b = by(d1, 2)
    t.eq([b.x, b.y], [7.4, 5], 'ชนหัวท้ายพอดี (2.4/2 + 2.4/2)')
    t.eq(b.rot, 270, 'หมุน -90 ให้แนวยาวตามโต๊ะหลัก')
    t.eq(b.merge.code, 'L1,L2')
  })

  t.test('รวมหลายโต๊ะ: ต่อท้ายไปเรื่อยๆ ; รหัสเรียงแบบคน (C9 ก่อน C10) ; รวมกลุ่มกับกลุ่มได้', () => {
    const d0 = doc([tb(1, 10, 5, 5), tb(2, 9, 12, 9), tb(3, 11, 20, 3), tb(4, 12, 25, 15)])
    let d = ok(M.mergeTables(d0, id(1), id(2)))
    d = ok(M.mergeTables(d, id(2), id(3)))
    t.eq(by(d, 3).merge.code, 'C9,C10,C11')
    t.ok(by(d, 3).x > by(d, 2).x && by(d, 2).x > by(d, 1).x, 'เรียงต่อกันทางขวา')
    t.eq(new Set(d.items.filter(i => i.merge).map(i => i.merge.g)).size, 1, 'กลุ่มเดียว')
    t.ok(!('merge' in by(d, 4)), 'โต๊ะที่ไม่ได้เลือกไม่เกี่ยว')
    t.eq(S.mergeGroups(d.items).get(id(1)).length, 3)
    const solo = doc([tb(1, 1, 5, 5), tb(2, 2, 9, 5), tb(3, 3, 5, 12), tb(4, 4, 9, 12)])
    let g = ok(M.mergeTables(solo, id(1), id(2)))
    g = ok(M.mergeTables(g, id(3), id(4)))
    g = ok(M.mergeTables(g, id(1), id(3)))
    t.eq(g.items.map(i => i.merge.code), ['C1,C2,C3,C4', 'C1,C2,C3,C4', 'C1,C2,C3,C4', 'C1,C2,C3,C4'])
    t.eq([by(g, 3).merge.ox, by(g, 3).merge.oy], [5, 12], 'ตำแหน่งก่อนรวมครั้งแรกยังอยู่')
  })

  t.test('ล้นห้องทางขวา → ไปต่อทางซ้าย', () => {
    const d1 = ok(M.mergeTables(doc([tb(1, 1, 29, 5), tb(2, 2, 3, 3)]), id(1), id(2)))
    t.ok(by(d1, 2).x < 29 && by(d1, 2).x > 25, `x=${by(d1, 2).x}`)
  })

  t.test('แยกโต๊ะ: กลับตำแหน่ง/มุมเดิม ไม่มี merge ; แยกตัวเดียวจาก 3 = อีก 2 ยังรวมกัน ; เหลือตัวเดียว = แยกด้วย', () => {
    const d0 = doc([tb(1, 22, 5, 5), tb(2, 23, 12, 9, { rot: 45 }), tb(3, 24, 20, 3)])
    let d = ok(M.mergeTables(d0, id(1), id(2)))
    d = ok(M.mergeTables(d, id(1), id(3)))
    const all = M.splitGroup(d, id(2))
    t.eq(all.items.map(i => [i.x, i.y, i.rot, 'merge' in i]), [[5, 5, 0, false], [12, 9, 45, false], [20, 3, 0, false]])
    const one = M.splitTables(d, [id(3)])
    t.eq([by(one, 3).x, by(one, 3).y, 'merge' in by(one, 3)], [20, 3, false])
    t.eq(by(one, 1).merge.code, 'C22,C23', 'อีก 2 ยังรวม รหัสคำนวณใหม่')
    const two = M.splitTables(ok(M.mergeTables(d0, id(1), id(2))), [id(2)])
    t.eq(two.items.map(i => 'merge' in i), [false, false, false], 'เหลือตัวเดียว = แยกทั้งคู่')
    t.eq([by(two, 1).x, by(two, 2).x, by(two, 2).rot], [5, 12, 45])
    t.ok(M.splitTables(d0, [id(1)]) === d0, 'ไม่ได้รวม = doc เดิม')
  })

  t.test('syncMerges: ตัวเดียว/ทรงปน = เลิกรวม (ไม่ขยับ) ; โต๊ะหลักหาย = ตัวแรกเป็นโต๊ะหลัก ; เลขโต๊ะเปลี่ยน = รหัสรวมเปลี่ยน ; ไม่เปลี่ยน = array เดิม', () => {
    const m = (g, code = 'x') => ({ merge: { g: id(g), ox: 1, oy: 1, orot: 0, code } })
    const lone = [tb(1, 1, 5, 5, m(1))]
    t.eq(S.syncMerges(lone).map(i => [i.x, 'merge' in i]), [[5, false]])
    const mixed = S.syncMerges([tb(1, 1, 5, 5, m(1)), tb(2, 2, 7, 5, { ...m(1), shape: 'square' })])
    t.eq(mixed.map(i => 'merge' in i), [false, false])
    const orphan = S.syncMerges([tb(2, 5, 5, 5, m(9)), tb(3, 4, 7, 5, m(9))])
    t.eq(orphan.map(i => [i.merge.g, i.merge.code]), [[id(2), 'C4,C5'], [id(2), 'C4,C5']])
    const good = S.syncMerges(orphan)
    t.ok(good === orphan, 'ถูกอยู่แล้ว = array เดิม')
    const renum = S.syncMerges(orphan.map(i => i.id === id(3) ? { ...i, num: 30 } : i))
    t.eq(renum[0].merge.code, 'C5,C30')
    const stray = S.syncMerges([{ id: id(5), type: 'stage', x: 1, y: 1, w: 2, h: 2, rot: 0, ...m(5) }])
    t.ok(!('merge' in stray[0]), 'ของที่ไม่ใช่โต๊ะไม่มี merge')
  })

  t.test('อ่าน/ตรวจผัง: เก็บ merge ไว้ ; ผิดรูปแบบ = normalizeLayout แจ้ง error ไทย, parseLayout ทิ้ง ; layoutHash รวม merge', () => {
    const d1 = ok(M.mergeTables(doc([tb(1, 22, 5, 5), tb(2, 23, 12, 9)]), id(1), id(2)))
    const n = S.normalizeLayout(JSON.parse(JSON.stringify(d1)))
    t.eq(n.errors, [])
    t.eq(n.doc.items.map(i => i.merge.code), ['C22,C23', 'C22,C23'])
    t.eq(S.parseLayoutDoc(JSON.stringify(d1)).items[1].merge, d1.items[1].merge)
    const bad = { ...d1, items: d1.items.map((i, k) => k === 1 ? { ...i, merge: { g: 'nope', ox: 1, oy: 1, orot: 0, code: 'C' } } : i) }
    t.ok(S.normalizeLayout(bad).errors.some(e => e.includes('ข้อมูลการรวมโต๊ะไม่ถูกต้อง')))
    const p = S.parseLayoutDoc(bad)
    t.eq(p.items.map(i => 'merge' in i), [false, false], 'อ่านแบบยอม: ตัวผิดทิ้ง → กลุ่มเหลือตัวเดียว → เลิกรวม')
    const long = { ...d1, items: d1.items.map(i => ({ ...i, merge: { ...i.merge, code: 'x'.repeat(61) } })) }
    t.ok(S.normalizeLayout(long).errors.length > 0, 'รหัสยาวเกิน 60')
  })

  t.test('mergeBlock / previewMergeCode ; รหัสรวมยาวเกิน 60 = ไม่ให้รวม', () => {
    // โต๊ะรอรวมอยู่ไกลออกไป (ไม่ขวางแถวที่ต่อ) ในห้องกว้าง 80 ม.
    const many = Array.from({ length: 14 }, (_, k) => tb(k + 1, 100 + k, k === 0 ? 1 : 50 + k * 2, k === 0 ? 5 : 18))
    let d = { ...doc(many), room: { w: 80, d: 20 } }
    for (let k = 2; k <= 12; k++) d = ok(M.mergeTables(d, id(1), id(k)))
    t.eq(by(d, 1).merge.code.length, 12 * 5 - 1)
    const r = M.mergeTables(d, id(1), id(13))
    t.ok('error' in r && r.error.includes('มากเกินไป'), JSON.stringify(r))
    t.eq(M.previewMergeCode(doc([tb(1, 22, 5, 5), tb(2, 23, 12, 9)]), [id(2), id(1)]), 'C22,C23')
    t.eq(M.mergeBlock(doc([tb(1, 22, 5, 5), tb(2, 23, 12, 9)]), id(1), id(2)), null)
  })

  // ===== รอบแก้หลังตรวจทาน (10/12/2569) =====
  const row = () => doc([21, 22, 23, 24, 25].map((n, k) => tb(n, n, 3 + k * 3, 5)))
  /** แถวเดียวกัน + มีโต๊ะบน/ล่างของ C22 ด้วย (ไม่มีที่ว่างรอบ C22 เลย) */
  const boxed = () => ({ ...row(), items: [...row().items, tb(26, 26, 6, 2), tb(27, 27, 6, 8)] })
  const dist = (p, q) => Math.hypot(p.x - q.x, p.y - q.y)

  t.test('ต่อฝั่งที่โต๊ะนั้นอยู่: แตะ C23 แล้ว C22 (เพื่อนบ้านซ้าย) = C22 ต่อทางซ้าย ไม่กระโดดไปทับ C24', () => {
    const d1 = ok(M.mergeTables(row(), id(23), id(22)))
    const c22 = by(d1, 22), c23 = by(d1, 23)
    t.ok(c22.x < c23.x && c22.x > 3 && c22.y === 5, `C22 x=${c22.x}`)
    t.eq([c23.x, c23.y], [9, 5], 'โต๊ะหลักไม่ขยับ')
    t.ok(dist(c22, by(d1, 21)) > 2.5 && dist(c22, by(d1, 24)) > 2.5, 'ไม่ซ้อนโต๊ะอื่น')
  })

  t.test('ซ้าย/ขวาชนโต๊ะในแถว = ต่อบน/ล่างแทน ; รอบโต๊ะไม่มีที่ว่างเลย = ไม่รวม + บอกว่าชนโต๊ะไหน (ไม่ย้ายอะไร)', () => {
    const d1 = ok(M.mergeTables(row(), id(22), id(24)))
    const c24 = by(d1, 24)
    t.ok(c24.x === 6 && c24.y !== 5, `C24 ไปต่อแนวตั้ง (${c24.x},${c24.y})`)
    t.ok([21, 23, 25].every(n => dist(c24, by(d1, n)) > 2.5), 'ไม่ซ้อนโต๊ะอื่น')
    const r = M.mergeTables(boxed(), id(22), id(24))
    t.ok('error' in r && r.error.includes('ชนโต๊ะ C23') && r.error.includes('ผังสถานที่'), JSON.stringify(r))
    const stage = doc([tb(1, 1, 5, 5), tb(2, 2, 5, 15), { id: id(9), type: 'stage', x: 5, y: 8.5, w: 6, h: 2, rot: 0 }, { id: id(8), type: 'zone', x: 5, y: 2, w: 9, h: 3, rot: 0, label: 'โซนหน้า' }])
    const r2 = M.mergeTables(stage, id(1), id(2))
    t.ok('list' in r2 || 'doc' in r2, 'ฝั่งล่างชนเวที → ไปฝั่งบน (โซนพื้นไม่นับว่าชน)')
    t.ok(by(r2.doc, 2).y < 5, `y=${by(r2.doc, 2).y}`)
  })

  t.test('โต๊ะอยู่ด้านล่าง/บน = ต่อแนวตั้ง (ไม่ไปชนโต๊ะข้างๆ ในแถว)', () => {
    const d0 = doc([tb(1, 1, 5, 5), tb(2, 2, 5, 9), tb(3, 3, 8, 5)])
    const d1 = ok(M.mergeTables(d0, id(1), id(2)))
    const b = by(d1, 2)
    t.ok(b.x === 5 && b.y > 5 && b.y < 9, `(${b.x},${b.y})`)
    t.eq([by(d1, 3).x, 'merge' in by(d1, 3)], [8, false])
    // ต่อตัวที่ 3 ในกลุ่มที่เป็นแนวตั้งแล้ว = ต่อแนวเดิม
    const d2 = ok(M.mergeTables({ ...d1, items: [...d1.items, tb(4, 4, 20, 18)] }, id(1), id(4)))
    t.ok(by(d2, 4).x === 5 && by(d2, 4).y > b.y, `แนวเดิม (${by(d2, 4).x},${by(d2, 4).y})`)
  })

  t.test('โต๊ะที่ล็อกตำแหน่ง: ย้ายมาต่อไม่ได้ (บอกเหตุผล) ; เป็นโต๊ะหลักได้ ; แยกโต๊ะที่ล็อกหลังรวม = ไม่ได้ + บอก', () => {
    const d0 = doc([tb(1, 22, 5, 5), tb(2, 23, 12, 9, { locked: true })])
    const r = M.mergeTables(d0, id(1), id(2))
    t.ok('error' in r && r.error.includes('ล็อก'), JSON.stringify(r))
    const d1 = ok(M.mergeTables(d0, id(2), id(1)))
    t.eq([by(d1, 2).x, by(d1, 2).y], [12, 9], 'โต๊ะหลักที่ล็อกไม่ขยับ')
    t.eq(M.splitBlock(d1, [id(1), id(2)]), null, 'โต๊ะที่ล็อกอยู่ที่เดิมอยู่แล้ว = แยกได้')
    const d2 = { ...d1, items: d1.items.map(i => (i.id === id(1) ? { ...i, locked: true } : i)) }
    t.ok((M.splitBlock(d2, [id(1)]) ?? '').includes('ล็อก'), 'ล็อกหลังรวม = ต้องปลดก่อนแยก')
  })

  t.test('แยกโต๊ะหลังห้องเล็กลง: ตำแหน่งเดิมเกินระยะผัง = วางขอบห้อง (บันทึกผ่าน) ; ยังอยู่ในระยะ = กลับที่เดิมตรงๆ', () => {
    const wide = { ...doc([tb(1, 22, 5, 5), tb(2, 23, 35, 5)]), room: { w: 40, d: 20 } }
    const m = ok(M.mergeTables(wide, id(1), id(2)))
    const small = M.splitGroup({ ...m, room: { w: 10, d: 20 } }, id(1))
    t.eq([by(small, 2).x, by(small, 2).y], [10, 5])
    t.eq(S.normalizeLayout(small).errors, [])
    const mid = M.splitGroup({ ...m, room: { w: 20, d: 20 } }, id(1))
    t.eq(by(mid, 2).x, 35, 'นอกห้องแต่ไม่เกิน 20 ม. = ตำแหน่งเดิม')
  })

  t.test('รวมที่เลือก (ผังสถานที่): โต๊ะหลัก = ตามลำดับที่แตะ ; กลุ่มที่รวมอยู่แล้วไม่ถูกย้ายไปหาโต๊ะเดี่ยว ; ไม่ได้ = บอกเหตุผล', () => {
    const d0 = doc([tb(30, 30, 25, 15), tb(1, 22, 5, 5), tb(2, 23, 12, 9)])
    const g = ok(M.mergeTables(d0, id(1), id(2)))
    const r = M.mergeSelected(g, [id(1), id(30)])
    t.ok(!('error' in r), JSON.stringify(r))
    t.eq(r.baseId, id(1))
    t.eq([by(r.doc, 1).x, by(r.doc, 1).y, by(r.doc, 2).x, by(r.doc, 2).y], [by(g, 1).x, by(g, 1).y, by(g, 2).x, by(g, 2).y], 'กลุ่มเดิมอยู่ที่เดิม')
    t.eq(by(r.doc, 30).merge.code, 'C22,C23,C30')
    const r2 = M.mergeSelected(g, [id(30), id(1)])
    t.eq(r2.baseId, id(1), 'แตะโต๊ะเดี่ยวก่อน ก็ยังให้กลุ่มเดิมอยู่ที่เดิม')
    const solo = M.mergeSelected(d0, [id(2), id(1)])
    t.eq(solo.baseId, id(2), 'ไม่มีกลุ่ม = ตัวที่แตะก่อนอยู่ที่เดิม')
    const bad = M.mergeSelected(boxed(), [id(22), id(24)])
    t.ok('error' in bad && bad.error.includes('ชนโต๊ะ'), 'ไม่ได้ = ข้อความ (ปุ่มกดไม่ได้ + บอกเหตุผล)')
  })

  t.test('เปลี่ยนทรงโต๊ะหนึ่งตัวในกลุ่ม 3 ตัว = เฉพาะตัวนั้นหลุด ; กลุ่ม 2 ตัว = เลิกรวม', () => {
    const m = { g: id(1), ox: 1, oy: 1, orot: 0, code: 'x' }
    const three = S.syncMerges([tb(1, 1, 5, 5, { merge: m }), tb(2, 2, 7, 5, { merge: m }), tb(3, 3, 9, 5, { merge: m, shape: 'square' })])
    t.eq(three.map(i => i.merge?.code ?? null), ['C1,C2', 'C1,C2', null])
    const headChanged = S.syncMerges([tb(1, 1, 5, 5, { merge: m, shape: 'square' }), tb(2, 2, 7, 5, { merge: m }), tb(3, 3, 9, 5, { merge: m })])
    t.eq(headChanged.map(i => i.merge ? [i.merge.g, i.merge.code] : null), [null, [id(2), 'C2,C3'], [id(2), 'C2,C3']], 'โต๊ะหลักเปลี่ยนทรง = ตัวอื่นรวมกันต่อ')
  })

  t.test('รหัสรวมยาวเกิน (ชื่อโต๊ะมีอีโมจิ) = ตัดทีละตัวอักษรจริง ไม่ผ่าอีโมจิ (ฐานข้อมูลไม่ปฏิเสธ)', () => {
    const lone = /[\ud800-\udbff](?![\udc00-\udfff])|(?<![\ud800-\udbff])[\udc00-\udfff]/
    for (let pad = 50; pad <= 62; pad++) {
      const code = S.mergeCodeOf([{ code: 'A'.repeat(pad) }, { code: '😀😀😀😀😀😀😀😀' }])
      t.ok(!lone.test(code) && S.textLen(code) <= 60, `pad ${pad}: ${code.slice(-4)}`)
    }
    t.eq(S.textLen('😀C1'), 3)
  })

  t.test('ผังสถานที่: กด "ไม่ลบ"/"คืนเก้าอี้" = การรวมกลับมาเหมือนที่บันทึกไว้ (ไม่หลุดกลุ่ม ไม่เสียตำแหน่งเดิม)', async () => {
    const O = await t.load('components/seating/editor/ops.ts')
    const C = await t.load('lib/seatingChairs.ts')
    const sn = (n, x, y) => { const b = tb(n, 21 + n, x, y); return { ...b, seatno: C.defaultSeatNo(b, 1) } }
    const saved = S.normalizeLayout(ok(M.mergeTables(doc([sn(1, 5, 5), sn(2, 12, 9)]), id(1), id(2)))).doc
    t.ok(saved.items.every(i => i.seatno && i.merge), 'โต๊ะมีเลขที่นั่ง + รวมกัน')
    // ลบ C23 → C22 เหลือตัวเดียว หลุดกลุ่ม (เหมือน commit ของตัวแก้ผัง)
    const del = { ...saved, items: S.syncMerges(saved.items.filter(i => i.id !== id(2))) }
    t.ok(!('merge' in del.items[0]), 'ก่อนคืน: C22 หลุดกลุ่ม')
    const back = O.restoreFrom('tables', saved, del)
    t.eq(back.ids, [id(2)])
    const fixed = { ...back.next, items: S.syncMerges(back.next.items) }
    t.eq(O.layoutHash(fixed), O.layoutHash(saved), 'ไม่ลบ = ผังเท่ากับที่บันทึกไว้')
    // เปลี่ยน C23 เป็นโต๊ะเหลี่ยม → เลิกรวม → กด "คืนเก้าอี้"
    const sq = { ...saved, items: S.syncMerges(saved.items.map(i => (i.id === id(2) ? { ...i, shape: 'square' } : i))) }
    t.ok(sq.items.every(i => !('merge' in i)), 'ก่อนคืน: เลิกรวมทั้งคู่')
    const back2 = O.restoreFrom('chairs', saved, sq)
    const fixed2 = { ...back2.next, items: S.syncMerges(back2.next.items) }
    t.eq(O.layoutHash(fixed2), O.layoutHash(saved), 'คืนเก้าอี้ = ผังเท่ากับที่บันทึกไว้')
    // C22 ถูกย้ายเองหลังบันทึก = ไม่ไปแปะการรวมคืนให้
    const moved = { ...del, items: del.items.map(i => ({ ...i, x: 2 })) }
    const back3 = O.restoreFrom('tables', saved, moved)
    t.ok(!('merge' in back3.next.items.find(i => i.id === id(1))), 'ย้ายไปแล้ว = ไม่แปะคืน')
  })

  // ===== รอบแก้ที่ 2 (ตรวจทานรอบสอง 10/12/2569) =====
  /** ผังจริงแบบตาราง: โต๊ะกลม 1.8 ม. 10 ที่ ห่างกัน 3 ม. 5×4 = C1..C20 */
  const grid = (o = () => ({})) => doc(Array.from({ length: 20 }, (_, k) => {
    const c = k % 5, r = Math.floor(k / 5)
    return tb(k + 1, k + 1, 3 + 3 * c, 3 + 3 * r, o(k + 1))
  }))

  t.test('โต๊ะกลมหมุนองศาแปลกๆ (20°/45°) ในตาราง 3 ม. ยังรวมกับโต๊ะข้างๆ ได้ ไม่ว่าแตะตัวไหนก่อน', () => {
    for (const rot of [10, 20, 22.5, 45]) {
      const d0 = grid(() => ({ rot }))
      const a = ok(M.mergeTables(d0, id(7), id(8)))
      t.ok(by(a, 8).y === by(a, 7).y && by(a, 8).x > by(a, 7).x, `rot ${rot}: C8 ต่อทางขวาของ C7 (${by(a, 8).x},${by(a, 8).y})`)
      ok(M.mergeTables(d0, id(8), id(7)))
    }
    const one = grid(n => (n === 7 ? { rot: 20 } : {}))
    ok(M.mergeTables(one, id(7), id(8)))
  })

  t.test('ของในผังที่ห้ามทับ: อาสน์สงฆ์/ชุดรดน้ำ/โต๊ะของขวัญ/ต้นไม้/บ่อน้ำ = ไปอีกฝั่ง หรือไม่รวม + บอกชื่อ ; โซน/อาคาร/เต็นท์ = วางทับได้', () => {
    for (const [type, w, h] of [['monk-seats', 4, 1], ['water-pouring', 2, 1.2], ['gift', 1.8, 0.8], ['tree', 1.4, 1.4], ['water', 3, 2], ['money-gate', 4, 0.5]]) {
      const d0 = doc([tb(1, 1, 5, 5), tb(2, 2, 20, 5), { id: id(9), type, x: 8, y: 5, w, h, rot: 0 }])
      const r = ok(M.mergeTables(d0, id(1), id(2)))
      t.ok(by(r, 2).x < 5 || by(r, 2).y !== 5, `${type}: ไม่ทับ (${by(r, 2).x},${by(r, 2).y})`)
    }
    // ล้อมด้วยอาสน์สงฆ์ 4 ด้าน (โต๊ะเดิมไม่ได้เกยอยู่) = ไม่มีที่ต่อ
    const bar = (n, x, y, w, h) => ({ id: id(n), type: 'monk-seats', x, y, w, h, rot: 0 })
    const walled = doc([tb(1, 1, 5, 5), tb(2, 2, 20, 5), bar(91, 7.9, 5, 1, 12), bar(92, 2.1, 5, 1, 12), bar(93, 5, 7.9, 12, 1), bar(94, 5, 2.1, 12, 1)])
    const r = M.mergeTables(walled, id(1), id(2))
    t.ok('error' in r && r.error.includes('ชนอาสน์สงฆ์'), `ไม่มีชื่อ = ชื่อชนิดภาษาไทย (${'error' in r ? r.error : ''})`)
    for (const type of ['zone', 'building', 'tent', 'pavilion', 'lawn', 'room']) {
      const d0 = doc([tb(1, 1, 5, 5), tb(2, 2, 20, 5), { id: id(9), type, x: 10, y: 10, w: 20, h: 20, rot: 0 }])
      t.eq(by(ok(M.mergeTables(d0, id(1), id(2))), 2).y, 5, `${type} = วางทับได้`)
    }
  })

  t.test('เสา 0.5 ม. กลางช่องตาราง = ไม่นับว่าชน (เก้าอี้โต๊ะกลมเป็นวงกลม ไม่ใช่สี่เหลี่ยม)', () => {
    const d0 = grid()
    for (let c = 0; c < 4; c++) for (let r = 0; r < 3; r++) d0.items.push({ id: id(100 + c * 3 + r), type: 'pillar', x: 4.5 + 3 * c, y: 4.5 + 3 * r, w: 0.5, h: 0.5, rot: 0 })
    ok(M.mergeTables(d0, id(7), id(8)))
  })

  t.test('รวมที่เลือก [C7,C9,C8] (แถวติดกัน แตะสลับลำดับ) = ได้ และเรียงตามที่เห็น ; [C6,C8,C7] = C6,C7,C8 จากซ้ายไปขวา', () => {
    const r = M.mergeSelected(grid(), [id(7), id(9), id(8)])
    t.ok(!('error' in r), JSON.stringify(r))
    const row = doc([tb(6, 6, 6, 6), tb(8, 8, 12, 6), tb(7, 7, 9, 6)])
    const r2 = M.mergeSelected(row, [id(6), id(8), id(7)])
    t.ok(by(r2.doc, 6).x < by(r2.doc, 7).x && by(r2.doc, 7).x < by(r2.doc, 8).x, `เรียง C6 < C7 < C8 (${[6, 7, 8].map(n => by(r2.doc, n).x)})`)
  })

  t.test('กลุ่มที่มีแถวแล้ว ต่อแนวเดิมไม่ได้ = ต่อแนวตั้งฉาก (ตัว L / 2×2)', () => {
    let d = ok(M.mergeTables(grid(), id(7), id(8)))
    d = ok(M.mergeTables(d, id(7), id(12)))
    t.ok(by(d, 12).x === by(d, 7).x && by(d, 12).y > by(d, 7).y, `C12 ใต้ C7 (${by(d, 12).x},${by(d, 12).y})`)
    t.eq(by(d, 7).merge.code, 'C7,C8,C12')
  })

  t.test('ผังสถานที่: ลบโต๊ะหลักของกลุ่ม 3 ตัว แล้วกด "ไม่ลบ" = กลุ่มเดิมครบ ; กลุ่มเดิมรวมกับโต๊ะใหม่ไปแล้ว = โต๊ะที่คืนเป็นโต๊ะเดี่ยว', async () => {
    const O = await t.load('components/seating/editor/ops.ts')
    let s3 = ok(M.mergeTables(doc([tb(1, 22, 5, 5), tb(2, 23, 12, 9), tb(3, 24, 20, 3), tb(30, 30, 15, 15)]), id(1), id(2)))
    s3 = S.normalizeLayout(ok(M.mergeTables(s3, id(1), id(3)))).doc
    const del = { ...s3, items: S.syncMerges(s3.items.filter(i => i.id !== id(1))) }
    t.eq(del.items.filter(i => i.merge).map(i => i.merge.code), ['C23,C24', 'C23,C24'], 'ก่อนคืน: เหลือกลุ่มใหม่ C23,C24')
    const back = O.restoreFrom('tables', s3, del)
    t.eq(O.layoutHash({ ...back.next, items: S.syncMerges(back.next.items) }), O.layoutHash(s3), 'ไม่ลบ = กลุ่มเดิม C22,C23,C24')
    // C22,C23 บันทึกแล้ว → ลบ C23 → รวม C22 กับ C30 → กด "ไม่ลบ" C23
    const s2 = S.normalizeLayout(ok(M.mergeTables(doc([tb(1, 22, 5, 5), tb(2, 23, 12, 9), tb(30, 30, 5, 12)]), id(1), id(2)))).doc
    const gone = { ...s2, items: S.syncMerges(s2.items.filter(i => i.id !== id(2))) }
    const re = ok(M.mergeTables(gone, id(1), id(30)))
    const back2 = O.restoreFrom('tables', s2, re)
    const fin = S.syncMerges(back2.next.items)
    t.ok(!('merge' in fin.find(i => i.id === id(2))), 'C23 ที่คืนมา = โต๊ะเดี่ยว (ไม่แทรกเข้ากลุ่ม C22,C30)')
    t.eq(fin.find(i => i.id === id(30)).merge.code, 'C22,C30', 'กลุ่มใหม่ไม่เปลี่ยน')
  })

  t.test('ผัง 3D: โต๊ะในกลุ่มถูกลากไปไกล = ต่างคนต่างป้ายเดิม (ไม่มีป้ายรวมลอยข้างโต๊ะอื่น)', async () => {
    const S3 = await t.load('lib/seatingMap3d.ts')
    const m = ok(M.mergeTables(doc([tb(1, 22, 5, 5), tb(2, 23, 12, 9)]), id(1), id(2)))
    t.eq(S3.normalizeItems({ items: m.items, mode: 'staff' })[0].mcode, 'C22,C23', 'ติดกัน = ป้ายเดียว')
    const far = m.items.map(i => (i.id === id(2) ? { ...i, x: 25, y: 15 } : i))
    t.ok(S3.normalizeItems({ items: far, mode: 'staff' }).every(i => i.mcode === undefined), 'ลากไปไกล = ป้ายของตัวเอง')
  })

  t.test('ต่อสาย: ปุ่มแยกที่ผังสถานที่ตรวจล็อกทั้งกลุ่ม ; บันทึกแล้วแต่ฐานข้อมูลทิ้งการรวม (ตรวจซ้ำ) = สำเร็จ + เตือน fix-20', () => {
    const pp = t.readText('components/seating/editor/PropertiesPanel.tsx')
    t.ok(/const block = splitBlock\(doc, mergeGroupOf\(doc\.items, tables\[0\]\.id\)\.map\(t => t\.id\)\)/.test(pp))
    const vc = t.readText('components/seating/venues/VenueEditorClient.tsx')
    t.ok(/layoutHash\(noMerge\(fresh\.layout\)\) === layoutHash\(noMerge\(doc\)\)\) \{\s+setVenue\(fresh\)\s+setMergeWarn\(true\)/.test(vc))
  })

  t.test('เกยของเดิมอยู่แล้ว (แถวข้างทางเดินบ่าวสาว / ชิดผนัง / โต๊ะหลักบนเวที) = ต่อได้ ไม่เกยมากกว่าเดิม ; ข้ามทางเดิน = ไม่วางทับทางเดิน', () => {
    const aisle = { id: id(80), type: 'aisle', x: 10, y: 15, w: 1.5, h: 20, rot: 0 }
    const room = { w: 20, d: 30 }
    const col = { ...doc([tb(3, 3, 8, 6), tb(9, 9, 8, 9), tb(4, 4, 12, 6), tb(2, 2, 5, 6), tb(8, 8, 5, 9), aisle]), room }
    const r = ok(M.mergeTables(col, id(3), id(9)))
    t.eq([by(r, 9).x, by(r, 9).y], [8, 8.68], 'แถวข้างทางเดิน (เกย 9 ซม.) ต่อแนวตั้งได้')
    const across = M.mergeTables(col, id(3), id(4))
    if (!('error' in across)) t.ok(Math.abs(by(across.doc, 4).x - 10) >= 1.99, `ข้ามทางเดิน = ไม่วางบนทางเดิน (${by(across.doc, 4).x})`)
    const wall = doc([tb(1, 1, 5, 1.45), tb(2, 2, 8, 1.45), { id: id(81), type: 'wall', x: 15, y: 0.05, w: 30, h: 0.1, rot: 0 }])
    ok(M.mergeTables(wall, id(1), id(2)))
    const stage = { id: id(82), type: 'stage', x: 15, y: 3, w: 12, h: 4, rot: 0 }
    const head = (n, x) => tb(n, n, x, 3, { shape: 'rect', w: 2.4, h: 0.9, seats: 4, role: 'head' })
    const s1 = ok(M.mergeTables(doc([head(1, 12), head(2, 18), stage]), id(1), id(2)))
    t.eq([by(s1, 2).x, by(s1, 2).y], [14.4, 3], 'โต๊ะหลักบนเวทีต่อกันบนเวทีได้')
  })

  t.test('2×2 และโต๊ะใต้กลางแถว ในตาราง 3 ม. (ต่อข้างโต๊ะตัวไหนก็ได้ในกลุ่ม) ; กลุ่มแนวตั้ง + โต๊ะไกล = ต่อแนวเดิม', () => {
    let d = ok(M.mergeTables(grid(), id(7), id(8)))
    d = ok(M.mergeTables(d, id(7), id(12)))
    d = ok(M.mergeTables(d, id(7), id(13)))
    t.eq([by(d, 13).x, by(d, 13).y], [8.68, 8.68], 'C13 เติมมุม 2×2')
    const all4 = M.mergeSelected(grid(), [id(7), id(8), id(12), id(13)])
    t.ok(!('error' in all4), 'เลือก 4 ตัวแล้วรวมทีเดียวได้')
    let row = ok(M.mergeTables(grid(), id(7), id(8)))
    row = ok(M.mergeTables(row, id(7), id(9)))
    row = ok(M.mergeTables(row, id(8), id(13)))
    t.eq([by(row, 13).x, by(row, 13).y], [8.68, 8.68], 'C13 ใต้ C8 (กลางแถว)')
  })

  t.test('ผังสถานที่: "คืนเก้าอี้" โต๊ะที่อยู่ในกลุ่มที่รวมเพิ่มหลังบันทึก = คงอยู่ในกลุ่ม ; "ไม่ลบ" โต๊ะหลัก + โต๊ะในกลุ่มถูกเลื่อนนิดหน่อย = กลับเป็นกลุ่มเดิมครบ', async () => {
    const O = await t.load('components/seating/editor/ops.ts')
    const C = await t.load('lib/seatingChairs.ts')
    const sn = (n, code, x, y, seats = 10) => { const b = tb(n, code, x, y, { seats }); return { ...b, seatno: C.defaultSeatNo(b, 1) } }
    const saved = S.normalizeLayout(ok(M.mergeTables(doc([sn(1, 22, 5, 5), sn(2, 23, 12, 9), sn(30, 30, 20, 15)]), id(1), id(2)))).doc
    const grown = ok(M.mergeTables(saved, id(1), id(30)))
    const fewer = { ...grown, items: S.syncMerges(grown.items.map(i => (i.id === id(2) ? { ...i, seats: 8, seatno: C.defaultSeatNo({ ...i, seats: 8 }, 1) } : i))) }
    t.eq(fewer.items.find(i => i.id === id(2)).merge.code, 'C22,C23,C30', 'ก่อนคืน: C23 อยู่ในกลุ่ม 3 ตัว')
    const back = O.restoreFrom('chairs', saved, fewer)
    t.eq(back.ids, [id(2)])
    const fin = S.syncMerges(back.next.items)
    const c23 = fin.find(i => i.id === id(2))
    t.eq([c23.seats, c23.merge && c23.merge.code], [10, 'C22,C23,C30'], 'คืนเก้าอี้ 10 ที่ + ยังอยู่ในกลุ่ม')
    t.eq([c23.x, c23.y], [fewer.items.find(i => i.id === id(2)).x, fewer.items.find(i => i.id === id(2)).y], 'ตำแหน่งในกลุ่มไม่เปลี่ยน')
    // กลุ่ม 3 ตัว: ลบ C22 (โต๊ะหลัก) + เลื่อน C24 ไป 0.5 ม. → "ไม่ลบ"
    let s3 = ok(M.mergeTables(doc([tb(1, 22, 5, 5), tb(2, 23, 12, 9), tb(3, 24, 20, 3)]), id(1), id(2)))
    s3 = S.normalizeLayout(ok(M.mergeTables(s3, id(1), id(3)))).doc
    const del = { ...s3, items: S.syncMerges(s3.items.filter(i => i.id !== id(1)).map(i => (i.id === id(3) ? { ...i, x: i.x + 0.5 } : i))) }
    t.eq(del.items.find(i => i.id === id(3)).merge.code, 'C23,C24', 'ก่อนคืน: C24 ยังรวมกับ C23')
    const fin2 = S.syncMerges(O.restoreFrom('tables', s3, del).next.items)
    t.eq(fin2.map(i => i.merge && i.merge.code), ['C22,C23,C24', 'C22,C23,C24', 'C22,C23,C24'], 'กลับเป็นกลุ่มเดิมครบ 3 ตัว')
  })

  // ===== รอบแก้ที่ 4 (ตรวจหลังขึ้นระบบ 10/12/2569) =====
  t.test('กลุ่มตัว L / 2×2: แตะลำดับไหนก็ต่อครบได้ (ไม่ใช้แนวทแยง) ; 2×2 + ตัวที่ 5 ; เลือก 3×2 รวมทีเดียว', () => {
    const at = (d, n) => [by(d, n).x, by(d, n).y]
    for (const order of [[8, 13, 12], [8, 12, 13], [12, 13, 8], [12, 8, 13]]) {
      let d = grid()
      for (const n of order) d = ok(M.mergeTables(d, id(7), id(n)))
      t.eq([at(d, 8), at(d, 12), at(d, 13)], [[8.68, 6], [6, 8.68], [8.68, 8.68]], `ลำดับ ${order}`)
    }
    let q = grid()
    for (const n of [8, 12, 13]) q = ok(M.mergeTables(q, id(7), id(n)))
    t.eq(at(ok(M.mergeTables(q, id(7), id(9))), 9), [11.36, 6], '2×2 + C9 = ต่อขวาแถวบน')
    const six = M.mergeSelected(grid(), [id(7), id(8), id(9), id(12), id(13), id(14)])
    t.ok(!('error' in six), `3×2 รวมได้ (${'error' in six ? six.error : ''})`)
    // ที่โล่ง: 2×2 + โต๊ะไกล = ไม่ต่อแนวทแยง
    const open = doc([tb(7, 7, 6, 6), tb(8, 8, 9, 6), tb(12, 12, 6, 9), tb(13, 13, 9, 9), tb(9, 9, 25, 15)])
    let o2 = open
    for (const n of [8, 12, 13]) o2 = ok(M.mergeTables(o2, id(7), id(n)))
    const p9 = at(ok(M.mergeTables(o2, id(7), id(9))), 9)
    t.ok([6, 8.68, 11.36, 3.32].includes(p9[0]) && [6, 8.68, 11.36, 3.32].includes(p9[1]), `ต่อตามแนวตาราง (${p9})`)
  })

  t.test('รวมที่เลือก: โต๊ะไม่สลับที่กัน (แถวบนยังแถวบน แถวล่างยังแถวล่าง)', () => {
    const r = M.mergeSelected(grid(), [id(7), id(8), id(9), id(12), id(13)])
    t.ok(!('error' in r), JSON.stringify(r))
    const at = n => [by(r.doc, n).x, by(r.doc, n).y]
    t.eq([at(8), at(9), at(12), at(13)], [[8.68, 6], [11.36, 6], [6, 8.68], [8.68, 8.68]])
  })

  t.test('โต๊ะ VIP บนเวที (ใกล้ปลายเวที) = โต๊ะที่ต่ออยู่บนเวทีด้วย ไม่ลงไปพื้น ; มุมห้อง = ไม่ปฏิเสธผิด', () => {
    const stage = (x, y) => ({ id: id(70), type: 'stage', x, y, w: 6, h: 3, rot: 0 })
    for (const from of [[20, 8], [25, 1.5], [16.6, 1.5]]) {
      const r = ok(M.mergeTables(doc([tb(1, 1, 13.4, 1.5), tb(2, 2, from[0], from[1]), stage(15, 1.5)]), id(1), id(2)))
      t.eq([by(r, 2).x, by(r, 2).y], [16.08, 1.5], `V2 จาก ${from} อยู่บนเวที`)
    }
    const corner = { ...doc([tb(1, 1, 1.4, 1.5), tb(2, 2, 15, 10), tb(3, 3, 1.5, 4.9), tb(4, 4, 4.6, 4.9), tb(5, 5, 7.7, 4.9), tb(6, 6, 7.7, 1.5), stage(3, 1.5)]), room: { w: 20, d: 15 } }
    const c = ok(M.mergeTables(corner, id(1), id(2)))
    t.eq([by(c, 2).x, by(c, 2).y], [4.08, 1.5], 'มุมห้อง: ต่อบนเวที')
    // โต๊ะเดิมไม่ได้อยู่บนเวที = เวทีเป็นของที่ห้ามทับเหมือนเดิม
    const off = ok(M.mergeTables(doc([tb(1, 1, 15, 6), tb(2, 2, 15, 12), stage(15, 1.5)]), id(1), id(2)))
    t.ok(by(off, 2).y > 6, 'โต๊ะบนพื้นไม่ขึ้นไปบนเวที')
  })

  t.test('ผังสถานที่: "ไม่ลบ" แล้วกลุ่มเดิมมีโต๊ะใหม่มาต่อแทน = โต๊ะที่คืนกลับที่ก่อนรวม (ไม่ซ้อนกัน) ; "คืนเก้าอี้" โต๊ะที่แยกออกหลังบันทึก = คงที่ปัจจุบัน', async () => {
    const O = await t.load('components/seating/editor/ops.ts')
    const C = await t.load('lib/seatingChairs.ts')
    const saved = S.normalizeLayout(ok(M.mergeTables(doc([tb(1, 22, 5, 5), tb(2, 23, 15, 5), tb(30, 30, 20, 9)]), id(1), id(2)))).doc
    const gone = { ...saved, items: S.syncMerges(saved.items.filter(i => i.id !== id(2))) }
    const re = ok(M.mergeTables(gone, id(1), id(30)))
    t.eq([by(re, 30).x, by(re, 30).y], [by(saved, 2).x, by(saved, 2).y], 'C30 ไปอยู่ที่เดิมของ C23')
    const fin = S.syncMerges(O.restoreFrom('tables', saved, re).next.items)
    const c23 = fin.find(i => i.id === id(2))
    t.eq([c23.x, c23.y, 'merge' in c23], [15, 5, false], 'C23 กลับที่ก่อนรวม เป็นโต๊ะเดี่ยว')
    // คืนเก้าอี้: แยก C23 ออก (กลับที่เดิม) + เปลี่ยนเก้าอี้ C23 + รวม C22 กับ C24
    const sn = (n, code, x, y, seats = 10) => { const b = tb(n, code, x, y, { seats }); return { ...b, seatno: C.defaultSeatNo(b, 1) } }
    const sv = S.normalizeLayout(ok(M.mergeTables(doc([sn(1, 22, 5, 5), sn(2, 23, 15, 5), sn(3, 24, 20, 15)]), id(1), id(2)))).doc
    let ed = M.splitGroup(sv, id(1))
    ed = ok(M.mergeTables(ed, id(1), id(3)))
    ed = { ...ed, items: S.syncMerges(ed.items.map(i => (i.id === id(2) ? { ...i, seats: 8, seatno: C.defaultSeatNo({ ...i, seats: 8 }, 1) } : i))) }
    const back = O.restoreFrom('chairs', sv, ed)
    const f2 = S.syncMerges(back.next.items)
    const b23 = f2.find(i => i.id === id(2))
    t.eq([b23.seats, b23.x, b23.y, 'merge' in b23], [10, 15, 5, false], 'คืน 10 ที่ คงที่ปัจจุบัน ไม่รวมกลับ')
    t.eq(f2.find(i => i.id === id(3)).merge.code, 'C22,C24', 'กลุ่มใหม่ไม่เปลี่ยน')
  })

  // ===== รอบแก้ที่ 5 (ตรวจหลังขึ้นระบบรอบ 2 — 10/12/2569) =====
  t.test('โต๊ะ VIP หัวทางเดินบ่าวสาว = ต่อข้างๆ ไม่วางลงกลางทางเดิน ; ป้าย/ต้นไม้ใต้โต๊ะ ไม่ใช่เวที', () => {
    const hall = items => ({ ...doc(items), room: { w: 20, d: 30 } })
    const stage = { id: id(70), type: 'stage', x: 10, y: 1.5, w: 12, h: 3, rot: 0 }
    const aisle = { id: id(71), type: 'aisle', x: 10, y: 16.5, w: 1.5, h: 27, rot: 0 }
    for (const from of [[14, 4.8], [5.5, 5], [10, 12]]) {
      const r = ok(M.mergeTables(hall([tb(1, 1, 10, 4.8), tb(2, 2, from[0], from[1]), stage, aisle]), id(1), id(2)))
      t.ok(Math.abs(by(r, 2).x - 10) > 2, `V2 จาก ${from} ไม่อยู่บนทางเดิน (${by(r, 2).x},${by(r, 2).y})`)
    }
    const head = (n, x, y) => tb(n, n, x, y, { shape: 'rect', w: 2.4, h: 0.9, seats: 4, role: 'head' })
    ok(M.mergeTables(hall([head(1, 10, 4.8), head(2, 15, 8), stage, aisle]), id(1), id(2)))
    const full = { ...aisle, y: 15, h: 30 }
    ok(M.mergeTables(hall([head(1, 10, 1.5), head(2, 15, 8), stage, full]), id(1), id(2)))
    for (const type of ['sign', 'podium', 'tree']) {
      const g = grid()
      g.items.push({ id: id(72), type, x: 6, y: 6, w: 1.2, h: 0.4, rot: 0 })
      t.eq([by(ok(M.mergeTables(g, id(7), id(8))), 8).x], [8.68], `${type} ใต้ C7 ไม่บล็อก`)
    }
  })

  t.test('เวทีสองชิ้นต่อกัน = พื้นเดียวกัน (ต่อโต๊ะข้ามรอยต่อได้)', () => {
    const A = { id: id(70), type: 'stage', x: 12, y: 1.5, w: 6, h: 3, rot: 0 }
    const B = { id: id(71), type: 'stage', x: 18, y: 1.5, w: 6, h: 3, rot: 0 }
    const r = ok(M.mergeTables(doc([tb(1, 1, 15, 1.5), tb(2, 2, 20, 9), A, B]), id(1), id(2)))
    t.eq([by(r, 2).x, by(r, 2).y], [17.68, 1.5], 'VIP กลางรอยต่อ + ตัวที่สองบนเวที')
    const head = (n, x) => tb(n, n, x, 1.5, { shape: 'rect', w: 2.4, h: 0.9, seats: 4, role: 'head' })
    const m = M.mergeSelected(doc([head(1, 12), head(2, 14.4), head(3, 16.8), A, B]), [id(1), id(2), id(3)])
    t.ok(!('error' in m), `โต๊ะหลัก 3 ตัวบนเวทีสองชิ้น (${'error' in m ? m.error : ''})`)
  })

  t.test('โต๊ะกลมหมุน 15° ในตาราง 3.5 ม.: ตัว L / 2×2 ตรง ไม่เบี้ยว', () => {
    const P = 3.5
    const g = doc(Array.from({ length: 20 }, (_, k) => tb(k + 1, k + 1, 3 + P * (k % 5), 3 + P * Math.floor(k / 5), { rot: 15 })))
    let d = ok(M.mergeTables(g, id(8), id(7)))
    d = ok(M.mergeTables(d, id(8), id(12)))
    t.eq(by(d, 12).x, by(d, 7).x, `C12 ตรงใต้ C7 (${by(d, 12).x} vs ${by(d, 7).x})`)
    d = ok(M.mergeTables(d, id(8), id(13)))
    t.eq(by(d, 13).x, by(d, 8).x, 'C13 ตรงใต้ C8')
  })

  t.test('ผังสลับฟันปลา: รวม 4 ตัวรูปข้าวหลามตัด = ตัวล่างอยู่ใต้กลาง ไม่ปฏิเสธผิด', () => {
    for (const [dx, dy] of [[5, 2.5], [4.5, 2.25]]) {
      const items = []
      let n = 0
      for (let r = 0; r < 5; r++) for (let c = 0; c < 6; c++) { n++; items.push(tb(n, n, 3 + c * dx + (r % 2) * dx / 2, 3 + r * dy)) }
      const d0 = { ...doc(items), room: { w: 40, d: 20 } }
      const top = items[1 * 6 + 2]
      const L = items[2 * 6 + 2]
      const R = items[2 * 6 + 3]
      const bot = items[3 * 6 + 2]
      const r = M.mergeSelected(d0, [top.id, L.id, R.id, bot.id])
      t.ok(!('error' in r), `${dx}×${dy}: รวมได้ (${'error' in r ? r.error : ''})`)
      if (!('error' in r)) {
        const b = r.doc.items.find(i => i.id === bot.id)
        t.near(b.x, top.x, 0.01, `${dx}×${dy}: ตัวล่างตรงกลาง (${b.x},${b.y})`)
      }
    }
  })

  t.test('โต๊ะไกลอยู่หลังแถว = ต่อแถวเดิม (ไม่ต่อเป็นตัว T) ; ตาราง 4 ม. ตัวที่อยู่ใต้ = ตัว L', () => {
    const row = ok(M.mergeTables(ok(M.mergeTables({ ...doc([tb(1, 1, 10, 4), tb(2, 2, 13, 4), tb(3, 3, 16, 4), tb(9, 9, 12, 14)]), room: { w: 30, d: 25 } }, id(1), id(2))), id(1), id(3)))
    t.eq(by(ok(M.mergeTables(row, id(1), id(9))), 9).y, 4, 'ต่อแถว')
    const P = 4
    const g = doc(Array.from({ length: 20 }, (_, k) => tb(k + 1, k + 1, 3 + P * (k % 5), 3 + P * Math.floor(k / 5))))
    const d = ok(M.mergeTables(ok(M.mergeTables(g, id(7), id(8))), id(7), id(13)))
    t.eq([by(d, 13).x, by(d, 13).y], [by(d, 8).x, by(d, 8).y + 2.68], 'C13 ใต้ C8 (ตัว L)')
  })

  t.test('ผังสถานที่: "ไม่ลบ" โต๊ะหลักที่ถูกแทนที่ = ไปที่ว่างใกล้สุด ไม่ซ้อน ; "คืนเก้าอี้" โต๊ะหลักที่แยกออก (ไม่ขยับ) = คงแยก', async () => {
    const O = await t.load('components/seating/editor/ops.ts')
    const C = await t.load('lib/seatingChairs.ts')
    const saved = S.normalizeLayout(ok(M.mergeTables(doc([tb(1, 22, 5, 5), tb(2, 23, 9, 5), tb(30, 30, 2, 5)]), id(1), id(2)))).doc
    const gone = { ...saved, items: S.syncMerges(saved.items.filter(i => i.id !== id(1))) }
    const re = ok(M.mergeTables(gone, id(2), id(30)))
    const fin = S.syncMerges(O.restoreFrom('tables', saved, re).next.items)
    const a = fin.find(i => i.id === id(1))
    const others = fin.filter(i => i.id !== id(1))
    t.ok(others.every(o => Math.hypot(o.x - a.x, o.y - a.y) > 2.6), `C22 ไม่ซ้อนโต๊ะอื่น (${a.x},${a.y})`)
    const sn = (n, code, x, y) => { const b = tb(n, code, x, y); return { ...b, seatno: C.defaultSeatNo(b, 1) } }
    let s3 = ok(M.mergeTables(doc([sn(1, 22, 5, 5), sn(2, 23, 12, 9), sn(3, 24, 20, 3)]), id(1), id(2)))
    s3 = S.normalizeLayout(ok(M.mergeTables(s3, id(1), id(3)))).doc
    let ed = M.splitTables(s3, [id(1)])
    ed = { ...ed, items: S.syncMerges(ed.items.map(i => (i.id === id(1) ? { ...i, seats: 8, seatno: C.defaultSeatNo({ ...i, seats: 8 }, 1) } : i))) }
    t.ok(!('merge' in ed.items.find(i => i.id === id(1))), 'ก่อนคืน: C22 แยกแล้ว')
    const f2 = S.syncMerges(O.restoreFrom('chairs', s3, ed).next.items)
    t.eq([f2.find(i => i.id === id(1)).seats, 'merge' in f2.find(i => i.id === id(1))], [10, false], 'คืน 10 ที่ คงแยก')
    t.eq(f2.find(i => i.id === id(2)).merge.code, 'C23,C24', 'C23,C24 ยังรวมกันเหมือนเดิม')
  })

  // ===== รอบแก้ที่ 6 (เทียบกับรุ่นก่อน dc23416 — 10/12/2569) =====
  const padR = it => it.w / 2 + 0.75
  const noStack = (items, label) => {
    const ts = items.filter(i => i.type === 'table')
    for (let i = 0; i < ts.length; i++) for (let j = i + 1; j < ts.length; j++) {
      const d = Math.hypot(ts[i].x - ts[j].x, ts[i].y - ts[j].y)
      t.ok(d > 1.6, `${label}: C${ts[i].num} กับ C${ts[j].num} ไม่ซ้อนกัน (${d.toFixed(2)})`)
    }
  }
  const head = (n, x, y) => tb(n, n, x, y, { shape: 'rect', w: 2.4, h: 0.9, seats: 6, role: 'head' })

  t.test('เวที + บันได/ทางเดินหน้าเวทีที่วาดเป็นเวที: โต๊ะหลักที่ยื่นเลยขอบเวทีหลัก ต่อได้ ; โต๊ะคร่อมรอยต่อ ไม่ยื่นตกหน้าเวที', () => {
    const main = { id: id(70), type: 'stage', x: 15, y: 1.75, w: 10, h: 3.5, rot: 0 }
    const steps = { id: id(71), type: 'stage', x: 15, y: 4, w: 3, h: 1, rot: 0 }
    for (const y of [2.7, 2.9]) {
      const r = ok(M.mergeTables(doc([head(1, 15, y), head(2, 15, 12), main, steps]), id(1), id(2)))
      t.eq([by(r, 2).y], [y], `H1 y=${y}: H2 ต่อบนเวทีแถวเดียวกัน`)
    }
    const row = doc([head(1, 15, 2.9), head(2, 12.6, 2.9), head(3, 17.4, 2.9), main, steps])
    const m = M.mergeSelected(row, [id(1), id(2), id(3)])
    t.ok(!('error' in m), `แถวโต๊ะหลักที่ชิดกันอยู่แล้ว รวมได้ (${'error' in m ? m.error : ''})`)
    if (!('error' in m)) t.eq(m.doc.items.filter(i => i.type === 'table').map(i => [i.x, i.y]), [[15, 2.9], [12.6, 2.9], [17.4, 2.9]], 'ไม่ขยับ')
    ok(M.mergeTables(doc([tb(1, 1, 15, 2.4), tb(2, 2, 15, 12), main, steps]), id(1), id(2)))
    const A = { id: id(72), type: 'stage', x: 12.5, y: 2.5, w: 5, h: 5, rot: 0 }
    const B = { id: id(73), type: 'stage', x: 17.5, y: 2.5, w: 5, h: 5, rot: 0 }
    const back = { id: id(74), type: 'backdrop', x: 15, y: 0.2, w: 4, h: 0.4, rot: 0 }
    const r = M.mergeTables(doc([tb(1, 1, 14.6, 1.8), tb(2, 2, 14.6, 14), A, B, back]), id(1), id(2))
    if (!('error' in r)) t.ok(by(r.doc, 2).y + 1.34 <= 5.06, `โต๊ะคร่อมรอยต่อ: ตัวที่ต่อไม่ยื่นตกหน้าเวที (${by(r.doc, 2).x},${by(r.doc, 2).y})`)
  })

  t.test('อาสน์สงฆ์/ฟลอร์/เวทีวงดนตรี/จุดไหว้ผู้ใหญ่ = พื้นยก (เหมือนผัง 3D): โต๊ะบนนั้นต่อบนนั้น', () => {
    const monk = { id: id(70), type: 'monk-seats', x: 10, y: 2, w: 9, h: 1.4, rot: 0 }
    const mt = (n, x) => tb(n, n, x, 2, { shape: 'rect', w: 1.6, h: 0.9, seats: 2 })
    const m = M.mergeSelected(doc([mt(1, 7), mt(2, 8.6), mt(3, 10.2), monk]), [id(1), id(2), id(3)])
    t.ok(!('error' in m), 'อาสน์สงฆ์ รวมได้')
    if (!('error' in m)) t.eq(m.doc.items.filter(i => i.type === 'table').map(i => i.x), [7, 8.6, 10.2], 'โต๊ะที่ชิดกันอยู่แล้ว ไม่ขยับ')
    const floor = { id: id(71), type: 'dance-floor', x: 15, y: 5, w: 8, h: 4, rot: 0 }
    const stage = { id: id(72), type: 'stage', x: 15, y: 1.5, w: 8, h: 3, rot: 0 }
    t.eq(by(ok(M.mergeTables(doc([head(1, 13.8, 5), head(2, 22, 9), floor, stage]), id(1), id(2))), 2).y, 5, 'ฟลอร์: H2 ต่อบนฟลอร์')
    const band = { id: id(73), type: 'band', x: 25, y: 3, w: 6, h: 4, rot: 0 }
    const r = ok(M.mergeTables(doc([tb(1, 1, 24, 3), tb(2, 2, 20, 10), band]), id(1), id(2)))
    t.ok([21.32, 26.68].includes(by(r, 2).x) && by(r, 2).y === 3, `เวทีวงดนตรี: C2 ต่อข้าง C1 บนเวที (${by(r, 2).x},${by(r, 2).y})`)
  })

  t.test('ตาราง 4–4.5 ม.: แตะ 2×2 / L ได้รูป ; รวมที่เลือก 3×2 ได้บล็อก 3×2 (แถวไม่สลับ)', () => {
    const g = (P, size = 1.8, seats = 10) => doc(Array.from({ length: 20 }, (_, k) => tb(k + 1, k + 1, 3 + P * (k % 5), 3 + P * Math.floor(k / 5), { w: size, h: size, seats })))
    let d = g(4.5)
    for (const n of [8, 12, 13]) d = ok(M.mergeTables(d, id(7), id(n)))
    t.eq([by(d, 8).x, by(d, 8).y, by(d, 12).x, by(d, 12).y, by(d, 13).x, by(d, 13).y], [10.18, 7.5, 7.5, 10.18, 10.18, 10.18], '2×2 แตะ')
    d = ok(M.mergeTables(ok(M.mergeTables(g(4, 1.6, 8), id(7), id(8))), id(7), id(12)))
    t.eq([by(d, 12).x, by(d, 12).y], [7, 9.48], 'L โต๊ะ 1.6 ม. ตาราง 4 ม.')
    const s = M.mergeSelected(g(4.5), [id(7), id(8), id(9), id(12), id(13), id(14)])
    t.ok(!('error' in s), 'รวม 3×2 ได้')
    if (!('error' in s)) {
      const top = [7, 8, 9].map(n => by(s.doc, n).y)
      const bot = [12, 13, 14].map(n => by(s.doc, n).y)
      t.eq([...new Set(top)].length + [...new Set(bot)].length, 2, `แถวบน ${top} / แถวล่าง ${bot}`)
      t.ok(bot[0] > top[0], 'แถวล่างอยู่ล่าง')
    }
  })

  t.test('"คืนเก้าอี้" หลังเปลี่ยนทรงโต๊ะในกลุ่ม 3 ตัว = กลับเข้ากลุ่มเหมือนที่บันทึกไว้', async () => {
    const O = await t.load('components/seating/editor/ops.ts')
    const C = await t.load('lib/seatingChairs.ts')
    const sn = (n, x, y) => { const b = tb(n, n, x, y); return { ...b, seatno: C.defaultSeatNo(b, 1) } }
    let s3 = ok(M.mergeTables(doc([sn(1, 5, 5), sn(2, 8, 5), sn(3, 11, 5), sn(4, 5, 9), sn(5, 8, 9)]), id(1), id(2)))
    s3 = S.normalizeLayout(ok(M.mergeTables(s3, id(1), id(3)))).doc
    for (const n of [1, 2, 3]) {
      const ed = { ...s3, items: S.syncMerges(s3.items.map(i => (i.id === id(n) ? { ...i, shape: 'square', seatno: C.defaultSeatNo({ ...i, shape: 'square' }, 1) } : i))) }
      t.ok(!('merge' in ed.items.find(i => i.id === id(n))), `C${n} ทรงใหม่หลุดกลุ่ม`)
      const fin = S.syncMerges(O.restoreFrom('chairs', s3, ed).next.items)
      t.eq([1, 2, 3].map(k => fin.find(i => i.id === id(k)).merge?.code), ['C1,C2,C3', 'C1,C2,C3', 'C1,C2,C3'], `เปลี่ยนทรง C${n} แล้วคืน = กลุ่มเดิม`)
    }
  })

  t.test('"ไม่ลบ": โต๊ะบนเวทีคืนบนเวที ; คืน 2 ตัวพร้อมกันไม่ซ้อน ; ที่เดิมชิดทางเดิน/โต๊ะข้างๆ นิดเดียว = คืนที่เดิม', async () => {
    const O = await t.load('components/seating/editor/ops.ts')
    const restore = (saved, cur) => S.syncMerges(O.restoreFrom('tables', saved, cur).next.items)
    const drop = (d, ns) => ({ ...d, items: S.syncMerges(d.items.filter(i => !ns.includes(i.num))) })
    // เวที
    const stage = { id: id(70), type: 'stage', x: 15, y: 2, w: 10, h: 3, rot: 0 }
    const sv = S.normalizeLayout(ok(M.mergeTables(doc([head(1, 12.5, 2), head(2, 15.5, 2), head(3, 19, 2), tb(4, 4, 8, 7), tb(5, 5, 14, 7), stage]), id(1), id(2)))).doc
    const f1 = restore(sv, ok(M.mergeTables(drop(sv, [1]), id(2), id(3))))
    const h1 = f1.find(i => i.id === id(1))
    t.ok(h1.y >= 0.5 && h1.y <= 3.5 && h1.x >= 10 && h1.x <= 20, `H1 คืนบนเวที (${h1.x},${h1.y})`)
    noStack(f1, 'เวที')
    // คืน 2 ตัวพร้อมกัน (ตาราง 2.8 ม. โต๊ะ 2.0 ม.)
    const g = { ...doc(Array.from({ length: 24 }, (_, k) => tb(k + 1, k + 1, 3 + 2.8 * (k % 6), 7 + 2.8 * Math.floor(k / 6), { w: 2, h: 2, seats: 12 }))), room: { w: 22, d: 22 } }
    let s2 = ok(M.mergeTables(g, id(2), id(1)))
    s2 = S.normalizeLayout(ok(M.mergeTables(s2, id(2), id(3)))).doc
    const f2 = restore(s2, ok(M.mergeTables(drop(s2, [1, 2]), id(3), id(4))))
    noStack(f2, 'คืน 2 ตัว')
    // ที่เดิมเกยทางเดินนิดเดียว
    const aisle = { id: id(71), type: 'aisle', x: 2, y: 10, w: 1.5, h: 20, rot: 0 }
    const hall = items => ({ ...doc(items), room: { w: 24, d: 20 } })
    const sa = S.normalizeLayout(ok(M.mergeTables(hall([tb(1, 1, 4, 4), tb(2, 2, 7, 4), tb(3, 3, 4, 7), tb(4, 4, 7, 7), aisle]), id(1), id(2)))).doc
    const f3 = restore(sa, ok(M.mergeTables(drop(sa, [1]), id(2), id(3))))
    const c1 = f3.find(i => i.id === id(1))
    noStack(f3, 'ทางเดิน')
    t.ok(Math.hypot(c1.x - 4, c1.y - 4) < 3, `C1 คืนใกล้ที่เดิม (${c1.x},${c1.y})`)
  })
}
