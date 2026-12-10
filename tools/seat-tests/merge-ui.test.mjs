// ===== รวมโต๊ะ / แยกโต๊ะ: หน้าจอ (แท็บผังภาพรวมงาน + ผังสถานที่ + ผัง 3D) — supabase-fix-20 (10/12/2569) =====
// บอส: "เพิ่มปุ่มรวมโต๊ะด้วย โดยคลิกที่โต๊ะที่จะรวม ... หมายเลขโต๊ะก็จะขึ้นว่า c22,c23 แล้วสามารถกดแยกโต๊ะได้อีกครั้ง
//   แล้วเมนูผังสถานที่ก็ต้องเปลี่ยนไปตามนี้ด้วย" — ข้อมูลสมมติทั้งหมด ไม่แตะเน็ต/ฐานข้อมูล
import { createRequire } from 'node:module'
import path from 'node:path'
import { installTsxHooks } from './lib/tsx-hooks.mjs'

installTsxHooks()

export default async function (t) {
  const C = await t.load('lib/seatingChairs.ts')
  const M = await t.load('lib/seatingMerge.ts')
  const id = n => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`
  const tb = (n, num, x, o = {}) => ({ id: id(n), type: 'table', x, y: 5, w: 1.8, h: 1.8, rot: 0, shape: 'round', role: 'guest', prefix: 'C', num, seats: 4, ...o })
  const doc0 = { v: 1, room: { w: 30, d: 20 }, grid: 0.5, view_rot: 0, bg: null, items: [tb(1, 22, 5), tb(2, 23, 12), tb(3, 24, 20)] }
  const merged = M.mergeTables(doc0, id(1), id(2)).doc

  t.test('ผัง 3D: กลุ่มที่รวม = ป้ายเดียว "C22,C23" กลางกลุ่ม (โต๊ะหลัก) ; โต๊ะอื่นในกลุ่มไม่มีป้าย ; หน้าแขก/โต๊ะเดี่ยวเหมือนเดิม', async () => {
    const S3 = await t.load('lib/seatingMap3d.ts')
    const items = S3.normalizeItems({ items: merged.items, mode: 'staff' })
    const a = items.find(i => i.id === id(1)), b = items.find(i => i.id === id(2)), c = items.find(i => i.id === id(3))
    t.eq([a.mcode, b.mcode, 'mcode' in c], ['C22,C23', '', false])
    t.eq([a.code, b.code], ['C22', 'C23'], 'รหัสจริงของแต่ละโต๊ะไม่เปลี่ยน')
    t.near(a.mx, (a.x + b.x) / 2, 1e-9, 'ป้ายกลางกลุ่ม')
    const src = t.readText('lib/seatingMap3d.ts')
    t.ok(/else if \(code && !isHl && it\.mcode !== ''\) LABELS\.push\(\{ i: it\.i, text: it\.mcode \|\| code, kind: 'code', x: it\.mx \?\? it\.x, y: it\.my \?\? it\.y/.test(src), 'ป้ายรหัสใช้ mcode/mx/my')
    const plain = S3.normalizeItems({ items: doc0.items, mode: 'staff' })
    t.ok(plain.every(i => !('mcode' in i)), 'ไม่ได้รวม = ไม่มี mcode')
    // โต๊ะหลักเป็นโต๊ะบ่าวสาว (ไม่มีป้ายรหัส) = ป้ายรวมไปอยู่ที่โต๊ะที่มีป้าย ; ไม่มีสักตัว = ต่างคนต่างป้ายเดิม
    const R = (n, x, o) => tb(n, n, x, { shape: 'rect', w: 2.4, h: 0.9, ...o })
    const hd = M.mergeTables({ ...doc0, items: [R(5, 5, { role: 'head', name: 'บ่าวสาว', num: undefined, prefix: undefined }), R(6, 12)] }, id(5), id(6)).doc
    const hi = S3.normalizeItems({ items: hd.items, mode: 'staff' })
    t.eq([hi[0].mcode, hi[1].mcode], [undefined, hd.items[1].merge.code], 'ป้ายรวมอยู่ที่โต๊ะ C6')
    const sc = S3.buildScene3d ? null : null
    void sc
  })

  t.test('การ์ดโต๊ะ: หัว "โต๊ะ C22,C23" + ปุ่มเลือกดูแต่ละโต๊ะ + รวมโต๊ะเพิ่ม/แยกโต๊ะ ; โต๊ะเดี่ยว = "รวมโต๊ะ" ; งานล็อก = ไม่มีปุ่ม', async () => {
    const req = createRequire(path.join(t.repo, 'package.json'))
    const React = req('react')
    const { renderToStaticMarkup } = req('react-dom/server')
    const h = React.createElement
    const { PickCard } = await t.load('components/seating/guests/TablePicker.tsx')
    const { tableInfoOf } = await t.load('components/seating/guests/TableButton.tsx')
    const T = { ...merged.items[1], seatno: C.defaultSeatNo(merged.items[1], 1) }
    const info = tableInfoOf({ ...merged, items: [merged.items[0], T, merged.items[2]] }).byId.get(id(2))
    const text = html => html.replace(/<!-- -->/g, '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ')
    const base = {
      sel: { tableId: id(2), chair: null }, t: info, fill: 1, seated: 1, need: 0, seats: { list: [], chairs: new Map() }, item: T,
      movingIds: new Set(), current: false, locked: false, kts: true, listAll: true, addMode: true,
      onTable() {}, onAssign() {}, onChair() {}, onRemove() {}, onMove() {}, onClose() {},
    }
    const group = { code: 'C22,C23', members: [{ id: id(1), code: 'C22', seated: 3, seats: 4 }, { id: id(2), code: 'C23', seated: 1, seats: 4 }], seated: 4, seats: 8 }
    const g = text(renderToStaticMarkup(h(PickCard, { ...base, group, onMergeStart() {}, onSplit() {} })))
    t.ok(g.includes('โต๊ะ C22,C23'), `หัวการ์ด = รหัสรวม (${g.slice(0, 120)})`)
    t.ok(g.includes('รวม 2 โต๊ะ · ใช้ 4/8 ที่นั่ง'), 'รวมทั้งกลุ่ม')
    t.ok(/C22 3\/4/.test(g) && /C23 1\/4/.test(g), 'ปุ่มแต่ละโต๊ะ')
    t.ok(g.includes('รวมโต๊ะเพิ่ม') && g.includes('แยกโต๊ะ'), 'ปุ่มรวมเพิ่ม/แยก')
    t.ok(g.includes('เพิ่มแขกเข้าโต๊ะนี้'), 'ปุ่มเพิ่มแขกยังอยู่')
    const solo = text(renderToStaticMarkup(h(PickCard, { ...base, onMergeStart() {} })))
    t.ok(solo.includes('รวมโต๊ะ') && !solo.includes('แยกโต๊ะ') && !solo.includes('รวมโต๊ะเพิ่ม'), 'โต๊ะเดี่ยว = "รวมโต๊ะ"')
    const lock = text(renderToStaticMarkup(h(PickCard, { ...base, locked: true, group, onMergeStart() {}, onSplit() {} })))
    t.ok(!lock.includes('แยกโต๊ะ') && !/รวมโต๊ะ(?!\S)/.test(lock.replace('โต๊ะ C22,C23', '')), 'งานล็อก = ไม่มีปุ่ม')
  })

  t.test('การ์ดจำนวนคน: กลุ่มที่รวม = 1 โต๊ะ (คนรวม) รหัสรวม + กรอบทุกโต๊ะในกลุ่ม', async () => {
    const { tableSizeGroups } = await t.load('components/seating/guests/TablePicker.tsx')
    const T = (i, code) => ({ id: i, code })
    const list = [T('a', 'C22'), T('b', 'C23'), T('c', 'C24')]
    const fills = new Map([['a', { fill: 3 }], ['b', { fill: 4 }], ['c', { fill: 7 }]])
    const mg = { code: 'C22,C23', ids: ['a', 'b'] }
    const g = tableSizeGroups(list, fills, new Map([['a', mg], ['b', mg]]))
    t.eq(g.map(x => [x.n, x.tables.map(y => [y.code, y.ids ?? null])]), [[7, [['C22,C23', ['a', 'b']], ['C24', null]]]])
    t.eq(tableSizeGroups(list, fills).map(x => x.n), [3, 4, 7], 'ไม่ส่งกลุ่ม = เหมือนเดิม')
  })

  t.test('ต่อสาย: แท็บผังภาพรวมงาน → useMergeTables ; โหมดรวม (แตะโต๊ะ = รวม, เสร็จ) ; ผังสถานที่ (รวมที่เลือก/แยก/กรอบ/เตือน fix-20)', () => {
    const lt = t.readText('components/seating/editor/LayoutTab.tsx')
    t.ok(/const \{ onMerge, onSplit \} = useMergeTables\(setToast\)/.test(lt) && /onMerge=\{onMerge\}/.test(lt) && /onSplit=\{id => void onSplit\(id\)\}/.test(lt), 'LayoutTab ส่ง onMerge/onSplit')
    const tp = t.readText('components/seating/guests/TablePicker.tsx')
    t.ok(/if \(mergeBase\) \{ void mergeWith\(hit\.tableId\); return \}/.test(tp), 'ผัง: แตะโต๊ะ/เก้าอี้ในโหมดรวม = รวม')
    t.ok(/if \(mergeBase\) \{ if \(tableId\) void mergeWith\(tableId\); return \}/.test(tp), 'รายการ: แตะโต๊ะในโหมดรวม = รวม')
    t.ok(/const dry = mergeTables\(layout, mergeBase, addId\)\s+if \('error' in dry\) \{ setMergeMsg\(dry\.error\); return \}/.test(tp), 'รวมไม่ได้ (ทรง/ล็อก/ชนโต๊ะอื่น) = บอกในแถบ ไม่บันทึก')
    t.ok(/if \(mergeBusy\.current\) \{ setMergeMsg\('กำลังบันทึกโต๊ะที่แตะก่อนหน้า/.test(tp), 'แตะระหว่างบันทึก = บอก (ไม่เงียบ)')
    t.ok(/if \(r === 'stop'\) endMerge\(\)/.test(tp), 'ฐานข้อมูลยังไม่รองรับ = ออกจากโหมดรวม')
    t.ok(/const boxIds = mergeBase \? mergeOf\.get\(mergeBase\)\?\.ids \?\? \[mergeBase\]/.test(tp), 'โหมดรวม = กรอบรอบกลุ่ม')
    const um = t.readText('components/seating/editor/useMergeTables.ts')
    t.ok(/seat_save_layout/.test(um) && /p_unassign_removed: false/.test(um), 'บันทึกด้วย seat_save_layout')
    t.ok(/if \(ok === false\) \{[\s\S]{0,200}const back = await save\(before, saved\.rev\)/.test(um), 'ฐานข้อมูลยังไม่รองรับ = คืนตำแหน่งเดิม')
    t.ok(/e\.layout_rev !== rev\) return null/.test(um), 'มีคนแก้ต่อ = ไม่สรุปว่าไม่รองรับ')
    t.ok(/if \(ok === null\) \{[\s\S]{0,300}ตรวจไม่ได้ว่าฐานข้อมูลเก็บการรวมไว้[\s\S]{0,200}return 'stop'/.test(um), 'ตรวจไม่ได้ = บอกตรงๆ ไม่ขึ้นว่าสำเร็จ')
    t.ok(/async function onSplit[\s\S]{0,200}if \(busy\.current\)/.test(um) && /async function onMerge[\s\S]{0,200}if \(busy\.current\) return 'busy'/.test(um), 'รวม/แยกทีละครั้ง (กันกดซ้ำ)')
    t.ok(/const block = splitBlock\(ev\.layout/.test(um), 'แยกโต๊ะที่ล็อก = บอกก่อน')
    const pp = t.readText('components/seating/editor/PropertiesPanel.tsx')
    t.ok(/function MergeSelected/.test(pp) && /รวมโต๊ะที่เลือก/.test(pp) && /disabled=\{mixed \|\| !!err\}/.test(pp) && /mergeSelected\(doc, sel\)/.test(pp), 'ผังสถานที่: รวมโต๊ะที่เลือก (ตามลำดับที่แตะ ; ทรงต่าง/ชน/ล็อก = กดไม่ได้ + เหตุผล)')
    t.ok(/function MergePanel/.test(pp) && /splitGroup\(doc, item\.id\)/.test(pp) && /splitTables\(doc, \[item\.id\]\)/.test(pp), 'ผังสถานที่: แยกโต๊ะ / แยกโต๊ะนี้ออก')
    t.ok(/<MergeFrame /.test(t.readText('components/seating/editor/EditorCanvas.tsx')), 'ผังสถานที่: กรอบ + ป้ายรหัสรวม')
    t.ok(/const mItems = syncMerges\(d1\.items\)/.test(t.readText('components/seating/editor/useEditorState.ts')), 'ทุก commit ทำกลุ่มให้ถูกต้อง')
    t.ok(/setMergeWarn\(mergeGroups\(doc\.items\)\.size > 0 && mergeGroups\(v\.layout\.items\)\.size === 0\)/.test(t.readText('components/seating/venues/VenueEditorClient.tsx')), 'ผังสถานที่: ฐานข้อมูลทิ้งการรวม = เตือนให้รัน fix-20')
    t.ok(/delete copy\.merge/.test(t.readText('components/seating/editor/ops.ts')), 'ทำซ้ำโต๊ะ = โต๊ะเดี่ยว')
  })
}
