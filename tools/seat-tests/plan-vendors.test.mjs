// ===== แท็บวางแผนงาน › เวนเดอร์ (components/seating/plan/vendors/*) =====
// ตัวช่วยล้วน: เบอร์โทร/ลิงก์โทร · เว็บไซต์ (เติม https:// ; ลิงก์เฉพาะ http/https) · กรองสถานะ/หมวด/ค้นหา · การ์ดสรุปรายหมวด
// ฟอร์ม: ตรวจช่อง · ส่งเฉพาะช่องที่เปลี่ยน · ราคาส่งเฉพาะผู้มีสิทธิ์ยอดเงิน (ไม่ส่งคีย์ price เลยเมื่อไม่มีสิทธิ์)
// คอมโพเนนต์ (ตัวรัน hooks ปลอม): เพิ่มใหม่ใช้ client_id เดิมจนสำเร็จ (กดซ้ำ = ส่งครั้งเดียว) · แก้ไขส่ง id + updated_at ตอนเปิด
//   · เครื่องอื่นแก้ก่อน = เตือน + ปุ่มโหลดข้อมูลล่าสุด · แผง: ไม่มีสิทธิ์ยอดเงิน = ไม่มีคอลัมน์ราคา · เปลี่ยนสถานะจากแถว · ล็อก = ปิดปุ่มเขียน
// ไม่แตะเน็ต/ฐานข้อมูล — runner ปลอม ; ชื่อสมมุติทั้งหมด
import { createRequire } from 'node:module'
import path from 'node:path'
import { installTsxHooks } from './lib/tsx-hooks.mjs'

installTsxHooks()

const T1 = '2027-01-01T00:00:00.000001+00:00'
const T2 = '2027-01-02T00:00:00.000002+00:00'

const vendor = (id, o = {}) => ({
  id, name: `ร้านสมมุติ ${id}`, contact_name: null, category_id: null, status: 'contacted', address: null, phone: null, website: null,
  line_id: null, capacity: null, price: null, note: null, sort: 10, payments_count: null, updated_at: T1, updated_by_name: null, ...o,
})
const cat = (id, o = {}) => ({
  id, name: `หมวดทดสอบ ${id}`, sort: 10, hidden: false, seed_key: null, budget_mode: 'none', budget_percent: null, budget_amount: null,
  updated_at: T1, ...o,
})
const summary = (o = {}) => ({
  today: '2027-01-10',
  tasks: { total: 0, todo: 0, doing: 0, done: 0, skip: 0, countable: 0, overdue: 0, percent: null, by_period: [] },
  vendors: { total: 0, by_status: { contacted: 0, meeting: 0, quote: 0, booked: 0, declined: 0 }, by_category: [] },
  money: null,
  ...o,
})
const bundle = (o = {}, canMoney = true) => ({
  event_id: 'e1',
  access: { view: canMoney ? 'manager' : 'own', can_money: canMoney, can_edit: true, is_manager: canMoney, locked: false, lock_reason: null },
  book: { quota_groom: null, quota_bride: null, quota_both: null, settings_at: null, settings_by_name: null, budget_total: null, budget_at: null, budget_by_name: null },
  categories: [], tasks: [], vendors: [], payments: [], timeline: [], kit: [], summary: summary(), today: '2027-01-10', server_now: '2027-01-10T03:00:00Z',
  ...o,
})
const EVENT = { id: 'e1', name1: 'เจ้าบ่าวทดสอบ', name2: 'เจ้าสาวทดสอบ', event_date: '2027-06-12', archived: false, purged_at: null, status: 'active', schedule: null }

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
    if (typeof node.props.title === 'string') s += ` ${node.props.title}`
    return s
  }
  return ''
}
const byId = (tree, id) => walk(tree, n => n.props.id === id)[0]
const buttons = tree => walk(tree, n => n.type === 'button')
const buttonWith = (tree, word) => buttons(tree).find(b => textOf(b).includes(word))
const buttonLabel = (tree, label) => buttons(tree).find(b => b.props['aria-label'] === label)
const flush = () => new Promise(r => setTimeout(r, 5))

function fakeRun(answer) {
  const calls = []
  const run = async (fn, args) => {
    calls.push({ fn, args: JSON.parse(JSON.stringify(args)) })
    return answer(fn, args, calls.length)
  }
  return { run, calls }
}
const FAIL_UNSURE = { ok: false, error: 'เชื่อมต่อไม่สำเร็จ ลองใหม่อีกครั้ง', hint: null, conflict: false, missing: false, answered: false }
const FAIL_CONFLICT = { ok: false, error: 'ข้อมูลนี้ถูกแก้ไขจากเครื่องอื่นแล้ว — โหลดข้อมูลล่าสุดแล้ว', hint: 'version_conflict', conflict: true, missing: false, answered: true }

export default async function (t) {
  const req = createRequire(path.join(t.repo, 'package.json'))
  const React = req('react')
  const internals = React.__SECRET_INTERNALS_DO_NOT_USE_OR_YOU_WILL_BE_FIRED
  const U = await t.load('components/seating/plan/vendors/vendorUi.ts')
  const K = await t.load('components/seating/plan/contract.ts')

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

  // ---------------------------------------------------------------------------
  t.test('เบอร์โทร: ล้างป้าย/วงเล็บ + ลิงก์ tel: เฉพาะเบอร์แรก', async () => {
    t.eq(U.planCleanPhone('Tel: 081-234-5678'), { value: '081-234-5678', error: null })
    t.eq(U.planCleanPhone('โทร. 02-123-4567, 081-234-5678'), { value: '02-123-4567 081-234-5678', error: null })
    t.eq(U.planCleanPhone('+66 81 234 5678'), { value: '+66 81 234 5678', error: null })
    t.eq(U.planCleanPhone('๐๘๑-๒๓๔-๕๖๗๘').value, '081-234-5678', 'เลขไทย')
    t.ok(U.planCleanPhone('081-234-5678 คุณทดสอบ').error, 'มีชื่อปน = ให้แก้ (เซิร์ฟเวอร์รับเฉพาะ 0-9 + - เว้นวรรค)')
    t.ok(U.planCleanPhone('0'.repeat(31)).error, 'ยาวเกิน 30')
    t.eq(U.planPhoneHref('081-234-5678'), 'tel:0812345678')
    t.eq(U.planPhoneHref('02-123-4567 081-234-5678'), 'tel:021234567', 'เบอร์บ้าน 9 หลัก — เบอร์แรก')
    t.eq(U.planPhoneHref('081 234 5678 / 089 000 0000'), 'tel:0812345678', 'มือถือ 10 หลัก — เบอร์แรก')
    t.eq(U.planPhoneHref('+66 81 234 5678'), 'tel:+66812345678')
    t.eq(U.planPhoneHref(null), null)
    t.eq(U.planPhoneHref('12'), null, 'สั้นเกินไป = ไม่ทำลิงก์')
    t.eq(U.planPhoneHref('1669'), 'tel:1669', 'เบอร์สั้น 4 หลักได้')
  })

  t.test('เว็บไซต์: เติม https:// · ลิงก์เฉพาะ http/https · ป้ายสั้น', async () => {
    t.eq(U.planCleanWebsite('example.com/shop'), { value: 'https://example.com/shop', error: null })
    t.eq(U.planCleanWebsite('  https://example.com  '), { value: 'https://example.com', error: null })
    t.eq(U.planCleanWebsite(''), { value: null, error: null })
    t.ok(U.planCleanWebsite('javascript:alert(1)').error, 'สคีมอื่น = ผิด')
    t.ok(U.planCleanWebsite('ftp://example.com').error)
    t.ok(U.planCleanWebsite('มีเพจเฟซบุ๊ก').error, 'ข้อความ = ผิด')
    t.eq(K.planSafeUrl('javascript:alert(1)'), null, 'ข้อมูลเก่าที่ไม่ใช่ http(s) ไม่ทำเป็นลิงก์')
    t.eq(U.vendorWebsiteLabel('https://www.example.com/'), 'www.example.com')
    t.eq(U.vendorWebsiteLabel(`https://example.com/${'a'.repeat(60)}`).length, 40)
  })

  t.test('กรอง: สถานะ / หมวด / ไม่ระบุหมวด / ค้นหา (รวมเบอร์โทร)', async () => {
    const cats = [cat('c1', { name: 'ดอกไม้และตกแต่ง' }), cat('c2', { name: 'ภาพนิ่งและวิดีโอ' })]
    const vs = [
      vendor('v1', { name: 'ร้านดอกไม้สมมุติ', category_id: 'c1', status: 'booked', phone: '081-234-5678' }),
      vendor('v2', { name: 'ทีมภาพทดสอบ', category_id: 'c2', status: 'quote', contact_name: 'คุณทดสอบ ก' }),
      vendor('v3', { name: 'ร้านไม่มีหมวด', note: 'ดอกไม้สด' }),
    ]
    const f = (o) => U.filterVendors(vs, cats, { status: 'all', category: U.VENDOR_CAT_ALL, q: '', ...o }).map(v => v.id)
    t.eq(f({}), ['v1', 'v2', 'v3'], 'คงลำดับเดิม')
    t.eq(f({ status: 'booked' }), ['v1'])
    t.eq(f({ category: 'c2' }), ['v2'])
    t.eq(f({ category: U.VENDOR_CAT_NONE }), ['v3'])
    t.eq(f({ q: 'ดอกไม้' }), ['v1', 'v3'], 'ค้นชื่อ/หมายเหตุ')
    t.eq(f({ q: 'ดอกไม้และ' }), ['v1'], 'ค้นชื่อหมวด')
    t.eq(f({ q: 'คุณทดสอบ' }), ['v2'], 'ค้นผู้ติดต่อ')
    t.eq(f({ q: '0812' }), ['v1'], 'ค้นเบอร์โดยไม่ต้องพิมพ์ขีด')
    t.eq(f({ q: 'ร้าน ไม่มี' }), ['v3'], 'ทุกคำต้องเจอ')
    t.eq(U.vendorStatusCounts(vs), { contacted: 1, meeting: 0, quote: 1, booked: 1, declined: 0 })
  })

  t.test('การ์ดหมวด: ตัวเลขจากเซิร์ฟเวอร์ · หมวดซ่อนที่ว่างไม่แสดง · ไม่ระบุหมวดแสดงเมื่อมีตัวเลข', async () => {
    const cats = [cat('c1'), cat('c2', { hidden: true }), cat('c3', { hidden: true })]
    const rows = [
      { category_id: 'c1', listed: 0, booked: 0, open_tasks: 0 },
      { category_id: 'c2', listed: 0, booked: 0, open_tasks: 0 },
      { category_id: 'c3', listed: 1, booked: 1, open_tasks: 2 },
      { category_id: 'gone', listed: 3, booked: 0, open_tasks: 0 },
      { category_id: null, listed: 2, booked: 0, open_tasks: 0 },
    ]
    const cards = U.vendorCategoryCards(rows, cats)
    t.eq(cards.map(c => c.categoryId), ['c1', 'c3', null])
    t.eq(cards[1], { categoryId: 'c3', name: 'หมวดทดสอบ c3', hidden: true, listed: 1, booked: 1, openTasks: 2 })
    t.eq(cards[2].name, 'ไม่ระบุหมวด')
    t.eq(U.vendorCategoryCards([{ category_id: null, listed: 0, booked: 0, open_tasks: 0 }], cats), [], 'ไม่ระบุหมวดที่ว่าง = ไม่แสดง')
  })

  t.test('ตรวจฟอร์ม: ชื่อจำเป็น · เบอร์/เว็บ/จำนวน · ราคาเฉพาะผู้มีสิทธิ์ · ไม่ปัดเงียบๆ', async () => {
    const d = U.vendorDraftFrom(null)
    t.eq(d.status, 'contacted', 'สถานะเริ่มต้น = ติดต่อแล้ว')
    t.eq(U.validateVendorDraft(d, true).errors.name, 'กรุณาใส่ชื่อเวนเดอร์')
    const good = { ...d, name: '  ร้านดอกไม้สมมุติ  ', phone: 'โทร 081-234-5678', website: 'example.com', capacity: '๓๐๐', price: '45,000.50', note: 'บรรทัด 1\nบรรทัด 2' }
    const r = U.validateVendorDraft(good, true)
    t.eq(r.errors, {})
    t.eq([r.values.name, r.values.phone, r.values.website, r.values.capacity, r.values.price, r.values.note],
      ['ร้านดอกไม้สมมุติ', '081-234-5678', 'https://example.com', 300, 45000.5, 'บรรทัด 1\nบรรทัด 2'])
    const nm = U.validateVendorDraft(good, false)
    t.eq('price' in nm.values, false, 'ไม่มีสิทธิ์ยอดเงิน = ไม่มีราคาเลย')
    const bad = U.validateVendorDraft({ ...good, price: '12.345', capacity: '2.5', website: 'javascript:x', phone: 'ไม่มี' }, true).errors
    t.ok(bad.price && bad.price.includes('ทศนิยม'), 'ราคา 3 ตำแหน่ง = ผิด')
    t.ok(bad.capacity && bad.website && bad.phone)
    t.ok(U.validateVendorDraft({ ...good, name: 'ก'.repeat(K.PLAN_TEXT_MAX.vendorName + 1) }, true).errors.name.includes('ยาวเกินไป'))
    t.ok(U.validateVendorDraft({ ...good, price: '-100' }, true).errors.price, 'ติดลบ = ผิด')
    t.eq(U.validateVendorDraft({ ...good, price: '0' }, true).values.price, 0, 'ราคา 0 ได้ (ฟรี)')
  })

  t.test('ข้อมูลที่ส่ง: เพิ่มใหม่ = ช่องที่มีค่า ; แก้ไข = เฉพาะที่เปลี่ยน ; ราคาเทียบแบบสตางค์', async () => {
    const d = { ...U.vendorDraftFrom(null), name: 'ร้านทดสอบ', phone: '081-234-5678', price: '' }
    t.eq(U.vendorPatch(null, U.validateVendorDraft(d, true).values), { name: 'ร้านทดสอบ', status: 'contacted', phone: '081-234-5678' })
    t.eq(U.vendorPatch(null, U.validateVendorDraft({ ...d, price: '1000' }, true).values).price, 1000)
    const v = vendor('v1', { name: 'ร้านทดสอบ', phone: '081-234-5678', price: 1000.1, note: 'เดิม' })
    const same = U.validateVendorDraft(U.vendorDraftFrom(v), true).values
    t.eq(U.vendorPatch(v, same), {}, 'ไม่ได้แก้อะไร = ไม่ส่ง')
    t.eq(U.vendorDraftFrom(v).price, '1000.1', 'ราคาในช่องกรอกไม่ปัด')
    const ch = U.validateVendorDraft({ ...U.vendorDraftFrom(v), note: '', status: 'booked', price: '1,000.10' }, true).values
    t.eq(U.vendorPatch(v, ch), { status: 'booked', note: null }, 'ลบหมายเหตุ = null ; ราคาเท่าเดิมไม่ส่ง')
    const nm = U.validateVendorDraft({ ...U.vendorDraftFrom(vendor('v2', { name: 'ร้านทดสอบ' })), status: 'quote' }, false).values
    t.eq(U.vendorPatch(vendor('v2', { name: 'ร้านทดสอบ' }), nm), { status: 'quote' }, 'ไม่มีสิทธิ์ยอดเงิน = ไม่มีคีย์ price')
  })

  // ---------------------------------------------------------------------------
  const Dlg = (await t.load('components/seating/plan/vendors/VendorDialog.tsx')).default
  const Panel = (await t.load('components/seating/plan/vendors/VendorsPanel.tsx')).default

  t.test('หน้าต่างเพิ่ม: client_id เดิมจนสำเร็จ · กดซ้ำส่งครั้งเดียว · ไม่มีสิทธิ์ยอดเงินไม่มีช่อง/คีย์ราคา', async () => {
    let n = 0
    let release
    const gate = new Promise(r => { release = r })
    const { run, calls } = fakeRun(async (fn, args) => {
      n++
      if (n === 1) return FAIL_UNSURE
      await gate
      return { ok: true, data: { row: vendor('v9', { name: args.p.name }), already_saved: false, summary: summary() } }
    })
    const saved = []
    const host = makeHost()
    const props = { eventId: 'e1', data: bundle({}, false), locked: false, run, vendor: null, onClose() {}, onSaved: s => saved.push(s) }
    let tree = host.render(Dlg, props)
    t.eq(byId(tree, 'plan-vendor-price'), undefined, 'ไม่มีช่องราคา')
    t.ok(textAll(tree).includes(K.PLAN_NO_MONEY_MSG), 'บอกเหตุผลที่ไม่เห็นราคา')
    type(tree, 'plan-vendor-name', 'ร้านดอกไม้สมมุติ')
    tree = host.render(Dlg, props)
    type(tree, 'plan-vendor-phone', '081-234-5678')
    tree = host.render(Dlg, props)
    buttonWith(tree, 'บันทึก').props.onClick()
    await flush()
    tree = host.render(Dlg, props)
    t.ok(textAll(tree).includes('เชื่อมต่อไม่สำเร็จ'), 'ไม่รู้ผล = เตือน')
    const p1 = buttonWith(tree, 'บันทึก').props.onClick
    p1()
    p1()
    await flush()
    release()
    await flush()
    t.eq(calls.length, 2, 'กดซ้ำระหว่างรอ = ส่งครั้งเดียว')
    t.eq(calls[0].fn, 'wplan_save_vendor')
    t.ok(calls[0].args.p.client_id && calls[0].args.p.client_id === calls[1].args.p.client_id, 'ลองซ้ำใช้ client_id เดิม')
    t.eq(calls[1].args, { p_event_id: 'e1', p: { client_id: calls[0].args.p.client_id, name: 'ร้านดอกไม้สมมุติ', status: 'contacted', phone: '081-234-5678' } })
    t.eq('price' in calls[1].args.p, false, 'ไม่ส่งคีย์ price')
    t.eq(saved, ['เพิ่มเวนเดอร์ "ร้านดอกไม้สมมุติ" แล้ว'])
  })

  t.test('หน้าต่างแก้ไข: ส่ง id + updated_at ตอนเปิด + เฉพาะช่องที่เปลี่ยน ; เครื่องอื่นแก้ก่อน = ปุ่มโหลดข้อมูลล่าสุด', async () => {
    const v = vendor('v1', { name: 'ทีมภาพทดสอบ', price: 25000, phone: '089-000-0000', category_id: 'c1' })
    const { run, calls } = fakeRun(async () => FAIL_CONFLICT)
    let closed = 0
    const host = makeHost()
    const props = { eventId: 'e1', data: bundle({ categories: [cat('c1')] }), locked: false, run, vendor: v, onClose() { closed++ }, onSaved() {} }
    let tree = host.render(Dlg, props)
    t.eq(byId(tree, 'plan-vendor-price').props.value, '25000', 'ผู้มีสิทธิ์เห็นราคาเดิม')
    type(tree, 'plan-vendor-price', '26,500')
    tree = host.render(Dlg, props)
    buttons(tree).find(b => textOf(b) === 'จองแล้ว').props.onClick()
    tree = host.render(Dlg, props)
    buttonWith(tree, 'บันทึก').props.onClick()
    await flush()
    t.eq(calls[0].args, { p_event_id: 'e1', p: { id: 'v1', updated_at: T1, status: 'booked', price: 26500 } })
    tree = host.render(Dlg, props)
    t.ok(textAll(tree).includes('ถูกแก้ไขจากเครื่องอื่น'), 'แสดงข้อความชนกัน')
    const reload = buttonWith(tree, 'โหลดข้อมูลล่าสุด')
    t.ok(reload, 'มีปุ่มโหลดข้อมูลล่าสุด')
    t.eq(buttonWith(tree, 'บันทึก'), undefined, 'ไม่ให้กดบันทึกทับ')
    reload.props.onClick()
    t.eq(closed, 1)
  })

  t.test('หน้าต่างแก้ไข: ไม่ได้แก้อะไร = ปิดโดยไม่ส่ง ; ช่องผิด = ไม่ส่ง', async () => {
    const { run, calls } = fakeRun(async () => FAIL_UNSURE)
    let closed = 0
    const host = makeHost()
    const props = { eventId: 'e1', data: bundle(), locked: false, run, vendor: vendor('v1'), onClose() { closed++ }, onSaved() {} }
    let tree = host.render(Dlg, props)
    buttonWith(tree, 'บันทึก').props.onClick()
    await flush()
    t.eq([calls.length, closed], [0, 1])
    type(tree, 'plan-vendor-website', 'javascript:alert(1)')
    tree = host.render(Dlg, props)
    buttonWith(tree, 'บันทึก').props.onClick()
    await flush()
    tree = host.render(Dlg, props)
    t.eq(calls.length, 0, 'เว็บไซต์ผิด = ไม่ส่ง')
    t.ok(textAll(tree).includes('ต้องขึ้นต้นด้วย http:// หรือ https://'))
  })

  t.test('แผง: ไม่มีสิทธิ์ยอดเงิน = ไม่มีคอลัมน์ราคา ; มีสิทธิ์ = ราคาแบบ ฿ คั่นหลัก', async () => {
    const vs = [vendor('v1', { name: 'ร้านดอกไม้สมมุติ', price: 45000.5, payments_count: 2, status: 'booked', website: 'javascript:alert(1)' })]
    const base = { event: EVENT, locked: false, reload: async () => {}, notify() {}, openCategories() {}, openImport() {}, openHistory() {} }
    const s = summary({ vendors: { total: 1, by_status: { contacted: 0, meeting: 0, quote: 0, booked: 1, declined: 0 }, by_category: [] } })
    const money = makeHost().render(Panel, { ...base, data: bundle({ vendors: vs, summary: s }), run: async () => FAIL_UNSURE })
    const txt = textAll(money)
    t.ok(txt.includes('ราคาที่เสนอ'), 'หัวคอลัมน์ราคา')
    t.ok(txt.includes(K.planMoney(45000.5)), `ราคา ${K.planMoney(45000.5)}`)
    t.eq(walk(money, n => n.type === 'a' && String(n.props.href).startsWith('javascript')).length, 0, 'ไม่ทำลิงก์ javascript:')
    const noMoney = makeHost().render(Panel, { ...base, data: bundle({ vendors: [{ ...vs[0], price: null, payments_count: null }], summary: s }, false), run: async () => FAIL_UNSURE })
    const t2 = textAll(noMoney)
    t.ok(!t2.includes('ราคาที่เสนอ'), 'ไม่มีคอลัมน์ราคา')
    t.ok(t2.includes(K.PLAN_NO_MONEY_MSG), 'บอกเหตุผล')
  })

  t.test('แผง: เปลี่ยนสถานะจากแถว = ส่ง id + updated_at + status ; ล็อก = ปิดปุ่มเขียน', async () => {
    const v = vendor('v1', { updated_at: T2 })
    const toasts = []
    const { run, calls } = fakeRun(async () => ({ ok: true, data: { row: { ...v, status: 'meeting' }, already_saved: false, summary: summary() } }))
    const host = makeHost()
    const props = { event: EVENT, data: bundle({ vendors: [v] }), locked: false, run, reload: async () => {}, notify: x => toasts.push(x), openCategories() {}, openImport() {}, openHistory() {} }
    const tree = host.render(Panel, props)
    const sel = walk(tree, n => n.type === 'select' && n.props['aria-label'] === 'สถานะของ ร้านสมมุติ v1')
    t.ok(sel.length >= 1, 'มีตัวเลือกสถานะในแถว')
    sel[0].props.onChange({ target: { value: 'meeting' } })
    await flush()
    t.eq(calls.map(c => c.args), [{ p_event_id: 'e1', p: { id: 'v1', updated_at: T2, status: 'meeting' } }])
    t.eq(toasts, [{ ok: true, text: `"ร้านสมมุติ v1" → ${K.PLAN_VENDOR_STATUS_LABEL.meeting}` }])

    const locked = makeHost().render(Panel, { ...props, locked: true })
    t.ok(buttonWith(locked, 'เพิ่มเวนเดอร์').props.disabled, 'เพิ่ม = ปิด')
    t.ok(buttonLabel(locked, 'แก้ไข ร้านสมมุติ v1').props.disabled, 'แก้ไข = ปิด')
    t.ok(buttonLabel(locked, 'ลบ ร้านสมมุติ v1').props.disabled, 'ลบ = ปิด')
    t.ok(walk(locked, n => n.type === 'select' && String(n.props['aria-label']).startsWith('สถานะของ')).every(s => s.props.disabled), 'สถานะ = ปิด')
    t.ok(!buttonLabel(locked, 'ประวัติของ ร้านสมมุติ v1').props.disabled, 'ประวัติยังเปิดดูได้')
  })

  t.test('แผง: ว่าง = ปุ่มเพิ่ม/นำเข้า ; นำเข้าเปิดชนิด "เวนเดอร์"', async () => {
    const opened = []
    const tree = makeHost().render(Panel, {
      event: EVENT, data: bundle(), locked: false, run: async () => FAIL_UNSURE, reload: async () => {}, notify() {},
      openCategories() {}, openImport: k => opened.push(k), openHistory() {},
    })
    t.ok(textAll(tree).includes('ยังไม่มีเวนเดอร์'))
    buttonWith(tree, 'นำเข้าจากชีต').props.onClick()
    t.eq(opened, ['vendors'])
  })

  t.test('ไฟล์แผง: เรียกฐานข้อมูลผ่าน props.run เท่านั้น ; ลิงก์เว็บเปิดแท็บใหม่แบบ noopener', async () => {
    for (const f of ['components/seating/plan/vendors/VendorsPanel.tsx', 'components/seating/plan/vendors/VendorDialog.tsx']) {
      const src = t.readText(f)
      t.ok(!/from ['"][^'"]*supabase|\.rpc\(/.test(src), `${f}: ไม่เรียก Supabase ตรง`)
    }
    const src = t.readText('components/seating/plan/vendors/VendorsPanel.tsx')
    t.ok(src.includes('rel="noopener noreferrer"') && src.includes('planSafeUrl('), 'ลิงก์เว็บปลอดภัย')
  })

  t.test('ลบเวนเดอร์ไม่ได้: ผู้ไม่มีสิทธิ์ยอดเงินเห็นข้อความกลาง (ไม่บอกว่ามีรายการจ่าย/ราคา) ; ผู้มีสิทธิ์เห็นเหตุผลจริง', async () => {
    const PM = await t.load('components/seating/plan/vendors/VendorsPanel.tsx')
    const no = PM.vendorDeleteBlockedText(false)
    t.ok(!/รายการจ่าย|ราคา|ยอด|฿|\d/.test(no), `ข้อความกลาง: ${no}`)
    t.ok(no.includes(`"${K.PLAN_VENDOR_STATUS_LABEL.declined}"`), 'ยังบอกทางเลือก "ไม่เลือก"')
    t.ok(PM.vendorDeleteBlockedText(true).includes('รายการจ่ายเงิน'), 'ผู้มีสิทธิ์เห็นเหตุผลจริง')
    const src = t.readText('components/seating/plan/vendors/VendorsPanel.tsx')
    const dlg = src.slice(src.indexOf('function DeleteVendorDialog'))
    t.ok(dlg.includes('vendorDeleteBlockedText(canMoney)'), 'หน้าต่างลบใช้ข้อความตามสิทธิ์')
    t.ok(!/เวนเดอร์นี้มีรายการจ่ายเงินอยู่/.test(dlg), 'ไม่มีข้อความบอกรายการจ่ายแบบตายตัวในหน้าต่าง')
    // ข้อความกลางของเซิร์ฟเวอร์ (fix-33 wplan_delete) ก็ไม่บอกจำนวน/ชนิดข้อมูลเงิน
    const sql = t.readText('supabase-fix-33-seating-plan.sql')
    t.ok(sql.includes('เวนเดอร์นี้ยังมีข้อมูลที่ผูกอยู่ — เปลี่ยนสถานะเป็น "ไม่เลือก" แทนการลบ'), 'SQL: ข้อความกลางของเวนเดอร์')
    t.ok(sql.includes("'หมวดนี้ยังมีรายการใช้อยู่ — ย้ายรายการออกหรือซ่อนหมวดแทน'"), 'SQL: ข้อความกลางของหมวด')
  })
}
