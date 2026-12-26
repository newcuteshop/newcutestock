import Link from 'next/link'
import { redirect } from 'next/navigation'
import {
  AlertTriangle, ArrowDownToLine, ArrowRight, Calculator, ChevronDown, ChevronRight, Coins, Lock, Package, Plus, ReceiptText, ScanBarcode, ShoppingBag, Users,
  type LucideIcon,
} from 'lucide-react'
import { createClient } from '@/lib/supabase/server'
import { getSession } from '@/lib/auth/permissions'
import { baht, bangkokDayStartISO, productLabel } from '@/lib/format'
import { fetchAllRows } from '@/lib/fetchAllRows'
import { loadProductCosts } from '@/lib/productCosts'
import { isMissingSalesColumn } from '@/lib/salesCompat'
import { isMigrationMissing } from '@/lib/migration'
import { num, round2, sumBy } from '@/lib/money'
import { ICON, ICON_SM } from '@/components/theme/icons'
import CountUp from '@/components/motion/CountUp'
import SectionLink from '@/components/SectionLink'

type ProductRow = {
  id: string
  name: string
  sku: string
  size: string | null
  color: string | null
  stock_qty: number
  min_stock: number
}
type SaleRow = { net_amount: number }
type RefundRow = { refund_amount: number }

type StatCard = {
  label: string
  value: string
  // หน่วยตัวเล็กต่อท้ายตัวเลข (เช่น "รายการ") — แยกไว้เพื่อให้ตัวเลขเด่น ข้อความรวมยังเหมือนเดิม
  unit?: string
  sub?: string
  // บรรทัดเล็กใต้ตัวเลข (เช่น "คืนเงิน ฿x (หักแล้ว)" ของยอดขายวันนี้)
  note?: string
  icon: LucideIcon
  // คลาสกล่องไอคอนตามความหมาย ('' = โรสโกลด์ปกติ, -warn = เตือน, -strong = การ์ดเด่น)
  bubble: string
  // การ์ดเด่นหนึ่งใบ (ยอดขายวันนี้)
  hot?: boolean
  href: string | null
}

type QuickAction = { href: string; label: string; icon: LucideIcon; variant: 'btn-primary' | 'btn-soft' | 'btn-secondary' }

// wide = การ์ดใบสุดท้ายเมื่อจำนวนเป็นเลขคี่ → มือถือ/iPad กินเต็มแถว (ไม่เหลือช่องว่างครึ่งแถว)
function StatCardView({ card, wide }: { card: StatCard; wide: boolean }) {
  const Icon = card.icon
  const body = (
    <>
      <div className="flex items-start justify-between gap-2">
        <span className={`stat-label min-w-0 pt-1 ${card.hot ? 'text-gray-600' : ''}`}>{card.label}</span>
        <span className={`icon-bubble ${card.bubble}`}><Icon {...ICON} /></span>
      </div>
      <div className="min-w-0">
        <p className="stat-value">
          {/* ตัวเลขห้ามแยกบรรทัดกลางจำนวน (อ่านเป็นยอดอื่นได้) — หน่วย/บิลขึ้นบรรทัดใหม่ได้
              แต่ "· 7 บิล" ต้องไปทั้งก้อน (การ์ดครึ่งจอมือถือเคยเหลือ "บิล" ตกบรรทัดเดียว) */}
          <CountUp className="whitespace-nowrap" text={card.value} />
          {card.unit && <span className={`stat-sub ${card.hot ? 'text-gray-600' : ''}`}> {card.unit}</span>}
          {card.sub && <span className={`stat-sub ${card.hot ? 'text-gray-600' : ''}`}> <span className="whitespace-nowrap">· {card.sub}</span></span>}
        </p>
        {card.note && <p className={`stat-sub mt-1 ${card.hot ? 'text-gray-600' : ''}`}>{card.note}</p>}
      </div>
    </>
  )
  const cls = `stat-card ${card.hot ? 'stat-card-hot' : ''} ${wide ? 'col-span-2 lg:col-span-1' : ''}`
  if (!card.href) return <div className={cls}>{body}</div>
  // '#...' = เลื่อนไปส่วนในหน้านี้ (สต๊อกใกล้หมด)
  return card.href.startsWith('#')
    ? <SectionLink href={card.href} className={`${cls} card-hover`}>{body}</SectionLink>
    : <Link href={card.href} className={`${cls} card-hover`}>{body}</Link>
}

// ชื่อ/SKU + คงเหลือ/ขั้นต่ำ ของแถวสต๊อกใกล้หมด (ใช้ทั้ง 5 แถวแรกและส่วน "ดูอีก N รายการ")
function LowStockInfo({ item }: { item: ProductRow }) {
  const qty = num(item.stock_qty)
  return (
    <>
      <div className="min-w-0 flex-1">
        <p className="font-medium text-gray-900 text-sm break-words">{productLabel(item)}</p>
        <p className="text-xs text-gray-500 truncate">SKU: {item.sku}</p>
      </div>
      <div className="text-right shrink-0">
        <p className="font-semibold tabular-nums text-red-700">{qty <= 0 ? 'หมด' : `${qty.toLocaleString('en-US')} ชิ้น`}</p>
        <p className="text-xs text-gray-500 tabular-nums">ขั้นต่ำ: {num(item.min_stock).toLocaleString('en-US')}</p>
      </div>
    </>
  )
}

export default async function DashboardPage() {
  const session = await getSession()
  if (!session) redirect('/login')
  const { permissions, role } = session
  const isAdmin = role === 'admin'
  const canSeeStockValue = isAdmin || permissions.reports
  // ยอดขายเห็นเฉพาะคนที่มีเมนูขายหรือรายงาน (คนที่พิมพ์บาร์โค้ด/ดูแลสินค้าอย่างเดียวไม่เห็น)
  const canSeeSales = isAdmin || permissions.sales || permissions.reports
  // จำนวนสินค้า/สต๊อกใกล้หมด เห็นเฉพาะคนที่มีเมนูที่เห็นยอดคงเหลืออยู่แล้ว
  const canSeeStock = canSeeSales || permissions.products || permissions.stock

  // บัญชีที่ยังไม่มีสิทธิ์ใดๆ ฐานข้อมูลไม่ให้อ่านข้อมูลร้านอยู่แล้ว (is_member) — ไม่ต้องดึง/ไม่โชว์การ์ดตัวเลข 0 ที่ชวนเข้าใจผิด
  const hasAnyPermission = isAdmin || Object.values(permissions).some(Boolean)
  if (!hasAnyPermission) {
    return (
      <div className="space-y-4 sm:space-y-6">
        <div className="page-header">
          <div className="min-w-0">
            <h1 className="page-title">ภาพรวม</h1>
            <p className="page-subtitle">ข้อมูลสรุปของวันนี้</p>
          </div>
        </div>
        <div className="card empty-state">
          <span className="icon-bubble icon-bubble-lg icon-bubble-warn"><Lock size={28} strokeWidth={1.75} aria-hidden="true" /></span>
          <p className="empty-state-title max-w-md">
            บัญชีนี้ยังไม่ได้รับสิทธิ์ใช้งานเมนูใดๆ กรุณาติดต่อผู้ดูแลระบบเพื่อกำหนดสิทธิ์
          </p>
        </div>
      </div>
    )
  }

  const supabase = createClient()
  // เริ่มวันตามเวลาไทย (ไม่ใช่ UTC) — ยอดขายวันนี้ตั้งแต่ 00:00 น. เวลาไทย
  const todayStart = bangkokDayStartISO()
  // บิลที่ยกเลิก (voided_at — ออเดอร์แพลตฟอร์มที่ยกเลิกก่อนส่ง หรือยกเลิกบิลหน้าร้าน) ไม่นับเป็นยอดขายวันนี้
  //   ฐานข้อมูลที่ยังไม่ได้รัน fix-03 ไม่มีคอลัมน์นี้ (และไม่มีบิลยกเลิก) → ดึงแบบเดิม
  const loadTodaySales = (skipVoided: boolean) => fetchAllRows<SaleRow>((from, to) => {
    const q = supabase
      .from('sales')
      .select('net_amount')
      .gte('created_at', todayStart)
    return (skipVoided ? q.is('voided_at', null) : q)
      .order('created_at')
      .order('id')
      .range(from, to)
  })

  // เงินคืนสินค้าวันนี้ (นับตามวันที่คืน — บิลอาจขายวันก่อน) หักออกจากยอดขายวันนี้
  //   ฐานข้อมูลที่ยังไม่ได้รัน supabase-fix-04-pos.sql ไม่มีตารางนี้ (และยังคืนสินค้าไม่ได้) → ถือว่าไม่มีการคืน
  const loadTodayRefunds = () => fetchAllRows<RefundRow>((from, to) => supabase
    .from('sale_returns')
    .select('refund_amount, created_at')
    .gte('created_at', todayStart)
    .order('created_at')
    .order('id')
    .range(from, to))
    .catch((e: unknown) => {
      if (isMigrationMissing(e)) return [] as RefundRow[]
      throw e
    })

  const [products, todaySales, todayRefundRows, firstCosts] = await Promise.all([
    canSeeStock ? fetchAllRows<ProductRow>((from, to) => supabase
      .from('products')
      .select('id, name, sku, size, color, stock_qty, min_stock')
      .eq('is_active', true)
      .order('id')
      .range(from, to)) : [],
    canSeeSales ? loadTodaySales(true).catch((e: unknown) => {
      if (isMissingSalesColumn(e)) return loadTodaySales(false)
      throw e
    }) : [],
    canSeeSales ? loadTodayRefunds() : [],
    // ราคาทุน: เฉพาะคนที่เห็นมูลค่าสต๊อก (ฐานข้อมูลตรวจสิทธิ์ซ้ำอีกชั้น)
    canSeeStockValue ? loadProductCosts(supabase) : null,
  ])
  // สินค้าที่เพิ่งเพิ่มระหว่างสองคำขอ → อ่านทุนใหม่ ไม่นับเป็นทุน 0
  const costs = firstCosts && products.some(p => !firstCosts.has(p.id)) ? await loadProductCosts(supabase) : firstCosts

  // คำนวณใน JS — PostgREST เทียบคอลัมน์กับคอลัมน์ (stock_qty <= min_stock) ไม่ได้
  const totalProducts = products.length
  const totalStockValue = round2(products.reduce((s, p) => s + Math.max(0, num(p.stock_qty)) * (costs?.get(p.id) ?? 0), 0))
  const lowStock = products
    .filter(p => num(p.stock_qty) <= num(p.min_stock))
    .sort((a, b) => num(a.stock_qty) - num(b.stock_qty))
  const lowStockTop = lowStock.slice(0, 5)
  // ที่เหลือพับไว้ใต้ 5 แถวแรก — ใส่ไม่เกิน 100 แถว (ร้านที่ใกล้หมดเป็นพัน หน้าภาพรวมต้องไม่หน่วง)
  const lowStockMore = lowStock.slice(5, 105)
  const lowStockUnlisted = lowStock.length - lowStockTop.length - lowStockMore.length

  // กดรายการสต๊อกใกล้หมด → หน้าแก้ไขสินค้า (ลิงก์ใช้รหัส "แบบ" = group_id ไม่ใช่รหัสไซส์)
  // ดึงแยกเฉพาะ 5 รายการที่โชว์ และอ่านไม่ได้ก็แค่ไม่มีลิงก์ — หน้าภาพรวมต้องไม่พังเพราะส่วนนี้
  const groupIdOf = new Map<string, string>()
  if (permissions.products && lowStockTop.length > 0) {
    const { data } = await supabase
      .from('products')
      .select('id, group_id')
      .in('id', lowStockTop.map(p => p.id))
    for (const row of (Array.isArray(data) ? data : []) as { id: string; group_id: string | null }[]) {
      if (row.group_id) groupIdOf.set(row.id, row.group_id)
    }
  }
  // ยอดขายวันนี้ = ยอดสุทธิบิลที่ไม่ถูกยกเลิก − เงินคืนสินค้าวันนี้ (จำนวนบิลยังนับบิลที่คืนบางส่วน/ทั้งบิล เพราะขายจริงไปแล้ว)
  const todayRefunds = sumBy(todayRefundRows, r => r.refund_amount)
  const todayRevenue = round2(sumBy(todaySales, x => x.net_amount) - todayRefunds)
  const todayBills = todaySales.length

  const statCards: StatCard[] = []
  if (canSeeStock) {
    statCards.push({
      label: 'สินค้าทั้งหมด',
      value: totalProducts.toLocaleString('en-US'),
      unit: 'SKU',
      icon: Package,
      bubble: '',
      href: permissions.products ? '/products' : null,
    })
  }
  // มูลค่าสต๊อก (ราคาทุน) เห็นเฉพาะ admin หรือผู้มีสิทธิ์ดูรายงาน
  if (canSeeStockValue) {
    statCards.push({
      label: 'มูลค่าสต๊อก (ทุน)',
      value: baht(totalStockValue),
      icon: Coins,
      bubble: '',
      href: permissions.reports ? '/reports' : null,
    })
  }
  if (canSeeStock) {
    statCards.push({
      label: 'สต๊อกใกล้หมด',
      value: lowStock.length.toLocaleString('en-US'),
      unit: 'รายการ',
      icon: AlertTriangle,
      bubble: 'icon-bubble-warn',
      href: lowStock.length > 0 ? '#low-stock' : null,
    })
  }
  if (canSeeSales) {
    statCards.push({
      label: 'ยอดขายวันนี้',
      value: baht(todayRevenue),
      sub: `${todayBills.toLocaleString('en-US')} บิล`,
      note: todayRefunds > 0 ? `คืนเงิน ${baht(todayRefunds)} (หักแล้ว)` : undefined,
      icon: ShoppingBag,
      bubble: 'icon-bubble-strong',
      hot: true,
      href: permissions.sales ? '/sales' : permissions.reports ? '/reports' : null,
    })
  }

  // ปุ่มหลัก (โรสโกลด์) มีได้อันเดียว — รับสินค้าเข้า = ปุ่มรองโทนโรสอ่อน, เพิ่มสินค้าใหม่ = ปุ่มรองขาว
  const quickActions: QuickAction[] = []
  if (permissions.sales) quickActions.push({ href: '/sales', label: 'บันทึกการขาย', icon: ReceiptText, variant: 'btn-primary' })
  if (permissions.stock) quickActions.push({ href: '/stock?action=in', label: 'รับสินค้าเข้า', icon: ArrowDownToLine, variant: 'btn-soft' })
  if (permissions.products) quickActions.push({ href: '/products/new', label: 'เพิ่มสินค้าใหม่', icon: Plus, variant: 'btn-secondary' })
  // ปิดยอดท้ายวัน — ปุ่มรองขาว ต่อท้ายสุด (ใช้วันละครั้ง ไม่แย่งที่ปุ่มขายที่ใช้บ่อย)
  if (permissions.sales) quickActions.push({ href: '/sales/close', label: 'ปิดยอดวันนี้', icon: Calculator, variant: 'btn-secondary' })

  // มีแค่พิมพ์บาร์โค้ด/จัดการผู้ใช้: ไม่มีการ์ดตัวเลข → ให้ปุ่มเข้าเมนูของตัวเองแทนหน้าว่าง
  if (!canSeeStock && permissions.labels) quickActions.push({ href: '/labels', label: 'พิมพ์บาร์โค้ด', icon: ScanBarcode, variant: 'btn-primary' })
  if (!canSeeStock && permissions.users) quickActions.push({ href: '/users', label: 'จัดการผู้ใช้', icon: Users, variant: 'btn-secondary' })

  // คอมจอกว้าง (xl+): ทำรายการด่วน (1 ส่วน) กับ สต๊อกใกล้หมด (2 ส่วน) วางข้างกัน — มีแค่อย่างเดียวให้เต็มแถว
  const sideBySide = quickActions.length > 0 && lowStockTop.length > 0

  return (
    <div className="space-y-4 sm:space-y-6">
      <div className="page-header">
        <div className="min-w-0">
          <h1 className="page-title">ภาพรวม</h1>
          <p className="page-subtitle">{statCards.length > 0 ? 'ข้อมูลสรุปของวันนี้' : 'เลือกเมนูที่ต้องการใช้งาน'}</p>
        </div>
      </div>

      {/* Stat Cards */}
      {statCards.length > 0 && <div className={`grid grid-cols-2 gap-3 sm:gap-4 xl:gap-6 ${statCards.length >= 4 ? 'xl:grid-cols-4' : statCards.length === 3 ? 'lg:grid-cols-3' : ''}`}>
        {statCards.map((card, i) => (
          <StatCardView key={card.label} card={card} wide={statCards.length % 2 === 1 && i === statCards.length - 1} />
        ))}
      </div>}

      {(quickActions.length > 0 || lowStockTop.length > 0) && (
        <div className="grid grid-cols-1 xl:grid-cols-3 gap-4 sm:gap-6 items-start">
          {/* Quick Actions */}
          {quickActions.length > 0 && (
            <section className={`card ${sideBySide ? '' : 'xl:col-span-3'}`}>
              <div className="card-header">
                <h2 className="section-title">ทำรายการด่วน</h2>
              </div>
              <div className={`grid grid-cols-1 gap-2 p-4 sm:flex sm:flex-wrap sm:gap-3 sm:p-5 ${sideBySide ? 'xl:grid' : ''}`}>
                {quickActions.map(a => {
                  const Icon = a.icon
                  return (
                    <Link key={a.href} href={a.href} className={a.variant}>
                      <Icon {...ICON} />
                      {a.label}
                    </Link>
                  )
                })}
              </div>
            </section>
          )}

          {/* Low Stock Warning */}
          {lowStockTop.length > 0 && (
            <section id="low-stock" tabIndex={-1} className={`card overflow-hidden scroll-mt-4 outline-none focus:border-brand-400 ${sideBySide ? 'xl:col-span-2' : 'xl:col-span-3'}`}>
              {/* มือถือ: ลิงก์ "ไปรับสินค้าเข้า" อยู่ขวาเสมอ — จำนวนรายการขึ้นบรรทัดใหม่ใต้หัวข้อแทน */}
              <div className="card-header">
                <h2 className="section-title min-w-0 flex-wrap gap-y-0">
                  {/* ไอคอนเตือนสีอำพัน (ชนะสีโรสโกลด์อัตโนมัติของ .section-title) */}
                  <AlertTriangle {...ICON} className="!text-amber-600" />
                  สินค้าสต๊อกใกล้หมด
                  <span className="text-sm font-normal text-gray-500">({lowStock.length.toLocaleString('en-US')} รายการ)</span>
                </h2>
                {permissions.stock && (
                  <Link href="/stock?action=in" className="link shrink-0 text-sm">
                    ไปรับสินค้าเข้า
                    <ArrowRight {...ICON_SM} />
                  </Link>
                )}
              </div>
              <div className="divide-y divide-gray-150">
                {lowStockTop.map(item => {
                  const groupId = groupIdOf.get(item.id)
                  const body = <LowStockInfo item={item} />
                  return groupId ? (
                    <Link
                      key={item.id}
                      href={`/products/${groupId}`}
                      prefetch={false}
                      className="flex min-h-[44px] items-center justify-between gap-3 px-4 py-3 sm:px-5 transition-colors active:bg-gray-100 [@media(hover:hover)]:hover:bg-gray-50"
                    >
                      {body}
                      <ChevronRight {...ICON_SM} className="shrink-0 text-gray-400" />
                    </Link>
                  ) : (
                    <div key={item.id} className="flex items-center justify-between gap-3 px-4 py-3 sm:px-5">
                      {body}
                    </div>
                  )
                })}
              </div>
              {lowStockMore.length > 0 && (
                <details className="group border-t border-gray-150">
                  <summary className="flex min-h-[44px] cursor-pointer select-none items-center justify-between gap-2 px-4 text-sm font-semibold text-brand-700 focus-visible:outline-offset-[-3px] sm:px-5 [&::-webkit-details-marker]:hidden">
                    ดูอีก {(lowStock.length - lowStockTop.length).toLocaleString('en-US')} รายการ
                    <ChevronDown {...ICON_SM} className="shrink-0 transition-transform group-open:rotate-180" />
                  </summary>
                  <div className="divide-y divide-gray-150 border-t border-gray-150">
                    {lowStockMore.map(item => (
                      <div key={item.id} className="flex items-center justify-between gap-3 px-4 py-3 sm:px-5">
                        <LowStockInfo item={item} />
                      </div>
                    ))}
                    {lowStockUnlisted > 0 && (
                      <p className="px-4 py-3 text-sm text-gray-500 sm:px-5">
                        แสดงเฉพาะที่เหลือน้อยที่สุดก่อน ยังมีอีก {lowStockUnlisted.toLocaleString('en-US')} รายการ
                      </p>
                    )}
                  </div>
                </details>
              )}
            </section>
          )}
        </div>
      )}
    </div>
  )
}
