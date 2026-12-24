// ===== งานของ b.oncloud ในตารางงาน (24/12/2569) — ฝั่งหน้าจอ/widget =====
// ฐานข้อมูล: tools/db-tests/tests/122-agenda-wedding.mjs ; ชื่อทั้งหมดแต่งขึ้น
// วิธีรัน:  node tools/seat-tests/run.mjs agenda-wed
import path from 'node:path'
import { createRequire } from 'node:module'
import { installTsxHooks } from './lib/tsx-hooks.mjs'

const BOOKING = '44444444-4444-4444-8444-444444444444'
const RAW = {
  id: '55555555-5555-4555-8555-555555555555', day: '2027-01-09', start: '05:30', end: '11:30', title: 'คุณเอ & คุณบี · พิธีเช้า', place: 'บ้านสวนสมมุติ',
  note: 'ทีมถึง 05:30 เริ่มงาน 07:09\nการแต่งกาย: <b>โทนครีม</b>', color: 3, done: false, group: null, group_size: 1, updated_at: '2026-12-24T00:00:00Z', by: 'b.oncloud',
  wed: { booking: BOOKING, map: 'https://maps.app.goo.gl/abc' },
}

export default async function (t) {
  installTsxHooks()
  const require = createRequire(path.join(t.repo, 'package.json'))
  const React = require('react')
  const { renderToStaticMarkup } = require('react-dom/server')
  const html = (C, props) => {
    const err = console.error
    console.error = () => {} // React เตือน useLayoutEffect ตอนเรนเดอร์ฝั่งเซิร์ฟเวอร์
    try { return renderToStaticMarkup(React.createElement(C, props)) } finally { console.error = err }
  }
  const C = await t.load('lib/agendaClient.ts')
  const S = await t.load('lib/agendaServer.ts')
  const M = await t.load('components/agenda/model.ts')
  const parse = wed => C.parseAgendaJobs([{ ...RAW, wed }])?.[0]?.wed
  const [job] = C.parseAgendaJobs([RAW])

  t.test('อ่านจากฐานข้อมูล: มี wed = ครบ ; ไม่มี/ว่าง (ยังไม่รัน fix-36, งานที่พิมพ์เอง) = null', () => {
    t.eq(job.wed, RAW.wed)
    for (const v of [undefined, null, '', 'x', 0, false]) t.eq(parse(v), null, String(v))
    const { wed: _drop, ...old } = RAW
    t.eq(C.parseAgendaJobs([old])[0].wed, null)
    t.eq(parse({ booking: null, map: null }), { booking: null, map: null }, 'แฟน: เห็นงาน ไม่มีลิงก์หลังร้าน')
  })

  t.test('ค่าที่จะเป็นลิงก์: แผนที่ต้องเป็น http(s) ; เลขงานต้องเป็น uuid ; อย่างอื่นทิ้ง', () => {
    for (const [map, want] of [['http://maps.test/x', 'http://maps.test/x'], [' https://maps.test/x ', 'https://maps.test/x'], ['HTTPS://maps.test', 'HTTPS://maps.test'],
      ['javascript:alert(1)', null], ['data:text/html,x', null], ['//evil.test', null], ['/users', null], ['https://', null], ['https://a b', null], ['บ้านเจ้าสาว', null], ['', null], [5, null]]) {
      t.eq(parse({ booking: BOOKING, map }).map, want, String(map))
    }
    for (const b of ['../users', `${BOOKING}/../x`, '', 7, null, 'x']) t.eq(parse({ booking: b, map: null }).booking, null, String(b))
  })

  t.test('แถวงาน: บอกว่ามาจาก b.oncloud ไม่ใช่ "ลงโดย" ; ติ๊กเสร็จได้ ; นับว่าต้องโหลดเบื้องหลัง', async () => {
    const { JobRow } = await t.load('components/agenda/DayList.tsx')
    const h = html(JobRow, { job, onOpen() {}, onTick() {} })
    t.ok(/aria-label="[^"]*พิธีเช้า จาก b\.oncloud แตะเพื่อเปิด"/.test(h) && !h.includes('ลงโดย'), h)
    t.ok(h.includes('<span>b.oncloud</span>') && h.includes('lucide-camera') && !h.includes('lucide-user'), 'ป้าย')
    t.ok(h.includes('role="checkbox"'), 'ปุ่มเสร็จแล้ว')
    const store = M.applyList(M.EMPTY_STORE, 1, '2027-01-09', '2027-01-09', [job], 1000).store
    t.eq(M.isShared(store), true)
  })

  t.test('แผ่นรายละเอียด: ครบ อ่านอย่างเดียว ไม่มีช่องกรอก/ปุ่มลบ/บันทึก ; ลิงก์ปลอดภัย ; ข้อความเป็นตัวอักษรธรรมดา', async () => {
    const Sheet = (await t.load('components/agenda/WedJobSheet.tsx')).default
    const show = (over = {}) => html(Sheet, { job: { ...job, ...over }, onClose() {} })
    const h = show()
    for (const s of ['คุณเอ &amp; คุณบี · พิธีเช้า', 'งานจาก b.oncloud', M.fullDayLabel('2027-01-09'), '05:30–11:30', 'บ้านสวนสมมุติ', 'ทีมถึง 05:30 เริ่มงาน 07:09', '&lt;b&gt;โทนครีม&lt;/b&gt;', 'เปิดใน b.oncloud']) t.ok(h.includes(s), s)
    for (const s of ['<input', '<textarea', 'บันทึก', 'agd-btn-del', 'role="switch"', '<b>โทนครีม']) t.ok(!h.includes(s), `ไม่ควรมี ${s}`)
    t.ok(h.includes(`href="/wedding/bookings/${BOOKING}"`), 'ไปหน้างาน')
    t.ok(/href="https:\/\/maps\.app\.goo\.gl\/abc" target="_blank" rel="noopener noreferrer"/.test(h), 'แผนที่')
    t.ok(!/bookings\/[^"]*" target/.test(h), 'หน้าต่างเดิม: หน้าเข้าสู่ระบบจำที่หมายได้')
    const mate = show({ wed: { booking: null, map: null } })
    t.ok(!mate.includes('href=') && mate.includes('>ปิด<'), 'ไม่มีสิทธิ์ b.oncloud = ไม่มีลิงก์')
    const bare = show({ start: null, end: null, place: '', note: '', done: true, wed: { booking: null, map: null } })
    t.ok(bare.includes('ทั้งวัน') && !bare.includes('lucide-map-pin') && !bare.includes('agd-wed-note') && bare.includes('เสร็จแล้ว') && !bare.includes('null'), bare)
  })

  t.test('แตะงาน b.oncloud = แผ่นอ่านอย่างเดียว ; งานอื่น/งานใหม่ = แผ่นแก้เดิม', () => {
    const src = t.readText('components/agenda/AgendaApp.tsx').replace(/\s+/g, ' ')
    t.ok(src.includes('{sheet?.job?.wed ? ( <WedJobSheet job={wedJob ?? sheet.job} onClose={() => setSheet(null)} /> ) : sheet && ( <JobSheet'), 'เลือกแผ่น')
    t.ok(src.includes('sheetOpen: sheet !== null && !sheet.job?.wed }'), 'เปิดแผ่น b.oncloud ค้างไว้ = ยังโหลดเบื้องหลัง')
  })

  t.test('แผ่นที่เปิดค้างไว้ตามข้อมูลล่าสุด: แก้/ย้ายวัน = เปลี่ยนตาม ; เลื่อน/ยกเลิก = หาย ; วันยังไม่ได้โหลด/เน็ตหลุด = ของเดิม', () => {
    const load = (s, n, jobs, from = '2027-01-09', to = '2027-01-12') => M.applyList(s, n, from, to, jobs, n).store
    const one = load(M.EMPTY_STORE, 1, [job])
    t.eq(M.liveJob(one, job), job)
    t.eq(M.liveJob(load(one, 2, [{ ...job, start: '06:00' }]), job).start, '06:00', 'แก้เวลา')
    t.eq(M.liveJob(load(one, 2, [{ ...job, day: '2027-01-12' }]), job).day, '2027-01-12', 'ย้ายวันในช่วงที่โหลด')
    t.eq(M.liveJob(load(one, 2, []), job), null, 'ยกเลิก')
    t.eq(M.liveJob(load(M.EMPTY_STORE, 1, [], '2027-02-01', '2027-02-02'), job), job, 'วันของงานยังไม่ได้โหลด = ไม่เดาว่าหาย')
  })

  t.test('ข้อมูลที่ส่งไป widget: ไม่มีรายละเอียด/ลิงก์หลังร้าน ; ชื่อร้านไม่โดนตัด', () => {
    const src = t.readText('lib/agendaServer.ts')
    t.ok(/export type WidgetJob = Pick<AgendaJob, 'id' \| 'day' \| 'start' \| 'end' \| 'title' \| 'place' \| 'color' \| 'done' \| 'by'>/.test(src), 'ช่องที่ส่ง')
    t.ok(typeof S.handleWidgetRequest === 'function')
    const code = t.readText('public/widget/agenda.js').replace(/\r\n/g, '\n')
    const body = code.slice(code.indexOf('  const name = (by, max) => {')).split('\n  }\n')[0] + '\n  }'
    const name = new Function(`${body}; return name`)()
    t.eq([name('b.oncloud', 7), name('b.oncloud', 9), name('ต้นกล้า', 12), name('ชื่อยาวมากจริงๆ', 7).endsWith('…')], ['b.oncloud', 'b.oncloud', 'ต้นกล้า', true])
  })

  t.test('ไฟล์ SQL อยู่ในคู่มือ และรันหลัง fix-35', () => {
    const f = 'supabase-fix-36-agenda-wedding.sql'
    t.ok(t.exists(f))
    for (const file of ['README.md', 'tools/db-tests/run.mjs']) {
      const s = t.readText(file)
      const [a, b, z] = ['supabase-fix-35-agenda-team.sql', f, 'supabase-fix-27-grants.sql'].map(x => s.lastIndexOf(file === 'README.md' ? `. \`${x}\`` : `'${x}'`))
      t.ok(a > 0 && a < b && b < z, `${file}: ${a} ${b} ${z}`)
    }
  })
}
