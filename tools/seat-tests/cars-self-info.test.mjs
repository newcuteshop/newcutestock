// ลูกค้ากรอกข้อมูลผู้เช่าเองในลิงก์ (supabase-fix-49): กติกาฟอร์ม เซิร์ฟเวอร์ หน้าลูกค้า และขั้นตอนของร้าน ; ข้อมูลสมมติทั้งหมด
import { installTsxHooks } from './lib/tsx-hooks.mjs'
import { createRequire, registerHooks } from 'node:module'
import { pathToFileURL } from 'node:url'
import path from 'node:path'

const TOKEN = '0123456789abcdef'.repeat(2), ID = '11111111-2222-4333-8444-555555555555', CUS = '99999999-2222-4333-8444-555555555555'
const NOW = Date.parse('2026-12-29T05:00:00Z'), iso = h => new Date(NOW + h * 3600e3).toISOString(), TODAY = '2026-12-29'
const GOOD = '1100000000016' // เลขสมมติที่หลักตรวจถูก
const jpg = (n = 5000) => { const b = Buffer.alloc(n, 7); b.set([0xff, 0xd8, 0xff, 0xe0]); return b }

export default async function (t) {
  installTsxHooks()
  registerHooks({
    resolve(s, c, next) {
      const from = c.parentURL ?? ''
      if (s === 'react' && from.endsWith('/lib/carsLinkServer.ts')) return { url: 'data:text/javascript,export const cache=f=>f', format: 'module', shortCircuit: true }
      if (/\/(components|lib)\//.test(from)) {
        if (s === '@/lib/supabase/client') return { url: 'data:text/javascript,export const createClient=()=>({})', format: 'module', shortCircuit: true }
        if (['next/server', 'next/link', 'next/navigation'].includes(s)) return next(pathToFileURL(path.join(t.repo, `node_modules/${s}.js`)).href, c)
      }
      return next(s, c)
    },
  })
  const require = createRequire(path.join(t.repo, 'package.json')), { createElement: h } = require('react'), { renderToStaticMarkup } = require('react-dom/server')
  const html = (C, p) => renderToStaticMarkup(h(C, p)).replace(/<!-- -->/g, ''), text = (C, p) => html(C, p).replace(/<[^>]+>/g, ' ').replace(/&quot;/g, '"').replace(/\s+/g, ' ')
  const P = 'components/cars/portal/', S = await t.load('lib/carsLinkServer.ts'), L = await t.load('lib/carsLink.ts'), I = await t.load(P + 'infoModel.ts'), Pm = await t.load(P + 'portalModel.ts')

  const { LIFETIME_LICENSE: LIFE } = await t.load('components/cars/customers/customerModel.ts')
  const me = (o = {}) => ({ kind: 'person', name: 'สมมติ ทดสอบ', id_no: '', contact_name: '', address: '', email: '', license_no: '', license_kind: '', license_day: null, license_exp: null, sos_name: '', sos_phone: '', id_photo: false, license_photo: false, ...o })
  const full = { id_no: GOOD, address: '1 หมู่ 1 สมมติ', license_no: '60000001', license_kind: 'ส่วนบุคคล', license_day: '2024-01-05', license_exp: '2029-01-05' }
  const errs = (m, touched, lic = true) => Object.keys(I.infoErrors(I.infoForm(me(m), touched), lic, TODAY)).sort()

  t.test('ฟอร์ม: ช่องที่ต้องกรอกตรงกับที่สัญญาต้องใช้', () => {
    t.eq(errs({}, {}), ['address', 'id_no', 'license_day', 'license_exp', 'license_kind', 'license_no'])
    t.eq(errs({}, full), [])
    t.eq(errs({}, {}, false), ['address', 'id_no'], 'ไม่ได้ขับเอง = ไม่ต้องมีใบขับขี่')
    t.eq(errs({}, { id_no: GOOD, address: 'x', license_no: '6' }, false), ['license_day', 'license_exp', 'license_kind'], 'ใส่เลขมาแล้วต้องครบทั้งชุด')
    t.eq(errs({}, { ...full, license_kind: LIFE, license_exp: null }), [], 'ตลอดชีพไม่มีวันหมดอายุ')
    t.eq(errs({}, { ...full, id_no: '1100000000017' }), ['id_no'], 'เลขบัตรพิมพ์ผิดหลัก')
    t.eq([errs({}, { ...full, id_no: 'AB1234567' }), errs({}, { ...full, name: ' ' }), errs({}, { ...full, license_day: '2027-05-01' }), errs({}, { ...full, email: 'x' }), errs({}, { ...full, sos_phone: '12' })], [[], ['name'], ['license_day'], ['email'], ['sos_phone']])
    t.eq(errs({ kind: 'company' }, { id_no: '0000000000001', address: 'x' }, false), ['contact_name'])
    const every = Object.values(I.infoErrors(I.infoForm(me(), { name: '' }), true, TODAY)); t.ok(every.length === 7 && every.every(x => /[ก-๙]/.test(x)))
  })
  t.test('ฟอร์ม: ส่งเฉพาะช่องที่ต่างจากของร้าน จัดรูปแบบก่อน', () => {
    const patch = (m, x) => I.infoPatch(I.infoForm(me(m), x), me(m))
    t.eq(patch({}, {}), {})
    t.eq(patch({ ...full }, { address: ' 1 หมู่ 1 สมมติ ' }), {}, 'ต่างแค่ช่องว่าง = ไม่ได้แก้')
    t.eq(patch({}, { id_no: '1-1000-00000-01-6', contact_name: 'x' }), { id_no: GOOD }, 'บุคคลธรรมดาไม่มีผู้ลงนาม')
    t.eq(patch({ kind: 'company' }, { contact_name: ' ผู้ลงนาม ' }), { contact_name: 'ผู้ลงนาม' })
    t.eq(patch({ ...full }, { license_kind: LIFE }), { license_kind: LIFE, license_exp: null })
    t.ok(I.licenseLate({ license_exp: '2026-12-30', license_kind: 'ส่วนบุคคล' }, '2027-01-02').includes('ก่อนวันคืนรถ'))
    t.eq([I.licenseLate({ license_exp: '2027-01-02', license_kind: 'ส่วนบุคคล' }, '2027-01-02'), I.licenseLate({ license_exp: null, license_kind: '' }, '2027-01-02')], ['', ''])
  })

  /** ฐานข้อมูลและที่เก็บรูปจำลอง */
  function fake(replies = {}) {
    const log = []
    return {
      log,
      rpc: async (fn, a) => {
        if (!fn.startsWith('mycar')) return { data: true, error: null } // ตัวนับจำนวนครั้ง
        log.push([fn, a])
        return replies[fn]?.(a) ?? { data: { state: 'ok', pin: 'ok' }, error: null }
      },
      storage: { from: bucket => ({ upload: async (p, body, o) => { log.push(['upload', bucket, p, o.contentType]); return { data: {}, error: null } } }) },
    }
  }
  const call = async (admin, init) => { const save = console.error, printed = []; console.error = (...a) => printed.push(a.join(' ')); try { const r = await S.handleMyCar(new Request('https://x.example/api/my-car', { method: 'POST', ...init }), admin); return { status: r.status, body: await r.json(), printed: printed.join() } } finally { console.error = save } }
  const info = (admin, p, over = {}) => call(admin, { headers: { 'content-type': 'application/json' }, body: JSON.stringify({ op: 'info', token: TOKEN, pin: '5678', p, ...over }) })
  const card = (admin, over = {}, file = jpg()) => { const f = new FormData(); for (const [k, v] of Object.entries({ token: TOKEN, pin: '5678', id: ID, card: 'id', ...over })) if (v !== undefined) f.append(k, v); f.append('file', new Blob([file], { type: 'image/jpeg' }), 'card'); return call(admin, { body: f }) }

  t.test('เซิร์ฟเวอร์: รับเฉพาะช่องที่ลูกค้าแก้ได้ ตรวจรูปแบบก่อนถึงฐานข้อมูล', async () => {
    const a = fake(), r = await info(a, { ...full, id_no: '1-1000 00000-01-6', license_exp: '', name: ' ก ', phone: '0999999999', black: false, kind: 'company', id_photo: 'cust/x' })
    t.eq([r.status, a.log], [200, [['mycar_info', { p_token: TOKEN, p_pin: '5678', p: { ...full, license_exp: null, name: 'ก' } }]]], 'ช่องอื่นถูกตัดทิ้ง')
    for (const [p, over] of [[null], [[]], ['x'], [{ name: 5 }], [{ name: 'ก'.repeat(201) }], [{ license_day: '5 ม.ค.' }], [{}, { pin: '' }], [{}, { pin: '12' }], [{}, { token: 'x' }]]) { const b = fake(), x = await info(b, p, over); t.eq([x.status, x.body.message, b.log.length], [400, S.MY_CAR_MSG.bad, 0], JSON.stringify([p, over])) }
    const bad = fake(), no = await info(bad, { id_no: '1100000000017' }); t.eq([no.status, no.body.message, bad.log.length], [409, S.MY_CAR_MSG.idNo, 0])
    const thai = await info(fake({ mycar_info: () => ({ data: null, error: { code: 'P0001', message: 'ใส่ที่อยู่ด้วย' } }) }), { ...full }); t.eq([thai.status, thai.body.message], [409, 'ใส่ที่อยู่ด้วย'])
    const old = await info(fake({ mycar_info: () => ({ data: null, error: { code: 'PGRST202', message: 'x' } }) }), { ...full }); t.eq([old.status, old.body.message, old.printed.includes(GOOD)], [503, S.MY_CAR_MSG.missing, false])
  })
  t.test('เซิร์ฟเวอร์: รูปบัตรเก็บในที่ของลูกค้าคนนั้น ถังส่วนตัว', async () => {
    const reply = { mycar_photo: a => ({ data: a.p_save ? { view: { state: 'ok', me: me({ id_photo: true }) } } : { path: `cust/${CUS}/${a.p_id}.${a.p_ext}` }, error: null }) }
    const a = fake(reply), r = await card(a); t.eq(r.status, 200)
    t.eq(a.log, [['mycar_photo', { p_token: TOKEN, p_pin: '5678', p_id: ID, p_ext: 'jpg', p_what: 'id', p_save: false }], ['upload', 'car-files', `cust/${CUS}/${ID}.jpg`, 'image/jpeg'], ['mycar_photo', { p_token: TOKEN, p_pin: '5678', p_id: ID, p_ext: 'jpg', p_what: 'id', p_save: true }]])
    t.ok(!JSON.stringify(r.body).includes('cust/'), 'ไม่บอกที่เก็บรูปกับลูกค้า')
    for (const over of [{ card: 'x' }, { card: '' }, { id: 'x' }, { token: 'x' }]) { const b = fake(reply); t.eq([(await card(b, over)).status, b.log.length], [400, 0], JSON.stringify(over)) }
    const svg = fake(reply), s = await card(svg, {}, Buffer.from('<svg onload=alert(1)>'.repeat(20))); t.eq([s.status, s.body.message, svg.log.length], [400, S.MY_CAR_MSG.image, 0])
    const wrong = fake({ mycar_photo: () => ({ data: { path: 'pay/x.jpg' }, error: null }) }); t.eq([(await card(wrong)).status, wrong.log.length], [503, 1], 'ที่เก็บผิดโฟลเดอร์ = ไม่เขียน')
  })

  const parse = (over = {}) => L.parseMyCar({ state: 'ok', pin: 'ok', now: iso(0), code: 'CR1', status: 'booked', start_at: iso(48), end_at: iso(96), days: 2, day_price: 1000, total: 2000, paid: 2000, due: 0, deposit: 0, held: 0, terms: {}, contract: { state: 'none' }, info: { miss: ['id_no', 'address', 'license_no', 'license_kind', 'license_day', 'license_exp'], lic: true, at: null }, me: me(), ...over }).rent
  const { default: InfoCard } = await t.load(P + 'InfoCard.tsx'), { default: InfoView } = await t.load(P + 'InfoView.tsx')
  const no = () => {}, api = { checkPin: no, info: no, card: no }, view = (r, preview = false) => text(InfoView, { token: TOKEN, rent: r, api, preview, onBack: no, onSent: no })
  t.test('หน้าลูกค้า: 4 ขั้นของการ์ด', () => {
    const at = iso(-1), c = over => text(InfoCard, { rent: parse(over), onOpen: no })
    t.eq([parse(), parse({ info: { miss: [], lic: true, at } }), parse({ info: { miss: [], lic: true, at: null } }), parse({ info: null })].map(Pm.infoStage), ['fill', 'sent', 'check', 'none'])
    t.ok(c().includes('เตรียมบัตรประชาชนและใบขับขี่') && c({ info: { miss: ['address'], lic: true } }).includes('กรอกส่วนที่ขาด') && !c({ info: { miss: ['id_no', 'address', 'x', 'name', 'contact_name'], lic: false } }).includes('ใบขับขี่'))
    t.ok(c({ info: { miss: [], at } }).includes('ร้านจะตรวจ แล้วส่งสัญญามาให้') && !c({ info: { miss: [], at }, contract: { state: 'wait', key: 'k' } }).includes('ร้านจะตรวจ') && c({ info: { miss: [] } }).includes('ร้านมีข้อมูลของคุณแล้ว'))
    t.eq(c({ info: null }), '')
  })
  t.test('หน้าลูกค้า: ต้องใส่เบอร์ก่อนจึงเห็นข้อมูล ; ฟอร์มครบ มีคำแจ้งเรื่องข้อมูลส่วนตัว', () => {
    const lock = view(parse({ pin: 'need', me: null })); t.ok(!lock.includes('ที่อยู่ตามบัตร') && lock.includes('4 ตัวท้าย'), lock)
    const f = view(parse())
    for (const x of ['รูปบัตรประชาชนหรือพาสปอร์ต', 'รูปใบขับขี่', 'ที่อยู่ตามบัตร', 'วันหมดอายุ', 'ลบภายใน 1 ปี', 'ศาสนาและหมู่เลือด', 'ส่งข้อมูลให้ร้าน', 'แจ้งร้าน']) t.ok(f.includes(x), x)
    t.ok(!/NaN|undefined|null/.test(f) && !f.includes('ชื่อผู้ลงนาม'))
    const co = view(parse({ me: me({ kind: 'company' }), info: { miss: ['contact_name'], lic: false } })); t.ok(co.includes('ชื่อผู้ลงนาม') && !co.includes('เลขที่ใบขับขี่'))
    t.ok(view(parse({ me: me({ kind: 'company', license_no: '6' }), info: { miss: [], lic: false } })).includes('เลขที่ใบขับขี่'))
    t.ok(f.includes('แจ้งชื่อและเลขใบขับขี่ของผู้ขับให้ร้านก่อน') && view(parse({ info: { miss: ['address'], lic: false } })).includes('เว้นส่วนนี้ไว้ได้'))
    const kept = view(parse({ me: me({ id_photo: true }), contract: { state: 'wait', key: 'k' } })); t.eq([kept.includes('รูปบัตรประชาชนหรือพาสปอร์ต: ร้านมีรูปแล้ว'), kept.split('ถ่ายหรือเลือกรูป').length], [true, 2], 'สัญญารอเซ็น: เปลี่ยนรูปที่ร้านใช้แล้วไม่ได้ เพิ่มรูปที่ขาดได้')
    t.ok(view(parse({ contract: { state: 'wait', key: 'k' } })).includes('ร้านต้องส่งสัญญาฉบับใหม่ก่อน') && view(parse({ info: null })).includes('แจ้งร้าน'))
    const pre = view(parse(), true); t.ok(pre.includes('ส่งรูปแทนลูกค้าไม่ได้') && !pre.includes('ถ่ายหรือเลือกรูป'))
  })
  t.test('ร่างที่ยังไม่ส่ง: อยู่แค่ในแท็บ เฉพาะช่องที่รู้จัก ส่งแล้วลบ', async () => {
    const A = await t.load(P + 'api.ts'), had = globalThis.window, m = new Map()
    globalThis.window = { sessionStorage: { getItem: k => m.get(k) ?? null, setItem: (k, v) => m.set(k, v), removeItem: k => m.delete(k) } }
    try {
      t.eq(A.readInfoDraft(TOKEN, me()), {}); A.writeInfoDraft(TOKEN, { name: 'ก', license_exp: null }, me()); t.eq([A.readInfoDraft(TOKEN, me()), A.readInfoDraft('x', me())], [{ name: 'ก', license_exp: null }, {}])
      t.eq(A.readInfoDraft(TOKEN, me({ name: 'ร้านแก้แล้ว' })), { license_exp: null }, 'ร้านแก้ช่องนั้นหลังจากลูกค้าพิมพ์ = ใช้ของร้าน')
      for (const bad of ['{', 'null', '5', '{"name":"ก"}', '{"p":{"name":5,"phone":"1","address":null},"was":{"name":"สมมติ ทดสอบ","address":""}}', '{"p":{"name":"ก"}}']) { m.set(`my-car-info:${TOKEN}`, bad); t.eq(A.readInfoDraft(TOKEN, me()), {}, bad) }
      A.writeInfoDraft(TOKEN, {}); t.eq(m.size, 0)
      globalThis.window = { get sessionStorage() { throw new Error('blocked') } }; t.eq(A.readInfoDraft(TOKEN, me()), {}); A.writeInfoDraft(TOKEN, { name: 'ก' }, me())
    } finally { if (had === undefined) delete globalThis.window; else globalThis.window = had }
  })

  // ---------- ฝั่งร้าน ----------
  const M = await t.load('components/cars/link/linkModel.ts'), G = await t.load('components/cars/detail/logic.ts'), H = await t.load('components/cars/home/homeModel.ts'), T = await t.load('components/cars/detail/lineText.ts'), { DEFAULT_CAR_SETTINGS } = await t.load('lib/cars.ts')
  const cus = o => ({ id: 'u', phone: '0812345678', phone2: '', line: '', black: false, note: '', updated_at: 'u1', ...me(), ...o, id_photo: null, license_photo: null })
  const row = (o = {}) => ({ id: 'r', code: 'CR1', status: 'booked', car_id: 'c', customer_id: 'u', name: 'สมมติ ทดสอบ', phone: '0812345678', start_at: iso(48), end_at: iso(96), hold_until: null, total: 2000, paid: 1000, held: 0, due: 1000, deposit: 3000, contract_ok: false, drivers: [], customer: cus(), payments: [], contracts: [], logs: [], extras: [], charges: [], pickup_place: '', return_place: '', send_by: '', take_by: '', terms: {}, ...o })
  const link = (o = {}) => ({ token: TOKEN, open: true, state: 'none', made_at: iso(-3), seen_at: null, seen_n: 0, locked: false, ready: true, over: false, can_share: false, points: [], asks: true, info_at: null, info: false, twin: null, ...o })
  t.test('ร้าน: ขั้นต่อไปพาไปส่งลิงก์ → ตรวจข้อมูล → เซ็น', () => {
    const act = (r, l) => { const s = G.nextStep(r, NOW, l); return [s.act, s.label] }, ready = row({ customer: cus(full) })
    t.eq(act(row(), null), ['ask', 'ส่งลิงก์ให้ลูกค้ากรอก']); t.eq(act(row(), link()), ['ask', 'ส่งลิงก์อีกครั้ง']); t.eq(act(row({ customer: cus({ phone: '' }) }), null), ['ask', 'ใส่เบอร์โทร'])
    t.eq([act(row(), undefined)[0], act(row(), link({ asks: false }))[0], act(row(), link({ over: true }))[0], act(ready, null)[0]], ['sign', 'sign', 'sign', 'sign'], 'ยังไม่รัน fix-49 หรือข้อมูลครบแล้ว = เหมือนเดิม')
    t.eq([act(row({ info: true, customer: cus(full) }), link())[0], act(ready, link({ info: true }))[0], act(row({ info: true, status: 'hold' }), link())[0], act(row({ info: true, contract_ok: true }), link())[0], act(row({ info: true, slip: 1, slips: [{ id: 's', state: 'wait', at: iso(0), kind: 'rest', amount: 1 }] }), link())[0]], ['check', 'check', 'check', 'handover', 'slip'])
    t.eq([row(), ready, row({ contract_ok: true }), row({ status: 'done' }), row({ status: 'hold', hold_until: iso(1) }), row({ status: 'hold', hold_until: iso(-1) })].map(r => M.lacksInfo(r, NOW)), [true, false, false, false, true, false], 'ล็อกคิวหมดเวลา = ลูกค้ากรอกไม่ได้')
    t.eq(act(row(), link({ state: 'wait', ready: true }))[0], 'sign', 'ส่งสัญญาไปแล้วทั้งที่ข้อมูลไม่ครบ = รอเซ็น ไม่กลับไปขอข้อมูล')
    t.eq([link(), link({ info: true }), link({ state: 'wait' }), link({ open: false }), null].map(l => M.isAsking(l, row(), NOW)), [true, false, false, false, false])
  })
  t.test('ร้าน: ข้อความ LINE ชวนกรอกข้อมูล และรายการที่ต้องทำในหน้าแรก', () => {
    const car = { id: 'c', plate: '1กข 1234', province: '', brand: 'BYD', model: 'X', year: 2026, color: '', rates: [], photos: [], fuel: 'ev' }
    const say = (l, r) => T.lineText('link', r, car, DEFAULT_CAR_SETTINGS, M.lineLink(l, r, NOW)), ask = say(link(), row())
    for (const x of ['กรอกข้อมูลและส่งรูปบัตร', '4 ตัวท้าย', 'ส่งสัญญาให้อ่านและเซ็นในลิงก์เดียวกัน']) t.ok(ask.includes(x), ask)
    t.ok(!say(link(), row({ customer: cus(full) })).includes('กรอกข้อมูล'))
    t.eq(H.todoList([row({ info: true })], NOW).map(x => [x.kind, x.more?.length ?? 0]), [['info', 0]])
    t.ok(!H.todoList([row()], NOW).some(x => x.kind === 'info'))
  })
}
