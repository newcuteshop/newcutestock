// ===== ร้านตารางงานของฉัน: ทางเข้าจาก widget (23/12/2569) =====
// middleware (/day ต่ออายุคุกกี้, /.well-known, ชื่อเว็บเฉพาะงาน) · ?next= ของหน้าเข้าสู่ระบบ · หน้า /day · POST /api/day
// · ลิงก์เชื่อม /api/mcp/agenda/<โทเคน> · จำเครื่องนี้/ยกเลิก (server action) — ฐานข้อมูลและเน็ตเป็นของปลอมทั้งหมด
import path from 'node:path'
import { registerHooks } from 'node:module'
import { pathToFileURL } from 'node:url'
import { installTsxHooks } from './lib/tsx-hooks.mjs'
import { installHookHarness, mountHook, withDom } from './lib/hook-harness.mjs'

const DEV = 'd_' + 'a1'.repeat(32)
const DEV2 = 'd_' + 'b2'.repeat(32)
const WID = 'w_' + 'c3'.repeat(32)
const ID1 = '11111111-1111-4111-8111-111111111111'
const ID2 = '22222222-2222-4222-8222-222222222222'
const REQ = '33333333-3333-4333-8333-333333333333'
const ORIGIN = 'https://newcutestock.vercel.app'
const BAD_TOKEN = { code: '28000', message: 'เครื่องนี้หรือลิงก์นี้ใช้ไม่ได้แล้ว เข้าสู่ระบบแล้วเชื่อมใหม่' }
const NO_PERM = { code: '42501', message: 'ไม่มีสิทธิ์ใช้ตารางงาน' }
const MISSING = { code: 'PGRST202', message: 'Could not find the function public.agd_list in the schema cache' }
const DOWN = { message: 'TypeError: fetch failed' }
const WED = '/wedding/bookings/44444444-4444-4444-8444-444444444444' // หน้างาน b.oncloud ที่กดเปิดจากตารางงาน

const job = (over = {}) => ({
  id: ID1, day: '2026-12-23', start: '10:00', end: '11:30', title: 'งานทดสอบ', note: '', place: 'ร้าน', color: 2,
  done: false, group: null, group_size: 1, updated_at: '2026-12-23T03:00:00+00:00', ...over,
})

/** ตัวเรียกฐานข้อมูลปลอม: จดทุกคำสั่ง ; replies[fn] = ข้อมูล | { error } | (args) => … */
function fakeDb(replies = {}) {
  const calls = []
  const db = async (fn, args) => {
    calls.push([fn, args])
    let r = fn in replies ? replies[fn] : fn === 'agd_ping' ? { name: null, kind: 'widget', today: '2026-12-23' } : []
    if (typeof r === 'function') r = r(args)
    return r && typeof r === 'object' && 'error' in r ? { data: null, error: r.error } : { data: r, error: null }
  }
  return { db, calls }
}
const free = async () => false

// ของปลอมสำหรับไฟล์ที่ใช้ของ Next.js / session — แทนเฉพาะเมื่อผู้เรียกเป็น 2 ไฟล์นี้ (ชุดทดสอบอื่นในรอบเดียวกันไม่โดน)
const fake = (globalThis.__agendaEntryFake = {})
const STUBS = {
  'next/headers': 'const f=globalThis.__agendaEntryFake;export const cookies=()=>f.cookies;export const headers=()=>f.headers',
  '@/components/agenda/AgendaApp': 'export default function AgendaApp(){return null}',
  '@/components/agenda/OwnerSwitch': 'export default function OwnerSwitch(){return null}',
  '@/components/agenda/DayDoor': 'export default function DayDoor(){return null}',
  '@/lib/supabase/server': 'export const createClient=()=>globalThis.__agendaEntryFake.supabase',
  '@/lib/auth/permissions': 'export const getSession=async()=>globalThis.__agendaEntryFake.session;export const isAgendaStaff=s=>!!s&&s.can===true',
}

export default async function (t) {
  installTsxHooks()
  installHookHarness()
  registerHooks({
    resolve(specifier, context, next) {
      const from = context.parentURL ?? ''
      if (specifier in STUBS && (from.endsWith('/app/day/page.tsx') || from.endsWith('/connect/actions.ts'))) {
        return { url: 'data:text/javascript,' + encodeURIComponent(STUBS[specifier]), format: 'module', shortCircuit: true }
      }
      if (specifier.endsWith('.css') && from.includes('/DayDoor.tsx')) return { url: 'data:text/javascript,', format: 'module', shortCircuit: true }
      if (specifier === '@/lib/agendaClient' && /\/(DayDoor|OwnerSwitch)\.tsx\?harness$/.test(from)) {
        return { url: 'data:text/javascript,' + encodeURIComponent('export const openDay=k=>globalThis.__agendaEntryFake.open(k);export const checkDay=k=>globalThis.__agendaEntryFake.check(k)'), format: 'module', shortCircuit: true }
      }
      if (specifier === 'next/server') return next(pathToFileURL(path.join(t.repo, 'node_modules/next/server.js')).href, context)
      return next(specifier, context)
    },
  })
  const A = await t.load('lib/agenda.ts')
  const EG = await t.load('lib/auth/entry-gate.ts')
  const C = await t.load('lib/agendaClient.ts')
  const S = await t.load('lib/agendaServer.ts')

  // ห้ามออกเน็ตจริงเด็ดขาด: fetch ปลอมตลอดชุดนี้ (แต่ละข้อใส่คำตอบเอง)
  async function withFetch(impl, fn) {
    const saved = { fetch: globalThis.fetch, url: process.env.NEXT_PUBLIC_SUPABASE_URL, anon: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY, key: process.env.SUPABASE_SERVICE_ROLE_KEY }
    globalThis.fetch = impl
    process.env.NEXT_PUBLIC_SUPABASE_URL = 'http://fake.test'
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = 'fake-anon'
    process.env.SUPABASE_SERVICE_ROLE_KEY = 'fake-service'
    try { return await fn() } finally {
      globalThis.fetch = saved.fetch
      for (const [k, v] of [['NEXT_PUBLIC_SUPABASE_URL', saved.url], ['NEXT_PUBLIC_SUPABASE_ANON_KEY', saved.anon], ['SUPABASE_SERVICE_ROLE_KEY', saved.key]]) {
        if (v === undefined) delete process.env[k]
        else process.env[k] = v
      }
    }
  }

  // -------------------------------------------------------------------------
  t.test('middleware: /day ไม่ต้อง login + ต่ออายุคุกกี้ · /.well-known = 404 · หน้าในระบบยังต้อง login', async () => {
    const { NextRequest } = await import(pathToFileURL(path.join(t.repo, 'node_modules/next/server.js')).href)
    const { middleware } = await t.load('middleware.ts')
    let net = 0
    await withFetch(async () => { net++; throw new Error('ห้ามออกเน็ต') }, async () => {
      const go = (p, cookie, host = 'newcutestock.vercel.app') =>
        middleware(new NextRequest(`https://${host}${p}`, { headers: { host, ...(cookie ? { cookie } : {}) } }))

      let r = await go('/day?d=2026-12-23&add=1', `nc_day=${DEV}`)
      t.eq([r.status, r.headers.get('location'), r.headers.get('x-middleware-next')], [200, null, '1'], '/day ปล่อยผ่าน')
      const set = r.headers.get('set-cookie') ?? ''
      t.ok(set.startsWith(`nc_day=${DEV};`), 'ต่ออายุคุกกี้เดิม')
      for (const part of ['Path=/', 'Max-Age=34560000', 'HttpOnly', 'SameSite=lax']) t.ok(set.toLowerCase().includes(part.toLowerCase()), `คุกกี้มี ${part}`)

      r = await go('/day', `nc_day=${WID}`)
      t.ok((r.headers.get('set-cookie') ?? '').startsWith(`nc_day=${WID};`), 'เครื่องที่เข้าจาก widget: ต่ออายุเหมือนกัน')
      for (const [cookie, why] of [[null, 'ไม่มีคุกกี้'], ['nc_day=junk', 'คุกกี้ผิดรูปแบบ'], [`nc_day=x${WID}`, 'ค่าเกือบถูก']]) {
        r = await go('/day', cookie)
        t.eq([r.headers.get('location'), r.headers.get('set-cookie')], [null, null], `/day ${why} = ปล่อยผ่าน ไม่ตั้งคุกกี้ (หน้าตัดสินเอง)`)
      }

      for (const p of ['/.well-known/oauth-protected-resource', '/.well-known/oauth-authorization-server', `/.well-known/oauth-protected-resource/api/mcp/agenda/${WID}`]) {
        r = await go(p)
        t.eq([r.status, r.headers.get('location')], [404, null], `${p.slice(0, 45)} = 404 ไม่พาไป login`)
      }

      // มีคุกกี้เครื่องที่จำไว้ก็เข้าหน้าอื่นไม่ได้
      for (const p of ['/agenda', '/agenda/connect', '/agenda?d=2026-12-23&remember=1', WED, '/dashboard', '/select', '/days', '/daily', '/seating', '/wedding']) {
        for (const c of [WID, DEV]) r = await go(p, `nc_day=${c}`)
        // หน้าตารางงาน (/agenda) เข้าสู่ระบบแล้วกลับมาที่เดิม ; หน้าอื่นไม่ส่ง next
        const back = p === WED || /^\/agenda(\/connect)?(\?|$)/.test(p) ? `?next=${encodeURIComponent(p)}` : ''
        t.eq(r.headers.get('location'), `${ORIGIN}/login${back}`, `${p} ยังต้องเข้าสู่ระบบ`)
      }

      // ชื่อเว็บเฉพาะงานของแขก: เหมือนเดิมทุกอย่าง
      for (const p of ['/day', '/.well-known/x', '/agenda']) {
        r = await go(p, `nc_day=${DEV}`, 'maxbewwedding.vercel.app')
        t.eq([r.headers.get('location'), r.headers.get('set-cookie')], ['https://maxbewwedding.vercel.app/', null], `ชื่อเว็บงาน ${p} → พากลับหน้าหาโต๊ะ`)
      }
      r = await go('/t/abc', null, 'maxbewwedding.vercel.app')
      t.ok(/\/seat\/[0-9a-f]{32}\/t\/abc$/.test(r.headers.get('x-middleware-rewrite') ?? ''), 'ชื่อเว็บงาน /t/<โต๊ะ> ยัง rewrite')
    })
    t.eq(net, 0, 'ไม่ออกเน็ตเลย')
  })

  // -------------------------------------------------------------------------
  t.test('?next= ของหน้าเข้าสู่ระบบ: รับเฉพาะหน้าตารางงาน', () => {
    for (const ok of ['/agenda', '/agenda/connect', '/agenda?d=2026-12-23', '/agenda?d=2026-12-23&remember=1&add=1', WED]) t.eq(A.safeAgendaNext(ok), ok, `รับ ${ok}`)
    for (const bad of [
      '/wedding', '/wedding/bookings', '/wedding/bookings/', '/wedding/bookings/new', `${WED}/`, `${WED}?x=1`, `${WED}/print`, `${WED}\n`, `/${WED}`, `https://evil.com${WED}`, WED.toUpperCase(), `/agenda${WED}`,
      null, undefined, '', '/', '/select', '/dashboard', '/agendas', '/agenda/share', '/agenda/connect/x', '/agenda/connect?x=1', '/agenda/../dashboard', '//evil.com', '//agenda',
      'https://evil.com/agenda', 'javascript:alert(1)', '/agenda?u=https://evil.com', '/agenda#x', '/agenda?d=1\n', ' /agenda', '/agenda?' + 'a'.repeat(300), ['/agenda'],
    ]) t.eq(A.safeAgendaNext(bad), null, `ไม่รับ ${String(bad).slice(0, 40)}`)
    for (const [day, add, want] of [['2026-12-23', false, '/agenda?d=2026-12-23&remember=1'], ['2026-12-23', true, '/agenda?d=2026-12-23&remember=1&add=1']]) {
      const u = new URL(S.dayLoginUrl(day, add), ORIGIN)
      t.eq([u.pathname, A.safeAgendaNext(u.searchParams.get('next'))], ['/login', want], `ไป-กลับครบ (add=${add})`)
    }
    const login = t.readText('app/(auth)/login/page.tsx')
    t.ok(login.includes("safeAgendaNext(new URLSearchParams(window.location.search).get('next')) ?? '/select'"), 'หน้าเข้าสู่ระบบอ่าน ?next= ผ่าน safeAgendaNext ค่าเริ่มต้น /select')
  })

  // -------------------------------------------------------------------------
  t.test('หน้า /day: คุกกี้ไม่มี/ถูกยกเลิก → ประตู (DayDoor) · ฐานข้อมูลล่ม/ยังไม่รัน SQL ≠ โทเคนผิด', async () => {
    const { default: DayPage } = await t.load('app/day/page.tsx')
    const open = async (cookie, search, reply) => {
      const sent = []
      fake.cookies = { get: n => (n === 'nc_day' && cookie ? { value: cookie } : undefined) }
      return withFetch(async (url, init) => {
        sent.push([String(url), JSON.parse(init.body), init.headers instanceof Headers ? init.headers.get('authorization') : init.headers?.Authorization, init.cache])
        return reply()
      }, async () => {
        const el = await DayPage({ searchParams: search })
        return el.type.name === 'DayDoor' ? { door: el.props, to: el.props.loginUrl, sent } : { props: el.props, sent }
      })
    }
    const pg = (status, body) => () => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })

    let r = await open(null, { d: '2026-12-31', add: '1' }, pg(200, []))
    t.eq([r.to, r.sent.length], ['/login?next=%2Fagenda%3Fd%3D2026-12-31%26remember%3D1%26add%3D1', 0], 'ไม่มีคุกกี้ → ประตู โดยไม่ถามฐานข้อมูล')
    t.eq([r.door.day, r.door.add], ['2026-12-31', true], 'ประตูรู้วันและเพิ่มงาน')
    r = await open(DEV, { d: '2026-12-23', off: '1' }, pg(200, []))
    t.eq([!!r.door, r.sent.length], [true, 0], 'widget ถูกยกเลิก (off=1) → ประตูเสมอ แม้มีคุกกี้ของอันอื่น')
    r = await open('junk', { d: 'x' }, pg(200, []))
    t.ok(/^\/login\?next=%2Fagenda%3Fd%3D\d{4}-\d{2}-\d{2}%26remember%3D1$/.test(r.to), 'คุกกี้มั่ว + วันมั่ว → login วันนี้')
    r = await open(DEV, { d: '2026-12-23' }, pg(403, BAD_TOKEN))
    t.eq(r.to, '/login?next=%2Fagenda%3Fd%3D2026-12-23%26remember%3D1', 'โทเคนถูกยกเลิก → login')

    r = await open(DEV, { d: '2026-12-23', add: '1' }, pg(200, [job()]))
    t.eq([r.props.mode, r.props.initialDay, r.props.initialAdd, r.props.range], ['device', '2026-12-23', true, { from: '2026-11-29', to: '2027-01-02' }], 'เปิดได้: วัน/เพิ่มงาน/ช่วงเดือน')
    t.eq([r.props.initial.ok, r.props.initial.jobs?.length], [true, 1], 'ได้งานมาพร้อมหน้า')
    t.eq(r.sent.length, 1, 'ถามฐานข้อมูลครั้งเดียว')
    t.ok(r.sent[0][0].endsWith('/rest/v1/rpc/agd_list'), 'เรียก agd_list')
    t.eq(r.sent[0][1], { p_from: '2026-11-29', p_to: '2027-01-02', p_token: DEV }, 'ส่งโทเคนของเครื่อง')
    t.eq([r.sent[0][2], r.sent[0][3]], ['Bearer fake-service', 'no-store'], 'เรียกด้วย service role และไม่แคช')
    t.ok(!JSON.stringify(r.props).includes(DEV), 'โทเคนไม่หลุดไปหน้าเว็บ')

    r = await open(WID, { d: '2026-12-23' }, pg(200, [job()]))
    t.eq([r.to, r.props.mode, r.sent[0][1].p_token], [undefined, 'device', WID], 'เครื่องที่เข้าจาก widget: เห็นตารางงานเลย')
    r = await open(WID, { d: '2026-12-23' }, pg(403, BAD_TOKEN))
    t.ok(r.door && !r.props, 'widget ถูกยกเลิก → ประตู ไม่เห็นงาน')

    r = await open(DEV, {}, pg(404, MISSING))
    t.eq([r.to, r.props?.initial.missing], [undefined, true], 'ยังไม่รัน SQL → ให้หน้าบอกไฟล์ที่ต้องรัน')
    for (const [why, reply] of [
      ['เน็ตหลุด', () => { throw new TypeError('fetch failed') }],
      ['Supabase 500', () => new Response('<html>bad gateway</html>', { status: 502 })],
      ['คีย์เซิร์ฟเวอร์ผิด', pg(401, { code: 'PGRST301', message: 'JWSError JWSInvalidSignature' })],
      ['ยังไม่ให้สิทธิ์ service_role', pg(403, { code: '42501', message: 'permission denied for function agd_list' })],
      ['ฐานข้อมูลหมดเวลา', pg(500, { code: '57014', message: 'canceling statement due to statement timeout' })],
      ['เจ้าของไม่มีสิทธิ์ตารางงานแล้ว', pg(403, NO_PERM)],
    ]) {
      r = await open(DEV, { d: '2026-12-23' }, reply)
      t.eq([r.to, r.props?.initial.ok, r.props?.initial.signin], [undefined, false, undefined], `${why} → ไม่พาไป login`)
      t.ok(/[฀-๿]/.test(r.props?.initial.message ?? ''), `${why} → ข้อความไทย`)
    }
  })

  // -------------------------------------------------------------------------
  t.test('ตรวจคำสั่ง (parseAgendaOp)', () => {
    const P = S.parseAgendaOp
    const base = { title: 'ก', start: null, end: null, note: '', place: '', color: 0 }
    const save = (jobOver = {}, over = {}) => ({ op: 'save', req: REQ, job: { ...base, ...jobOver }, days: ['2026-12-23'], ...over })
    t.eq(P({ op: 'list', from: '2026-11-29', to: '2027-01-02', p_token: 'x' }), { ok: true, value: { op: 'list', from: '2026-11-29', to: '2027-01-02' } }, 'list (ช่องเกินถูกทิ้ง)')
    t.eq(P({ op: 'list', from: '1999-12-26', to: '2000-02-05' }).ok, true, 'ขอบปฏิทินปี 2000')
    t.eq(P(save({ title: '  ส่งของ ', start: '09:00', end: '01:00', extra: 1 })).value,
      { op: 'save', req: REQ, job: { ...base, title: 'ส่งของ', start: '09:00', end: '01:00' }, days: ['2026-12-23'] }, 'save (ตัดช่องว่าง เลิกวันถัดไปได้)')
    t.eq(P(save({}, { days: ['2026-12-25', '2026-12-23', '2026-12-25'] })).value.days, ['2026-12-25', '2026-12-23'], 'วันซ้ำตัดออก วันแรกคงเดิม')
    t.eq(P(save({ id: ID1, scope: 'group' }, { days: [] })).ok, true, 'แก้ทั้งชุด ไม่ต้องส่งวัน')
    t.eq(P(save({ title: '😀'.repeat(200) })).ok, true, 'อิโมจิ 200 ตัว = 200 ตัวอักษร')
    const was = { title: 'ก', note: '', place: '', color: 0, start_min: 540, end_min: null }
    t.eq(P(save({ id: ID1, was: { ...was, id: 'x', owner: 'y' } })).value.job.was, was, 'ค่าก่อนแก้: เอาเฉพาะช่องที่ใช้เทียบ')
    for (const bad of [[], 'x', { ...was, title: 5 }, { ...was, color: 9 }, { ...was, start_min: '540' }, { ...was, end_min: 1440 }]) {
      t.eq(P(save({ id: ID1, was: bad })).ok, false, 'ค่าก่อนแก้ผิดรูปแบบ')
    }
    t.eq(P(save({ was })).ok, false, 'งานใหม่ไม่มีค่าก่อนแก้')
    t.eq(P(save({ note: 'ก\u0000ข' })).value.job.note, 'กข', 'ตัดอักขระ NUL')
    for (const [body, why] of [
      [null, 'ว่าง'], [[], 'อาร์เรย์'], [{ op: 'drop' }, 'คำสั่งไม่รู้จัก'],
      [{ op: 'list', from: '2026-02-30', to: '2026-03-01' }, 'วันไม่มีจริง'], [{ op: 'list', from: '2026-01-02', to: '2026-01-01' }, 'ช่วงกลับหัว'],
      [{ op: 'list', from: '2026-01-01', to: '2026-12-31' }, 'ช่วงยาวเกิน'], [{ op: 'search', q: 5 }, 'คำค้นไม่ใช่ข้อความ'],
      [save({ title: '   ' }), 'ไม่มีชื่องาน'], [save({ title: 'ก'.repeat(201) }), 'ชื่อยาว'], [save({ note: 'ก'.repeat(4001) }), 'รายละเอียดยาว'],
      [save({ place: 'ก'.repeat(201) }), 'สถานที่ยาว'], [save({ start: '9:00' }), 'เวลาผิด'], [save({ end: '10:00' }), 'มีเวลาเลิกไม่มีเริ่ม'],
      [save({ start: '10:00', end: '10:00' }), 'เวลาเท่ากัน'], [save({ color: 6 }), 'สีเกิน'], [save({ color: '1' }), 'สีเป็นข้อความ'],
      [save({ id: 'x' }), 'id ผิด'], [save({ scope: 'all' }), 'scope ผิด'], [save({}, { req: 'x' }), 'req ผิด'], [save({}, { days: [] }), 'ไม่มีวัน'],
      [save({}, { days: Array(63).fill('2026-12-23') }), 'วันเกิน'], [save({}, { days: ['23/12/2026'] }), 'รูปแบบวันผิด'], [save({ scope: 'group' }, { days: [] }), 'งานใหม่ต้องมีวัน'],
      [{ op: 'done', id: ID1, done: 1 }, 'done ไม่ใช่ boolean'], [{ op: 'delete', id: ID1 }, 'ลบไม่บอกขอบเขต'], [{ op: 'restore', ids: [] }, 'กู้คืนว่าง'], [{ op: 'restore', ids: ['x'] }, 'กู้คืน id ผิด'],
    ]) {
      const r = P(body)
      t.ok(!r.ok && /[฀-๿]/.test(r.message), `ไม่รับ: ${why}`)
    }
  })

  // -------------------------------------------------------------------------
  t.test('POST /api/day: เฉพาะหน้าเราเอง + คุกกี้ของเครื่อง · สถานะ HTTP', async () => {
    const call = async (body, { headers = {}, replies = {}, limited = free, cookie = `x=1; nc_day=${DEV}` } = {}) => {
      const f = fakeDb(replies)
      const h = { 'content-type': 'application/json', host: 'newcutestock.vercel.app', 'sec-fetch-site': 'same-origin', ...(cookie ? { cookie } : {}), ...headers }
      for (const k of Object.keys(h)) if (h[k] === null) delete h[k]
      const res = await S.handleDayRequest(new Request(`${ORIGIN}/api/day`, { method: 'POST', headers: h, body: typeof body === 'string' ? body : JSON.stringify(body) }), f.db, limited)
      const text = await res.text()
      t.ok(!text.includes(DEV), 'คำตอบไม่มีโทเคน')
      t.eq(res.headers.get('cache-control'), 'no-store', 'ไม่แคช')
      return { status: res.status, body: JSON.parse(text), set: res.headers.get('set-cookie'), calls: f.calls }
    }
    const list = { op: 'list', from: '2026-12-01', to: '2026-12-31' }

    let r = await call(list, { replies: { agd_list: [job()] } })
    t.eq([r.status, r.body.ok, r.body.jobs[0].title, r.body.ids, r.set], [200, true, 'งานทดสอบ', [], null], 'list สำเร็จ')
    t.eq(r.calls, [['agd_list', { p_from: '2026-12-01', p_to: '2026-12-31', p_token: DEV }]], 'เรียกครั้งเดียว โทเคนมาจากคุกกี้')
    r = await call({ op: 'delete', id: ID1, scope: 'one' }, { replies: { agd_delete: [ID1] } })
    t.eq([r.status, r.body], [200, { ok: true, jobs: [], ids: [ID1] }], 'delete คืน ids')
    r = await call({ op: 'done', id: ID1, done: true }, { replies: { agd_done: job({ done: true }) } })
    t.eq([r.body.jobs.length, r.body.jobs[0].done], [1, true], 'done คืนงานเดียว')

    // มาจากเว็บอื่น / ไม่ใช่เบราว์เซอร์
    for (const [headers, want, why] of [
      [{ 'sec-fetch-site': 'cross-site' }, 403, 'เว็บอื่น'], [{ 'sec-fetch-site': 'same-site' }, 403, 'โดเมนย่อยอื่น'], [{ 'sec-fetch-site': 'none' }, 403, 'พิมพ์ที่อยู่เอง'],
      [{ 'sec-fetch-site': null }, 403, 'ไม่มีหัวบอกที่มา'], [{ 'sec-fetch-site': null, origin: 'https://evil.com' }, 403, 'Origin เว็บอื่น'],
      [{ 'sec-fetch-site': null, origin: 'null' }, 403, 'Origin null'], [{ 'sec-fetch-site': null, origin: ORIGIN }, 200, 'iOS เก่า Origin ตรง'],
      [{ origin: 'null' }, 200, 'Safari ส่ง Origin null แต่บอก same-origin'], [{ 'content-type': 'text/plain' }, 415, 'ไม่ใช่ JSON'],
    ]) {
      r = await call(list, { headers })
      t.eq(r.status, want, `${why} = ${want}`)
      if (want !== 200) t.eq(r.calls.length, 0, `${why} ไม่แตะฐานข้อมูล`)
    }
    r = await call(list, { cookie: `nc_day=${WID}`, replies: { agd_list: [job()] } })
    t.eq([r.status, r.calls[0][1].p_token], [200, WID], 'เครื่องที่เข้าจาก widget ใช้หน้านี้ได้เหมือนกัน')
    for (const cookie of [null, 'nc_day=x', `nc_day=${WID}0`, `xnc_day=${DEV}`]) {
      r = await call(list, { cookie })
      t.eq([r.status, r.body.signin, r.calls.length], [401, true, 0], 'ไม่มีคุกกี้ของเครื่อง = 401')
    }
    r = await call('{bad')
    t.eq(r.status, 400, 'JSON เสีย = 400')
    r = await call({ op: 'list', from: 'x', to: 'y' })
    t.eq([r.status, r.calls.length], [400, 0], 'ค่าผิด = 400 ไม่แตะฐานข้อมูล')
    r = await call({ op: 'search', q: 'ก'.repeat(11000) })
    t.eq([r.status, r.calls.length], [413, 0], 'เกิน 32 KB = 413')
    r = await call(list, { limited: async () => true })
    t.eq([r.status, r.calls.length], [429, 0], 'ถี่เกิน = 429')

    // ผลจากฐานข้อมูล
    r = await call(list, { replies: { agd_list: { error: BAD_TOKEN } } })
    t.eq([r.status, r.body.signin], [401, true], 'ถูกยกเลิก = 401 signin')
    t.ok(/^nc_day=; .*Max-Age=0/.test(r.set ?? ''), 'ถูกยกเลิก → ลบคุกกี้')
    for (const [error, status, why] of [[DOWN, 503, 'เน็ตหลุด'], [MISSING, 503, 'ยังไม่รัน SQL'], [NO_PERM, 403, 'ไม่มีสิทธิ์'], [{ code: 'P0001', message: 'ไม่พบงานนี้ (อาจถูกลบไปแล้ว)' }, 422, 'ฐานข้อมูลไม่รับ']]) {
      r = await call(list, { replies: { agd_list: { error } } })
      t.eq([r.status, r.body.signin, r.set], [status, undefined, null], `${why} = ${status} ไม่ใช่ signin ไม่ลบคุกกี้`)
      t.ok(/[฀-๿]/.test(r.body.message), `${why} ข้อความไทย`)
    }
    r = await call(list, { replies: { agd_list: 'แปลก' } })
    t.eq([r.status, r.body.ok], [502, false], 'ฐานข้อมูลตอบรูปแบบแปลก = ไม่บอกว่าสำเร็จ')
  })

  // -------------------------------------------------------------------------
  t.test('POST /api/day/open: แลกกุญแจของ widget เป็นคุกกี้ — เฉพาะหน้าเราเอง · ใช้ได้เฉพาะกุญแจที่ฐานข้อมูลรับ', async () => {
    const call = async (body, { headers = {}, replies = {}, limited = free } = {}) => {
      const f = fakeDb(replies)
      const h = { 'content-type': 'application/json', host: 'newcutestock.vercel.app', 'sec-fetch-site': 'same-origin', ...headers }
      for (const k of Object.keys(h)) if (h[k] === null) delete h[k]
      const res = await S.handleDayOpen(new Request(`${ORIGIN}/api/day/open`, { method: 'POST', headers: h, body: typeof body === 'string' ? body : JSON.stringify(body) }), f.db, limited)
      const text = await res.text()
      t.ok(!text.includes(WID), 'คำตอบไม่มีกุญแจ')
      t.eq(res.headers.get('cache-control'), 'no-store', 'ไม่แคช')
      return { status: res.status, body: JSON.parse(text), set: res.headers.get('set-cookie'), calls: f.calls }
    }
    let r = await call({ key: WID }, { replies: { agd_list: [job()] } })
    t.eq([r.status, r.body], [200, { ok: true }], 'ใช้ได้ — ไม่ส่งงานกลับมา')
    t.eq(r.calls.map(c => [c[0], c[1].p_token]), [['agd_list', WID]], 'ให้ฐานข้อมูลตัดสินกุญแจ')
    t.eq(r.set, `nc_day=${WID}; Path=/; Max-Age=34560000; HttpOnly; SameSite=Lax`, 'คุกกี้เหมือนเครื่องที่จำไว้')
    const env = process.env.NODE_ENV
    process.env.NODE_ENV = 'production'
    try { t.ok((await call({ key: WID })).set.endsWith('; Secure'), 'ของจริงส่งเฉพาะ https') } finally { if (env === undefined) delete process.env.NODE_ENV; else process.env.NODE_ENV = env }

    for (const [headers, want, why] of [
      [{ 'sec-fetch-site': 'cross-site' }, 403, 'เว็บอื่น'], [{ 'sec-fetch-site': 'none' }, 403, 'พิมพ์ที่อยู่เอง'], [{ 'sec-fetch-site': null }, 403, 'ไม่มีหัวบอกที่มา'],
      [{ 'sec-fetch-site': null, origin: 'null' }, 403, 'Origin null'], [{ 'sec-fetch-site': null, origin: ORIGIN }, 200, 'iOS เก่า Origin ตรง'], [{ 'content-type': 'text/plain' }, 415, 'ไม่ใช่ JSON'],
    ]) {
      r = await call({ key: WID }, { headers })
      t.eq([r.status, r.set !== null], [want, want === 200], `${why} = ${want}`)
      if (want !== 200) t.eq(r.calls.length, 0, `${why} ไม่แตะฐานข้อมูล`)
    }
    for (const bad of [{}, null, [], { key: 5 }, { key: '' }, { key: DEV }, { key: WID + '0' }, { key: `${WID}\n` }, '{bad', '', { key: WID, x: 'ก'.repeat(1000) }]) {
      r = await call(bad)
      t.eq([r.status, r.set, r.calls.length], [400, null, 0], `ไม่รับ ${JSON.stringify(bad).slice(0, 30)}`)
    }
    r = await call({ key: WID }, { limited: async () => true })
    t.eq([r.status, r.set, r.calls.length], [429, null, 0], 'ถี่เกิน = 429')
    for (const [error, status, signin, why] of [[BAD_TOKEN, 401, true, 'ถูกยกเลิก'], [NO_PERM, 403, undefined, 'หมดสิทธิ์'], [DOWN, 503, undefined, 'เน็ตหลุด'], [MISSING, 503, undefined, 'ยังไม่รัน SQL']]) {
      r = await call({ key: WID }, { replies: { agd_list: { error } } })
      t.eq([r.status, r.body.signin, r.set], [status, signin, null], `${why} = ${status} ไม่ได้คุกกี้`)
      t.ok(/[฀-๿]/.test(r.body.message), `${why} ข้อความไทย`)
    }
    t.ok(t.readText('app/api/day/open/route.ts').includes('handleDayOpen(req, agendaDb, dayLimiter)'), 'route ใช้ตัวนี้')
    t.eq([EG.isPublicPath('/api/day/open'), EG.isPublicPath('/api/days/open')], [true, false], 'ไม่ต้องเข้าสู่ระบบ เฉพาะเส้นทางนี้')
  })

  t.test('POST /api/day/open { check }: เครื่องจำอีกบัญชีไว้ = บอกชื่อทั้งสอง ไม่สลับให้เอง ไม่ตั้งคุกกี้', async () => {
    const names = { [WID]: 'ต้นกล้า', [DEV]: 'มะลิ' }
    const call = async (cookie, who = {}, { headers = {}, limited = free, key = WID } = {}) => {
      const all = { ...names, ...who }
      const f = fakeDb({ agd_ping: ({ p_token }) => (typeof all[p_token] === 'object' && all[p_token] ? { error: all[p_token] } : { name: all[p_token], kind: 'x', today: 'x' }) })
      const res = await S.handleDayOpen(new Request(`${ORIGIN}/api/day/open`, { method: 'POST', body: JSON.stringify({ key, check: true }),
        headers: { 'content-type': 'application/json', host: 'newcutestock.vercel.app', 'sec-fetch-site': 'same-origin', ...(cookie ? { cookie: `nc_day=${cookie}` } : {}), ...headers } }), f.db, limited)
      const text = await res.text()
      t.ok(!text.includes(WID) && !text.includes(DEV), 'คำตอบไม่มีกุญแจ')
      t.eq(res.headers.get('set-cookie'), null, 'ไม่แตะคุกกี้')
      return { status: res.status, body: JSON.parse(text), calls: f.calls.map(c => c[0]) }
    }
    const same = { ok: true }
    t.eq((await call(DEV)).body, { ok: true, widget: 'ต้นกล้า', now: 'มะลิ' }, 'คนละบัญชี')
    t.eq((await call(DEV, { [DEV]: 'ต้นกล้า' })).body, same, 'คนเดียวกัน')
    for (const c of [WID, '', 'junk']) t.eq(await call(c), { status: 200, body: same, calls: [] }, `คุกกี้ "${c.slice(0, 4)}" = ไม่ต้องถามฐานข้อมูล`)
    t.eq((await call(DEV, { [DEV]: NO_PERM })).body, { ok: true, widget: 'ต้นกล้า', now: null }, 'บัญชีที่จำไว้หมดสิทธิ์')
    t.eq((await call(DEV, { [DEV]: null })).body, { ok: true, widget: 'ต้นกล้า', now: 'บัญชีที่ไม่มีชื่อ' }, 'ไม่มีชื่อ')
    for (const [who, why] of [[{ [WID]: BAD_TOKEN }, 'widget ถูกยกเลิก'], [{ [WID]: NO_PERM }, 'widget หมดสิทธิ์'], [{ [WID]: DOWN }, 'ถามไม่ได้'], [{ [DEV]: BAD_TOKEN }, 'คุกกี้ถูกยกเลิก'], [{ [DEV]: DOWN }, 'ฐานล่ม'],
      [{ [DEV]: { code: '42501', message: 'permission denied for function agd_ping' } }, 'ตั้งค่าฐานผิด']]) t.eq((await call(DEV, who)).body, same, `${why} = ไม่ถาม`)
    t.eq([(await call(DEV, {}, { headers: { 'sec-fetch-site': 'cross-site' } })).status, (await call(DEV, {}, { key: DEV })).status, (await call(DEV, {}, { limited: async () => true })).status], [403, 400, 429], 'ด่านเดิมครบ')
  })

  t.test('checkDay + กล่องถาม (OwnerSwitch): ถามเฉพาะคนละบัญชี · เลือกแล้วค่อยแลก · ไม่เลือก = ใช้ของเดิม', async () => {
    const ask = reply => withFetch(async (url, init) => { t.eq([String(url), JSON.parse(init.body)], ['/api/day/open', { key: WID, check: true }]); return reply() }, () => C.checkDay(WID))
    const json = (status, body) => new Response(typeof body === 'string' ? body : JSON.stringify(body), { status })
    t.eq(await ask(() => json(200, { ok: true, widget: 'ก', now: 'ข' })), { widget: 'ก', now: 'ข' })
    t.eq(await ask(() => json(200, { ok: true, widget: 'ก', now: null })), { widget: 'ก', now: null })
    for (const reply of [() => json(200, { ok: true }), () => json(200, 'x'), () => json(500, { widget: 'ก' }), () => { throw new TypeError('Failed to fetch') }]) t.eq(await ask(reply), null)

    const Switch = (await import(pathToFileURL(path.join(t.repo, 'components/agenda/OwnerSwitch.tsx')).href + '?harness')).default
    const words = el => (Array.isArray(el) ? el.map(words).join('') : el && typeof el === 'object' ? words(el.props?.children) : typeof el === 'string' ? el : '')
    const buttons = el => (Array.isArray(el) ? el.flatMap(buttons) : el && typeof el === 'object' ? [...(el.type === 'button' ? [el] : []), ...buttons(el.props?.children)] : [])
    const wait = async api => { for (let i = 0; i < 6; i++) { await Promise.resolve(); api.flush() } }
    const enter = (hash, who, then) => withDom(async () => {
      const log = []
      window.location = { hash, replace: u => log.push(['ไป', u]) }
      fake.check = async k => { log.push(['ถาม', k]); return who }
      const api = mountHook(Switch, { day: '2026-12-23', add: true })
      await wait(api)
      if (then) await then(api, log)
      const out = { log, text: words(api.result) }
      api.unmount()
      return out
    })
    let r = await enter('', { widget: 'ก', now: 'ข' })
    t.eq([r.log, r.text], [[], ''], 'ไม่ได้มาจาก widget = ไม่ถามเซิร์ฟเวอร์')
    r = await enter('#k=' + WID, null)
    t.eq([r.log, r.text], [[['ถาม', WID]], ''], 'คนเดียวกัน = ไม่มีกล่อง')
    r = await enter('#k=' + WID, { widget: 'ต้นกล้า', now: 'มะลิ' }, async (api, log) => {
      t.ok(words(api.result).includes('widget นี้เป็นของ ต้นกล้า') && words(api.result).includes('งานที่เพิ่มจะขึ้นชื่อ มะลิ'), words(api.result))
      t.eq(log.length, 1, 'ยังไม่แลกจนกว่าจะกด')
      const replies = [{ ok: false, message: 'เชื่อมต่อไม่ได้' }, { ok: true }]
      fake.open = async k => { log.push(['แลก', k]); return replies.shift() }
      buttons(api.result)[0].props.onClick()
      await wait(api)
      t.ok(words(api.result).includes('เชื่อมต่อไม่ได้'), 'เน็ตหลุด = บอก กดซ้ำได้')
      buttons(api.result)[0].props.onClick()
      await wait(api)
    })
    t.eq(r.log.slice(1), [['แลก', WID], ['แลก', WID], ['ไป', '/day?d=2026-12-23&add=1']], 'กดแล้วค่อยสลับ แล้วเปิดวันเดิม')
    r = await enter('#k=' + WID, { widget: 'ต้นกล้า', now: null }, async api => {
      t.ok(words(api.result).includes('ใช้ตารางงานไม่ได้แล้ว'), 'บัญชีเดิมหมดสิทธิ์')
      buttons(api.result)[1].props.onClick()
      await wait(api)
    })
    t.eq([r.log.length, r.text], [1, ''], 'ปิด = ใช้ของเดิม')
    const app = t.readText('components/agenda/AgendaApp.tsx')
    t.ok(app.includes("{mode === 'device' && <OwnerSwitch day={initialDay} add={initialAdd} />}"), 'เฉพาะ /day')
  })

  t.test('กุญแจหลัง # (dayKeyOf) · openDay', async () => {
    t.eq(['#k=' + WID, 'k=' + WID, '#x=1&k=' + WID].map(A.dayKeyOf), [WID, WID, WID], 'อ่านได้')
    t.eq(['', '#', '#k=', '#' + WID, '#k=' + DEV, '#k=' + WID + '0', '#K=' + WID].map(A.dayKeyOf), Array(7).fill(''), 'ไม่ใช่กุญแจของ widget')
    const run = reply => {
      const sent = []
      return withFetch(async (url, init) => { sent.push([String(url), init]); return reply() }, async () => ({ r: await C.openDay(WID), sent }))
    }
    const json = (status, body) => new Response(typeof body === 'string' ? body : JSON.stringify(body), { status })
    let x = await run(() => json(200, { ok: true }))
    t.eq([x.r.ok, x.sent[0][0], x.sent[0][1].method, x.sent[0][1].referrerPolicy, JSON.parse(x.sent[0][1].body)], [true, '/api/day/open', 'POST', 'same-origin', { key: WID }], 'ส่งกุญแจในตัวคำขอ ไม่ใช่ในที่อยู่')
    x = await run(() => json(401, { ok: false, message: BAD_TOKEN.message, signin: true }))
    t.eq(x.r.signin, true, 'ถูกยกเลิก = signin')
    for (const reply of [() => json(500, '<html>'), () => json(200, 'ok'), () => json(200, {}), () => json(503, { ok: false, message: 'ระบบไม่พร้อม' }), () => { throw new TypeError('Failed to fetch') }]) {
      x = await run(reply)
      t.ok(x.r.ok === false && !x.r.signin && /[฀-๿]/.test(x.r.message), `ผิดปกติ → ${x.r.message}`)
    }
  })

  t.test('ประตูของ /day (DayDoor): มีกุญแจ = เข้าตารางงานเลย · ไม่มี/ถูกยกเลิก/คุกกี้ปิด = บอกเหตุ ไม่เด้งไปหน้ารหัสเอง · เน็ตหลุด = ลองใหม่ได้', async () => {
    const Door = (await import(pathToFileURL(path.join(t.repo, 'components/agenda/DayDoor.tsx')).href + '?harness')).default
    const props = { day: '2026-12-23', add: true, loginUrl: '/login?next=x' }
    const words = el => (Array.isArray(el) ? el.map(words).join('') : el && typeof el === 'object' ? words(el.props?.children) : typeof el === 'string' ? el : '')
    const find = (el, hit) => (Array.isArray(el) ? el.reduce((a, c) => a ?? find(c, hit), undefined) : el && typeof el === 'object' ? (hit(el) ? el : find(el.props?.children, hit)) : undefined)
    const wait = async api => { for (let i = 0; i < 6; i++) { await Promise.resolve(); api.flush() } }
    const enter = (hash, replies, then, search = '?d=2026-12-23&add=1') => withDom(async () => {
      const log = []
      window.location = { hash, pathname: '/day', search, replace: u => log.push(['ไป', u]) }
      window.history = { replaceState: (_s, _t, u) => { log.push(['ที่อยู่', u]); window.location.hash = '' } }
      fake.open = async k => { log.push(['แลก', k]); return replies.shift() }
      const api = mountHook(Door, props)
      if (hash === '#k=' + WID) t.ok(words(api.result).includes('กำลังเปิดตารางงาน'), 'ระหว่างรอ')
      await wait(api)
      if (then) await then(api, log)
      api.unmount()
      return { log, text: words(api.result), links: links(api.result) }
    })
    const links = el => (Array.isArray(el) ? el.flatMap(links) : el && typeof el === 'object' ? [...(el.type === 'a' ? [el.props.href] : []), ...links(el.props?.children)] : [])
    const HERE = '/day?d=2026-12-23&add=1'
    const NEW = '/login?next=%2Fagenda%2Fconnect'
    let r = await enter('#k=' + WID, [{ ok: true }])
    t.eq(r.log, [['ที่อยู่', HERE], ['แลก', WID], ['ไป', HERE + '&via=1']], 'เอากุญแจออกจากที่อยู่ก่อน แล้วค่อยแลก แล้วเปิดวันเดิม')
    r = await enter('', [])
    t.eq([r.log, r.links], [[], ['/login?next=x', NEW]], 'ไม่มีกุญแจ → บอกเหตุ + ปุ่มเข้าสู่ระบบ ไม่ถามเซิร์ฟเวอร์ ไม่พาไปเอง')
    t.ok(r.text.includes('รหัสเหตุ W1') && r.text.includes('จำเครื่องนี้ไว้'), r.text)
    r = await enter('#k=junk', [])
    t.eq([r.log, r.text.includes('รหัสเหตุ W1')], [[['ที่อยู่', HERE]], true], 'กุญแจมั่ว = ไม่มีกุญแจ')
    r = await enter('', [], null, '?d=2026-12-23&via=1')
    t.eq([r.log, r.links, r.text.includes('รหัสเหตุ W3')], [[], ['/login?next=x'], true], 'แลกสำเร็จแต่คุกกี้ไม่ติดมา → บอกว่าคุกกี้ปิด ไม่วนซ้ำ')
    r = await enter('#k=' + WID, [{ ok: false, message: 'x', signin: true }])
    t.eq([r.log.at(-1), r.links, r.text.includes('รหัสเหตุ W2')], [['แลก', WID], [NEW], true], 'กุญแจถูกยกเลิก → บอก + ไปสร้างโค้ดใหม่')
    r = await enter('#k=' + WID, [{ ok: false, message: 'เชื่อมต่อไม่ได้' }, { ok: true }], async (api, log) => {
      t.ok(words(api.result).includes('เชื่อมต่อไม่ได้') && !log.some(l => l[0] === 'ไป'), 'เน็ตหลุด → บอก ไม่พาไปหน้าเข้าสู่ระบบ')
      t.eq(find(api.result, e => e.type === 'a').props.href, '/login?next=x', 'ยังเลือกเข้าสู่ระบบเองได้')
      find(api.result, e => e.type === 'button').props.onClick()
      api.flush()
      t.ok(words(api.result).includes('กำลังเปิดตารางงาน'), 'กดลองใหม่ = กลับไปรอ')
      await wait(api)
    })
    t.eq(r.log.slice(-2), [['แลก', WID], ['ไป', HERE + '&via=1']], 'ลองใหม่ด้วยกุญแจเดิมได้ แม้ที่อยู่ไม่มีแล้ว')
  })

  // -------------------------------------------------------------------------
  t.test('runAgenda: ไม่ throw · ออฟไลน์/เน็ตหลุด/หลุดระบบ เป็นข้อความไทย', async () => {
    const list = { op: 'list', from: '2026-12-01', to: '2026-12-31' }
    const json = (status, body) => new Response(typeof body === 'string' ? body : JSON.stringify(body), { status })
    const run = (mode, reply, op = list) => {
      const sent = []
      return withFetch(async (url, init) => { sent.push([String(url), init]); return reply() }, async () => ({ r: await C.runAgenda(mode, op), sent }))
    }
    let x = await run('device', () => json(200, { ok: true, jobs: [job()], ids: [] }))
    t.eq([x.r.ok, x.r.jobs.length, x.sent[0][0]], [true, 1, '/api/day'], 'device ส่งไป /api/day')
    t.eq([x.sent[0][1].referrerPolicy, x.sent[0][1].credentials, JSON.parse(x.sent[0][1].body)], ['same-origin', 'same-origin', list], 'แนบ Origin จริง + คุกกี้')
    x = await run('device', () => json(401, { ok: false, message: BAD_TOKEN.message, signin: true }))
    t.eq(x.r, { ok: false, message: BAD_TOKEN.message, signin: true }, 'device 401 = signin')
    x = await run('device', () => json(503, { ok: false, message: C.AGENDA_MISSING_MSG, missing: true }))
    t.eq(x.r.missing, true, 'device missing')
    for (const reply of [() => json(500, '<html>'), () => json(200, 'ok'), () => json(200, { ok: true }), () => { throw new TypeError('Failed to fetch') }, () => { throw new DOMException('aborted', 'AbortError') }]) {
      x = await run('device', reply)
      t.ok(x.r.ok === false && !x.r.signin && !x.r.missing && /[฀-๿]/.test(x.r.message), `device ผิดปกติ → ${x.r.message}`)
    }
    x = await run('staff', () => json(200, [job()]))
    t.eq([x.r.ok, x.sent[0][0]], [true, 'http://fake.test/rest/v1/rpc/agd_list'], 'staff เรียก RPC ตรง')
    t.eq(JSON.parse(x.sent[0][1].body), { p_from: '2026-12-01', p_to: '2026-12-31' }, 'staff ไม่ส่งโทเคน')
    x = await run('staff', () => json(403, { code: '42501', message: 'permission denied for function agd_list' }))
    t.eq(x.r.signin, true, 'staff หลุดออกจากระบบ = signin')
    x = await run('staff', () => json(403, NO_PERM))
    t.eq(x.r, { ok: false, message: NO_PERM.message }, 'staff ไม่มีสิทธิ์ = ข้อความเดิม ไม่ใช่ signin')
    x = await run('staff', () => json(404, MISSING))
    t.eq([x.r.missing, x.r.message.includes(A.AGENDA_SQL_FILE)], [true, true], 'staff ยังไม่รัน SQL → บอกชื่อไฟล์')

    const nav = Object.getOwnPropertyDescriptor(globalThis, 'navigator')
    Object.defineProperty(globalThis, 'navigator', { configurable: true, value: { onLine: false } })
    try {
      x = await run('device', () => json(200, {}))
      t.eq([x.r, x.sent.length], [{ ok: false, message: C.AGENDA_OFFLINE_MSG }, 0], 'ออฟไลน์ = บอกทันที ไม่ยิง')
    } finally {
      if (nav) Object.defineProperty(globalThis, 'navigator', nav)
      else delete globalThis.navigator
    }
  })

  // -------------------------------------------------------------------------
  const rpc = (method, params, id = 1) => ({ jsonrpc: '2.0', id, method, ...(params ? { params } : {}) })
  const mcp = async (body, { token = WID, method = 'POST', replies = {}, limited = free } = {}) => {
    const f = fakeDb(replies)
    const init = { method, headers: { 'content-type': 'application/json', accept: 'application/json, text/event-stream' } }
    if (method === 'POST') init.body = typeof body === 'string' ? body : JSON.stringify(body)
    const res = await S.handleMcpRequest(new Request(`${ORIGIN}/api/mcp/agenda/${token}`, init), token, f.db, limited)
    const text = await res.text()
    t.ok(!text.includes(token), 'คำตอบไม่มีโทเคน')
    return { status: res.status, type: res.headers.get('content-type'), allow: res.headers.get('allow'), text, body: text.startsWith('{') || text.startsWith('[') ? JSON.parse(text) : null, calls: f.calls }
  }

  t.test('MCP: โทเคนผิด/ถูกยกเลิก = 404 ทุก method · GET/DELETE = 405 · ฐานข้อมูลล่ม = 503', async () => {
    for (const method of ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS']) {
      for (const [token, replies, why] of [['x', {}, 'รูปแบบผิด'], [DEV, {}, 'โทเคนของเครื่อง'], [WID, { agd_ping: { error: BAD_TOKEN } }, 'ถูกยกเลิก'], [WID, { agd_ping: { error: NO_PERM } }, 'เจ้าของไม่มีสิทธิ์แล้ว']]) {
        const r = await mcp(rpc('ping'), { method, token, replies })
        t.eq([r.status, r.text], [404, 'not found'], `${method} ${why} = 404`)
        if (!A.WIDGET_TOKEN_RE.test(token)) t.eq(r.calls.length, 0, `${method} ${why} ไม่แตะฐานข้อมูล`)
      }
      if (method !== 'POST') {
        const r = await mcp(null, { method })
        t.eq([r.status, r.allow], [405, 'POST'], `${method} = 405`)
      }
    }
    for (const error of [DOWN, MISSING, { code: '42501', message: 'permission denied for function agd_ping' }, { code: 'PGRST301', message: 'bad jwt' }]) {
      const r = await mcp(rpc('ping'), { replies: { agd_ping: { error } } })
      t.eq(r.status, 503, `ระบบขัดข้อง (${error.code ?? 'เน็ต'}) = 503 ไม่ใช่ 404`)
    }
    t.eq((await mcp(rpc('ping'), { limited: async () => true })).status, 429, 'ถี่เกิน = 429')
  })

  t.test('MCP: initialize / notifications / ping / tools/list / batch / ข้อความผิดรูปแบบ', async () => {
    for (const [ask, got] of [['2025-06-18', '2025-06-18'], ['2025-03-26', '2025-03-26'], ['2024-11-05', '2024-11-05'], ['2099-01-01', '2025-06-18'], [undefined, '2025-06-18']]) {
      const r = await mcp(rpc('initialize', { protocolVersion: ask, capabilities: {}, clientInfo: { name: 'x', version: '1' } }))
      t.eq([r.status, r.body.result.protocolVersion], [200, got], `รุ่น ${ask} → ${got}`)
      t.eq([r.body.jsonrpc, r.body.id, r.body.result.serverInfo.name, !!r.body.result.capabilities.tools], ['2.0', 1, 'newcute-agenda', true], 'ข้อมูลเซิร์ฟเวอร์')
      t.ok(r.type.startsWith('application/json'), 'ตอบ JSON ธรรมดา')
    }
    for (const m of [{ jsonrpc: '2.0', method: 'notifications/initialized' }, { jsonrpc: '2.0', method: 'notifications/cancelled', params: {} }, { jsonrpc: '2.0', id: 9, result: {} }]) {
      const r = await mcp(m)
      t.eq([r.status, r.text], [202, ''], 'ไม่ต้องตอบ = 202 ว่าง')
    }
    t.eq((await mcp(rpc('ping', undefined, 'abc'))).body, { jsonrpc: '2.0', id: 'abc', result: {} }, 'ping (id ข้อความ)')
    t.eq((await mcp(rpc('ping', undefined, 0))).body.id, 0, 'id = 0 ได้')

    const { tools } = (await mcp(rpc('tools/list'))).body.result
    t.eq(tools.map(x => [x.name, x.annotations.readOnlyHint, x.annotations.destructiveHint, x.annotations.idempotentHint, x.annotations.openWorldHint]),
      [['list_jobs', true, undefined, undefined, false], ['set_done', false, false, true, false], ['add_job', false, false, false, false]], 'เครื่องมือ 3 ตัว + คำบอกใบ้')
    t.ok(tools.every(x => x.inputSchema.type === 'object' && x.outputSchema.type === 'object' && x.title && x.description), 'มี schema ครบ')

    let r = await mcp([rpc('ping', undefined, 1), { jsonrpc: '2.0', method: 'notifications/initialized' }, rpc('tools/list', undefined, 2)])
    t.eq([r.status, r.body.map(x => x.id)], [200, [1, 2]], 'batch ตอบเฉพาะที่มี id')
    t.eq((await mcp([{ jsonrpc: '2.0', method: 'notifications/initialized' }])).status, 202, 'batch มีแต่แจ้งเตือน = 202')
    for (const [body, status, code, why] of [
      ['{', 400, -32700, 'JSON เสีย'], ['', 400, -32700, 'ว่าง'], [[], 400, -32600, 'batch ว่าง'], [Array(21).fill(rpc('ping')), 400, -32600, 'batch ยาวเกิน'],
      [{ id: 1, method: 'ping' }, 400, -32600, 'ไม่มี jsonrpc'], [{ jsonrpc: '2.0', id: null, method: 'ping' }, 400, -32600, 'id null'], [{ jsonrpc: '2.0', id: 1 }, 400, -32600, 'ไม่มี method'],
      [rpc('resources/list'), 200, -32601, 'method ไม่รู้จัก'], [rpc('tools/call', { name: 'drop_all' }), 200, -32602, 'เครื่องมือไม่รู้จัก'], [rpc('tools/call'), 200, -32602, 'ไม่บอกชื่อเครื่องมือ'],
      ['x'.repeat(70000), 413, -32600, 'ยาวเกิน'],
    ]) {
      r = await mcp(body)
      t.eq([r.status, r.body.error?.code], [status, code], why)
    }
  })

  t.test('MCP: list_jobs / set_done / add_job', async () => {
    const tool = async (name, args, replies) => {
      const r = await mcp(rpc('tools/call', { name, arguments: args }), { replies })
      const res = r.body.result
      if (!res.isError) t.eq(JSON.parse(res.content[0].text), res.structuredContent, `${name}: ข้อความ = structuredContent`)
      else t.ok(/[฀-๿]/.test(res.content[0].text) && res.structuredContent === undefined, `${name}: ผิดพลาดเป็นภาษาไทย`)
      return { ...res, calls: r.calls.filter(c => c[0] !== 'agd_ping') }
    }
    const args = r => [r.calls[0]?.[1].p_from, r.calls[0]?.[1].p_to]

    let r = await tool('list_jobs', undefined, { agd_list: [job({ note: ' โทรหาลูกค้า ' }), job({ id: ID2, start: null, end: null, note: '  ' })] })
    t.eq(args(r), ['2026-12-23', '2027-02-02'], 'ไม่ส่งวัน = วันนี้ + 41')
    t.eq(r.calls[0][1].p_token, WID, 'ส่งโทเคนของลิงก์')
    t.eq(r.structuredContent, {
      today: '2026-12-23', from: '2026-12-23', to: '2027-02-02',
      jobs: [
        { id: ID2, day: '2026-12-23', start: null, end: null, title: 'งานทดสอบ', place: 'ร้าน', color: 2, done: false, has_note: false },
        { id: ID1, day: '2026-12-23', start: '10:00', end: '11:30', title: 'งานทดสอบ', place: 'ร้าน', color: 2, done: false, has_note: true },
      ],
    }, 'ช่องที่ส่งกลับ (ไม่ส่งรายละเอียดเต็ม) เรียงเหมือนหน้าจอ: ทั้งวันก่อน')
    t.eq(args(await tool('list_jobs', { from: '2026-12-01' })), ['2026-12-01', '2027-01-11'], 'ส่งแค่วันแรก')
    t.eq(args(await tool('list_jobs', { to: '2027-01-01' })), ['2026-12-23', '2027-01-01'], 'ส่งแค่วันสุดท้าย')
    t.eq(args(await tool('list_jobs', { to: '2026-12-01' })), ['2026-10-21', '2026-12-01'], 'วันสุดท้ายผ่านไปแล้ว = ย้อนหลัง')
    t.eq((await tool('list_jobs', { from: '2026-12-01', to: '2027-01-31' })).isError, false, '62 วัน ได้')
    for (const a of [{ from: '2026-12-01', to: '2027-02-01' }, { from: '2026-12-02', to: '2026-12-01' }, { from: '01/12/2569' }, { to: 5 }]) {
      r = await tool('list_jobs', a)
      t.eq([r.isError, r.calls.length], [true, 0], `ช่วงผิด ${JSON.stringify(a)}`)
    }
    r = await tool('list_jobs', {}, { agd_list: Array.from({ length: 201 }, () => job()) })
    t.eq([r.structuredContent.jobs.length, r.structuredContent.more], [200, true], 'เกิน 200 งาน → more')
    r = await tool('list_jobs', {}, { agd_list: Array.from({ length: 200 }, () => job()) })
    t.ok(!('more' in r.structuredContent), 'พอดี 200 งาน ไม่มี more')
    t.eq((await tool('list_jobs', {}, { agd_list: { error: DOWN } })).isError, true, 'ฐานข้อมูลล่มกลางทาง = isError')

    r = await tool('set_done', { id: ID1, done: true }, { agd_done: job({ done: true }) })
    t.eq([r.calls[0], r.structuredContent.job.done], [['agd_done', { p_id: ID1, p_done: true, p_token: WID }], true], 'ติ๊กเสร็จ')
    for (const a of [{}, { id: ID1 }, { id: 'x', done: true }, { id: ID1, done: 'true' }]) t.eq((await tool('set_done', a)).isError, true, `set_done ผิด ${JSON.stringify(a)}`)
    r = await tool('set_done', { id: ID2, done: true }, { agd_done: { error: { code: 'P0001', message: 'ไม่พบงานนี้ (อาจถูกลบไปแล้ว)' } } })
    t.eq(r.content[0].text, 'ไม่พบงานนี้ (อาจถูกลบไปแล้ว)', 'ข้อความจากฐานข้อมูลถึงผู้ใช้')

    r = await tool('add_job', { title: ' ส่งของ ', days: ['2026-12-24', '2026-12-25'], start: '09:00', color: 1, id: ID1, scope: 'group' }, { agd_save: [job(), job({ id: ID2 })] })
    const sent = r.calls[0][1]
    t.ok(S.UUID_RE.test(sent.p_req), 'รหัสคำขอสุ่มใหม่')
    t.eq([sent.p_job, sent.p_days], [{ title: 'ส่งของ', start: '09:00', end: null, note: '', place: '', color: 1 }, ['2026-12-24', '2026-12-25']], 'เพิ่มใหม่เท่านั้น (แอบส่ง id มาก็ไม่แก้งานเดิม)')
    t.eq(r.structuredContent.jobs.length, 2, 'คืนงานที่เพิ่ม')
    for (const a of [{ days: ['2026-12-24'] }, { title: 'ก' }, { title: 'ก', days: 'x' }, { title: 'ก', days: ['2026-12-24'], end: '10:00' }]) {
      r = await tool('add_job', a)
      t.eq([r.isError, r.calls.length], [true, 0], `add_job ผิด ${JSON.stringify(a)}`)
    }
  })

  // -------------------------------------------------------------------------
  t.test('จำเครื่องนี้ / สร้างลิงก์ / ยกเลิก (server action)', async () => {
    const act = await t.load('app/(agenda)/agenda/connect/actions.ts')
    const setup = ({ jar = {}, replies = {}, session = { can: true } } = {}) => {
      const f = fakeDb(replies)
      const set = []
      Object.assign(fake, {
        session,
        supabase: { rpc: f.db },
        headers: new Headers({ 'user-agent': 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1' }),
        cookies: { get: n => (n in jar ? { value: jar[n] } : undefined), set: c => set.push(c) },
      })
      return { calls: f.calls, set }
    }
    const link = (id, kind = 'device') => ({ id, kind, label: 'x', created_at: '2026-12-23T00:00:00Z', last_used_at: null })

    let x = setup({ replies: { agd_link_new: DEV, agd_links: [link(ID1)] } })
    let r = await act.rememberDeviceAction(true)
    t.eq(r, { ok: true }, 'จำแล้ว — ไม่คืนโทเคนให้หน้าเว็บ')
    t.eq(x.calls, [['agd_link_new', { p_kind: 'device', p_label: 'ไอโฟน · Safari' }], ['agd_links', undefined]], 'สร้างในนามผู้ใช้ พร้อมชื่อเครื่อง')
    t.eq(x.set.map(c => [c.name, c.value, c.httpOnly, c.sameSite, c.path, c.maxAge]), [['nc_day', DEV, true, 'lax', '/', 34560000], ['nc_day_id', ID1, true, 'lax', '/agenda', 34560000]], 'คุกกี้ของเครื่อง')

    x = setup({ jar: { nc_day: DEV, nc_day_id: ID1 }, replies: { agd_link_new: DEV2, agd_links: [link(ID2), link(ID1)], agd_link_off: true } })
    await act.rememberDeviceAction()
    t.eq(x.calls.at(-1), ['agd_link_off', { p_id: ID1 }], 'จำซ้ำ → ปิดของเก่า')

    for (const [opt, why] of [[{ session: null }, 'ไม่ได้เข้าสู่ระบบ'], [{ session: { can: false } }, 'ไม่มีสิทธิ์'], [{ replies: { agd_link_new: { error: MISSING } } }, 'ยังไม่รัน SQL'], [{ replies: { agd_link_new: 'แปลก' } }, 'ตอบแปลก']]) {
      x = setup(opt)
      r = await act.rememberDeviceAction()
      t.ok(!r.ok && /[฀-๿]/.test(r.message) && x.set.length === 0, `${why} → ไม่ตั้งคุกกี้ + ข้อความไทย`)
      r = await act.createWidgetLinkAction()
      t.ok(!r.ok && !('token' in r), `${why} → ไม่ได้ลิงก์`)
    }
    x = setup({ replies: { agd_link_new: WID } })
    t.eq(await act.createWidgetLinkAction(), { ok: true, token: WID }, 'สร้างลิงก์เชื่อม')
    t.eq([x.calls[0][1].p_kind, x.set.length], ['widget', 0], 'ชนิด widget ไม่ยุ่งกับคุกกี้')

    x = setup({ jar: { nc_day: DEV, nc_day_id: ID1 }, replies: { agd_link_off: true } })
    t.eq(await act.forgetLinkAction(ID1), { ok: true }, 'ยกเลิกเครื่องนี้')
    t.eq(x.set.map(c => [c.name, c.value, c.maxAge]), [['nc_day', '', 0], ['nc_day_id', '', 0]], 'เครื่องนี้เอง → ลบคุกกี้')
    x = setup({ jar: { nc_day: DEV, nc_day_id: ID1 }, replies: { agd_link_off: true } })
    await act.forgetLinkAction(ID2)
    t.eq(x.set, [], 'ยกเลิกเครื่องอื่น → คุกกี้เครื่องนี้อยู่')
    x = setup()
    t.eq([(await act.forgetLinkAction('x')).ok, x.calls.length], [false, 0], 'id ผิด')
  })

  t.test('ชื่อเครื่องจาก user agent', () => {
    for (const [ua, touch, want] of [
      ['Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/130.0 Mobile/15E148 Safari/604.1', true, 'ไอโฟน · Chrome'],
      ['Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Safari Line/14.0', true, 'ไอโฟน · เปิดในแอป LINE'],
      ['Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148', true, 'ไอโฟน'],
      ['Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Safari/605.1.15', true, 'ไอแพด · Safari'],
      ['Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Safari/605.1.15', false, 'คอมพิวเตอร์ · Safari'],
      ['Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36 Edg/130.0', false, 'คอมพิวเตอร์ · Edge'],
      ['Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36', true, 'คอมพิวเตอร์ · Chrome'],
      ['Mozilla/5.0 (Linux; Android 14; SM-S921B) AppleWebKit/537.36 (KHTML, like Gecko) SamsungBrowser/25.0 Chrome/121.0 Mobile Safari/537.36', true, 'มือถือแอนดรอยด์ · Samsung Internet'],
      ['', false, 'เครื่องไม่ทราบชนิด'], [null, false, 'เครื่องไม่ทราบชนิด'],
    ]) t.eq(S.deviceLabel(ua, touch), want, want)
  })
}
