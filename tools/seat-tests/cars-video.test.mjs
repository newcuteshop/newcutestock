// ===== ร้านเช่ารถ: ส่งวิดีโอรอบคันเป็นท่อน ต่อจากที่ค้างได้ (เซิร์ฟเวอร์จำลองในหน่วยความจำ ไม่แตะเน็ต) =====
// วิธีรัน:  node tools/seat-tests/run.mjs cars-video
import path from 'node:path'
import { registerHooks } from 'node:module'
import { pathToFileURL } from 'node:url'
import { installTsxHooks } from './lib/tsx-hooks.mjs'
import { mountHook } from './lib/hook-harness.mjs'

const js = code => ({ url: 'data:text/javascript,' + encodeURIComponent(code), format: 'module', shortCircuit: true })
export default async function (t) {
  installTsxHooks()
  registerHooks({ resolve: (s, ctx, next) => (!/\?video$/.test(ctx.parentURL ?? '') ? next(s, ctx) : s === '@/lib/supabase/client' ? js('export const createClient=()=>globalThis.__video')
    : s === 'react' ? next(pathToFileURL(path.join(t.repo, 'tools/seat-tests/lib/hook-harness.mjs')).href, ctx) : s === 'next/navigation' ? js('export const useRouter=()=>globalThis.__router') : next(s, ctx)) })
  const V = await import(pathToFileURL(path.join(t.repo, 'lib/carsVideo.ts')).href + '?video') // ชุดของไฟล์นี้เอง: ชุดทดสอบอื่นโหลดด้วยตัวปลอมคนละตัว
  const MB = 1024 * 1024, ID = '11111111-2222-4333-8444-555555555555'
  const clip = (mb, type = 'video/mp4;codecs=avc1') => new Blob([new Uint8Array(mb * MB).map((_, i) => i % 251)], { type })

  /** เซิร์ฟเวอร์ TUS จำลอง ; plan(ครั้งที่, method) → สิ่งที่ผิดปกติในครั้งนั้น */
  function server(plan = () => null, { room = true } = {}) {
    const s = { calls: [], bytes: [], size: 0, id: 0, gone: false, waits: [], tokens: [], done: false }
    const reply = (status, h = {}, text = '') => ({ status, header: n => h[n] ?? null, text })
    s.http = async (method, url, headers, body, onSent, signal) => {
      s.calls.push(method)
      if (signal.aborted) return reply(0)
      const p = plan(s.calls.length, method, s)
      if (p?.before) return p.before(reply)
      if (method === 'POST') {
        s.size = Number(headers['Upload-Length']); s.meta = Object.fromEntries(headers['Upload-Metadata'].split(',').map(x => { const [k, v] = x.split(' '); return [k, atob(v)] }))
        s.bytes = []; s.id++; s.gone = false
        return reply(201, { Location: `http://inner:5000/storage/v1/upload/resumable/id${s.id}` })
      }
      if (url !== `https://x.test/storage/v1/upload/resumable/id${s.id}` || s.gone) return reply(404)
      if (method === 'HEAD') return reply(200, { 'Upload-Offset': String(s.bytes.length) })
      if (Number(headers['Upload-Offset']) !== s.bytes.length) return reply(409, {}, 'Upload-Offset conflict')
      const b = new Uint8Array(await body.arrayBuffer()), keep = p?.cut ?? b.length
      s.bytes = s.bytes.concat([...b.slice(0, keep)])
      onSent(keep)
      if (p?.cut !== undefined || p?.lost) return reply(0)
      return reply(204, { 'Upload-Offset': String(s.bytes.length) })
    }
    s.deps = { http: s.http, base: 'https://x.test/storage/v1/upload/resumable', key: 'k', token: async fresh => { s.tokens.push(fresh); return 'tok' }, room: async () => room, wait: async ms => { s.waits.push(ms) } }
    return s
  }
  const go = async (s, mb = 1, job = V.videoJob(ID, clip(mb)), stop = new AbortController()) => {
    const seen = []
    let error = ''
    try { await V.sendVideo(job, n => seen.push(n), stop.signal, s.deps) } catch (e) { error = e.name === 'AbortError' ? 'ยกเลิก' : e.message }
    return { error, seen, job }
  }
  const same = async (s, job) => { const a = new Uint8Array(await job.blob.arrayBuffer()); return a.length === s.bytes.length && a.every((x, i) => x === s.bytes[i]) }

  t.test('ชื่อไฟล์: อยู่ใต้ใบเช่า เป็นอังกฤษล้วน นามสกุลตรงชนิด', () => {
    for (const [type, ext] of [['video/mp4;codecs=avc1.640028', 'mp4'], ['video/webm;codecs=vp8', 'webm'], ['video/quicktime', 'mov'], ['', 'mp4']]) {
      const j = V.videoJob(ID.toUpperCase(), new Blob(['x'], { type }))
      t.ok(new RegExp(`^rent/${ID}/[0-9a-f-]{36}\\.${ext}$`).test(j.path), j.path)
      t.ok(['video/mp4', 'video/webm', 'video/quicktime'].includes(j.type), j.type)
    }
  })
  t.test('ส่งปกติ: ท่อนละ 6 MB ครบทุกไบต์ บอกความคืบหน้า', async () => {
    const s = server(), { error, seen, job } = await go(s, 13)
    t.eq([error, s.calls, s.size, seen.at(-1)], ['', ['POST', 'PATCH', 'PATCH', 'PATCH'], 13 * MB, 13 * MB])
    t.eq(s.meta, { bucketName: 'car-video', objectName: job.path, contentType: 'video/mp4', cacheControl: '31536000' })
    t.ok(await same(s, job))
  })
  t.test('เน็ตหลุดกลางท่อน: ถามเซิร์ฟเวอร์ก่อน แล้วส่งต่อจากจุดที่ได้จริง ไม่เริ่มใหม่', async () => {
    const s = server((n, m) => (n === 3 && m === 'PATCH' ? { cut: 1234 } : null)), { error, job } = await go(s, 13)
    t.eq([error, s.calls, s.id], ['', ['POST', 'PATCH', 'PATCH', 'HEAD', 'PATCH', 'PATCH'], 1])
    t.ok(await same(s, job))
  })
  t.test('คำตอบของท่อนสุดท้ายหาย: ไม่ส่งซ้ำ รู้ว่าครบแล้ว', async () => {
    const s = server((n, m) => (m === 'PATCH' ? { lost: true } : null)), { error, seen } = await go(s, 1)
    t.eq([error, s.calls, seen.at(-1)], ['', ['POST', 'PATCH', 'HEAD'], MB])
  })
  t.test('จุดค้างหมดอายุ: เริ่มใหม่เองได้ ; บัตรผ่านหมดอายุ (ตอบ 400): ขอใหม่ครั้งเดียว', async () => {
    const a = server((n, m, s) => { if (n === 2) { s.gone = true } return null }), x = await go(a, 1)
    t.eq([x.error, a.id], ['', 2]); t.ok(await same(a, x.job))
    const b = server(n => (n === 2 ? { before: r => r(400, {}, '{"statusCode":"403","message":"jwt expired"}') } : null)), y = await go(b, 1)
    t.eq([y.error, b.tokens], ['', [false, false, true, false]]); t.ok(await same(b, y.job))
  })
  t.test('ส่งไม่ได้: ข้อความไทยบอกทางแก้ และกดส่งต่อใช้ของเดิม', async () => {
    const say = async (status, text, o) => (await go(server(() => ({ before: r => r(status, {}, text) }), o))).error
    t.ok((await say(400, '{"message":"Bucket not found"}')).includes('ยังไม่เปิดใช้'))
    t.ok((await say(413, 'The object exceeded the maximum allowed size')).includes('ใหญ่เกิน'))
    t.ok((await say(415, 'mime type x is not supported')).includes('ไม่ใช่วิดีโอ'))
    t.eq(await say(403, 'new row violates row-level security policy', { room: false }), V.VIDEO_FULL)
    t.ok((await say(403, 'new row violates row-level security policy')).includes('แจ้งผู้จัดการ'))
    let on = false
    const s = server(n => (n > 2 && !on ? { before: r => r(0) } : null)), a = await go(s, 13)
    t.eq([a.error, s.waits.length, s.bytes.length], [V.VIDEO_WEAK, 8, 6 * MB], 'ลองซ้ำพอประมาณแล้วบอก')
    on = true
    const b = await go(s, 13, a.job)
    t.eq([b.error, s.id], ['', 1]); t.ok(await same(s, a.job), 'กดส่งต่อ = ต่อจากเดิม')
  })
  t.test('หลุดหลายครั้งแต่ยังเดินหน้า: ไม่ยอมแพ้ ; เอาคลิปออก: หยุดทันที', async () => {
    let k = 0
    const s = server((n, m) => (m === 'PATCH' && ++k % 2 ? { cut: 700_000 } : null)), a = await go(s, 30)
    t.eq(a.error, ''); t.ok(await same(s, a.job))
    const stop = new AbortController(), c = server((n, m) => { if (m === 'PATCH') stop.abort(); return m === 'PATCH' ? { cut: 1 } : null })
    t.eq([(await go(c, 13, undefined, stop)).error, c.calls], ['ยกเลิก', ['POST', 'PATCH']])
  })
  t.test('ลิงก์ดูวิดีโอ: จำไว้ใช้ซ้ำ ; ไฟล์ถูกลบ = ว่าง ; เน็ตหลุด = ไม่มีคำตอบ ลองใหม่ได้ ; ลบทีละ 50', async () => {
    let asks = 0, mode = 'ok'
    const gone = []
    globalThis.__video = { storage: { from: b => ({
      createSignedUrls: async list => { t.eq(b, 'car-video'); asks++; if (mode === 'net') throw new Error('x'); return { data: list.map(p => (p.includes('gone') ? { path: p, error: 'none', signedUrl: null } : { path: p, error: null, signedUrl: 'https://f/' + p })) } },
      remove: async list => { if (gone.length >= 100) return { data: null, error: { message: 'x' } }; gone.push(...list); return { data: list.map(name => ({ name })), error: null } },
    }) } }
    t.eq(await V.carVideoUrls(['a', 'gone1', 'a']), { a: 'https://f/a', gone1: '' })
    t.eq([await V.carVideoUrls(['a']), asks], [{ a: 'https://f/a' }, 1])
    mode = 'net'; t.eq(await V.carVideoUrls(['a', 'b']), { a: 'https://f/a' }); mode = 'ok'; t.eq(await V.carVideoUrls(['b']), { b: 'https://f/b' })
    t.eq(await V.removeCarVideos(Array.from({ length: 120 }, (_, i) => `f${i}`)), 100, 'บอกจำนวนที่ลบได้จริง')
    delete globalThis.__video
  })
  // ประวัติจำลอง: รายการ + ตำแหน่งปัจจุบัน ; back() แจ้ง popstate เหมือนเบราว์เซอร์
  function fakeHistory(start = ['/list', '/job']) {
    const on = new Set(), h = { list: start.map(url => ({ url, state: { __NA: true } })), at: start.length - 1 }
    const cur = () => h.list[h.at]
    globalThis.window = {
      history: {
        get state() { return cur().state },
        pushState(state, _, url) { h.list = h.list.slice(0, h.at + 1); h.list.push({ url: url ?? cur().url, state: { ...state, __NA: true } }); h.at++ },
        replaceState(state, _, url) { h.list[h.at] = { url: url?.startsWith('?') ? cur().url.split('?')[0] + url : url ?? cur().url, state: { ...state, __NA: true } } },
        back() { if (h.at > 0) { h.at--; [...on].forEach(f => f()) } },
      },
      location: { get pathname() { return cur().url.split('?')[0] }, get href() { return cur().url } },
      addEventListener: (k, f) => k === 'popstate' && on.add(f), removeEventListener: (k, f) => on.delete(f),
    }
    h.back = () => window.history.back(); h.url = () => cur().url; h.listeners = on
    return h
  }
  t.test('ปุ่มย้อนกลับของมือถือ: กล้องก่อน แล้วค่อยถามเรื่องคลิปที่ค้าง ไม่มีอะไรค้าง = ออกในครั้งเดียว', async () => {
    const was = globalThis.window, B = await import(pathToFileURL(path.join(t.repo, 'components/cars/kit/useBackLayer.ts')).href + '?video')
    try {
      const log = [], h = fakeHistory(), page = p => { B.useBackLayer(p.cam, () => log.push('กล้อง'), true); B.useBackLayer(p.clip, () => log.push('ถาม')) }
      let m = mountHook(page, { cam: false, clip: false })
      h.back(); t.eq([h.url(), log], ['/list', []], 'ไม่มีอะไรค้าง'); m.unmount(); t.eq(h.listeners.size, 0)
      Object.assign(h, fakeHistory()); m = mountHook(page, { cam: false, clip: false })
      const g = h, n = () => g.list?.length
      m.update({ cam: true, clip: false }); m.update({ cam: true, clip: true }) // ถ่ายครบเวลา: คลิปเข้าคิว กล้องยังเปิด
      window.history.back(); t.eq([window.location.pathname, log.splice(0)], ['/job', ['กล้อง']])
      m.update({ cam: false, clip: true }); window.history.back(); window.history.back()
      t.eq([window.location.pathname, log.splice(0)], ['/job', ['ถาม', 'ถาม']], 'กดซ้ำก็ยังอยู่หน้าเดิม')
      B.setPageUrl('?done=out'); window.history.back(); t.eq([window.location.href, log.splice(0)], ['/job?done=out', ['ถาม']], 'ที่อยู่ใหม่ยังอยู่')
      m.update({ cam: false, clip: false }); window.history.back(); t.eq([window.location.pathname, log], ['/list', []], 'ส่งครบแล้ว กดครั้งเดียวออกจริง')
      m.unmount()
    } finally { globalThis.window = was }
  })
  t.test('บันทึกแล้วไปหน้าอื่น: ปัดกลับไม่เจอฟอร์มเดิม ; โหลดใหม่ระหว่างกล่องเปิดอยู่ กดกลับยังปิดแค่กล่อง', async () => {
    const was = globalThis.window, B = await import(pathToFileURL(path.join(t.repo, 'components/cars/kit/useBackLayer.ts')).href + '?video')
    try {
      const h = fakeHistory(['/list', '/new']), go = [], m = mountHook(p => B.useBackLayer(p.on, () => go.push('ถาม')), { on: true }), wait = () => new Promise(r => setTimeout(r, 5))
      t.eq([h.list.length, h.at], [3, 2], 'มีรายการค้ำไว้ 1 รายการ')
      B.dropPage(() => { go.push('ไป'); window.history.replaceState(null, '', '/saved') })
      t.eq(go, [], 'รอให้ย้อนจบก่อน'); await wait()
      t.eq([go.splice(0), h.url(), h.at], [['ไป'], '/saved', 1]); h.back(); t.eq(h.url(), '/list')
      m.unmount(); t.eq(h.listeners.size, 0)
      B.dropPage(() => go.push('ตรง')); t.eq(go.splice(0), ['ตรง'], 'ไม่มีรายการค้ำ = ไปเลย')

      const k = fakeHistory(['/list', '/job']), n = mountHook(p => B.useBackLayer(p.on, () => go.push('ปิด')), { on: true })
      window.history.replaceState(null, '', '/job') // router.refresh() เขียนประวัติทับ
      B.syncPage(); k.back()
      t.eq([k.url(), go.splice(0)], ['/job', ['ปิด']]); n.unmount()
    } finally { globalThis.window = was }
  })
  t.test('โหลดเมนูใหม่: รอจนไม่มีคลิปค้าง แล้วโหลดครั้งเดียว', async () => {
    const B = await import(pathToFileURL(path.join(t.repo, 'components/cars/kit/useBackLayer.ts')).href + '?video'); let n = 0
    globalThis.__router = { refresh: () => { n++ } }
    const m = mountHook(p => B.useLateRefresh(p.busy), { busy: true })
    m.result(); m.result(); t.eq(n, 0); m.update({ busy: false }); t.eq(n, 1); m.update({ busy: true }); m.update({ busy: false }); t.eq(n, 1); m.result(); t.eq(n, 2)
    m.unmount(); delete globalThis.__router
  })
  t.test('แนบคลิปแล้ว: เติมเฉพาะวิดีโอ ฟอร์มที่เปิดค้างยังรู้ว่ามีคนแก้ไปก่อน', async () => {
    const { withVideos } = await t.load('components/cars/kit/useVideoQueue.ts'), a = { updated_at: '1', charges: [], out_info: { odo: 1, videos: [{ path: 'a' }] }, in_info: null }
    t.eq(withVideos(a, { updated_at: '2', charges: [1], out_info: { odo: 9, videos: [{ path: 'a' }, { path: 'b' }] }, in_info: { videos: [{ path: 'c' }] } }), { ...a, out_info: { odo: 1, videos: [{ path: 'a' }, { path: 'b' }] } })
    t.eq(withVideos(a, { ...a, out_info: { odo: 1 } }), a, 'คำตอบเก่ามาทีหลัง ไม่ลบคลิปที่เห็นอยู่')
  })
  t.test('ข้อสัญญาเรื่องค่ารอย: ชุดเก่าได้ข้อความใหม่ครั้งเดียว ลบเองแล้วไม่กลับมา ; ไม่มีข้อความนี้ = ยังไม่ถือว่าตกลง', async () => {
    const C = await t.load('lib/carsContract.ts'), L = await t.load('lib/cars.ts'), D = await t.load('components/cars/docs/contractData.ts')
    const now = C.DEFAULT_CAR_CLAUSES, old = now.map(c => ({ ...c, body: c.body.replace('\n{{scratch_rule}}', '').replace('รูปถ่ายและวิดีโอรอบคัน', 'รูปถ่าย').replace('รูปและวิดีโอตอนรับและคืนรถ', 'รูปรับและคืนรถ') }))
    t.ok(old.every(c => !/วิดีโอ|scratch_rule/.test(c.body)))
    t.eq(C.freshClauses(old), now.map(c => ({ title: c.title, body: c.body })), 'ชุดเก่าที่ไม่เคยแก้ = เท่าชุดปัจจุบัน')
    const at = now.findIndex(c => c.body.includes('{{scratch_rule}}')), edit = f => now.map((c, i) => ({ title: c.title, body: i === at ? f(c.body) : c.body }))
    for (const f of [b => b.replace('\n{{scratch_rule}}', ''), b => b.replace('มาเทียบได้', 'มาเทียบได้ ภายใน 7 วัน')]) t.eq(C.freshClauses(edit(f)), edit(f), 'บันทึกหลังได้ชุดใหม่ = ตามที่ร้านบันทึก')
    const boot = clauses => L.parseCarBoot({ now: '2026-12-26T05:00:00Z', today: '2026-12-26', manager: true, me: 'ก', settings: { scratch_fee: 500, clauses }, cars: [{ id: '1', plate: '1กข 1', brand: 'ก', model: 'ข', fuel: 'ev', gear: 'auto', color: '', seats: 5, odo: 1000, deposit: 0, rates: [], photos: [], status: 'ready' }] })
    const r = { id: 'r', code: 'CR', car_id: '1', name: 'ก', start_at: '2026-12-26T05:00:00Z', end_at: '2026-12-28T05:00:00Z', days: 2, day_price: 1000, total: 2000, discount: 0, extras: [], charges: [], paid: 0, due: 2000, deposit: 0, held: 0, km_per_day: 300, over_km_fee: 5, late_fee_hour: 200, deductible: 0, drivers: [], payments: [], contracts: [], pickup_place: '', return_place: '', out_info: null, in_info: null, logs: [], customer: { id: 'c', kind: 'person', name: 'ก', id_no: '', phone: '', line: '', address: '', contact_name: '', license_no: '', license_kind: '', license_day: null, license_exp: null, black_reason: '' } }
    const fee = (clauses, s = {}) => { const b = boot(clauses), snap = D.makeDocSnap(r, b.cars[0], { ...b.settings, ...s }); return [snap.terms.scratch_fee, snap.clauses.filter(c => c.body.includes(L.scratchRule(500))).length] }
    t.eq([fee([]), fee(old), fee(edit(b => b.replace('\n{{scratch_rule}}', ''))), fee(now.filter((_, i) => i !== at)), fee([], { scratch_fee: 0 })], [[500, 1], [500, 1], [0, 0], [0, 0], [0, 0]])
  })
  t.test('เลือกจากเครื่อง: ย่อไม่ได้แต่เล็กพอ = ส่งไฟล์เดิม ; ใหญ่หรือไม่ใช่วิดีโอ = บอก', async () => {
    const stop = new AbortController(), pick = async f => { try { const r = await V.prepareVideo(f, () => {}, stop.signal); return r.blob === f ? 'ไฟล์เดิม' : 'ย่อ' } catch (e) { return e.message } }
    t.eq(await pick(new Blob(['x'], { type: 'image/png' })), 'ไฟล์นี้ไม่ใช่วิดีโอ เลือกใหม่')
    t.eq(await pick(clip(1)), 'ไฟล์เดิม')
    t.ok((await pick(new Blob([new Uint8Array(49 * MB)], { type: 'video/mp4' }))).startsWith('เปิดไฟล์นี้ไม่ได้'))
    t.eq([V.clock(0), V.clock(65.4), V.clock(600)], ['0:00', '1:05', '10:00'])
    for (const n of ['NotAllowedError', 'NotFoundError', 'NotReadableError', 'x']) t.ok(/[ก-๙]/.test(V.cameraError({ name: n })), n)
    t.eq(V.recordKind(), '', 'ไม่มีกล้องในเครื่อง = ไม่โชว์ปุ่มถ่าย')
  })
}
