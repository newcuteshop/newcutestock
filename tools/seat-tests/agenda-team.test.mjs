// ===== ตารางงานที่ใช้ร่วมกัน (24/12/2569) =====
// ชื่อคนลงงานบนจอ · หน้า /agenda/share และคำสั่งของหน้า · โหลดเบื้องหลังทุก 1 นาที · เมนู · ข้อความตอนลบผู้ใช้
// วิธีรัน:  node tools/seat-tests/run.mjs agenda-team   (ฐานข้อมูล/เน็ตเป็นของปลอมทั้งหมด ; ชื่อคนแต่งขึ้น)
import path from 'node:path'
import { createRequire, registerHooks } from 'node:module'
import { pathToFileURL } from 'node:url'
import { installTsxHooks } from './lib/tsx-hooks.mjs'
import { installHookHarness, mountHook, withDom } from './lib/hook-harness.mjs'

const ME = '11111111-1111-4111-8111-111111111111'
const YOU = '22222222-2222-4222-8222-222222222222'
const NEW = '33333333-3333-4333-8333-333333333333'
const MISSING = { code: 'PGRST202', message: 'Could not find the function public.agd_team_get in the schema cache' }
const DOWN = { message: 'TypeError: fetch failed' }

const fake = (globalThis.__agendaTeamFake = {})
const G = 'globalThis.__agendaTeamFake'
const data = code => 'data:text/javascript,' + encodeURIComponent(code)
const SUPA = `export const createClient=()=>${G}.client()`
// ไฟล์ที่เรียก → ของปลอมที่ได้ (ชุดทดสอบอื่นในรอบเดียวกันไม่โดน)
const STUBS = [
  ['/agenda/share/page.tsx', {
    '@/lib/supabase/server': SUPA,
    '@/lib/auth/permissions': `export const requireAgenda=async()=>{${G}.asked=(${G}.asked??0)+1}`,
  }],
  ['/agenda/share/actions.ts', {
    '@/lib/supabase/server': SUPA,
    '@/lib/auth/permissions': `export const getSession=async()=>${G}.session;export const isAgendaStaff=s=>!!s&&s.can===true`,
  }],
  ['/agenda/share/ShareClient.tsx', {
    'next/navigation': `export const useRouter=()=>({refresh(){${G}.refreshed=(${G}.refreshed??0)+1}})`,
    'next/link': 'export default "a"',
    './actions': `export const addTeamMemberAction=id=>${G}.act('add',id);export const removeTeamMemberAction=id=>${G}.act('off',id)`,
  }],
  ['/users/actions.ts', {
    '@/lib/supabase/server': SUPA,
    '@/lib/supabase/admin': `export const createAdminClient=()=>${G}.admin()`,
    'next/cache': `export const revalidatePath=p=>{${G}.revalidated=p}`,
  }],
  ['/useAgenda.ts?harness', { '@/lib/agendaClient': `export const runAgenda=(m,op)=>${G}.run(op)` }],
]

export default async function (t) {
  installTsxHooks()
  installHookHarness()
  const harness = pathToFileURL(path.join(t.repo, 'tools/seat-tests/lib/hook-harness.mjs')).href
  registerHooks({
    resolve(specifier, context, next) {
      const from = context.parentURL ?? ''
      if (specifier === 'react' && from.includes('/ShareClient.tsx?harness')) {
        return { url: data(`export * from '${harness}';export const useTransition=()=>[false,f=>f()]`), format: 'module', shortCircuit: true }
      }
      for (const [file, map] of STUBS) {
        if (specifier in map && (from.endsWith(file) || from.endsWith(`${file}?harness`))) return { url: data(map[specifier]), format: 'module', shortCircuit: true }
      }
      return next(specifier, context)
    },
  })

  const require = createRequire(path.join(t.repo, 'package.json'))
  const React = require('react')
  const { renderToStaticMarkup } = require('react-dom/server')
  const html = (C, props) => renderToStaticMarkup(React.createElement(C, props))
  const text = h => h.replace(/<[^>]+>/g, ' ').replace(/&quot;/g, '"').replace(/\s+/g, ' ')

  const C = await t.load('lib/agendaClient.ts')
  const M = await t.load('components/agenda/model.ts')
  const { AGENDA_TEAM_SQL_FILE } = await t.load('lib/agenda.ts')

  let n = 0
  const job = (day, over = {}) => ({
    id: `j${++n}`, day, start: '09:00', end: null, title: `งาน ${n}`, note: '', place: '', color: 0,
    done: false, group: null, group_size: 1, updated_at: '2026-12-24T00:00:00Z', by: null, ...over,
  })
  const TEAM = {
    admin: true,
    members: [{ id: ME, name: 'บอสสมมุติ', me: true }, { id: YOU, name: 'แฟนสมมุติ', me: false }],
    choices: [{ id: NEW, name: 'คนใหม่สมมุติ', login: 'newone' }],
  }
  const ALONE = { ...TEAM, members: [] }
  const staff = team => ({ ...team, admin: false, choices: [] })

  // ---------- อ่านคำตอบของฐานข้อมูล ----------
  t.test('ชื่อคนลงงาน: มี = ชื่อ ; ไม่มี/ว่าง/ชนิดแปลก (ยังไม่รัน fix-35) = null และงานยังใช้ได้', () => {
    const by = v => {
      const { by: _drop, ...raw } = job('2026-12-24')
      const jobs = C.parseAgendaJobs([v === undefined ? raw : { ...raw, by: v }])
      return [jobs?.length, jobs?.[0]?.by]
    }
    t.eq([by('แฟนสมมุติ'), by(undefined), by(null), by(''), by(7)], [[1, 'แฟนสมมุติ'], [1, null], [1, null], [1, null], [1, null]])
  })

  t.test('คำตอบของ agd_team_get: รูปแบบผิด = null ทั้งก้อน (ไม่โชว์รายชื่อครึ่งๆ)', () => {
    t.eq(C.parseAgendaTeam(TEAM), TEAM)
    t.eq(C.parseAgendaTeam({ admin: 'true', members: [], choices: [], more: 1 }), { admin: false, members: [], choices: [] }, 'admin ต้องเป็น true จริง')
    t.eq(C.parseAgendaTeam({ admin: true, members: [{ id: ME, name: null, me: 1 }], choices: [{ id: NEW }] }),
      { admin: true, members: [{ id: ME, name: 'ไม่มีชื่อ', me: false }], choices: [{ id: NEW, name: 'ไม่มีชื่อ', login: '' }] })
    for (const bad of [null, undefined, '', [], {}, { members: [] }, { members: {}, choices: [] }, { members: [null], choices: [] }, { members: [], choices: [{ name: 'ก' }] }]) {
      t.eq(C.parseAgendaTeam(bad), null, JSON.stringify(bad))
    }
  })

  t.test('ไม่มีฟังก์ชัน = บอกให้รันไฟล์ fix-35 (ไม่ใช่ fix-34) ; เหตุอื่นใช้ข้อความเดิม', () => {
    const r = C.agendaTeamFail(MISSING)
    t.ok(r.missing === true && r.message.includes(AGENDA_TEAM_SQL_FILE) && !r.message.includes('fix-34'), r.message)
    t.eq(C.agendaTeamFail(DOWN), C.agendaFail(DOWN))
    t.eq(C.agendaTeamFail({ code: '42501', message: 'เฉพาะแอดมินเพิ่มคนได้' }).message, 'เฉพาะแอดมินเพิ่มคนได้')
    t.eq(C.agendaTeamFail({ code: 'P0001', message: 'ใช้ร่วมกันได้ไม่เกิน 10 คน' }).message, 'ใช้ร่วมกันได้ไม่เกิน 10 คน')
    t.ok(t.exists(AGENDA_TEAM_SQL_FILE) && t.readText('README.md').includes(AGENDA_TEAM_SQL_FILE), 'มีไฟล์และมีในคู่มือ')
  })

  // ---------- ชื่อคนลงงานบนจอ ----------
  t.test('แถวงาน: มีชื่อคนลงงาน (ทั้งป้ายและเสียงอ่านจอ) ; ไม่ได้ใช้ร่วมกัน = ไม่มีป้าย', async () => {
    const { default: DayList, JobRow } = await t.load('components/agenda/DayList.tsx')
    const on = html(JobRow, { job: job('2026-12-24', { title: 'ประชุม', by: 'แฟนสมมุติ' }), onOpen() {} })
    t.ok(/aria-label="[^"]*ประชุม ลงโดย แฟนสมมุติ/.test(on), on)
    t.ok(/class="agd-tag agd-by"><svg[\s\S]*<span>แฟนสมมุติ<\/span>/.test(on), on)
    const off = html(JobRow, { job: job('2026-12-24', { title: 'ประชุม' }), onOpen() {} })
    t.ok(!off.includes('agd-by') && !off.includes('agd-tags') && !off.includes('ลงโดย') && !off.includes('null'), off)
    const both = html(JobRow, { job: job('2026-12-24', { group: 'g', group_size: 3, by: '<b>แฟน</b>' }), onOpen() {} })
    t.eq((both.match(/class="agd-tag/g) ?? []).length, 3, 'กล่องป้าย 1 + ป้าย 2')
    t.ok(both.includes('&lt;b&gt;แฟน&lt;/b&gt;') && !both.includes('<b>แฟน'), 'ชื่อเป็นข้อความธรรมดา')
    const day = html(DayList, { jobs: [job('2026-12-24', { by: 'บอสสมมุติ' }), job('2026-12-24', { by: 'แฟนสมมุติ' })], failed: false, onOpen() {}, onTick() {}, onAdd() {} })
    t.ok(day.includes('บอสสมมุติ') && day.includes('แฟนสมมุติ'), 'รายการของวัน: บอกชื่อทุกงาน รวมงานของตัวเอง')
  })

  t.test('แผ่นแก้งาน: "ลงโดย <ชื่อ>" ; งานใหม่/ไม่ได้ใช้ร่วมกัน = ไม่มี', async () => {
    const JobSheet = (await t.load('components/agenda/JobSheet.tsx')).default
    const err = console.error
    console.error = () => {} // React เตือน useLayoutEffect ตอนเรนเดอร์ฝั่งเซิร์ฟเวอร์
    try {
      const show = j => html(JobSheet, { job: j, day: '2026-12-24', color: 0, today: '2026-12-24', taken: new Set(), signinHref: '/login', onSave() {}, onDelete() {}, onClose() {} })
      const on = show(job('2026-12-24', { by: 'แฟนสมมุติ' }))
      t.ok(/<h2>แก้ไขงาน<\/h2><p class="agd-by">/.test(on) && text(on).includes('ลงโดย แฟนสมมุติ'), 'ใต้หัวข้อ')
      t.ok(on.includes('aria-label="แก้ไขงาน ลงโดย แฟนสมมุติ"'), 'ชื่อแผ่นสำหรับอ่านจอ')
      for (const j of [job('2026-12-24'), null]) t.ok(!show(j).includes('ลงโดย') && !show(j).includes('agd-by'), 'ไม่มีชื่อ')
    } finally { console.error = err }
  })

  t.test('ชื่อยาวตัดด้วยจุด ไม่ดันแถวให้กว้าง', () => {
    const css = t.readText('components/agenda/agenda.css')
    const rule = sel => css.slice(css.indexOf(`\n${sel} {`)).split('}')[0]
    for (const [sel, wants] of [['.agd-by', ['min-width: 0', 'max-width: 100%']], ['.agd-by span', ['overflow: hidden', 'text-overflow: ellipsis', 'white-space: nowrap', 'min-width: 0']], ['.agd-tags', ['flex-wrap: wrap', 'min-width: 0']]]) {
      for (const w of wants) t.ok(rule(sel).includes(w), `${sel} { ${w} }`)
    }
  })

  // ---------- โหลดเบื้องหลัง ----------
  t.test('กติกาโหลดเบื้องหลัง: ใช้ร่วมกันเท่านั้น · จอเปิดอยู่ · ไม่ได้เปิดแผ่นงาน · ไม่มีคำสั่งค้าง · เกิน 1 นาที', () => {
    const store = jobs => M.applyList(M.EMPTY_STORE, 1, '2026-12-24', '2026-12-25', jobs, 1000).store
    t.eq([M.isShared(M.EMPTY_STORE), M.isShared(store([job('2026-12-24')])), M.isShared(store([job('2026-12-24'), job('2026-12-25', { by: 'บอสสมมุติ' })]))], [false, false, true])
    const ok = { visible: true, sheetOpen: false, busy: false, lastMs: 0, nowMs: M.POLL_MS }
    t.eq(M.POLL_MS, 60_000)
    t.eq(M.pollDue(ok), true)
    for (const over of [{ visible: false }, { sheetOpen: true }, { busy: true }, { nowMs: M.POLL_MS - 1 }]) t.eq(M.pollDue({ ...ok, ...over }), false, JSON.stringify(over))
  })

  /** รัน useAgenda จริงกับเวลา/เน็ตปลอม: list ตอบ jobs() ; คืน { ops, api, go(วินาที), doc, setSheet } */
  async function withAgenda(jobs, fn) {
    const { useAgenda } = await import(pathToFileURL(path.join(t.repo, 'components/agenda/useAgenda.ts')).href + '?harness')
    const realNow = Date.now
    const saved = globalThis.document
    let clock = Date.parse('2026-12-24T09:00:00+07:00')
    Date.now = () => clock
    try {
      await withDom(async dom => {
        // setInterval จาก setTimeout ปลอม
        const ids = new Map()
        let seq = 0
        dom.window.setInterval = (cb, ms) => {
          const id = ++seq
          const again = () => ids.set(id, dom.window.setTimeout(() => { again(); cb() }, ms))
          again()
          return id
        }
        dom.window.clearInterval = id => { dom.window.clearTimeout(ids.get(id)); ids.delete(id) }
        const heard = new Map()
        const doc = globalThis.document = {
          visibilityState: 'visible',
          addEventListener: (k, f) => heard.set(k, f),
          removeEventListener: k => heard.delete(k),
        }
        const ops = []
        const st = { jobs, reply: null }
        fake.run = async op => {
          ops.push(op.op)
          if (op.op === 'list') return st.reply ? await st.reply() : { ok: true, jobs: st.jobs }
          return st.write ? await st.write(op) : { ok: true, jobs: [], ids: [] }
        }
        const props = { mode: 'session', today: '2026-12-24', initialDay: '2026-12-24', range: { from: '2026-11-29', to: '2027-01-02' }, initial: { ok: true, jobs }, sheetOpen: false }
        const api = mountHook(useAgenda, props)
        const calm = async () => { for (let i = 0; i < 12; i++) { await Promise.resolve(); api.flush() } }
        const go = async sec => {
          for (let i = 0; i < sec; i++) { clock += 1000; dom.tick(1000); api.flush(); await calm() }
        }
        await go(1) // เปิดหน้า = โหลดซ้ำหนึ่งครั้งเสมอ (ของเดิม)
        ops.length = 0
        await fn({ ops, api, go, calm, doc, st, heard, sheet: open => api.update({ ...props, sheetOpen: open }) })
        api.unmount()
        const at = ops.length
        await go(180)
        t.eq(ops.length, at, 'ปิดหน้าแล้วไม่โหลดต่อ')
      })
    } finally {
      Date.now = realNow
      if (saved === undefined) delete globalThis.document
      else globalThis.document = saved
    }
  }
  const shared = () => [job('2026-12-24', { id: 'a', by: 'บอสสมมุติ' })]

  t.test('ไม่ได้ใช้ร่วมกัน: เปิดค้าง 10 นาที ไม่โหลดเบื้องหลังเลย', () => withAgenda([job('2026-12-24')], async ({ ops, go }) => {
    await go(600)
    t.eq(ops, [])
  }))

  t.test('ใช้ร่วมกัน: โหลดราวนาทีละครั้ง เห็นงานใหม่ของอีกคน จอไม่ขึ้น "กำลังโหลด" ; ซ่อนจอ/เปิดแผ่นงาน = หยุด แล้วต่อเอง', () => withAgenda(shared(), async ({ ops, api, go, doc, st, sheet }) => {
    await go(50)
    t.eq(ops, [], 'ยังไม่ครบนาที')
    st.jobs = [...st.jobs, job('2026-12-24', { id: 'b', by: 'แฟนสมมุติ' })]
    let busy = false
    st.reply = async () => { busy ||= api.result.loading; return { ok: true, jobs: st.jobs } }
    await go(20)
    t.eq([ops, api.result.jobsOf('2026-12-24').map(j => j.id), busy, api.result.problem], [['list'], ['a', 'b'], false, null])
    await go(300)
    t.ok(ops.length >= 5 && ops.length <= 6, `5 นาทีโหลด ${ops.length - 1} ครั้ง`)
    for (const [stop, start] of [[() => { doc.visibilityState = 'hidden' }, () => { doc.visibilityState = 'visible' }], [() => sheet(true), () => sheet(false)]]) {
      stop()
      ops.length = 0
      await go(300)
      t.eq(ops, [], 'หยุดอยู่')
      start()
      await go(6)
      t.eq(ops, ['list'], 'ต่อทันทีเมื่อพร้อม')
    }
    // เลิกใช้ร่วมกันแล้ว (ฐานข้อมูลไม่ส่งชื่อมา) → หยุดเอง
    st.jobs = [job('2026-12-24', { id: 'a' })]
    await go(66)
    ops.length = 0
    await go(300)
    t.eq(ops, [], 'เลิกใช้ร่วมกัน = เลิกโหลด')
  }))

  t.test('กำลังบันทึก/ลบ/ติ๊กค้างอยู่ = ไม่โหลดทับ', () => withAgenda(shared(), async ({ ops, api, go, calm, st }) => {
    for (const start of [() => api.result.save('r', { title: 'x' }, ['2026-12-24']), () => api.result.remove('a', 'one'), () => api.result.restore(['a']), () => api.result.tick('a', true)]) {
      let done
      st.write = () => new Promise(r => { done = r })
      const p = start()
      await calm()
      ops.length = 0
      await go(200)
      t.eq(ops, [], 'ระหว่างรอ')
      done({ ok: false, message: 'ลองใหม่' })
      await p
      await go(70)
      t.ok(ops.includes('list'), 'เสร็จแล้วกลับมาโหลด')
    }
  }))

  t.test('โหลดเบื้องหลังไม่สำเร็จ: ครั้งที่ 1–2 เงียบ ของเดิมยังอยู่ ครั้งที่ 3 บอก (มีปุ่มลองใหม่) ; กลับมาได้ = ข้อความหาย', () => withAgenda(shared(), async ({ api, go, st, sheet }) => {
    st.reply = async () => ({ ok: false, message: 'เชื่อมต่อไม่ได้' })
    await go(130)
    t.eq([api.result.problem, api.result.jobsOf('2026-12-24').length], [null, 1], 'สองครั้งแรก')
    await go(60)
    t.eq([api.result.problem?.message, api.result.jobsOf('2026-12-24').length], ['เชื่อมต่อไม่ได้', 1], 'ครั้งที่สาม')
    st.reply = null
    await go(66)
    t.eq(api.result.problem, null)
    // หมดเวลาเข้าสู่ระบบระหว่างที่คำขอวิ่งอยู่ แล้วเพิ่งเปิดแผ่นงาน → ไม่ล้างจอทับที่กำลังพิมพ์
    let answer
    st.reply = async () => ({ ok: false, message: 'เข้าสู่ระบบใหม่', signin: true })
    await go(125)
    st.reply = () => new Promise(r => { answer = r })
    await go(65)
    sheet(true)
    answer({ ok: false, message: 'เข้าสู่ระบบใหม่', signin: true })
    await go(1)
    t.eq([api.result.problem, api.result.jobsOf('2026-12-24')?.length], [null, 1])
    st.reply = async () => ({ ok: false, message: 'เข้าสู่ระบบใหม่', signin: true })
    sheet(false)
    await go(66)
    t.eq(api.result.problem?.signin, true, 'ปิดแผ่นแล้วค่อยบอก')
  }))

  // ---------- หน้า /agenda/share ----------
  t.test('หน้าใช้ร่วมกัน: ยังไม่รัน SQL / โหลดไม่ได้ / คำตอบแปลก / ปกติ', async () => {
    const Page = (await t.load('app/(agenda)/agenda/share/page.tsx')).default
    const open = async reply => {
      fake.asked = 0
      const calls = []
      fake.client = () => ({ rpc: async (...a) => { calls.push(a); return reply() } })
      const h = renderToStaticMarkup(await Page())
      t.eq([fake.asked, calls], [1, [['agd_team_get']]], 'ตรวจสิทธิ์ก่อน แล้วถามครั้งเดียว')
      return h
    }
    let h = await open(() => ({ data: null, error: MISSING }))
    t.ok(h.includes(AGENDA_TEAM_SQL_FILE) && h.includes('ใช้ร่วมกัน') && !h.includes('ยังไม่ได้ใช้ร่วมกับใคร'), 'ยังไม่รัน fix-35')
    for (const [reply, why] of [[() => ({ data: null, error: DOWN }), 'เน็ตหลุด'], [() => { throw new Error('x') }, 'โยน error'], [() => ({ data: { what: 1 }, error: null }), 'คำตอบแปลก']]) {
      h = await open(reply)
      t.ok(h.includes('role="alert"') && h.includes('โหลดใหม่') && !h.includes('ยังไม่ได้ใช้ร่วมกับใคร') && !h.includes('ยังไม่มีคนที่เพิ่มได้'), `${why}: บอกว่าโหลดไม่ได้ + ปุ่มโหลดใหม่`)
    }
    h = await open(() => ({ data: TEAM, error: null }))
    t.ok(h.includes('แฟนสมมุติ') && h.includes('คนใหม่สมมุติ'), 'ปกติ')
  })

  t.test('หน้าใช้ร่วมกัน: แอดมิน/พนักงาน × อยู่กลุ่ม/ยังไม่อยู่', async () => {
    const Share = (await t.load('app/(agenda)/agenda/share/ShareClient.tsx')).default
    const show = team => html(Share, { team, problem: '' })
    let h = show(TEAM)
    t.ok(h.includes('<span class="chip">คุณ</span>') && h.includes('aria-label="เอา แฟนสมมุติ ออก"') && h.includes('เลิกใช้ร่วมกัน'), 'แอดมินในกลุ่ม')
    t.ok(h.includes('aria-label="เพิ่ม คนใหม่สมมุติ"') && text(h).includes('ชื่อผู้ใช้ newone') && h.includes('href="/users"') && text(h).includes('ตารางงานประจำตัว'), 'เพิ่มคน + บอกทางถ้าไม่เห็นชื่อ')
    h = show(ALONE)
    t.ok(text(h).includes('ยังไม่ได้ใช้ร่วมกับใคร') && !h.includes('เลิกใช้ร่วมกัน') && h.includes('คนใหม่สมมุติ'), 'แอดมินยังไม่มีกลุ่ม')
    t.ok(text(show({ ...ALONE, choices: [] })).includes('ยังไม่มีคนที่เพิ่มได้'), 'ไม่มีใครให้เพิ่ม')
    h = show(staff(TEAM))
    t.ok(h.includes('แฟนสมมุติ') && h.includes('เลิกใช้ร่วมกัน') && !h.includes('เอาออก') && !h.includes('/users') && !h.includes('เพิ่มคน'), 'พนักงานในกลุ่ม: เห็นว่าใช้กับใคร ออกเองได้')
    h = show(staff(ALONE))
    t.ok(text(h).includes('ให้แอดมินเปิดให้') && !h.includes('<button') && !h.includes('/users'), 'พนักงานไม่มีกลุ่ม')
  })

  /** กดหน้าใช้ร่วมกันจริง: หาปุ่มจากข้อความ/ชื่ออ่านจอ */
  async function openShare(team) {
    const Share = (await import(pathToFileURL(path.join(t.repo, 'app/(agenda)/agenda/share/ShareClient.tsx')).href + '?harness')).default
    fake.refreshed = 0
    const acts = []
    fake.reply = { ok: true }
    fake.act = async (...a) => { acts.push(a); if (fake.reply instanceof Error) throw fake.reply; return fake.reply }
    const api = mountHook(Share, { team, problem: '' })
    const all = (el, hit, out = []) => {
      if (Array.isArray(el)) for (const c of el) all(c, hit, out)
      else if (el && typeof el === 'object') { if (hit(el)) out.push(el); all(el.props?.children, hit, out) }
      return out
    }
    const words = el => (Array.isArray(el) ? el.map(words).join('') : el && typeof el === 'object' ? words(el.props?.children) : typeof el === 'string' || typeof el === 'number' ? String(el) : '')
    const btn = label => all(api.result, e => e.type === 'button' && (e.props['aria-label'] ?? words(e)) === label)[0]
    return {
      acts, api, words: () => words(api.result), btn,
      role: r => all(api.result, e => e.props?.role === r).map(words),
      async press(label) {
        const b = btn(label)
        if (!b) throw new Error(`ไม่มีปุ่ม "${label}"`)
        const p = b.props.onClick()
        api.flush()
        await p
        for (let i = 0; i < 6; i++) { await Promise.resolve(); api.flush() }
      },
    }
  }

  t.test('เพิ่มคน: ต้องยืนยันก่อน บอกว่าเห็นและแก้งานกันได้ทุกงานทั้งเก่าและใหม่ ; ยกเลิกได้ ; ไม่สำเร็จ = บอกเหตุ ลองใหม่ได้', async () => {
    const s = await openShare(ALONE)
    await s.press('เพิ่ม คนใหม่สมมุติ')
    t.eq(s.acts, [], 'ยังไม่ส่งอะไร')
    t.ok(s.words().includes('คุณกับ คนใหม่สมมุติ จะเห็น แก้ และลบงานของกันได้ทุกงาน ทั้งงานที่ลงไว้แล้วและงานที่จะลงต่อไป'), s.words())
    await s.press('ยังไม่เพิ่ม')
    t.ok(!s.btn('ยืนยันเพิ่ม') && s.btn('เพิ่ม คนใหม่สมมุติ'), 'ยกเลิก')
    await s.press('เพิ่ม คนใหม่สมมุติ')
    fake.reply = { ok: false, message: 'คนนี้ใช้ตารางร่วมกับคนอื่นอยู่' }
    await s.press('ยืนยันเพิ่ม')
    t.eq([s.acts, s.role('alert'), fake.refreshed], [[['add', NEW]], ['คนนี้ใช้ตารางร่วมกับคนอื่นอยู่'], 0])
    fake.reply = new Error('fetch failed')
    await s.press('ยืนยันเพิ่ม')
    t.ok(s.role('alert')[0].includes('ตรวจอินเทอร์เน็ต'), 'เน็ตหลุด')
    fake.reply = { ok: true }
    await s.press('ยืนยันเพิ่ม')
    t.eq([s.role('alert'), s.role('status').length, fake.refreshed, !!s.btn('ยืนยันเพิ่ม')], [[], 1, 1, false])
  })

  t.test('เอาออก/เลิกใช้ร่วมกัน: ต้องยืนยัน บอกว่าต่างคนเห็นเฉพาะงานที่ตัวเองลง งานไม่หาย ; กดซ้อนไม่ส่งซ้ำ', async () => {
    let s = await openShare(TEAM)
    await s.press('เอา แฟนสมมุติ ออก')
    t.ok(s.words().includes('ต่างคนจะเห็นเฉพาะงานที่ตัวเองลงไว้ (งานจาก b.oncloud เห็นต่อเฉพาะคนที่มีสิทธิ์ใช้ b.oncloud) งานไม่หาย') && s.acts.length === 0, s.words())
    const yes = s.btn('ยืนยันเอาออก')
    await Promise.all([yes.props.onClick(), yes.props.onClick()])
    t.eq(s.acts, [['off', YOU]])
    const three = { ...TEAM, members: [...TEAM.members, { id: NEW, name: 'คนที่สาม', me: false }] }
    s = await openShare(three)
    await s.press('เอา แฟนสมมุติ ออก')
    t.ok(s.words().includes('แฟนสมมุติ จะเห็นเฉพาะงานที่ตัวเองลงไว้ และคนที่เหลือจะไม่เห็นงานของ แฟนสมมุติ'), 'กลุ่ม 3 คน')
    s = await openShare(staff(TEAM))
    await s.press('เลิกใช้ร่วมกัน')
    t.ok(s.words().includes('ต้องให้แอดมินเพิ่มให้ใหม่') && s.acts.length === 0, 'พนักงานกลับเข้าเองไม่ได้ — บอกก่อน')
    await s.press('ยืนยันเลิกใช้ร่วมกัน')
    t.eq([s.acts, fake.refreshed], [[['off', ME]], 1])
  })

  t.test('คำสั่งของหน้า: เข้าสู่ระบบ + สิทธิ์ + เพิ่มได้เฉพาะแอดมิน + id ถูกรูปแบบ ; ไม่โยน error', async () => {
    const A = await t.load('app/(agenda)/agenda/share/actions.ts')
    const run = async (fn, id, { session = { can: true, role: 'admin' }, reply = { data: null, error: null } } = {}) => {
      const calls = []
      fake.session = session
      fake.client = () => ({ rpc: async (...a) => { calls.push(a); if (reply instanceof Error) throw reply; return reply } })
      return [await A[fn](id), calls]
    }
    t.eq(await run('addTeamMemberAction', NEW), [{ ok: true }, [['agd_team_add', { p_user: NEW }]]])
    t.eq(await run('removeTeamMemberAction', ME, { session: { can: true, role: 'staff' }, reply: { data: true, error: null } }), [{ ok: true }, [['agd_team_off', { p_user: ME }]]], 'พนักงานออกเอง')
    t.eq((await run('removeTeamMemberAction', YOU, { reply: { data: false, error: null } }))[0], { ok: true }, 'ออกไปก่อนแล้ว')
    for (const fn of ['addTeamMemberAction', 'removeTeamMemberAction']) {
      for (const [id, opt, why] of [[NEW, { session: null }, 'ไม่ได้เข้าสู่ระบบ'], [NEW, { session: { can: false, role: 'admin' } }, 'ไม่มีสิทธิ์'], ['x', {}, 'id ผิด'], [null, {}, 'ไม่มี id'], [{ id: NEW }, {}, 'id เป็นวัตถุ']]) {
        const [r, calls] = await run(fn, id, opt)
        t.ok(!r.ok && /[฀-๿]/.test(r.message) && calls.length === 0, `${fn}: ${why}`)
      }
      t.ok((await run(fn, NEW, { reply: { data: null, error: MISSING } }))[0].message.includes(AGENDA_TEAM_SQL_FILE), `${fn}: ยังไม่รัน SQL`)
      t.ok(/[฀-๿]/.test((await run(fn, NEW, { reply: new Error('boom') }))[0].message), `${fn}: ฐานข้อมูลล่ม`)
    }
    t.eq(await run('addTeamMemberAction', NEW, { session: { can: true, role: 'staff' } }), [{ ok: false, message: 'เฉพาะแอดมินเพิ่มคนได้' }, []])
  })

  t.test('เมนู "ใช้ร่วมกัน" อยู่ในร้านตารางงานร้านเดียว', () => {
    const src = t.readText('components/layout/Sidebar.tsx')
    t.eq((src.match(/\/agenda\/share/g) ?? []).length, 1)
    t.ok(/AGENDA_NAV_ITEMS[^=]*= \[[^\]]*\{ href: '\/agenda\/share',\s+label: 'ใช้ร่วมกัน',\s+icon: Users,\s+perm: null \}/.test(src))
  })

  // ---------- ลบผู้ใช้ ----------
  t.test('ลบผู้ใช้ที่ใช้ตารางร่วมกันอยู่: บอกให้เอาออกก่อน + งานจะหายตามบัญชี ; กรณีอื่นข้อความเดิม', async () => {
    const { deleteUserAction } = await t.load('app/(dashboard)/users/actions.ts')
    const table = row => ({ select: () => ({ eq: () => ({ maybeSingle: async () => row }) }) })
    const del = async (team, error) => {
      const asked = []
      fake.revalidated = null
      fake.client = () => ({ auth: { getUser: async () => ({ data: { user: { id: ME } } }) }, from: () => table({ data: { role: 'admin', permissions: {} }, error: null }) })
      fake.admin = () => ({
        from: name => { asked.push(name); return table(name === 'agd_team' ? team : { data: { id: YOU, email: 'x@newcute.com', role: 'staff', permissions: {} }, error: null }) },
        auth: { admin: { deleteUser: async id => { asked.push(`ลบ ${id}`); return { error } } } },
      })
      return { r: await deleteUserAction(YOU), asked }
    }
    const DB = { message: 'Database error deleting user' }
    const inTeam = await del({ data: { user_id: YOU }, error: null }, DB)
    for (const w of ['ใช้ตารางงานร่วมกับคนอื่นอยู่', 'เมนู "ใช้ร่วมกัน"', 'งานในตารางที่คนนี้ลงไว้จะถูกลบไปด้วย']) t.ok(inTeam.r.error?.includes(w), w)
    const old = 'ลบผู้ใช้นี้ไม่ได้ เพราะมีประวัติการขาย'
    t.ok((await del({ data: null, error: null }, DB)).r.error.startsWith(old), 'ไม่ได้ใช้ร่วมกัน')
    t.ok((await del({ data: null, error: { code: 'PGRST205', message: 'Could not find the table' } }, DB)).r.error.startsWith(old), 'ยังไม่รัน fix-35')
    const good = await del({ data: null, error: null }, null)
    t.eq([good.r, fake.revalidated, good.asked], [{ success: true }, '/users', ['user_profiles', `ลบ ${YOU}`]], 'ลบได้ = เหมือนเดิม ไม่ถามเพิ่ม')
  })
}
