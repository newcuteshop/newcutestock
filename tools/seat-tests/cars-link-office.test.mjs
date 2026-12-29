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
    const count = s => s.split('ส่งสัญญาอีกครั้ง').length - 1, WARN = 'รายการเงินเปลี่ยนหลังส่งสัญญา', HINT = 'ถ้าแก้ข้อมูลลูกค้า'
    const warn = block(link(), rental({ payments: [pay()] }))
    has(warn, [WARN], [HINT]); t.eq(count(warn), 2, 'ในคำเตือน + ปุ่ม 1 ปุ่ม')
    for (const p of [pay({ created_at: at(-4) }), pay({ void_at: at(0) })]) { const s = block(link(), rental({ payments: [p] })); has(s, [HINT], [WARN]); t.eq(count(s), 2) }
    has(block(link(), rental({ payments: [pay({ created_at: at(-4), void_at: at(0) })] })), [WARN], [HINT]) // ลงไว้ก่อนส่ง แล้วยกเลิกหลังส่ง
    has(block(link({ state: 'signed' }), rental({ contract_ok: true, payments: [pay()] })), [], [WARN, HINT])
  })

  t.test('ลูกค้าใส่เบอร์ผิดจนถูกพัก: บอกวิธีแก้ครบทั้งสองทาง', () => {
    has(block(link({ locked: true })), ['ผิดครบ 8 ครั้ง', 'ถ้าเบอร์ผิด แก้ให้ถูก ลูกค้าลองใหม่ได้ทันที', 'กด "เปลี่ยนลิงก์" แล้วส่งลิงก์ใหม่ให้ลูกค้า หรือรอ 1 ชั่วโมง'])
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
    t.ok(lineText('link', rental(), car, S, { url, sign: true }).split('\n').includes(url), 'แบบลิงก์ปกติไม่มี #share')
  })

  t.test('ปุ่มดูจุดล่าสุด: มีตั้งแต่ช่วงที่แชร์ได้ แม้ลูกค้ายังไม่กดแชร์', () => {
    has(block(link({ can_share: true })), ['ดูจุดล่าสุด', 'ขอตำแหน่ง'])
    has(block(link({ share_at: at(-9), share_off: at(-8) })), ['หยุดแชร์แล้ว'], ['ดูจุดล่าสุด'])
  })

  t.test('เซ็นใหม่ที่ร้าน: เฉพาะฉบับที่ใช้อยู่ซึ่งเซ็นผ่านลิงก์ และใบยังไม่จบ (หน้าใบเช่าและหน้าส่งรถ)', () => {
    const by = (by_name, over = {}) => rental({ contract_ok: true, contracts: [{ id: 'k', no: 1, by_name, created_at: at(-1) }], ...over })
    const docs = r => text(DocsBlock, { r, car, settings: S, onSign: no, onDoc: no }), step = r => text(ContractStep, { x: { r, car, s: S }, onRental: no })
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
        const props = () => ({ rental: r, car, settings: S, link: null, onClose: no, onMade: raw => { made = raw }, onReload: x => { r = x }, onCustomer: no })
        const m = mountHook(Make, props())
        const pad = () => find(m.result, e => e.props.label === 'ลายเซ็นผู้ให้เช่า').props, go = () => find(m.result.props.footer, e => e.type === 'button').props.onClick()
        pad().onChange(INK); m.flush()
        day = '2026-12-29T17:01:00Z' // เลยเที่ยงคืนระหว่างทำ
        m.update(props())
        t.eq(pad().value, INK, 'ข้ามวันแล้วลายเซ็นไม่หาย')
        globalThis.__office = async (f, a) => { calls.push([f, a]); return f === 'car_booking' ? { ok: true, data: fresh } : { ok: false, stale: true, clash: false, error: 'ข้อมูลลูกค้าเปลี่ยนไปแล้ว' } }
        go(); await settle(m); m.update(props())
        const kept = pad().value, note = find(m.result.props.footer, e => e.props.tone === 'warn')?.props.text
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
