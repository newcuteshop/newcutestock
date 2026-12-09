// ===== ร้านผังงานแต่ง: ค้นหาชื่อแขกภาษาไทย (สะกดวรรณยุกต์ผิดก็หาเจอ) =====
// กติกาเดียวกับ seat_clean / seat_norm / seat_search_words / seat_query_key ในฐานข้อมูล (supabase-fix-12-seating.sql)
// ต้นแบบอ้างอิง: tools/norm_vectors.py ของงานออกแบบ ; ชุดทดสอบร่วม tools/db-tests/tests/lib/seat-norm-vectors.json
// (ทั้งฝั่ง SQL และไฟล์นี้ต้องผ่านทุกตัวอย่าง — tools/seat-tests/core.test.mjs)
// ไฟล์นี้ไม่มี import เลย (Node โหลดตรงในชุดทดสอบได้)
//
// ลำดับคำทางเลือกเรียงยาวก่อนสั้น ให้ Postgres (เลือกยาวสุด) กับ JavaScript (เลือกตัวแรก) ได้ผลเหมือนกัน

const TITLE_RE = /^(นางสาว|นาง|นาย|น\.ส\.|นส\.|คุณ|ดร\.|ด\.ช\.|ด\.ญ\.|เด็กชาย|เด็กหญิง|mrs\.?|mr\.?|ms\.?|miss|dr\.?)\s*/
const SUFFIX_RE = /\s*(และครอบครัว|ครอบครัว|และคณะ|และแฟน|\+\s*\d+|\(\s*\d+\s*\))\s*$/
const KIN_RE = /^(พี่|น้อง|ลุง|ป้า|น้า|ยาย|ปู่|ย่า|ครู|อาจารย์|หมอ|เฮีย|เจ๊)\s*/
// วรรณยุกต์/ไม้ไต่คู้/การันต์ (U+0E47..U+0E4C) ตัดทิ้ง ; อักขระที่ไม่ใช่ 0-9 a-z หรือไทย (U+0E01..U+0E5B) ตัดทิ้ง
const TONE_RE = /[็-์]/g
const NON_WORD_RE = /[^0-9a-zก-๛]/g
// ช่องว่างทุกแบบ (ชุดเดียวกับ product_clean_text ในฐานข้อมูล) → เว้นวรรคธรรมดา ก่อนตัดคำ — ไม่พึ่ง \s เพราะ JS กับ Postgres นับไม่เหมือนกัน
// (เช่น U+00A0 จากการคัดลอกเว็บ/Word: JS นับเป็นช่องว่าง Postgres ไม่นับ ; U+0085 กลับกัน)
const SPACE_RE = /[\u0009-\u000d\u0020\u0085\u00a0\u1680\u180e\u2000-\u200f\u2028-\u202f\u205f-\u2064\u3000\ufeff]+/g

/** ตัดคำนำหน้า (นาย/นางสาว/คุณ/Mr. …) และคำท้าย (และครอบครัว/+3/(2) …) — คืนตัวพิมพ์เล็ก ไม่มีช่องว่างหัวท้าย */
export function seatClean(p: string | null | undefined): string {
  let t = String(p ?? '').replace(SPACE_RE, ' ').trim().toLowerCase()
  t = t.replace(TITLE_RE, '')
  t = t.replace(SUFFIX_RE, '')
  t = t.replace(SUFFIX_RE, '')
  return t.trim()
}

/** ทำให้เทียบกันได้: ตัวพิมพ์เล็ก ตัดวรรณยุกต์ ตัดเว้นวรรค/เครื่องหมาย ("นุ้น" = "นุ่น" = "นุน") */
export function seatNorm(s: string | null | undefined): string {
  return String(s ?? '').toLowerCase().replace(TONE_RE, '').replace(NON_WORD_RE, '')
}

/** คำค้นของแขกหนึ่งกลุ่ม (ชื่อ, ชื่อเล่น, ชื่อคนในกลุ่ม) — ไม่ซ้ำ ยาว ≥ 2 ตัว สูงสุด 40 คำ เรียงตามลำดับที่พบ */
export function seatSearchWords(name: string | null | undefined, nickname?: string | null, members?: string | null): string[] {
  const out: string[] = []
  const seen = new Set<string>()
  const add = (w: string) => {
    if (w.length >= 2 && !seen.has(w)) {
      seen.add(w)
      out.push(w)
    }
  }
  const parts = [String(name ?? ''), String(nickname ?? '')].concat(String(members ?? '').split(/[,;\n]+/))
  for (const p of parts) {
    const t = seatClean(p)
    if (t === '') continue
    add(seatNorm(t))
    for (const w of t.split(/\s+/)) add(seatNorm(w))
    add(seatNorm(t.replace(KIN_RE, '')))
  }
  return out.slice(0, 40)
}

/** คำค้นที่แขกพิมพ์ → คีย์ค้นหา (สั้นกว่า 2 ตัว = สั้นเกินไป) */
export function seatQueryKey(q: string | null | undefined): string {
  return seatNorm(seatClean(q))
}

/** ระดับความตรง: 1 = ตรงทั้งคำ · 2 = ขึ้นต้นด้วย · 3 = มีอยู่ในคำ (คีย์ ≥ 3 ตัว) · 0 = ไม่ตรง */
export function matchTier(words: readonly string[], key: string): 0 | 1 | 2 | 3 {
  if (!key || key.length < 2) return 0
  if (words.includes(key)) return 1
  if (words.some(w => w.startsWith(key))) return 2
  if (key.length >= 3 && words.some(w => w.includes(key))) return 3
  return 0
}

/** ตัวเรียงชื่อไทย ก–ฮ */
export const thaiCollator = new Intl.Collator('th')

/**
 * ค้นหาแขก (ฝั่งพนักงาน — ไม่จำกัดจำนวน): คืนทุกแถวที่ตรง เรียงระดับ 1 → 3 แล้วเรียงชื่อ ก–ฮ
 * getWords = คำค้นของแถว (เช่น seatSearchWords(p.name, p.nickname, p.members)) ; getName = ชื่อที่ใช้เรียง (ค่าเริ่มต้น row.name)
 * คำค้นสั้นกว่า 2 ตัว → []
 */
export function searchParties<T>(
  rows: readonly T[],
  getWords: (row: T) => readonly string[],
  q: string,
  getName?: (row: T) => string,
): { tier: 1 | 2 | 3; row: T }[] {
  const key = seatQueryKey(q)
  if (key.length < 2) return []
  const nameOf = getName ?? ((row: T) => {
    const n = (row as { name?: unknown }).name
    return typeof n === 'string' ? n : ''
  })
  const out: { tier: 1 | 2 | 3; row: T; name: string }[] = []
  for (const row of rows) {
    const tier = matchTier(getWords(row), key)
    if (tier !== 0) out.push({ tier, row, name: nameOf(row) })
  }
  out.sort((a, b) => a.tier - b.tier || thaiCollator.compare(a.name, b.name))
  return out.map(({ tier, row }) => ({ tier, row }))
}

/** ลำดับฝ่ายในไฟล์รายชื่อของบ่าวสาว: คอลัมน์เจ้าบ่าว → คอลัมน์เจ้าสาว → ทั้งสองฝ่าย */
const FILE_SIDE: Record<string, number> = { groom: 0, bride: 1, both: 2 }

/** เรียงตามไฟล์รายชื่อ (09/12/2569 บอส "ชื่อแขกให้เรียงตามไฟล์นี้ อย่าสลับเด็ดขาด"):
 *  ฝ่ายเจ้าบ่าวก่อน แล้วฝ่ายเจ้าสาว — ในแต่ละฝ่ายตามลำดับแถวในไฟล์ (= เวลาที่เพิ่ม: ตอนนำเข้าเว้น 1 มิลลิวินาทีต่อแถวตามลำดับไฟล์)
 *  แขกที่เพิ่มทีหลัง (ทีมงาน/หน้างาน/ลงชื่อเอง) ต่อท้ายฝ่ายของตัวเองตามเวลาที่เพิ่ม ; เวลาเท่ากัน = id (ผลเดิมทุกครั้ง) */
export function byFileOrder(
  a: { id: string; side: string; created_at: string },
  b: { id: string; side: string; created_at: string },
): number {
  return (FILE_SIDE[a.side] ?? 3) - (FILE_SIDE[b.side] ?? 3)
    || (a.created_at < b.created_at ? -1 : a.created_at > b.created_at ? 1 : 0)
    || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0)
}

/** ตำแหน่งของแขกในรายชื่อทั้งหมดตามไฟล์ (byFileOrder) — ใช้บอก "รายการนี้อยู่ตรงไหนของทั้งหมด" ในรายการชื่อซ้ำ */
export interface FilePos {
  /** ลำดับที่ในรายชื่อทั้งหมด (เริ่ม 1) */
  n: number
  total: number
  /** ลำดับที่ในฝ่ายของตัวเอง (เริ่ม 1) */
  sideN: number
  sideTotal: number
  /** คนก่อนหน้า/ถัดไปในฝ่ายเดียวกัน (ไม่ข้ามฝ่าย) — ไม่มี = null */
  prev: { id: string; name: string } | null
  next: { id: string; name: string } | null
}

/** 09/12/2569 บอส "ชื่อที่ซ้ำ… ต้องกดเข้าไปดูได้ว่าชื่ออยู่ตรงส่วนไหนของทั้งหมด" — เรียงสำเนาเอง (ไม่แก้ลำดับของผู้เรียก) */
export function filePositions<T extends { id: string; side: string; created_at: string; name: string }>(
  rows: readonly T[],
): Map<string, FilePos> {
  const sorted = rows.slice().sort(byFileOrder)
  const sideTotal = new Map<string, number>()
  for (const r of sorted) sideTotal.set(r.side, (sideTotal.get(r.side) ?? 0) + 1)
  const out = new Map<string, FilePos>()
  let sideN = 0
  for (let i = 0; i < sorted.length; i++) {
    const r = sorted[i]
    const before = i > 0 ? sorted[i - 1] : undefined
    const after = i + 1 < sorted.length ? sorted[i + 1] : undefined
    sideN = before && before.side === r.side ? sideN + 1 : 1
    out.set(r.id, {
      n: i + 1,
      total: sorted.length,
      sideN,
      sideTotal: sideTotal.get(r.side) ?? 0,
      prev: before && before.side === r.side ? { id: before.id, name: before.name } : null,
      next: after && after.side === r.side ? { id: after.id, name: after.name } : null,
    })
  }
  return out
}

/** ชื่อสำหรับตรวจ "ชื่อซ้ำทุกตัวอักษร": ตัดช่องว่างหัวท้าย + ช่องว่างซ้อนนับเป็นช่องเดียว (ไม่ตัดคำนำหน้า/วรรณยุกต์ ต่างกันตัวเดียว = ไม่ซ้ำ) */
export function exactNameKey(name: string | null | undefined): string {
  return String(name ?? '').replace(/\s+/g, ' ').trim()
}

/** แขกที่ชื่อตรงกับแขกคนอื่นในรายการทุกตัวอักษร → id → จำนวนรายการที่ใช้ชื่อนี้ (≥ 2) ; ชื่อไม่ซ้ำ = ไม่อยู่ใน Map */
export function dupNameCounts(rows: readonly { id: string; name: string }[]): Map<string, number> {
  const byKey = new Map<string, string[]>()
  for (const r of rows) {
    const k = exactNameKey(r.name)
    if (!k) continue
    const ids = byKey.get(k)
    if (ids) ids.push(r.id)
    else byKey.set(k, [r.id])
  }
  const out = new Map<string, number>()
  byKey.forEach(ids => {
    if (ids.length > 1) for (const id of ids) out.set(id, ids.length)
  })
  return out
}

/** แขกที่ชื่อซ้ำทุกตัวอักษร → id → ทุกรายการที่ใช้ชื่อนี้ (รวมตัวเอง เรียงตามลำดับเดิม, ≥ 2) — ใช้เปิดดู/แก้รายการที่ซ้ำกัน (08/12/2569) */
export function dupNameGroups<T extends { id: string; name: string }>(rows: readonly T[]): Map<string, readonly T[]> {
  const byKey = new Map<string, T[]>()
  for (const r of rows) {
    const k = exactNameKey(r.name)
    if (!k) continue
    const list = byKey.get(k)
    if (list) list.push(r)
    else byKey.set(k, [r])
  }
  const out = new Map<string, readonly T[]>()
  byKey.forEach(list => {
    if (list.length > 1) for (const r of list) out.set(r.id, list)
  })
  return out
}
