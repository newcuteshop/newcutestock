// ===== ร้านเช่ารถ: หน้าตั้งค่า — ค่าที่ส่งบันทึก ช่องผิด ข้อสัญญา ตัวอย่างสด และเรนเดอร์ทุกแท็บ (ข้อมูลแต่งขึ้น ไม่แตะเน็ต) =====
// วิธีรัน:  node tools/seat-tests/run.mjs cars-settings
import path from 'node:path'
import { createRequire, registerHooks } from 'node:module'
import { pathToFileURL } from 'node:url'
import { installTsxHooks } from './lib/tsx-hooks.mjs'

const js = code => ({ url: 'data:text/javascript,' + encodeURIComponent(code), format: 'module', shortCircuit: true })

export default async function (t) {
  installTsxHooks()
  registerHooks({
    resolve(specifier, context, next) {
      if (/\/(components|app|lib)\//.test(context.parentURL ?? '')) {
        if (specifier === 'next/dynamic') return js('export default()=>()=>null')
        if (specifier === 'next/link') return next(pathToFileURL(path.join(t.repo, 'node_modules/next/link.js')).href, context)
        if (specifier === 'next/navigation') return js('export const useRouter=()=>({refresh(){},push(){}})')
        if (specifier === '@/lib/supabase/client') return js('export const createClient=()=>({})')
      }
      return next(specifier, context)
    },
  })
  const require = createRequire(path.join(t.repo, 'package.json'))
  const { createElement: h } = require('react')
  const { renderToStaticMarkup } = require('react-dom/server')
  const F = await t.load('components/cars/settings/settingsForm.ts')
  const C = await t.load('lib/cars.ts')
  const K = await t.load('lib/carsContract.ts')
  const E = await t.load('components/cars/settings/ruleExamples.ts')
  const P = await t.load('components/cars/settings/parts.tsx')
  const D = C.DEFAULT_CAR_SETTINGS
  const saved = C.parseCarSettings({ shop_name: 'ร้านสมมุติ', phone: '0812345678' })
  const form = (over = {}) => ({ ...F.toForm(saved), ...over })
  const errs = over => F.collect(form(over)).errors
  const was = F.collect(F.toForm(saved)).values
  const changed = over => F.changedKeys(F.collect(form(over)).values, was)

  t.test('ค่าเริ่มต้นผ่านทุกช่อง และเปิดหน้าเฉยๆ ไม่ถือว่าแก้', () => {
    t.eq([errs(), changed()], [{}, []])
    t.eq([was.checklist, was.photo_spots, was.clauses], [[], [], []], 'เหมือนชุดมาตรฐาน = เก็บว่าง')
    t.eq(F.FORM_KEYS.slice().sort(), Object.keys(D).sort(), 'ทุกค่าใน CarSettings มีช่องให้แก้')
    t.eq(changed({ deposit: '5,000', shop_name: ' ร้านสมมุติ ' }), [], 'ลูกน้ำ/ช่องว่างไม่นับเป็นการแก้')
  })

  t.test('ส่งเฉพาะช่องที่แก้ ตัวเลขเป็นตัวเลขจริง · 0 = ไม่จำกัดระยะทาง', () => {
    const over = { km_per_day: '0', late_fee_hour: '๒๕๐', min_photos: '10', grace_hours: '0.5' }
    const { values } = F.collect(form(over)), keys = changed(over)
    t.eq(keys.map(k => [k, values[k]]), [['grace_hours', 0.5], ['late_fee_hour', 250], ['km_per_day', 0], ['min_photos', 10]])
    t.eq([F.liveSettings(saved, values).km_per_day, F.toForm(C.parseCarSettings({ km_per_day: 0 })).km_per_day], [null, '0'])
    t.eq(F.liveSettings({ ...saved, km_per_day: null }, {}).km_per_day, null, 'ไม่จำกัดอยู่แล้วต้องไม่กลับเป็น 300')
  })

  t.test('ช่องที่ผิดบันทึกไม่ได้', () => {
    for (const [k, v] of [['min_photos', '8.5'], ['min_photos', '21'], ['deposit_return_days', '46'], ['deposit_return_days', '0'], ['km_per_day', '5001'], ['late_fee_hour', '-5'], ['deposit', ''], ['deposit', 'ห้าพัน'],
      ['late_day_after', '0'], ['energy_min', '96'], ['energy_min', '59.5'], ['email', 'a@b'], ['phone', '123'], ['promptpay', '08123'], ['energy_rule', ' '], ['area', '']]) t.ok(errs({ [k]: v })[k] && changed({ [k]: v }).includes(k), `${k} = "${v}"`)
    t.ok(errs({ grace_hours: '6' }).late_day_after, 'ผ่อนผันนานกว่าเกณฑ์คิดเป็นวัน')
    t.ok(errs({ checklist: [] }).checklist && errs({ photo_spots: F.toRows(['']) }).photo_spots, 'รายการว่าง = ปิดงานส่งรถไม่ได้')
    t.ok(errs({ checklist: F.toRows(['สายชาร์จ (รถไฟฟ้า)']) }).checklist, 'รถน้ำมันจะไม่เหลือข้อตรวจ')
    const dup = F.toRows(['ที่ร้าน', 'ที่ร้าน'])
    t.ok(errs({ places: dup })[`places.${dup[1].key}`], 'ชื่อซ้ำ')
    t.ok(errs({ extras: [{ key: 'a', name: 'เบาะเด็ก', amount: '' }] }).extras, 'บริการเสริมไม่มีราคา')
    t.eq(F.collect(form({ extras: [{ key: 'a', name: '', amount: '' }, { key: 'b', name: 'ฟรี', amount: '0' }] })).values.extras, [{ name: 'ฟรี', amount: 0 }], 'แถวว่างข้าม ราคา 0 ได้')
    const bank = { key: 'x', bank: 'กสิกรไทย', account_no: '', account_name: 'ชื่อสมมุติ' }
    t.eq(Object.keys(errs({ banks: [bank] })).map(e => [e, F.keyOfError(e), F.tabOf(F.keyOfError(e))]), [['bank_accounts.0.account_no', 'banks', 'money']])
    t.eq(F.collect(form({ banks: [{ ...bank, account_no: '000-0-00000-0' }], promptpay: '081-234-5678' })).values.banks, [{ bank: 'กสิกรไทย', no: '000-0-00000-0', name: 'ชื่อสมมุติ' }])
    t.eq(F.collect(form({ promptpay: '081-234-5678' })).values.promptpay, '0812345678')
    const pp = F.collect(form({ promptpay: '012345678901234', promptpay_name: ' ผู้รับ สมมติ ' })).values
    t.eq([pp.promptpay, pp.promptpay_name], ['012345678901234', 'ผู้รับ สมมติ'], 'วอลเล็ต 15 หลัก + ชื่อบัญชี')
  })

  t.test('ข้อสัญญา: แก้ เพิ่ม ลบ ย้าย คืนค่า', () => {
    const rows = F.toForm(saved).clauses
    t.eq([rows.length, rows.every((r, i) => r.base === i), rows.some(F.isEdited)], [K.DEFAULT_CAR_CLAUSES.length, true, false])
    for (const r of rows) t.eq(F.clauseWarnings(rows, r), [], `ข้อมาตรฐาน "${r.title}" ไม่มีคำเตือน`)
    const edited = rows.map((r, i) => (i === 3 ? { ...r, body: 'วางประกัน {{ deposit }} บาท' } : r)), v = F.collect(form({ clauses: edited })).values.clauses
    t.eq([v.length, v[3].body], [rows.length, 'วางประกัน {{deposit}} บาท'], 'แก้ข้อเดียว = เก็บทั้งชุด')
    const again = F.toClauseRows(v)
    t.eq([again[3].base, F.isEdited(again[3])], [3, true], 'เปิดหน้าใหม่ยังคืนค่าข้อนี้ได้')
    t.ok(errs({ clauses: [] }).clauses, 'ลบหมด = ห้าม (เก็บว่างจะกลับเป็นชุดมาตรฐานเอง)')
    const blank = { key: 'n', title: 'สัตว์เลี้ยง', body: ' ', base: null }
    t.eq(Object.keys(errs({ clauses: [...rows, blank] })), ['clauses.n.body'])
    t.ok(errs({ clauses: Array.from({ length: 30 }, (_, i) => ({ key: `${i}`, title: `ข้อ ${i}`, body: 'ก'.repeat(3000), base: null })) }).clauses, 'รวมกันเกินเพดานฐานข้อมูล')
    t.eq([F.badVars('{{deposit}} {{area}}'), F.badVars('{{ราคา}} {deposit} {{constructor}}'), F.badVars('{{deposit')], [[], ['{{ราคา}}', '{deposit}', '{{constructor}}'], ['{']])
    const pointing = r => r.base === 15 // ข้อ 16 เขียนว่า "ตามข้อ 4"
    t.ok(F.staleRef(rows.slice(1), rows.find(pointing)).includes('ข้อ 3'), 'เอาข้อ 1 ออก = เลขอ้างอิงเลื่อน')
    t.ok(F.staleRef(rows.filter(r => r.base !== 3), rows.find(pointing)).includes('เอาออกแล้ว'))
    t.eq(F.moveRow([1, 2, 3], 0, -1), [1, 2, 3]); t.eq(F.moveRow([1, 2, 3], 1, 1), [1, 3, 2])
  })

  t.test('ลายเซ็นร้าน: บันทึกชื่อกับลายเซ็นคู่กัน ขาดอย่างใดอย่างหนึ่งบันทึกไม่ได้ ลบออกได้', () => {
    const INK = 'M10 10L40 90L80 20L120 80', send = over => { const c = F.collect(form(over)); return [c.errors.sign_name ? 'ชื่อ' : c.errors.sign_ink ? 'เส้น' : '', F.changedKeys(c.values, was).sort()] }, both = ['sign_ink', 'sign_name']
    t.eq(send({ sign_name: ' เจ้าของ สมมุติ ', sign_ink: INK }), ['', both])
    t.eq([send({ sign_name: 'ก' }), send({ sign_ink: INK }), send({ sign_name: 'ก', sign_ink: 'M1 1L1 1' }), send({ sign_name: 'ก', sign_ink: INK.repeat(2000) }), send({ sign_name: 'ก'.repeat(121), sign_ink: INK })], [['เส้น', both], ['ชื่อ', both], ['เส้น', both], ['เส้น', both], ['ชื่อ', both]])
    const has = C.parseCarSettings({ ...saved, sign_name: 'ก', sign_ink: INK }), off = F.collect({ ...F.toForm(has), sign_name: '', sign_ink: '' })
    t.eq([off.errors, F.changedKeys(off.values, F.collect(F.toForm(has)).values), off.values.sign_ink], [{}, ['sign_name', 'sign_ink'], ''], 'ส่งค่าว่างไปล้าง')
  })

  t.test('ข้อสัญญาเดิมที่บันทึกไว้: ได้ประโยคเรื่องแบตชุดใหม่ และเปิดหน้าเฉยๆ ไม่ถือว่าแก้', () => {
    const s = C.parseCarSettings({ clauses: [{ title: 'ก', body: 'ร้าน และผู้เช่าคืนรถในระดับเดียวกัน ถ้าตอนส่งมอบไม่เต็ม ให้บันทึกระดับจริงไว้และผู้เช่าคืนที่ระดับนั้น ถ้าคืนต่ำกว่าที่รับไป ร้านเรียกเก็บได้' }] })
    t.ok(F.toForm(s).clauses[0].body.includes('ระดับตามข้อตกลงข้างต้น')); t.eq(F.changedKeys(F.collect(F.toForm(s)).values, F.collect(F.toForm(s)).values), [])
  })

  t.test('หลังบันทึก: ช่องที่ตรงกันไม่ถูกสร้างใหม่ ช่องที่คนอื่นแก้ได้ค่าล่าสุด', () => {
    const f = form({ deposit: '7,000' }), next = F.mergeSaved(f, C.parseCarSettings({ ...saved, deposit: 7000, area: 'ภาคกลาง' }))
    t.eq([next.deposit, next.area, next.clauses === f.clauses], ['7,000', 'ภาคกลาง', true])
  })

  t.test('ตัวอย่างใต้ช่องคิดตามสูตรจริง', () => {
    const rates = [{ min: 1, price: 2500 }, { min: 3, price: 2000 }], ex = (k, over = {}) => E.ruleExample(k, { ...D, ...over }, rates, '2026-12-26')
    t.ok(ex('late_fee_hour').includes('3 ชม.') && ex('late_fee_hour').includes('฿600'), ex('late_fee_hour'))
    t.ok(ex('late_day_after').includes('1 วัน') && ex('late_day_after').includes('฿2,000'), ex('late_day_after'))
    t.ok(ex('late_day_after', { late_day_after: 23 }).includes('฿2,000'))
    t.ok(ex('over_km_fee').includes('฿500') && ex('km_per_day').includes('900'), ex('over_km_fee'))
    t.ok(ex('km_per_day', { km_per_day: null }).includes('ไม่จำกัด') && ex('over_km_fee', { km_per_day: null }).includes('ไม่จำกัด'))
    t.ok(ex('energy_fee', { energy_fee: 10 }).includes('฿200') && ex('deposit', { deposit: 1000 }).includes('เก็บเพิ่ม ฿200'))
    t.ok(ex('deposit_return_days', { deposit_return_days: 45 }).includes('09/02/2570'), ex('deposit_return_days', { deposit_return_days: 45 }))
    t.ok(ex('energy_min').includes('คืนมา 60% ไม่คิดเงิน') && ex('energy_min', { energy_min: 0 }).includes('รับเต็ม คืนเต็ม'))
    t.eq(E.sampleRates([{ status: 'off', rates }, { status: 'ready', rates: [] }]), [{ min: 1, price: 1500 }], 'ยังไม่มีรถที่ตั้งราคา')
  })

  const car = { id: '11111111-1111-4111-8111-111111111111', brand: 'BYD', model: 'SEALION 7', plate: '1กข 1234', status: 'ready', rates: [{ min: 1, price: 2500 }], deposit: 10000, km_per_day: null, over_km_fee: 5, late_fee_hour: 200, deductible: 5000 }
  const render = async (file, over = {}, props = {}, cars = [car], tried = 0) => {
    const f = form(over), { values, errors } = F.collect(f)
    const ctx = { form: f, set() {}, errors: tried ? errors : {}, tried, live: F.liveSettings(saved, values), boot: { today: '2026-12-26', cars, settings: saved }, busy: false, ask() {} }
    const { default: Tab } = await t.load(`components/cars/settings/${file}.tsx`)
    return renderToStaticMarkup(h(P.SettingsContext.Provider, { value: ctx }, h(Tab, props)))
  }
  t.test('เรนเดอร์ทุกแท็บ', async () => {
    const shop = await render('ShopTab', { vat: true })
    t.ok(shop.includes('สัญญายังขาด: ชื่อผู้ให้เช่า') && shop.includes('฿2,336.45'), 'เตือนข้อมูลที่ขาด + ตัวอย่าง VAT')
    t.ok(shop.includes('ชื่อและลายเซ็นร้าน') && (await render('ShopTab', { sign_name: 'ก' }, {}, [car], 1)).includes('เซ็นชื่อในช่องนี้'), 'ช่องลายเซ็นร้าน')
    t.ok((await render('ShopTab', { lessor_name: 'บริษัท สมมุติ จำกัด', lessor_id_no: '1', lessor_address: 'x' })).includes('สัญญายังขาด: ผู้มีอำนาจลงนาม'))
    t.ok((await render('MoneyTab', { promptpay: '0812345678' })).includes('QR ทดสอบ') && !(await render('MoneyTab', { promptpay: '08' })).includes('QR ทดสอบ'))
    const rules = await render('RulesTab')
    t.ok(rules.includes('ไม่มีอยู่ในแบบสัญญาของ สคบ.') && rules.includes(`/cars/fleet/${car.id}`) && rules.includes('เงินประกัน, กม.ต่อวัน'), 'หมายเหตุกฎหมาย + รถที่ตั้งค่าเอง')
    t.ok((await render('RulesTab', {}, {}, [])).includes('฿4,500'), 'ยังไม่มีรถก็เปิดได้')
    const hand = await render('HandoverTab', {}, { canUsers: false }), text = hand.replace(/<[^>]+>/g, ' ')
    t.ok(text.includes('ตรวจบัตรตัวจริง') && text.includes('เซ็นสัญญา') && text.includes('อย่างน้อย 8 รูป') && !hand.includes('href="/users"'), 'หน้าที่ครบ + ไม่มีสิทธิ์ไม่เห็นลิงก์')
    t.ok((await render('HandoverTab', {}, { canUsers: true })).includes('href="/users"'))
    t.ok((await render('OptionsTab', { extras: [{ key: 'a', name: '', amount: '5' }] }, {}, [car], 1)).includes('data-bad'))
    const cl = await render('ClausesTab')
    t.ok(cl.includes('ข้อสัญญา 19 ข้อ') && cl.includes('ใช้ข้อความมาตรฐานของระบบทั้งหมด') && !cl.includes('ตรวจอีกครั้ง'))
    const rows = F.toForm(saved).clauses.slice(1), bad = await render('ClausesTab', { clauses: [...rows, { key: 'n', title: 'ใหม่', body: '{{ไม่รู้จัก}}', base: null }] })
    t.ok(bad.includes('มี 2 ข้อที่ควรแก้') && bad.includes('ร้านเพิ่มเอง') && bad.includes('แตะเพื่อเพิ่มกลับ'))
  })
  t.test('ทั้งหน้า: 6 แท็บ ปุ่มบันทึกเดียว ยังไม่แก้ = กดไม่ได้ · หน้าอ่านค่าไม่ได้ต้อง throw', async () => {
    const { default: Page } = await t.load('components/cars/settings/SettingsClient.tsx')
    const html = renderToStaticMarkup(h(Page, { boot: { today: '2026-12-26', cars: [], settings: saved }, canUsers: false }))
    t.eq([html.match(/role="tab"/g).length, /<button[^>]*disabled=""[^>]*>(?:(?!<\/button>).)*บันทึก<\/button>/.test(html)], [6, true])
    const src = t.readText('app/(cars)/cars/settings/page.tsx')
    t.ok(src.includes('await requireCarManager()') && src.includes('throw new Error(carErrorText(error))') && /typeof raw !== 'object'\) throw/.test(src))
  })
}
