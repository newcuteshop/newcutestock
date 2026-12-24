// ===== ตารางงานของฉัน: หน้าจอ /agenda + /day — ฟังก์ชันล้วนใน components/agenda/model.ts + เรนเดอร์ตาราง/รายการจริง =====
// วิธีรัน:  node tools/seat-tests/run.mjs agenda-ui   (ไม่แตะเน็ต/ฐานข้อมูล ; ชื่องานในชุดทดสอบเป็นชื่อสมมติ)
import path from 'node:path'
import { createRequire } from 'node:module'
import { installTsxHooks } from './lib/tsx-hooks.mjs'

installTsxHooks()

export default async function (t) {
  const M = await t.load('components/agenda/model.ts')
  const C = await t.load('lib/agenda.ts')
  const require = createRequire(path.join(t.repo, 'package.json'))
  const React = require('react')
  const { renderToStaticMarkup } = require('react-dom/server')
  const MonthGrid = (await t.load('components/agenda/MonthGrid.tsx')).default
  const DayList = (await t.load('components/agenda/DayList.tsx')).default

  let n = 0
  const job = (day, start = null, over = {}) => ({
    id: `j${++n}`, day, start, end: null, title: `งาน ${n}`, note: '', place: '', color: 0,
    done: false, group: null, group_size: 1, updated_at: '2026-12-23T00:00:00Z', ...over,
  })
  const ids = list => (list ?? []).map(j => j.id)

  // ---------- ปฏิทิน ----------
  t.test('ตารางเดือน 28 / 35 / 42 ช่อง เริ่มอาทิตย์ จบเสาร์ ไม่มีวันหาย/ซ้ำ', () => {
    const f = M.gridDays('2026-02') // 1 ก.พ. 2026 = อาทิตย์ มี 28 วันพอดี
    t.eq([f.length, f[0], f.at(-1)], [28, '2026-02-01', '2026-02-28'])
    const d = M.gridDays('2026-12')
    t.eq([d.length, d[0], d.at(-1)], [35, '2026-11-29', '2027-01-02'])
    const j = M.gridDays('2027-01')
    t.eq([j.length, j[0], j.at(-1)], [42, '2026-12-27', '2027-02-06'])
    for (let y = 2024; y <= 2032; y++) {
      for (let m = 1; m <= 12; m++) {
        const month = `${y}-${String(m).padStart(2, '0')}`
        const g = M.gridDays(month)
        const good = g.length % 7 === 0 && g.length <= 42 && new Set(g).size === g.length
          && new Date(`${g[0]}T00:00:00Z`).getUTCDay() === 0 && g.includes(`${month}-01`)
          && g.length <= C.AGENDA_RANGE_MAX
        if (!good) t.ok(false, `ตารางเดือน ${month}`)
      }
    }
    t.ok(true)
  })

  t.test('ชื่อวัน/เดือนเป็นไทย ปี พ.ศ.', () => {
    t.eq(M.monthTitle('2026-12'), { name: 'ธันวาคม', year: '2569' })
    t.eq(M.dayTitle('2026-12-23'), 'พุธ 23 ธันวาคม')
    t.eq(M.fullDayLabel('2026-12-23'), 'วันพุธที่ 23 ธันวาคม 2569')
    t.eq(M.fullDayLabel('2027-01-01'), 'วันศุกร์ที่ 1 มกราคม 2570')
  })

  t.test('เลื่อนเดือน: เดือนที่ไม่มีวันนั้น = วันสุดท้ายของเดือน', () => {
    t.eq(M.addMonthsClamped('2027-01-31', 1), '2027-02-28')
    t.eq(M.addMonthsClamped('2028-01-31', 1), '2028-02-29', 'ปีอธิกสุรทิน')
    t.eq(M.addMonthsClamped('2026-12-31', 1), '2027-01-31', 'ข้ามปี')
    t.eq(M.addMonthsClamped('2027-03-31', -1), '2027-02-28', 'ถอยหลัง')
    t.eq(M.addMonthsClamped('2026-12-15', 0), '2026-12-15')
  })

  t.test('เปิดเดือนใหม่: เดือนนี้ = วันนี้ เดือนอื่น = วันที่ 1', () => {
    t.eq(M.dayForMonth('2026-12', '2026-12-23'), '2026-12-23')
    t.eq(M.dayForMonth('2027-01', '2026-12-23'), '2027-01-01')
  })

  t.test('ปุ่มลูกศรในตาราง', () => {
    const k = (key, day = '2026-12-31') => M.dayFromKey(key, day)
    t.eq([k('ArrowRight'), k('ArrowLeft'), k('ArrowDown'), k('ArrowUp')], ['2027-01-01', '2026-12-30', '2027-01-07', '2026-12-24'])
    t.eq([k('Home'), k('End')], ['2026-12-27', '2027-01-02'])
    t.eq([k('PageDown', '2027-01-31'), k('PageUp', '2027-03-31')], ['2027-02-28', '2027-02-28'])
    t.eq([k('Enter'), k(' '), k('Tab')], [null, null, null], 'ปุ่มอื่นไม่ยุ่ง')
    t.eq(k('ArrowRight', '2100-12-31'), null, 'ไม่ออกนอกช่วงปีที่ฐานข้อมูลรับ')
  })

  t.test('เที่ยงคืนเวลาไทย', () => {
    t.eq(M.msToNextDay(Date.parse('2026-12-23T23:59:00+07:00')), 60_000)
    t.eq(M.msToNextDay(Date.parse('2026-12-23T00:00:00+07:00')), 86_400_000)
    t.eq(M.msToNextDay(Date.parse('2026-12-23T17:30:00Z')), 23.5 * 3600_000, '00:30 ของวันใหม่ตามเวลาไทย')
  })

  // ---------- เลือกหลายวัน ----------
  t.test('ไม่มีปุ่มแนะนำวัน (บอสสั่งเอาออก 24/12/2569) ; ปฏิทินเลือกหลายวันยังอยู่', async () => {
    const DayPicker = (await t.load('components/agenda/DayPicker.tsx')).default
    const show = props => renderToStaticMarkup(React.createElement(DayPicker, { days: ['2026-12-24'], today: '2026-12-24', editDay: null, taken: new Set(), onDays() {}, ...props }))
    for (const h of [show({}), show({ days: [] }), show({ editDay: '2026-12-24' })]) for (const s of ['ติดกัน', 'ทุกสัปดาห์', 'ทุกเดือน', 'ล้าง']) t.ok(!h.includes(s), `ไม่มี ${s}`)
    const h = show({ days: ['2026-12-24', '2026-12-27'] })
    t.eq((h.match(/aria-pressed="true"/g) ?? []).length, 2, 'เลือก 2 วัน')
    t.ok(h.includes('เลือก 2 วัน') && h.includes('พฤ. 24 ธ.ค., อา. 27 ธ.ค.'), 'บอกวันที่เลือก')
    t.ok(show({ editDay: '2026-12-24' }).includes('เลือกหลายวัน (เพิ่มสำเนา)'), 'แก้งานเดิมยังเพิ่มสำเนาได้')
  })

  t.test('แตะวัน = เลือก/เอาออก เรียงเสมอ เต็มเพดานแล้วไม่เพิ่ม', () => {
    t.eq(M.toggleDay(['2026-12-24'], '2026-12-23'), ['2026-12-23', '2026-12-24'])
    t.eq(M.toggleDay(['2026-12-23', '2026-12-24'], '2026-12-23'), ['2026-12-24'])
    const full = Array.from({ length: C.AGENDA_DAYS_MAX }, (_, i) => new Date(Date.UTC(2027, 0, 1 + i)).toISOString().slice(0, 10))
    t.ok(M.toggleDay(full, '2028-01-01') === full, 'เต็ม = ชุดเดิม')
    t.eq(M.toggleDay(full, full[0]).length, C.AGENDA_DAYS_MAX - 1, 'เต็มแล้วยังเอาออกได้')
  })

  t.test('ลำดับวันตอนแก้งานเดิม: วันเดิมมาก่อน งานเดิมจะไม่ถูกย้ายโดยไม่ตั้งใจ', () => {
    t.eq(M.saveDays(null, ['2026-12-25', '2026-12-23', '2026-12-25']), ['2026-12-23', '2026-12-25'])
    t.eq(M.saveDays('2026-12-25', ['2026-12-23', '2026-12-25', '2026-12-30']), ['2026-12-25', '2026-12-23', '2026-12-30'])
    t.eq(M.saveDays('2026-12-25', ['2026-12-28']), ['2026-12-28'], 'เปลี่ยนวัน = ย้าย')
    t.eq(M.saveDays('2026-12-24', ['2026-12-26', '2026-12-27'], true), ['2026-12-24', '2026-12-26', '2026-12-27'], 'ทำประจำจากชุดเดิม = งานที่เปิดอยู่ไม่ย้าย')
  })

  t.test('ข้อความวันที่เลือก', () => {
    t.eq(M.daysText(['2026-12-23', '2026-12-24']), 'พ. 23 ธ.ค., พฤ. 24 ธ.ค.')
    t.ok(M.daysText(M.gridDays('2026-02').slice(0, 8)).endsWith('และอีก 4 วัน'))
  })

  // ---------- ทำประจำ ----------
  t.test('ทำประจำ: วันที่ได้ถูกทุกแบบ (สิ้นเดือน ปีอธิกสุรทิน วันหยุดสุดสัปดาห์)', () => {
    const R = M.repeatDays
    const D = '2026-12-24' // พฤหัส
    t.eq(Object.values(M.REPEATS).map(r => r.name), ['ไม่ทำซ้ำ', 'ทุกวัน', 'วันธรรมดา', 'วันสุดสัปดาห์', 'ทุกสัปดาห์', 'ทุก 2 สัปดาห์', 'ทุกเดือน', 'ทุก 3 เดือน', 'ทุก 6 เดือน', 'ทุกปี'], 'เมนูเรียงตามแอปเตือนความจำ')
    t.eq(R(D, 'none', 0), [D])
    t.eq([R(D, 'day', 12).length, R(D, 'day', 12)[0], R(D, 'day', 12).at(-1)], [365, D, '2027-12-23'], '1 ปี = ถึงวันก่อนครบรอบ')
    t.eq(R('2027-03-01', 'day', 12).length, 366, 'คร่อม 29 ก.พ. 2571')
    t.eq(R(D, 'weekday', 1).slice(0, 4), ['2026-12-24', '2026-12-25', '2026-12-28', '2026-12-29'])
    t.eq(R(D, 'weekend', 1).slice(0, 3), ['2026-12-26', '2026-12-27', '2027-01-02'], 'เริ่มวันพฤหัส = วันแรกที่ตรง')
    t.eq(R(D, 'week', 1), ['2026-12-24', '2026-12-31', '2027-01-07', '2027-01-14', '2027-01-21'])
    t.eq(R(D, 'week2', 1), ['2026-12-24', '2027-01-07', '2027-01-21'])
    t.eq(R('2027-01-31', 'month', 6), ['2027-01-31', '2027-02-28', '2027-03-31', '2027-04-30', '2027-05-31', '2027-06-30'], 'ไม่มีวันที่ 31 = วันสุดท้าย และเดือนถัดไปกลับมา 31')
    t.eq(R('2026-11-30', 'month3', 12), ['2026-11-30', '2027-02-28', '2027-05-30', '2027-08-30'])
    t.eq(R('2026-08-31', 'month6', 24), ['2026-08-31', '2027-02-28', '2027-08-31', '2028-02-29'])
    t.eq(R('2028-02-29', 'year', 60), ['2028-02-29', '2029-02-28', '2030-02-28', '2031-02-28', '2032-02-29'])
    t.eq(R('2100-12-30', 'day', 12), ['2100-12-30', '2100-12-31'], 'ไม่เลยปีที่ระบบรับ')
    for (const start of [D, '2027-01-31', '2028-02-29', '2026-12-27', '2027-12-31']) {
      for (const [key, rule] of Object.entries(M.REPEATS)) {
        if (key === 'none') { t.eq(M.spansOf(start, key), []); continue }
        const spans = M.spansOf(start, key)
        t.ok(spans.includes(rule.span), `${key} ${start}: ระยะปกติเลือกได้`)
        for (const n of spans) {
          const list = R(start, key, n)
          t.ok(list.length >= 2 && list.length <= M.REPEAT_DAYS_MAX && new Set(list).size === list.length && [...list].sort().join() === list.join() && list[0] >= start && list.at(-1) <= M.repeatEnd(start, n), `${key} ${n} เดือน ${start}`)
        }
      }
    }
    t.eq([1, 6, 12, 120].map(M.spanName), ['1 เดือน', '6 เดือน', '1 ปี', '10 ปี'])
    t.eq(M.repeatText(R(D, 'week', 12), D), 'เริ่ม พฤ. 24 ธ.ค. 2569 ครั้งสุดท้าย พฤ. 23 ธ.ค. 2570')
    t.ok(M.repeatText(R('2027-01-31', 'month', 6), '2027-01-31').endsWith('เดือนที่ไม่มีวันที่ 31 ใช้วันสุดท้ายของเดือน'))
    t.ok(!M.repeatText(R('2027-01-31', 'year', 60), '2027-01-31').includes('วันสุดท้าย'))
  })

  t.test('ทำประจำในฟอร์ม: เลือกหลายวันไว้ก่อน = เริ่มวันแรก กลับเป็นไม่ทำซ้ำได้ครบ ; ปฏิทินโชว์วันที่ทำซ้ำ', async () => {
    const f = { ...M.formOf(null, '2026-12-24'), title: 'ก', days: ['2026-12-24', '2026-12-29'] }
    const w = { ...f, repeat: 'week', span: 1 }
    t.eq([M.formDays(f), M.formDays(w)], [['2026-12-24', '2026-12-29'], ['2026-12-24', '2026-12-31', '2027-01-07', '2027-01-14', '2027-01-21']])
    t.eq([M.formDays({ ...w, days: [] }), M.formError({ ...w, days: [] }).field], [[], 'days'])
    const ef = M.formOf(job('2026-12-24'), '')
    t.ok(M.isDirty({ ...ef, repeat: 'week', span: 1 }, ef, false), 'เลือกทำประจำในงานเดิม = มีการแก้')
    const DayPicker = (await t.load('components/agenda/DayPicker.tsx')).default
    const h = renderToStaticMarkup(React.createElement(DayPicker, { days: w.days, repeat: M.formDays(w), today: '2026-12-23', editDay: '2026-12-24', taken: new Set(), onDays() {} }))
    t.eq([(h.match(/aria-pressed="true"/g) ?? []).length, (h.match(/agd-again/g) ?? []).length], [1, 2], 'วันเริ่มเข้ม วันทำซ้ำอ่อน')
    t.ok(h.includes('วันเริ่ม') && h.includes('รวม 5 วัน') && !h.includes('เพิ่มสำเนา') && h.includes('31 ธันวาคม 2569 ทำซ้ำ'), h.slice(0, 200))
  })

  t.test('ชุดยาวแบ่งส่งครั้งละไม่เกิน 62 วัน: ครบทุกวัน ไม่ซ้ำ รหัสคำขอคงเดิมเมื่อส่งซ้ำ', async () => {
    const P = (await t.load('lib/agendaServer.ts')).parseAgendaOp
    const req = 'a1b2c3d4-1111-4111-8111-111111111111'
    const days = M.repeatDays('2026-12-24', 'day', 12)
    const draft = M.draftOf({ ...M.formOf(null, days[0], 4), title: 'ออกกำลังกาย', start: '06:00' })
    const anchor = { ...job(days[0], '06:00', { title: 'ออกกำลังกาย', color: 4 }), id: '99999999-1111-4111-8111-111111111111' }
    const parts = []
    for (let i = 0; ; i++) { const p = M.savePart(req, draft, days, i, anchor); if (!p) break; parts.push(p) }
    t.eq(parts.map(p => p.days.length), [62, 62, 62, 62, 62, 60])
    t.eq([parts[0].req, parts[0].job], [req, draft], 'ส่วนแรกส่งตามที่กรอก')
    t.eq([...parts[0].days, ...parts.slice(1).flatMap(p => p.days.slice(1))], days, 'ครบทุกวันไม่ซ้ำ')
    t.ok(parts.slice(1).every(p => p.days[0] === days[0] && p.job.id === anchor.id && p.job.scope === 'one' && p.job.was.title === p.job.title && p.job.was.day === days[0]), 'ส่วนถัดไปผูกกับงานวันแรก ไม่แก้อะไร')
    t.eq(new Set(parts.map(p => p.req)).size, 6)
    t.ok(parts.every(p => /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(p.req)), 'เป็น uuid')
    for (const p of parts) t.ok(P({ op: 'save', req: p.req, job: p.job, days: p.days }).ok, 'หน้า /day (เข้าจากวิดเจ็ต) รับทุกส่วน')
    t.eq(M.savePart(req, draft, days, 3, anchor).req, parts[3].req, 'ส่งซ้ำ = รหัสเดิม')
    t.eq([M.savePart(req, draft, days, 1, null), M.savePart(req, draft, days.slice(0, 62), 1, anchor)], [null, null])
  })

  // ---------- ฟอร์ม ----------
  t.test('ฟอร์ม → ข้อมูลที่ส่ง', () => {
    const f = { ...M.formOf(null, '2026-12-23', 2), title: '  นัดช่าง ', note: 'บรรทัด 1\n  บรรทัด 2\n\n', place: ' หน้าร้าน ', start: '10:00' }
    t.eq(M.draftOf(f), { title: 'นัดช่าง', start: '10:00', end: null, note: 'บรรทัด 1\n  บรรทัด 2', place: 'หน้าร้าน', color: 2 }, 'เวลาถึงไม่ใส่ = null ไม่เดาเอง')
    t.eq([M.draftOf({ ...f, start: '' }).start, M.draftOf({ ...f, start: '', end: '11:00' }).end], [null, null], 'ไม่ใส่เวลาเริ่ม = ทั้งวัน')
    t.ok(!('id' in M.draftOf(f)) && !('scope' in M.draftOf(f)), 'งานใหม่ไม่มี id/scope')
    t.eq([M.draftOf(f, 'x').id, M.draftOf(f, 'x').scope, M.draftOf(f, 'x', 'group').scope], ['x', 'one', 'group'])
    const old = job('2026-12-24', '22:00', { end: '01:00', note: 'ก', place: 'ข', color: 5 })
    t.eq(M.draftOf(M.formOf(old, '2026-12-01')), { title: old.title, start: '22:00', end: '01:00', note: 'ก', place: 'ข', color: 5 }, 'เปิดแล้วบันทึกเลย = ข้อมูลเดิม')
    t.eq(M.wasOf(M.formOf(old, '2026-12-01')), { title: old.title, note: 'ก', place: 'ข', color: 5, start_min: 1320, end_min: 60, day: '2026-12-24' }, 'ค่าก่อนแก้ส่งไปเทียบ (นาทีของวัน)')
    t.eq(M.formOf(old, '2026-12-01').days, ['2026-12-24'])
  })

  t.test('มีอะไรจะหายไหมถ้าปิด', () => {
    const first = M.formOf(null, '2026-12-23')
    t.ok(!M.isDirty(first, first, true))
    t.ok(!M.isDirty({ ...first, start: '10:00', color: 3, title: '  ' }, first, true), 'งานใหม่ยังไม่พิมพ์ข้อความ = ปิดได้เลย')
    t.ok(M.isDirty({ ...first, note: 'x' }, first, true))
    const ef = M.formOf(job('2026-12-24', '10:00'), '')
    t.ok(!M.isDirty({ ...ef }, ef, false))
    t.ok(M.isDirty({ ...ef, days: ['2026-12-25'] }, ef, false), 'เปลี่ยนวัน = มีการแก้')
    t.ok(M.isDirty({ ...ef, title: '' }, ef, false), 'ลบชื่องานเดิม = มีการแก้')
  })

  t.test('ตรวจฟอร์มก่อนส่ง ชี้ช่องที่ผิด', () => {
    const f = { ...M.formOf(null, '2026-12-23'), title: 'งาน' }
    const at = over => M.formError({ ...f, ...over })?.field ?? null
    t.eq(at({}), null)
    t.eq(at({ title: '   ' }), 'title')
    t.eq(at({ title: 'ก'.repeat(C.AGENDA_TITLE_MAX + 1) }), 'title')
    t.eq(at({ start: '22:00', end: '01:00' }), null, 'ข้ามคืนได้')
    t.eq(at({ end: '11:00' }), 'start')
    t.eq(at({ start: '10:00', end: '10:00' }), 'end')
    t.eq(at({ days: [] }), 'days')
    t.eq(at({ note: 'ก'.repeat(C.AGENDA_NOTE_MAX + 1) }), 'note')
    t.eq(at({ note: 'ก'.repeat(C.AGENDA_NOTE_MAX) }), null)
    t.eq(at({ place: 'ก'.repeat(C.AGENDA_PLACE_MAX + 1) }), 'place')
  })

  t.test('รหัสคำขอ: กดซ้ำข้อมูลเดิม = รหัสเดิม แก้แล้ว = รหัสใหม่', () => {
    let i = 0
    const make = () => `r${++i}`
    const d = M.draftOf({ ...M.formOf(null, '2026-12-23'), title: 'ก' })
    const a = M.reqFor(null, d, ['2026-12-23'], make)
    const b = M.reqFor(a, { ...d }, ['2026-12-23'], make)
    t.eq([a.req, b.req], ['r1', 'r1'])
    t.eq(M.reqFor(b, d, ['2026-12-23', '2026-12-24'], make).req, 'r2', 'เปลี่ยนวัน')
    t.eq(M.reqFor(b, { ...d, note: 'x' }, ['2026-12-23'], make).req, 'r3', 'เปลี่ยนข้อความ')
  })

  // ---------- การแสดงผล ----------
  t.test('แถบงานในช่องวัน + ป้ายชุด + จัดกลุ่มผลค้นหา', () => {
    const five = Array.from({ length: 5 }, () => job('2026-12-23'))
    t.eq([M.cellView(five, 3).shown.length, M.cellView(five, 3).more, M.cellView([], 3).more], [3, 2, 0])
    t.eq([40, 90, 91, 116, 400].map(h => M.chipsForHeight(h)), [1, 1, 2, 3, 3])
    t.eq([100, 107, 137, 400].map(h => M.chipsForHeight(h, true)), [1, 2, 3, 3])
    t.eq([M.groupLabel({ group: 'g', group_size: 5 }), M.groupLabel({ group: 'g', group_size: 1 }), M.groupLabel({ group: null, group_size: 1 })], ['ชุด 5 วัน', null, null])
    const list = [job('2026-12-23'), job('2026-12-25'), job('2026-12-23'), job('2026-12-01')]
    t.eq(M.groupByDay(list).map(g => [g.day, g.jobs.length]), [['2026-12-23', 2], ['2026-12-25', 1], ['2026-12-01', 1]], 'คงลำดับของฐานข้อมูล')
    t.eq([M.colorOf(5).name, M.colorOf(99).name], ['ม่วง', 'ฟ้า'], 'เลขสีแปลก ๆ ไม่ทำให้หน้าพัง')
  })

  // ---------- คลังงาน: คำตอบมาไม่ตามลำดับ ----------
  const DEC = ['2026-12-23', '2026-12-25']
  t.test('คำตอบเก่าที่มาช้า ไม่ทับของใหม่', () => {
    const old = job('2026-12-23', '09:00')
    const fresh = job('2026-12-23', '10:00')
    let s = M.applyList(M.EMPTY_STORE, 2, ...DEC, [fresh], 1000).store
    const late = M.applyList(s, 1, ...DEC, [old], 2000)
    t.eq(ids(late.store.jobs.get('2026-12-23')), [fresh.id])
    t.eq([late.retry, M.rangeAge(late.store, ...DEC)], [false, 1000], 'ไม่นับว่าสดขึ้นด้วย')
    s = M.applyList(late.store, 3, ...DEC, [], 3000).store
    t.eq([ids(s.jobs.get('2026-12-23')), M.rangeAge(s, ...DEC)], [[], 3000])
  })

  t.test('เพิ่ม/แก้ระหว่างที่คำขอ list ยังวิ่ง: งานใหม่ไม่หาย วันอื่นยังได้ข้อมูล', () => {
    let s = M.applyList(M.EMPTY_STORE, 1, ...DEC, [], 1000).store
    const added = job('2026-12-23', '10:00')
    s = M.applyJobs(s, 3, [added]) // list ที่ส่งไปก่อน (2) ยังไม่ตอบ
    const other = job('2026-12-24')
    const r = M.applyList(s, 2, ...DEC, [other], 2000)
    t.eq([ids(r.store.jobs.get('2026-12-23')), ids(r.store.jobs.get('2026-12-24')), r.retry], [[added.id], [other.id], false])
  })

  t.test('วันที่ยังไม่เคยโหลดแต่คำตอบเก่าไปแล้ว → ขอใหม่ ไม่โชว์ว่า "ไม่มีงาน"', () => {
    const s = M.applyJobs(M.EMPTY_STORE, 5, [job('2026-12-24')])
    t.eq(s.jobs.get('2026-12-24'), undefined, 'วันที่ยังไม่โหลด = ยังไม่รู้')
    const r = M.applyList(s, 4, ...DEC, [], 1000)
    t.eq([r.retry, r.store.jobs.has('2026-12-24'), r.store.jobs.has('2026-12-23')], [true, false, true])
    t.eq(M.rangeAge(r.store, ...DEC), 0, 'ยังไม่ครบ = ต้องโหลด')
  })

  t.test('ย้ายวัน / แก้ / ลบ: ไม่มีงานซ้ำสองวัน เรียงตามเวลา', () => {
    const a = job('2026-12-23', '12:00')
    const b = job('2026-12-24', '09:00')
    const all = job('2026-12-24')
    let s = M.applyList(M.EMPTY_STORE, 1, ...DEC, [a, b, all], 1000).store
    s = M.applyJobs(s, 2, [{ ...a, day: '2026-12-24', start: '08:00' }])
    t.eq([ids(s.jobs.get('2026-12-23')), ids(s.jobs.get('2026-12-24'))], [[], [all.id, a.id, b.id]], 'ทั้งวันก่อน แล้วตามเวลา')
    s = M.applyJobs(s, 3, [{ ...b, title: 'ใหม่' }])
    t.eq(s.jobs.get('2026-12-24').filter(j => j.id === b.id).map(j => j.title), ['ใหม่'])
    s = M.removeJobs(s, 4, [a.id, all.id])
    t.eq(ids(s.jobs.get('2026-12-24')), [b.id])
    const late = M.applyList(s, 3, ...DEC, [a, b, all], 5000).store
    t.eq(ids(late.jobs.get('2026-12-24')), [b.id], 'งานที่ลบแล้วไม่โผล่กลับจากคำตอบเก่า')
  })

  t.test('เครื่องอื่นย้ายงานไปเดือนที่โหลดทีหลัง → หายจากวันเดิมที่ค้างในหน้า', () => {
    const a = job('2026-12-23', '10:00')
    let s = M.applyList(M.EMPTY_STORE, 1, ...DEC, [a], 1000).store
    s = M.applyList(s, 2, '2027-01-10', '2027-01-12', [{ ...a, day: '2027-01-11' }], 2000).store
    t.eq([ids(s.jobs.get('2026-12-23')), ids(s.jobs.get('2027-01-11'))], [[], [a.id]])
  })

  t.test('markStale = โชว์ของเดิมต่อ แต่ต้องโหลดใหม่ ; ของเดิมไม่ถูกแก้ในที่', () => {
    const a = job('2026-12-23')
    const s = M.applyList(M.EMPTY_STORE, 1, ...DEC, [a], 1000).store
    const m = M.markStale(s)
    t.eq([ids(m.jobs.get('2026-12-23')), M.rangeAge(m, ...DEC), M.rangeAge(s, ...DEC)], [[a.id], 0, 1000])
    M.removeJobs(s, 9, [a.id])
    t.eq([ids(s.jobs.get('2026-12-23')), M.EMPTY_STORE.jobs.size], [[a.id], 0])
  })

  // ---------- เรนเดอร์จริง ----------
  const noop = () => {}
  t.test('ตารางเดือน: ป้ายอ่านจอเต็มวัน + จำนวนงาน + Tab หยุดที่เดียว + "+2"', () => {
    const jobs = Array.from({ length: 5 }, (_, i) => job('2026-12-23', `1${i}:00`, { title: `ประชุม ${i}`, done: i === 0 }))
    const html = renderToStaticMarkup(React.createElement(MonthGrid, {
      month: '2026-12', today: '2026-12-23', day: '2026-12-23',
      jobsOf: d => (d === '2026-12-23' ? jobs : d === '2026-12-24' ? null : []), onDay: noop, onMonth: noop, onAdd: noop,
    }))
    t.ok(html.includes('aria-label="วันพุธที่ 23 ธันวาคม 2569 วันนี้ มี 5 งาน"'), 'วันนี้')
    t.ok(html.includes('aria-label="วันพฤหัสบดีที่ 24 ธันวาคม 2569"'), 'ยังไม่โหลด = ไม่บอกว่าไม่มีงาน')
    t.ok(html.includes('aria-label="วันศุกร์ที่ 25 ธันวาคม 2569 ไม่มีงาน"'), 'ว่าง')
    t.eq([(html.match(/tabindex="0"/g) ?? []).length, (html.match(/aria-pressed="true"/g) ?? []).length, (html.match(/aria-current="date"/g) ?? []).length], [1, 1, 1])
    t.eq((html.match(/<button/g) ?? []).length, 35)
    t.ok(html.includes('+2</span>') && html.includes('<b>10:00</b> ประชุม 0'), 'แถบงาน')
    const other = renderToStaticMarkup(React.createElement(MonthGrid, {
      month: '2027-03', today: '2026-12-23', day: '2026-12-23', jobsOf: () => [], onDay: noop, onMonth: noop, onAdd: noop,
    }))
    t.ok(/data-day="2027-03-01" tabindex="0"/.test(other), 'วันที่เลือกไม่อยู่ในตาราง = Tab เข้าวันที่ 1')
  })

  t.test('รายการของวัน: ข้ามคืน / ติ๊กเสร็จ / ข้อความเป็นตัวหนังสือล้วน / ว่าง / กำลังโหลด', () => {
    const el = jobs => renderToStaticMarkup(React.createElement(DayList, { jobs, failed: false, onOpen: noop, onTick: noop, onAdd: noop }))
    const html = el([job('2026-12-23', '22:00', { end: '01:00', title: '<b>x</b>', done: true, group: 'g', group_size: 3 })])
    t.ok(html.includes('ถึง 01:00 วันถัดไป') && html.includes('aria-checked="true"') && html.includes('ชุด 3 วัน'))
    t.ok(html.includes('&lt;b&gt;x&lt;/b&gt;') && !html.includes('<b>x</b>'), 'ข้อความที่พิมพ์ไม่กลายเป็นโค้ด')
    t.ok(el([]).includes('ยังไม่มีงานในวันที่เลือก') && el([]).includes('เพิ่มงาน'))
    t.ok(el(null).includes('กำลังโหลด') && !el(null).includes('ยังไม่มีงาน'))
  })

  // ---------- กติกาไฟล์ ----------
  t.test('agenda.css: ทุกคลาสขึ้นต้น agd- (ไม่กระทบร้านอื่น) + มีทางสำรองของแก้ว/การเคลื่อนไหว', () => {
    const css = t.readText('components/agenda/agenda.css').replace(/\/\*[\s\S]*?\*\//g, '')
    const selectors = css.split('{').slice(0, -1).map(x => x.split(/[;}]/).pop().trim()).filter(x => x && !x.startsWith('@'))
    const loose = selectors.flatMap(x => x.split(',')).map(x => x.trim()).filter(x => !x.includes('.agd-') && !/^(from|to|\d+%)$/.test(x))
    t.eq(loose, [], 'ตัวเลือกที่ไม่มี .agd-')
    for (const q of ['prefers-reduced-transparency', '@supports not ((backdrop-filter']) t.ok(css.includes(q), q)
    // ลดการเคลื่อนไหว: globals.css ปิดให้ทุก element อยู่แล้ว (agenda.css จึงไม่ต้องมีซ้ำ) — ถ้ากติกานั้นหาย ข้อนี้ต้องแดง
    t.ok(/@media \(prefers-reduced-motion: reduce\) \{\s*\*:not\(\.animate-spin\),[\s\S]{0,60}?animation: none !important/.test(t.readText('app/globals.css')), 'globals.css ปิดการเคลื่อนไหว')
    t.eq(css.match(/(?:left|margin-left|padding-left|inset)\s*:[^;]*15rem/g), null, 'หลบเมนูด้วย --nav-w ไม่ใช่เลขตายตัว')
  })
}
