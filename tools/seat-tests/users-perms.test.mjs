// ===== หน้าจัดการผู้ใช้: สิทธิ์ต้องตรงกับเมนูจริงของทุกร้าน (types/index.ts, components/layout/Sidebar.tsx, หน้าใน app/) =====
// วิธีรัน:  node tools/seat-tests/run.mjs users-perms   (ไม่แตะเน็ต/ฐานข้อมูล)
import fs from 'node:fs'
import path from 'node:path'
import { createRequire, registerHooks } from 'node:module'
import { pathToFileURL } from 'node:url'
import { installTsxHooks } from './lib/tsx-hooks.mjs'

const SHOPS = ['newcute', 'rental', 'wedding', 'seating', 'agenda', 'car']
const js = code => ({ url: 'data:text/javascript,' + encodeURIComponent(code), format: 'module', shortCircuit: true })

export default async function (t) {
  installTsxHooks()
  registerHooks({
    resolve(specifier, context, next) {
      const from = context.parentURL ?? ''
      if (/\/components\/|\/app\//.test(from)) {
        if (specifier === 'next/link') return next(pathToFileURL(path.join(t.repo, 'node_modules/next/link.js')).href, context)
        if (specifier === 'next/navigation') return js('export const usePathname=()=>"/users";export const useRouter=()=>({refresh(){},push(){},replace(){}});export function redirect(){}')
        if (specifier.endsWith('.css')) return js('')
        if (specifier === '@/lib/supabase/client') return js('export const createClient=()=>({})')
        if (specifier === './actions' && from.includes('/users/')) return js('export const createUserAction=()=>{},updateUserAction=()=>{},deleteUserAction=()=>{}')
      }
      return next(specifier, context)
    },
  })
  const T = await t.load('types/index.ts')
  const S = await t.load('components/layout/Sidebar.tsx')
  const { default: PermissionSwitches } = await t.load('app/(dashboard)/users/PermissionSwitches.tsx')
  const { default: UsersClient } = await t.load('app/(dashboard)/users/UsersClient.tsx')
  const require = createRequire(path.join(t.repo, 'package.json'))
  const { renderToStaticMarkup } = require('react-dom/server')
  const { createElement } = require('react')
  const KEYS = Object.keys(T.NO_PERMISSIONS)
  const NAV = { newcute: S.NAV_ITEMS, rental: S.RENTAL_NAV_ITEMS, wedding: S.WEDDING_NAV_ITEMS, seating: S.SEATING_NAV_ITEMS, agenda: S.AGENDA_NAV_ITEMS, car: S.CAR_NAV_ITEMS }
  const perms = (...on) => ({ ...T.NO_PERMISSIONS, ...Object.fromEntries(on.map(k => [k, true])) })
  const text = html => html.replace(/<[^>]+>/g, '|').replace(/&quot;/g, '"').replace(/&amp;/g, '&')

  t.test('ทุกคีย์มีชื่อ + คำอธิบาย และอยู่ในกลุ่มร้านที่ถูกต้องพอดี 1 ครั้ง', () => {
    for (const [name, o] of [['ชื่อ', T.PERMISSION_LABELS], ['คำอธิบาย', T.PERMISSION_DETAILS]]) {
      t.eq(Object.keys(o).sort(), [...KEYS].sort(), `${name}ครบทุกคีย์`)
      t.eq(Object.entries(o).filter(([, v]) => !v.trim() || v === 'TODO').map(([k]) => k), [], `${name}ไม่ว่าง`)
    }
    t.eq(new Set(Object.values(T.PERMISSION_LABELS)).size, KEYS.length, 'ชื่อสิทธิ์ไม่ซ้ำกัน')
    t.eq(T.PERMISSION_GROUPS.map(g => g.shop), SHOPS, 'กลุ่มครบ 6 ร้าน')
    for (const g of T.PERMISSION_GROUPS) t.eq([...g.keys].sort(), [...T.SHOP_PERMISSION_KEYS[g.shop]].sort(), `กลุ่ม ${g.shop} = คีย์ที่เข้าร้านนั้นได้`)
  })

  t.test('ทุกเมนูของทุกร้านมีที่มาพอดี 1 อย่าง: สิทธิ์ 1 ข้อ / ทุกคนในร้าน / เฉพาะ Admin', () => {
    for (const shop of SHOPS) {
      const { everyone, adminOnly } = S.commonMenus(shop)
      const keys = T.PERMISSION_GROUPS.find(g => g.shop === shop).keys
      const listed = [...keys.flatMap(k => S.menusOfPermission(shop, k).map(i => i.label)), ...everyone, ...adminOnly]
      t.eq([...listed].sort(), NAV[shop].map(i => i.label).sort(), `เมนู ${shop} ครบ ไม่ขาดไม่ซ้ำ`)
      t.eq(S.menuCount(shop), NAV[shop].length, `จำนวนเมนู ${shop}`)
    }
    // เมนูที่หน้านี้บอก = เมนูที่คนนั้นเห็นจริงเมื่อเปิดสิทธิ์ข้อเดียว (รวมสิทธิ์คู่ที่เปิดให้ด้วย)
    for (const { shop, keys } of T.PERMISSION_GROUPS) for (const key of keys) {
      const p = T.togglePermission(perms(), key, true)
      const told = new Set(KEYS.filter(k => p[k]).flatMap(k => S.menusOfPermission(shop, k).map(i => i.label)))
      for (const l of S.commonMenus(shop).everyone) told.add(l)
      t.eq(S.visibleNavItems(p, 'staff', shop).map(i => i.label).sort(), [...told].sort(), `เปิด ${key} อย่างเดียว`)
    }
  })

  t.test('ตัวกันของหน้า ตรงกับสิทธิ์ของเมนู', () => {
    const files = Object.fromEntries(SHOPS.map(s => [s, `app/(${s === 'newcute' ? 'dashboard' : s === 'car' ? 'cars' : s})`]))
    const base = { rental: 'requireRental', wedding: 'requireWedding', seating: 'requireSeating', agenda: 'requireAgenda', car: 'requireCar' }
    // ร้านเช่ารถกำลังสร้าง: ตราบที่หน้าแรกยังเป็นหัวหน้าชั่วคราว (CARS_PLACEHOLDER) หน้าที่ยังไม่มีไฟล์ข้ามได้ — หน้าจริงมาแทนเมื่อไร ต้องมีครบทุกเมนู
    const building = t.readText('app/(cars)/cars/page.tsx').includes('CARS_PLACEHOLDER')
    for (const shop of SHOPS) for (const item of NAV[shop]) {
      if (building && shop === 'car' && !t.exists(`${files.car}${item.href}/page.tsx`)) continue
      const src = fs.readFileSync(path.join(t.repo, files[shop], item.href, 'page.tsx'), 'utf8')
      const want = item.adminOnly ? 'requireAdmin()'
        : shop === 'newcute' ? (item.perm ? `requirePermission('${item.perm}')` : 'getSession()')
        : `${base[shop]}${shop === 'car' ? { car_manage: 'Manager', car: '' }[item.perm] ?? 'Driver' : item.perm ? 'Manager' : ''}()`
      t.ok(src.includes(`await ${want}`), `${item.href} ต้องกันด้วย ${want}`)
    }
  })

  t.test('สิทธิ์คู่กัน: ผู้จัดการได้สิทธิ์พนักงาน · คืนสินค้าต้องมีขาย · ไม่เพิ่มสิทธิ์ให้ใคร', () => {
    t.eq(T.normalizePermissions(perms('refunds')), perms(), 'คืนสินค้าอย่างเดียว = ใช้ไม่ได้')
    t.eq(T.normalizePermissions(perms('refunds', 'sales')), perms('refunds', 'sales'))
    // ร้านเช่ารถซ้อน 3 ชั้น: ส่ง-รับรถ < พนักงาน < ผู้จัดการ
    t.eq(T.normalizePermissions(perms('car_drive')), perms('car_drive'), 'ส่ง-รับรถ ไม่กลายเป็นพนักงาน')
    t.eq(T.normalizePermissions(perms('car')), perms('car_drive', 'car'))
    t.eq(T.normalizePermissions(perms('car_manage')), perms('car_drive', 'car', 'car_manage'))
    t.eq(T.togglePermission(perms(), 'car_manage', true), perms('car_drive', 'car', 'car_manage'), 'เปิดผู้จัดการ = เปิดทั้ง 3 ชั้น')
    t.eq(T.togglePermission(perms('car_drive', 'car', 'car_manage', 'agenda'), 'car_drive', false), perms('agenda'), 'ปิดชั้นล่าง = ปิดหมด')
    t.eq(T.togglePermission(perms('car_drive', 'car', 'car_manage'), 'car', false), perms('car_drive'), 'ปิดพนักงาน = เหลือส่ง-รับรถ')
    t.eq(S.visibleNavItems(perms('car_drive'), 'staff', 'car').map(i => i.href), ['/cars/handover'], 'พนักงานส่ง-รับรถเห็นเมนูเดียว')
    for (const s of ['rental', 'wedding', 'seating']) {
      t.eq(T.normalizePermissions(perms(`${s}_manage`)), perms(s, `${s}_manage`), `${s}_manage`)
      t.eq(T.normalizePermissions(perms(s)), perms(s), `${s} ไม่กลายเป็นผู้จัดการ`)
    }
    // ทุกชุดสิทธิ์: ทำซ้ำได้ผลเดิม และเมนูที่เห็นไม่เพิ่มเลย
    for (let bits = 0; bits < 2 ** KEYS.length; bits += 7) {
      const p = perms(...KEYS.filter((_, i) => bits & (1 << i)))
      const n = T.normalizePermissions(p)
      const real = { ...p, car: p.car || p.car_manage } // ฐานข้อมูลและตัวกันหน้านับผู้จัดการเช่ารถเป็นพนักงานอยู่แล้ว
      const more = SHOPS.filter(s => T.SHOP_PERMISSION_KEYS[s].some(k => n[k]) && !T.SHOP_PERMISSION_KEYS[s].some(k => p[k]))
      if (JSON.stringify(T.normalizePermissions(n)) !== JSON.stringify(n) || more.length || SHOPS.some(s => S.visibleNavItems(n, 'staff', s).length > S.visibleNavItems(real, 'staff', s).length)) {
        t.ok(false, `ชุดสิทธิ์ ${bits}`); break
      }
    }
    t.eq((t.readText('app/(dashboard)/users/actions.ts').match(/: coercePermissions\((p|src)\.permissions\)/g) || []).length, 3, 'ฝั่งเซิร์ฟเวอร์จัดคู่ก่อนบันทึกด้วย (สร้าง/แก้ทุกทาง)')
  })

  const draw = (permissions, role = 'staff', over = {}) => text(renderToStaticMarkup(createElement(PermissionSwitches, {
    permissions, role, isDisabled: () => false, whyDisabled: () => null, onToggle() {}, ...over,
  })))

  t.test('หน้าจอ: บอกเมนูครบทุกร้าน · นับเมนูที่เห็นถูก · Admin เห็นทั้งหมด', () => {
    const none = draw(perms())
    for (const shop of SHOPS) for (const item of NAV[shop]) t.ok(none.includes(item.label), `เห็นชื่อเมนู ${item.label}`)
    t.eq(none.split('ไม่เห็นร้านนี้').length - 1, 6, 'ไม่มีสิทธิ์ = ไม่เห็นทั้ง 6 ร้าน')
    const admin = draw(T.ADMIN_PERMISSIONS, 'admin')
    for (const shop of SHOPS) t.ok(admin.includes(`เห็น ${NAV[shop].length} จาก ${NAV[shop].length} เมนู`), `Admin ${shop}`)
    const some = draw(perms('labels', 'wedding'))
    t.ok(some.includes('เห็น 2 จาก 12 เมนู') && some.includes('เห็น 7 จาก 10 เมนู'), 'พิมพ์บาร์โค้ด + พนักงาน b.oncloud')
    t.ok(draw(perms(), 'staff', { isDisabled: () => true, whyDisabled: () => 'ให้ไม่ได้' }).includes('ให้ไม่ได้'), 'บอกเหตุผลที่กดไม่ได้')
  })

  t.test('รายชื่อผู้ใช้: สรุปสิทธิ์แยกร้าน', () => {
    const u = (id, role, permissions) => ({ id, email: `${id}@newcute.com`, full_name: id, role, permissions, created_at: '2026-12-01T00:00:00Z' })
    const html = text(renderToStaticMarkup(createElement(UsersClient, {
      currentUserId: 'x', currentRole: 'admin', currentPermissions: T.ADMIN_PERMISSIONS,
      users: [u('a', 'admin', {}), u('b', 'staff', perms('stock', 'sales', 'refunds')), u('c', 'staff', { wedding_manage: true }), u('d', 'staff', {})],
    })))
    for (const s of ['ทุกร้าน ทุกเมนู', 'NEWCUTE: สต๊อก, ขายหน้าร้าน, ยกเลิกบิล / คืนสินค้า', '|ผู้จัดการ b.oncloud|', 'ไม่มีสิทธิ์ใช้งาน']) t.ok(html.includes(s), s)
  })

  t.test('หน้าภาพรวม: ยอดขาย/สต๊อกดึงและโชว์เฉพาะคนที่มีเมนูที่เห็นตัวเลขนั้น', () => {
    const src = t.readText('app/(dashboard)/dashboard/page.tsx')
    t.ok(/const canSeeSales = isAdmin \|\| permissions\.sales \|\| permissions\.reports\r?\n/.test(src), 'ยอดขาย = ขาย/รายงาน')
    t.ok(/const canSeeStock = canSeeSales \|\| permissions\.products \|\| permissions\.stock\r?\n/.test(src), 'สต๊อก = สินค้า/สต๊อก/ขาย/รายงาน')
    t.ok(/canSeeSales \? loadTodaySales/.test(src) && /canSeeSales \? loadTodayRefunds/.test(src) && /canSeeStock \? fetchAllRows<ProductRow>/.test(src), 'ไม่มีสิทธิ์ = ไม่ดึงเลย')
    for (const [label, flag] of [['ยอดขายวันนี้', 'canSeeSales'], ['สินค้าทั้งหมด', 'canSeeStock'], ['สต๊อกใกล้หมด', 'canSeeStock'], ['มูลค่าสต๊อก (ทุน)', 'canSeeStockValue']]) {
      const at = src.indexOf(`label: '${label}'`)
      t.ok(at > 0 && src.slice(0, at).trimEnd().replace(/\s+/g, ' ').endsWith(`if (${flag}) { statCards.push({`), `การ์ด ${label} อยู่ใต้ ${flag}`)
    }
  })

  t.test('ผังงานแต่ง: ปุ่มไปผังสถานที่เฉพาะผู้จัดการ (พนักงานกดแล้วโดนส่งกลับ)', async () => {
    const { default: Bar } = await t.load('components/seating/editor/LayoutLinkBar.tsx')
    const show = (event, canManage) => renderToStaticMarkup(createElement(Bar, { event, canManage, canLink: canManage, openApply() {} }))
    const linked = { layout_linked: true, venue_id: 'v1', venue_name: 'ห้องใหญ่', layout_venue_name: 'ห้องใหญ่' }
    t.ok(show(linked, true).includes('/seating/venues/v1'), 'ผู้จัดการมีปุ่ม')
    for (const e of [linked, { layout_linked: false, venue_id: null }]) {
      const html = show(e, false)
      t.ok(!html.includes('/seating/venues') && !html.includes('<button') && !html.includes('&quot;ผังสถานที่&quot;') && html.includes('ผู้จัดการ'), 'พนักงานไม่มีปุ่ม และบอกให้แจ้งผู้จัดการ')
    }
  })

  t.test('ตัวเลขของเมนูรายงานไม่โผล่ให้พนักงานทางอื่น: รายได้รวมของชุดเช่า · ยอดรายเดือน b.oncloud', () => {
    const hist = t.readText('components/rental/items/ItemHistory.tsx')
    const a = hist.indexOf('{canManage && <>'), z = hist.indexOf('</>}', a)
    for (const w of ['stats.revenue_total', 'stats.revenue_gross -', '{utilization}%']) t.ok(a > 0 && hist.lastIndexOf(w) > a && hist.lastIndexOf(w) < z && hist.indexOf(w, a) < z, `${w} อยู่ในส่วนของผู้จัดการ`)
    t.ok(t.readText('app/(rental)/rental/items/[id]/page.tsx').includes('canManage={isRentalManager(session)}'))
    const page = t.readText('app/(wedding)/wedding/payments/page.tsx')
    t.ok(page.includes('const canSeeMonth = isWeddingManager(await requireWedding())') && page.includes('const monthOk = canSeeMonth && isMonthKey(rawMonth)'), 'พิมพ์ ?month= เองก็ไม่ได้')
    t.ok(/\{canSeeMonth && <div[^>]*aria-label="ดูแบบ">/.test(t.readText('app/(wedding)/wedding/payments/PaymentsClient.tsx')), 'พนักงานไม่มีปุ่มรายเดือน')
  })

  t.test('นับสต๊อก: คนไม่มีสิทธิ์รายงานไม่ได้รับราคาทุนจากเซิร์ฟเวอร์เลย · จำนวนนับไม่เปลี่ยน', async () => {
    const { parseStockCount, withoutCountCost } = await t.load('lib/pos.ts')
    const c = parseStockCount({ id: 'c1', name: 'รอบ', status: 'applied', summary: { lines: 1, changed: 1, unchanged: 0, qty_plus: 2, qty_minus: 0, value_diff: 777 }, totals: { lines: 1, counted_qty: 5, diff_plus: 2, diff_minus: 0, value_diff: 777 }, items: [{ product_id: 'p1', name: 'เสื้อ', sku: 'A', cost_price: 388.5, counted_qty: 5, system_qty_at_count: 3, current_qty: 3, expected_after: 5, diff: 2 }] })
    const safe = withoutCountCost(c), text = JSON.stringify(safe)
    t.ok(c.items[0].cost_price === 388.5 && !text.includes('388.5') && !text.includes('777'), 'ไม่มีราคาทุน/มูลค่าหลงเหลือ')
    t.ok(safe.items[0].counted_qty === 5 && safe.items[0].diff === 2 && safe.totals.counted_qty === 5 && safe.summary.qty_plus === 2, 'จำนวนครบ')
    t.ok(t.readText('app/(dashboard)/stock/count/[id]/page.tsx').includes('initialCount={showCost ? count : withoutCountCost(count)}'))
    t.ok(/summary: c\.summary && \(showCost \? c\.summary : \{ \.\.\.c\.summary, value_diff: 0 \}\)/.test(t.readText('app/(dashboard)/stock/count/page.tsx')))
  })

  t.test('จัดการบัญชีคนอื่น: ฝั่งเซิร์ฟเวอร์และหน้าจอดูสิทธิ์ที่เก็บไว้จริงของเขา (สิทธิ์ที่ซ่อนอยู่ก็นับว่าเกิน)', () => {
    const act = t.readText('app/(dashboard)/users/actions.ts')
    t.ok(/function withinCallerPerms[\s\S]{0,120}readPermissions\(target\.rawPermissions\)/.test(act))
    t.ok(/return normalizePermissions\(readPermissions\(raw\)\)/.test(act), 'ค่าที่บันทึกจัดคู่เสมอ')
    const ui = t.readText('app/(dashboard)/users/UsersClient.tsx')
    t.ok(/const perms = rawPermissions\(u\)\s+return PERM_KEYS\.every/.test(ui) && ui.includes('const currentPermissions = normalizePermissions(callerPermissions)'))
  })

  t.test('ผู้ใช้ใหม่เริ่มจากไม่มีสิทธิ์ · ปุ่มชุดพนักงาน NEWCUTE · ทางลัดไปแต่ละร้าน', () => {
    const src = t.readText('app/(dashboard)/users/UsersClient.tsx')
    t.ok(/const newForm = [^\n]*permissions: \{ \.\.\.NO_PERMISSIONS \}/.test(src) && src.includes("editing.role === 'admin' ? { ...NO_PERMISSIONS }"), 'เพิ่มคนใหม่/ลดจาก Admin = ปิดหมด')
    t.eq(KEYS.filter(k => T.DEFAULT_PERMISSIONS[k]), ['products', 'stock', 'sales', 'labels', 'reports'], 'ชุดพนักงานไม่มีจัดการผู้ใช้และคืนเงิน')
    const btn = 'เปิดชุดพนักงาน', on = { onStaffSet() {} }
    t.eq([draw(perms(), 'staff', on), draw(perms('car_drive'), 'staff', on), draw(perms('sales'), 'staff', on), draw(perms())].map(x => x.includes(btn)), [true, true, false, false])
    const html = renderToStaticMarkup(createElement(PermissionSwitches, { permissions: perms('car_drive'), role: 'staff', isDisabled: () => false, whyDisabled: () => null, onToggle() {} }))
    for (const s of SHOPS) t.ok(html.includes(`data-shop="${s}"`), `มีจุดให้เลื่อนไป ${s}`)
    t.eq(html.split('เปิดสิทธิ์แล้ว').length - 1, 1)
  })

  t.test('คำอธิบายบอกเรื่องเงินและข้อมูลส่วนตัวครบ (ตรวจกับฐานข้อมูลจริง 26/12)', () => {
    const D = T.PERMISSION_DETAILS
    for (const [k, words] of Object.entries({ sales: ['ส่วนลด', 'ปิดยอด'], refunds: ['ทุกบิล', 'Admin'], users: ['รหัสผ่าน', 'ไม่เกินของตัวเอง'], rental: ['ส่วนลด', 'เลขบัตร'], wedding: ['ส่วนลด', 'แพ็กเกจ'],
      seating: ['ลบแขก'], car_drive: ['เลขบัตร', 'ช่วงนี้'], car: ['คืนเงิน', 'เลขบัตร', 'ส่วนลด'], car_manage: ['บัญชีรับเงิน', 'ลบข้อมูลบัตร', 'ของคนอื่น'] })) for (const w of words) t.ok(D[k].includes(w), `${k}: ${w}`)
  })
}
