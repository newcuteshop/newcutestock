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

/** คำค้นของแขกหนึ่งกลุ่ม (ชื่อ, ชื่อเล่น, ชื่อคนในกลุ่ม) — ไม่ซ้ำ ยาว ≥ 2 ตัว สูงสุด 40 คำ เรียงตามลำดับที่พบ
 *  11/12/2569 limit: ค่าเริ่มต้น 40 = เท่ากับ seat_search_words ในฐานข้อมูล (ชุดทดสอบร่วมไม่เปลี่ยน)
 *  ค้นฝั่งเครื่อง (โต๊ะลงทะเบียน/รับซอง) ส่ง Infinity → หาคนที่มาด้วยลำดับท้ายๆ ของกลุ่มใหญ่เจอ (ไม่มีดัชนีให้เปลือง) */
export function seatSearchWords(name: string | null | undefined, nickname?: string | null, members?: string | null, limit = 40): string[] {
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
  return out.slice(0, limit)
}

/** คำค้นที่แขกพิมพ์ → คีย์ค้นหา (สั้นกว่า 2 ตัว = สั้นเกินไป) */
export function seatQueryKey(q: string | null | undefined): string {
  return seatNorm(seatClean(q))
}

// 11/12/2569 ผลตรวจระบบ: สระที่พิมพ์ได้ 2 แบบแต่หน้าตาเหมือนกันบนจอ → พับเป็นแบบเดียวก่อนเทียบ
//   "เเ" (สระเอ 2 ตัว — พบบ่อยในรายชื่อที่พิมพ์มาจาก Excel) = "แ" ; "ํา" (นิคหิต + สระอา) = "ำ"
// พับตอนเทียบเท่านั้น ทั้งคำค้นและคำของแขก — seatNorm / seatQueryKey / seatSearchWords ไม่เปลี่ยน (ต้องตรงกับ seat-norm-vectors.json)
// กติกาเดียวกับ seat_fold ในฐานข้อมูล (supabase-fix-21-seating-search.sql) ; ใช้กับผลของ seatNorm (วรรณยุกต์ถูกตัดแล้ว: "ํ้า" → "ํา" → "ำ")
// เขียนเป็นรหัสอักษร เพราะบนจอหน้าตาเหมือนกันทุกตัว
const FOLD_EE_RE = /\u0e40\u0e40/g
const FOLD_AM_RE = /\u0e4d\u0e32/g

/** พับ "เเ" → "แ" และ "ํา" → "ำ" (พับซ้ำได้ผลเดิม) */
export function seatFold(s: string | null | undefined): string {
  return String(s ?? '').replace(FOLD_EE_RE, '\u0e41').replace(FOLD_AM_RE, '\u0e33')
}

/** ระดับความตรง: 1 = ตรงทั้งคำ · 2 = ขึ้นต้นด้วย · 3 = มีอยู่ในคำ (คีย์ ≥ 3 ตัว) · 0 = ไม่ตรง
 *  11/12/2569 เทียบหลังพับ "เเ"/"ํา" ทั้งคีย์และคำ (seatFold) — ความยาวคีย์นับหลังพับ เหมือน seat_pub_search */
export function matchTier(words: readonly string[], key: string): 0 | 1 | 2 | 3 {
  const k = seatFold(key)
  if (k.length < 2) return 0
  const ws = words.map(seatFold)
  if (ws.includes(k)) return 1
  if (ws.some(w => w.startsWith(k))) return 2
  if (k.length >= 3 && ws.some(w => w.includes(k))) return 3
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

/**
 * 09/12/2569 บอส: "บาร์ค้นหาตรงนี้เปลี่ยนเป็นค้นหาชื่อแขกที่นั่งอยู่ดีกว่าครับ" (หน้าต่างเลือกโต๊ะ)
 * แขกที่นั่งโต๊ะในผังแล้ว (onTable) และยังใช้ที่นั่ง (uses — ตอบไม่มา/รอตรวจ ไม่นับ เหมือนเก้าอี้ที่ระบายในผัง) ที่ชื่อตรงคำค้น
 * เรียงแบบ searchParties (ตรงทั้งคำ → ขึ้นต้น → มีอยู่ในคำ แล้ว ก–ฮ) ; คำค้นสั้นกว่า 2 ตัว = []
 */
export function searchSeated<T extends { table_id: string | null }>(
  rows: readonly T[],
  getWords: (row: T) => readonly string[],
  q: string,
  onTable: (tableId: string) => boolean,
  uses: (row: T) => boolean,
): T[] {
  if (seatQueryKey(q).length < 2) return []
  return searchParties(rows.filter(r => !!r.table_id && onTable(r.table_id) && uses(r)), getWords, q).map(x => x.row)
}

/** ลำดับฝ่ายในไฟล์รายชื่อของบ่าวสาว: คอลัมน์เจ้าบ่าว → คอลัมน์เจ้าสาว → ทั้งสองฝ่าย */
const FILE_SIDE: Record<string, number> = { groom: 0, bride: 1, both: 2 }

/** เรียงตามไฟล์รายชื่อ (09/12/2569 บอส "ชื่อแขกให้เรียงตามไฟล์นี้ อย่าสลับเด็ดขาด"):
 *  ฝ่ายเจ้าบ่าวก่อน แล้วฝ่ายเจ้าสาว — ในแต่ละฝ่ายตามลำดับแถวในไฟล์ (= เวลาที่เพิ่ม: ตอนนำเข้าเว้น 1 มิลลิวินาทีต่อแถวตามลำดับไฟล์)
 *  (12/12/2569: เว้น 1 มิลลิวินาทีนี้เริ่มจริงเมื่อรัน supabase-fix-28 — เดิม seat_import_parties ให้ทั้งไฟล์เวลาเดียวกัน = เรียงตาม id
 *   แขกที่นำเข้าไปก่อนรัน fix-28 ยังเรียงแบบเดิม — ไม่แก้ข้อมูลเดิม ; สร้างงาน "คัดลอกงานเดิม + แขก" ก็เว้นแบบเดียวกันตามลำดับของงานเดิม)
 *  แขกที่เพิ่มทีหลัง (ทีมงาน/หน้างาน/ลงชื่อเอง) ต่อท้ายฝ่ายของตัวเองตามเวลาที่เพิ่ม ; เวลาเท่ากัน = id (ผลเดิมทุกครั้ง) */
export function byFileOrder(
  a: { id: string; side: string; created_at: string },
  b: { id: string; side: string; created_at: string },
): number {
  return (FILE_SIDE[a.side] ?? 3) - (FILE_SIDE[b.side] ?? 3)
    || (a.created_at < b.created_at ? -1 : a.created_at > b.created_at ? 1 : 0)
    || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0)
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
