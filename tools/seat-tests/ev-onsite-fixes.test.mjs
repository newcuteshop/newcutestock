// ===== 11/12/2569 แก้หน้างาน (ev-onsite) ก่อนงานจริง — ผลตรวจรอบ 2 =====
// R2-C8  ย้ายโต๊ะ: ที่นั่งถูกเครื่องอื่นเลือกไป → อัปเดตข้อมูลก่อน แล้วให้กดใหม่ (ไม่ส่งที่นั่งชุดเดิมซ้ำ)
// R2-C19 ยกเลิกเช็คอิน walk-in ที่เพิ่มผิด → เสนอ "ลบรายการ walk-in นี้" (seat_delete_parties) + บอกผลของการยกเลิกอย่างเดียว
// R2-C20 สแกน QR ลิงก์สั้นบนชื่อเว็บเฉพาะงาน (https://<ชื่อเว็บ>/p/<token>) ได้
// R2-C21 แถบ "ข้อมูลอาจไม่ล่าสุด" แสดงในโหมดเต็มจอ + โหมดรับซอง (แตะ = ลองใหม่)
// R2-C22 กระดานโต๊ะ: งาน "เด็กไม่นับที่นั่ง" ไม่นับเด็กเป็นที่นั่ง (ตรงกับ tableFills)
// R2-C23 ค้นหาที่โต๊ะลงทะเบียนไม่ตัดคำค้นที่ 40 คำ (หาคนที่มาด้วยลำดับท้ายๆ เจอ) ; ค่าเริ่มต้นยัง 40 (ตรงกับ SQL)
// R2-C24 QR ไม่พบ → ปิดกล้องก่อนขึ้นข้อความ (ไม่ถูกหน้าสแกนบัง)
// R2-C25 "แก้จำนวน" เริ่มจากจำนวนที่บันทึกไว้ล่าสุด + ไม่เช็คอินกลับเงียบๆ หลังเครื่องอื่นยกเลิก
// ไม่แตะเน็ต/ฐานข้อมูล — ชื่อสมมติทั้งหมด
import { createRequire } from 'node:module'
import path from 'node:path'
import { Writable } from 'node:stream'
import { installTsxHooks } from './lib/tsx-hooks.mjs'

export default async function (t) {
  installTsxHooks()
  const req = createRequire(path.join(t.repo, 'package.json'))
  const React = req('react')
  const { renderToStaticMarkup, renderToPipeableStream } = req('react-dom/server')
  const h = React.createElement
  const render = el => new Promise((resolve, reject) => {
    const chunks = []
    const sink = new Writable({
      write(chunk, _enc, cb) { chunks.push(Buffer.from(chunk)); cb() },
      final(cb) { resolve(Buffer.concat(chunks).toString('utf8').replace(/\u0000/g, '')); cb() },
    })
    const s = renderToPipeableStream(el, { onAllReady() { s.pipe(sink) }, onShellError: reject, onError(err) { reject(err) } })
    setTimeout(() => reject(new Error('render timeout')), 10000).unref()
  })
  const text = html => html.replace(/<!-- -->/g, '').replace(/<[^>]+>/g, ' ').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#x27;/g, "'").replace(/\s+/g, ' ')

  let n = 0
  const party = (name, o = {}) => ({
    id: `p${++n}`, event_id: 'e1', name, nickname: null, side: 'groom', group_id: null, adults: 1, kids: 0, members: null,
    phone: null, line_name: null, note: null, vip: false, no_pork: false, vegetarian: false, wheelchair: false, allergy: null, high_chair: 0,
    rsvp: 'pending', rsvp_adults: null, rsvp_kids: null, rsvp_message: null, rsvp_at: null, rsvp_source: null,
    needs_review: false, dup_of: null, source: 'import', token: 't', table_id: null, chairs: null,
    checked_in_at: null, arrived_adults: null, arrived_kids: null, checkin_desk: null, checked_in_by_name: null,
    created_at: '2026-12-01T00:00:00Z', updated_at: '2026-12-01T00:00:00Z', ...o,
  })
  const tbl = (id, code, seats = 10) => ({ id, type: 'table', x: 5, y: 5, w: 1.8, h: 1.8, rot: 0, shape: 'round', code, seats })

  t.test('R2-C8 ย้ายโต๊ะ: chair_taken → อัปเดตข้อมูลก่อน แล้วบอกให้กดย้ายอีกครั้ง', () => {
    const src = t.readText('components/seating/onsite/MoveTableDialog.tsx')
    t.ok(/import \{ UNSURE_MSG, isChairTaken, seatErrorText, seatRpc \} from '@\/components\/seating\/rpc'/.test(src), 'ใช้ isChairTaken ตัวเดียวกับ useAssign')
    t.ok(/if \(res\.answered && isChairTaken\(res\.error\)\) \{[\s\S]*?const fresh = await waitFreshSync\(\{[\s\S]*?sync: store\.sync,[\s\S]*?syncedAt: \(\) => syncAtRef\.current,[\s\S]*?setMsg\(\{\s*tone: 'warn'/.test(src), 'รอข้อมูลใหม่จริงก่อนขึ้นข้อความ (ที่นั่งที่เสนอคิดใหม่)')
    t.ok(/const syncAtRef = useRef\(store\.lastSyncAt\)\s*syncAtRef\.current = store\.lastSyncAt/.test(src), 'อ่านเวลาอัปเดตล่าสุดผ่าน ref')
    t.ok(src.includes('อัปเดตข้อมูลแล้ว ตรวจที่นั่งใหม่แล้วกดย้ายอีกครั้ง'), 'ข้อความไม่บอกให้ "โหลดใหม่" (หน้าต่างไม่มีปุ่มนี้)')
    t.ok(/fresh\s*\?\s*`\$\{why\} — อัปเดตข้อมูลแล้ว[^`]*`\s*:\s*`\$\{why\} — ยังอัปเดตข้อมูลไม่ได้/.test(src), 'อัปเดตไม่ทัน = ไม่บอกว่า "อัปเดตแล้ว"')
    const strip = /\\s\*—\\s\*โหลดใหม่แล้วเลือกอีกครั้ง\\s\*\$/
    t.ok(strip.test(src), 'ตัดท้าย "โหลดใหม่แล้วเลือกอีกครั้ง" ของข้อความจากฐานข้อมูล')
    const re = /\s*—\s*โหลดใหม่แล้วเลือกอีกครั้ง\s*$/
    t.eq('ที่นั่ง 5 โต๊ะ C5 มีแขกเลือกไว้แล้ว (แขกทดสอบ) — โหลดใหม่แล้วเลือกอีกครั้ง'.replace(re, ''), 'ที่นั่ง 5 โต๊ะ C5 มีแขกเลือกไว้แล้ว (แขกทดสอบ)')
    t.ok(/else if \(res\.answered\) setMsg\(\{ tone: 'err', text: seatErrorText\(res\.error\) \}\)/.test(src), 'ข้อผิดพลาดอื่นเหมือนเดิม')
    t.ok(/move\b[\s\S]*store\.parties, party\.id\]/.test(src), 'ที่นั่งที่เสนอคิดจาก store.parties (อัปเดตแล้วคิดใหม่)')
  })

  t.test('R2-C8 waitFreshSync: รอบอัปเดตที่วิ่งค้างอยู่ก่อนถูกปฏิเสธ ไม่นับเป็น "อัปเดตแล้ว"', async () => {
    const { waitFreshSync } = await t.load('components/seating/onsite/onsiteModel.ts')
    // จำลอง EventStore.sync: มีรอบวิ่งอยู่ = จองรอบต่อ (syncAgain) แล้วคืนทันที ; เวลาอัปเดต = ตอนรอบนั้นเสร็จ ; ref เห็นค่าใหม่หลัง render (ตอน sleep)
    const sim = ({ inflight = 0, latency = 300, fail = false } = {}) => {
      const s = { now: 1000, at: 900, atStart: 900, ref: 900, refStart: 900, busy: false, again: false, rpcs: 0, bg: null }
      const complete = start => {
        if (!fail) { s.at = s.now; s.atStart = start }
        s.busy = false
        if (s.again) { s.again = false; s.busy = true; s.rpcs++; s.bg = { start: s.now, done: s.now + latency } }
      }
      if (inflight) { s.busy = true; s.bg = { start: 950, done: 1000 + inflight } }
      const api = {
        sync: async () => {
          if (s.busy) { s.again = true; return }
          s.busy = true
          s.rpcs++
          const start = s.now
          await null
          s.now += latency
          complete(start)
        },
        syncedAt: () => s.ref,
        now: () => s.now,
        sleep: async ms => {
          const end = s.now + ms
          while (s.bg && s.bg.done <= end) { const b = s.bg; s.bg = null; s.now = b.done; complete(b.start) }
          s.now = end
          s.ref = s.at
          s.refStart = s.atStart
        },
      }
      return { s, api }
    }

    const idle = sim()
    t.eq(await waitFreshSync(idle.api), true, 'ไม่มีรอบค้าง → อัปเดตแล้ว')
    t.ok(idle.s.refStart >= 1000, 'ข้อมูลที่เห็นมาจากรอบที่เริ่มหลังถูกปฏิเสธ')
    t.eq(idle.s.rpcs, 1, 'ไม่มีรอบค้าง → ไม่โหลดซ้ำเกินจำเป็น')

    const busy = sim({ inflight: 400 })
    t.eq(await waitFreshSync(busy.api), true, 'มีรอบค้าง → รอรอบต่อไปจนเสร็จ')
    t.ok(busy.s.refStart >= 1000, `ไม่หยุดที่รอบค้าง (เริ่ม 950) — เห็นรอบที่เริ่ม ${busy.s.refStart}`)

    const quick = sim({ inflight: 20, latency: 50 })
    t.eq(await waitFreshSync(quick.api), true, 'รอบค้าง + รอบต่อเสร็จในช่วงรอเดียวกัน → ยังได้ข้อมูลใหม่')
    t.ok(quick.s.refStart >= 1000, 'ข้อมูลใหม่จริง')

    const down = sim({ fail: true })
    t.eq(await waitFreshSync(down.api), false, 'อัปเดตไม่สำเร็จ → ไม่บอกว่าอัปเดตแล้ว')
    t.ok(down.s.now - 1000 <= 5000 + 300 + 150, `ไม่รอนานเกินกำหนด (${down.s.now - 1000} ms)`)

    const downBusy = sim({ inflight: 400, fail: true })
    t.eq(await waitFreshSync(downBusy.api), false, 'มีรอบค้าง + เน็ตล่ม → false')
  })

  t.test('R2-C19 ยกเลิกเช็คอิน walk-in: ปุ่มหลัก = ลบรายการ walk-in ; บอกผลของการยกเลิกอย่างเดียว', async () => {
    const env = ['NEXT_PUBLIC_SUPABASE_URL', 'NEXT_PUBLIC_SUPABASE_ANON_KEY'].map(k => [k, process.env[k]])
    process.env.NEXT_PUBLIC_SUPABASE_URL ||= 'http://127.0.0.1:9'
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||= 'dummy'
    try {
      const { SeatEventContext } = await t.load('components/seating/store/EventStore.tsx')
      const U = await t.load('components/seating/onsite/UndoCheckinDialog.tsx')
      const layout = { room: { w: 20, d: 12 }, view_rot: 0, items: [tbl('tA2', 'A2')] }
      const walk = party('แขกหน้างาน ทดสอบ', {
        source: 'walkin', rsvp: 'yes', rsvp_adults: 3, rsvp_kids: 0, adults: 3, table_id: 'tA2',
        checked_in_at: '2026-12-11T09:00:00Z', arrived_adults: 3, arrived_kids: 0,
      })
      const listed = party('แขกในรายการ ทดสอบ', { rsvp: 'yes', rsvp_adults: 2, rsvp_kids: 0, table_id: 'tA2', checked_in_at: '2026-12-11T09:00:00Z', arrived_adults: 2, arrived_kids: 0 })
      const store = { event: { id: 'e1', kids_take_seat: true, layout }, parties: [walk, listed], partiesById: new Map([[walk.id, walk], [listed.id, listed]]) }
      const inStore = el => h(SeatEventContext.Provider, { value: store }, el)
      const noop = () => {}

      const w = text(await render(inStore(h(U.default, { party: walk, onClose: noop, onDone: noop }))))
      t.ok(w.includes('ลบรายการ walk-in นี้'), 'มีปุ่มลบรายการ walk-in')
      t.ok(w.includes('ยกเลิกเช็คอินอย่างเดียว'), 'ปุ่มรอง = ยกเลิกเช็คอินอย่างเดียว')
      t.ok(/คาดว่าจะมา 3 คน ยังกันที่นั่งที่โต๊ะ A2 และแขกคนอื่นยังเห็นชื่อนี้/.test(w), `บอกผลที่ตามมาชัด — ${w.slice(0, 400)}`)
      const wHtml = await render(inStore(h(U.default, { party: walk, onClose: noop, onDone: noop })))
      t.ok(/class="btn-danger"[^>]*>[\s\S]*?ลบรายการ walk-in นี้/.test(wHtml), 'ลบ = ปุ่มสีหลัก (btn-danger)')
      t.ok(/class="btn-secondary"[^>]*>[\s\S]*?ยกเลิกเช็คอินอย่างเดียว/.test(wHtml), 'ยกเลิกอย่างเดียว = ปุ่มรอง')

      const l = text(await render(inStore(h(U.default, { party: listed, onClose: noop, onDone: noop }))))
      t.ok(!l.includes('walk-in'), 'แขกในรายการ = หน้าต่างเดิม ไม่มีปุ่มลบ')
      t.ok(l.includes('จำนวนที่มาจริงของกลุ่มนี้จะถูกล้าง'), 'ข้อความเดิมของแขกในรายการ')

      const denied = U.walkinDeleteErrorText({ code: '42501', message: 'ไม่มีสิทธิ์ใช้งานระบบผังงานแต่ง' })
      t.ok(denied.startsWith('ลบรายการไม่สำเร็จ — ไม่มีสิทธิ์') && denied.includes('แท็บ "จัดการแขก"'), `ไม่มีสิทธิ์ = บอกทางอื่น — ${denied}`)
      const lost = U.walkinDeleteErrorText({ code: '42501', message: 'กรุณาเข้าสู่ระบบใหม่' })
      t.eq(lost, 'ลบรายการไม่สำเร็จ — กรุณาเข้าสู่ระบบใหม่', 'หลุดออกจากระบบ ≠ ไม่มีสิทธิ์')
      t.eq(U.walkinDeleteErrorText({ code: 'P0001', message: 'งานนี้ถูกเก็บถาวรแล้ว' }), 'ลบรายการไม่สำเร็จ — งานนี้ถูกเก็บถาวรแล้ว')
    } finally {
      for (const [k, v] of env) if (v === undefined) delete process.env[k]; else process.env[k] = v
    }
    const src = t.readText('components/seating/onsite/UndoCheckinDialog.tsx')
    t.ok(/seatRpc\(sb, 'seat_delete_parties', \{\s*p_event_id: store\.event\.id, p_ids: \[party\.id\], p_reason: reason\.trim\(\)\.slice\(0, 300\),\s*\}\)/.test(src), 'ลบด้วย RPC เดิม + เหตุผลที่พิมพ์')
    t.ok(/store\.removeParties\(\[party\.id\]\)/.test(src), 'สำเร็จ = เอาออกจากข้อมูลในเครื่องทันที')
    t.ok(/if \(busyRef\.current \|\| !ok \|\| !store\.event \|\| !walkin\) return/.test(src), 'ลบได้เฉพาะ walk-in + ต้องมีเหตุผล')
    t.ok(/setMsg\(\{ tone: 'warn', text: UNSURE_MSG \}\)\s*\n\s*void store\.sync\(\)\s*\n\s*\}\s*\n\s*return\s*\n\s*\}\s*\n\s*const n = Number/.test(src), 'ไม่รู้ผล = อัปเดตข้อมูล ไม่บอกว่าลบแล้ว')
    t.ok(/seatRpc\(sb, 'seat_undo_checkin'/.test(src), 'ยกเลิกเช็คอินอย่างเดียวยังใช้ RPC เดิม')
    const sql = t.readText('supabase-fix-12-seating.sql')
    const del = sql.slice(sql.indexOf('create or replace function public.seat_delete_parties'), sql.indexOf('create or replace function public.seat_bulk_update_parties'))
    const undo = sql.slice(sql.indexOf('create or replace function public.seat_undo_checkin'), sql.indexOf('create or replace function public.seat_walkin'))
    t.ok(/perform public\.seat_require\(false\)/.test(del) && /seat_require\(false\)/.test(undo), 'สิทธิ์ลบ = สิทธิ์ยกเลิกเช็คอิน (ทีมงานผังงานแต่งทุกคน)')
  })

  t.test('R2-C20 QR ลิงก์สั้นบนชื่อเว็บเฉพาะงาน อ่านได้เหมือนลิงก์เต็ม', async () => {
    const S = await t.load('lib/seating.ts')
    const host = Object.keys(S.SEAT_HOST_EVENTS)[0]
    const slug = S.SEAT_HOST_EVENTS[host]
    const other = 'c'.repeat(32)
    const tok = 'ab'.repeat(16)
    const base = `https://${host}`
    const short = S.seatAbsUrl(base, `/seat/${slug}/p/${tok}`)
    t.eq(short, `${base}/p/${tok}`, 'แอปแจกลิงก์สั้นจริง')
    t.eq(S.parseSeatQrText(short, slug), { token: tok }, 'ลิงก์ส่วนตัวแบบสั้น')
    t.eq(S.parseSeatQrText(`${short}?utm=line`, slug), { token: tok }, 'มี query ต่อท้าย')
    t.eq(S.parseSeatQrText(`${short}/`, slug), { token: tok }, 'มี / ต่อท้าย')
    t.eq(S.parseSeatQrText(`https://${host.toUpperCase()}/p/${tok.toUpperCase()}`, slug), { token: tok }, 'ตัวพิมพ์ใหญ่')
    t.eq(S.parseSeatQrText(`${host}/p/${tok}`, slug), { token: tok }, 'พิมพ์เองไม่มี https://')
    t.eq(S.parseSeatQrText(short, other), { error: 'QR นี้เป็นของงานอื่น' }, 'ชื่อเว็บของงานอื่น')
    t.eq(S.parseSeatQrText(S.seatAbsUrl(base, `/seat/${slug}/t/tA1`), slug), { error: 'นี่คือ QR ของโต๊ะ ไม่ใช่ QR ของแขก' }, 'QR โต๊ะแบบสั้น')
    t.eq(S.parseSeatQrText(S.seatAbsUrl(base, `/seat/${slug}`), slug), { error: 'นี่คือ QR หน้างาน ไม่ใช่ QR ส่วนตัวของแขก — ค้นหาด้วยชื่อแทน' }, 'QR หน้างานแบบสั้น')
    // ของเดิมยังเหมือนเดิม
    t.eq(S.parseSeatQrText(`${base}/seat/${slug}/p/${tok}`, slug), { token: tok }, 'ลิงก์เต็มบนชื่อเว็บเฉพาะงาน (ปุ่ม QR ของฉัน)')
    t.eq(S.parseSeatQrText(`https://newcutestock.vercel.app/seat/${slug}/p/${tok}`, slug), { token: tok }, 'ลิงก์เต็มชื่อเว็บหลัก')
    t.eq(S.parseSeatQrText(`https://example.test/p/${tok}`, slug), { error: 'QR นี้ไม่ใช่ QR ของแขกในระบบนี้' }, 'ลิงก์สั้นของเว็บอื่น = ไม่ใช่ของระบบนี้')
    t.eq(S.parseSeatQrText(tok, slug), { token: tok }, 'โทเคนเปล่า')
    t.ok('error' in S.parseSeatQrText('hello world', slug), 'ข้อความอื่น')
    t.ok('error' in S.parseSeatQrText('http://[bad', slug), 'ลิงก์เสีย = ไม่ throw')
  })

  t.test('R2-C21 แถบข้อมูลอาจไม่ล่าสุด: เต็มจอ + โหมดรับซอง ; แตะ = ลองใหม่', async () => {
    const O = await t.load('components/seating/onsite/StaleBar.tsx')
    const MSG = 'ข้อมูลอาจไม่ล่าสุด — แตะเพื่อลองใหม่'
    const ok = { syncError: null, lastSyncAt: 1 }
    const bad = { syncError: MSG, lastSyncAt: 1765440000000 }
    t.eq(O.onsiteStale(true, 'checkin', bad, ok), { text: MSG, at: bad.lastSyncAt }, 'เต็มจอ: ข้อมูลแขกไม่ล่าสุด')
    t.eq(O.onsiteStale(false, 'checkin', bad, ok), null, 'ไม่เต็มจอ = แถบของหน้างาน (EventShell) แสดงอยู่แล้ว ไม่ซ้ำ')
    t.eq(O.onsiteStale(false, 'envelope', ok, bad), { text: MSG, at: bad.lastSyncAt }, 'รับซองไม่เต็มจอ: บันทึกซองไม่ล่าสุด')
    t.eq(O.onsiteStale(true, 'envelope', ok, bad), { text: MSG, at: bad.lastSyncAt }, 'รับซองเต็มจอ')
    t.eq(O.onsiteStale(true, 'checkin', ok, bad), null, 'โหมดเช็คอินไม่สนบันทึกซอง')
    t.eq(O.onsiteStale(true, 'envelope', ok, ok), null, 'ปกติ = ไม่มีแถบ')
    const bar = renderToStaticMarkup(h(O.default, { text: MSG, at: Date.parse('2026-12-11T06:05:00Z'), onRetry() {} }))
    t.ok(/<button type="button" class="alert-warn min-h-\[44px\] w-full text-left"/.test(bar), 'ปุ่มเต็มแถว ≥ 44px')
    t.ok(text(bar).includes(`${MSG} · อัปเดตล่าสุด 13:05 น.`), `บอกเวลาอัปเดตล่าสุด (เวลาไทย) — ${text(bar)}`)
    const src = t.readText('components/seating/onsite/OnsiteTab.tsx')
    const iHeader = src.indexOf("{full ? 'ออกจากเต็มจอ' : 'เต็มจอ'}")
    const iBar = src.indexOf('{stale && <StaleBar text={stale.text} at={stale.at} onRetry={retrySync} />}')
    const iMode = src.indexOf('aria-label="โหมดหน้างาน"')
    t.ok(iHeader > 0 && iBar > iHeader && iMode > iBar, 'แถบอยู่ใต้หัว (ในกรอบเต็มจอ) ก่อนปุ่มเลือกโหมด')
    t.ok(/import StaleBar, \{ onsiteStale \} from '\.\/StaleBar'/.test(src) && /const stale = onsiteStale\(full, mode, store, book\)/.test(src))
    t.ok(/if \(store\.syncError\) void sync\(\)\r?\n\s+if \(mode === 'envelope' && book\.syncError\) void book\.sync\(\)/.test(src), 'แตะ = ลองใหม่เฉพาะส่วนที่ไม่ล่าสุด')
  })

  t.test('R2-C22 กระดานโต๊ะ: เด็กไม่นับที่นั่ง → ไม่ขึ้น "เกิน" ผิด ; ตรงกับ tableFills', async () => {
    const M = await t.load('components/seating/onsite/onsiteModel.ts')
    const S = await t.load('lib/seating.ts')
    const { default: TableBoard } = await t.load('components/seating/onsite/TableBoard.tsx')
    const B7 = tbl('tB7', 'B7', 10)
    const layout = { room: { w: 20, d: 12 }, view_rot: 0, items: [B7] }
    const at = '2026-12-11T09:00:00Z'
    const fam1 = party('ครอบครัวหนึ่ง ทดสอบ', { table_id: 'tB7', adults: 4, kids: 2, rsvp: 'yes', rsvp_adults: 4, rsvp_kids: 2, checked_in_at: at, arrived_adults: 4, arrived_kids: 2 })
    const fam2 = party('ครอบครัวสอง ทดสอบ', { table_id: 'tB7', adults: 6, kids: 1, rsvp: 'yes', rsvp_adults: 6, rsvp_kids: 1, checked_in_at: at, arrived_adults: 6, arrived_kids: 1 })
    const ps = [fam1, fam2]
    t.eq(M.arrivedByTable(ps, false).get('tB7'), { people: 13, used: 10 }, 'เด็กไม่นับที่นั่ง')
    t.eq(M.arrivedByTable(ps, true).get('tB7'), { people: 13, used: 13 }, 'เด็กนับที่นั่ง')
    t.eq(M.arrivedByTable(ps).get('tB7'), { people: 13, used: 13 }, 'ค่าเริ่มต้น = นับเด็ก (เหมือนเดิม)')
    const fill = S.tableFills(layout, ps, false).get('tB7')
    t.eq([fill.fill, fill.state], [10, 'full'], 'tableFills (เด็กไม่นับ) = เต็มพอดี')

    const off = renderToStaticMarkup(h(TableBoard, { tables: [B7], arrived: M.arrivedByTable(ps, false), selected: null, onSelect() {} }))
    t.ok(text(off).includes('10/10 เต็ม') && text(off).includes('+เด็ก 3'), `แสดง 10/10 เต็ม +เด็ก 3 — ${text(off)}`)
    t.ok(!/เกิน/.test(off) && !/border-red-600/.test(off), 'ไม่ขึ้นเกิน/สีแดง')
    t.ok(/aria-label="โต๊ะ B7 มาแล้ว 10 จาก 10 ที่ และเด็กที่ไม่นับที่นั่ง 3 คน"/.test(off), 'aria-label บอกครบ')

    const on = renderToStaticMarkup(h(TableBoard, { tables: [B7], arrived: M.arrivedByTable(ps, true), selected: null, onSelect() {} }))
    t.ok(text(on).includes('13/10 เกิน') && /border-red-600/.test(on) && !on.includes('+เด็ก'), 'เด็กนับที่นั่ง = เกินจริง (เหมือนเดิม)')
    t.eq(S.tableFills(layout, ps, true).get('tB7').state, 'over', 'ตรงกับ tableFills (นับเด็ก)')

    const kidsOnly = party('เด็กอย่างเดียว ทดสอบ', { table_id: 'tB7', adults: 0, kids: 2, checked_in_at: at, arrived_adults: 0, arrived_kids: 2 })
    const k = renderToStaticMarkup(h(TableBoard, { tables: [B7], arrived: M.arrivedByTable([kidsOnly], false), selected: null, onSelect() {} }))
    t.ok(text(k).includes('0/10') && text(k).includes('+เด็ก 2') && /border-green-600/.test(k), 'มีแต่เด็ก = มาแล้ว (สีว่าง) + บอกจำนวนเด็ก')
    const empty = renderToStaticMarkup(h(TableBoard, { tables: [B7], arrived: new Map(), selected: null, onSelect() {} }))
    t.ok(text(empty).includes('0/10') && /border-gray-300/.test(empty), 'ยังไม่มีใครมา = สีเทาเหมือนเดิม')

    const src = t.readText('components/seating/onsite/OnsiteTab.tsx')
    t.ok(/const arrived = useMemo\(\(\) => arrivedByTable\(parties, kts\), \[parties, kts\]\)/.test(src), 'OnsiteTab ส่ง kids_take_seat ของงาน')
  })

  t.test('R2-C23 ค้นหาที่โต๊ะลงทะเบียนไม่ตัดที่ 40 คำ ; ค่าเริ่มต้นยัง 40 (ตรงกับ SQL)', async () => {
    const Q = await t.load('lib/seatingSearch.ts')
    const M = await t.load('components/seating/onsite/onsiteModel.ts')
    const members = Array.from({ length: 16 }, (_, i) => `สมาชิกคนที่${i + 1} นามสกุลทดสอบ${i + 1}`).join(', ')
    const big = party('คณะทดสอบ โรงเรียนสมมติ', { members, adults: 17 })
    t.eq(Q.seatSearchWords(big.name, big.nickname, big.members).length, 40, 'ค่าเริ่มต้นตัดที่ 40 (เท่ากับ seat_search_words)')
    const all = Q.seatSearchWords(big.name, big.nickname, big.members, Infinity)
    t.ok(all.length > 40, `ไม่ตัด = ครบทุกคำ (${all.length})`)
    t.eq(all.slice(0, 40), Q.seatSearchWords(big.name, big.nickname, big.members), '40 คำแรกเหมือนเดิม')
    const last = 'สมาชิกคนที่16 นามสกุลทดสอบ16'
    t.eq(Q.matchTier(Q.seatSearchWords(big.name, big.nickname, big.members), Q.seatQueryKey(last)), 0, 'ตัดที่ 40 = หาคนที่ 16 ไม่เจอ (ปัญหาเดิม)')
    const words = M.partyWordsMap([big], new Map())
    const hit = Q.searchParties([big], p => words.get(p.id) ?? [], last)
    t.eq(hit.map(r => [r.tier, r.row.id]), [[1, big.id]], 'โต๊ะลงทะเบียนหาคนที่ 16 เจอด้วยชื่อเต็ม')
    t.eq(Q.searchParties([big], p => words.get(p.id) ?? [], 'นามสกุลทดสอบ16').map(r => r.row.id), [big.id], 'หาด้วยนามสกุลเจอ')
    const src = t.readText('components/seating/onsite/onsiteModel.ts')
    t.ok(/seatSearchWords\(p\.name, p\.nickname, p\.members, Infinity\)/.test(src), 'partyWordsMap ส่ง Infinity (โต๊ะลงทะเบียน + ผู้ให้ซอง)')
  })

  t.test('R2-C24 QR ไม่พบ: ปิดกล้องก่อนขึ้นข้อความ ; ตัวกันสแกนซ้อนยังอยู่', () => {
    const o = t.readText('components/seating/onsite/OnsiteTab.tsx')
    t.ok(/\} else \{\r?\n\s+\/\/[^\n]*\r?\n\s+setScanning\(false\)\r?\n\s+setToast\(\{ ok: false, text: 'ไม่พบแขกจาก QR นี้/.test(o), 'setScanning(false) ก่อน setToast')
    t.ok(/if \(gen !== scanGen\.current \|\| !scanningRef\.current\) return/.test(o), 'สแกนใหม่/ปิดกล้อง = เลิกหารอบก่อน (คงเดิม)')
    t.eq((o.match(/ไม่พบแขกจาก QR นี้/g) ?? []).length, 1)
  })

  t.test('R2-C25 แก้จำนวน: เริ่มจากจำนวนที่บันทึกไว้ ; เครื่องอื่นยกเลิกแล้ว = ไม่เช็คอินกลับเงียบๆ', () => {
    const c = t.readText('components/seating/onsite/CheckinDialog.tsx')
    t.ok(/function startEdit\(\) \{\r?\n\s+if \(!party\) return\r?\n\s+setMsg\(null\)\r?\n\s+setAdults\(party\.arrived_adults \?\? 0\)\r?\n\s+setKids\(party\.arrived_kids \?\? 0\)\r?\n\s+setEditing\(true\)/.test(c), 'ตั้งตัวเลขจาก arrived_* ทุกครั้งที่กดแก้จำนวน')
    t.ok(/<button type="button" className="btn-secondary" onClick=\{startEdit\}>/.test(c), 'ปุ่มแก้จำนวนใช้ startEdit')
    t.ok(/if \(editing && !party\.checked_in_at\) \{\r?\n\s+setEditing\(false\)\r?\n\s+setMsg\(\{ tone: 'warn', text: 'กลุ่มนี้ถูกยกเลิกเช็คอินจากเครื่องอื่นแล้ว/.test(c), 'ข้อมูลล่าสุดถูกยกเลิกแล้ว = ไม่ส่ง seat_checkin')
    const iGuard = c.indexOf('if (editing && !party.checked_in_at)')
    const iRpc = c.indexOf("seatRpc(sb, 'seat_checkin'")
    t.ok(iGuard > 0 && iGuard < iRpc, 'ตรวจก่อนเรียก RPC')
    t.ok(/if \(update && fresh\?\.checked_in_at && party\.checked_in_at\) \{\r?\n\s+const was = Date\.parse\(party\.checked_in_at\)\r?\n\s+const now = Date\.parse\(fresh\.checked_in_at\)\r?\n\s+if \(Number\.isFinite\(was\) && Number\.isFinite\(now\) && was !== now\) \{/.test(c), 'เวลาเช็คอินเปลี่ยน = ฐานข้อมูลเช็คอินใหม่ → บอกตรงๆ')
    const iCheck = c.indexOf('if (update && fresh?.checked_in_at')
    const iDone = c.indexOf("onDone(update ? `แก้จำนวนของ")
    t.ok(iCheck > 0 && iCheck < iDone, 'ก่อนขึ้น "แก้จำนวน…แล้ว"')
  })
}
