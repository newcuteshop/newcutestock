// ===== ร้านเช่ารถ: อ่านเลขบัตรและที่อยู่จากรูปบัตรประชาชน — ไม่แตะเน็ต ; บัตร เลข และที่อยู่ในไฟล์นี้สมมุติทั้งหมด =====
// วิธีรัน:  node tools/seat-tests/run.mjs cars-idcard
import fs from 'node:fs'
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
        if (specifier === 'next/link') return next(pathToFileURL(path.join(t.repo, 'node_modules/next/link.js')).href, context)
        if (specifier === 'next/navigation') return js('export const usePathname=()=>"/cars";export const useSearchParams=()=>new URLSearchParams();export const useRouter=()=>({refresh(){},push(){},replace(){}})')
        if (specifier === '@/lib/supabase/client') return js('export const createClient=()=>({rpc:()=>({abortSignal:async()=>({data:null,error:null})})})')
      }
      return next(specifier, context)
    },
  })
  const { createElement: h } = createRequire(path.join(t.repo, 'package.json'))('react')
  const { renderToStaticMarkup } = createRequire(path.join(t.repo, 'package.json'))('react-dom/server')
  const text = (C, p) => renderToStaticMarkup(h(C, p)).replace(/<!-- -->/g, '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ')
  const I = await t.load('lib/idCard.ts'), M = await t.load('components/cars/customers/customerModel.ts')
  const places = I.parsePlaces((await t.load('lib/thaiPlaces.ts')).THAI_PLACES)
  // เลขสมมุติที่หลักสุดท้ายถูกต้อง
  const idOf = d12 => d12 + String((11 - [...d12].reduce((n, c, i) => n + Number(c) * (13 - i), 0) % 11) % 10)
  const ID = idOf('110000000001'), OTHER = idOf('310000000002'), show = d => `${d[0]} ${d.slice(1, 5)} ${d.slice(5, 10)} ${d.slice(10, 12)} ${d[12]}`
  const line = (s, y, x = 100) => [...s].map((c, i) => ({ c, x0: x + i * 14, x1: x + i * 14 + 12, y0: y, y1: y + 20 }))
  const card = (o = {}) => [
    line('บัตรประจำตัวประชาชน', 20), line(`เลขประจำตัวประชาชน ${show(ID)}`, 60), line('ชื่อตัวและชื่อสกุล นาย ทดสอบ ระบบ', 100), line('เกิดวันที่ 1 ม.ค. 2530', 140), line('ศาสนา พุทธ', 170),
    line(o.addr1 ?? 'ที่อยู่ 99/7 หมู่ที่ 4 ต.บางรักพัฒนา', 200), line(o.addr2 ?? 'อ.บางบัวทอง จ.นนทบุรี', 230), line('1234-05-01051234', 300, 700),
  ]
  const photo = { w: 1600, h: 1000, data: new Uint8Array(1600 * 1000 * 4).fill(200) }
  /** ตัวอ่านปลอม: อ่านทั้งบัตรได้ตาม lines ; อ่านซ้ำเฉพาะตัวเลขได้ตามลำดับใน again (เลขบัตร 2 ครั้ง บ้านเลขที่ 2 ครั้ง หมู่ 2 ครั้ง) */
  const reader = (lines, again) => { const q = [...again]; return async (_, mode) => (mode === 'digits' ? [line(q.shift() ?? '', 10)] : lines) }

  t.test('เลขบัตร: 13 หลักที่หลักสุดท้ายถูกเท่านั้น ; เลขใต้รูปและเบอร์โทรไม่ใช่', () => {
    t.eq([I.findIdNo([show(ID)]), I.findIdNo([`x${ID}`]), I.findIdNo([`7 ${show(ID)}`])], [ID, ID, ID])
    const bad = ID.slice(0, 12) + ((Number(ID[12]) + 1) % 10)
    t.eq([I.findIdNo([show(bad)]), I.findIdNo(['1234-05-01051234']), I.findIdNo(['081 234 5678']), I.findIdNo([])], ['', '', '', ''])
    t.ok(!/\(\?<[!=]/.test(fs.readFileSync(path.join(t.repo, 'lib/idCard.ts'), 'utf8')), 'iPhone รุ่นเก่าไม่รู้จัก lookbehind: ทั้งหน้าจะเปิดไม่ได้')
  })

  t.test('ตำบล อำเภอ จังหวัด: เทียบรายชื่อทั้งประเทศ ตัวเพี้ยนเล็กน้อยแก้ให้ ; ไม่ใกล้เคียงใครเลย = ไม่เดา', () => {
    t.eq([places.length, places.flatMap(p => p.districts).length > 900, places.flatMap(p => p.districts.flatMap(d => d.subs)).length > 7000], [77, true, true])
    const f = s => I.findPlace(s.replace(/\s/g, ''), places)?.text ?? null
    t.eq([f('ต.บางรักพัฒนา อ.บางบัวทอง จ.นนทบุรี'), f('ต.บางรักพฒนา อ.บางบวทอง จ.นนทบรี'), f('แขวงสีลม เขตบางรัก กรุงเทพมหานคร'), f('กขคงจฉชซฌญ')],
      ['ต.บางรักพัฒนา อ.บางบัวทอง จ.นนทบุรี', 'ต.บางรักพัฒนา อ.บางบัวทอง จ.นนทบุรี', 'แขวงสีลม เขตบางรัก กรุงเทพมหานคร', null])
  })

  await t.test('อ่านทั้งบัตร: ได้เฉพาะเลขบัตรกับที่อยู่ ; อ่านตรงกันทุกครั้ง = ไม่เตือน', async () => {
    const got = await I.readIdCard(photo, reader(card(), [show(ID), show(ID), '99/7', '99/7', '4 4 4', '4 4 4']), places)
    t.eq(got, { idNo: ID, address: '99/7 หมู่ที่ 4 ต.บางรักพัฒนา อ.บางบัวทอง จ.นนทบุรี', doubt: [] })
  })

  await t.test('อ่านซ้ำแล้วไม่ตรงกัน: เอาเสียงข้างมากและเตือนให้ดูบัตร ; เลขหมู่หายไม่ทิ้งคำว่า "หมู่ที่" ลอยไว้', async () => {
    const go = async (lines, again) => I.readIdCard(photo, reader(lines, again), places)
    const a = await go(card(), [show(OTHER), show(ID), '99/7', '99/1', '4 4 4', '4 4 4'])
    t.eq([a.idNo, a.address.startsWith('99/7 '), a.doubt.sort()], [ID, true, ['address', 'id']])
    const b = await go(card({ addr1: 'ที่อยู่ 99/7 หมู่ที่ ต.บางรักพัฒนา' }), [show(ID), show(ID), '99/7', '99/7', '', ''])
    t.eq([b.address, b.doubt], ['99/7 ต.บางรักพัฒนา อ.บางบัวทอง จ.นนทบุรี', ['address']])
    const d = await go(card({ addr1: 'ที่อยู่ 45-47 หมู่ที่ 4 ต.บางรักพัฒนา' }), [show(ID), show(ID), '4547', '4547', '4 4 4', '4 4 4'])
    t.eq([d.address.startsWith('45-47 หมู่ที่ 4 '), d.doubt], [true, []], 'บ้านเลขที่มีขีด: ไม่กลายเป็น 4547')
    const e = await go(card({ addr1: 'ที่อยู่ 45-47 หมู่ที่ 4 ต.บางรักพัฒนา' }), [show(ID), show(ID), '4541', '4547', '4 4 4', '4 4 4'])
    t.eq([e.address.startsWith('45-47 '), e.doubt], [true, ['address']])
    const g = await go(card({ addr1: 'ที่อยู่ 99/7 หมู่ที่ 4 ซ.ทดสอบ 10 ต.บางรักพัฒนา' }), [show(ID), show(ID), '99/7', '99/7', '4 4 4', '4 4 4'])
    t.eq([g.address.includes('ซ.ทดสอบ 10'), g.doubt], [true, ['address']], 'ซอยและถนนไม่มีอะไรให้เทียบ: ให้คนดูเสมอ')
    t.eq(await go([line('ร้านกาแฟ เมนูวันนี้', 20)], []), { idNo: '', address: '', doubt: [] }, 'ไม่ใช่บัตร')
    const c = await go(card({ addr1: 'xxxxxxxx', addr2: 'yyyyyyy' }), [show(ID), show(ID)])
    t.eq([c.idNo, c.address], [ID, ''], 'อ่านที่อยู่ไม่ออก ยังได้เลขบัตร')
  })

  t.test('เติมฟอร์ม: ช่องว่างเติมให้ ช่องที่มีค่าอยู่แล้วไม่ทับ ; ตรงกันแล้ว = ไม่ถามซ้ำ', () => {
    const read = { idNo: ID, address: '99/7 ต.บางรักพัฒนา', doubt: ['address'] }
    t.eq(M.cardFill({ id_no: '', address: ' ' }, read), { put: { id_no: ID, address: read.address }, clash: [], same: [], doubt: ['address'], miss: [] })
    t.eq(M.cardFill({ id_no: OTHER, address: 'บ้านเดิม' }, read), { put: {}, clash: [{ k: 'id_no', got: ID }, { k: 'address', got: read.address }], same: [], doubt: ['address'], miss: [] })
    t.eq(M.cardFill({ id_no: show(ID), address: '99/7  ต.บางรักพัฒนา' }, read), { put: {}, clash: [], same: ['id_no'], doubt: ['address'], miss: [] }, 'อ่านไม่ชัดแล้วตรงกับที่เติมไว้เอง = ยังเตือน')
    t.eq(M.cardFill({ id_no: '', address: 'บ้านเดิม' }, { idNo: '', address: '', doubt: [] }), { put: {}, clash: [], same: [], doubt: [], miss: ['id_no', 'address'] }, 'อ่านไม่ออก: ห้ามบอกว่าตรงกับที่กรอก')
  })

  await t.test('ฟอร์มลูกค้า: รูปบัตรอยู่เหนือช่องเลขบัตร ; มีรูปแล้ว = มีปุ่มดึงจากรูป ; บริษัท = ไม่อ่าน', async () => {
    const { default: Dialog } = await t.load('components/cars/customers/CustomerDialog.tsx'), no = () => {}
    const at = (o, w) => text(Dialog, { initial: { ...M.toForm({}), id: 'aaaaaaaa-0000-4000-8000-000000000001', name: 'ลูกค้า ทดสอบ', phone: '081-234-5678', created_at: '2026-01-05T03:00:00Z', updated_at: '2026-01-05T03:00:00Z', ...o }, canManage: true, onClose: no, onSaved: no }).indexOf(w)
    t.ok(at({}, 'รูปบัตรประชาชน') > 0 && at({}, 'รูปบัตรประชาชน') < at({}, 'เลขบัตรประชาชน / พาสปอร์ต'))
    t.eq([at({}, 'ดึงเลขบัตรและที่อยู่จากรูป'), at({ id_photo: 'cust/a/x.jpg' }, 'ดึงเลขบัตรและที่อยู่จากรูป') > 0, at({ kind: 'company', id_photo: 'cust/a/x.jpg' }, 'ดึงเลขบัตรและที่อยู่จากรูป')], [-1, true, -1])
  })

  await t.test('ข้อมูลที่สัญญายังขาด: ปุ่มไปเติมตรงที่ ; พนักงานไม่เห็นปุ่มที่ตัวเองแก้ไม่ได้', async () => {
    const { default: GapFix } = await t.load('components/cars/kit/GapFix.tsx'), gaps = [{ where: 'shop', text: 'ชื่อผู้ให้เช่า' }, { where: 'customer', text: 'ที่อยู่ผู้เช่า' }, { where: 'car', text: 'ทะเบียนรถ' }], p = { gaps, carId: 'c1', rentalId: 'r1', onCustomer() {} }
    const boss = renderToStaticMarkup(h(GapFix, { ...p, manager: true })), staff = renderToStaticMarkup(h(GapFix, { ...p, manager: false }))
    t.ok(boss.includes('/cars/settings#shop') && boss.includes('/cars/fleet/c1/edit') && boss.includes('เติมข้อมูลลูกค้า'))
    t.ok(!staff.includes('/cars/settings') && !staff.includes('/edit') && staff.includes('เติมข้อมูลลูกค้า') && staff.includes('ให้ผู้จัดการเติม'))
    t.eq(renderToStaticMarkup(h(GapFix, { ...p, gaps: [], manager: true })), '')
    t.ok(renderToStaticMarkup(h(GapFix, { ...p, gaps: [{ where: 'rent', text: 'สถานที่รับรถ' }], manager: false })).includes('/cars/rentals/r1/edit'), 'ใบเช่า: พนักงานทุกคนแก้ได้')
  })

  t.test('ไฟล์ตัวอ่าน: โหลดจากเว็บนี้เอง ครบทุกไฟล์ เลขโฟลเดอร์ตรงกัน และไม่ต้องผ่านด่านเข้าระบบ', () => {
    const src = f => fs.readFileSync(path.join(t.repo, f), 'utf8'), dir = src('next.config.js').match(/OCR_DIR = '([^']+)'/)[1], reader = src('lib/idCardBrowser.ts')
    t.ok(reader.includes(`BASE = '/${dir}'`) && !/https?:\/\//.test(reader), 'ห้ามโหลดจากเว็บอื่น')
    createRequire(path.join(t.repo, 'package.json'))(path.join(t.repo, 'next.config.js'))
    for (const f of ['tesseract.esm.min.js', 'worker.min.js', 'tesseract-core-lstm.wasm.js', 'tesseract-core-simd-lstm.wasm.js', 'tesseract-core-relaxedsimd-lstm.wasm.js', 'tha.traineddata.gz', 'eng.traineddata.gz']) t.ok(fs.statSync(path.join(t.repo, 'public', dir, f)).size > 50_000, f)
    t.ok(src('middleware.ts').includes('|ocr/|') && src('.gitignore').includes('public/ocr/'))
  })
}
