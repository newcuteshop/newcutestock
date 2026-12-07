// ===== ร้านผังงานแต่ง: "โต๊ะในไฟล์ A21" ในหมายเหตุของแขก (นำเข้าจากไฟล์รายชื่อ) → เสนอให้ติ๊กแขกลงโต๊ะ A21 =====
// หมายเหตุตัวอย่าง: "ความสำคัญ A · โต๊ะในไฟล์ A21" · "เชิญแล้ว รอตอบ · โต๊ะในไฟล์ l19"
// รหัส = คำเดียวหลัง "โต๊ะในไฟล์" (ตัดที่ช่องว่าง / · , ; วงเล็บ) — เทียบกับรหัสโต๊ะแบบไม่สนตัวพิมพ์ใหญ่เล็ก ทั้งคำเท่านั้น (A2 ≠ A21)
// ไฟล์นี้ไม่มี import เลย (Node โหลดตรงในชุดทดสอบได้ — tools/seat-tests/filecode.test.mjs)

const FILE_TABLE_RE = /โต๊ะในไฟล์\s*[:：]?\s*([^\s·•,;:()[\]{}"'“”]+)/g

/** รหัสโต๊ะ (ตัวพิมพ์เล็ก ไม่มีช่องว่าง) สำหรับเทียบ — ว่าง = '' */
export function fileCodeKey(code: string | null | undefined): string {
  return String(code ?? '').replace(/\s+/g, '').toLowerCase()
}

/** รหัสโต๊ะทุกตัวที่หมายเหตุระบุ "โต๊ะในไฟล์ X" (ตามลำดับที่พบ ไม่ซ้ำ ตัวพิมพ์ตามต้นฉบับ) */
export function fileTableCodes(note: string | null | undefined): string[] {
  const out: string[] = []
  const seen = new Set<string>()
  const text = String(note ?? '')
  if (!text.includes('โต๊ะในไฟล์')) return out
  FILE_TABLE_RE.lastIndex = 0
  let m: RegExpExecArray | null
  while ((m = FILE_TABLE_RE.exec(text)) !== null) {
    const raw = m[1].replace(/[.。]+$/, '')
    const key = fileCodeKey(raw)
    if (key && !seen.has(key)) {
      seen.add(key)
      out.push(raw)
    }
  }
  return out
}

/** หมายเหตุระบุ "โต๊ะในไฟล์ <code>" ตรงกับรหัสโต๊ะนี้ไหม (ไม่สนตัวพิมพ์ใหญ่เล็ก ทั้งคำ) */
export function noteNamesTable(note: string | null | undefined, code: string | null | undefined): boolean {
  const want = fileCodeKey(code)
  if (!want) return false
  return fileTableCodes(note).some(c => fileCodeKey(c) === want)
}

/** แขกที่ยังไม่มีโต๊ะ และหมายเหตุระบุโต๊ะในไฟล์ = code (ไม่รวมรอตรวจ / ตอบไม่มา) — คงลำดับเดิมของ rows */
export function fileTableSuggestions<T extends { note: string | null; table_id: string | null; needs_review?: boolean; rsvp?: string }>(
  rows: readonly T[],
  code: string | null | undefined,
): T[] {
  if (!fileCodeKey(code)) return []
  return rows.filter(r => !r.table_id && !r.needs_review && r.rsvp !== 'no' && noteNamesTable(r.note, code))
}
