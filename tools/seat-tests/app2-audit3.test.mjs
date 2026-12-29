// 12/12/2569 ผลตรวจบัครอบ 3 กลุ่ม app2 (บอส: "ตรวจบัคและแก้ไขทุกระบบให้สะอาด100% แต่ไม่ให้มีผลกระทบกับข้อมูลในระบบ") — แอปล้วน ไม่มี SQL
// - R1-L15 คลาส min-[…]: ของ Tailwind ไม่เคยสร้าง CSS (screens มี wide แบบ raw) → จุดตัดหน้าจอชื่อ w1150/w1400/w1800/w2200 ใน tailwind.config.ts
//          จอแคบคงเดิมทุกจุด: ตรวจด้วย CSS ที่ Tailwind สร้างจริง (คลาสเดิม+config เดิม เทียบ คลาสใหม่+config ใหม่) ที่ความกว้างต่างๆ
// - R2-L17 แถบสรุปล่างหน้ารอบนับที่จอ 375: 4 ช่องเท่ากันทำ "+N / -N" ล้นทับมูลค่าต่าง
// - R2-L16 ลบหมวดแล้วรอบนับที่นับหมวดนั้นกลายเป็น "ทุกหมวดหมู่" + แท็บ "ยังไม่นับ" เป็นสินค้าทั้งร้าน → เครื่องที่เคยเห็นจำหมวดไว้
// - R1-L3/R1-L16 หน้า 404 รากพาแขก (/seat/…, /wedding-status/…) ไปหน้าเข้าสู่ระบบของร้าน → การ์ดสำหรับแขก ไม่มีประตูเข้าระบบ
// ข้อมูลสมมติทั้งหมด (ชื่อหมวด/รหัสสุ่ม) · ไม่แตะเน็ต/ฐานข้อมูล
import { createRequire, registerHooks } from 'node:module'
import path from 'node:path'
import { installTsxHooks } from './lib/tsx-hooks.mjs'

// คอมโพเนนต์ที่ทดสอบนำเข้า next/link / next/navigation / next/headers — Node หาแบบไม่มีนามสกุลไม่เจอ → ชี้ไปไฟล์ .js เฉพาะในชุดทดสอบนี้
let nextShim = false
function installNextShim() {
  if (nextShim) return
  nextShim = true
  registerHooks({
    resolve(specifier, context, next) {
      if (specifier === 'next/link' || specifier === 'next/navigation' || specifier === 'next/headers') return next(`${specifier}.js`, context)
      return next(specifier, context)
    },
  })
}

const COUNT_DIR = 'app/(dashboard)/stock/count'
const COUNT_CLIENT = `${COUNT_DIR}/[id]/CountClient.tsx`
const LIST_CLIENT = `${COUNT_DIR}/StockCountsClient.tsx`

// รหัสสมมติ (uuid / รหัสงาน 32 ตัว / โทเคน 64 ตัว)
const COUNT_A = '11111111-2222-4333-8444-555555555555'
const COUNT_B = '66666666-7777-4888-9999-aaaaaaaaaaaa'
const COUNT_C = 'bbbbbbbb-cccc-4ddd-8eee-ffffffffffff'
const CAT_SHIRT = '0a0a0a0a-1b1b-4c2c-8d3d-4e4e4e4e4e4e'
const CAT_PANTS = '9f9f9f9f-8e8e-4d7d-8c6c-5b5b5b5b5b5b'
const SLUG = '0123456789abcdef0123456789abcdef'
const TOKEN = 'ab'.repeat(32)

// ----- ตัวช่วยอ่าน CSS ที่ Tailwind สร้าง: ค่าที่ใช้จริงของ element (class เดี่ยว, specificity เท่ากัน → กฎหลังชนะ) -----
function unescapeCss(sel) {
  return sel.replace(/\\([0-9a-fA-F]{1,6}) ?/g, (_, hex) => String.fromCodePoint(parseInt(hex, 16))).replace(/\\(.)/g, '$1')
}
// เงื่อนไข @media: ความกว้าง (min/max-width px) + จอแนวนอน (min-aspect-ratio ถือว่าผ่านเมื่อ landscape) ; อื่นๆ (hover ฯลฯ) = ไม่นับ
function mediaMatches(params, width, landscape) {
  const conds = params.split(/\band\b/).map(s => s.trim()).filter(Boolean)
  return conds.every(c => {
    let m = /^\(min-width:\s*(\d+)px\)$/.exec(c)
    if (m) return width >= Number(m[1])
    m = /^\(max-width:\s*(\d+)px\)$/.exec(c)
    if (m) return width <= Number(m[1])
    if (/^\(min-aspect-ratio:/.test(c)) return landscape
    return false
  })
}

export default async function (t) {
  installTsxHooks()
  installNextShim()
  const req = createRequire(path.join(t.repo, 'package.json'))
  const postcss = req('postcss')
  const tailwind = req('tailwindcss')
  const defaultTheme = req('tailwindcss/defaultTheme')
  const config = (await t.load('tailwind.config.ts')).default

  // config เดิม (ก่อน 12/12/2569): screens ค่าเริ่มต้นของ Tailwind + extend.screens.wide
  const oldConfig = { ...config, theme: { ...config.theme, extend: { ...config.theme.extend, screens: { wide: config.theme.screens.wide } } } }
  delete oldConfig.theme.screens

  async function compile(cfg, classes) {
    const out = await postcss([tailwind({ ...cfg, content: [{ raw: `<div class="${classes}"></div>`, extension: 'html' }], corePlugins: { preflight: false } })])
      .process('@tailwind utilities;', { from: undefined })
    return out.css
  }
  // ค่าของ property ที่ element ที่มีคลาสชุดนี้ได้จริงที่ความกว้าง width (null = ไม่มีกฎ)
  function computed(css, classes, prop, width, landscape = true) {
    const set = new Set(classes.split(/\s+/).filter(Boolean))
    let val = null
    postcss.parse(css).walkDecls(prop, d => {
      const rule = d.parent
      if (!rule || rule.type !== 'rule') return
      const sel = rule.selector.trim()
      if (!sel.startsWith('.') || /[\s>+~]/.test(unescapeCss(sel).replace(/\[[^\]]*\]/g, ''))) return
      const cls = unescapeCss(sel.slice(1))
      if (!set.has(cls)) return
      const at = rule.parent && rule.parent.type === 'atrule' && rule.parent.name === 'media' ? rule.parent.params : null
      if (at !== null && !mediaMatches(at, width, landscape)) return
      val = d.value
    })
    return val
  }
  // className="…" ในไฟล์ ที่มีข้อความ marker
  function classOf(rel, marker, nth = 0) {
    const src = t.readText(rel)
    const all = [...src.matchAll(/className=(?:"([^"]*)"|\{`([^`]*)`\})/g)].map(m => m[1] ?? m[2]).filter(s => s.includes(marker))
    return all[nth] ?? ''
  }

  // ===================== R1-L15 =====================
  t.test('R1-L15 tailwind.config: จุดตัดทั้งชุดเรียงตามความกว้าง · sm..2xl = ค่าเดิมของ Tailwind · wide เดิมอยู่ท้ายสุด', () => {
    const s = config.theme.screens
    t.eq(Object.keys(s), ['sm', 'md', 'lg', 'w1150', 'xl', 'w1400', '2xl', 'w1800', 'w2200', 'wide'], 'ลำดับจุดตัด = ลำดับกฎใน CSS')
    for (const k of Object.keys(defaultTheme.screens)) t.eq(s[k], defaultTheme.screens[k], `${k} ค่าเดิมของ Tailwind`)
    t.eq(s.w1150, '1150px'); t.eq(s.w1400, '1400px'); t.eq(s.w1800, '1800px'); t.eq(s.w2200, '2200px')
    t.eq(s.wide, { raw: '(min-width: 1024px) and (min-aspect-ratio: 5/4)' }, 'wide เงื่อนไขเดิม')
    const px = Object.values(s).filter(v => typeof v === 'string').map(v => parseInt(v, 10))
    t.eq(px, [...px].sort((a, b) => a - b), 'กว้างขึ้นเรื่อยๆ (ตัวกว้างกว่าทับตัวแคบกว่าได้)')
    t.eq(config.theme.extend.screens, undefined, 'ไม่มี extend.screens ซ้ำ')
  })

  t.test('R1-L15 ไม่เหลือคลาส min-[…]: / max-[…]: ในโค้ด (Tailwind ไม่สร้าง CSS ให้ในโปรเจกต์นี้)', () => {
    const fs = req('node:fs')
    const bad = []
    const walk = dir => {
      for (const e of fs.readdirSync(path.join(t.repo, dir), { withFileTypes: true })) {
        const rel = `${dir}/${e.name}`
        if (e.isDirectory()) { if (e.name !== 'node_modules') walk(rel); continue }
        if (!/\.(tsx?|jsx?|mdx)$/.test(e.name)) continue
        t.readText(rel).split('\n').forEach((line, i) => {
          if (/^\s*(\/\/|\*|\{?\/\*)/.test(line)) return // คำอธิบายในคอมเมนต์ไม่ใช่คลาส
          if (/(?:^|["'`\s])(?:min|max)-\[[^\]]+\]:/.test(line)) bad.push(`${rel}:${i + 1}`)
        })
      }
    }
    for (const d of ['app', 'components', 'lib']) walk(d)
    t.eq(bad, [], 'ยังมีคลาส min-[…]: / max-[…]:')
  })

  t.test('R1-L15 CSS ที่ Tailwind สร้างจริง: ไม่มีคำเตือน min-*/max-* · ลำดับ @media ถูก · wide: ยังทับ lg:', async () => {
    const warns = []
    const orig = console.warn
    console.warn = (...a) => { warns.push(a.join(' ')) }
    let css = ''
    try {
      css = await compile(config, 'lg:grid-cols-2 w1150:grid-cols-3 xl:grid-cols-5 w1400:grid-cols-1 2xl:grid-cols-4 w1800:grid-cols-5 w2200:grid-cols-6 lg:hidden wide:flex')
    } finally {
      console.warn = orig
    }
    t.eq(warns.filter(w => /min-\*|max-\*/.test(w)), [], 'Tailwind ไม่เตือนเรื่อง min-*/max-*')
    const order = ['(min-width: 1024px)', '(min-width: 1150px)', '(min-width: 1280px)', '(min-width: 1400px)', '(min-width: 1536px)',
      '(min-width: 1800px)', '(min-width: 2200px)', '(min-width: 1024px) and (min-aspect-ratio: 5/4)']
    const idx = order.map(m => css.indexOf(`@media ${m} {`))
    t.ok(idx.every(i => i >= 0), `มีครบทุกจุดตัด ${JSON.stringify(idx)}`)
    t.eq(idx, [...idx].sort((a, b) => a - b), 'กฎออกมาตามลำดับความกว้าง (wide ท้ายสุด)')
    t.eq(computed(css, 'lg:hidden wide:flex', 'display', 1440, true), 'flex', 'จอแนวนอนกว้าง: wide: ทับ lg: เหมือนเดิม')
    t.eq(computed(css, 'lg:hidden wide:flex', 'display', 1024, false), 'none', 'iPad Pro แนวตั้ง: lg: เหมือนเดิม')
  })

  t.test('R1-L15 หน้าขาย (การ์ดสินค้า): จอแคบเหมือนเดิมทุกความกว้าง · จอกว้างได้ 3/5/6 คอลัมน์ตามที่ออกแบบ', async () => {
    const OLD = 'grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-2 min-[1150px]:grid-cols-3 2xl:grid-cols-4 min-[1800px]:grid-cols-5 min-[2200px]:grid-cols-6 gap-2 sm:gap-3 lg:max-h-[calc(100vh-15rem)] lg:overflow-y-auto lg:overscroll-contain lg:-m-1 lg:p-1'
    const NEW = classOf('app/(dashboard)/sales/SalesClient.tsx', 'sm:grid-cols-3 lg:grid-cols-2')
    t.eq(NEW.replace(/\bw(1150|1800|2200):/g, 'min-[$1px]:'), OLD, 'เปลี่ยนเฉพาะ min-[…]: → wNNNN: ตัวอื่นเหมือนเดิมทุกตัว')
    const prevWarn = console.warn
    console.warn = () => {}
    let oldCss = ''
    try { oldCss = await compile(oldConfig, OLD) } finally { console.warn = prevWarn }
    const newCss = await compile(config, NEW)
    const cols = (css, cls, w) => {
      const v = computed(css, cls, 'grid-template-columns', w)
      return v ? Number(/repeat\((\d+)/.exec(v)?.[1] ?? 0) : 0
    }
    for (const w of [320, 375, 414, 640, 768, 1023, 1024, 1149]) t.eq(cols(newCss, NEW, w), cols(oldCss, OLD, w), `กว้าง ${w}px เท่าเดิม`)
    t.eq([1149, 1150, 1279, 1440, 1535, 1536, 1799, 1800, 2199, 2200, 2560].map(w => cols(newCss, NEW, w)),
      [2, 3, 3, 3, 3, 4, 4, 5, 5, 6, 6], 'จอกว้าง: 3 คอลัมน์ตั้งแต่ 1150 · 4 ที่ 2xl · 5 ตั้งแต่ 1800 · 6 ตั้งแต่ 2200')
    t.eq([1440, 1800, 2200].map(w => cols(oldCss, OLD, w)), [2, 4, 4], 'ของเดิม (ยืนยันว่าเป็นบัคจริง): min-[…] ไม่มีผล')
    const load = classOf('app/(dashboard)/sales/loading.tsx', 'sm:grid-cols-3 lg:grid-cols-2')
    t.eq(load, 'grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-2 w1150:grid-cols-3 gap-2 sm:gap-3', 'โครงตอนโหลดตรงกับหน้าจริง')
  })

  t.test('R1-L15 ตารางไซส์ (ฟอร์มสินค้า): ต่ำกว่า 1400px เป็นการ์ดเหมือนเดิม · ตั้งแต่ 1400px เป็นแถวตาราง 9 คอลัมน์', async () => {
    const vf = t.readText('components/products/VariantFields.tsx')
    const se = t.readText('components/products/SizeEditor.tsx')
    t.ok(!vf.includes('min-[1400px]') && !se.includes('min-[1400px]'), 'ไม่เหลือ min-[1400px]')
    const table = (await t.load('components/products/VariantFields.tsx')).SIZE_GRID_TABLE
    t.ok(table.startsWith('w1400:grid-cols-[6rem_minmax(8rem,1.3fr)_'), 'คอลัมน์ตารางใช้ w1400:')
    const li = classOf('components/products/VariantFields.tsx', 'panel p-3 sm:p-4 grid grid-cols-6').replace('${SIZE_GRID_TABLE}', table)
    const oldLi = li.replace(/\bw1400:/g, 'min-[1400px]:')
    const head = classOf('components/products/SizeEditor.tsx', 'relative hidden').replace('${SIZE_GRID_TABLE}', table)
    const oldHead = head.replace(/\bw1400:/g, 'min-[1400px]:')
    const mobileHead = classOf('components/products/VariantFields.tsx', 'col-span-4 flex items-end justify-end')
    const tableRemove = classOf('components/products/VariantFields.tsx', 'hidden w1400:flex')
    const all = [li, head, mobileHead, tableRemove].join(' ')
    const newCss = await compile(config, all)
    const prevWarn = console.warn
    console.warn = () => {}
    let oldCss = ''
    try { oldCss = await compile(oldConfig, [oldLi, oldHead, mobileHead.replace(/\bw1400:/g, 'min-[1400px]:'), tableRemove.replace(/\bw1400:/g, 'min-[1400px]:')].join(' ')) } finally { console.warn = prevWarn }
    for (const w of [375, 768, 1024, 1280, 1366, 1399]) {
      t.eq(computed(newCss, li, 'grid-template-columns', w), computed(oldCss, oldLi, 'grid-template-columns', w), `แถวไซส์ ${w}px เหมือนเดิม`)
      t.eq(computed(newCss, head, 'display', w), 'none', `หัวตาราง ${w}px ซ่อนเหมือนเดิม`)
      t.eq(computed(newCss, mobileHead, 'display', w), 'flex', `หัวการ์ด (SKU + ปุ่มเอาออก) ${w}px แสดงเหมือนเดิม`)
      t.eq(computed(newCss, tableRemove, 'display', w), 'none', `ปุ่มเอาออกคอลัมน์ท้าย ${w}px ซ่อนเหมือนเดิม`)
    }
    for (const w of [1400, 1440, 1920]) {
      t.ok(String(computed(newCss, li, 'grid-template-columns', w)).startsWith('6rem minmax(8rem,1.3fr)'), `แถวไซส์ ${w}px = ตาราง`)
      t.eq(computed(newCss, head, 'display', w), 'grid', `หัวตาราง ${w}px แสดง`)
      t.eq(computed(newCss, mobileHead, 'display', w), 'none', `หัวการ์ด ${w}px ซ่อน (มีปุ่มเอาออกคอลัมน์ท้ายแทน)`)
      t.eq(computed(newCss, tableRemove, 'display', w), 'flex', `ปุ่มเอาออกคอลัมน์ท้าย ${w}px แสดง`)
    }
    // ตาราง 9 คอลัมน์: ช่องที่ไม่ซ่อนที่ ≥1400 ต้องมี 9 ช่องพอดี (ไซส์ SKU บาร์โค้ด ทุน ขาย ขั้นต่ำ คงเหลือ เปิดขาย เอาออก)
    t.eq((vf.match(/w1400:col-span-1\b/g) ?? []).length >= 9, true, 'ทุกช่องของแถวมี w1400:col-span-1')
  })

  t.test('R1-L15 จอแคบ (จองชุดเช่า / งานแต่ง / หน้าติดตามงาน): เหมือนเดิมทุกจอมือถือ', async () => {
    for (const rel of ['components/rental/booking/BookingDetailClient.tsx', 'components/wedding/booking/BookingDetailClient.tsx']) {
      const src = t.readText(rel)
      t.eq((src.match(/className="grid grid-cols-1 sm:grid-cols-2 gap-2"/g) ?? []).length, 2, `${rel}: ปุ่ม 2 กลุ่ม`)
      t.ok(!src.includes('min-[420px]'), `${rel}: ไม่เหลือ min-[420px]`)
    }
    const cls = 'grid grid-cols-1 sm:grid-cols-2 gap-2'
    const css = await compile(config, cls)
    const cols = w => Number(/repeat\((\d+)/.exec(computed(css, cls, 'grid-template-columns', w) ?? '')?.[1] ?? 0)
    t.eq([320, 375, 390, 414, 420, 430, 639].map(cols), [1, 1, 1, 1, 1, 1, 1], 'มือถือทุกขนาด 1 คอลัมน์เหมือนเดิม (min-[420px] เดิมไม่เคยมีผล)')
    t.eq([640, 768, 1024, 1440].map(cols), [2, 2, 2, 2], 'แท็บเล็ต/คอม 2 คอลัมน์ตามที่ออกแบบ')
    const portal = classOf('components/wedding/portal/PortalShell.tsx', 'font-extrabold leading-tight text-gray-900')
    t.eq(portal, 'block truncate text-[14px] font-extrabold leading-tight text-gray-900 sm:text-base',
      'ชื่อร้าน 14px ทุกจอ < 640 เหมือนเดิม (15px ที่ 390 ชื่อยาวจะถูกตัด — ตามคอมเมนต์ใน PortalShell)')
  })

  // ===================== R2-L17 =====================
  t.test('R2-L17 แถบสรุปล่างหน้ารอบนับ: 4 ช่องไม่ล้นที่จอ 375 · ยอดรวมกับปุ่มวางข้างกันตั้งแต่ lg', async () => {
    const c = t.readText(COUNT_CLIENT)
    const dlCls = /<dl className=\{`grid \$\{!showDiff \? 'grid-cols-2' : showCost \? '([^']+)' : 'grid-cols-3'\} ([^`]+)`\}>/.exec(c)
    t.ok(!!dlCls, 'หาแถวยอดรวมเจอ')
    t.eq(dlCls?.[1], 'grid-cols-[auto_auto_minmax(0,1fr)_minmax(0,1fr)]', '4 ช่อง: 2 ช่องแรกกว้างเท่าตัวเลข ที่เหลือแบ่งให้ เพิ่ม/ลด + มูลค่าต่าง')
    t.eq(dlCls?.[2], 'gap-2 lg:flex lg:gap-8 flex-1 min-w-0')
    t.ok(c.includes('<div className="flex flex-col gap-3 lg:flex-row lg:items-center">'), 'วางข้างปุ่มตั้งแต่ lg')
    t.ok(c.includes('className="btn-primary w-full lg:w-auto min-h-[48px] px-6"'), 'ปุ่มเต็มความกว้างจนถึง lg')
    t.ok(!c.includes('md:flex md:gap-8') && !c.includes('md:flex-row md:items-center'), 'ไม่เหลือแบบ md เดิม (768–1023 ช่องเกยกัน)')
    const dd = /<dt className="[^"]*">เพิ่ม \/ ลด<\/dt>\s*<dd className="([^"]*)">/.exec(c)?.[1] ?? ''
    t.ok(dd !== '' && !dd.includes('whitespace-nowrap'), 'ช่อง เพิ่ม / ลด ขึ้นบรรทัดใหม่ได้ (ไม่ล้นทับช่องถัดไป)')
    t.ok(c.includes(`<span className="text-gray-300">{'\\u00a0/ '}</span>`), 'ตัดบรรทัดได้เฉพาะหลัง "/"')
    const css = await compile(config, `grid ${dlCls?.[1]} ${dlCls?.[2]}`)
    const all = `grid ${dlCls?.[1]} ${dlCls?.[2]}`
    t.eq(computed(css, all, 'grid-template-columns', 375), 'auto auto minmax(0,1fr) minmax(0,1fr)')
    t.eq(computed(css, all, 'display', 375), 'grid')
    t.eq(computed(css, all, 'display', 900), 'grid', 'แท็บเล็ต (มีเมนูข้าง) ยังเป็นตาราง ไม่บีบเป็นแถวเดียว')
    t.eq(computed(css, all, 'display', 1024), 'flex')
    // ประมาณความกว้างที่จอ 375 (เนื้อหา 351px, ช่องว่าง 3×8px): 2 ช่องแรก ≤ 50px → 2 ช่องหลังได้ ≥ 110px ต่อช่อง
    //   "+1,234 / -1,234" (14px ≈ 97px) พอดีบรรทัดเดียว · "-฿123,456.50" (≈ 90px) ไม่ถูกตัด — เดิม 4 ช่องเท่ากัน ≈ 82px
    const wide = (351 - 3 * 8 - 2 * 50) / 2
    t.ok(wide >= 110 && (351 - 3 * 8) / 4 < 97, `ช่องกว้างพอ (${wide}px) / ของเดิมไม่พอ`)
  })

  // ===================== R2-L16 =====================
  const S = await t.load(`${COUNT_DIR}/countScope.ts`)

  t.test('R2-L16 ข้อความขอบเขต: ทุกหมวด / หมวด X / หมวด X (ถูกลบไปแล้ว) / หมวดที่ถูกลบไปแล้ว', () => {
    const memo = { c: CAT_SHIRT, n: 'เสื้อยืดทดสอบ', t: 1 }
    const text = (id, name, m) => S.countScopeText(S.resolveCountScope(id, name, m))
    t.eq(text(null, null), 'ทุกหมวดหมู่', 'รอบทุกหมวด (ไม่มีที่จำไว้) = เดิม')
    t.eq(text(null, null, null), 'ทุกหมวดหมู่')
    t.eq(text(CAT_SHIRT, 'เสื้อยืดทดสอบ'), 'หมวด เสื้อยืดทดสอบ', 'หมวดยังอยู่ = เดิม')
    t.eq(text(CAT_SHIRT, 'เสื้อยืดทดสอบ', { c: CAT_PANTS, n: 'อื่น', t: 1 }), 'หมวด เสื้อยืดทดสอบ', 'ข้อมูลจากเซิร์ฟเวอร์ชนะที่จำไว้')
    t.eq(text(CAT_SHIRT, null), 'หมวดที่ถูกลบไปแล้ว', 'มีรหัสแต่หาชื่อไม่เจอ = เดิม')
    t.eq(text(CAT_SHIRT, null, memo), 'หมวด เสื้อยืดทดสอบ (ถูกลบไปแล้ว)')
    t.eq(text(null, null, memo), 'หมวด เสื้อยืดทดสอบ (ถูกลบไปแล้ว)', 'ลบหมวดแล้ว (category_id = null) แต่เครื่องนี้จำได้')
    t.eq(S.resolveCountScope(null, null, memo), { kind: 'deleted', id: CAT_SHIRT, name: 'เสื้อยืดทดสอบ' }, 'รู้รหัสหมวดเดิม (ใช้กรองรายการ "ยังไม่นับ")')
    t.eq(S.resolveCountScope(CAT_SHIRT, null, { c: CAT_PANTS, n: 'อื่น', t: 1 }), { kind: 'deleted', id: CAT_SHIRT, name: null }, 'ชื่อที่จำไว้ของหมวดอื่นไม่ใช้')
  })

  t.test('R2-L16 จำหมวดของรอบ: จำเฉพาะที่มีหมวด+ชื่อ · ไม่ลบที่จำไว้เมื่อรอบไม่มีหมวด · ไม่แก้ของเดิม · ตัดของเก่าเมื่อเกิน', () => {
    const rows = [
      { id: COUNT_A, category_id: CAT_SHIRT, category_name: 'เสื้อยืดทดสอบ' },
      { id: COUNT_B, category_id: null, category_name: null },
      { id: COUNT_C, category_id: CAT_PANTS, category_name: null },
      { id: 'ไม่ใช่รหัส', category_id: CAT_PANTS, category_name: 'กางเกงทดสอบ' },
    ]
    const first = S.rememberScopes({}, rows, 1000)
    t.eq(first, { memos: { [COUNT_A]: { c: CAT_SHIRT, n: 'เสื้อยืดทดสอบ', t: 1000 } }, changed: true })
    const again = S.rememberScopes(first.memos, rows, 2000)
    t.eq(again.changed, false, 'เห็นซ้ำค่าเดิม = ไม่ต้องเขียนใหม่')
    t.eq(again.memos[COUNT_A].t, 1000)
    // ลบหมวดแล้ว: รอบ A ไม่มีหมวด → ยังจำไว้ (หลักฐานว่าเคยนับหมวดนี้)
    const deleted = S.rememberScopes(first.memos, [{ id: COUNT_A, category_id: null, category_name: null }], 3000)
    t.eq(deleted, { memos: first.memos, changed: false })
    t.eq(S.memoFor(deleted.memos, COUNT_A.toUpperCase())?.n, 'เสื้อยืดทดสอบ', 'หาได้ไม่สนตัวพิมพ์')
    t.eq(S.memoFor(deleted.memos, COUNT_B), null)
    t.eq(S.memoFor(null, COUNT_A), null)
    const renamed = S.rememberScopes(first.memos, [{ id: COUNT_A, category_id: CAT_SHIRT, category_name: 'เสื้อยืดชื่อใหม่' }], 4000)
    t.eq(renamed.memos[COUNT_A], { c: CAT_SHIRT, n: 'เสื้อยืดชื่อใหม่', t: 4000 }, 'เปลี่ยนชื่อหมวด = จำชื่อล่าสุด')
    t.eq(first.memos[COUNT_A].n, 'เสื้อยืดทดสอบ', 'ไม่แก้ชุดเดิมที่ส่งเข้าไป')
    const many = {}
    for (let i = 0; i < 5; i++) many[`00000000-0000-4000-8000-00000000000${i}`] = { c: CAT_SHIRT, n: `หมวด${i}`, t: i }
    const cut = S.rememberScopes(many, [{ id: COUNT_A, category_id: CAT_PANTS, category_name: 'กางเกงทดสอบ' }], 99, 3)
    t.eq(Object.keys(cut.memos).sort(), [COUNT_A, '00000000-0000-4000-8000-000000000003', '00000000-0000-4000-8000-000000000004'].sort(), 'เหลือ 3 รายการที่ใหม่สุด')
  })

  t.test('R2-L16 อ่านค่าที่เก็บไว้: เสีย/ผิดรูปแบบ/ชื่อพิเศษ ข้ามทิ้ง', () => {
    t.eq(S.parseScopeMemos(null), {})
    t.eq(S.parseScopeMemos(''), {})
    t.eq(S.parseScopeMemos('{เสีย'), {})
    t.eq(S.parseScopeMemos('[1,2]'), {})
    // คีย์ "__proto__" ต้องเขียนลงข้อความ JSON เอง (ในตัวอักษร object ของ JS มันจะกลายเป็น prototype ไม่ใช่คีย์)
    const raw = JSON.stringify({
      [COUNT_A]: { c: CAT_SHIRT, n: 'เสื้อยืดทดสอบ', t: 5 },
      [COUNT_B]: { c: 'ไม่ใช่รหัส', n: 'x', t: 5 },
      [COUNT_C]: { c: CAT_PANTS, n: '   ', t: 5 },
      abc: { c: CAT_PANTS, n: 'สั้น', t: 5 },
    }).replace(/^\{/, `{"__proto__":{"c":"${CAT_PANTS}","n":"แฝง","t":5},`)
    t.ok(raw.startsWith('{"__proto__"'), 'ข้อความทดสอบมีคีย์ __proto__ จริง')
    const got = S.parseScopeMemos(raw)
    t.eq(Object.keys(got), [COUNT_A])
    t.eq(Object.getPrototypeOf(got), Object.prototype, 'ไม่เปลี่ยน prototype')
    t.eq(got.n, undefined, 'ไม่มีค่าแฝงจาก __proto__')
    t.eq(S.parseScopeMemos(JSON.stringify({ [COUNT_A]: { c: CAT_SHIRT, n: 'ก'.repeat(201), t: 1 } })), {}, 'ชื่อยาวเกิน')
  })

  t.test('R2-L16 เหตุการณ์จริง (localStorage สมมติ): เห็นรอบหมวดเสื้อ → ลบหมวด → หน้ารายการ/หน้ารอบขึ้น "ถูกลบไปแล้ว"', async () => {
    const store = new Map()
    const prevWindow = globalThis.window
    globalThis.window = { localStorage: { getItem: k => (store.has(k) ? store.get(k) : null), setItem: (k, v) => { store.set(k, String(v)) } } }
    try {
      // 1) หน้ารายการตอนหมวดยังอยู่
      S.saveScopeMemos([{ id: COUNT_A, category_id: CAT_SHIRT, category_name: 'เสื้อยืดทดสอบ' }, { id: COUNT_B, category_id: null, category_name: null }])
      t.ok(store.has(S.COUNT_SCOPE_KEY), 'จำไว้แล้ว')
      // 2) ลบหมวด → ฐานข้อมูลตั้ง category_id = null ; เปิดหน้ารายการใหม่
      const memos = S.saveScopeMemos([{ id: COUNT_A, category_id: null, category_name: null }, { id: COUNT_B, category_id: null, category_name: null }])
      const { scopeText } = await t.load(LIST_CLIENT)
      t.eq(scopeText(null, null, S.memoFor(memos, COUNT_A)), 'หมวด เสื้อยืดทดสอบ (ถูกลบไปแล้ว)', 'รอบที่นับหมวดเสื้อ')
      t.eq(scopeText(null, null, S.memoFor(memos, COUNT_B)), 'ทุกหมวดหมู่', 'รอบทุกหมวดจริง ไม่เปลี่ยน')
      t.eq(scopeText(CAT_SHIRT, 'เสื้อยืดทดสอบ'), 'หมวด เสื้อยืดทดสอบ', 'เรียกแบบเดิม (2 ค่า) ได้ผลเดิม')
      t.eq(scopeText(null, null), 'ทุกหมวดหมู่')
      // localStorage ใช้ไม่ได้ → ไม่พัง คืนว่าง
      globalThis.window = { localStorage: { getItem: () => { throw new Error('blocked') }, setItem: () => { throw new Error('blocked') } } }
      t.eq(S.readScopeMemos(), {})
      t.eq(Object.keys(S.saveScopeMemos([{ id: COUNT_C, category_id: CAT_PANTS, category_name: 'กางเกงทดสอบ' }])), [COUNT_C], 'เขียนไม่ได้ก็ยังคืนชุดในหน่วยความจำ')
    } finally {
      if (prevWindow === undefined) delete globalThis.window
      else globalThis.window = prevWindow
    }
  })

  // ตัวจำลองรายการแท็บ "ยังไม่นับ" — ขั้นตอนเดียวกับ CountClient (ทดสอบข้อความโค้ดด้านล่างยืนยันว่าตรงกัน)
  const P = await t.load('lib/products.ts')
  function pendingTab(scope, products, countedIds, q = '') {
    const ps = S.pendingScopeOf(scope.kind, scope.kind === 'all' ? null : scope.id, products)
    const uncounted = products.filter(p => !countedIds.has(p.id) && P.showInNotCounted(p))
    const list = q
      ? uncounted.filter(p => S.inPendingScope(ps, p.category_id, true) && p.name.includes(q))
      : uncounted.filter(p => S.inPendingScope(ps, p.category_id, false))
    return { ps, ids: list.map(p => p.id) }
  }
  const prod = (id, name, category_id, over = {}) => ({ id, name, category_id, is_active: true, stock_qty: 2, ...over })

  t.test('R2-L16 pendingScopeOf / inPendingScope: ทุกหมวด / หมวดเดียว / หมวดถูกลบ (หน้าเปิดก่อนลบ vs เปิดหลังลบ)', () => {
    const before = [prod('p1', 'ก', CAT_SHIRT), prod('p2', 'ข', CAT_PANTS)]
    const after = [prod('p1', 'ก', null), prod('p2', 'ข', CAT_PANTS)]
    t.eq(S.pendingScopeOf('all', null, before), { kind: 'all' })
    t.eq(S.pendingScopeOf('category', CAT_SHIRT, after), { kind: 'category', id: CAT_SHIRT }, 'หมวดยังอยู่ = กรองตามรหัสเสมอ (เหมือนเดิม)')
    t.eq(S.pendingScopeOf('deleted', CAT_SHIRT, before), { kind: 'category', id: CAT_SHIRT }, 'หน้าเปิดก่อนลบ: สินค้ายังอ้างรหัสเดิม')
    t.eq(S.pendingScopeOf('deleted', CAT_SHIRT.toUpperCase(), before), { kind: 'category', id: CAT_SHIRT.toUpperCase() }, 'ไม่สนตัวพิมพ์')
    t.eq(S.pendingScopeOf('deleted', CAT_SHIRT, after), { kind: 'uncategorized' }, 'เปิดหลังลบ: ไม่มีสินค้าอ้างรหัสเดิม')
    t.eq(S.pendingScopeOf('deleted', CAT_SHIRT, []), { kind: 'uncategorized' })
    t.eq(S.pendingScopeOf('deleted', null, before), { kind: 'all' }, 'ไม่มีรหัส = ทุกหมวด (กันพลาด)')
    const all = { kind: 'all' }
    const cat = { kind: 'category', id: CAT_SHIRT }
    const unc = { kind: 'uncategorized' }
    for (const s of [false, true]) {
      t.eq([S.inPendingScope(all, null, s), S.inPendingScope(all, CAT_PANTS, s)], [true, true], `ทุกหมวด (ค้นหา=${s})`)
      t.eq([S.inPendingScope(cat, CAT_SHIRT, s), S.inPendingScope(cat, CAT_SHIRT.toUpperCase(), s), S.inPendingScope(cat, CAT_PANTS, s), S.inPendingScope(cat, null, s)],
        [true, true, false, false], `หมวดเดียว: ค้นหาไม่ขยายไปหมวดอื่น (ค้นหา=${s})`)
    }
    t.eq([S.inPendingScope(unc, null, false), S.inPendingScope(unc, '', false), S.inPendingScope(unc, CAT_PANTS, false)], [true, true, false], 'หมวดถูกลบ: รายการ = สินค้าไม่มีหมวด')
    t.eq([S.inPendingScope(unc, null, true), S.inPendingScope(unc, CAT_PANTS, true)], [true, true], 'หมวดถูกลบ: ค้นหา = ทุกหมวด')
  })

  t.test('R2-L16 เหตุการณ์ที่รีวิวเจอ: ลบหมวด → เปิดหน้ารอบนับใหม่ → แท็บ "ยังไม่นับ" ไม่ว่าง · ค้นชื่อแล้วแตะนับได้', () => {
    const memo = { c: CAT_SHIRT, n: 'เสื้อยืดทดสอบ', t: 1 }
    const scope = S.resolveCountScope(null, null, memo) // หลังลบ + เครื่องนี้จำได้
    t.eq(S.countScopeText(scope), 'หมวด เสื้อยืดทดสอบ (ถูกลบไปแล้ว)')
    // หลังลบหมวด: สินค้าของหมวดเดิมมี category_id = null (FK on delete set null)
    const after = [
      prod('p1', 'เสื้อยืดลายทดสอบ', null, { size: 'S' }),
      prod('p2', 'เสื้อยืดลายทดสอบ', null, { size: 'M' }),
      prod('p3', 'เสื้อยืดลายทดสอบ', null, { size: 'L' }),
      prod('p4', 'กางเกงทดสอบ', CAT_PANTS),
      prod('p5', 'ถุงเท้าทดสอบ', null, { is_active: false, stock_qty: 0 }), // ปิดขาย สต๊อก 0 → ไม่ขึ้น (เหมือนเดิม)
    ]
    const none = new Set()
    const r = pendingTab(scope, after, none)
    t.eq(r.ps, { kind: 'uncategorized' })
    t.eq(r.ids, ['p1', 'p2', 'p3'], 'ไม่ว่าง (เดิมว่างเสมอ) · ไม่เป็นสินค้าทั้งร้าน (ไม่มีกางเกงหมวดอื่น)')
    t.eq(pendingTab(scope, after, none, 'เสื้อยืดลาย').ids, ['p1', 'p2', 'p3'], 'ค้นชื่อ (3 ไซส์) แล้วมีรายการให้แตะ — เดิม 0')
    t.eq(pendingTab(scope, after, none, 'กางเกง').ids, ['p4'], 'ค้นหาได้จากทุกหมวด (สินค้าที่ถูกย้ายไปหมวดอื่นหลังลบ)')
    t.eq(pendingTab(scope, after, new Set(['p1', 'p2', 'p3'])).ids, [], 'นับครบแล้ว = ว่าง')
    t.eq(pendingTab(scope, after, new Set(['p2']), 'เสื้อยืดลาย').ids, ['p1', 'p3'], 'ที่นับแล้วไม่ขึ้นซ้ำ')
    // หน้าที่เปิดไว้ก่อนลบ (สินค้ายังอ้างรหัสเดิม) = รายการที่เหลือของหมวดนั้นจริง ค้นหาไม่ขยาย (เหมือนรอบหมวดปกติ)
    const before = after.map(p => (p.category_id === null && p.id !== 'p5' ? { ...p, category_id: CAT_SHIRT } : p))
    t.eq(pendingTab(scope, before, none).ids, ['p1', 'p2', 'p3'])
    t.eq(pendingTab(scope, before, none, 'กางเกง').ids, [], 'หน้าเปิดก่อนลบ: ค้นหาอยู่ในหมวดเดิมเหมือนเดิม')
    // รอบทุกหมวดจริง / รอบหมวดที่ยังอยู่ = เหมือนเดิมทุกอย่าง
    t.eq(pendingTab(S.resolveCountScope(null, null, null), after, none).ids, ['p1', 'p2', 'p3', 'p4'], 'ทุกหมวด = สินค้าทั้งร้าน (เดิม)')
    const pants = S.resolveCountScope(CAT_PANTS, 'กางเกงทดสอบ', null)
    t.eq(pendingTab(pants, after, none).ids, ['p4'])
    t.eq(pendingTab(pants, after, none, 'เสื้อ').ids, [], 'รอบหมวดปกติ: ค้นหาไม่ขยายไปหมวดอื่น (เดิม)')
  })

  t.test('R2-L16 หน้ารอบนับ/หน้ารายการใช้ขอบเขตที่จำไว้ · "ยังไม่นับ" ไม่เป็นสินค้าทั้งร้านและไม่ว่างเปล่าเมื่อหมวดถูกลบ', () => {
    const c = t.readText(COUNT_CLIENT)
    t.ok(c.includes('countScopeText, inPendingScope, memoFor, pendingScopeOf, resolveCountScope, saveScopeMemos, type ScopeMemo,'))
    t.ok(c.includes('const scope = resolveCountScope(meta.category_id, meta.category_name, scopeMemo)'))
    t.ok(c.includes('setScopeMemo(stored ?? seenScopeRef.current)'), 'หมวดถูกลบระหว่างเปิดหน้า (localStorage ใช้ไม่ได้) ก็รู้')
    t.ok(c.includes('<span className="break-words">{countScopeText(scope)}</span>'), 'หัวรอบ')
    // ขั้นตอนเดียวกับ pendingTab ด้านบน
    t.ok(c.includes("const scopeCatId = scope.kind === 'all' ? null : scope.id"))
    t.ok(c.includes('() => pendingScopeOf(scopeKind, scopeCatId, sortedProducts),'))
    t.ok(c.includes('() => sortedProducts.filter(p => !countedIds.has(p.id) && showInNotCounted(p)),'))
    t.ok(c.includes('() => uncountedProducts.filter(p => inPendingScope(pendingScope, p.category_id, false)),'))
    t.ok(c.includes('pending: q ? uncountedProducts.filter(p => inPendingScope(pendingScope, p.category_id, true) && m(p)) : notCounted,'))
    t.ok(c.includes("{ key: 'pending', label: 'ยังไม่นับ', count: q ? tabLists.pending.length : notCounted.length, hidden: !isOpen },"), 'ตัวเลขบนแท็บตรงกับรายการ')
    t.ok(!/listScopeId|scopeGone/.test(c), 'ไม่เหลือการกรองแบบเดิม (รหัสเดิมหลังเปิดหน้าใหม่ = ว่างเสมอ)')
    t.ok(!c.includes('บอกไม่ได้ว่ายังเหลือสินค้าตัวไหนที่ยังไม่นับ') && !c.includes('ค้นหาเพื่อนับต่อได้ตามปกติ'), 'ไม่เหลือข้อความเดิมที่ไม่ตรงกับที่ทำได้จริง')
    t.ok(c.includes("(pendingUncat ? 'สินค้าที่ไม่มีหมวดหมู่นับครบแล้ว' : 'นับครบทุกรายการแล้ว')"))
    t.ok(c.includes("{activeTab === 'pending' && pendingUncat && (") && c.includes('ผลค้นหาในแท็บนี้มาจากสินค้าทุกหมวดที่ยังไม่นับ'), 'บอกว่าแท็บแสดงอะไร')
    t.ok(c.includes('const lastOutOfScope = !!(lastInfo && scopeId && lastInfo.category_id !== scopeId)'), 'เตือนนอกหมวดเฉพาะหมวดที่ยังอยู่ (เหมือนเดิม)')
    const l = t.readText(LIST_CLIENT)
    t.eq((l.match(/scopeText\(c\.category_id, c\.category_name, memoFor\(scopeMemos, c\.id\)\)/g) ?? []).length, 2, 'รอบที่กำลังนับ + ประวัติ')
    t.ok(l.includes('setScopeMemos(saveScopeMemos(openCounts.concat(history)))'), 'อ่าน/จำหลังเปิดหน้า (ไม่อ่าน localStorage ตอนเรนเดอร์บนเซิร์ฟเวอร์)')
  })

  // ===================== R1-L3 / R1-L16 =====================
  const G = await t.load('lib/auth/entry-gate.ts')
  const HOSTS = ['event-test.example.app']

  t.test('R1-L3/R1-L16 notFoundAudience: ที่อยู่ใต้หน้าสาธารณะ = แขก (ไม่มีประตูเข้าระบบ) · หน้าระบบ = เดิม', () => {
    const a = (p, h, hosts) => G.notFoundAudience(p, h, hosts)
    t.eq(a(`/seat/${SLUG}/p`), { kind: 'seat', href: `/seat/${SLUG}` }, 'โทเคนขาด → กลับหน้าหาโต๊ะของงาน')
    t.eq(a(`/seat/${SLUG}/p/${'c'.repeat(32)}/x`), { kind: 'seat', href: `/seat/${SLUG}` })
    t.eq(a(`/seat/${SLUG.toUpperCase()}/x`), { kind: 'seat', href: `/seat/${SLUG}` })
    t.eq(a('/seat/abc/x'), { kind: 'seat', href: null }, 'รหัสงานไม่ครบ → ไม่มีปุ่ม (บอกให้สแกน QR ใหม่)')
    t.eq(a(`/wedding-status/${TOKEN}/x`), { kind: 'wedding', href: `/wedding-status/${TOKEN}` })
    t.eq(a('/wedding-status/abc/x'), { kind: 'wedding', href: null })
    t.eq(a('/api/seat/nope'), { kind: 'public' })
    t.eq(a('/api/book/nope'), { kind: 'public' })
    for (const p of ['/my-car', '/my-car/abc/x', `/my-car/${'c'.repeat(32)}/x`]) t.eq(a(p), { kind: 'public' }, `${p} = ลูกค้าเช่ารถ`)
    for (const p of ['/foo', '/dashboard/x', '/seating/x', '/seats', '/seatx/1', '/wedding/x', '/wedding-statusx/1', '/api/seat', '/my-cars', '/my-carx/1', '/api/my-car/x', '/cars/x', '/', '', null, undefined]) {
      t.eq(a(p), { kind: 'staff' }, `${String(p)} = หน้าระบบ (ประตูเข้าระบบเหมือนเดิม)`)
    }
    t.eq(a('/anything', 'EVENT-TEST.example.app:443', HOSTS), { kind: 'seat', href: '/' }, 'ชื่อเว็บเฉพาะงาน = แขกทุก path')
    t.eq(a('/anything', 'other.example.app', HOSTS), { kind: 'staff' })
    t.eq(a(`/seat/${SLUG}/x`, 'event-test.example.app', HOSTS), { kind: 'seat', href: '/' })
    for (const p of ['/seat/x', '/wedding-status/x', '/api/seat/x', '/my-car/x', '/api/my-car']) t.ok(G.isPublicPath(p), `${p} สอดคล้องกับ isPublicPath`)
  })

  t.test('R1-L3/R1-L16 หน้า 404 ราก: เฟรมแรกไม่มีปุ่มหลังร้าน/ประตูเข้าระบบ · ประตูเข้าระบบเฉพาะหน้าระบบ', async () => {
    const nf = t.readText('app/not-found.tsx')
    t.ok(!nf.includes('<EntryGate'), 'ไม่วางประตูเข้าระบบตรงๆ ในหน้า 404 รากแล้ว')
    t.ok(nf.includes('<NotFoundBody publicHosts={SEAT_HOSTS} />') && nf.includes('const SEAT_HOSTS = Object.keys(SEAT_HOST_EVENTS)'))
    const body = t.readText('components/auth/NotFoundBody.tsx')
    t.ok(body.includes("{kind === 'staff' && <EntryGate />}"), 'ประตูเข้าระบบเฉพาะหน้าระบบ')
    t.ok(body.includes("{kind === 'staff' && (\n          <Link href=\"/dashboard\""), 'ปุ่มกลับหน้าภาพรวมเฉพาะหน้าระบบ')
    const { default: NotFoundBody } = await t.load('components/auth/NotFoundBody.tsx')
    const React = req('react')
    const { renderToStaticMarkup } = req('react-dom/server')
    const html = renderToStaticMarkup(React.createElement(NotFoundBody, { publicHosts: HOSTS }))
    t.ok(html.includes('ไม่พบหน้านี้'), 'มีหัวเรื่อง')
    t.ok(!html.includes('/dashboard') && !html.includes('/login') && !html.includes('href='), 'เฟรมแรก (HTML จากเซิร์ฟเวอร์) ไม่มีลิงก์หลังร้าน')
    t.ok(!/[A-Za-z]{2,}/.test(html.replace(/<[^>]+>/g, ' ')), 'ข้อความไทยล้วน (หน้าแขกภาษาไทยเท่านั้น)')
  })

  // แก้ตามผลรีวิว: /api/book/<ผิด> = หน้าสาธารณะ (ไม่มี EntryGate) แต่สคริปต์ใน <head> ไม่ข้าม path นี้ → ล็อกค้าง
  t.test('R1-L3/R1-L16 หน้า 404 ที่ไม่ใช่หน้าระบบ ปลดแผ่นล็อกจากสคริปต์ใน <head> เสมอ (เช่น /api/book/<ผิด>) · หน้าระบบยังใช้ประตูเข้าระบบ', async () => {
    const { default: NotFoundBody } = await t.load('components/auth/NotFoundBody.tsx')
    const React = req('react')
    const internals = React.__SECRET_INTERNALS_DO_NOT_USE_OR_YOU_WILL_BE_FIRED
    // ตัวรัน hooks ขนาดเล็ก: state คงอยู่ข้ามรอบ · effect รันหลังวาดเมื่อ deps เปลี่ยน แล้ววาดใหม่ · useContext = path ของหน้า (usePathname)
    function render(pathname, props) {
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
        useContext() { return pathname },
        useEffect(fn, deps) {
          const k = i++
          const s = slots[k]
          if (s && !changed(s.deps, deps)) return
          slots[k] = { deps }
          queue.push(fn)
        },
      }
      let tree = null
      for (let round = 0; round < 5; round++) {
        i = 0
        queue = []
        const prev = internals.ReactCurrentDispatcher.current
        internals.ReactCurrentDispatcher.current = disp
        try { tree = NotFoundBody(props) } finally { internals.ReactCurrentDispatcher.current = prev }
        if (queue.length === 0) break
        for (const fn of queue) fn()
      }
      return tree
    }
    // มีคอมโพเนนต์ชื่อนี้ในต้นไม้ที่ได้ไหม (เทียบชื่อฟังก์ชัน — ไม่ต้องพึ่งว่าโหลดเป็นโมดูลเดียวกัน)
    const hasType = (node, name) => {
      if (!node || typeof node !== 'object') return false
      if (Array.isArray(node)) return node.some(n => hasType(n, name))
      if (typeof node.type === 'function' && node.type.name === name) return true
      return hasType(node.props && node.props.children, name)
    }
    const G2 = await t.load('lib/auth/entry-gate.ts')
    const had = { window: Object.prototype.hasOwnProperty.call(globalThis, 'window'), document: Object.prototype.hasOwnProperty.call(globalThis, 'document') }
    const old = { window: globalThis.window, document: globalThis.document }
    function setup(pathname, hostname, entered) {
      const attrs = new Map()
      const html = { setAttribute: (k, v) => attrs.set(k, String(v)), removeAttribute: k => { attrs.delete(k) }, getAttribute: k => (attrs.has(k) ? attrs.get(k) : null) }
      globalThis.document = { documentElement: html, title: 'NEWCUTE' }
      globalThis.window = {
        location: { pathname, hostname },
        sessionStorage: { getItem: k => (entered && k === G2.ENTRY_FLAG_KEY ? '1' : null) },
      }
      // สคริปต์ใน <head> ของจริง (ตัวเดียวกับ app/layout.tsx) รันกับหน้าต่างใหม่ที่ยังไม่ได้เข้าสู่ระบบ
      new Function('location', 'document', 'window', G2.entryGateBootScript(HOSTS))(globalThis.window.location, globalThis.document, globalThis.window)
      return attrs
    }
    try {
      // /api/book/<ผิด> ในหน้าต่างใหม่: สคริปต์ล็อก → หน้า 404 (public) ต้องปลดเอง
      let attrs = setup('/api/book/nope', 'shop.example.app', false)
      t.eq(attrs.get('data-gate'), 'locked', 'สคริปต์ใน <head> ล็อก /api/book/... (ไม่ได้อยู่ในรายการข้าม)')
      let tree = render('/api/book/nope', { publicHosts: HOSTS })
      t.eq(attrs.has('data-gate'), false, 'ปลดล็อกแล้ว — เห็นการ์ด "ไม่พบหน้านี้" ไม่ค้างที่ "กำลังตรวจสอบการเข้าระบบ..."')
      t.ok(!hasType(tree, 'EntryGate'), 'ไม่มีประตูเข้าระบบ (ไม่ออกจากระบบ/ไม่พาไปหน้าเข้าสู่ระบบ)')
      t.eq(globalThis.document.title, 'NEWCUTE', 'หน้าสาธารณะอื่นไม่เปลี่ยนชื่อแท็บ')
      // หน้าแขกหาโต๊ะ: สคริปต์ไม่ล็อกอยู่แล้ว · ยังไม่ล็อกหลังวาด + ชื่อแท็บของแขก
      attrs = setup(`/seat/${SLUG}/p`, 'shop.example.app', false)
      t.eq(attrs.has('data-gate'), false)
      tree = render(`/seat/${SLUG}/p`, { publicHosts: HOSTS })
      t.eq(attrs.has('data-gate'), false)
      t.ok(!hasType(tree, 'EntryGate'))
      t.eq(globalThis.document.title, 'หาโต๊ะของคุณ')
      // หน้าระบบในหน้าต่างใหม่: ยังล็อกไว้ และมี EntryGate (เพิกถอน session + ไปหน้าเข้าสู่ระบบ) เหมือนเดิม
      attrs = setup('/dashboard/nope', 'shop.example.app', false)
      tree = render('/dashboard/nope', { publicHosts: HOSTS })
      t.eq(attrs.get('data-gate'), 'locked', 'หน้าระบบ: หน้า 404 ไม่ปลดล็อกเอง (ให้ EntryGate ตัดสิน)')
      t.ok(hasType(tree, 'EntryGate'), 'หน้าระบบ: มีประตูเข้าระบบเหมือนเดิม')
    } finally {
      for (const k of ['window', 'document']) {
        if (had[k]) globalThis[k] = old[k]
        else delete globalThis[k]
      }
    }
    t.ok(t.readText('components/auth/NotFoundBody.tsx').includes("if (next.kind !== 'staff') unlockEntryGate()"))
  })
}
