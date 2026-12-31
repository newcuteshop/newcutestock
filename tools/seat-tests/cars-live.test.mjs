// ===== ร้านเช่ารถ: ลิงก์ลูกค้าอัปเดตตามตอนส่ง-รับรถ เซ็นในลิงก์ แชร์ตำแหน่ง และ GPS ของรถ (ไม่แตะเน็ต/ฐานข้อมูล ; ข้อมูลแต่งขึ้น) =====
// วิธีรัน:  node tools/seat-tests/run.mjs cars-live
import path from 'node:path'
import { createRequire, registerHooks } from 'node:module'
import { pathToFileURL } from 'node:url'
import { installTsxHooks } from './lib/tsx-hooks.mjs'

const js = code => ({ url: 'data:text/javascript,' + encodeURIComponent(code), format: 'module', shortCircuit: true })
const INK = 'M10 10L40 90L80 20L120 80', TOKEN = 'ab'.repeat(16)

export default async function (t) {
  installTsxHooks()
  registerHooks({
    resolve(s, ctx, next) {
      if (s === 'react' && (ctx.parentURL ?? '').endsWith('/lib/carsLinkServer.ts')) return js('export const cache=f=>f')
      if (/\/(components|app|lib)\//.test(ctx.parentURL ?? '')) {
        if (s === 'next/link') return next(pathToFileURL(path.join(t.repo, 'node_modules/next/link.js')).href, ctx)
        if (s === 'next/dynamic') return js('export default()=>()=>null')
        if (s === 'next/navigation') return js('export const useRouter=()=>({refresh(){},push(){}})')
        if (s === '@/lib/supabase/client') return js('export const createClient=()=>({})')
      }
      return next(s, ctx)
    },
  })
  const require = createRequire(path.join(t.repo, 'package.json')), { createElement: h } = require('react'), { renderToStaticMarkup } = require('react-dom/server')
  const html = (C, p) => renderToStaticMarkup(h(C, p)).replace(/<!-- -->/g, '')
  const L = await t.load('lib/cars.ts'), M = await t.load('components/cars/handover/model.ts'), V = await t.load('lib/carsLive.ts'), G = await t.load('lib/carsGps.ts'), S = await t.load('lib/carsLinkServer.ts')
  const Live = await t.load('components/cars/handover/useLiveLink.ts'), Steps = await t.load('components/cars/handover/LinkSteps.tsx'), End = await t.load('components/cars/handover/EndSteps.tsx'), Send = await t.load('components/cars/handover/SendSteps.tsx')
  const { default: LiveCard, newKeep } = await t.load('components/cars/portal/LiveCard.tsx'), { liveEvery } = await t.load('components/cars/portal/useLive.ts')

  const T = (d, tm = '10:00') => L.fromBkkParts(`2026-12-${d}`, tm), now = Date.parse(T(26, '12:00'))
  const car = { id: '1', plate: '1กข 1234', brand: 'BYD', model: 'ทดสอบ', color: '', fuel: 'ev', gear: 'auto', seats: 5, rates: [], deposit: 5000, photos: [], status: 'ready', odo: 1000 }
  const boot = L.parseCarBoot({ now: T(26, '12:00'), today: '2026-12-26', manager: false, me: 'ก', settings: { min_photos: 1, grace_hours: 1, energy_fee: 20, scratch_fee: 500, photo_spots: ['ด้านหน้า'], checklist: ['ยางอะไหล่', 'แม่แรง'] }, cars: [car] })
  const customer = { id: 'c', kind: 'person', name: 'ลูกค้า ทดสอบ', id_no: '', phone: '0812345678', line: '', address: '', contact_name: '', license_no: '', license_kind: '', license_day: null, license_exp: '2027-05-01', id_photo: null, license_photo: null, black_reason: '' }
  const rental = (status, o = {}) => ({ id: 'r1', code: 'CR-1', status, car_id: '1', customer_id: 'c', name: 'ลูกค้า ทดสอบ', phone: '0812345678', line: '', black: false, start_at: T(26, '13:00'), end_at: T(28, '13:00'), out_at: status === 'out' ? T(24) : null, in_at: null, days: 2, total: 5000, deposit: 5000, paid: 5000, held: 5000, due: 0, day_price: 2500, discount: 0, extras: [], charges: [], km_per_day: 300, over_km_fee: 5, late_fee_hour: 200, deductible: 0, drivers: [], note: '', out_info: status === 'out' ? { odo: 1000, energy: 90 } : null, in_info: null, contract_ok: true, contracts: [], payments: [], logs: [], customer, updated_at: 'v1', send_by: '', back_by: '', seen: '', pickup_place: '', return_place: '', ...o })
  const checks = M.checkItems(boot.settings, 'ev').map(name => ({ name, ok: true, note: '' }))
  const base = { idTicks: [...M.ID_TICKS], videos: [{ path: 'rent/r1/v.mp4' }], photos: [{ spot: 'ด้านหน้า', path: 'rent/r1/1.jpg' }], odo: '1000', energy: '90', checks, told: [...M.TELL_KEYS, 'scratch'] }
  const ctx = (mode, d = {}, o = {}, r = rental(mode === 'out' ? 'booked' : 'out')) => ({ mode, d: { ...M.newDraft(mode, r, now), ...d }, r, car, s: boot.settings, now, canShare: true, ...o })
  const state = (o = {}) => ({ now: T(26, '12:00'), link: 'open', token: TOKEN, contract: 'none', ver: '', seen: null, k: '', can: true, on: false, at: null, acc: 0, spot: null, sign: null, ...o })
  const link = (o = {}, p = {}) => ({ state: state(o), status: 'ready', url: 'https://maxevcars.test/' + TOKEN, busy: false, other: false, claim: null, make: async () => {}, poke() {}, ...p })
  const props = (x, l = link()) => ({ x, live: l, boot, queue: { shots: [] }, videos: { clips: [] }, patch() {}, onRental() {}, onBusy() {}, onHold() {} })
  const of = x => M.liveOf(x, M.problems(x))

  t.test('ลูกค้าเห็นทีละขั้นตามที่พนักงานทำ ; ค่าที่จดแล้วขึ้นทันที ; เซ็นได้เมื่อถึงขั้นเซ็น', () => {
    const start = of(ctx('out', { step: 'video', idTicks: base.idTicks })), s = k => start.view.steps.find(x => x.k === k)
    t.eq([start.side, s('id').s, s('video').s, s('photos').s, start.view.ready, start.view.signed], ['out', 'done', 'now', 'todo', false, false])
    t.ok(!start.view.steps.some(x => x.k === 'finish') && s('sign').t === 'เซ็นรับรถ')
    const x = ctx('out', { ...base, step: 'meter' }), y = of(x), d = k => y.view.steps.find(v => v.k === k).d
    t.eq([d('photos'), d('video'), d('meter'), y.view.photos.length], ['ถ่ายแล้ว 1 รูป', 'ถ่ายแล้ว 1 คลิป', '1,000 กม. · แบตเตอรี่ 90%', 1])
    t.eq([y.view.ready, of({ ...x, d: { ...x.d, step: 'sign' } }).view.ready, of({ ...x, d: { ...x.d, step: 'finish' } }).view.ready], [false, true, true])
    t.eq([of(ctx('out', { ...base, step: 'sign', odo: '' })).view.ready, M.liveOf(ctx('out', { ...base, step: 'sign' }), [], true).view.ready], [false, false], 'ไม่มีเลขไมล์ หรือรูปร่องรอยยังส่งไม่ถึง')
    t.ok(y.doc.rows.some(r => r[0] === 'เลขไมล์' && r[1] === '1,000 กม.') && y.doc.lines.some(l => l.includes('500')) && y.doc.ack.includes('ค่าซ่อมรอยใหม่'))
    t.ok(!of(ctx('out', { ...base, noFee: true })).doc.lines.some(l => l.includes('ค่าซ่อมรอยใหม่')))
    t.ok(JSON.stringify(y).length < 8000 && !/idTicks|payIds/.test(JSON.stringify(y.view)))
  })
  t.test('ลายเซ็นจากลิงก์: รับเฉพาะชุดข้อมูลที่ตรงกัน ; แก้ข้อมูล เซ็นใหม่ หรือเริ่มใหม่ = ใช้ไม่ได้', () => {
    const x = ctx('out', { ...base, step: 'sign', share: 'on' }), g = { k: M.docKey(x), path: INK, name: 'ผู้รับ', at: T(26) }, got = M.takeSign(x, g)
    const y = { ...x, d: { ...x.d, ...got } }
    t.eq([M.infoOf(y).sign, M.infoOf(y).sign_by, M.infoOf(y).share], [INK, { name: 'ผู้รับ', at: T(26) }, 'on'])
    t.eq(M.problems(y), [])
    t.eq(M.takeSign(y, g), null, 'เซ็นแล้วไม่เอาซ้ำ')
    t.eq([M.takeSign(x, null), M.takeSign(x, { ...g, path: '' }), M.takeSign({ ...x, d: { ...x.d, odo: '1001' } }, g), M.takeSign({ ...x, d: { ...x.d, signNo: 1 } }, g), M.takeSign(ctx('out', { ...base, step: 'sign' }), g)], [null, null, null, null, null])
    t.eq(M.infoOf({ ...y, d: { ...y.d, energy: '80' } }).sign, undefined)
    t.eq(of(y).view.signed, true)
    const { sign_by } = M.infoOf({ ...y, d: { ...y.d, signBy: null } }); t.eq(sign_by, undefined, 'เซ็นบนเครื่องพนักงาน')
  })
  t.test('ลายเซ็นผูกกับทุกข้อความที่ลูกค้าอ่าน: เงิน วิธีคืนเงิน รถ ที่คืนรถ ค่าคืนช้า เบอร์ร้าน', () => {
    const signed = x => { const y = { ...x, d: { ...x.d, ...M.takeSign(x, { k: M.docKey(x), path: INK, name: 'ก', at: T(26) }) } }; t.ok(!!M.infoOf(y).sign); return y }
    const out = signed(ctx('out', { ...base, step: 'sign' })), alive = x => !!M.infoOf(x).sign
    t.eq([alive({ ...out, r: { ...out.r, late_fee_hour: 300 } }), alive({ ...out, r: { ...out.r, return_place: 'สนามบิน' } }), alive({ ...out, car: { ...car, plate: '9กก 1' } }), alive({ ...out, s: { ...boot.settings, phone: '021234567' } })], [false, false, false, false])
    t.eq([alive({ ...out, d: { ...out.d, told: [], step: 'finish' } }), alive({ ...out, now: now + 9e6 })], [true, true], 'สิ่งที่ลูกค้าไม่ได้อ่านเปลี่ยนได้')
    const back = signed(ctx('done', { ...base, odo: '1200', noDamage: true, step: 'sign' })), later = { ...back, d: { ...back.d, back: { ...back.d.back, later: true } } }
    t.ok(of(back).doc.money.some(m => m[0].startsWith('คืนลูกค้า')) && of(later).doc.money.some(m => m[0].includes('ยังไม่ได้คืน')))
    t.eq([alive(later), M.takeSign({ ...later, d: { ...later.d, sign: '', signBy: null } }, { k: M.docKey(back), path: INK, name: 'ก', at: T(26) })], [false, null])
    t.eq(M.infoOf(back).sign_by, { name: 'ก', at: T(26) }, 'รหัสชุดไม่ติดไปกับใบเช่า')
  })
  t.test('สองเครื่องทำใบเดียวกัน: แค่เปิดดูไม่ทับ ; บอกว่าลูกค้าเห็นของเครื่องไหน ; เน็ตหลุดไม่บอกว่าลูกค้าเห็นตาม', () => {
    const mine = new Set(['a:', 'b:'])
    t.eq([Live.isOther('', mine), Live.isOther('a:0|x', mine), Live.isOther('b:2|x', mine), Live.isOther('c:0|x', mine)], [false, false, false, true])
    t.ok(M.docKey(ctx('out', base)).includes(':0|')); const x = ctx('out', base); t.ok(M.docKey(x).startsWith(M.draftKey(x.d)))
    const x2 = ctx('out', { ...base, step: 'sign' }), other = html(End.SignStep, props(x2, link({ seen: T(26, '12:00') }, { other: true, claim() {} }))), lost = html(End.SignStep, props(x2, link({ seen: T(26, '12:00') }, { status: 'error' })))
    t.ok(other.includes('อีกเครื่องกำลังทำใบนี้อยู่') && other.includes('เห็นข้อมูลจากเครื่องนี้แทน') && !other.includes('รอลูกค้าเซ็น ลายเซ็นจะขึ้น') && !other.includes('หน้าจอลูกค้าอัปเดตตามทุกขั้น'))
    t.ok(lost.includes('หน้าจอลูกค้ายังไม่อัปเดต') && !lost.includes('ลูกค้าเปิดลิงก์อยู่') && !lost.includes('รอลูกค้าเซ็น ลายเซ็นจะขึ้น') && lost.includes('เซ็นบนเครื่องนี้แทน'))
    const phone2 = { ...x2, r: { ...x2.r, phone: '', customer: { ...customer, phone: '', phone2: '0899999999' } } }
    t.ok(!html(End.SignStep, props(phone2)).includes('ยังไม่มีเบอร์โทรลูกค้า'), 'ใช้เบอร์สำรองเซ็นได้'); t.ok(html(End.SignStep, props({ ...phone2, r: { ...phone2.r, customer: { ...customer, phone: '' } } })).includes('ยังไม่มีเบอร์โทรลูกค้า'))
  })
  t.test('ขั้นแชร์ตำแหน่ง: ขาดเมื่อแชร์ได้และยังไม่ทำ ; เลือกเหตุผลข้ามได้ ; แชร์ไม่ได้ตอนนี้ไม่ถือว่าขาด', () => {
    const miss = (d, o) => M.problems(ctx('out', { ...base, ...d }, o)).some(p => p.step === 'where')
    t.eq([miss({}), miss({ share: 'on' }), miss({ share: Steps.NO_SHARE[0] }), miss({}, { canShare: false })], [true, false, false, false])
    t.eq(M.STEPS.out.indexOf('where'), M.STEPS.out.indexOf('sign') - 1); t.ok(!M.STEPS.done.includes('where'))
    t.eq([of(ctx('out', { ...base, share: Steps.NO_SHARE[0] })).view.steps.some(s => s.k === 'where'), M.infoOf(ctx('done', { ...base, share: 'on' })).share], [false, undefined], 'ไม่ได้แชร์ = ไม่ทวงในหน้าลูกค้า')
    const see = (d, l) => html(Steps.WhereStep, props(ctx('out', { ...base, ...d }), l))
    t.ok(see({}).includes('รอลูกค้ากดแชร์') && see({}).includes(Steps.NO_SHARE[1]) && see({}).includes('ไม่แชร์ก็รับรถได้'))
    t.ok(see({}, link({ on: true, at: T(26, '10:00') })).includes('ยังไม่มีจุดใหม่'))
    const ok = see({ share: 'on' }, link({ on: true, at: T(26, '11:59'), acc: 12 }))
    t.ok(ok.includes('ร้านเห็นตำแหน่งแล้ว') && !ok.includes('google.com/maps'), 'คนส่งรถไม่เห็นพิกัด')
    t.ok(see({ share: 'on' }, link({ on: true, at: T(26), spot: { lat: 7.9, lng: 98.3 } })).includes('google.com/maps'))
    t.ok(see({ share: 'on' }, link()).includes('หยุดแชร์แล้ว') && see({}, link({ can: false })).includes('ไปขั้นต่อไปได้เลย'))
    for (const [l, text] of [[link({}, { status: 'missing', state: null }), 'supabase-fix-52'], [link({ link: 'none' }), 'สร้างลิงก์ให้ลูกค้า'], [link({ link: 'off' }), 'ปิดอยู่'], [link({}, { status: 'error', state: null }), 'ลองใหม่']]) t.ok(see({}, l).includes(text), text)
  })
  t.test('ขั้นเซ็นของพนักงาน: เซ็นในลิงก์หรือบนเครื่องก็ได้ ; เซ็นในลิงก์แล้วขึ้นชื่อและลายเซ็น', () => {
    const x = ctx('out', { ...base, step: 'sign' }), a = html(End.SignStep, props(x)), w = html(End.SignStep, props(x, link({ seen: T(26, '12:00') })))
    t.ok(a.includes('ให้ลูกค้าเซ็นบนมือถือตัวเอง') && a.includes('เซ็นบนเครื่องนี้แทน') && a.includes('คัดลอกลิงก์') && !a.includes('หันจอให้ลูกค้าเซ็น'))
    t.ok(w.includes('ลูกค้าเปิดลิงก์อยู่') && !w.includes('คัดลอกลิงก์'), 'เปิดอยู่แล้วไม่ต้องโชว์ QR')
    const old = html(End.SignStep, props(x, link({}, { status: 'missing', state: null }))); t.ok(!old.includes('มือถือตัวเอง') && old.includes('หันจอให้ลูกค้าเซ็น'))
    const y = { ...x, d: { ...x.d, ...M.takeSign(x, { k: M.docKey(x), path: INK, name: 'ผู้รับ', at: T(26) }) } }, b = html(End.SignStep, props(y))
    t.ok(b.includes('ลูกค้าเซ็นในลิงก์แล้ว') && b.includes('ผู้รับ') && b.includes('ให้ลูกค้าเซ็นใหม่') && !b.includes('หันจอให้ลูกค้าเซ็น'))
    const c = (o, l) => html(Send.ContractStep, props({ ...ctx('out', base, o, rental('booked', { contract_ok: false })), ...o }, l))
    t.ok(c({}, link()).includes('ส่งสัญญาให้ลูกค้าเซ็นในลิงก์') && c({}, link({ contract: 'wait' })).includes('รอลูกค้าเซ็นสัญญา') && c({}, link({ contract: 'stale' })).includes('ฉบับใหม่'))
    t.ok(!c({ driver: true }, link()).includes('ส่งสัญญาให้ลูกค้าเซ็นในลิงก์') && c({ driver: true }, link({ contract: 'wait' })).includes('รอลูกค้าเซ็นสัญญา'), 'คนส่งรถส่งสัญญาเองไม่ได้ แต่เปิด QR ให้เซ็นได้')
  })
  t.test('หน้าลูกค้า: ก่อนใส่เบอร์เห็นแค่ขั้นตอน ; ถึงขั้นเซ็นเห็นข้อมูลครบก่อนเซ็น ; เซ็นแล้วรอพนักงาน', () => {
    const raw = (x, pin = 'ok', o = {}) => { const b = of(x), { k, ...doc } = b.doc; return { state: 'ok', pin, ver: 'v', now: T(26), live: { side: b.side, at: T(26), view: pin === 'ok' ? { ...b.view, photos: b.view.photos.length } : { steps: b.view.steps }, ...(pin === 'ok' ? { doc, key: 'k1', sign: null } : {}), ...o } } }
    const api = { live: null, offline: false, receive: async () => ({ ok: true }), shots: async () => ({ ok: true, data: null }) }
    const see = (r, pin = 'ok') => html(LiveCard, { rent: { pin, name: 'ลูกค้า ทดสอบ' }, live: V.parseMyLive(r).live, api, pin: { checkPin: async () => ({ pin: 'ok' }) }, preview: false, keep: { current: newKeep('out') } })
    const x = ctx('out', { ...base, step: 'sign' }), a = see(raw(x, ''), '')
    t.ok(a.includes('พนักงานกำลังส่งรถให้คุณ') && a.includes('4 ตัวท้าย') && !a.includes('ลายเซ็นของคุณ'))
    const b = see(raw(x)); for (const k of ['ลายเซ็นของคุณ', 'เลขไมล์', 'กำหนดคืนรถ', 'ดูรูปรถที่ถ่ายไว้ (1 รูป)', 'เซ็นรับรถ', 'หมายเลข IP']) t.ok(b.includes(k), k)
    t.ok(!see(raw(ctx('out', { ...base, step: 'meter' }))).includes('ลายเซ็นของคุณ'))
    const c = see(raw(x, 'ok', { sign: { name: 'ผู้รับ', at: T(26) } })); t.ok(c.includes('ผู้รับ เซ็นแล้ว รอพนักงานกดยืนยัน') && !c.includes('ลายเซ็นของคุณ'))
    const back = ctx('done', { ...base, odo: '1700', noDamage: true, step: 'sign', days: '' }), e = see(raw(back)); t.ok(e.includes('พนักงานกำลังตรวจรับรถคืน') && e.includes('เซ็นรับทราบการคืนรถ') && e.includes('สรุปเงิน'), e.slice(-900))
    t.eq([V.parseMyLive({ state: 'none' }), V.parseMyLive(null), V.parseMyLive({ state: 'ok', live: null }).live, V.parseMyLive({ state: 'ok', live: { side: 'x', view: { steps: [{ t: 'ก' }] } } }).live], [null, null, null, null])
  })
  t.test('ถามถี่เฉพาะตอนมีงานหรือใกล้เวลานัด', () => {
    const r = { status: 'out', start_at: T(24), end_at: T(28) }, H = 3600_000
    t.eq([liveEvery(r, true, now, 9 * H), liveEvery(r, false, now, 60_000), liveEvery(r, false, now, H), liveEvery(r, false, Date.parse(T(28)) - H, 9 * H), liveEvery({ ...r, status: 'booked', start_at: T(26, '13:00') }, false, now, 9 * H), liveEvery({ ...r, status: 'done' }, true, now, 0)], [4000, 15000, 120000, 15000, 15000, 0])
  })
  t.test('เซิร์ฟเวอร์: ส่งเฉพาะที่ตรวจแล้ว ที่อยู่ไฟล์รูปไม่ออกไปถึงเบราว์เซอร์', async () => {
    const calls = [], data = { state: 'ok', pin: 'ok', live: { side: 'out', view: { steps: [], photos: [{ spot: 'หน้า', path: 'rent/r1/1.jpg' }, { spot: 'แปลก', path: 'cust/บัตร.jpg' }] } } }
    const admin = { rpc: async (fn, a) => { calls.push([fn, a]); return { data: fn === 'rental_rate_hit' ? true : data, error: null } }, storage: { from: () => ({ createSignedUrls: async p => ({ data: p.map(path => ({ path, signedUrl: `https://f.test/${path}` })), error: null }) }) } }
    const post = async b => { const res = await S.handleMyCar(new Request('https://x.test/api/my-car', { method: 'POST', headers: { 'content-type': 'application/json', 'x-real-ip': '1.2.3.4', 'user-agent': 'UA' }, body: JSON.stringify({ token: TOKEN, ...b }) }), admin); return [res.status, await res.json()] }
    const [s1, b1] = await post({ op: 'live', pin: '5678', seen: true }); t.eq([s1, b1.data.live.view.photos], [200, 2]); t.ok(!JSON.stringify(b1).includes('rent/'))
    t.eq((await post({ op: 'shots', pin: '5678' }))[1].data, { list: [{ spot: 'หน้า', url: 'https://f.test/rent/r1/1.jpg' }] })
    calls.length = 0; await post({ op: 'receive', pin: '5678', key: 'k', name: 'ก', sign: INK })
    t.eq(calls.at(-1), ['mycar_receive', { p_token: TOKEN, p_pin: '5678', p_key: 'k', p_name: 'ก', p_sign: INK, p_online: { ip: '1.2.3.4', ua: 'UA' } }])
    t.eq([(await post({ op: 'receive', key: 'k', name: 'ก', sign: INK }))[0], (await post({ op: 'shots' }))[0], (await post({ op: 'receive', pin: '5678', key: 'k', name: '', sign: INK }))[0]], [400, 400, 400])
  })
  t.test('GPS ของรถ: ลิงก์ที่เปิดได้เท่านั้น ; แอป BYD ตามเครื่อง', () => {
    t.eq([G.gpsUrl(' https://gps.test/a?b=1 '), G.gpsUrl('gps.test/a'), G.gpsUrl('http://1.2.3.4:8080/x')], ['https://gps.test/a?b=1', 'https://gps.test/a', 'http://1.2.3.4:8080/x'])
    for (const bad of ['', 'a b.test', 'javascript:alert(1)', 'https://u:p@gps.test', 'ftp://gps.test', 'คำ', 'https://gps.test/' + 'x'.repeat(1000)]) t.eq(G.gpsUrl(bad), null, bad.slice(0, 30))
    t.eq([G.isByd(car), G.isByd({ brand: 'Toyota', model: 'Yaris' })], [true, false])
    const D = (userAgent, maxTouchPoints = 0) => G.deviceOf({ userAgent, maxTouchPoints })
    t.eq([D('iPhone'), D('Macintosh', 5), D('Macintosh'), D('Android 14'), D('Windows')], ['ios', 'ios', 'pc', 'android', 'pc'])
  })
}
