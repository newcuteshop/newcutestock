// ===== ตัวแก้ผัง: การแก้เอกสารผังแบบ pure (ไม่มี state/React) — ทุกฟังก์ชันคืนเอกสารใหม่ ไม่แก้ของเดิม =====
// ใช้กับ useEditorState (ทุกการเปลี่ยน = 1 ขั้นของย้อนกลับ) ; ตัวเลขปัด 3 ตำแหน่งแบบเดียวกับฐานข้อมูล
import type { LayoutBg, LayoutDoc, LayoutItem, SeatItemType, SeatTableRole } from '@/lib/seating'
import { normalizeLayout, seatChairKeys, tableCode } from '@/lib/seating'
import { itemBBox, renumberOrder, snap, unionBBox, type BBox, type Pt } from '@/lib/seatingGeo'
import { newItem, nextTableNum, TABLE_PRESETS, type TableKind, type TablePresetKey } from '@/lib/seatingItems'
import { newUuid } from '@/lib/products'
import { freeSpot as clearSpot, isFreeAt } from '@/lib/seatingMerge'

export const r3 = (n: number) => Math.round(n * 1000) / 1000

export type LayoutRev = number | string

/** ของที่ด้านยาวสุดบนจอสั้นกว่านี้ (px) = ไม่มีที่จับย่อขยาย */
export const RESIZE_MIN_PX = 44
/** ด้านแคบบนจอสั้นกว่านี้ (px) = ลากปรับด้านนั้นไม่ได้ (ที่จับจะซ้อนกัน) เหลือแค่ปลายสองด้าน */
const RESIZE_SLIM_PX = 36

/**
 * ที่จับย่อขยายของชิ้นที่เลือก ตามขนาดบนจอ (px) — r = รัศมีวงกด (px)
 * ทุกขนาดต้องเหลือที่กลางตัวของให้ลากย้าย: เดิมวงกด 22px เท่ากันหมด โต๊ะที่ซูมออกจนเล็กถูกทับทั้งตัว ลากย้ายแล้วกลายเป็นปรับขนาด (21/12/2569)
 *   เล็กมาก = ไม่มีที่จับ (ซูมเข้า หรือใส่ตัวเลขในแผงรายละเอียด) ; ใหญ่ ≥ 88px = วงกด 22px เท่าเดิม
 *   เส้นบาง (กำแพง/รั้ว) = ปลายสองด้าน (ปรับความยาวอย่างเดียว) — เดิมมุมซ้อนทับปลาย ดึงให้ยาวแล้วความหนาเพิ่มตาม (22/12/2569)
 */
export function resizeHandles(wPx: number, hPx: number): { r: number; list: [number, number][] } {
  const slim = Math.min(wPx, hPx)
  if (!(Math.max(wPx, hPx) >= RESIZE_MIN_PX)) return { r: 0, list: [] }
  const thin = slim < RESIZE_SLIM_PX
  const list = HANDLES.filter(([hx, hy]) => !thin || (wPx >= hPx ? hy === 0 : hx === 0)).map(([hx, hy]): [number, number] => [hx, hy])
  return { r: Math.min(22, Math.max(9, (thin ? Math.max(wPx, hPx) : slim) * 0.25)), list }
}

/** ความกว้างอย่างน้อย (px) ของแถบกดลากย้ายของชิ้นที่เลือก */
const MOVE_GRIP_PX = 24
/** แถบกดลากย้าย (px) ของชิ้นที่เลือกที่บางเกินจะกดโดน (กำแพงซูมออก = เส้น 2px) ; null = ตัวของใหญ่พอแล้ว */
export function moveGrip(wPx: number, hPx: number): { w: number; h: number } | null {
  if (!(Math.min(wPx, hPx) < MOVE_GRIP_PX)) return null
  return { w: Math.max(wPx, MOVE_GRIP_PX), h: Math.max(hPx, MOVE_GRIP_PX) }
}

const HANDLES: readonly [number, number][] = [[-1, -1], [0, -1], [1, -1], [1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0]]

const BACK_TYPES = new Set(['zone', 'building', 'water', 'label'])

/** แทนของบางชิ้นด้วยผลของ fn (ชิ้นที่ไม่อยู่ใน ids คงเดิม — อ้างอิงเดิม เพื่อให้ ItemShape ไม่วาดใหม่) */
export function patchItems(doc: LayoutDoc, ids: ReadonlySet<string>, fn: (it: LayoutItem) => LayoutItem): LayoutDoc {
  let changed = false
  const items = doc.items.map(it => {
    if (!ids.has(it.id)) return it
    const next = fn(it)
    if (next !== it) changed = true
    return next
  })
  return changed ? { ...doc, items } : doc
}

export function moveItems(doc: LayoutDoc, ids: readonly string[], dx: number, dy: number): LayoutDoc {
  if (!dx && !dy) return doc
  return patchItems(doc, new Set(ids), it => (it.locked ? it : { ...it, x: r3(it.x + dx), y: r3(it.y + dy) }))
}

export function deleteItems(doc: LayoutDoc, ids: readonly string[]): LayoutDoc {
  const set = new Set(ids)
  const items = doc.items.filter(it => !set.has(it.id))
  return items.length === doc.items.length ? doc : { ...doc, items }
}

function boxesOverlap(a: BBox, b: BBox): boolean {
  return a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h
}

/** ที่ว่างใกล้จุด at สำหรับของชิ้นใหม่ (ไม่ทับของอื่นที่ไม่ใช่โซน/อาคาร) — หาไม่ได้ = at เดิม */
function freeSpot(doc: LayoutDoc, proto: LayoutItem, at: Pt, grid: number): Pt {
  const others = doc.items.filter(o => !BACK_TYPES.has(o.type)).map(itemBBox)
  const step = Math.max(grid, Math.max(proto.w, proto.h) * 0.6, 0.5)
  const tries: Pt[] = [{ x: 0, y: 0 }]
  for (let ring = 1; ring <= 6; ring++) {
    for (let i = -ring; i <= ring; i++) {
      tries.push({ x: i, y: -ring }, { x: i, y: ring })
      if (i !== -ring && i !== ring) tries.push({ x: -ring, y: i }, { x: ring, y: i })
    }
  }
  for (const t of tries) {
    const p = { x: snap(at.x + t.x * step, grid), y: snap(at.y + t.y * step, grid) }
    const b = itemBBox({ ...proto, x: p.x, y: p.y })
    if (!others.some(o => boxesOverlap(o, b))) return p
  }
  return { x: snap(at.x, grid), y: snap(at.y, grid) }
}

/** เพิ่มของชิ้นใหม่ที่จุด at (ดูดเข้ากริด + เลื่อนหาที่ว่าง) → เอกสารใหม่ + id ของชิ้นใหม่ */
export function addItemAt(doc: LayoutDoc, kind: SeatItemType | TablePresetKey | TableKind, at: Pt, grid: number): { doc: LayoutDoc; id: string } {
  const proto = newItem(kind, at, doc.items)
  const p = freeSpot(doc, proto, at, grid)
  const it = { ...proto, x: r3(p.x), y: r3(p.y) }
  return { doc: { ...doc, items: [...doc.items, it] }, id: it.id }
}

/** ทำซ้ำของที่เลือก (เลื่อนไปทางขวาล่าง 1 ช่องกริด/อย่างน้อย 0.5 ม.) — โต๊ะได้เลขถัดไปที่ว่าง ; ทางเข้าหลักไม่ซ้ำ */
export function duplicateItems(doc: LayoutDoc, ids: readonly string[], grid: number): { doc: LayoutDoc; newIds: string[] } {
  const set = new Set(ids)
  const off = Math.max(grid, 0.5)
  const all = doc.items.slice()
  const newIds: string[] = []
  for (const it of doc.items) {
    if (!set.has(it.id)) continue
    const copy: LayoutItem = { ...it, id: newUuid(), x: r3(it.x + off), y: r3(it.y + off) }
    delete copy.locked
    delete copy.fixed
    delete copy.main
    delete copy.merge // สำเนาเป็นโต๊ะเดี่ยว (fix-20)
    if (copy.type === 'table' && typeof copy.num === 'number') copy.num = nextTableNum(all, copy.prefix ?? '')
    all.push(copy)
    newIds.push(copy.id)
  }
  return { doc: { ...doc, items: all }, newIds }
}

/** เปลี่ยนโต๊ะเป็นแบบสำเร็จรูปอื่น (คง id/ตำแหน่ง/มุม/เลข/ชื่อ — แขกที่นั่งอยู่ยังอยู่โต๊ะเดิม) */
export function applyTablePreset(it: LayoutItem, key: TablePresetKey): LayoutItem {
  const p = TABLE_PRESETS.find(x => x.key === key)
  if (!p || it.type !== 'table') return it
  const next: LayoutItem = { ...it, shape: p.shape, role: p.role, w: p.w, h: p.h, seats: p.seats }
  if (p.stoves) next.stoves = p.stoves
  else delete next.stoves
  return next
}

export type AlignMode = 'left' | 'hcenter' | 'right' | 'top' | 'vmiddle' | 'bottom'

/** จัดแนวของที่เลือก (ตามกรอบรวม) — ของที่ล็อกไม่ขยับ */
export function alignItems(doc: LayoutDoc, ids: readonly string[], mode: AlignMode): LayoutDoc {
  const sel = doc.items.filter(it => ids.includes(it.id) && !it.locked)
  if (sel.length < 2) return doc
  const all = unionBBox(sel.map(itemBBox))
  const moves = new Map<string, Pt>()
  for (const it of sel) {
    const b = itemBBox(it)
    let dx = 0
    let dy = 0
    if (mode === 'left') dx = all.x - b.x
    if (mode === 'right') dx = all.x + all.w - (b.x + b.w)
    if (mode === 'hcenter') dx = all.x + all.w / 2 - (b.x + b.w / 2)
    if (mode === 'top') dy = all.y - b.y
    if (mode === 'bottom') dy = all.y + all.h - (b.y + b.h)
    if (mode === 'vmiddle') dy = all.y + all.h / 2 - (b.y + b.h / 2)
    moves.set(it.id, { x: dx, y: dy })
  }
  return patchItems(doc, new Set(moves.keys()), it => {
    const m = moves.get(it.id) as Pt
    return { ...it, x: r3(it.x + m.x), y: r3(it.y + m.y) }
  })
}

/** กระจายระยะเท่ากัน (ตามจุดกึ่งกลาง) แนวนอน 'h' / แนวตั้ง 'v' — ต้องเลือกอย่างน้อย 3 ชิ้น */
export function distributeItems(doc: LayoutDoc, ids: readonly string[], axis: 'h' | 'v'): LayoutDoc {
  const sel = doc.items.filter(it => ids.includes(it.id) && !it.locked)
  if (sel.length < 3) return doc
  const key = axis === 'h' ? 'x' : 'y'
  const sorted = sel.slice().sort((a, b) => a[key] - b[key])
  const first = sorted[0][key]
  const last = sorted[sorted.length - 1][key]
  const step = (last - first) / (sorted.length - 1)
  const target = new Map(sorted.map((it, i) => [it.id, r3(first + step * i)]))
  return patchItems(doc, new Set(target.keys()), it => ({ ...it, [key]: target.get(it.id) as number }))
}

/** ตั้งค่าเดียวกันให้โต๊ะที่เลือกทุกตัว */
export function patchTables(doc: LayoutDoc, ids: readonly string[], patch: { seats?: number; role?: SeatTableRole; prefix?: string | null }): LayoutDoc {
  return patchItems(doc, new Set(ids), it => {
    if (it.type !== 'table') return it
    const next: LayoutItem = { ...it }
    if (patch.seats !== undefined) next.seats = patch.seats
    if (patch.role !== undefined) next.role = patch.role
    if (patch.prefix !== undefined) {
      if (patch.prefix) next.prefix = patch.prefix
      else delete next.prefix
    }
    return next
  })
}

export type RenumberMode = 'rows' | 'stage'

/**
 * เรียงเลขโต๊ะใหม่ (id เดิมทุกตัว → แขกที่จัดไว้ไม่หลุด)
 * tables = โต๊ะที่จะเรียง ; prefix: null = คงอักษรนำหน้าเดิมของแต่ละโต๊ะ ; ข้อความ = ตั้งใหม่ ('' = ไม่มีอักษรนำหน้า)
 * คืนรายการ เดิม→ใหม่ สำหรับตัวอย่าง
 */
export function planRenumber(
  doc: LayoutDoc, tableIds: readonly string[], mode: RenumberMode, start: number, prefix: string | null,
): { id: string; from: string; to: string; num: number; prefix: string }[] {
  const set = new Set(tableIds)
  const tables = doc.items.filter(it => it.type === 'table' && set.has(it.id))
  const ordered = renumberOrder(tables, mode, doc.items)
  // เลขที่ต้องการต่ออักษรนำหน้า (เรียงต่อกันแยกตามอักษรนำหน้า เมื่อคงอักษรเดิม)
  const counters = new Map<string, number>()
  return ordered.map(t => {
    const p = prefix === null ? t.prefix ?? '' : prefix
    const n = counters.get(p) ?? start
    counters.set(p, n + 1)
    return { id: t.id, from: tableCode(t) || '(ไม่มีเลข)', to: `${p}${n}`, num: n, prefix: p }
  })
}

export function applyRenumber(doc: LayoutDoc, plan: readonly { id: string; num: number; prefix: string }[]): LayoutDoc {
  const by = new Map(plan.map(p => [p.id, p]))
  return patchItems(doc, new Set(by.keys()), it => {
    const p = by.get(it.id)
    if (!p) return it
    const next: LayoutItem = { ...it, num: p.num }
    if (p.prefix) next.prefix = p.prefix
    else delete next.prefix
    return next
  })
}

/** เลขโต๊ะซ้ำ (ระหว่างโต๊ะที่ไม่ได้อยู่ใน plan กับเลขใหม่) — ใช้เตือนในหน้าต่างเรียงเลข */
export function renumberClashes(doc: LayoutDoc, plan: readonly { id: string; to: string }[]): string[] {
  const inPlan = new Set(plan.map(p => p.id))
  const others = new Set(
    doc.items.filter(it => it.type === 'table' && !inPlan.has(it.id) && typeof it.num === 'number').map(it => tableCode(it).toLowerCase()),
  )
  return plan.filter(p => others.has(p.to.toLowerCase())).map(p => p.to)
}

export function setBg(doc: LayoutDoc, bg: LayoutBg | null): LayoutDoc {
  return { ...doc, bg }
}

/** เอกสารมาตรฐานแบบเรียงคีย์ (เทียบว่าผังสองชุด "เหมือนกัน" ไหม — ใช้ตรวจผลตอนไม่แน่ใจว่าบันทึกแล้ว) */
export function layoutHash(doc: unknown): string {
  const norm = normalizeLayout(doc).doc
  const canon = (v: unknown): unknown => {
    if (Array.isArray(v)) return v.map(canon)
    if (v && typeof v === 'object') {
      const o = v as Record<string, unknown>
      const out: Record<string, unknown> = {}
      for (const k of Object.keys(o).sort()) if (o[k] !== undefined) out[k] = canon(o[k])
      return out
    }
    return v
  }
  return JSON.stringify(canon(norm))
}

const codeCollator = new Intl.Collator('th', { numeric: true, sensitivity: 'base' })
/** เรียงรหัสโต๊ะแบบธรรมชาติ (A2 ก่อน A10) */
export function compareCodes(a: string, b: string): number {
  return codeCollator.compare(a, b)
}

/** โต๊ะที่อยู่ใน prev แต่ไม่อยู่ใน next (ถูกลบ) */
export function removedTableIds(prev: LayoutDoc, next: LayoutDoc): string[] {
  const keep = new Set(next.items.filter(i => i.type === 'table').map(i => i.id))
  return prev.items.filter(i => i.type === 'table' && !keep.has(i.id)).map(i => i.id)
}

/** โต๊ะที่มีทั้งสองผัง แต่เก้าอี้ชุดเดิมหายไป (จำนวนที่นั่ง/รูปทรงเปลี่ยน หรือปิดเลขที่นั่ง) — fix-14 */
export function changedChairTables(saved: LayoutDoc, doc: LayoutDoc): string[] {
  const now = new Map(doc.items.filter(i => i.type === 'table').map(i => [i.id, i]))
  const out: string[] = []
  for (const s of saved.items) {
    if (s.type !== 'table' || !s.seatno) continue
    const n = now.get(s.id)
    if (!n) continue
    const a = seatChairKeys(s.shape, s.seats).join(',')
    const b = seatChairKeys(n.shape, n.seats).join(',')
    if (a !== b || !n.seatno) out.push(s.id)
  }
  return out
}

/** แทนชิ้นตาม ids ด้วยของในผังที่บันทึกไว้ (ยกเลิกการลดที่นั่ง/ปิดเลขที่นั่งของโต๊ะที่มีแขกเลือกเก้าอี้) */
export function revertItems(doc: LayoutDoc, saved: LayoutDoc, ids: readonly string[]): LayoutDoc {
  if (ids.length === 0) return doc
  const from = new Map(saved.items.filter(i => ids.includes(i.id)).map(i => [i.id, i]))
  let changed = false
  const items = doc.items.map(i => {
    const s = from.get(i.id)
    if (!s || s === i) return i
    changed = true
    return s
  })
  return changed ? { ...doc, items } : doc
}

/**
 * 09/12/2569 "ไม่ลบ (เก็บโต๊ะไว้)" / "ไม่บันทึก (คืนเก้าอี้)": คืนจากผัง from (ผังที่บันทึกไว้ในเครื่อง หรือผังล่าสุดในระบบ)
 * tables = โต๊ะที่ from มีแต่ doc ไม่มี ; chairs = โต๊ะที่เก้าอี้ชุดเดิมหายไป — ids ว่าง = ไม่มีอะไรให้คืน (next = doc ตัวเดิม)
 */
export function restoreFrom(kind: 'tables' | 'chairs', from: LayoutDoc, doc: LayoutDoc): { ids: string[]; next: LayoutDoc } {
  const ids = kind === 'chairs' ? changedChairTables(from, doc) : removedTableIds(from, doc)
  if (ids.length === 0) return { ids, next: doc }
  if (kind === 'tables') return { ids, next: restoreMergePartners(restoreItems(doc, from, ids), from, ids) }
  // คืนเก้าอี้ = คืนเก้าอี้/เลขที่นั่ง ; โต๊ะที่ตอนนี้รวมอยู่ในกลุ่ม (อาจรวมเพิ่มหลังบันทึก) คงตำแหน่งและกลุ่มปัจจุบัน
  //   โต๊ะที่แยกออกจากกลุ่มหลังบันทึก (ไม่ได้รวมแล้ว + ย้ายไปจากที่บันทึกไว้) = คงตำแหน่งปัจจุบัน ไม่รวมกลับ
  const cur = new Map(doc.items.map(i => [i.id, i]))
  const saved = new Map(from.items.map(i => [i.id, i]))
  const keep = new Set(ids.filter(id => {
    const c = cur.get(id)
    const f = saved.get(id)
    if (!c) return false
    if (c.merge) return true
    if (!f?.merge) return false
    if (c.x !== f.x || c.y !== f.y || c.rot !== f.rot) return true
    // หลุดกลุ่มเพราะเปลี่ยนทรง (คืนเก้าอี้ = คืนทรงเดิมด้วย) = กลับเข้ากลุ่ม
    if ((c.shape ?? 'round') !== (f.shape ?? 'round')) return false
    // แยกออกโดยไม่ขยับ (โต๊ะหลักแยกแล้วอยู่ที่เดิม) แต่โต๊ะอื่นในกลุ่มเดิมยังรวมกันอยู่ = แยกจริง ไม่รวมกลับ
    const g = f.merge.g
    return from.items.some(o => o.id !== id && o.merge?.g === g && !!cur.get(o.id)?.merge)
  }))
  const reverted = revertItems(doc, from, ids)
  const next = keep.size === 0 ? reverted : {
    ...reverted,
    items: reverted.items.map(i => {
      const c = keep.has(i.id) ? cur.get(i.id) : undefined
      if (!c) return i
      const out: LayoutItem = { ...i, x: c.x, y: c.y, rot: c.rot }
      if (c.merge) out.merge = c.merge
      else delete out.merge
      return out
    }),
  }
  return { ids, next: restoreMergePartners(next, from, ids.filter(id => !keep.has(id))) }
}

/**
 * รวมโต๊ะ (fix-20): คืนโต๊ะที่ลบ/เปลี่ยนเก้าอี้ = คืนการรวมของโต๊ะคู่กันด้วย
 *   (ลบ C23 ทำให้ C22 เหลือตัวเดียวและหลุดกลุ่มไปแล้ว — กด "ไม่ลบ" ต้องได้ C22,C23 กลับมาเหมือนที่บันทึกไว้ ;
 *    ลบโต๊ะหลักของกลุ่ม 3 ตัว = อีก 2 ตัวกลายเป็นกลุ่มใหม่ไปแล้ว — คืนเป็นกลุ่มเดิม 3 ตัว)
 *   โต๊ะคู่ = ยังอยู่ที่เดิม (ไม่ได้ถูกย้าย/แยกเองหลังบันทึก) และยังไม่รวม หรือรวมอยู่กับสมาชิกกลุ่มเดิมเท่านั้น
 *   กลุ่มเดิมกลายเป็นกลุ่มอื่นไปแล้ว (รวมกับโต๊ะใหม่หลังบันทึก) = โต๊ะที่คืนเป็นโต๊ะเดี่ยว ไม่แทรกเข้าไปทับโต๊ะใหม่
 */
function restoreMergePartners(next: LayoutDoc, from: LayoutDoc, ids: readonly string[]): LayoutDoc {
  const saved = new Map(from.items.map(i => [i.id, i]))
  const members = new Map<string, Set<string>>()
  for (const it of from.items) {
    if (it.type !== 'table' || !it.merge) continue
    const s = members.get(it.merge.g)
    if (s) s.add(it.id)
    else members.set(it.merge.g, new Set([it.id]))
  }
  const gs = new Set<string>()
  for (const id of ids) { const m = saved.get(id)?.merge; if (m) gs.add(m.g) }
  if (gs.size === 0) return next
  const restored = new Set(ids)
  // กลุ่มที่ใช้ id เดิมแต่มีโต๊ะที่ไม่ได้อยู่ในกลุ่มที่บันทึกไว้ = กลุ่มใหม่ไปแล้ว
  const taken = new Set<string>()
  for (const it of next.items) {
    if (it.type !== 'table' || !it.merge || restored.has(it.id)) continue
    for (const g of Array.from(gs)) {
      const set = members.get(g) as Set<string>
      if ((set.has(it.merge.g) || it.merge.g === g) && !set.has(it.id)) taken.add(g)
    }
  }
  let changed = false
  /** โต๊ะที่คืนแบบไม่เข้ากลุ่ม (กลุ่มเดิมกลายเป็นกลุ่มใหม่แล้ว) → [ที่ก่อนรวม, ที่ในกลุ่มเดิม] — หาที่ว่างทีละตัวด้านล่าง */
  const solos = new Map<string, { x: number; y: number }[]>()
  let items = next.items.map(it => {
    const f = saved.get(it.id)
    if (it.type !== 'table' || !f || !f.merge || !gs.has(f.merge.g)) return it
    const g = f.merge.g
    const set = members.get(g) as Set<string>
    if (taken.has(g)) {
      if (!restored.has(it.id) || !it.merge) return it
      changed = true
      // ไม่เข้ากลุ่มใหม่ + กลับไปที่ก่อนรวม (ที่เดิมในกลุ่มอาจมีโต๊ะใหม่มาต่อแทนแล้ว) — ที่นั้นมีโต๊ะอื่นแล้ว = ที่ว่างใกล้สุด (ไม่วางทับกัน)
      const room = next.room
      const solo: LayoutItem = { ...it, rot: it.merge.orot }
      delete solo.merge
      solos.set(it.id, [{ x: Math.min(room.w, Math.max(0, it.merge.ox)), y: Math.min(room.d, Math.max(0, it.merge.oy)) }, { x: it.x, y: it.y }])
      return solo
    }
    if (restored.has(it.id)) return it
    if (it.merge && !set.has(it.merge.g)) return it
    // ถูกย้ายหลังบันทึก: ยังรวมอยู่กับสมาชิกกลุ่มเดิม (เช่น กลุ่มที่เหลือหลังลบโต๊ะหลัก) = คืนเข้ากลุ่ม ; ไม่ได้รวมแล้ว = ปล่อยไว้
    if (!it.merge && (it.x !== f.x || it.y !== f.y || it.rot !== f.rot)) return it
    if (it.merge && it.merge.g === f.merge.g && it.merge.code === f.merge.code) return it
    changed = true
    return { ...it, merge: f.merge }
  })
  // ทีละตัว: ตัวที่วางแล้ว = อยู่ที่ใหม่ ; ตัวที่ยังไม่วาง = ไม่นับ (คืนหลายตัวพร้อมกันไม่ซ้อนกันเอง)
  //   ตัวที่ที่ก่อนรวมยังว่าง = วางก่อน (ไม่ให้ตัวอื่นไปแย่งที่ของมัน)
  const placed = new Set<string>()
  const rest = { ...next, items: items.filter(i => !solos.has(i.id)) }
  const homeFree = (id: string) => isFreeAt(rest, items.find(i => i.id === id) as LayoutItem, (solos.get(id) as { x: number; y: number }[])[0])
  const order = Array.from(solos.entries()).map(([id, prefer]) => ({ id, prefer, free: homeFree(id) }))
  order.sort((p, q) => Number(q.free) - Number(p.free))
  for (const { id, prefer } of order) {
    const work = { ...next, items: items.filter(i => i.id === id || !solos.has(i.id) || placed.has(i.id)) }
    const it = items.find(i => i.id === id) as LayoutItem
    const spot = clearSpot(work, it, prefer)
    items = items.map(i => (i.id === id ? { ...i, x: spot.x, y: spot.y } : i))
    placed.add(id)
  }
  return changed ? { ...next, items } : next
}

/** ใส่โต๊ะที่ถูกลบกลับคืน (ยกเลิกการลบโต๊ะที่มีแขก) — ตำแหน่งเดิมในรายการ (ต่อจากชิ้นที่อยู่ก่อนหน้าใน from) จึงเท่ากับผังเดิมได้ทุกตัวอักษร */
export function restoreItems(doc: LayoutDoc, from: LayoutDoc, ids: readonly string[]): LayoutDoc {
  const have = new Set(doc.items.map(i => i.id))
  const add = new Set(from.items.filter(i => ids.includes(i.id) && !have.has(i.id)).map(i => i.id))
  if (add.size === 0) return doc
  const items = [...doc.items]
  from.items.forEach((it, idx) => {
    if (!add.has(it.id)) return
    let at = 0
    for (let j = idx - 1; j >= 0; j--) {
      const k = items.findIndex(x => x.id === from.items[j].id)
      if (k >= 0) { at = k + 1; break }
    }
    items.splice(at, 0, it)
  })
  return { ...doc, items }
}
