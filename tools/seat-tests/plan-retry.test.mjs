// ===== แท็บ "วางแผนงาน" — เพิ่มรายการใหม่แล้วเน็ตหลุด แก้ช่องแล้วกดบันทึกซ้ำ (client_id เดิม) =====
// เซิร์ฟเวอร์ตอบแถวเดิมที่บันทึกไว้แล้วจากครั้งก่อน (already_saved) — ถ้าต่างจากที่กรอกตอนนี้:
//   ไม่แจ้งสำเร็จ/ไม่ปิดหน้าต่าง · เตือน planAlreadySavedMsg · หน้าต่างกลายเป็น "แก้ไขรายการเดิม" (ส่ง id + updated_at + ช่องที่ต่าง)
//   ถ้าไม่ต่าง = สำเร็จตามปกติ (ไม่เตือนเกินจำเป็น)
// ครอบทุกหน้าต่างเพิ่ม: รายการจ่ายเงิน · งานเช็คลิสต์ · ของที่ต้องเตรียม · ลำดับงาน · เวนเดอร์ · เพิ่มหมวด
// ไม่แตะเน็ต/ฐานข้อมูล — runner ปลอม + ตัวรัน hooks ปลอม ; ชื่อสมมุติทั้งหมด
import { createRequire, registerHooks } from 'node:module'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import { installTsxHooks } from './lib/tsx-hooks.mjs'

installTsxHooks()

// PaymentDialog สร้าง supabase client ตอนเรนเดอร์ (ใช้อัปโหลดรูป) → client ปลอมเฉพาะไฟล์ที่โหลดด้วย ?fakesb
let fakeSbInstalled = false
function installFakeSb() {
  if (fakeSbInstalled) return
  fakeSbInstalled = true
  const FAKE_CLIENT = 'data:text/javascript,' + encodeURIComponent('export function createClient() { return {} }')
  registerHooks({
    resolve(specifier, context, next) {
      if (specifier === '@/lib/supabase/client' && context.parentURL?.includes('PaymentDialog.tsx?fakesb')) {
        return { url: FAKE_CLIENT, format: 'module', shortCircuit: true }
      }
      return next(specifier, context)
    },
  })
}

const T1 = '2027-01-01T00:00:00.000001+00:00'
const T2 = '2027-01-02T00:00:00.000002+00:00'
const summary = () => ({
  today: '2027-01-10',
  tasks: { total: 0, todo: 0, doing: 0, done: 0, skip: 0, countable: 0, overdue: 0, percent: null, by_period: [] },
  vendors: { total: 0, by_status: { contacted: 0, meeting: 0, quote: 0, booked: 0, declined: 0 }, by_category: [] },
  money: null,
})
const bundle = (o = {}) => ({
  event_id: 'e1',
  access: { view: 'manager', can_money: true, can_edit: true, is_manager: true, locked: false, lock_reason: null },
  book: { quota_groom: null, quota_bride: null, quota_both: null, settings_at: null, settings_by_name: null, budget_total: null, budget_at: null, budget_by_name: null },
  categories: [], tasks: [], vendors: [], payments: [], timeline: [], kit: [], summary: summary(), today: '2027-01-10', server_now: '2027-01-10T03:00:00Z',
  ...o,
})
const EVENT = { id: 'e1', name1: 'เจ้าบ่าวทดสอบ', name2: 'เจ้าสาวทดสอบ', event_date: '2027-06-12', archived: false, purged_at: null, status: 'active', schedule: null }
const pay = (id, o = {}) => ({
  id, title: `รายการทดสอบ ${id}`, vendor_id: null, vendor_name: null, category_id: null, amount: 1000, due_date: null, paid: false,
  paid_date: null, paid_method: null, note: null, slip_path: null, receipt_path: null, state: 'nodue', days: null, cancelled: false,
  cancelled_at: null, cancelled_by_name: null, cancel_reason: null, created_at: '2027-01-01T00:00:00Z', created_by_name: null,
  updated_at: T1, updated_by_name: null, ...o,
})
const task = (id, o = {}) => ({
  id, period: 'm1', title: `งานทดสอบ ${id}`, category_id: null, owner: 'both', owner_other: null, due_date: null,
  due: '2027-05-12', overdue: false, status: 'todo', note: null, sort: 10, seed_key: null, done_at: null,
  updated_at: T1, updated_by_name: null, ...o,
})
const kit = (id, o = {}) => ({ id, grp: 'other', name: `ของทดสอบ ${id}`, qty: null, prepared: false, note: null, sort: 10, seed_key: null, updated_at: T1, ...o })
const tl = (id, o = {}) => ({ id, time_at: null, time_end: null, activity: `กิจกรรม ${id}`, person: null, phone: null, note: null, seed_key: null, updated_at: T1, ...o })
const vendor = (id, o = {}) => ({
  id, name: `ร้านสมมุติ ${id}`, contact_name: null, category_id: null, status: 'contacted', address: null, phone: null, website: null,
  line_id: null, capacity: null, price: null, note: null, sort: 10, payments_count: null, updated_at: T1, updated_by_name: null, ...o,
})
const cat = (id, o = {}) => ({ id, name: `หมวดทดสอบ ${id}`, sort: 10, hidden: false, seed_key: null, budget_mode: 'none', budget_percent: null, budget_amount: null, updated_at: T1, ...o })

function walk(node, pred, out = []) {
  if (node == null || typeof node !== 'object') return out
  if (Array.isArray(node)) { for (const n of node) walk(n, pred, out); return out }
  if (node.props) {
    if (pred(node)) out.push(node)
    for (const v of Object.values(node.props)) if (v && typeof v === 'object') walk(v, pred, out)
  }
  return out
}
const byId = (tree, id) => walk(tree, n => n.props.id === id)[0]
const primary = tree => walk(tree, n => n.type === 'button' && typeof n.props.className === 'string' && n.props.className.includes('btn-primary'))[0]
/** ข้อความเตือน/ผิดพลาดท้ายหน้าต่าง (DialogError err / PlanDialogErrorBox error / DialogMessage text) */
function messages(tree) {
  const out = []
  for (const n of walk(tree, x => !!(x.props.err || x.props.error || typeof x.props.text === 'string'))) {
    const m = n.props.err ?? n.props.error
    if (m && typeof m.text === 'string') out.push({ text: m.text, warn: !!m.warn })
    else if (typeof n.props.text === 'string') out.push({ text: n.props.text, warn: n.props.tone === 'warn' })
  }
  return out
}
const flush = () => new Promise(r => setTimeout(r, 5))
const FAIL_UNSURE = { ok: false, error: 'เชื่อมต่อไม่สำเร็จ ไม่แน่ใจว่าบันทึกแล้วหรือยัง', hint: null, conflict: false, missing: false, answered: false }

function fakeRun(answer) {
  const calls = []
  const run = async (fn, args) => {
    calls.push({ fn, args: JSON.parse(JSON.stringify(args)) })
    return answer(fn, args, calls.length)
  }
  return { run, calls }
}

export default async function (t) {
  const req = createRequire(path.join(t.repo, 'package.json'))
  const React = req('react')
  const internals = React.__SECRET_INTERNALS_DO_NOT_USE_OR_YOU_WILL_BE_FIRED
  const K = await t.load('components/seating/plan/contract.ts')
  installFakeSb()
  const PaymentDialog = (await import(`${pathToFileURL(path.join(t.repo, 'components/seating/plan/budget/PaymentDialog.tsx')).href}?fakesb`)).default
  const TaskDialog = (await t.load('components/seating/plan/checklist/TaskDialog.tsx')).default
  const KitDialog = (await t.load('components/seating/plan/kit/KitDialog.tsx')).default
  const TimelineDialog = (await t.load('components/seating/plan/timetable/TimelineDialog.tsx')).default
  const VendorDialog = (await t.load('components/seating/plan/vendors/VendorDialog.tsx')).default
  const CM = await t.load('components/seating/plan/budget/CategoryManagerDialog.tsx')

  function makeHost() {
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
        const v = fn()
        slots[k] = { v, deps }
        return v
      },
      useCallback(fn, deps) { return disp.useMemo(() => fn, deps) },
      useRef(init) {
        const k = i++
        if (!(k in slots)) slots[k] = { current: init }
        return slots[k]
      },
      useContext() { return null },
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
  const type = (tree, id, value) => byId(tree, id).props.onChange({ target: { value } })

  /**
   * ขั้นตอนเดียวกันทุกหน้าต่าง: กรอก → บันทึก (ไม่รู้ผล) → แก้ช่อง → บันทึก (ได้แถวเดิม already_saved) → ต้องเตือน + ไม่ปิด
   * → บันทึกอีกครั้ง = แก้แถวเดิม (id + updated_at + ช่องที่ต่าง) → สำเร็จ
   */
  async function scenario({ name, Comp, props, fill, change, savedRow, updatedRow, savePress = tree => primary(tree).props.onClick(), expectEditPatch, done }) {
    const { run, calls } = fakeRun(async (fn, args, n) => {
      if (n === 1) return FAIL_UNSURE
      if (n === 2) return { ok: true, data: { row: savedRow, already_saved: true, summary: summary() } }
      return { ok: true, data: { row: updatedRow, already_saved: false, summary: summary() } }
    })
    const toasts = []
    let closed = 0
    const host = makeHost()
    const p = { ...props, run, notify: x => toasts.push(x), onClose: () => { closed++ }, onSaved: s => toasts.push({ ok: true, text: s }) }
    let tree = host.render(Comp, p)
    fill(tree, () => (tree = host.render(Comp, p)))
    tree = host.render(Comp, p)
    savePress(tree)
    await flush()
    tree = host.render(Comp, p)
    t.eq(calls.length, 1, `${name}: ส่งครั้งแรก`)
    const cid = calls[0].args.p.client_id
    t.ok(typeof cid === 'string' && cid.length > 0, `${name}: มี client_id`)
    change(tree, () => (tree = host.render(Comp, p)))
    tree = host.render(Comp, p)
    savePress(tree)
    await flush()
    tree = host.render(Comp, p)
    t.eq(calls.length, 2, `${name}: ลองซ้ำ`)
    t.eq(calls[1].args.p.client_id, cid, `${name}: ลองซ้ำใช้ client_id เดิม (ไม่สร้างรายการซ้ำ)`)
    t.eq(toasts.filter(x => x.ok), [], `${name}: ไม่แจ้งสำเร็จเมื่อค่าที่แก้ยังไม่ได้บันทึก`)
    t.eq(closed, 0, `${name}: ไม่ปิดหน้าต่าง`)
    const ms = messages(tree)
    t.ok(ms.some(m => m.warn && m.text.includes('บันทึกไว้แล้วจากการกดครั้งก่อน')), `${name}: เตือน — ${JSON.stringify(ms)}`)
    savePress(tree)
    await flush()
    tree = host.render(Comp, p)
    t.eq(calls.length, 3, `${name}: บันทึกครั้งที่ 3`)
    t.eq(calls[2].args.p, expectEditPatch, `${name}: แก้แถวเดิมด้วย id + updated_at + ช่องที่ต่าง`)
    done(toasts, closed)
  }

  t.test('รายการจ่ายเงิน: ยอดที่แก้หลังเน็ตหลุดไม่หายเงียบๆ (เตือนพร้อมยอดที่บันทึกไว้ แล้วแก้รายการเดิม)', async () => {
    await scenario({
      name: 'รายการจ่าย',
      Comp: PaymentDialog,
      props: { event: EVENT, data: bundle(), payment: null, locked: false },
      fill(tree, re) {
        type(tree, 'plan-pay-title', 'มัดจำทดสอบ')
        tree = re()
        byId(tree, 'plan-pay-amount').props.onChange('10,000')
      },
      change(tree) { byId(tree, 'plan-pay-amount').props.onChange('12,000') },
      savedRow: pay('p9', { title: 'มัดจำทดสอบ', amount: 10000 }),
      updatedRow: pay('p9', { title: 'มัดจำทดสอบ', amount: 12000, updated_at: T2 }),
      expectEditPatch: { id: 'p9', updated_at: T1, amount: 12000 },
      done(toasts, closed) {
        t.eq(toasts, [{ ok: true, text: 'บันทึก "มัดจำทดสอบ" แล้ว' }])
        t.eq(closed, 1)
      },
    })
    t.ok(K.planAlreadySavedMsg('ยอด ฿10,000').includes('(ยอด ฿10,000)'), 'ข้อความบอกยอดที่บันทึกไว้')
  })

  t.test('งานเช็คลิสต์ / ของที่ต้องเตรียม / ลำดับงาน / เวนเดอร์: แก้ช่องหลังเน็ตหลุด = เตือน + แก้รายการเดิม', async () => {
    await scenario({
      name: 'งาน',
      Comp: TaskDialog,
      props: { eventId: 'e1', eventDate: '2027-06-12', task: null, period: 'm1', categoryId: null, categories: [], locked: false, onDelete() {}, onHistory() {}, openCategories() {} },
      fill(tree) { type(tree, 'plan-task-title', 'จองสถานที่ทดสอบ') },
      change(tree) { type(tree, 'plan-task-title', 'จองสถานที่ทดสอบ ฝั่งริมน้ำ') },
      savedRow: task('t9', { title: 'จองสถานที่ทดสอบ' }),
      updatedRow: task('t9', { title: 'จองสถานที่ทดสอบ ฝั่งริมน้ำ', updated_at: T2 }),
      expectEditPatch: { id: 't9', updated_at: T1, title: 'จองสถานที่ทดสอบ ฝั่งริมน้ำ' },
      done(toasts, closed) { t.eq(toasts, [{ ok: true, text: 'บันทึกการแก้ไขแล้ว' }]); t.eq(closed, 1) },
    })
    await scenario({
      name: 'ของที่ต้องเตรียม',
      Comp: KitDialog,
      props: { eventId: 'e1', item: null, grp: 'other', locked: false, onDelete() {}, onHistory() {} },
      fill(tree, re) { type(tree, 'plan-kit-name', 'ร่มทดสอบ'); tree = re(); type(tree, 'plan-kit-qty', '2') },
      change(tree) { type(tree, 'plan-kit-qty', '5') },
      savedRow: kit('k9', { name: 'ร่มทดสอบ', qty: 2 }),
      updatedRow: kit('k9', { name: 'ร่มทดสอบ', qty: 5, updated_at: T2 }),
      expectEditPatch: { id: 'k9', updated_at: T1, qty: 5 },
      done(toasts, closed) { t.eq(toasts, [{ ok: true, text: 'บันทึกการแก้ไขแล้ว' }]); t.eq(closed, 1) },
    })
    await scenario({
      name: 'ลำดับงาน',
      Comp: TimelineDialog,
      props: { eventId: 'e1', row: null, locked: false, onDelete() {}, onHistory() {} },
      fill(tree, re) { type(tree, 'plan-tl-act', 'พิธีทดสอบ'); tree = re(); type(tree, 'plan-tl-at', '09:00') },
      change(tree) { type(tree, 'plan-tl-at', '09:30') },
      savedRow: tl('l9', { activity: 'พิธีทดสอบ', time_at: '09:00' }),
      updatedRow: tl('l9', { activity: 'พิธีทดสอบ', time_at: '09:30', updated_at: T2 }),
      expectEditPatch: { id: 'l9', updated_at: T1, time_at: '09:30' },
      done(toasts, closed) { t.eq(toasts, [{ ok: true, text: 'บันทึกการแก้ไขแล้ว' }]); t.eq(closed, 1) },
    })
    await scenario({
      name: 'เวนเดอร์',
      Comp: VendorDialog,
      props: { eventId: 'e1', data: bundle(), locked: false, vendor: null },
      fill(tree, re) { type(tree, 'plan-vendor-name', 'ร้านดอกไม้สมมุติ'); tree = re(); type(tree, 'plan-vendor-phone', '081-111-1111') },
      change(tree) { type(tree, 'plan-vendor-phone', '082-222-2222') },
      savedRow: vendor('v9', { name: 'ร้านดอกไม้สมมุติ', phone: '081-111-1111' }),
      updatedRow: vendor('v9', { name: 'ร้านดอกไม้สมมุติ', phone: '082-222-2222', updated_at: T2 }),
      expectEditPatch: { id: 'v9', updated_at: T1, phone: '082-222-2222' },
      done(toasts) { t.eq(toasts, [{ ok: true, text: 'บันทึกเวนเดอร์ "ร้านดอกไม้สมมุติ" แล้ว' }]) },
    })
  })

  t.test('ลองซ้ำแล้วข้อมูลตรงกับที่บันทึกไว้ = สำเร็จตามปกติ (ไม่เตือนเกินจำเป็น)', async () => {
    const { run, calls } = fakeRun(async (fn, args, n) => (n === 1
      ? FAIL_UNSURE
      : { ok: true, data: { row: pay('p8', { title: 'ค่าทดสอบ', amount: 500 }), already_saved: true, summary: summary() } }))
    const toasts = []
    let closed = 0
    const host = makeHost()
    const p = { event: EVENT, data: bundle(), payment: null, locked: false, run, notify: x => toasts.push(x), onClose: () => { closed++ } }
    let tree = host.render(PaymentDialog, p)
    type(tree, 'plan-pay-title', 'ค่าทดสอบ')
    tree = host.render(PaymentDialog, p)
    byId(tree, 'plan-pay-amount').props.onChange('500')
    tree = host.render(PaymentDialog, p)
    primary(tree).props.onClick()
    await flush()
    tree = host.render(PaymentDialog, p)
    primary(tree).props.onClick()
    await flush()
    t.eq(calls.length, 2)
    t.eq(toasts, [{ ok: true, text: 'เพิ่ม "ค่าทดสอบ" ฿500 แล้ว' }])
    t.eq(closed, 1)
  })

  t.test('เพิ่มหมวด: ลองซ้ำหลังเน็ตหลุดแต่เปลี่ยนชื่อแล้ว = บอกว่าชื่อเดิมบันทึกไว้แล้ว ชื่อใหม่ยังไม่ได้เพิ่ม (คงชื่อไว้ในช่อง) ; กดอีกครั้ง = client_id ใหม่', async () => {
    const { run, calls } = fakeRun(async (fn, args, n) => {
      if (n === 1) return FAIL_UNSURE
      if (n === 2) return { ok: true, data: { row: cat('c1', { name: 'ค่ารถทดสอบ' }), already_saved: true, summary: summary() } }
      return { ok: true, data: { row: cat('c2', { name: args.p.name }), already_saved: false, summary: summary() } }
    })
    const host = makeHost()
    const p = { event: EVENT, data: bundle(), locked: false, run, notify() {}, onClose() {} }
    let tree = host.render(CM.default, p)
    const submit = () => walk(tree, n => n.type === 'form')[0].props.onSubmit({ preventDefault() {} })
    type(tree, 'plan-cat-new', 'ค่ารถทดสอบ')
    tree = host.render(CM.default, p)
    submit()
    await flush()
    tree = host.render(CM.default, p)
    type(tree, 'plan-cat-new', 'ค่าเรือทดสอบ')
    tree = host.render(CM.default, p)
    submit()
    await flush()
    tree = host.render(CM.default, p)
    t.eq(calls[1].args.p.client_id, calls[0].args.p.client_id, 'ลองซ้ำใช้ client_id เดิม')
    t.eq(byId(tree, 'plan-cat-new').props.value, 'ค่าเรือทดสอบ', 'ชื่อใหม่ยังอยู่ในช่อง (ไม่ล้างเงียบๆ)')
    const ms = messages(tree)
    t.ok(ms.some(m => m.warn && m.text === CM.categoryAlreadySavedText('ค่ารถทดสอบ', 'ค่าเรือทดสอบ')), JSON.stringify(ms))
    submit()
    await flush()
    t.eq(calls.length, 3)
    t.ok(calls[2].args.p.client_id !== calls[0].args.p.client_id, 'ชื่อใหม่ = client_id ใหม่ (สร้างหมวดใหม่จริง)')
    t.eq(calls[2].args.p.name, 'ค่าเรือทดสอบ')
    // ชื่อเดิม (ต่างแค่ช่องว่าง/ตัวพิมพ์) = ถือว่าเป็นหมวดเดียวกัน → สำเร็จตามปกติ
    const r2 = fakeRun(async (fn, args, n) => (n === 1 ? FAIL_UNSURE : { ok: true, data: { row: cat('c1', { name: 'Flowers ทดสอบ' }), already_saved: true, summary: summary() } }))
    const host2 = makeHost()
    const p2 = { ...p, run: r2.run }
    tree = host2.render(CM.default, p2)
    type(tree, 'plan-cat-new', 'Flowers ทดสอบ')
    tree = host2.render(CM.default, p2)
    submit()
    await flush()
    tree = host2.render(CM.default, p2)
    type(tree, 'plan-cat-new', 'flowers   ทดสอบ')
    tree = host2.render(CM.default, p2)
    submit()
    await flush()
    tree = host2.render(CM.default, p2)
    t.eq(byId(tree, 'plan-cat-new').props.value, '', 'ชื่อเดียวกัน = ล้างช่องตามปกติ')
    t.eq(messages(tree).filter(m => m.warn), [], 'ไม่เตือน')
  })
}
