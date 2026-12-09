'use client'
// ===== ร้านผังงานแต่ง: รายชื่อแขก — แถวตาราง (จอ ≥ lg) / การ์ด (มือถือ/iPad แนวตั้งแคบ) ใน DOM ชุดเดียว =====
// 08/12/2569 บอส "การจัดแขกลงโต๊ะต้องง่ายและสะดวก สถานะต่างๆ ชัดเจนไม่ งง และลายตา":
// - ทุกแถวมีปุ่มโต๊ะ: ยังไม่มีโต๊ะ = ปุ่มส้ม "+ เลือกโต๊ะ" · มีโต๊ะ = รหัสโต๊ะสีโซน → แตะ = หน้าต่างเลือกโต๊ะ (TablePicker)
// - ชื่อตัวหนา + ความสำคัญ (A/B/C) ; บรรทัดล่าง = ชื่อเล่น · กลุ่ม · หมายเหตุ ; ป้าย (ชื่อซ้ำ/รอตรวจ/เช็คอิน/อาหาร) ใต้ชื่อ
// - ช่องติ๊กทุกแถว (44px) + ติ๊กหัวตาราง = เลือกทั้งหมดที่กรองอยู่ (ไม่ใช่แค่ที่แสดง) ; หัวตารางติดบนเวลาเลื่อน
// - แสดงทีละ 150 แถว เลื่อนใกล้ท้ายแล้วเติมเอง (แขก 800+ ไม่หน่วง) ; แถว memo — จัดโต๊ะ 1 คนวาดใหม่แค่แถวนั้น
// - ไม่รีเซ็ตจำนวนที่แสดงเมื่อแถวหายจากรายการ (จัดโต๊ะแล้วหายจากตัวกรอง "ยังไม่มีโต๊ะ") — รีเซ็ตเฉพาะเมื่อเปลี่ยนตัวกรอง/การเรียง
// 08/12/2569 บอส "ชื่อนี้ซ้ำกับอะไร ... มีชื่อซ้ำต้องมีปุ่มกดเป็นดร็อปดาวน์ลงมา เพื่อจะได้เข้าไปแก้ไขได้":
// - ป้าย "ชื่อซ้ำ N รายการ ▾" เป็นปุ่ม → กางรายการทุกรายการที่ชื่อเดียวกัน (รวมรายการนี้) ใต้แถว
//   แต่ละรายการบอกจุดต่าง (ชื่อเล่น/กลุ่ม/ฝ่าย/คน/ตอบรับ/โต๊ะ/เบอร์/หมายเหตุ/เพิ่มจากไหน เมื่อไร) + ปุ่ม "แก้ไข" (หน้าต่างแขกเดิม — แก้ชื่อ/ลบได้)
// 09/12/2569 บอส "การค้นหาอยากได้แบบ Google Sheets จะได้รู้ว่าอยู่ตรงแถวไหน ไม่ใช่การกรอง":
// - ค้นหาไม่กรองรายการ: แถวที่ตรงคำค้น (hits) = พื้นเหลืองอ่อน ; ผลที่กำลังดู (current) = กรอบส้มเข้ม ค้างไว้จนเลื่อนไปผลอื่น
// - กด ▲ ▼ / Enter (jump เปลี่ยน) → เลื่อนไปที่แถวนั้นกลางจอ ; ยังไม่ได้แสดงถึง (เกิน 150 แถวแรก) = แสดงเพิ่มให้เองก่อน
// - หัวตารางติดใต้ช่องค้นหา (ช่องค้นหาติดบนจอตอนค้นหา — ความสูงมาจาก --guest-search-h ของ GuestsTab)
import { memo, useEffect, useRef, useState } from 'react'
import clsx from 'clsx'
import { AlertTriangle, ChevronDown, Pencil, Trash2 } from 'lucide-react'
import type { LayoutDoc, SeatGroup, SeatParty } from '@/lib/seating'
import { formatThaiDateTime } from '@/lib/format'
import { CheckinTick, FlagChips, GroupDot, PriorityBadge, RsvpChip, SideTag, sizeText } from './partyBits'
import { TONE, noteWithoutPriority } from './guestUx'
import { seatTextOf } from './chairMoves'
import TableButton, { type TableInfo, type TableInfoSet } from './TableButton'

const PAGE = 150
const COLS = 'lg:grid-cols-[2.75rem_minmax(0,2.4fr)_minmax(0,1fr)_5.5rem_minmax(0,1fr)_minmax(10.5rem,1.2fr)]'

export interface GuestListProps {
  rows: readonly SeatParty[]
  /** เปลี่ยนเมื่อเปลี่ยนตัวกรอง/การเรียง → กลับไปแสดงหน้าแรก (คำค้นไม่กรองแล้ว — ไม่รีเซ็ต) */
  resetKey: string
  doc: LayoutDoc | null
  /** งานนี้นับเด็กเป็นที่นั่ง (ข้อความที่นั่ง = เก้าอี้ที่ใช้อยู่จริง) */
  kts: boolean
  groupsById: ReadonlyMap<string, SeatGroup>
  selected: ReadonlySet<string>
  onToggle: (id: string) => void
  onToggleAll: (ids: string[], on: boolean) => void
  onOpen: (p: SeatParty) => void
  /** ลบรายการ (หน้าต่างลบเดิม — ต้องใส่เหตุผล) — ใช้ในรายการชื่อซ้ำ */
  onDelete?: (p: SeatParty) => void
  onPickTable: (id: string) => void
  pending: ReadonlySet<string>
  /** แขกที่ชื่อซ้ำทุกตัวอักษร → จำนวนรายการที่ใช้ชื่อนี้ */
  dups?: ReadonlyMap<string, number>
  /** แขกที่ชื่อซ้ำทุกตัวอักษร → ทุกรายการที่ใช้ชื่อนี้ (dupNameGroups — จากแขกทั้งงาน ไม่ใช่แค่ที่กรองอยู่) */
  dupGroups?: ReadonlyMap<string, readonly SeatParty[]>
  prio: ReadonlyMap<string, string>
  info: TableInfoSet
  locked: boolean
  /** ค้นหาแบบ Google Sheets: แถวที่ตรงคำค้น (ไม่กรองรายการ) */
  hits?: ReadonlySet<string>
  /** ผลค้นหาที่กำลังดู */
  current?: string | null
  /** เปลี่ยนทุกครั้งที่กด ▲ ▼ / Enter (n เพิ่มเสมอ — กดซ้ำผลเดิมก็เลื่อนกลับไปหา) */
  jump?: { id: string; n: number } | null
}

/** id ของแถวใน DOM — ผลค้นหาเลื่อนไปที่นี่ */
export const guestRowDomId = (id: string): string => `guest-row-${id}`

export default function GuestList(props: GuestListProps) {
  const { rows, resetKey, selected, onToggleAll, jump } = props
  const [limit, setLimit] = useState(PAGE)
  const sentinel = useRef<HTMLLIElement | null>(null)
  // แถวที่กำลังพาไป (ผลค้นหา) — ยังไม่ถึงในรายการที่แสดง = แสดงเพิ่มก่อนแล้วค่อยเลื่อน
  const [target, setTarget] = useState<string | null>(null)
  const targetRef = useRef(target)
  useEffect(() => { targetRef.current = target })
  useEffect(() => { if (!targetRef.current) setLimit(PAGE) }, [resetKey])
  useEffect(() => { if (jump) setTarget(jump.id) }, [jump])
  useEffect(() => {
    if (!target) return
    const idx = rows.findIndex(r => r.id === target)
    if (idx < 0) { setTarget(null); return }
    if (idx >= limit) { setLimit(l => Math.max(l, idx + 1 + 30)); return }
    const el = typeof document !== 'undefined' ? document.getElementById(guestRowDomId(target)) : null
    setTarget(null)
    if (!el) return
    const still = typeof window !== 'undefined' && !!window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches
    el.scrollIntoView({ block: 'center', behavior: still ? 'auto' : 'smooth' })
  }, [target, rows, limit])
  const shown = rows.slice(0, limit)
  const more = rows.length > limit
  let picked = 0
  for (const p of rows) if (selected.has(p.id)) picked++
  const allOn = rows.length > 0 && picked === rows.length
  const someOn = picked > 0 && !allOn
  const headBox = useRef<HTMLInputElement | null>(null)
  useEffect(() => { if (headBox.current) headBox.current.indeterminate = someOn }, [someOn])

  // เลื่อนใกล้ท้ายรายการ → แสดงเพิ่มเอง
  useEffect(() => {
    const el = sentinel.current
    if (!el || !more || typeof IntersectionObserver === 'undefined') return
    const io = new IntersectionObserver(es => {
      if (es.some(e => e.isIntersecting)) setLimit(l => l + PAGE)
    }, { rootMargin: '800px 0px' })
    io.observe(el)
    return () => io.disconnect()
  }, [more, limit])

  if (rows.length === 0) {
    return (
      <div className="empty-state rounded-xl border border-dashed border-gray-300 bg-white">
        <p className="empty-state-title">ไม่พบแขกตามที่เลือก</p>
        <p className="text-sm text-gray-600">ลองเปลี่ยนตัวกรอง</p>
      </div>
    )
  }

  return (
    <div className="lg:rounded-xl lg:border lg:border-gray-200 lg:bg-white">
      {/* หัวตาราง (จอใหญ่) — ติดบนเวลาเลื่อน (ใต้ช่องค้นหาที่ติดบนจออยู่) */}
      <div className={clsx('sticky top-[var(--guest-search-h,0px)] z-10 hidden items-center gap-x-3 rounded-t-xl border-b border-gray-200 bg-gray-50 px-3 py-1.5 text-xs font-semibold text-gray-600 lg:grid', COLS)}>
        <label className="-my-1 flex h-11 w-11 cursor-pointer items-center justify-center">
          <input
            ref={headBox}
            type="checkbox"
            className="h-5 w-5"
            aria-label={`เลือกทั้งหมดที่กรองอยู่ (${rows.length} รายชื่อ)`}
            checked={allOn}
            onChange={e => onToggleAll(rows.map(p => p.id), e.target.checked)}
          />
        </label>
        <span aria-hidden="true">ชื่อ</span>
        <span aria-hidden="true">ฝ่าย</span>
        <span aria-hidden="true" className="text-right">คน</span>
        <span aria-hidden="true">ตอบรับ</span>
        <span aria-hidden="true">โต๊ะ</span>
      </div>
      <ul aria-label="รายชื่อแขก">
        {shown.map(p => (
          <GuestRow
            key={p.id}
            p={p}
            group={p.group_id ? props.groupsById.get(p.group_id) : undefined}
            selected={selected.has(p.id)}
            pending={props.pending.has(p.id)}
            dup={props.dups?.get(p.id)}
            dupRows={props.dupGroups?.get(p.id)}
            hit={props.current === p.id ? 2 : props.hits?.has(p.id) ? 1 : 0}
            groupsById={props.groupsById}
            infoSet={props.info}
            prio={props.prio.get(p.id)}
            info={p.table_id ? props.info.byId.get(p.table_id) : undefined}
            doc={props.doc}
            kts={props.kts}
            locked={props.locked}
            onToggle={props.onToggle}
            onOpen={props.onOpen}
            onDelete={props.onDelete}
            onPickTable={props.onPickTable}
          />
        ))}
        {more && (
          <li ref={sentinel} className="px-3 py-3">
            <button type="button" className="btn-secondary w-full" onClick={() => setLimit(l => l + PAGE)}>
              แสดงเพิ่ม ({rows.length - limit} รายชื่อ)
            </button>
          </li>
        )}
      </ul>
      <span className="sr-only" aria-live="polite">{selected.size > 0 ? `เลือกแล้ว ${selected.size} รายชื่อ` : ''}</span>
    </div>
  )
}

const GuestRow = memo(function GuestRow({
  p, group, selected, pending, dup, dupRows, hit, groupsById, infoSet, prio, info, doc, kts, locked, onToggle, onOpen, onDelete, onPickTable,
}: {
  p: SeatParty
  group: SeatGroup | undefined
  selected: boolean
  pending: boolean
  dup: number | undefined
  dupRows: readonly SeatParty[] | undefined
  /** ผลค้นหา: 0 = ไม่ตรง · 1 = ตรงคำค้น · 2 = ผลที่กำลังดู */
  hit: 0 | 1 | 2
  groupsById: ReadonlyMap<string, SeatGroup>
  infoSet: TableInfoSet
  prio: string | undefined
  info: TableInfo | undefined
  doc: LayoutDoc | null
  kts: boolean
  locked: boolean
  onToggle: (id: string) => void
  onOpen: (p: SeatParty) => void
  onDelete: ((p: SeatParty) => void) | undefined
  onPickTable: (id: string) => void
}) {
  const note = noteWithoutPriority(p.note)
  const seat = p.table_id && p.chairs ? seatTextOf(doc, p, kts) : ''
  const [dupOpen, setDupOpen] = useState(false)
  const dupList = dupRows && dupRows.length > 1 ? dupRows : undefined
  const showDups = dupOpen && !!dupList
  const dupPanelId = `dup-${p.id}`
  return (
    <li
      id={guestRowDomId(p.id)}
      aria-current={hit === 2 ? 'true' : undefined}
      className={clsx(
        'mb-2 grid grid-cols-[2.75rem_minmax(0,1fr)_auto] items-start gap-x-2 gap-y-1.5 rounded-xl border px-1.5 py-2.5 sm:px-2',
        'lg:mb-0 lg:items-center lg:gap-x-3 lg:rounded-none lg:border-0 lg:border-b lg:border-gray-150 lg:px-3 lg:py-2 lg:last:border-b-0',
        COLS,
        hit === 2 ? 'border-orange-500 bg-amber-100 outline outline-2 outline-orange-500 lg:-outline-offset-2'
          : hit === 1 ? 'border-amber-300 bg-amber-50'
            : selected ? 'border-brand-300 bg-brand-50' : 'border-gray-200 bg-white',
      )}
    >
      <label className="row-span-2 -my-1 flex h-11 w-11 cursor-pointer items-center justify-center lg:col-start-1 lg:row-span-1 lg:row-start-1">
        <input type="checkbox" className="h-5 w-5" aria-label={`เลือก ${p.name}`} checked={selected} onChange={() => onToggle(p.id)} />
      </label>

      <div className="col-start-2 row-start-1 min-w-0 space-y-0.5 lg:col-start-2">
        <div className="flex min-w-0 items-start gap-1.5">
          <button type="button" className="min-w-0 break-words text-left text-[15px] font-bold leading-snug text-gray-900 [@media(hover:hover)]:hover:underline [@media(pointer:coarse)]:-my-3 [@media(pointer:coarse)]:py-3" onClick={() => onOpen(p)}>
            {p.name}
          </button>
          <PriorityBadge prio={prio} />
        </div>
        {(p.nickname || group || note) && (
          <p className="flex min-w-0 flex-wrap items-center gap-x-2 text-xs text-gray-600">
            {p.nickname && <span className="font-medium text-gray-700">({p.nickname})</span>}
            {group && <GroupDot group={group} />}
            {note && <span className="min-w-0 max-w-full truncate" title={note}>{note}</span>}
          </p>
        )}
        <FlagsLine p={p} dup={dup} dupCount={dupList?.length} dupOpen={showDups} dupPanelId={dupPanelId} onDupToggle={() => setDupOpen(o => !o)} />
      </div>

      <div className="col-start-3 row-start-1 w-[9.25rem] sm:w-[11rem] lg:col-start-6 lg:w-auto">
        <TableButton p={p} info={info} seatText={seat} pending={pending} onPick={onPickTable} disabled={locked} />
      </div>

      <div className="col-span-2 col-start-2 row-start-2 flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1 text-sm lg:contents">
        <span className="min-w-0 lg:col-start-3 lg:row-start-1"><SideTag side={p.side} /></span>
        <span className="whitespace-nowrap font-semibold tabular-nums text-gray-900 lg:col-start-4 lg:row-start-1 lg:text-right">
          {sizeText(p)}<span className="font-normal text-gray-600 lg:hidden"> คน</span>
        </span>
        <span className="lg:col-start-5 lg:row-start-1"><RsvpChip p={p} /></span>
      </div>

      {showDups && dupList && (
        <DupPanel id={dupPanelId} self={p} rows={dupList} groupsById={groupsById} infoSet={infoSet} locked={locked} onOpen={onOpen} onDelete={onDelete} />
      )}
    </li>
  )
})

function FlagsLine({ p, dup, dupCount, dupOpen, dupPanelId, onDupToggle }: {
  p: SeatParty
  dup: number | undefined
  /** มีรายการที่ชื่อซ้ำให้กางดู → ป้ายชื่อซ้ำเป็นปุ่มดร็อปดาวน์ (ไม่มี = ป้ายธรรมดาแบบเดิม) */
  dupCount: number | undefined
  dupOpen: boolean
  dupPanelId: string
  onDupToggle: () => void
}) {
  const has = (dup && dup > 1) || p.needs_review || p.vip || p.no_pork || p.vegetarian || p.allergy || p.high_chair > 0 || p.wheelchair || p.checked_in_at
  if (!has) return null
  return (
    <div className="flex flex-wrap gap-1 pt-0.5">
      {dupCount && (
        <button
          type="button"
          className={clsx('chip max-w-full cursor-pointer [@media(hover:hover)]:hover:bg-orange-100 [@media(pointer:coarse)]:min-h-[2.25rem]', dupOpen ? TONE.dup.on : TONE.dup.chip)}
          aria-expanded={dupOpen}
          aria-controls={dupPanelId}
          onClick={onDupToggle}
          title="ดูรายการที่ชื่อซ้ำกัน"
        >
          <AlertTriangle size={13} strokeWidth={2.4} aria-hidden="true" className="-ml-0.5 shrink-0" />
          <span className="truncate">ชื่อซ้ำ {dupCount} รายการ</span>
          <ChevronDown size={14} strokeWidth={2.4} aria-hidden="true" className={clsx('-mr-0.5 shrink-0 transition-transform', dupOpen && 'rotate-180')} />
        </button>
      )}
      <FlagChips p={p} compact dup={dupCount ? undefined : dup} />
      <CheckinTick p={p} />
    </div>
  )
}

const SOURCE_TEXT: Record<SeatParty['source'], string> = {
  staff: 'ทีมงานเพิ่ม',
  import: 'นำเข้าจากไฟล์',
  walkin: 'เพิ่มหน้างาน',
  rsvp_open: 'แขกลงชื่อเองจากลิงก์',
}

/** รายการที่ชื่อซ้ำกัน (กางใต้แถว) — บอกจุดต่างของแต่ละรายการ + ปุ่มแก้ไข (หน้าต่างแขกเดิม) + ปุ่มลบ (หน้าต่างลบเดิม ต้องใส่เหตุผล — 09/12/2569) */
export function DupPanel({ id, self, rows, groupsById, infoSet, locked, onOpen, onDelete }: {
  id: string
  self: SeatParty
  rows: readonly SeatParty[]
  groupsById: ReadonlyMap<string, SeatGroup>
  infoSet: TableInfoSet
  locked: boolean
  onOpen: (p: SeatParty) => void
  onDelete?: (p: SeatParty) => void
}) {
  return (
    <div id={id} className="col-span-full row-start-3 mt-1 rounded-lg border border-orange-200 bg-orange-50/70 p-2 lg:row-start-2 lg:mb-1 lg:mt-0">
      <p className="px-1 pb-2 text-xs leading-relaxed text-orange-900">
        ชื่อ <b>“{self.name}”</b> มี {rows.length} รายการ — ถ้าเป็น<b>คนเดียวกัน</b> ให้ลบรายการที่ซ้ำ · ถ้าเป็น<b>คนละคน</b> ให้แก้ชื่อให้ต่างกัน (เช่น เติมนามสกุลหรือชื่อเล่น)
      </p>
      <ol className="space-y-1.5">
        {rows.map((d, i) => {
          const g = d.group_id ? groupsById.get(d.group_id) : undefined
          const t = d.table_id ? infoSet.byId.get(d.table_id) : undefined
          const note = noteWithoutPriority(d.note)
          const me = d.id === self.id
          return (
            <li key={d.id} className={clsx('flex flex-wrap items-center gap-x-3 gap-y-1.5 rounded-md border bg-white px-2.5 py-2 text-sm', me ? 'border-orange-300' : 'border-gray-200')}>
              <span className="flex min-w-0 items-center gap-1.5">
                <span className="whitespace-nowrap font-semibold text-gray-900">รายการที่ {i + 1}</span>
                {me && <span className={clsx('chip', TONE.dup.chip)}>แถวนี้</span>}
              </span>
              <span className="min-w-0 font-medium text-gray-900">
                {d.name}{d.nickname && <span className="font-normal text-gray-700"> ({d.nickname})</span>}
              </span>
              <SideTag side={d.side} />
              {g && <span className="min-w-0 text-xs text-gray-700"><GroupDot group={g} /></span>}
              <span className="whitespace-nowrap tabular-nums text-gray-800">{sizeText(d)} คน</span>
              <RsvpChip p={d} />
              <span className="whitespace-nowrap text-gray-800">{t ? `โต๊ะ ${t.code}` : 'ยังไม่มีโต๊ะ'}</span>
              {d.phone && <span className="whitespace-nowrap tabular-nums text-gray-700">โทร {d.phone}</span>}
              {note && <span className="min-w-0 max-w-full truncate text-xs text-gray-600" title={note}>{note}</span>}
              <span className="whitespace-nowrap text-xs text-gray-500">{SOURCE_TEXT[d.source] ?? ''} · {formatThaiDateTime(d.created_at)}</span>
              <span className="ml-auto flex shrink-0 gap-2">
                <button type="button" className="btn-secondary !min-h-[2.25rem] !px-3 !py-1 text-sm" onClick={() => onOpen(d)} aria-label={`${locked ? 'ดู' : 'แก้ไข'} รายการที่ ${i + 1}`}>
                  <Pencil size={14} aria-hidden="true" />{locked ? 'ดู' : 'แก้ไข'}
                </button>
                {onDelete && !locked && (
                  <button type="button" className="btn-danger-soft !min-h-[2.25rem] !px-3 !py-1 text-sm" onClick={() => onDelete(d)} aria-label={`ลบ รายการที่ ${i + 1}`}>
                    <Trash2 size={14} aria-hidden="true" />ลบ
                  </button>
                )}
              </span>
            </li>
          )
        })}
      </ol>
    </div>
  )
}
