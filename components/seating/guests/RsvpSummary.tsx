'use client'
// ===== ร้านผังงานแต่ง: ตัวเลขสรุปแขก/ตอบรับ (หัวแท็บแขก) =====
// นับเป็น "คน" ทุกช่อง (บอสสั่ง 07/12/2569 "เปลี่ยนจากคำว่ากลุ่มเป็นคน") — นับเฉพาะแขกที่ไม่รอตรวจ
// จำนวนคนของแต่ละรายชื่อ = ตัวเลขที่รู้ล่าสุด (มาจริง > ตอบรับ > เชิญ) → มา + ไม่มา + ยังไม่ตอบ = แขกทั้งหมด
// ไม่ทานหมู/มังสวิรัติ = จำนวนคนในรายชื่อที่ติ๊กไว้ (ไม่นับรายชื่อที่ตอบไม่มา) — แบบเดียวกับใบสรุปโต๊ะ (print/TableSheetDoc)
import { useMemo } from 'react'
import type { SeatParty } from '@/lib/seating'
import { partyCounts } from './partyBits'

export function rsvpCounts(parties: readonly SeatParty[]) {
  const c = {
    rows: 0, total: 0, people: 0, adults: 0, kids: 0,
    yes: 0, no: 0, pending: 0, maybe: 0, noPork: 0, veg: 0, review: 0, assigned: 0,
  }
  for (const p of parties) {
    if (p.needs_review) { c.review++; continue }
    const [a, k] = partyCounts(p)
    const n = a + k
    c.rows++
    c.total += n
    if (p.rsvp === 'yes') c.yes += n
    else if (p.rsvp === 'no') c.no += n
    else if (p.rsvp === 'maybe') c.maybe += n
    else c.pending += n
    if (p.rsvp === 'no') continue
    c.adults += a
    c.kids += k
    c.people += n
    if (p.no_pork) c.noPork += n
    if (p.vegetarian) c.veg += n
    if (p.table_id) c.assigned += n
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
  // รายชื่อหนึ่งมีหลายคนได้ → บอกจำนวนรายชื่อเฉพาะตอนไม่เท่ากับจำนวนคน
  const rowsNote = c.rows !== c.total ? ` · ${c.rows} รายชื่อ` : ''
  return (
    <section aria-label="สรุปแขก" className="grid grid-cols-2 gap-2 sm:grid-cols-4 xl:grid-cols-8">
      <div className="col-span-2">
        <Stat
          label="แขกทั้งหมด"
          value={`${c.total} คน`}
          hint={`ไม่นับที่ตอบไม่มา ${c.people} คน (ผู้ใหญ่ ${c.adults} เด็ก ${c.kids})${rowsNote}`}
        />
      </div>
      <Stat label="มา" value={`${c.yes} คน`} />
      <Stat label="ไม่มา" value={`${c.no} คน`} />
      <Stat label="ยังไม่ตอบ" value={`${c.pending + c.maybe} คน`} hint={c.maybe > 0 ? `ยังไม่แน่ใจ ${c.maybe} คน` : undefined} />
      <Stat label="ไม่ทานหมู" value={`${c.noPork} คน`} />
      <Stat label="มังสวิรัติ" value={`${c.veg} คน`} />
      <Stat label="รอตรวจ" value={`${c.review} รายการ`} />
    </section>
  )
}
