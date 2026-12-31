// ===== ร้านเช่ารถ: หน้าพนักงานส่ง-รับรถ (ไม่แตะเน็ต/ฐานข้อมูล ; ชื่อ เบอร์ ทะเบียนแต่งขึ้น) =====
// วิธีรัน:  node tools/seat-tests/run.mjs cars-handover
import path from 'node:path'
import { createRequire, registerHooks } from 'node:module'
import { pathToFileURL } from 'node:url'
import { installTsxHooks } from './lib/tsx-hooks.mjs'

const js = code => ({ url: 'data:text/javascript,' + encodeURIComponent(code), format: 'module', shortCircuit: true })

export default async function (t) {
  installTsxHooks()
  registerHooks({
    resolve(s, ctx, next) {
      if (/\/(components|app|lib)\//.test(ctx.parentURL ?? '')) {
        if (s === 'next/link') return next(pathToFileURL(path.join(t.repo, 'node_modules/next/link.js')).href, ctx)
        if (s === 'next/dynamic') return js('export default()=>()=>null')
        if (s === 'next/navigation') return js('export const useRouter=()=>({refresh(){},push(){}})')
        if (s === '@/lib/supabase/client') return js('export const createClient=()=>({})')
      }
      return next(s, ctx)
    },
  })
  const require = createRequire(path.join(t.repo, 'package.json'))
  const { createElement: h } = require('react')
  const { renderToStaticMarkup } = require('react-dom/server')
  const html = (C, p) => renderToStaticMarkup(h(C, p)).replace(/<!-- -->/g, '')
  const L = await t.load('lib/cars.ts'), M = await t.load('components/cars/handover/model.ts')
  const { default: List } = await t.load('components/cars/handover/HandoverList.tsx')
  const { default: Client } = await t.load('components/cars/handover/HandoverClient.tsx')
  const End = await t.load('components/cars/handover/EndSteps.tsx'), Steps = await t.load('components/cars/handover/CarSteps.tsx')
  const Send = await t.load('components/cars/handover/SendSteps.tsx'), Back = await t.load('components/cars/handover/ReturnSteps.tsx')
  const live = (o = {}) => ({ state: { now: T(26, '12:00'), link: 'open', token: 'a'.repeat(32), contract: 'none', ver: '', seen: null, k: '', can: true, on: false, at: null, acc: 0, spot: null, sign: null, ...o }, status: 'ready', url: 'https://maxevcars.test/' + 'a'.repeat(32), busy: false, other: false, claim: null, make: async () => {}, poke() {} })
  const { default: Film } = await t.load('components/cars/handover/VideoStep.tsx')

  const T = (d, tm = '10:00') => L.fromBkkParts(`2026-12-${d}`, tm), now = Date.parse(T(26, '12:00'))
  const car = { id: '1', plate: '1กข 1234', brand: 'ทดสอบ', model: 'รุ่นหนึ่ง', color: '', fuel: 'ev', gear: 'auto', seats: 5, rates: [], deposit: 5000, photos: [], status: 'ready', odo: 1000 }
  const boot = (o = {}) => L.parseCarBoot({ now: T(26, '12:00'), today: '2026-12-26', manager: false, me: 'สมชาย ใจดี', settings: { min_photos: 2, grace_hours: 1, energy_fee: 20, clean_fee: 500, smoke_fee: 2000, photo_spots: ['ด้านหน้า', 'ด้านหลัง'], checklist: ['ยางอะไหล่', 'สายชาร์จ'], ...o.settings }, cars: [car], ...o.top })
  const row = (id, status, from, to, o = {}) => ({ id, code: `CR-${id}`, status, car_id: '1', customer_id: 'c', name: `ลูกค้า ${id}`, phone: '0812345678', line: '', black: false, start_at: from, end_at: to, out_at: status === 'out' ? from : null, in_at: null, days: 2, total: 5000, deposit: 5000, paid: 5000, held: 5000, due: 0, contract_ok: true, hold_until: null, pickup_place: 'ที่ร้าน', return_place: 'ที่ร้าน', send_by: '', take_by: '', created_at: from, ...o })
  const customer = { id: 'c', kind: 'person', name: 'ลูกค้า ทดสอบ', id_no: '', phone: '0812345678', line: '', address: '', contact_name: '', license_no: '', license_kind: '', license_day: null, license_exp: '2027-05-01', id_photo: null, license_photo: null, black_reason: '' }
  const rental = (status, o = {}) => ({ ...row('r1', status, status === 'out' ? T(24) : T(26, '13:00'), status === 'out' ? T(26) : T(28, '13:00')), day_price: 2500, discount: 0, extras: [], charges: [], km_per_day: 300, over_km_fee: 5, late_fee_hour: 200, deductible: 0, drivers: [], note: '', out_info: status === 'out' ? { odo: 1000, energy: 90, checks: [{ name: 'ยางอะไหล่', ok: false, note: 'ไม่มีมาแต่แรก' }], photos: [{ spot: 'ด้านหน้า', path: 'rent/a.jpg' }], damage: 'รอยขีดซ้าย' } : null, in_info: null, cancel_reason: '', updated_at: '', customer, payments: [], contracts: [], logs: [], next: null, ...o })
  const ctx = (mode, r, d = {}, s = boot().settings) => ({ mode, d: { ...M.newDraft(mode, r, now), ...d }, r, car, s, now })
  const sign = x => { x.d.sign = 'data:image/png;base64,AAAAAAAAAAAAAAAAAAAA'; x.d.signFor = M.signKey(x); return x }
  const photos = [{ spot: 'ด้านหน้า', path: 'rent/1.jpg' }, { spot: 'ด้านหลัง', path: 'rent/2.jpg' }]
  const videos = [{ path: 'rent/r1/v1.mp4', sec: 42 }]
  const full = { idTicks: [...M.ID_TICKS], videos, photos, odo: '1000', energy: '90', told: [...M.TELL_KEYS, 'scratch'] }
  const steps = x => [...new Set(M.problems(x).map(p => p.step))]
  const allChecks = M.checkItems(boot().settings, 'ev').map(name => ({ name, ok: true, note: '' }))

  t.test('ส่งรถ: บอกทุกขั้นที่ขาดตามลำดับ ครบแล้วตรงกับที่ฐานข้อมูลขอ', () => {
    t.eq(steps(ctx('out', rental('booked', { contract_ok: false, due: 2500 }))), ['id', 'video', 'photos', 'meter', 'checks', 'money', 'contract', 'sign'])
    const x = sign(ctx('out', rental('booked'), { ...full, checks: allChecks }))
    t.eq(M.problems(x), [])
    t.eq(L.handoverMissing('out', M.infoOf(x), true, 2), [])
    t.eq(M.moveArgs(x).at, undefined, 'ไม่แก้เวลา = ใช้เวลาฐานข้อมูลตอนกดยืนยัน')
    t.eq(steps({ ...x, d: { ...x.d, odo: '1005' } }), ['sign'], 'เลขเปลี่ยนหลังเซ็น ต้องเซ็นใหม่')
    t.eq(steps(sign(ctx('out', rental('booked'), { ...full, checks: allChecks, odo: '900' }))), ['meter'], 'ต่ำกว่าเลขเดิมต้องยืนยัน')
    t.eq(steps(sign(ctx('out', rental('booked'), { ...full, checks: allChecks, odo: '900', odoOk: '900' }))), [])
    const owe = rental('booked', { due: 2500, held: 0 })
    t.eq(steps(sign(ctx('out', owe, { ...full, checks: allChecks }))), ['money'])
    t.eq(steps(sign(ctx('out', owe, { ...full, checks: allChecks, moneyOk: M.oweKey(owe) }))), [])
    t.eq(steps(sign(ctx('out', { ...owe, due: 3000 }, { ...full, checks: allChecks, moneyOk: M.oweKey(owe) }))), ['money'], 'ยอดเปลี่ยน ต้องยืนยันใหม่')
  })
  t.test('วิดีโอรอบคัน: ต้องมีก่อนปิดงาน คลิปที่กำลังส่งนับว่าถ่ายแล้ว ผู้จัดการข้ามได้โดยจดเหตุผล', () => {
    const none = { ...full, checks: allChecks, videos: [] }, x = sign(ctx('out', rental('booked'), none))
    t.eq(M.problems(x), [{ step: 'video', text: 'ยังไม่ได้ถ่ายวิดีโอรอบคันก่อนส่งรถ' }])
    t.eq([M.problems({ ...x, clips: 1 }), M.infoOf({ ...x, clips: 1 }).videos], [[], undefined], 'ส่งไม่ทันก็ยืนยันได้ แนบตามทีหลัง')
    t.eq([M.moveArgs(x, 'กล้องเสีย').info.video_skip, M.moveArgs({ ...x, clips: 1 }, 'ก').info.video_skip, M.moveArgs(sign(ctx('out', rental('booked'), { ...full, checks: allChecks })), 'ก').info.video_skip, M.moveArgs(x).info.video_skip], ['กล้องเสีย', undefined, undefined, undefined])
    t.eq(M.infoOf(sign(ctx('out', rental('booked'), { ...full, checks: allChecks }))).videos, videos)
    const later = { ...x, d: { ...x.d, videos } }
    t.eq(M.infoOf(later).sign, x.d.sign, 'คลิปถึงร้านหลังลูกค้าเซ็น ลายเซ็นยังใช้ได้')
  })
  t.test('ค่ารอยใหม่: ยึดสัญญาที่เซ็น → ตั้งค่าร้าน ; ลงใบส่งรถเฉพาะเมื่อลูกค้าเซ็นตกลง ; ตอนคืนคิดเฉพาะใบที่ตกลงไว้', () => {
    const S = (n = 500) => boot({ settings: { scratch_fee: n } }).settings, out = (d = {}, s = S(), o = {}) => ({ ...ctx('out', rental('booked'), { ...full, checks: allChecks, ...d }, s), ...o })
    t.eq([M.scratchOf(out()), M.scratchOf(out({}, S(0))), M.scratchOf(out({}, S(800), { agreedFee: 500 })), M.scratchOf(out({}, S(0), { agreedFee: 500 })), M.scratchOf(out({ noFee: true })), M.scratchOf(out({ noFee: true }, S(), { agreedFee: 500 }))], [500, 0, 500, 0, 0, 500])
    t.eq([M.tellKeys(out()).includes('scratch'), M.tellKeys(out({ noFee: true })).includes('scratch')], [true, false])
    t.eq(M.problems(sign(out({ told: [...M.TELL_KEYS] }))).map(p => p.text), ['อธิบายลูกค้าอีก 1 เรื่อง'])
    t.eq(M.problems(sign(out({ told: [...M.TELL_KEYS] }, S(0)))), [])
    const fee = x => { const i = M.infoOf(x); return [i.scratch_fee, i.rule.scratch_fee] }
    t.eq([fee(sign(out())), fee(out()), fee(out({}, S(), { agreedFee: 500 })), fee(sign(out({ noFee: true }))), fee(sign(out({}, S(0))))], [[500, 500], [undefined, undefined], [500, 500], [undefined, undefined], [undefined, undefined]], 'ยังไม่เซ็น = ยังไม่ตกลง ยกเว้นอยู่ในสัญญา')
    const was = sign(out()); t.eq(M.infoOf({ ...was, s: S(700) }).sign, undefined, 'อัตราเปลี่ยนหลังเซ็น ต้องเซ็นใหม่')
    const agreed = rental('out', { out_info: { ...rental('out').out_info, scratch_fee: 500 } }), ph = ['rent/r1/s.jpg']
    const mark = (o = {}) => ({ key: 'a' + Math.random(), note: 'ประตูซ้าย', photos: ph, amount: '500', scratch: true, ...o })
    const back = (marks, r = agreed) => ctx('done', r, { odo: '1100', energy: '90', videos, photos, checks: allChecks, marks }, S(900))
    const names = x => M.returnMoney(x.d, x.r, x.car, x.s).damages.map(l => [l.name, l.amount]), bad = x => M.problems(x).filter(p => p.step === 'damage').map(p => p.text)
    t.eq([M.scratchOf(back([])), M.scratchOf(back([], rental('out')))], [500, 0], 'ร้านแก้อัตราทีหลังไม่มีผลกับใบที่ออกไปแล้ว')
    t.eq(names(back([mark(), mark({ note: 'กันชนหลัง', amount: '350' }), mark({ note: 'ไฟแตก', amount: '4000', scratch: undefined })])), [['ค่าซ่อมรอยใหม่: ประตูซ้าย', 500], ['ค่าซ่อมรอยใหม่: กันชนหลัง', 350], ['ค่าเสียหาย: ไฟแตก', 4000]])
    t.eq(bad(back([mark(), mark({ amount: '4000', scratch: undefined, photos: [] })])), [])
    t.eq(bad(back([mark({ photos: [] })])), ['ถ่ายรูปรอยใหม่ให้เห็นชัดก่อนคิดเงิน'])
    t.ok(bad(back([mark({ amount: '501' })]))[0].startsWith('ค่าซ่อมรอยใหม่เกินรอยละ ฿500'))
    const view = (C, x) => html(C, { x, live: live(), queue: { shots: [] }, videos: { clips: [] }, boot: boot(), patch() {}, onRental() {}, onBusy() {}, onHold() {} })
    const w = view(Back.DamageStep, back([mark(), mark()])), old = view(Back.DamageStep, back([], rental('out')))
    for (const k of ['เพิ่มรอยใหม่ (฿500)', 'รอยใหม่ 2 รอย รวม', '฿1,000', 'เพิ่มความเสียหายอื่น']) t.ok(w.includes(k), k)
    t.ok(!old.includes('รอยละ') && old.includes('มีความเสียหาย'), 'ใบที่ไม่ได้ตกลงไว้ ไม่เสนอราคาต่อรอย')
    const sg = view(End.SignStep, out()), no = view(End.SignStep, out({ noFee: true })), held = view(End.SignStep, out({}, S(), { agreedFee: 500 }))
    t.ok(sg.includes(L.scratchRule(500)) && sg.includes('ตกลงเรื่องค่าซ่อมรอยใหม่') && sg.includes('ลูกค้าไม่ตกลงค่าซ่อมรอยใหม่'))
    t.ok(!no.includes('ตกลงเรื่องค่าซ่อมรอยใหม่') && no.includes('คิดตามค่าซ่อมจริงที่มีหลักฐาน'))
    t.ok(held.includes(L.scratchRule(500)) && !held.includes('ลูกค้าไม่ตกลงค่าซ่อมรอยใหม่'), 'อยู่ในสัญญาที่เซ็นแล้ว ไม่ถามซ้ำ')
    t.eq([L.scratchRule(0), L.scratchRule(null), L.scratchRule(undefined)], ['', '', ''])
  })
  t.test('ร่างในเครื่อง: เปิดกลับมาทำต่อ รหัสเงินเดิม ทิ้งเมื่อสถานะเปลี่ยน', () => {
    const m = new Map(), store = { get length() { return m.size }, key: i => [...m.keys()][i] ?? null, getItem: k => m.get(k) ?? null, setItem: (k, v) => m.set(k, v), removeItem: k => m.delete(k) }
    const r = rental('booked'), d = { ...M.newDraft('out', r, now), step: 'checks', odo: '1234', lines: [{ key: 'l1', name: 'ก', amount: '1' }] }
    M.saveDraft(store, 'r1', 'out', d)
    const back = M.loadDraft(store, 'out', r)
    t.eq([back.step, back.odo, back.payIds.use === d.payIds.use, back.lines[0].key], ['checks', '1234', true, 'r0'])
    t.eq([...M.pendingDrafts(store, [r], Date.now())], ['r1'])
    t.eq([...M.pendingDrafts(store, [{ ...r, status: 'out', out_at: T(26) }], Date.now()), m.size], [0], 'ส่งไปแล้วจากเครื่องอื่น')
    M.saveDraft(store, 'r1', 'out', d)
    t.eq([M.loadDraft(store, 'out', { ...r, car_id: '2' }), m.size], [null, 0], 'เปลี่ยนรถ')
    m.set('car-handover:r1:out', '{พัง')
    t.eq(M.loadDraft(store, 'out', r), null)
    t.eq([M.loadDraft(null, 'out', r), M.pendingDrafts(null, [r], now).size], [null, 0])
  })
  t.test('เปิดหน้ารับคืนดูไว้ก่อน: เวลาคืนใช้ตอนเปิดทำจริง ; กรอกเลขหรือตั้งเวลาเองแล้ว = คงเดิม', () => {
    const m = new Map(), store = { get length() { return m.size }, key: i => [...m.keys()][i] ?? null, getItem: k => m.get(k) ?? null, setItem: (k, v) => m.set(k, v), removeItem: k => m.delete(k) }
    const r = rental('out'), old = { ...M.newDraft('done', r, Date.now()), day: '2026-12-24', time: '08:00' }
    const load = o => { M.saveDraft(store, 'r1', 'done', { ...old, ...o }); const x = M.loadDraft(store, 'done', r); return [x.day, x.time] }
    const kept = ['2026-12-24', '08:00'], live = L.toBkkParts(new Date().toISOString()).day
    t.eq([load({})[0], load({ step: 'photos' })[0]], [live, live], 'ยังไม่ได้กรอก')
    t.eq([load({ odo: '1200' }), load({ energy: '80' }), load({ timed: true })], [kept, kept, kept])
  })
  t.test('เซ็นรับรถ: รอรูปร่องรอยที่ไม่ได้พิมพ์บอกให้ถึงร้านก่อน', () => {
    const shot = (o = {}) => ({ key: 'q', to: 'mark:m', error: '', ...o }), mark = (o = {}) => ({ key: 'm', note: '', photos: [], amount: '', ...o })
    const wait = (marks, shots, d = {}) => html(End.SignStep, { x: ctx('out', rental('booked'), { ...full, marks, ...d }), patch() {}, live: live(), boot: boot(), queue: { shots } }).includes('รอรูปร่องรอยส่งถึงร้านก่อน')
    t.eq(wait([mark()], [shot()]), true)
    t.eq([wait([mark({ note: 'รอยประตู' })], [shot()]), wait([mark({ photos: ['rent/9.jpg'] })], [shot()]), wait([mark()], [shot({ error: 'ส่งไม่สำเร็จ' })]), wait([mark()], [shot({ to: 'spot:ด้านหน้า' })]), wait([mark()], [shot()], { sign: 'x' })], [false, false, false, false, false])
  })
  t.test('แบตรถไฟฟ้า: คืน 60% ขึ้นไปไม่เตือน ไม่คิดเงิน ; ต่ำกว่านั้นนับจาก 60 ; จำเกณฑ์ไว้ตั้งแต่ส่งรถ', () => {
    const r = rental('out'), base = { live: live(), patch() {}, onBusy() {}, onRental() {}, onHold() {}, queue: { shots: [] }, boot: boot() }, free = boot({ settings: { energy_fee: 0 } }).settings
    const meter = energy => html(Steps.MeterStep, { ...base, x: ctx('done', r, { odo: '1100', energy }) }), money = (energy, s) => html(Back.ChargeStep, { ...base, x: ctx('done', r, { odo: '1100', energy }, s) })
    t.ok(meter('60').includes('ตอนส่งรถ 90% คืนได้ตั้งแต่ 60%') && meter('60').includes('ไม่คิดเงิน') && !meter('60').includes('ขาด'), meter('60'))
    t.ok(meter('50').includes('ต่ำกว่า 60% ที่ตกลงไว้ ขาด 10%'), meter('50'))
    t.ok(money('50').includes('แบต/น้ำมันขาด 10%') && !money('60').includes('แบต/น้ำมันขาด'))
    t.ok(money('50', free).includes('ใส่ค่าเติมแบตเตอรี่') && !money('60', free).includes('ใส่ค่าเติม'), 'ไม่ได้ตั้งราคาไว้: เตือนเฉพาะเมื่อต่ำกว่าเกณฑ์')
    t.eq([M.infoOf(ctx('out', rental('booked'), full)).energy_min, M.infoOf({ ...ctx('out', rental('booked'), full), car: { ...car, fuel: 'petrol' } }).energy_min, M.infoOf(ctx('done', r, full)).energy_min], [60, undefined, undefined])
    const agreed = { ...ctx('out', rental('booked'), full), s: { ...boot().settings, energy_min: 80 }, agreedMin: 60 }
    t.eq(M.infoOf(agreed).energy_min, 60, 'ร้านแก้ตั้งค่าหลังลูกค้าเซ็น = ยึดตามสัญญา'); t.ok(html(End.SignStep, { ...base, x: agreed }).includes('แบตเหลือ 60%'))
    t.ok(html(End.SignStep, { ...base, x: ctx('out', rental('booked'), { ...full, energy: '45' }) }).includes('แบตเหลือ 45%'), 'ส่งรถไม่ถึงเกณฑ์')
    t.ok(html(End.SignStep, { ...base, x: ctx('out', rental('booked'), full) }).includes('แบตเตอรี่: คืนได้เมื่อแบตเหลือ 60% ขึ้นไป'))
  })
  t.test('รับคืน: คิดค่าคืนช้า/ระยะทาง หักประกัน คืนส่วนที่เหลือ', () => {
    const r = rental('out'), s = boot().settings
    const m = M.returnMoney({ ...M.newDraft('done', r, now), odo: '1700', energy: '90' }, r, car, s)
    const extra = m.charges.reduce((n, c) => n + c.amount, 0)
    t.eq([m.auto.map(c => c.key).sort(), m.due, m.use + m.back, m.use, m.more], [['km', 'late'], extra, 5000, extra, 0])
    t.eq(m.pay.map(p => p.kind), ['deposit_use', 'deposit_out'])
    t.ok(extra >= 500, String(extra))
    const off = M.returnMoney({ ...M.newDraft('done', r, now), odo: '1700', energy: '90', auto: Object.fromEntries(m.auto.map(c => [c.key, { amount: '', base: c.amount }])) }, r, car, s)
    t.eq([off.charges, off.pay.map(p => [p.kind, p.amount])], [[], [['deposit_out', 5000]]], 'ไม่คิดสักรายการ')
    const d = { ...M.newDraft('done', r, now), odo: '1000', energy: '90', marks: [{ key: 'm', note: 'กันชนแตก', photos: [], amount: '8000' }], auto: off.auto && Object.fromEntries(m.auto.map(c => [c.key, { amount: '', base: c.amount }])) }
    const big = M.returnMoney(d, r, car, s), sep = M.returnMoney({ ...d, split: 'pay' }, r, car, s), later = M.returnMoney({ ...d, more: { ...d.more, later: true }, back: { ...d.back, later: true } }, r, car, s)
    t.eq([sep.use, sep.more, sep.back, sep.pay.map(p => p.kind)], [0, big.due, 5000, ['rent', 'deposit_out']])
    t.eq([big.use, big.more, big.back], [5000, big.due - 5000, 0])
    t.eq(later.pay.map(p => p.kind), ['deposit_use'], 'ค้างไว้ก่อน')
    t.eq(new Set(big.pay.map(p => p.id)).size, big.pay.length)
    t.ok(M.returnMoney({ ...d, lines: [{ key: 'a', name: 'ก', amount: 'x' }] }, r, car, s).error)
  })
  t.test('รับคืน: คืนก่อนกำหนดต้องเลือกวัน เลขไมล์ถอยหลังข้ามไม่ได้ เวลาก่อนส่งไม่ได้', () => {
    const r = rental('out', { start_at: T(25), out_at: T(25), end_at: T(30), days: 5 })
    const x = ctx('done', r, { odo: '900' })
    t.ok(M.problems(x).some(p => p.step === 'meter' && p.hard) && M.problems(x).some(p => p.step === 'money'))
    t.eq(M.moveArgs({ ...x, d: { ...x.d, odo: '1100', days: 'less' } }).days, L.usedDays(r, T(26, '12:00'), 1))
    t.eq('days' in M.moveArgs({ ...x, d: { ...x.d, odo: '1100', days: 'full' } }), false)
    t.ok(M.problems(ctx('done', r, { day: '2026-12-24', time: '09:00' })).some(p => p.hard))
    t.eq(M.moveArgs(x, 'ลูกค้าไม่อยู่').skip, 'ลูกค้าไม่อยู่')
    const ok = ctx('done', rental('out'), { odo: '1100', energy: '90', videos, photos, checks: allChecks, noDamage: true })
    t.eq(steps(sign(ok)), ['money'], 'ต้องยืนยันยอดเงินก่อนเสมอ')
    ok.d.moneyOk = M.cashKey(M.returnMoney(ok.d, ok.r, car, ok.s))
    t.eq([steps(ok), L.handoverMissing('done', M.infoOf(ok), true, 2)], [[], []])
    ok.d.back = { ...ok.d.back, method: 'cash' }
    t.eq(steps(ok), ['money'], 'เปลี่ยนวิธีจ่าย ยืนยันใหม่')
  })
  t.test('ร้านแก้ค่าใช้จ่ายระหว่างรับรถ: ตามให้ทันโดยไม่แตะบรรทัดของพนักงาน', () => {
    const r = rental('out'), fine = a => [{ name: 'ใบสั่ง', amount: a }], say = d => d.lines.map(l => [l.name, l.amount])
    const d0 = M.newDraft('done', r, now), d1 = M.syncLines({ ...d0, lines: [{ key: 'x', name: 'ค่าล้าง', amount: '100' }] }, { charges: fine(500) })
    t.eq([M.syncLines(d0, r) === d0, say(d1)], [true, [['ค่าล้าง', '100'], ['ใบสั่ง', '500']]])
    const d2 = M.syncLines(d1, { charges: fine(800) })
    t.eq([say(d2), say(M.syncLines(d2, { charges: [] })), M.syncLines(d2, { charges: fine(800) }) === d2], [[['ค่าล้าง', '100'], ['ใบสั่ง', '800']], [['ค่าล้าง', '100']], true])
    t.eq(M.moveArgs(ctx('done', { ...r, charges: fine(800) }, { ...d2, odo: '1100', energy: '90', day: '2026-12-26', time: '10:00' })).charges.reduce((n, c) => n + c.amount, 0), 900)
    t.eq(say(M.syncLines(d0, { charges: [{ name: 'คืนรถช้า 2 ชม.', amount: 400 }] })), [], 'ค่าปรับที่ระบบคิดเองไม่ยกมาซ้ำ')
  })
  t.test('รับคืน: ข้ามขั้นไม่ลงเงินที่ยังไม่ยืนยัน กติกาตามวันที่เซ็น วันเช่าที่คิดเกิน 24 ชม. และรูปขั้นต่ำมากกว่ามุม', () => {
    const r = rental('out'), x = ctx('done', r, { odo: '1700', energy: '90' }), money = M.returnMoney(x.d, r, car, x.s)
    const a = M.moveArgs(x, 'ลูกค้าไม่อยู่'), b = M.moveArgs({ ...x, d: { ...x.d, moneyOk: M.cashKey(money) } }, 'ลูกค้าไม่อยู่')
    t.eq([a.pay, a.charges, b.pay.map(p => p.kind), a.info.charges], [[], money.charges, ['deposit_use', 'deposit_out'], money.charges])
    // ช้า 2 ชม. : ตั้งค่าวันนี้ให้เกิน 1 ชม. = 1 วัน แต่ตอนส่งรถตกลงไว้ 5 ชม.
    const now1 = boot({ settings: { late_day_after: 1 } }).settings, late = s => rr => M.returnMoney({ ...M.newDraft('done', rr, now), odo: '1100', energy: '90' }, rr, car, s).auto.find(c => c.key === 'late').amount
    t.eq([late(now1)(r), late(now1)({ ...r, out_info: { ...r.out_info, rule: { grace_hours: 1, late_day_after: 5 } } })], [2500, 400])
    t.eq(M.infoOf(ctx('out', rental('booked'))).rule, { grace_hours: 1, late_day_after: boot().settings.late_day_after })
    const early = (o, day) => M.returnMoney({ ...M.newDraft('done', rental('out', o), now), day: `2026-12-${day}`, time: '10:00', odo: '1100', energy: '90' }, rental('out', o), car, boot().settings).early
    t.eq([early({ days: 3 }, 26), early({ days: 3 }, 25), early({}, 25), early({}, 26)], [0, 2, 1, 0], 'คืนตรงเวลาไม่นับเป็นคืนก่อน')
    const s8 = { ...boot().settings, min_photos: 4 }
    t.eq([M.spotsFor(s8, []), M.spotsFor(boot().settings, [])], [['ด้านหน้า', 'ด้านหลัง', 'รูปเพิ่มเติม 1', 'รูปเพิ่มเติม 2'], ['ด้านหน้า', 'ด้านหลัง']])
  })
  t.test('หน้ารายการ: เลยเวลาก่อน ของที่ขาด งานของฉัน คนขับไม่เห็นลิงก์ที่เปิดไม่ได้', () => {
    const rows = [row('พรุ่งนี้', 'booked', T(27), T(28)), row('เย็นนี้', 'booked', T(26, '17:00'), T(28), { contract_ok: false, due: 1500, held: 0, send_by: 'สมชาย  ใจดี', pickup_place: 'โรงแรมทดสอบ' }), row('ช้า', 'out', T(24), T(26, '09:00')), row('จบ', 'done', T(24), T(25), { out_at: T(24), in_at: T(26, '08:00') })]
    const p = { boot: boot(), initial: { now: T(26, '12:00'), rows }, staff: false }, out = html(List, p)
    t.ok(out.indexOf('ลูกค้า ช้า') < out.indexOf('ลูกค้า เย็นนี้') && out.indexOf('ลูกค้า เย็นนี้') < out.indexOf('ลูกค้า พรุ่งนี้'))
    for (const s of ['เลยเวลา 1 งาน', 'ยังไม่เซ็นสัญญา', 'เก็บเงิน ฿1,500', 'เก็บประกัน ฿5,000', 'เริ่มส่งรถ', 'เริ่มรับรถคืน', 'google.com/maps', 'พรุ่งนี้', 'เสร็จแล้ววันนี้ 1 งาน', 'tel:0812345678']) t.ok(out.includes(s), s)
    t.ok(!/href="\/cars\/(?!handover)/.test(out) && !/href="\/cars\/(?!handover)/.test(html(List, { ...p, initial: { now: p.initial.now, rows: [] } })))
    t.ok(html(List, { ...p, staff: true, initial: { now: p.initial.now, rows: [] } }).includes('/cars/rentals/new'))
    t.eq(M.jobsOf(rows, now, '2027-01-02').filter(j => M.isMine(j, 'สมชาย ใจดี')).map(j => j.row.id), ['เย็นนี้'])
    t.eq([M.isMine({ by: '' }, ''), M.placeLink('https://maps.app.goo.gl/x บ้าน').href, M.placeLink('ร้าน').href, M.placeLink('javascript:alert(1)').href.startsWith('https://www.google.com/')], [false, 'https://maps.app.goo.gl/x', '', true])
  })
  t.test('หน้าทำงาน: โหมดตามสถานะ ทุกขั้นวาดได้แม้ยังไม่มีข้อมูล', () => {
    const page = (r, b = boot(), staff = false) => html(Client, { initial: r, boot: b, staff })
    t.ok(page(rental('booked')).includes('ขั้นที่ 1 จาก 10') && page(rental('out')).includes('ขั้นที่ 1 จาก 8'))
    const done = page(rental('done', { in_at: T(26), in_info: { odo: 1500 }, held: 5000, payments: [{ id: 'p', kind: 'rent', amount: 5000, method: 'cash', at: T(24), void_at: null }] }))
    t.ok(done.includes('รับรถคืนเรียบร้อย') && done.includes('ยังไม่ได้คืนประกัน ฿5,000') && done.includes('ใบรับเงิน') && !done.includes('/cars/rentals/'))
    t.ok(page(rental('cancelled', { cancel_reason: 'ลูกค้าเลื่อน' }), boot(), true).includes('ลูกค้าเลื่อน'))
    t.ok(page(rental('booked', { car_id: 'หาย' })).includes('ไม่พบรถ'))
    const queue = { shots: [], waiting: 0, add() {}, retry() {}, drop() {} }, videos = { clips: [], add() {}, retry() {}, drop() {}, fail() {} }
    const view = (C, x, o = {}) => html(C, { x, live: live(), queue, videos, boot: boot(), patch() {}, onRental() {}, onBusy() {}, onHold() {}, ...o })
    const a = ctx('out', rental('hold', { due: 5000, held: 0, contract_ok: false })), b = ctx('done', rental('out', { out_info: null, payments: [{ kind: 'deposit_in', method: 'cash', void_at: null }] }))
    for (const C of [Send.IdStep, Send.PayStep, Send.ContractStep, Film, Steps.PhotosStep, Steps.MeterStep, Steps.ChecksStep, End.SignStep]) view(C, a)
    for (const C of [Film, Steps.PhotosStep, Steps.MeterStep, Steps.ChecksStep, Back.DamageStep, Back.ChargeStep, End.SignStep]) view(C, b)
    t.ok(view(Back.ChargeStep, b).includes('กฎหมายให้คืนภายในวันที่รับรถคืน'))
    t.ok(view(Steps.ChecksStep, ctx('done', rental('out'))).includes('มีอยู่แล้วตอนส่ง: ไม่มีมาแต่แรก'))
    t.ok(view(End.FinishStep, a, { left: M.problems(a), go() {} }).includes('ลูกค้ายังไม่เซ็นสัญญา'))
    t.eq(M.licenseAlert(rental('booked', { customer: { ...customer, license_exp: '2026-12-27' } }), '2026-12-26').tone, 'warn')
    t.eq(M.licenseAlert(rental('booked', { customer: { ...customer, license_exp: '2026-12-25' } }), '2026-12-26').tone, 'err')
  })
  t.test('คนส่งรถ (ไม่มีสิทธิ์พนักงานร้าน): เงินออกและของที่ร้านใส่ไว้ ตรงกับที่ฐานข้อมูลยอม (fix-43)', async () => {
    const { payKinds, payMax } = await t.load('components/cars/kit/PayDialog.tsx')
    const m = (status, due, paid, held) => ({ status, due, paid, held, deposit: 5000 })
    t.eq(payKinds(m('booked', 1000, 1500, 5000), true), ['rent', 'deposit_in'], 'ก่อนส่งรถ รับเงินอย่างเดียว')
    t.eq(payKinds(m('booked', 1000, 1500, 5000)), ['rent', 'deposit_in', 'deposit_use', 'deposit_out', 'refund'], 'พนักงานร้านเหมือนเดิม')
    t.eq(payKinds(m('done', 500, 2000, 5000), true), ['rent', 'deposit_use', 'deposit_out'])
    t.eq([payMax(m('done', -300, 2000, 0), 'refund', true), payMax(m('done', -300, 2000, 0), 'refund')], [300, 2000], 'คืนได้เท่าที่จ่ายเกิน')
    t.eq(payKinds(m('cancelled', 0, 2000, 0), true), [])
    const r = rental('out', { charges: [{ name: 'ใบสั่ง', amount: 500 }] })
    const x = ctx('done', r); x.d.lines.push({ key: 'mine', name: 'ใบสั่ง', amount: '500' })
    t.eq(M.shopLines(x.d).map(l => l.key), ['r0'], 'บรรทัดที่พนักงานใส่เองชื่อซ้ำกันยังแก้ได้')
    const draw = driver => html(Back.ChargeStep, { x: { ...ctx('done', r), driver }, patch() {}, queue: {}, boot: boot(), onRental() {}, onBusy() {} })
    t.ok(draw(true).includes('ร้านใส่ไว้') && !draw(true).includes('value="ใบสั่ง"'), 'คนส่งรถดูได้อย่างเดียว')
    t.ok(!draw(false).includes('ร้านใส่ไว้') && draw(false).includes('value="ใบสั่ง"'), 'พนักงานร้านแก้ได้')
    const old = ctx('done', r, { day: '2026-12-25', time: '10:00' })
    t.ok(M.problems({ ...old, driver: true }).some(p => p.hard && p.text.includes('ย้อนหลังเกิน 1 วัน')) && !M.problems(old).some(p => p.text.includes('ย้อนหลังเกิน 1 วัน')))
  })
}
