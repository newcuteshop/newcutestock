// ===== ร้านเช่ารถ: ภาพรวมวันนี้ + ปฏิทินรถ + หารถว่าง + งดให้เช่า (ไม่แตะเน็ต/ฐานข้อมูล ; ชื่อ เบอร์ ทะเบียนแต่งขึ้น) =====
// วิธีรัน:  node tools/seat-tests/run.mjs cars-home
import path from 'node:path'
import { createRequire, registerHooks } from 'node:module'
import { pathToFileURL } from 'node:url'
import { installTsxHooks } from './lib/tsx-hooks.mjs'
import { mountHook } from './lib/hook-harness.mjs'

const js = code => ({ url: 'data:text/javascript,' + encodeURIComponent(code), format: 'module', shortCircuit: true })
const harness = new URL('./lib/hook-harness.mjs', import.meta.url).href

export default async function (t) {
  installTsxHooks()
  registerHooks({
    resolve(s, ctx, next) {
      const from = ctx.parentURL ?? ''
      if (/\/(components|app|lib)\//.test(from)) {
        if (s === 'react' && from.includes('?hook')) return js(`export * from '${harness}';export const useId=()=>'x'`)
        if (s === '@/lib/carsRpc' && from.includes('?hook')) return next(pathToFileURL(path.join(t.repo, 'lib/carsRpc.ts')).href + '?hook', ctx) // ชุดของตัวเอง: ไฟล์ทดสอบอื่นอาจโหลดตัวนี้พร้อมฐานข้อมูลจำลองอีกแบบไปแล้ว
        if (s === 'next/link') return next(pathToFileURL(path.join(t.repo, 'node_modules/next/link.js')).href, ctx)
        if (s === 'next/dynamic') return js('export default()=>()=>null')
        if (s === 'next/navigation') return js('export const useRouter=()=>({refresh(){},push(){}})')
        // จดคำสั่งที่ส่งไปฐานข้อมูล แล้วตอบด้วย globalThis.__reply
        if (s === '@/lib/supabase/client') return js('export const createClient=()=>({rpc:(f,a)=>({abortSignal:async()=>{globalThis.__calls.push([f,a]);return globalThis.__reply}})})')
      }
      return next(s, ctx)
    },
  })
  const require = createRequire(path.join(t.repo, 'package.json'))
  const { createElement: h } = require('react')
  const { renderToStaticMarkup } = require('react-dom/server')
  const html = (C, p) => renderToStaticMarkup(h(C, p)).replace(/<!-- -->/g, '')
  const text = (C, p) => html(C, p).replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ')
  const L = await t.load('lib/cars.ts'), M = await t.load('components/cars/calendar/calendarModel.ts'), H = await t.load('components/cars/home/homeModel.ts')
  const { default: Home } = await t.load('components/cars/home/HomeClient.tsx')
  const { default: Calendar } = await t.load('components/cars/calendar/CalendarClient.tsx')
  const { default: Finder } = await t.load('components/cars/calendar/FreeFinder.tsx')
  const { default: Block } = await t.load('components/cars/calendar/BlockDialog.tsx')

  const T = (d, tm = '10:00') => L.fromBkkParts(`2026-12-${d}`, tm)
  const now = Date.parse(T(26, '12:00'))
  const car = (id, o = {}) => ({ id, plate: `1กข ${id}`, brand: 'ทดสอบ', model: 'รุ่นหนึ่ง', seats: 5, fuel: 'ev', rates: [{ min: 1, price: 2500 }, { min: 4, price: 2300 }], deposit: 5000, photos: [], status: 'ready', odo: 0, tax_due: null, prb_due: null, ins_due: null, service_day: null, service_odo: null, ...o })
  const row = (id, status, from, to, o = {}) => ({ id, code: `CR-${id}`, status, car_id: '1', customer_id: 'c', name: `ลูกค้า ${id}`, phone: '0812345678', line: '', black: false, start_at: from, end_at: to, out_at: status === 'out' || status === 'done' ? from : null, in_at: status === 'done' ? to : null, days: 1, total: 2500, deposit: 5000, paid: 2500, held: 0, due: 0, contract_ok: true, hold_until: null, pickup_place: 'ที่ร้าน', return_place: 'ที่ร้าน', send_by: '', take_by: '', created_at: from, ...o })
  const home = (rows, o = {}) => H.parseHome({ now: T(26, '12:00'), today: '2026-12-26', rows, blocks: [], income_today: 1500, ...o })
  const boot = (cars, manager = false, settings = {}) => L.parseCarBoot({ now: T(26, '12:00'), today: '2026-12-26', manager, me: '', settings, cars })

  t.test('เรื่องที่ต้องทำ: ด่วนสุดก่อน 1 ใบ 1 แถว', () => {
    const list = H.todoList([
      row('ประกัน', 'done', T(24), T(25), { held: 5000 }), row('ค้าง', 'done', T(24), T(25), { due: 800, held: 5000 }),
      row('สัญญา', 'booked', T(27), T(28), { contract_ok: false }), row('ล็อกหมด', 'hold', T(28), T(29), { hold_until: T(26, '11:00') }),
      row('รอมัดจำ', 'hold', T(28), T(29), { hold_until: T(26, '20:00') }), row('มารับช้า', 'booked', T(26, '09:00'), T(27)),
      row('เกินกำหนด', 'out', T(24), T(26, '09:00'), { due: 100 }), row('ไกล', 'booked', T(31), T(31, '20:00'), { contract_ok: false, due: 2500 }), row('ปกติ', 'out', T(26), T(28)),
    ], now)
    t.eq(list.map(x => x.row.id), ['เกินกำหนด', 'มารับช้า', 'ล็อกหมด', 'รอมัดจำ', 'สัญญา', 'ค้าง', 'ประกัน'])
    t.eq(list.map(x => !!x.handover), [true, true, false, false, false, false, false])
    t.ok(list[0].title.includes('3 ชม.') && list[0].what.includes('คิวต่อ') && list[0].more[0] === 'ค้างชำระ ฿100', JSON.stringify(list[0]))
    t.eq(list[5].more, ['ยังไม่คืนเงินประกัน ฿5,000'])
    t.eq(H.todoList([row('คืนเงิน', 'done', T(24), T(25), { due: -300 })], now)[0].title, 'ต้องคืนเงินลูกค้า ฿300')
  })
  t.test('ข้อมูลที่สัญญายังขาด: ช่องที่ขาดแล้วส่งไม่ได้แยกจากช่องที่ควรเติม ; รถเลิกใช้ไม่นับ ; ครบ = ไม่มีการ์ด', async () => {
    const { default: Info, contractInfo } = await t.load('components/cars/home/ContractInfo.tsx'), { DEFAULT_CAR_SETTINGS: S } = await t.load('lib/cars.ts')
    const full = { brand: 'B', model: 'M', plate: 'ก1', status: 'ready', color: 'ขาว', vin: 'V', engine_no: 'E', engine_size: '1', ins_company: 'I', ins_policy: 'P', tax_due: '2020-01-01', prb_due: '2030-01-01', ins_due: '2030-01-01' }
    const shop = { ...S, lessor_name: 'ก', lessor_id_no: '1100000000008', lessor_address: 'ก', phone: '1' }, html = (rows, must) => require('react-dom/server').renderToStaticMarkup(h(Info, { rows, must }))
    const rows = contractInfo({ settings: { ...shop, lessor_address: '' }, cars: [{ ...full, id: 'a', vin: '' }, { ...full, id: 'b' }, { ...full, id: 'c', vin: '', status: 'off' }] })
    t.eq(rows.map(x => [x.key, x.href, x.must, x.more]), [['shop', '/cars/settings#shop', 'ที่อยู่ผู้ให้เช่า', ''], ['a', '/cars/fleet/a/edit', '', 'เลขตัวถัง']], 'เอกสารหมดอายุมีการ์ดของตัวเองอยู่แล้ว')
    const top = html(rows, true), low = html(rows)
    t.eq([top.includes('ที่อยู่ผู้ให้เช่า'), top.includes('เลขตัวถัง'), low.includes('เลขตัวถัง'), low.includes('ที่อยู่ผู้ให้เช่า')], [true, false, true, false])
    t.eq([html(contractInfo({ settings: shop, cars: [{ ...full, id: 'b' }] }), true), html(contractInfo({ settings: shop, cars: [{ ...full, id: 'b' }] }))], ['', ''])
  })

  t.test('รถว่างตอนนี้: คันที่ยังไม่คืน/จองทับเวลานี้/งด/ซ่อม ไม่นับ', () => {
    const cars = ['1', '2', '3', '4', '5'].map(id => car(id, id === '5' ? { status: 'repair' } : {}))
    const rows = [row('a', 'out', T(24), T(25)), row('b', 'booked', T(26, '11:00'), T(27), { car_id: '2' }), row('c', 'hold', T(26, '11:00'), T(27), { car_id: '4', hold_until: T(26, '11:30') }), row('d', 'booked', T(29), T(30), { car_id: '4' })]
    const free = H.freeNow(cars, rows, [{ id: 'k', car_id: '3', start_at: T(26, '08:00'), end_at: T(27), reason: '' }], now)
    t.eq(free.map(x => [x.car.id, x.next?.id]), [['4', 'd']])
  })
  t.test('ปฏิทิน: ช่วงว่างของวัน + รถเลยกำหนดไม่ว่างวันนี้', () => {
    const d = (day, rows, blocks = []) => { const x = M.carDay('1', `2026-12-${day}`, rows, blocks, now); return [M.gapText(x, `2026-12-${day}`), x.open] }
    const rows = [row('a', 'booked', T(28), T(30))]
    t.eq([27, 28, 29, 30].map(x => d(x, rows)), [['ว่างทั้งวัน', true], ['ว่างถึง 10:00', false], ['ไม่ว่าง', false], ['ว่างตั้งแต่ 10:00', true]])
    t.eq(d(30, [...rows, row('b', 'booked', T(30, '14:00'), T(31))]), ['ว่าง 10:00 ถึง 14:00', false])
    t.eq([d(26, [row('a', 'out', T(24), T(25))]), d(27, [row('a', 'out', T(24), T(25))])], [['ไม่ว่าง', false], ['ว่างทั้งวัน', true]])
    t.eq([d(25, []), d(26, [])], [['ไม่ว่าง', false], ['ว่างตั้งแต่ 12:00', true]], 'วันที่ผ่านมา / วันนี้นับจากตอนนี้')
    t.eq(M.eventsOf([row('a', 'booked', T(26), T(27)), row('h', 'hold', T(26, '08:00'), T(26, '20:00')), row('z', 'done', T(25), T(26, '09:00'))], '2026-12-26').map(e => [e.row.id, e.kind, e.done]), [['h', 'out', false], ['z', 'in', true], ['a', 'out', false]])
  })
  t.test('หารถว่าง: ราคาตามจำนวนวัน / ชนคิว / คิวติดกัน / ซ่อม / ช่วงวันที่อ่าน', () => {
    const rows = [row('a', 'booked', T(28), T(29)), row('b', 'booked', T(31, '11:00'), T(31, '20:00'), { car_id: '2' })]
    const list = M.findFree([car('1'), car('2'), car('3', { status: 'repair' }), car('4', { status: 'off' })], { now: '', rows, blocks: [] }, T(27), T(31), now, { grace_hours: 1, buffer_hours: 2 })
    t.eq(list.map(x => [x.car.id, x.days, x.price, x.total, x.no === '', x.warn !== '']), [['2', 4, 2300, 9200, true, true], ['1', 4, 2300, 9200, false, false], ['3', 4, 2300, 9200, false, false]])
    t.ok(list[1].no.includes('CR-a'), list[1].no)
    t.eq(M.searchRange('2027-01-10', '2027-01-12', '2026-12-26'), { p_from: '2026-12-26', p_to: '2027-01-13' })
    t.eq(M.searchRange('2027-06-10', '2027-06-12', '2026-12-26').p_from, '2027-06-09')
  })
  t.test('หน้าภาพรวม: ตัวเลข ปุ่ม และสิทธิ์', () => {
    const rows = [row('a', 'booked', T(26, '15:00'), T(27), { send_by: 'พี่เอ' }), row('b', 'done', T(25), T(26, '09:00')), row('late', 'out', T(24), T(26, '10:00'), { car_id: '2' })]
    const cars = [car('1', { tax_due: '2026-12-30' }), car('2')]
    const staff = text(Home, { boot: boot(cars), home: home(rows) })
    t.ok(staff.includes('ส่งแล้ว 0 เหลือ 1') && staff.includes('รับแล้ว 1 เหลือ 1') && staff.includes('จากทั้งหมด 2 คัน') && staff.includes('฿1,500'), staff.slice(0, 900))
    t.ok(staff.includes('คนส่ง พี่เอ') && staff.includes('ภาษีรถ อีก 4 วัน'), staff)
    t.ok(!staff.includes('กำไร') && !staff.includes('30 วันล่าสุด'), 'พนักงานไม่เห็นยอดเดือน')
    const boss = home(rows, { income_month: 9000, income_last: 7000, expense_month: 9500.5, days: [{ day: '2026-12-26', amount: 1500 }] })
    const page = html(Home, { boot: boot(cars, true), home: boss })
    t.ok(page.includes('-฿500.50') && page.includes('฿7,000') && page.includes('26/12/2569'), 'กำไรติดลบ + เดือนก่อน + ตารางรายวัน')
    t.ok(page.includes('href="/cars/handover/late"') && page.includes('href="/cars/handover/a"') && page.includes('href="tel:0812345678"') && page.includes('/cars/fleet/1'))
  })
  t.test('ร้านเปิดใหม่ / ข้อมูลว่าง: ไม่พัง ลิงก์ตรงสิทธิ์', () => {
    const none = { home: H.parseHome(null) }
    t.ok(html(Home, { boot: boot([], true), ...none }).includes('href="/cars/fleet/new"'))
    const staff = html(Home, { boot: boot([]), ...none })
    t.ok(!staff.includes('/cars/fleet/new') && !staff.includes('/cars/settings') && staff.includes('ให้ผู้จัดการร้านทำ'))
    t.ok(text(Home, { boot: boot([car('1', { rates: [] })]), home: home([]) }).includes('ไม่มีเรื่องค้าง'))
    t.ok(text(Calendar, { boot: boot([]), initialMonth: '2026-12', initialCar: '', initial: M.parseCal(null) }).includes('ยังไม่มีรถในร้าน'))
  })
  t.test('หน้าปฏิทิน: ผัง + ปฏิทินย่อ + รายคัน', () => {
    const cal = M.parseCal({ now: T(26, '12:00'), rows: [row('a', 'booked', T(26), T(28))], blocks: [{ id: 'k', car_id: '2', start_at: T(25, '00:00'), end_at: T(28, '00:00'), reason: 'เข้าศูนย์' }] })
    const page = html(Calendar, { boot: boot([car('1'), car('2'), car('3')]), initialMonth: '2026-12', initialCar: '', initial: cal })
    t.ok(page.includes('ธันวาคม 2569') && page.includes('href="/cars/rentals/a"') && page.includes('งดให้เช่า · เข้าศูนย์') && page.includes('ศ. 25 ธ.ค. ถึง อา. 27 ธ.ค. ทั้งวัน'))
    t.ok(page.includes('/cars/rentals/new?car=3&amp;from=2026-12-26') && !page.includes('new?car=2&amp;from'), 'คันที่งดอยู่ไม่มีปุ่มจอง')
    t.ok(html(Finder, { cars: [], settings: L.DEFAULT_CAR_SETTINGS, today: '2026-12-26', day: '2026-12-31', onClose() {} }).includes('value="2027-01-01"'))
  })
  t.test('ตารางเดือน: ข้อความในช่องวัน รวมทุกคัน เรียงตามเวลา', () => {
    const cars = [car('1'), car('2'), car('3', { status: 'repair' })]
    const rows = [row('a', 'booked', T(27, '14:00'), T(29, '11:00')), row('b', 'booked', T(27, '09:00'), T(27, '18:00'), { car_id: '2' }), row('c', 'cancelled', T(27), T(28))]
    const blocks = [{ id: 'k', car_id: '2', start_at: T(28, '00:00'), end_at: T(29, '00:00'), reason: 'เข้าศูนย์' }]
    const words = d => { const x = M.daySum(cars, `2026-12-${d}`, rows, blocks, now); return [x.list.map(e => M.itemShort(e, `2026-12-${d}`, now)), x.ready, x.free.map(c => c.id)] }
    const n = rows[0].name
    t.eq(words(27), [[`รับ 09:00 ${rows[1].name}`, `รับ 14:00 ${n}`], 2, ['2']])
    t.eq(words(28), [[n, 'งดให้เช่า เข้าศูนย์'].sort((a, b) => (a === n ? -1 : 1)), 2, []])
    t.eq(words(29), [[`คืน 11:00 ${n}`], 2, ['1', '2']])
    t.eq(words(30), [[], 2, ['1', '2']])
    const five = ['1', '2', '4', '5', '6'].map(k => car(k)), long = ['1', '2', '4'].map(k => row(`m${k}`, 'out', T(20), T(30), { car_id: k }))
    const busy = M.daySum(five, '2026-12-28', [...long, row('in', 'out', T(26), T(28, '15:00'), { car_id: '5' }), row('go', 'booked', T(28, '10:00'), T(30), { car_id: '6' })], [], now)
    t.eq(busy.list.map(e => e.row.id), ['go', 'in', 'm1', 'm2', 'm4'], 'งานรับ-คืนของวันขึ้นก่อน')
    const late = M.daySum([car('1')], '2026-12-26', [row('z', 'out', T(20), T(25))], [], now)
    t.ok(M.itemShort(late.list[0], '2026-12-26', now).startsWith('เลยกำหนดคืน') && !M.itemShort(late.list[0], '2026-12-22', now).startsWith('เลย'))
  })
  const { default: Board } = await import(pathToFileURL(path.join(t.repo, 'components/cars/calendar/MonthBoard.tsx')).href + '?hook')
  await t.test('ตารางเดือน: ชี้ด้วยเมาส์แล้วการ์ดขยาย แตะด้วยนิ้วไม่ขยาย กดแล้วเลือกวัน', () => {
    const got = [], m = mountHook(Board, { month: '2026-12', today: '2026-12-26', selected: '2026-12-26', cars: [car('1')], rows: [row('a', 'booked', T(27), T(29))], blocks: [], now, onSelect: d => got.push(d) })
    const all = (n, ok, out = []) => { if (Array.isArray(n)) n.forEach(x => all(x, ok, out)); else if (n && typeof n === 'object' && n.props) { if (ok(n)) out.push(n); all(n.props.children, ok, out) } return out }
    const days = () => all(m.result, n => n.type === 'button'), lift = () => all(m.result, n => n.props.spot)
    const el = { offsetLeft: 10, offsetTop: 20, offsetWidth: 100, offsetHeight: 108, matches: () => true }
    t.eq([days().length % 7, days().filter(n => n.props['aria-current'] === 'date').length, lift().length], [0, 1, 0])
    const at = days().findIndex(n => n.props['aria-current'] === 'date') + 1
    days()[at].props.onPointerEnter({ pointerType: 'touch', currentTarget: el }); m.flush(); t.eq(lift().length, 0)
    days()[at].props.onPointerEnter({ pointerType: 'mouse', currentTarget: el }); m.flush(); t.eq(lift().map(n => n.props.spot), [{ day: '2026-12-27', x: 10, y: 20, w: 100, h: 108 }])
    all(m.result, n => n.props.onPointerLeave)[0].props.onPointerLeave(); m.flush(); t.eq(lift().length, 0)
    days()[at].props.onFocus({ currentTarget: el }); m.flush(); t.eq(lift().length, 1); days()[at].props.onBlur(); m.flush(); t.eq(lift().length, 0)
    days()[at].props.onClick(); t.eq(got, ['2026-12-27'])
    t.ok(days()[at].props['aria-label'].includes('ไม่มีรถว่าง') && days()[at].props['aria-label'].includes('รับ '))
  })
  const { default: BlockHook } = await import(pathToFileURL(path.join(t.repo, 'components/cars/calendar/BlockDialog.tsx')).href + '?hook')
  const find = (n, ok) => { if (!n || typeof n !== 'object') return null; if (Array.isArray(n)) { for (const x of n) { const r = find(x, ok); if (r) return r } return null } return n.props && ok(n) ? n : find([n.props?.children, n.props?.footer], ok) }
  const label = n => [n.props.children].flat(9).filter(x => typeof x === 'string').join('')
  const press = async (m, word) => { find(m.result, n => n.type === 'button' && label(n).includes(word)).props.onClick(); await new Promise(r => setTimeout(r, 40)); m.flush() }
  await t.test('งดให้เช่า: ทั้งวันส่งเที่ยงคืนถึงเที่ยงคืน / ชนคิวบอกวิธีแก้ / ลบต้องยืนยัน', async () => {
    t.ok(html(Block, { cars: [car('1')], carId: '', initial: null, day: '2026-12-28', onClose() {}, onSaved() {} }).includes('28/12/2569'))
    globalThis.__calls = []
    globalThis.__reply = { data: null, error: { code: '23P01', message: 'รถไม่ว่าง ชนกับ CR-a' } }
    const saved = []
    const m = mountHook(BlockHook, { cars: [car('1')], carId: '1', initial: null, day: '2026-12-28', onClose() {}, onSaved: b => saved.push(b) })
    await press(m, 'บันทึก')
    const msg = find(m.result, n => n.props.tone === 'err' && n.props.text)
    t.ok(msg.props.text.includes('CR-a') && msg.props.text.includes('งดทั้งวัน') && saved.length === 0)
    globalThis.__reply = { data: null, error: null }
    await press(m, 'บันทึก')
    const [a, b] = globalThis.__calls
    t.eq([b[1].p_car, b[1].p_from, b[1].p_to, b[1].p_id === a[1].p_id], ['1', T(28, '00:00'), T(29, '00:00'), true], 'กดซ้ำใช้รหัสเดิม')
    t.eq(saved[0].id, a[1].p_id)
    const old = { id: 'k', car_id: '1', start_at: T(28, '13:00'), end_at: T(29, '15:00'), reason: 'ใช้เอง' }
    const e = mountHook(BlockHook, { cars: [car('1')], carId: '1', initial: old, onClose() {}, onSaved: x => saved.push(x) })
    await press(e, 'ลบช่วงนี้')
    t.eq(globalThis.__calls.length, 2, 'ยังไม่ลบจนกว่าจะยืนยัน')
    e.result.props.onConfirm()
    await new Promise(r => setTimeout(r, 5))
    t.eq([globalThis.__calls[2], saved[1]], [['car_delete_block', { p_id: 'k' }], null])
  })
}
