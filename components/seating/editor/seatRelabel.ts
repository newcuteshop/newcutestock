// ===== ตัวแก้ผัง: เตือนเมื่อเลขที่นั่งของเก้าอี้เดิมเปลี่ยนเพราะแก้จำนวนที่นั่ง/รูปทรง/ขนาดโต๊ะ (12/12/2569 ผลตรวจรอบ 3) =====
// เดิม: โต๊ะยาว 10 ที่ (ฝั่งละชุด) แขกเลือกเก้าอี้ b1 = เลข 6 → แก้เป็น 12 ที่ → b1 กลายเป็นเลข 7 เงียบๆ (ฐานข้อมูลไม่ถามเพราะรหัส b1 ยังอยู่)
//   หน้าแขก/QR ขึ้นเลขใหม่ ไม่ตรงกับที่บอกไว้หรือป้ายที่พิมพ์ ; เปลี่ยนรูปทรงก็เหมือนกัน
// ตอนนี้: ทุกการแก้จากแผงรายละเอียด/ผืนผ้าใบ เทียบก่อน-หลัง → แถบเตือนเหนือผัง "เลขเดิม → เลขใหม่" (+ จำนวนกลุ่มแขกที่เลือกเก้าอี้นั้นไว้)
//   ปุ่ม "คงเลขเดิม" = เก้าอี้เดิมกลับเป็นเลขเดิม เก้าอี้ใหม่ได้เลขถัดไป (keepSeatLabels) ; "ใช้เลขใหม่" = ใช้เลขตามที่เห็น (เลขซ้ำ: ดูด้านล่าง) ; ย้อนกลับ = แถบหายเอง
// ไม่แตะรหัสเก้าอี้ที่แขกเลือกไว้ และไม่บันทึกอะไรเพิ่มเอง (คงเลขเดิม = แก้ผัง 1 ครั้ง ย้อนกลับได้)
// 12/12/2569 (รอบทวน) เลขที่แก้เอง/ที่คงไว้ไม่ขยับตามจำนวนที่นั่ง → เพิ่มที่นั่งทีหลังแล้วชนกับเลขอัตโนมัติ (เลขซ้ำ = ผังบันทึกไม่ได้)
//   แถบบอก "เลข X ซ้ำกัน" ด้วย ; "คงเลขเดิม" = เก้าอี้ที่เพิ่มได้เลขถัดไป ; "ใช้เลขใหม่" = เลขที่ชนกันกลับเป็นเลขอัตโนมัติ (autoLabelsForClashes)
//   ทั้งสองปุ่มทำให้เลขไม่ซ้ำ — เดิม "ใช้เลขใหม่" แค่ปิดแถบ เลขซ้ำค้างอยู่ บันทึกอัตโนมัติหยุดทั้งผัง
import { tableCode, type LayoutDoc, type LayoutItem, type SeatParty } from '@/lib/seating'
import {
  autoLabelsForClashes, duplicateLabels, formatSeatLabels, hasSeatNumbers, keepSeatLabels, seatLabelChanges, seatRelabels, seatShapeChanged,
  syncDocSeatNo, type SeatLabelChange,
} from '@/lib/seatingChairs'

export interface RelabelEntry {
  id: string
  /** สถานะโต๊ะก่อนเลขเปลี่ยน (ใช้ "คงเลขเดิม") */
  before: LayoutItem
  changes: SeatLabelChange[]
  /** เลขที่ซ้ำกันหลังแก้ (ก่อนแก้ไม่ซ้ำ) — เลขที่แก้เอง/คงไว้ ชนกับเลขอัตโนมัติที่ขยับ ; ยังไม่แก้ = ผังบันทึกไม่ได้ */
  dups: string[]
  /** เลขของโต๊ะหลังเปลี่ยน — เลขในผังไม่ตรงนี้แล้ว (ย้อนกลับ/ตั้งเลขใหม่/คงเลขเดิม) = แถบของโต๊ะนี้หายไป */
  sig: string
}

function sigOf(it: LayoutItem): string {
  const lab = it.seatno?.labels ?? {}
  return JSON.stringify(Object.keys(lab).sort().map(k => [k, lab[k]]))
}

/** แถบที่ยังตรงกับผังตอนนี้ */
export function liveRelabels(entries: readonly RelabelEntry[] | null, doc: LayoutDoc): RelabelEntry[] {
  if (!entries) return []
  return entries.filter(e => {
    const it = doc.items.find(i => i.id === e.id)
    return !!it && it.type === 'table' && hasSeatNumbers(it) && sigOf(it) === e.sig
  })
}

/**
 * หลังแก้ผัง 1 ครั้ง (cur = ผังก่อนแก้, next = ผังที่ส่งเข้า commit): แถบเตือนชุดใหม่ — ไม่มีอะไรเปลี่ยน = prev เดิม
 * โต๊ะเดิมที่ยังมีแถบอยู่ = เทียบกับ "ก่อนเปลี่ยนครั้งแรก" (10 → 12 → 14 ที่ = เลขของ 10 ที่ → เลขตอนนี้)
 * โต๊ะที่แก้รูปร่างแล้วเลขซ้ำ (ก่อนแก้ไม่ซ้ำ) = ขึ้นแถบด้วย แม้เลขของเก้าอี้เดิมไม่เปลี่ยน
 */
export function nextRelabels(prev: readonly RelabelEntry[] | null, cur: LayoutDoc, next: LayoutDoc): RelabelEntry[] | null {
  const after = syncDocSeatNo(next)
  const ids = seatRelabels(cur.items, after.items).map(f => f.id)
  for (const it of after.items) {
    if (ids.includes(it.id) || !hasSeatNumbers(it) || duplicateLabels(it).length === 0) continue
    const old = cur.items.find(i => i.id === it.id)
    if (old && hasSeatNumbers(old) && seatShapeChanged(old, it) && duplicateLabels(old).length === 0) ids.push(it.id)
  }
  if (ids.length === 0) return prev ? prev.slice() : null
  const live = liveRelabels(prev, cur)
  const out: RelabelEntry[] = []
  for (const id of ids) {
    const item = after.items.find(i => i.id === id)
    const first = live.find(e => e.id === id)?.before ?? cur.items.find(i => i.id === id)
    if (!item || !first) continue
    const changes = seatLabelChanges(first, item)
    const dups = duplicateLabels(first).length === 0 ? duplicateLabels(item) : []
    if (changes.length > 0 || dups.length > 0) out.push({ id, before: first, changes, dups, sig: sigOf(item) })
  }
  for (const e of live) if (!ids.includes(e.id)) out.push(e)
  return out.length > 0 ? out : null
}

/** จำนวนกลุ่มแขกที่เลือกเก้าอี้ซึ่งเลขเปลี่ยน (ไม่รู้รายชื่อแขก เช่น หน้าผังสถานที่ = null) */
export function relabelHeldCount(entries: readonly RelabelEntry[], byTable: ReadonlyMap<string, readonly SeatParty[]> | null): number | null {
  if (!byTable) return null
  let n = 0
  for (const e of entries) {
    const keys = new Set(e.changes.map(c => c.key))
    for (const p of byTable.get(e.id) ?? []) if ((p.chairs ?? []).some(k => keys.has(k))) n++
  }
  return n
}

/** ข้อความแถบเตือน: "โต๊ะ L1: เลข 6–10 → 7–11" ต่อโต๊ะ (+ "เลข 7 ซ้ำกัน") + ผลต่อแขก */
export function relabelText(entries: readonly RelabelEntry[], doc: LayoutDoc, held: number | null): { title: string; lines: string[]; note: string } {
  const lines = entries.map(e => {
    const it = doc.items.find(i => i.id === e.id)
    const code = it ? tableCode(it) || '(ไม่มีเลข)' : '?'
    const parts: string[] = []
    if (e.changes.length > 0) parts.push(`เลข ${formatSeatLabels(e.changes.map(c => c.from))} → ${formatSeatLabels(e.changes.map(c => c.to))}`)
    if (e.dups.length > 0) parts.push(`เลข ${formatSeatLabels(e.dups)} ซ้ำกัน (ยังบันทึกไม่ได้)`)
    return `โต๊ะ ${code}: ${parts.join(' · ')}`
  })
  const anyDup = entries.some(e => e.dups.length > 0)
  const who = held === null
    ? 'ถ้าผังนี้ผูกกับงานที่แขกเลือกที่นั่งไว้แล้ว แขกจะเห็นเลขใหม่ (ยังนั่งเก้าอี้ตัวเดิม)'
    : held > 0
      ? `แขก ${held} กลุ่มที่เลือกเก้าอี้เหล่านี้ไว้จะเห็นเลขใหม่ในหน้าแขก/QR (ยังนั่งเก้าอี้ตัวเดิม)`
      : 'ยังไม่มีแขกเลือกเก้าอี้เหล่านี้'
  const note = anyDup
    ? `${who} — มีเลขซ้ำ (เลขที่คงไว้/แก้เองชนกับเลขอัตโนมัติ) ต้องเลือกก่อนผังจึงบันทึกได้: "คงเลขเดิม" = เก้าอี้เดิมเลขเดิม เก้าอี้ที่เพิ่มได้เลขถัดไป ; "ใช้เลขใหม่" = เลขที่ชนกันกลับเป็นเลขอัตโนมัติ ; หรือกดย้อนกลับ`
    : `${who} — ถ้าบอกเลขที่นั่งหรือพิมพ์ป้ายไปแล้ว กด "คงเลขเดิม" (เก้าอี้ที่เพิ่มได้เลขถัดไป) หรือกดย้อนกลับ`
  return {
    title: anyDup ? 'เลขที่นั่งเปลี่ยน/ซ้ำกันหลังแก้จำนวนที่นั่ง/รูปทรงโต๊ะ' : 'เลขที่นั่งเปลี่ยนตามจำนวนที่นั่ง/รูปทรงโต๊ะ',
    lines,
    note,
  }
}

/** "คงเลขเดิม" ทุกโต๊ะในแถบ — คืนผังใหม่ + จำนวนโต๊ะที่ทำไม่ได้ (เลขจะซ้ำ/ผิดรูปแบบ) */
export function keepRelabeled(doc: LayoutDoc, entries: readonly RelabelEntry[]): { doc: LayoutDoc; kept: number; failed: number } {
  let kept = 0
  let failed = 0
  const items = doc.items.map(it => {
    const e = entries.find(x => x.id === it.id)
    if (!e) return it
    const k = keepSeatLabels(e.before, it)
    if (!k) { failed++; return it }
    kept++
    return k
  })
  return { doc: kept > 0 ? { ...doc, items } : doc, kept, failed }
}

/**
 * "ใช้เลขใหม่" ทุกโต๊ะในแถบ: เลขไม่ซ้ำ = คงตามที่เห็น (แค่ปิดแถบ) ; เลขซ้ำ = เลขที่แก้เอง/คงไว้ที่ชนกันกลับเป็นเลขอัตโนมัติ
 * คืนผังใหม่ + จำนวนโต๊ะที่แก้ + ข้อความ "โต๊ะ L1: เลข … → …" (บอกในแจ้งเตือน) ; รหัสเก้าอี้/แขกไม่ถูกแตะ
 */
export function autoRelabeled(doc: LayoutDoc, entries: readonly RelabelEntry[]): { doc: LayoutDoc; fixed: number; lines: string[] } {
  let fixed = 0
  const lines: string[] = []
  const items = doc.items.map(it => {
    const e = entries.find(x => x.id === it.id)
    if (!e || duplicateLabels(it).length === 0) return it
    const res = autoLabelsForClashes(it)
    if (res === it) return it
    fixed++
    const ch = seatLabelChanges(it, res)
    if (ch.length > 0) {
      lines.push(`โต๊ะ ${tableCode(res) || '(ไม่มีเลข)'}: เลข ${formatSeatLabels(ch.map(c => c.from))} → ${formatSeatLabels(ch.map(c => c.to))}`)
    }
    return res
  })
  return { doc: fixed > 0 ? { ...doc, items } : doc, fixed, lines }
}
