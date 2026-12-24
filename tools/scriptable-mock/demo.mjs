// ===== รันโค้ด widget จริง (ตัวโหลด + public/widget/agenda.js) ในไอโฟนจำลอง → หน้า HTML ให้ดูหน้าตา =====
//   node tools/scriptable-mock/demo.mjs <โฟลเดอร์ผลลัพธ์นอก repo>   → preview.html (งานเป็นของสมมติทั้งหมด)
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { createPhone } from './mock.mjs'
import { ACCESSORY, PADS, PHONES, TALL } from './layout.mjs'
import { PAGE_CSS, renderWidget } from './render.mjs'

process.removeAllListeners('warning')
const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..')
const { scriptableLoader } = await import(pathToFileURL(path.join(REPO, 'lib/agendaWidgetCode.ts')).href)
const CODE = fs.readFileSync(path.join(REPO, 'public/widget/agenda.js'), 'utf8')
const BASE = 'https://shop.test'
const LOADER = scriptableLoader(BASE, 'w_' + 'c3'.repeat(32))
const NOW = Date.UTC(2026, 11, 23, 3, 40) // 23 ธ.ค. 2569 10:40 เวลาไทย

const J = (day, start, end, title, color, by, over = {}) => ({ id: `${day}${start}${title}`, day, start, end, title, place: '', color, done: false, by, ...over })
const MANY = [
  J('2026-12-02', '09:00', null, 'ประชุมทีม', 0, 'มะลิ', { done: true }), J('2026-12-05', null, null, 'วันหยุดร้าน', 3, 'ต้นกล้า', { done: true }),
  J('2026-12-09', '13:00', null, 'ถ่ายรูปสินค้า', 5, 'มะลิ', { done: true }), J('2026-12-09', '16:00', null, 'ส่งของ', 1, 'ต้นกล้า', { done: true }),
  J('2026-12-14', '10:00', null, 'นัดช่างแอร์', 2, 'ต้นกล้า'), J('2026-12-18', '18:00', null, 'กินข้าวกับครอบครัว', 4, 'มะลิ'),
  J('2026-12-23', '09:00', '10:00', 'คุยงานตกแต่งร้าน', 0, 'ต้นกล้า'), J('2026-12-23', '13:30', '15:00', 'ถ่ายคลิปรีวิวชุดใหม่', 5, 'มะลิ'),
  J('2026-12-23', '16:00', null, 'รับของที่โกดัง', 1, 'ต้นกล้า'), J('2026-12-23', '19:00', '21:00', 'ทานข้าวเย็นกับคุณแม่', 4, 'มะลิ'),
  J('2026-12-24', null, null, 'จัดหน้าร้านปีใหม่', 3, 'มะลิ'), J('2026-12-24', '20:00', '01:00', 'งานเลี้ยงคริสต์มาส', 1, 'ต้นกล้า'),
  J('2026-12-26', '05:30', '21:00', 'คุณเอ & คุณบี · พิธีเช้าและงานเลี้ยง', 3, 'b.oncloud'), J('2026-12-26', '08:00', null, 'ไปตลาดเช้า', 2, 'มะลิ'), J('2026-12-31', '18:00', null, 'เคานต์ดาวน์', 5, 'ต้นกล้า'), J('2027-01-02', '10:00', null, 'เปิดร้าน', 0, 'มะลิ'),
]
const SETS = {
  'มีงานจาก b.oncloud': MANY.map(j => (j.day === '2026-12-23' && j.color === 5 ? { ...j, title: 'คุณเอ & คุณบี · งานเลี้ยง', color: 3, by: 'b.oncloud' } : j)),
  'งานเยอะ': MANY,
  'วันนี้ 1 งาน พรุ่งนี้ 2 งาน': MANY.filter(j => j.day !== '2026-12-23' || j.start === '13:30'),
  'วันนี้ไม่มีงาน': MANY.filter(j => j.day !== '2026-12-23'),
  'วันนี้เสร็จครบ': MANY.map(j => (j.day === '2026-12-23' ? { ...j, done: true } : j)),
  'ไม่มีงานเลย': [],
  'ชื่องานยาว ไม่ได้ใช้ร่วม': [J('2026-12-23', '22:00', '01:30', 'ประสานงานผู้จัดงานแต่งงานเรื่องดอกไม้หน้าเวทีและซุ้มถ่ายรูปทั้งหมด', 2, null), J('2026-12-23', null, null, 'Meeting with the supplier about spring collection', 0, null), J('2026-12-25', '09:00', null, 'ส่งงาน', 1, null)],
}
const ok = jobs => ({ status: 200, body: JSON.stringify({ ok: true, today: '2026-12-23', from: '2026-11-29', to: '2027-01-22', jobs }) })
const serve = reply => async u => (u.endsWith('/widget/agenda.js') ? { status: 200, body: CODE } : reply())

async function shot(family, reply, { size, screen, dark = false, now = NOW, before } = {}) {
  const phone = createPhone({ now, server: serve(reply), screen })
  if (before) { phone.now = now - 2 * 3600000; phone.server = serve(before); await phone.run(LOADER, family); phone.now = now; phone.server = serve(reply) }
  const r = await phone.run(LOADER, family)
  if (r.error || r.violations.length) throw new Error(`${family}: ${r.error?.stack ?? ''} ${r.violations.join(' | ')}`)
  const accessory = family.startsWith('accessory')
  const [w, h] = size
  const v = renderWidget(r.widget, w, h, { dark, accessory })
  return { ...v, html: accessory ? `<div class="lock">${v.html}</div>` : v.html }
}

const FAM = ['small', 'medium', 'large']
const fig = (v, note) => `<figure>${v.html}<figcaption>${note}${v.issues.length ? ` — <b>ล้น: ${v.issues.join(' / ')}</b>` : ''}</figcaption></figure>`
async function row(title, make) {
  return `<h2>${title}</h2><div class="r">${(await Promise.all(make)).join('')}</div>`
}

const out = process.argv[2]
if (out) {
  const phone = key => { const [w, h] = key.split('x').map(Number); return { screen: { width: w, height: h }, sizes: PHONES[key] } }
  const std = phone('393x852')
  const html = []
  for (const [name, jobs] of Object.entries(SETS)) {
    html.push(await row(name, FAM.map(async (f, i) => fig(await shot(f, () => ok(jobs), { size: std.sizes[i], screen: std.screen }), f))))
  }
  html.push(await row('โหมดมืด', FAM.map(async (f, i) => fig(await shot(f, () => ok(MANY), { size: std.sizes[i], screen: std.screen, dark: true }), f))))
  html.push(await row('ไอคอนแบบใส (ไอโฟนเอาพื้นหลังออก ลงสีขาวให้หมด)', FAM.map(async (f, i) => fig(await shot(f, () => ok(MANY), { size: std.sizes[i], screen: std.screen, dark: 'clear' }), f))))
  html.push(await row('ค่ำ: งานวันนี้เลิกหมดแล้วแต่ไม่ได้กดเสร็จ', FAM.map(async (f, i) => fig(await shot(f, () => ok(MANY), { size: std.sizes[i], screen: std.screen, now: Date.UTC(2026, 11, 23, 14, 30) }), f))))
  html.push(await row('ต่อเน็ตไม่ได้ (โชว์งานชุดล่าสุด)', FAM.map(async (f, i) => fig(await shot(f, () => { throw new Error('offline') }, { size: std.sizes[i], screen: std.screen, before: () => ok(MANY) }), f))))
  html.push(await row('โค้ดถูกยกเลิก / ต่อไม่ได้เลย', [...FAM.map(async (f, i) => fig(await shot(f, () => ({ status: 401, body: '{"ok":false}' }), { size: std.sizes[i], screen: std.screen }), f)), ...FAM.slice(0, 2).map(async (f, i) => fig(await shot(f, () => ({ status: 503, body: 'x' }), { size: std.sizes[i], screen: std.screen, dark: true }), f))]))
  for (const key of ['430x932', '375x812', '375x667', '320x568']) {
    const p = phone(key)
    html.push(await row(`จอ ${key}`, FAM.map(async (f, i) => fig(await shot(f, () => ok(MANY), { size: p.sizes[i], screen: p.screen }), f))))
  }
  html.push(await row('เดือนที่มี 6 สัปดาห์ (ส.ค. 2569)', [fig(await shot('large', () => ok([J('2026-08-03', '10:00', null, 'นัดลูกค้า', 0, 'มะลิ'), J('2026-08-03', '14:00', null, 'ส่งของ', 1, 'ต้นกล้า'), J('2026-08-05', '09:00', null, 'ประชุม', 2, 'มะลิ')]), { size: std.sizes[2], screen: std.screen, now: Date.UTC(2026, 7, 3, 1) }), 'large')]))
  html.push(await row('iPad กว้างพิเศษ', [fig(await shot('extraLarge', () => ok(MANY), { size: PADS['744x1133'][3], screen: { width: 744, height: 1133 } }), 'extraLarge')]))
  const pm = { size: TALL['440x956'], screen: { width: 440, height: 956 } }
  for (const [title, names] of [['สูงเต็มจอ (iPhone Pro Max)', ['งานเยอะ', 'วันนี้ 1 งาน พรุ่งนี้ 2 งาน']], ['สูงเต็มจอ: ไม่มีงาน', ['ไม่มีงานเลย', 'วันนี้ไม่มีงาน']]]) {
    html.push(await row(title, names.map(async n => fig(await shot('extraLargePortrait', () => ok(SETS[n]), pm), n))))
  }
  const BUSY = n => [...MANY.filter(j => j.day !== '2026-12-23'), ...Array.from({ length: n }, (_, i) => J('2026-12-23', `${String(8 + (i >> 1)).padStart(2, '0')}:${i % 2 ? '30' : '00'}`, i % 3 ? null : '20:00', ['ไปตลาด', 'รดน้ำ', 'ซ่อมจักรยานคันเก่า', 'คุณเอ & คุณบี · พิธีเช้า'][i % 4], i % 6, i % 4 === 3 ? 'b.oncloud' : i % 2 ? 'มะลิ' : 'ต้นกล้า'))]
  html.push(await row('สูงเต็มจอ: วันเดียวหลายงาน (ต้องเห็นครบ)', [5, 6, 8, 10, 14, 22, 30].map(async n => fig(await shot('extraLargePortrait', () => ok(BUSY(n)), { ...pm, dark: true }), `${n} งาน`))))
  const DAILY = Array.from({ length: 44 }, (_, i) => J(new Date(Date.UTC(2026, 11, 1) + i * 86400000).toISOString().slice(0, 10), '05:30', null, 'คุณเอ & คุณบี · งานเลี้ยง', i % 6 === 4 ? 1 : 3, 'b.oncloud', { place: 'โรงแรมสมมุติ', done: i < 15 }))
  html.push(await row('เดือนที่มีงานแทบทุกวัน', [fig(await shot('extraLargePortrait', () => ok(DAILY), pm), 'สูงเต็มจอ'), fig(await shot('large', () => ok(DAILY), { size: std.sizes[2], screen: std.screen }), 'large'), fig(await shot('large', () => ok(DAILY), { size: std.sizes[2], screen: std.screen, dark: true }), 'large มืด')]))
  html.push(await row('สูงเต็มจอ: มืด / ใส', [true, 'clear'].map(async dark => fig(await shot('extraLargePortrait', () => ok(MANY), { ...pm, dark }), String(dark)))))
  html.push(await row('สูงเต็มจอ: งานเดียว / ชื่อยาว (จอ 393)', ['x', 'ชื่องานยาว ไม่ได้ใช้ร่วม'].map(async n => fig(await shot('extraLargePortrait', () => ok(SETS[n] ?? [J('2026-12-23', '13:30', '15:00', 'ถ่ายคลิปรีวิวชุดใหม่', 5, 'มะลิ', { place: 'สตูดิโอชั้น 2 สาขาใหญ่' })]), { size: TALL['393x852'], screen: std.screen }), n))))
  html.push(await row('หน้าจอล็อก', Object.keys(ACCESSORY).flatMap(f => [MANY, []].map(async jobs => fig(await shot(f, () => ok(jobs), { size: ACCESSORY[f] }), f)))))
  fs.mkdirSync(out, { recursive: true })
  fs.writeFileSync(path.join(out, 'preview.html'), `<!doctype html><html lang="th"><meta charset="utf-8"><title>widget ตารางงาน</title><style>${PAGE_CSS}</style><body>${html.join('\n')}</body></html>`)
  process.stdout.write(`${path.join(out, 'preview.html')}\n`)
}
