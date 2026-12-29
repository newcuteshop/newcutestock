// ลูกค้าแนบสลิปในลิงก์ (supabase-fix-47): เซิร์ฟเวอร์รับรูป ขั้นตอนบนหน้าลูกค้า และการตรวจสลิปของร้าน ; ข้อมูลสมมติทั้งหมด
import { installTsxHooks } from './lib/tsx-hooks.mjs'
import { createHash } from 'node:crypto'
import { registerHooks } from 'node:module'
import { pathToFileURL } from 'node:url'
import path from 'node:path'

const TOKEN = '0123456789abcdef'.repeat(2), ID = '11111111-2222-4333-8444-555555555555', BOOK = '99999999-2222-4333-8444-555555555555'
const jpg = (n = 5000, fill = 7) => { const b = Buffer.alloc(n, fill); b.set([0xff, 0xd8, 0xff, 0xe0]); return b }
const png = () => { const b = Buffer.alloc(500, 1); b.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]); return b }
const webp = () => { const b = Buffer.alloc(500, 1); b.write('RIFF', 0, 'latin1'); b.write('WEBP', 8, 'latin1'); return b }
const NOW = Date.parse('2026-12-29T05:00:00Z'), iso = h => new Date(NOW + h * 3600e3).toISOString()

export default async function (t) {
  installTsxHooks()
  registerHooks({
    resolve(s, c, next) {
      if (s === 'react' && (c.parentURL ?? '').endsWith('/lib/carsLinkServer.ts')) return { url: 'data:text/javascript,export const cache=f=>f', format: 'module', shortCircuit: true }
      if (['next/server', 'next/link', 'next/navigation'].includes(s)) return next(pathToFileURL(path.join(t.repo, `node_modules/${s}.js`)).href, c)
      return next(s, c)
    },
  })
  const S = await t.load('lib/carsLinkServer.ts'), L = await t.load('lib/carsLink.ts'), P = await t.load('components/cars/portal/portalModel.ts')

  /** ฐานข้อมูลและที่เก็บรูปจำลอง */
  function fake({ check, save, upload } = {}) {
    const log = []
    return {
      log,
      rpc: async (fn, a) => {
        log.push([fn, a])
        if (fn !== 'mycar_slip') return { data: true, error: null } // ตัวนับจำนวนครั้ง
        const r = a.p_save ? save : check
        return r ?? { data: a.p_save ? { view: { state: 'ok', slips: [{ state: 'wait' }], photos: { out: [{ path: 'rent/x' }] } } } : { path: `pay/${BOOK}/${a.p_id}.${a.p_ext}` }, error: null }
      },
      from: () => ({ select: () => ({ eq: () => ({ gte: async () => ({ count: 0, error: null }) }) }), insert: async () => ({ error: null }) }),
      storage: { from: bucket => ({ upload: async (p, body, o) => { log.push(['upload', bucket, p, body.length, o]); return upload ?? { data: {}, error: null } } }) },
    }
  }
  async function send(admin, over = {}, file = jpg()) {
    const f = new FormData()
    for (const [k, v] of Object.entries({ token: TOKEN, pin: '', id: ID, kind: 'book', amount: '1000', ...over })) if (v !== undefined) f.append(k, v)
    if (typeof file === 'string') f.append('file', file); else if (file) f.append('file', new Blob([file], { type: 'image/jpeg' }), 'slip')
    const err = console.error; const printed = []; console.error = (...a) => printed.push(a.join(' '))
    try { const res = await S.handleMyCar(new Request('https://x.example/api/my-car', { method: 'POST', body: f }), admin); return { status: res.status, body: await res.json(), printed } } finally { console.error = err }
  }
  const uploads = a => a.log.filter(x => x[0] === 'upload'), calls = a => a.log.filter(x => x[0] === 'mycar_slip').map(x => x[1])

  t.test('แนบสลิป: ตรวจก่อน เก็บรูปในถังส่วนตัว แล้วจึงบันทึก ; ไม่ส่งที่อยู่รูปกลับให้ลูกค้า', async () => {
    for (const [file, ext, type] of [[jpg(), 'jpg', 'image/jpeg'], [png(), 'png', 'image/png'], [webp(), 'webp', 'image/webp']]) {
      const a = fake(), r = await send(a, { pin: '5678' }, file)
      t.eq([r.status, r.body.ok, r.body.data.photos], [200, true, { out: 1, in: 0 }])
      t.eq(a.log.filter(x => x[0] === 'upload' || x[0] === 'mycar_slip').map(x => x[0] === 'upload' ? 'upload' : x[1].p_save), [false, 'upload', true])
      t.eq(uploads(a)[0], ['upload', 'car-files', `pay/${BOOK}/${ID}.${ext}`, file.length, { contentType: type, cacheControl: '31536000', upsert: false }])
      t.eq(calls(a)[1], { p_token: TOKEN, p_pin: '5678', p_id: ID, p_sha: createHash('sha256').update(file).digest('hex'), p_ext: ext, p_kind: 'book', p_amount: 1000, p_save: true })
    }
  })
  t.test('แนบสลิป: ค่าผิดรูป ไม่ใช่รูป หรือใหญ่เกิน ถูกปัดทิ้งก่อนถึงฐานข้อมูล', async () => {
    for (const over of [{ token: 'x' }, { token: undefined }, { id: 'x' }, { kind: 'free' }, { kind: undefined }, { pin: '12' }, { pin: '1234\n' }, { amount: '-1' }, { amount: '1e9' }, { amount: 'NaN' }, { amount: '1.234' }, { amount: undefined }]) {
      const a = fake(), r = await send(a, over); t.eq([r.status, r.body.message, a.log.length], [400, S.MY_CAR_MSG.bad, 0], JSON.stringify(over))
    }
    for (const file of [null, 'ข้อความ', jpg(4_000_001)]) { const a = fake(), r = await send(a, {}, file); t.eq([r.status, r.body.message, a.log.length], [400, S.MY_CAR_MSG.bad, 0]) }
    for (const file of [Buffer.from('<svg onload=alert(1)>'.repeat(20)), Buffer.from('%PDF-1.7'.repeat(50)), jpg(50)]) { const a = fake(), r = await send(a, {}, file); t.eq([r.status, r.body.message, a.log.length], [400, S.MY_CAR_MSG.image, 0]) }
  })
  t.test('แนบสลิป: ส่งซ้ำ เน็ตหลุดกลางทาง และข้อความจากฐานข้อมูล', async () => {
    const got = fake({ check: { data: { view: { state: 'ok' } }, error: null } })
    t.eq([(await send(got)).status, uploads(got).length, calls(got).length], [200, 0, 1], 'ได้รับแล้ว = ไม่เขียนรูปทับ')
    const dup = fake({ upload: { error: { statusCode: '409', message: 'The resource already exists' } } })
    t.eq([(await send(dup)).status, calls(dup).length], [200, 2], 'รูปเก็บแล้วจากรอบก่อน = บันทึกต่อ')
    const down = fake({ upload: { error: { statusCode: '500', message: `boom pay/${BOOK}` } } }), r = await send(down)
    t.eq([r.status, calls(down).length, r.printed.join().includes(BOOK)], [503, 1, false], 'เก็บรูปไม่ได้ = ไม่บันทึก และไม่พิมพ์ที่อยู่รูป')
    const thai = await send(fake({ check: { data: null, error: { code: 'P0001', message: 'ส่งสลิปไว้ 5 รูปแล้ว รอร้านตรวจก่อน' } } }))
    t.eq([thai.status, thai.body.message], [409, 'ส่งสลิปไว้ 5 รูปแล้ว รอร้านตรวจก่อน'])
    const old = await send(fake({ check: { data: null, error: { code: 'PGRST202', message: 'x' } } }))
    t.eq([old.status, old.body.message], [503, S.MY_CAR_MSG.missing])
    for (const p of [null, { path: 'cust/x.jpg' }, {}]) { const a = fake({ check: { data: p, error: null } }); t.eq([(await send(a)).status, uploads(a).length], [503, 0]) }
  })

  const rent = (over = {}, slips = []) => L.parseMyCar({ state: 'ok', now: iso(0), code: 'CR1', status: 'hold', start_at: iso(48), end_at: iso(96), hold_until: iso(5), days: 2, day_price: 1000, total: 2000, paid: 0, due: 2000, deposit: 3000, held: 0, terms: { booking_money: 1000 }, slips, ...over }).rent
  const wait = { at: iso(-1), kind: 'book', amount: 1000, state: 'wait', reason: '' }, no = { ...wait, state: 'no', reason: 'ยอดไม่ตรง' }, ok = { ...wait, state: 'ok' }
  const stage = (...a) => { const s = P.payStage(rent(...a), NOW); return [s.stage, s.top, s.slip, s.waiting.length, s.rejected?.reason ?? null] }
  t.test('หน้าลูกค้า: ขั้นของการโอนเงิน', () => {
    t.eq(stage(), ['pay', true, { kind: 'book', amount: 1000 }, 0, null])
    t.eq(stage({}, null), ['pay', true, null, 0, null], 'ฐานข้อมูลเดิม = ให้ส่งทาง LINE เหมือนเดิม')
    t.eq(stage({}, [wait]), ['wait', true, { kind: 'book', amount: 1000 }, 1, null])
    t.eq(stage({}, [no]), ['pay', true, { kind: 'book', amount: 1000 }, 0, 'ยอดไม่ตรง'])
    t.eq(stage({}, [wait, no]), ['wait', true, { kind: 'book', amount: 1000 }, 1, null], 'ส่งใหม่แล้ว = ไม่ขึ้นคำเตือนใบเก่า')
    t.eq(stage({ hold_until: iso(-1) }), ['late', true, { kind: 'book', amount: 1000 }, 0, null], 'เลยเวลาเก็บคิว คนที่โอนไปแล้วยังแนบได้')
    t.eq(stage({ hold_until: iso(-1) }, null)[0], 'none')
    t.eq(stage({ status: 'booked', paid: 1000, due: 1000 }, [ok]), ['pay', false, { kind: 'rest', amount: 4000 }, 0, null])
    t.eq(stage({ status: 'booked', paid: 1000, due: 1000, start_at: iso(20) }, [ok]), ['pay', true, { kind: 'rest', amount: 4000 }, 0, null])
    t.eq(stage({ status: 'booked', paid: 2000, due: 0, held: 3000 }, [ok])[0], 'none')
    t.eq(stage({ status: 'done', paid: 2000, due: 500, held: 0 }), ['pay', true, { kind: 'rest', amount: 500 }, 0, null], 'ยอดค้างหลังคืนรถ')
    const bad = { ...no, reason: 'รูปไม่ชัด' }
    t.eq(stage({ status: 'booked', paid: 1000, due: 1000 }, [bad]), ['pay', false, { kind: 'rest', amount: 4000 }, 0, null], 'รับเงินจองทางอื่นแล้ว สลิปเงินจองที่ไม่ผ่านไม่ต้องเตือน')
    t.eq(stage({ status: 'booked', paid: 1000, due: 1000 }, [{ ...bad, kind: 'rest' }])[4], 'รูปไม่ชัด')
    t.eq(stage({ paid: 400, due: 1600 }, [bad])[4], 'รูปไม่ชัด', 'รับเงินจองมาบางส่วน ยังขอที่เหลืออยู่')
    const over = P.headline(rent({ hold_until: iso(-1) }, [wait]), NOW); t.eq([over.title, over.tone, over.lines[0].includes('เลยเวลาเก็บคิวรถ')], ['รอร้านตรวจสลิป', 'warn', true])
    t.eq([P.headline(rent({}, [wait]), NOW).title, P.headline(rent({}, [no]), NOW).title], ['รอร้านตรวจสลิป', 'รอโอนเงินจอง'])
    t.eq(L.parseMyCar({ state: 'ok', slips: [null, { state: 'x', amount: 'y', kind: 1 }] }).rent.slips, Array(2).fill({ at: '', kind: 'rest', amount: 0, state: 'wait', reason: '' }))
    t.eq(L.parseMyCar({ state: 'ok' }).rent.slips, null)
  })

  const D = await t.load('components/cars/kit/SlipDialog.tsx'), M = await t.load('components/cars/detail/MoneyBlocks.tsx'), G = await t.load('components/cars/detail/logic.ts'), H = await t.load('components/cars/home/homeModel.ts'), T = await t.load('components/cars/detail/lineText.ts')
  t.test('ร้านตรวจสลิป: แบ่งเงินก้อนเดียวเป็นค่าเช่าและเงินประกัน', () => {
    const r = { status: 'booked', due: 1000, paid: 1000, held: 0, deposit: 3000 }
    for (const [over, amount, want] of [[{}, 4000, [1000, 3000]], [{}, 1000, [1000, 0]], [{}, 500, [500, 0]], [{}, 9000, [1000, 3000]], [{}, 0, [1000, 3000]], [{ held: 3000 }, 1000, [1000, 0]], [{ due: 0 }, 3000, [0, 3000]], [{ status: 'done', due: 500 }, 500, [500, 0]], [{ due: -200 }, 100, [0, 100]], [{ status: 'cancelled', due: 0 }, 1000, [0, 0]], [{ due: 0.1, deposit: 0.2 }, 0.3, [0.1, 0.2]]]) {
      const g = D.splitSlip({ ...r, ...over }, amount); t.eq([g.rent, g.deposit], want, JSON.stringify([over, amount]))
    }
    const slip = { at: iso(-2) }, pay = (o = {}) => ({ kind: 'rent', created_at: iso(-1), void_at: null, ...o })
    t.eq([[], [pay()], [pay({ void_at: iso(0) })], [pay({ created_at: iso(-3) })], [pay({ created_at: iso(-30) })], [pay({ kind: 'refund' })]].map(payments => D.canClose({ ...r, payments }, slip)), [false, true, false, true, false, false])
    t.eq(D.canClose({ ...r, due: 0, held: 3000, payments: [] }, slip), true)
  })
  t.test('หลังร้าน: เห็นสลิปที่รอตรวจทุกจุด และไม่ซ้ำกับรายการเงิน', () => {
    const s = (id, state, h) => ({ id, state, at: iso(h), path: `pay/${id}`, amount: 1000, kind: 'book', reason: '', by_name: '', done_at: null, dup: null })
    const r = { id: 'a', code: 'CR1', status: 'hold', due: 2000, paid: 0, held: 0, deposit: 3000, start_at: iso(48), end_at: iso(96), hold_until: iso(5), contracts: [], payments: [], contract_ok: false }
    t.eq([G.nextStep(r, NOW).act, G.nextStep({ ...r, slips: [] }, NOW).act], ['pay', 'pay'])
    const two = { ...r, slip: 2, slips: [s('new', 'wait', -1), s('old', 'wait', -2), s('no', 'no', -3)] }
    t.eq([G.nextStep(two, NOW).act, G.nextStep({ ...two, status: 'out', end_at: iso(-1) }, NOW).act, G.nextStep({ ...two, status: 'cancelled' }, NOW).act], ['slip', 'handover', 'slip'])
    t.ok(G.nextStep(two, NOW).text.includes('฿1,000'))
    t.eq(H.todoList([{ ...r, slip: 0 }], NOW).map(x => x.kind), ['hold']); t.eq(H.todoList([two], NOW).map(x => [x.kind, x.more.length]), [['slip', 1]])
    const p = (path, void_at = null) => ({ slip: path, void_at })
    t.eq(M.looseSlips({ slips: [s('a', 'wait', 0), s('b', 'ok', 0), s('c', 'ok', 0), s('d', 'ok', 0), s('e', 'no', 0)], payments: [p('pay/b'), p('pay/c', iso(0))] }).map(x => x.id), ['a', 'c', 'd', 'e'])
    t.eq(M.looseSlips({ payments: [] }), [])
  })
}
