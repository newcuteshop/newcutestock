// ===== ร้านเช่ารถ: ลิงก์ลูกค้า /my-car — ตัวอ่านค่า ลิงก์ และ POST /api/my-car (29/12/2569) =====
// ฐานข้อมูล ที่เก็บรูป และเน็ตเป็นของปลอมทั้งหมด (ตัว SQL จริงตรวจใน tools/db-tests/tests/133-cars-link.mjs) ; ข้อมูลสมมติ
import path from 'node:path'
import { createRequire, registerHooks } from 'node:module'
import { pathToFileURL } from 'node:url'
import { inspect } from 'node:util'
import { installHookHarness, mountHook, withDom } from './lib/hook-harness.mjs'
import { installTsxHooks } from './lib/tsx-hooks.mjs'

const TOKEN = '0123456789abcdef0123456789abcdef'
const PIN = '5678'
const ID = '11111111-1111-4111-8111-111111111111'
const INK = 'M10 10L40 90L80 20L120 80'
const IP = '203.0.113.9'
const API = 'https://newcutestock.vercel.app/api/my-car'
const SIGN = { op: 'sign', token: TOKEN, pin: PIN, id: ID, key: 'k1', name: 'ลูกค้า สมมติ', sign: INK }
const JUNK = [null, undefined, 0, 1, NaN, '', 'x', true, [], [1], {}, { state: 1 }, { token: 5 }]

/** ฐานข้อมูลปลอม: replies[fn] = ข้อมูล | { error } | () => … (โยนได้) ; ตัวนับจำนวนครั้งแยกไว้ใน hits */
function fakeAdmin(replies = {}, { free = true, sign = paths => ({ data: paths.map(p => ({ path: p, signedUrl: `https://files.example/${p}?sig=1`, error: null })), error: null }) } = {}) {
  const calls = [], hits = [], signed = []
  return {
    calls, hits, signed,
    rpc: async (fn, args) => {
      if (fn === 'rental_rate_hit') { hits.push(args); if (free instanceof Error) throw free; return typeof free === 'object' ? { data: null, error: free } : { data: free, error: null } }
      calls.push([fn, args])
      let r = replies[fn]
      if (typeof r === 'function') r = r(args)
      return r && typeof r === 'object' && 'error' in r ? { data: null, error: r.error } : { data: r ?? null, error: null }
    },
    storage: { from: bucket => ({ createSignedUrls: async (paths, ttl) => { signed.push([bucket, paths, ttl]); return sign(paths) } }) },
  }
}

export default async function (t) {
  installTsxHooks()
  installHookHarness()
  registerHooks({
    resolve(specifier, context, next) {
      if (specifier === 'next/dynamic' && (context.parentURL ?? '').includes('/cars/portal/')) return { url: 'data:text/javascript,export default () => () => null', format: 'module', shortCircuit: true }
      if (specifier === 'react' && (context.parentURL ?? '').endsWith('/lib/carsLinkServer.ts')) return { url: 'data:text/javascript,export const cache=f=>f', format: 'module', shortCircuit: true } // cache มีเฉพาะ react ที่ Next ห่อมา
      if (['next/server', 'next/link', 'next/navigation'].includes(specifier)) return next(pathToFileURL(path.join(t.repo, `node_modules/${specifier}.js`)).href, context)
      return next(specifier, context)
    },
  })
  const L = await t.load('lib/carsLink.ts')
  const S = await t.load('lib/carsLinkServer.ts')

  /** เรียก API พร้อมดักทุกอย่างที่ถูกพิมพ์ลง log */
  const printed = []
  async function post(body, admin, { headers = {}, raw } = {}) {
    const saved = {}
    for (const k of ['log', 'info', 'warn', 'error', 'debug']) { saved[k] = console[k]; console[k] = (...a) => { printed.push(a.map(x => (typeof x === 'string' ? x : inspect(x))).join(' ')) } }
    try {
      const res = await S.handleMyCar(new Request(API, { method: 'POST', headers: { 'content-type': 'application/json', 'x-real-ip': IP, 'user-agent': 'TestPhone/1.0', ...headers }, body: raw ?? JSON.stringify(body) }), admin)
      return { status: res.status, body: await res.json(), headers: res.headers }
    } finally { Object.assign(console, saved) }
  }
  const BAD = { ok: false, message: S.MY_CAR_MSG.bad }

  // -------------------------------------------------------------------------
  t.test('ตัวอ่านค่า: ข้อมูลเพี้ยนไม่พัง และไม่มี NaN/undefined หลุดไปบนจอ', () => {
    for (const j of JUNK) {
      t.eq(L.parseCarLink(j), null, `parseCarLink(${inspect(j)})`)
      t.eq(L.parseMyCar(j), { state: 'none' }, `parseMyCar(${inspect(j)})`)
      t.ok(Array.isArray(L.parseCarWhere(j)) && L.parseCarWhere(j).length === 0, `parseCarWhere(${inspect(j)})`)
    }
    const clean = (v, at = 'rent') => {
      if (v === undefined || (typeof v === 'number' && !Number.isFinite(v))) t.ok(false, `${at} = ${v}`)
      else if (v && typeof v === 'object') for (const [k, x] of Object.entries(v)) { if (!/car\.(fuel|gear)$/.test(`${at}.${k}`)) clean(x, `${at}.${k}`) }
    }
    for (const j of ['x', 5, true, [], [null, 1, 'x', {}], {}, { x: 1 }, null]) {
      const all = Object.fromEntries(['now', 'code', 'shop', 'pin', 'status', 'start_at', 'days', 'day_price', 'extras', 'charges', 'total', 'km_per_day', 'car', 'terms', 'out', 'in', 'contract', 'share', 'name', 'snap', 'signs', 'sha', 'photos'].map(k => [k, j]))
      const v = L.parseMyCar({ ...all, state: 'ok' })
      clean(v.rent)
      t.eq([v.state, v.rent.pin, v.rent.contract.state, v.rent.share.can, v.rent.snap, v.rent.signs, v.rent.extras, v.rent.car.photos, v.rent.terms.banks], ['ok', '', 'none', false, null, null, [], [], []], `ทุกช่องเป็น ${inspect(j)}`)
    }
    // สัญญาและลายเซ็นใช้ได้เฉพาะเมื่อเบอร์ถูก แม้เซิร์ฟเวอร์เผลอส่งมา
    const got = { state: 'ok', snap: { clauses: [] }, signs: { shop: INK } }
    for (const [pin, on] of [['ok', true], ['wrong', false], ['locked', false], ['', false], [undefined, false], ['OK', false]]) { const { rent } = L.parseMyCar({ ...got, pin }); t.eq([!!rent.snap, !!rent.signs], [on, on], `pin ${pin}`) }
    t.eq(L.parseMyCar({ ...got, pin: 'ok', snap: { clauses: 'x' } }).rent.snap, null, 'สัญญาไม่มีข้อ = ถือว่าไม่มี')
    const { rent } = L.parseMyCar({ state: 'ok', total: '1500.50', due: -200, km_per_day: null, out: { odo: 0, energy: null, damage: null }, photos: { out: [1, 2, 3], in: 2 }, extras: [{ name: 'เบาะเด็ก', amount: '200' }, { name: '', amount: 5 }, { amount: 5 }], terms: { banks: [{ bank: 'ก', no: ' ' }, { bank: 'ข', no: '1', name: 'ค' }] } })
    t.eq([rent.total, rent.due, rent.km_per_day, rent.out, rent.in, rent.photos, rent.extras, rent.terms.banks], [1500.5, -200, null, { odo: 0, energy: null, damage: '' }, null, { out: 3, in: 2 }, [{ name: 'เบาะเด็ก', amount: 200 }], [{ bank: 'ข', no: '1', name: 'ค' }]])
    for (const s of ['closed', 'cancelled']) t.eq(L.parseMyCar({ state: s, code: 'CR1', shop: { shop_name: 'ร้าน', phone: null }, snap: 1 }), { state: s, code: 'CR1', shop: { shop_name: 'ร้าน', logo_path: '', phone: '', email: '', line_id: '', facebook: '' } })
  })

  t.test('ตัวอ่านค่าหลังร้าน: จุดที่ไม่มีเวลา/พิกัดถูกตัดทิ้ง ; กำลังแชร์ = ครบทุกเงื่อนไข', () => {
    const p = { at: '2026-12-29T03:00:00Z', lat: 7.9, lng: 98.3, acc: 12 }
    const l = L.parseCarLink({ token: TOKEN, open: true, state: 'wait', ready: true, can_share: true, share_at: p.at, share_off: null, points: [p, { ...p, lat: null }, { ...p, at: null }, null, { ...p, acc: null }], locked: 'yes', seen_n: '3' })
    t.eq([l.points, l.locked, l.seen_n, L.isSharing(l)], [[p, { ...p, acc: 0 }], false, 3, true])
    t.eq(L.parseCarLink({ token: TOKEN, state: 'แปลก' }).state, 'none')
    for (const off of [{ open: false }, { can_share: false }, { share_at: null }, { share_off: p.at }]) t.eq(L.isSharing({ ...l, ...off }), false, inspect(off))
    t.eq(L.parseCarWhere([{ ...p, id: ID, code: 'CR1', car_id: 'c', name: 'ก', status: 'out', end_at: p.at, on: true }, { ...p }, { id: ID }, null]).map(x => [x.id, x.on, x.lat]), [[ID, true, 7.9]])
  })

  t.test('ลิงก์และข้อความ: ที่อยู่ลิงก์ แผนที่ เวลา ความคลาดเคลื่อน', () => {
    for (const bad of [TOKEN.toUpperCase(), TOKEN.slice(1), TOKEN + '0', `${TOKEN}\n`, ` ${TOKEN}`, TOKEN.replace('0', 'g'), '', null, undefined, 5, [TOKEN]]) t.eq(L.isCarToken(bad), false, inspect(bad))
    t.eq([L.isCarToken(TOKEN), L.myCarPath(TOKEN)], [true, `/my-car/${TOKEN}`])
    // ชื่อเว็บของลูกค้า: ใช้ในลิงก์ก็ต่อเมื่อเพิ่มใน Vercel แล้ว (CAR_HOST_READY)
    t.eq(L.customerLink('https://newcutestock.vercel.app/', TOKEN), `https://${L.CAR_HOST_READY ? `${L.CAR_HOST}/` : 'newcutestock.vercel.app/my-car/'}${TOKEN}?openExternalBrowser=1`)
    t.eq(['/', '', `/${TOKEN}`, `/${TOKEN}/`, '/cars', '/cars/rentals', `/my-car/${TOKEN}`].map(L.carHostRewrite), ['/my-car', null, `/my-car/${TOKEN}`, `/my-car/${TOKEN}`, '/my-car/cars', null, null])
    // ลิงก์เก่าที่ส่งไปแล้ว: next.config.js พาไปชื่อใหม่ ต้องมีก็ต่อเมื่อใช้ชื่อใหม่แล้ว และชี้ที่เดียวกับลิงก์ใหม่
    const conf = t.readText('next.config.js'), dest = /destination: '([^']+)', permanent: (\w+)/.exec(conf), from = /type: 'host', value: '([^']+)'/.exec(conf)
    t.eq([dest?.[1].replace(':token', TOKEN), dest?.[2], from && `https://${from[1]}`], L.CAR_HOST_READY ? [L.customerLink(L.MAIN_ORIGIN, TOKEN).split('?')[0], 'false', L.MAIN_ORIGIN] : [undefined, undefined, null])
    t.eq([L.CAR_HOST, ` ${L.CAR_HOST.toUpperCase()}:443`, `x.${L.CAR_HOST}`, 'newcutestock.vercel.app', '', null].map(L.isCarHost), [true, true, false, false, false, false])
    for (const o of ['https://a.example', 'https://a.example/', 'https://a.example//']) {
      const u = new URL(L.customerLink(o, TOKEN))
      t.eq([u.origin, u.pathname, u.search], ['https://a.example', `/my-car/${TOKEN}`, '?openExternalBrowser=1'], o)
    }
    const text = 'สัญญาเช่ารถ & ลิงก์\nhttps://a.example/my-car/x?a=1#b'
    t.eq([new URL(L.lineShareUrl(text)).searchParams.get('text'), new URL(L.lineShareUrl(text)).hash], [text, ''], 'ข้อความถึง LINE ครบ ไม่ขาดที่ & หรือ #')
    for (const f of [L.mapHref, L.mapEmbed]) t.ok(f({ lat: 7.88461, lng: -98.3 }).includes('7.884610,-98.300000'), f.name)
    const now = Date.parse('2026-12-29T05:00:00Z'), ago = m => L.agoText(new Date(now - m * 60_000).toISOString(), now)
    for (const [m, want] of [[-10, 'เมื่อสักครู่'], [0, 'เมื่อสักครู่'], [0.99, 'เมื่อสักครู่'], [1, '1 นาทีที่แล้ว'], [59.9, '59 นาทีที่แล้ว'], [60, '1 ชม. ที่แล้ว'], [61, '1 ชม. 1 นาทีที่แล้ว'], [2879, '47 ชม. 59 นาทีที่แล้ว'], [2880, '2 วันที่แล้ว'], [4320 + 700, '3 วันที่แล้ว']]) t.eq(ago(m), want, `${m} นาที`)
    for (const bad of ['', 'x', undefined]) t.eq(L.agoText(bad, now), '')
    for (const [a, want] of [[0, ''], [-1, ''], [1, 'คลาดเคลื่อนราว 5 ม.'], [12, 'คลาดเคลื่อนราว 10 ม.'], [13, 'คลาดเคลื่อนราว 15 ม.'], [994, 'คลาดเคลื่อนราว 995 ม.'], [1000, 'คลาดเคลื่อนราว 1.0 กม.'], [1260, 'คลาดเคลื่อนราว 1.3 กม.']]) t.eq(L.accText(a), want, `acc ${a}`)
  })

  // -------------------------------------------------------------------------
  t.test('POST /api/my-car: คำขอผิดรูปแบบถูกปัดทิ้งก่อนถึงฐานข้อมูล', async () => {
    const a = fakeAdmin()
    const reject = async (why, body, opt) => { const r = await post(body, a, opt); t.eq([r.status, r.body], [400, BAD], why) }
    for (const type of ['text/plain', 'application/x-www-form-urlencoded', 'multipart/form-data', '']) await reject(`ชนิด "${type}"`, { op: 'open', token: TOKEN }, { headers: { 'content-type': type } })
    for (const raw of ['', '{', 'null', '5', '"x"', '[]', `["${TOKEN}"]`]) await reject(`เนื้อหา ${raw}`, null, { raw })
    await reject('บอกขนาดเกิน', { op: 'open', token: TOKEN }, { headers: { 'content-length': '120001' } })
    await reject('ขนาดจริงเกิน', { op: 'open', token: TOKEN, junk: 'x'.repeat(120_000) })
    for (const token of [undefined, null, 5, '', TOKEN.toUpperCase(), TOKEN + '0', `${TOKEN}'`, [TOKEN], { $eq: 1 }]) await reject(`โทเคน ${inspect(token)}`, { op: 'open', token })
    for (const op of [undefined, null, '', 'OPEN', 'sweep', 'mycar_sweep', 'constructor', '__proto__', ['open', 'x']]) await reject(`คำสั่ง ${inspect(op)}`, { op, token: TOKEN })
    for (const pin of ['567', '56789', 'abcd', ' 567', '๕๖๗๘', '5678\n', 5678, true, ['5678'], {}]) for (const op of ['open', 'photos', 'sign']) await reject(`${op} เบอร์ ${inspect(pin)}`, { ...SIGN, op, pin })
    for (const pin of [undefined, '', null]) { await reject('ขอรูปไม่ใส่เบอร์', { op: 'photos', token: TOKEN, pin }); await reject('เซ็นไม่ใส่เบอร์', { ...SIGN, pin }) }
    for (const [k, vs] of Object.entries({ id: [undefined, '', 'x', `${ID}0`, 5], key: [undefined, '', 5, 'k'.repeat(65)], name: [undefined, '', 5, 'ก'.repeat(201)], sign: [undefined, '', 5, 'M'.repeat(100_001)] })) for (const v of vs) await reject(`เซ็น ${k} = ${String(v).slice(0, 20)}`, { ...SIGN, [k]: v })
    for (const [lat, lng] of [[91, 0], [-90.01, 0], [0, 180.01], ['7.9', 98], [null, 98], [7.9, undefined], [7.9, {}]]) await reject(`พิกัด ${inspect([lat, lng])}`, { op: 'point', token: TOKEN, lat, lng, acc: 5, start: true })
    t.eq([a.calls, a.hits], [[], []], 'ไม่ถึงฐานข้อมูลและไม่กินโควตาจำนวนครั้ง')
  })

  t.test('แต่ละคำสั่งเรียกฟังก์ชันถูกตัว ค่าที่ส่งครบ และชื่อช่องตรงกับไฟล์ SQL', async () => {
    const sql = t.readText('supabase-fix-45-cars-link-page.sql')
    const cases = [
      [{ op: 'open', token: TOKEN }, 'mycar_open', { p_token: TOKEN, p_pin: null, p_seen: false }],
      [{ op: 'open', token: TOKEN, pin: '', seen: true }, 'mycar_open', { p_token: TOKEN, p_pin: null, p_seen: true }],
      [{ op: 'open', token: TOKEN, pin: '0000', seen: 'true' }, 'mycar_open', { p_token: TOKEN, p_pin: '0000', p_seen: false }],
      [SIGN, 'mycar_sign', { p_token: TOKEN, p_pin: PIN, p_contract: ID, p_key: 'k1', p_name: 'ลูกค้า สมมติ', p_sign: INK, p_online: { ip: IP, ua: 'TestPhone/1.0' } }],
      [{ op: 'point', token: TOKEN, lat: -7.9, lng: 98.3, acc: 12.5, start: true }, 'mycar_point', { p_token: TOKEN, p_lat: -7.9, p_lng: 98.3, p_acc: 12.5, p_start: true }],
      [{ op: 'point', token: TOKEN, lat: 0, lng: 180, start: 1 }, 'mycar_point', { p_token: TOKEN, p_lat: 0, p_lng: 180, p_acc: 0, p_start: false }],
      [{ op: 'stop', token: TOKEN }, 'mycar_stop', { p_token: TOKEN }],
    ]
    for (const [body, fn, args] of cases) {
      const a = fakeAdmin({ [fn]: { state: 'ok', x: 1 } })
      const r = await post(body, a)
      t.eq([r.status, r.body, a.calls], [200, { ok: true, data: { state: 'ok', x: 1 } }, [[fn, args]]], body.op)
      t.eq([r.headers.get('cache-control'), r.headers.get('x-robots-tag')], ['no-store', 'noindex'], 'ไม่ให้แคชหรือเก็บเข้าเครื่องมือค้นหา')
      const params = (new RegExp(`function public\\.${fn}\\(([^)]*)\\)`).exec(sql)?.[1] ?? '').split(',').map(x => x.trim().split(' ')[0])
      t.eq(Object.keys(args).filter(k => !params.includes(k)), [], `${fn}: ชื่อช่องตรงกับ SQL`)
    }
    const a = fakeAdmin()
    t.eq((await post({ ...SIGN, sign: 'M'.repeat(100_000), name: 'ก'.repeat(200) }, a)).status, 200, 'ลายเซ็นยาวสุดที่ฐานข้อมูลรับ ต้องส่งผ่านได้')
    await post(SIGN, a, { headers: { 'x-real-ip': '', 'x-forwarded-for': `198.51.100.7, ${IP}`, 'user-agent': 'U'.repeat(900) } })
    t.eq([a.calls[1][1].p_online.ip, a.calls[1][1].p_online.ua.length], ['198.51.100.7', 300])
    t.eq([L.PIN_TRIES, L.SHARE_KEEP_DAYS], [Number(/l\.tries >= (\d+)/.exec(sql)[1]), Number(/< now\(\) - interval '(\d+) days'/.exec(t.readText('supabase-fix-44-cars-link.sql'))[1])], 'ตัวเลขที่บอกบนจอตรงกับฐานข้อมูล')
    t.ok(L.SHARE_EVERY_S > Number(/interval '(\d+) seconds'/.exec(sql)[1]), 'ส่งตำแหน่งห่างกว่าที่ฐานข้อมูลรับ')
  })

  t.test('รูปรับ-คืนรถ: ที่อยู่ไฟล์ไม่ออกไปกับ open/sign ; ลิงก์รูปได้เฉพาะเบอร์ถูกและเฉพาะรูปใต้ rent/', async () => {
    const data = { state: 'ok', pin: 'ok', snap: { clauses: [] }, photos: { out: [{ spot: 'หน้า', path: 'rent/a/1.jpg' }, { spot: 'บัตร', path: 'cust/x/id.jpg' }, { path: 'rent/a/2.jpg' }, null, { spot: 'x' }, 'rent/a/9.jpg'], in: [{ spot: 'หน้า', path: 'rent/a/1.jpg' }, { spot: 'หาย', path: 'rent/a/gone.jpg' }] } }
    for (const body of [{ op: 'open', token: TOKEN, pin: PIN }, SIGN]) {
      const r = await post(body, fakeAdmin({ mycar_open: data, mycar_sign: data }))
      t.eq(r.body.data.photos, { out: 6, in: 2 }, `${body.op}: ส่งแค่จำนวน`)
      t.ok(!/rent\/|cust\//.test(JSON.stringify(r.body)), `${body.op}: ไม่มีที่อยู่ไฟล์`)
    }
    const ask = (d, opt) => { const a = fakeAdmin({ mycar_open: d }, opt); return post({ op: 'photos', token: TOKEN, pin: PIN, seen: true }, a).then(r => ({ ...r, a })) }
    let r = await ask(data, { sign: paths => ({ data: paths.map(p => (p.includes('gone') ? { path: null, signedUrl: null, error: 'not found' } : { path: p, signedUrl: `https://files.example/${p}`, error: null })), error: null }) })
    t.eq(r.a.calls, [['mycar_open', { p_token: TOKEN, p_pin: PIN, p_seen: false }]], 'ขอรูปไม่นับเป็นการเปิดดู')
    t.eq(r.a.signed, [['car-files', ['rent/a/1.jpg', 'rent/a/2.jpg', 'rent/a/gone.jpg'], 3600]], 'ขอลิงก์เฉพาะรูปใต้ rent/ ไม่ซ้ำ')
    t.eq([r.status, r.body.data], [200, { out: [{ spot: 'หน้า', url: 'https://files.example/rent/a/1.jpg' }, { spot: '', url: 'https://files.example/rent/a/2.jpg' }], in: [{ spot: 'หน้า', url: 'https://files.example/rent/a/1.jpg' }] }], 'รูปที่หายไปข้ามไป ไม่พังทั้งชุด')
    for (const pin of ['wrong', 'locked', '', undefined]) { r = await ask({ ...data, pin }); t.eq([r.status, r.a.signed], [400, []], `เบอร์ ${pin} ไม่ได้ลิงก์รูป`) }
    for (const d of [null, 'x', { state: 'none' }, { state: 'closed' }]) { r = await ask(d); t.eq([r.status, r.a.signed], [400, []], inspect(d)) }
    r = await ask({ pin: 'ok', photos: { out: [], in: null } }); t.eq([r.status, r.body.data, r.a.signed], [200, { out: [], in: [] }, []], 'ไม่มีรูป ไม่ต้องถามที่เก็บรูป')
    for (const sign of [() => ({ data: null, error: { message: 'boom rent/a/1.jpg' } }), () => { throw new Error('fetch failed') }]) { r = await ask(data, { sign }); t.eq([r.status, r.body], [503, { ok: false, message: S.MY_CAR_MSG.unsure }]) }
  })

  t.test('จำกัดจำนวนครั้ง: เกิน = 429 ไม่ถึงฐานข้อมูล ; หยุดแชร์ได้เสมอ ; ตัวนับเสีย = ใช้งานได้ต่อ', async () => {
    const point = { op: 'point', token: TOKEN, lat: 1, lng: 1, acc: 1 }
    for (const body of [{ op: 'open', token: TOKEN, pin: PIN }, SIGN, point, { op: 'photos', token: TOKEN, pin: PIN }]) {
      const a = fakeAdmin({}, { free: false }), r = await post(body, a)
      t.eq([r.status, r.body, a.calls, a.hits.length], [429, { ok: false, message: S.MY_CAR_MSG.busy }, [], 1], body.op)
      t.ok(a.hits[0].p_bucket.startsWith(`mycar-${body.op}:`) && a.hits[0].p_bucket.length <= 100 && !a.hits[0].p_bucket.includes(IP) && !a.hits[0].p_bucket.includes(TOKEN), 'ชื่อถังไม่มี IP และโทเคน')
      if (body.op === 'point') t.ok(a.hits[0].p_limit >= 3 * (a.hits[0].p_window_seconds / L.SHARE_EVERY_S), 'หลายเครื่องใช้เน็ตเดียวกันยังแชร์ได้')
    }
    const a = fakeAdmin({ mycar_stop: { on: false } }, { free: false }), r = await post({ op: 'stop', token: TOKEN }, a)
    t.eq([r.status, r.body.data, a.hits], [200, { on: false }, []], 'หยุดแชร์ไม่ถูกจำกัด')
    for (const free of [new Error('fetch failed'), { code: 'PGRST202', message: 'Could not find the function' }]) t.eq((await post(point, fakeAdmin({ mycar_point: { on: true } }, { free }))).status, 200, 'ตัวนับเสีย')
  })

  t.test('ฐานข้อมูลตอบผิดพลาด: แต่ละแบบได้คำตอบที่ลูกค้าเข้าใจ ไม่หลุดข้อความระบบ', async () => {
    const err = async (error, body = SIGN) => { const r = await post(body, fakeAdmin({ mycar_sign: typeof error === 'function' ? error : { error }, mycar_open: typeof error === 'function' ? error : { error } })); return [r.status, r.body] }
    const M = S.MY_CAR_MSG
    t.eq(await err({ code: 'CR409', message: 'ร้านแก้ไขสัญญา' }), [409, { ok: false, message: 'ร้านแก้ไขสัญญา', stale: true }], 'ร้านแก้สัญญาแล้ว')
    t.eq(await err({ code: 'P0001', message: 'ใส่ชื่อผู้เซ็น' }), [409, { ok: false, message: 'ใส่ชื่อผู้เซ็น' }], 'ข้อความไทยจากฐานข้อมูล')
    for (const e of [{ code: 'PGRST202', message: 'Could not find the function public.mycar_sign in the schema cache' }, { code: '42883', message: 'function does not exist' }, { code: '42501', message: 'permission denied for function mycar_sign' }]) t.eq(await err(e), [503, { ok: false, message: M.missing }], e.code)
    for (const e of [{ code: '23505', message: 'duplicate key value violates unique constraint' }, { code: '57014', message: 'canceling statement' }, { code: 'P0001', message: 'raised in english' }, { message: 'TypeError: fetch failed' }, 'x', () => { throw new TypeError('fetch failed') }, () => { throw null }]) t.eq(await err(e), [503, { ok: false, message: M.unsure }], inspect(e))
    t.eq(await err({ code: '57014', message: 'x' }, { op: 'photos', token: TOKEN, pin: PIN }), [503, { ok: false, message: M.unsure }])
    const r = await post({ op: 'open', token: TOKEN }, null)
    t.eq([r.status, r.body.message], [503, M.missing], 'ยังไม่ตั้งค่าเซิร์ฟเวอร์')
    for (const m of Object.values(M)) t.ok(/[ก-๙]/.test(m) && !/[a-z—]/i.test(m), m)
  })

  t.test('log ไม่มีโทเคน เบอร์ ลายเซ็น ชื่อ พิกัด หรือ IP', async () => {
    const boom = m => ({ error: { code: 'XX000', message: `${m} ${TOKEN} ${PIN} ${INK}`, details: TOKEN } })
    const bad = fakeAdmin({ mycar_open: boom('open'), mycar_sign: boom('sign'), mycar_point: () => { throw new Error(`net ${TOKEN}`) }, mycar_stop: boom('stop') })
    const n = printed.length
    for (const body of [{ op: 'open', token: TOKEN, pin: PIN }, SIGN, { op: 'point', token: TOKEN, lat: 7.12345, lng: 98.54321, acc: 1 }, { op: 'stop', token: TOKEN }, { op: 'photos', token: TOKEN, pin: PIN }]) t.eq((await post(body, bad)).status, 503)
    t.ok(printed.length >= n + 5, 'ต้องมี log ให้ตามเรื่องได้')
    const all = printed.join('\n')
    for (const w of [TOKEN, PIN, INK, 'ลูกค้า สมมติ', '7.12345', '98.54321', IP, 'TestPhone', 'rent/']) t.ok(!all.includes(w), `log มี "${w}"`)
  })

  t.test('หน้า /my-car โหลดครั้งแรก: โทเคนมั่วไม่ถามฐานข้อมูล ; เส้นทาง API มีแต่ POST', async () => {
    const env = ['NEXT_PUBLIC_SUPABASE_URL', 'SUPABASE_SERVICE_ROLE_KEY'].map(k => [k, process.env[k]]), saved = globalThis.fetch, sent = []
    try {
      for (const [k] of env) delete process.env[k]
      t.eq(await S.loadMyCar('x'), { ok: true, view: { state: 'none' } })
      t.eq(await S.loadMyCar(TOKEN), { ok: false, missing: true, message: S.MY_CAR_MSG.missing })
      process.env.NEXT_PUBLIC_SUPABASE_URL = 'http://fake.test'; process.env.SUPABASE_SERVICE_ROLE_KEY = 'fake-service'
      globalThis.fetch = async (u, init) => { sent.push([String(u), JSON.parse(init.body), init.cache]); return new Response(JSON.stringify({ state: 'ok', code: 'CR1', pin: '' }), { status: 200, headers: { 'content-type': 'application/json' } }) }
      t.eq((await S.loadMyCar(TOKEN.toUpperCase())).view, { state: 'none' }); t.eq(sent, [])
      const r = await S.loadMyCar(TOKEN)
      t.eq([r.ok, r.view.state, r.view.rent.code, sent], [true, 'ok', 'CR1', [['http://fake.test/rest/v1/rpc/mycar_open', { p_token: TOKEN }, 'no-store']]], 'ไม่ส่งเบอร์ ไม่นับเป็นการเปิดดู ไม่ใช้ของแคช')
    } finally { globalThis.fetch = saved; for (const [k, v] of env) { if (v === undefined) delete process.env[k]; else process.env[k] = v } }
    const route = await t.load('app/api/my-car/route.ts')
    t.eq([Object.keys(route).filter(k => /^[A-Z]+$/.test(k)), route.dynamic, route.runtime], [['POST'], 'force-dynamic', 'nodejs'])
  })

  t.test('middleware: หน้าลูกค้าและ API เปิดได้โดยไม่เข้าสู่ระบบ ; หลังร้านและที่อยู่คล้ายกันพาไปหน้าเข้าสู่ระบบ', async () => {
    const { NextRequest } = await import(pathToFileURL(path.join(t.repo, 'node_modules/next/server.js')).href)
    const { middleware } = await t.load('middleware.ts')
    const saved = globalThis.fetch, env = ['NEXT_PUBLIC_SUPABASE_URL', 'NEXT_PUBLIC_SUPABASE_ANON_KEY'].map(k => [k, process.env[k]])
    let net = 0
    globalThis.fetch = async () => { net++; throw new Error('ห้ามออกเน็ต') }
    process.env.NEXT_PUBLIC_SUPABASE_URL = 'http://fake.test'; process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = 'fake-anon'
    try {
      const go = p => middleware(new NextRequest(`https://newcutestock.vercel.app${p}`, { headers: { host: 'newcutestock.vercel.app' } }))
      for (const p of ['/my-car', `/my-car/${TOKEN}?openExternalBrowser=1`, '/my-car/x/y', '/api/my-car']) { const r = await go(p); t.eq([r.headers.get('location'), r.headers.get('x-middleware-next')], [null, '1'], p) }
      for (const p of ['/cars', '/cars/rentals/x', '/my-cars', '/my-carx', `/my-carx/${TOKEN}`, '/api/my-car/x', '/api/my-cars']) t.eq((await go(p)).headers.get('location'), 'https://newcutestock.vercel.app/login', p)
      const car = async p => { const r = await middleware(new NextRequest(`https://${L.CAR_HOST}${p}`, { headers: { host: L.CAR_HOST } })); return [r.headers.get('x-middleware-rewrite'), r.headers.get('location')] }
      t.eq(await car(`/${TOKEN}?openExternalBrowser=1`), [`https://${L.CAR_HOST}/my-car/${TOKEN}?openExternalBrowser=1`, null], 'ลิงก์สั้น')
      t.eq(await car('/'), [`https://${L.CAR_HOST}/my-car`, null])
      for (const p of ['/cars', '/login', '/dashboard']) t.eq(await car(p), [`https://${L.CAR_HOST}/my-car${p}`, null], `${p} = ไม่พบลิงก์ ไม่ใช่หลังร้าน`)
      for (const p of ['/cars/rentals', '/rental/items', '/agenda/share']) t.eq(await car(p), [null, `https://${L.CAR_HOST}/`], p)
    } finally { globalThis.fetch = saved; for (const [k, v] of env) { if (v === undefined) delete process.env[k]; else process.env[k] = v } }
    t.eq(net, 0)
  })

  // ---------- หน้าลูกค้า (components/cars/portal) ----------
  const P = 'components/cars/portal/', M = await t.load(P + 'portalModel.ts')
  const need = createRequire(path.join(t.repo, 'package.json')), { createElement: h } = need('react'), { renderToStaticMarkup } = need('react-dom/server')
  const [ContractCard, MoneyCard, PayCard, SaveContract, ShareCard, SignForm, SignedContract] = await Promise.all(['ContractCard', 'MoneyCard', 'PayCard', 'SaveContract', 'ShareCard', 'SignForm', 'SignedContract'].map(async f => (await t.load(`${P}${f}.tsx`)).default))
  const text = (C, props) => renderToStaticMarkup(h(C, props)).replace(/<style[\s\S]*?<\/style>|<[^>]+>/g, ' ').replace(/&quot;/g, '"').replace(/&gt;/g, '>').replace(/\s+/g, ' ')
  const has = (got, words, no = [], msg = '') => { for (const w of words) t.ok(got.includes(w), `${msg} ต้องมี "${w}" ได้: ${got}`); for (const w of no) t.ok(!got.includes(w), `${msg} ต้องไม่มี "${w}" ได้: ${got}`) }
  const NOW = Date.parse('2026-12-29T05:00:00Z'), at = x => new Date(NOW + x * 3600_000).toISOString()
  const snapOf = (title, body) => ({ v: 1, title, code: 'CR1', shop: { name: 'ร้านสมมติ', logo_path: '', rows: [] }, customer: { name: 'ลูกค้า สมมติ', rows: [] }, drivers: [], car: { name: 'รถสมมติ', plate: '1กก 1', rows: [] }, rent: [], money: { rows: [], total: 0, vat: null, paid: 0, deposit: 0, late_hour: 0, late_day: 0 }, clauses: [{ title: 'ข้อความ', body }] })
  const rent = (over = {}) => L.parseMyCar({ state: 'ok', pin: 'ok', code: 'CR1', status: 'booked', now: at(0), start_at: at(24), end_at: at(72), days: 2, day_price: 1000, total: 2000, paid: 0, due: 2000, deposit: 3000, held: 0, late_fee_hour: 100, deductible: 5000, car: { fuel: 'petrol' }, terms: { promptpay: '0812345678', banks: [{ bank: 'ธนาคารสมมติ', no: '111-1-11111-1', name: 'ร้าน' }], booking_money: 500, grace_hours: 1, late_day_after: 5 }, contract: { state: 'none' }, ...over }).rent
  const WAIT = { contract: { state: 'wait', key: 'k1' } }, PREV = { prev: { no: 1, at: at(-48), snap: snapOf('สัญญาเดิม', 'ราคาเดิม'), signs: { customer: INK, shop: INK, online: {} }, sha: 'aa11' } }

  t.test('คิวที่เลยเวลาเก็บ: ไม่ชวนเซ็น ไม่ขอให้โอน ไม่แสดงเลขบัญชี', () => {
    const hold = over => rent({ status: 'hold', hold_until: at(1), snap: snapOf('ก', 'ข'), ...WAIT, ...over })
    t.eq([M.canSign(hold(), NOW), M.canSign(hold(), NOW + 2 * 3600_000), M.waiting(hold({ hold_until: at(-1) })), M.canSign(hold({ hold_until: null }), NOW)], [true, false, true, true])
    for (const status of ['booked', 'out']) t.eq(M.canSign(hold({ status, hold_until: at(-1) }), NOW), true, status)
    const card = (r, C) => text(C, { rent: r, now: NOW, onOpen() {} })
    has(card(hold(), ContractCard), ['อ่านและเซ็นสัญญา']); has(card(hold(), PayCard), ['โอนเงินจอง', '฿500', '111-1-11111-1', 'พร้อมเพย์', 'ส่งสลิป', 'ที่เหลืออีก ฿4,500'])
    has(card(hold({ hold_until: at(-1) }), ContractCard), ['ติดต่อร้านก่อนเซ็นสัญญา'], ['อ่านและเซ็นสัญญา'])
    has(card(hold({ hold_until: at(-1) }), MoneyCard), ['ติดต่อร้านก่อน', 'เหลือจ่าย ฿2,000'], ['111-1-11111-1', 'พร้อมเพย์', 'ส่งสลิป'])
    t.eq(card(hold({ hold_until: at(-1) }), PayCard), '')
  })

  t.test('การ์ดโอนเงิน: เงินจองก่อน แล้วยอดที่เหลือช่วงวันรับรถ ; QR ตรงกับยอดเสมอ', async () => {
    const K = await t.load('lib/cars.ts'), PP = await t.load('lib/promptpay.ts')
    const ask = (over, money = 500, now = NOW) => { const a = K.payAsk({ status: 'booked', due: 2000, paid: 0, deposit: 3000, held: 0, start_at: at(24), ...over }, money, now); return a && [a.kind, a.amount, a.rent, a.deposit, a.later, a.now] }
    const far = { start_at: at(24 * 5) }
    t.eq(ask({ status: 'hold', ...far }), ['book', 500, 500, 0, 4500, true], 'รอเงินจอง')
    t.eq(ask({ status: 'hold', ...far, paid: 200, due: 1800 }), ['book', 300, 300, 0, 4500, true], 'จ่ายเงินจองมาบางส่วน')
    t.eq(ask({ status: 'hold', due: 300, deposit: 0, ...far }), ['book', 300, 300, 0, 0, true], 'เงินจองไม่เกินค่าเช่า')
    t.eq(ask(far), ['book', 500, 500, 0, 4500, true], 'จองแล้วแต่ยังไม่รับเงินเลย')
    t.eq(ask({ ...far, paid: 500, due: 1500 }), ['rest', 4500, 1500, 3000, 0, false], 'จ่ายเงินจองแล้ว ยังไม่ถึงวันรับรถ')
    t.eq(ask({ paid: 500, due: 1500 }), ['rest', 4500, 1500, 3000, 0, true], 'พรุ่งนี้รับรถ')
    t.eq(ask({ paid: 0 }), ['rest', 5000, 2000, 3000, 0, true], 'ถึงช่วงรับรถแล้วยังไม่เคยจ่าย = ยอดเต็ม')
    t.eq(ask({ paid: 2000, due: 0 }), ['rest', 3000, 0, 3000, 0, true], 'เหลือแต่เงินประกัน')
    t.eq(ask({ status: 'out', paid: 500, due: 1500, held: 3000, start_at: at(-24) }), ['rest', 1500, 1500, 0, 0, true], 'ระหว่างเช่า')
    t.eq(ask({ status: 'done', paid: 2000, due: 700, held: 0, start_at: at(-96) }), ['rest', 700, 700, 0, 0, true], 'คืนรถแล้วค้างค่าเช่า ไม่ขอเงินประกันอีก')
    t.eq([ask({ status: 'done', paid: 2000, due: 500, held: 5000 }), ask({ status: 'done', paid: 2000, due: 5700, held: 5000 })], [null, ['rest', 700, 700, 0, 0, true]], 'คืนรถแล้ว ร้านยังถือเงินประกัน: ขอเฉพาะส่วนที่ไม่พอ')
    t.eq([ask({ paid: 2000, due: 0, held: 3000 }), ask({ due: -200, held: 3000 }), ask({ status: 'cancelled' }), ask({ status: 'done', due: 0 })], [null, null, null, null], 'ไม่มีอะไรต้องโอน')
    t.eq(ask({ ...far, paid: 0 }, 0), ['rest', 5000, 2000, 3000, 0, false], 'ร้านไม่เก็บเงินจอง')
    // เปิดให้โอนยอดที่เหลือตั้งแต่เที่ยงคืน (เวลาไทย) ของวันก่อนวันรับรถ
    const pick = '2027-01-10T03:00:00Z', open = Date.parse('2027-01-08T17:00:00Z')
    t.eq([open - 1, open].map(n => ask({ start_at: pick, paid: 500, due: 1500 }, 500, n)[5]), [false, true])

    const card = over => text(PayCard, { rent: rent(over), now: NOW })
    has(card({ paid: 500, due: 1500 }), ['โอนเงินที่เหลือ', '฿4,500', 'ค่าเช่า ฿1,500 และเงินประกัน ฿3,000', 'โอนก่อนรับรถ', 'บันทึกรูป QR'])
    has(card({ paid: 500, due: 1500, start_at: at(24 * 5) }), ['฿4,500', 'ยังไม่ต้องโอนตอนนี้', 'โอนก่อนก็ได้ เปิด QR'], ['บันทึกรูป QR', '111-1-11111-1'])
    has(card({ status: 'done', deposit: 3000, due: 700, paid: 1300 }), ['ยอดที่ต้องโอน', '฿700'], ['เงินประกัน'])
    has(card({ status: 'done', deposit: 3000, held: 3000, due: 3400 }), ['฿400', 'ยอดค้าง ฿3,400 หักจากเงินประกันที่อยู่กับร้าน ฿3,000 แล้ว'])
    t.eq(card({ status: 'done', deposit: 3000, held: 3000, due: 700 }), ''); has(text(MoneyCard, { rent: rent({ status: 'done', deposit: 3000, held: 3000, due: 700 }), now: NOW }), ['ร้านหักจากเงินประกันที่ยังอยู่กับร้าน'])
    // พนักงานเปิดหน้ารับเงิน: ยอดตั้งต้นเดียวกับที่ลูกค้าเห็น
    const { firstAmount } = await t.load('components/cars/kit/PayDialog.tsx'), first = over => firstAmount({ status: 'booked', due: 2000, paid: 0, deposit: 3000, held: 0, start_at: at(24 * 5), ...over }, 'rent', { booking_money: 500 }, NOW)
    t.eq([first({ status: 'hold' }), first({}), first({ start_at: at(24) }), first({ paid: 500, due: 1500 }), first({ status: 'hold', paid: 500, due: 1500 }), first({ status: 'done', held: 3000, due: 700 })], [500, 500, 2000, 1500, 1500, 700])
    t.eq([card({ paid: 2000, due: 0, held: 3000 }), card({ status: 'done', due: 0 })], ['', ''])
    has(card({ terms: { promptpay: '', banks: [], booking_money: 500 } }), ['สอบถามเลขบัญชี'], ['บันทึกรูป QR'])
    has(card({ terms: { promptpay: '012345678901234', banks: [], booking_money: 500, pay_to: { id: '012345678901234', name: 'ผู้รับ สมมติ' } } }), ['ผู้รับ สมมติ', 'บันทึกรูป QR'], ['หรือโอนเข้าบัญชี'], 'วอลเล็ต 15 หลัก')
    has(card({ terms: { promptpay: '0812345678', banks: [], booking_money: 500, pay_to: { id: '012345678901234', name: 'ผู้รับ สมมติ' } } }), ['บันทึกรูป QR'], ['ผู้รับ สมมติ'], 'ร้านเปลี่ยนเลขแล้ว ไม่แสดงชื่อเดิม')

    // อ่าน QR ของแอปธนาคารกลับเป็นเลข
    for (const id of ['0812345678', '1101700000001', '012345678901234']) {
      t.eq(PP.readPromptPayQr(PP.promptPayPayload(id, 0)), { id }, id)
      t.eq(PP.readPromptPayQr(` ${PP.promptPayPayload(id, 123.45)}\n`), { id }, `${id} มียอด`)
    }
    const good = PP.promptPayPayload('012345678901234', 0)
    for (const bad of ['', 'x', 'https://example.com', good.slice(0, -1), `${good.slice(0, -4)}0000`, good.replace('0123456', '0123457')]) t.ok('error' in PP.readPromptPayQr(bad), bad)
  })

  t.test('สัญญาฉบับที่เซ็นไว้เดิม: เปิดได้ทุกสถานะ ไม่ปนกับฉบับใหม่ ; ฉบับที่เซ็นปกติเหมือนเดิม', () => {
    const card = over => text(ContractCard, { rent: rent(over), now: NOW, onOpen() {} }), OLD = ['สัญญาฉบับที่เซ็นไว้เดิม', 'อ่านฉบับเดิม', 'บันทึกฉบับเดิมเป็นรูป']
    has(card({ ...PREV }), [...OLD, 'จะส่งสัญญาฉบับใหม่ให้คุณเซ็น'], ['อ่านและเซ็นสัญญา'], 'กำลังเตรียม')
    has(card({ ...PREV, contract: { state: 'stale' } }), [...OLD, 'จะส่งสัญญาฉบับใหม่ให้คุณเซ็น'], [], 'stale')
    has(card({ ...PREV, ...WAIT }), [...OLD, 'อ่านและเซ็นสัญญา', 'อ่านฉบับใหม่ให้ครบ'], ['จะส่งสัญญาฉบับใหม่'], 'รอเซ็น')
    has(card({ ...PREV, status: 'done' }), OLD, ['จะส่งสัญญาฉบับใหม่', 'กำลังเตรียม'], 'จบแล้ว')
    has(card({ status: 'done' }), [], ['สัญญา'], 'จบแล้ว ไม่เคยเซ็น'); has(card({}), ['ร้านกำลังเตรียมสัญญา'], ['เดิม'])
    has(card({ contract: { state: 'signed', no: 2, at: at(-1) } }), ['เซ็นแล้วเมื่อ', 'อ่านสัญญา', 'บันทึกเป็นรูป'], ['เดิม'])

    const both = rent({ ...PREV, ...WAIT, snap: snapOf('สัญญาใหม่', 'ราคาใหม่'), signs: { shop: INK }, sha: '' }), old = M.signedDoc(both, true)
    t.eq([old.old, old.no, old.at, old.sha, old.snap.title], [true, 1, at(-48), 'aa11', 'สัญญาเดิม'])
    t.eq([M.signedDoc(rent({ ...PREV, pin: '' }), true), M.signedDoc(rent(), true), M.signedDoc(rent({ contract: { state: 'signed' } }), false)], [null, null, null], 'ยังไม่ใส่เบอร์ / ไม่มีฉบับนั้น')
    const now = M.signedDoc(rent({ contract: { state: 'signed', no: 3, at: at(-1) }, snap: snapOf('สัญญาใหม่', 'ราคาใหม่'), signs: { customer: INK }, sha: 'bb22' }), false)
    t.eq([now.old, now.no, now.at, now.sha, now.snap.title], [false, 3, at(-1), 'bb22', 'สัญญาใหม่'])
    has(text(SignedContract, { doc: old, fresh: false, save: false }), ['นี่คือฉบับเดิม', 'ราคาเดิม', 'บันทึกฉบับเดิมเป็นรูป'], ['ราคาใหม่'])
    has(text(SignedContract, { doc: now, fresh: false, save: false }), ['เซ็นแล้วเมื่อ', 'ราคาใหม่', 'บันทึกเป็นรูป'], ['เดิม'])
    has(text(SaveContract, { doc: old }), ['ฉบับผู้เช่า (ฉบับเดิม)', 'สัญญาเดิม เลขที่ CR1 · ฉบับผู้เช่า (ฉบับเดิม)', 'ครั้งที่ 1', 'AA11', 'ราคาเดิม'], ['ราคาใหม่'], 'รูปฉบับเดิม')
    has(text(SaveContract, { doc: now }), ['ฉบับผู้เช่า', 'ครั้งที่ 3', 'BB22'], ['เดิม'], 'รูปฉบับปกติ')
  })

  t.test('เงินหลังคืนรถ: ส่วนที่หักจากเงินประกันและที่คืนแล้ว บวกลบลงตัวในสายตาลูกค้า', () => {
    const card = over => text(MoneyCard, { rent: rent({ status: 'done', charges: [{ name: 'ค่าเสียหาย', amount: 500 }], total: 2500, paid: 2500, due: 0, ...over }), now: NOW })
    has(card({ dep_used: 500, dep_back: 2500 }), ['รวม ฿2,500', 'จ่ายแล้ว ฿2,500 รวม ฿500 ที่หักจากเงินประกันแล้ว', 'เหลือจ่าย (ครบแล้ว) ฿0', 'คืนเงินประกันให้คุณแล้ว ฿2,500 วางไว้ ฿3,000 หักเป็นค่าใช้จ่ายแล้ว ฿500'], ['ยังอยู่กับร้าน', 'พร้อมเพย์'])
    has(card({ dep_used: 500, held: 2500 }), ['เงินประกันที่ยังอยู่กับร้าน ฿2,500 วางไว้ ฿3,000 หักเป็นค่าใช้จ่ายแล้ว ฿500'], ['คืนเงินประกันให้คุณแล้ว'])
    has(card({ dep_used: 500, dep_back: 1000, held: 1500 }), ['คืนเงินประกันให้คุณแล้ว ฿1,000 วางไว้ ฿3,000 หักเป็นค่าใช้จ่ายแล้ว ฿500', 'เงินประกันที่ยังอยู่กับร้าน ฿1,500'])
    has(card({ dep_back: 3000 }), ['คืนเงินประกันให้คุณแล้ว ฿3,000 วางไว้ ฿3,000'], ['หัก']); has(card({ held: 3000 }), ['เงินประกันที่ยังอยู่กับร้าน ฿3,000'], ['หัก', 'วางไว้'])
  })

  t.test('เรื่องที่ต้องรู้: ความเสียหาย 2 กรณี ช้าหลายวัน และคำเรียกพลังงานตรงกับใบตรวจรถ', async () => {
    const rows = over => Object.fromEntries(M.ruleRows(rent(over)).map(x => [x.label, x.lines]))
    const damage = rows()['ถ้ารถเสียหาย'], free = rows({ deductible: 0 })['ถ้ารถเสียหาย']
    t.eq([damage.length, free.length, damage[1] === free[1]], [2, 2, true]); has(damage[0], ['ประกันคุ้มครอง', 'ไม่เกิน ฿5,000 ต่อครั้ง']); has(damage[1], ['ไม่คุ้มครอง', 'เมาแล้วขับ', 'ใบขับขี่', 'ค่าเสียหายจริง']); has(free[0], ['ไม่ต้องจ่าย'], ['฿'])
    has(rows()['คืนรถช้า'].join('\n'), ['ช้าเกิน 5 ชม. คิดเป็น 1 วัน ฿1,000', 'ช้าหลายวัน คิดเพิ่มทุก 24 ชม.'])
    t.eq([25, 30, 54].map(x => M.lateCost(rent({ status: 'out', end_at: at(-x) }), NOW)), [1100, 2000, 3000], 'ข้อความตรงกับสูตรคิดเงินจริง')
    const ev = (x, terms) => { const r = rent(x); return (Object.fromEntries(M.ruleRows({ ...r, car: { ...r.car, fuel: 'ev' }, terms: { ...r.terms, energy_fee: 20, ...terms } }).map(y => [y.label, y.lines]))['แบตเตอรี่']).join('\n') }
    const from = { energy_min: 60, energy_rule: 'คืนได้เมื่อแบตเหลือ 60% ขึ้นไป ไม่ต้องชาร์จเต็ม' }, raw = { energy_min: undefined, energy_rule: 'รับเต็ม คืนเต็ม' }, wait = { state: 'signed', no: 1, at: null, key: '' }
    has(ev({ contract: wait, out: { odo: 1, energy: 45, damage: '' } }, from), ['แบตเหลือ 45% ขึ้นไป', 'ตอนรับรถมี 45%', '1% ละ ฿20'], ['60%']); has(ev({ contract: wait, out: null }, from), ['แบตเหลือ 60% ขึ้นไป'])
    has(ev({ contract: { ...wait, state: 'stale' }, prev: null, out: null }, raw), ['ตามที่ระบุในสัญญา'], ['คืนเต็ม', '1% ละ']); has(ev({ contract: wait, out: null }, raw), ['รับเต็ม คืนเต็ม'])
    const { energyWord } = await t.load('components/cars/handover/model.ts')
    for (const fuel of ['ev', 'gas', 'petrol', 'diesel', 'hybrid']) t.eq(M.energyWord({ car: { fuel } }), energyWord(fuel), fuel)
  })

  t.test('การ์ดแชร์ตำแหน่ง: เครื่องที่ไม่เคยยอมต้องเห็นข้อตกลงครบ ; ไม่อนุญาตแล้วมีปุ่มโหลดหน้าใหม่ ; ฟอร์มเซ็นบอกหลักฐานที่เก็บ', () => {
    const s = { can: true, on: false, agreed: false, live: false, asking: false, fail: null, trouble: '', stopping: '', sentAt: null, start() {}, stop() {} }, show = over => text(ShareCard, { share: { ...s, ...over }, now: NOW, preview: false })
    const ALL = ['ส่งอะไร', 'เพื่ออะไร', 'ส่งตอนไหน', 'ใครเห็น', 'ลบเมื่อไร', 'ร้านยังเห็นจุดที่ส่งไปแล้ว']
    has(show(), [...ALL, 'แชร์ตำแหน่งให้ร้าน'], ['หยุดแชร์ ', 'แชร์ต่อ'], 'ยังไม่แชร์')
    has(show({ on: true }), [...ALL, 'ไม่ได้ส่งจากเครื่องนี้', 'หยุดแชร์ '], ['แชร์ต่อ'], 'เปิดจากอีกเครื่อง'); has(show({ on: true, agreed: true }), ['แชร์ต่อ', 'หยุดแชร์ '], ['ส่งอะไร'], 'เคยยอมจากเครื่องนี้')
    for (const on of [false, true]) has(show({ on, agreed: on, fail: 'denied' }), ['การตั้งค่าเว็บไซต์ > ตำแหน่ง > อนุญาต', 'โหลดหน้านี้ใหม่', 'กดแชร์อีกครั้ง'])
    t.ok(renderToStaticMarkup(h(ShareCard, { share: s, now: NOW, preview: false })).startsWith('<section id="share"'))
    has(text(SignForm, { snap: snapOf('ก', 'ข'), rentName: 'ก', draft: { id: ID, key: 'k1', read: true, agree: false, ink: '', name: null }, busy: false, msg: null }), ['เวลา หมายเลข IP และชนิดอุปกรณ์ที่ใช้ ไว้เป็นหลักฐานการเซ็น'])
  })

  t.test('ทั้งหน้า: ทุกสถานะแสดงได้ ไม่มี NaN/undefined ; การ์ดเซ็นอยู่บนเฉพาะตอนเซ็นได้', async () => {
    const { default: Page } = await t.load(P + 'MyCarClient.tsx')
    for (const status of ['hold', 'booked', 'out', 'done']) for (const state of ['none', 'wait', 'stale', 'signed']) for (const over of [{}, state === 'signed' ? {} : PREV, { hold_until: at(-1), share: { can: true, on: true } }]) {
      const got = text(Page, { token: TOKEN, initial: { state: 'ok', rent: rent({ status, contract: { state, key: 'k1' }, ...over }) }, preview: false }), sign = got.indexOf('อ่านและเซ็นสัญญา'), why = `${status} ${state} ${Object.keys(over)}`
      t.eq([sign >= 0, /NaN|undefined|null/.test(got), got.includes('อ่านฉบับเดิม')], [state === 'wait' && status !== 'done' && !(status === 'hold' && over.hold_until), false, !!over.prev], why)
      if (sign >= 0) t.ok(sign < got.indexOf('ค่าเช่าและเงินประกัน'), why)
    }
  })

  // ---------- ส่วนที่มีสถานะ (React ปลอม) ----------
  const live = f => import(pathToFileURL(path.join(t.repo, P + f)).href + '?harness')
  const boxOf = (blocked = false) => { const m = new Map(), no = () => { throw new Error('blocked') }; return blocked ? { getItem: no, setItem: no, removeItem: no } : { m, getItem: k => m.get(k) ?? null, setItem: (k, v) => { m.set(k, v) }, removeItem: k => { m.delete(k) } } }
  const phone = (fn, { blocked } = {}) => withDom(async dom => {
    const localStorage = boxOf(blocked), sessionStorage = boxOf(blocked), saved = ['document', 'navigator', 'fetch'].map(k => [k, Object.getOwnPropertyDescriptor(globalThis, k)]), sent = [], ctl = { reply: () => ({ ok: true, data: { on: true, at: at(0) } }), locate: ok => ok({ coords: { latitude: 7.9, longitude: 98.3, accuracy: 10 } }) }
    Object.assign(dom.window, { isSecureContext: true, localStorage, sessionStorage, setInterval: () => 0, clearInterval() {} })
    const put = (k, value) => Object.defineProperty(globalThis, k, { value, configurable: true, writable: true })
    put('document', { visibilityState: 'visible', addEventListener() {}, removeEventListener() {} })
    put('navigator', { geolocation: { getCurrentPosition: (ok, no) => ctl.locate(ok, no), watchPosition: () => 1, clearWatch() {} } })
    put('fetch', async (_, init) => { const b = JSON.parse(init.body); sent.push(b.op); return { json: async () => ctl.reply(b) } })
    try { return await fn({ localStorage, sessionStorage, sent, ctl }) } finally { for (const [k, d] of saved) { if (d) Object.defineProperty(globalThis, k, d); else delete globalThis[k] } }
  })

  t.test('ความจำในเครื่อง: เบอร์อยู่แค่ sessionStorage ; แชร์/หยุดอยู่ localStorage ; เครื่องไม่ให้จำก็ไม่พัง', async () => {
    const A = await t.load(P + 'api.ts')
    await phone(({ localStorage: l, sessionStorage: s }) => {
      A.patchMemory(TOKEN, { pin: PIN }); A.patchMemory(TOKEN, { share: true })
      t.eq([[...l.m.values()], [...s.m.values()], A.readMemory(TOKEN)], [['{"share":true}'], [`{"pin":"${PIN}"}`], { pin: PIN, share: true }])
      s.m.clear(); t.eq(A.readMemory(TOKEN), { share: true }, 'ปิดแท็บแล้วลืมเบอร์ แต่ยังจำว่าแชร์')
      A.patchMemory(TOKEN, { share: undefined, stop: true }); A.patchMemory(TOKEN, { stop: undefined }); t.eq([l.m.size, s.m.size], [0, 0], 'ไม่ทิ้งช่องว่างไว้')
      for (const junk of ['null', '5', '[', '{"pin":"12","share":"yes"}']) { l.m.set(`my-car:${TOKEN}`, junk); s.m.set(`my-car:${TOKEN}`, junk); t.eq(A.readMemory(TOKEN), {}, junk) }
    })
    await phone(() => { A.patchMemory(TOKEN, { pin: PIN, share: true }); t.eq(A.readMemory(TOKEN), {}) }, { blocked: true })
  })

  t.test('กดแชร์: ส่งไปแล้วไม่ได้คำตอบ = โหลดสถานะใหม่ ; ยอมจากเครื่องนี้เท่านั้นที่นับว่ายอม', async () => {
    const { useShare } = await live('useShare.ts')
    await phone(async ({ ctl, localStorage, sent }) => {
      let loads = 0
      const reload = async () => { loads++ }, OFF = { can: true, on: false, at: null }, ON = { can: true, on: true, at: at(0) }
      const hook = mountHook(share => useShare(TOKEN, share, reload, false), OFF), start = async () => { await hook.result.start(); hook.flush() }, state = () => [hook.result.on, hook.result.agreed, hook.result.live, hook.result.fail, loads]
      ctl.locate = (_, no) => no({ code: 1 }); await start(); t.eq([state(), sent], [[false, false, false, 'denied', 0], []], 'ไม่อนุญาต: ไม่มีอะไรถูกส่ง')
      ctl.locate = ok => ok({ coords: { latitude: 1, longitude: 2, accuracy: 3 } }); ctl.reply = () => { throw new Error('เน็ตหลุดหลังส่ง') }
      await start(); t.eq(state(), [false, false, false, 'network', 1], 'ส่งแล้วไม่ได้คำตอบ')
      hook.update(ON); t.eq([hook.result.on, hook.result.agreed, hook.result.live], [true, false, false], 'ร้านได้รับแล้ว: ปุ่มหยุดขึ้น เครื่องนี้ยังไม่นับว่ายอม')
      ctl.reply = () => ({ ok: true, data: { on: true, at: at(0) } }); await start(); t.eq([state(), localStorage.m.get(`my-car:${TOKEN}`)], [[true, true, true, null, 2], '{"share":true}'])
      ctl.reply = () => ({ ok: true, data: { on: false } }); hook.result.stop(); hook.flush(); t.eq([hook.result.agreed, hook.result.live, sent.at(-1)], [false, false, 'stop'])
      hook.unmount()
      localStorage.m.set(`my-car:${TOKEN}`, '{"share":true}'); const again = mountHook(share => useShare(TOKEN, share, reload, false), ON); t.eq(again.result.agreed, true, 'เปิดหน้าใหม่ ยังจำได้ว่าเครื่องนี้เคยยอม'); again.unmount()
    })
  })

  t.test('ร่างการเซ็นอยู่ต่อเมื่อกดกลับแล้วเข้าใหม่ ; ร้านเปลี่ยนสัญญา = เริ่มอ่านใหม่ ; เปิดฉบับเดิมไม่แตะร่าง', async () => {
    const { default: ContractView } = await live('ContractView.tsx')
    await phone(async () => {
      const keep = { current: null }, r = over => rent({ ...WAIT, ...PREV, snap: snapOf('ใหม่', 'ข'), name: 'ลูกค้า สมมติ', ...over })
      const open = (over, page = { prev: false, save: false }) => mountHook(ContractView, { rent: r(over), api: {}, page, preview: false, keep, onBack() {} }), body = v => v.result.props.children[1], DONE = { read: true, agree: true, name: 'ผู้เซ็น สมมติ', ink: INK }
      let v = open()
      body(v).props.onChange(DONE); v.flush(); const { id } = body(v).props.draft; v.unmount()
      v = open({ status: 'hold', hold_until: at(-1) }); t.eq(body(v).props.draft, { ...DONE, id, key: 'k1' }, 'กลับแล้วเข้าใหม่ ทุกอย่างยังอยู่ รหัสเดิม ; เลยเวลาเก็บคิวระหว่างเซ็นยังอยู่หน้าเดิม'); v.unmount()
      v = open({}, { prev: true, save: true }); t.eq([body(v).type.name, body(v).props.doc.snap.title, body(v).props.save, keep.current.ink], ['SignedContract', 'สัญญาเดิม', true, INK]); v.unmount()
      v = open({ pin: '' }, { prev: true, save: false }); t.ok(renderToStaticMarkup(body(v)).includes('4 ตัวท้าย'), 'ฉบับเดิมก็ต้องใส่เบอร์ก่อน'); v.unmount()
      v = open({ contract: { state: 'wait', key: 'k2' } }); const d = body(v).props
      t.eq([d.draft.key, d.draft.read, d.draft.agree, d.draft.ink, d.draft.name, d.draft.id !== id, d.msg?.tone], ['k2', false, false, '', 'ผู้เซ็น สมมติ', true, 'warn'], 'ร้านเปลี่ยนสัญญา'); v.unmount()
    })
  })
}
