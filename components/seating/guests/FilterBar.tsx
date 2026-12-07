'use client'
// ===== ร้านผังงานแต่ง: ตัวกรอง (ชิปพร้อมจำนวน) + ค้นหาชื่อ/ชื่อเล่น/ชื่อคนในกลุ่ม/เบอร์ + เรียงลำดับ =====
// ค้นหาด้วยกติกาเดียวกับหน้าแขก (วรรณยุกต์ผิดก็เจอ) — เรียงตามความตรงก่อน ; ไม่ค้นหา = เรียงตามที่เลือก (ค่าเริ่มต้น ก–ฮ)
import { useMemo } from 'react'
import { Search, X } from 'lucide-react'
import { ICON_SM } from '@/components/theme/icons'
import type { SeatGroup, SeatParty } from '@/lib/seating'
import { searchParties, seatQueryKey, thaiCollator } from '@/lib/seatingSearch'
import { naturalCompare } from './plan'
import { partyCounts } from './partyBits'

export type GuestFilter =
  | 'all' | 'unassigned' | 'assigned' | 'yes' | 'no' | 'pending' | 'checked' | 'review' | 'dupname'
  | 'groom' | 'bride' | 'both' | 'vip' | 'no_pork' | 'veg' | 'kids' | 'nogroup' | `g:${string}`
export type GuestSort = 'name' | 'table' | 'recent'

const BASE_FILTERS: { key: GuestFilter; label: string }[] = [
  { key: 'all', label: 'ทั้งหมด' },
  { key: 'unassigned', label: 'ยังไม่มีโต๊ะ' },
  { key: 'assigned', label: 'มีโต๊ะแล้ว' },
  { key: 'yes', label: 'มา' },
  { key: 'no', label: 'ไม่มา' },
  { key: 'pending', label: 'ยังไม่ตอบ' },
  { key: 'checked', label: 'เช็คอินแล้ว' },
  { key: 'review', label: 'รอตรวจ' },
  { key: 'dupname', label: 'ชื่อซ้ำ' },
  { key: 'groom', label: 'ฝ่ายเจ้าบ่าว' },
  { key: 'bride', label: 'ฝ่ายเจ้าสาว' },
  { key: 'both', label: 'ทั้งสองฝ่าย' },
  { key: 'vip', label: 'VIP' },
  { key: 'no_pork', label: 'ไม่ทานหมู' },
  { key: 'veg', label: 'มังสวิรัติ' },
  { key: 'kids', label: 'มีเด็ก' },
]

/** dups = แขกที่ชื่อซ้ำทุกตัวอักษร (dupNameCounts) */
export function matchFilter(p: SeatParty, f: GuestFilter, dups?: ReadonlyMap<string, number>): boolean {
  switch (f) {
    case 'all': return true
    case 'unassigned': return !p.table_id && !p.needs_review && p.rsvp !== 'no'
    case 'assigned': return !!p.table_id
    case 'yes': return p.rsvp === 'yes'
    case 'no': return p.rsvp === 'no'
    case 'pending': return p.rsvp === 'pending' || p.rsvp === 'maybe'
    case 'checked': return !!p.checked_in_at
    case 'review': return p.needs_review
    case 'dupname': return !!dups?.has(p.id)
    case 'groom':
    case 'bride':
    case 'both': return p.side === f
    case 'vip': return p.vip
    case 'no_pork': return p.no_pork
    case 'veg': return p.vegetarian
    case 'kids': return partyCounts(p)[1] > 0
    case 'nogroup': return !p.group_id
    default: return p.group_id === f.slice(2)
  }
}

/** กรอง + ค้นหา + เรียง (ค้นหาอยู่ = เรียงตามความตรง) */
export function applyGuestView(
  parties: readonly SeatParty[],
  filter: GuestFilter,
  query: string,
  sort: GuestSort,
  words: ReadonlyMap<string, readonly string[]>,
  codes: ReadonlyMap<string, string>,
  dups?: ReadonlyMap<string, number>,
): { rows: SeatParty[]; searching: boolean } {
  const base = parties.filter(p => matchFilter(p, filter, dups))
  const q = query.trim()
  if (q) {
    if (/^[\d\s+-]{3,}$/.test(q)) {
      const d = q.replace(/\D/g, '')
      if (d.length >= 3) {
        return { rows: base.filter(p => (p.phone ?? '').replace(/\D/g, '').includes(d)).sort(byName), searching: true }
      }
    }
    if (seatQueryKey(q).length >= 2) {
      return { rows: searchParties(base, p => words.get(p.id) ?? [], q).map(r => r.row), searching: true }
    }
  }
  const rows = base.slice()
  if (sort === 'name') rows.sort(byName)
  else if (sort === 'recent') rows.sort((a, b) => (a.created_at < b.created_at ? 1 : a.created_at > b.created_at ? -1 : 0) || byName(a, b))
  else {
    rows.sort((a, b) => {
      const ca = a.table_id ? codes.get(a.table_id) ?? '?' : ''
      const cb = b.table_id ? codes.get(b.table_id) ?? '?' : ''
      return naturalCompare(ca, cb) || byName(a, b)
    })
  }
  return { rows, searching: false }
}

function byName(a: SeatParty, b: SeatParty): number {
  return thaiCollator.compare(a.name, b.name) || (a.id < b.id ? -1 : 1)
}

export default function FilterBar({
  parties, groups, filter, onFilter, query, onQuery, sort, onSort, dups,
}: {
  parties: readonly SeatParty[]
  dups?: ReadonlyMap<string, number>
  groups: readonly SeatGroup[]
  filter: GuestFilter
  onFilter: (f: GuestFilter) => void
  query: string
  onQuery: (q: string) => void
  sort: GuestSort
  onSort: (s: GuestSort) => void
}) {
  const chips = useMemo(() => {
    const list: { key: GuestFilter; label: string; dot?: string; n: number }[] = [
      ...BASE_FILTERS.map(f => ({ ...f, n: 0 })),
      ...groups.map(g => ({ key: `g:${g.id}` as GuestFilter, label: g.name, dot: g.color, n: 0 })),
      ...(groups.length > 0 ? [{ key: 'nogroup' as GuestFilter, label: 'ไม่มีกลุ่ม', n: 0 }] : []),
    ]
    for (const c of list) c.n = parties.reduce((s, p) => s + (matchFilter(p, c.key, dups) ? 1 : 0), 0)
    return list.filter(c => c.key !== 'dupname' || c.n > 0 || filter === 'dupname')
  }, [parties, groups, dups, filter])
  const short = query.trim() !== '' && seatQueryKey(query).length < 2 && !/^[\d\s+-]{3,}$/.test(query.trim())

  return (
    <div className="space-y-2">
      <div className="flex flex-col gap-2 sm:flex-row">
        <div className="relative flex-1 min-w-0">
          <Search {...ICON_SM} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-gray-500" />
          <input
            type="search"
            className="input pl-10 pr-11"
            placeholder="ค้นหาชื่อ ชื่อเล่น ชื่อคนในกลุ่ม หรือเบอร์"
            aria-label="ค้นหาแขก"
            autoComplete="off"
            enterKeyHint="search"
            value={query}
            onChange={e => onQuery(e.target.value)}
          />
          {query && (
            <button type="button" className="btn-icon btn-icon-plain absolute right-0 top-1/2 -translate-y-1/2" aria-label="ล้างคำค้นหา" onClick={() => onQuery('')}>
              <X {...ICON_SM} />
            </button>
          )}
        </div>
        <select className="input sm:w-48" aria-label="เรียงลำดับ" value={sort} onChange={e => onSort(e.target.value as GuestSort)}>
          <option value="name">เรียงชื่อ ก–ฮ</option>
          <option value="table">เรียงตามโต๊ะ</option>
          <option value="recent">เพิ่มล่าสุดก่อน</option>
        </select>
      </div>
      {short && <p className="text-xs text-gray-600">พิมพ์อย่างน้อย 2 ตัวอักษร</p>}
      <div className="lift-scroll -mx-1 flex gap-2 overflow-x-auto px-1 pb-1 [--lift-scroll-pt:6px]" role="group" aria-label="ตัวกรองแขก">
        {chips.map(c => {
          const on = filter === c.key
          return (
            <button
              key={c.key}
              type="button"
              aria-pressed={on}
              onClick={() => onFilter(c.key)}
              className="chip-toggle lift-hover lift-tab shrink-0"
            >
              {c.dot && <span aria-hidden="true" className="inline-block h-2.5 w-2.5 rounded-full border border-black/10" style={{ backgroundColor: c.dot }} />}
              {c.label}
              <span className="text-gray-500">({c.n})</span>
            </button>
          )
        })}
      </div>
    </div>
  )
}
