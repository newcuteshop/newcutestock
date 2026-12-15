// ===== แท็บวางแผนงาน › เช็คลิสต์ (UI ส่วนที่ 2) — ตัวกรอง/จัดกลุ่ม/ฟอร์ม/เลื่อนลำดับ/รายการเริ่มต้น/เอกสารพิมพ์/หน้าจอ =====
// ไม่แตะเน็ต/ฐานข้อมูล — ชื่อสมมติทั้งหมด ; เรนเดอร์ด้วย react-dom/server (ไม่มีเบราว์เซอร์)
import { createRequire } from 'node:module'
import fs from 'node:fs'
import path from 'node:path'
import { installTsxHooks } from './lib/tsx-hooks.mjs'

installTsxHooks()

const PART2_DIRS = ['components/seating/plan/checklist', 'components/seating/plan/timetable', 'components/seating/plan/kit']

export default async function (t) {
  const C = await t.load('components/seating/plan/contract.ts')
  const M = await t.load('components/seating/plan/checklist/checklistModel.ts')
  const L = await t.load('components/seating/plan/checklist/listUtil.ts')
  const Doc = await t.load('components/seating/plan/checklist/ChecklistDoc.tsx')
  const Panel = await t.load('components/seating/plan/checklist/ChecklistPanel.tsx')

  const req = createRequire(path.join(t.repo, 'package.json'))
  const React = req('react')
  const { renderToStaticMarkup } = req('react-dom/server')
  const text = html => html.replace(/<!-- -->/g, '').replace(/<[^>]+>/g, ' ').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/\s+/g, ' ')

  const task = (id, o = {}) => ({
    id, period: 'm1', title: `งานทดสอบ ${id}`, category_id: null, owner: 'both', owner_other: null, due_date: null,
    due: '2027-05-01', overdue: false, status: 'todo', note: null, sort: 10, seed_key: null, done_at: null,
    updated_at: '2026-12-01T00:00:00Z', updated_by_name: null, ...o,
  })
  const event = { id: 'e1', name1: 'ทดสอบ ก', name2: 'ทดสอบ ข', event_date: '2027-06-01', archived: false, purged_at: null, status: 'active', schedule: [] }
  const ALL = M.CHECKLIST_QUERY_ALL
  const ids = rows => rows.map(r => r.id)

  const tasks = [
    task('a', { period: 'm1', sort: 20 }),
    task('b', { period: 'm12', sort: 10 }),
    task('c', { period: 'm1', sort: 10 }),
    task('d', { period: 'm1', sort: 20 }),
    task('e', { period: 'after', sort: 10, status: 'done' }),
    task('f', { period: 'm1', sort: 30, status: 'skip' }),
    task('g', { period: 'w2', sort: 10, overdue: true, status: 'doing', owner: 'groom', category_id: 'cat1' }),
    task('h', { period: 'w2', sort: 20, overdue: true, status: 'done' }),
  ]

  t.test('เรียงตามช่วงเวลา → sort → ลำดับเดิม ; จัดกลุ่มเฉพาะช่วงที่มีงาน', () => {
    t.eq(ids(M.sortTasks(tasks)), ['b', 'c', 'a', 'd', 'f', 'g', 'h', 'e'], 'sort เท่ากัน (a, d) คงลำดับเดิม')
    const g = M.groupTasks(tasks, ALL)
    t.eq(g.map(x => x.period), ['m12', 'm1', 'w2', 'after'])
    t.eq(g.map(x => x.label), ['ล่วงหน้า 12 เดือนขึ้นไป', 'ล่วงหน้า 1 เดือน', 'ล่วงหน้า 2 สัปดาห์', 'หลังงาน'])
    t.eq([ids(g[1].tasks), g[1].all], [['c', 'a', 'd', 'f'], 4])
    t.eq(M.periodTaskIds(tasks, 'm1'), ['c', 'a', 'd', 'f'], 'ชุดสำหรับ wplan_reorder = ครบทั้งช่วง')
    t.eq(M.periodTaskIds(tasks, 'm8'), [])
  })

  t.test('ตัวกรอง: สถานะ / ผู้รับผิดชอบ / หมวด (ไม่ระบุหมวด) — กลุ่มบอกจำนวนทั้งช่วงไว้ด้วย', () => {
    const shown = q => ids(M.groupTasks(tasks, { ...ALL, ...q }).flatMap(x => x.tasks))
    t.eq(shown({ status: 'open' }), ['b', 'c', 'a', 'd', 'g'], 'ยังไม่เสร็จ = ยังไม่เริ่ม + กำลังทำ (ไม่รวมไม่จำเป็น)')
    t.eq(shown({ status: 'overdue' }), ['g'], 'เลยกำหนด = ยังไม่เสร็จ และ overdue (งานที่เสร็จแล้วไม่นับ)')
    t.eq(shown({ status: 'done' }), ['h', 'e'])
    t.eq(shown({ owner: 'groom' }), ['g'])
    t.eq(shown({ category: 'cat1' }), ['g'])
    t.eq(shown({ category: 'none' }).includes('g'), false)
    t.eq(shown({ category: 'none' }).length, 7)
    const w2 = M.groupTasks(tasks, { ...ALL, status: 'done' }).find(x => x.period === 'w2')
    t.eq([w2.tasks.length, w2.all], [1, 2])
    t.eq([M.checklistQueryActive(ALL), M.checklistQueryActive({ ...ALL, owner: 'bride' })], [false, true])
    t.eq(M.CHECKLIST_STATUS_FILTERS.map(f => M.CHECKLIST_STATUS_FILTER_LABEL[f]), ['ทั้งหมด', 'ยังไม่เสร็จ', 'เลยกำหนด', 'เสร็จแล้ว'])
  })

  t.test('ติ๊กเสร็จ / ป้ายผู้รับผิดชอบ / ความคืบหน้าจาก summary ของเซิร์ฟเวอร์', () => {
    t.eq(['todo', 'doing', 'skip', 'done'].map(M.toggledStatus), ['done', 'done', 'done', 'todo'])
    t.eq(M.taskStatusInput(task('x'), 'done'), { id: 'x', updated_at: '2026-12-01T00:00:00Z', status: 'done' }, 'ส่งเฉพาะ status + เวอร์ชัน')
    t.eq(M.taskOwnerText({ owner: 'other', owner_other: '  คุณป้าทดสอบ ' }), 'คุณป้าทดสอบ')
    t.eq(M.taskOwnerText({ owner: 'other', owner_other: null }), 'อื่นๆ')
    t.eq([M.taskOwnerText({ owner: 'groom' }), M.taskOwnerText({ owner: 'bride' }), M.taskOwnerText({ owner: 'both' })], ['เจ้าบ่าว', 'เจ้าสาว', 'ทั้งคู่'])
    const summary = C.parsePlanSummary({
      today: '2026-12-15',
      tasks: { total: 4, done: 1, skip: 1, countable: 3, percent: 33, by_period: [{ period: 'm1', total: 4, done: 1, skip: 1, countable: 3, overdue: 2, percent: 33 }] },
      vendors: {},
    })
    t.eq(M.periodProgress(summary, 'm1'), { period: 'm1', total: 4, done: 1, skip: 1, countable: 3, overdue: 2, percent: 33 })
    t.eq(M.periodProgress(summary, 'w2'), { period: 'w2', total: 0, done: 0, skip: 0, countable: 0, overdue: 0, percent: null }, 'ไม่มีแถว = ศูนย์ ไม่ใช่ error')
    t.eq(M.periodProgress(null, 'm1').percent, null)
    t.eq(M.periodDueKey('2027-03-31', 'm1'), '2027-02-28', 'สิ้นเดือนแบบ Postgres')
    t.eq(M.periodDueKey('2027-12-11', 'after'), '2027-12-25')
    t.eq(M.periodDueKey('ไม่ใช่วันที่', 'm1'), '')
  })

  t.test('ฟอร์ม: ค่าเริ่มต้น + ตรวจก่อนส่ง (นับตัวอักษรแบบ char_length)', () => {
    const d = M.taskDraft(null, 'm6', 'cat1')
    t.eq(d, { title: '', period: 'm6', category_id: 'cat1', owner: 'both', owner_other: '', auto_due: true, due_date: '', status: 'todo', note: '' })
    t.eq(M.taskDraftError(d), 'กรุณาใส่สิ่งที่ต้องทำ')
    t.eq(M.taskDraftError({ ...d, title: 'ก'.repeat(200) }), null)
    t.ok(/ไม่เกิน 200/.test(M.taskDraftError({ ...d, title: 'ก'.repeat(201) })), 'ยาวเกิน 200')
    t.ok(/ไม่เกิน 200/.test(M.taskDraftError({ ...d, title: 'ก่'.repeat(101) })), 'วรรณยุกต์นับเป็นตัวอักษร (202 ตัว)')
    t.eq(M.taskDraftError({ ...d, title: 'x', owner: 'other', owner_other: '  ' }), 'กรุณาใส่ชื่อผู้รับผิดชอบ')
    t.ok(/วันครบกำหนด/.test(M.taskDraftError({ ...d, title: 'x', auto_due: false, due_date: '2027-02-30' })), 'วันที่ไม่มีจริง')
    t.eq(M.taskDraftError({ ...d, title: 'x', auto_due: false, due_date: '2027-02-28' }), null)
    t.ok(/หมายเหตุ/.test(M.taskDraftError({ ...d, title: 'x', note: 'ข'.repeat(1001) })), 'หมายเหตุเกิน 1000')
  })

  t.test('สร้างใหม่ = client_id + ทุกช่อง (ตัดช่องว่าง, ว่าง = null, owner_other เฉพาะ "อื่นๆ", วันอัตโนมัติ = null)', () => {
    const d = { ...M.taskDraft(null, 'm6', 'cat1'), title: '  จองช่างภาพทดสอบ  ', owner: 'groom', owner_other: 'ไม่ส่ง', note: '   ' }
    t.eq(M.taskCreateInput(d, 'cid-1'), {
      client_id: 'cid-1', period: 'm6', title: 'จองช่างภาพทดสอบ', category_id: 'cat1', owner: 'groom', owner_other: null,
      due_date: null, status: 'todo', note: null,
    })
    const d2 = { ...d, owner: 'other', owner_other: ' น้าทดสอบ ', auto_due: false, due_date: '2027-01-15', note: ' โน้ต ' }
    const p = M.taskCreateInput(d2, 'cid-2')
    t.eq([p.owner, p.owner_other, p.due_date, p.note], ['other', 'น้าทดสอบ', '2027-01-15', 'โน้ต'])
  })

  t.test('แก้ไข = id + updated_at + เฉพาะช่องที่เปลี่ยน ; ไม่เปลี่ยน = null', () => {
    const tk = task('t1', { title: 'เดิม', owner: 'other', owner_other: 'คุณแม่ทดสอบ', note: 'โน้ต', category_id: 'cat1' })
    const base = M.taskDraft(tk)
    const head = { id: 't1', updated_at: '2026-12-01T00:00:00Z' }
    t.eq([base.auto_due, base.due_date], [true, '2027-05-01'], 'วันอัตโนมัติ: ช่องวันที่ตั้งต้น = วันครบกำหนดปัจจุบัน')
    t.eq(M.taskUpdateInput(tk, base), null)
    t.eq(M.taskUpdateInput(tk, { ...base, title: ' ใหม่ ' }), { ...head, title: 'ใหม่' })
    t.eq(M.taskUpdateInput(tk, { ...base, auto_due: false }), { ...head, due_date: '2027-05-01' }, 'เปลี่ยนเป็นตั้งเอง')
    t.eq(M.taskUpdateInput(task('t1', { due_date: '2027-01-01' }), { ...M.taskDraft(task('t1', { due_date: '2027-01-01' })), auto_due: true }), { ...head, due_date: null }, 'กลับไปใช้วันอัตโนมัติ')
    t.eq(M.taskUpdateInput(tk, { ...base, owner: 'both' }), { ...head, owner: 'both' }, 'ออกจาก "อื่นๆ" ไม่ต้องส่งชื่อ (เซิร์ฟเวอร์ล้างให้)')
    t.eq(M.taskUpdateInput(tk, { ...base, owner_other: 'ลุงทดสอบ' }), { ...head, owner: 'other', owner_other: 'ลุงทดสอบ' })
    const t2 = task('t2')
    t.eq(M.taskUpdateInput(t2, { ...M.taskDraft(t2), owner: 'other', owner_other: 'น้าทดสอบ' }), { id: 't2', updated_at: head.updated_at, owner: 'other', owner_other: 'น้าทดสอบ' })
    t.eq(M.taskUpdateInput(tk, { ...base, note: '  ' }), { ...head, note: null }, 'ล้างหมายเหตุ = null')
    t.eq(M.taskUpdateInput(tk, { ...base, category_id: null, period: 'w1', status: 'doing' }), { ...head, period: 'w1', category_id: null, status: 'doing' })
  })

  t.test('เลื่อนขึ้นลง: ข้ามแถวที่ถูกกรองได้ แต่ส่งครบทั้งช่วงเสมอ', () => {
    const all = ['a', 'b', 'c', 'd']
    t.eq(L.planMoveStep(all, all, 'c', 'up'), ['a', 'c', 'b', 'd'])
    t.eq(L.planMoveStep(all, all, 'b', 'down'), ['a', 'c', 'b', 'd'])
    t.eq([L.planMoveStep(all, all, 'a', 'up'), L.planMoveStep(all, all, 'd', 'down')], [null, null], 'สุดขอบ = เลื่อนไม่ได้')
    t.eq(L.planMoveStep(all, ['a', 'd'], 'd', 'up'), ['d', 'a', 'b', 'c'], 'ข้าม b, c ที่ซ่อนอยู่')
    t.eq(L.planMoveStep(all, ['a', 'd'], 'a', 'down'), ['b', 'c', 'd', 'a'])
    t.eq(L.planMoveIds(all, 'x', 'a', 'before'), null)
    t.eq(L.planMoveIds(all, 'b', 'c', 'before'), null, 'ไม่เปลี่ยน = null')
    t.eq([L.planNeighborId(all, 'a', 'up'), L.planNeighborId(all, 'a', 'down'), L.planNeighborId(all, 'z', 'up')], [null, 'b', null])
    t.eq(L.planStableSort([{ k: 1, n: 'x' }, { k: 0, n: 'y' }, { k: 1, n: 'z' }], (p, q) => p.k - q.k).map(r => r.n), ['y', 'x', 'z'])
    t.eq([L.planTextLen('ก่า'), L.planAsciiDigits('๑๒๓'), L.planCleanText('  '), L.planCleanText(' ก ')], [3, '123', null, 'ก'])
  })

  t.test('รายการเริ่มต้น: ผ่าน wplan_import เมื่อกดเท่านั้น สร้างหมวดที่ยังไม่มีให้ด้วย', () => {
    const s = M.checklistSeedInput('cid-seed')
    t.eq([s.client_id, s.kind, s.dry_run, s.create_categories, s.create_vendors], ['cid-seed', 'tasks', false, true, false])
    t.eq(s.rows.length, C.PLAN_DEFAULT_TASKS.length)
    t.eq(s.rows.length, 45)
    t.ok(s.rows.every(r => typeof r.seed_key === 'string' && r.seed_key), 'ทุกแถวมี seed_key (กดซ้ำ = ซ้ำ ข้าม)')
    t.eq(M.seedResultText(45, 0, 'งาน'), 'เพิ่มรายการเริ่มต้น 45 งาน')
    t.eq(M.seedResultText(3, 42, 'งาน'), 'เพิ่มรายการเริ่มต้น 3 งาน (มีอยู่แล้ว 42 งาน)')
    t.eq(M.seedResultText(0, 45, 'งาน'), 'มีรายการเริ่มต้นครบแล้ว (45 งาน)')
    const src = t.readText('components/seating/plan/checklist/ChecklistPanel.tsx')
    t.ok(!/useEffect/.test(src), 'ไม่มี effect = ไม่เพิ่มรายการเริ่มต้นเองตอนเปิดแท็บ')
    t.ok(/checklistSeedInput\(seedClientId\.current\)/.test(src), 'ใช้ client_id เดิมจนกว่าจะสำเร็จ')
  })

  const summary = C.parsePlanSummary({
    today: '2026-12-15',
    tasks: {
      total: 4, todo: 2, doing: 0, done: 1, skip: 1, countable: 3, overdue: 1, percent: 33,
      by_period: [
        { period: 'm12', total: 2, done: 1, skip: 0, countable: 2, overdue: 1, percent: 50 },
        { period: 'm1', total: 2, done: 0, skip: 1, countable: 1, overdue: 0, percent: 0 },
      ],
    },
    vendors: {},
  })
  const docTasks = [
    task('p1', { period: 'm12', title: 'ดูสถานที่ทดสอบ', status: 'done', due: '2026-06-01', category_id: 'cv' }),
    task('p2', { period: 'm12', title: 'ตั้งงบทดสอบ', overdue: true, due: '2026-06-01', owner: 'bride' }),
    task('p3', { period: 'm1', title: 'สั่งของชำร่วยทดสอบ', due_date: '2027-04-20', due: '2027-04-20' }),
    task('p4', { period: 'm1', title: 'จ้างวงดนตรีทดสอบ', status: 'skip', note: 'ใช้เพลงจากลำโพงแทน' }),
  ]
  const categories = [{ id: 'cv', name: 'สถานที่ทดสอบ', sort: 10, hidden: false, seed_key: null, budget_mode: null, budget_percent: null, budget_amount: null, updated_at: '' }]

  t.test('เอกสารพิมพ์ A4: แยกช่วงเวลา + วันครบกำหนด (พ.ศ.) + ✓ เฉพาะงานที่เสร็จ ; ตัวเลือกเฉพาะที่ยังไม่เสร็จ', () => {
    const at = new Date('2026-12-15T03:00:00Z')
    const html = renderToStaticMarkup(React.createElement(Doc.default, { event, tasks: docTasks, categories, summary: summary.tasks, onlyOpen: false, printedAt: at }))
    const s = text(html)
    t.ok(s.includes('เช็คลิสต์งานแต่ง') && s.includes('ทดสอบ ก & ทดสอบ ข'), 'หัวเอกสาร')
    t.ok(s.includes('ล่วงหน้า 12 เดือนขึ้นไป · ครบกำหนด 01/06/2569'), `หัวช่วง 12 เดือน: ${s.slice(0, 400)}`)
    t.ok(s.includes('ล่วงหน้า 1 เดือน · ครบกำหนด 01/05/2570'))
    t.ok(s.includes('เสร็จแล้ว 1 จาก 3 งาน (33%)'), 'ตัวเลขจาก summary')
    t.eq((html.match(/✓/g) || []).length, 1)
    t.ok(s.includes('สถานที่ทดสอบ') && s.includes('เจ้าสาว') && s.includes('20/04/2570'))
    t.ok(s.includes('จ้างวงดนตรีทดสอบ (ไม่จำเป็น)') && s.includes('ใช้เพลงจากลำโพงแทน'))
    t.ok(!/#[0-9a-f]{3,8}\b/i.test(html.replace(/<style[\s\S]*?<\/style>/g, '')), 'ไม่มีสีตายตัวในเนื้อเอกสาร')
    const open = text(renderToStaticMarkup(React.createElement(Doc.default, { event, tasks: docTasks, categories, summary: summary.tasks, onlyOpen: true, printedAt: at })))
    t.ok(!open.includes('ดูสถานที่ทดสอบ') && !open.includes('จ้างวงดนตรีทดสอบ') && open.includes('ตั้งงบทดสอบ'), 'เฉพาะงานที่ยังไม่เสร็จ')
    t.ok(open.includes('เฉพาะงานที่ยังไม่เสร็จ'))
  })

  const bundle = (o = {}) => {
    const sum = o.summary ?? C.parsePlanSummary({ today: '2026-12-15', tasks: {}, vendors: {} })
    return {
      event_id: 'e1', access: C.parsePlanAccess({ view: 'manager', can_money: true, can_edit: true, is_manager: true }),
      book: C.parsePlanBook({}), categories: [], tasks: [], vendors: [], payments: [], timeline: [], kit: [],
      today: '2026-12-15', server_now: '2026-12-15T03:00:00Z', ...o, summary: sum,
    }
  }
  const calls = []
  const props = (data, locked = false) => ({
    event, data, locked,
    run: async (fn, args) => { calls.push([fn, args]); return { ok: false, error: 'x', hint: null, conflict: false, missing: false, answered: true } },
    reload: async () => {}, notify() {}, openCategories() {}, openImport() {}, openHistory() {},
  })

  t.test('หน้าจอ: ยังว่าง = ปุ่มเพิ่มรายการเริ่มต้น (45) / เพิ่มเอง / นำเข้าจากชีต — ไม่เรียก RPC เองตอนเปิด', () => {
    const s = text(renderToStaticMarkup(React.createElement(Panel.default, props(bundle()))))
    t.ok(s.includes('ยังไม่มีรายการในเช็คลิสต์'))
    t.ok(s.includes('เพิ่มรายการเริ่มต้น (45 รายการ)') && s.includes('เพิ่มเอง') && s.includes('นำเข้าจากชีต'))
    t.eq(calls.length, 0, 'เรนเดอร์อย่างเดียวไม่เรียก RPC')
  })

  t.test('หน้าจอ: กลุ่มตามช่วงเวลา + ความคืบหน้าจาก summary + ป้ายเลยกำหนด/ตั้งเอง ; ล็อก = ปิดทุกปุ่มเขียน', () => {
    const data = bundle({ tasks: docTasks, categories, summary })
    const html = renderToStaticMarkup(React.createElement(Panel.default, props(data)))
    const s = text(html)
    t.ok(s.includes('เสร็จแล้ว 1 จาก 3 งาน (33%)'), 'ความคืบหน้ารวม')
    t.ok(s.includes('ล่วงหน้า 12 เดือนขึ้นไป') && s.includes('ล่วงหน้า 1 เดือน') && !s.includes('ล่วงหน้า 8 เดือน'), 'เฉพาะช่วงที่มีงาน')
    t.ok(s.includes('ครบกำหนด 01/06/2569 · เสร็จ 1/2'), 'หัวกลุ่ม: วันครบกำหนดอัตโนมัติ + เสร็จ/นับได้')
    t.ok(s.includes('เลยกำหนด 01/06/2569'), 'ป้ายเลยกำหนดของงานที่ยังไม่เสร็จ')
    t.ok(s.includes('ตั้งเอง'), 'ป้ายวันที่ตั้งเอง')
    t.ok(s.includes('เลยกำหนด 1 งาน'))
    t.eq((html.match(/type="checkbox"/g) || []).length, 4, 'ช่องติ๊กทุกงาน')
    t.eq((html.match(/role="progressbar"/g) || []).length, 3, 'แถบรวม + แถบต่อช่วง 2 ช่วง')
    t.ok(/aria-pressed="true"[^>]*>ทั้งหมด/.test(html), 'ตัวกรองเริ่มต้น = ทั้งหมด')
    const locked = renderToStaticMarkup(React.createElement(Panel.default, props(data, true)))
    const boxes = locked.match(/<input type="checkbox"[^>]*>/g) || []
    t.ok(boxes.length === 4 && boxes.every(b => /disabled=""/.test(b)), 'ล็อก = ติ๊กไม่ได้')
    t.ok(/<button[^>]*disabled=""[^>]*>(<svg[\s\S]*?<\/svg>)?เพิ่มงาน/.test(locked), 'ล็อก = ปุ่มเพิ่มงานปิด')
  })

  t.test('ไฟล์ของส่วนที่ 2: ไม่มี Tailwind max-*/min-[..] และไม่มีสีตายตัว (#hex) ; ข้อความผู้ใช้ภาษาไทย', () => {
    const files = []
    for (const dir of PART2_DIRS) {
      for (const f of fs.readdirSync(path.join(t.repo, dir))) if (/\.(ts|tsx)$/.test(f)) files.push(`${dir}/${f}`)
    }
    t.ok(files.length >= 14, `พบ ${files.length} ไฟล์`)
    for (const f of files) {
      const src = t.readText(f)
      t.ok(!/(^|[\s"'`{])max-[\w[\]-]*:/m.test(src), `${f}: ห้าม max-* variant`)
      t.ok(!/(^|[\s"'`{])min-\[[^\]]*\]:/m.test(src), `${f}: ห้าม min-[..] variant`)
      t.ok(!/#[0-9a-fA-F]{3,8}\b/.test(src), `${f}: ห้ามสี #hex`)
      t.ok(!/for\s*\(\s*(const|let)\s+[^)]*\s+of\s+[^)]*(Map|map)\b/.test(src), `${f}: ห้าม for-of กับ Map`)
    }
    // แผงหลัก export default ตามสัญญา (PlanTab import ตามนี้)
    for (const f of ['checklist/ChecklistPanel.tsx', 'timetable/TimetablePanel.tsx', 'kit/KitPanel.tsx']) {
      t.ok(/export default function \w+Panel\(/.test(t.readText(`components/seating/plan/${f}`)), `${f}: export default`)
    }
  })
}
