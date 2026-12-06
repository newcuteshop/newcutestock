'use client'
// ===== ร้านผังงานแต่ง: ตัวเลขสรุปแขก/ตอบรับ (หัวแท็บแขก) =====
// นับเฉพาะแขกที่ไม่รอตรวจ ; จำนวนคน = ตัวเลขที่รู้ล่าสุด (มาจริง > ตอบรับ > เชิญ) ไม่นับกลุ่มที่ตอบว่าไม่มา
import { useMemo } from 'react'
import type { SeatParty } from '@/lib/seating'
import { partyCounts } from './partyBits'

export function rsvpCounts(parties: readonly SeatParty[]) {
  const c = { groups: 0, people: 0, adults: 0, kids: 0, yes: 0, no: 0, pending: 0, maybe: 0, noPork: 0, veg: 0, review: 0, assigned: 0 }
  for (const p of parties) {
    if (p.needs_review) { c.review++; continue }
    c.groups++
    if (p.rsvp === 'yes') c.yes++
    else if (p.rsvp === 'no') c.no++
    else if (p.rsvp === 'maybe') c.maybe++
    else c.pending++
    if (p.rsvp === 'no') continue
    const [a, k] = partyCounts(p)
    c.adults += a
    c.kids += k
    c.people += a + k
    if (p.no_pork) c.noPork++
    if (p.vegetarian) c.veg++
    if (p.table_id) c.assigned++
  }
  return c
}

function Stat({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div className="min-w-0 rounded-lg border border-gray-200 bg-white px-3 py-2">
      <p className="text-xs text-gray-600">{label}</p>
      <p className="text-lg font-semibold text-gray-900 leading-snug break-words">{value}</p>
      {hint && <p className="text-xs text-gray-500 break-words">{hint}</p>}
    </div>
  )
}

export default function RsvpSummary({ parties }: { parties: readonly SeatParty[] }) {
  const c = useMemo(() => rsvpCounts(parties), [parties])
  return (
    <section aria-label="สรุปแขก" className="grid grid-cols-2 gap-2 sm:grid-cols-4 xl:grid-cols-8">
      <div className="col-span-2">
        <Stat label="แขกทั้งหมด" value={`${c.groups} กลุ่ม / ${c.people} คน`} hint={`ผู้ใหญ่ ${c.adults} เด็ก ${c.kids} (ไม่นับที่ตอบไม่มา)`} />
      </div>
      <Stat label="มา" value={`${c.yes} กลุ่ม`} />
      <Stat label="ไม่มา" value={`${c.no} กลุ่ม`} />
      <Stat label="ยังไม่ตอบ" value={`${c.pending + c.maybe} กลุ่ม`} hint={c.maybe > 0 ? `ยังไม่แน่ใจ ${c.maybe}` : undefined} />
      <Stat label="ไม่ทานหมู" value={`${c.noPork} กลุ่ม`} />
      <Stat label="มังสวิรัติ" value={`${c.veg} กลุ่ม`} />
      <Stat label="รอตรวจ" value={`${c.review} รายการ`} />
    </section>
  )
}
