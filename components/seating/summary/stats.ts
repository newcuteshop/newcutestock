// ===== ร้านผังงานแต่ง: ตัวเลขสรุปของงาน (ฟังก์ชันล้วน) — แท็บสรุป =====
// คน = จำนวนที่นั่งที่ต้องใช้ (§6: ไม่มา/รอตรวจ = 0, ใช้ตัวเลขมาจริง > ตอบรับ > เชิญ, เด็กนับด้วย)
// ช่อง *People / noPork / vegetarian / allergy / vip = จำนวนคน (บอสสั่ง 07/12/2569 "เปลี่ยนจากคำว่ากลุ่มเป็นคน")
//   ส่วน parties / assigned / unassigned / checkedParties / walkins / review ยังเป็นจำนวนรายชื่อ (ใช้คิด % และบอกจำนวนรายการ)
import { partyNeed, tablesOf, type LayoutDoc, type SeatParty, type SeatRsvp, type SeatTableFill } from '@/lib/seating'
import { arrivedPeople } from '@/components/seating/onsite/onsiteModel'

export interface EventStats {
  parties: number
  review: number
  people: number
  adults: number
  kids: number
  rsvp: Record<SeatRsvp, { parties: number; people: number }>
  assigned: number
  unassigned: number
  assignedPeople: number
  unassignedPeople: number
  tables: number
  seats: number
  seated: number
  free: number
  checkedParties: number
  checkedPeople: number
  walkins: number
  noPork: number
  vegetarian: number
  allergy: number
  highChair: number
  vip: number
}

function best(p: SeatParty): [number, number] {
  if (p.arrived_adults !== null || p.arrived_kids !== null) return [p.arrived_adults ?? 0, p.arrived_kids ?? 0]
  if (p.rsvp === 'yes' && p.rsvp_adults !== null) return [p.rsvp_adults, p.rsvp_kids ?? 0]
  return [p.adults, p.kids]
}

export function eventStats(
  doc: Pick<LayoutDoc, 'items'> | null | undefined,
  parties: readonly SeatParty[],
  fills: ReadonlyMap<string, SeatTableFill>,
): EventStats {
  const s: EventStats = {
    parties: 0, review: 0, people: 0, adults: 0, kids: 0,
    rsvp: { pending: { parties: 0, people: 0 }, yes: { parties: 0, people: 0 }, no: { parties: 0, people: 0 }, maybe: { parties: 0, people: 0 } },
    assigned: 0, unassigned: 0, assignedPeople: 0, unassignedPeople: 0, tables: 0, seats: 0, seated: 0, free: 0,
    checkedParties: 0, checkedPeople: 0, walkins: 0, noPork: 0, vegetarian: 0, allergy: 0, highChair: 0, vip: 0,
  }
  for (const p of parties) {
    if (p.checked_in_at) {
      s.checkedParties += 1
      s.checkedPeople += arrivedPeople(p)
    }
    if (p.source === 'walkin') s.walkins += 1
    if (p.needs_review) {
      s.review += 1
      // 11/12/2569 รอตรวจที่เช็คอินแล้ว = นั่งโต๊ะจริง (partyNeed นับที่นั่งแล้ว) → นับในแขก/ยังไม่มีโต๊ะ ด้วย (ตรงกับแท็บแขก)
      if (p.arrived_adults === null && p.arrived_kids === null) continue
    }
    s.parties += 1
    const [a, k] = best(p)
    s.rsvp[p.rsvp].parties += 1
    s.rsvp[p.rsvp].people += a + k
    const need = partyNeed(p, true)
    if (need === 0) continue
    s.people += need
    s.adults += a
    s.kids += k
    if (p.table_id) { s.assigned += 1; s.assignedPeople += need }
    else { s.unassigned += 1; s.unassignedPeople += need }
    if (p.no_pork) s.noPork += need
    if (p.vegetarian) s.vegetarian += need
    if (p.allergy) s.allergy += need
    if (p.vip) s.vip += need
    s.highChair += p.high_chair
  }
  for (const t of tablesOf(doc)) {
    s.tables += 1
    s.seats += t.seats ?? 0
    const f = fills.get(t.id)
    if (f) {
      s.seated += f.fill
      s.free += f.free
    } else {
      s.free += t.seats ?? 0
    }
  }
  return s
}
