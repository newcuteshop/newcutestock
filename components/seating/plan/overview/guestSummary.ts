// ===== แท็บ "วางแผนงาน" › ภาพรวม: สรุปแขกจากรายชื่อแขกของงาน (ข้อมูลเดิมใน EventStore — ไม่มี RPC เพิ่ม) =====
// - นับตามกติกาเดียวกับการ์ดสรุปในแท็บจัดการแขก (rsvpCounts ของ guestUx): รายชื่อรอตรวจที่ยังไม่มาถึงไม่นับ (แยกนับใน review)
//   จำนวนคน = ตัวเลขที่รู้ล่าสุด (มาจริง > ตอบรับ > เชิญ) ; ช่อง yes/no/maybe/pending = จำนวนคนตามคำตอบ
// - ความสำคัญ A/B/C/D อ่านจากหมายเหตุ ("ความสำคัญ X" — notePriority ตัวเดียวกับแท็บแขก) ; อักษรอื่นนอก A–D แสดงเป็นแถวของตัวเอง
// - โควตาแขกต่อฝ่าย (wplan_books) : over = คน − โควตา (บวก = เกิน) ; ไม่ได้ตั้ง = null
//   แถวรวม: โควตารวม = ผลรวมของฝ่ายที่ตั้งไว้ (ไม่มีฝ่ายไหนตั้ง = null) ; over = คนของฝ่ายที่ตั้งโควตา − โควตารวม
import type { SeatParty, SeatSide } from '@/lib/seating'
import { PRIO_LETTERS, notePriority, peopleOf, rsvpCounts } from '@/components/seating/guests/guestUx'
import type { PlanBook, PlanGuestPriorityRow, PlanGuestSideRow, PlanGuestSummary } from '../contract'

export const PLAN_GUEST_SIDES: readonly SeatSide[] = ['groom', 'bride', 'both']

type GuestRow = Pick<SeatParty,
  'side' | 'note' | 'needs_review' | 'rsvp' | 'adults' | 'kids' | 'rsvp_adults' | 'rsvp_kids' | 'arrived_adults' | 'arrived_kids'
  | 'no_pork' | 'vegetarian' | 'table_id'>

/** โควตาของฝ่าย (null = ไม่ได้ตั้ง) */
export function planQuotaOf(book: Pick<PlanBook, 'quota_groom' | 'quota_bride' | 'quota_both'> | null | undefined, side: SeatSide): number | null {
  if (!book) return null
  const q = side === 'groom' ? book.quota_groom : side === 'bride' ? book.quota_bride : book.quota_both
  return typeof q === 'number' && Number.isFinite(q) ? q : null
}

function arrived(p: GuestRow): boolean {
  return (p.arrived_adults !== null && p.arrived_adults !== undefined) || (p.arrived_kids !== null && p.arrived_kids !== undefined)
}

/** รายชื่อที่นับในสรุป (เหมือน rsvpCounts: รอตรวจที่ยังไม่มาถึงไม่นับ) */
function counted(p: GuestRow): boolean {
  return !p.needs_review || arrived(p)
}

export function planGuestSummary(
  parties: readonly GuestRow[],
  book: Pick<PlanBook, 'quota_groom' | 'quota_bride' | 'quota_both'> | null | undefined,
): PlanGuestSummary {
  const sides: PlanGuestSideRow[] = PLAN_GUEST_SIDES.map(side => {
    const c = rsvpCounts(parties.filter(p => p.side === side))
    const quota = planQuotaOf(book, side)
    return {
      side,
      parties: c.rows,
      people: c.total,
      yes: c.yes,
      no: c.no,
      maybe: c.maybe,
      pending: c.pending,
      quota,
      over: quota === null ? null : c.total - quota,
    }
  })
  const all = rsvpCounts(parties)
  const withQuota = sides.filter(s => s.quota !== null)
  const quota = withQuota.length > 0 ? withQuota.reduce((s, r) => s + (r.quota ?? 0), 0) : null
  const quotaPeople = withQuota.reduce((s, r) => s + r.people, 0)
  const total: PlanGuestSummary['total'] = {
    parties: all.rows,
    people: all.total,
    yes: all.yes,
    no: all.no,
    maybe: all.maybe,
    pending: all.pending,
    quota,
    over: quota === null ? null : quotaPeople - quota,
  }

  const prio = new Map<string, { parties: number; people: number }>()
  for (const L of PRIO_LETTERS) prio.set(L, { parties: 0, people: 0 })
  const none = { parties: 0, people: 0 }
  for (const p of parties) {
    if (!counted(p)) continue
    const L = notePriority(p.note)
    const slot = L ? prio.get(L) ?? { parties: 0, people: 0 } : none
    if (L && !prio.has(L)) prio.set(L, slot)
    slot.parties++
    slot.people += peopleOf(p)
  }
  const letters = Array.from(prio.keys())
  const extra = letters.filter(L => !(PRIO_LETTERS as readonly string[]).includes(L)).sort()
  const priority: PlanGuestPriorityRow[] = [
    ...PRIO_LETTERS.map(L => ({ letter: L as string | null, ...(prio.get(L) ?? { parties: 0, people: 0 }) })),
    ...extra.map(L => ({ letter: L as string | null, ...(prio.get(L) ?? { parties: 0, people: 0 }) })),
    { letter: null, ...none },
  ]

  return { sides, total, priority, review: all.review }
}
