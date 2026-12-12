// ===== 11/12/2569 แก้ก่อนงานจริง (ผลตรวจกลุ่มเก้าอี้ ev-chairs) =====
// - R2-C6 หน้าต่างเลือกที่นั่ง: แตะเก้าอี้ของกลุ่มที่ไม่ต้องใช้ที่นั่งแล้ว = คืนทั้งหมด (เดิมคืนตัวเดียว → seat_assign ปฏิเสธทั้งชุด)
//         + ข้อผิดพลาดแสดงในหน้าต่างเสมอ (เดิมไปโทสต์ของหน้าที่ถูกหน้าต่างบนมือถือบัง)
// - R2-C7 กลุ่มที่มีเก้าอี้ไม่ครบ (เช็คอินมาเพิ่ม): นับ "ยังเลือกไม่ครบ" + ชิป "ขาด N" + เริ่มที่กลุ่มนี้ + เรียงอัตโนมัติเติมติดกับเก้าอี้เดิม
// - R2-C5 แตะเก้าอี้ว่างของโต๊ะไม่มีเลขที่นั่ง: เปิดเลขแล้วแต่จัดไม่สำเร็จ (ยกเลิกตอนถามจัดเกิน / ผิดพลาด) = ปิดเลขที่นั่งกลับ
// - ตรวจซ้ำ: ไม่รู้ผล = ไม่ขึ้นต้น "ยังไม่ได้บันทึก" · ระหว่างเปิด/จัด/ปิดเลขที่นั่ง แตะจัดอีกชุด = รอก่อน (กันปิดเลขกลับไม่ได้)
// รันหน้าต่าง/hook จริงบน React ปลอม (lib/hook-harness.mjs) — ร้าน/RPC/Supabase เป็นของปลอมในไฟล์นี้ ไม่แตะเน็ต/ฐานข้อมูล
// ข้อมูลสมมติทั้งหมด (ไม่ใช้ชื่อคนจริง)
import path from 'node:path'
import { registerHooks } from 'node:module'
import { pathToFileURL } from 'node:url'
import { installTsxHooks } from './lib/tsx-hooks.mjs'
import * as H from './lib/hook-harness.mjs'

// โมดูลปลอมเฉพาะไฟล์ที่ชุดนี้โหลดด้วย '?harness&evc=1' (ไฟล์อื่น/ชุดทดสอบอื่นไม่โดน)
const UNSURE = 'ไม่แน่ใจว่าบันทึกแล้วหรือยัง (ข้อความทดสอบ)'
const MOCKS = {
  '@/components/seating/store/EventStore': 'export const useSeatEvent = () => globalThis.__evc.store',
  '@/components/seating/map/ChairButtonGrid': 'export default function ChairButtonGrid() { return null }\nexport function useBoxWidth() { return [{ current: null }, 320] }',
  '@/lib/supabase/client': 'export function createClient() { return {} }',
  '@/components/seating/rpc': [
    'export const seatRpc = (...a) => globalThis.__evc.rpc(...a)',
    "export const isLayoutConflict = e => !!e && typeof e.message === 'string' && e.message.includes('ผังนี้ถูกแก้ไขจากเครื่องอื่น')",
    "export const seatErrorText = e => (e && e.message) || 'ผิดพลาด'",
    `export const UNSURE_MSG = ${JSON.stringify(UNSURE)}`,
  ].join('\n'),
}
let mocked = false
function installMocks() {
  if (mocked) return
  mocked = true
  registerHooks({
    resolve(specifier, context, next) {
      if (context.parentURL && context.parentURL.includes('evc=1') && Object.prototype.hasOwnProperty.call(MOCKS, specifier)) {
        return { url: `data:text/javascript,${encodeURIComponent(MOCKS[specifier])}`, format: 'module', shortCircuit: true }
      }
      return next(specifier, context)
    },
  })
}

/** ไล่ต้นไม้ element (props.children + props.footer) */
function walk(node, out = []) {
  if (node === null || node === undefined || typeof node === 'boolean') return out
  if (Array.isArray(node)) { for (const n of node) walk(n, out); return out }
  if (typeof node !== 'object') return out
  if (node.props) {
    out.push(node)
    walk(node.props.children, out)
    walk(node.props.footer, out)
  }
  return out
}
function textOf(node) {
  if (node === null || node === undefined || typeof node === 'boolean') return ''
  if (typeof node === 'string' || typeof node === 'number') return String(node)
  if (Array.isArray(node)) return node.map(textOf).join('')
  if (node.props) return textOf(node.props.children)
  return ''
}
const tick = () => new Promise(r => setTimeout(r, 0))

export default async function (t) {
  installTsxHooks()
  H.installHookHarness()
  installMocks()
  const C = await t.load('lib/seatingChairs.ts')
  const CM = await t.load('components/seating/guests/chairMoves.ts')
  const harness = rel => import(`${pathToFileURL(path.join(t.repo, rel)).href}?harness&evc=1`)
  const { default: ChairPickerDialog } = await harness('components/seating/guests/ChairPickerDialog.tsx')
  const { useRunAssign } = await harness('components/seating/guests/useRunAssign.ts')

  let n = 0
  const party = (name, o = {}) => ({
    id: `p${String(++n).padStart(3, '0')}`, event_id: 'e1', name, nickname: null, side: 'groom', group_id: null, adults: 1, kids: 0, members: null,
    phone: null, line_name: null, note: null, vip: false, no_pork: false, vegetarian: false, wheelchair: false, allergy: null, high_chair: 0,
    rsvp: 'pending', rsvp_adults: null, rsvp_kids: null, rsvp_message: null, rsvp_at: null, rsvp_source: null,
    needs_review: false, dup_of: null, source: 'import', token: 't', table_id: null, chairs: null,
    checked_in_at: null, arrived_adults: null, arrived_kids: null, checkin_desk: null, checked_in_by_name: null,
    created_at: `2026-12-01T00:00:${String(n).padStart(2, '0')}Z`, updated_at: '2026-12-01T00:00:00Z', ...o,
  })
  const rb = { id: 'tC', type: 'table', x: 5, y: 5, rot: 0, shape: 'round', role: 'guest', w: 1.8, h: 1.8, seats: 8, code: 'C5' }
  const R = { ...rb, seatno: C.defaultSeatNo(rb, 1) } // r1..r8 = 1..8 (รอบโต๊ะ)
  const doc = { room: { w: 20, d: 12 }, view_rot: 0, items: [R] }

  /** เปิดหน้าต่างเลือกที่นั่งบน React ปลอม — assign ปลอมจดทุกครั้งที่ถูกเรียก */
  function openPicker(parties, o = {}) {
    globalThis.__evc = {
      store: { event: { id: 'e1', kids_take_seat: true, layout: doc }, parties, groups: [], sync: async () => {} },
    }
    const calls = []
    const reply = o.reply ?? (() => 'applied')
    const props = {
      tableId: 'tC', focusPartyId: o.focus, locked: false, onClose: () => { calls.closed = true }, notify: o.notify,
      assign: async (moves, successText, opts) => { calls.push({ moves, successText, opts }); return reply(opts) },
    }
    const h = H.mountHook(ChairPickerDialog, props)
    const all = () => walk(h.result)
    const ui = {
      h, calls,
      subtitle: () => h.result.props.subtitle,
      tap: key => { all().find(e => typeof e.props.onChairTap === 'function').props.onChairTap(key); h.flush() },
      chip: id => all().find(e => e.key === id && e.props.role === 'radio'),
      pickGroup: id => { ui.chip(id).props.onClick(); h.flush() },
      button: label => all().find(e => e.type === 'button' && textOf(e.props.children).includes(label)),
      status: () => textOf(all().find(e => e.props['aria-live'] === 'polite')),
      messages: () => all().filter(e => typeof e.props.text === 'string' && e.props.tone === 'warn').map(e => e.props.text),
      hint: () => textOf(all().find(e => e.props.role === 'status')),
      save: async () => { ui.button('บันทึกที่นั่ง').props.onClick(); await tick(); await tick(); h.flush() },
    }
    return ui
  }

  // ---------------------------------------------------------------------------
  t.test('R2-C6: เลือกกลุ่มที่ไม่ต้องใช้ที่นั่งแล้วแตะเก้าอี้ของเขา = คืนทั้งหมด → บันทึกพร้อมกลุ่มอื่นได้', async () => {
    const P = party('กลุ่มทดสอบ ไม่มา', { table_id: 'tC', chairs: ['r1', 'r2'], adults: 2, rsvp: 'no' })
    const Q = party('กลุ่มทดสอบ มาสอง', { table_id: 'tC', adults: 2 })
    const ui = openPicker([P, Q], { focus: P.id })
    ui.tap('r3')
    t.ok(ui.hint().includes('แตะที่นั่งของกลุ่มนี้เพื่อคืนทั้งหมด'), `คำแนะนำบอกว่าคืนทั้งหมด: ${ui.hint()}`)
    ui.tap('r1')
    t.eq(ui.status(), 'กำลังเลือกให้ กลุ่มทดสอบ ไ. (0/0 ที่)', 'แตะตัวเดียว = คืนทั้ง 1–2 (เดิมเหลือ r2 = เซิร์ฟเวอร์ปฏิเสธทั้งชุด)')
    t.ok(textOf(ui.chip(P.id)).includes('ยังไม่เลือก'), `ชิปไม่มีที่นั่งแล้ว: ${textOf(ui.chip(P.id))}`)
    ui.pickGroup(Q.id)
    ui.tap('r3')
    ui.tap('r4')
    await ui.save()
    t.eq(ui.calls.length, 1, 'บันทึกครั้งเดียว')
    const byId = new Map(ui.calls[0].moves.map(m => [m.party_id, m]))
    t.eq(byId.get(P.id), { party_id: P.id, table_id: 'tC', chairs: [], same_table: true }, 'กลุ่มที่ไม่มา: ส่ง [] (คืนทั้งหมด) เท่านั้น')
    t.eq(byId.get(Q.id), { party_id: Q.id, table_id: 'tC', chairs: ['r3', 'r4'], same_table: true })
    t.ok(ui.calls.closed === true, 'สำเร็จ = ปิดหน้าต่าง')
  })

  t.test('R2-C6: แตะเก้าอี้ของกลุ่มที่ไม่มาให้กลุ่มอื่น = คืนของเขาทั้งหมดเหมือนเดิม', async () => {
    const P = party('กลุ่มทดสอบ รอตรวจ', { table_id: 'tC', chairs: ['r1', 'r2'], adults: 2, needs_review: true })
    const Q = party('กลุ่มทดสอบ มาหนึ่ง', { table_id: 'tC', adults: 1 })
    const ui = openPicker([P, Q], { focus: Q.id })
    ui.tap('r2')
    await ui.save()
    const byId = new Map(ui.calls[0].moves.map(m => [m.party_id, m]))
    t.eq([byId.get(P.id)?.chairs, byId.get(Q.id)?.chairs], [[], ['r2']])
  })

  t.test('R2-C6: ข้อผิดพลาดแสดงในหน้าต่างเสมอ (ไม่มี notify) · สำเร็จยังไปโทสต์ของหน้า', async () => {
    const A = party('กลุ่มทดสอบ เอ', { table_id: 'tC', adults: 2 })
    const err = 'กลุ่ม "กลุ่มทดสอบ เอ" ใช้ 2 ที่ — เลือกที่นั่งได้ไม่เกิน 2 ที่'
    const ui = openPicker([A], { reply: opts => { opts?.onError?.(err); return 'failed' } })
    ui.tap('r1')
    await ui.save()
    const opts = ui.calls[0].opts
    t.ok(opts && typeof opts.onError === 'function' && opts.notify === undefined, 'ไม่มี notify = ส่ง onError (ข้อความสำเร็จยังไปโทสต์ของหน้า)')
    t.eq(ui.messages(), [`ยังไม่ได้บันทึก — ${err}`], 'เห็นข้อความจริงในหน้าต่าง (เดิมเห็นแค่ "โหลดใหม่")')
    t.ok(ui.button('โหลดใหม่'), 'ยังมีปุ่มโหลดใหม่')
    t.ok(ui.calls.closed !== true, 'ไม่สำเร็จ = ไม่ปิดหน้าต่าง (ร่างยังอยู่)')
    // ไม่มีข้อความ (เช่น เซิร์ฟเวอร์ตอบ applied ≠ true) = ข้อความโหลดใหม่แบบเดิม
    const ui2 = openPicker([party('กลุ่มทดสอบ บี', { table_id: 'tC', adults: 1 })], { reply: () => 'failed' })
    ui2.tap('r5')
    await ui2.save()
    t.eq(ui2.messages(), ['ยังไม่ได้บันทึก — โหลดข้อมูลล่าสุดแล้วเลือกใหม่อีกครั้ง'])
    // เปิดจากหน้าต่างโต๊ะ (มี notify) = แบบเดิม
    const got = []
    const ui3 = openPicker([party('กลุ่มทดสอบ ซี', { table_id: 'tC', adults: 1 })], { notify: x => got.push(x), reply: opts => { opts.notify({ ok: false, text: 'ผิดพลาดทดสอบ' }); return 'failed' } })
    ui3.tap('r6')
    await ui3.save()
    t.ok(typeof ui3.calls[0].opts.notify === 'function' && ui3.calls[0].opts.onError === undefined)
    t.eq(ui3.messages(), ['ยังไม่ได้บันทึก — ผิดพลาดทดสอบ'])
    t.eq(got, [], 'ข้อผิดพลาดไม่ไปหน้าต่างโต๊ะ')
  })

  t.test('R2-C6 (ตรวจซ้ำ): ไม่รู้ผล (เน็ตหลุด) = ข้อความ "ไม่แน่ใจ" อย่างเดียว ไม่ขึ้นต้น "ยังไม่ได้บันทึก"', async () => {
    const A = party('กลุ่มทดสอบ เน็ตหลุด', { table_id: 'tC', adults: 1 })
    const ui = openPicker([A], { reply: opts => { opts.onError(UNSURE); return 'failed' } })
    ui.tap('r2')
    await ui.save()
    t.eq(ui.messages(), [UNSURE], 'อาจบันทึกไปแล้ว — ไม่บอกว่ายังไม่ได้บันทึก')
    t.ok(ui.button('โหลดใหม่'), 'ยังมีปุ่มโหลดใหม่ (ดูที่นั่งล่าสุด)')
    // เปิดจากหน้าต่างโต๊ะ (มี notify) = กติกาเดียวกัน
    const ui2 = openPicker([party('กลุ่มทดสอบ เน็ตหลุดสอง', { table_id: 'tC', adults: 1 })], { notify: () => {}, reply: opts => { opts.notify({ ok: false, text: UNSURE }); return 'failed' } })
    ui2.tap('r3')
    await ui2.save()
    t.eq(ui2.messages(), [UNSURE])
  })

  t.test('R2-C6: useAssign ส่งข้อผิดพลาดให้ onError · สำเร็จไปทางเดิม (ตรวจโค้ด)', () => {
    const src = t.readText('components/seating/guests/useAssign.tsx')
    t.ok(/onError\?: \(text: string\) => void/.test(src), 'AssignOpts.onError')
    t.ok(/const base: Notify = opts\?\.notify \?\? \(t => notifyRef\.current\(t\)\)/.test(src) &&
      /const say: Notify = t => \{ if \(!t\.ok && onError\) onError\(t\.text\); else base\(t\) \}/.test(src), 'ข้อผิดพลาด → onError ; สำเร็จ → notify/โทสต์ของหน้า')
    const picker = t.readText('components/seating/guests/ChairPickerDialog.tsx')
    t.ok(/chairs: noSeat\.has\(id\) \? \[\] : chairsOf\(id\)/.test(picker), 'กันซ้ำตอนบันทึก: กลุ่มที่ไม่ใช้ที่นั่งส่ง [] เท่านั้น')
  })

  // ---------------------------------------------------------------------------
  t.test('R2-C7: กลุ่มที่เช็คอินมาเพิ่มจนเก้าอี้ไม่ครบ — นับ/ชิป "ขาด"/เริ่มที่กลุ่มนี้/เรียงอัตโนมัติเติมให้', async () => {
    const B = party('กลุ่มทดสอบ บีก่อน', { table_id: 'tC', chairs: ['r5', 'r6'], adults: 2 })
    const A = party('กลุ่มทดสอบ เอเพิ่ม', { table_id: 'tC', chairs: ['r1', 'r2'], adults: 2, arrived_adults: 3, checked_in_at: '2026-12-11T09:00:00Z' })
    t.eq(CM.seatNoteOf(doc, A, true)?.text, 'ยังไม่เลือกที่นั่ง 1 ที่', 'รายชื่อแขกบอกขาด 1 ที่')
    const ui = openPicker([B, A])
    t.ok(ui.subtitle().includes('ยังเลือกไม่ครบ 1 กลุ่ม'), `หัวหน้าต่างนับกลุ่มนี้: ${ui.subtitle()}`)
    t.ok(ui.status().startsWith('กำลังเลือกให้ กลุ่มทดสอบ เ'), `เริ่มที่กลุ่มที่ยังไม่ครบ (เดิมเริ่มที่กลุ่มแรก): ${ui.status()}`)
    t.ok(textOf(ui.chip(A.id)).includes('ขาด 1'), `ชิปบอกขาด: ${textOf(ui.chip(A.id))}`)
    t.ok(!textOf(ui.chip(B.id)).includes('ขาด'), 'กลุ่มที่ครบแล้วไม่มี "ขาด"')
    ui.button('เรียงให้อัตโนมัติ').props.onClick()
    ui.h.flush()
    t.ok(textOf(ui.chip(A.id)).includes('ที่ 1–3') && !textOf(ui.chip(A.id)).includes('ขาด'), `เติมเก้าอี้ 3 ติดกัน: ${textOf(ui.chip(A.id))}`)
    t.ok(ui.subtitle().includes('ยังเลือกไม่ครบ 0 กลุ่ม'))
    await ui.save()
    const byId = new Map(ui.calls[0].moves.map(m => [m.party_id, m]))
    t.eq(byId.get(A.id)?.chairs, ['r1', 'r2', 'r3'], 'เก้าอี้เดิมอยู่ก่อน (N ตัวแรกตามลำดับที่เลือก — fix-19) + ตัวที่เติม')
    t.eq(byId.has(B.id), false, 'กลุ่มที่ไม่เปลี่ยนไม่ถูกส่ง')
  })

  t.test('R2-C7: autoArrangeChairs / topUpChairs (ฟังก์ชันล้วน)', () => {
    // ข้างหน้าไม่ว่าง → ติดอีกฝั่ง (รอบโต๊ะ: 8 ติดกับ 1)
    t.eq(CM.topUpChairs(R, new Set(['r1', 'r2', 'r3', 'r4']), ['r1', 'r2'], 1), ['r8'])
    t.eq(CM.topUpChairs(R, new Set(['r1', 'r2']), ['r1', 'r2'], 2), ['r3', 'r4'], 'ฝั่งเลขมากกว่าก่อน')
    t.eq(CM.topUpChairs(R, new Set(['r5', 'r6', 'r3']), ['r5', 'r6'], 1), ['r7'])
    // ไม่มีเก้าอี้ว่างติดกัน = ที่ว่างอื่นของโต๊ะ (ไม่ทับใคร)
    t.eq(CM.topUpChairs(R, new Set(['r1', 'r2', 'r3', 'r8', 'r5']), ['r1', 'r2'], 1), ['r4'])
    t.eq(CM.topUpChairs(R, new Set(['r1', 'r2', 'r3', 'r4', 'r5', 'r6', 'r7', 'r8']), ['r1'], 1), [], 'เต็มโต๊ะ = ไม่ได้')
    t.eq(CM.topUpChairs(R, new Set(), ['r1'], 0), [])
    const rows = [
      { id: 'b', need: 2, chairs: ['r3', 'r4'] },
      { id: 'a', need: 3, chairs: ['r1', 'r2'] },
      { id: 'no', need: 0, chairs: ['r6'] },
      { id: 'new', need: 2, chairs: [] },
    ]
    const plan = CM.autoArrangeChairs(R, rows)
    t.eq(plan.get('a'), ['r1', 'r2', 'r8'], 'เติมกลุ่มที่ยังไม่ครบก่อน (ติดกับเก้าอี้เดิม)')
    t.eq(plan.has('b'), false, 'กลุ่มที่ครบแล้ว = คงไว้')
    t.eq(plan.get('no'), [], 'ไม่ใช้ที่นั่ง = คืนทั้งหมด (แบบเดิม)')
    t.eq(plan.get('new'), ['r5', 'r6'], 'กลุ่มที่ยังไม่มีเลย = planChairs แบบเดิม (เก้าอี้ของกลุ่มที่ไม่มานับเป็นว่าง)')
    // ไม่มีกลุ่มที่ขาด = ผลเหมือน planChairs เดิมทุกตัว
    const old = [{ id: 'x', need: 2, chairs: ['r1', 'r2'] }, { id: 'y', need: 3, chairs: [] }]
    t.eq(Array.from(CM.autoArrangeChairs(R, old)), Array.from(C.planChairs(R, [{ id: 'x', need: 0, chairs: ['r1', 'r2'], keep: true }, { id: 'y', need: 3 }])))
  })

  // ---------------------------------------------------------------------------
  // R2-C5: runAssign บน React ปลอม — RPC ปลอมจด seat_save_layout ทุกครั้ง
  const U = { id: 'tU', type: 'table', x: 9, y: 5, rot: 0, shape: 'round', role: 'guest', w: 1.8, h: 1.8, seats: 8, code: 'C9' }
  const docU = { room: { w: 20, d: 12 }, view_rot: 0, items: [U] }
  const ring = C.perimeterKeys(U)
  function runner({ assignReply, rpcReply }) {
    const A = party('กลุ่มทดสอบ นั่งก่อนหนึ่ง', { table_id: 'tU', adults: 3 })
    const B = party('กลุ่มทดสอบ นั่งก่อนสอง', { table_id: 'tU', adults: 3 })
    const N = party('กลุ่มทดสอบ มาใหม่', { adults: 4 })
    const parties = [A, B, N]
    const log = { rpc: [], local: [], toast: [], synced: 0, assign: [] }
    let rev = 7
    globalThis.__evc = {
      store: {
        event: { id: 'e1', kids_take_seat: true, layout: docU, layout_rev: rev, archived: false, purged_at: null },
        parties, partiesById: new Map(parties.map(p => [p.id, p])),
        setLayoutLocal: (d, r) => log.local.push([d, r]),
        sync: async () => { log.synced++ },
      },
      rpc: async (_sb, fn, args) => {
        log.rpc.push([fn, args])
        const r = rpcReply(log.rpc.length, args)
        if (r) return r
        if (args.p_rev !== rev) return { ok: false, answered: true, error: { message: 'ผังนี้ถูกแก้ไขจากเครื่องอื่นแล้ว กรุณาโหลดผังล่าสุดก่อนบันทึก' } }
        rev += 1
        return { ok: true, answered: true, data: { rev, saved_at: '2026-12-11T09:00:00Z' } }
      },
    }
    const info = { byId: new Map([['tU', { code: 'C9', numbered: false }]]) }
    const h = H.mountHook(useRunAssign, {
      assign: async (moves, text, opts) => { log.assign.push({ moves, opts }); return assignReply(opts) },
      info, codes: new Map([['tU', 'C9']]), setToast: x => log.toast.push(x),
    })
    // แตะเก้าอี้ว่างตัวที่ 7 (ตัวที่ 1–6 ระบายว่ามีคน A/B)
    return { log, h, run: () => h.result.runAssign([N.id], 'tU', ring[6]), A, B, N }
  }
  const layoutSaves = log => log.rpc.filter(([fn]) => fn === 'seat_save_layout')

  t.test('R2-C5: ยกเลิกตอนถามจัดเกิน = ปิดเลขที่นั่งโต๊ะกลับ (ผังเดิม + rev ที่เพิ่งได้)', async () => {
    const { log, run } = runner({ assignReply: () => 'cancelled', rpcReply: () => null })
    await run()
    const saves = layoutSaves(log)
    t.eq(saves.length, 2, 'เปิดเลข 1 ครั้ง + ปิดกลับ 1 ครั้ง')
    t.ok(C.hasSeatNumbers(saves[0][1].p_layout.items[0]), 'ครั้งแรก = เปิดเลขที่นั่ง')
    t.eq(saves[0][1].p_rev, 7)
    t.ok(saves[1][1].p_layout === docU && saves[1][1].p_rev === 8 && saves[1][1].p_unassign_removed === false, 'ครั้งที่สอง = ผังก่อนแตะ · rev ใหม่ · ไม่ล้างใคร')
    t.eq(log.local.map(([d, r]) => [d === docU, r]), [[false, 8], [true, 9]], 'หน้าจอกลับเป็นผังเดิม')
    t.eq(log.toast[log.toast.length - 1], { ok: false, text: 'ยังไม่ได้จัดใคร — ปิดเลขที่นั่งโต๊ะ C9 กลับแล้ว' })
    t.ok(typeof log.assign[0].opts.notify === 'function' && log.assign[0].opts.optimistic === true, 'จดข้อความผิดพลาดไว้ (ยังขึ้นโทสต์ของหน้าเหมือนเดิม)')
  })

  t.test('R2-C5: จัดผิดพลาด = ปิดเลขกลับ + บอกเหตุผล ; ปิดกลับไม่ได้ = บอกว่ายังเปิดเลขอยู่', async () => {
    const why = 'แขก "กลุ่มทดสอบ นั่งก่อนหนึ่ง" ถูกย้ายโต๊ะจากเครื่องอื่นแล้ว — โหลดใหม่แล้วเลือกที่นั่งอีกครั้ง'
    const a = runner({ assignReply: opts => { opts.notify({ ok: false, text: why }); return 'failed' }, rpcReply: () => null })
    await a.run()
    t.eq(layoutSaves(a.log).length, 2)
    t.eq(a.log.toast[a.log.toast.length - 1], { ok: false, text: `${why} · ปิดเลขที่นั่งโต๊ะ C9 กลับแล้ว (ยังไม่ได้จัดใคร)` })
    t.ok(a.log.toast.some(x => x && x.text === why), 'ข้อความผิดพลาดยังขึ้นโทสต์ก่อน')
    // ปิดกลับไม่ได้ (เช่น เน็ตหลุดตอนรอผลแต่จัดไปแล้ว → มีเก้าอี้ที่โต๊ะนี้ → seat_clear_required)
    const b = runner({
      assignReply: () => 'failed',
      rpcReply: k => (k === 2 ? { ok: false, answered: true, error: { message: 'มีแขก 1 กลุ่มเลือกที่นั่งที่ไม่มีแล้วในผังใหม่', hint: 'seat_clear_required:1' } } : null),
    })
    await b.run()
    t.eq(b.log.local.length, 1, 'ผังบนเครื่องไม่ถูกย้อน')
    t.ok(b.log.synced >= 1, 'ดึงข้อมูลล่าสุด')
    const last = b.log.toast[b.log.toast.length - 1]
    t.ok(last.ok === false && last.text.includes('โต๊ะ C9 ยังเปิดเลขที่นั่งอยู่'), last.text)
  })

  t.test('R2-C5: จัดสำเร็จ = ไม่ปิดเลข (แบบเดิม) · เปิดเลขไม่สำเร็จ = ไม่จัด ไม่ปิด', async () => {
    const a = runner({ assignReply: () => 'applied', rpcReply: () => null })
    await a.run()
    t.eq(layoutSaves(a.log).length, 1, 'บันทึกผังครั้งเดียว')
    t.eq(a.log.assign.length, 1)
    const b = runner({ assignReply: () => 'applied', rpcReply: k => (k === 1 ? { ok: false, answered: true, error: { message: 'ผังนี้ถูกแก้ไขจากเครื่องอื่นแล้ว กรุณาโหลดผังล่าสุดก่อนบันทึก' } } : null) })
    await b.run()
    t.eq([layoutSaves(b.log).length, b.log.assign.length], [1, 0], 'เปิดเลขไม่สำเร็จ = ไม่จัดใคร')
  })

  t.test('R2-C5 (ตรวจซ้ำ): ระหว่างเปิด/จัด/ปิดเลขที่นั่ง แตะจัดอีกชุด = รอก่อน (ไม่ส่งอะไร) · เสร็จแล้วแตะใหม่ได้', async () => {
    const waitText = 'รอเปิด/ปิดเลขที่นั่งโต๊ะ C9 ให้เสร็จก่อน แล้วลองใหม่ (ยังไม่ได้จัดใคร)'
    // ปิดเลขกลับช้า (เน็ตที่งานช้า) — ผังในเครื่องยังเป็น "เปิดเลข" อยู่
    let release
    const slow = new Promise(r => { release = r })
    const a = runner({ assignReply: () => 'cancelled', rpcReply: k => (k === 2 ? slow : null) })
    const first = a.run()
    await tick(); await tick()
    t.eq(layoutSaves(a.log).length, 2, 'กำลังปิดเลขกลับอยู่')
    await a.run()
    t.eq([layoutSaves(a.log).length, a.log.assign.length], [2, 1], 'ชุดที่สองไม่ส่งอะไร (ไม่จัดลงเก้าอี้ที่กำลังปิดกลับ)')
    t.eq(a.log.toast[a.log.toast.length - 1], { ok: false, text: waitText })
    release({ ok: true, answered: true, data: { rev: 9, saved_at: '2026-12-11T09:00:01Z' } })
    await first
    t.eq(a.log.toast[a.log.toast.length - 1], { ok: false, text: 'ยังไม่ได้จัดใคร — ปิดเลขที่นั่งโต๊ะ C9 กลับแล้ว' })
    await a.run()
    t.eq(layoutSaves(a.log).length, 3, 'ปิดกลับเสร็จ = แตะใหม่ได้ (ไม่ค้าง)')

    // ระหว่างรอผลจัด (หลังเปิดเลขแล้ว) = รอเหมือนกัน
    let finish
    const b = runner({ assignReply: () => new Promise(r => { finish = r }), rpcReply: () => null })
    const p1 = b.run()
    await tick(); await tick()
    t.eq(b.log.assign.length, 1, 'กำลังรอผลจัด')
    await b.run()
    t.eq([layoutSaves(b.log).length, b.log.assign.length], [1, 1], 'ชุดที่สองรอ')
    t.eq(b.log.toast[b.log.toast.length - 1], { ok: false, text: waitText })
    finish('applied')
    await p1
    t.eq(layoutSaves(b.log).length, 1, 'จัดสำเร็จ = ไม่ปิดเลข')
    await b.run()
    t.eq(layoutSaves(b.log).length, 2, 'จัดเสร็จ = แตะใหม่ได้')

    // ผิดพลาดที่ไม่คาดคิด (throw) = ปล่อยเสมอ (finally) ไม่ค้างจนจัดใครไม่ได้อีก
    const c = runner({ assignReply: () => { throw new Error('ทดสอบ') }, rpcReply: () => null })
    let threw = false
    try { await c.run() } catch { threw = true }
    t.ok(threw)
    await c.run()
    t.eq(layoutSaves(c.log).length, 2, 'ไม่ค้าง')

    // จัดแบบไม่เปิดเลข (ไม่มีเก้าอี้ที่แตะ) = ไม่กันกัน (แบบเดิม)
    const fins = []
    const d = runner({ assignReply: () => new Promise(r => fins.push(r)), rpcReply: () => null })
    const q1 = d.h.result.runAssign([d.N.id], 'tU')
    await tick()
    const q2 = d.h.result.runAssign([d.A.id], 'tU')
    await tick()
    t.eq([layoutSaves(d.log).length, d.log.assign.length], [0, 2], 'ไม่เปิดเลข = ไม่ต้องรอกัน')
    fins.forEach(f => f('applied'))
    await Promise.all([q1, q2])
  })

  t.test('R2-C5 (ตรวจซ้ำ): ตัวกันอยู่ใน runAssign ตัวเดียว (ตรวจโค้ด)', () => {
    const src = t.readText('components/seating/guests/useRunAssign.ts')
    const ra = src.slice(src.indexOf('async function runAssign'))
    t.ok(/if \(busyCode !== null\) \{[\s\S]{0,200}return\s+\}/.test(ra), 'กำลังเปิด/ปิดเลข = กลับทันที')
    t.ok(/finally \{\s+if \(plan\) numberingRef\.current = null\s+\}/.test(ra), 'ปล่อยใน finally')
  })
}
