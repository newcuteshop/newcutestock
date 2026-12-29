import type { PaymentMethod, SaleChannel } from '@/lib/integrations/types'

// ===== สินค้า =====
// ตรงกับตาราง products ใน supabase-schema.sql (select('*') คืนทุกคอลัมน์ ค่าว่างเป็น null)
// ตั้งแต่ supabase-fix-02.sql: 1 แถว = 1 SKU (1 ไซส์) ของ "แบบสินค้า" (product_groups)
// name / color / category_id ถูกคัดลอกมาจากแบบสินค้าอัตโนมัติ — แก้ผ่าน RPC save_product_group เท่านั้น
export interface Product {
  id: string
  group_id: string      // แบบสินค้า (product_groups.id) ที่ SKU นี้สังกัด — ลิงก์หน้าแก้ไขใช้ /products/<group_id>
  is_archived: boolean  // ไซส์ที่เลิกใช้ (เก็บไว้เพราะมีประวัติ) — ปิดขายเสมอ ไม่ต้องแสดงในตัวเลือกสินค้า
  name: string
  sku: string
  barcode: string | null
  category_id: string | null
  size: string | null
  color: string | null
  cost_price: number
  sell_price: number
  stock_qty: number
  min_stock: number     // จำนวนขั้นต่ำก่อนแจ้งเตือน
  image_url: string | null   // คอลัมน์เก่า ไม่ใช้แล้ว — รูปอยู่ในตาราง product_images (ต่อแบบสินค้า)
  is_active: boolean
  created_at: string
  updated_at: string
}

// ชนิดข้อมูลของแบบสินค้า/ไซส์/รูป จาก RPC (CONTRACT §2) — ตัวจริงอยู่ที่ lib/products.ts
export type {
  ProductGroupJson, SaveResultJson, VariantJson, ProductImageJson, AddedImageJson, DeletedGroupJson,
  GroupInput, VariantInput,
} from '@/lib/products'

// ===== การเคลื่อนไหวสต๊อก =====
export type StockMovementType = 'in' | 'out' | 'adjust' | 'return'

export interface StockMovement {
  id: string
  product_id: string
  product?: Product
  type: StockMovementType
  qty: number
  qty_before: number
  qty_after: number
  note?: string
  ref_id?: string       // อ้างอิง sale_id หรือ PO เลขที่
  created_by: string
  created_at: string
}

// ===== การขาย =====
export interface Sale {
  id: string
  sale_no: string
  items: SaleItem[]
  total_amount: number
  discount: number
  net_amount: number
  payment_method: PaymentMethod   // 'marketplace' = บิลจากออเดอร์แพลตฟอร์ม (ลูกค้าจ่ายผ่านแพลตฟอร์ม)
  note?: string
  client_id?: string | null   // กันบันทึกบิลซ้ำ (record_sale idempotent)
  created_by: string | null   // บิลจากออเดอร์แพลตฟอร์ม = null (ระบบสร้าง)
  created_at: string
  // ----- จาก supabase-fix-03-integrations.sql -----
  channel?: SaleChannel             // ช่องทางขาย ('store' = หน้าร้าน)
  channel_id?: string | null        // ช่องทางที่เชื่อมต่อ (บิลจากออเดอร์แพลตฟอร์ม)
  external_order_id?: string | null // เลขออเดอร์บนแพลตฟอร์ม
  voided_at?: string | null         // ออเดอร์ยกเลิกก่อนส่ง = ยกเลิกทั้งใบ (คืนสต๊อกแล้ว ไม่นับยอด)
  // ----- จาก supabase-fix-04-pos.sql (ยังไม่รัน = ไม่มีคีย์เหล่านี้ จึงเป็น optional ทั้งหมด) -----
  cash_received?: number | null     // เงินที่รับมาจากลูกค้า (เฉพาะเงินสดที่กรอก; ไม่กรอก/โอน/บัตร = null)
  change_amount?: number | null     // เงินทอน = cash_received - net_amount
  voided_by?: string | null         // ผู้กดยกเลิกบิล (บิลยกเลิกจากแพลตฟอร์ม = null)
  void_reason?: string | null       // เหตุผลที่ยกเลิกบิล
  refunded_amount?: number          // ยอดคืนเงินสะสมของบิลนี้ (คืนสินค้าได้หลายครั้ง) — 0 = ยังไม่เคยคืน
  created_by_name?: string | null   // ชื่อพนักงานขาย ณ ตอนบันทึก (บิลเก่าก่อน fix-04 = null)
}

export interface SaleItem {
  id: string
  sale_id: string
  product_id: string
  product?: Product
  qty: number
  unit_price: number
  unit_cost?: number | null   // ต้นทุน ณ ตอนขาย (record_sale เป็นคนเติม)
  subtotal: number
}

// ===== หมวดหมู่ =====
export interface Category {
  id: string
  name: string
  created_at: string
}

// ===== ผู้ใช้งาน =====
export interface Permissions {
  products: boolean
  stock: boolean
  sales: boolean
  labels: boolean
  reports: boolean
  users: boolean
  refunds: boolean   // ยกเลิกบิล / คืนสินค้า (ต้องมี sales ด้วย — normalizePermissions จัดคู่ให้)
  // ----- ร้านเช่าชุด (supabase-fix-05-rental.sql) — rental_manage ครอบ rental เสมอ (เช็กด้วย lib/auth/permissions.ts) -----
  rental: boolean          // จอง / รับ-คืนชุด / รับเงิน-คืนเงิน / ตรวจสลิป / ยอดเงินรายวัน
  rental_manage: boolean   // จัดการชุด / ราคา / ตั้งค่า / รายงาน
  // ----- ร้าน b.oncloud คอนเทนต์งานแต่ง (supabase-fix-07-wedding.sql) — wedding_manage ครอบ wedding เสมอ (เช็กด้วย lib/auth/permissions.ts) -----
  wedding: boolean          // งาน / ปฏิทิน / ส่งงาน / ลูกค้า / ตารางทีม / รับเงิน-คืนเงิน / ยอดเงินรายวัน
  wedding_manage: boolean   // แพ็กเกจ / ทีมงาน / ตั้งค่า / รายงาน (เห็นค่าจ้างทีมและกำไร)
  // ----- ผังงานแต่ง (supabase-fix-12-seating.sql) — seating_manage ครอบ seating เสมอ -----
  seating: boolean          // งาน / จัดที่นั่ง / แขก / ตอบรับ / เช็คอินหน้างาน / พิมพ์ / รับซอง (เห็นเฉพาะซองที่ตัวเองบันทึก)
  seating_manage: boolean   // ผังสถานที่ / ตั้งค่าร้าน / เก็บถาวร-ลบงาน / เปลี่ยนลิงก์ / ลบข้อมูลส่วนตัว / ยอดซองทั้งหมด
  // ----- ตารางงานประจำตัว (supabase-fix-34-agenda.sql) — คีย์เดียว ไม่มีระดับผู้จัดการ: เห็นเฉพาะงานของตัวเอง + ของคนที่ใช้ตารางร่วมกัน (supabase-fix-35-agenda-team.sql) -----
  agenda: boolean           // ตารางงานของฉัน + เชื่อม widget ไอโฟน
  // ----- ร้านเช่ารถ (supabase-fix-39-cars.sql) — car_manage ครอบ car ครอบ car_drive เสมอ (คนละร้านกับร้านเช่าชุด rental) -----
  car_drive: boolean        // เมนูส่ง-รับรถอย่างเดียว: ตรวจบัตร ถ่ายรูป จดไมล์ รับเงิน ให้ลูกค้าเซ็น
  car: boolean              // จอง / สัญญา / ส่งมอบ-รับคืนรถ / รับเงิน-คืนเงินประกัน / ค่าใช้จ่าย
  car_manage: boolean       // เพิ่ม-แก้รถและราคา / ข้อสัญญา / บัญชีดำลูกค้า / รายงาน-กำไรต่อคัน / ตั้งค่าร้าน
}

// ชุดพนักงานร้าน NEWCUTE (ปุ่ม "เปิดชุดพนักงาน" ในหน้าจัดการผู้ใช้) — ผู้ใช้ใหม่เริ่มจาก NO_PERMISSIONS เสมอ
export const DEFAULT_PERMISSIONS: Permissions = {
  products: true,
  stock: true,
  sales: true,
  labels: true,
  reports: true,
  users: false,
  refunds: false, // ยกเลิกบิล/คืนเงินกระทบยอดเงิน — ผู้ใช้ใหม่ไม่ได้สิทธิ์นี้จนกว่าจะเปิดให้เอง
  // ร้านเช่าชุดเป็นอีกร้าน — ผู้ใช้ใหม่ยังไม่เห็นร้านนี้จนกว่าจะเปิดสิทธิ์ให้เอง
  rental: false,
  rental_manage: false,
  // ร้าน b.oncloud เป็นอีกร้าน — ผู้ใช้ใหม่ยังไม่เห็นร้านนี้จนกว่าจะเปิดสิทธิ์ให้เอง
  wedding: false,
  wedding_manage: false,
  // ร้านผังงานแต่งเป็นอีกร้าน — ผู้ใช้ใหม่ยังไม่เห็นร้านนี้จนกว่าจะเปิดสิทธิ์ให้เอง
  seating: false,
  seating_manage: false,
  // ตารางงานประจำตัวเป็นอีกร้าน — ผู้ใช้ใหม่ยังไม่เห็นจนกว่าจะเปิดสิทธิ์ให้เอง
  agenda: false,
  // ร้านเช่ารถเป็นอีกร้าน — ผู้ใช้ใหม่ยังไม่เห็นร้านนี้จนกว่าจะเปิดสิทธิ์ให้เอง
  car_drive: false,
  car: false,
  car_manage: false,
}

export const ADMIN_PERMISSIONS: Permissions = {
  products: true,
  stock: true,
  sales: true,
  labels: true,
  reports: true,
  users: true,
  refunds: true,
  rental: true,
  rental_manage: true,
  wedding: true,
  wedding_manage: true,
  seating: true,
  seating_manage: true,
  agenda: true,
  car_drive: true,
  car: true,
  car_manage: true,
}

// ไม่มีสิทธิ์อะไรเลย — ใช้เป็นค่าเริ่มต้นแบบ fail-closed (หาโปรไฟล์ไม่เจอ / อ่านไม่ได้)
export const NO_PERMISSIONS: Permissions = {
  products: false,
  stock: false,
  sales: false,
  labels: false,
  reports: false,
  users: false,
  refunds: false,
  rental: false,
  rental_manage: false,
  wedding: false,
  wedding_manage: false,
  seating: false,
  seating_manage: false,
  agenda: false,
  car_drive: false,
  car: false,
  car_manage: false,
}

// ชื่อสิทธิ์ (สวิตช์ในหน้าจัดการผู้ใช้ + ข้อความเตือน) — สิทธิ์ที่เปิดเมนูเดียวใช้ชื่อเดียวกับเมนู
// รายชื่อเมนูที่สิทธิ์นั้นเปิดให้เห็น อ่านจากเมนูจริงด้วย menusOfPermission() ใน components/layout/Sidebar.tsx
export const PERMISSION_LABELS: Record<keyof Permissions, string> = {
  products: 'สินค้า',
  stock: 'สต๊อก',
  sales: 'ขายหน้าร้าน',
  labels: 'พิมพ์บาร์โค้ด',
  reports: 'รายงาน',
  users: 'จัดการผู้ใช้',
  refunds: 'ยกเลิกบิล / คืนสินค้า',
  rental: 'พนักงานร้านเช่าชุด',
  rental_manage: 'ผู้จัดการร้านเช่าชุด',
  wedding: 'พนักงาน b.oncloud',
  wedding_manage: 'ผู้จัดการ b.oncloud',
  seating: 'พนักงานผังงานแต่ง',
  seating_manage: 'ผู้จัดการผังงานแต่ง',
  agenda: 'ตารางงานประจำตัว',
  car_drive: 'พนักงานส่ง-รับรถ',
  car: 'พนักงาน Max EV Cars',
  car_manage: 'ผู้จัดการ Max EV Cars',
}

// ทำอะไรได้บ้าง (บรรทัดเล็กใต้ชื่อสิทธิ์)
export const PERMISSION_DETAILS: Record<keyof Permissions, string> = {
  products: 'เพิ่ม แก้ไข ลบสินค้า จัดหมวดหมู่ นำเข้าไฟล์ · เห็นราคาทุน',
  stock: 'รับเข้า จ่ายออก ปรับยอด และตรวจนับสินค้า',
  sales: 'ขาย ให้ส่วนลดได้ถึงเต็มบิล พิมพ์ใบเสร็จ ปิดยอด และปิดยอดวันก่อนใหม่ได้ · เห็นบิลและยอดขายทุกวัน',
  labels: 'พิมพ์สติกเกอร์บาร์โค้ดอย่างเดียว · ไม่เห็นยอดขาย',
  reports: 'ดูรายงานยอดขาย มูลค่าสต๊อกตามราคาทุน และส่งออกไฟล์',
  users: 'เพิ่ม แก้ไข ลบ และตั้งรหัสผ่านให้ผู้ใช้ที่มีสิทธิ์ไม่เกินของตัวเอง · ให้ได้เฉพาะสิทธิ์ที่ตัวเองมี · จัดการ Admin และคนอื่นที่มีสิทธิ์นี้ไม่ได้',
  refunds: 'ปุ่มอยู่ในรายละเอียดบิล ที่เมนูประวัติบิล · ยกเลิกบิลของวันนี้ และคืนสินค้า/คืนเงินได้ทุกบิลรวมบิลเก่า · ยกเลิกทั้งบิลของวันก่อนได้เฉพาะ Admin',
  rental: 'รับจอง ส่งมอบ รับคืนชุด รับเงิน คืนเงิน ตรวจสลิป · ให้ส่วนลดและกำหนดเงินประกันแต่ละการจองได้ · เห็นยอดเงินรายวัน และข้อมูลลูกค้ารวมเลขบัตรกับที่อยู่ · แก้ข้อมูลชุดและราคาตั้งไม่ได้',
  rental_manage: 'ทำได้ทุกอย่างของพนักงาน + เพิ่มและแก้ชุด ราคา บัญชีดำลูกค้า ยกเลิกรายการเงินวันก่อน',
  wedding: 'รับงาน จัดคิวทีม ส่งงาน รับเงิน คืนเงิน · ปรับราคา ส่วนลด และมัดจำของแต่ละงานได้ แต่แก้รายการแพ็กเกจไม่ได้ · เห็นยอดเงินรายวัน · ไม่เห็นค่าตัวทีมและกำไร',
  wedding_manage: 'ทำได้ทุกอย่างของพนักงาน + เพิ่มและแก้ทีมงาน จ่ายค่าตัว เห็นกำไรและยอดรายเดือน ยกเลิกรายการเงินวันก่อน',
  seating: 'เพิ่ม แก้ ลบแขก จัดที่นั่ง เช็คอิน รับซอง วางแผนงาน พิมพ์ QR · เห็นเฉพาะซองที่ตัวเองบันทึกและไม่เห็นงบ (ผู้จัดการเปิดให้เห็นทีละงานได้) · รวม-แยกโต๊ะได้ แต่เพิ่มหรือย้ายโต๊ะในผังไม่ได้',
  seating_manage: 'ทำได้ทุกอย่างของพนักงาน + แก้ผังโต๊ะ เห็นยอดซองและงบทั้งหมด เก็บหรือลบงาน เปลี่ยนลิงก์ ลบข้อมูลส่วนตัวของแขกทั้งงาน',
  agenda: 'เห็นและแก้งานของตัวเองกับของคนที่ใช้ตารางร่วมกัน · เห็นงาน b.oncloud ด้วยถ้ามีสิทธิ์ร้านนั้น หรือใช้ตารางร่วมกับคนที่มี (ไม่เห็นยอดเงิน)',
  car_drive: 'ส่งรถและรับรถคืนทีละขั้น ตรวจบัตร (เห็นเลขบัตรและรูปบัตร) ถ่ายรูป จดไมล์ ให้ลูกค้าเซ็น รับเงิน และคืนเงินประกันตอนรับรถคืน · เห็นเฉพาะงานส่ง-รับรถช่วงนี้ ไม่เห็นรายการจองทั้งหมด การเงิน รายงาน ลิงก์ลูกค้า และตำแหน่งที่ลูกค้าแชร์',
  car: 'ทำได้ทุกอย่างของพนักงานส่ง-รับรถ + รับจอง ยกเลิกจอง ทำสัญญา ส่งลิงก์ให้ลูกค้าเซ็นและดูตำแหน่งที่ลูกค้าแชร์ คืนเงิน ดูแลลูกค้า (เห็นเลขบัตรและรูปบัตรทุกคน) บันทึกค่าใช้จ่าย เห็นยอดเงินรายวัน · ปรับราคาและส่วนลดในใบจองได้ แต่แก้ข้อมูลรถและตารางราคาไม่ได้',
  car_manage: 'ทำได้ทุกอย่างของพนักงาน + เพิ่ม แก้ ลบรถและราคา ข้อสัญญา บัญชีรับเงินของร้าน บัญชีดำลูกค้า ลบข้อมูลบัตรลูกค้า เห็นกำไรต่อคัน ย้อนหรือข้ามขั้นตอนส่ง-รับรถ ยกเลิกรายการเงินวันก่อนหรือของคนอื่น',
}

// สิทธิ์ที่ต้องมีคู่กัน: ปุ่มยกเลิกบิล/คืนสินค้าอยู่ในเมนูขาย · ผู้จัดการทำงานของพนักงานได้ทุกอย่าง
export const PERMISSION_NEEDS: Partial<Record<keyof Permissions, keyof Permissions>> = {
  refunds: 'sales',
  rental_manage: 'rental',
  wedding_manage: 'wedding',
  seating_manage: 'seating',
  car: 'car_drive',
  car_manage: 'car',
}

/**
 * จัดคู่สิทธิ์ให้ตรงกับที่ใช้งานได้จริง โดยไม่เพิ่มสิทธิ์ให้ใคร:
 * ผู้จัดการ → ติ๊กพนักงานให้ด้วย (ระบบนับให้อยู่แล้ว) ; refunds ที่ไม่มี sales → ปิด (เข้าหน้าบิลไม่ได้ จึงใช้ไม่ได้อยู่แล้ว)
 */
export function normalizePermissions(p: Permissions): Permissions {
  return {
    ...p,
    refunds: p.refunds && p.sales,
    rental: p.rental || p.rental_manage,
    wedding: p.wedding || p.wedding_manage,
    seating: p.seating || p.seating_manage,
    car: p.car || p.car_manage,
    car_drive: p.car_drive || p.car || p.car_manage,
  }
}

/** กดสวิตช์ 1 ข้อ: เปิดผู้จัดการ/คืนสินค้า → เปิดสิทธิ์พื้นทุกชั้นด้วย ; ปิดสิทธิ์พื้น → ปิดทุกตัวที่ต้องใช้มันด้วย (ร้านเช่ารถซ้อน 3 ชั้น) */
export function togglePermission(p: Permissions, key: keyof Permissions, on: boolean): Permissions {
  const next = { ...p, [key]: on }
  if (on) for (let k = PERMISSION_NEEDS[key]; k; k = PERMISSION_NEEDS[k]) next[k] = true
  else for (const k of Object.keys(PERMISSION_NEEDS) as (keyof Permissions)[]) {
    for (let up = PERMISSION_NEEDS[k]; up; up = PERMISSION_NEEDS[up]) if (up === key) next[k] = false
  }
  return next
}

// กลุ่มสวิตช์สิทธิ์ในหน้าจัดการผู้ใช้ (แยกตามร้าน) — ทุกคีย์ของ Permissions ต้องอยู่ในกลุ่มใดกลุ่มหนึ่งพอดี 1 ครั้ง
// คีย์สิทธิ์ที่นับว่า "เข้าร้านนั้นได้" (ใช้ทั้ง lib/auth/permissions.ts shopAccess และเมนูฝั่งเบราว์เซอร์ — ที่เดียว ห้ามเขียนซ้ำ)
// NEWCUTE รวม users (จัดการผู้ใช้อยู่ในหน้าระบบของ NEWCUTE) · admin เข้าได้ทุกร้านเสมอ (ไม่ต้องดูคีย์)
export const SHOP_PERMISSION_KEYS: Readonly<Record<'newcute' | 'rental' | 'wedding' | 'seating' | 'agenda' | 'car', readonly (keyof Permissions)[]>> = {
  newcute: ['products', 'stock', 'sales', 'refunds', 'labels', 'reports', 'users'],
  rental: ['rental', 'rental_manage'],
  wedding: ['wedding', 'wedding_manage'],
  seating: ['seating', 'seating_manage'],
  agenda: ['agenda'],
  car: ['car_drive', 'car', 'car_manage'],
}

/** จำนวนร้านที่บทบาท/สิทธิ์ชุดนี้เข้าได้ (0–6) — ฟังก์ชันล้วน ใช้ได้ทั้ง server และ client */
export function countAccessibleShops(role: 'admin' | 'staff' | null | undefined, permissions: Partial<Permissions> | null | undefined): number {
  if (role === 'admin') return 6
  const p = permissions ?? {}
  return (Object.keys(SHOP_PERMISSION_KEYS) as (keyof typeof SHOP_PERMISSION_KEYS)[])
    .filter(shop => SHOP_PERMISSION_KEYS[shop].some(k => p[k] === true)).length
}

export const PERMISSION_GROUPS: readonly { shop: keyof typeof SHOP_PERMISSION_KEYS; title: string; keys: readonly (keyof Permissions)[] }[] = [
  { shop: 'newcute', title: 'ร้าน NEWCUTE', keys: ['products', 'stock', 'sales', 'refunds', 'labels', 'reports', 'users'] },
  { shop: 'rental', title: 'ร้านเช่าชุด', keys: ['rental', 'rental_manage'] },
  { shop: 'wedding', title: 'b.oncloud (คอนเทนต์งานแต่ง)', keys: ['wedding', 'wedding_manage'] },
  { shop: 'seating', title: 'ผังงานแต่ง (หาโต๊ะด้วย QR)', keys: ['seating', 'seating_manage'] },
  { shop: 'agenda', title: 'ตารางงานประจำตัว', keys: ['agenda'] },
  { shop: 'car', title: 'Max EV Cars', keys: ['car_drive', 'car', 'car_manage'] },
]

export interface UserProfile {
  id: string
  email: string
  full_name?: string
  role: 'admin' | 'staff'
  permissions: Permissions
  created_at: string
}

// ===== Dashboard Summary =====
export interface DashboardStats {
  total_products: number
  total_stock_value: number
  low_stock_count: number
  today_sales: number
  today_revenue: number
  monthly_revenue: number
}
