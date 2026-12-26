'use client'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useEffect, useLayoutEffect, useRef, useState, type FocusEvent, type MouseEvent, type PointerEvent, type ReactNode, type RefObject } from 'react'
import {
  ArrowDownUp,
  ArrowLeftRight,
  BarChart3,
  Calculator,
  CalendarDays,
  CalendarHeart,
  Car,
  ChevronLeft,
  Clapperboard,
  ClipboardCheck,
  ClipboardList,
  Contact,
  Crown,
  History,
  KeyRound,
  LayoutDashboard,
  LogOut,
  Map as MapIcon,
  Package,
  PlugZap,
  PlusCircle,
  ReceiptText,
  ScanBarcode,
  Search,
  Settings,
  Shirt,
  Smartphone,
  Store,
  UserRound,
  Users,
  Wallet,
  type LucideIcon,
} from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import { countAccessibleShops, SHOP_PERMISSION_KEYS, type Permissions } from '@/types'
import { displayLogin } from '@/lib/auth/credentials'
import { clearEnteredThisWindow } from '@/lib/auth/entry-gate'
import { DEFAULT_RENTAL_SHOP_NAME } from '@/lib/rental'
import { DEFAULT_WEDDING_SHOP_NAME } from '@/lib/wedding'
import { DEFAULT_SEATING_SHOP_NAME } from '@/lib/seating'
import { AGENDA_SHOP_KIND, AGENDA_SHOP_NAME } from '@/lib/agenda'
import { CAR_SHOP_KIND, DEFAULT_CAR_SHOP_NAME } from '@/lib/cars'
import BrandMark from '@/components/theme/BrandMark'
import RentalMark from '@/components/theme/RentalMark'
import WeddingMark from '@/components/theme/WeddingMark'
import WeddingLogo from '@/components/theme/WeddingLogo'
import SeatingMark from '@/components/seating/SeatingMark'
import AgendaMark from '@/components/agenda/AgendaMark'
import CarMark from '@/components/cars/CarMark'
import { ICON, ICON_SM } from '@/components/theme/icons'
import { isNavMini, setNavMini } from '@/lib/navMini'
import './nav.css'

const useIsoLayoutEffect = typeof window === 'undefined' ? useEffect : useLayoutEffect

// ร้านที่เมนูชุดนี้เป็นของ — NEWCUTE (ขายเสื้อผ้า), ร้านเช่าชุด (/rental/*), ร้าน b.oncloud คอนเทนต์งานแต่ง (/wedding/*)
// ร้านผังงานแต่ง (/seating/*) ตารางงานประจำตัว (/agenda/*) หรือร้านเช่ารถ (/cars/*)
export type ShopKey = 'newcute' | 'rental' | 'wedding' | 'seating' | 'agenda' | 'car'

// ตัวเลขแจ้งเตือนบนเมนู — ไม่มี/0 = ไม่แสดง
// ร้านเช่า: จาก rental_badges() ที่ layout ร้านเช่าโหลด
// ร้าน b.oncloud: จาก wed_badges() ที่ layout /wedding โหลด — wed_bookings = ลูกค้าถึงวันติดตาม + ล็อกคิวจะหมดใน 24 ชม.,
//   wed_deliverables = ชิ้นงานเลยกำหนดส่ง, wed_installments = งวดชำระเลยกำหนด
// ร้านผังงานแต่ง: จาก seat_badges() ที่ layout /seating โหลด — seatReview = คำตอบรับจากแขกที่ยังไม่มีชื่อ (รอตรวจ)
// ร้านเช่ารถ: จาก car_badges() ที่ layout /cars โหลด — car_jobs = งานส่ง/รับรถวันนี้, car_rentals = จอง/สัญญาที่ต้องจัดการ, car_docs = เอกสารรถใกล้หมดอายุ/หมดแล้ว
export type NavBadgeKey =
  | 'pending_online' | 'slips' | 'overdue' | 'wed_bookings' | 'wed_deliverables' | 'wed_installments' | 'seatReview'
  | 'car_jobs' | 'car_rentals' | 'car_docs'
export type NavBadges = Partial<Record<NavBadgeKey, number>>

// adminOnly = แสดงเฉพาะบทบาท admin (พนักงานที่มีทุกสิทธิ์ก็ไม่เห็น) ; group 'settings' = อยู่ใต้หัวข้อ "ตั้งค่า"
// badge = คีย์ตัวเลขแจ้งเตือนที่แสดงท้ายเมนู
export type NavItem = {
  href: string
  label: string
  icon: LucideIcon
  perm: keyof Permissions | null
  adminOnly?: boolean
  group?: 'settings'
  badge?: NavBadgeKey
}

// เมนูย่อยที่ path ซ้อนกัน (/stock กับ /stock/count, /sales กับ /sales/bills) — เมนูที่ตรงยาวที่สุดเท่านั้นที่ถูกเลือก (activeNavHref)
// ประวัติบิล/ปิดยอดใช้สิทธิ์ sales (ปุ่มยกเลิกบิล/คืนสินค้าข้างในต้องมีสิทธิ์ refunds เพิ่ม)
export const NAV_ITEMS: NavItem[] = [
  { href: '/dashboard',    label: 'ภาพรวม',               icon: LayoutDashboard, perm: null },
  { href: '/products',     label: 'สินค้า',                 icon: Shirt,           perm: 'products' },
  { href: '/stock',        label: 'รับ-จ่ายสต๊อก',         icon: ArrowDownUp,     perm: 'stock' },
  { href: '/stock/count',  label: 'ตรวจนับสต๊อก',          icon: ClipboardCheck,  perm: 'stock' },
  { href: '/sales',        label: 'บันทึกการขาย',           icon: ReceiptText,     perm: 'sales' },
  { href: '/sales/bills',  label: 'ประวัติบิล / คืนสินค้า', icon: History,         perm: 'sales' },
  { href: '/sales/close',  label: 'ปิดยอดประจำวัน',         icon: Calculator,      perm: 'sales' },
  { href: '/labels',       label: 'พิมพ์บาร์โค้ด',         icon: ScanBarcode,     perm: 'labels' },
  { href: '/reports',      label: 'รายงาน',                 icon: BarChart3,       perm: 'reports' },
  { href: '/users',        label: 'จัดการผู้ใช้',          icon: Users,           perm: 'users' },
  { href: '/settings/integrations', label: 'ตั้งค่าการเชื่อมต่อ', icon: PlugZap, perm: null, adminOnly: true, group: 'settings' },
  { href: '/settings/shop', label: 'ข้อมูลร้าน / ใบเสร็จ', icon: Store, perm: null, adminOnly: true, group: 'settings' },
]

// เมนูร้านเช่าชุด — layout ร้านเช่า (app/(rental)/rental/layout.tsx) กันคนไม่มีสิทธิ์ร้านเช่าออกไปแล้ว
// จึงใช้ perm null กับเมนูพนักงาน (rental หรือ rental_manage เข้าได้ทั้งคู่) ; เมนูผู้จัดการใช้ 'rental_manage'
// (admin ได้ ADMIN_PERMISSIONS ที่ rental_manage = true อยู่แล้ว)
export const RENTAL_NAV_ITEMS: NavItem[] = [
  { href: '/rental',           label: 'ภาพรวมวันนี้',        icon: LayoutDashboard, perm: null },
  // ป้ายสั้น: เมนูที่เลือกอยู่ (ตัวหนา) + ตัวเลขแจ้งเตือนต้องอยู่บรรทัดเดียวในเมนูกว้าง 15rem (ชื่อเต็มอยู่ที่หัวหน้า)
  { href: '/rental/bookings',  label: 'การจอง/สัญญา',       icon: ClipboardList,   perm: null, badge: 'pending_online' },
  { href: '/rental/calendar',  label: 'ปฏิทิน',              icon: CalendarDays,    perm: null },
  { href: '/rental/items',     label: 'ชุดเช่า',              icon: Shirt,           perm: null },
  { href: '/rental/customers', label: 'ลูกค้า',               icon: Contact,         perm: null },
  { href: '/rental/payments',  label: 'การเงิน',              icon: Wallet,          perm: null, badge: 'slips' },
  { href: '/rental/reports',   label: 'รายงาน',               icon: BarChart3,       perm: 'rental_manage' },
  { href: '/rental/settings',  label: 'ตั้งค่าร้านเช่า',      icon: Settings,        perm: 'rental_manage', group: 'settings' },
]

// เมนูร้าน b.oncloud (คอนเทนต์งานแต่ง) — layout /wedding (app/(wedding)/wedding/layout.tsx) กันคนไม่มีสิทธิ์ร้านนี้ออกไปแล้ว
// จึงใช้ perm null กับเมนูพนักงาน (wedding หรือ wedding_manage) ; เมนูผู้จัดการใช้ 'wedding_manage' (admin ได้ true อยู่แล้ว)
// ป้ายสั้นให้เมนูที่เลือก (ตัวหนา) + ตัวเลขแจ้งเตือนอยู่บรรทัดเดียวในเมนูกว้าง 15rem
export const WEDDING_NAV_ITEMS: NavItem[] = [
  { href: '/wedding',              label: 'ภาพรวม',          icon: LayoutDashboard, perm: null },
  { href: '/wedding/calendar',     label: 'ปฏิทินงาน',       icon: CalendarDays,    perm: null },
  { href: '/wedding/bookings',     label: 'งาน/การจอง',      icon: ClipboardList,   perm: null, badge: 'wed_bookings' },
  { href: '/wedding/deliverables', label: 'ส่งงาน/ตัดต่อ',   icon: Clapperboard,    perm: null, badge: 'wed_deliverables' },
  { href: '/wedding/customers',    label: 'ลูกค้า',           icon: Contact,         perm: null },
  { href: '/wedding/crew',         label: 'ทีมงาน',           icon: Users,           perm: null },
  { href: '/wedding/payments',     label: 'การเงิน',          icon: Wallet,          perm: null, badge: 'wed_installments' },
  { href: '/wedding/packages',     label: 'แพ็กเกจ',          icon: Package,         perm: 'wedding_manage' },
  { href: '/wedding/reports',      label: 'รายงาน',           icon: BarChart3,       perm: 'wedding_manage' },
  { href: '/wedding/settings',     label: 'ตั้งค่าร้าน',      icon: Settings,        perm: 'wedding_manage', group: 'settings' },
]

// เมนูร้านผังงานแต่ง — layout /seating (app/(seating)/seating/layout.tsx) กันคนไม่มีสิทธิ์ร้านนี้ออกไปแล้ว
// จึงใช้ perm null กับเมนูพนักงาน (seating หรือ seating_manage) ; เมนูผู้จัดการใช้ 'seating_manage' (admin ได้ true อยู่แล้ว)
// แท็บของงานแต่ละงาน (ผัง/แขก/หน้างาน/พิมพ์/สรุป) อยู่ในหน้างาน ไม่อยู่ในเมนูนี้
export const SEATING_NAV_ITEMS: NavItem[] = [
  { href: '/seating',            label: 'งานทั้งหมด',   icon: CalendarHeart, perm: null, badge: 'seatReview' },
  { href: '/seating/events/new', label: 'สร้างงานใหม่', icon: PlusCircle,    perm: null },
  { href: '/seating/venues',     label: 'ผังสถานที่',   icon: MapIcon,       perm: 'seating_manage' },
  { href: '/seating/settings',   label: 'ตั้งค่าร้าน',  icon: Settings,      perm: 'seating_manage', group: 'settings' },
]

// เมนูตารางงานประจำตัว — layout /agenda (app/(agenda)/agenda/layout.tsx) กันคนไม่มีสิทธิ์ออกไปแล้ว → perm null
export const AGENDA_NAV_ITEMS: NavItem[] = [
  { href: '/agenda',         label: 'ตารางงาน',            icon: CalendarDays, perm: null },
  { href: '/agenda/share',   label: 'ใช้ร่วมกัน',          icon: Users,        perm: null },
  { href: '/agenda/connect', label: 'เชื่อม widget ไอโฟน', icon: Smartphone,   perm: null },
]

// เมนูร้านเช่ารถ — layout /cars (app/(cars)/cars/layout.tsx) กันคนไม่มีสิทธิ์ร้านนี้ออกไปแล้ว
// มี 3 ระดับ: ส่ง-รับรถ = ทุกคนในร้าน (perm null = คีย์แรก car_drive) · 'car' = พนักงานร้าน · 'car_manage' = ผู้จัดการ (admin ได้ทุกข้อ)
export const CAR_NAV_ITEMS: NavItem[] = [
  { href: '/cars',           label: 'ภาพรวมวันนี้',  icon: LayoutDashboard, perm: 'car' },
  { href: '/cars/handover',  label: 'ส่ง-รับรถ',      icon: ClipboardCheck,  perm: null, badge: 'car_jobs' },
  { href: '/cars/calendar',  label: 'ปฏิทินรถ',      icon: CalendarDays,    perm: 'car' },
  { href: '/cars/rentals',   label: 'จอง/สัญญาเช่า', icon: KeyRound,        perm: 'car', badge: 'car_rentals' },
  { href: '/cars/fleet',     label: 'รถ',            icon: Car,             perm: 'car', badge: 'car_docs' },
  { href: '/cars/customers', label: 'ลูกค้า',         icon: Contact,         perm: 'car' },
  { href: '/cars/money',     label: 'การเงิน',        icon: Wallet,          perm: 'car' },
  { href: '/cars/reports',   label: 'รายงาน',         icon: BarChart3,       perm: 'car_manage' },
  { href: '/cars/settings',  label: 'ตั้งค่าร้าน',    icon: Settings,        perm: 'car_manage', group: 'settings' },
]

// เมนูของแต่ละร้าน / หน้าแรกของแต่ละร้าน — ที่เดียว (เพิ่มร้านใหม่แล้วลืมใส่ = TypeScript เตือน)
const SHOP_NAV: Readonly<Record<ShopKey, NavItem[]>> = {
  newcute: NAV_ITEMS,
  rental: RENTAL_NAV_ITEMS,
  wedding: WEDDING_NAV_ITEMS,
  seating: SEATING_NAV_ITEMS,
  agenda: AGENDA_NAV_ITEMS,
  car: CAR_NAV_ITEMS,
}
const SHOP_HOME: Readonly<Record<ShopKey, string>> = {
  newcute: '/dashboard',
  rental: '/rental',
  wedding: '/wedding',
  seating: '/seating',
  agenda: '/agenda',
  car: '/cars',
}

// props ที่ layout ส่งให้ทั้งเมนูเดสก์ท็อป (Sidebar) และมือถือ (MobileNav)
export type NavProps = {
  email: string // อีเมลใน Auth — แสดงผลผ่าน displayLogin() (max@newcute.com → max)
  fullName: string | null
  role: 'admin' | 'staff'
  permissions: Permissions
  // ----- ร้าน (ไม่ส่ง = NEWCUTE แบบเดิมทุกอย่าง) -----
  shop?: ShopKey
  shopName?: string        // ชื่อร้านจากการตั้งค่า: rental_settings.shop_name / wed_settings.shop_name / car_brand() (ร้าน NEWCUTE ไม่ใช้)
  shopLogoUrl?: string     // ลิงก์โลโก้ที่ร้าน b.oncloud อัปโหลด (wed_settings.logo_path) — ว่าง = สัญลักษณ์เดิมของร้าน (ร้านอื่นไม่ใช้)
  canSwitchShop?: boolean  // เข้าได้ตั้งแต่ 2 ร้าน → แสดงลิงก์ "เปลี่ยนร้าน" (/select)
  badges?: NavBadges
}

// role ไม่ส่งมา = ถือเป็นพนักงาน (ซ่อนเมนูแอดมิน — fail closed) ; shop ไม่ส่งมา = เมนู NEWCUTE
export function visibleNavItems(permissions: Permissions, role: NavProps['role'] = 'staff', shop: ShopKey = 'newcute'): NavItem[] {
  return SHOP_NAV[shop].filter(item => (!item.adminOnly || role === 'admin') && (!item.perm || permissions[item.perm]))
}

// ===== ใช้ในหน้าจัดการผู้ใช้: สิทธิ์ข้อไหนเปิดเมนูไหน — อ่านจากรายการเมนูจริงด้านบน ห้ามเขียนชื่อเมนูซ้ำที่อื่น =====
// เมนู perm null ของร้านอื่นๆ = ของพนักงานทุกคนในร้านนั้น → นับเป็นของสิทธิ์แรก (คีย์พนักงาน) ใน SHOP_PERMISSION_KEYS
// ของ NEWCUTE ไม่มีคีย์พนักงานรวม → เมนู perm null (ภาพรวม) = ทุกคนที่มีสิทธิ์ข้อใดข้อหนึ่ง (commonMenus)
export function menusOfPermission(shop: ShopKey, key: keyof Permissions): NavItem[] {
  const staffKey = shop === 'newcute' ? null : SHOP_PERMISSION_KEYS[shop][0]
  return SHOP_NAV[shop].filter(item => !item.adminOnly && (item.perm ?? staffKey) === key)
}
/** ชื่อเมนูที่ไม่มีสวิตช์ของตัวเอง: ทุกคนในร้านเห็น / เฉพาะ Admin */
export function commonMenus(shop: ShopKey): { everyone: string[]; adminOnly: string[] } {
  const nav = SHOP_NAV[shop]
  return {
    everyone: shop === 'newcute' ? nav.filter(i => !i.perm && !i.adminOnly).map(i => i.label) : [],
    adminOnly: nav.filter(i => i.adminOnly).map(i => i.label),
  }
}
export function menuCount(shop: ShopKey): number {
  return SHOP_NAV[shop].length
}

// หน้าแรกของแต่ละร้าน (ลิงก์โลโก้บนแถบมือถือ)
export function shopHomeHref(shop: ShopKey = 'newcute'): string {
  return SHOP_HOME[shop]
}

// ตัวเลขแจ้งเตือนที่ใช้ได้ (จำนวนเต็มบวก) — อื่นๆ = ไม่แสดง
function badgeCount(badges: NavBadges | undefined, key: NavBadgeKey | undefined): number {
  if (!badges || !key) return 0
  const n = badges[key]
  return typeof n === 'number' && Number.isFinite(n) && n > 0 ? Math.floor(n) : 0
}

// กลุ่มเมนูที่มีแผ่นเลื่อน (ตามคลิปที่บอสส่ง 23/12/2569): แผ่นขาวเลื่อนไปหาเมนูที่เลือก + แผ่นใสเลื่อนตามเมาส์
// วัดตำแหน่งจาก DOM (offsetTop/offsetHeight) — ลูกทุกตัวที่เลื่อนไปหาได้คือ .nav-item · picked = คีย์ของเมนูที่เลือก (เปลี่ยน = วัดใหม่)
type Slot = { top: number; height: number }
const sameSlot = (a: Slot | null, b: Slot | null) => a === b || (!!a && !!b && a.top === b.top && a.height === b.height)

export function NavGlide({ picked, children }: { picked?: string | null; children: ReactNode }) {
  const box = useRef<HTMLDivElement>(null)
  const [pick, setPick] = useState<Slot | null>(null)
  const [ready, setReady] = useState(false)
  // enter เพิ่มทุกครั้งที่เมาส์เข้ามาจากข้างนอก → แผ่นใสชิ้นใหม่โผล่ตรงเมนูนั้นเลย ไม่เลื่อนมาจากที่เก่า
  const [glow, setGlow] = useState<(Slot & { enter: number }) | null>(null)
  const enter = useRef(0)

  useIsoLayoutEffect(() => {
    const el = box.current
    if (!el) return
    const measure = () => {
      const item = el.querySelector<HTMLElement>('.nav-item[data-picked]')
      const next = item ? { top: item.offsetTop, height: item.offsetHeight } : null
      setPick(old => (sameSlot(old, next) ? old : next))
      setReady(true)
    }
    measure()
    // ฟอนต์โหลดเสร็จ / รายการเปลี่ยนตอนค้นหา → ความสูงเปลี่ยน วัดใหม่
    if (typeof ResizeObserver === 'undefined') return
    const ro = new ResizeObserver(measure)
    ro.observe(el)
    return () => ro.disconnect()
  }, [picked])

  function onPointerOver(e: PointerEvent<HTMLDivElement>) {
    if (e.pointerType !== 'mouse') return
    const item = (e.target as Element).closest<HTMLElement>('.nav-item')
    if (!item) return
    const next = { top: item.offsetTop, height: item.offsetHeight }
    setGlow(old => {
      if (!old) return { ...next, enter: ++enter.current }
      return sameSlot(old, next) ? old : { ...next, enter: old.enter }
    })
  }

  return (
    <div ref={box} className="nav-glide" data-ready={ready || undefined} onPointerOver={onPointerOver} onPointerLeave={() => setGlow(null)}>
      {glow && <span key={glow.enter} aria-hidden="true" className="nav-glow" style={{ transform: `translateY(${glow.top}px)`, height: glow.height }} />}
      {pick && <span aria-hidden="true" className="nav-pick" style={{ transform: `translateY(${pick.top}px)`, height: pick.height }} />}
      {children}
    </div>
  )
}

// กดเมนูแล้วแผ่นขาวเลื่อนไปทันที ไม่รอหน้าใหม่โหลดเสร็จ — ถ้าหน้าไม่เปลี่ยนภายในเวลานี้ (เช่น ผู้ใช้กดยกเลิกออกจากหน้า) เลื่อนกลับ
const PENDING_MS = 8000

// เมนูหลัก + กลุ่ม "ตั้งค่า" (หัวข้อเล็กคั่น) — ใช้ทั้งเมนูข้างและลิ้นชักมือถือ
export function NavLinks({
  items, pathname, onNavigate, badges,
}: {
  items: NavItem[]
  pathname: string | null
  onNavigate?: () => void
  badges?: NavBadges
}) {
  const main = items.filter(item => !item.group)
  const settings = items.filter(item => item.group === 'settings')
  const activeHref = activeNavHref(items, pathname)
  const [pending, setPending] = useState<string | null>(null)
  useEffect(() => { setPending(null) }, [pathname])
  useEffect(() => {
    if (!pending) return
    const t = window.setTimeout(() => setPending(null), PENDING_MS)
    return () => window.clearTimeout(t)
  }, [pending])
  const picked = pending && items.some(item => item.href === pending) ? pending : activeHref

  const link = (item: NavItem) => {
    const Icon = item.icon
    const count = badgeCount(badges, item.badge)
    return (
      <Link
        key={item.href}
        href={item.href}
        onClick={(e: MouseEvent) => {
          // เปิดแท็บใหม่ (Ctrl/⌘/Shift + คลิก) = หน้านี้ไม่เปลี่ยน แผ่นขาวอยู่ที่เดิม
          if (!e.defaultPrevented && !e.ctrlKey && !e.metaKey && !e.shiftKey && !e.altKey) setPending(item.href)
          onNavigate?.()
        }}
        aria-current={item.href === activeHref ? 'page' : undefined}
        data-picked={item.href === picked || undefined}
        data-tip={item.label}
        data-count={count > 0 ? (count > 99 ? '99+' : count) : undefined}
        className="nav-item"
      >
        <span className="nav-ico">
          <Icon {...ICON} />
          {/* เมนูแบบย่อ: ตัวเลขกลายเป็นจุดบนไอคอน (ตัวเลขจริงอยู่ในป้ายตอนชี้ และโปรแกรมอ่านจอยังได้ยินเต็ม) */}
          {count > 0 && <span aria-hidden="true" className="nav-dot" />}
        </span>
        <span className="nav-label">{item.label}</span>
        {count > 0 && (
          // ตัวเลขรอดำเนินการ (คำขอจองออนไลน์ / สลิปรอตรวจ) — ชิดขวา, โปรแกรมอ่านจอได้ยินเป็นคำ
          // --c-side-badge = สีของร้าน: NEWCUTE brand-600 · ร้านอื่น แดง #BF2B2B (ตัวอักษรขาวผ่านทั้งคู่)
          <span className="nav-count">
            <span aria-hidden="true">{count > 99 ? '99+' : count}</span>
            <span className="sr-only">{`(รอดำเนินการ ${count} รายการ)`}</span>
          </span>
        )}
      </Link>
    )
  }
  return (
    // คีย์วัดใหม่รวมจำนวนรายการด้วย: ค้นหาแล้วรายการเหลือน้อยลง เมนูที่เลือกย้ายที่
    <NavGlide picked={`${picked ?? ''}|${items.length}`}>
      {main.length > 0 && <p aria-hidden="true" className="side-kicker"><span>เมนูหลัก</span></p>}
      {main.map(link)}
      {settings.length > 0 && (
        <div role="group" aria-label="ตั้งค่า">
          <p aria-hidden="true" className="side-kicker"><span>ตั้งค่า</span></p>
          {settings.map(link)}
        </div>
      )}
      {items.length === 0 && <p role="status" className="side-empty">ไม่พบเมนูนี้</p>}
    </NavGlide>
  )
}

// ค้นหาเมนูของร้านนี้ (พิมพ์บางส่วนของชื่อเมนู) — Enter = เข้าเมนูแรกที่เจอ · Esc = ล้าง
export function useNavSearch(items: NavItem[], pathname: string | null) {
  const [query, setQuery] = useState('')
  useEffect(() => { setQuery('') }, [pathname])
  const q = query.trim().toLowerCase()
  return { query, setQuery, found: q ? items.filter(item => item.label.toLowerCase().includes(q)) : items }
}

export function NavSearch({
  query, setQuery, inputRef, hint, onOpen,
}: {
  query: string
  setQuery: (q: string) => void
  inputRef?: RefObject<HTMLInputElement>
  hint?: string            // ปุ่มลัดที่โชว์ท้ายช่อง (เมนูข้างเท่านั้น)
  onOpen?: () => void      // มี = เมนูข้างย่ออยู่ → ปุ่มแว่นขยายทับช่อง กดแล้วขยายเมนู
}) {
  return (
    <div className="side-search">
      <Search {...ICON} />
      <input
        ref={inputRef}
        type="search"
        value={query}
        onChange={e => setQuery(e.target.value)}
        onKeyDown={e => {
          if (e.key === 'Enter' && !e.nativeEvent.isComposing) {
            e.preventDefault()
            const first = query.trim() ? e.currentTarget.closest('.side-main')?.querySelector<HTMLElement>('a.nav-item') : null
            if (!first) return
            first.click()
            // ปล่อยโฟกัสออกจากช่องนี้ทันที: เมนูข้างไม่ถูกสร้างใหม่ตอนเปลี่ยนหน้า ถ้าโฟกัสค้าง ยิงบาร์โค้ดหน้าขาย/พิมพ์บาร์โค้ดจะเข้าช่องนี้แทน
            e.currentTarget.blur()
          } else if (e.key === 'Escape' && (query || hint)) {
            // เมนูข้าง: ล้าง + ปล่อยโฟกัส (เหตุผลเดียวกับด้านบน) · ลิ้นชักมือถือ: ล้างคำค้นก่อน Esc อีกครั้งค่อยปิดลิ้นชัก
            e.preventDefault()
            e.stopPropagation()
            setQuery('')
            if (hint) e.currentTarget.blur()
          }
        }}
        placeholder="ค้นหาเมนู"
        aria-label="ค้นหาเมนู"
        autoComplete="off"
        spellCheck={false}
        enterKeyHint="go"
        tabIndex={onOpen ? -1 : undefined}
      />
      {hint && <kbd aria-hidden="true">{hint}</kbd>}
      {onOpen && <button type="button" className="side-search-open" aria-label="ค้นหาเมนู" data-tip="ค้นหาเมนู" onClick={onOpen} />}
    </div>
  )
}

export function isActivePath(pathname: string | null, href: string): boolean {
  if (!pathname) return false
  return pathname === href || pathname.startsWith(href + '/')
}

// เมนูที่ถูกเลือก = เมนูที่ path ตรงและ href ยาวที่สุด (อยู่หน้า /sales/bills → "ประวัติบิล" ไม่ใช่ "บันทึกการขาย" ด้วย)
export function activeNavHref(items: NavItem[], pathname: string | null): string | null {
  let best: string | null = null
  for (const item of items) {
    if (isActivePath(pathname, item.href) && (best === null || item.href.length > best.length)) best = item.href
  }
  return best
}

// โลโก้ + ชื่อร้าน + คำอธิบาย (เมนูข้าง / ลิ้นชัก / แถบบนมือถือ)
// NEWCUTE = หน้าตาเดิมทุกอย่าง ; ร้านเช่า = RentalMark + ชื่อร้านจากการตั้งค่า (ชื่อยาว → ตัดด้วย …)
// ร้าน b.oncloud = WeddingMark (เมฆ บนทองแชมเปญ) + ชื่อร้านจาก wed_settings.shop_name
//   มีโลโก้ที่อัปโหลด (logoUrl) → เมนูข้าง: โลโก้ตามสัดส่วนจริง (สูงไม่เกิน 56px กว้างไม่เกิน 148px มุมมน ไม่มีกรอบ/เงา)
//   วางเหนือชื่อร้าน — โลโก้แนวนอนวางข้างชื่อจะเบียดชื่อร้านยาวจนตัดกลางคำ
//   ลิ้นชักมือถือ (drawer): แบบเดียวกันแต่โลโก้สูง ≤ 40px (หัวลิ้นชักไม่ดันเมนูล่างสุดตกจอ) ; แถบบนมือถือ: โลโก้สูง ≤ 32px ข้างชื่อแบบเดิม
//   จองที่ให้รูปไว้ก่อน (slot ของ WeddingLogo) → ชื่อร้าน/เมนูไม่กระโดดตอนรูปโหลดเสร็จ
//   โหลดรูปไม่ได้ → หน้าตาเดิมทุกอย่าง (WeddingMark) ไม่มีรูปแตก
// สีตัวอักษร text-side-ink / text-side-muted = ตัวแปรแถบเมนูของร้าน (NEWCUTE = gray-900 / gray-500 เท่าเดิม · ร้านเช่า = ธีม #18 ฟ้าใส)
// compact = แถบบนมือถือ (โลโก้ 32px ชื่อ text-base) ; ปกติ = เมนูข้าง/ลิ้นชัก (โลโก้ 40px ชื่อ text-lg) ; drawer = ใช้ในลิ้นชักมือถือ (มีผลกับโลโก้ร้าน b.oncloud เท่านั้น)
// ชื่อร้าน = font-extrabold (800) ทุกร้าน ตามกติกาหัวเรื่องของฟอนต์ Prompt (ชื่อหน้า + ชื่อร้าน 800 — ดู .page-title ใน app/globals.css)
export function ShopBrand({
  shop = 'newcute', shopName, logoUrl, compact = false, drawer = false,
}: {
  shop?: ShopKey
  shopName?: string
  logoUrl?: string
  compact?: boolean
  drawer?: boolean
}) {
  const title = compact ? 'text-base' : 'text-lg'
  if (shop === 'agenda') {
    // ตารางงานประจำตัว: ชื่อคงที่ (ไม่มีหน้าตั้งค่าร้าน/โลโก้) — "ตารางงานของฉัน" ยาวพอดีบรรทัดเดียวที่ text-lg
    return (
      <>
        <AgendaMark size={compact ? 'sm' : 'md'} />
        <span className="brand-text block min-w-0">
          <span className={`block truncate ${title} font-extrabold leading-tight text-side-ink`}>{AGENDA_SHOP_NAME}</span>
          <span className="block truncate text-xs text-side-muted">{AGENDA_SHOP_KIND}</span>
        </span>
      </>
    )
  }
  if (shop === 'car') {
    // ร้านเช่ารถ: แบบเดียวกับร้านผังงานแต่ง (โลโก้ที่อัปโหลดวางบนแผ่น brand-50 มุมมน เหนือชื่อร้าน) ; ไม่มี/โหลดไม่ได้ = CarMark
    const name = (shopName ?? '').trim() || DEFAULT_CAR_SHOP_NAME
    const nameColor = compact ? 'text-ink' : 'text-side-ink'
    const kindColor = compact ? 'text-gray-500' : 'text-side-muted'
    // ช่องข้อความในเมนูข้าง/ลิ้นชักกว้าง ~155px → ใช้ 2 ท่อนแรกของประเภทร้าน (ครบทั้งบรรทัดจะโดนตัดท้ายด้วย …)
    const kind = compact ? CAR_SHOP_KIND : CAR_SHOP_KIND.split(' · ').slice(0, 2).join(' · ')
    const text = (
      <span className="brand-text block min-w-0">
        <span className={`block truncate ${title} font-extrabold leading-tight ${nameColor}`} title={name}>{name}</span>
        <span className={`block truncate text-xs ${kindColor}`}>{kind}</span>
      </span>
    )
    const plain = (
      <>
        <CarMark size={compact ? 'sm' : 'md'} />
        {text}
      </>
    )
    if (compact) {
      return (
        <WeddingLogo src={logoUrl} className="max-h-8 max-w-[56px] rounded-md" slot="h-8 w-14" fallback={plain}>
          {img => (
            <>
              {img}
              {text}
            </>
          )}
        </WeddingLogo>
      )
    }
    return (
      <WeddingLogo
        src={logoUrl}
        className={drawer ? 'max-h-9 max-w-[112px]' : 'max-h-12 max-w-[140px]'}
        slot={drawer ? 'h-10 rounded-lg bg-brand-50 px-1' : 'h-14 rounded-lg bg-brand-50 px-1'}
        fallback={plain}
      >
        {img => (
          <span className={`flex w-full min-w-0 flex-col items-start ${drawer ? 'gap-1.5 py-2' : 'gap-2'}`}>
            {img}
            {text}
          </span>
        )}
      </WeddingLogo>
    )
  }
  if (shop === 'seating') {
    // ร้านผังงานแต่ง: เมนูข้าง/ลิ้นชักใช้สีชุดเมนูของร้าน (text-side-*) · แถบบนมือถือ (compact) พื้นขาว → ใช้หมึกปกติ
    // โลโก้ที่อัปโหลด: วางบนแผ่น brand-50 มุมมน (โลโก้พื้นโปร่งใสมองเห็นชัดบนแผ่นแก้ว) ; ไม่มี/โหลดไม่ได้ = SeatingMark
    const name = (shopName ?? '').trim() || DEFAULT_SEATING_SHOP_NAME
    const nameColor = compact ? 'text-ink' : 'text-side-ink'
    const kindColor = compact ? 'text-gray-500' : 'text-side-muted'
    const text = (
      <span className="brand-text block min-w-0">
        <span className={`block truncate ${title} font-extrabold leading-tight ${nameColor}`} title={name}>{name}</span>
        <span className={`block truncate text-xs ${kindColor}`}>ระบบผังที่นั่ง · QR หาโต๊ะ</span>
      </span>
    )
    const plain = (
      <>
        <SeatingMark size={compact ? 'sm' : 'md'} />
        {text}
      </>
    )
    if (compact) {
      return (
        <WeddingLogo src={logoUrl} className="max-h-8 max-w-[56px] rounded-md" slot="h-8 w-14" fallback={plain}>
          {img => (
            <>
              {img}
              {text}
            </>
          )}
        </WeddingLogo>
      )
    }
    return (
      <WeddingLogo
        src={logoUrl}
        className={drawer ? 'max-h-9 max-w-[112px]' : 'max-h-12 max-w-[140px]'}
        slot={drawer ? 'h-10 rounded-lg bg-brand-50 px-1' : 'h-14 rounded-lg bg-brand-50 px-1'}
        fallback={plain}
      >
        {img => (
          <span className={`flex w-full min-w-0 flex-col items-start ${drawer ? 'gap-1.5 py-2' : 'gap-2'}`}>
            {img}
            {text}
          </span>
        )}
      </WeddingLogo>
    )
  }
  if (shop === 'wedding') {
    const name = (shopName ?? '').trim() || DEFAULT_WEDDING_SHOP_NAME
    // ชื่อร้านนี้ยาว ("b.oncloud.wedding content" ~233px ที่ text-lg) แต่ช่องข้อความในเมนูข้าง/ลิ้นชักกว้างแค่ ~155px
    // → เมนูข้าง/ลิ้นชัก: text-base + ขึ้นบรรทัดใหม่ได้ 2 บรรทัด (เกินนั้นค่อย …) ให้เห็นชื่อเต็ม ; แถบบนมือถือคงบรรทัดเดียว
    // เฉพาะร้านนี้ — NEWCUTE / ร้านเช่า ใช้ขนาดเดิมทุกพิกเซล
    // (line-clamp-2 ตั้ง display:-webkit-box เอง — ห้ามใส่ block ซ้อน ไม่งั้นการตัด 2 บรรทัดไม่ทำงาน)
    const nameCls = compact ? `block truncate ${title}` : 'line-clamp-2 break-words text-base'
    const text = (
      <span className="brand-text block min-w-0">
        <span className={`${nameCls} font-extrabold leading-tight text-side-ink`} title={name}>{name}</span>
        <span className="block truncate text-xs text-side-muted">ระบบคอนเทนต์งานแต่ง</span>
      </span>
    )
    const plain = (
      <>
        <WeddingMark size={compact ? 'sm' : 'md'} />
        {text}
      </>
    )
    if (compact) {
      return (
        <WeddingLogo src={logoUrl} className="max-h-8 max-w-[56px] rounded-md" slot="h-8 w-14" fallback={plain}>
          {img => (
            <>
              {img}
              {text}
            </>
          )}
        </WeddingLogo>
      )
    }
    // ลิ้นชัก: py-2 อยู่ในกล่องนี้ (ไม่ใช่หัวลิ้นชัก) → ไม่มีโลโก้/โหลดไม่ได้ หัวลิ้นชักสูง 64px เท่าเดิมทุกพิกเซล
    return (
      <WeddingLogo
        src={logoUrl}
        className={drawer ? 'max-h-10 max-w-[120px] rounded-lg' : 'max-h-14 max-w-[148px] rounded-lg'}
        slot={drawer ? 'h-10' : 'h-14'}
        fallback={plain}
      >
        {img => (
          <span className={`flex w-full min-w-0 flex-col items-start ${drawer ? 'gap-1.5 py-2' : 'gap-2'}`}>
            {img}
            {text}
          </span>
        )}
      </WeddingLogo>
    )
  }
  if (shop === 'rental') {
    const name = (shopName ?? '').trim() || DEFAULT_RENTAL_SHOP_NAME
    return (
      <>
        <RentalMark size={compact ? 'sm' : 'md'} />
        <span className="brand-text block min-w-0">
          <span className={`block truncate ${title} font-extrabold leading-tight text-side-ink`} title={name}>{name}</span>
          <span className="block truncate text-xs text-side-muted">ระบบร้านเช่าชุด</span>
        </span>
      </>
    )
  }
  return (
    <>
      <BrandMark size={compact ? 'sm' : 'md'} />
      <span className="brand-text block min-w-0">
        <span className={`block ${title} font-extrabold leading-tight tracking-wide text-side-ink`}>NEWCUTE</span>
        <span className="block truncate text-xs text-side-muted">ระบบสต๊อกสินค้าเสื้อผ้า</span>
      </span>
    </>
  )
}

// แสดงลิงก์ "เปลี่ยนร้าน" ไหม: layout บอกมา (canSwitchShop) หรือสิทธิ์ของผู้ใช้เข้าได้ตั้งแต่ 2 ร้าน
// (layout NEWCUTE/ร้านเช่าเดิมคิดแค่ 2 ร้าน — คนที่มีสิทธิ์ร้าน b.oncloud ด้วยต้องเห็นลิงก์นี้ในทุกเมนู ; คนเดิมที่ไม่มีสิทธิ์ b.oncloud ได้ผลเท่าเดิม)
export function showSwitchShop(p: Pick<NavProps, 'canSwitchShop' | 'role' | 'permissions'>): boolean {
  return p.canSwitchShop === true || countAccessibleShops(p.role, p.permissions) >= 2
}

// ลิงก์ "เปลี่ยนร้าน" กลับหน้าเลือกร้าน — แสดงเฉพาะคนที่เข้าได้ตั้งแต่ 2 ร้าน (showSwitchShop)
export function SwitchShopLink({ onNavigate }: { onNavigate?: () => void }) {
  return (
    <Link href="/select" onClick={onNavigate} className="nav-item" data-tip="เปลี่ยนร้าน">
      <span className="nav-ico"><ArrowLeftRight {...ICON} /></span>
      <span className="nav-label">เปลี่ยนร้าน</span>
    </Link>
  )
}

export function LogoutButton({ loggingOut, onClick }: { loggingOut: boolean; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} disabled={loggingOut} className="nav-item nav-danger" data-tip="ออกจากระบบ">
      <span className="nav-ico"><LogOut {...ICON} /></span>
      <span className="nav-label">{loggingOut ? 'กำลังออกจากระบบ...' : 'ออกจากระบบ'}</span>
    </button>
  )
}

// ไอคอนบทบาทแสดงแยกใน UserPill (มงกุฎ = ผู้ดูแลระบบ, คน = พนักงาน)
export function roleLabel(role: 'admin' | 'staff'): string {
  return role === 'admin' ? 'ผู้ดูแลระบบ' : 'พนักงาน'
}

// ตัวอักษรแรกของชื่อสำหรับฟองโปรไฟล์ — ข้ามสระหน้า (เ แ โ ใ ไ) ให้ได้พยัญชนะ
function initialOf(name: string): string {
  const s = name.trim().replace(/^[เแโใไ]+/, '')
  return (Array.from(s)[0] ?? '').toUpperCase()
}

// กล่องผู้ใช้ท้ายเมนู (ใช้ทั้งเมนูข้างและลิ้นชักมือถือ): ฟองตัวอักษรแรก + ชื่อ + บทบาท
export function UserPill({ fullName, login, role }: { fullName: string | null; login: string; role: NavProps['role'] }) {
  const initial = initialOf(fullName || login)
  const RoleIcon = role === 'admin' ? Crown : UserRound
  return (
    <div className="side-user" data-tip={fullName || login}>
      <span className="side-avatar" aria-hidden="true">
        {initial || <UserRound {...ICON_SM} />}
      </span>
      <div className="side-user-text">
        <p className="text-sm font-semibold text-gray-900 truncate" title={fullName || login}>{fullName || login}</p>
        <p className="flex items-center gap-1 min-w-0 text-xs text-gray-500">
          <RoleIcon
            size={14}
            strokeWidth={2}
            aria-hidden="true"
            className={role === 'admin' ? 'text-amber-600' : 'text-brand-600'}
          />
          <span className="shrink-0">{roleLabel(role)}</span>
          {/* มีชื่อจริง → ชื่อผู้ใช้ย้ายมาบรรทัดนี้ */}
          {fullName && <span className="min-w-0 truncate" title={login}>· {login}</span>}
        </p>
      </div>
    </div>
  )
}

// ลบคุกกี้ session ของ Supabase ในเครื่อง (สำรองไว้กรณี signOut เรียกเซิร์ฟเวอร์ไม่สำเร็จ)
function clearSupabaseCookies() {
  try {
    document.cookie.split(';').forEach(part => {
      const name = part.split('=')[0]?.trim()
      if (name && name.startsWith('sb-')) {
        document.cookie = `${name}=; Max-Age=0; path=/`
      }
    })
  } catch {
    // ไม่เป็นไร
  }
}

// ออกจากระบบ: ล้าง session ในเครื่องนี้ แล้วโหลดหน้า /login ใหม่ทั้งหน้า (MobileNav และหน้าเลือกร้านใช้ตัวเดียวกันนี้)
export function useLogout() {
  const [loggingOut, setLoggingOut] = useState(false)

  async function logout() {
    if (loggingOut) return
    setLoggingOut(true)
    // ลืมการเข้าสู่ระบบของหน้าต่างนี้ด้วย (ธงประตูเข้าระบบ — lib/auth/entry-gate.ts)
    clearEnteredThisWindow()
    try {
      const { error } = await createClient().auth.signOut({ scope: 'local' })
      if (error) clearSupabaseCookies()
    } catch {
      clearSupabaseCookies()
    }
    window.location.href = '/login'
  }

  return { loggingOut, logout }
}

// ป้ายชื่อตอนเมนูย่อ: ตำแหน่งกลางเมนูที่ชี้ (วัดเทียบแผงเมนู)
type Tip = { text: string; count?: string; y: number }

export default function Sidebar({
  email, fullName, role, permissions, shop = 'newcute', shopName, shopLogoUrl, canSwitchShop = false, badges,
}: NavProps) {
  const pathname = usePathname()
  const { loggingOut, logout } = useLogout()
  const items = visibleNavItems(permissions, role, shop)
  const { query, setQuery, found } = useNavSearch(items, pathname)
  const login = displayLogin(email)
  const panel = useRef<HTMLDivElement>(null)
  const search = useRef<HTMLInputElement>(null)

  // ย่อ/ขยาย: ค่าจริงอยู่ที่ <html data-nav> (สคริปต์ใน <head> ตั้งก่อนวาด) — state นี้ใช้กับป้ายชื่อและ aria เท่านั้น
  const [mini, setMini] = useState(false)
  const [tip, setTip] = useState<Tip | null>(null)
  useIsoLayoutEffect(() => { setMini(isNavMini()) }, [])
  function resize(next: boolean) {
    setNavMini(next)
    setMini(next)
    setTip(null)
    if (next) setQuery('')
  }
  function openSearch() {
    if (isNavMini()) resize(false)
    // โฟกัสทันทีในจังหวะแตะ (ห้ามรอเฟรมถัดไป — iPad จะไม่เปิดแป้นพิมพ์ให้)
    search.current?.focus()
  }

  // Ctrl+K / ⌘K = ค้นหาเมนู (ใช้ e.code: แป้นภาษาไทยก็กดได้)
  // ไม่ทำอะไรเมื่อ: จอมือถือที่ไม่มีเมนูข้าง / มีป็อปอัปเปิดอยู่ / มีหน้าเต็มจอทับเมนู (แก้ผังเต็มจอ, เช็คอินหน้างานเต็มจอ)
  const openSearchRef = useRef(openSearch)
  openSearchRef.current = openSearch
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.code !== 'KeyK' || !(e.ctrlKey || e.metaKey) || e.shiftKey || e.altKey || e.defaultPrevented) return
      const el = panel.current
      if (!el?.offsetParent || document.querySelector('[role="dialog"][aria-modal="true"]:not([aria-hidden="true"] *)')) return
      const r = el.getBoundingClientRect()
      if (!el.contains(document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2))) return
      e.preventDefault()
      openSearchRef.current()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  function showTip(target: EventTarget) {
    const el = mini ? (target as Element).closest<HTMLElement>('[data-tip]') : null
    if (!el || !panel.current) return setTip(null)
    const r = el.getBoundingClientRect()
    setTip({ text: el.dataset.tip ?? '', count: el.dataset.count, y: Math.round(r.top + r.height / 2 - panel.current.getBoundingClientRect().top) })
  }

  return (
    // แผ่นแก้ว 3 แผ่นบนฉากสีของร้าน (nav.css) — กว้างรวม 15rem เท่าเมนูเดิม ย่อแล้วเหลือแถบไอคอน (--nav-w)
    <aside className="side-rail hidden md:block shrink-0">
      <div className="side-scene" aria-hidden="true" />
      <div
        ref={panel}
        className="side-panel"
        onPointerOver={(e: PointerEvent) => { if (e.pointerType === 'mouse') showTip(e.target) }}
        onPointerLeave={() => setTip(null)}
        onFocus={(e: FocusEvent) => {
          const el = e.target as HTMLElement
          if (!el.matches(':focus-visible')) return
          // รอเฟรมถัดไป: Tab แล้วรายการเลื่อนตามโฟกัส → onScroll ล้างป้ายก่อน ค่อยวางป้ายตรงตำแหน่งใหม่
          window.requestAnimationFrame(() => { if (document.activeElement === el) showTip(el) })
        }}
        onBlur={() => setTip(null)}
        onScroll={() => setTip(null)}
      >
        <div className="side-glass side-brand">
          <ShopBrand shop={shop} shopName={shopName} logoUrl={shopLogoUrl} />
        </div>
        <button
          type="button"
          className="side-toggle"
          onClick={() => resize(!mini)}
          aria-label={mini ? 'ขยายเมนู' : 'ย่อเมนู'}
          aria-expanded={!mini}
          data-tip="ขยายเมนู"
        >
          <ChevronLeft {...ICON_SM} />
        </button>

        <div className="side-glass side-main">
          <NavSearch query={query} setQuery={setQuery} inputRef={search} hint="Ctrl K" onOpen={mini ? openSearch : undefined} />
          <nav aria-label="เมนูหลัก" className="side-scroll" onScroll={() => setTip(null)}>
            {/* เลือกเมนูแล้วล้างคำค้นเสมอ (เลือกหน้าที่เปิดอยู่แล้ว ที่อยู่เว็บไม่เปลี่ยน เมนูอื่นจะไม่กลับมาเอง) */}
            <NavLinks items={found} pathname={pathname} badges={badges} onNavigate={() => setQuery('')} />
          </nav>
        </div>

        {/* ผู้ใช้ + เปลี่ยนร้าน + ออกจากระบบ */}
        <div className="side-glass side-foot">
          <UserPill fullName={fullName} login={login} role={role} />
          <NavGlide>
            {showSwitchShop({ canSwitchShop, role, permissions }) && <SwitchShopLink />}
            <LogoutButton loggingOut={loggingOut} onClick={logout} />
          </NavGlide>
        </div>
      </div>
      {/* อยู่นอก .side-panel: จอเตี้ยแผงนั้นเลื่อนได้และตัดของที่ยื่นออกไป */}
      {mini && tip && (
        <div className="nav-tip" aria-hidden="true" style={{ transform: `translateY(${tip.y}px)` }}>
          {tip.text}
          {tip.count && <b>{tip.count}</b>}
        </div>
      )}
    </aside>
  )
}
