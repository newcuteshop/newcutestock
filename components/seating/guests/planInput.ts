// ===== ร้านผังงานแต่ง: แปลงข้อมูลงาน → ข้อมูลเข้าของตัววางแผนจัดที่นั่ง (plan.ts) =====
import { partyNeed, tableCode, tablesOf, type LayoutDoc, type LayoutItem, type SeatGroup, type SeatParty, type SeatSide, type SeatTableRole } from '@/lib/seating'
import { renumberOrder, viewTransform } from '@/lib/seatingGeo'
import { naturalCompare, type PlanParty, type PlanTable } from './plan'

/** โต๊ะบทบาทพิเศษ — ไม่ใช้จัดอัตโนมัติ เว้นแต่ผู้ใช้เลือกเอง */
export const SPECIAL_ROLES: readonly SeatTableRole[] = ['head', 'cocktail', 'lounge']

export function isSpecialTable(t: Pick<LayoutItem, 'role'>): boolean {
  return !!t.role && SPECIAL_ROLES.includes(t.role)
}

export function toPlanParty(p: SeatParty, kidsTakeSeat: boolean, groupsById: ReadonlyMap<string, SeatGroup>): PlanParty {
  return {
    id: p.id,
    name: p.name,
    need: partyNeed(p, kidsTakeSeat),
    vip: p.vip,
    side: p.side,
    group: p.group_id,
    groupSort: p.group_id ? groupsById.get(p.group_id)?.sort ?? 0 : undefined,
  }
}

/**
 * โต๊ะสำหรับวางแผน (เรียงตาม order: 'code' = รหัสโต๊ะ A1, A2 … / 'rows' = แถวบนลงล่าง ซ้ายไปขวาตามมุมมองแขก)
 * fill/groups/sides = แขกที่นั่งอยู่แล้ว ยกเว้นแขกที่กำลังจัดใหม่ (moving)
 */
export function toPlanTables(
  doc: LayoutDoc,
  tables: readonly LayoutItem[],
  parties: readonly SeatParty[],
  moving: ReadonlySet<string>,
  kidsTakeSeat: boolean,
  order: 'code' | 'rows',
): PlanTable[] {
  const occ = new Map<string, { fill: number; groups: Set<string>; sides: Set<SeatSide> }>()
  for (const p of parties) {
    if (!p.table_id || moving.has(p.id)) continue
    const need = partyNeed(p, kidsTakeSeat)
    if (need <= 0) continue
    const o = occ.get(p.table_id) ?? { fill: 0, groups: new Set<string>(), sides: new Set<SeatSide>() }
    o.fill += need
    if (p.group_id) o.groups.add(p.group_id)
    o.sides.add(p.side)
    occ.set(p.table_id, o)
  }
  const sorted = order === 'rows'
    ? renumberOrder(tables, 'rows', doc.items, viewTransform(doc))
    : tables.slice().sort((a, b) => naturalCompare(tableCode(a), tableCode(b)) || (a.id < b.id ? -1 : 1))
  return sorted.map((t, i) => {
    const o = occ.get(t.id)
    return {
      id: t.id,
      code: tableCode(t) || '?',
      seats: t.seats ?? 0,
      x: t.x,
      y: t.y,
      order: i,
      fill: o?.fill ?? 0,
      groups: o ? Array.from(o.groups) : [],
      sides: o ? Array.from(o.sides) : [],
    }
  })
}

/** โต๊ะที่จัดแขกได้ (ไม่รวมบทบาทพิเศษ ยกเว้น includeSpecial) */
export function plannableTables(doc: LayoutDoc, includeSpecial: boolean): LayoutItem[] {
  return tablesOf(doc).filter(t => (t.seats ?? 0) > 0 && (includeSpecial || !isSpecialTable(t)))
}
