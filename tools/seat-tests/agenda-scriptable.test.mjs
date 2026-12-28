// ===== widget "ตารางงาน" บนไอโฟน (แอป Scriptable) (24/12/2569) =====
// รันโค้ดที่ลูกค้าวางจริง (scriptableLoader) + public/widget/agenda.js ในไอโฟนจำลองแบบเข้ม (tools/scriptable-mock)
// ทุกขนาด ทุกรุ่นจอ สว่าง/มืด · เน็ตหลุด / ถูกยกเลิก / โค้ดชุดใหม่พัง / เที่ยงคืนไทย · GET /api/day/widget · หน้า /agenda/connect
// ดูหน้าตา: node tools/scriptable-mock/demo.mjs <โฟลเดอร์นอก repo>
import fs from 'node:fs'
import path from 'node:path'
import vm from 'node:vm'
import { createRequire, registerHooks } from 'node:module'
import { installTsxHooks } from './lib/tsx-hooks.mjs'
import { createPhone, raw } from '../scriptable-mock/mock.mjs'
import { ACCESSORY, PADS, PHONES, TALL, layoutWidget, textWidth } from '../scriptable-mock/layout.mjs'
import { colorAt, renderWidget, rgba } from '../scriptable-mock/render.mjs'

const KEY = 'w_' + 'c3'.repeat(32)
const HASH = `#k=${KEY}` // ต่อท้ายลิงก์เข้าตารางงานทุกอัน: แตะแล้วเข้าได้เลย
const BASE = 'https://shop.test'
const ID = '11111111-1111-4111-8111-111111111111'
const DEV_ID = '22222222-2222-4222-8222-222222222222'
const NOW = Date.UTC(2026, 11, 23, 3, 40) // พ. 23 ธ.ค. 2569 10:40 เวลาไทย
const HOUR = 3600000
const HOME = ['small', 'medium', 'large']
const FULL = 'extraLargePortrait' // สูงเต็มจอ (iOS 27)

const J = (day, start, end, title, color = 0, by = 'มะลิ', over = {}) => ({ id: ID, day, start, end, title, place: '', color, done: false, by, ...over })
const D = '2026-12-23'
const NEXT = '2026-12-24'
const MANY = [
  J('2026-12-02', '09:00', null, 'ประชุมทีม', 0, 'มะลิ', { done: true }), J('2026-12-18', '18:00', null, 'ทานข้าวกับที่บ้าน', 4, 'ต้นกล้า'),
  J(D, null, null, 'จัดหน้าร้าน', 3), J(D, '08:00', '09:00', 'คุยงานตกแต่งร้าน', 0, 'ต้นกล้า'), J(D, '13:30', '15:00', 'ถ่ายคลิปรีวิวชุดใหม่', 5), J(D, '16:00', null, 'รับของที่โกดัง', 1, 'ต้นกล้า'),
  J(D, '19:00', '21:00', 'ทานข้าวเย็น', 4), J(D, '21:30', null, 'ตอบลูกค้า', 2, 'ต้นกล้า'), J(D, '06:00', '07:00', 'งานที่ทำแล้ว', 2, 'มะลิ', { done: true }),
  J(NEXT, null, null, 'แต่งร้านปีใหม่', 3), J(NEXT, '20:00', '01:00', 'งานเลี้ยงคริสต์มาส', 1, 'ต้นกล้า'), J('2026-12-31', '18:00', null, 'เคานต์ดาวน์', 5), J('2027-01-10', '10:00', null, 'เปิดร้าน', 0),
]
const FEW = MANY.filter(j => j.day !== D || ['ถ่ายคลิปรีวิวชุดใหม่', 'รับของที่โกดัง'].includes(j.title)) // วันนี้ 2 งาน = หน้าตาหลักของทุกขนาด
const LONG = 'ประสานงานผู้จัดงานแต่งงานเรื่องดอกไม้หน้าเวทีและซุ้มถ่ายรูปทั้งหมดของวันงานจริง'
const STATES = {
  'งานเยอะ': MANY,
  'ไม่มีงาน': [],
  'วันนี้เสร็จครบ': MANY.map(j => (j.day === D ? { ...j, done: true } : j)),
  'วันนี้เสร็จครบ ไม่มีงานต่อ': [J(D, '09:00', null, 'ส่งของ', 0, 'มะลิ', { done: true })],
  'ชื่อยาว + ข้ามคืน': [J(D, '22:00', '01:30', LONG, 2, 'คุณชื่อยาวมากจริงๆ นามสกุลก็ยาว'), J(D, null, null, 'Quarterly meeting with the wedding venue supplier', 0, null), J(NEXT, '09:00', '10:30', LONG, 1, 'ต้นกล้า')],
  'มีสถานที่ยาว': MANY.map(j => ({ ...j, place: 'ห้องจัดเลี้ยงชั้น 5 โรงแรมสมมุติริมแม่น้ำ' })),
  'วันนี้ 1 งาน': [J(D, '13:30', null, 'ถ่ายคลิป', 5), J(NEXT, '09:00', null, 'ส่งของ', 1), J(NEXT, '10:00', null, 'ประชุม', 1), J(NEXT, '11:00', null, 'รับของ', 1)],
  'ไม่มีชื่อคน (ยังไม่รัน fix-35)': MANY.map(({ by, ...j }) => ({ ...j, by: null })),
}

export default async function (t) {
  installTsxHooks()
  const { scriptableLoader, SCRIPTABLE_SCRIPT_NAME, SCRIPTABLE_ADD_URL } = await t.load('lib/agendaWidgetCode.ts')
  const S = await t.load('lib/agendaServer.ts')
  const CODE = t.readText('public/widget/agenda.js')
  const LOADER = scriptableLoader(BASE, KEY)

  const ok = (jobs, over = {}) => ({ status: 200, body: JSON.stringify({ ok: true, today: D, from: '2026-11-29', to: '2027-01-22', jobs, ...over }) })
  const deny = status => ({ status, body: JSON.stringify({ ok: false, message: 'x' }) })
  const HTML = status => ({ status, body: '<!doctype html><title>x</title>' })
  const offline = () => { throw new Error('The Internet connection appears to be offline.') }
  const server = (jobs, code = () => ({ status: 200, body: CODE })) => async url => (url === `${BASE}/widget/agenda.js` ? code() : url === `${BASE}/api/day/widget` ? jobs() : { status: 404, body: '' })
  const phoneWith = (jobs, o = {}) => createPhone({ now: NOW, screen: { width: 393, height: 852 }, ...o, server: server(jobs, o.code) })

  /** ข้อความทั้งหมด รวมที่วาดไว้ในรูปของปุ่มติ๊ก (ชื่อคน) */
  const texts = tree => { const out = []; const walk = n => { if (n.kind === 'WidgetText') out.push(n.text); n.children?.forEach(walk); if (n.action && raw(n.backgroundImage)) out.push(...raw(n.backgroundImage).shapes.filter(s => s.text).map(s => s.text)) }; walk(tree); return out }
  const nodes = tree => { const out = []; const walk = n => { out.push(n); n.children?.forEach(walk) }; walk(tree); return out }
  /** แถวงาน: กล่องที่มีลิงก์ของวัน หรือมีปุ่มติ๊กอยู่ข้างใน (งานวันนี้ไม่มีลิงก์ของตัวเอง แตะแล้วใช้ลิงก์ของ widget = วันนี้) */
  const TICK = /^(done|undo):/
  const isRow = n => n.kind === 'WidgetStack' && (!!n.url || !!n.children?.some(c => TICK.test(c.action?.id)))
  /** ปุ่มติ๊กทุกปุ่ม: { node, id, done, by } */
  const ticksOf = tree => nodes(tree).filter(n => TICK.test(n.action?.id)).map(n => ({ node: n, id: n.action.id, by: raw(n.backgroundImage).shapes.find(s => s.text)?.text ?? null, done: !raw(n.backgroundImage).shapes.some(s => s.line) }))
  /** รูปที่มีตัวหนังสือ (เลขวันที่ตัวใหญ่ ชื่อวัน ชื่อคนข้างวงกลม) พร้อมกล่องของมัน */
  const artOf = boxes => boxes.slice(1).filter(b => b.node.kind === 'WidgetStack' && raw(b.node.backgroundImage)?.scale === 3 && raw(b.node.backgroundImage).shapes.some(s => s.text)).map(b => ({ ...b, shapes: raw(b.node.backgroundImage).shapes.filter(s => s.text) }))
  const childUrls = tree => nodes(tree).slice(1).filter(n => n.url).map(n => n.url)
  const HUE = ['#2F9BF2', '#FF6B4A', '#18BFA6', '#FFAE1F', '#4DC35C', '#7B7BF5']
  const hexOf = c => `#${rgba(c, false).slice(0, 3).map(v => Math.round(v).toString(16).padStart(2, '0')).join('')}`.toUpperCase()
  /** รูปเงาของทั้ง widget: อยู่ที่ widget เอง หรือที่กรอบขนาดตายตัวข้างใน (ขนาดที่ยังไม่เคยวัดจากเครื่องจริง) */
  const board = widget => widget.backgroundImage ?? (raw(widget.children?.[0]?.backgroundImage)?.scale === 1 ? widget.children[0].backgroundImage : null)
  /** แผ่นในรูปพื้นหลังนูน/บุ๋ม เป็นหน่วยเดียวกับ widget กว้าง w : sunk = ร่องบุ๋ม · up = แผ่นนูน · bars = ขีดสีหน้าแถว */
  const relief = (widget, w, h) => {
    const img = raw(board(widget))
    if (!img) return null
    const [kx, ky] = [w / img.width, h / img.height]
    const all = img.shapes.filter(s => 'rx' in s).map(s => ({ x: s.x * kx, y: s.y * ky, w: s.width * kx, h: s.height * ky, r: s.rx * kx, hex: hexOf(s.fill), a: rgba(s.fill, false)[3] }))
    return { img, kx, ky, sunk: all.filter(s => s.hex === '#DEE2EA' && s.a === 1), up: all.filter(s => s.hex === '#EBEEF4' && s.a === 1), bars: all.filter(s => Math.abs(s.w - 3) < 0.2 && HUE.includes(s.hex)) }
  }
  /** แผ่นของวันนี้ในช่องวัน (รูปแรกของช่อง) */
  const faceOf = c => { const s = raw(c?.backgroundImage)?.shapes?.[0]; return s && hexOf(s.fill) === '#FFFFFF' ? s : null }
  /** รันแล้วต้องไม่มี error / ไม่ใช้คำสั่งนอกคู่มือ / จบด้วย Script.complete */
  async function run(phone, family, why, code = LOADER) {
    const r = await phone.run(code, family)
    t.eq([r.error && String(r.error), r.violations, r.completed, !!r.widget], [null, [], true, true], `${why} [${family}] รันผ่าน`)
    return r
  }

  // -------------------------------------------------------------------------
  t.test('ตัวโหลด: สั้น · ไม่มีกุญแจอื่น · ใส่ค่าแปลกแล้วยังเป็น JavaScript ที่ถูก', () => {
    t.ok(LOADER.split('\n').length <= 60, `ไม่เกิน 60 บรรทัด (${LOADER.split('\n').length})`)
    t.ok(/^\/\/ Variables used by Scriptable\.\n\/\/ These must be at the very top of the file\. Do not edit\.\n\/\/ icon-color: /.test(LOADER), 'หัวไฟล์ตามแบบของ Scriptable')
    t.eq(LOADER.split(KEY).length - 1, 1, 'กุญแจอยู่ที่เดียว')
    t.ok(LOADER.includes(`const BASE = "${BASE}"`) && scriptableLoader(BASE + '//', KEY) === LOADER, 'ที่อยู่เว็บไม่มี / ท้าย')
    // กุญแจอยู่ในที่อยู่เว็บได้ที่เดียวคือหลัง # (เบราว์เซอร์ไม่ส่งส่วนนั้นให้เซิร์ฟเวอร์) — ห้ามอยู่ในทางเดินหรือหลัง ?
    const bare = (LOADER + CODE).replace("'/day#k=' + KEY", '').replace("#k=${KEY}`\n", '`\n')
    t.eq((LOADER + CODE).length - bare.length, "'/day#k=' + KEY".length + '#k=${KEY}'.length, 'ลิงก์เข้าตารางงาน: ตัวโหลด 1 โค้ด 1')
    t.ok(!/\?[^'"\n]*KEY|\/'\s*\+\s*KEY/.test(bare) && !/\$\{KEY\}(?!`\s*\})/.test(bare.replace(/KEY\.slice\(-8\)/, '')), 'กุญแจไม่ไปอยู่ในที่อยู่เว็บส่วนที่ส่งให้เซิร์ฟเวอร์')
    for (const token of [KEY, `w_"\`\${1}\\`]) new vm.Script(`(async()=>{${scriptableLoader('https://a.test/"', token)}\n})`)
    t.eq([SCRIPTABLE_SCRIPT_NAME, SCRIPTABLE_ADD_URL], ['ตารางงาน', 'scriptable:///add'], 'ชื่อสคริปต์/ลิงก์เปิดแอป')
  })

  t.test('ไฟล์ widget: ฟังก์ชันเดียว ไม่ import ไม่มีกุญแจ', () => {
    t.eq(typeof vm.runInNewContext(CODE), 'function', 'ทั้งไฟล์เป็นฟังก์ชันเดียว')
    t.ok(!/\bimport\b\s*[({'"*\w]|\brequire\(|importModule|\bfetch\(/.test(CODE.replace(/^\s*\/\/.*$/gm, '')), 'ไม่ใช้โมดูลอื่น')
    t.ok(!/[wd]_[0-9a-f]{16}|supabase|vercel\.app/i.test(CODE), 'ไม่มีกุญแจหรือที่อยู่จริง')
    t.ok(fs.statSync(path.join(t.repo, 'public/widget/agenda.js')).size < 105000, 'ไม่ใหญ่เกิน (เน็ตมือถือ)') // เซิร์ฟเวอร์บีบอัดเหลือราว 1 ใน 3
  })

  // เงานูน/บุ๋มอยู่ในรูปพื้นหลังรูปเดียว: ต้องไม่ใหญ่เกินเพดานของไอโฟน และต้องตรงกับกล่องจริง (ปุ่ม แถวงาน ช่องวันนี้) ; iPad/หน้าจอล็อก = ไม่ใช้รูป
  const reliefOk = (r, boxes, w, h, why, screen) => {
    const pad = screen && Math.min(screen.width, screen.height) >= 700
    if (pad || h < 100) { t.ok(!board(r.widget), `${why}: ไม่มีรูปพื้นหลัง`); return }
    const R = relief(r.widget, w, h)
    if (!R) { t.ok(false, `${why}: ไม่มีรูปพื้นหลัง`); return }
    t.ok(R.img.opaque && R.img.scale === 1 && R.img.width * R.img.height <= 718000 && R.img.width * R.img.height > 120000, `${why}: รูปพื้นหลัง ${R.img.width}×${R.img.height}`)
    if (!screen) return // ไม่รู้ขนาดจอ: ใช้ค่ากะ
    const off = (a, b) => Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y), Math.abs(a.w - b.w), Math.abs(a.h - b.h))
    const stacks = boxes.slice(1).filter(b => b.node.kind === 'WidgetStack')
    const bad = []
    // หลุมของวงกลมติ๊ก: ต้องอยู่ใต้วงกลมในรูปของปุ่มพอดี
    const rings = stacks.filter(b => b.node.action && raw(b.node.backgroundImage)).flatMap(b => raw(b.node.backgroundImage).shapes.filter(s => s.line).map(s => ({ x: b.x + s.x - 0.75, y: b.y + s.y - 0.75, w: s.width + 1.5, h: s.height + 1.5 })))
    const holes = R.sunk.filter(s => rings.some(r => off(r, s) <= 0.6))
    t.eq(holes.length, rings.length, `${why}: วงกลมติ๊กตรงกับหลุมทุกวง`)
    for (const s of [...R.up, ...R.sunk.filter(s => !holes.includes(s))]) {
      const cell = stacks.find(b => faceOf(b.node))
      const near = Math.min(...stacks.map(b => off(b, s)))
      const today = cell && s.hex === '#EBEEF4' ? off({ x: cell.x + faceOf(cell.node).x, y: cell.y + faceOf(cell.node).y, w: faceOf(cell.node).width, h: faceOf(cell.node).height }, s) : 99
      // ร่องของปฏิทินไม่มีกล่องของตัวเอง: ต้องคลุมช่องวันทุกช่อง
      const days = stacks.filter(b => /^\d{1,2}$/.test(b.node.children?.[0]?.text ?? '') && b.node.url)
      const grid = days.length && days.every(b => b.x >= s.x - 1 && b.y >= s.y - 1 && b.x + b.w <= s.x + s.w + 1 && b.y + b.h <= s.y + s.h + 1)
      if (near > 2 && today > 2 && !grid) bad.push(`${s.hex} ${[s.x, s.y, s.w, s.h].map(v => v.toFixed(1))}`)
    }
    t.eq(bad, [], `${why}: เงาตรงกับกล่อง`)
  }

  // -------------------------------------------------------------------------
  t.test('ทุกสถานะ × ทุกขนาด × ทุกรุ่นจอ: ลงพอดี ไม่ล้น ไม่ทับ ตัวหนังสือไม่ต่ำกว่า 11', async () => {
    const cases = []
    for (const [key, sizes] of Object.entries(PHONES)) {
      const [width, height] = key.split('x').map(Number)
      HOME.forEach((f, i) => cases.push([f, sizes[i], { width, height }]))
      cases.push([FULL, TALL[key], { width, height }])
      cases.push(['large', sizes[2], { width: height, height: width }]) // ถือแนวนอน
    }
    for (const [key, sizes] of Object.entries(PADS)) {
      const [width, height] = key.split('x').map(Number)
      ;[...HOME, 'extraLarge'].forEach((f, i) => cases.push([f, sizes[i], { width, height }]))
    }
    HOME.forEach((f, i) => cases.push([f, [[158, 158], [338, 158], [338, 354]][i], null])) // ถามขนาดจอไม่ได้
    cases.push([FULL, [338, 550], null])
    for (const f of Object.keys(ACCESSORY)) cases.push([f, ACCESSORY[f], null])

    const replies = { ...Object.fromEntries(Object.entries(STATES).map(([k, jobs]) => [k, () => ok(jobs)])), 'ถูกยกเลิก': () => deny(401), 'ไม่มีสิทธิ์': () => deny(403), 'ต่อไม่ได้': offline }
    const maySplit = new Set(Object.values(STATES).flat().flatMap(j => [j.title, j.by]))
    const places = [...new Set(Object.values(STATES).flat().map(j => j.place).filter(Boolean))] // สถานที่อยู่ท้ายข้อความเสมอ: ยาวเกินให้ไอโฟนตัด เวลากับชื่อคนยังครบ
    for (const [name, reply] of Object.entries(replies)) {
      for (const [family, [w, h], screen] of cases) {
        const r = await phoneWith(reply, { screen }).run(LOADER, family)
        const why = `${name} ${family} ${w}×${h}`
        if (r.error || r.violations.length || !r.widget) { t.ok(false, `${why}: ${r.error} ${r.violations}`); continue }
        const { issues, cut, boxes } = layoutWidget(r.widget, w, h)
        t.eq(issues, [], why)
        // ถูกตัดได้เฉพาะชื่องาน (และชื่อคนที่ต่อท้ายบนหน้าจอล็อก) — วันที่/เวลา/ปุ่ม/ข้อความระบบต้องอ่านครบ
        t.eq(cut.filter(s => !maySplit.has(s) && !places.some(p => s.endsWith(p)) && !family.startsWith('accessory')), [], `${why} ข้อความถูกตัด`)
        const small = nodes(r.widget).filter(n => n.kind === 'WidgetText' && raw(n.font).size < 11).length + artOf(boxes).flatMap(b => b.shapes).filter(s => s.font.size < 11).length
        t.eq(small, 0, `${why} ตัวหนังสือเล็กเกิน`)
        reliefOk(r, boxes, w, h, why, screen)
        const links = childUrls(r.widget)
        if (family === 'small' || family.startsWith('accessory')) t.eq(links, [], `${why} แตะได้ที่เดียว (ไอโฟนไม่รองรับลิงก์ย่อย)`)
        for (const u of [r.url, ...links]) t.ok(/^https:\/\/shop\.test\/(day\?d=\d{4}-\d{2}-\d{2}(&add=1|&off=1)?)#k=w_(c3){32}$/.test(u), `${why} ลิงก์ ${u}`)
      }
    }
  })

  // บอสสั่ง 25/12/2569: วันนั้นมีกี่งานก็ต้องเห็นครบ (เดิมสูงเต็มจอตัดที่ 5 งาน) โดยไม่หนักกว่าที่เครื่องจริงรับได้
  t.test('งานของวันเห็นครบทุกงาน ไม่ว่ามากหรือน้อย · ปฏิทินยังครบเดือนเท่าที่ลงได้ · ไม่เกิน 156 ชิ้น', async () => {
    const names = ['ไปตลาด', 'รดน้ำ', 'ซ่อมจักรยานคันเก่า', 'อ่านหนังสือ', 'คุณเอ & คุณบี · พิธีเช้า', 'เรียนทำขนมปัง', 'ส่งพัสดุ']
    const make = (day, n) => Array.from({ length: n }, (_, i) => J(day, i === 0 ? null : `${String(7 + (i >> 1)).padStart(2, '0')}:${i % 2 ? '30' : '00'}`, i % 3 === 1 ? '23:00' : null, `${names[i % 7]} ${i + 1}`, i % 6, i % 7 === 4 ? 'b.oncloud' : i % 2 ? 'มะลิ' : 'ต้นกล้า', { place: i % 4 ? '' : 'โรงแรมสมมุติริมแม่น้ำ' }))
    const draw = async (family, key, now, jobs) => {
      const [width, height] = key.split('x').map(Number)
      const wh = family === FULL ? TALL[key] : family === 'extraLarge' ? PADS[key][3] : PHONES[key][HOME.indexOf(family)]
      const r = await phoneWith(() => ok(jobs), { now, screen: { width, height } }).run(LOADER, family)
      if (r.error || r.violations.length) throw r.error ?? new Error(String(r.violations))
      const T = texts(r.widget)
      // เรียงตามเวลาเสมอ · แตะแถวไหนเปิดวันของงานนั้น (จอเล็กแตะได้ที่เดียว)
      const at = jobs.map(j => T.findIndex(s => s.includes(j.title))).filter(i => i >= 0)
      t.eq(at, [...at].sort((a, b) => a - b), `${family} ${key} ${jobs.length} งาน: เรียงลำดับ`)
      if (family !== 'small') {
        const rows = nodes(r.widget).filter(isRow)
        const wrong = jobs.filter(j => T.some(s => s.includes(j.title)) && !rows.some(c => (c.url ?? r.url) === `${BASE}/day?d=${j.day}${HASH}` && texts(c).some(s => s.includes(j.title))))
        t.eq(wrong.map(j => j.title), [], `${family} ${key} ${jobs.length} งาน: แตะแล้วเปิดวันของงาน`)
      }
      // เลขวันที่ตัวใหญ่ (รูป): วันที่ + ชื่อวัน + เดือน ปีไทย ต้องอยู่ในรูปเดียวกัน
      const hero = nodes(r.widget).slice(1).filter(n => raw(n.backgroundImage)?.shapes.some(s => s.text)).map(n => raw(n.backgroundImage).shapes.map(s => s.text)).some(a => a[0] === String(+new Date(now + 7 * HOUR).toISOString().slice(8, 10)) && /^(อาทิตย์|จันทร์|อังคาร|พุธ|พฤหัสบดี|ศุกร์|เสาร์)$/.test(a[1]) && !!a[2])
      return { T, wh, r, hero, size: nodes(r.widget).length, ...layoutWidget(r.widget, ...wh), days: new Set(childUrls(r.widget).filter(u => !u.includes('add=1')).map(u => new URL(u).searchParams.get('d'))), seen: jobs.filter(j => T.some(s => s.includes(j.title))).length }
    }
    // [วัน, เวลาตอนวาด, จำนวนช่องวันของเดือน] : ปลายเดือน · ต้นเดือน · เดือน 6 แถว · เดือน 4 แถว
    const DATES = [['2026-12-25', Date.UTC(2026, 11, 24, 17, 6), 35], ['2026-12-01', Date.UTC(2026, 11, 1, 1), 35], ['2027-01-05', Date.UTC(2027, 0, 5, 1), 42], ['2026-02-10', Date.UTC(2026, 1, 10, 1), 28]]
    const label = day => `${+day.slice(8)} ${{ 12: 'ธ.ค.', '01': 'ม.ค.', '02': 'ก.พ.' }[day.slice(5, 7)]}`
    for (const [key, most, whole] of [['440x956', 22, 8], ['430x932', 21, 8], ['393x852', 19, 7]]) {
      for (const [day, now, cells] of DATES) {
        for (const n of [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 12, 14, 16, most]) {
          const x = await draw(FULL, key, now, make(day, n))
          const why = `สูงเต็มจอ ${key} ${day} ${n} งาน`
          t.eq([x.seen, x.issues, x.cut.filter(s => key === '440x956' || !s.endsWith('โรงแรมสมมุติริมแม่น้ำ'))], [n, [], []], `${why}: ครบ ไม่ล้น ไม่ถูกตัด`)
          t.ok(x.size <= 158, `${why}: ${x.size} ชิ้น`)
          t.ok(x.T.some(s => (x.hero && s === `วันนี้ มี ${n} งาน`) || (!x.hero && s.startsWith('วันนี้ ') && s.endsWith(`${label(day)} มี ${n} งาน`))), `${why}: หัววันบอกจำนวน`)
          // ≤ 5 งาน = ครบเดือน · มากกว่านั้นซ่อนได้เฉพาะสัปดาห์ที่ผ่านไปแล้ว (เอาที่ไปโชว์สถานที่/คนให้ครบ)
          if (n <= 5) t.eq(x.days.size, cells, `${why}: ปฏิทินครบเดือน`)
          else if (n <= whole) t.ok(x.days.size >= cells - 14 && Array.from({ length: 28 }, (_, i) => new Date(Date.parse(day) + i * 864e5).toISOString().slice(0, 10)).every(d => d.slice(0, 7) !== day.slice(0, 7) || x.days.has(d)), `${why}: วันนี้ถึงสิ้นเดือนครบ (${x.days.size} วัน)`)
          // เวลาจบ คน สถานที่ ครบทุกงาน (จอของบอสทั้งสองเครื่อง ; จอแคบกว่าชื่อสถานที่ยาวถูกย่อได้)
          if (n <= (key === '440x956' ? 8 : 4)) {
            const flat = x.T.join('|')
            t.eq([(flat.match(/–23:00/g) ?? []).length, (flat.match(/โรงแรมสมมุติริมแม่น้ำ/g) ?? []).length, (flat.match(/มะลิ|ต้นกล้า|b\.oncloud/g) ?? []).length], [make(day, n).filter(j => j.end).length, make(day, n).filter(j => j.place).length, n], `${why}: รายละเอียดครบ`)
          }
        }
      }
    }
    // บอสสั่ง 25/12/2569: ชื่อคนลงงานอยู่ขวาสุดทุกแถว ตรงกันทุกแถว แยกจากชื่องาน · ขีดสีของงานต้องมีทุกแถว แบบเดียวกันทั้งรูป (รูปขีด หรือในไล่สีของพื้นแถว)
    const nameRight = (x, jobs, why, all = true, mixed = false) => { // mixed = วันนี้กับวันถัดไปใช้แถวคนละแบบได้
      const inside = (a, b) => b.x >= a.x - 0.5 && b.x + b.w <= a.x + a.w + 0.5 && b.y >= a.y - 0.5 && b.y + b.h <= a.y + a.h + 0.5
      const styles = new Set()
      const R = relief(x.r.widget, ...x.wh)
      const edges = new Set()
      const wrong = []
      for (const j of jobs) {
        const title = x.boxes.find(b => b.node.kind === 'WidgetText' && b.node.text.includes(j.title))
        const row = title && x.boxes.filter(b => isRow(b.node) && inside(b, title)).pop()
        if (!row) { wrong.push(`${j.title}: ไม่เจอแถว`); continue }
        const mine = x.boxes.filter(b => b.node.kind === 'WidgetText' && b !== row && inside(row, b))
        const who = mine.find(b => b.node.text.replace(/\u00a0/g, '') === j.by)
        if (!who) { if (all) wrong.push(`${j.title}: ไม่มีชื่อคนแยกต่างหาก`); continue }
        if (mine.some(b => b !== who && (b.node.text.includes(j.by) || b.x + b.w > who.x + 0.5 && b.y < who.y + who.h && b.y + b.h > who.y))) wrong.push(`${j.title}: ชื่อคนซ้ำ/ไม่ได้อยู่ขวาสุด`)
        // บอสสั่ง 28/12/2569: แถวงานนูน ไม่บุ๋ม
        const same = s => ['x', 'y', 'w', 'h'].every(k => Math.abs(s[k] - row[k]) <= 0.8)
        if (!R.up.some(same) || R.sunk.some(same)) wrong.push(`${j.title}: แถวไม่นูน`)
        // ขวาสุดของแถว = วงกลมติ๊ก ชื่อคนอยู่ติดซ้ายของวงกลม
        const tick = x.boxes.find(b => TICK.test(b.node.action?.id) && inside(row, b) && Math.abs(b.x + b.w - row.x - row.w) < 0.6 && Math.abs(b.h - row.h) < 0.6)
        const ring = tick && raw(tick.node.backgroundImage).shapes.find(s => s.ellipse)
        if (!ring) wrong.push(`${j.title}: ไม่มีวงกลมติ๊กชิดขวา`)
        else if (tick.x + ring.x - who.x - who.w < 5 || tick.x + ring.x - who.x - who.w > 8 || tick.w < 38) wrong.push(`${j.title}: ชื่อคนห่างวงกลม ${tick.x + ring.x - who.x - who.w}`)
        edges.add(Math.round(who.x + who.w))
        const bar = R.bars.filter(b => b.y > row.y && b.y + b.h < row.y + row.h && b.x > row.x + 5 && b.x < row.x + 13)
        if (bar.length !== 1 || bar[0].hex !== HUE[j.color] || bar[0].a !== (title.node.textOpacity < 1 ? 0.4 : 1) || Math.abs(bar[0].y + bar[0].h / 2 - row.y - row.h / 2) > 1) wrong.push(`${j.title}: ขีดสีผิด ${JSON.stringify(bar)}`)
        else styles.add(Math.round(bar[0].x - row.x))
        if (bar.length && mine.some(b => b.node.text.replace(/^\u00a0+/, '') && b.x + (/^\u00a0*/.exec(b.node.text)[0].length) * 6.5 < bar[0].x + 3)) wrong.push(`${j.title}: ขีดสีทับตัวหนังสือ`)
      }
      t.eq([wrong, edges.size <= (mixed ? 2 : 1), styles.size <= (mixed ? 2 : 1)], [[], true, true], `${why}: ชื่อคนขวาสุดตรงกันทุกแถว`)
    }
    for (const [family, key, list] of [[FULL, '440x956', [1, 3, 5, 6, 7, 8, 9, 10, 12, 14, 18, 22]], [FULL, '393x852', [3, 6, 8, 9, 12]], ['large', '430x932', [2, 4, 6, 8, 10]]]) {
      for (const [day, now] of DATES) for (const n of list) nameRight(await draw(family, key, now, make(day, n)), make(day, n), `${family} ${key} ${day} ${n} งาน`, key !== '393x852')
    }
    // กลาง: แถวบรรทัดเดียวก็เหมือนกัน · แถวของวันถัดไปก็เหมือนกัน (วันนี้การ์ดปกติ/2 บรรทัด + พรุ่งนี้บรรทัดเดียว)
    for (const key of ['430x932', '393x852']) for (const n of [4, 5]) {
      const list = make('2026-12-25', n).map((j, i) => ({ ...j, title: `งาน ${i + 1}` }))
      nameRight(await draw('medium', key, DATES[0][1], list), list, `กลาง ${key} ${n} งาน`, key === '430x932')
    }
    for (const [day, now] of [DATES[0], DATES[3]]) for (const [a, b] of [[1, 2], [1, 7], [2, 3], [2, 6], [3, 5], [4, 3], [5, 3]]) {
      const list = [...make(day, a), ...make(new Date(Date.parse(day) + 864e5).toISOString().slice(0, 10), b).map((j, i) => ({ ...j, title: `พน ${i + 1}.` }))]
      const x = await draw(FULL, '440x956', now, list)
      nameRight(x, list.filter(j => x.T.some(s => s.includes(j.title))), `${day} วันนี้ ${a} + พรุ่งนี้ ${b}`, true, true)
    }
    // ชื่องานยาวแย่งที่กับชื่อคน: ไม่มีชื่อคน = ชื่องานต้องอ่านครบ · ชื่องานถูกตัด = ต่อให้ไม่มีชื่อคนก็ลงไม่พออยู่ดี
    const words = 'ประสานงานผู้จัดงานเรื่องดอกไม้หน้าเวทีและซุ้มถ่ายรูปทั้งหมดของงานเลี้ยงรุ่นปีนี้'
    for (const [family, key, count] of [[FULL, '440x956', 12], ['large', '430x932', 8], ['medium', '430x932', 5]]) {
      for (const end of [null, '23:00']) for (const by of ['มะลิ', 'may', 'b.oncloud']) {
        const list = Array.from({ length: 48 }, (_, i) => Array.from(words).slice(0, 8 + i).join('').trim() + `${i}`)
        const bad = [] // ชื่อที่ยาวพอดีเส้นแบ่ง: ความกว้างที่กะไว้คลาดกับของจริงได้ 1 ตัวอักษร จึงยอมได้ 1 ตัวอักษร (= 2 ชื่อ เมื่อต่างกันแค่วรรณยุกต์)
        for (let from = 0; from < list.length; from += count) {
          const jobs = list.slice(from, from + count).map((title, i) => J('2026-12-25', `${String(8 + i).padStart(2, '0')}:00`, end, title, 0, by))
          const [x, alone] = [await draw(family, key, DATES[0][1], jobs), await draw(family, key, DATES[0][1], jobs.map(j => ({ ...j, by: null })))]
          const odd = jobs.filter(j => {
            const title = x.T.find(s => s.includes(j.title))
            if (!title) return false
            const row = nodes(x.r.widget).filter(c => isRow(c) && texts(c).includes(title) && texts(c).length <= 3).pop()
            const named = texts(row).some(s => s.replace(/\u00a0/g, '') === by)
            return x.cut.includes(title) ? !named || !alone.cut.includes(title) : false
          })
          bad.push(...odd.map(j => j.title), ...x.issues)
        }
        t.ok(bad.length <= (family === FULL ? 4 : 2), `${family} ${by} ${end ?? 'ไม่มีเวลาจบ'}: ไม่ตัดชื่องานเพราะชื่อคน ${bad}`)
      }
    }
    // วันที่ชื่องานยาวปนอยู่: ห้ามทิ้งสถานที่/คน หรือซ่อนสัปดาห์เกินจำเป็น (เคยถอยไปแถวบรรทัดเดียวทั้งที่ 2 บรรทัดยังลงได้)
    for (const [day, now2, n, cells] of [['2027-01-06', Date.UTC(2027, 0, 5, 17, 6), 7, 35], ['2026-12-25', DATES[0][1], 7, 35], ['2026-12-25', DATES[0][1], 8, 35], ['2026-12-25', DATES[0][1], 9, 21]]) {
      const jobs = [
        J(day, '08:00', null, 'คุณเอ & คุณบี · พิธีเช้าและงานเลี้ยง', 3, 'b.oncloud', { place: 'ห้างใกล้บ้าน' }), J(day, '09:00', null, 'ล้างรถ', 0, 'may'), J(day, '09:30', '11:30', 'รดน้ำ', 0, 'may', { place: 'สวนหลังบ้าน' }),
        J(day, '10:00', '11:00', 'ส่งพัสดุ', 0, 'may', { place: 'ร้านหน้าปากซอย' }), J(day, '14:00', '15:30', 'อ่านหนังสือ', 0, 'may'), J(day, '16:00', '22:00', 'เรียนทำขนมปัง', 0, 'may', { place: 'ร้านริมน้ำ' }),
        J(day, '17:00', null, 'คุณซี & คุณดี · งานเลี้ยงเย็น', 3, 'b.oncloud', { place: 'โรงแรมสมมุติริมแม่น้ำ' }), J(day, '17:00', null, 'ไปตลาด', 0, 'may'), J(day, '22:20', null, 'ซ่อมจักรยานคันเก่า', 2, 'ton'),
      ].slice(0, n)
      // มีชื่อที่ยาวจนลงไม่หมดไม่ว่าแบบไหน 1 งาน: งานอื่นต้องไม่พลอยเสียสถานที่/ชื่อคนไปด้วย
      const y = await draw(FULL, '440x956', now2, jobs.map((j, i) => (i === 4 ? { ...j, title: LONG.repeat(3) } : j)))
      t.ok(jobs.every(j => y.T.join('|').includes(j.place)) && y.T.filter(s => /^(may|ton|b\.oncloud)\u00a0*$/.test(s)).length === n && y.seen === n && y.size <= 158 && !y.issues.length, `มีชื่อยาวมาก ${day} ${n} งาน: สถานที่และชื่อคนครบ (${y.size} ชิ้น)`)
      const x = await draw(FULL, '440x956', now2, jobs)
      nameRight(x, jobs, `ชื่อยาวปน ${day} ${n} งาน`)
      const flat = x.T.join('|')
      t.ok(jobs.every(j => flat.includes(j.place)) && !x.cut.length && !x.issues.length && x.size <= 158 && x.days.size >= cells, `ชื่อยาวปน ${day} ${n} งาน: สถานที่ครบ · ปฏิทิน ${x.days.size} วัน · ${x.size} ชิ้น · ตัด ${x.cut}`)
    }
    // วันนี้ (ในกรอบ) ต้องอยู่ในปฏิทินเสมอเมื่อยังมีปฏิทิน แม้ซ่อนสัปดาห์อื่นไปแล้ว
    for (const [day, now] of DATES) {
      const x = await draw(FULL, '440x956', now, make(day, 16))
      t.ok(x.days.size >= 7 && nodes(x.r.widget).some(c => faceOf(c) && c.url === `${BASE}/day?d=${day}${HASH}` && nodes(c).length === 2), `${day} 16 งาน: ยังเห็นช่องวันนี้ (${x.days.size} วัน)`)
    }
    // ทุกรุ่นจอ + ขนาดอื่น: จำนวนที่ต้องเห็นครบ
    for (const [family, most, cap] of [[FULL, 14, 156], ['large', 8, 156], ['medium', 5, 90], ['small', 3, 70]]) {
      for (const key of Object.keys(PHONES)) {
        const x = await draw(family, key, DATES[0][1], make('2026-12-25', most))
        t.eq([x.seen, x.issues], [most, []], `${family} ${key} ${most} งาน`)
        t.ok(x.size <= cap, `${family} ${key}: ${x.size} ชิ้น`)
      }
    }
    // เกินที่ลงได้จริงๆ: บอกตรงๆ ว่าโชว์กี่งานจากทั้งหมด (จำนวนต้องตรงกับที่เห็น)
    for (const key of Object.keys(TALL)) {
      const x = await draw(FULL, key, DATES[0][1], make('2026-12-25', 40))
      const m = /^วันนี้ โชว์ (\d+) จาก 40 งาน$/.exec(x.T.find(s => s.includes('จาก')) ?? '')
      t.ok(m && +m[1] === x.seen && x.seen >= 16 && x.size <= 158 && !x.issues.length, `${key} 40 งาน: โชว์ ${m?.[1]} เห็นจริง ${x.seen} (${x.size} ชิ้น ${x.issues})`)
    }
    for (const family of ['medium', 'small']) {
      const x = await draw(family, '393x852', DATES[0][1], make('2026-12-25', 12))
      t.ok(x.T.includes(`อีก ${12 - x.seen} งาน`) && x.seen >= 3 && !x.issues.length, `${family} 12 งาน: เห็น ${x.seen} + บอกที่เหลือ`)
    }
    // วันนี้ว่าง พรุ่งนี้เยอะ: เพิ่มงานแล้วจำนวนที่เห็นต้องไม่ลดลง · ลงไม่หมดต้องบอกจำนวนจริงที่หัววัน
    for (const family of ['medium', 'small']) {
      for (const key of Object.keys(PHONES).filter(k => k !== '320x568')) {
        let before = 0
        for (let n = 1; n <= 9; n++) {
          const x = await draw(family, key, DATES[0][1], make('2026-12-26', n))
          t.ok(x.seen >= before && !x.issues.length, `${family} ${key} พรุ่งนี้ ${n} งาน: เห็น ${x.seen} (ก่อนหน้า ${before}) ${x.issues}`)
          if (x.seen < n) t.ok(x.T.some(s => s.endsWith(`มี ${n} งาน`)), `${family} ${key} พรุ่งนี้ ${n} งาน: บอกจำนวนจริง`)
          before = x.seen
        }
      }
    }
    for (const key of Object.keys(PADS)) {
      let before = 0
      for (const [day, now] of DATES) for (const n of [4, 8, 10, 11, 12, 14]) {
        const x = await draw('extraLarge', key, now, make(day, n))
        before = n === 4 ? x.seen : before
        t.ok(x.seen >= before && x.size <= 182 && !x.issues.length && (x.seen === n || x.T.some(s => s.endsWith(`โชว์ ${x.seen} จาก ${n} งาน`))), `iPad กว้าง ${key} ${day} ${n} งาน: เห็น ${x.seen} (${x.size} ชิ้น) ${x.issues}`)
        before = x.seen
      }
    }
    // วันนี้ว่าง: วันถัดไปที่มีงานต้องครบ · วันนี้น้อย + พรุ่งนี้เยอะ: เห็นครบทั้งสองวัน · วันนี้แน่น: ไม่โชว์พรุ่งนี้ครึ่งๆ กลางๆ
    const [D0, now] = DATES[0]
    let x = await draw(FULL, '440x956', now, make('2026-12-26', 9))
    t.ok(x.seen === 9 && x.T.includes('วันนี้ไม่มีงาน') && x.T.includes('พรุ่งนี้ ส. 26 ธ.ค.'), 'วันนี้ว่าง พรุ่งนี้ 9 งาน: ครบ')
    for (const [a, b] of [[1, 7], [2, 6], [3, 5]]) {
      const two = [...make(D0, a), ...make('2026-12-26', b).map(j => ({ ...j, title: `พน ${j.title}` }))]
      x = await draw(FULL, '440x956', now, two)
      t.ok(x.seen === a + b && !x.issues.length && x.size <= 158, `วันนี้ ${a} + พรุ่งนี้ ${b}: ครบทั้งสองวัน (${x.seen}, ${x.size} ชิ้น)`)
    }
    for (const n of [6, 8, 9, 10]) {
      x = await draw(FULL, '440x956', now, [...make(D0, n), ...make('2026-12-26', 4).map(j => ({ ...j, title: `พน ${j.title}` }))])
      const next = x.T.filter(s => s.includes('พน ')).length
      t.ok((next === 0 || next === 4) && !x.T.some(s => /^พรุ่งนี้ .* มี /.test(s)), `วันนี้ ${n}: พรุ่งนี้ลงครบหรือไม่ลงเลย (${next})`)
    }
    // งานที่ทำเสร็จแล้วไม่นับ · ชื่องานยาวขึ้นบรรทัดที่ 2 อ่านครบ
    x = await draw(FULL, '440x956', now, make(D0, 9).map((j, i) => ({ ...j, done: i > 6 })))
    t.ok(x.seen === 7 && x.T.some(s => s.endsWith('มี 7 งาน')), 'งานเสร็จแล้วไม่นับ')
    const title = 'ประสานงานผู้จัดงานเรื่องดอกไม้หน้าเวทีและซุ้มถ่ายรูปทั้งหมด'
    for (const n of [1, 3, 5]) {
      x = await draw(FULL, '440x956', now, Array.from({ length: n }, (_, i) => J(D0, `1${i}:00`, null, title, i)))
      t.eq([x.cut, x.issues, nodes(x.r.widget).filter(c => c.text === title && c.lineLimit >= 2).length], [[], [], n], `ชื่อยาว ${n} งาน: อ่านครบ`)
      // เผื่อบรรทัดไทยบนเครื่องจริงสูงกว่าที่จำลอง (1.45 เท่า): ชื่อ 2 บรรทัดต้องยังอยู่ในแถว
      t.eq(layoutWidget(x.r.widget, ...x.wh, { thai: 1.45 }).issues.filter(s => !s.startsWith('สูงเกิน 0.')), [], `ชื่อยาว ${n} งาน: เผื่อบรรทัดไทยสูง`)
    }
  })

  t.test('ช่อง Parameter: ว่าง/3/4/ค่าอื่น = หน้าตาปกติแบบเดียวกันทุกเครื่อง · ทางสำรอง 1 = รายการล้วน · 2 = ตัวหนังสือล้วน · 5 = ปฏิทินพื้นสี', async () => {
    const sizes = [...Object.entries(PHONES).flatMap(([k, s]) => [...HOME.map((f, i) => [f, s[i], k]), [FULL, TALL[k], k]]), ...Object.entries(PADS).flatMap(([k, s]) => [...HOME, 'extraLarge'].map((f, i) => [f, s[i], k]))]
    const replies = { ...STATES, 'ถูกยกเลิก': null }
    const maySplit = new Set(Object.values(STATES).flat().map(j => j.title))
    for (const [name, jobs] of Object.entries(replies)) {
      for (const [family, [w, h], key] of sizes) {
        const [width, height] = key.split('x').map(Number)
        for (const param of [null, '1', ' 2 ', '5']) {
          const r = await phoneWith(() => (jobs ? ok(jobs) : deny(401)), { screen: { width, height }, param }).run(LOADER, family)
          const why = `${name} ${family} ${key} แบบ${param}`
          if (r.error || r.violations.length || !r.widget) { t.ok(false, `${why}: ${r.error} ${r.violations}`); continue }
          const { issues, cut } = layoutWidget(r.widget, w, h)
          t.eq(issues, [], why)
          if (param && param !== ' 2 ') t.eq(cut.filter(s => !maySplit.has(s)), [], `${why} ข้อความถูกตัด`)
          const size = nodes(r.widget).length
          t.ok(size <= ({ null: family === 'extraLarge' ? 180 : 156, 1: 190, 5: 175 }[param] || 26) && r.url && texts(r.widget).length > 0, `${why}: ${size} ชิ้น แตะได้ มีตัวหนังสือ`)
          if (param === ' 2 ') t.ok(!nodes(r.widget).some(n => n.kind === 'WidgetStack' || n.backgroundGradient), `${why}: ไม่มีกล่อง/ไล่สี`)
        }
      }
    }
    const shown = async (family, param) => texts((await run(phoneWith(() => ok(MANY), { param }), family, `แบบ ${param}`)).widget)
    t.ok((await shown(FULL, '1')).some(s => s.trim() === '+ เพิ่มงาน') && !(await shown(FULL, '1')).includes('อา'), 'แบบเบา: มีปุ่มเพิ่มงาน ไม่มีปฏิทิน')
    t.eq((await shown('large', '2')).slice(0, 3), ['วันนี้ พ. 23 ธ.ค.', 'ทั้งวัน จัดหน้าร้าน', '08:00 คุยงานตกแต่งร้าน'], 'ตัวหนังสือล้วน: วันนี้ก่อน')
    t.eq([await shown(FULL, '๑'), await shown(FULL, '๕')], [await shown(FULL, '1'), await shown(FULL, '5')], 'เลขไทยก็ได้')
    const draw = async (family, param, jobs = family === 'large' ? MANY.filter(j => j.day !== D || !['ทานข้าวเย็น', 'ตอบลูกค้า'].includes(j.title)) : MANY) => (await run(phoneWith(() => ok(jobs), { param, screen: { width: 402, height: 874 } }), family, `แบบ ${param}`)).widget
    for (const family of ['large', FULL]) {
      const [normal, one, five] = [await draw(family, null), await draw(family, '1'), await draw(family, '5')]
      const cellOf = (tree, day) => nodes(tree).find(n => n.kind === 'WidgetStack' && n.url === `${BASE}/day?d=${day}${HASH}`)
      for (const tree of [normal, five]) {
        t.eq([texts(tree).filter(s => /^\d{1,2}$/.test(s)).length, new Set(childUrls(tree).filter(u => !u.includes('add=1')).map(u => new URL(u).searchParams.get('d'))).size], [35, 35], `${family}: เลขวันครบ 35 แตะได้ทุกวัน`)
        t.eq([cellOf(tree, D), cellOf(tree, NEXT), cellOf(tree, '2026-12-30')].map(c => [tree === five ? c.borderWidth === 1 : !!faceOf(c), nodes(c).length]), [[true, 2], [false, 2], [false, 2]], `${family}: วันละ 2 ชิ้น วันนี้เด่น`)
      }
      t.ok(cellOf(five, '2026-12-31').backgroundColor && !cellOf(five, '2026-12-30').backgroundColor && !nodes(five).some(n => n.backgroundImage || n.kind === 'WidgetImage'), `${family}: แบบ 5 = พื้นสี ไม่ใช้รูป`)
      // เครื่องหนึ่งขึ้นขาวที่ ~330 ชิ้น ขึ้นปกติที่ 138 (แบบ 5) → แบบปกติห้ามหนักกว่าแบบที่พิสูจน์แล้วเกิน 1 ใน 5
      const most = Math.max(nodes(one).length, nodes(five).length)
      t.ok(nodes(normal).length <= most * 1.2 && nodes(five).length <= nodes(one).length * 1.12, `${family}: ปกติ ${nodes(normal).length} · แบบ 1 ${nodes(one).length} · แบบ 5 ${nodes(five).length} ชิ้น`)
    }
    for (const key of Object.keys(TALL)) {
      const [width, height] = key.split('x').map(Number)
      for (const [family, wh, param] of [[FULL, TALL[key], null], ['large', PHONES[key]?.[2], null], [FULL, TALL[key], '5'], ['large', PHONES[key]?.[2], '5']]) {
        if (!wh) continue
        const r = await phoneWith(() => ok(MANY.map(j => ({ ...j, day: '2026-08-03' }))), { now: Date.UTC(2026, 7, 3, 1), screen: { width, height }, param }).run(LOADER, family)
        t.eq(layoutWidget(r.widget, ...wh).issues, [], `แบบ ${param} เดือน 6 แถว ${family} ${key}`)
      }
    }
    const full = JSON.stringify(nodes(await draw(FULL, null)).map(n => [n.kind, n.text, n.url]))
    for (const other of ['', '0', '3', '4', '๓', '6', '12', '34', 'abc', 'toString']) t.eq(JSON.stringify(nodes(await draw(FULL, other)).map(n => [n.kind, n.text, n.url])), full, `ค่าอื่น (${other}) = หน้าตาปกติ`)
  })

  t.test('วันพฤหัสบดี (ชื่อวันยาวสุด) · ค่ำที่งานวันนี้เลิกหมดแล้วแต่ไม่ได้กดเสร็จ = เห็นวันถัดไป', async () => {
    const thu = Date.UTC(2026, 11, 24, 3, 40)
    const night = Date.UTC(2026, 11, 23, 14, 30) // 21:30 เวลาไทย
    const DAY3 = [J(D, '08:00', '09:00', 'งานเช้า'), J(D, '10:00', null, 'งานสาย'), J(D, '13:00', '14:00', 'งานบ่าย'), J(NEXT, '09:00', null, 'ไปสนามบิน', 1, 'ต้นกล้า')]
    for (const [key, sizes] of Object.entries(PHONES)) {
      const [width, height] = key.split('x').map(Number)
      for (const [i, family] of [...HOME, FULL].entries()) {
        for (const [now, jobs, why] of [[thu, MANY, 'พฤหัส'], [night, DAY3, 'ค่ำ']]) {
          const r = await phoneWith(() => ok(jobs), { now, screen: { width, height } }).run(LOADER, family)
          const { issues, cut } = layoutWidget(r.widget, ...(sizes[i] ?? TALL[key]))
          t.eq([issues, cut.filter(s => !jobs.some(j => j.title === s || j.by === s))], [[], []], `${why} ${family} ${key}`)
          // ติ๊กบน widget ได้: งานวันนี้ที่เลิกแล้วแต่ยังไม่ติ๊กต้องอยู่ให้ติ๊ก (เครื่องของบอส 440×956 เห็นพรุ่งนี้ด้วย) ; เล็ก = ติ๊กไม่ได้ ให้ที่กับพรุ่งนี้
          if (why === 'ค่ำ') t.ok(family === 'small' ? texts(r.widget).includes('ไปสนามบิน') : DAY3.slice(0, 3).every(j => texts(r.widget).some(s => s.includes(j.title))) && (key !== '440x956' || texts(r.widget).includes('ไปสนามบิน')), `${why} ${family} ${key} งานวันนี้ยังอยู่ให้ติ๊ก`)
        }
      }
    }
    const small = await phoneWith(() => ok(DAY3), { now: night }).run(LOADER, 'small')
    t.ok(texts(small.widget).includes('วันนี้หมดงานแล้ว') && !texts(small.widget).includes('งานบ่าย'), 'บอกว่าวันนี้หมดงานแล้ว')
    const only = await phoneWith(() => ok(DAY3.slice(0, 3)), { now: night }).run(LOADER, 'small')
    t.ok(texts(only.widget).includes('งานบ่าย'), 'ไม่มีงานวันถัดไป = ยังโชว์งานของวันนี้')
    const lock = await phoneWith(() => ok(DAY3), { now: night }).run(LOADER, 'accessoryRectangular')
    t.eq(texts(lock.widget), ['พรุ่งนี้ 09:00', 'ไปสนามบิน', 'ต้นกล้า'], 'หน้าจอล็อกไม่นับงานที่เลิกแล้ว')
  })

  t.test('งาน b.oncloud ไม่มีเวลาเลิก: เวลาเริ่มคือเวลาทีมถึง → ไม่บอกว่าหมดงานใน 1 ชม. (นับ 8 ชม.) ; งานที่พิมพ์เองนับ 1 ชม. เหมือนเดิม', async () => {
    const at = async (h, m, ...jobs) => texts((await run(phoneWith(() => ok([...jobs, J(NEXT, '09:00', null, 'งานพรุ่งนี้')]), { now: Date.UTC(2026, 11, 23, h - 7, m) }), 'small', `${h}:${m}`)).widget)
    const wed = (start, title, end = null) => J(D, start, end, title, 3, 'b.oncloud')
    let s = await at(16, 1, wed('15:00', 'คู่สมมุติ'))
    t.ok(s.some(x => x.includes('คู่สมมุติ')) && !s.includes('วันนี้หมดงานแล้ว'), `16:01 ยังอยู่: ${s}`)
    s = await at(23, 1, wed('15:00', 'คู่สมมุติ'))
    t.ok(s.includes('วันนี้หมดงานแล้ว'), `ครบ 8 ชม.: ${s}`)
    s = await at(18, 1, wed('15:00', 'คู่สมมุติ', '18:00'))
    t.ok(s.includes('วันนี้หมดงานแล้ว'), 'มีเวลาเลิก = ตามนั้น')
    s = await at(16, 1, J(D, '15:00', null, 'พิมพ์เอง'))
    t.ok(s.includes('วันนี้หมดงานแล้ว'), 'งานที่พิมพ์เอง 1 ชม.')
    s = await at(8, 0, wed('05:30', 'พิธีเช้า'), wed('15:00', 'เลี้ยงเย็น'))
    t.ok(s.some(x => x.includes('พิธีเช้า')), `เช้าไม่หายระหว่างทำงาน: ${s}`)
  })

  // -------------------------------------------------------------------------
  t.test('ตัวหนังสืออ่านออก: เทียบสีกับพื้นหลังจริงทั้งโหมดสว่าง มืด และไอคอนแบบใส', async () => {
    const mix = (a, b, k) => a.map((v, i) => v + (b[i] - v) * k)
    const over = (base, c) => mix(base, c.slice(0, 3), c[3])
    const lum = c => { const [r, g, b] = c.map(v => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4 }); return 0.2126 * r + 0.7152 * g + 0.0722 * b }
    const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m); return (x + 0.05) / (y + 0.05) }
    for (const [name, reply] of [['งานเยอะ', () => ok(MANY)], ['ไม่มีงาน', () => ok([])], ['ถูกยกเลิก', () => deny(401)], ...[0, 1, 2, 3, 4, 5].map(c => [`สี ${c}`, () => ok([J(D, '13:00', '14:00', 'งานทดสอบ', c), J(D, null, null, 'งานทดสอบ', c), J(NEXT, '13:00', null, 'งานทดสอบ', c)])])]) {
      for (const [i, family] of [...HOME, FULL].entries()) {
        const [w, h] = PHONES['393x852'][i] ?? TALL['393x852']
        const r = await phoneWith(reply).run(LOADER, family)
        const { boxes } = layoutWidget(r.widget, w, h)
        const R = relief(r.widget, w, h)
        const seen = new Map()
        const at = (x, y) => { const k = `${x.toFixed(1)},${y.toFixed(1)}`; if (!seen.has(k)) seen.set(k, colorAt(board(r.widget), x / R.kx, y / R.ky)); return seen.get(k) } // สีจริงของรูปพื้นหลัง ณ จุดนั้น
        for (const dark of [false, true, 'clear']) {
          let worst = [99, '']
          boxes.forEach((b, k) => {
            if (b.node.kind !== 'WidgetText' || b.node.drawn || b.node.textOpacity < 1) return // จางตั้งใจ: งานที่เลิกแล้ว / วันนอกเดือน
            const lead = textWidth(/^\u00a0*/.exec(b.node.text)[0], raw(b.node.font).size, raw(b.node.font).shape) // ช่องไฟหน้าเวลา: ตัวหนังสือจริงเริ่มหลังนั้น
            for (const x of [b.x + lead, b.x + b.w]) {
              const y = b.y + b.h / 2
              // แบบใส: พื้นหลังเป็นกระจกของไอโฟนบนภาพพื้นหลังของผู้ใช้ (สมมติสีกลางๆ ค่อนเข้ม)
              let bg = dark === 'clear' ? [62, 76, 98] : at(x, y)
              for (const p of boxes.slice(1, k)) {
                if (x < p.x || x > p.x + p.w || y < p.y || y > p.y + p.h) continue
                if (p.node.backgroundColor) bg = over(bg, rgba(p.node.backgroundColor, dark))
              }
              const ink = rgba(b.node.textColor, dark)
              const c = ratio(over(bg, [...ink.slice(0, 3), ink[3] * (b.node.textOpacity ?? 1)]), bg) + (/^(\d{1,2}|\+)$/.test(b.node.text) && hexOf(b.node.textColor) === '#BC480D' && dark !== 'clear' ? 0.3 : 0) // เลขวันนี้/+ : ตัวหนาใหญ่บนแผ่นนูน ใช้ส้มสดกว่าได้ (≥ 4.2)
              if (c < worst[0]) worst = [c, b.node.text]
            }
          })
          // ตัวหนังสือที่อยู่ในรูป (เลขวันที่ตัวใหญ่ ชื่อวัน) เทียบกับพื้นตรงนั้นเหมือนกัน
          for (const b of artOf(boxes)) for (const s of b.shapes.filter(x => (x.fill.alpha ?? 1) === 1)) {
            const wide = textWidth(s.text, s.font.size)
            const from = s.side === 'left' ? 0 : s.side === 'right' ? s.width - wide : (s.width - wide) / 2
            for (const k of [0, 0.5, 1]) {
              const bg = dark === 'clear' ? [62, 76, 98] : at(b.x + s.x + from + wide * k, b.y + s.y + s.font.size * 0.7)
              const c = ratio(dark === 'clear' ? [255, 255, 255] : rgba(s.fill, dark).slice(0, 3), bg)
              if (c < worst[0]) worst = [c, s.text]
            }
          }
          t.ok(worst[0] >= (dark === 'clear' ? 3.5 : 4.5), `${name} ${family} ${dark === 'clear' ? 'แบบใส' : dark ? 'มืด' : 'สว่าง'}: "${worst[1]}" คมชัดแค่ ${worst[0].toFixed(2)}`)
        }
      }
    }
  })

  // -------------------------------------------------------------------------
  t.test('เนื้อหา: วันนี้ก่อน · ที่ทำแล้วไม่นับ · ชื่อคนลงงาน · ปีไทย · ลิงก์', async () => {
    const open = async (family, jobs, o) => { const r = await run(phoneWith(() => ok(jobs), o), family, 'เนื้อหา'); return { ...r, T: texts(r.widget) } }
    let r = await open('small', MANY)
    t.eq(r.T.slice(0, 3), ['23', 'วันพุธ', 'ธ.ค. 2569'], 'เล็ก: วันที่แบบไทย')
    t.ok(!r.T.includes('งานที่ทำแล้ว') && !r.T.includes('คุยงานตกแต่งร้าน'), 'เล็ก: ไม่เอางานที่เสร็จ/เลิกไปแล้วมาบังงานที่เหลือ')
    t.eq(r.T.filter(s => /^อีก \d+ งาน$/.test(s)), ['อีก 3 งาน'], 'เล็ก: ที่เหลือของวันนี้ (6 งานเปิด โชว์ 3)')
    t.eq(r.url, `${BASE}/day?d=${D}${HASH}`, 'แตะ = วันนี้')

    r = await open('medium', FEW)
    t.ok(r.T.includes('13:30–15:00') && r.T.includes('ถ่ายคลิปรีวิวชุดใหม่') && r.T.includes('มะลิ') && r.T.includes('ต้นกล้า'), 'กลาง: เวลา ชื่องาน ชื่อคนทั้งสอง')
    r = await open('medium', MANY)
    t.ok(['ทั้งวัน', '08:00', '13:30', '16:00', '19:00', '21:30'].every(s => r.T.some(x => x.trim() === s)) && !r.T.some(s => s.startsWith('อีก ')), 'กลาง: 6 งานเห็นครบ (บรรทัดเดียว)')
    t.ok(childUrls(r.widget).includes(`${BASE}/day?d=${D}&add=1${HASH}`), 'กลาง: ปุ่มเพิ่มงาน')
    r = await open('medium', STATES['วันนี้เสร็จครบ'])
    t.ok(r.T.includes('วันนี้เสร็จครบแล้ว') && r.T.includes('พรุ่งนี้ พฤ. 24 ธ.ค.') && r.T.includes('20:00–01:00'), 'กลาง: เสร็จครบ → บอก แล้วโชว์วันถัดไป')
    t.ok(childUrls(r.widget).includes(`${BASE}/day?d=${NEXT}${HASH}`), 'กลาง: แตะงานพรุ่งนี้ = เปิดวันนั้น')
    r = await open('medium', [])
    t.ok(r.T.includes('วันนี้ไม่มีงาน') && r.T.includes('ยังไม่มีงานข้างหน้า'), 'กลาง: ไม่มีงาน')
    r = await open('medium', STATES['ไม่มีชื่อคน (ยังไม่รัน fix-35)'])
    t.ok(!r.T.some(s => /null|undefined|มะลิ/.test(s)), 'ไม่มีชื่อคน = ไม่โชว์อะไรแทน')
    r = await open('small', STATES['วันนี้ 1 งาน'])
    t.ok(r.T.includes('พรุ่งนี้ มี 3 งาน'), 'เล็ก: วันนี้งานเดียว → ต่อด้วยพรุ่งนี้พร้อมจำนวน')

    r = await open('large', MANY)
    t.ok(r.T.some(s => s.trim() === 'ธันวาคม 2569') && r.T.includes('↻ 10:40') && r.T.includes('วันนี้ พ. 23 ธ.ค. มี 6 งาน') && MANY.filter(j => j.day === D && !j.done).every(j => r.T.some(s => s.startsWith(j.title))), 'ใหญ่: หัวเดือน + จำนวนงาน + เห็นครบ 6 งาน')
    r = await open('large', FEW)
    const days = childUrls(r.widget).filter(u => !u.includes('add=1')).map(u => new URL(u).searchParams.get('d'))
    t.eq([days.slice(0, 35)[0], days[34], new Set(days.slice(0, 35)).size], ['2026-11-29', '2027-01-02', 35], 'ใหญ่: แตะได้ทุกวันในตาราง 5 สัปดาห์ เริ่มวันอาทิตย์')
    const cell = nodes(r.widget).find(n => n.kind === 'WidgetStack' && n.url === `${BASE}/day?d=${D}${HASH}` )
    const drawn = c => raw(c.backgroundImage)?.shapes ?? []
    t.ok(faceOf(cell) && drawn(cell)[0].width > 30 && Math.abs(drawn(cell)[0].height - raw(cell.size).height) <= 2, 'ใหญ่: วันนี้มีแผ่นในช่องเอง (ไอคอนแบบใสยังเห็น)')
    const dots = u => drawn(nodes(r.widget).find(n => n.kind === 'WidgetStack' && n.url === `${BASE}/day?d=${u}${HASH}`)).filter(x => x.width === x.height).length
    t.eq([dots(D), dots(NEXT), dots('2026-12-31'), dots('2026-12-30')], [2, 2, 1, 0], 'ใหญ่: จุดสี')
    const busy = nodes((await open('large', MANY)).widget).find(n => n.kind === 'WidgetStack' && n.url === `${BASE}/day?d=${D}${HASH}`)
    t.eq(drawn(busy).filter(x => x.width === x.height).length, 3, 'ใหญ่: จุดสีสูงสุด 3 แม้มี 7 งาน')
    for (const n of nodes(r.widget)) {
      if (n.kind === 'ListWidget') continue
      const img = raw(n.backgroundImage ?? n.image)
      if (img && n !== r.widget.children[0]) t.ok(!img.opaque && img.scale === 3 && n.kind !== 'WidgetImage' && (img.shapes.length > 6 ? img.width <= 360 && img.height <= 110 : img.width <= 130 && img.height <= 72), 'รูปพื้นใส คมตามจอ และเล็ก (ไม่กินหน่วยความจำ)')
    }
    r = await open('large', [J(NEXT, '09:00', null, 'ส่งของ')])
    t.ok(nodes(r.widget).some(n => n.url === `${BASE}/day?d=${D}${HASH}` && faceOf(n)), 'วันนี้ไม่มีงาน: ยังนูน')

    // สูงเต็มจอ: เนื้อหาเต็มพื้นที่ (เคยลอยอยู่กลางจอ หัวท้ายว่าง) · มีสถานที่ · ลิงก์ครบเหมือนขนาดใหญ่
    for (const [name, jobs] of Object.entries(STATES)) {
      for (const key of Object.keys(TALL)) {
        const [width, height] = key.split('x').map(Number)
        const [w, h] = TALL[key]
        r = await open(FULL, jobs, { screen: { width, height } })
        const { boxes } = layoutWidget(r.widget, w, h)
        const inner = boxes.slice(1).filter(b => b.node.kind !== 'WidgetSpacer')
        const top = Math.min(...inner.map(b => b.y))
        const bottom = h - Math.max(...inner.map(b => b.y + b.h))
        t.ok(top <= 24 && bottom <= 60, `สูงเต็มจอ ${name} ${key}: ว่างหัว ${top.toFixed(0)} ท้าย ${bottom.toFixed(0)}`)
      }
    }
    r = await open(FULL, FEW.map(j => ({ ...j, place: 'ร้านดอกไม้' })))
    t.ok(['ร้านดอกไม้', '13:30–15:00', 'มะลิ'].every(x => r.T.some(s => s.trim().split(' · ').includes(x))) && childUrls(r.widget).includes(`${BASE}/day?d=${D}&add=1${HASH}`), 'สูงเต็มจอ: เวลา สถานที่ คนลงงาน ปุ่มเพิ่มงาน')
    t.eq(new Set(childUrls(r.widget).filter(u => !u.includes('add=1'))).size, 35, 'สูงเต็มจอ: แตะได้ทุกวัน')

    // หน่วยความจำของ widget มีจำกัด: ชิ้นส่วนต้องไม่บานปลาย (24/12/2569 ขนาดใหญ่พิเศษ 525 ชิ้น = ช่องว่างเปล่าบนเครื่องจริง)
    const DAILY = Array.from({ length: 80 }, (_, i) => J(new Date(Date.UTC(2026, 10, 29) + (i % 55) * 86400000).toISOString().slice(0, 10), '05:30', null, LONG, i % 6, 'b.oncloud', { place: 'โรงแรมสมมุติ' }))
    for (const [family, most] of [['small', 70], ['medium', 90], ['large', 156], [FULL, 156]]) {
      for (let n = 0; n <= 80; n += 4) {
        const x = await open(family, DAILY.slice(0, n).concat(DAILY.slice(0, 18), DAILY.slice(0, 18)))
        const size = nodes(x.widget).length
        t.ok(size <= most, `${family} งาน ${n + 36}: ${size} ชิ้น (ไม่เกิน ${most})`)
      }
    }
    r = await open('large', DAILY)
    t.eq([dots('2026-12-28'), nodes(nodes(r.widget).find(n => n.url === `${BASE}/day?d=2026-12-28${HASH}`)).length], [1, 2], 'เดือนงานแน่น: ยังเป็นจุดสี วันละ 2 ชิ้นเท่าเดิม')

    // เดือน 6 สัปดาห์
    for (const key of Object.keys(TALL)) {
      const [width, height] = key.split('x').map(Number)
      r = await open(FULL, MANY.map(j => ({ ...j, day: '2026-08-03' })), { now: Date.UTC(2026, 7, 3, 1), screen: { width, height } })
      t.eq(layoutWidget(r.widget, ...TALL[key]).issues, [], `สูงเต็มจอ 6 แถว ${key}`)
    }
    r = await open('large', [J('2026-08-03', '10:00', null, 'นัดลูกค้า')], { now: Date.UTC(2026, 7, 3, 1) })
    t.eq(childUrls(r.widget).filter(u => !u.includes('add=1')).slice(0, 42).map(u => new URL(u).searchParams.get('d')).at(-1), '2026-09-05', 'สิงหาคม 2569 = 6 แถว')

    // หน้าจอล็อก
    t.eq((await open('accessoryInline', MANY)).T, ['ทั้งวัน จัดหน้าร้าน'], 'บรรทัดเดียว')
    t.eq((await open('accessoryInline', [J(NEXT, '09:00', null, 'ส่งของ')])).T, ['พรุ่งนี้ 09:00 ส่งของ'], 'บรรทัดเดียว: งานพรุ่งนี้')
    t.eq((await open('accessoryCircular', MANY)).T, ['6', 'งาน'], 'วงกลม: งานที่เหลือวันนี้')
    t.eq((await open('accessoryRectangular', MANY.filter(j => j.start))).T, ['13:30', 'ถ่ายคลิปรีวิวชุดใหม่', 'มะลิ · อีก 3 งานวันนี้'], 'สี่เหลี่ยม: งานถัดไป')

    // ข้อมูลเพี้ยนจากเซิร์ฟเวอร์ไม่ทำให้พัง
    r = await open('medium', [null, 5, { day: 'x' }, J(D, '12:00', '13:00', 'ปกติ'), { day: D, title: null, color: 99, start: 5 }, J(D, '14:00', null, '  a\n b ', 2)])
    t.ok(r.T.includes('ปกติ') && r.T.includes('a b'), 'ข้ามแถวเพี้ยน + ตัดขึ้นบรรทัดใหม่')

    // กดรันในแอป: เห็นตัวอย่าง ใช้ข้อมูลจริง
    r = await open(null, MANY)
    t.eq([r.presented, r.T.includes('ถ่ายคลิปรีวิวชุดใหม่')], ['medium', true], 'รันในแอป = ตัวอย่างขนาดกลาง')
  })

  // -------------------------------------------------------------------------
  t.test('คำขอ: กุญแจอยู่ในหัว Authorization เท่านั้น ไม่ออกหน้าจอ', async () => {
    for (const family of HOME) {
      const r = await run(phoneWith(() => ok(MANY)), family, 'คำขอ')
      t.eq(r.requests.map(q => [q.method, q.url, q.headers]), [['GET', `${BASE}/widget/agenda.js`, {}], ['GET', `${BASE}/api/day/widget`, { Authorization: `Bearer ${KEY}` }]], 'ขอ 2 อย่าง กุญแจไปกับงานเท่านั้น')
      t.ok(r.requests.every(q => q.timeout <= 10), 'รอไม่เกิน 10 วินาที')
      t.ok(!texts(r.widget).join(' ').includes(KEY.slice(2, 20)), 'กุญแจไม่อยู่บนจอ')
      for (const u of [r.url, ...childUrls(r.widget)]) {
        const x = new URL(u)
        t.eq([x.origin + x.pathname, x.hash, x.search.includes(KEY.slice(2, 20))], [`${BASE}/day`, HASH, false], 'ลิงก์: กุญแจอยู่หลัง # เท่านั้น (ไม่ถูกส่งไปกับคำขอ)')
      }
    }
    const phone = phoneWith(() => ok(MANY))
    await run(phone, 'small', 'ไฟล์')
    t.ok(![...phone.files].flat().join('').includes(KEY), 'กุญแจไม่ถูกเขียนลงไฟล์')
  })

  t.test('เน็ตหลุด: โชว์งานชุดล่าสุดพร้อมบอกเวลา · ไม่เคยได้งาน = บอกว่าดึงไม่ได้ (ไม่ใช่ "ไม่มีงาน")', async () => {
    for (const [down, why] of [[offline, 'ไม่มีเน็ต'], [() => deny(503), '503'], [() => HTML(502), '502'], [() => HTML(200), 'หน้าเว็บอื่น 200'], [() => HTML(401), '401 ของโฮสต์'], [() => HTML(403), '403 ของโฮสต์'], [() => deny(429), '429'], [() => ({ status: 200, body: '{"ok":true}' }), 'ตอบไม่ครบ']]) {
      const phone = phoneWith(() => ok(MANY))
      await run(phone, 'medium', why)
      phone.now = NOW + 2 * HOUR
      phone.server = server(down)
      let r = await run(phone, 'medium', why)
      let T = texts(r.widget)
      t.ok(T.includes('ถ่ายคลิปรีวิวชุดใหม่') && T.includes('ข้อมูลเมื่อ 10:40'), `${why}: ยังเห็นงาน + เวลาของข้อมูล`)
      for (const f of HOME) t.ok(texts((await run(phone, f, why)).widget).some(s => /^(ธ\.ค\. 2569 · )?(ข้อมูล)?เมื่อ 10:40$/.test(s)), `${why} ${f}: บอกเวลาของข้อมูล`)
      phone.now = NOW + 26 * HOUR // ข้ามวัน: ใช้ชุดเดิมต่อ แต่เป็นงานของวันใหม่ + บอกวันที่ของข้อมูล
      T = texts((await run(phone, 'medium', why)).widget)
      t.ok(T.includes('งานเลี้ยงคริสต์มาส') && T.includes('ข้อมูลเมื่อ 23 ธ.ค. 10:40') && !T.includes('ถ่ายคลิปรีวิวชุดใหม่'), `${why}: วันถัดมา`)
      phone.now = NOW + 60 * 24 * HOUR // เกินช่วงที่จำไว้
      T = texts((await run(phone, 'medium', why)).widget)
      t.ok(T.includes('ดึงงานไม่ได้') && !T.some(s => /ไม่มีงาน/.test(s)), `${why}: ชุดที่จำไว้เก่าเกิน = ไม่บอกว่าไม่มีงาน`)

      r = await run(phoneWith(down), 'small', why)
      T = texts(r.widget)
      t.ok(T.includes('ดึงงานไม่ได้') && !T.some(s => /ไม่มีงาน|ถูกยกเลิก/.test(s)), `${why}: ไม่เคยได้งาน`)
    }
    const phone = phoneWith(() => ok(MANY))
    await run(phone, 'medium', 'ไฟล์เสีย')
    for (const k of phone.files.keys()) if (k.includes('jobs')) phone.files.set(k, '{"at":')
    phone.server = server(offline)
    t.ok(texts((await run(phone, 'medium', 'ไฟล์เสีย')).widget).includes('ดึงงานไม่ได้'), 'ไฟล์ที่จำไว้เสีย')
    // มี "ข้อมูลเมื่อ …" เพิ่มในหัว/ท้าย: ชื่อเดือนและจำนวนงานยังอ่านครบ ไม่ล้น งานยังครบ
    for (const key of Object.keys(PHONES).filter(k => k !== '320x568')) {
      const [width, height] = key.split('x').map(Number)
      for (const [i, family] of [...HOME, FULL].entries()) {
        const old = phoneWith(() => ok([...MANY, ...MANY.map(j => ({ ...j, title: `${j.title} 2` }))]), { screen: { width, height } })
        await run(old, family, 'ชุดล่าสุด')
        old.server = server(offline)
        const r = await run(old, family, 'เน็ตหลุด')
        const { issues, cut } = layoutWidget(r.widget, ...(PHONES[key][i] ?? TALL[key]))
        t.eq([issues, cut.filter(s => !MANY.some(j => s.startsWith(j.title)))], [[], []], `เน็ตหลุด ${family} ${key}: ลงพอดี`)
        if (family === FULL) t.eq(MANY.filter(j => j.day === D && !j.done).every(j => texts(r.widget).some(s => s.startsWith(j.title)) && texts(r.widget).some(s => s.startsWith(`${j.title} 2`))), true, `เน็ตหลุด ${key}: 12 งานครบ`)
      }
    }
    const full = phoneWith(() => ok(MANY)); full.readOnly = true
    t.ok(texts((await run(full, 'medium', 'เครื่องเต็ม')).widget).includes('ถ่ายคลิปรีวิวชุดใหม่'), 'เขียนไฟล์ไม่ได้ก็ยังเห็นงาน')
  })

  t.test('ถูกยกเลิก/หมดสิทธิ์: เลิกโชว์งาน ลบชุดที่จำไว้ · แตะแล้วหน้าเว็บบอกเหตุและวิธีสร้างโค้ดใหม่', async () => {
    for (const [status, title, url] of [[401, 'โค้ดถูกยกเลิก', `${BASE}/day?d=${D}&off=1${HASH}`], [403, 'ไม่มีสิทธิ์ใช้', `${BASE}/day?d=${D}${HASH}`]]) {
      const phone = phoneWith(() => ok(MANY))
      await run(phone, 'medium', String(status))
      phone.server = server(() => deny(status))
      for (const f of HOME) {
        const r = await run(phone, f, String(status))
        t.ok(texts(r.widget).includes(title) && !texts(r.widget).some(s => MANY.some(j => j.title === s)), `${status} ${f}: บอกเหตุ ไม่เหลืองาน`)
        t.eq([r.url, childUrls(r.widget)], [url, []], `${status} ${f}: ลิงก์`)
      }
      t.eq([...phone.files.keys()].filter(k => k.includes('jobs')), [], `${status}: ลบงานที่จำไว้`)
      phone.server = server(offline)
      t.ok(texts((await run(phone, 'medium', 'หลังยกเลิก')).widget).includes('ดึงงานไม่ได้'), `${status}: เน็ตหลุดต่อก็ไม่โชว์งานเก่า`)
    }
  })

  // -------------------------------------------------------------------------
  t.test('เที่ยงคืนไทย: วันเปลี่ยนตามเวลาไทยไม่ว่าไอโฟนตั้งเวลาไหน · ขอวาดใหม่หลังเที่ยงคืน', async () => {
    // ตัวจำลองห้ามอ่านเวลาตามเครื่องทั้งหมดอยู่แล้ว (violations) → เหลือแค่เวลาไทยถูกไหม
    const before = Date.UTC(2026, 11, 23, 16, 59, 30) // 23:59:30
    const after = Date.UTC(2026, 11, 23, 17, 0, 30) // 00:00:30 ของวันที่ 24
    for (const family of HOME) {
      let r = await run(phoneWith(() => ok(MANY), { now: before }), family, 'ก่อนเที่ยงคืน')
      t.eq([r.url, r.widget.refreshAfterDate.getTime()], [`${BASE}/day?d=${D}${HASH}`, Date.UTC(2026, 11, 23, 17, 0, 20)], `${family} ก่อนเที่ยงคืน: วาดใหม่ทันทีที่ขึ้นวันใหม่`)
      r = await run(phoneWith(() => ok(MANY), { now: after }), family, 'หลังเที่ยงคืน')
      t.eq([r.url, r.widget.refreshAfterDate.getTime()], [`${BASE}/day?d=${NEXT}${HASH}`, after + 15 * 60000], `${family} หลังเที่ยงคืน: วันใหม่ แล้วทุก 15 นาที`)
      if (family !== 'large') t.eq(texts(r.widget).includes('24'), true, `${family} เลขวันที่ใหม่`)
    }
    const r = await run(phoneWith(offline), 'small', 'ต่อไม่ได้')
    t.eq(r.widget.refreshAfterDate.getTime(), NOW + 5 * 60000, 'ต่อไม่ได้: ลองใหม่เร็วขึ้น')
    const ny = await run(phoneWith(() => ok([]), { now: Date.UTC(2026, 11, 31, 17, 5) }), 'medium', 'ปีใหม่')
    t.ok(texts(ny.widget).includes('ม.ค. 2570') && texts(ny.widget).includes('วันศุกร์'), 'ขึ้นปีใหม่ไทย')
  })

  // -------------------------------------------------------------------------
  t.test('หลังตรวจซ้ำ 28/12: วันถัดไปเห็นชื่อเต็ม · จุดของงานที่ค้างมาก่อน · แตะได้ทั้งปุ่ม · เงาไม่เลื่อนในขนาดที่ยังไม่เคยวัด', async () => {
    const screen = { width: 440, height: 956 }
    const on = (jobs, now = NOW) => createPhone({ now, screen, server: server(() => ok(jobs)) })
    const [w, h] = TALL['440x956']
    const LONG = 'คุณเอ & คุณบี · พิธีเช้าและงานเลี้ยง'
    const wed = J('2026-12-26', '05:30', '21:00', LONG, 3, 'b.oncloud', { place: 'โรงแรมริมน้ำ' })

    // วันถัดไปที่บรรทัดเดียวไม่พอ: ชื่องาน สถานที่ คน ครบทุกแบบ
    for (const n of [1, 3, 5]) {
      const r = await run(on([...Array.from({ length: n }, (_, i) => J(D, `2${i % 4}:00`, null, `งานสั้น ${i + 1}`)), wed]), FULL, `วันนี้ ${n} งาน`)
      t.eq(layoutWidget(r.widget, w, h).cut, [], `วันนี้ ${n} งาน: ชื่องานวันถัดไปไม่ถูกตัด`)
      if (n < 5) t.ok(texts(r.widget).includes(LONG) && ['b.oncloud', 'โรงแรมริมน้ำ'].every(x => texts(r.widget).some(s => s.includes(x))), `วันนี้ ${n} งาน: วันถัดไปครบทั้งชื่อ สถานที่ คน`)
    }

    // จุดสี: งานที่ยังไม่เสร็จต้องได้จุดก่อน
    const dotsOf = (r, day) => (raw(nodes(r.widget).find(n => n.kind === 'WidgetStack' && n.url === `${BASE}/day?d=${day}${HASH}`)?.backgroundImage)?.shapes ?? []).filter(x => x.width === x.height).map(x => rgba(x.fill, false)[3])
    t.eq(dotsOf(await run(on([...['09:00', '10:00', '11:00'].map(s => J(D, s, null, 'เสร็จแล้ว', 0, 'มะลิ', { done: true })), J(D, '16:00', null, 'ยังค้าง')]), FULL, 'เสร็จ 3 ค้าง 1'), D), [1, 0.4, 0.4], 'เห็นว่ายังมีงานค้าง')

    // สีอยู่ในรูปพื้นหลัง: ปุ่มและแถวงานต้องมีพื้นของตัวเอง ไม่งั้นแตะตรงที่ว่างไม่ติด
    const r = await run(on([J(D, '20:00', null, 'วันนี้'), wed]), FULL, 'พื้นที่แตะ')
    const taps = nodes(r.widget).filter(n => n.kind === 'WidgetStack' && (n.action || (n.url && (texts(n).length > 1 || texts(n)[0] === '+'))))
    t.ok(taps.length >= 5 && taps.every(n => n.backgroundColor || n.backgroundImage), `แตะได้ทั้งกล่อง ${taps.filter(n => !n.backgroundColor).map(n => texts(n)[0])}`)

    // ขนาดจริงใหญ่กว่าที่คิด: รูปกับตัวหนังสืออยู่ในกรอบเดียวกัน จึงไม่เลื่อนจากกัน ; สูงเต็มจอ 440×956 (วัดจากเครื่องจริงแล้ว) ไม่ต้องมีกรอบ
    t.ok(!!r.widget.backgroundImage, 'ขนาดที่วัดแล้ว: รูปอยู่ที่ widget')
    for (const [family, W, H] of [['small', 170, 170], ['medium', 378, 170], ['large', 378, 382]]) {
      const { widget } = await run(on(MANY), family, family)
      const inner = widget.children[0]
      t.ok(!widget.backgroundImage && widget.children.length === 1 && raw(inner.size).width === W && raw(inner.size).height === H && raw(inner.backgroundImage).width / raw(inner.backgroundImage).height - W / H < 0.01, `${family}: อยู่ในกรอบ ${W}×${H}`)
      t.eq(layoutWidget(widget, W + (family === 'small' ? 7 : 0), H + 12).issues, [], `${family}: ขนาดจริงใหญ่กว่าก็ลงพอดี`)
    }
  })

  t.test('เน็ตหลุด: ขนาดใหญ่ยังบอกเดือน · สูงเต็มจอยังบอกวันที่และอายุข้อมูล', async () => {
    const phone = createPhone({ now: NOW, screen: { width: 440, height: 956 }, server: server(() => ok(MANY)) })
    await run(phone, FULL, 'รอบแรก'); await run(phone, 'large', 'รอบแรก')
    phone.now += 40 * 60000
    phone.server = offline
    t.ok(texts((await run(phone, 'large', 'ใหญ่ เน็ตหลุด')).widget).some(s => /^ธ\.ค\. 2569 · .*เมื่อ \d\d:\d\d$/.test(s)), 'ขนาดใหญ่: บอกเดือนด้วย')
    for (const jobs of [MANY, []]) {
      const p = createPhone({ now: NOW, screen: { width: 440, height: 956 }, server: server(() => ok(jobs)) })
      await run(p, FULL, 'รอบแรก')
      p.now += 40 * 60000
      p.server = offline
      const r = await run(p, FULL, 'เน็ตหลุด')
      t.ok(nodes(r.widget).some(n => raw(n.backgroundImage)?.shapes?.[0]?.text === '23') && texts(r.widget).includes('ข้อมูลเมื่อ 10:40') && texts(r.widget).includes('ลองใหม่ ↻'), `สูงเต็มจอ ${jobs.length} งาน: วันที่ + อายุข้อมูล + ลองใหม่`)
    }
  })

  t.test('ตัวโหลด: ได้โค้ดใหม่ภายใน 2 รอบ · โค้ดใหม่พัง/โหลดไม่ได้ = ใช้ชุดเดิม · ไม่มีอะไรเลย = บอกวิธีแก้', async () => {
    let asked = 0
    let code = () => { asked++; return { status: 200, body: CODE } }
    const phone = createPhone({ now: NOW, server: (u, q) => server(() => ok(MANY), () => code())(u, q) })
    const good = r => texts(r.widget).includes('ถ่ายคลิปรีวิวชุดใหม่')
    await run(phone, 'medium', 'ครั้งแรก')
    phone.now = NOW + 0.25 * HOUR
    await run(phone, 'medium', 'รอบที่ 2')
    t.eq(asked, 1, 'รอบที่ 2 ใช้ชุดที่จำไว้ก่อน')
    phone.now = NOW + 0.5 * HOUR
    await run(phone, 'medium', 'รอบที่ 3')
    t.eq(asked, 2, 'รอบที่ 3 โหลดใหม่ แม้ยังไม่ครบ 1 ชม. และไม่ได้กดรันในแอป')
    phone.now = NOW + 1.6 * HOUR
    await run(phone, 'medium', 'เกิน 1 ชม.')
    t.eq(asked, 3, 'เกิน 1 ชม. โหลดใหม่')
    asked = 2
    const at = f => JSON.parse(phone.files.get([...phone.files.keys()].find(k => k.endsWith(`code-${f}.json`)))).at
    await run(phone, 'small', 'อีกขนาด'); asked = 2
    t.ok(at('small') > 0 && at('medium') > 0, 'เพิ่งโหลด')
    await run(phone, 'medium', 'ใช้ชุดที่จำไว้')
    t.ok(phone.now - at('medium') === 46 * 60000 && at('small') > phone.now - 60000, 'บน widget แตะเฉพาะไฟล์ของขนาดตัวเอง')
    await run(phone, null, 'ในแอป'); await run(phone, null, 'ในแอป')
    t.eq(asked, 4, 'กดรันในแอป = โหลดใหม่เสมอ')
    await run(phone, 'medium', 'หลังกดรันในแอป')
    t.eq(asked, 5, 'กดรันในแอปแล้ว widget มาเอาโค้ดใหม่รอบถัดไปเลย ไม่ต้องรอครบ 1 ชม.')
    await run(phone, null, 'ในแอป')
    phone.server = server(() => ok(MANY), offline)
    t.ok(good(await run(phone, 'medium', 'หลังกดรันในแอป โหลดโค้ดไม่ได้')), 'กดรันในแอปแล้วเน็ตหลุด: ยังวาดจากโค้ดชุดเดิม')
    phone.server = (u, q) => server(() => ok(MANY), () => code())(u, q)
    phone.readOnly = true
    t.ok(good(await run(phone, null, 'ในแอป เครื่องเต็ม')), 'เขียนไฟล์ไม่ได้ก็ยังเปิดในแอปได้')
    phone.readOnly = false
    await run(phone, 'medium', 'กลับมาปกติ')
    asked = 4
    phone.now = NOW - 48 * HOUR // นาฬิกาเครื่องถอยหลัง
    await run(phone, 'medium', 'นาฬิกาถอย')
    t.eq(asked, 5, 'นาฬิกาถอยหลัง = โหลดใหม่ ไม่ค้างชุดเก่า')

    phone.now = NOW + 2 * HOUR // เวลาในชุดนี้ต้องอยู่ก่อน 13:30 จึงยังเห็นงานที่ใช้ตรวจ
    for (const [body, why, status = 200] of [
      ['(async (KEY, BASE) => { throw new Error("พัง") })', 'โยน error'], ['(async () => {', 'ไวยากรณ์พัง'], ['<!doctype html><p>x', 'ได้หน้าเว็บแทน'], ['', 'ว่าง'], ['(async () => null)', 'ไม่คืน widget'],
      ['(async () => { new ListWidget().addButton("x") })', 'ใช้คำสั่งที่ไม่มีจริง'], [CODE, 'เซิร์ฟเวอร์ 500', 500],
    ]) {
      phone.now += 7 * 24 * HOUR
      phone.server = server(() => ok(MANY.map(j => ({ ...j, day: new Date(phone.now + 7 * HOUR).toISOString().slice(0, 10), start: '23:00', end: null }))), () => ({ status, body }))
      const r = await phone.run(LOADER, 'medium')
      t.eq([r.error, r.completed, texts(r.widget).includes('พ.') || texts(r.widget).some(s => s.startsWith('วัน'))], [null, true, true], `${why} → ใช้โค้ดชุดเดิม`)
      t.ok(texts(r.widget).some(s => s.startsWith('จัดหน้าร้าน')), `${why} → เห็นงาน`)
    }
    phone.server = offline
    phone.now = NOW
    t.ok(texts((await run(phone, 'medium', 'ไม่มีเน็ตเลย')).widget).includes('วันพุธ'), 'ไม่มีเน็ต: ยังวาดจากชุดที่จำไว้')

    // เครื่องใหม่ที่โหลดอะไรไม่ได้เลย
    for (const family of [...HOME, 'accessoryRectangular', null]) {
      const r = await run(createPhone({ now: NOW, server: offline }), family, 'เครื่องใหม่ไม่มีเน็ต')
      t.ok(texts(r.widget)[1]?.includes('ตรวจอินเทอร์เน็ต') && r.url === `${BASE}/day${HASH}`, 'บอกวิธีแก้')
      t.eq([r.widget.refreshAfterDate.getTime(), texts(r.widget).length], [NOW + 5 * 60000, family === null ? 3 : 2], 'ลองใหม่เอง · รายละเอียดทางเทคนิคเฉพาะในแอป')
      if (HOME.includes(family)) t.eq(layoutWidget({ ...r.widget, padding: [16, 16, 16, 16] }, ...PHONES['320x568'][HOME.indexOf(family)]).issues, [], 'อ่านได้ครบ')
    }
    t.ok(good(await run(phoneWith(() => ok(MANY)), 'medium', 'ปกติ')), 'เครื่องปกติ')
    // ขนาดหนึ่งพัง ไม่ลากอีกขนาดพังไปด้วย
    const p2 = phoneWith(() => ok(MANY))
    await run(p2, 'small', 'แยกขนาด'); await run(p2, 'large', 'แยกขนาด')
    t.eq([...p2.files.keys()].filter(k => k.includes('code')).length, 2, 'จำโค้ดแยกตามขนาด')
  })

  t.test('ปุ่ม ↻: ดึงงานล่าสุดแล้ววาดใหม่ทันที · เห็น ✓ + เวลา ว่ากดติด · ไม่ถามเซิร์ฟเวอร์ซ้ำ · แอปรุ่นเก่า/แบบสำรองไม่มีปุ่ม', async () => {
    const button = r => nodes(r.widget).filter(n => n.action?.id === 'refresh')
    const at = ms => new Date(ms + 7 * HOUR).toISOString().slice(11, 19)
    /** แตะ = รันเพราะปุ่ม 1 รอบ (ดึงงานจริง) + วาดใหม่ */
    const tapOn = async (phone, family, why) => {
      phone.action = { id: 'refresh' }
      await run(phone, family, `${why} (รอบปุ่ม)`)
      phone.action = null
      phone.now += 1500
      return run(phone, family, `${why} (รอบวาด)`)
    }
    const screens = [...Object.keys(PHONES).flatMap(k => [[FULL, k, TALL[k]], ['large', k, PHONES[k][2]]]), ...Object.keys(PADS).flatMap(k => [['large', k, PADS[k][2]], ['extraLarge', k, PADS[k][3]]])]
    // ทุกจอ × ทุกเดือน (ชื่อเดือนยาวต่างกัน): ก่อนแตะ / แตะแล้วได้ / แตะแล้วต่อไม่ได้ — ข้อความหัวไม่ถูกตัด ปุ่มกดง่าย
    const bad = []
    for (const [family, key, size] of screens) {
      const [width, height] = key.split('x').map(Number)
      for (let m = 1; m <= 12; m++) {
        const now = Date.UTC(2027, m - 1, 15, 15, 40, 7) // 22:40:07
        const day = `2027-${String(m).padStart(2, '0')}-15`
        const good = server(() => ok([J(day, '23:00', null, 'งาน')], { from: '2026-11-29', to: '2028-01-22' }))
        const phone = createPhone({ now, screen: { width, height }, server: good })
        const first = await phone.run(LOADER, family)
        const done = await tapOn(phone, family, `${family} ${key}`)
        phone.now += 60000
        phone.server = offline
        const fail = await tapOn(phone, family, `${family} ${key}`)
        for (const [r, label, note] of [[first, '↻ 22:40', ''], [done, width < 350 ? '✓ 22:40' : '✓ 22:40:07', ''], [fail, /↻$/, width < 350 || width >= 700 ? 'ดึงไม่ได้' : `ดึงไม่ได้ ${at(phone.now - 1500)}`]]) {
          const [b, ...more] = button(r)
          const L = layoutWidget(r.widget, ...size)
          const box = L.boxes.find(x => x.node === b) ?? L.boxes.find(x => x.n === b)
          const said = b && texts(b).join()
          if (!b || more.length || b.url || b.action.id !== 'refresh' || !(label instanceof RegExp ? label.test(said) : said === label) || (note && !texts(r.widget).some(s => s === note || s.endsWith(` · ${note}`))) || L.cut.length || L.issues.length) bad.push(`${family} ${key} เดือน ${m}: ${said} ตัด ${L.cut} ${L.issues}`)
          if (box && (box.w < 60 || box.h < 28)) bad.push(`${family} ${key} เดือน ${m}: ปุ่มเล็ก ${box.w}×${box.h}`)
        }
      }
      const old = createPhone({ now: NOW, screen: { width, height }, server: server(() => ok(MANY)) })
      old.old = true
      const r = await run(old, family, 'แอปรุ่นเก่า')
      if (button(r).length || !(family === FULL ? nodes(r.widget).some(n => /^(ธันวาคม|ธ\.ค\.)/.test(raw(n.backgroundImage)?.shapes?.[2]?.text ?? '')) : texts(r.widget).includes('ธันวาคม 2569'))) bad.push(`${family} ${key}: แอปก่อน 1.8 ต้องเป็นชื่อเดือนเฉยๆ`)
    }
    t.eq(bad.slice(0, 12), [], `ทุกจอ ทุกเดือน (${bad.length} ผิด)`)
    for (const param of ['1', '2', '5']) t.eq(button(await run(phoneWith(() => ok(MANY), { param }), FULL, `แบบ ${param}`)), [], `แบบสำรอง ${param} ไม่หนักขึ้น`)
    for (const family of ['small', 'medium', ...Object.keys(ACCESSORY)]) t.eq(button(await run(phoneWith(() => ok(MANY)), family, 'ไม่มีที่')), [], `${family} ไม่มีปุ่ม`)

    let list = [J(D, '20:00', null, 'งานแรก')]
    const asked = { jobs: 0, code: 0 }
    const phone = createPhone({ now: NOW, screen: { width: 440, height: 956 }, server: server(() => { asked.jobs++; return ok(list) }, () => { asked.code++; return { status: 200, body: CODE } }) })
    const has = (r, title) => texts(r.widget).some(s => s.startsWith(title))
    const before = await run(phone, FULL, 'ก่อนเพิ่มงาน')
    list = [...list, J(D, '21:00', null, 'เพิ่งเพิ่ม')]
    Object.assign(asked, { jobs: 0, code: 0 })
    phone.now += 60000
    const after = await tapOn(phone, FULL, 'เพิ่มงานแล้วแตะ')
    t.ok(has(after, 'เพิ่งเพิ่ม'), 'เห็นงานที่เพิ่งเพิ่ม')
    t.ok(asked.jobs === 1 && asked.code === 0, `ถามงาน ${asked.jobs} ครั้ง โหลดโค้ด ${asked.code} ครั้ง`)
    const paint = r => hexOf(nodes(button(r)[0]).find(n => n.text).textColor)
    t.ok(paint(before) !== paint(after), 'แตะแล้วสีตัวหนังสือบนปุ่มเปลี่ยน')
    // ไอโฟนวาดซ้ำทันที / widget อีกขนาดวาดด้วย: ✓ ยังอยู่ ไม่ถามซ้ำ
    phone.now += 1000
    await run(phone, 'medium', 'อีกขนาดวาดพร้อมกัน')
    const twice = await run(phone, FULL, 'วาดซ้ำ')
    t.ok(texts(button(twice)[0])[0] === texts(button(after)[0])[0] && asked.jobs === 1, 'วาดซ้ำ: ✓ เวลาเดิม')
    // แตะอีกครั้งทันที = ดึงใหม่จริง และเวลาบนปุ่มเปลี่ยน
    list = [J(D, '22:00', null, 'แก้แล้ว')]
    const again = await tapOn(phone, FULL, 'แตะซ้ำ')
    t.ok(has(again, 'แก้แล้ว') && !has(again, 'เพิ่งเพิ่ม') && asked.jobs === 2 && texts(button(again)[0])[0] !== texts(button(after)[0])[0], 'แตะซ้ำ: ดึงใหม่ เวลาเปลี่ยน')
    // พ้น 15 วิ / นาฬิกาถอย = รอบปกติ: ดึงใหม่ ปุ่มกลับเป็น ↻
    for (const gap of [60000, -HOUR]) {
      phone.action = { id: 'refresh' }; await run(phone, FULL, 'รอบปุ่ม'); phone.action = null
      list = [J(D, '22:30', null, `หลัง ${gap}`)]
      phone.now += gap
      const r = await run(phone, FULL, 'รอบปกติ')
      t.ok(has(r, `หลัง ${gap}`) && texts(button(r)[0])[0] === `↻ ${at(phone.now).slice(0, 5)}`, `ห่าง ${gap} มิลลิวินาที: ดึงใหม่`)
    }
    // เน็ตช้า: รอบปุ่มใช้เวลา 9 วิ แล้วจึงวาด — ✓ ต้องยังขึ้น
    const quick = phone.server
    phone.server = async (u, q) => { if (u.endsWith('/api/day/widget')) phone.now += 9000; return quick(u, q) }
    t.ok(texts(button(await tapOn(phone, FULL, 'เน็ตช้า'))[0])[0].startsWith('✓'), 'เน็ตช้า: ยังเห็น ✓')
    // แตะตอนเน็ตหลุด: งานเดิมยังอยู่ บอกว่าดึงไม่ได้ ไม่รอเน็ตซ้ำรอบสอง ; รอบปกติถัดไปบอกอายุข้อมูล
    let tries = 0
    phone.server = u => { if (u.endsWith('/api/day/widget')) tries++; return offline() }
    const off = await tapOn(phone, FULL, 'ไม่มีเน็ต')
    t.ok(has(off, `หลัง ${-HOUR}`) && texts(off.widget).some(s => s.startsWith('ดึงไม่ได้')) && !texts(off.widget).some(s => s.startsWith('✓')) && button(off).length === 1 && tries === 1, 'เน็ตหลุด: เห็นงานเดิม + บอกว่าดึงไม่ได้ + แตะลองใหม่ได้')
    phone.now += 20000
    t.ok(texts((await run(phone, FULL, 'รอบปกติ')).widget).some(s => s.startsWith('ข้อมูลเมื่อ')), 'รอบปกติถัดไป: ข้อมูลเมื่อ …')
    phone.server = quick
    t.ok(texts(button(await tapOn(phone, FULL, 'เน็ตกลับมา'))[0])[0].startsWith('✓'), 'เน็ตกลับมา: แตะแล้ว ✓')
    // โค้ดถูกยกเลิกแล้วแตะ: ไม่โชว์งานที่จำไว้
    phone.server = server(() => deny(401))
    phone.now += 20000
    const cut = await tapOn(phone, FULL, 'ถูกยกเลิก')
    t.ok(!has(cut, 'หลัง') && !texts(cut.widget).some(s => s.startsWith('✓')), 'ถูกยกเลิก: ไม่มีงานค้าง ไม่มี ✓')
  })

  // บอสสั่ง 28/12/2569: ไม่ต้องมีปุ่มเลือกสัปดาห์/เดือน เป็นเดือนตลอด · วันที่เหลือบรรทัดเดียวกับปุ่ม · เอาที่ไปขยายงานของวัน
  t.test('เดือนตลอด: ไม่มีปุ่มสัปดาห์/เดือน · เครื่องที่เคยเลือกสัปดาห์กลับมาเป็นเดือนเอง · ปุ่มเก่าที่ยังค้างบนจอแตะแล้วไม่พัง', async () => {
    const numbers = r => texts(r.widget).filter(s => /^\d{1,2}$/.test(s)).length
    const ids = r => [...new Set(nodes(r.widget).filter(n => n.action).map(n => n.action.id.split(':')[0]))].sort()
    for (const key of Object.keys(TALL)) {
      const [width, height] = key.split('x').map(Number)
      const phone = createPhone({ now: NOW, screen: { width, height }, server: server(() => ok(MANY)) })
      const check = (r, why) => {
        const { issues, cut, boxes } = layoutWidget(r.widget, ...TALL[key])
        t.eq([numbers(r), issues, cut.filter(s => !MANY.some(j => s.startsWith(j.title)))], [35, [], []], `${key} ${why}: ครบเดือน ลงพอดี`)
        t.eq([ids(r), texts(r.widget).filter(s => /^(สัปดาห์|เดือน)$/.test(s))], [['done', 'refresh'], []], `${key} ${why}: มีแต่ปุ่ม ↻ กับวงกลมติ๊ก`)
        t.ok(MANY.filter(j => j.day === D && !j.done).every(j => texts(r.widget).some(s => s.startsWith(j.title))) && nodes(r.widget).length <= 158, `${key} ${why}: งานวันนี้ครบ`)
        reliefOk(r, boxes, ...TALL[key], `${key} ${why}`, { width, height })
      }
      const first = await run(phone, FULL, 'แรก')
      check(first, 'เริ่มต้น')
      // ไฟล์ที่เครื่องจำไว้จากรุ่นก่อน
      phone.files.set([...phone.files.keys()][0].replace(/[^/]+$/, 'newcute-agenda-view.json'), '{"view":"week"}')
      phone.now += 20 * 60000
      check(await run(phone, FULL, 'เคยเลือกสัปดาห์'), 'เคยเลือกสัปดาห์')
      for (const id of ['week', 'month']) {
        phone.now += 60000
        phone.action = { id }; await run(phone, FULL, `แตะ ${id} (รอบปุ่ม)`); phone.action = null
        phone.now += 800
        const r = await run(phone, FULL, `แตะ ${id}`)
        check(r, `ปุ่ม ${id} ของรุ่นก่อน`)
        t.ok(texts(r.widget).some(s => s.startsWith('✓')), `${key}: ปุ่มรุ่นก่อน = อัปเดตงาน`)
      }
      phone.old = true
      t.eq(numbers(await run(phone, FULL, 'แอปรุ่นเก่า')), 35, `${key}: แอปรุ่นเก่า`)
    }
  })

  t.test('วันที่บรรทัดเดียวกับปุ่ม: ทุกจอ ทุกวันของปี ไม่ทับปุ่ม ไม่ขยับตอนแตะ ↻ · งานของวันตัวใหญ่ขึ้น', async () => {
    /** ข้อความในรูปวันที่ + ตำแหน่งขวาสุดของตัวหนังสือ */
    const dateOf = (r, wh) => {
      const { boxes } = layoutWidget(r.widget, ...wh)
      const box = boxes.find(b => /^\d{1,2}$/.test(raw(b.node.backgroundImage)?.shapes?.[0]?.text ?? ''))
      const T = box && raw(box.node.backgroundImage).shapes
      const far = T && Math.max(...T.map(s => s.x + textWidth(s.text, s.font.size)))
      return { box, T, far, boxes }
    }
    const bad = []
    const DAYS = ['อาทิตย์', 'จันทร์', 'อังคาร', 'พุธ', 'พฤหัสบดี', 'ศุกร์', 'เสาร์']
    for (const key of Object.keys(TALL)) {
      const [width, height] = key.split('x').map(Number)
      for (let i = 0; i < 365; i += key === '440x956' ? 1 : 9) {
        const now = Date.UTC(2027, 0, 1 + i, 3)
        const day = new Date(now).toISOString().slice(0, 10)
        const phone = createPhone({ now, screen: { width, height }, server: server(() => ok([J(day, '23:00', null, 'งาน')], { from: '2026-11-29', to: '2028-02-22' })) })
        const r = await phone.run(LOADER, FULL)
        const a = dateOf(r, TALL[key])
        const pill = a.boxes.find(b => b.node.action?.id === 'refresh')
        const plus = a.boxes.find(b => b.node.url?.includes('add=1'))
        const said = a.T?.map(s => s.text)
        if (!a.box || said[0] !== String(+day.slice(8)) || said[1] !== (width < 350 ? DAYS.with(4, 'พฤหัสฯ') : DAYS)[new Date(now).getUTCDay()] || !said[2] || (key === '440x956' && !/ 2570$/.test(said[2]))) bad.push(`${key} ${day}: ${said}`)
        else if (a.box.x + a.far > pill.x - 3 || Math.abs(a.box.y + a.box.h / 2 - pill.y - pill.h / 2) > 1 || Math.abs(plus.y - pill.y) > 1) bad.push(`${key} ${day}: ${said} ทับปุ่ม/ไม่อยู่บรรทัดเดียวกัน ${a.box.x + a.far} ${pill.x}`)
        if (i % 45 === 0) {
          phone.action = { id: 'refresh' }; await phone.run(LOADER, FULL); phone.action = null; phone.now += 900
          const b = dateOf(await phone.run(LOADER, FULL), TALL[key])
          if (JSON.stringify(b.T) !== JSON.stringify(a.T) || b.box.x !== a.box.x) bad.push(`${key} ${day}: วันที่ขยับตอนแตะ ↻`)
        }
      }
    }
    t.eq(bad.slice(0, 8), [], `วันที่ผิด ${bad.length} วัน`)
    // งาน 1–5 งาน: ชื่องาน 19 เวลา 15 ; 6–8 งาน ไม่ต่ำกว่า 15 ; วันที่ไม่กินที่เป็นแถวของตัวเองแล้ว (ปฏิทินเริ่มใต้ปุ่มทันที)
    for (let n = 1; n <= 8; n++) {
      const jobs = Array.from({ length: n }, (_, i) => J(D, `${11 + i}:00`, null, `งานที่ ${i + 1}`, i % 6, 'max', { place: 'ร้าน' }))
      const r = await run(phoneWith(() => ok(jobs), { screen: { width: 440, height: 956 } }), FULL, `${n} งาน`)
      const { boxes } = layoutWidget(r.widget, ...TALL['440x956'])
      const size = Math.min(...jobs.map(j => raw(boxes.find(b => b.node.text?.startsWith(j.title)).node.font).size))
      t.ok(size >= (n <= 5 ? 19 : 15), `${n} งาน: ชื่องานตัวใหญ่ ${size}`)
      const cells = boxes.filter(b => !b.node.drawn && /^\d{1,2}$/.test(b.node.text ?? ''))
      const pill = boxes.find(b => b.node.action?.id === 'refresh')
      t.ok(cells.length === 35 && cells[0].y - pill.y - pill.h < 62, `${n} งาน: ไม่มีแถววันที่แยก (${cells[0].y - pill.y - pill.h})`)
    }
  })

  t.test('ขีดสีไม่ทับตัวเลข (ภาพจากเครื่องบอส 28/12/2569): เวลาเริ่มห่างจากขีดสี และชื่องานตรงแนวกัน ทุกจอ ทุกจำนวนงาน', async () => {
    const bad = []
    const NEXT = '2026-12-24'
    const list = (day, n) => Array.from({ length: n }, (_, i) => J(day, i % 4 === 0 ? null : `${String(12 + (i >> 1)).padStart(2, '0')}:00`, null, `งาน ${day.slice(8)}/${i + 1}.`, i % 6, 'max'))
    const sizes = [...Object.keys(TALL).map(k => [FULL, k, TALL[k]]), ...Object.keys(PHONES).map(k => ['large', k, PHONES[k][2]]), ...Object.keys(PHONES).map(k => ['medium', k, PHONES[k][1]])] // iPad ไม่มีรูปพื้นหลัง (ไม่มีขีดสี)
    for (const [family, key, wh] of sizes) for (const [a, b] of [[1, 0], [1, 7], [3, 4], [6, 0], [8, 0], [10, 0], [14, 0], [20, 0]]) {
      const [width, height] = key.split('x').map(Number)
      const jobs = [...list(D, a), ...list(NEXT, b)]
      const r = await run(phoneWith(() => ok(jobs), { screen: { width, height } }), family, `${family} ${key} ${a}+${b}`)
      const { boxes } = layoutWidget(r.widget, ...wh)
      const R = relief(r.widget, ...wh)
      const starts = new Map()
      for (const j of jobs) {
        const title = boxes.find(x => x.node.text?.startsWith(j.title))
        if (!title) continue
        const row = boxes.filter(x => isRow(x.node) && x.x <= title.x && x.x + x.w >= title.x + title.w - 1 && x.y <= title.y + 0.5 && x.y + x.h >= title.y + title.h - 0.5).pop()
        const bar = row && R.bars.find(x => x.y > row.y && x.y + x.h < row.y + row.h && x.x > row.x && x.x < row.x + 14)
        const time = row && boxes.find(x => x.node.kind === 'WidgetText' && x !== title && x.y >= row.y - 1 && x.y + x.h <= row.y + row.h + 1 && x.x >= row.x && /ทั้งวัน|^\u00a0*\d\d:\d\d/.test(x.node.text))
        if (!bar || !time) { bad.push(`${family} ${key} ${a}+${b} ${j.title}: หาแถวไม่เจอ`); continue }
        const lead = textWidth(/^\u00a0*/.exec(time.node.text)[0], raw(time.node.font).size, raw(time.node.font).shape)
        const gap = time.x + lead - bar.x - bar.w
        if (gap < 4) bad.push(`${family} ${key} ${a}+${b} ${j.title}: เวลาห่างขีดสี ${gap.toFixed(1)}`)
        const k = `${Math.round(row.h)}`
        if (Math.abs(title.y - time.y) < 6) starts.set(k, [...(starts.get(k) ?? []), title.x])
      }
      for (const xs of starts.values()) if (Math.max(...xs) - Math.min(...xs) > 3) bad.push(`${family} ${key} ${a}+${b}: ชื่องานไม่ตรงแนว ${Math.min(...xs).toFixed(1)}–${Math.max(...xs).toFixed(1)}`)
    }
    t.eq([bad.length, bad.slice(0, 10)], [0, []], 'ขีดสี/แนวตัวหนังสือ')
  })

  t.test('วาดรูปไม่ได้ (หน่วยความจำไม่พอ): ยังเห็นวันที่ ปฏิทิน และงานครบ แผ่นเรียบแทนเงา', async () => {
    const broken = CODE.replaceAll('new DrawContext()', '(() => { throw new Error("x") })()')
    for (const [family, wh] of [['small', PHONES['440x956']?.[0] ?? [170, 170]], ['medium', PHONES['440x956']?.[1] ?? [378, 170]], ['large', PHONES['440x956']?.[2] ?? [378, 382]], [FULL, TALL['440x956']]]) {
      const r = await run(phoneWith(() => ok(MANY), { screen: { width: 440, height: 956 }, code: () => ({ status: 200, body: broken }) }), family, 'วาดรูปไม่ได้')
      const { issues, cut } = layoutWidget(r.widget, ...wh)
      t.eq([issues, cut.filter(s => !MANY.some(j => j.title === s)), !!board(r.widget), !!r.widget.backgroundGradient], [[], [], false, true], `${family}: ลงพอดี ใช้พื้นไล่สี`)
      t.ok(texts(r.widget).some(s => s.includes('23')) && texts(r.widget).some(s => s.includes('ถ่ายคลิปรีวิวชุดใหม่')), `${family}: วันที่และงานยังอยู่`)
      if (family === FULL) t.ok(texts(r.widget).some(s => /^พุธ 23 ธันวาคม 2569$/.test(s)) && texts(r.widget).some(s => /อา.*จ.*อ/.test(s)), 'สูงเต็มจอ: วันที่และชื่อวันเป็นตัวหนังสือแทนรูป')
    }
  })

  t.test('ตัวจำลองเข้มจริง: ของที่ไม่มีในคู่มือ/ชนิดผิด/เวลาเครื่อง ต้องถูกจับ', async () => {
    for (const [src, why] of [
      ['new ListWidget().addButton("x")', 'คำสั่งไม่มีจริง'], ['new ListWidget().padding = 3', 'ช่องไม่มีจริง'], ['ListWidget()', 'ลืม new'], ['new ListWidget().addText(5)', 'ชนิดผิด'],
      ['new Color("red")', 'สีผิดแบบ'], ['new Date().getHours()', 'เวลาตามเครื่อง'], ['new Date(2026, 1, 1)', 'เวลาตามเครื่อง'], ['new Request("x").response = 1', 'ช่องอ่านอย่างเดียว'], ['Font.fancyFont(3)', 'ฟอนต์ไม่มีจริง'],
      ['Device.isUsingDarkAppearance()', 'ใช้ใน widget ไม่ได้'], ['const p = new Path(); p.addRoundedRect(new Rect(0, 0, 10, 10), 6, 6)', 'มุมมนเกินครึ่งของแผ่น (แอปพังทันที)'], ['new Path().addLine(new Point(1, 1))', 'ลากเส้นก่อน move'],
    ]) {
      const r = await createPhone({ now: NOW, screen: { width: 1, height: 1 } }).run(`try{${src}}catch(e){}`, 'small')
      t.eq(r.violations.length, 1, why)
    }
    t.ok((await createPhone({ now: NOW }).run('fetch("x")', 'small')).error, 'ไม่มี fetch')
    const v = renderWidget((await phoneWith(() => ok([J(D, '12:00', null, '<b>&"x')])).run(LOADER, 'medium')).widget, 338, 158)
    t.ok(v.html.includes('&lt;b&gt;&amp;&quot;x') && !v.html.includes('<b>'), 'หน้าตัวอย่าง escape ชื่องาน')
  })

  // -------------------------------------------------------------------------
  const row = (day, over = {}) => ({ id: ID, day, start: '10:00', end: null, title: 'งาน', note: 'ความลับ', place: 'ร้าน', color: 2, done: false, group: null, group_size: 1, updated_at: '2026-12-23T03:00:00+00:00', ...over })
  const call = async (reply, { auth = `Bearer ${KEY}`, today = D, limited = false, body } = {}) => {
    const calls = []
    const db = async (fn, args) => { calls.push([fn, args]); const r = typeof reply === 'function' ? reply(fn) : reply; return r?.error ? { data: null, error: r.error } : { data: r, error: null } }
    const res = await S.handleWidgetRequest(new Request(`${BASE}/api/day/widget`, { headers: auth === null ? {} : { authorization: auth }, ...(body === undefined ? {} : { method: 'POST', body: typeof body === 'string' ? body : JSON.stringify(body) }) }), db, async () => limited, today)
    return { status: res.status, body: await res.json(), calls, headers: res.headers }
  }
  t.test('GET /api/day/widget: กุญแจ · สถานะ · ช่วงวัน · ไม่ส่งรายละเอียดงาน/กุญแจ · ไม่แคช', async () => {
    for (const auth of [null, '', KEY, `Basic ${KEY}`, 'Bearer ', 'Bearer x', `Bearer d_${'c3'.repeat(32)}`, `Bearer ${KEY}0`, `Bearer ${KEY} x`, `Bearer ${KEY.toUpperCase()}`]) {
      const r = await call([], { auth })
      t.eq([r.status, r.body.ok, r.calls.length, /[฀-๿]/.test(r.body.message)], [401, false, 0, true], `กุญแจผิด "${String(auth).slice(0, 12)}" → 401 ไม่ถามฐานข้อมูล`)
    }
    let r = await call([row(D, { by: 'มะลิ', start: '15:00' }), row(NEXT), row(D, { start: null }), row('2026-12-01', { done: true, by: 'ต้นกล้า' })])
    t.eq(r.calls, [['agd_list', { p_from: '2026-11-29', p_to: '2027-01-22', p_token: KEY }]], 'ถามครั้งเดียว ตั้งแต่ต้นตารางเดือนถึงอีก 30 วัน')
    t.eq([r.status, r.body.ok, r.body.today, r.body.from, r.body.to, 'more' in r.body], [200, true, D, '2026-11-29', '2027-01-22', false], 'หัวคำตอบ')
    t.eq(r.body.jobs.map(j => [j.day, j.start, j.by]), [['2026-12-01', '10:00', 'ต้นกล้า'], [D, null, null], [D, '15:00', 'มะลิ'], [NEXT, '10:00', null]], 'เรียงวัน/เวลา · ไม่มี by (ยังไม่รัน fix-35) = null')
    t.eq(Object.keys(r.body.jobs[0]), ['id', 'day', 'start', 'end', 'title', 'place', 'color', 'done', 'by', 'age'], 'เฉพาะช่องที่ widget ใช้')
    const ages = (await call([row(D, { updated_at: new Date(Date.now() - 60000).toISOString() }), row(D, { updated_at: new Date(Date.now() + 60000).toISOString() }), row(D, { by: 'b.oncloud' }), row(D, { updated_at: null })])).body.jobs.map(j => j.age)
    t.ok(ages.filter(a => a >= 60000 && a < 70000).length === 1 && ages.filter(a => a === 0).length === 1 && ages.filter(a => a === undefined).length === 2, `อายุการแก้ล่าสุด · b.oncloud ไม่มี ${ages}`)
    t.ok(!/ความลับ|w_c3|updated_at/.test(JSON.stringify(r.body)), 'ไม่มีรายละเอียดงานและกุญแจ')
    t.ok(/no-store/.test(r.headers.get('cache-control')) && /application\/json/.test(r.headers.get('content-type')), 'no-store + JSON')

    for (const [error, status, why] of [
      [{ code: '28000', message: 'ใช้ไม่ได้แล้ว' }, 401, 'ถูกยกเลิก'], [{ code: '42501', message: 'ไม่มีสิทธิ์ใช้ตารางงาน' }, 403, 'ไม่มีสิทธิ์'],
      [{ message: 'TypeError: fetch failed' }, 503, 'ฐานข้อมูลล่ม'], [{ code: '57014', message: 'canceling statement due to statement timeout' }, 503, 'หมดเวลา'],
      [{ code: '42501', message: 'permission denied for function agd_list' }, 503, 'ยังไม่ให้สิทธิ์ service_role'], [{ code: 'PGRST202', message: 'Could not find the function public.agd_list' }, 503, 'ยังไม่รัน SQL'],
    ]) {
      r = await call({ error })
      t.eq([r.status, r.body.ok, 'jobs' in r.body, /[฀-๿]/.test(r.body.message), /no-store/.test(r.headers.get('cache-control'))], [status, false, false, true, true], `${why} → ${status}`)
    }
    r = await call([], { limited: true })
    t.eq([r.status, r.calls.length, r.headers.get('retry-after')], [429, 1, '60'], 'ถี่เกิน → 429')
    t.ok(!('jobs' in r.body), 'ถี่เกิน: ไม่ส่งงานให้')

    r = await call(() => 'แปลก')
    t.ok(r.status >= 500 && r.body.ok === false, 'ฐานข้อมูลตอบแปลก = ไม่บอกว่าไม่มีงาน')
    const lots = [...Array.from({ length: 200 }, () => row('2026-12-01')), ...Array.from({ length: 250 }, () => row(NEXT))]
    r = await call(lots)
    t.eq([r.body.jobs.length, r.body.more, r.body.jobs.filter(j => j.day === NEXT).length], [300, true, 250], 'เกิน 300: ตัดวันที่ผ่านมาก่อน')

    let longest = 0
    for (let d = Date.UTC(2026, 0, 1); d < Date.UTC(2029, 0, 1); d += 24 * HOUR) {
      const today = new Date(d).toISOString().slice(0, 10)
      const { from, to } = S.widgetRange(today)
      const n = (Date.parse(to) - Date.parse(from)) / (24 * HOUR)
      longest = Math.max(longest, n)
      if (new Date(from).getUTCDay() !== 0 || from > today.slice(0, 8) + '01' || (Date.parse(to) - d) / (24 * HOUR) < 30) t.ok(false, `ช่วงผิด ${today}`)
    }
    t.ok(longest <= 100, `ช่วงยาวสุด ${longest} วัน`)

    const route = t.readText('app/api/day/widget/route.ts')
    t.ok(/dynamic = 'force-dynamic'/.test(route) && /export function GET/.test(route) && /export function POST/.test(route) && !/export function (PUT|DELETE|PATCH)/.test(route), 'อ่านรายการ + ติ๊กงาน ไม่แคช')
    t.ok(!/console\./.test(t.readText('lib/agendaServer.ts').split('export async function handleWidgetRequest')[1].split('\n}\n')[0]), 'ไม่ log ชื่องานหรือกุญแจ')
  })

  t.test('POST /api/day/widget: ติ๊กเสร็จ/เอาติ๊กออก ตอบทันทีที่บันทึก · ค่าแปลกไม่ถึงฐานข้อมูล · ติ๊กไม่ได้บอกเหตุ', async () => {
    const good = fn => (fn === 'agd_done' ? row(D) : [row(D, { done: true, by: 'มะลิ' }), row(NEXT)])
    for (const done of [true, false]) {
      const r = await call(good, { body: { id: ID, done } })
      t.eq(r.calls.map(c => c[0]), ['agd_done'], 'บันทึกแล้วตอบเลย ไม่ถามรายการให้คนรอ')
      t.eq(r.calls[0][1], { p_id: ID, p_done: done, p_token: KEY }, 'ส่งครบ ในนามเจ้าของกุญแจ')
      t.eq([r.status, r.body, /no-store/.test(r.headers.get('cache-control'))], [200, { ok: true }, true], 'ตอบสั้นที่สุด')
    }
    for (const body of ['', '{', 'null', '[]', '5', '"x"', {}, { id: ID }, { done: true }, { id: 'x', done: true }, { id: ID, done: 'true' }, { id: ID, done: 1 }, { id: [ID], done: true }, `{"id":"${ID}","done":true,"x":"${'x'.repeat(2000)}"}`]) {
      const r = await call(good, { body })
      t.eq([r.status, r.body.ok, r.calls.length], [400, false, 0], `ค่าแปลก ${JSON.stringify(body).slice(0, 40)} → 400`)
    }
    // สั่งอย่างอื่นผ่านทางนี้ไม่ได้ (op ที่ส่งมาไม่มีผล)
    t.eq((await call(good, { body: { op: 'delete', scope: 'group', id: ID, done: true } })).calls[0][0], 'agd_done', 'ทำได้แค่ติ๊ก')
    for (const auth of [null, 'Bearer x', `Bearer d_${'c3'.repeat(32)}`]) t.eq([(await call(good, { auth, body: { id: ID, done: true } })).status, (await call(good, { auth, body: { id: ID, done: true } })).calls.length], [401, 0], 'กุญแจผิด')
    t.eq([(await call(good, { limited: true, body: { id: ID, done: true } })).status, (await call(good, { limited: true, body: { id: ID, done: true } })).calls.length], [429, 0], 'ถี่เกิน')
    const fail = error => fn => (fn === 'agd_done' ? { error } : [row(D)])
    let r = await call(fail({ code: 'P0001', message: 'งานนี้ถูกลบไปแล้ว' }), { body: { id: ID, done: true } })
    t.eq([r.status, r.body.ok, r.body.note, r.body.jobs.length], [200, true, 'งานนี้ถูกลบไปแล้ว', 1], 'ฐานข้อมูลไม่รับ: บอกเหตุ + รายการล่าสุด')
    for (const [error, status] of [[{ code: '28000', message: 'x' }, 401], [{ code: '42501', message: 'ไม่มีสิทธิ์ใช้ตารางงาน' }, 403], [{ message: 'fetch failed' }, 503]]) {
      r = await call(fail(error), { body: { id: ID, done: true } })
      t.eq([r.status, r.body.ok, r.calls.length], [status, false, 1], `ติ๊กไม่สำเร็จ → ${status}`)
    }
    r = await call(fn => ({ error: fn === 'agd_done' ? { code: 'P0001', message: 'งานนี้ถูกลบไปแล้ว' } : { message: 'fetch failed' } }), { body: { id: ID, done: true } })
    t.eq([r.status, r.body], [200, { ok: true, note: 'งานนี้ถูกลบไปแล้ว' }], 'ไม่รับ + ดึงรายการไม่ได้: ยังบอกเหตุ')
  })

  t.test('ติ๊กเสร็จบน widget: แตะวงกลมท้ายแถว = เสร็จทันที · ยังโชว์ต่อให้เอาออกได้ แล้วจึงหายไป · เน็ตหลุด/ถูกลบบอกตรงๆ', async () => {
    const uid = n => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`
    const LIST = [J(D, null, null, 'จัดหน้าร้าน', 3), J(D, '08:00', '09:00', 'คุยงาน', 0, 'max'), J(D, '14:00', null, 'ถ่ายคลิป', 5, 'bew', { place: 'สตูดิโอ' }), J(D, '19:00', '21:00', 'งานเลี้ยง', 1, 'b.oncloud'), J(NEXT, '09:00', null, 'ส่งของ', 2, 'max')].map((j, i) => ({ ...j, id: uid(i + 1) }))
    /** เซิร์ฟเวอร์จริงบนฐานข้อมูลปลอมที่จำค่าได้ */
    const world = (jobs, o = {}) => {
      const w = { jobs: jobs.map(j => ({ ...j })), sent: [], phone: null }
      const db = async (fn, a) => {
        if (w.error) return { data: null, error: w.error(fn) ?? null, ...(w.error(fn) ? {} : { data: [] }) }
        if (fn === 'agd_done') {
          const j = w.jobs.find(x => x.id === a.p_id)
          if (!j) return { data: null, error: { code: 'P0001', message: 'งานนี้ถูกลบไปแล้ว' } }
          j.done = a.p_done
          return { data: row(j.day, j), error: null }
        }
        return { data: w.jobs.map(j => row(j.day, j)), error: null }
      }
      w.phone = createPhone({ now: NOW, screen: { width: 440, height: 956 }, ...o, server: async (u, q) => {
        if (u.endsWith('.js')) return { status: 200, body: CODE }
        w.sent.push(q)
        if (w.off) return offline()
        const res = await S.handleWidgetRequest(new Request(u, { method: q.method, headers: q.headers, body: q.body }), db, async () => false, D)
        return { status: res.status, body: await res.text() }
      } })
      w.draw = (family = FULL) => run(w.phone, family, 'วาด')
      w.tap = async (id, family = FULL) => { w.phone.action = { id }; const first = await run(w.phone, family, `แตะ ${id} (รอบปุ่ม)`); w.phone.action = null; w.phone.now += 900; const r = await run(w.phone, family, `แตะ ${id}`); r.first = first; return r }
      return w
    }
    const seen = r => LIST.filter(j => texts(r.widget).some(s => s.includes(j.title))).map(j => j.title)
    const box = (r, id) => layoutWidget(r.widget, 378, 611).boxes.find(b => b.node.action?.id.endsWith(id))
    const fine = (r, why) => { const x = layoutWidget(r.widget, 378, 611); t.eq([x.issues, x.cut, nodes(r.widget).length <= 158], [[], [], true], `${why}: ลงพอดี`); reliefOk(r, x.boxes, 378, 611, why, { width: 440, height: 956 }) }

    const w = world(LIST)
    let r = await w.draw()
    fine(r, 'แรก')
    t.eq(ticksOf(r.widget).map(x => [x.id, x.by, x.done]), LIST.map(j => [`done:${j.id}`, j.by, false]), 'ทุกแถวมีวงกลมว่าง + ชื่อคน')
    t.ok(ticksOf(r.widget).every(x => x.node.action.title.startsWith('ทำเสร็จแล้ว ')), 'VoiceOver บอกว่าทำอะไร')
    const before = box(r, uid(3))
    t.ok(before.w >= 44 && before.h >= 40, `กดง่าย ${before.w}×${before.h}`)
    // งานวันนี้: ปุ่มติ๊กไม่ซ้อนอยู่ในลิงก์
    const holders = nodes(r.widget).filter(n => n.children?.some(c => TICK.test(c.action?.id)))
    t.eq(holders.map(n => n.url ?? null), [null, null, null, null, `${BASE}/day?d=${NEXT}${HASH}`], 'แถววันนี้ไม่มีลิงก์ซ้อน')
    w.sent.length = 0
    r = await w.tap(`done:${uid(3)}`)
    t.eq(w.sent.map(q => [q.method, JSON.parse(q.body), q.headers.Authorization]), [['POST', { id: uid(3), done: true }, `Bearer ${KEY}`]], 'ส่งครั้งเดียว รอบวาดไม่ถามซ้ำ')
    t.ok(!JSON.stringify(w.sent.map(q => q.body)).includes(KEY), 'กุญแจอยู่ในหัวคำขอเท่านั้น')
    fine(r, 'ติ๊กแล้ว')
    t.eq(ticksOf(r.widget).map(x => [x.id.split(':')[0], x.done]), [['done', false], ['done', false], ['undo', true], ['done', false], ['done', false]], 'แถวที่ติ๊กเป็นวงเขียว ยังอยู่ที่เดิม')
    t.ok(texts(r.widget).includes('วันนี้ มี 3 งาน') && texts(r.widget).some(s => /^✓ /.test(s)), 'จำนวนลดลง + ✓ เวลา')
    t.ok(nodes(r.widget).find(n => n.text === 'ถ่ายคลิป').textOpacity <= 0.55, 'แถวที่ติ๊กจางลง')
    t.eq(['x', 'y', 'w', 'h'].map(k => box(r, uid(3))[k]), ['x', 'y', 'w', 'h'].map(k => before[k]), 'ปุ่มไม่ขยับ แตะซ้ำที่เดิมได้')
    t.ok(raw(r.widget.refreshAfterDate).getTime() <= w.phone.now + 600000 + 5000, 'ขอวาดใหม่ตอนครบ 10 นาที')
    // แตะซ้ำ = เอาติ๊กออก
    r = await w.tap(`undo:${uid(3)}`)
    t.ok(!w.jobs[2].done && ticksOf(r.widget).every(x => !x.done) && texts(r.widget).includes('วันนี้ มี 4 งาน'), 'เอาติ๊กออกได้')
    // ติ๊กอีกครั้ง → รอบปกติภายใน 10 นาทียังเห็น · เกินแล้วหายไป
    await w.tap(`done:${uid(3)}`)
    w.phone.now += 5 * 60000
    t.ok(seen(await w.draw()).includes('ถ่ายคลิป') && ticksOf((await w.draw()).widget)[2].done, '5 นาที: ยังเห็น')
    w.phone.now += 6 * 60000
    r = await w.draw()
    t.eq([seen(r), texts(r.widget).includes('วันนี้ มี 3 งาน')], [['จัดหน้าร้าน', 'คุยงาน', 'งานเลี้ยง', 'ส่งของ'], true], '11 นาที: หายไปจากรายการ')
    // งานที่เลิกแล้ว + ติ๊กงานสุดท้ายที่เหลือ: แถวที่เพิ่งติ๊กต้องไม่หายวับ · เสร็จหมด = บอกว่าครบ
    const e = world(LIST.slice(1, 3).concat(LIST[4]))
    r = await e.draw()
    t.eq(ticksOf(r.widget).map(x => nodes(r.widget).find(n => n.children?.includes(x.node)).url ?? null), [null, null, `${BASE}/day?d=${NEXT}${HASH}`], 'แถววันอื่นแตะแล้วเปิดวันนั้น')
    r = await e.tap(`done:${uid(3)}`)
    t.ok(ticksOf(r.widget).some(x => x.id === `undo:${uid(3)}`) && texts(r.widget).includes('วันนี้ มี 1 งาน'), 'เหลือแต่งานที่เลิกแล้ว: แถวที่ติ๊กยังอยู่')
    r = await e.tap(`done:${uid(2)}`)
    t.ok(texts(r.widget).includes('วันนี้ เสร็จครบแล้ว') && ticksOf(r.widget).filter(x => x.done).length === 2, 'ติ๊กครบ: วันนี้ เสร็จครบแล้ว')
    fine(r, 'ติ๊กครบ')
    e.phone.now += 11 * 60000
    r = await e.draw()
    t.ok(texts(r.widget).includes('วันนี้เสร็จครบแล้ว') && !seen(r).includes('ถ่ายคลิป'), 'พ้นเวลา: เหลือข้อความ')
    // งานวันอื่นก็ติ๊กได้
    r = await e.tap(`done:${uid(5)}`)
    t.ok(e.jobs.at(-1).done && ticksOf(r.widget).some(x => x.id === `undo:${uid(5)}`), 'งานวันถัดไปติ๊กได้')

    // เน็ตหลุด: ติ๊กไว้ในเครื่องก่อน บอกว่ารอส่ง (วงกลมสีส้ม ไม่ขึ้น ✓) ไม่ลองซ้ำรอบวาด ; รอบปกติถัดไปส่งให้เอง
    const tint = (r, id) => hexOf(raw(ticksOf(r.widget).find(x => x.id.endsWith(id)).node.backgroundImage).shapes.find(s => !s.text).fill)
    const f = world(LIST)
    await f.draw()
    f.off = true
    f.sent.length = 0
    r = await f.tap(`done:${uid(1)}`)
    t.ok(f.sent.length === 1 && texts(r.widget).includes('รอส่ง ↻') && !texts(r.widget).some(s => s.startsWith('✓')) && ticksOf(r.widget)[0].done && tint(r, uid(1)) === '#B4690E' && seen(r).length === 5, 'เน็ตหลุด: ยังไม่เสร็จ + บอกว่าติ๊กไม่ได้')
    fine(r, 'เน็ตหลุด')
    f.phone.now += 20000
    r = await f.draw()
    t.ok(ticksOf(r.widget)[0].done && tint(r, uid(1)) === '#B4690E' && texts(r.widget).some(s => s.startsWith('ข้อมูลเมื่อ')) && !f.jobs[0].done, 'ยังไม่มีเน็ต: ยังรอส่ง')
    fine(r, 'รอส่ง เน็ตหลุด')
    f.off = false
    f.sent.length = 0
    f.phone.now += 11 * 60000
    r = await f.draw()
    t.eq([f.sent.map(q => q.method), f.jobs[0].done, texts(r.widget).some(s => /ไม่ได้|ข้อมูลเมื่อ|รอส่ง/.test(s))], [['GET', 'POST'], true, false], 'เน็ตกลับมา: ส่งให้เองครั้งเดียว ปกติ')
    f.sent.length = 0
    f.jobs[0].done = false // มีคนเอาติ๊กออกจากหน้าเว็บทีหลัง
    r = await f.draw()
    t.eq([f.sent.map(q => q.method), ticksOf(r.widget).length, ticksOf(r.widget).some(x => x.done)], [['GET'], 5, false], 'ส่งแล้วจบ: ไม่ส่งซ้ำทับคนอื่น')
    // งานถูกลบไปแล้วจากอีกเครื่อง: หายไป + บอกเหตุ ไม่ขึ้น ✓
    f.jobs.shift()
    r = await f.tap(`done:${uid(1)}`)
    t.ok(!seen(r).includes('จัดหน้าร้าน') && texts(r.widget).includes('ติ๊กไม่ได้ งานนี้ถูกลบไปแล้ว') && !texts(r.widget).some(s => s.startsWith('✓')), 'ถูกลบแล้ว: บอกเหตุ')
    fine(r, 'ถูกลบแล้ว')
    f.phone.now += 20000
    t.ok(!texts((await f.draw()).widget).some(s => s.startsWith('ติ๊กไม่ได้')), 'รอบถัดไป: ข้อความหายไป')
    // ติ๊กสำเร็จแต่รายการไม่กลับมา: แก้ในชุดที่จำไว้
    f.error = fn => (fn === 'agd_list' ? { message: 'fetch failed' } : null)
    r = await f.tap(`done:${uid(3)}`)
    t.ok(ticksOf(r.widget).find(x => x.id === `undo:${uid(3)}`)?.done && texts(r.widget).some(s => s.startsWith('✓')), 'ไม่มีรายการกลับมา: ยังขึ้นว่าเสร็จ')
    // กุญแจถูกยกเลิก
    f.error = () => ({ code: '28000', message: 'x' })
    r = await f.tap(`done:${uid(4)}`)
    t.ok(seen(r).length === 0 && ticksOf(r.widget).length === 0, 'ถูกยกเลิก: ไม่โชว์งาน')

    // แตะ ↻ แล้วติ๊กทันที (2 รอบวิ่งพร้อมกัน): รายการของ ↻ ถูกอ่านก่อนติ๊กบันทึก แต่มาถึงทีหลัง ต้องไม่เอาติ๊กออก
    const g = world(LIST)
    await g.draw()
    const quick = g.phone.server
    let inner = 0
    g.phone.server = async (u, q) => {
      if (q.method === 'POST' || !u.endsWith('/widget') || inner++) return quick(u, q)
      const old = await quick(u, q) // อ่านไว้ก่อนติ๊กบันทึก
      const act0 = g.phone.action
      for (const n of [1, 3]) {
        g.phone.now += 300
        g.phone.action = { id: `done:${uid(n)}` }
        await run(g.phone, FULL, `ติ๊กงาน ${n} (ซ้อนอยู่)`)
      }
      g.phone.action = act0
      g.phone.now += 300
      return old
    }
    r = await g.tap('refresh')
    g.phone.server = quick
    t.eq([ticksOf(r.widget).map(x => x.done), g.jobs.map(j => !!j.done)], [[true, false, true, false, false], [true, false, true, false, false]], 'ติ๊กซ้อนกับ ↻: อยู่ครบทั้งสอง')
    // เอาติ๊กออกจากหน้าเว็บ/อีกเครื่อง แล้วแตะ ↻ ภายใน 1 นาที: ต้องเชื่อเซิร์ฟเวอร์ ไม่ค้างวงเขียว
    g.jobs[2].done = false
    g.phone.now += 20000
    r = await g.tap('refresh')
    t.eq(ticksOf(r.widget).map(x => x.done), [true, false, false, false, false], 'เอาออกจากที่อื่นแล้วแตะ ↻: ตรงกับเซิร์ฟเวอร์')
    // แตะ ↻ แล้วติ๊กทันที: ต้องส่งจริง ไม่ใช่แค่วาดใหม่
    await g.tap('refresh')
    g.sent.length = 0
    r = await g.tap(`done:${uid(4)}`)
    t.ok(g.sent.length === 1 && g.sent[0].method === 'POST' && ticksOf(r.widget).find(x => x.id.endsWith(uid(4))).done, 'แตะ ↻ แล้วติ๊กทันที')

    // งานเกินที่จอลงได้: แถวที่ติ๊กอยู่ที่เดิม แถวอื่นไม่เลื่อนใต้นิ้ว · หัววันถัดไปนับเฉพาะที่ยังไม่เสร็จ
    const many = (n, day, from) => Array.from({ length: n }, (_, i) => ({ ...J(day, `${String(11 + (i >> 1)).padStart(2, '0')}:${i % 2 ? '30' : '00'}`, null, `งานที่ ${from + i}.`, i % 6, 'max'), id: uid(from + i) }))
    for (const [family, wh, list, n] of [['medium', [378, 170], many(8, D, 1), 1], ['large', [378, 382], many(15, D, 1), 2], [FULL, [378, 611], [...many(3, D, 1), ...many(12, NEXT, 21)], 21]]) {
      const x = world(list)
      const spots = r => layoutWidget(r.widget, ...wh).boxes.filter(b => TICK.test(b.node.action?.id)).map(b => [b.node.action.id.slice(-3), Math.round(b.y)])
      const was = spots(await x.draw(family))
      r = await x.tap(`done:${uid(n)}`, family)
      t.eq(spots(r), was, `${family} งานล้นจอ: ติ๊กแล้วแถวไม่เลื่อน`)
      t.ok(ticksOf(r.widget).some(b => b.done && b.id === `undo:${uid(n)}`), `${family} งานล้นจอ: เห็นวงเขียว`)
      if (family === FULL) t.ok(texts(r.widget).some(s => s.startsWith('พรุ่งนี้') && s.endsWith('มี 11 งาน')), `หัววันถัดไปลดทันที ${texts(r.widget).filter(s => s.includes('พรุ่งนี้'))}`)
    }
    // เย็น: งานวันนี้เลิกหมดแล้วแต่ยังไม่ติ๊ก ต้องยังอยู่ให้ติ๊ก + เห็นงานพรุ่งนี้ ; ติ๊กไป 1 งานพ้นเวลาแล้ว ที่เหลือก็ยังอยู่
    for (const count of [1, 3, 6, 9]) {
      const x = world([...many(count, D, 1).map((j, i) => ({ ...j, start: `0${i}:30` })), ...many(2, NEXT, 21)], { now: Date.UTC(2026, 11, 23, 13) })
      r = await x.draw()
      t.eq([ticksOf(r.widget).filter(b => +b.id.slice(-3) < 20).length, texts(r.widget).some(s => s.includes('งานที่ 21.')), nodes(r.widget).length <= 158, layoutWidget(r.widget, 378, 611).issues], [count, true, true, []], `ค่ำ ${count} งาน: ยังติ๊กได้ทุกงาน + เห็นพรุ่งนี้`)
      await x.tap(`done:${uid(1)}`)
      x.phone.now += 11 * 60000
      r = await x.draw()
      t.eq(ticksOf(r.widget).filter(b => +b.id.slice(-3) < 20).length, count - 1, `ค่ำ ${count} งาน ติ๊กไป 1: ที่เหลือยังอยู่`)
    }
    // เซิร์ฟเวอร์ไม่รับ: ทุกขนาดที่ติ๊กได้ต้องบอกเหตุ แม้งานที่ถูกลบเป็นงานเดียว ; เอาติ๊กออกไม่ได้ = ใช้คำให้ตรง
    for (const [family, wh] of [['medium', [378, 170]], ['large', [378, 382]], [FULL, [378, 611]]]) {
      for (const list of [LIST, LIST.slice(0, 1), many(9, D, 1)]) {
        const x = world(list)
        await x.draw(family)
        x.jobs.shift()
        r = await x.tap(`done:${uid(1)}`, family)
        t.eq([texts(r.widget).includes('ติ๊กไม่ได้ งานนี้ถูกลบไปแล้ว'), layoutWidget(r.widget, ...wh).issues], [true, []], `${family} ${list.length} งาน: บอกเหตุ`)
      }
      const x = world(LIST)
      await x.draw(family)
      await x.tap(`done:${uid(4)}`, family)
      x.error = fn => (fn === 'agd_done' ? { code: 'P0001', message: 'งานนี้บันทึกว่าถ่ายเสร็จแล้วที่ b.oncloud เอาติ๊กออกที่นี่ไม่ได้' } : null)
      const real = x.phone.server
      x.phone.server = async (u, q) => { const a = await real(u, q); if (!a.body?.includes?.('"note"')) return a; return { ...a, body: JSON.stringify({ ...JSON.parse(a.body), jobs: LIST.map(j => ({ ...j, done: j.id === uid(4) })) }) } }
      r = await x.tap(`undo:${uid(4)}`, family)
      const { cut, issues } = layoutWidget(r.widget, ...wh)
      t.eq([texts(r.widget).includes('เอาติ๊กออกไม่ได้ ถ่ายเสร็จแล้วใน b.oncloud'), cut, issues, ticksOf(r.widget).filter(b => b.done).length], [true, [], [], 1], `${family}: เอาติ๊กออกไม่ได้ บอกเหตุอ่านครบ`)
    }
    // ติ๊ก/↻ ไม่สำเร็จ แล้วหน้าจอล็อกวาดภายใน 15 วิ: ยังเห็นงาน (เคยล้มไปเป็น "ยังโหลดไม่ได้")
    const z = world(LIST)
    await z.draw()
    z.off = true
    await z.tap(`done:${uid(1)}`)
    r = await z.draw('accessoryRectangular')
    t.ok(!texts(r.widget).some(s => s.includes('ยังโหลดไม่ได้')) && texts(r.widget).some(s => /คุยงาน|จัดหน้าร้าน|ถ่ายคลิป/.test(s)), `หน้าจอล็อกหลังติ๊กไม่สำเร็จ: ${texts(r.widget)}`)
    // ไอคอนแบบใส (ทุกสีเป็นขาว): เครื่องหมายถูกต้องเป็นรูทะลุวงกลม ไม่ใช่สีขาวทับ
    const y = world(LIST)
    await y.draw()
    r = await y.tap(`done:${uid(1)}`)
    const mark = raw(ticksOf(r.widget)[0].node.backgroundImage).shapes.filter(s => !s.text)
    t.eq(mark.length, 1, 'วงกลมติ๊กแล้ว = รูปทรงเดียว (มีรู)')

    // ขนาดอื่น: กลาง/ใหญ่ติ๊กได้ · เล็ก/แบบสำรอง/แอปรุ่นเก่า/หน้าจอล็อก ไม่มีวงกลม และไม่โชว์งานที่ติ๊กแล้ว
    for (const family of ['medium', 'large']) {
      const x = world(LIST)
      await x.draw(family)
      r = await x.tap(`done:${uid(3)}`, family)
      t.ok(ticksOf(r.widget).some(b => b.id === `undo:${uid(3)}` && b.done) && ticksOf(r.widget).some(b => !b.done), `${family}: ติ๊กได้`)
      t.eq(layoutWidget(r.widget, ...(family === 'medium' ? [378, 170] : [378, 382])).issues, [], `${family}: ลงพอดี`)
    }
    for (const [family, o] of [['small', {}], [FULL, { param: '1' }], [FULL, { param: '2' }], [FULL, { param: '5' }], ['accessoryRectangular', {}]]) {
      const x = world(LIST, o)
      await x.draw(family)
      x.phone.action = { id: `done:${uid(3)}` }; await run(x.phone, FULL, 'ติ๊กจากอีกขนาด'); x.phone.action = null
      r = await x.draw(family)
      t.ok(ticksOf(r.widget).length === 0 && !texts(r.widget).some(s => s.includes('ถ่ายคลิป')), `${family} ${o.param ?? ''}: ไม่มีวงกลม ไม่โชว์งานที่ติ๊กแล้ว`)
    }
    const old = world(LIST)
    old.phone.old = true
    r = await old.draw()
    t.ok(ticksOf(r.widget).length === 0 && ['max', 'bew', 'b.oncloud'].every(n => texts(r.widget).some(s => s.replace(/\u00a0/g, '') === n)), 'แอปรุ่นเก่า: ไม่มีวงกลม ชื่อคนยังอยู่')
    // งานชุดที่จำไว้จากโค้ดรุ่นก่อน (ไม่มี id) ตอนเน็ตหลุด: วาดได้ ไม่มีวงกลม
    const p = world(LIST)
    await p.draw()
    const file = [...p.phone.files.keys()].find(k => k.includes('agenda-jobs'))
    const c = JSON.parse(p.phone.files.get(file))
    p.phone.files.set(file, JSON.stringify({ at: c.at, from: c.from, to: c.to, jobs: c.jobs.map(({ id, ...j }) => j) }))
    p.off = true
    r = await p.draw()
    t.ok(ticksOf(r.widget).length === 0 && seen(r).length === 5, 'ชุดเก่าไม่มี id: เห็นงานครบ ไม่มีวงกลม')
    // id แปลกจากเซิร์ฟเวอร์ / action แปลก: ไม่กลายเป็นคำสั่ง
    const q = world(LIST)
    await q.draw()
    q.sent.length = 0
    for (const id of ['done:', 'done:x', `done:${uid(1)}0`, `drop:${uid(1)}`]) { q.phone.now += 20000; await q.tap(id) }
    t.ok(q.sent.every(x => x.method === 'GET'), 'action แปลก = ดึงงานตามปกติ')
  })

  t.test('ไวที่สุด: รอบแตะไม่วาด ไม่โหลดโค้ด · เซิร์ฟเวอร์ช้า = เห็นติ๊กก่อน แล้วยืนยันรอบถัดไป · แตะกลับเร็วๆ ผลสุดท้ายถูก', async () => {
    const uid = n => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`
    const LIST = [J(D, '14:00', null, 'ถ่ายคลิป', 5, 'bew'), J(D, '19:00', '21:00', 'งานเลี้ยง', 1, 'max')].map((j, i) => ({ ...j, id: uid(i + 1) }))
    const sign = s => { let h = 5381; for (const c of s) for (let i = 0; i < c.length; i++) h = (h * 33 + c.charCodeAt(i)) | 0; return `${(h >>> 0).toString(36)}-${s.length}` }
    const conf = { exports: {} }
    new Function('require', 'module', '__dirname', t.readText('next.config.js'))(createRequire(path.join(t.repo, 'package.json')), conf, t.repo)
    t.eq(conf.exports.env.WIDGET_CODE, sign(fs.readFileSync(path.join(t.repo, 'public/widget/agenda.js'), 'utf8')), 'next.config.js: ลายเซ็นตรงกับไฟล์จริง')
    t.ok(/process\.env\.WIDGET_CODE/.test(t.readText('lib/agendaServer.ts')) && fs.existsSync(path.join(t.repo, 'app/day/loading.tsx')), 'เซิร์ฟเวอร์ส่งลายเซ็น · หน้า /day มีโครงขึ้นทันที')
    /** เซิร์ฟเวอร์ปลอม: jobs จำค่าได้ · lag(q) = มิลลิวินาทีที่ตอบช้า · log = คำขอทั้งหมด */
    const world = (o = {}) => {
      const w = { jobs: LIST.map(j => ({ ...j })), log: [], code: CODE, lag: () => 0, hold: null, ...o }
      w.phone = createPhone({ now: NOW, screen: { width: 440, height: 956 }, server: async (u, q) => {
        const kind = u.endsWith('.js') ? 'code' : q.method
        w.log.push(kind)
        await 0
        const ms = w.lag(kind)
        if (kind === 'code') return { status: 200, body: w.code }
        if (kind === 'POST') {
          const b = JSON.parse(q.body)
          const apply = () => { const j = w.jobs.find(x => x.id === b.id); if (j) j.done = b.done; return !!j }
          if (w.hold) { w.hold.push(apply); w.phone.elapse(ms); return new Promise(() => {}) } // ยังไม่ถึงเซิร์ฟเวอร์
          const found = apply()
          w.phone.elapse(ms)
          return { status: 200, body: JSON.stringify(found ? { ok: true } : { ok: true, note: 'งานนี้ถูกลบไปแล้ว' }) }
        }
        const body = ok(w.jobs, { code: sign(w.code) })
        w.phone.elapse(ms)
        return body
      } })
      w.draw = (family = FULL) => run(w.phone, family, 'วาด')
      w.press = async (id, family = FULL) => { w.phone.action = { id }; const r = await run(w.phone, family, `แตะ ${id}`); w.phone.action = null; w.phone.now += 700; return r }
      w.tap = async (id, family = FULL) => { await w.press(id, family); return w.draw(family) }
      return w
    }
    const state = r => ticksOf(r.widget).map(x => x.done)
    const amber = r => ticksOf(r.widget).map(x => hexOf(raw(x.node.backgroundImage).shapes.find(s => !s.text).fill ?? raw(x.node.backgroundImage).shapes.find(s => !s.text).line) === '#B4690E')
    const has = (r, s) => texts(r.widget).some(x => x.startsWith(s))

    // รอบแตะ: ไม่มีรูป ไม่มีปฏิทิน แต่ถ้าถูกเอาขึ้นจอก็ยังเห็นงานวันนี้ ; ทั้ง 3 แบบแตะ
    for (const id of ['refresh', `done:${uid(1)}`, `undo:${uid(1)}`]) {
      const w = world()
      await w.draw()
      w.log.length = 0
      const r = await w.press(id)
      t.eq([nodes(r.widget).length <= 7, nodes(r.widget).some(n => n.backgroundImage || n.kind === 'WidgetImage'), has(r, 'ตารางงาน') && has(r, '19:00 งานเลี้ยง')], [true, false, true], `${id}: รอบแตะไม่วาดภาพ`)
      t.eq(w.log, id === 'refresh' ? ['GET'] : ['POST'], `${id}: ใช้เน็ตเท่าที่จำเป็น`)
      w.log.length = 0
      t.ok(ticksOf((await w.draw()).widget).length === 2 && w.log.length === 0, `${id}: รอบวาดไม่ใช้เน็ต`)
    }

    // โค้ดชุดเดิมยังล่าสุด: แตะหลังทิ้งไว้ 14 นาที–1 ชม. 49 นาที ไม่ต้องโหลดโค้ดก่อน (เดิมเกิน 14 นาทีต้องโหลดทุกครั้ง)
    for (const min of [16, 59, 61, 109]) {
      const w = world()
      await w.draw(); w.phone.now += 60000; await w.draw() // รอบแรกเพิ่งโหลด รอบถัดไปเทียบลายเซ็น
      w.phone.now += min * 60000
      w.log.length = 0
      await w.tap(`done:${uid(1)}`)
      t.eq(w.log, ['POST'], `ทิ้งไว้ ${min} นาทีแล้วติ๊ก: ไม่โหลดโค้ด`)
    }
    // มีโค้ดใหม่: แตะ ↻ ครั้งเดียวได้หน้าตาใหม่เลย ; รอบปกติ = รอบถัดไป ; ไม่โหลดวนซ้ำ
    for (const how of ['refresh', 'draw']) {
      const w = world()
      await w.draw(); w.phone.now += 60000; await w.draw()
      w.code = CODE.replace("say(add, '+'", "say(add, 'ใหม่'")
      w.phone.now += 5 * 60000
      w.log.length = 0
      if (how === 'refresh') await w.press('refresh'); else { await w.draw(); w.phone.now += 5 * 60000 }
      const r = await w.draw()
      t.ok(texts(r.widget).includes('ใหม่') && w.log.filter(x => x === 'code').length === 1, `${how}: ได้โค้ดใหม่ ${w.log}`)
      w.phone.now += 60000; await w.draw()
      w.log.length = 0
      for (let i = 0; i < 5; i++) { w.phone.now += 20 * 60000; await w.draw() }
      t.eq(w.log, Array(5).fill('GET'), `${how}: ชุดใหม่แล้ว ไม่โหลดซ้ำ`)
    }
    // เซิร์ฟเวอร์ไม่บอกลายเซ็น (build อ่านไฟล์ไม่ได้): มาโหลดเองทุก ~15 นาทีแบบเดิม
    const plain = createPhone({ now: NOW, server: server(() => ok(LIST)) })
    await run(plain, 'medium', 'แรก'); plain.now += 60000; await run(plain, 'medium', 'สอง'); plain.now += 15 * 60000
    t.ok((await run(plain, 'medium', 'สาม')).requests.some(q => q.url.endsWith('.js')), 'ไม่มีลายเซ็น = แบบเดิม')

    // เซิร์ฟเวอร์ตอบช้า 3 วิ แต่บันทึกแล้ว: รอไม่ถึงวินาที เห็นติ๊กสีส้ม "รอส่ง" ; รอบถัดไปยืนยันโดยไม่ส่งซ้ำ
    let w = world({ lag: k => (k === 'POST' ? 3000 : 0) })
    await w.draw()
    w.log.length = 0
    let r = await w.tap(`done:${uid(1)}`)
    t.eq([state(r), amber(r), has(r, 'รอส่ง ↻'), has(r, '✓'), w.log], [[true, false], [true, false], true, false, ['POST']], 'ตอบช้า: เห็นติ๊กทันที บอกว่ารอส่ง')
    t.eq(layoutWidget(r.widget, 378, 611).cut, [], 'รอส่ง: อ่านครบ')
    t.ok(raw(r.widget.refreshAfterDate).getTime() - w.phone.now <= 300000, 'รอส่ง: ขอวาดใหม่เร็วขึ้น')
    w.log.length = 0
    r = await w.tap('refresh')
    t.eq([state(r), amber(r), has(r, '✓'), w.log], [[true, false], [false, false], true, ['GET']], 'แตะ ↻: เซิร์ฟเวอร์มีแล้ว = เขียว ไม่ส่งซ้ำ')

    // ตอบทันในเวลา: ✓ เขียวเลย
    w = world({ lag: k => (k === 'POST' ? 600 : 0) })
    await w.draw()
    r = await w.tap(`done:${uid(1)}`)
    t.eq([state(r), amber(r), has(r, '✓')], [[true, false], [false, false], true], 'ตอบใน 0.6 วิ: ยืนยันแล้ว')

    // ติ๊กแล้วแตะกลับทันที ระหว่างที่คำสั่งแรกยังค้างกลางทางและไปถึงทีหลัง: ผลสุดท้าย = ยังไม่เสร็จ ทั้งสองฝั่ง
    w = world({ lag: () => 2000, hold: [] })
    await w.draw()
    await w.tap(`done:${uid(1)}`)
    const stuck = w.hold
    Object.assign(w, { hold: null, lag: () => 0 })
    r = await w.tap(`undo:${uid(1)}`)
    t.eq(state(r), [false, false], 'แตะกลับ: เอาออกทันที')
    stuck.forEach(f => f()) // คำสั่งแรกเพิ่งถึงเซิร์ฟเวอร์
    t.eq(w.jobs[0].done, true, '(จำลอง) เซิร์ฟเวอร์กลายเป็นเสร็จ')
    w.phone.now += 5 * 60000
    r = await w.draw()
    t.eq([w.jobs[0].done, state(r), has(r, 'รอส่ง')], [false, [false, false], false], 'รอบถัดไปแก้ให้ตรงกับที่แตะครั้งสุดท้าย')

    // ค้างส่งแล้วงานถูกลบจากอีกเครื่อง: หายไปเฉยๆ ไม่ค้าง "รอส่ง" ; เซิร์ฟเวอร์ไม่รับตอนส่งซ้ำ = บอกเหตุ
    w = world({ lag: () => 2000, hold: [] })
    await w.draw()
    await w.tap(`done:${uid(1)}`)
    Object.assign(w, { hold: null, lag: () => 0, jobs: w.jobs.slice(1) })
    w.phone.now += 60000
    r = await w.draw()
    t.eq([state(r), has(r, 'รอส่ง'), has(r, '↻')], [[false], false, true], 'งานที่ค้างส่งถูกลบไปแล้ว')
    w = world({ lag: () => 2000, hold: [] })
    await w.draw()
    await w.tap(`done:${uid(1)}`)
    w.hold = null
    const real = w.phone.server
    w.phone.server = async (u, q) => (q.method === 'POST' ? { status: 200, body: JSON.stringify({ ok: true, note: 'งานนี้ถูกลบไปแล้ว' }) } : real(u, q))
    r = await w.tap('refresh')
    t.eq([state(r), has(r, 'ติ๊กไม่ได้ งานนี้ถูกลบไปแล้ว'), has(r, 'รอส่ง')], [[false, false], true, false], 'ส่งซ้ำแล้วไม่รับ: บอกเหตุ ไม่ค้าง')
    // ค้างเกิน 12 ชม. = เลิกส่ง เชื่อเซิร์ฟเวอร์
    w = world({ lag: () => 2000, hold: [], jobs: [...LIST, { ...LIST[0], id: uid(9), day: NEXT, start: '23:00' }] })
    await w.draw()
    await w.tap(`done:${uid(9)}`)
    Object.assign(w, { hold: null, lag: () => 0, log: [] })
    w.phone.now += 13 * HOUR
    r = await w.draw()
    t.ok(!w.log.includes('POST') && !w.jobs[2].done && !has(r, 'รอส่ง'), 'ค้างเกิน 12 ชม.: ไม่ส่งแล้ว')

    // ---- คนที่แก้ทีหลังชนะเสมอ : ติ๊กที่บันทึกแล้วแต่คำตอบมาช้า ห้ามถูกส่งซ้ำไปทับ ----
    /** แก้จากหน้าเว็บ/อีกเครื่อง ; เซิร์ฟเวอร์บอกอายุการแก้ (b.oncloud ไม่บอก) */
    const aged = (o = {}) => {
      const w = world({ lag: k => (k === 'POST' ? 3000 : 0), ...o })
      const real = w.phone.server
      const at = {}
      w.edit = (i, over) => { Object.assign(w.jobs[i], over); at[w.jobs[i].id] = w.phone.now }
      w.phone.server = async (u, q) => {
        if (q.method === 'POST' && !w.hold) at[JSON.parse(q.body).id] = w.phone.now
        const r = await real(u, q)
        if (q.method === 'POST' || u.endsWith('.js')) return r
        const j = JSON.parse(r.body)
        for (const x of j.jobs) if (at[x.id] && x.by !== 'b.oncloud') x.age = w.phone.now - at[x.id]
        return { ...r, body: JSON.stringify(j) }
      }
      return w
    }
    for (const [who, over, wait, want] of [
      ['ติ๊กผิด แล้วไปเอาออกในหน้าเว็บ', { done: false }, 20000, false],
      ['ย้ายไปวันอื่น = ยังไม่เสร็จ', { day: NEXT, done: false }, 60000, false],
      ['ไม่มีใครแก้ต่อ', null, 60000, true],
    ]) {
      const w = aged()
      await w.draw()
      await w.tap(`done:${uid(1)}`)
      w.phone.now += wait
      if (over) w.edit(0, over)
      w.phone.now += 15000
      w.log.length = 0
      const r = await w.tap('refresh')
      t.eq([w.jobs[0].done, w.log, has(r, 'รอส่ง'), state(r)[0]], [want, ['GET'], false, want], `${who}: เชื่อเซิร์ฟเวอร์ ไม่ส่งซ้ำ`)
    }
    // b.oncloud ไม่มีเวลาแก้: ไม่รู้ผลเกิน 15 นาที = เชื่อเซิร์ฟเวอร์ ; ส่งไม่ถึงแน่ๆ (ไม่มีเน็ต) = ยังส่งให้
    for (const [lost, min, sent] of [[false, 5, true], [false, 20, false], [true, 20, true], [true, 180, true]]) {
      const w = aged({ jobs: LIST.map((j, i) => ({ ...j, by: i ? 'max' : 'b.oncloud' })) })
      await w.draw()
      const real = w.phone.server
      w.phone.server = async (u, q) => { if (q.method !== 'POST') return real(u, q); if (lost) throw new Error('offline'); await 0; w.phone.elapse(3000); return new Promise(() => {}) }
      await w.tap(`done:${uid(1)}`)
      w.phone.server = real
      w.phone.now += min * 60000
      w.log.length = 0
      const r = await w.draw()
      t.eq([w.log.includes('POST'), w.jobs[0].done, has(r, 'รอส่ง')], [sent, sent, false], `b.oncloud ${lost ? 'ไม่มีเน็ต' : 'ไม่รู้ผล'} ${min} นาที: ${sent ? 'ส่งให้' : 'เชื่อเซิร์ฟเวอร์'}`)
    }
    w = aged({ jobs: LIST.map((j, i) => ({ ...j, by: i ? 'max' : 'b.oncloud' })) })
    await w.draw()
    await w.tap(`done:${uid(1)}`)
    w.edit(0, { day: NEXT, done: false })
    w.phone.now += 60000
    w.log.length = 0
    await w.draw()
    t.eq([w.log, w.jobs[0].done], [['GET'], false], 'b.oncloud ย้ายวันถ่าย: ไม่ติ๊กเสร็จให้วันใหม่')
    // ติ๊ก → เอาออก → ↻ ใน 3 วิ ขณะที่คำสั่งแรกยังเดินทาง แล้วไปถึงทีหลังสุด: รอบถัดไปแก้กลับให้
    w = aged({ lag: () => 2000, hold: [] })
    await w.draw()
    await w.tap(`done:${uid(1)}`)
    const slow = w.hold
    Object.assign(w, { hold: null, lag: () => 0 })
    await w.tap(`undo:${uid(1)}`)
    await w.tap('refresh')
    w.phone.now += 7000
    slow.forEach(f => f())
    w.edit(0, {}) // เวลาแก้ล่าสุด = ตอนที่คำสั่งแรกไปถึง
    t.eq(w.jobs[0].done, true, '(จำลอง) คำสั่งแรกไปถึงหลัง ↻')
    w.phone.now += 5 * 60000
    r = await w.draw()
    t.eq([w.jobs[0].done, state(r), has(r, 'รอส่ง')], [false, [false, false], false], 'คำสั่งแรกมาถึงหลัง ↻: แก้กลับตามที่แตะครั้งสุดท้าย')
    // แตะวงเดิม 2 ทีซ้อนกัน คำสั่งเดียวกัน บันทึกสำเร็จทั้งคู่: ไม่ค้าง "รอส่ง"
    w = world()
    await w.draw()
    const straight = w.phone.server
    let twice = 0
    w.phone.server = async (u, q) => {
      if (q.method === 'POST' && !twice++) { const a = w.phone.action; w.phone.now += 100; w.phone.action = { id: `done:${uid(1)}` }; await run(w.phone, FULL, 'ทีที่ 2'); w.phone.action = a }
      return straight(u, q)
    }
    r = await w.tap(`done:${uid(1)}`)
    t.eq([state(r), amber(r), has(r, 'รอส่ง'), w.log.filter(k => k === 'POST').length], [[true, false], [false, false], false, 2], 'แตะซ้ำเร็วๆ: ยืนยันแล้วเป็นสีเขียว')
    // เครื่องเต็ม จำติ๊กไว้ไม่ได้: รอคำตอบจริง แล้วเห็นผลที่ถูก
    w = world({ lag: k => (k === 'POST' ? 1500 : 0) })
    await w.draw()
    w.phone.readOnly = true
    r = await w.tap(`done:${uid(1)}`)
    t.eq([w.jobs[0].done, w.log.at(-1), ticksOf(r.widget).some(x => x.id === `done:${uid(1)}`)], [true, 'GET', false], 'เครื่องเต็ม: ไม่โชว์ว่ายังไม่เสร็จ')
    const quickly = w.phone.server
    w.phone.server = async (u, q) => { if (q.method === 'POST') { await 0; w.phone.elapse(1400); await new Promise(done => setTimeout(done, 40)) } return quickly(u, q) }
    await w.press(`done:${uid(2)}`)
    t.eq(w.jobs[1].done, true, 'เครื่องเต็ม: รอจนบันทึกจริงก่อนวาด')

    // ---- โค้ดชุดใหม่ที่พังตอนวาด : แตะแล้วต้องไม่เสียชุดดี ไม่โหลดซ้ำทุกครั้งที่แตะ ; ชุดที่แก้แล้วมาถึงเองทันที ----
    for (const [how, bad] of [['พังตอนวาด', CODE.replace('  const jobs = data ? data.jobs : []', "  throw new Error('draw')")], ['พังตั้งแต่ต้น', "throw new Error('x')"], ['ไวยากรณ์ผิด', 'const = (']]) for (const id of ['refresh', `done:${uid(1)}`]) {
      const w = world()
      await w.draw(); w.phone.now += 60000; await w.draw()
      w.code = bad
      w.phone.now += 20 * 60000
      await w.draw() // รู้แล้วว่ามีชุดใหม่
      w.phone.now += 60000
      for (let i = 0; i < 3; i++) { const r = await w.tap(id === `done:${uid(1)}` && i % 2 ? `undo:${uid(1)}` : id); t.ok(ticksOf(r.widget).length === 2, `${how} แตะ ${id} ครั้งที่ ${i + 1}: ยังเห็นงาน`); w.phone.now += 60000 }
      w.log.length = 0
      for (let i = 0; i < 6; i++) { await w.tap('refresh'); w.phone.now += 60000 }
      t.eq(w.log.filter(k => k === 'code').length, 0, `${how} หลังแตะ ${id}: แตะต่อไม่โหลดซ้ำ`)
      w.log.length = 0
      for (let i = 0; i < 3; i++) { w.phone.now += 20 * 60000; await w.draw(); w.log.length = 0; await w.tap('refresh'); await w.tap('refresh'); t.eq(w.log, ['GET', 'GET'], `${how}: หลังรอบปกติ แตะแล้วไม่โหลดโค้ดซ้ำ`) }
      for (let i = 0; i < 24; i++) { w.phone.now += 20 * 60000; t.ok(ticksOf((await w.draw()).widget).length === (w.jobs[0].done ? 1 : 2) || i >= 10, `${how}: รอบปกติยังวาดได้`) }
      t.ok(w.log.filter(k => k === 'code').length <= 24, `${how}: โหลดไม่เกินรอบละครั้ง`)
      w.code = CODE.replace("say(add, '+'", "say(add, 'ใหม่'")
      w.phone.now += 20 * 60000; await w.draw(); w.phone.now += 5 * 60000
      t.ok(texts((await w.draw()).widget).includes('ใหม่'), `${how}: ชุดที่แก้แล้วมาถึงเอง`)
    }

    // จับเวลาไม่ได้: รอคำตอบตามปกติ ไม่ล้ม
    w = world({ code: CODE.replaceAll('Timer.schedule', 'Nothing.schedule') })
    await w.draw()
    r = await w.tap(`done:${uid(1)}`)
    t.eq([state(r), has(r, '✓')], [[true, false], true], 'ไม่มีตัวจับเวลา: ยังติ๊กได้')
  })

  t.test('widget จริงคุยกับ API จริง (ต่อกันได้พอดี)', async () => {
    const db = async () => ({ data: [row(D, { title: 'จากฐานข้อมูล', start: '13:00', by: 'ต้นกล้า' })], error: null })
    const phone = createPhone({ now: NOW, server: async (u, q) => {
      if (u.endsWith('.js')) return { status: 200, body: CODE }
      const res = await S.handleWidgetRequest(new Request(u, { headers: q.headers }), db, async () => false, D)
      return { status: res.status, body: await res.text() }
    } })
    const T = texts((await run(phone, 'medium', 'ของจริงทั้งคู่')).widget)
    t.ok(T.includes('จากฐานข้อมูล') && T.includes('ต้นกล้า') && T.includes('13:00'), 'เห็นงานและชื่อคนลง')
  })

  // -------------------------------------------------------------------------
  t.test('หน้า /agenda/connect: ป้ายชื่อกุญแจ · Scriptable เป็นหลัก Claude พับไว้ · โค้ดไม่โผล่ก่อนกด', async () => {
    const fake = (globalThis.__agendaScriptableFake = {})
    const STUBS = {
      'next/headers': 'const f=globalThis.__agendaScriptableFake;export const cookies=()=>f.cookies;export const headers=()=>f.headers',
      '@/lib/supabase/server': 'export const createClient=()=>globalThis.__agendaScriptableFake.supabase',
      '@/lib/auth/permissions': 'export const getSession=async()=>({can:true});export const isAgendaStaff=()=>true',
    }
    const data = s => ({ url: 'data:text/javascript,' + encodeURIComponent(s), format: 'module', shortCircuit: true })
    registerHooks({
      resolve(specifier, context, next) {
        const from = context.parentURL ?? ''
        if (specifier.endsWith('/connect/actions.ts?widget')) return { url: specifier, format: 'module', shortCircuit: true }
        if (from.endsWith('/connect/actions.ts?widget') && specifier in STUBS) return data(STUBS[specifier])
        if (from.endsWith('/connect/ConnectClient.tsx') && specifier === 'next/navigation') return data('export const useRouter=()=>({refresh(){}})')
        if (from.endsWith('/connect/ConnectClient.tsx') && specifier === './actions') return data('export const createWidgetLinkAction=0,forgetLinkAction=0,rememberDeviceAction=0')
        return next(specifier, context)
      },
    })
    const { createWidgetLinkAction } = await import(new URL('../../app/(agenda)/agenda/connect/actions.ts?widget', import.meta.url).href)
    const label = async (ua, ...args) => {
      let sent = null
      fake.headers = new Headers({ 'user-agent': ua })
      fake.supabase = { rpc: async (fn, a) => { sent = [fn, a.p_kind, a.p_label]; return { data: KEY, error: null } } }
      t.eq(await createWidgetLinkAction(...args), { ok: true, token: KEY }, 'ได้กุญแจ')
      return sent
    }
    const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Version/18.0 Mobile/15E148 Safari/604.1'
    const MAC = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 Version/18.0 Safari/605.1.15'
    t.eq(await label(IPHONE, 'scriptable', true), ['agd_link_new', 'widget', 'widget Scriptable · ไอโฟน'], 'ไอโฟน')
    t.eq(await label(MAC, 'scriptable', true), ['agd_link_new', 'widget', 'widget Scriptable · ไอแพด'], 'ไอแพด')
    t.eq(await label(MAC, 'scriptable', false), ['agd_link_new', 'widget', 'widget Scriptable'], 'สร้างจากคอม = ไม่เดาเครื่อง')
    t.eq(await label(IPHONE, 'claude', true), ['agd_link_new', 'widget', 'แอป Claude (widget)'], 'แอป Claude ชื่อเดิม')
    t.eq(await label(IPHONE, { x: 1 }), ['agd_link_new', 'widget', 'แอป Claude (widget)'], 'ค่าแปลก = แบบเดิม')

    const require = createRequire(path.join(t.repo, 'package.json'))
    const { renderToStaticMarkup } = require('react-dom/server')
    const { createElement } = require('react')
    const { default: ConnectClient } = await t.load('app/(agenda)/agenda/connect/ConnectClient.tsx')
    const { default: ScriptableSetup } = await t.load('app/(agenda)/agenda/connect/ScriptableSetup.tsx')
    const link = (id, kind, name) => ({ id, kind, label: name, created_at: '2026-12-23T00:00:00Z', last_used_at: null })
    const page = props => renderToStaticMarkup(createElement(ConnectClient, { links: [link(DEV_ID, 'device', 'ไอโฟน · Safari'), link(ID, 'widget', 'widget Scriptable · ไอโฟน'), link('3', 'widget', 'แอป Claude (widget)')], problem: '', thisId: '', ...props }))

    let html = page()
    const order = ['เครื่องที่จำไว้', 'widget บน iPhone (แอป Scriptable)', 'สร้างโค้ด widget', 'scriptable:///add', 'แก้ไขวิดเจ็ต', '>widget ที่ใช้อยู่<', 'widget Scriptable · ไอโฟน', 'แอป Claude (widget)', '<details', 'ใช้กับ widget ของแอป Claude แทน', 'สร้างลิงก์เชื่อม']
    t.ok(html.includes('ให้ยกเลิกทั้งในรายการนี้ และใน “widget ที่ใช้อยู่” ด้านล่าง'), 'เครื่องหาย = ยกเลิก 2 ที่')
    for (const f of ['ConnectClient', 'ScriptableSetup']) t.ok(t.readText(`app/(agenda)/agenda/connect/${f}.tsx`).includes('ใครมีก็เปิดตารางงานของคุณได้ทั้งหมด (อ่านรายละเอียด เพิ่ม แก้ และลบ) ห้ามส่งให้ใคร'), `${f} เตือนตรงความจริง`)
    t.eq(order.map(s => html.indexOf(s)).every((n, i, a) => n > (a[i - 1] ?? -1)), true, `ลำดับในหน้า ${order.map(s => html.indexOf(s))}`)
    t.ok(!/<details[^>]*\bopen\b/.test(html), 'ของแอป Claude พับไว้')
    t.ok(html.includes('สร้างโค้ดของตัวเอง') && html.includes('ช้าไปหลายนาที'), 'บอกว่าแต่ละคนสร้างเอง + widget อัปเดตช้าได้')
    t.ok(!html.includes('<textarea') && !/w_[0-9a-f]/.test(html), 'ยังไม่กด = ไม่มีโค้ด')
    html = page({ links: [], problem: '' })
    t.ok(html.includes('ยังไม่มี widget ที่เชื่อมไว้') && html.includes('ยังไม่มีเครื่องที่จำไว้'), 'ว่าง')
    html = page({ links: null, problem: 'ต่อไม่ได้' })
    t.ok(html.includes('role="alert"') && html.includes('โหลดใหม่') && !html.includes('ยังไม่มี'), 'โหลดไม่ได้ = ปุ่มลองใหม่ ไม่ใช่ "ไม่มี"')

    html = renderToStaticMarkup(createElement(ScriptableSetup, { code: LOADER, creating: false, disabled: false, onCreate() {}, onHide() {}, note: null }))
    const area = /<textarea([^>]*)>([\s\S]*?)<\/textarea>/.exec(html)
    t.ok(/readOnly|readonly/.test(area[1]) && area[2].replace(/&quot;/g, '"').replace(/&#x27;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&').trim() === LOADER.trim(), 'โค้ดในช่องตรงกับที่ต้องวาง')
    t.ok(html.includes('คัดลอกโค้ด') && html.includes('เหมือนกุญแจ') && html.includes('แสดงครั้งเดียว'), 'ปุ่มคัดลอก + คำเตือน')
    t.ok(html.includes('แผ่นขาวว่าง') && html.includes('พิมพ์เลข 5 ในช่อง Parameter'), 'จอขาว = บอกทางแก้ (Parameter 5)')
    // Safari: ต้องสั่งคัดลอกก่อน await ใดๆ ในการแตะ
    const box = t.readText('app/(agenda)/agenda/connect/CodeBox.tsx')
    t.ok(!/async function copy|await /.test(box.split('function copy()')[1].split('\n  }\n')[0]) && box.includes("execCommand('copy')"), 'คัดลอกในจังหวะแตะ + ทางสำรอง')
  })
}
