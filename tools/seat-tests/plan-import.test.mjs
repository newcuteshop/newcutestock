// ===== แท็บวางแผนงาน: ตัวอ่านข้อมูล "นำเข้าจากชีต" (components/seating/plan/import/planCells.ts + planImportParse.ts) =====
// อ่านทีละช่อง: ใช่/ไม่ · ยอดเงิน (ไม่ปัดเงียบๆ) · จำนวน · เวลา · เบอร์ · เว็บ · วันที่ทุกรูปแบบ (ค.ศ./พ.ศ./ปี 2 หลัก/ชื่อเดือน/serial)
// หัวตาราง: เดาหัว (แม้มีชื่อตารางอยู่บน) · จับคู่คอลัมน์ · ช่องเงินไม่นำเข้าเมื่อไม่มีสิทธิ์ · เดาจากเนื้อหาเมื่อไม่มีหัว
// สร้างแถว: แถวหัวข้อช่วงเวลา/กลุ่ม/หมวด · แถวยอดรวม · คอลัมน์วันที่แบบ เดือน/วัน/ปี · ช่วงเวลาจากวันครบกำหนด · เกิน 500 แถว
// ไม่แตะเน็ต/ฐานข้อมูล ; ชื่อสมมุติทั้งหมด
import { createRequire } from 'node:module'
import path from 'node:path'
import { installTsxHooks } from './lib/tsx-hooks.mjs'

installTsxHooks()

const recs = text => text.split('\n').map((l, i) => ({ line: i + 1, cells: l.split('\t') }))
const CTX = { eventDate: '2027-06-12', today: '2026-12-15', canMoney: true }

// ----- ตัวรัน hooks ปลอม (เรียกฟังก์ชันคอมโพเนนต์ตรงๆ ; effect รันหลังวาด) + ตัวช่วยค้นต้นไม้ -----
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
    if (typeof node.props.subtitle === 'string') s += ` ${node.props.subtitle}`
    return s
  }
  return ''
}
const byId = (tree, id) => walk(tree, n => n.props.id === id)[0]
const buttons = tree => walk(tree, n => n.type === 'button')
const buttonWith = (tree, word) => buttons(tree).find(b => textOf(b).includes(word))
const flush = (ms = 5) => new Promise(r => setTimeout(r, ms))

export default async function (t) {
  const C = await t.load('components/seating/plan/import/planCells.ts')
  const P = await t.load('components/seating/plan/import/planImportParse.ts')
  const K = await t.load('components/seating/plan/contract.ts')

  t.test('ใช่/ไม่ (TRUE/FALSE, ✓, คำไทย)', async () => {
    for (const v of ['TRUE', 'true', 'True', 'yes', 'Y', '1', '✓', '✔', '☑', '✅', 'x', 'X', 'ใช่', 'จ่ายแล้ว', 'เสร็จ', 'เสร็จแล้ว', 'เตรียมแล้ว', ' TRUE '])
      t.eq(C.planBoolCell(v), { value: true, error: null }, `"${v}" = ใช่`)
    for (const v of ['FALSE', 'false', 'no', 'N', '0', '☐', 'ไม่', 'ยัง', 'ยังไม่จ่าย', 'ค้าง', 'ค้างจ่าย'])
      t.eq(C.planBoolCell(v), { value: false, error: null }, `"${v}" = ไม่`)
    for (const v of ['', '   '])
      t.eq(C.planBoolCell(v).value, null, `"${v}" = ไม่ระบุ`)
    t.eq(C.planBoolCell('-').value, false, '"-" ในช่องจ่ายแล้ว/เตรียมแล้ว = ไม่')
    const bad = C.planBoolCell('บางที')
    t.eq(bad.value, null)
    t.eq(bad.error, 'อ่านค่า "บางที" ไม่ได้ (ใช่/ไม่)', 'อ่านไม่ได้ = แจ้งตามข้อความในสเปก')
  })

  t.test('ยอดเงิน: ฿/บาท/คอมมา/เลขไทย/100.- ; ไม่ปัดเงียบๆ', async () => {
    const ok = (raw, v, o) => t.eq(C.planMoneyCell(raw, o), { value: v, error: null }, `"${raw}" → ${v}`)
    ok('45,000', 45000)
    ok('฿45,000.50', 45000.5)
    ok('45000 บาท', 45000)
    ok('THB 1,234.56', 1234.56)
    ok('๔๕,๐๐๐', 45000)
    ok('100.-', 100)
    ok(' 1,000.00 ', 1000)
    ok('12.300', 12.3, undefined)
    ok('', null)
    ok('-', null)
    ok('0', 0)
    const err = (raw, o) => { const r = C.planMoneyCell(raw, o); t.eq(r.value, null, `"${raw}" ไม่ได้ค่า`); t.ok(r.error, `"${raw}" มีข้อผิดพลาด`); return r.error }
    t.ok(err('12.345').includes('ทศนิยม'), '3 ตำแหน่ง = ผิด (ไม่ปัด)')
    t.ok(err('-500').includes('ติดลบ'))
    t.ok(err('(500)').includes('ติดลบ'))
    t.ok(err('0', { positive: true }).includes('มากกว่า 0'), 'รายการจ่ายต้อง > 0')
    err('1,00,000')
    err('สามพัน')
    err('1.000.000')
    t.ok(err(String(K.PLAN_MAX_MONEY * 10)).length > 0, 'เกินเพดาน')
  })

  t.test('จำนวนเต็ม: เลขไทย คอมมา หน่วย', async () => {
    t.eq(C.planIntCell('120', 0, 100000), { value: 120, error: null })
    t.eq(C.planIntCell('๑๒๐', 0, 100000), { value: 120, error: null })
    t.eq(C.planIntCell('1,200 คน', 0, 100000), { value: 1200, error: null })
    t.eq(C.planIntCell('', 0, 100000), { value: null, error: null })
    t.ok(C.planIntCell('2.5', 0, 100000).error, 'ทศนิยม = ผิด')
    t.ok(C.planIntCell('-1', 0, 100000).error, 'ติดลบ = ผิด')
    t.ok(C.planIntCell('200000', 0, 100000).error, 'เกินเพดาน')
  })

  t.test('เวลา: 7.30 / 18:30 น. / AM-PM / ช่วงเวลา', async () => {
    t.eq(C.planTimeCell('7.30').value, '07:30')
    t.eq(C.planTimeCell('18:30 น.').value, '18:30')
    t.eq(C.planTimeCell('6 น.').value, '06:00')
    t.eq(C.planTimeCell('6:30 PM').value, '18:30')
    t.eq(C.planTimeCell('12:15 AM').value, '00:15')
    const r = C.planTimeCell('18.30-19.00 น.')
    t.eq([r.value, r.end], ['18:30', '19:00'], 'ช่วงเวลา → เริ่ม + จบ')
    const r2 = C.planTimeCell('9:00 ถึง 10:30')
    t.eq([r2.value, r2.end], ['09:00', '10:30'])
    t.eq(C.planTimeCell('').value, null)
    t.ok(C.planTimeCell('25:00').error, 'ชั่วโมงเกิน 23 = ผิด')
    t.ok(C.planTimeCell('เช้า').error)
  })

  t.test('วันที่: ISO, ว/ด/ป ค.ศ.-พ.ศ., ชื่อเดือน, serial, วันในสัปดาห์', async () => {
    const d = (raw, v, y = 2026) => t.eq(C.planDateCell(raw, y), { value: v, error: null }, `"${raw}" → ${v}`)
    d('2026-12-11', '2026-12-11')
    d('2026/12/11', '2026-12-11')
    d('2569-12-11', '2026-12-11')
    d('11/12/2026', '2026-12-11')
    d('11/12/2569', '2026-12-11')
    d('11-12-2569', '2026-12-11')
    d('11.12.2026', '2026-12-11')
    d('1/2/2570', '2027-02-01')
    d('11-Dec-2026', '2026-12-11')
    d('11 Dec 2026', '2026-12-11')
    d('11 December 2026', '2026-12-11')
    d('Dec 11, 2026', '2026-12-11')
    d('11 ธ.ค. 2569', '2026-12-11')
    d('11ธ.ค.69', '2026-12-11')
    d('11 ธันวาคม 69', '2026-12-11')
    d('วันศุกร์ที่ 11 ธ.ค. 2569', '2026-12-11')
    d('11 ธ.ค. 2569 18:00', '2026-12-11')
    d('46367', '2026-12-11')
    d('๑๑/๑๒/๒๕๖๙', '2026-12-11')
    d('29/02/2571', '2028-02-29')
    d('', null)
  })

  t.test('วันที่: ปี 2 หลัก เลือก พ.ศ./ค.ศ. ตามปีงาน', async () => {
    t.eq(C.planDateCell('11/12/69', 2026).value, '2026-12-11', '69 = พ.ศ. 2569')
    t.eq(C.planDateCell('11/12/26', 2026).value, '2026-12-11', '26 = ค.ศ. 2026')
    t.eq(C.planDateCell('11/12/70', 2027).value, '2027-12-11', '70 = พ.ศ. 2570')
    t.eq(C.planDateCell('11/12/27', 2027).value, '2027-12-11')
    const far = C.planDateCell('11/12/40', 2026)
    t.eq(far.value, null, 'ปี 2 หลักห่างงานมาก = ไม่เดา')
    t.ok(far.error.includes('ไม่ชัดเจน'), far.error)
  })

  t.test('วันที่ผิด: วันไม่มีในปฏิทิน / อ่านไม่ได้', async () => {
    t.ok(C.planDateCell('31/02/2570', 2027).error.includes('ไม่มีวันที่'), 'ก.พ. 31')
    t.ok(C.planDateCell('29/02/2570', 2027).error.includes('ไม่มีวันที่'), '2027 ไม่ใช่ปีอธิกสุรทิน')
    t.ok(C.planDateCell('2026-13-01', 2026).error, 'เดือน 13')
    t.ok(C.planDateCell('เร็วๆ นี้', 2026).error.includes('อ่านวันที่'), 'ข้อความ')
    t.ok(C.planDateCell('11/12', 2026).error, 'ไม่มีปี')
    t.ok(C.planDateCell('11/12/1850', 2026).error, 'ปีไกลเกิน')
  })

  t.test('คอลัมน์วันที่: วันก่อน / เดือนก่อน / อ่านได้สองแบบ', async () => {
    const col = vals => C.planDateColumn(vals.map(v => C.planDateToken(v)))
    t.eq(col(['13/01/2570', '03/04/2570']).order, 'dmy', 'มีตัวแรก > 12 = วัน/เดือน')
    t.eq(col(['13/01/2570', '03/04/2570']).ambiguous, 0, 'ยืนยันแล้วไม่เตือน')
    const us = col(['01/13/2027', '03/04/2027'])
    t.eq([us.order, us.monthFirst], ['mdy', true], 'ตัวที่สอง > 12 = เดือน/วัน ทั้งคอลัมน์')
    const amb = col(['03/04/2570', '05/06/2570', '07/07/2570'])
    t.eq([amb.order, amb.ambiguous], ['dmy', 2], 'อ่านได้สองแบบ 2 ค่า (07/07 เหมือนกันทั้งสองแบบ)')
    t.eq(C.planDateExampleText(C.planDateToken('03/04/2570'), 2027), '03/04/2570 = 3 เม.ย. 2570')

    const b = P.planBuildImport('tasks', recs('งาน\tวันครบกำหนด\nงานทดสอบ ก\t01/13/2027\nงานทดสอบ ข\t03/04/2027'), ['title', 'due_date'], true, CTX)
    t.eq(b.rows.map(r => r.data.due_date), ['2027-01-13', '2027-03-04'], 'อ่านเป็น เดือน/วัน/ปี ทั้งคอลัมน์')
    t.ok(b.warnings.some(w => w.includes('คอลัมน์วันที่อ่านแบบ เดือน/วัน/ปี')), 'เตือนคอลัมน์เดือนก่อน')
    const b2 = P.planBuildImport('tasks', recs('งาน\tวันครบกำหนด\nงานทดสอบ ก\t03/04/2570\nงานทดสอบ ข\t05/06/2570'), ['title', 'due_date'], true, CTX)
    t.eq(b2.rows.map(r => r.data.due_date), ['2027-04-03', '2027-06-05'], 'ค่าเริ่มต้น วัน/เดือน/ปี')
    t.ok(b2.warnings.some(w => w.startsWith('วันที่ 2 แถวอ่านได้สองแบบ — ระบบอ่านเป็น วัน/เดือน/ปี (เช่น 03/04/2570 = 3 เม.ย. 2570)')), b2.warnings.join(' | '))
  })

  t.test('เบอร์โทร / เว็บไซต์', async () => {
    t.eq(C.planCleanPhone('โทร 081-234-5678'), { value: '081-234-5678', error: null })
    t.eq(C.planCleanPhone('(02) 123 4567'), { value: '02 123 4567', error: null })
    t.eq(C.planCleanPhone('081.234.5678'), { value: '081 234 5678', error: null })
    t.eq(C.planCleanPhone(''), { value: null, error: null })
    t.ok(C.planCleanPhone('ไลน์ไอดี abc').error, 'มีตัวอักษร = ผิด')
    t.eq(C.planCleanWebsite('www.example.com'), { value: 'https://www.example.com', error: null }, 'เติม https://')
    t.eq(C.planCleanWebsite('http://example.com/a'), { value: 'http://example.com/a', error: null })
    t.ok(C.planCleanWebsite('javascript:alert(1)').error, 'ห้ามลิงก์อื่นนอกจาก http(s)')
    t.ok(C.planCleanWebsite('เพจร้าน').error)
  })

  t.test('หัวตาราง: เดาได้ (แม้มีชื่อตารางด้านบน) + จับคู่คอลัมน์', async () => {
    t.ok(P.planLooksLikeHeader('vendors', ['ชื่อเวนเดอร์', 'หมวด', 'เบอร์โทร']), 'ชื่อคอลัมน์ 3 ช่อง')
    t.ok(!P.planLooksLikeHeader('vendors', ['ร้านดอกไม้สมมุติ', 'ดอกไม้และตกแต่ง', '081-234-5678']), 'แถวข้อมูล')
    t.ok(P.planLooksLikeHeader('kit', ['ของที่ต้องเตรียม'], ['พลาสเตอร์ปิดแผล']), 'หัวช่องเดียว (ตารางคอลัมน์เดียว)')
    t.ok(P.planLooksLikeHeader('tasks', ['สิ่งที่ต้องทำ', 'สถานะ'], ['จองสถานที่', 'TRUE']), 'หัว 2 ช่อง')
    t.ok(!P.planLooksLikeHeader('tasks', ['จองสถานที่ 12 เดือน', 'TRUE'], ['ส่งการ์ด', 'FALSE']), 'แถวงานธรรมดา')
    const g = P.planGuessMapping('vendors', recs('รายชื่อร้านที่ติดต่อ\nชื่อเวนเดอร์\tหมวด\tสถานะ\tเบอร์โทร\tราคา (บาท)\nร้านดอกไม้สมมุติ\tดอกไม้และตกแต่ง\tจองแล้ว\t081-234-5678\t45,000'), true)
    t.eq(g.hasHeader, true)
    t.eq(g.skipTop, 1, 'ข้ามชื่อตารางบรรทัดแรก')
    t.eq(g.mapping, ['name', 'category', 'status', 'phone', 'price'])
    t.eq(g.moneyHidden, [])
    const g2 = P.planGuessMapping('vendors', recs('ชื่อเวนเดอร์\tราคา\nร้านทดสอบ\t1,000'), false)
    t.eq(g2.mapping, ['name', ''], 'ไม่มีสิทธิ์ยอดเงิน = คอลัมน์ราคาไม่ใช้')
    t.eq(g2.moneyHidden, [1])
    t.eq(P.planImportFields('vendors', false).some(f => f.key === 'price'), false, 'ไม่มีช่องราคาให้เลือก')
    t.eq(P.planImportFields('payments', true).filter(f => f.required).map(f => f.key).sort(), ['amount', 'title'])
  })

  t.test('ไม่มีหัวตาราง: เดาคอลัมน์จากเนื้อหา', async () => {
    const g = P.planGuessMapping('payments', recs('มัดจำสถานที่\t50,000\t01/02/2570\tTRUE\nค่าชุดงวดแรก\t12,000\t15/03/2570\tFALSE'), true)
    t.eq(g.hasHeader, false)
    t.eq(g.mapping[0], 'title', 'คอลัมน์ข้อความ = ชื่อรายการ')
    t.eq(g.mapping[1], 'amount', 'ตัวเลขเงิน = ยอดเงิน')
    t.eq(g.mapping[2], 'due_date', 'วันที่')
    t.eq(g.mapping[3], 'paid', 'TRUE/FALSE = จ่ายแล้ว')
    const m = P.planSetMapping(['title', 'amount', '', ''], 2, 'amount')
    t.eq(m, ['title', '', 'amount', ''], 'เลือกช่องซ้ำ = ย้ายจากคอลัมน์เดิม')
    t.eq(P.planMissingRequired('payments', ['title', '', '', '']).map(f => f.key), ['amount'])
    t.eq(P.planColumnLetter(0), 'A')
    t.eq(P.planColumnLetter(27), 'AB')
  })

  t.test('สร้างแถว: เช็คลิสต์ (หัวข้อช่วงเวลา, ช่วงจากวันครบกำหนด, สถานะจาก TRUE/FALSE)', async () => {
    const r = recs('สิ่งที่ต้องทำ\tวันครบกำหนด\tสถานะ\tผู้รับผิดชอบ\nล่วงหน้า 12 เดือน\t\t\t\nจองสถานที่\t11/12/2569\tTRUE\tทั้งคู่\nส่งการ์ด\t\tFALSE\tคุณน้าทดสอบ\n\t\t\t\nลองชุดครั้งสุดท้าย\t01/06/2570\t\tเจ้าสาว')
    const g = P.planGuessMapping('tasks', r, true)
    t.eq(g.mapping, ['title', 'due_date', 'status', 'owner'])
    const b = P.planBuildImport('tasks', r, g.mapping, true, CTX)
    t.eq(b.dataRows, 4, 'นับแถวข้อมูล (ไม่นับแถวว่าง)')
    const [hdr, a, s, l] = b.rows
    t.ok(hdr.ignored && hdr.ignored.includes('ล่วงหน้า 12 เดือน'), 'แถวหัวข้อไม่นำเข้า')
    t.eq(a.row, 3, 'เลขแถว = บรรทัดในชีต')
    t.eq([a.data.period, a.data.status, a.data.owner, a.data.due_date], ['m12', 'done', 'both', '2026-12-11'])
    t.eq([s.data.period, s.data.status, s.data.owner, s.data.owner_other], ['m12', 'todo', 'other', 'คุณน้าทดสอบ'], 'ชื่อคนอื่น = อื่นๆ + ชื่อ')
    t.eq(l.row, 6)
    t.eq(l.data.period, 'm12', 'แถวหัวข้อช่วงเวลาใช้กับแถวถัดไปจนกว่าจะมีหัวข้อใหม่ (แม้มีแถวว่างคั่น)')
    t.eq(P.planSendableRows(b).length, 3)
    const nd = P.planBuildImport('tasks', recs('งานทดสอบ ค\t01/06/2570\nงานทดสอบ ง\t11/12/2569'), ['title', 'due_date'], false, CTX)
    t.eq(nd.rows[0].data.period, K.planPeriodForDue('2027-06-12', '2027-06-01'), 'ไม่มีหัวข้อ = ช่วงเวลาจากวันครบกำหนด')
    t.eq(nd.rows[1].data.period, K.planPeriodForDue('2027-06-12', '2026-12-11'))
    t.ok(nd.rows[0].notes.length > 0, 'บอกว่าระบบเลือกช่วงให้')
  })

  t.test('สร้างแถว: ช่วงเวลาจากแถวข้อมูลด้านบนไม่ทับวันครบกำหนดของแถวอื่น ; อ่านช่วงเวลาไม่ได้ + มีวันครบกำหนด = ใช้วันครบกำหนดจริง', async () => {
    const ctx = { ...CTX, eventDate: '2027-12-11' }
    const cols = ['title', 'period', 'due_date']
    const b = P.planBuildImport('tasks', recs('สิ่งที่ต้องทำ\tช่วงเวลา\tวันครบกำหนด\nงานทดสอบ ก\t12 เดือน\t\nงานทดสอบ ข\t\t2027-12-04\nงานทดสอบ ค\tบางที\t2027-12-04\nงานทดสอบ ง\t\t\nงานทดสอบ จ\tบางที\t'), cols, true, ctx)
    const [a, bb, c, d, e] = b.rows
    t.eq(a.data.period, 'm12', 'ช่องช่วงเวลาของแถวเอง')
    t.eq([bb.data.period, bb.data.due_date], ['w1', '2027-12-04'], 'ช่องว่าง + มีวันครบกำหนด = คิดจากวันครบกำหนด (ไม่ใช้ 12 เดือนของแถวบน)')
    t.eq(c.data.period, 'w1', 'อ่านช่วงเวลาไม่ได้ + มีวันครบกำหนด = คิดจากวันครบกำหนด')
    t.ok(c.notes.some(n => n.includes('อ่านช่วงเวลา "บางที" ไม่ได้ — ใช้วันครบกำหนดแทน')), 'หมายเหตุตรงกับที่ทำจริง')
    t.ok(c.notes.some(n => n.includes(`ช่วงเวลาตามวันครบกำหนด: ${K.PLAN_PERIOD_LABEL.w1}`)), JSON.stringify(c.notes))
    t.eq(d.data.period, 'm12', 'ช่องว่าง + ไม่มีวันครบกำหนด = ค่าจากแถวบน (เซลล์ผสาน)')
    t.eq(e.data.period, 'm1', 'อ่านช่วงเวลาไม่ได้ + ไม่มีวันครบกำหนด = 1 เดือน (ไม่เดาจากแถวอื่น)')
    t.ok(e.notes.some(n => n.includes('ไม่ระบุช่วงเวลา')), JSON.stringify(e.notes))
    // แถวหัวข้อช่วงเวลา = กลุ่มที่ผู้ใช้จัดเอง: ช่องว่างใช้หัวข้อ (วันครบกำหนดเก็บเป็นตั้งเอง) ; อ่านไม่ได้ + ไม่มีวัน = ใช้หัวข้อ
    const h = P.planBuildImport('tasks', recs('สิ่งที่ต้องทำ\tช่วงเวลา\tวันครบกำหนด\nล่วงหน้า 6 เดือน\t\t\nงานทดสอบ ฉ\t\t2027-12-04\nงานทดสอบ ช\tบางที\t\nงานทดสอบ ซ\tบางที\t2027-12-04'), cols, true, ctx)
    const [, f, g, hh] = h.rows
    t.eq([f.data.period, f.data.due_date], ['m6', '2027-12-04'])
    t.eq(g.data.period, 'm6')
    t.ok(g.notes.some(n => n.includes('ใช้ช่วงเวลาตามหัวข้อด้านบนแทน')), JSON.stringify(g.notes))
    t.eq(hh.data.period, 'w1', 'อ่านไม่ได้แต่มีวันครบกำหนด = วันครบกำหนด (หมายเหตุบอกแบบนั้น)')
  })

  t.test('สร้างแถว: ไม่มีช่วงเวลาและวันที่ → 1 เดือน + หมายเหตุ', async () => {
    const b = P.planBuildImport('tasks', recs('งานทดสอบ ก\nงานทดสอบ ข'), ['title'], false, CTX)
    t.eq(b.rows.map(r => r.data.period), ['m1', 'm1'])
    t.ok(b.rows[0].notes.length > 0, 'มีหมายเหตุบอกผู้ใช้')
    t.eq(b.rows[0].problems, [])
  })

  t.test('ช่วงเวลา: ข้อความไทย/อังกฤษ', async () => {
    const cases = [['12 เดือน', 'm12'], ['1 ปี', 'm12'], ['6 months', 'm6'], ['9–11 เดือน', 'm8'], ['2 สัปดาห์', 'w2'], ['1 เดือน', 'm1'],
      ['สัปดาห์สุดท้าย', 'w1'], ['3 วันก่อนงาน', 'w1'],
      ['วันงาน', 'day'], ['หลังงาน', 'after'], ['after', 'after']]
    for (const [raw, want] of cases) t.eq(P.planParsePeriod(raw), want, `"${raw}"`)
    for (const d of K.PLAN_PERIODS) {
      t.eq(P.planParsePeriod(d.label), d.key, `ป้าย ${d.label}`)
      t.eq(P.planParsePeriod(d.short), d.key, `ป้ายสั้น ${d.short}`)
      t.eq(P.planParsePeriod(d.key), d.key, `คีย์ ${d.key}`)
    }
    t.eq(P.planParsePeriod('จองสถานที่ 6 เดือนก่อนงาน', true), null, 'โหมดเข้ม: ชื่องานที่มีตัวเลขไม่ใช่หัวข้อ')
    t.eq(P.planParsePeriod('สักวัน'), null)
  })

  t.test('สร้างแถว: รายการจ่ายเงิน (แถวหัวข้อหมวด, ยอดรวม, จ่ายแล้ว, วันจ่ายอนาคต)', async () => {
    const r = recs([
      'ชื่อรายการ\tยอดเงิน\tวันครบกำหนด\tจ่ายแล้ว\tวันที่จ่าย\tวิธีจ่าย\tเวนเดอร์',
      'สถานที่และอาหาร\t\t\t\t\t\t',
      'มัดจำสถานที่\t50,000\t01/02/2570\tTRUE\t10/12/2569\tโอน\tโรงแรมสมมุติ',
      'ค่าอาหารงวดสอง\t120,000.50\t01/05/2570\tFALSE\t\tเงินสด\tโรงแรมสมมุติ',
      'ค่าตกแต่ง\t0\t\t\t\t\t',
      'มัดจำช่างภาพ\t10,000\t\t\t20/12/2569\t\t',
      'รวม\t180,000.50\t\t\t\t\t',
    ].join('\n'))
    const g = P.planGuessMapping('payments', r, true)
    t.eq(g.mapping, ['title', 'amount', 'due_date', 'paid', 'paid_date', 'paid_method', 'vendor'])
    const b = P.planBuildImport('payments', r, g.mapping, true, CTX)
    const [cat, dep, food, zero, future, total] = b.rows
    t.ok(cat.ignored && cat.ignored.includes('สถานที่และอาหาร'), 'แถวหัวข้อหมวด (ชื่อหมวดเริ่มต้น)')
    t.eq([dep.data.amount, dep.data.paid, dep.data.paid_date, dep.data.paid_method, dep.data.category, dep.data.vendor],
      [50000, true, '2026-12-10', 'transfer', 'สถานที่และอาหาร', 'โรงแรมสมมุติ'])
    t.eq([food.data.amount, food.data.paid, food.data.paid_method ?? null], [120000.5, false, null], 'ยังไม่จ่าย = ไม่ส่งวิธีจ่าย')
    t.ok(food.notes.length > 0, 'บอกว่าตัดวิธีจ่ายออก')
    t.ok(zero.problems.some(p => p.includes('มากกว่า 0')), 'ยอด 0 = ผิด')
    t.ok(future.problems.some(p => p.includes('เลยวันนี้')), 'วันที่จ่ายเลยวันนี้ = ผิด')
    t.ok(total.ignored && total.ignored.includes('ยอดรวม'), 'แถวรวมท้ายตารางไม่นำเข้า')
    t.eq(P.planSendableRows(b).map(x => x.row), [3, 4])
  })

  t.test('สร้างแถว: จ่ายแล้ว = ไม่ แต่มีวันที่จ่าย → แจ้งปัญหา ; มีวันที่จ่าย = จ่ายแล้ว', async () => {
    const b = P.planBuildImport('payments', recs('ค่าทดสอบ ก\t1000\tFALSE\t01/12/2569\nค่าทดสอบ ข\t2000\t\t01/12/2569'), ['title', 'amount', 'paid', 'paid_date'], false, CTX)
    t.ok(b.rows[0].problems.length > 0, 'ขัดกันเอง')
    t.eq([b.rows[1].data.paid, b.rows[1].data.paid_date], [true, '2026-12-01'])
  })

  t.test('สร้างแถว: เวนเดอร์ (สถานะ เบอร์ เว็บ รับแขก ราคา)', async () => {
    const r = recs('ชื่อร้าน\tสถานะ\tโทร\tเว็บไซต์\tรับแขกได้\tราคา\nร้านดอกไม้สมมุติ\tจองแล้ว\t081-234-5678\twww.example.com\t300 คน\t45,000\nทีมภาพทดสอบ\tรอใบเสนอราคา\tไม่มี\t\t\t12.345')
    const g = P.planGuessMapping('vendors', r, true)
    const b = P.planBuildImport('vendors', r, g.mapping, true, CTX)
    const [a, x] = b.rows
    t.eq([a.data.status, a.data.phone, a.data.website, a.data.capacity, a.data.price], ['booked', '081-234-5678', 'https://www.example.com', 300, 45000])
    t.eq(x.data.status, 'quote')
    t.ok(x.problems.some(p => p.includes('ทศนิยม')), 'ราคา 3 ตำแหน่ง = ผิด (ไม่ปัด)')
    const nm = P.planBuildImport('vendors', r, ['name', 'status', 'phone', 'website', 'capacity', 'price'], true, { ...CTX, canMoney: false })
    t.eq('price' in nm.rows[0].data, false, 'ไม่มีสิทธิ์ยอดเงิน = ไม่ส่งราคา แม้จับคู่ไว้')
  })

  t.test('คำสถานะแบบชีตแพลนงานแต่งทั่วไป (อยู่ระหว่างดำเนินการ / ยังไม่ได้เริ่ม / รอราคากับแพ็กเกจ / ยังไม่ได้ติดต่อ)', async () => {
    t.eq(P.planParseTaskStatus('อยู่ระหว่างดำเนินการ').value, 'doing')
    t.eq(P.planParseTaskStatus('ยังไม่ได้เริ่ม').value, 'todo')
    t.eq(P.planParseTaskStatus(' เสร็จแล้ว ').value, 'done')
    t.eq(P.planParseTaskStatus('ยังไม่ได้ทำ').value, 'todo')
    t.eq(P.planParseTaskStatus('ไม่ทำ').value, 'skip', 'คำเดิมไม่เปลี่ยน')
    t.eq(P.planParseVendorStatus('รอราคากับแพ็กเกจ').value, 'quote')
    t.eq(P.planParseVendorStatus('รอราคากับแพ็คเกจ').value, 'quote')
    t.eq(P.planParseVendorStatus('จอง').value, 'booked')
    t.eq(P.planIsVendorNotContacted('ยังไม่ได้ติดต่อ'), true)
    t.eq(P.planIsVendorNotContacted(' ยังไม่ติดต่อ '), true)
    t.eq(P.planIsVendorNotContacted('ติดต่อแล้ว'), false)
    t.eq(P.planIsVendorNotContacted(''), false)
    // แถวว่างของเทมเพลต (มีแต่สถานะ) = ข้ามเงียบ ; แถวที่มีชื่อแต่ยังไม่ได้ติดต่อ = แสดงว่าไม่นำเข้า
    const r = recs('ชื่อเวนเดอร์\tชื่อผู้ติดต่อ\tหมวด\tสถานะ\nร้านทดสอบ ก\tคุณทดสอบ\tหมวดทดสอบ ก\tจอง\nร้านทดสอบ ข\t\tหมวดทดสอบ ข\tรอราคากับแพ็กเกจ\nช่างภาพทดสอบ\t\tหมวดทดสอบ ข\tยังไม่ได้ติดต่อ\n\t\t\tยังไม่ได้ติดต่อ\n\t\t\tยังไม่ได้ติดต่อ')
    const b = P.planBuildImport('vendors', r, ['name', 'contact_name', 'category', 'status'], true, CTX)
    t.eq(b.rows.map(x => [x.data.name, x.data.status ?? null, x.ignored === null, x.problems.length]),
      [['ร้านทดสอบ ก', 'booked', true, 0], ['ร้านทดสอบ ข', 'quote', true, 0], ['ช่างภาพทดสอบ', null, false, 0]])
    t.ok(b.rows[2].ignored.includes('ยังไม่ได้ติดต่อ'), 'บอกเหตุผลที่ไม่นำเข้า')
    t.eq([b.dataRows, b.sendRows, P.planSendableRows(b).length], [3, 2, 2])
    const m = P.planBuildImport('vendors', recs('ชื่อเวนเดอร์\tหมวด\tสถานะ\nร้านทดสอบ ค\tหมวดทดสอบ ค\tยังไม่ได้ติดต่อ\nร้านทดสอบ ง\t\tติดต่อแล้ว'), ['name', 'category', 'status'], true, CTX)
    t.eq([m.rows[1].data.category, m.rows[1].data.status], ['หมวดทดสอบ ค', 'contacted'], 'หมวดจากแถวที่ไม่นำเข้ายังใช้กับแถวถัดไป (เซลล์ผสาน)')
    const tk = P.planBuildImport('tasks', recs('สิ่งที่ต้องทำ\tวันครบกำหนด\tสถานะ\nงานทดสอบ ก\t11/01/2027\tอยู่ระหว่างดำเนินการ\nงานทดสอบ ข\t11/02/2027\tยังไม่ได้เริ่ม\nงานทดสอบ ค\t11/03/2027\tเสร็จแล้ว'), ['title', 'due_date', 'status'], true, CTX)
    t.eq(tk.rows.map(x => [x.data.status, x.problems.length]), [['doing', 0], ['todo', 0], ['done', 0]])
  })

  t.test('หัวตารางซ้ำกลางตาราง = ไม่นำเข้า (ชีตที่แบ่งเป็นช่วง มีหัวตารางทุกช่วง)', async () => {
    const r = recs('สิ่งที่ต้องทำ\tหมวดหมู่\tวันครบกำหนด\tสถานะ\nงานทดสอบ ก\tหมวดทดสอบ ก\t11/01/2027\tเสร็จแล้ว\nสิ่งที่ต้องทำ\tหมวดหมู่\tวันครบกำหนด\tสถานะ\nงานทดสอบ ข\tหมวดทดสอบ ก\t11/02/2027\tยังไม่ได้เริ่ม')
    const g = P.planGuessMapping('tasks', r, true)
    t.eq(g.mapping, ['title', 'category', 'due_date', 'status'])
    const b = P.planBuildImport('tasks', r, g.mapping, true, CTX)
    t.eq(b.rows.map(x => [x.row, x.ignored, x.problems.length]), [[2, null, 0], [3, 'หัวตารางซ้ำ', 0], [4, null, 0]])
    t.eq([b.sendRows, P.planSendableRows(b).length], [2, 2])
    const v = P.planBuildImport('vendors', recs('ชื่อเวนเดอร์\tสถานะ\nร้านทดสอบ ก\tจองแล้ว\nชื่อเวนเดอร์\tสถานะ'), ['name', 'status'], true, CTX)
    t.eq(v.rows.map(x => x.ignored), [null, 'หัวตารางซ้ำ'])
    // แถวข้อมูลที่บังเอิญมีคำซ้ำกับหัวแค่บางช่อง ไม่ถูกข้าม
    const d = P.planBuildImport('tasks', recs('สิ่งที่ต้องทำ\tสถานะ\nสิ่งที่ต้องทำ\tเสร็จแล้ว'), ['title', 'status'], true, CTX)
    t.eq([d.rows[0].ignored, d.rows[0].data.status], [null, 'done'])
  })

  t.test('สร้างแถว: ลำดับงานวันจริง + ของที่ต้องเตรียม (แถวหัวข้อกลุ่ม)', async () => {
    const tl = P.planBuildImport('timeline', recs('เวลา\tกิจกรรม\tผู้ดูแล\n06:00\tช่างแต่งหน้าเริ่มงาน\tคุณทดสอบ ข\n18.30-19.00 น.\tเริ่มงานเลี้ยง\t\nเช้ามืด\tรับดอกไม้\t'), ['time_at', 'activity', 'person'], true, CTX)
    t.eq(tl.rows.map(r => [r.data.time_at ?? null, r.data.time_end ?? null]), [['06:00', null], ['18:30', '19:00'], [null, null]])
    t.ok(tl.rows[2].problems.length > 0, 'เวลาอ่านไม่ได้ = แจ้ง')
    const kitText = `${K.PLAN_KIT_GROUP_LABEL.emergency}\t\t\nพลาสเตอร์ปิดแผล\t2\t✓\nยาแก้ปวดหัว\t\t\n${K.PLAN_KIT_GROUP_LABEL.docs}\t\t\nบัตรประชาชน\t๒\tFALSE`
    const kit = P.planBuildImport('kit', recs(kitText), ['name', 'qty', 'prepared'], false, CTX)
    t.eq(kit.rows.filter(r => !r.ignored).map(r => [r.data.name, r.data.grp, r.data.qty ?? null, r.data.prepared ?? null]), [
      ['พลาสเตอร์ปิดแผล', 'emergency', 2, true],
      ['ยาแก้ปวดหัว', 'emergency', null, null],
      ['บัตรประชาชน', 'docs', 2, false],
    ])
  })

  t.test('เกิน 500 แถว = นำเข้าไม่ได้ (บอกให้แบ่ง)', async () => {
    const many = Array.from({ length: K.PLAN_LIMITS.importRows + 1 }, (_, i) => `งานทดสอบ ${i + 1}`).join('\n')
    const b = P.planBuildImport('tasks', recs(many), ['title'], false, CTX)
    t.eq(b.tooMany, true)
    t.eq(b.dataRows, 501)
    t.eq(P.PLAN_IMPORT_TOO_MANY_MSG, 'นำเข้าได้ครั้งละไม่เกิน 500 แถว — แบ่งวางหลายครั้ง')
    const ok = P.planBuildImport('tasks', recs(many.split('\n').slice(0, 500).join('\n')), ['title'], false, CTX)
    t.eq(ok.tooMany, false, '500 แถวพอดี = ได้')
  })

  t.test('ข้อความยาวเกิน = แจ้งปัญหา ไม่ตัดเงียบๆ', async () => {
    const long = 'ก'.repeat(K.PLAN_TEXT_MAX.taskTitle + 1)
    const b = P.planBuildImport('tasks', recs(long), ['title'], false, CTX)
    t.ok(b.rows[0].problems.some(p => p.includes('ยาวเกินไป')), b.rows[0].problems.join(' | '))
    t.eq(b.rows[0].data.title, long, 'ไม่ตัดข้อความ')
  })

  // ---------------------------------------------------------------------------
  // หน้าต่างนำเข้า (คอมโพเนนต์จริง + runner ปลอม)
  // ---------------------------------------------------------------------------
  const req = createRequire(path.join(t.repo, 'package.json'))
  const React = req('react')
  const internals = React.__SECRET_INTERNALS_DO_NOT_USE_OR_YOU_WILL_BE_FIRED
  function makeHost() {
    const slots = []
    let i = 0
    let queue = []
    const changed = (a, b) => !a || !b || a.length !== b.length || a.some((x, k) => !Object.is(x, b[k]))
    const disp = {
      useState(init) {
        const k = i++
        if (!(k in slots)) slots[k] = { v: typeof init === 'function' ? init() : init }
        const st = slots[k]
        return [st.v, nv => { st.v = typeof nv === 'function' ? nv(st.v) : nv }]
      },
      useMemo(fn, deps) {
        const k = i++
        const st = slots[k]
        if (st && !changed(st.deps, deps)) return st.v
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
        const st = slots[k]
        if (st && !changed(st.deps, deps)) return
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
  // window ปลอมเฉพาะระหว่างทดสอบ (หน้าต่างตรวจอัตโนมัติด้วย window.setTimeout) — ถอดคืนทุกครั้ง
  async function withWindow(fn) {
    const had = Object.prototype.hasOwnProperty.call(globalThis, 'window')
    const old = globalThis.window
    globalThis.window = { setTimeout: (f) => setTimeout(f, 0), clearTimeout: (h) => clearTimeout(h) }
    try { return await fn() } finally {
      if (had) globalThis.window = old
      else delete globalThis.window
    }
  }
  const Dlg = (await t.load('components/seating/plan/import/PlanImportDialog.tsx')).default
  const EVENT = { id: 'e1', name1: 'เจ้าบ่าวทดสอบ', name2: 'เจ้าสาวทดสอบ', event_date: '2027-06-12', archived: false, purged_at: null, status: 'active', schedule: null }
  const bundle = (canMoney, o = {}) => ({
    event_id: 'e1',
    access: { view: canMoney ? 'manager' : 'own', can_money: canMoney, can_edit: true, is_manager: canMoney, locked: false, lock_reason: null },
    book: { quota_groom: null, quota_bride: null, quota_both: null, settings_at: null, settings_by_name: null, budget_total: null, budget_at: null, budget_by_name: null },
    categories: [], tasks: [], vendors: [], payments: [], timeline: [], kit: [], summary: null, today: '2026-12-15', server_now: '2026-12-15T03:00:00Z',
    ...o,
  })
  const result = (o = {}) => ({
    dry_run: true, kind: 'tasks', rows: [], counts: { ok: 0, duplicate: 0, error: 0 }, new_categories: [], new_vendors: [], created: 0,
    already_imported: false, summary: null, ...o,
  })

  t.test('หน้าต่างนำเข้า: วาง → จับคู่ → ตรวจ (dry run) → นำเข้าจริงด้วย client_id เดิม → สรุป → onDone', async () => {
    await withWindow(async () => {
      const calls = []
      let realTries = 0
      const run = async (fn, args) => {
        calls.push({ fn, args: JSON.parse(JSON.stringify(args)) })
        const p = args.p
        if (p.dry_run) {
          return { ok: true, data: result({
            rows: [{ row: 2, status: 'ok', message: null, existing_id: null }, { row: 3, status: 'duplicate', message: null, existing_id: 't1' }],
            counts: { ok: 1, duplicate: 1, error: 0 }, new_categories: ['หมวดใหม่ทดสอบ'],
          }) }
        }
        realTries++
        if (realTries === 1) return { ok: false, error: 'เชื่อมต่อไม่สำเร็จ ลองใหม่อีกครั้ง', hint: null, conflict: false, missing: false, answered: false }
        return { ok: true, data: result({ dry_run: false, rows: [], counts: { ok: 1, duplicate: 1, error: 0 }, new_categories: ['หมวดใหม่ทดสอบ'], created: 1 }) }
      }
      const done = []
      const host = makeHost()
      const data = bundle(false, { tasks: [{ id: 't1', title: 'ส่งการ์ดเชิญ' }] })
      const props = { event: EVENT, data, locked: false, initialKind: 'payments', run, onClose() {}, onDone: r => done.push(r) }
      let tree = host.render(Dlg, props)
      t.eq(buttons(tree).some(b => textOf(b) === K.PLAN_IMPORT_KIND_LABEL.payments), false, 'ไม่มีสิทธิ์ยอดเงิน = ไม่มีชนิดรายการจ่ายเงิน')
      t.eq(buttons(tree).find(b => textOf(b) === K.PLAN_IMPORT_KIND_LABEL.tasks).props['aria-pressed'], true, 'เปลี่ยนไปเช็คลิสต์ให้')
      byId(tree, 'plan-import-text').props.onChange({ target: { value: 'สิ่งที่ต้องทำ\tหมวด\tวันครบกำหนด\r\nจองช่างแต่งหน้า\tหมวดใหม่ทดสอบ\t01/03/2570\r\nส่งการ์ดเชิญ\t\t\r\n' } })
      tree = host.render(Dlg, props)
      buttonWith(tree, 'อ่านข้อมูล').props.onClick()
      tree = host.render(Dlg, props)
      t.eq(walk(tree, n => n.type === 'select' && String(n.props.id).startsWith('plan-import-col-')).map(n => n.props.value), ['title', 'category', 'due_date'], 'เดาคอลัมน์จากหัวตาราง')
      t.ok(walk(tree, n => n.props.role === 'switch')[0].props['aria-checked'], 'มีหัวตาราง = เปิด')
      buttonWith(tree, 'ถัดไป').props.onClick()
      tree = host.render(Dlg, props)
      await flush()
      tree = host.render(Dlg, props)
      t.eq(calls.length, 1, 'ตรวจอัตโนมัติครั้งเดียว')
      const dry = calls[0].args
      t.eq(calls[0].fn, 'wplan_import')
      t.eq([dry.p_event_id, dry.p.kind, dry.p.dry_run, dry.p.create_categories, dry.p.create_vendors], ['e1', 'tasks', true, true, false])
      t.eq(dry.p.rows.map(r => r.row), [2, 3], 'เลขแถว = บรรทัดในชีต')
      t.eq(dry.p.rows[0].due_date, '2027-03-01')
      const txt = textAll(tree)
      t.ok(txt.includes('พร้อมนำเข้า'), 'สถานะพร้อมนำเข้า')
      t.ok(txt.includes('ซ้ำ — ข้าม (มีอยู่แล้ว: "ส่งการ์ดเชิญ")'), 'บอกว่าซ้ำกับรายการไหน')
      t.ok(txt.includes('สร้างหมวดใหม่ 1 หมวด: หมวดใหม่ทดสอบ'), 'ช่องติ๊กสร้างหมวดใหม่')
      const go = buttonWith(tree, 'นำเข้า 1 รายการ')
      t.ok(go && !go.props.disabled, 'ปุ่มนำเข้าพร้อม')
      go.props.onClick()
      await flush()
      tree = host.render(Dlg, props)
      t.ok(textAll(tree).includes('เชื่อมต่อไม่สำเร็จ'), 'ไม่รู้ผล = เตือน')
      buttonWith(tree, 'นำเข้า 1 รายการ').props.onClick()
      await flush()
      tree = host.render(Dlg, props)
      const real = calls.filter(c => !c.args.p.dry_run)
      t.eq(real.length, 2)
      t.eq(real[0].args.p.client_id, dry.p.client_id, 'นำเข้าจริงใช้ client_id ของขั้นตรวจ')
      t.eq(real[1].args.p.client_id, real[0].args.p.client_id, 'ลองซ้ำใช้ client_id เดิม (ไม่นำเข้าซ้ำ)')
      t.ok(textAll(tree).includes('นำเข้า 1 รายการแล้ว'), 'หน้าสรุป')
      t.eq(done.length, 0, 'ยังไม่ปิดจนกด เสร็จ')
      buttonWith(tree, 'เสร็จ').props.onClick()
      t.eq(done.map(r => r.created), [1])
    })
  })

  t.test('หน้าต่างนำเข้า: แถวมีปัญหาต้องเลือกข้ามก่อน ; ล็อก = อ่านข้อมูลไม่ได้', async () => {
    await withWindow(async () => {
      const calls = []
      const run = async (fn, args) => {
        calls.push(JSON.parse(JSON.stringify(args)))
        return { ok: true, data: result({ kind: 'payments', rows: args.p.rows.map(r => ({ row: r.row, status: 'ok', message: null, existing_id: null })), counts: { ok: args.p.rows.length, duplicate: 0, error: 0 } }) }
      }
      const host = makeHost()
      const props = { event: EVENT, data: bundle(true), locked: false, initialKind: 'payments', run, onClose() {}, onDone() {} }
      let tree = host.render(Dlg, props)
      byId(tree, 'plan-import-text').props.onChange({ target: { value: 'ชื่อรายการ\tยอดเงิน\nมัดจำทดสอบ\t5,000\nค่าทดสอบ\t12.345' } })
      tree = host.render(Dlg, props)
      buttonWith(tree, 'อ่านข้อมูล').props.onClick()
      tree = host.render(Dlg, props)
      buttonWith(tree, 'ถัดไป').props.onClick()
      tree = host.render(Dlg, props)
      await flush()
      tree = host.render(Dlg, props)
      t.eq(calls[0].p.rows.map(r => r.row), [2], 'แถวที่ยอดผิดไม่ถูกส่งไปตรวจ')
      t.ok(textAll(tree).includes('ทศนิยม'), 'แสดงปัญหาของแถว')
      t.ok(buttonWith(tree, 'นำเข้า 1 รายการ').props.disabled, 'ยังนำเข้าไม่ได้')
      // ช่องติ๊กเดียวในขั้นนี้ (ไม่มีหมวด/เวนเดอร์ใหม่) = ข้ามแถวที่มีปัญหา
      const [skip] = walk(tree, n => n.type === 'input' && n.props.type === 'checkbox')
      skip.props.onChange({ target: { checked: true } })
      tree = host.render(Dlg, props)
      t.ok(!buttonWith(tree, 'นำเข้า 1 รายการ').props.disabled, 'ติ๊กข้ามแถวที่มีปัญหาแล้ว = นำเข้าได้')

      const lk = makeHost()
      const lp = { ...props, locked: true }
      const lt = lk.render(Dlg, lp)
      t.ok(buttonWith(lt, 'อ่านข้อมูล').props.disabled, 'ล็อก = ปิดปุ่ม')
      t.ok(textAll(lt).includes(K.PLAN_LOCKED_ARCHIVED_MSG), 'บอกเหตุผล')
    })
  })

  t.test('ตัวอ่านเป็นไฟล์ล้วน: ไม่เรียก Supabase/React', async () => {
    for (const f of ['components/seating/plan/import/planCells.ts', 'components/seating/plan/import/planImportParse.ts', 'components/seating/plan/vendors/vendorUi.ts']) {
      const src = t.readText(f)
      t.ok(!/from ['"][^'"]*(supabase|react)['"]|\.rpc\(/.test(src), `${f} ไม่แตะฐานข้อมูล/React`)
    }
    const dlg = t.readText('components/seating/plan/import/PlanImportDialog.tsx')
    t.ok(!/from ['"][^'"]*supabase|\.rpc\(/.test(dlg), 'หน้าต่างนำเข้าเรียกผ่าน props.run เท่านั้น')
    t.ok(dlg.includes('dry_run: true') && dlg.includes('dry_run: false'), 'ตรวจก่อนแล้วจึงนำเข้าจริง')
  })
}
