// ===== ร้านเช่ารถ: ลิงก์ลูกค้าฝั่งหลังร้าน (บล็อกในหน้าใบเช่า ป็อปอัปส่งสัญญา ข้อความ LINE) — ข้อมูลสมมุติ ไม่แตะเน็ต/ฐานข้อมูล =====
// วิธีรัน:  node tools/seat-tests/run.mjs cars-link-office
import path from 'node:path'
import { createRequire, registerHooks } from 'node:module'
import { pathToFileURL } from 'node:url'
import { installTsxHooks } from './lib/tsx-hooks.mjs'
import { mountHook } from './lib/hook-harness.mjs'

const js = code => ({ url: 'data:text/javascript,' + encodeURIComponent(code), format: 'module', shortCircuit: true })
const harness = new URL('./lib/hook-harness.mjs', import.meta.url).href
const TOKEN = '0123456789abcdef0123456789abcdef', INK = 'M10 10L40 90L80 20L120 80'
const NOW = Date.parse('2026-12-29T05:00:00Z') // 12:00 เวลาไทย
const at = h => new Date(NOW + h * 3600_000).toISOString()

const car = { id: 'c', plate: '1กข 1234', province: 'กรุงเทพมหานคร', brand: 'BYD', model: 'SEALION 7', year: 2026, color: 'ขาว', seats: 5, fuel: 'ev', gear: 'auto', vin: '', engine_no: '', engine_size: '', features: '', rates: [], photos: [], status: 'ready', odo: 1000, tax_due: null, prb_due: null, ins_due: null, ins_company: '', ins_policy: '', ins_class: '' }
const customer = { id: 'u', kind: 'person', name: 'สมมุติ ทดสอบ', id_no: '1101700000001', contact_name: '', phone: '0812345678', phone2: '', line: '', email: '', address: 'บ้านสมมุติ', license_no: '1', license_kind: '', license_day: null, license_exp: null, sos_name: '', sos_phone: '', updated_at: 'cus1' }
const rental = (over = {}) => ({
  id: 'r', code: 'CR6912-001', status: 'booked', car_id: 'c', customer_id: 'u', name: customer.name, phone: customer.phone, line: '', black: false, start_at: at(2), end_at: at(74), out_at: null, in_at: null, days: 3, day_price: 2500, discount: 0, extras: [], charges: [],
  total: 7500, deposit: 5000, paid: 1000, held: 0, due: 6500, contract_ok: false, hold_until: null, pickup_place: 'ที่ร้าน', return_place: 'ที่ร้าน', send_by: 'พนักงาน ก', take_by: '', km_per_day: 300, over_km_fee: 5, late_fee_hour: 200, deductible: 5000, dest: '', drivers: [], source: '', note: '',
  out_info: null, in_info: null, cancel_reason: '', updated_at: 'v1', customer, payments: [], contracts: [], logs: [], next: null, ...over,
})
const link = (over = {}) => ({ token: TOKEN, open: true, state: 'wait', made_by: 'ก', made_at: at(-3), seen_at: null, seen_n: 0, locked: false, ready: true, over: false, can_share: false, share_at: null, share_off: null, points: [], ...over })
const pay = (over = {}) => ({ id: 'p', kind: 'rent', amount: 1000, method: 'transfer', created_at: at(-1), void_at: null, ...over })

export default async function (t) {
  installTsxHooks()
  registerHooks({
    resolve(s, ctx, next) {
      const from = ctx.parentURL ?? ''
      if (from.includes('?office')) {
        if (s === 'react') return js(`export * from '${harness}';export const useId=()=>'x'`)
        if (s === '@/components/cars/kit/ShopSign' || s === '@/components/cars/kit/ContractGate') { const x = next(s, ctx); return { ...x, url: `${x.url}?office` } }
        if (s === '@/lib/carsRpc') return js('export const carRpc=(f,a)=>globalThis.__office(f,a)')
      }
      if (/\/(components|lib)\//.test(from)) {
        if (s === 'next/link') return next(pathToFileURL(path.join(t.repo, 'node_modules/next/link.js')).href, ctx)
        if (s === 'next/navigation') return js('export const usePathname=()=>"/cars";export const useRouter=()=>({refresh(){},push(){},replace(){}})')
        if (s === '@/lib/supabase/client') return js('export const createClient=()=>({})')
      }
      return next(s, ctx)
    },
  })
  const require = createRequire(path.join(t.repo, 'package.json'))
  const { createElement: h } = require('react'), { renderToStaticMarkup } = require('react-dom/server')
  const text = (C, p) => renderToStaticMarkup(h(C, p)).replace(/<!-- -->/g, '').replace(/<[^>]+>/g, ' ').replace(/&quot;/g, '"').replace(/\s+/g, ' ')
  const K = 'components/cars/link/', D = 'components/cars/detail/'
  const { DEFAULT_CAR_SETTINGS: S } = await t.load('lib/cars.ts')
  const M = await t.load(K + 'linkModel.ts'), { lineKinds, lineText } = await t.load(D + 'lineText.ts')
  const { default: LinkBlock } = await t.load(K + 'LinkBlock.tsx'), { default: LineDialog } = await t.load(D + 'LineDialog.tsx'), { DocsBlock } = await t.load(D + 'InfoBlocks.tsx')
  const { ContractStep } = await t.load('components/cars/handover/SendSteps.tsx')
  const no = () => {}
  const FULL = { ...S, lessor_name: 'บริษัท สมมุติ จำกัด', signer: 'เจ้าของ สมมุติ', lessor_id_no: '1100000000008', lessor_address: 'ที่อยู่สมมุติ', phone: '020000000' } // สัญญาครบ ส่งได้
  const block = (l, r = rental()) => text(LinkBlock, { box: { link: l, status: 'ready', error: '', signed: false, load: async () => true, put: no }, r, car, settings: S, now: NOW, onMake: no, onLine: no, onAsk: no })
  const has = (s, yes, not = []) => { for (const x of yes) t.ok(s.includes(x), `ต้องมี "${x}"\n${s}`); for (const x of not) t.ok(!s.includes(x), `ต้องไม่มี "${x}"\n${s}`) }
  /** หา element ในผลของคอมโพเนนต์ที่ยังไม่ได้แสดง (ลูกที่เป็นฟังก์ชันข้าม) */
  const find = (el, ok) => {
    if (Array.isArray(el)) { for (const x of el) { const hit = find(x, ok); if (hit) return hit } return null }
    if (!el || typeof el !== 'object' || !el.props) return null
    return ok(el) ? el : find(el.props.children, ok) ?? find(el.props.footer, ok)
  }
  /** โหลดด้วย React จำลอง (hook-harness) และ carRpc = globalThis.__office */
  const hooked = rel => import(pathToFileURL(path.join(t.repo, rel)).href + '?office')
  const settle = async m => { for (let i = 0; i < 6; i++) await null; m.flush() }

  t.test('รอลูกค้าเซ็น: เฉพาะลิงก์ที่ลูกค้าเปิดได้และใบที่ยังไม่จบ', () => {
    t.eq(M.isWaiting(link(), rental()), true)
    for (const x of [{ open: false }, { ready: false }, { over: true }, { state: 'stale' }, { state: 'signed' }]) t.eq(M.isWaiting(link(x), rental()), false, JSON.stringify(x))
    t.eq([M.isWaiting(null, rental()), M.isWaiting(link(), rental({ status: 'done' }))], [false, false])
  })

  t.test('ใบที่ยกเลิก: บอกว่าลูกค้าเห็นว่ายกเลิก เฉพาะเมื่อลิงก์ยังเปิดได้', () => {
    const v = x => M.contractView(link(x), rental({ status: 'cancelled' })).text
    t.eq([v(), v({ open: false }), v({ over: true })], ['ใบเช่านี้ยกเลิกแล้ว ลูกค้าเปิดลิงก์จะเห็นว่ายกเลิก', 'ใบเช่านี้ยกเลิกแล้ว', 'ใบเช่านี้ยกเลิกแล้ว'])
  })

  t.test('ล็อกคิวหมดเวลา: บอกว่าลูกค้ายังเซ็นไม่ได้ ; ยังไม่หมดหรือไม่มีเวลา = รอลูกค้าเซ็น', () => {
    has(block(link(), rental({ status: 'hold', hold_until: at(-1) })), ['ล็อกคิวหมดเวลาแล้ว', 'เซ็นสัญญาไม่ได้', 'แก้ใบเช่า', 'ส่งทาง LINE'], ['รอลูกค้าเซ็น'])
    for (const hold_until of [at(1), null]) has(block(link(), rental({ status: 'hold', hold_until })), ['ส่งสัญญาแล้ว รอลูกค้าเซ็น'], ['ล็อกคิวหมดเวลา'])
    has(block(link({ state: 'signed' }), rental({ status: 'hold', hold_until: at(-1), contract_ok: true })), ['ลูกค้าเซ็นสัญญาแล้ว'], ['ล็อกคิวหมดเวลา'])
  })

  t.test('รับเงินหลังส่งสัญญา: เตือนพร้อมปุ่มส่งใหม่ปุ่มเดียว ; ไม่มี = ข้อความเล็กตามเดิม', () => {
    const count = s => s.split('ส่งสัญญาอีกครั้ง').length - 1, WARN = 'รายการเงินเปลี่ยนหลังส่งสัญญา', HINT = 'กดส่งสัญญาอีกครั้งเมื่อแก้ข้อสัญญา'
    const warn = block(link(), rental({ payments: [pay()] }))
    has(warn, [WARN], [HINT]); t.eq(count(warn), 2, 'ในคำเตือน + ปุ่ม 1 ปุ่ม')
    for (const p of [pay({ created_at: at(-4) }), pay({ void_at: at(0) })]) { const s = block(link(), rental({ payments: [p] })); has(s, [HINT], [WARN]); t.eq(count(s), 2) }
    has(block(link(), rental({ payments: [pay({ created_at: at(-4), void_at: at(0) })] })), [WARN], [HINT]) // ลงไว้ก่อนส่ง แล้วยกเลิกหลังส่ง
    has(block(link({ state: 'signed' }), rental({ contract_ok: true, payments: [pay()] })), [], [WARN, HINT])
  })

  t.test('ลูกค้าใส่เบอร์ผิดจนถูกพัก: บอกวิธีแก้ครบทั้งสองทาง', () => {
    has(block(link({ locked: true })), ['ผิดครบ 8 ครั้ง', 'ถ้าเบอร์ผิด แก้ให้ถูก แล้วส่งสัญญาอีกครั้ง', 'กด "เปลี่ยนลิงก์" แล้วส่งลิงก์ใหม่ให้ลูกค้า หรือรอ 1 ชั่วโมง'])
    has(block(link({ locked: true, open: false })), ['ปิดลิงก์อยู่'], ['ผิดครบ'])
  })

  t.test('ลิงก์ปิดเองแล้ว (over): ไม่มีปุ่มส่ง ไม่มีข้อความแนบลิงก์ แม้ใบยังค้างเป็นจองแล้ว', () => {
    for (const r of [rental({ status: 'done', in_at: at(-1000) }), rental({ start_at: at(-900), end_at: at(-800) })]) has(block(link({ over: true }), r), ['ลิงก์ปิดเอง ลูกค้าเปิดไม่ได้'], ['ส่งทาง LINE', 'คัดลอกลิงก์', 'รอลูกค้าเซ็น', 'ส่งสัญญาอีกครั้ง', 'เปลี่ยนลิงก์', 'เปิดลิงก์ใหม่'])
    has(block(link({ state: 'signed' }), rental({ status: 'done', contract_ok: true, in_at: at(-1000) })), ['ส่งทาง LINE'], ['ลิงก์ปิดเอง']) // ยึดคำตอบของฐานข้อมูล ไม่คิดวันเอง
    t.eq([lineKinds(rental({ status: 'done', due: 0 }), link({ over: true, can_share: true })), lineKinds(rental({ status: 'done', due: 0 }), link()), lineKinds(rental({ status: 'out' }), link({ can_share: true }))], [[], ['link'], ['back', 'due', 'confirm', 'link', 'where']])
  })

  t.test('ข้อความ LINE: ชวนเซ็นเฉพาะตอนที่รอเซ็นจริง ; ขอตำแหน่งเปิดตรงหัวข้อแชร์และบอกตามจริง', () => {
    const show = (l, r = rental()) => text(LineDialog, { rental: r, car, settings: S, link: l, first: 'link', onClose: no })
    has(show(link()), ['อ่านสัญญาและเซ็นชื่อ'])
    for (const [l, r] of [[link(), rental({ status: 'done' })], [link({ state: 'stale' }), undefined], [link({ state: 'signed' }), rental({ contract_ok: true })]]) has(show(l, r), ['ส่งรายละเอียดการเช่ารถ'], ['เซ็นชื่อ'])
    const url = `https://a.example/my-car/${TOKEN}?openExternalBrowser=1`, where = lineText('where', rental({ status: 'out' }), car, S, { url, sign: false })
    t.ok(where.split('\n').includes(`${url}#share`), where)
    has(where, ['เฉพาะตอนที่เปิดหน้านี้อยู่', 'หยุดได้ทุกเมื่อ', 'จุดที่ส่งไปแล้วร้านยังดูได้', '30 วันหลังคืนรถ'], ['ร้านเห็นตำแหน่งเฉพาะ'])
    has(lineText('back', rental({ status: 'out' }), car, S), ['แบตเตอรี่: คืนได้เมื่อแบตเหลือ 60% ขึ้นไป'], ['คืนเต็ม']); has(lineText('back', rental({ status: 'out', out_info: { energy: 45, energy_min: 60 } }), car, S), ['แบตเหลือ 45% ขึ้นไป'], ['60%']); has(lineText('back', rental({ status: 'out' }), { ...car, fuel: 'petrol' }, S), ['น้ำมัน/แบตเตอรี่: รับเต็ม คืนเต็ม'])
    t.ok(lineText('link', rental(), car, S, { url, sign: true }).split('\n').includes(url), 'แบบลิงก์ปกติไม่มี #share')
  })

  t.test('ปุ่มดูจุดล่าสุด: มีตั้งแต่ช่วงที่แชร์ได้ แม้ลูกค้ายังไม่กดแชร์', () => {
    has(block(link({ can_share: true })), ['ดูจุดล่าสุด', 'ขอตำแหน่ง'])
    has(block(link({ share_at: at(-9), share_off: at(-8) })), ['หยุดแชร์แล้ว'], ['ดูจุดล่าสุด'])
  })

  t.test('เซ็นใหม่ที่ร้าน: เฉพาะฉบับที่ใช้อยู่ซึ่งเซ็นผ่านลิงก์ และใบยังไม่จบ (หน้าใบเช่าและหน้าส่งรถ)', () => {
    const by = (by_name, over = {}) => rental({ contract_ok: true, contracts: [{ id: 'k', no: 1, by_name, created_at: at(-1) }], ...over })
    const docs = r => text(DocsBlock, { r, car, settings: S, onSign: no, onDoc: no }), step = r => text(ContractStep, { x: { r, car, s: S }, live: { state: null, status: 'missing' }, onRental: no })
    for (const f of [docs, step]) { has(f(by(M.SIGNED_BY_LINK)), ['ให้ลูกค้าเซ็นใหม่ที่ร้าน', 'ใช้เมื่อชื่อหรือเลขบัตรในสัญญาไม่ถูก']); has(f(by('พนักงาน ก')), [], ['เซ็นใหม่ที่ร้าน']) }
    has(docs(by(M.SIGNED_BY_LINK, { status: 'done' })), [], ['เซ็นใหม่ที่ร้าน'])
    has(docs(by(M.SIGNED_BY_LINK, { contract_ok: false })), [], ['เซ็นใหม่ที่ร้าน'])
  })

  t.test('ส่งสัญญา: แนบเวลาแก้ข้อมูลลูกค้าและวันที่ของยอดเงิน ; คนอื่นแก้ลูกค้า = โหลดใหม่ ลายเซ็นอยู่เฉพาะเมื่อข้อความเหมือนเดิม', async () => {
    const { default: Make } = await hooked(K + 'MakeLinkDialog.tsx')
    const run = async fresh => {
      const calls = [], old = Date
      let day = '2026-12-29T16:59:00Z' // 23:59 เวลาไทย
      globalThis.Date = class extends old { constructor(...a) { super(...(a.length ? a : [day])) } }
      try {
        let r = rental(), made = null
        const props = () => ({ rental: r, car, settings: FULL, link: null, manager: false, onClose: no, onMade: raw => { made = raw }, onReload: x => { r = x }, onCustomer: no })
        const m = mountHook(Make, props())
        const pad = () => find(m.result, e => e.props.v?.setInk).props.v, go = () => find(m.result.props.footer, e => e.type === 'button').props.onClick()
        pad().setInk(INK); m.flush()
        day = '2026-12-29T17:01:00Z' // เลยเที่ยงคืนระหว่างทำ
        m.update(props())
        t.eq(pad().ink, INK, 'ข้ามวันแล้วลายเซ็นไม่หาย')
        globalThis.__office = async (f, a) => { calls.push([f, a]); return f === 'car_booking' ? { ok: true, data: fresh } : { ok: false, stale: true, clash: false, error: 'ข้อมูลลูกค้าเปลี่ยนไปแล้ว' } }
        go(); await settle(m); m.update(props())
        const kept = pad().ink, note = find(m.result.props.footer, e => e.props.tone === 'warn')?.props.text
        globalThis.__office = async (f, a) => { calls.push([f, a]); return { ok: true, data: 'raw' } }
        if (kept) { go(); await settle(m) }
        m.unmount()
        return { calls, kept, note, made }
      } finally { globalThis.Date = old; delete globalThis.__office }
    }
    const line = await run(rental({ customer: { ...customer, line: 'newline', updated_at: 'cus2' } })) // LINE ไม่อยู่ในสัญญา
    t.eq(line.calls.map(([f, a]) => [f, a.p_shop?.cus_at]), [['car_link_make', 'cus1'], ['car_booking', undefined], ['car_link_make', 'cus2']])
    t.eq([line.kept, line.made], [INK, 'raw']); t.ok(line.note.includes('เหมือนเดิม'), line.note)
    t.eq([...JSON.stringify(line.calls[0][1].p_snap.pay).matchAll(/ณ ([\d/]+)/g)].map(x => x[1]), ['29/12/2569', '29/12/2569', '29/12/2569'], 'ยอดในสัญญาบอกวันที่')
    t.eq(line.calls[0][1].p_snap, line.calls[2][1].p_snap)
    const name = await run(rental({ customer: { ...customer, name: 'ชื่อใหม่ สมมุติ', updated_at: 'cus2' } }))
    t.eq([name.kept, name.calls.length], ['', 2]); t.ok(name.note.includes('เซ็นชื่อฝั่งร้านใหม่'), name.note)
  })

  t.test('ลายเซ็นร้าน: บันทึกไว้แล้วไม่ต้องเซ็นอีก ; จำไว้ได้เฉพาะผู้จัดการ ; ลายเซ็นไม่ไปอยู่ใต้ชื่อคนอื่น', async () => {
    const { default: Make } = await hooked(K + 'MakeLinkDialog.tsx')
    const S = { ...FULL, signer: '', lessor_name: 'ร้าน สมมุติ' }, OWN = 'M5 5L55 95L95 15L150 70', B = { ...S, sign_name: 'เจ้าของ สมมุติ', sign_ink: OWN }
    const run = async (settings, manager, act, fail = '') => {
      const calls = []
      globalThis.__office = async (f, a) => { calls.push([f, a.p ?? { name: a.p_shop.name, sign: a.p_shop.sign }]); return f === fail ? { ok: false, error: 'เน็ตหลุด' } : { ok: true, data: 'raw' } }
      const m = mountHook(Make, { rental: rental(), car, settings, link: null, manager, onClose: no, onMade: no, onReload: no, onCustomer: no })
      const v = () => find(m.result, e => e.props.v?.setInk).props.v, go = async () => { find(m.result.props.footer, e => e.type === 'button').props.onClick(); await settle(m) }
      await act({ v, go, set: (k, x) => { v()[k](x); m.flush() }, pass: () => { find(m.result, e => e.props.gate).props.gate.setPass(true); m.flush() } })
      const msg = find(m.result.props.footer, e => e.props.tone)?.props.text ?? ''
      m.unmount(); delete globalThis.__office
      return { calls, msg }
    }
    const own = { name: 'เจ้าของ สมมุติ', sign: OWN }, cur = { name: 'พนักงาน ก', sign: INK }, mem = x => ({ sign_name: x.name, sign_ink: x.sign })
    t.eq((await run(B, false, x => x.go())).calls, [['car_link_make', own]], 'มีที่บันทึกไว้ = กดปุ่มเดียว')
    const boss = { name: 'เจ้าของ สมมุติ', sign: INK }, P = { ...S, lessor_name: 'เจ้าของ สมมุติ' }
    t.eq((await run(P, true, async x => { x.set('setInk', INK); await x.go() })).calls, [['car_save_settings', mem(boss)], ['car_link_make', boss]], 'ครั้งแรกของผู้จัดการ = จำไว้ให้ ในชื่อผู้ให้เช่า ไม่ใช่ชื่อพนักงานส่งรถ')
    for (const s of [{ ...S, lessor_name: 'บริษัท สมมุติ จำกัด' }]) { const x = await run(s, true, async x => { x.pass(); x.set('setInk', INK); await x.go() }); t.eq(x.calls, []); t.ok(x.msg.includes('ใส่ชื่อผู้เซ็น'), 'ไม่รู้ชื่อเจ้าของ = ให้พิมพ์เอง') }
    t.eq((await run(P, true, async x => { x.set('setInk', INK); x.set('setKeep', false); await x.go() })).calls, [['car_link_make', boss]])
    t.eq((await run(S, false, async x => { x.set('setInk', INK); await x.go() })).calls, [['car_link_make', cur]], 'พนักงานเปลี่ยนลายเซ็นร้านไม่ได้')
    const other = await run(B, true, async x => { x.set('setOther', true); t.eq([x.v().ink, x.v().name], ['', 'พนักงาน ก'], 'คนอื่นเซ็น = ช่องว่าง'); await x.go(); x.set('setInk', INK); await x.go() })
    t.eq(other.calls, [['car_link_make', cur]], 'เซ็นแทนครั้งเดียว ไม่ทับของที่บันทึกไว้')
    t.eq((await run(B, true, async x => { x.set('setOther', true); x.set('setInk', INK); x.set('setOther', false); await x.go() })).calls, [['car_link_make', own]], 'กลับไปใช้ของเดิม')
    const bad = await run(P, true, async x => { x.set('setInk', INK); await x.go() }, 'car_save_settings')
    t.eq(bad.calls.length, 1); t.ok(bad.msg.includes('จำลายเซ็นไม่สำเร็จ'), bad.msg)
    const again = await run(P, true, async x => { x.set('setInk', INK); await x.go(); await x.go() }, 'car_link_make')
    t.eq(again.calls.map(c => c[0]), ['car_save_settings', 'car_link_make', 'car_link_make'], 'กดซ้ำไม่จำซ้ำ')
  })

  t.test('ข้อมูลสำคัญในสัญญาขาด: ส่งไม่ได้และยังไม่ให้ร้านเซ็น ; ผู้จัดการติ๊กยอมได้ พนักงานไม่ได้ ; รายการเปลี่ยนต้องติ๊กใหม่ ; ส่งรหัสข้อมูลไปให้ฐานข้อมูลตรวจ', async () => {
    const { default: Make } = await hooked(K + 'MakeLinkDialog.tsx')
    const open = (settings, manager, over = {}) => {
      const calls = []
      globalThis.__office = async (f, a) => { calls.push([f, a]); return { ok: true, data: 'raw' } }
      let p = { rental: rental({ seen: 'aa.bb', ...over }), car, settings, link: null, manager, onClose: no, onMade: no, onReload: no, onCustomer: no }
      const m = mountHook(Make, p)
      return { calls, m, gate: () => find(m.result, e => e.props.gate).props.gate, sign: () => find(m.result, e => e.props.v?.setInk), msg: () => find(m.result.props.footer, e => e.props.tone)?.props.text ?? '',
        go: async () => { find(m.result.props.footer, e => e.type === 'button').props.onClick(); await settle(m) }, put: x => { p = { ...p, ...x }; m.update(p) } }
    }
    const own = { sign_name: 'เจ้าของ สมมุติ', sign_ink: 'M5 5L55 95L95 15L150 70' }, bad = { ...FULL, ...own, lessor_address: ' ' }
    for (const manager of [false, true]) {
      const x = open(bad, manager)
      t.eq(x.sign(), null, 'ยังไม่ครบ = ยังไม่มีช่องลายเซ็นร้าน'); await x.go()
      t.eq([x.calls.length, x.msg()], [0, 'เติมข้อมูลในสัญญาให้ครบก่อน: ที่อยู่ผู้ให้เช่า'])
      x.gate().setPass(true); x.m.flush(); await x.go()
      t.eq(x.calls.map(c => c[0]), manager ? ['car_link_make'] : [], manager ? 'ผู้จัดการยอม' : 'พนักงานยอมเองไม่ได้')
      if (manager) { x.put({ settings: { ...bad, lessor_id_no: '1100000000001' } }); t.eq(x.gate().wrong, 'เติมข้อมูลในสัญญาให้ครบก่อน: เลขประจำตัวผู้ให้เช่าไม่ถูกต้อง · ที่อยู่ผู้ให้เช่า') }
      x.m.unmount()
    }
    const x = open({ ...FULL, ...own }, false)
    t.eq([x.gate().wrong, x.gate().gaps.some(g => g.text === 'เลขตัวถัง')], ['', true], 'ช่องที่ไม่บังคับยังเตือน'); await x.go()
    t.eq([x.calls[0][1].p_snap.seen, x.calls[0][1].p_snap.code], ['aa.bb', 'CR6912-001']); x.m.unmount()
    const y = open(bad, false, { contract_ok: true }); await y.go() // เซ็นแล้ว: สร้างลิงก์ไว้ดูอย่างเดียว ไม่ต้องครบ
    t.eq([y.calls[0][0], y.calls[0][1].p_snap], ['car_link_make', null]); y.m.unmount(); delete globalThis.__office
  })

  t.test('แก้ชื่อหรือสถานที่จากอีกเครื่อง: ช่องที่ไม่ได้พิมพ์เองเปลี่ยนตาม ช่องที่พิมพ์เองอยู่ ; กดตรวจอีกครั้ง = อ่านใบเช่าใหม่', async () => {
    const { default: Make } = await hooked(K + 'MakeLinkDialog.tsx'), { default: Sign } = await hooked('components/cars/docs/ContractSign.tsx'), { default: Gate } = await hooked('components/cars/kit/ContractGate.tsx')
    const next = rental({ pickup_place: 'สนามบินใหม่', customer: { ...customer, name: 'ชื่อที่แก้แล้ว' } }), base = { rental: rental(), car, settings: FULL, link: null, manager: false, onClose: no, onMade: no, onReload: no, onCustomer: no, onSigned: no }
    for (const [C, name] of [[Make, 'ส่งลิงก์'], [Sign, 'เซ็นที่ร้าน']]) {
      const place = m => { const f = find(m.result, e => e.props.label === 'ทำสัญญาที่'); return f.props.children({}).props }
      const m = mountHook(C, base); m.update({ ...base, rental: next }); t.eq(place(m).value, 'สนามบินใหม่', name)
      place(m).onChange({ target: { value: 'พิมพ์เอง' } }); m.flush(); m.update({ ...base, rental: rental() }); t.eq(place(m).value, 'พิมพ์เอง', name); m.unmount()
    }
    const got = [], calls = []
    globalThis.__office = async (f, a) => { calls.push([f, a]); return { ok: true, data: next } }
    const must = [{ where: 'customer', text: 'เบอร์โทรลูกค้า', must: true }], g = { gaps: must, must, manager: false, pass: false, setPass: no, wrong: 'ขาด' }
    const m = mountHook(Gate, { gate: g, carId: 'c', rentalId: 'r9', onFresh: x => got.push(x) }), b = () => find(m.result, e => e.type === 'button')
    b().props.onClick(); b().props.onClick(); await settle(m)
    t.eq([calls, got.length, got[0] === next], [[['car_booking', { p_id: 'r9' }]], 1, true], 'กดซ้ำระหว่างอ่าน = อ่านครั้งเดียว'); m.unmount(); delete globalThis.__office
  })

  t.test('เซ็นที่ร้าน: ข้อมูลไม่ครบ = ไม่มีปุ่มอ่านและช่องเซ็น ; ครบ = ขึ้นปุ่มอ่าน ; คนส่งรถไม่มีปุ่มแก้ใบเช่า', async () => {
    const { default: Sign } = await t.load('components/cars/docs/ContractSign.tsx')
    const show = (settings, over = {}, r = rental()) => text(Sign, { rental: r, car, settings, manager: false, onSigned: no, onReload: no, onCustomer: no, ...over })
    has(show({ ...FULL, phone: '' }), ['ต้องเติมหรือแก้ 1 อย่าง', 'เบอร์โทรร้าน', 'ให้ผู้จัดการเติม'], ['ให้ลูกค้าอ่านสัญญาทั้งฉบับ', 'ใช้สัญญานี้ทั้งที่ยังไม่ครบ', 'เติมข้อมูลร้าน'])
    has(show({ ...FULL, phone: '' }, { manager: true }), ['เติมข้อมูลร้าน', 'ใช้สัญญานี้ทั้งที่ยังไม่ครบ'], ['ให้ลูกค้าอ่านสัญญาทั้งฉบับ'])
    has(show(FULL), ['ให้ลูกค้าอ่านสัญญาทั้งฉบับ', 'ควรเติมอีก'], ['ต้องเติมหรือแก้'])
    const noPlace = rental({ return_place: '' })
    has(show(FULL, {}, noPlace), ['สถานที่คืนรถ', 'แก้ใบเช่า']); has(show(FULL, { driver: true }, noPlace), ['สถานที่คืนรถ', 'ใบเช่า ให้ร้านแก้'], ['แก้ใบเช่า'])
  })

  t.test('เซ็นแล้วข้อมูลผิด: ปุ่มเปิดให้เซ็นใหม่ทุกใบที่ยังไม่จบ (หลังรัน fix-48) ; แก้ข้อมูลหลังเซ็น = บอก', () => {
    const docs = over => text(DocsBlock, { r: rental({ contract_ok: true, seen: 'a.b', contracts: [{ id: 'k', no: 1, by_name: 'พนักงาน ก', created_at: at(-1) }], ...over }), car, settings: S, onSign: no, onResign: no, onDoc: no })
    has(docs(), ['ข้อมูลในสัญญาผิด ให้เซ็นใหม่'], ['หลังเซ็น', M.SIGN_AGAIN.label]); has(docs({ status: 'out', sign_old: true }), ['หลังเซ็น สัญญาที่เซ็นไว้ยังเป็นข้อมูลเดิม', 'ให้เซ็นใหม่'])
    has(docs({ status: 'done', sign_old: true }), [], ['ให้เซ็นใหม่', 'ยังเป็นข้อมูลเดิม']); has(docs({ contract_ok: false }), [], ['ข้อมูลในสัญญาผิด'])
  })

  t.test('ส่งรถไฟฟ้า: อ่านเกณฑ์แบตจากสัญญาที่เซ็นแล้ว ; อ่านไม่ได้ต้องบอก ไม่ใช้ค่าอื่นแทนเงียบๆ', async () => {
    const { useAgreedTerms } = await hooked('components/cars/handover/useAgreedTerms.ts')
    const signed = rental({ contract_ok: true, contracts: [{ id: 'k2' }, { id: 'k1' }] }), H = (mode, r) => { const calls = []; return { calls, reply: null, mount() { globalThis.__office = async (f, a) => { calls.push([f, a.p_contract]); return this.reply }; return mountHook(() => useAgreedTerms(mode, r), {}) } } }
    const a = H('out', signed, car); a.reply = { ok: true, data: { snap: { terms: { energy_min: 70, scratch_fee: 300 } } } }
    let m = a.mount(); await settle(m)
    t.eq([a.calls, m.result.min, await m.result.read()], [[['car_contract', 'k2']], 70, { ok: true, min: 70, fee: 300 }]); t.eq(a.calls.length, 1, 'อ่านครั้งเดียว'); m.unmount()
    const old = H('out', signed, car); old.reply = { ok: true, data: { snap: {} } }; m = old.mount(); await settle(m)
    t.eq([m.result.min, (await m.result.read()).ok], [undefined, true], 'สัญญาเก่าไม่ได้เก็บเกณฑ์'); t.eq((await m.result.read()).fee, undefined); m.unmount()
    const bad = H('out', signed, car); bad.reply = { ok: false, error: 'เน็ตหลุด' }; m = bad.mount(); await settle(m)
    t.eq(await m.result.read(), { ok: false, error: 'เน็ตหลุด' }); bad.reply = { ok: true, data: { snap: { terms: { energy_min: 70 } } } }; t.eq(await m.result.read(), { ok: true, min: 70 }, 'กดซ้ำอ่านใหม่'); await settle(m); t.eq([m.result.min, bad.calls.length], [70, 3], 'อ่านได้แล้วจอตรงกับที่ใช้บันทึก'); m.unmount()
    for (const [mode, r] of [['done', signed], ['out', rental()]]) { const x = H(mode, r); m = x.mount(); await settle(m); t.eq([x.calls, await m.result.read()], [[], { ok: true }]); m.unmount() }
    delete globalThis.__office
  })

  t.test('เปลี่ยนหรือปิดลิงก์ไม่สำเร็จ: อ่านลิงก์ใหม่ เพราะอาจบันทึกไปแล้ว', async () => {
    const { default: Ask } = await hooked(K + 'LinkAskDialog.tsx')
    for (const ok of [false, true]) {
      const log = []
      globalThis.__office = async (f, a) => { log.push(a.p_what); return ok ? { ok, data: 1 } : { ok, error: 'เน็ตหลุด' } }
      const m = mountHook(Ask, { what: 'new', rentalId: 'r', onClose: no, onDone: () => log.push('done'), onFail: () => log.push('read') })
      m.result.props.onConfirm(); await settle(m)
      t.eq(log, ['new', ok ? 'done' : 'read'])
      m.unmount()
    }
    delete globalThis.__office
  })

  t.test('คอยถามเอง: รอเซ็น 20 วินาที ช่วงที่แชร์ได้ 60 วินาที นอกนั้นไม่ถาม ; แก้ลูกค้าแล้วอ่านใหม่', async () => {
    const { useCarLink } = await hooked(K + 'useCarLink.ts')
    const saved = { document: globalThis.document, setInterval: globalThis.setInterval, clearInterval: globalThis.clearInterval }
    let timers, reads, shown = 'visible', raw
    globalThis.document = { get visibilityState() { return shown }, addEventListener: no, removeEventListener: no }
    globalThis.setInterval = (fn, ms) => { const x = { fn, ms }; timers.push(x); return x }
    globalThis.clearInterval = x => { timers = timers.filter(y => y !== x) }
    globalThis.__office = async () => { reads++; return { ok: true, data: raw } }
    const open = async (l, r = rental()) => { timers = []; reads = 0; raw = l; const m = mountHook(useCarLink, r); await settle(m); return m }
    try {
      for (const [l, want, r] of [
        [link(), 20_000], [link({ state: 'signed', can_share: true }), 60_000, rental({ contract_ok: true })], [link({ state: 'signed', can_share: true, share_at: at(-1) }), 60_000, rental({ contract_ok: true })],
        [link({ state: 'signed' }), 0, rental({ contract_ok: true })], [link({ open: false, can_share: true }), 0], [link({ over: true, can_share: true }), 0], [link({ ready: false, can_share: true }), 0], [null, 0],
      ]) { const m = await open(l, r); t.eq(timers.map(x => x.ms), want ? [want] : [], JSON.stringify(l)); m.unmount() }
      const m = await open(link({ locked: true }))
      shown = 'hidden'; timers[0].fn(); t.eq(reads, 1, 'จอถูกซ่อน = ไม่ถาม')
      shown = 'visible'; timers[0].fn(); await settle(m); t.eq(reads, 2)
      raw = link({ locked: false })
      m.update(rental({ customer: { ...customer, phone: '0899999999', updated_at: 'cus2' } })); await settle(m)
      t.eq([reads, m.result.link.locked], [3, false], 'แก้เบอร์แล้วคำเตือนหาย')
      m.unmount()
    } finally { Object.assign(globalThis, saved); if (saved.document === undefined) delete globalThis.document; delete globalThis.__office }
  })
}
