// ===== ร้านเช่ารถ: ลูกค้า (ฟอร์ม คนซ้ำ ใบสั่ง ลบรูปบัตร) — ไม่แตะเน็ต/ฐานข้อมูล ; ชื่อ เบอร์ เลขบัตร แต่งขึ้น =====
// วิธีรัน:  node tools/seat-tests/run.mjs cars-customers
import path from 'node:path'
import { createRequire, registerHooks } from 'node:module'
import { pathToFileURL } from 'node:url'
import { installTsxHooks } from './lib/tsx-hooks.mjs'

const js = code => ({ url: 'data:text/javascript,' + encodeURIComponent(code), format: 'module', shortCircuit: true })

export default async function (t) {
  installTsxHooks()
  registerHooks({
    resolve(specifier, context, next) {
      if (/\/(components|app|lib)\//.test(context.parentURL ?? '')) {
        if (specifier === 'next/link') return next(pathToFileURL(path.join(t.repo, 'node_modules/next/link.js')).href, context)
        if (specifier === 'next/navigation') return js('export const usePathname=()=>"/cars/customers";export const useSearchParams=()=>new URLSearchParams(globalThis.__cusQuery??"");export const useRouter=()=>({refresh(){},push(){},replace(){}})')
        if (specifier === '@/lib/supabase/client') return js('export const createClient=()=>({rpc:()=>({abortSignal:async()=>({data:null,error:null})})})')
      }
      return next(specifier, context)
    },
  })
  const require = createRequire(path.join(t.repo, 'package.json'))
  const { createElement: h } = require('react')
  const { renderToStaticMarkup } = require('react-dom/server')
  const html = (C, p) => renderToStaticMarkup(h(C, p)).replace(/<!-- -->/g, '')
  const M = await t.load('components/cars/customers/customerModel.ts')
  const { parseCarBoot } = await t.load('lib/cars.ts')
  const load = async f => t.load(`components/cars/customers/${f}.tsx`)
  const TODAY = '2026-12-26'

  const cus = (o = {}) => ({
    ...M.toForm({}), id: 'aaaaaaaa-0000-4000-8000-000000000001', name: 'สมชาย ทดสอบ', phone: '081-234-5678', created_at: '2026-01-05T03:00:00Z', updated_at: '2026-01-05T03:00:00.123456Z', ...o,
  })
  const row = (o = {}) => ({
    id: 'bbbbbbbb-0000-4000-8000-000000000001', code: 'CR6912-001', status: 'done', car_id: 'car1', customer_id: cus().id, name: 'สมชาย ทดสอบ', phone: '081-234-5678', line: '', black: false,
    start_at: '2026-12-01T03:00:00Z', end_at: '2026-12-03T03:00:00Z', out_at: '2026-12-01T03:10:00Z', in_at: '2026-12-03T08:00:00Z', days: 2, total: 5000, deposit: 5000, paid: 4500, held: 0, due: 500,
    contract_ok: true, hold_until: null, pickup_place: '', return_place: '', send_by: '', take_by: '', created_at: '2026-11-30T03:00:00Z', ...o,
  })
  const boot = parseCarBoot({ now: '2026-12-26T05:00:00Z', today: TODAY, manager: true, me: 'บอส', settings: {}, cars: [{ id: 'car1', brand: 'BYD', model: 'SEALION 7', plate: '1กข 1234', status: 'ready' }] })

  t.test('เบอร์: เก็บแบบอ่านง่าย +66 = 0 เบอร์ต่างประเทศคงเครื่องหมาย + ไว้', () => {
    t.eq(['0812345678', '+66 81 234 5678', '๐๘๑-๒๓๔-๕๖๗๘', '021234567', '+44 7700 900123', '', '+'].map(M.cleanPhone), ['081-234-5678', '081-234-5678', '081-234-5678', '02-123-4567', '+447700900123', '', ''])
    t.eq([M.searchTerm(' +66 81-234 5678 '), M.searchTerm('สมชาย  ใจดี'), M.searchTerm('5678')], ['0812345678', 'สมชาย ใจดี', '5678'])
    t.eq([M.presetFrom('สมหญิง'), M.presetFrom('0812345678'), M.presetFrom('1-1111-11111-11-9'), M.presetFrom(' ')], [{ name: 'สมหญิง' }, { phone: '081-234-5678' }, { id_no: '1111111111119' }, undefined])
  })

  t.test('ตรวจฟอร์ม: ต้องมีชื่อและช่องทางติดต่อ, ปี พ.ศ. ในช่อง ค.ศ., บัญชีดำต้องมีเหตุผล', () => {
    const keys = (o, manage = true) => Object.keys(M.customerErrors({ ...M.toForm({}), name: 'ก', phone: '0812345678', ...o }, TODAY, manage))
    t.eq(keys({}), [])
    t.eq(keys({ name: ' ', phone: '' }), ['name', 'phone'])
    t.eq(keys({ phone: '', line: 'somchai' }), [])
    t.eq(keys({ phone: '0812345678, 0898765432' }), ['phone'])
    t.eq(keys({ license_exp: '2569-12-31' }), ['license_exp'])
    t.eq(keys({ license_day: '2027-01-01' }), ['license_day'])
    t.eq(keys({ license_day: '2025-01-01', license_exp: '2024-01-01' }), ['license_exp'])
    t.eq([keys({ black: true }), keys({ black: true }, false)], [['black_reason'], []])
  })

  t.test('เลขบัตร: เตือนอย่างเดียว พาสปอร์ตไม่เตือน', () => {
    const w = (id_no, kind = 'person') => M.idWarning({ kind, id_no })
    t.eq([w(''), w('AB1234567'), w('1-1111-11111-11-9')], ['', '', ''])
    t.ok(w('1111111111111').includes('ไม่ตรง'))
    t.ok(w('12345').includes('5 หลัก') && w('12345').includes('พาสปอร์ต'))
    t.ok(w('110000000001').includes('12 หลัก') && !w('110000000001').includes('พาสปอร์ต'), 'ยาวเกินพาสปอร์ต = เลขบัตรพิมพ์ขาด')
    t.ok(w('12345', 'company').startsWith('เลขผู้เสียภาษี') && !w('12345', 'company').includes('พาสปอร์ต'))
  })

  t.test('ใบขับขี่: หมดแล้ว / ใกล้หมด / ตลอดชีพ', () => {
    const n = (license_exp, license_kind = 'ส่วนบุคคล') => M.licenseNote({ license_exp, license_kind }, TODAY)
    t.eq([n('2026-12-25').late, n('2026-12-26').late, n('2027-01-25').late, n('2027-01-26'), n(null), n('2020-01-01', 'ตลอดชีพ')], [true, false, false, null, null, null])
    t.eq(M.missingForContract(cus({ id_no: '1', address: 'x', license_no: '1', license_kind: 'ตลอดชีพ', license_day: '2010-01-01' })), [])
    t.eq(M.missingForContract(cus({ kind: 'company', id_no: '1', address: 'x' })), ['ผู้ลงนาม'])
  })

  t.test('ส่งบันทึก: คนใหม่ส่งทุกช่อง แก้ไขส่งเฉพาะที่เปลี่ยน พนักงานไม่ส่งบัญชีดำ', () => {
    const base = M.toForm(cus({ note: 'เดิม' }))
    const p = (o, opts) => M.customerPatch({ ...base, ...o }, base, { isNew: false, canManage: true, ...opts })
    t.eq(p({}), {})
    t.eq(p({ id_no: 'ab 123-45', phone: '0812345678' }), { id_no: 'AB12345' })
    t.eq(p({}, { sent: new Set(['note']) }), { note: 'เดิม' })
    t.eq(p({ license_kind: 'ตลอดชีพ', license_exp: '2030-01-01' }), { license_kind: 'ตลอดชีพ' })
    const fresh = M.customerPatch({ ...M.toForm({}), name: 'ก' }, M.toForm({}), { isNew: true, canManage: false })
    t.eq([Object.keys(fresh).length, 'black' in fresh, 'black_reason' in fresh, fresh.license_day, fresh.id_photo], [M.CUSTOMER_KEYS.length - 2, false, false, null, null])
  })

  t.test('คนซ้ำ: เทียบเบอร์ทุกแบบและเลขบัตร ไม่เทียบกับค่าเดิมของตัวเอง', () => {
    const base = M.toForm(cus())
    t.eq(M.dupKeys(base, base), [])
    t.eq(M.dupKeys({ ...base, phone: '+66 89 999 9999', id_no: 'ab-1234567' }, base), ['0899999999', 'AB1234567'])
    t.eq([M.sameContact(cus({ phone2: '66812345678', phone: '' }), ['0812345678']), M.sameContact(cus({ phone: '' }), ['0812345678'])], [true, false])
  })

  t.test('ใบสั่ง: นับ 30 วันจากวันที่ได้รับ', async () => {
    const { noticeDeadline } = await load('TicketTab')
    t.eq([noticeDeadline('2026-12-26', TODAY), noticeDeadline('2026-11-25', TODAY), noticeDeadline('', TODAY)], [{ day: '2027-01-25', left: 30 }, { day: '2026-12-25', left: -1 }, null])
  })

  t.test('หน้าลูกค้า: ยอดรวม เลขบัตรถูกปิด และปุ่มลบเฉพาะผู้จัดการ', async () => {
    const { default: Detail, customerTotals, customerLogText } = await load('CustomerDetailClient')
    const rows = [row({ id: 'r2', status: 'out', in_at: null, paid: 2000, held: 5000, due: -100 }), row(), row({ id: 'r3', status: 'cancelled', paid: 1000, due: 0, in_at: null })]
    t.eq(customerTotals(rows, 1), { trips: 2, open: 1, cancelled: 1, late: 1, paid: 7500, due: 500, held: 5000 })
    const p = { boot, initial: cus({ id_no: '1111111111119', license_no: '12345678', license_exp: '2026-01-01', black: true, black_reason: 'คืนช้า' }), rows, logs: [{ id: 1, at: '2026-12-01T03:00:00Z', by_name: 'บอส', what: 'แก้ข้อมูลลูกค้า', data: {} }] }
    const boss = html(Detail, { ...p, canManage: true }), staff = html(Detail, { ...p, canManage: false })
    t.ok(boss.includes('฿7,500') && boss.includes('BYD SEALION 7 · 1กข 1234') && boss.includes('เหตุผล: คืนช้า') && boss.includes('ใบขับขี่หมดอายุแล้ว 01/01/2569'), 'ข้อมูลหลัก')
    t.ok(!boss.includes('1111111111119') && !boss.includes('12345678<') && boss.includes('xxxxxxxxx1119'), 'เลขบัตรเต็มต้องไม่อยู่ในหน้าก่อนกดดู')
    t.ok(boss.includes('ยังลบไม่ได้ ลูกค้ามีใบเช่าที่ยังไม่จบ') && !boss.includes('ลบลูกค้า</button>') && !staff.includes('สำหรับผู้จัดการ'), 'สิทธิ์ลบ')
    t.ok(html(Detail, { ...p, initial: cus(), rows: [], logs: [], canManage: true }).includes('ลบลูกค้า</button>'), 'ไม่เคยเช่า = ลบได้')
    t.eq([{ black: [false, true], black_reason: ['', 'คืนช้า'] }, { black: [true, false], black_reason: ['คืนช้า', ''] }, { phone: ['a', 'b'] }, {}].map(data => customerLogText({ what: 'แก้ข้อมูลลูกค้า', data })),
      ['ขึ้นบัญชีดำ: คืนช้า', 'ปลดบัญชีดำ', 'แก้เบอร์โทร', 'แก้เลขบัตร ที่อยู่ หรือรูปบัตร'])
  })

  t.test('แท็บ: พนักงานไม่เห็นข้อมูลที่ควรลบแม้พิมพ์ลิงก์เอง · ใบสั่งใช้รถจากลิงก์', async () => {
    const { default: Client, lastText } = await load('CustomersClient')
    const old = { rows: [cus({ id_photo: 'cust/x/y.jpg', last_at: '2025-01-01T03:00:00Z', trips: 1 })], more: false }
    globalThis.__cusQuery = 'tab=old'
    t.ok(html(Client, { boot, canManage: true, initialOld: old }).includes('ลบรูปและเลขบัตร'))
    const staff = html(Client, { boot, canManage: false, initialOld: null })
    t.ok(!staff.includes('ข้อมูลที่ควรลบ') && staff.includes('ค้นหาลูกค้า'))
    globalThis.__cusQuery = 'tab=ticket&car=car1&day=2026-12-02&time=14:05'
    const ticket = html(Client, { boot, canManage: false, initialOld: null })
    t.ok(ticket.includes('value="2026-12-02"') && ticket.includes('value="14:05"') && ticket.includes('ดูว่าใครขับ'))
    t.ok(html(Client, { boot: { ...boot, cars: [] }, canManage: false, initialOld: null }).includes('ยังไม่มีรถในระบบ'))
    globalThis.__cusQuery = ''
    t.eq([lastText(cus({ trips: 0, last_at: null }), 0), lastText(cus({ trips: 1, last_at: '2027-01-01T03:00:00Z' }), Date.parse(boot.now)), lastText(cus({ trips: 1, last_at: '2026-01-01T03:00:00Z' }), Date.parse(boot.now))], ['ยังไม่เคยเช่า', 'จองรับรถ 01/01/2570', 'ล่าสุด 01/01/2569'])
  })

  t.test('ฟอร์มและตัวเลือกลูกค้า: บัญชีดำแก้ได้เฉพาะผู้จัดการ มีคำเตือนครบ', async () => {
    const { default: Dialog } = await load('CustomerDialog')
    const { default: Picker } = await load('CustomerPicker')
    const { FineDialog } = await load('TicketTab')
    const noop = () => {}
    const form = (initial, canManage, preset) => html(Dialog, { initial, preset, canManage, onClose: noop, onSaved: noop })
    const filled = { id_no: '1' }
    t.ok(form(null, true, { name: 'สมหญิง ลองดู' }).includes('value="สมหญิง ลองดู"') && form(null, true, filled).includes('ขึ้นบัญชีดำ') && !form(null, false, filled).includes('ขึ้นบัญชีดำ'))
    t.ok(form(null, false, filled).includes('ศาสนาและหมู่เลือด') && !form(null, false).includes('<form'))
    const short = form(null, true) // ลูกค้าใหม่: ชื่อกับเบอร์พอ ที่เหลือลูกค้ากรอกเองในลิงก์
    t.eq([short.includes('กรอกแทนลูกค้า'), short.includes('เลขที่ใบขับขี่'), short.includes('ขึ้นบัญชีดำ'), form(cus(), true).includes('กรอกแทนลูกค้า')], [true, false, false, false])
    const check = html(Dialog, { initial: cus(), canManage: false, saveLabel: 'ข้อมูลถูกต้อง ไปส่งสัญญา', onClose: noop, onSaved: noop })
    t.ok(check.includes('ตรวจข้อมูลที่ลูกค้ากรอก') && check.includes('ข้อมูลถูกต้อง ไปส่งสัญญา') && check.includes('เลขที่ใบขับขี่'))
    t.ok(form(cus({ kind: 'company' }), false).includes('ผู้ลงนามสัญญา') && !form(cus({ kind: 'company' }), false).includes('เลขที่ใบขับขี่'))
    const pick = value => html(Picker, { value, onChange: noop, canManage: false, error: 'เลือกลูกค้าก่อน' })
    t.ok(pick(null).includes('เลือกลูกค้าก่อน') && pick(null).includes('เพิ่มลูกค้าใหม่'))
    const card = pick(cus({ black: true, black_reason: 'ค้างเงิน', license_exp: '2020-01-01' }))
    t.ok(card.includes('ค้างเงิน') && card.includes('ใบขับขี่หมดอายุแล้ว') && card.includes('ยังขาด') && !card.includes('เลือกลูกค้าก่อน'))
    const fine = html(FineDialog, { rental: { ...row(), charges: [{ name: 'ใบสั่งจราจร 02/12/2569 14:05', amount: 500 }], updated_at: 'x' }, name: 'ใบสั่งจราจร 02/12/2569 14:05', onClose: noop, onSaved: noop })
    t.ok(fine.includes('มีรายการชื่อนี้อยู่แล้ว'), 'กันลงค่าปรับซ้ำ')
  })
}
