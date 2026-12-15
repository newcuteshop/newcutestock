// ===== แท็บวางแผนงาน › ของที่ต้องเตรียม (UI ส่วนที่ 2) — กลุ่ม/นับที่เตรียมแล้ว/จำนวน/ฟอร์ม/รายการเริ่มต้น/เอกสารพิมพ์/หน้าจอ =====
// ไม่แตะเน็ต/ฐานข้อมูล — ชื่อสมมติทั้งหมด
import { createRequire } from 'node:module'
import path from 'node:path'
import { installTsxHooks } from './lib/tsx-hooks.mjs'

installTsxHooks()

export default async function (t) {
  const C = await t.load('components/seating/plan/contract.ts')
  const M = await t.load('components/seating/plan/kit/kitModel.ts')
  const Doc = await t.load('components/seating/plan/kit/KitDoc.tsx')
  const Panel = await t.load('components/seating/plan/kit/KitPanel.tsx')

  const req = createRequire(path.join(t.repo, 'package.json'))
  const React = req('react')
  const { renderToStaticMarkup } = req('react-dom/server')
  const text = html => html.replace(/<!-- -->/g, '').replace(/<[^>]+>/g, ' ').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/\s+/g, ' ')

  const item = (id, o = {}) => ({
    id, grp: 'other', name: `ของทดสอบ ${id}`, qty: null, prepared: false, note: null, sort: 10, seed_key: null,
    updated_at: '2026-12-01T00:00:00Z', ...o,
  })
  const event = { id: 'e1', name1: 'ทดสอบ ก', name2: 'ทดสอบ ข', event_date: '2027-06-01', archived: false, purged_at: null, status: 'active', schedule: [] }
  const items = [
    item('a', { grp: 'emergency', sort: 20, name: 'พลาสเตอร์ทดสอบ', prepared: true }),
    item('b', { grp: 'ceremony', sort: 10, name: 'พานทดสอบ', qty: 2 }),
    item('c', { grp: 'emergency', sort: 10, name: 'ยาทดสอบ' }),
    item('d', { grp: 'emergency', sort: 20, name: 'เข็มด้ายทดสอบ', note: 'สีขาว' }),
    item('e', { grp: 'other', sort: 10, name: 'ร่มทดสอบ', prepared: true }),
  ]
  const ids = rows => rows.map(r => r.id)

  t.test('นับที่เตรียมแล้ว (ทั้งหมด / ต่อกลุ่ม) + เรียงกลุ่ม → sort → ลำดับเดิม', () => {
    t.eq(M.kitProgress(items), { prepared: 2, total: 5, percent: 40 })
    t.eq(M.kitProgress([]), { prepared: 0, total: 0, percent: null })
    t.eq(M.kitProgress([item('x'), item('y'), item('z', { prepared: true })]).percent, 33, 'ปัดลง (floor) แบบเดียวกับเช็คลิสต์')
    t.eq(ids(M.sortKit(items)), ['b', 'c', 'a', 'd', 'e'])
    const g = M.groupKit(items, 'all')
    t.eq(g.map(x => [x.grp, x.label, ids(x.items), x.prepared, x.total]), [
      ['ceremony', 'ของในพิธี', ['b'], 0, 1],
      ['emergency', 'ชุดฉุกเฉิน', ['c', 'a', 'd'], 1, 3],
      ['other', 'อื่นๆ', ['e'], 1, 1],
    ])
    t.eq(M.kitGroupIds(items, 'emergency'), ['c', 'a', 'd'], 'ชุดสำหรับ wplan_reorder = ทั้งกลุ่ม')
  })

  t.test('ตัวกรอง: ยังไม่ได้เตรียม / เตรียมแล้ว — นับของกลุ่มไม่เปลี่ยนตามตัวกรอง', () => {
    const todo = M.groupKit(items, 'todo')
    t.eq(todo.map(x => [x.grp, ids(x.items), x.prepared, x.total]), [['ceremony', ['b'], 0, 1], ['emergency', ['c', 'd'], 1, 3]])
    t.eq(M.groupKit(items, 'done').map(x => ids(x.items)), [['a'], ['e']])
    t.eq(M.KIT_FILTERS.map(f => M.KIT_FILTER_LABEL[f]), ['ทั้งหมด', 'ยังไม่ได้เตรียม', 'เตรียมแล้ว'])
    t.eq(M.kitDocGroups(items, true).flatMap(x => ids(x.items)), ['b', 'c', 'd'])
  })

  t.test('จำนวน: ว่าง = ไม่ระบุ ; เลขไทย/คอมมาได้ ; 1..9999 จำนวนเต็ม', () => {
    t.eq(M.parseKitQty(''), { value: null, error: null })
    t.eq(M.parseKitQty(' ๑๒ '), { value: 12, error: null })
    t.eq(M.parseKitQty('1,000'), { value: 1000, error: null })
    t.eq(M.parseKitQty('9999').value, 9999)
    t.ok(M.parseKitQty('0').error !== null && M.parseKitQty('10000').error !== null, 'นอกช่วง')
    t.ok(M.parseKitQty('1.5').error !== null && M.parseKitQty('สอง').error !== null && M.parseKitQty('-1').error !== null)
    t.eq([M.kitQtyText(null), M.kitQtyText(2), M.kitQtyText(1200)], ['', '× 2', '× 1,200'])
  })

  t.test('ฟอร์ม: ตรวจ + สร้าง (client_id) + แก้เฉพาะช่องที่เปลี่ยน ; ติ๊กเตรียม = ส่งเฉพาะ prepared', () => {
    const d = M.kitDraft(null, 'beauty')
    t.eq(d, { grp: 'beauty', name: '', qty: '', prepared: false, note: '' })
    t.eq(M.kitDraftError(d), 'กรุณาใส่ชื่อของที่ต้องเตรียม')
    t.ok(/ไม่เกิน 120/.test(M.kitDraftError({ ...d, name: 'ก'.repeat(121) })))
    t.ok(/จำนวน/.test(M.kitDraftError({ ...d, name: 'x', qty: 'abc' })))
    t.ok(/หมายเหตุ/.test(M.kitDraftError({ ...d, name: 'x', note: 'ข'.repeat(301) })))
    t.eq(M.kitDraftError({ ...d, name: 'ลิปทดสอบ', qty: '2' }), null)
    t.eq(M.kitCreateInput({ ...d, name: ' ลิปทดสอบ ', qty: '๒', note: ' ' }, 'cid'), {
      client_id: 'cid', grp: 'beauty', name: 'ลิปทดสอบ', qty: 2, prepared: false, note: null,
    })
    const it = item('k1', { grp: 'beauty', name: 'ลิปทดสอบ', qty: 2, note: 'สีชมพู' })
    const head = { id: 'k1', updated_at: '2026-12-01T00:00:00Z' }
    t.eq(M.kitDraft(it).qty, '2')
    t.eq(M.kitUpdateInput(it, M.kitDraft(it)), null)
    t.eq(M.kitUpdateInput(it, { ...M.kitDraft(it), qty: '', grp: 'attire' }), { ...head, grp: 'attire', qty: null })
    t.eq(M.kitUpdateInput(it, { ...M.kitDraft(it), prepared: true, note: '' }), { ...head, prepared: true, note: null })
    t.eq(M.kitPreparedInput(it, true), { ...head, prepared: true })
  })

  t.test('รายการเริ่มต้น: ผ่าน wplan_import kind kit เมื่อกดเท่านั้น (29 รายการ มี seed_key)', () => {
    const s = M.kitSeedInput('cid-kit')
    t.eq([s.client_id, s.kind, s.dry_run, s.create_categories, s.create_vendors], ['cid-kit', 'kit', false, false, false])
    t.eq(s.rows.length, 29)
    t.eq(s.rows.length, C.PLAN_DEFAULT_KIT.length)
    t.ok(s.rows.every(r => r.seed_key && r.prepared === false && C.PLAN_KIT_GROUPS.includes(r.grp)))
    const src = t.readText('components/seating/plan/kit/KitPanel.tsx')
    t.ok(!/useEffect/.test(src), 'ไม่เพิ่มรายการเริ่มต้นเองตอนเปิดแท็บ')
    t.ok(/kitSeedInput\(seedClientId\.current\)/.test(src))
  })

  t.test('เอกสารพิมพ์ A4: หัวกลุ่ม (เตรียม/ทั้งหมด) + ✓ เฉพาะที่เตรียมแล้ว ; เฉพาะที่ยังไม่ได้เตรียม', () => {
    const at = new Date('2026-12-15T03:00:00Z')
    const html = renderToStaticMarkup(React.createElement(Doc.default, { event, items, onlyTodo: false, printedAt: at }))
    const s = text(html)
    t.ok(s.includes('ของที่ต้องเตรียม') && s.includes('ทดสอบ ก & ทดสอบ ข'))
    t.ok(s.includes('เตรียมแล้ว 2 จาก 5 รายการ (40%)'))
    t.ok(s.includes('ชุดฉุกเฉิน (1/3)') && s.includes('ของในพิธี (0/1)'))
    t.ok(s.indexOf('ของในพิธี') < s.indexOf('ชุดฉุกเฉิน'), 'ลำดับกลุ่มตามที่กำหนด')
    t.eq((html.match(/✓/g) || []).length, 2)
    t.ok(s.includes('สีขาว'))
    const todo = text(renderToStaticMarkup(React.createElement(Doc.default, { event, items, onlyTodo: true, printedAt: at })))
    t.ok(!todo.includes('พลาสเตอร์ทดสอบ') && !todo.includes('ร่มทดสอบ') && todo.includes('ยาทดสอบ'))
    t.ok(!todo.includes('อื่นๆ ('), 'กลุ่มที่เตรียมครบแล้วไม่ขึ้น')
    const allDone = text(renderToStaticMarkup(React.createElement(Doc.default, { event, items: [item('z', { prepared: true })], onlyTodo: true, printedAt: at })))
    t.ok(allDone.includes('เตรียมครบทุกรายการแล้ว'))
  })

  const bundle = (o = {}) => ({
    event_id: 'e1', access: C.parsePlanAccess({ view: 'all', can_money: true, can_edit: true }), book: C.parsePlanBook({}),
    categories: [], tasks: [], vendors: [], payments: [], timeline: [], kit: [],
    summary: C.parsePlanSummary({ today: '2026-12-15', tasks: {}, vendors: {} }), today: '2026-12-15', server_now: '', ...o,
  })
  const props = (data, locked = false) => ({
    event, data, locked,
    run: async () => ({ ok: false, error: 'x', hint: null, conflict: false, missing: false, answered: true }),
    reload: async () => {}, notify() {}, openCategories() {}, openImport() {}, openHistory() {},
  })

  t.test('หน้าจอ: ว่าง = ปุ่มเพิ่มรายการเริ่มต้น (29) ; มีรายการ = เตรียมแล้ว X / Y + แถบ + กลุ่ม ; ล็อก = ติ๊กไม่ได้', () => {
    const e = text(renderToStaticMarkup(React.createElement(Panel.default, props(bundle()))))
    t.ok(e.includes('ยังไม่มีรายการของที่ต้องเตรียม') && e.includes('เพิ่มรายการเริ่มต้น (29 รายการ)') && e.includes('นำเข้าจากชีต'))
    const html = renderToStaticMarkup(React.createElement(Panel.default, props(bundle({ kit: items }))))
    const s = text(html)
    t.ok(s.includes('เตรียมแล้ว 2 / 5 (40%)'), s.slice(0, 300))
    t.ok(s.includes('ของในพิธี') && s.includes('ชุดฉุกเฉิน') && !s.includes('แต่งหน้าทำผม'), 'เฉพาะกลุ่มที่มีของ')
    t.ok(s.includes('× 2'))
    t.eq((html.match(/type="checkbox"/g) || []).length, 5)
    t.eq((html.match(/role="progressbar"/g) || []).length, 4, 'แถบรวม + 3 กลุ่ม')
    t.eq((html.match(/<input type="checkbox"[^>]*checked=""/g) || []).length, 2, 'ติ๊กตามที่เตรียมแล้ว')
    const locked = renderToStaticMarkup(React.createElement(Panel.default, props(bundle({ kit: items }), true)))
    const boxes = locked.match(/<input type="checkbox"[^>]*>/g) || []
    t.ok(boxes.length === 5 && boxes.every(b => /disabled=""/.test(b)))
  })
}
