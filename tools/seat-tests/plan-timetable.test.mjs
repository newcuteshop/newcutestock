// ===== แท็บวางแผนงาน › ลำดับงานวันจริง (UI ส่วนที่ 2) — เรียงเวลา/ช่วงเวลา/เบอร์โทร/ฟอร์ม/เพิ่มด่วน/นำเข้าตัวอย่าง/เอกสารพิมพ์/หน้าจอ =====
// ไม่แตะเน็ต/ฐานข้อมูล — ชื่อ/เบอร์สมมติทั้งหมด
import { createRequire } from 'node:module'
import path from 'node:path'
import { installTsxHooks } from './lib/tsx-hooks.mjs'

installTsxHooks()

export default async function (t) {
  const C = await t.load('components/seating/plan/contract.ts')
  const M = await t.load('components/seating/plan/timetable/timetableModel.ts')
  const Doc = await t.load('components/seating/plan/timetable/TimetableDoc.tsx')
  const Panel = await t.load('components/seating/plan/timetable/TimetablePanel.tsx')

  const req = createRequire(path.join(t.repo, 'package.json'))
  const React = req('react')
  const { renderToStaticMarkup } = req('react-dom/server')
  const text = html => html.replace(/<!-- -->/g, '').replace(/<[^>]+>/g, ' ').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/\s+/g, ' ')

  const row = (id, o = {}) => ({
    id, time_at: null, time_end: null, activity: `กิจกรรม ${id}`, person: null, phone: null, note: null, seed_key: null,
    updated_at: '2026-12-01T00:00:00Z', ...o,
  })
  const event = { id: 'e1', name1: 'ทดสอบ ก', name2: 'ทดสอบ ข', event_date: '2027-06-01', archived: false, purged_at: null, status: 'active', schedule: [] }

  t.test('เรียงตามเวลาเริ่ม: ไม่ระบุเวลาอยู่ท้าย ; เวลาเท่ากันคงลำดับเดิม', () => {
    const rows = [
      row('a', { time_at: '18:30' }), row('b'), row('c', { time_at: '07:00' }), row('d', { time_at: '18:30' }),
      row('e', { time_end: '09:00' }), row('f', { time_at: '06:00' }),
    ]
    t.eq(M.sortTimeline(rows).map(r => r.id), ['f', 'c', 'a', 'd', 'b', 'e'])
    t.eq(M.sortTimeline([]), [])
  })

  t.test('ข้อความช่วงเวลา + ข้ามคืน', () => {
    t.eq(M.timelineTimeText({ time_at: '07:00', time_end: '08:30' }), '07:00–08:30')
    t.eq(M.timelineTimeText({ time_at: '07:00', time_end: null }), '07:00')
    t.eq(M.timelineTimeText({ time_at: null, time_end: '08:30' }), 'ถึง 08:30')
    t.eq(M.timelineTimeText({ time_at: null, time_end: null }), 'ไม่ระบุเวลา')
    t.eq(M.timelineOvernight({ time_at: '22:00', time_end: '01:00' }), true)
    t.eq(M.timelineOvernight({ time_at: '07:00', time_end: '08:00' }), false)
    t.eq(M.timelineOvernight({ time_at: '07:00', time_end: null }), false)
  })

  t.test('เบอร์โทร: เหลือเฉพาะตัวเลข + - ช่องว่าง (เลขไทยได้) ; ลิงก์ tel:', () => {
    t.eq(M.planPhoneClean('(02) 123-4567'), '02 123-4567')
    t.eq(M.planPhoneClean('๐๘๑.๒๓๔.๕๖๗๘'), '081 234 5678')
    t.eq(M.planPhoneClean('+66 81 000 0000 ต่อ 12'), '+66 81 000 0000 12')
    t.eq([M.planPhoneClean('   '), M.planPhoneClean(null), M.planPhoneClean('ไม่มี')], ['', '', ''])
    t.ok(/^[0-9+ -]*$/.test(M.planPhoneClean('a1b2#3*4')), 'ผ่านตัวตรวจของฐานข้อมูลเสมอ')
    t.eq(M.planTelHref('081-000-0000'), 'tel:0810000000')
    t.eq(M.planTelHref('+66 81 000 0000'), 'tel:+66810000000')
    t.eq([M.planTelHref('12'), M.planTelHref(null), M.planTelHref('')], [null, null, null])
  })

  t.test('ฟอร์ม: ตรวจก่อนส่ง (เวลา ชม:นาที, กิจกรรมบังคับ, ความยาวตามฐานข้อมูล)', () => {
    const d = M.timelineDraft(null)
    t.eq(d, { time_at: '', time_end: '', activity: '', person: '', phone: '', note: '' })
    t.eq(M.timelineDraftError(d), 'กรุณาใส่กิจกรรม')
    t.eq(M.timelineDraftError({ ...d, activity: 'พิธีทดสอบ' }), null, 'ไม่ระบุเวลาได้')
    t.ok(/เวลาเริ่ม/.test(M.timelineDraftError({ ...d, activity: 'x', time_at: '25:00' })))
    t.ok(/เวลาจบ/.test(M.timelineDraftError({ ...d, activity: 'x', time_end: '7' })))
    t.eq(M.timelineDraftError({ ...d, activity: 'x', time_at: '7.30', time_end: '18:30 น.' }), null, 'รับ 7.30 / 18:30 น.')
    t.ok(/ไม่เกิน 200/.test(M.timelineDraftError({ ...d, activity: 'ก'.repeat(201) })))
    t.ok(/ผู้ดูแล/.test(M.timelineDraftError({ ...d, activity: 'x', person: 'ข'.repeat(121) })))
    t.ok(/เบอร์โทร/.test(M.timelineDraftError({ ...d, activity: 'x', phone: '0'.repeat(31) })))
    t.ok(/หมายเหตุ/.test(M.timelineDraftError({ ...d, activity: 'x', note: 'ค'.repeat(501) })))
  })

  t.test('สร้าง = client_id + ทุกช่อง (เวลาเป็น HH:MM, ว่าง = null, เบอร์ทำความสะอาด) ; แก้ไข = เฉพาะช่องที่เปลี่ยน', () => {
    const d = { time_at: '7.30', time_end: '', activity: '  ตั้งขบวนทดสอบ ', person: ' ลุงทดสอบ ', phone: '(081) 000-0000', note: '' }
    t.eq(M.timelineCreateInput(d, 'cid'), {
      client_id: 'cid', time_at: '07:30', time_end: null, activity: 'ตั้งขบวนทดสอบ', person: 'ลุงทดสอบ', phone: '081 000-0000', note: null,
    })
    const r = row('r1', { time_at: '07:30', activity: 'ตั้งขบวนทดสอบ', person: 'ลุงทดสอบ', phone: '081 000-0000' })
    const head = { id: 'r1', updated_at: '2026-12-01T00:00:00Z' }
    t.eq(M.timelineUpdateInput(r, M.timelineDraft(r)), null, 'ไม่เปลี่ยน = null')
    t.eq(M.timelineUpdateInput(r, { ...M.timelineDraft(r), time_at: '08:00', time_end: '09:15' }), { ...head, time_at: '08:00', time_end: '09:15' })
    t.eq(M.timelineUpdateInput(r, { ...M.timelineDraft(r), time_at: '' }), { ...head, time_at: null }, 'ล้างเวลา')
    t.eq(M.timelineUpdateInput(r, { ...M.timelineDraft(r), phone: '', person: ' ', note: 'โน้ต' }), { ...head, person: null, phone: null, note: 'โน้ต' })
  })

  t.test('เพิ่มด่วน + ปุ่มตัวอย่าง/ดึงจากกำหนดการหน้าแขก → wplan_import kind timeline', () => {
    t.eq(M.quickAddError('', ''), 'กรุณาใส่กิจกรรม')
    t.eq(M.quickAddError('', 'กิจกรรมทดสอบ'), null)
    t.ok(M.quickAddError('99:99', 'x') !== null)
    t.eq(M.quickAddInput('q1', '18:30', ' เริ่มงานเลี้ยงทดสอบ '), { client_id: 'q1', time_at: '18:30', activity: 'เริ่มงานเลี้ยงทดสอบ' })
    t.eq(M.quickAddInput('q2', '', 'ไม่มีเวลา'), { client_id: 'q2', time_at: null, activity: 'ไม่มีเวลา' })
    const ex = M.timelineImportInput('i1', C.planDefaultTimelineRows())
    t.eq([ex.client_id, ex.kind, ex.dry_run, ex.create_categories, ex.create_vendors, ex.rows.length], ['i1', 'timeline', false, false, false, 11])
    const sched = C.planScheduleRows([{ time: '17:00', label: 'ลงทะเบียนทดสอบ', label_en: null }, { time: 'ช่วงเย็น', label: 'ไม่มีเวลาทดสอบ', label_en: null }, { time: '19:00', label: '  ', label_en: null }])
    t.eq(sched.map(r => [r.time_at, r.activity]), [['17:00', 'ลงทะเบียนทดสอบ'], [null, 'ไม่มีเวลาทดสอบ']])
    const src = t.readText('components/seating/plan/timetable/TimetablePanel.tsx')
    t.ok(!/useEffect/.test(src), 'ไม่เพิ่มตัวอย่างเองตอนเปิดแท็บ')
    t.ok(/importIds\.current\[source\]/.test(src), 'client_id แยกต่อปุ่ม (ตัวอย่าง / กำหนดการ) — ผลค้างของปุ่มหนึ่งไม่ถูกตอบแทนอีกปุ่ม')
  })

  const rows = [
    row('t2', { time_at: '18:30', time_end: '21:30', activity: 'งานเลี้ยงทดสอบ', person: 'พิธีกรทดสอบ', phone: '081-000-0000', note: 'เปิดเพลงต้อนรับ' }),
    row('t1', { time_at: '07:00', activity: 'พิธีเช้าทดสอบ' }),
    row('t3', { activity: 'ยังไม่ระบุเวลาทดสอบ' }),
  ]

  t.test('เอกสารพิมพ์ A4: เรียงตามเวลา + ซ่อนคอลัมน์เบอร์โทรได้', () => {
    const at = new Date('2026-12-15T03:00:00Z')
    const html = renderToStaticMarkup(React.createElement(Doc.default, { event, rows, showPhone: true, printedAt: at }))
    const s = text(html)
    t.ok(s.includes('ลำดับงานวันจริง') && s.includes('ทดสอบ ก & ทดสอบ ข'))
    t.ok(s.indexOf('พิธีเช้าทดสอบ') < s.indexOf('งานเลี้ยงทดสอบ') && s.indexOf('งานเลี้ยงทดสอบ') < s.indexOf('ยังไม่ระบุเวลาทดสอบ'), 'เรียงตามเวลา')
    t.ok(s.includes('18:30–21:30') && s.includes('081-000-0000') && s.includes('โทร'))
    t.ok(['เวลา', 'กิจกรรม', 'ผู้ดูแล', 'หมายเหตุ'].every(h => s.includes(h)), 'หัวตาราง')
    const hidden = text(renderToStaticMarkup(React.createElement(Doc.default, { event, rows, showPhone: false, printedAt: at })))
    t.ok(!hidden.includes('081-000-0000') && !/ โทร /.test(hidden), 'ซ่อนเบอร์โทร')
    const empty = text(renderToStaticMarkup(React.createElement(Doc.default, { event, rows: [], showPhone: true, printedAt: at })))
    t.ok(empty.includes('ยังไม่มีลำดับงาน'))
  })

  const bundle = (o = {}) => ({
    event_id: 'e1', access: C.parsePlanAccess({ view: 'manager', can_money: true, can_edit: true }), book: C.parsePlanBook({}),
    categories: [], tasks: [], vendors: [], payments: [], timeline: [], kit: [],
    summary: C.parsePlanSummary({ today: '2026-12-15', tasks: {}, vendors: {} }), today: '2026-12-15', server_now: '', ...o,
  })
  const props = (data, locked = false, ev = event) => ({
    event: ev, data, locked,
    run: async () => ({ ok: false, error: 'x', hint: null, conflict: false, missing: false, answered: true }),
    reload: async () => {}, notify() {}, openCategories() {}, openImport() {}, openHistory() {},
  })

  t.test('หน้าจอ: ว่าง = ปุ่มตัวอย่าง (+ ดึงจากกำหนดการเมื่อมี) ; มีแถว = เรียงเวลา + ลิงก์โทร ; ล็อก = ไม่มีช่องเพิ่มด่วน/ปุ่มลบ', () => {
    const e1 = text(renderToStaticMarkup(React.createElement(Panel.default, props(bundle()))))
    t.ok(e1.includes('ยังไม่มีลำดับงานวันจริง') && e1.includes('เพิ่มตัวอย่างลำดับงาน') && e1.includes('นำเข้าจากชีต'))
    t.ok(!e1.includes('ดึงจากกำหนดการหน้าแขก'), 'ไม่มีกำหนดการ = ไม่แสดงปุ่ม')
    const ev2 = { ...event, schedule: [{ time: '17:00', label: 'ลงทะเบียนทดสอบ', label_en: null }] }
    const e2 = text(renderToStaticMarkup(React.createElement(Panel.default, props(bundle(), false, ev2))))
    t.ok(e2.includes('ดึงจากกำหนดการหน้าแขก (1)'))
    const html = renderToStaticMarkup(React.createElement(Panel.default, props(bundle({ timeline: rows }))))
    const s = text(html)
    t.ok(s.indexOf('พิธีเช้าทดสอบ') < s.indexOf('งานเลี้ยงทดสอบ'), 'เรียงตามเวลา')
    t.ok(html.includes('href="tel:0810000000"'), 'ลิงก์โทรออก')
    t.ok(/<input[^>]*type="time"/.test(html) && s.includes('เพิ่ม'), 'ช่องเพิ่มด่วน')
    t.eq((html.match(/aria-label="ลบ: /g) || []).length, 3)
    const locked = renderToStaticMarkup(React.createElement(Panel.default, props(bundle({ timeline: rows }), true)))
    t.ok(!/type="time"/.test(locked) && !/aria-label="ลบ: /.test(locked), 'ล็อก = ดูอย่างเดียว')
  })
}
