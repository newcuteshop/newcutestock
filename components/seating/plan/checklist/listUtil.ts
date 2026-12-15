// ===== ตัวช่วยล้วน (ไม่มี React/DOM) ที่ใช้ร่วมกันในเช็คลิสต์ / ลำดับงานวันจริง / ของที่ต้องเตรียม =====
// โหลดตรงด้วย Node ได้ (tools/seat-tests/plan-*.test.mjs) — import ตอนรันเฉพาะ contract

/** จำนวนตัวอักษรแบบ Postgres char_length (นับ code point ไม่ใช่ UTF-16) */
export function planTextLen(s: string): number {
  return Array.from(s).length
}

/** ข้อความจากช่องกรอก: ตัดหัวท้าย ; ว่าง → null */
export function planCleanText(s: string | null | undefined): string | null {
  if (typeof s !== 'string') return null
  const v = s.trim()
  return v === '' ? null : v
}

/** ตัวเลขไทย ๐-๙ → 0-9 */
export function planAsciiDigits(s: string): string {
  return s.replace(/[๐-๙]/g, d => String(d.charCodeAt(0) - 0x0e50))
}

/**
 * ย้าย id ไปไว้ก่อน/หลัง targetId (ใช้กับปุ่มเลื่อนขึ้น/ลง เมื่อมีตัวกรอง = ข้ามแถวที่ซ่อนอยู่ได้)
 * คืนลำดับใหม่ทั้งชุด (ส่งให้ wplan_reorder) ; ไม่เปลี่ยน / หาไม่เจอ → null
 */
export function planMoveIds(
  ids: readonly string[],
  id: string,
  targetId: string,
  where: 'before' | 'after',
): string[] | null {
  if (id === targetId) return null
  const from = ids.indexOf(id)
  if (from < 0 || ids.indexOf(targetId) < 0) return null
  const rest = ids.filter(x => x !== id)
  const t = rest.indexOf(targetId)
  const at = where === 'before' ? t : t + 1
  const out = [...rest.slice(0, at), id, ...rest.slice(at)]
  return out.every((x, i) => x === ids[i]) ? null : out
}

/** แถวข้างเคียงในรายการที่มองเห็น (ขึ้น = ก่อนหน้า, ลง = ถัดไป) ; ไม่มี → null */
export function planNeighborId(visibleIds: readonly string[], id: string, dir: 'up' | 'down'): string | null {
  const i = visibleIds.indexOf(id)
  if (i < 0) return null
  const j = dir === 'up' ? i - 1 : i + 1
  return j >= 0 && j < visibleIds.length ? visibleIds[j] : null
}

/** ลำดับใหม่เมื่อกดเลื่อนขึ้น/ลง (ทั้งขอบเขต) ; เลื่อนไม่ได้ → null */
export function planMoveStep(
  allIds: readonly string[],
  visibleIds: readonly string[],
  id: string,
  dir: 'up' | 'down',
): string[] | null {
  const target = planNeighborId(visibleIds, id, dir)
  if (!target) return null
  return planMoveIds(allIds, id, target, dir === 'up' ? 'before' : 'after')
}

/** เรียงแบบคงลำดับเดิมเมื่อเท่ากัน (Array.prototype.sort เสถียรใน ES2019+ แต่เขียนชัดไว้) */
export function planStableSort<T>(rows: readonly T[], cmp: (a: T, b: T) => number): T[] {
  return rows
    .map((row, i) => ({ row, i }))
    .sort((a, b) => cmp(a.row, b.row) || a.i - b.i)
    .map(x => x.row)
}
