'use client'
// ===== ร้านผังงานแต่ง: ตัวเลขสรุปแขก/ตอบรับ/โต๊ะ (หัวแท็บแขก) =====
// นับเป็น "คน" ทุกช่อง (บอสสั่ง 07/12/2569 "เปลี่ยนจากคำว่ากลุ่มเป็นคน") — นับเฉพาะแขกที่ไม่รอตรวจ (ยกเว้นช่องรอตรวจ)
// จำนวนคนของแต่ละรายชื่อ = ตัวเลขที่รู้ล่าสุด (มาจริง > ตอบรับ > เชิญ) → มา + ไม่มา + ยังไม่ตอบ = แขกทั้งหมด
// ไม่ทานหมู/มังสวิรัติ = จำนวนคนในรายชื่อที่ติ๊กไว้ (ไม่นับรายชื่อที่ตอบไม่มา) — แบบเดียวกับใบสรุปโต๊ะ (print/TableSheetDoc)
// 08/12/2569 บอส "สถานะต่างๆ ชัดเจนไม่ งง": การ์ดสีตามสถานะ (ไอคอนสี ชุดเดียวกับป้ายในแถว) และแตะการ์ด = กรองรายชื่อตามนั้น
//   ตัวเลขบนการ์ด = facetCounts แบบไม่กรอง → เท่ากับตัวเลขในชิปและจำนวนในรายการหลังแตะเสมอ ; การ์ดที่ตรงกับตัวกรองอยู่ = พื้นสี + ขอบเข้ม
import { useMemo } from 'react'
import clsx from 'clsx'
import { Armchair, Ban, Check, HelpCircle, Eye, Leaf, Plus, Users, X } from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import type { SeatParty } from '@/lib/seating'
import {
  ALL_FACETS, TONE, facetPeople, rsvpCounts, sameFacets,
  type FacetCounts, type GuestFacets, type ToneKey,
} from './guestUx'

export { rsvpCounts }

type IconT = LucideIcon
interface Card { key: string; label: string; tone: ToneKey; icon: IconT; value: number; hint?: string; facets: GuestFacets }

export default function RsvpSummary({
  parties, totals, facets, onPick,
}: {
  parties: readonly SeatParty[]
  /** facetCounts ตอนไม่กรอง */
  totals: FacetCounts
  facets: GuestFacets
  onPick: (f: GuestFacets) => void
}) {
  const c = useMemo(() => rsvpCounts(parties), [parties])
  const reviewRows = totals.other.get('review')?.rows ?? 0
  const cards: Card[] = [
    {
      key: 'total', label: 'แขกทั้งหมด', tone: 'neutral', icon: Users, value: facetPeople(totals, 'rsvp', 'all'),
      // 11/12/2569 ตอบไม่มาแต่เช็คอินแล้ว = นั่งจริง (นับใน "ตัดคนไม่มาแล้ว" ด้วย) → บอกจำนวนไว้ ไม่ให้งงว่าทำไม ทั้งหมด − ไม่มา ไม่เท่ากับตัวเลขนี้
      hint: `ตัดคนไม่มาแล้ว เหลือ ${c.people} คน` + (c.noArrived > 0 ? ` (รวมตอบไม่มาแต่เช็คอินแล้ว ${c.noArrived} คน)` : ''), facets: ALL_FACETS,
    },
    { key: 'yes', label: 'มา', tone: 'yes', icon: Check, value: facetPeople(totals, 'rsvp', 'yes'), facets: { ...ALL_FACETS, rsvp: 'yes' } },
    { key: 'no', label: 'ไม่มา', tone: 'no', icon: X, value: facetPeople(totals, 'rsvp', 'no'), facets: { ...ALL_FACETS, rsvp: 'no' } },
    {
      key: 'pending', label: 'ยังไม่ตอบ', tone: 'pending', icon: HelpCircle, value: facetPeople(totals, 'rsvp', 'pending'),
      hint: c.maybe > 0 ? `ยังไม่แน่ใจ ${c.maybe} คน` : undefined, facets: { ...ALL_FACETS, rsvp: 'pending' },
    },
    { key: 'unseated', label: 'ยังไม่มีโต๊ะ', tone: 'unseated', icon: Plus, value: facetPeople(totals, 'table', 'unseated'), facets: { ...ALL_FACETS, table: 'unseated' } },
    { key: 'seated', label: 'มีโต๊ะแล้ว', tone: 'seated', icon: Armchair, value: facetPeople(totals, 'table', 'seated'), facets: { ...ALL_FACETS, table: 'seated' } },
    {
      key: 'review', label: 'รอตรวจ', tone: 'review', icon: Eye, value: facetPeople(totals, 'other', 'review'),
      hint: reviewRows > 0 ? `${reviewRows} รายชื่อ` : undefined, facets: { ...ALL_FACETS, other: 'review' },
    },
    { key: 'no_pork', label: 'ไม่ทานหมู', tone: 'neutral', icon: Ban, value: facetPeople(totals, 'other', 'no_pork'), facets: { ...ALL_FACETS, other: 'no_pork' } },
    { key: 'veg', label: 'มังสวิรัติ', tone: 'neutral', icon: Leaf, value: facetPeople(totals, 'other', 'veg'), facets: { ...ALL_FACETS, other: 'veg' } },
  ]
  return (
    <section aria-label="สรุปแขก (แตะเพื่อกรองรายชื่อ)" className="grid grid-cols-3 gap-2 sm:grid-cols-5 xl:grid-cols-9">
      {cards.map(k => {
        const on = sameFacets(facets, k.facets)
        const tone = TONE[k.tone]
        const Icon = k.icon
        return (
          <button
            key={k.key}
            type="button"
            aria-pressed={on}
            onClick={() => onPick(k.facets)}
            title={k.key === 'total' ? `ผู้ใหญ่ ${c.adults} · เด็ก ${c.kids} (ตัดคนที่ตอบไม่มาแล้ว)` : undefined}
            className={clsx(
              'relative flex min-h-[72px] min-w-0 flex-col items-start rounded-xl border px-3 py-2 text-left transition-colors',
              on ? tone.on : 'border-gray-200 bg-white active:bg-gray-100 [@media(hover:hover)]:hover:bg-gray-50',
            )}
          >
            <span className="flex min-h-[32px] w-full min-w-0 items-center gap-1.5 w1400:min-h-0">
              <span aria-hidden="true" className={clsx('inline-grid h-6 w-6 shrink-0 place-items-center rounded-md border', tone.chip)}>
                <Icon size={14} strokeWidth={2.5} />
              </span>
              <span className={clsx('min-w-0 break-words text-xs leading-4', on ? 'font-semibold' : 'text-gray-600')}>{k.label}</span>
            </span>
            <span className="mt-1 text-lg font-bold leading-snug text-gray-900 tabular-nums">
              {k.value} <span className="text-sm font-semibold">คน</span>
            </span>
            {k.hint && <span className={clsx('max-w-full break-words text-xs leading-4', on ? '' : 'text-gray-500')}>{k.hint}</span>}
          </button>
        )
      })}
    </section>
  )
}
