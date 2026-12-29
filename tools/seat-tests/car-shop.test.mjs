// ===== ร้านที่ 6 "ร้านเช่ารถ" (/cars): การต่อเข้ากับโครงแอป (26/12/2569) =====
// ธีมตามเส้นทาง · สิทธิ์ car / car_manage · เมนู + ตัวเลขบนเมนู · ชื่อร้าน/โลโก้จากฐานข้อมูล · การ์ดหน้าเลือกร้าน 6 ใบ · ธีม "ทะเลใส" + คอนทราสต์
// (สูตรคิดเงิน/วันเวลาอยู่ใน cars-core.test.mjs · ขนาดบนจอจริงวัดด้วยเบราว์เซอร์ตอนทำ — ที่นี่ตรวจกฎใน select.css)
import path from 'node:path'
import vm from 'node:vm'
import { createRequire, registerHooks } from 'node:module'
import { pathToFileURL } from 'node:url'
import { installTsxHooks } from './lib/tsx-hooks.mjs'
import { foreignPalette } from '../qa/checks.mjs'

const SHOPS = ['newcute', 'rental', 'wedding', 'seating', 'agenda', 'car']
const js = code => ({ url: 'data:text/javascript,' + encodeURIComponent(code), format: 'module', shortCircuit: true })

export default async function (t) {
  installTsxHooks()
  registerHooks({
    resolve(specifier, context, next) {
      const from = context.parentURL ?? ''
      // ทุกไฟล์เทสต์รันในโปรเซสเดียว (โมดูลถูกแคช) → ใช้ชื่อตัวแปรจำลองเดียวกับ agenda-shop.test.mjs ไม่ว่าไฟล์ไหนโหลดก่อน
      if (from.endsWith('/lib/auth/permissions.ts')) {
        if (specifier === 'react') return js('export const cache=f=>f')
        if (specifier === 'next/navigation') return js('export function redirect(u){const e=new Error("REDIRECT "+u);e.url=u;throw e}')
        if (specifier === '@/lib/supabase/server') return js('export const createClient=()=>globalThis.__agendaShopSupabase')
      }
      if (specifier.endsWith('.css')) return { url: 'data:text/javascript,', format: 'module', shortCircuit: true }
      if (specifier === 'next/link') return next(pathToFileURL(path.join(t.repo, 'node_modules/next/link.js')).href, context)
      if (specifier === 'next/navigation') return js('export const usePathname=()=>"/cars";export const useRouter=()=>({});export function redirect(){}')
      if (specifier === '@/lib/supabase/client') return js('export const createClient=()=>({})')
      return next(specifier, context)
    },
  })
  const T = await t.load('types/index.ts')
  const P = await t.load('lib/auth/permissions.ts')
  const TH = await t.load('lib/shopTheme.ts')
  const S = await t.load('components/layout/Sidebar.tsx')
  const C = await t.load('lib/cars.ts')
  const CS = await t.load('lib/carsServer.ts')
  const { default: CarMark } = await t.load('components/cars/CarMark.tsx')
  const { default: ShopPicker } = await t.load('app/select/ShopPicker.tsx')
  const require = createRequire(path.join(t.repo, 'package.json'))
  const { renderToStaticMarkup } = require('react-dom/server')
  const { createElement } = require('react')
  const staff = permissions => ({ role: 'staff', permissions: { ...T.NO_PERMISSIONS, ...permissions } })

  t.test('ธีมตามเส้นทาง: /cars และ /cars/... = car · ชื่อคล้ายกันไม่ติดธีมนี้ · สคริปต์ก่อนวาดตอบตรงกัน', () => {
    const boot = p => {
      const root = { dataset: {}, setAttribute(k, v) { if (k === 'data-shop') this.dataset.shop = v } }
      const document = { documentElement: root }
      vm.runInNewContext(TH.shopThemeBootScript([]), { document, location: { pathname: p, hostname: 'app.test', host: 'app.test' }, window: { location: { pathname: p } } })
      return root.dataset.shop
    }
    for (const [p, want] of [['/cars', 'car'], ['/cars/', 'car'], ['/cars/rentals/0123', 'car'], ['/cars/settings', 'car'], ['/carsx', 'newcute'], ['/car', 'newcute'], ['/cars-old/x', 'newcute'], ['/rental', 'rental'], ['/rental/cars', 'rental'], ['/select', 'newcute']]) {
      t.eq(TH.shopThemeForPath(p), want, `ธีม ${p}`)
      t.eq(boot(p), want, `สคริปต์ก่อนวาด ${p}`)
    }
  })

  t.test('สิทธิ์ car / car_manage: ค่าเริ่มต้นปิด · ผู้จัดการได้สิทธิ์พนักงานด้วย · ไม่ปนกับร้านเช่าชุด', () => {
    for (const k of ['car', 'car_manage']) t.eq([T.DEFAULT_PERMISSIONS[k], T.ADMIN_PERMISSIONS[k], T.NO_PERMISSIONS[k]], [false, true, false], `ค่าเริ่มต้น/แอดมิน/ไม่มีสิทธิ์ ${k}`)
    t.eq(T.PERMISSION_GROUPS.find(g => g.shop === 'car'), { shop: 'car', title: 'Max EV Cars', keys: ['car_drive', 'car', 'car_manage'] }, 'กลุ่มสวิตช์ร้านเช่ารถ')
    t.eq([T.PERMISSION_LABELS.car, T.PERMISSION_LABELS.car_manage], ['พนักงาน Max EV Cars', 'ผู้จัดการ Max EV Cars'], 'ชื่อสิทธิ์')
    t.eq(T.SHOP_PERMISSION_KEYS.car, ['car_drive', 'car', 'car_manage'], 'คีย์ของร้าน')
    const n = T.normalizePermissions({ car_manage: true })
    t.eq([n.car, n.car_manage, !!n.rental, !!n.rental_manage], [true, true, false, false], 'เก็บแต่ car_manage → อ่านได้ car ด้วย ไม่ลามไปร้านเช่าชุด')
    const r = T.normalizePermissions({ rental_manage: true })
    t.eq([!!r.car, !!r.car_manage], [false, false], 'สิทธิ์ร้านเช่าชุดไม่เปิดร้านเช่ารถ')
    for (const [who, s, want] of [['ไม่ได้เข้าสู่ระบบ', null, [false, false]], ['พนักงาน', staff({ car: true }), [true, false]], ['ผู้จัดการ', staff({ car: true, car_manage: true }), [true, true]], ['ผู้จัดการ (คีย์เดียว)', staff({ car_manage: true }), [true, true]], ['ร้านอื่น', staff({ rental: true, rental_manage: true }), [false, false]], ['แอดมิน', { role: 'admin', permissions: T.NO_PERMISSIONS }, [true, true]]]) {
      t.eq([P.isCarStaff(s), P.isCarManager(s)], want, `isCarStaff/isCarManager: ${who}`)
      t.eq(P.shopAccess(s).car, want[0], `shopAccess.car: ${who}`)
    }
    t.eq(P.singleShopHome(P.shopAccess(staff({ car: true }))), '/cars', 'มีร้านเดียว → เข้า /cars ทันที')
    t.eq(P.singleShopHome(P.shopAccess(staff({ car: true, agenda: true }))), null, 'มี 2 ร้าน → หน้าเลือกร้าน')
  })

  t.test('requireCar / requireCarManager: ไม่เข้าสู่ระบบ → /login · ไม่มีสิทธิ์ → /select · พนักงานเปิดหน้าผู้จัดการ → /cars', async () => {
    const as = (guard, user, reply) => {
      globalThis.__agendaShopSupabase = {
        auth: { getUser: async () => ({ data: { user } }) },
        from: () => ({ select: () => ({ eq: () => ({ maybeSingle: async () => reply }) }) }),
      }
      return P[guard]().then(() => 'ผ่าน', e => e.url ?? String(e))
    }
    const u = { id: 'u1', email: 'x@newcute.com' }
    const prof = (permissions, role = 'staff') => ({ data: { role, permissions, full_name: null }, error: null })
    for (const [who, user, reply, car, manager] of [
      ['ไม่ได้เข้าสู่ระบบ', null, null, '/login', '/login'],
      ['อ่านโปรไฟล์ไม่ได้', u, { data: null, error: { message: 'x' } }, '/select', '/select'],
      ['สิทธิ์ร้านอื่น', u, prof({ rental: true, rental_manage: true }), '/select', '/select'],
      ['ค่าไม่ใช่ boolean จริง', u, prof({ car: 'true', car_manage: 1 }), '/select', '/select'],
      ['พนักงาน', u, prof({ car: true }), 'ผ่าน', '/cars'],
      ['ผู้จัดการ', u, prof({ car_manage: true }), 'ผ่าน', 'ผ่าน'],
      ['แอดมิน', u, prof({}, 'admin'), 'ผ่าน', 'ผ่าน'],
    ]) {
      t.eq(await as('requireCar', user, reply), car, `requireCar: ${who}`)
      t.eq(await as('requireCarManager', user, reply), manager, `requireCarManager: ${who}`)
    }
    delete globalThis.__agendaShopSupabase
    for (const [f, g] of [['layout', 'requireCarDriver'], ['page', 'requireCar'], ['handover/page', 'requireCarDriver'], ['handover/[id]/page', 'requireCarDriver'], ['reports/page', 'requireCarManager'], ['settings/page', 'requireCarManager']]) t.ok(t.readText(`app/(cars)/cars/${f}.tsx`).includes(`await ${g}()`), `${f}.tsx กันด้วย ${g}`)
  })

  t.test('เมนู: 9 รายการตามลำดับ · รายงาน/ตั้งค่าเฉพาะผู้จัดการ · ตัวเลขบนเมนูถูกช่อง', () => {
    const items = S.CAR_NAV_ITEMS
    t.eq(items.map(i => [i.href, i.label]), [['/cars', 'ภาพรวมวันนี้'], ['/cars/handover', 'ส่ง-รับรถ'], ['/cars/calendar', 'ปฏิทินรถ'], ['/cars/rentals', 'จอง/สัญญาเช่า'], ['/cars/fleet', 'รถ'], ['/cars/customers', 'ลูกค้า'], ['/cars/money', 'การเงิน'], ['/cars/reports', 'รายงาน'], ['/cars/settings', 'ตั้งค่าร้าน']], 'ชื่อ/ลิงก์/ลำดับ')
    t.eq(items.filter(i => i.perm === 'car_manage').map(i => i.href), ['/cars/reports', '/cars/settings'], 'เฉพาะผู้จัดการ')
    t.eq(items.filter(i => i.badge).map(i => [i.href, i.badge]), [['/cars/handover', 'car_jobs'], ['/cars/rentals', 'car_rentals'], ['/cars/fleet', 'car_docs']], 'ช่องตัวเลข')
    t.eq(items.filter(i => i.group === 'settings').map(i => i.href), ['/cars/settings'], 'กลุ่มตั้งค่า')
    const draw = (permissions, over = {}) => renderToStaticMarkup(createElement(S.default, {
      email: 'c@newcute.com', fullName: 'ผู้ทดสอบ', role: 'staff', permissions: { ...T.NO_PERMISSIONS, ...permissions }, shop: 'car', shopName: '', shopLogoUrl: '', canSwitchShop: false, badges: { car_rentals: 3, car_docs: 12 }, ...over,
    }))
    const links = html => [...new Set([...html.matchAll(/href="(\/cars[^"]*)"/g)].map(m => m[1]))]
    const asStaff = draw({ car: true }), asManager = draw({ car: true, car_manage: true })
    t.eq(links(asStaff), items.filter(i => !i.perm || i.perm === 'car').map(i => i.href), 'พนักงานเห็น 7 เมนู')
    t.eq(links(asManager), items.map(i => i.href), 'ผู้จัดการเห็นครบ 9 เมนู')
    t.eq(links(draw({ car_drive: true })), ['/cars/handover'], 'คนส่งรถเห็นเมนูเดียว')
    t.ok(asManager.includes(C.DEFAULT_CAR_SHOP_NAME), 'ยังไม่ได้ตั้งชื่อร้าน = ชื่อเริ่มต้น')
    t.eq(['', '  ', null, undefined, 5, 'ร้านเช่ารถ', ' ร้านเช่ารถ ', ' ร้านอื่น '].map(C.carShopName), [...Array(7).fill('Max EV Cars'), 'ร้านอื่น'], 'ชื่อร้านที่ใช้แสดง')
    t.ok(draw({ car: true }, { shopName: 'ริมทะเล คาร์เร้นท์' }).includes('ริมทะเล คาร์เร้นท์'), 'ชื่อร้านที่ตั้งไว้')
    t.ok(draw({ car: true }, { shopLogoUrl: 'https://x.test/logo.png' }).includes('https://x.test/logo.png'), 'โลโก้ร้าน')
  })

  t.test('ชื่อร้าน/โลโก้/ตัวเลขบนเมนูจากฐานข้อมูล: อ่านไม่ได้หรือค่าแปลก = ค่าเริ่มต้น ไม่ throw', async () => {
    const was = process.env.NEXT_PUBLIC_SUPABASE_URL
    process.env.NEXT_PUBLIC_SUPABASE_URL = 'https://db.test/'
    try {
      const none = { shopName: C.DEFAULT_CAR_SHOP_NAME, logoUrl: '' }
      const db = reply => ({ rpc: async fn => (typeof reply === 'function' ? reply(fn) : reply) })
      const boom = { rpc: () => { throw new Error('เน็ตหลุด') } }
      let asked = ''
      t.eq(await CS.loadCarBrand(db(fn => { asked = fn; return { data: { shop_name: ' ริมทะเล ', logo_path: 'logo/a b.png' }, error: null } })), { shopName: 'ริมทะเล', logoUrl: 'https://db.test/storage/v1/object/public/car-public/logo/a%20b.png' }, 'ชื่อ + โลโก้')
      t.eq(asked, 'car_brand', 'เรียก car_brand')
      for (const [m, r] of [['ยังไม่รัน SQL', { data: null, error: { code: 'PGRST202' } }], ['ค่าว่าง', { data: { shop_name: '', logo_path: '' }, error: null }], ['ชนิดผิด', { data: { shop_name: 5, logo_path: {} }, error: null }], ['ไม่ใช่ object', { data: [1], error: null }]]) t.eq(await CS.loadCarBrand(db(r)), none, `ชื่อร้าน: ${m}`)
      t.eq(await CS.loadCarBrand(boom), none, 'ชื่อร้าน: คำขอพัง')
      t.eq(await CS.loadCarBadges(db(fn => { asked = fn; return { data: { jobs: 3, rentals: 4, docs: '2' }, error: null } })), { jobs: 3, rentals: 4, docs: 2 }, 'ตัวเลขบนเมนู')
      t.eq(asked, 'car_badges', 'เรียก car_badges')
      t.eq(await CS.loadCarBadges(db({ data: { rentals: -1, docs: 'x' }, error: null })), { jobs: 0, rentals: 0, docs: 0 }, 'ตัวเลขแปลก = 0')
      t.eq([await CS.loadCarBadges(db({ data: null, error: { code: '42501' } })), await CS.loadCarBadges(boom)], [null, null], 'อ่านไม่ได้ = ไม่แสดงตัวเลข')
      for (const [p, want] of [['', ''], [null, ''], ['car-public/x.webp', 'https://db.test/storage/v1/object/public/car-public/x.webp'], ['../car-files/id.jpg', 'https://db.test/storage/v1/object/public/car-public/car-files/id.jpg'], ['https://cdn.test/a.png', 'https://cdn.test/a.png'], ['javascript:alert(1)', 'https://db.test/storage/v1/object/public/car-public/javascript%3Aalert(1)']]) t.eq(CS.carPublicUrl(p), want, `ลิงก์รูป ${p}`)
    } finally {
      if (was === undefined) delete process.env.NEXT_PUBLIC_SUPABASE_URL
      else process.env.NEXT_PUBLIC_SUPABASE_URL = was
    }
  })

  t.test('หน้าเลือกร้าน: การ์ดร้านเช่ารถ + ผังการ์ด 6 ใบใน select.css', () => {
    const render = (on, over = {}) => renderToStaticMarkup(createElement(ShopPicker, {
      who: 'ผู้ทดสอบ', access: Object.fromEntries(SHOPS.map(s => [s, on.includes(s)])), rentalName: 'ร้านเช่าชุด', weddingName: 'b.oncloud', weddingLogoUrl: '',
      seatingName: 'ผังงานแต่ง', seatingLogoUrl: '', carName: 'ร้านเช่ารถ', carLogoUrl: '', logout: createElement('button', { type: 'button' }, 'ออกจากระบบ'), ...over,
    }))
    const all = render(SHOPS)
    t.eq([...all.matchAll(/<li[^>]* data-shop="([a-z]+)"/g)].map(m => m[1]), SHOPS, '6 ใบ ร้านเช่ารถอยู่ท้ายสุด')
    t.ok(all.includes('data-n="6"') && all.includes('--sel-n:6'), 'จำนวนร้านส่งให้ CSS')
    const card = all.slice(all.indexOf('data-shop="car"'))
    t.ok(card.includes('href="/cars"') && ['ปฏิทินรถ', 'สัญญาเช่า', 'ส่ง-รับรถ', 'การเงิน'].every(w => card.includes(w)), 'ลิงก์ + งานหลัก')
    t.ok(!render(SHOPS.filter(s => s !== 'car')).includes('/cars'), 'ไม่มีสิทธิ์ = ไม่มีการ์ด')
    t.ok(render(['agenda', 'car'], { carName: 'ริมทะเล', carLogoUrl: 'https://x.test/car.png' }).includes('<img src="https://x.test/car.png"'), 'โลโก้ร้านที่อัปโหลด')
    const css = t.readText('app/select/select.css').replaceAll('\r\n', '\n')
    t.ok(/\.sel\[data-n='6'\] \{ --sel-rows: 3; \}/.test(css), 'มือถือแนวนอน: 2 × 3')
    const mid = css.slice(css.indexOf('@media (min-width: 960px) and (max-width: 1279.98px)'))
    t.ok(/--sel-cols: 3;\s*--sel-rows: 2;/.test(mid), 'iPad แนวนอน: 3 × 2')
  })

  t.test('สัญลักษณ์ร้าน: 3 ขนาด · สีเรียบจากธีม · ไม่ใช้ id', () => {
    const { sm, md, lg } = Object.fromEntries(['sm', 'md', 'lg'].map(size => [size, renderToStaticMarkup(createElement(CarMark, { size }))]))
    t.ok(sm.includes('h-8 w-8') && md.includes('h-10 w-10') && lg.includes('h-16 w-16'), 'ขนาด 32/40/64')
    t.ok(sm.includes('aria-hidden="true"') && !/ id="|Gradient|filter|shadow|#[0-9a-f]{3,6}/i.test(sm), 'ตกแต่งล้วน ไม่มีไล่สี/เงา/สีตายตัว')
  })

  t.test('ธีมทะเลใส: ตัวแปรครบเท่าร้านอื่น · คอนทราสต์ผ่าน · ไม่ซ้ำสีร้านอื่น', () => {
    const css = t.readText('app/globals.css')
    const block = shop => {
      const at = css.indexOf(`[data-shop='${shop}'] {`)
      t.ok(at > 0, `มีบล็อกธีม ${shop}`)
      const body = css.slice(at, css.indexOf('\n}', at))
      return new Map([...body.matchAll(/--c-([a-z0-9-]+):\s*(url\(|\d+ \d+ \d+)/g)].map(m => [m[1], m[2]]))
    }
    const A = block('car')
    for (const s of SHOPS.filter(x => x !== 'car')) t.eq([...A.keys()].sort(), [...block(s).keys()].sort(), `ตัวแปรชุดเดียวกับ ${s}`)
    const lum = v => {
      const [r, g, b] = v.split(' ').map(n => { const c = n / 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4 })
      return 0.2126 * r + 0.7152 * g + 0.0722 * b
    }
    const col = k => (k === 'white' ? '255 255 255' : A.get(k))
    const ratio = (a, b) => { const [x, y] = [lum(col(a)), lum(col(b))].sort((m, n) => n - m); return (x + 0.05) / (y + 0.05) }
    for (const [a, b, min] of [
      ['ink', 'canvas', 7], ['gray-400', 'white', 4.5], ['gray-400', 'canvas', 4.5], ['gray-500', 'white', 4.5], ['brand-700', 'white', 4.5],
      ['brand-700', 'brand-100', 4.5], ['on-primary', 'brand-400', 4.5], ['on-primary', 'brand-500', 4.5],
      ['white', 'brand-600', 4.5], ['white', 'brand-700', 4.5], ['white', 'brand-800', 4.5], // ปุ่มหลักของร้านนี้ = ตัวขาวบน 600/700/800
      ['brand-600', 'brand-400', 3], ['side-nav', 'side', 4.5], ['side-muted', 'side', 4.5], ['side-active-ink', 'side-active', 4.5],
      ['gray-700', 'brand-400', 4.5], ['white', 'side-badge', 4.5],
    ]) t.ok(ratio(a, b) >= min, `คอนทราสต์ ${a} บน ${b} = ${ratio(a, b).toFixed(2)} (ต้อง ≥ ${min})`)
    t.ok(css.includes(`[data-shop='car'] :is(.choice, .chip-toggle)`), 'กฎชิปที่เลือก (gray-500 บน brand-400 ไม่ถึงเกณฑ์)')
    t.ok(css.includes(`:where([data-shop='car']) .btn-primary`), 'ปุ่มหลักของร้านนี้')
    const foreign = foreignPalette(path.join(t.repo, 'app', 'globals.css'), 'car')
    for (const step of ['300', '400', '500', '600', '700']) t.ok(!(A.get(`brand-${step}`).replaceAll(' ', ',') in foreign), `brand-${step} ไม่ซ้ำร้านอื่น`)
  })
}
