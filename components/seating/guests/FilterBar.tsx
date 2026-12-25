'use client'
// ===== ร้านผังงานแต่ง: ตัวกรองแบบกลุ่ม + ค้นหาชื่อ/ชื่อเล่น/ชื่อคนในกลุ่ม/เบอร์ + เรียงลำดับ =====
// ค้นหาด้วยกติกาเดียวกับหน้าแขก (วรรณยุกต์ผิดก็เจอ) — เรียงตามความตรงก่อน ; ไม่ค้นหา = เรียงตามที่เลือก (ค่าเริ่มต้น ก–ฮ)
// 08/12/2569 บอส "สถานะต่างๆ ชัดเจนไม่ งง และลายตา": เลิกแถวชิปยาวที่ต้องเลื่อนข้าง → ตัวกรอง 5 กลุ่มที่เห็นครบ (ตัดบรรทัดเอง)
//   ตอบรับ · โต๊ะ · ฝ่าย (+ กลุ่ม) · ความสำคัญ (จากหมายเหตุ) · อื่นๆ (ชื่อซ้ำ/รอตรวจ/เช็คอิน/VIP/อาหาร/มีเด็ก)
//   เลือกได้กลุ่มละ 1 ค่า ทุกกลุ่มต้องตรงพร้อมกัน ; ตัวเลขในชิป = จำนวน "คน" ถ้าเลือกชิปนั้น (guestUx.facetCounts)
//   สีชิป = สีสถานะชุดเดียวกับป้ายในแถว (guestUx.TONE) ; เลือกอยู่ = พื้นสี + ขอบเข้ม ; มือถือ: ฝ่าย/ความสำคัญ/อื่นๆ พับไว้
// matchFilter/applyGuestView (ตัวกรองค่าเดียวแบบเดิม) ยังใช้ในหน้าต่างโต๊ะ (TableGuestsDialog)
// 09/12/2569 บอส "การค้นหาผมอยากได้แบบนี้ (Google Sheets) จะได้รู้ว่าอยู่ตรงแถวไหน ไม่ใช่การกรองโชว์แค่ชื่อนั้น":
//   ช่องค้นหาแยกเป็น GuestSearch — ค้นแล้ว "ไม่กรอง" รายการ: บอก "1 จาก 2" + ปุ่ม ▲ ▼ (Enter = ถัดไป, Shift+Enter = ก่อนหน้า)
//   กำลังค้นหา = ช่องค้นหาติดบนจอตอนเลื่อน (กด ▲ ▼ ต่อได้เลย) ; ตัวกรองยังใช้ได้ตามเดิม (FilterBar ไม่มีช่องค้นหาแล้ว)
import { useState, type ReactNode, type Ref } from 'react'
import clsx from 'clsx'
import {
  AlertTriangle, Armchair, Check, CheckCircle2, ChevronDown, ChevronUp, HelpCircle, Crown, Eye, Leaf, Plus, Search, SlidersHorizontal, Baby, X, Ban,
} from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import { ICON_SM } from '@/components/theme/icons'
import type { SeatGroup, SeatParty } from '@/lib/seating'
import { byFileOrder, matchTier, searchParties, seatQueryKey, thaiCollator } from '@/lib/seatingSearch'
import { naturalCompare } from './plan'
import { partyCounts } from './partyBits'
import {
  ALL_FACETS, TONE, facetPeople, isUnseated, matchFacets,
  type FacetCounts, type FacetCtx, type FacetKey, type GuestFacets, type ToneKey,
} from './guestUx'

export type GuestFilter =
  | 'all' | 'unassigned' | 'assigned' | 'yes' | 'no' | 'pending' | 'checked' | 'review' | 'dupname'
  | 'groom' | 'bride' | 'both' | 'vip' | 'no_pork' | 'veg' | 'kids' | 'nogroup' | `g:${string}`
export type GuestSort = 'file' | 'name' | 'table' | 'recent' | 'prio'

/** dups = แขกที่ชื่อซ้ำทุกตัวอักษร (dupNameCounts) — ตัวกรองค่าเดียวแบบเดิม (หน้าต่างโต๊ะ) */
export function matchFilter(p: SeatParty, f: GuestFilter, dups?: ReadonlyMap<string, number>): boolean {
  switch (f) {
    case 'all': return true
    // 11/12/2569 กติกาเดียวกับคิว "ยังไม่มีโต๊ะ" (เช็คอินแล้วแม้เคยตอบไม่มา/รอตรวจ = ต้องจัดโต๊ะ)
    case 'unassigned': return isUnseated(p)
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

/** คำค้นนี้ค้นจริงไหม (เบอร์ ≥ 3 หลัก / ชื่อ ≥ 2 ตัว) */
export function isSearching(query: string): boolean {
  const q = query.trim()
  if (!q) return false
  if (/^[\d\s+-]{3,}$/.test(q) && q.replace(/\D/g, '').length >= 3) return true
  return seatQueryKey(q).length >= 2
}

/** ค้นหาแบบ Google Sheets: id ของแถวที่ตรงคำค้น (กติกาเดียวกับ searchAndSort — ไม่กรอง ไม่เรียง) ; ยังไม่ได้ค้น/สั้นเกิน = null */
export function findHits(
  parties: readonly SeatParty[],
  query: string,
  words: ReadonlyMap<string, readonly string[]>,
): Set<string> | null {
  const q = query.trim()
  if (!q) return null
  if (/^[\d\s+-]{3,}$/.test(q)) {
    const d = q.replace(/\D/g, '')
    if (d.length >= 3) return new Set(parties.filter(p => (p.phone ?? '').replace(/\D/g, '').includes(d)).map(p => p.id))
  }
  const key = seatQueryKey(q)
  if (key.length < 2) return null
  const out = new Set<string>()
  for (const p of parties) if (matchTier(words.get(p.id) ?? [], key) !== 0) out.add(p.id)
  return out
}

/** ค้นหา + เรียง (ค้นหาอยู่ = เรียงตามความตรง) ; prio = id → อักษรความสำคัญ (เรียง 'prio') */
export function searchAndSort(
  base: readonly SeatParty[],
  query: string,
  sort: GuestSort,
  words: ReadonlyMap<string, readonly string[]>,
  codes: ReadonlyMap<string, string>,
  prio?: ReadonlyMap<string, string>,
): { rows: SeatParty[]; searching: boolean } {
  const q = query.trim()
  if (q) {
    if (/^[\d\s+-]{3,}$/.test(q)) {
      const d = q.replace(/\D/g, '')
      if (d.length >= 3) {
        return { rows: base.filter(p => (p.phone ?? '').replace(/\D/g, '').includes(d)).sort(byFileOrder), searching: true }
      }
    }
    if (seatQueryKey(q).length >= 2) {
      return { rows: searchParties(base, p => words.get(p.id) ?? [], q).map(r => r.row), searching: true }
    }
  }
  const rows = base.slice()
  if (sort === 'file') rows.sort(byFileOrder)
  else if (sort === 'name') rows.sort(byName)
  else if (sort === 'recent') rows.sort((a, b) => (a.created_at < b.created_at ? 1 : a.created_at > b.created_at ? -1 : 0) || byName(a, b))
  else if (sort === 'prio') {
    const k = (p: SeatParty) => prio?.get(p.id) ?? '~'
    rows.sort((a, b) => (k(a) < k(b) ? -1 : k(a) > k(b) ? 1 : 0) || byFileOrder(a, b))
  } else {
    rows.sort((a, b) => {
      const ca = a.table_id ? codes.get(a.table_id) ?? '?' : ''
      const cb = b.table_id ? codes.get(b.table_id) ?? '?' : ''
      return naturalCompare(ca, cb) || byFileOrder(a, b)
    })
  }
  return { rows, searching: false }
}

/** กรอง (ค่าเดียวแบบเดิม) + ค้นหา + เรียง */
export function applyGuestView(
  parties: readonly SeatParty[],
  filter: GuestFilter,
  query: string,
  sort: GuestSort,
  words: ReadonlyMap<string, readonly string[]>,
  codes: ReadonlyMap<string, string>,
  dups?: ReadonlyMap<string, number>,
): { rows: SeatParty[]; searching: boolean } {
  return searchAndSort(parties.filter(p => matchFilter(p, filter, dups)), query, sort, words, codes)
}

/** กรองแบบกลุ่ม + ค้นหา + เรียง — ค้นหาอยู่ = รายชื่อรอตรวจโผล่ได้ (ไม่ให้หาชื่อไม่เจอ) */
export function applyFacetView(
  parties: readonly SeatParty[],
  facets: GuestFacets,
  ctx: FacetCtx,
  query: string,
  sort: GuestSort,
  words: ReadonlyMap<string, readonly string[]>,
  codes: ReadonlyMap<string, string>,
): { rows: SeatParty[]; searching: boolean } {
  const searching = isSearching(query)
  return searchAndSort(parties.filter(p => matchFacets(p, facets, ctx, searching)), query, sort, words, codes, ctx.prio)
}

function byName(a: SeatParty, b: SeatParty): number {
  return thaiCollator.compare(a.name, b.name) || (a.id < b.id ? -1 : 1)
}

// ---------------------------------------------------------------------------
type IconT = LucideIcon
export interface ChipDef { value: string; label: string; tone: ToneKey; icon?: IconT; dot?: boolean }

export const RSVP_CHIPS: ChipDef[] = [
  { value: 'all', label: 'ทั้งหมด', tone: 'neutral' },
  { value: 'yes', label: 'มา', tone: 'yes', icon: Check },
  { value: 'no', label: 'ไม่มา', tone: 'no', icon: X },
  { value: 'pending', label: 'ยังไม่ตอบ', tone: 'pending', icon: HelpCircle },
]
const TABLE_CHIPS: ChipDef[] = [
  { value: 'all', label: 'ทั้งหมด', tone: 'neutral' },
  { value: 'unseated', label: 'ยังไม่มีโต๊ะ', tone: 'unseated', icon: Plus },
  { value: 'seated', label: 'มีโต๊ะแล้ว', tone: 'seated', icon: Armchair },
]
export const SIDE_CHIPS: ChipDef[] = [
  { value: 'all', label: 'ทั้งหมด', tone: 'neutral' },
  { value: 'groom', label: 'เจ้าบ่าว', tone: 'groom', dot: true },
  { value: 'bride', label: 'เจ้าสาว', tone: 'bride', dot: true },
  { value: 'both', label: 'ทั้งสองฝ่าย', tone: 'both', dot: true },
]
const OTHER_CHIPS: ChipDef[] = [
  { value: 'dup', label: 'ชื่อซ้ำ', tone: 'dup', icon: AlertTriangle },
  { value: 'review', label: 'รอตรวจ', tone: 'review', icon: Eye },
  { value: 'checked', label: 'เช็คอินแล้ว', tone: 'checked', icon: CheckCircle2 },
  { value: 'vip', label: 'VIP', tone: 'vip', icon: Crown },
  { value: 'no_pork', label: 'ไม่ทานหมู', tone: 'neutral', icon: Ban },
  { value: 'veg', label: 'มังสวิรัติ', tone: 'neutral', icon: Leaf },
  { value: 'kids', label: 'มีเด็ก', tone: 'neutral', icon: Baby },
]

/** ชิปตัวกรอง (ใช้ในหน้าจัดที่นั่งด้วย) */
export function FacetChip({ def, on, n, onClick }: { def: ChipDef; on: boolean; n: number; onClick: () => void }) {
  const tone = TONE[def.tone]
  const Icon = def.icon
  return (
    <button
      type="button"
      aria-pressed={on}
      onClick={onClick}
      className={clsx(
        'inline-flex min-h-[44px] items-center gap-1.5 whitespace-nowrap rounded-lg border px-3 text-sm transition-colors [@media(pointer:fine)]:min-h-[36px]',
        on ? clsx(tone.on, 'font-semibold') : 'border-gray-300 bg-white font-medium text-gray-700 active:bg-gray-100 [@media(hover:hover)]:hover:bg-gray-50',
      )}
    >
      {def.dot && <span aria-hidden="true" className={clsx('inline-block h-2.5 w-2.5 shrink-0 rounded-full', tone.dot)} />}
      {Icon && <Icon size={15} strokeWidth={2.4} aria-hidden="true" className={clsx('shrink-0', !on && tone.text)} />}
      {def.label}
      <span className={clsx('min-w-[1.5rem] rounded-full px-1.5 text-center text-xs font-semibold tabular-nums', on ? 'bg-white/80' : 'bg-gray-100 text-gray-600')}>
        {n}
      </span>
    </button>
  )
}

function Row({ label, children, className }: { label: string; children: ReactNode; className?: string }) {
  return (
    <div role="group" aria-label={label} className={clsx('flex flex-wrap items-center gap-1.5', className)}>
      <span className="w-full shrink-0 text-xs font-semibold text-gray-600 sm:w-[4.5rem]">{label}</span>
      {children}
    </div>
  )
}

/** ผลค้นหาแบบ Google Sheets (ไม่กรองรายการ) — n = จำนวนแถวที่ตรงในรายการที่เห็น · at = ผลที่กำลังดู (เริ่ม 0)
 *  hidden = ตรงแต่ตัวกรองซ่อนไว้ · review = ตรงแต่อยู่ในรายการรอตรวจด้านบน */
export interface FindState { n: number; at: number; hidden: number; review: number }

/** ช่องค้นหา + "1 จาก 2" + ▲ ▼ + เรียงลำดับ — sticky = ติดบนจอตอนเลื่อน (กำลังค้นหาอยู่) ; boxRef = กล่องที่ติดบนจอ (วัดความสูง) */
export function GuestSearch({
  query, onQuery, sort, onSort, prioLetters, find, onNext, onPrev, onShowAll, sticky = false, boxRef,
}: {
  query: string
  onQuery: (q: string) => void
  sort: GuestSort
  onSort: (s: GuestSort) => void
  prioLetters: readonly string[]
  find: FindState | null
  onNext: () => void
  onPrev: () => void
  /** ล้างตัวกรองให้เห็นแถวที่ตัวกรองซ่อนไว้ */
  onShowAll: () => void
  sticky?: boolean
  boxRef?: Ref<HTMLDivElement>
}) {
  const short = query.trim() !== '' && !isSearching(query) && seatQueryKey(query).length < 2
  const n = find?.n ?? 0
  const at = find && find.at >= 0 ? find.at : -1
  return (
    <div
      ref={boxRef}
      className={clsx('space-y-2', sticky && 'sticky top-0 z-20 -mx-2 border-b border-gray-200 bg-canvas px-2 pb-2 pt-2 sm:-mx-3 sm:px-3')}
    >
      <div className="flex flex-col gap-2 sm:flex-row">
        <div className="flex min-w-0 flex-1 items-center gap-1">
          <div className="relative min-w-0 flex-1">
            <Search {...ICON_SM} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-gray-500" />
            <input
              type="search"
              className="input pl-10 pr-11"
              placeholder="ค้นหาชื่อ ชื่อเล่น ชื่อคนในกลุ่ม หรือเบอร์"
              aria-label="ค้นหาแขก"
              aria-describedby={query ? 'guest-find-count' : undefined}
              autoComplete="off"
              enterKeyHint="search"
              value={query}
              onChange={e => onQuery(e.target.value)}
              onKeyDown={e => {
                if (e.key !== 'Enter' || e.nativeEvent.isComposing) return
                e.preventDefault()
                if (e.shiftKey) onPrev()
                else onNext()
              }}
            />
            {query && (
              <button type="button" className="btn-icon btn-icon-plain absolute right-0 top-1/2 -translate-y-1/2" aria-label="ล้างคำค้นหา" onClick={() => onQuery('')}>
                <X {...ICON_SM} />
              </button>
            )}
          </div>
          {query && find && (
            <>
              <span id="guest-find-count" className="shrink-0 whitespace-nowrap px-1 text-sm font-medium tabular-nums text-gray-800" aria-live="polite">
                {n === 0 ? 'ไม่พบ' : at >= 0 ? `${at + 1} จาก ${n}` : `พบ ${n}`}
              </span>
              <button type="button" className="btn-icon" aria-label="ผลก่อนหน้า" title="ก่อนหน้า (Shift+Enter)" disabled={n === 0} onClick={onPrev}>
                <ChevronUp {...ICON_SM} />
              </button>
              <button type="button" className="btn-icon" aria-label="ผลถัดไป" title="ถัดไป (Enter)" disabled={n === 0} onClick={onNext}>
                <ChevronDown {...ICON_SM} />
              </button>
            </>
          )}
        </div>
        <select className={clsx('input sm:w-52', sticky && 'hidden sm:block')} aria-label="เรียงลำดับ" value={sort} onChange={e => onSort(e.target.value as GuestSort)}>
          <option value="file">เรียงตามไฟล์รายชื่อ</option>
          <option value="name">เรียงชื่อ ก–ฮ</option>
          {prioLetters.length > 0 && <option value="prio">เรียงความสำคัญ A → C</option>}
          <option value="table">เรียงตามโต๊ะ</option>
          <option value="recent">เพิ่มล่าสุดก่อน</option>
        </select>
      </div>
      {short && <p className="text-xs text-gray-600">พิมพ์อย่างน้อย 2 ตัวอักษร</p>}
      {find && (find.hidden > 0 || find.review > 0) && (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-gray-700" role="status">
          {find.hidden > 0 && (
            <span className="flex flex-wrap items-center gap-2">
              พบอีก {find.hidden} รายชื่อที่ตัวกรองซ่อนไว้
              <button type="button" className="btn-secondary" onClick={onShowAll}>แสดงทุกรายชื่อ</button>
            </span>
          )}
          {find.review > 0 && <span>อยู่ในรายการรอตรวจด้านบน {find.review} รายชื่อ</span>}
        </div>
      )}
    </div>
  )
}

export default function FilterBar({
  facets, onFacets, counts, totals, groups, prioLetters,
}: {
  facets: GuestFacets
  onFacets: (f: GuestFacets) => void
  /** จำนวนตามตัวกรองที่เลือกอยู่ */
  counts: FacetCounts
  /** จำนวนเมื่อไม่กรอง (ซ่อนชิป "อื่นๆ" ที่เป็น 0 เสมอ) */
  totals: FacetCounts
  groups: readonly SeatGroup[]
  prioLetters: readonly string[]
}) {
  const [more, setMore] = useState(false)
  const set = (k: FacetKey, v: string) => onFacets({ ...facets, [k]: v } as GuestFacets)
  const moreActive = (['side', 'group', 'prio', 'other'] as FacetKey[]).filter(k => facets[k] !== ALL_FACETS[k]).length
  const openMore = more || moreActive > 0
  const others = OTHER_CHIPS.filter(c => facets.other === c.value || facetPeople(totals, 'other', c.value) > 0)
  const prioChips: ChipDef[] = prioLetters.length === 0 ? [] : [
    { value: 'all', label: 'ทั้งหมด', tone: 'neutral' },
    ...prioLetters.map(l => ({ value: l, label: l, tone: (l === 'A' ? 'prioA' : l === 'B' ? 'prioB' : 'prioC') as ToneKey, dot: true })),
    ...(facetPeople(totals, 'prio', 'none') > 0 ? [{ value: 'none', label: 'ไม่ระบุ', tone: 'neutral' as ToneKey }] : []),
  ]

  return (
    <div className="space-y-3">
      <div className="grid gap-x-6 gap-y-2.5 rounded-xl border border-gray-200 bg-white p-3 2xl:grid-cols-2" aria-label="ตัวกรองแขก">
        <Row label="ตอบรับ">
          {RSVP_CHIPS.map(c => (
            <FacetChip key={c.value} def={c} on={facets.rsvp === c.value} n={facetPeople(counts, 'rsvp', c.value)} onClick={() => set('rsvp', c.value)} />
          ))}
        </Row>
        <Row label="โต๊ะ">
          {TABLE_CHIPS.map(c => (
            <FacetChip key={c.value} def={c} on={facets.table === c.value} n={facetPeople(counts, 'table', c.value)} onClick={() => set('table', c.value)} />
          ))}
        </Row>

        <button
          type="button"
          className="btn-ghost justify-start sm:hidden"
          aria-expanded={openMore}
          onClick={() => setMore(v => !v)}
        >
          <SlidersHorizontal {...ICON_SM} />
          ตัวกรองเพิ่มเติม (ฝ่าย · ความสำคัญ · อื่นๆ){moreActive > 0 ? ` — เลือกอยู่ ${moreActive}` : ''}
          <ChevronDown {...ICON_SM} className={clsx('transition-transform', openMore && 'rotate-180')} />
        </button>

        <Row label="ฝ่าย" className={clsx(!openMore && 'hidden sm:flex')}>
          {SIDE_CHIPS.map(c => (
            <FacetChip key={c.value} def={c} on={facets.side === c.value} n={facetPeople(counts, 'side', c.value)} onClick={() => set('side', c.value)} />
          ))}
          {groups.length > 0 && (
            <select
              className="input min-h-[44px] w-auto min-w-[11rem] max-w-full [@media(pointer:fine)]:min-h-[36px] [@media(pointer:fine)]:py-1"
              aria-label="กลุ่ม"
              value={facets.group}
              onChange={e => set('group', e.target.value)}
            >
              <option value="all">ทุกกลุ่ม</option>
              {groups.map(g => <option key={g.id} value={g.id}>{g.name} ({facetPeople(counts, 'group', g.id)} คน)</option>)}
              <option value="none">ไม่มีกลุ่ม ({facetPeople(counts, 'group', 'none')} คน)</option>
            </select>
          )}
        </Row>
        {prioChips.length > 0 && (
          <Row label="ความสำคัญ" className={clsx(!openMore && 'hidden sm:flex')}>
            {prioChips.map(c => (
              <FacetChip key={c.value} def={c} on={facets.prio === c.value} n={facetPeople(counts, 'prio', c.value)} onClick={() => set('prio', c.value)} />
            ))}
          </Row>
        )}
        {others.length > 0 && (
          <Row label="อื่นๆ" className={clsx(!openMore && 'hidden sm:flex', '2xl:col-span-2')}>
            {others.map(c => (
              <FacetChip key={c.value} def={c} on={facets.other === c.value} n={facetPeople(counts, 'other', c.value)}
                onClick={() => set('other', facets.other === c.value ? 'none' : c.value)} />
            ))}
          </Row>
        )}
      </div>
    </div>
  )
}
