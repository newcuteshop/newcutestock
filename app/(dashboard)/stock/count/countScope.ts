// ===== ขอบเขตของรอบตรวจนับ (นับเฉพาะหมวด / ทุกหมวด) + จำหมวดของรอบไว้ในเครื่อง — 12/12/2569 ผลตรวจ R2-L16 =====
// stock_counts.category_id อ้างหมวดแบบ on delete set null (supabase-fix-04-pos.sql) → ลบหมวดแล้ว รอบนับที่นับหมวดนั้น
//   (ทั้งที่กำลังนับและที่ปรับยอด/ยกเลิกแล้ว) มี category_id = null เหมือนรอบ "ทุกหมวดหมู่" — ฐานข้อมูลไม่เหลือร่องรอยว่าเคยนับหมวดไหน
//   เดิม: หัวรอบ/ประวัติขึ้น "ทุกหมวดหมู่" (ข้อความ "หมวดที่ถูกลบไปแล้ว" ไม่มีทางขึ้น) และแท็บ "ยังไม่นับ" กลายเป็นสินค้าทั้งร้าน
//   คนนับเห็นรายการยาวขึ้นกลางรอบ เข้าใจว่ายังนับไม่ครบ / สแกนหมวดอื่นเข้ารอบนี้
// แก้ฝั่งแอปเท่านั้น (ไม่แตะฐานข้อมูล ไม่เปลี่ยนข้อมูลเดิม):
//   - เครื่องที่เคยเห็นรอบนับพร้อมชื่อหมวด (หน้ารายการตรวจนับ / หน้ารอบนับ) จำ "รอบ → หมวด" ไว้ใน localStorage
//   - ภายหลังรอบนั้นไม่มีหมวด แต่เครื่องจำได้ว่าเคยมี = หมวดถูกลบ (category_id ของรอบนับไม่มีทางอื่นที่จะกลายเป็น null)
//     → "หมวด <ชื่อเดิม> (ถูกลบไปแล้ว)" และแท็บ "ยังไม่นับ" ไม่แสดงสินค้าทั้งร้าน (ดู pendingScopeOf ด้านล่าง)
//   - เครื่องที่ไม่เคยเห็นรอบนั้นตอนหมวดยังอยู่ ยังแยกไม่ออก (แสดง "ทุกหมวดหมู่" เหมือนเดิม) — ถ้าจะให้ทุกเครื่องรู้
//     ต้องเก็บชื่อหมวดไว้ในตารางรอบนับ (แก้ฐานข้อมูล — ไม่ได้ทำในรอบนี้)
// ไฟล์นี้ไม่มี import (ชุดทดสอบโหลดตรง) · ฟังก์ชันอ่าน/เขียน localStorage ทำงานเฉพาะฝั่งเบราว์เซอร์ (ห่อ try ทุกจุด)

/** หัวรอบนับที่ใช้หาขอบเขต (แถวในหน้ารายการ / meta ของหน้ารอบนับ) */
export interface CountScopeSource {
  id: string
  category_id: string | null
  category_name: string | null
}

/** หมวดของรอบนับที่เครื่องนี้จำไว้: c = รหัสหมวด · n = ชื่อหมวด · t = เวลาที่จำ (ms) */
export interface ScopeMemo {
  c: string
  n: string
  t: number
}

/** รหัสรอบนับ → หมวดที่จำไว้ */
export type ScopeMemos = Record<string, ScopeMemo>

export type CountScope =
  | { kind: 'all' }
  | { kind: 'category'; id: string; name: string }
  | { kind: 'deleted'; id: string; name: string | null } // id = รหัสหมวดเดิม (สินค้าที่หน้าโหลดไว้ก่อนลบยังอ้างรหัสนี้)

export const COUNT_SCOPE_KEY = 'newcute-count-scopes'
export const COUNT_SCOPE_MAX = 300 // จำล่าสุดไม่เกินเท่านี้รอบ (~45 KB) — เก่ากว่านั้นทิ้ง
const MAX_NAME = 200
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/** ขอบเขตของรอบนับ — memo = หมวดที่เครื่องนี้จำไว้ของรอบนี้ (ไม่มี = ไม่รู้) */
export function resolveCountScope(categoryId: string | null, categoryName: string | null, memo?: ScopeMemo | null): CountScope {
  if (categoryId) {
    if (categoryName) return { kind: 'category', id: categoryId, name: categoryName }
    // มีรหัสหมวดแต่หาชื่อไม่เจอ (หมวดเพิ่งถูกลบระหว่างโหลด) — ชื่อจากที่จำไว้ถ้าเป็นหมวดเดียวกัน
    return { kind: 'deleted', id: categoryId, name: memo && memo.c === categoryId ? memo.n : null }
  }
  if (memo) return { kind: 'deleted', id: memo.c, name: memo.n }
  return { kind: 'all' }
}

export function countScopeText(scope: CountScope): string {
  if (scope.kind === 'all') return 'ทุกหมวดหมู่'
  if (scope.kind === 'category') return `หมวด ${scope.name}`
  return scope.name ? `หมวด ${scope.name} (ถูกลบไปแล้ว)` : 'หมวดที่ถูกลบไปแล้ว'
}

// ===== รายการ "ยังไม่นับ" ตามขอบเขตของรอบ — 12/12/2569 (แก้ตามผลรีวิว R2-L16) =====
// รอบที่หมวดถูกลบ (scope 'deleted') มีได้ 2 แบบ ดูจากสินค้าที่หน้านี้โหลดมา:
//   - ยังมีสินค้าอ้างรหัสหมวดเดิม (หน้าเปิดไว้ก่อนลบ) → กรองตามรหัสเดิม = รายการที่เหลือของหมวดนั้นจริง
//   - ไม่มีสินค้าอ้างรหัสเดิมแล้ว (เปิดหน้าหลังลบ — สินค้าของหมวดเดิมถูกตั้งเป็น "ไม่มีหมวดหมู่" ตาม FK on delete set null)
//     เดิม (รอบแรกของการแก้) กรองด้วยรหัสเดิมต่อ → รายการว่างเสมอ และค้นหาชื่อแล้วแตะนับไม่ได้ (เหลือแค่สแกน/พิมพ์รหัสตรง)
//     → แสดงสินค้าที่ไม่มีหมวดหมู่ (ที่อยู่ของสินค้าหมวดเดิม) และตอนค้นหา ค้นจากสินค้าทุกหมวด (เผื่อย้ายไปหมวดใหม่แล้ว)
export type PendingScope =
  | { kind: 'all' } // รอบทุกหมวด
  | { kind: 'category'; id: string } // หมวดเดียว (รวมรอบที่หมวดถูกลบแต่สินค้าในหน้ายังอ้างรหัสเดิม)
  | { kind: 'uncategorized' } // หมวดถูกลบ + สินค้าในหน้าไม่มีรหัสเดิมแล้ว

function sameId(a: string | null | undefined, b: string | null | undefined): boolean {
  return typeof a === 'string' && typeof b === 'string' && a !== '' && a.toLowerCase() === b.toLowerCase()
}

/** ขอบเขตของรายการ "ยังไม่นับ" — kind/id มาจาก CountScope (id = รหัสหมวด ; รอบทุกหมวด = null) */
export function pendingScopeOf(
  kind: CountScope['kind'],
  id: string | null,
  products: readonly { category_id: string | null }[],
): PendingScope {
  if (kind === 'all' || !id) return { kind: 'all' }
  if (kind === 'category') return { kind: 'category', id }
  return products.some(p => sameId(p.category_id, id)) ? { kind: 'category', id } : { kind: 'uncategorized' }
}

/** สินค้าที่มีหมวด categoryId อยู่ในรายการ "ยังไม่นับ" ไหม — searching = กำลังค้นหาในแท็บนั้น */
export function inPendingScope(ps: PendingScope, categoryId: string | null, searching: boolean): boolean {
  if (ps.kind === 'all') return true
  if (ps.kind === 'category') return sameId(categoryId, ps.id)
  return searching || !categoryId
}

/** อ่านค่าที่เก็บไว้ (ข้อความ JSON) — เสีย/ผิดรูปแบบ = ข้ามเฉพาะรายการนั้น */
export function parseScopeMemos(raw: string | null | undefined): ScopeMemos {
  const out: ScopeMemos = {}
  if (typeof raw !== 'string' || raw === '') return out
  let data: unknown
  try {
    data = JSON.parse(raw)
  } catch {
    return out
  }
  if (!data || typeof data !== 'object' || Array.isArray(data)) return out
  const obj = data as Record<string, unknown>
  Object.keys(obj).forEach(key => {
    // รหัสรอบต้องเป็น uuid (กันชื่อพิเศษอย่าง __proto__)
    if (!UUID_RE.test(key)) return
    const v = obj[key]
    if (!v || typeof v !== 'object') return
    const m = v as Record<string, unknown>
    if (typeof m.c !== 'string' || !UUID_RE.test(m.c)) return
    if (typeof m.n !== 'string' || m.n.trim() === '' || m.n.length > MAX_NAME) return
    if (typeof m.t !== 'number' || !Number.isFinite(m.t)) return
    out[key.toLowerCase()] = { c: m.c.toLowerCase(), n: m.n, t: m.t }
  })
  return out
}

/** หมวดที่จำไว้ของรอบนี้ ; ไม่มี = null */
export function memoFor(memos: ScopeMemos | null | undefined, countId: string): ScopeMemo | null {
  if (!memos) return null
  const key = String(countId).toLowerCase()
  return Object.prototype.hasOwnProperty.call(memos, key) ? memos[key] : null
}

/**
 * จำหมวดของรอบนับที่เห็นพร้อมชื่อหมวด (ไม่แก้ของเดิมที่ส่งมา — คืนชุดใหม่)
 * รอบที่ตอนนี้ไม่มีหมวด ไม่ลบของที่จำไว้ (นั่นคือหลักฐานว่าหมวดถูกลบ) · เกิน max → ทิ้งที่จำไว้นานที่สุด
 */
export function rememberScopes(
  memos: ScopeMemos,
  rows: readonly CountScopeSource[],
  now: number,
  max: number = COUNT_SCOPE_MAX,
): { memos: ScopeMemos; changed: boolean } {
  const next: ScopeMemos = {}
  Object.keys(memos).forEach(k => { next[k] = memos[k] })
  let changed = false
  rows.forEach(r => {
    if (!r || typeof r.id !== 'string' || !UUID_RE.test(r.id)) return
    const c = typeof r.category_id === 'string' ? r.category_id.toLowerCase() : ''
    const n = typeof r.category_name === 'string' ? r.category_name : ''
    if (!UUID_RE.test(c) || n.trim() === '' || n.length > MAX_NAME) return
    const key = r.id.toLowerCase()
    const old = memoFor(next, key)
    if (old && old.c === c && old.n === n) return
    next[key] = { c, n, t: now }
    changed = true
  })
  const keys = Object.keys(next)
  if (keys.length > max) {
    // เรียงเก่า → ใหม่ แล้วทิ้งส่วนเกินจากด้านเก่า
    keys.sort((a, b) => next[a].t - next[b].t || (a < b ? -1 : a > b ? 1 : 0))
    keys.slice(0, keys.length - max).forEach(k => { delete next[k] })
    changed = true
  }
  return { memos: next, changed }
}

/** อ่านหมวดที่จำไว้จากเครื่องนี้ (ฝั่งเบราว์เซอร์ · อ่านไม่ได้ = ว่าง) */
export function readScopeMemos(): ScopeMemos {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return {}
    return parseScopeMemos(window.localStorage.getItem(COUNT_SCOPE_KEY))
  } catch {
    return {}
  }
}

/** จำหมวดของรอบนับที่เห็นตอนนี้ แล้วคืนชุดที่จำไว้ทั้งหมด (เขียนไม่ได้ = ยังคืนชุดในหน่วยความจำให้ใช้ต่อได้) */
export function saveScopeMemos(rows: readonly CountScopeSource[]): ScopeMemos {
  const { memos, changed } = rememberScopes(readScopeMemos(), rows, Date.now())
  if (changed) {
    try {
      window.localStorage.setItem(COUNT_SCOPE_KEY, JSON.stringify(memos))
    } catch {
      // เต็ม/ถูกบล็อก → ไม่จำ (หน้ายังแสดงตามข้อมูลจากเซิร์ฟเวอร์เหมือนเดิม)
    }
  }
  return memos
}
