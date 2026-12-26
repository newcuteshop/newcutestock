// ===== ร้านที่ 5 "ตารางงานของฉัน" + หน้าเลือกร้านจอเดียว (23/12/2569) =====
// สิทธิ์/จำนวนร้าน (types/index.ts, lib/auth/permissions.ts) · ธีมคราม–ไอริสครบทุกตัวแปร + คอนทราสต์ · การ์ดหน้าเลือกร้าน 2–6 ร้าน (ร้านที่ 6 เช่ารถ: car-shop.test.mjs)
// (ขนาดบนจอจริงวัดด้วยเบราว์เซอร์ตอนทำ — ที่นี่ตรวจโครง HTML/ตัวเลขที่ส่งให้ select.css)
import path from 'node:path'
import { createRequire, registerHooks } from 'node:module'
import { pathToFileURL } from 'node:url'
import { installTsxHooks } from './lib/tsx-hooks.mjs'
import { foreignPalette } from '../qa/checks.mjs'

const SHOPS = ['newcute', 'rental', 'wedding', 'seating', 'agenda', 'car']

export default async function (t) {
  installTsxHooks()
  registerHooks({
    resolve(specifier, context, next) {
      const from = context.parentURL ?? ''
      if (from.endsWith('/lib/auth/permissions.ts')) {
        // react ตัวธรรมดา (นอก Next.js) ไม่มี cache() — ในเทสต์เรียกตรงทุกครั้ง
        if (specifier === 'react') return { url: 'data:text/javascript,' + encodeURIComponent('export const cache=f=>f'), format: 'module', shortCircuit: true }
        if (specifier === 'next/navigation') return { url: 'data:text/javascript,' + encodeURIComponent('export function redirect(u){const e=new Error("REDIRECT "+u);e.url=u;throw e}'), format: 'module', shortCircuit: true }
        if (specifier === '@/lib/supabase/server') return { url: 'data:text/javascript,' + encodeURIComponent('export const createClient=()=>globalThis.__agendaShopSupabase'), format: 'module', shortCircuit: true }
      }
      if (from.endsWith('/app/select/ShopPicker.tsx')) {
        if (specifier === 'next/link') return next(pathToFileURL(path.join(t.repo, 'node_modules/next/link.js')).href, context)
        if (specifier === './select.css') return { url: 'data:text/javascript,', format: 'module', shortCircuit: true }
      }
      return next(specifier, context)
    },
  })
  const T = await t.load('types/index.ts')
  const P = await t.load('lib/auth/permissions.ts')
  const N = await t.load('app/select/shopName.ts')
  const { default: ShopPicker } = await t.load('app/select/ShopPicker.tsx')
  const require = createRequire(path.join(t.repo, 'package.json'))
  const { renderToStaticMarkup } = require('react-dom/server')
  const { createElement } = require('react')

  t.test('สิทธิ์ agenda: ค่าเริ่มต้นปิด · แอดมินเปิด · อยู่ในกลุ่มของตัวเองพอดี 1 ครั้ง', () => {
    t.eq([T.DEFAULT_PERMISSIONS.agenda, T.ADMIN_PERMISSIONS.agenda, T.NO_PERMISSIONS.agenda], [false, true, false], 'ค่าเริ่มต้น/แอดมิน/ไม่มีสิทธิ์')
    const keys = Object.keys(T.NO_PERMISSIONS).sort()
    for (const [name, o] of [['DEFAULT', T.DEFAULT_PERMISSIONS], ['ADMIN', T.ADMIN_PERMISSIONS], ['LABELS', T.PERMISSION_LABELS]]) t.eq(Object.keys(o).sort(), keys, `คีย์ครบ: ${name}`)
    t.eq(T.PERMISSION_GROUPS.flatMap(g => g.keys).sort(), keys, 'ทุกคีย์อยู่ในกลุ่มสวิตช์พอดี 1 ครั้ง')
    t.eq(T.PERMISSION_GROUPS.find(g => g.keys.includes('agenda')), { shop: 'agenda', title: 'ตารางงานประจำตัว', keys: ['agenda'] }, 'กลุ่มตารางงานประจำตัว')
    t.eq(T.PERMISSION_LABELS.agenda, 'ตารางงานประจำตัว', 'ชื่อสิทธิ์')
    t.ok(T.PERMISSION_DETAILS.agenda.includes('ของตัวเอง') && T.PERMISSION_DETAILS.agenda.includes('ร่วมกัน'), 'บอกว่าเห็นงานของใครบ้าง')
    t.eq(Object.keys(T.SHOP_PERMISSION_KEYS), SHOPS, 'ร้านทั้ง 6')
    t.eq(T.SHOP_PERMISSION_KEYS.agenda, ['agenda'], 'คีย์ของร้านตารางงาน')
  })

  t.test('จำนวนร้าน/หน้าแรกของร้านเดียว: ฝั่งเซิร์ฟเวอร์กับเมนูฝั่งเบราว์เซอร์นับตรงกัน', () => {
    const home = { newcute: '/dashboard', rental: '/rental', wedding: '/wedding', seating: '/seating', agenda: '/agenda', car: '/cars' }
    const admin = { role: 'admin', permissions: { ...T.NO_PERMISSIONS } }
    t.eq(T.countAccessibleShops('admin', {}), 6, 'แอดมิน 6 ร้าน (เมนู)')
    t.eq(P.shopCount(P.shopAccess(admin)), 6, 'แอดมิน 6 ร้าน (เซิร์ฟเวอร์)')
    t.eq([P.isAgendaStaff(admin), P.isAgendaStaff(null)], [true, false], 'แอดมินเข้าตารางงานได้ · ไม่ได้เข้าสู่ระบบ = ไม่ได้')
    t.eq(P.shopAccess(null), { newcute: false, rental: false, wedding: false, seating: false, agenda: false, car: false }, 'ไม่มี session = ไม่มีร้าน')
    // ทุกชุดร้านที่เป็นไปได้ (2^6) — ใช้คีย์แรกของแต่ละร้าน
    for (let bits = 0; bits < 64; bits++) {
      const on = SHOPS.filter((_, i) => bits & (1 << i))
      const permissions = { ...T.NO_PERMISSIONS }
      for (const s of on) permissions[T.SHOP_PERMISSION_KEYS[s][0]] = true
      const s = { role: 'staff', permissions }
      const access = P.shopAccess(s)
      t.eq(SHOPS.filter(k => access[k]), on, `ร้านที่เข้าได้ ${on.join('+') || '-'}`)
      t.eq([P.shopCount(access), T.countAccessibleShops('staff', permissions)], [on.length, on.length], `จำนวนร้าน ${on.join('+') || '-'}`)
      t.eq(P.singleShopHome(access), on.length === 1 ? home[on[0]] : null, `หน้าแรก ${on.join('+') || '-'}`)
      t.eq(P.canSwitchShop(access), on.length >= 2, `เปลี่ยนร้าน ${on.join('+') || '-'}`)
      t.eq(P.isAgendaStaff(s), on.includes('agenda'), `isAgendaStaff ${on.join('+') || '-'}`)
    }
  })

  t.test('requireAgenda: ไม่เข้าสู่ระบบ → /login · ไม่มีสิทธิ์/อ่านสิทธิ์ไม่ได้ → /select · มีสิทธิ์ → ผ่าน', async () => {
    const as = (user, reply) => {
      globalThis.__agendaShopSupabase = {
        auth: { getUser: async () => ({ data: { user } }) },
        from: () => ({ select: () => ({ eq: () => ({ maybeSingle: async () => reply }) }) }),
      }
      return P.requireAgenda().then(s => s.permissions.agenda, e => e.url ?? String(e))
    }
    const u = { id: 'u1', email: 'x@newcute.com' }
    const prof = permissions => ({ data: { role: 'staff', permissions, full_name: null }, error: null })
    t.eq(await as(null, null), '/login', 'ไม่ได้เข้าสู่ระบบ')
    t.eq(await as(u, { data: null, error: { message: 'x' } }), '/select', 'อ่านโปรไฟล์ไม่ได้ = ไม่ให้เข้า')
    t.eq(await as(u, prof({ seating: true })), '/select', 'มีแต่สิทธิ์ร้านอื่น')
    t.eq(await as(u, prof({ agenda: 'true' })), '/select', 'ค่าที่ไม่ใช่ boolean จริง = ไม่ให้เข้า')
    t.eq(await as(u, prof({ agenda: true })), true, 'มีสิทธิ์ตารางงาน')
    t.eq(await as(u, prof('{"agenda":true}')), true, 'สิทธิ์เก็บเป็นข้อความ JSON')
    delete globalThis.__agendaShopSupabase
  })

  t.test('ธีมคราม–ไอริส: ตัวแปรครบเท่าร้านอื่น · คอนทราสต์ผ่าน · ไม่ซ้ำสีปุ่มร้านอื่น', () => {
    const css = t.readText('app/globals.css')
    const block = shop => {
      const at = css.indexOf(`[data-shop='${shop}'] {`)
      t.ok(at > 0, `มีบล็อกธีม ${shop}`)
      const body = css.slice(at, css.indexOf('\n}', at))
      return new Map([...body.matchAll(/--c-([a-z0-9-]+):\s*(url\(|\d+ \d+ \d+)/g)].map(m => [m[1], m[2]]))
    }
    const A = block('agenda')
    for (const s of SHOPS.filter(x => x !== 'agenda')) t.eq([...A.keys()].sort(), [...block(s).keys()].sort(), `ตัวแปรชุดเดียวกับ ${s}`)
    const lum = v => {
      const [r, g, b] = v.split(' ').map(n => { const c = n / 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4 })
      return 0.2126 * r + 0.7152 * g + 0.0722 * b
    }
    const col = k => (k === 'white' ? '255 255 255' : A.get(k))
    const ratio = (a, b) => { const [x, y] = [lum(col(a)), lum(col(b))].sort((m, n) => n - m); return (x + 0.05) / (y + 0.05) }
    for (const [a, b, min] of [
      ['ink', 'canvas', 7], ['gray-400', 'white', 4.5], ['gray-400', 'canvas', 4.5], ['gray-500', 'white', 4.5], ['brand-700', 'white', 4.5],
      ['brand-700', 'brand-100', 4.5], ['on-primary', 'brand-400', 4.5], ['on-primary', 'brand-500', 4.5], ['white', 'brand-600', 4.5],
      ['brand-600', 'brand-400', 3], ['side-nav', 'side', 4.5], ['side-muted', 'side', 4.5], ['side-active-ink', 'side-active', 4.5],
      ['gray-700', 'brand-400', 4.5], ['white', 'side-badge', 4.5],
    ]) t.ok(ratio(a, b) >= min, `คอนทราสต์ ${a} บน ${b} = ${ratio(a, b).toFixed(2)} (ต้อง ≥ ${min})`)
    t.ok(css.includes(`[data-shop='agenda'] :is(.choice, .chip-toggle)`), 'กฎชิปที่เลือก (gray-500 บน brand-400 ไม่ถึงเกณฑ์)')
    const foreign = foreignPalette(path.join(t.repo, 'app', 'globals.css'), 'agenda')
    for (const step of ['300', '400', '500', '600', '700']) t.ok(!(A.get(`brand-${step}`).replaceAll(' ', ',') in foreign), `brand-${step} ไม่ซ้ำร้านอื่น`)
  })

  t.test('ขนาดชื่อร้าน: ชื่อสั้นเท่ากันทุกใบ · คำยาวที่สุดกำหนดขนาด · ชื่อแปลกไม่ทำให้พัง', () => {
    const f = N.nameFits(['NEWCUTE', 'ร้านเช่าชุด', 'b.oncloud.wedding content', 'ผังงานแต่ง', 'ตารางงานของฉัน'])
    t.eq(new Set([0, 1, 3, 4].map(i => JSON.stringify(f[i]))).size, 1, 'ชื่อสั้น 4 ใบขนาดเดียวกัน')
    // ความกว้างจริงของฟอนต์ Prompt 800 (วัดในเบราว์เซอร์): ค่าประมาณต้องไม่ต่ำกว่าของจริง และไม่เกินจริงมาก
    for (const [word, real] of [['NEWCUTE', 4.9], ['ร้านเช่าชุด', 4.32], ['b.oncloud.wedding', 9.445], ['content', 3.819], ['ผังงานแต่ง', 5.027], ['ตารางงานของฉัน', 7.611]]) {
      const e = N.textEm(word)
      t.ok(e >= real && e <= real * 1.2, `ความกว้าง "${word}" ประมาณ ${e.toFixed(2)} (จริง ${real})`)
    }
    t.ok(f[2].two >= 9.445 && f[2].two < f[2].one, 'ชื่อ 2 คำ: 2 บรรทัดได้ตัวใหญ่กว่า และคำยาวไม่ถูกตัด')
    for (const names of [[''], [' '], ['ก'.repeat(200)], ['W'.repeat(80), 'ก']]) {
      for (const x of N.nameFits(names)) t.ok(Number.isFinite(x.one) && Number.isFinite(x.two) && x.two >= 5 && x.one >= x.two - 0.01, `ชื่อแปลก ${names[0].slice(0, 6)}…`)
    }
  })

  t.test('หน้าเลือกร้าน: การ์ดตรงตามสิทธิ์ 2–6 ใบ · ลิงก์/สี/ชื่อถูกร้าน · 1 การ์ด = 1 ลิงก์', () => {
    const render = (on, over = {}) => renderToStaticMarkup(createElement(ShopPicker, {
      who: 'ผู้ทดสอบ', access: Object.fromEntries(SHOPS.map(s => [s, on.includes(s)])), rentalName: 'ร้านเช่าชุด', weddingName: 'b.oncloud.wedding content', weddingLogoUrl: '',
      seatingName: 'ผังงานแต่ง', seatingLogoUrl: '', carName: 'ร้านเช่ารถ', carLogoUrl: '', logout: createElement('button', { type: 'button' }, 'ออกจากระบบ'), ...over,
    }))
    const href = { newcute: '/dashboard', rental: '/rental', wedding: '/wedding', seating: '/seating', agenda: '/agenda', car: '/cars' }
    for (const on of [SHOPS, SHOPS.slice(0, 5), SHOPS.slice(0, 4), ['rental', 'wedding', 'agenda'], ['newcute', 'agenda']]) {
      const html = render(on)
      t.eq([...html.matchAll(/<li[^>]* data-shop="([a-z]+)"/g)].map(m => m[1]), on, `การ์ด ${on.length} ใบ ตามลำดับ`)
      t.eq([...html.matchAll(/<a [^>]*href="([^"]+)"/g)].map(m => m[1]), on.map(s => href[s]), `ลิงก์ ${on.length} ใบ`)
      t.ok(html.includes(`data-n="${on.length}"`) && html.includes(`--sel-n:${on.length}`), `จำนวนร้านส่งให้ CSS (${on.length})`)
      t.ok(html.includes('เลือกร้านที่ต้องการจัดการ') && html.includes('ออกจากระบบ') && html.includes('สวัสดี ผู้ทดสอบ'), 'หัวเรื่อง + ปุ่มออกจากระบบ')
    }
    const all = render(SHOPS)
    t.ok(all.includes('ตารางงานของฉัน') && all.includes('ตารางงานประจำตัว'), 'การ์ดตารางงานของฉัน')
    t.ok(/<span class="sel-kind"><\/span>/.test(all), 'ชื่อร้านตรงกับประเภทร้าน = ไม่แสดงซ้ำ (แต่ยังมีแถว)')
    t.ok(!all.includes('ผังที่นั่งงานแต่ง ·'), 'ประเภทร้านผังงานแต่งเหลือท่อนแรก')
    t.ok(render(SHOPS, { weddingLogoUrl: 'https://x.test/logo.png' }).includes('<img src="https://x.test/logo.png"'), 'โลโก้ร้านที่อัปโหลด')
    t.ok(!/min-h-screen/.test(t.readText('app/select/page.tsx') + t.readText('app/select/layout.tsx').replace(/\{\/\*[\s\S]*?\*\/\}/g, '')), 'ไม่มีกล่องสูง 100vh (iPhone จะเลื่อนได้)')
  })
}
