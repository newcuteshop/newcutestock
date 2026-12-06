// ===== ร้านผังงานแต่ง: ที่อยู่หน้าแขก (สำเนาเล็กของ seatEventPath / seatPartyPath / seatRsvpPath ใน lib/seating.ts) =====
// หน้าแขกครั้งแรกไม่โหลด lib/seating.ts ทั้งก้อน (งบขนาดหน้า §13.1) จึงมีสำเนาที่นี่ — tools/seat-tests/i18n.test.mjs ตรวจว่าตรงกับของจริง
// ไม่มี import ตอนรัน

const enc = (s: string) => encodeURIComponent(s)

export function guestEventPath(slug: string): string {
  return `/seat/${enc(slug)}`
}
export function guestPartyPath(slug: string, token: string): string {
  return `/seat/${enc(slug)}/p/${enc(token)}`
}
export function guestRsvpPath(slug: string): string {
  return `/seat/${enc(slug)}/rsvp`
}
