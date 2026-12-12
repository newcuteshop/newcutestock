// ===== ตัวช่วยล้วนของแท็บ "จับคู่สินค้า" (ไม่มี hook / ไม่แตะเน็ต) — แก้จากผลตรวจรอบ 3 (12/12/2569) =====
// บอส: "ตรวจบัคและแก้ไขทุกระบบให้สะอาด100% แต่ไม่ให้มีผลกระทบกับข้อมูลในระบบ"
//   - รวมรายการหลังโหลดหน้าใหม่ (router.refresh) โดยไม่ทิ้งแถวที่เพิ่งกดทำอะไร / แถวที่ "โหลดเพิ่ม" มา (R2-C33)
//   - ข้อความ "SKU ซ้ำ" ตามสาเหตุจริง (R2-L18) · "จะส่ง" เฉพาะรายการที่ระบบส่งสต๊อกให้จริง (R2-L21)
//   - ยกเลิกจับคู่ = จำไว้ (R2-C34) · เตือนสต๊อกที่ตัดจากสินค้าเดิมตอนเปลี่ยนคู่ (R2-D0)
// ใช้ได้ทั้งฐานที่รัน supabase-fix-32 แล้วและยังไม่ได้รัน (คีย์ใหม่ไม่มี = ใช้ข้อความกลาง)
import type { ChannelJson, HeldStock, ListingFilter, ListingJson, MappingStatus } from '@/lib/integrations/types'

// ---------------------------------------------------------------------------
// รายการหลังโหลดหน้าใหม่ (R2-C33)
// ---------------------------------------------------------------------------

/**
 * รวมรายการชุดใหม่จากเซิร์ฟเวอร์ (หน้าแรกของตัวกรอง) เข้ากับที่แสดงอยู่
 * - แถวที่อยู่ในชุดใหม่ = ใช้ข้อมูลชุดใหม่ ตามลำดับของเซิร์ฟเวอร์
 * - แถวเดิมที่ไม่อยู่ในชุดใหม่: เก็บไว้ถ้า keep(id) (เพิ่งกดทำอะไร / มาจาก "โหลดเพิ่ม") ณ ตำแหน่งเดิม (ต่อจากแถวก่อนหน้า)
 *   ไม่เก็บ = ทิ้ง (เช่น ถูกจับคู่อัตโนมัติจนหลุดตัวกรอง)
 */
export function mergeListingRows<T extends { id: string }>(prev: readonly T[], fresh: readonly T[], keep: (id: string) => boolean): T[] {
  const freshIds = new Set(fresh.map(r => r.id))
  const out = fresh.slice()
  let anchor = -1
  for (const r of prev) {
    if (freshIds.has(r.id)) {
      anchor = out.findIndex(x => x.id === r.id)
      continue
    }
    if (!keep(r.id)) continue
    out.splice(anchor + 1, 0, r)
    anchor += 1
  }
  return out
}

/** รายการนี้ยังอยู่ในตัวกรองไหม (ตามสถานะล่าสุดที่หน้าจอรู้) — "ส่งไม่สำเร็จ" = จับคู่แล้วและส่งไม่สำเร็จ (เหมือนตัวเลขบนปุ่ม) */
export function listingInFilter(l: Pick<ListingJson, 'mapping_status' | 'last_error'>, filter: ListingFilter): boolean {
  switch (filter) {
    case 'all': return true
    case 'todo': return l.mapping_status === 'unmapped' || l.mapping_status === 'conflict'
    case 'errors': return l.mapping_status === 'mapped' && !!l.last_error
    default: return l.mapping_status === filter
  }
}

/**
 * แถวนี้ "หลุดตัวกรองแล้ว" ไหม — เฉพาะแถวที่เพิ่งกดทำอะไร (pinned) และเซิร์ฟเวอร์ไม่ได้ส่งกลับมาในชุดล่าสุด (confirmed)
 * แถวที่มาจากเซิร์ฟเวอร์ตรงๆ = เชื่อเซิร์ฟเวอร์เสมอ (ฐานที่ยังไม่รัน fix-32 ตัวกรอง "ส่งไม่สำเร็จ" ยังส่งรายการที่ไม่ได้จับคู่มาด้วย
 * — ถ้าตัดสินเองจะนับไม่ตรง "แสดง X จาก Y" และปุ่ม "โหลดเพิ่ม" ไม่หาย) — แก้ตามผลตรวจซ้ำ 12/12/2569
 */
export function listingIsOut(
  l: Pick<ListingJson, 'id' | 'mapping_status' | 'last_error'>,
  filter: ListingFilter,
  pinned: ReadonlySet<string>,
  confirmed: ReadonlySet<string>,
): boolean {
  return pinned.has(l.id) && !confirmed.has(l.id) && !listingInFilter(l, filter)
}

/** จำนวนแถวที่แสดงและยังอยู่ในตัวกรอง (สำหรับ "แสดง X จาก Y" และปุ่ม "โหลดเพิ่ม") */
export function shownInFilterCount(
  rows: readonly Pick<ListingJson, 'id' | 'mapping_status' | 'last_error'>[],
  filter: ListingFilter,
  pinned: ReadonlySet<string>,
  confirmed: ReadonlySet<string>,
): number {
  let n = 0
  for (const r of rows) {
    if (!listingIsOut(r, filter, pinned, confirmed)) n++
  }
  return n
}

/**
 * ตำแหน่งเริ่มของ "โหลดเพิ่ม" = จำนวนแถวที่มาจากเซิร์ฟเวอร์และไม่ได้เพิ่งกดทำอะไร
 * (แถวที่เพิ่งกดอาจย้ายตำแหน่งในรายการของเซิร์ฟเวอร์ / หลุดตัวกรองไปแล้ว ทำให้แถวถัดไปเลื่อนขึ้นมา)
 * → อาจได้แถวซ้ำ (ตัดทิ้งตอนรวม) แต่ไม่ข้ามแถว
 */
export function loadMoreOffset(rows: readonly Pick<ListingJson, 'id'>[], pinned: ReadonlySet<string>): number {
  let n = 0
  for (const r of rows) {
    if (!pinned.has(r.id)) n++
  }
  return n
}

/**
 * ตัวกรอง "ส่งไม่สำเร็จ" บนฐานที่ยังไม่รัน fix-32: เซิร์ฟเวอร์ส่งรายการที่ไม่ได้จับคู่แล้วแต่ข้อความเก่าค้างมาด้วย
 * → การ์ดไม่โชว์ "ส่งไม่สำเร็จ" (ไม่ได้ส่งสต๊อกแล้ว) แต่บอกว่าทำไมรายการนี้อยู่ในตัวกรองนี้
 */
export function staleErrorNote(l: Pick<ListingJson, 'mapping_status' | 'last_error'>, filter: ListingFilter): string | null {
  if (filter !== 'errors' || !l.last_error || l.mapping_status === 'mapped') return null
  return 'ข้อความส่งไม่สำเร็จเก่าจากตอนที่ยังจับคู่อยู่ — ตอนนี้รายการนี้ไม่ได้จับคู่ ระบบไม่ส่งสต๊อกรายการนี้แล้ว ไม่ต้องแก้'
}

const STATUS_FILTER_LABEL: Record<MappingStatus, string> = {
  mapped: 'จับคู่แล้ว',
  unmapped: 'ยังไม่จับคู่',
  conflict: 'SKU ซ้ำ',
  ignored: 'ไม่ซิงก์',
  gone: 'หายจากแพลตฟอร์ม',
}

/** แถวที่หลุดตัวกรองแล้ว (ยังแสดงไว้เพราะเพิ่งกดทำ) — บอกว่าย้ายไปไหน */
export function leftFilterNote(l: Pick<ListingJson, 'mapping_status' | 'last_error'>, filter: ListingFilter): string | null {
  if (listingInFilter(l, filter)) return null
  return `รายการนี้ย้ายไปอยู่ในตัวกรอง "${STATUS_FILTER_LABEL[l.mapping_status] ?? l.mapping_status}" แล้ว — จะหายจากหน้านี้เมื่อเปลี่ยนตัวกรองหรือโหลดหน้าใหม่`
}

// ---------------------------------------------------------------------------
// ข้อความบนการ์ด
// ---------------------------------------------------------------------------

/** รายการที่แอดมิน "ยกเลิกจับคู่" ไว้เอง (ฐานที่รัน fix-32) — ระบบจะไม่จับคู่อัตโนมัติให้อีก */
export function isKeptUnmapped(l: Pick<ListingJson, 'mapping_status' | 'match_source'>): boolean {
  return l.mapping_status === 'unmapped' && l.match_source === 'manual'
}

/** ป้ายต่อท้าย SKU บนแพลตฟอร์ม (null = ไม่แสดง) */
export function matchSourceText(l: Pick<ListingJson, 'mapping_status' | 'match_source'>): string | null {
  if (!l.match_source) return null
  if (isKeptUnmapped(l)) return 'ยกเลิกจับคู่เอง (ไม่จับคู่อัตโนมัติ)'
  if (l.mapping_status === 'ignored') return 'ตั้งเอง'
  return l.match_source === 'auto' ? 'จับคู่อัตโนมัติ' : 'เลือกเอง'
}

/** ข้อความหลังกด "ยกเลิกจับคู่" — ฐานเดิม (ยังไม่รัน fix-32) ระบบอาจจับคู่กลับให้อีก ต้องบอกตรงๆ */
export function unmapDoneText(l: Pick<ListingJson, 'mapping_status' | 'match_source'>): string {
  if (isKeptUnmapped(l)) return 'ยกเลิกการจับคู่แล้ว — ระบบจะไม่จับคู่อัตโนมัติให้รายการนี้อีก (กด "เลือกสินค้า" เมื่อต้องการจับคู่)'
  return 'ยกเลิกการจับคู่แล้ว — ถ้า SKU ยังตรงกับสินค้าในแอป ระบบอาจจับคู่ให้อีกเมื่อกด "จับคู่อัตโนมัติ" หรือ "ดึงรายการ" ถ้าไม่ใช่สินค้าเดียวกันให้กด "ไม่ซิงก์"'
}

/** ข้อความในกล่อง "สินค้าในแอป" ของรายการ "SKU ซ้ำ" ตามสาเหตุ (R2-L18) */
export function conflictText(l: Pick<ListingJson, 'conflict_reason' | 'conflict_other'>): string {
  const other = l.conflict_other ? ` "${l.conflict_other}"` : ''
  switch (l.conflict_reason) {
    case 'platform_dup':
      return `SKU นี้ซ้ำกับรายการอื่นบนช่องทางนี้${other} — ระบบเลือกให้เองไม่ได้ เลือกสินค้าให้แต่ละรายการเอง (สินค้า 1 ตัวจับคู่ได้ 1 รายการต่อช่องทาง) หรือกด "ไม่ซิงก์" รายการที่ไม่ใช้`
    case 'stand_in':
      return `รายการนี้มาจากไฟล์ CSV และซ้ำกับรายการบนแพลตฟอร์ม${other} ที่ตั้ง "ไม่ซิงก์" ไว้ — เลือกสินค้าเอง หรือกด "ไม่ซิงก์" รายการนี้ด้วย`
    case 'multi_product':
      return 'SKU นี้ตรงกับสินค้าในแอปมากกว่า 1 ตัว — เลือกเองว่าคือตัวไหน'
    case 'product_taken':
      return `สินค้าในแอปที่ SKU ตรงกันจับคู่กับรายการ${other || 'อื่น'} ของช่องทางนี้อยู่แล้ว — ถ้าเป็นสินค้าเดียวกัน ให้ยกเลิกจับคู่รายการนั้นก่อน หรือเลือกสินค้าอื่นให้รายการนี้`
    case null:
      return 'สาเหตุที่ SKU ซ้ำหายไปแล้ว — กด "จับคู่อัตโนมัติด้วย SKU" เพื่อตรวจใหม่ หรือเลือกสินค้าเอง'
    default:
      // ฐานที่ยังไม่รัน fix-32 (ไม่มีคีย์สาเหตุ) — บอกสาเหตุที่เป็นไปได้ทั้งหมด
      return 'SKU นี้ซ้ำกับรายการอื่นบนช่องทางนี้ หรือสินค้าในแอปที่ SKU ตรงกันจับคู่กับรายการอื่นไปแล้ว — เลือกสินค้าเอง (สินค้า 1 ตัวจับคู่ได้ 1 รายการต่อช่องทาง) หรือกด "ไม่ซิงก์" รายการที่ไม่ใช้'
  }
}

/** ข้อความในกล่อง "สินค้าในแอป" เมื่อยังไม่ได้จับคู่ */
export function unmappedText(l: Pick<ListingJson, 'mapping_status' | 'match_source' | 'conflict_reason' | 'conflict_other'>): string {
  if (l.mapping_status === 'conflict') return conflictText(l)
  if (l.mapping_status === 'ignored') return 'ไม่ซิงก์รายการนี้ (ไม่ส่งสต๊อก ออเดอร์ที่มีรายการนี้จะรอจับคู่)'
  if (l.mapping_status === 'gone') return 'รายการนี้ไม่มีบนแพลตฟอร์มแล้ว'
  if (isKeptUnmapped(l)) return 'ยกเลิกการจับคู่ไว้ — ระบบจะไม่จับคู่อัตโนมัติให้รายการนี้ กด "เลือกสินค้า" เมื่อต้องการจับคู่ หรือ "ไม่ซิงก์" ถ้าไม่ขายรายการนี้'
  return 'ยังไม่ได้เลือกสินค้าในแอป'
}

// ---------------------------------------------------------------------------
// ช่อง "จะส่ง" (R2-L21) — ตรงกับเงื่อนไขของ integration_enqueue (supabase-fix-03)
// ---------------------------------------------------------------------------
export type PushViewKind = 'none' | 'push' | 'manual' | 'off'
export interface PushView {
  kind: PushViewKind      // none = ยังไม่จับคู่ / push = ระบบส่งให้ / manual = ต้องตั้งเองบนแพลตฟอร์ม / off = ปิดส่งอยู่
  label: string           // หัวช่อง
  qty: number | null      // ตัวเลขในช่อง (null = "-")
  note: string | null     // คำอธิบายใต้ตัวเลข
}

export function listingPushView(
  l: Pick<ListingJson, 'mapping_status' | 'product' | 'push_qty' | 'push_enabled' | 'external_sku_id'>,
  channel: Pick<ChannelJson, 'options' | 'db_capabilities'>,
  appCanPush: boolean,
  platformName: string,
): PushView {
  if (l.mapping_status !== 'mapped' || !l.product || l.push_qty === null) {
    return { kind: 'none', label: 'จะส่ง', qty: null, note: null }
  }
  if (!appCanPush || channel.db_capabilities?.push_stock === false) {
    return {
      kind: 'manual', label: 'ตั้งเอง', qty: l.push_qty,
      note: `ระบบยังส่งสต๊อกไป ${platformName} เองไม่ได้ — ตั้งจำนวนนี้บนแพลตฟอร์มเอง หรือใช้ "ส่งออก CSV สต๊อก" (แท็บตั้งค่า)`,
    }
  }
  if (l.external_sku_id.startsWith('sku:')) {
    return {
      kind: 'manual', label: 'ตั้งเอง', qty: l.push_qty,
      note: 'รายการนี้มาจากไฟล์ CSV (ไม่มีรหัสบนแพลตฟอร์ม) — ระบบส่งสต๊อกให้ไม่ได้ ตั้งจำนวนนี้บนแพลตฟอร์มเอง',
    }
  }
  if (!channel.options?.push_stock) {
    return {
      kind: 'off', label: 'ไม่ส่ง', qty: null,
      note: 'ปิด "ส่งสต๊อกไปแพลตฟอร์ม" ของช่องทางนี้อยู่ (แท็บตั้งค่า) — ระบบไม่ได้ส่งสต๊อกให้รายการนี้ ต้องแก้จำนวนบนแพลตฟอร์มเอง',
    }
  }
  if (!l.push_enabled) {
    return {
      kind: 'off', label: 'ไม่ส่ง', qty: null,
      note: 'ปิด "ส่งสต๊อกรายการนี้" อยู่ — ระบบไม่ได้ส่งสต๊อกให้รายการนี้ ต้องแก้จำนวนบนแพลตฟอร์มเอง',
    }
  }
  return { kind: 'push', label: 'จะส่ง', qty: l.push_qty, note: null }
}

// ---------------------------------------------------------------------------
// เตือนตอนเปลี่ยนสินค้าที่จับคู่ (R2-D0) — คำเตือนเท่านั้น ระบบไม่ย้ายสต๊อกให้เอง
// ---------------------------------------------------------------------------
//   แก้ตามผลตรวจซ้ำ (12/12/2569): ออเดอร์ที่ขายเกินบางส่วน — ลูกค้าได้ของใหม่ครบทุกชิ้น ต้องจ่ายออกของใหม่ = ชิ้นที่ตัด + ชิ้นค้างส่ง
//   และต้องกด "ไม่ต้องตัดชิ้นที่ขายเกิน" ก่อน (ชิ้นค้างส่งผูกกับสินค้าเดิม — ประมวลผลใหม่/ออเดอร์อัปเดตตอนมีของเข้าจะตัดสินค้าเดิม)
export function heldStockLines(h: HeldStock, newLabel: string): string[] {
  const refs = h.order_refs.length > 0
    ? ` (${h.order_refs.map(r => `#${r}`).join(', ')}${h.order_count > h.order_refs.length ? ' …' : ''})`
    : ''
  const owed = Math.max(h.oversold_qty, 0)
  const issue = h.held_qty + owed
  const adjust = `รับเข้า "${h.label}" ${h.held_qty} ชิ้น · จ่ายออก "${newLabel}" ${issue} ชิ้น`
  const lines = [
    `ออเดอร์ที่ตัดสต๊อกไปแล้ว ${h.order_count} รายการ${refs} ยังตัดจาก "${h.label}" ${h.held_qty} ชิ้น`
      + (owed > 0 ? ` และค้างส่ง (ขายเกิน) อีก ${owed} ชิ้น` : ''),
  ]
  if (owed > 0) {
    lines.push(
      `เปลี่ยนสินค้าแล้วมีผลกับออเดอร์ใหม่เท่านั้น — ระบบไม่ย้ายสต๊อกที่ตัดไปแล้วให้เอง ถ้าการจับคู่เดิมผิด (ของที่ขายจริงคือ "${newLabel}") ให้แก้เองตามลำดับ:`,
      `1) แท็บออเดอร์: กด "ไม่ต้องตัดชิ้นที่ขายเกิน" ที่ออเดอร์เหล่านี้ก่อน — ชิ้นค้างส่ง ${owed} ชิ้นยังผูกกับ "${h.label}"`
        + ` ถ้าไม่กด เมื่อ "${h.label}" มีของเข้าแล้วกด "ประมวลผลใหม่" หรือออเดอร์อัปเดต ระบบจะตัด "${h.label}" แทน`
        + ` (ระหว่างนี้จำนวนที่ส่ง "${h.label}" ไปทุกช่องทางถูกหักออก ${owed} ชิ้น)`,
      `2) เมนูรับ-จ่ายสต๊อก: ${adjust} (รวมชิ้นค้างส่ง ${owed} ชิ้นที่ลูกค้าได้เป็น "${newLabel}")`,
    )
  } else {
    lines.push(
      `เปลี่ยนสินค้าแล้วมีผลกับออเดอร์ใหม่เท่านั้น — ระบบไม่ย้ายสต๊อกที่ตัดไปแล้วให้เอง ถ้าการจับคู่เดิมผิด (ของที่ขายจริงคือ "${newLabel}") ให้ปรับยอดเองที่เมนูรับ-จ่ายสต๊อก`
        + ` (${adjust})`,
    )
  }
  lines.push(
    `ข้อควรรู้: ถ้าออเดอร์เหล่านี้ถูกยกเลิก/คืนของภายหลัง ระบบจะคืนสต๊อกเข้า "${h.label}" (สินค้าที่ถูกตัดจริง) — ถ้าปรับยอดไปแล้วให้ปรับกลับเอง`
      + ` · คำเตือนนี้นับทุกออเดอร์ที่ยังตัดจาก "${h.label}" รวมที่เคยปรับยอดเองไปแล้ว — ปรับแล้วไม่ต้องปรับซ้ำ`,
  )
  return lines
}
