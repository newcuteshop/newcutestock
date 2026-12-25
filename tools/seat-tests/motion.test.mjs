// ตัวเลขวิ่ง/กราฟวิ่ง: ตัวเลขสุดท้ายต้องเป็นข้อความเดิมทุกตัวอักษร และค่าเริ่มต้นของทุกอย่าง = เห็นค่าจริงเต็ม
import fs from 'node:fs'
import path from 'node:path'
import { createRequire } from 'node:module'
import { installTsxHooks } from './lib/tsx-hooks.mjs'

installTsxHooks()

export default async function (t) {
  const require = createRequire(path.join(t.repo, 'package.json'))
  const { createElement } = require('react')
  const { renderToStaticMarkup } = require('react-dom/server')
  const { parseCountText, countTextAt, easeOut } = await t.load('lib/countUp.ts')
  const { baht } = await t.load('lib/format.ts')

  t.test('ข้อความ → ตัวเลข → ข้อความ ต้องได้ข้อความเดิมทุกตัวอักษร', () => {
    const list = ['฿0', '฿1', '-฿2,500', '฿52,000.75', '฿9,900.5', '1,234,567 บิล', '87%', '45.5%', '12 รายการ', '฿999', '1,000', '0', '฿0.25']
    let seed = 7
    for (let i = 0; i < 4000; i++) { seed = (seed * 48271) % 2147483647; list.push(baht((seed % 2 ? 1 : -1) * (seed % 1_000_000_000) / 100)) }
    for (const text of list) { const p = parseCountText(text); t.ok(p && countTextAt(p, p.value) === text, `${text} → ${p && countTextAt(p, p.value)}`) }
  })

  t.test('ข้อความที่ไม่ใช่ตัวเลขชุดเดียว = ไม่วิ่ง', () => {
    for (const text of ['', '-', 'หมด', '3 จาก 10', '26/12/2569', '10:30', '08-1234', '0812345678', '012', '1,23', '12,3456', '฿1,000 – ฿2,000', '26 ธ.ค. 2569']) t.eq(parseCountText(text), null, text)
    t.eq(countTextAt(parseCountText('2569'), 2569), '2569', 'ปี/รหัสไม่ถูกเติมจุลภาค')
  })

  t.test('ระหว่างทาง: ไม่เกินค่าจริง ไม่ย้อน จำนวนทศนิยมเท่าเดิม', () => {
    const p = parseCountText('฿52,000.75')
    let last = -1
    for (let i = 0; i <= 60; i++) {
      const v = p.value * easeOut(i / 60)
      t.ok(v >= last && v <= p.value + 1e-6, `เฟรม ${i}`); last = v
      t.ok(/^฿[\d,]+\.\d{2}$/.test(countTextAt(p, v)), countTextAt(p, v))
    }
    t.eq(easeOut(1), 1); t.eq(easeOut(5), 1); t.eq(easeOut(-1), 0)
  })

  t.test('หน้าเว็บจากเซิร์ฟเวอร์ (ก่อนสคริปต์) มีตัวเลข/แถบจริงครบ', async () => {
    const { default: CountUp } = await t.load('components/motion/CountUp.tsx')
    const { default: GrowBar } = await t.load('components/motion/GrowBar.tsx')
    t.eq(renderToStaticMarkup(createElement(CountUp, { text: '฿52,000.75', className: 'x' })), '<span data-cu="" class="cu x">฿52,000.75</span>')
    for (const [pct, w] of [[42.5, '42.5%'], [-3, '0%'], [180, '100%'], [NaN, '0%']]) t.ok(renderToStaticMarkup(createElement(GrowBar, { pct })).includes(`width:${w}`), `${pct}`)
    t.ok(renderToStaticMarkup(createElement(GrowBar, { pct: 40, label: 'คืบหน้า' })).includes('role="progressbar"'))
  })

  t.test('ทางหนีของการเคลื่อนไหว: ลดการเคลื่อนไหว/พิมพ์/ซ่อนแท็บ/หมดเวลา', () => {
    const css = t.readText('app/globals.css'), core = t.readText('components/motion/motionCore.ts'), up = t.readText('components/motion/CountUp.tsx')
    t.ok(/@media print \{\s*\.cu, \.cu\[data-cu=''\], \.grow-x, \.grow-y, \.rise-in \{ animation: none !important; \}/.test(css), 'พิมพ์เห็นเต็ม')
    t.ok(/prefers-reduced-motion: reduce/.test(core) && /beforeprint/.test(core) && /visibilitychange/.test(core))
    t.ok(/setTimeout\(done, ms \+ \d+\)/.test(up) && /node\.nodeValue !== text\) node\.nodeValue = text/.test(up), 'จบที่ข้อความจริงเสมอ')
    // ทุกที่ที่เขียนตัวเลขลงหน้า ต้องเป็นข้อความจริง หรือค่าระหว่างทางของข้อความจริงเท่านั้น
    const writes = [...up.matchAll(/nodeValue = (.+?)(?:\n|$| \})/g)].map(m => m[1])
    t.eq([writes.filter(w => w === 'text').length, writes.filter(w => w === 'countTextAt(target, v)' || w === 'countTextAt(target, from)').length, writes.length], [2, 2, 4], writes.join(' | '))
    t.ok(/t >= 1\) \{ done\(\); return \}/.test(up), 'ครบเวลา = เรียกตัวจบ')
  })

  t.test('ห้ามใช้ตัวเลขวิ่งในเอกสาร/ใบเสร็จ/รูปบันทึกออก', () => {
    const all = ['components', 'app'].flatMap(d => fs.readdirSync(path.join(t.repo, d), { recursive: true }).map(f => `${d}/${String(f).replaceAll('\\', '/')}`)).filter(f => f.endsWith('.tsx'))
    t.ok(all.length > 200, `ไฟล์หน้าจอ ${all.length}`)
    const paper = f => /Doc\.tsx$|\/(docs|print)\/|Receipt|Poster|DayScheduleImage|ExportPng/.test(f)
    t.ok(all.filter(paper).length > 10)
    const bad = all.filter(f => paper(f) && /motion\/(CountUp|GrowBar|InView)/.test(t.readText(f)))
    t.eq(bad.join(','), '')
  })

  t.test('ยอดเงิน: มีเศษสตางค์ = สองหลักเสมอ · เต็มบาทเหมือนเดิม · ปัดเท่าเดิมทุกค่า', () => {
    for (const [n, x] of [[9900.5, '฿9,900.50'], [30949.25, '฿30,949.25'], [1234, '฿1,234'], [0.5, '฿0.50'], [-50, '-฿50'], [-1500.1, '-฿1,500.10'], [999.999, '฿1,000'], [0.004, '฿0'], [-0.001, '฿0'], ['12.3', '฿12.30'], [null, '฿0'], [NaN, '฿0']]) t.eq(baht(n), x)
    const old = new Intl.NumberFormat('th-TH', { maximumFractionDigits: 2 }); let seed = 11
    for (let i = 0; i < 3000; i++) {
      seed = (seed * 48271) % 2147483647; const n = (seed % 9_999_999) / 1000, a = baht(n), b = '฿' + old.format(n)
      t.ok(a === b || a === b + '0', `${n} → ${a} / ${b}`); t.ok(!a.includes('.') || /\.\d\d$/.test(a), a)
    }
  })

  t.test('คลาส max-* ไม่มีใน CSS ของแอปนี้ (มีจอพิเศษ w1150) · ลิงก์ในหน้าเดียวกันที่เพิ่มใหม่ใช้ SectionLink', () => {
    const files = ['components', 'app'].flatMap(d => fs.readdirSync(path.join(t.repo, d), { recursive: true }).map(f => `${d}/${String(f).replaceAll('\\', '/')}`)).filter(f => f.endsWith('.tsx'))
    t.eq(files.filter(f => /["'`\s]max-(sm|md|lg|xl|2xl|w\d+):[a-z[]/.test(t.readText(f).replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, ''))).join(','), '')
    t.eq((t.readText('components/rental/booking/BookingDetailClient.tsx').match(/<SectionLink href="#bk-payments-section"/g) ?? []).length, 2)
    t.ok(/id="bk-payments-section"/.test(t.readText('components/rental/booking/BookingLists.tsx')) && /id="low-stock"/.test(t.readText('app/(dashboard)/dashboard/page.tsx')), 'ปลายทางของลิงก์มีจริง')
  })
}
