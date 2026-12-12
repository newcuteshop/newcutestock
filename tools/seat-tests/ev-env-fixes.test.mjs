// ===== 11/12/2569 แก้ก่อนงานจริง: แท็บ "ซอง" (กลุ่ม ev-env) =====
// - แก้ซอง / ใส่ยอดตามเลข / ยกเลิกซอง: ใช้ภาพซองตอนเปิด (updated_at ตอนเปิด) → เครื่องอื่นแก้ระหว่างเปิด = เตือน + ฐานข้อมูลปฏิเสธ ไม่ทับเงียบๆ
//   กดบันทึกแล้วไม่รู้ผล แล้วข้อมูลอัปเดตมาตรงกับที่ส่ง = สำเร็จ (ไม่ฟ้องว่าเครื่องอื่นแก้)
// - ใส่ยอดตามเลข: ช่องเลขซองอยู่ใน <form> + ปุ่ม "เปิดซอง" (แป้นตัวเลข iPhone ไม่มี Enter) ; ไม่ค้นเองระหว่างพิมพ์/ออกจากช่อง
// - ชื่อซ้ำหลังนับเงินปิดยอด: บอกให้แจ้งผู้จัดการ (ไม่ชี้ไปที่ปุ่มที่ไม่มี) + หน้านับเงินเตือนก่อนบันทึก
// - CSV: ซองที่ยกเลิกไม่มียอดในคอลัมน์ยอดเงิน (รวมคอลัมน์ = ยอดบนจอ/เอกสาร) ยอดเดิมอยู่คอลัมน์สุดท้าย ไม่ตัดแถว
// - โต๊ะรับซอง: ผลไม่แน่ชัดแล้วข้อมูลอัปเดตมา → ล้างฟอร์มเฉพาะเมื่อฟอร์มตรงกับซองที่บันทึกจริง (ไม่ใช่ซองที่ส่งล่าสุด — ไม่รู้ผล 2 ครั้งติด)
// ไม่แตะเน็ต/ฐานข้อมูล — Supabase ปลอม + ตัวรัน hooks ปลอม (เรียกฟังก์ชันคอมโพเนนต์ตรงๆ เหมือน React ที่ key ไม่เปลี่ยน) ; ชื่อสมมติทั้งหมด
import { createRequire } from 'node:module'
import path from 'node:path'
import { installTsxHooks } from './lib/tsx-hooks.mjs'

installTsxHooks()

const T1 = '2026-12-11T09:00:00.000001+00:00'
const T2 = '2026-12-11T09:00:30.000002+00:00'
const T3 = '2026-12-11T09:01:00.000003+00:00'
const UNSURE = () => ({ data: null, error: { message: 'TypeError: Failed to fetch' } })
const CONFLICT = () => ({ data: null, error: { code: 'P0001', message: 'ข้อมูลนี้ถูกแก้ไขจากเครื่องอื่นแล้ว กรุณาโหลดใหม่' } })

const env = (no, over = {}) => ({
  id: `id${no}`, event_id: 'e1', client_id: `c${no}`, no, party_id: null, giver_name: `ผู้ให้ทดสอบ ${no}`, side: 'groom',
  amount: 1000, method: 'cash', note: null, desk: null, received_at: '2026-12-11T09:00:00Z', recorded_by_name: 'พนักงานทดสอบ',
  mine: false, voided: false, void_at: null, void_by_name: null, void_reason: null, edit_count: 0,
  created_at: '2026-12-11T09:00:00Z', updated_at: T1, ...over,
})

function fakeSb(answer) {
  const sb = {
    calls: [],
    answer,
    rpc(fn, args) {
      sb.calls.push({ fn, args: JSON.parse(JSON.stringify(args)) })
      const pr = Promise.resolve(sb.answer(fn, args))
      return Object.assign(pr, { abortSignal() { return pr } })
    },
  }
  return sb
}

function walk(node, pred, out = []) {
  if (node == null || typeof node !== 'object') return out
  if (Array.isArray(node)) { for (const n of node) walk(n, pred, out); return out }
  if (node.props) {
    if (pred(node)) out.push(node)
    for (const v of Object.values(node.props)) if (v && typeof v === 'object') walk(v, pred, out)
  }
  return out
}
function textOf(node) {
  if (node == null || typeof node === 'boolean') return ''
  if (typeof node === 'string' || typeof node === 'number') return String(node)
  if (Array.isArray(node)) return node.map(textOf).join('')
  if (typeof node === 'object' && node.props) return textOf(node.props.children)
  return ''
}
// ข้อความทั้งต้นไม้ รวม footer ของ DialogShell และ text ของ DialogMessage
function textAll(node) {
  if (node == null || typeof node === 'boolean') return ''
  if (typeof node === 'string' || typeof node === 'number') return String(node)
  if (Array.isArray(node)) return node.map(textAll).join('')
  if (typeof node === 'object' && node.props) {
    let s = ''
    for (const [k, v] of Object.entries(node.props)) {
      if (k === 'children') s += textAll(v)
      else if (v && typeof v === 'object' && (Array.isArray(v) || v.props)) s += ` ${textAll(v)}`
    }
    if (typeof node.props.text === 'string') s += ` ${node.props.text}`
    return s
  }
  return ''
}
const byId = (tree, id) => walk(tree, n => n.props.id === id)[0]
const buttons = tree => walk(tree, n => n.type === 'button')
const buttonWith = (tree, word) => buttons(tree).find(b => textOf(b).includes(word))
const flush = () => new Promise(r => setTimeout(r, 5))

// window ปลอมเฉพาะระหว่างทดสอบ (lookup/pick เรียก window.setTimeout) — ถอดคืนทุกครั้ง ไม่กระทบไฟล์ทดสอบอื่น
async function withWindow(fn) {
  const had = Object.prototype.hasOwnProperty.call(globalThis, 'window')
  const old = globalThis.window
  globalThis.window = { setTimeout: () => 0, clearTimeout() {} }
  try { return await fn() } finally {
    if (had) globalThis.window = old
    else delete globalThis.window
  }
}

export default async function (t) {
  const req = createRequire(path.join(t.repo, 'package.json'))
  const React = req('react')
  const internals = React.__SECRET_INTERNALS_DO_NOT_USE_OR_YOU_WILL_BE_FIRED
  const E = await t.load('lib/seatingEnvelopes.ts')

  // ตัวรัน hooks: state คงอยู่ข้ามการเรียกแต่ละรอบ ; effect รันหลังวาดเมื่อ deps เปลี่ยน แล้ววาดใหม่ (คล้าย act())
  function makeHost(sb, ctx) {
    const slots = []
    let i = 0
    let queue = []
    const changed = (a, b) => !a || !b || a.length !== b.length || a.some((x, k) => !Object.is(x, b[k]))
    const disp = {
      useState(init) {
        const k = i++
        if (!(k in slots)) slots[k] = { v: typeof init === 'function' ? init() : init }
        const s = slots[k]
        return [s.v, nv => { s.v = typeof nv === 'function' ? nv(s.v) : nv }]
      },
      useMemo(fn, deps) {
        const k = i++
        const s = slots[k]
        if (s && !changed(s.deps, deps)) return s.v
        const v = String(fn).includes('createClient') ? sb : fn()
        slots[k] = { v, deps }
        return v
      },
      useCallback(fn, deps) { return disp.useMemo(() => fn, deps) },
      useRef(init) {
        const k = i++
        if (!(k in slots)) slots[k] = { current: init }
        return slots[k]
      },
      useContext() { return ctx },
      useEffect(fn, deps) {
        const k = i++
        const s = slots[k]
        if (s && !changed(s.deps, deps)) return
        slots[k] = { deps }
        queue.push(fn)
      },
      useLayoutEffect(fn, deps) { return disp.useEffect(fn, deps) },
      useId() { i++; return ':t0:' },
    }
    return {
      render(Comp, props) {
        let tree = null
        for (let round = 0; round < 10; round++) {
          i = 0
          queue = []
          const prev = internals.ReactCurrentDispatcher.current
          internals.ReactCurrentDispatcher.current = disp
          try { tree = Comp(props) } finally { internals.ReactCurrentDispatcher.current = prev }
          if (queue.length === 0) break
          for (const fn of queue) fn()
        }
        return tree
      },
    }
  }

  const EVENT = { id: 'e1', archived: false, purged_at: null, layout: null }
  const ctx = { event: EVENT, parties: [] }
  const mkBook = (rows, over = {}) => ({
    status: 'ready', error: null, view: 'manager', envelopes: rows,
    byNo: new Map(rows.map(e => [e.no, e])), byId: new Map(rows.map(e => [e.id, e])),
    totals: null, counts: [], lastNo: 0, serverNow: null, lastSyncAt: null, syncError: null,
    reload: async () => {}, sync: async () => {}, applyEnvelope() {}, applyCount() {}, applySettings() {},
    ...over,
  })

  // ---------------------------------------------------------------------------
  t.test('ตัวช่วย: envMatchesSent / envFormIsPending', async () => {
    const U = await t.load('components/seating/envelopes/envUi.tsx')
    const e = env(12, { amount: 1500, note: 'ซองสีชมพู', method: 'transfer' })
    t.eq(U.envMatchesSent(e, { id: 'id12', updated_at: T1, amount: 1500 }), true, 'ยอดตรง')
    t.eq(U.envMatchesSent(e, { id: 'id12', updated_at: T1, amount: 1500.004 }), true, 'ปัด 2 ตำแหน่ง')
    t.eq(U.envMatchesSent(e, { id: 'id12', updated_at: T1, amount: 1000 }), false, 'ยอดไม่ตรง')
    t.eq(U.envMatchesSent(e, { id: 'id12', updated_at: T1, method: 'transfer', note: 'ซองสีชมพู', reason: 'แก้ตามจริง' }), true, 'reason ไม่เทียบ')
    t.eq(U.envMatchesSent(e, { id: 'id12', updated_at: T1, note: null }), false, 'หมายเหตุไม่ตรง')
    t.eq(U.envMatchesSent(e, { id: 'id99', updated_at: T1, amount: 1500 }), false, 'คนละซอง')
    t.eq(U.envMatchesSent(e, { id: 'id12', updated_at: T1, weird: 1 }), false, 'ช่องไม่รู้จัก = ไม่แน่ใจ')
    t.eq(U.envMatchesSent(env(3, { amount: null }), { id: 'id3', amount: null }), true, 'ไม่ระบุยอด')
    const p = { cid: 'x', partyId: null, giverName: 'ผู้ให้ทดสอบ ก', amount: 1000 }
    t.eq(U.envFormIsPending(p, { party: null, name: 'ผู้ให้ทดสอบ ก' }, '1,000'), true)
    t.eq(U.envFormIsPending(p, { party: null, name: 'ผู้ให้ทดสอบ ข' }, '1000'), false, 'เปลี่ยนผู้ให้แล้ว')
    t.eq(U.envFormIsPending(p, { party: null, name: 'ผู้ให้ทดสอบ ก' }, '2500'), false, 'เปลี่ยนยอดแล้ว')
    t.eq(U.envFormIsPending(p, null, ''), false, 'กด "เปลี่ยน" แล้ว (ไม่มีผู้ให้)')
    t.eq(U.envFormIsPending(p, { party: { id: 'p1' }, name: 'ผู้ให้ทดสอบ ก' }, '1000'), false, 'เชื่อมกับแขกแทน')
    const pp = { cid: 'y', partyId: 'p1', giverName: null, amount: null }
    t.eq(U.envFormIsPending(pp, { party: { id: 'p1' }, name: 'ใครก็ได้' }, ''), true, 'แขกเดิม ไม่ใส่ยอด')
    t.eq(U.envFormIsPending(pp, { party: { id: 'p2' }, name: 'ใครก็ได้' }, ''), false, 'แขกคนอื่น')
  })

  // ---------------------------------------------------------------------------
  t.test('แก้ซอง: เครื่องอื่นแก้ยอดระหว่างเปิด → เตือน + ส่ง updated_at ตอนเปิด (ไม่ส่งยอดเก่ากลับไปทับ)', async () => {
    const { default: Dlg } = await t.load('components/seating/envelopes/EditEnvelopeDialog.tsx')
    const sb = fakeSb(CONFLICT)
    const host = makeHost(sb, ctx)
    const atOpen = env(12, { amount: 1000, mine: true })
    let live = atOpen
    let done = null
    const book = mkBook([atOpen])
    const props = () => ({ book, envelope: live, onClose() {}, onDone(x) { done = x } })
    let tree = host.render(Dlg, props())
    t.eq(byId(tree, 'env-edit-amount').props.value, '1000')
    t.ok(!textAll(tree).includes('ถูกแก้จากเครื่องอื่น'), 'ยังไม่มีใครแก้ = ไม่เตือน')
    t.ok(!!buttonWith(tree, 'ยกเลิก') && !buttonWith(tree, 'โหลดล่าสุด'))
    // อีกเครื่องแก้ยอดเป็น 1500 → อัปเดตอัตโนมัติ 20 วิมาถึง (key เดิม = state เดิม)
    live = { ...atOpen, amount: 1500, updated_at: T2 }
    tree = host.render(Dlg, props())
    t.eq(byId(tree, 'env-edit-amount').props.value, '1000', 'ฟอร์มยังเป็นค่าตอนเปิด')
    t.ok(textAll(tree).includes('ซองนี้ถูกแก้จากเครื่องอื่นระหว่างที่เปิดหน้าต่างนี้'), 'เตือนว่าเครื่องอื่นแก้')
    t.ok(!!buttonWith(tree, 'โหลดล่าสุด'), 'ปุ่มโหลดล่าสุด (ทางเดิม)')
    byId(tree, 'env-edit-note').props.onChange({ target: { value: 'ซองสีชมพู' } })
    tree = host.render(Dlg, props())
    walk(tree, n => n.type === 'button' && /btn-primary/.test(n.props.className || ''))[0].props.onClick()
    await flush()
    tree = host.render(Dlg, props())
    t.eq(sb.calls.length, 1)
    t.eq(sb.calls[0].args.p, { id: 'id12', updated_at: T1, note: 'ซองสีชมพู' }, 'ส่งเฉพาะหมายเหตุ + updated_at ตอนเปิด')
    t.eq(done, null, 'ไม่ปิดแบบสำเร็จ')
    t.ok(textAll(tree).includes('ถูกแก้ไขจากเครื่องอื่น'), 'แสดงข้อความชนจากฐานข้อมูล')
  })

  t.test('แก้ซอง: ไม่มีใครแก้ = ส่ง updated_at ตอนเปิดตามเดิม ; ไม่รู้ผลแล้วข้อมูลอัปเดตมาตรงกับที่ส่ง = ปิดแบบสำเร็จ', async () => {
    const { default: Dlg } = await t.load('components/seating/envelopes/EditEnvelopeDialog.tsx')
    const sb = fakeSb(UNSURE)
    const host = makeHost(sb, ctx)
    const atOpen = env(7, { amount: 1000, mine: true })
    let live = atOpen
    let done = null
    const book = mkBook([atOpen])
    const props = () => ({ book, envelope: live, onClose() {}, onDone(x) { done = x } })
    let tree = host.render(Dlg, props())
    byId(tree, 'env-edit-amount').props.onChange('1500')
    tree = host.render(Dlg, props())
    walk(tree, n => n.type === 'button' && /btn-primary/.test(n.props.className || ''))[0].props.onClick()
    await flush()
    tree = host.render(Dlg, props())
    t.eq(sb.calls[0].args.p, { id: 'id7', updated_at: T1, amount: 1500 })
    t.ok(textAll(tree).includes('ไม่แน่ใจว่าบันทึกแล้วหรือยัง'), 'บอกว่าไม่รู้ผล')
    // ข้อมูลอัปเดตมา: ยอด 1500 (ตรงกับที่ส่ง) updated_at ใหม่ = ครั้งก่อนสำเร็จแล้ว
    live = { ...atOpen, amount: 1500, updated_at: T2, edit_count: 1 }
    tree = host.render(Dlg, props())
    t.eq(done, 'แก้ไขซองเลขที่ 7 แล้ว', 'ปิดแบบสำเร็จ ไม่ฟ้องว่าเครื่องอื่นแก้')

    // ไม่รู้ผล แต่ค่าที่อัปเดตมาไม่ตรงกับที่ส่ง (เครื่องอื่นแก้) = เตือน ไม่ปิด
    const sb2 = fakeSb(UNSURE)
    const host2 = makeHost(sb2, ctx)
    let live2 = atOpen
    let done2 = null
    const props2 = () => ({ book, envelope: live2, onClose() {}, onDone(x) { done2 = x } })
    let tree2 = host2.render(Dlg, props2())
    byId(tree2, 'env-edit-amount').props.onChange('1500')
    tree2 = host2.render(Dlg, props2())
    walk(tree2, n => n.type === 'button' && /btn-primary/.test(n.props.className || ''))[0].props.onClick()
    await flush()
    live2 = { ...atOpen, amount: 1700, updated_at: T2 }
    tree2 = host2.render(Dlg, props2())
    t.eq(done2, null)
    t.ok(textAll(tree2).includes('ซองนี้ถูกแก้จากเครื่องอื่นระหว่างที่เปิดหน้าต่างนี้'))
  })

  // ---------------------------------------------------------------------------
  t.test('ใส่ยอดตามเลข: <form> + ปุ่ม "เปิดซอง" (iPhone) ; ไม่ค้นเองระหว่างพิมพ์/ตอนออกจากช่อง', async () => {
    const { default: ABN } = await t.load('components/seating/envelopes/AmountByNumber.tsx')
    await withWindow(async () => {
      const sb = fakeSb(UNSURE)
      const host = makeHost(sb, ctx)
      const book = mkBook([env(12, { amount: null }), env(1, { amount: null })])
      let tree = host.render(ABN, { book })
      const form = walk(tree, n => n.type === 'form')[0]
      t.ok(!!form && typeof form.props.onSubmit === 'function', 'มี <form onSubmit>')
      t.eq(walk(form, n => n.props.id === 'env-by-no').length, 1, 'ช่องเลขซองอยู่ในฟอร์ม')
      const submit = walk(form, n => n.type === 'button' && n.props.type === 'submit')[0]
      t.ok(!!submit && textOf(submit).includes('เปิดซอง'), 'ปุ่ม submit "เปิดซอง" มองเห็นได้')
      t.ok(/\bh-14\b/.test(submit.props.className), 'ปุ่มสูง 56px (≥ 44px)')
      const input = byId(tree, 'env-by-no')
      t.ok(!input.props.onKeyDown && !input.props.onBlur, 'ไม่มี onKeyDown/onBlur ค้นเอง (Enter = ส่งฟอร์ม)')
      t.eq(input.props.inputMode, 'numeric')
      input.props.onChange({ target: { value: '1' } })
      tree = host.render(ABN, { book })
      t.eq(byId(tree, 'env-by-no-amount'), undefined, 'พิมพ์ "1" ยังไม่เปิดซอง 1')
      byId(tree, 'env-by-no').props.onChange({ target: { value: '12' } })
      tree = host.render(ABN, { book })
      t.eq(byId(tree, 'env-by-no-amount'), undefined, 'พิมพ์ "12" ยังไม่เปิดเอง')
      let prevented = false
      walk(tree, n => n.type === 'form')[0].props.onSubmit({ preventDefault() { prevented = true } })
      tree = host.render(ABN, { book })
      t.ok(prevented, 'กันหน้าโหลดใหม่')
      t.ok(!!byId(tree, 'env-by-no-amount'), 'กดเปิดซอง = เปิดซองเลข 12')
      t.ok(textAll(tree).includes('#12 · ผู้ให้ทดสอบ 12'))
      t.eq(sb.calls.length, 0, 'เปิดซองไม่เรียกฐานข้อมูล')
    })
  })

  t.test('ใส่ยอดตามเลข: เครื่องอื่นเปลี่ยนวิธีรับระหว่างเปิด → ไม่ส่งค่าเก่ากลับ ; "ใช้ข้อมูลล่าสุด" คงยอดที่พิมพ์', async () => {
    const { default: ABN } = await t.load('components/seating/envelopes/AmountByNumber.tsx')
    await withWindow(async () => {
      const atOpen = env(12, { amount: null, method: 'cash' })
      const sb = fakeSb((fn, args) => ({ data: { envelope: { ...atOpen, ...args.p, updated_at: T3 }, changed: true, totals: null }, error: null }))
      const host = makeHost(sb, ctx)
      let book = mkBook([atOpen])
      let tree = host.render(ABN, { book })
      byId(tree, 'env-by-no').props.onChange({ target: { value: '12' } })
      tree = host.render(ABN, { book })
      walk(tree, n => n.type === 'form')[0].props.onSubmit({ preventDefault() {} })
      tree = host.render(ABN, { book })
      // อีกเครื่องเปลี่ยนเป็น "โอน" → อัปเดตอัตโนมัติมาถึง
      const moved = { ...atOpen, method: 'transfer', updated_at: T2 }
      book = mkBook([moved])
      tree = host.render(ABN, { book })
      t.ok(textAll(tree).includes('ซองนี้ถูกแก้จากเครื่องอื่นระหว่างที่เปิดอยู่'), 'เตือน')
      t.ok(!!buttonWith(tree, 'ใช้ข้อมูลล่าสุด'))
      t.ok(textOf(buttonWith(tree, 'ใช้ข้อมูลล่าสุด')) && /min-h-\[44px\]/.test(buttonWith(tree, 'ใช้ข้อมูลล่าสุด').props.className), 'ปุ่มสูง ≥ 44px')
      byId(tree, 'env-by-no-amount').props.onChange('500')
      tree = host.render(ABN, { book })
      buttonWith(tree, 'บันทึกยอด').props.onClick()
      await flush()
      tree = host.render(ABN, { book })
      t.eq(sb.calls.length, 0, 'ยังไม่ส่ง (ภาพเก่า)')
      t.ok(textAll(tree).includes('กด “ใช้ข้อมูลล่าสุด” ตรวจยอดแล้วบันทึกอีกครั้ง'))
      buttonWith(tree, 'ใช้ข้อมูลล่าสุด').props.onClick()
      tree = host.render(ABN, { book })
      t.eq(walk(tree, n => n.props.label === 'วิธีรับ')[0].props.value, 'transfer', 'วิธีรับ = ค่าล่าสุด (ผู้ใช้ไม่ได้แตะ)')
      t.eq(byId(tree, 'env-by-no-amount').props.value, '500', 'ยอดที่พิมพ์คงไว้')
      t.ok(!textAll(tree).includes('ซองนี้ถูกแก้จากเครื่องอื่นระหว่างที่เปิดอยู่'), 'หายเตือน')
      buttonWith(tree, 'บันทึกยอด').props.onClick()
      await flush()
      tree = host.render(ABN, { book })
      t.eq(sb.calls.length, 1)
      t.eq(sb.calls[0].args.p, { id: 'id12', updated_at: T2, amount: 500 }, 'ไม่ส่ง method เงินสดกลับไปทับ "โอน"')
      t.eq(byId(tree, 'env-by-no-amount'), undefined, 'บันทึกแล้วกลับไปช่องเลขซอง')
    })
  })

  t.test('ใส่ยอดตามเลข: ไม่มีใครแก้ = ส่ง updated_at ภาพตอนเปิด ; ไม่รู้ผลแล้วข้อมูลมาตรงกับที่ส่ง = ไปซองถัดไป', async () => {
    const { default: ABN } = await t.load('components/seating/envelopes/AmountByNumber.tsx')
    await withWindow(async () => {
      const atOpen = env(3, { amount: null })
      const sb = fakeSb(UNSURE)
      const host = makeHost(sb, ctx)
      let book = mkBook([atOpen])
      let tree = host.render(ABN, { book })
      byId(tree, 'env-by-no').props.onChange({ target: { value: '#3' } })
      tree = host.render(ABN, { book })
      walk(tree, n => n.type === 'form')[0].props.onSubmit({ preventDefault() {} })
      tree = host.render(ABN, { book })
      byId(tree, 'env-by-no-amount').props.onChange('700')
      tree = host.render(ABN, { book })
      buttonWith(tree, 'บันทึกยอด').props.onClick()
      await flush()
      tree = host.render(ABN, { book })
      t.eq(sb.calls[0].args.p, { id: 'id3', updated_at: T1, amount: 700 })
      t.ok(!!byId(tree, 'env-by-no-amount'), 'ไม่รู้ผล = ยังอยู่ที่ซองนี้')
      book = mkBook([{ ...atOpen, amount: 700, updated_at: T2 }])
      tree = host.render(ABN, { book })
      t.eq(byId(tree, 'env-by-no-amount'), undefined, 'ข้อมูลมาตรงกับที่ส่ง = ไปซองถัดไป')
      t.ok(textAll(tree).includes('บันทึกแล้ว (จากการกดครั้งก่อน)'))
      t.ok(!textAll(tree).includes('ถูกแก้จากเครื่องอื่น'))
    })
  })

  t.test('ใส่ยอดตามเลข: ปิดยอดแล้ว ซองของพนักงานเอง = บอกเหตุผลว่าปิดยอด', async () => {
    const { default: ABN } = await t.load('components/seating/envelopes/AmountByNumber.tsx')
    await withWindow(async () => {
      const host = makeHost(fakeSb(UNSURE), ctx)
      const totals = E.parseSeatEnvTotals({ count: 1, last_count_at: '2026-12-11T12:00:00Z' })
      const book = mkBook([env(5, { amount: null, mine: true })], { view: 'own', totals })
      let tree = host.render(ABN, { book })
      byId(tree, 'env-by-no').props.onChange({ target: { value: '5' } })
      tree = host.render(ABN, { book })
      walk(tree, n => n.type === 'form')[0].props.onSubmit({ preventDefault() {} })
      tree = host.render(ABN, { book })
      t.ok(textAll(tree).includes('นับเงินปิดยอดแล้ว — ซองนี้แก้ได้เฉพาะผู้จัดการ'))
      t.eq(byId(tree, 'env-by-no-amount'), undefined, 'ไม่มีช่องยอด')
    })
  })

  // ---------------------------------------------------------------------------
  t.test('ยกเลิกซอง: ส่ง updated_at ตอนเปิด ; เครื่องอื่นแก้ระหว่างเปิด = เตือน + โหลดล่าสุด ; ยกเลิกไปแล้ว = ไม่เตือน', async () => {
    const { default: Void } = await t.load('components/seating/envelopes/VoidEnvelopeDialog.tsx')
    const sb = fakeSb(CONFLICT)
    const host = makeHost(sb, ctx)
    const atOpen = env(9, { amount: 2000, mine: true })
    let live = atOpen
    const book = mkBook([atOpen])
    const props = () => ({ book, envelope: live, mode: 'void', onClose() {}, onDone() {} })
    let tree = host.render(Void, props())
    t.ok(!textAll(tree).includes('ถูกแก้จากเครื่องอื่น'))
    live = { ...atOpen, amount: 2500, updated_at: T2 }
    tree = host.render(Void, props())
    t.ok(textAll(tree).includes('ซองนี้ถูกแก้จากเครื่องอื่นระหว่างที่เปิดหน้าต่างนี้'), 'เตือน')
    t.ok(!!buttonWith(tree, 'โหลดล่าสุด'))
    byId(tree, 'env-void-reason').props.onChange({ target: { value: 'บันทึกซ้ำกับเลข 8' } })
    tree = host.render(Void, props())
    walk(tree, n => n.type === 'button' && /btn-danger\b/.test(n.props.className || ''))[0].props.onClick()
    await flush()
    t.eq(sb.calls[0].args.p_updated_at, T1, 'updated_at ตอนเปิด')
    // ยกเลิกไปแล้ว (เครื่องนี้กดแล้วไม่รู้ผล) = ไม่เตือน — กดซ้ำ ฐานข้อมูลตอบ "ทำไปแล้ว"
    live = { ...atOpen, voided: true, updated_at: T3 }
    tree = host.render(Void, props())
    t.ok(!textAll(tree).includes('ซองนี้ถูกแก้จากเครื่องอื่นระหว่างที่เปิดหน้าต่างนี้'))
  })

  // ---------------------------------------------------------------------------
  t.test('โต๊ะรับซอง: ไม่รู้ผล แล้วข้อมูลมาระหว่างพิมพ์ซองถัดไป = ไม่ล้างฟอร์ม แค่บอกเลขซองก่อน', async () => {
    const { default: Desk } = await t.load('components/seating/envelopes/EnvelopeDesk.tsx')
    await withWindow(async () => {
      const sb = fakeSb(UNSURE)
      const host = makeHost(sb, ctx)
      const book0 = mkBook([], { view: 'own' })
      const picker = tree => walk(tree, n => typeof n.props.onPick === 'function')[0]
      let tree = host.render(Desk, { book: book0 })
      picker(tree).props.onPick({ party: null, name: 'ผู้ให้ทดสอบ ก' })
      tree = host.render(Desk, { book: book0 })
      byId(tree, 'env-desk-amount').props.onChange('1000')
      tree = host.render(Desk, { book: book0 })
      walk(tree, n => n.type === 'form')[0].props.onSubmit({ preventDefault() {} })
      await flush()
      tree = host.render(Desk, { book: book0 })
      t.ok(textAll(tree).includes('ไม่แน่ใจว่าบันทึกแล้วหรือยัง'))
      const cid = sb.calls[0].args.p.client_id
      // พนักงานไปซองถัดไป: กด "เปลี่ยน" แล้วพิมพ์ชื่อ + ยอดใหม่
      picker(tree).props.onPick(null)
      tree = host.render(Desk, { book: book0 })
      picker(tree).props.onPick({ party: null, name: 'ผู้ให้ทดสอบ ข' })
      tree = host.render(Desk, { book: book0 })
      byId(tree, 'env-desk-amount').props.onChange('2500')
      tree = host.render(Desk, { book: book0 })
      // อัปเดตอัตโนมัติพบซองที่กดไว้ (บันทึกสำเร็จจริง)
      const hit = env(17, { client_id: cid, giver_name: 'ผู้ให้ทดสอบ ก', amount: 1000, mine: true })
      const book1 = mkBook([hit], { view: 'own' })
      tree = host.render(Desk, { book: book1 })
      t.eq(picker(tree).props.value, { party: null, name: 'ผู้ให้ทดสอบ ข' }, 'ผู้ให้ที่พิมพ์อยู่ไม่หาย')
      t.eq(byId(tree, 'env-desk-amount').props.value, '2500', 'ยอดที่พิมพ์อยู่ไม่หาย')
      t.ok(textAll(tree).includes('ซองที่กดก่อนหน้านี้ (ผู้ให้ทดสอบ ก) บันทึกแล้ว เลขที่ 17'), 'บอกเลขของซองก่อน')
      const lp = walk(tree, n => n.props && 'sameNos' in n.props)[0]
      t.eq(lp.props.env.no, 17, 'แผงเลขล่าสุด = ซองก่อน (เขียนเลข 17 บนซองนั้น)')
      t.eq(sb.calls.length, 1, 'ไม่ส่งซ้ำเอง')
    })
  })

  t.test('โต๊ะรับซอง: ไม่รู้ผล แล้วฟอร์มยังเป็นซองเดิม = ล้างฟอร์มเหมือนเดิม', async () => {
    const { default: Desk } = await t.load('components/seating/envelopes/EnvelopeDesk.tsx')
    await withWindow(async () => {
      const sb = fakeSb(UNSURE)
      const host = makeHost(sb, ctx)
      const book0 = mkBook([], { view: 'own' })
      const picker = tree => walk(tree, n => typeof n.props.onPick === 'function')[0]
      let tree = host.render(Desk, { book: book0 })
      picker(tree).props.onPick({ party: null, name: 'ผู้ให้ทดสอบ ค' })
      tree = host.render(Desk, { book: book0 })
      byId(tree, 'env-desk-amount').props.onChange('1000')
      tree = host.render(Desk, { book: book0 })
      walk(tree, n => n.type === 'form')[0].props.onSubmit({ preventDefault() {} })
      await flush()
      tree = host.render(Desk, { book: book0 })
      const cid = sb.calls[0].args.p.client_id
      const hit = env(18, { client_id: cid, giver_name: 'ผู้ให้ทดสอบ ค', amount: 1000, mine: true })
      tree = host.render(Desk, { book: mkBook([hit], { view: 'own' }) })
      t.eq(picker(tree).props.value, null, 'ล้างผู้ให้')
      t.eq(byId(tree, 'env-desk-amount').props.value, '', 'ล้างยอด')
      t.ok(!textAll(tree).includes('ไม่แน่ใจว่าบันทึกแล้วหรือยัง'), 'ล้างข้อความไม่รู้ผล')
      t.eq(walk(tree, n => n.props && 'sameNos' in n.props)[0].props.env.no, 18)
    })
  })

  // 11/12/2569 (รอบตรวจ): ไม่รู้ผล 2 ครั้งติด — ซองถัดไปถูกส่งด้วย client_id เดิม ; เทียบฟอร์มกับซองที่บันทึกจริง ไม่ใช่ซองที่ส่งล่าสุด
  async function deskDoubleTimeout(hitOf) {
    const { default: Desk } = await t.load('components/seating/envelopes/EnvelopeDesk.tsx')
    return withWindow(async () => {
      const sb = fakeSb(UNSURE)
      const host = makeHost(sb, ctx)
      const book0 = mkBook([], { view: 'own' })
      const picker = tree => walk(tree, n => typeof n.props.onPick === 'function')[0]
      let tree = host.render(Desk, { book: book0 })
      picker(tree).props.onPick({ party: null, name: 'ผู้ให้ทดสอบ ก' })
      tree = host.render(Desk, { book: book0 })
      byId(tree, 'env-desk-amount').props.onChange('1000')
      tree = host.render(Desk, { book: book0 })
      walk(tree, n => n.type === 'form')[0].props.onSubmit({ preventDefault() {} })
      await flush()
      tree = host.render(Desk, { book: book0 })
      const cid = sb.calls[0].args.p.client_id
      // ไปซองถัดไปแล้วกดบันทึก — ยังไม่รู้ผลอีก
      picker(tree).props.onPick(null)
      tree = host.render(Desk, { book: book0 })
      picker(tree).props.onPick({ party: null, name: 'ผู้ให้ทดสอบ ข' })
      tree = host.render(Desk, { book: book0 })
      byId(tree, 'env-desk-amount').props.onChange('2500')
      tree = host.render(Desk, { book: book0 })
      walk(tree, n => n.type === 'form')[0].props.onSubmit({ preventDefault() {} })
      await flush()
      tree = host.render(Desk, { book: book0 })
      t.eq(sb.calls.length, 2, 'ส่ง 2 ครั้ง')
      t.eq(sb.calls[1].args.p.client_id, cid, 'ครั้งที่ 2 ใช้ client_id เดิม (กันซองซ้ำตามแบบเดิม)')
      tree = host.render(Desk, { book: mkBook([hitOf(cid)], { view: 'own' }) })
      return {
        giver: picker(tree).props.value,
        amount: byId(tree, 'env-desk-amount').props.value,
        text: textAll(tree),
        last: walk(tree, n => n.props && 'sameNos' in n.props)[0],
        calls: sb.calls.length,
      }
    })
  }

  t.test('โต๊ะรับซอง: ไม่รู้ผล 2 ครั้งติด แล้วข้อมูลมาเป็นซองแรก = ไม่ล้างฟอร์มซองที่ยังไม่ถูกบันทึก', async () => {
    const r = await deskDoubleTimeout(cid => env(17, { client_id: cid, giver_name: 'ผู้ให้ทดสอบ ก', amount: 1000, mine: true }))
    t.eq(r.giver, { party: null, name: 'ผู้ให้ทดสอบ ข' }, 'ผู้ให้ซองที่ยังไม่ถูกบันทึกไม่หาย')
    t.eq(r.amount, '2500', 'ยอด 2500 ไม่หาย')
    t.ok(r.text.includes('ซองที่กดก่อนหน้านี้ (ผู้ให้ทดสอบ ก) บันทึกแล้ว เลขที่ 17'), 'บอกว่าเลข 17 เป็นของซองแรก')
    t.ok(r.text.includes('ข้อมูลในฟอร์มตอนนี้ยังไม่ถูกบันทึก'), 'บอกว่าฟอร์มยังไม่ถูกบันทึก')
    t.eq(r.last.props.env.giver_name, 'ผู้ให้ทดสอบ ก', 'แผงเลขล่าสุด = ซองแรก')
    t.eq(r.calls, 2, 'ไม่ส่งซ้ำเอง')
  })

  t.test('โต๊ะรับซอง: ไม่รู้ผล 2 ครั้งติด แล้วข้อมูลมาเป็นซองที่ส่งครั้งหลัง = ล้างฟอร์ม (ไม่ซ้ำ)', async () => {
    const r = await deskDoubleTimeout(cid => env(18, { client_id: cid, giver_name: 'ผู้ให้ทดสอบ ข', amount: 2500, mine: true }))
    t.eq(r.giver, null, 'ล้างผู้ให้')
    t.eq(r.amount, '', 'ล้างยอด')
    t.ok(!r.text.includes('ข้อมูลในฟอร์มตอนนี้ยังไม่ถูกบันทึก'), 'ไม่เตือนผิด')
    t.eq(r.last.props.env.no, 18, 'แผงเลขล่าสุด = ซองที่บันทึก')
  })

  t.test('โต๊ะรับซอง: ชื่อที่ฐานข้อมูลตัดอักขระล่องหนท้ายชื่อ = ยังนับเป็นซองเดิม', async () => {
    const U = await t.load('components/seating/envelopes/envUi.tsx')
    const saved = { cid: 'x', partyId: null, giverName: 'ผู้ให้ทดสอบ ง', amount: 500 }
    t.eq(U.envFormIsPending(saved, { party: null, name: 'ผู้ให้ทดสอบ ง\u200b' }, '500'), true, 'zero-width ท้ายชื่อ')
    t.eq(U.envFormIsPending(saved, { party: null, name: '\u00a0ผู้ให้ทดสอบ ง' }, '500'), true, 'nbsp หน้าชื่อ')
    t.eq(U.envFormIsPending(saved, { party: null, name: 'ผู้ให้ทดสอบ  ง' }, '500'), false, 'ช่องว่างกลางชื่อไม่ถูกตัด')
    t.eq(U.envFormIsPending(saved, { party: null, name: 'ผู้ให้ทดสอบ ง' }, '0'), false, 'ยอด 0 = ไม่ระบุยอด ไม่ตรง 500')
  })

  // ---------------------------------------------------------------------------
  t.test('ชื่อซ้ำหลังนับเงินปิดยอด: บอกให้แจ้งผู้จัดการ (ไม่ชี้ไปที่ปุ่มที่ไม่มี)', async () => {
    const { default: Desk } = await t.load('components/seating/envelopes/EnvelopeDesk.tsx')
    await withWindow(async () => {
      const dup = env(5, { giver_name: 'ผู้ให้ทดสอบ ง', mine: true })
      const sb = fakeSb(() => ({ data: { envelope: dup, already_saved: false, same_giver_nos: [2], totals: null }, error: null }))
      const host = makeHost(sb, ctx)
      const totals = E.parseSeatEnvTotals({ count: 5, last_count_at: '2026-12-11T12:00:00Z' })
      const book = mkBook([], { view: 'own', totals })
      let tree = host.render(Desk, { book })
      walk(tree, n => typeof n.props.onPick === 'function')[0].props.onPick({ party: null, name: 'ผู้ให้ทดสอบ ง' })
      tree = host.render(Desk, { book })
      walk(tree, n => n.type === 'form')[0].props.onSubmit({ preventDefault() {} })
      await flush()
      tree = host.render(Desk, { book })
      const lp = walk(tree, n => n.props && 'sameNos' in n.props)[0]
      t.eq([lp.props.canEdit, lp.props.countLocked], [false, true])
      const locked = textOf(lp.type(lp.props))
      t.ok(locked.includes('ชื่อนี้มีซองเลขที่ 2 อยู่แล้ว'), locked)
      t.ok(locked.includes('แจ้งผู้จัดการให้ยกเลิกซองเลขที่ 5 (นับเงินปิดยอดแล้ว พนักงานยกเลิกเองไม่ได้)'), locked)
      t.ok(!locked.includes('กด “ยกเลิกซองนี้”'), 'ไม่ชี้ไปที่ปุ่มที่ไม่มี')
      t.eq(buttons(lp.type(lp.props)).length, 0, 'ไม่มีปุ่มแก้ไข/ยกเลิก')
      const open = textOf(lp.type({ ...lp.props, canEdit: true, countLocked: false }))
      t.ok(open.includes('ถ้าบันทึกซ้ำโดยไม่ตั้งใจ กด “ยกเลิกซองนี้”'), 'มีปุ่ม = ข้อความเดิม')
      t.ok(!!buttonWith(lp.type({ ...lp.props, canEdit: true, countLocked: false }), 'ยกเลิกซองนี้'))
      const voided = textOf(lp.type({ ...lp.props, env: { ...dup, voided: true } }))
      t.ok(!voided.includes('ชื่อนี้มีซองเลขที่'), 'ยกเลิกแล้ว = ไม่ต้องเตือนซ้ำ')
    })
  })

  t.test('หน้านับเงิน: เตือนก่อนบันทึกว่าพนักงานจะแก้/ยกเลิก/ใส่ยอดไม่ได้ + ใส่ยอดให้เสร็จก่อน', async () => {
    const { default: Count } = await t.load('components/seating/envelopes/CountPanel.tsx')
    const host = makeHost(fakeSb(UNSURE), ctx)
    const totals = E.parseSeatEnvTotals({
      count: 2, no_amount: 1, sum: 1000,
      cells: [{ side: 'groom', method: 'cash', count: 2, no_amount: 1, sum: 1000 }],
    })
    const tree = host.render(Count, { book: mkBook([], { totals }), onPrint() {}, onDone() {} })
    const s = textAll(tree)
    t.ok(s.includes('หลังบันทึกผลการนับ พนักงานจะแก้ไข/ยกเลิก/ใส่ยอดซองที่ตัวเองบันทึกไม่ได้อีก — ทำได้เฉพาะผู้จัดการ'), 'เตือนก่อนกด')
    t.ok(s.includes('ใส่ยอดในแท็บ “ใส่ยอดตามเลข” ให้เสร็จก่อนบันทึกผลการนับ'), 'ใส่ยอดให้เสร็จก่อน')
    const host2 = makeHost(fakeSb(UNSURE), { event: { ...EVENT, archived: true }, parties: [] })
    const ro = textAll(host2.render(Count, { book: mkBook([], { totals }), onPrint() {}, onDone() {} }))
    t.ok(!ro.includes('หลังบันทึกผลการนับ พนักงาน'), 'เก็บถาวร = ไม่ต้องเตือน')
  })

  // ---------------------------------------------------------------------------
  t.test('CSV: ซองที่ยกเลิกไม่มียอดในคอลัมน์ยอดเงิน (รวม = ยอดบนจอ/เอกสาร) ; คอลัมน์เดิมลำดับเดิม ไม่ตัดแถว', async () => {
    const { envCsvRows, ENV_CSV_HEAD } = await t.load('components/seating/envelopes/envCsv.ts')
    const OLD = ['เลขที่', 'วันที่รับ', 'เวลา', 'ผู้ให้ซอง', 'อยู่ในรายชื่อแขก', 'ฝ่าย', 'วิธีรับ', 'ยอดเงิน (บาท)', 'หมายเหตุ', 'จุดรับซอง',
      'ผู้บันทึก', 'สถานะ', 'เหตุผลที่ยกเลิก', 'แก้ไข (ครั้ง)']
    t.eq(ENV_CSV_HEAD.slice(0, OLD.length), OLD, 'คอลัมน์เดิมลำดับเดิม')
    t.eq(ENV_CSV_HEAD.slice(OLD.length), ['ยอดของซองที่ยกเลิก (บาท)'], 'เพิ่มคอลัมน์ท้ายสุดคอลัมน์เดียว')
    const rows = [
      env(3, { amount: 2000, voided: true, void_reason: 'บันทึกซ้ำกับเลข 2' }), env(1, { amount: 1000 }),
      env(2, { amount: 2000 }), env(4, { amount: null }), env(5, { amount: null, voided: true, void_reason: 'ผิดงาน' }),
    ]
    const out = envCsvRows(rows)
    t.eq(out.length, 6, 'ทุกซองยังอยู่ (รวมที่ยกเลิก)')
    t.eq(out.slice(1).map(r => r[0]), [1, 2, 3, 4, 5], 'เรียงตามเลข')
    const ai = ENV_CSV_HEAD.indexOf('ยอดเงิน (บาท)')
    const si = ENV_CSV_HEAD.indexOf('สถานะ')
    const vi = ENV_CSV_HEAD.indexOf('ยอดของซองที่ยกเลิก (บาท)')
    const sum = out.slice(1).reduce((s, r) => s + (typeof r[ai] === 'number' ? r[ai] : 0), 0)
    t.eq(sum, E.envTotalsOf(rows).sum, 'รวมคอลัมน์ยอดเงิน = ยอดบนจอ/เอกสาร (3,000)')
    t.eq(sum, 3000)
    t.eq([out[3][ai], out[3][si], out[3][vi]], ['', 'ยกเลิก', 2000], 'ซองที่ยกเลิก: ยอดว่าง + สถานะ + ยอดเดิมคอลัมน์ท้าย')
    t.eq([out[1][ai], out[1][si], out[1][vi]], [1000, 'ปกติ', ''])
    t.eq([out[4][ai], out[5][ai], out[5][vi]], ['', '', ''], 'ไม่ระบุยอด = ว่าง')
    t.ok(out.every(r => r.length === ENV_CSV_HEAD.length), 'ทุกแถวคอลัมน์ครบ')
    const pd = t.readText('components/seating/envelopes/EnvPrintDialog.tsx')
    t.ok(pd.includes("ส่งออก CSV ({rows.length - voidN} ซอง{voidN > 0 ? ` + ยกเลิก ${voidN}` : ''})"), 'ปุ่มนับเฉพาะซองที่ไม่ยกเลิก + บอกจำนวนที่ยกเลิก')
  })
}
