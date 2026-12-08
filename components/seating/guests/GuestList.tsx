'use client'
// ===== ร้านผังงานแต่ง: รายชื่อแขก — แถวตาราง (จอ ≥ lg) / การ์ด (มือถือ/iPad แนวตั้งแคบ) ใน DOM ชุดเดียว =====
// 08/12/2569 บอส "การจัดแขกลงโต๊ะต้องง่ายและสะดวก สถานะต่างๆ ชัดเจนไม่ งง และลายตา":
// - ทุกแถวมีปุ่มโต๊ะ: ยังไม่มีโต๊ะ = ปุ่มส้ม "+ เลือกโต๊ะ" · มีโต๊ะ = รหัสโต๊ะสีโซน → แตะ = หน้าต่างเลือกโต๊ะ (TablePicker)
// - ชื่อตัวหนา + ความสำคัญ (A/B/C) ; บรรทัดล่าง = ชื่อเล่น · กลุ่ม · หมายเหตุ ; ป้าย (ชื่อซ้ำ/รอตรวจ/เช็คอิน/อาหาร) ใต้ชื่อ
// - ช่องติ๊กทุกแถว (44px) + ติ๊กหัวตาราง = เลือกทั้งหมดที่กรองอยู่ (ไม่ใช่แค่ที่แสดง) ; หัวตารางติดบนเวลาเลื่อน
// - แสดงทีละ 150 แถว เลื่อนใกล้ท้ายแล้วเติมเอง (แขก 800+ ไม่หน่วง) ; แถว memo — จัดโต๊ะ 1 คนวาดใหม่แค่แถวนั้น
// - ไม่รีเซ็ตจำนวนที่แสดงเมื่อแถวหายจากรายการ (จัดโต๊ะแล้วหายจากตัวกรอง "ยังไม่มีโต๊ะ") — รีเซ็ตเฉพาะเมื่อเปลี่ยนตัวกรอง/คำค้น/การเรียง
import { memo, useEffect, useRef, useState } from 'react'
import clsx from 'clsx'
import type { LayoutDoc, SeatGroup, SeatParty } from '@/lib/seating'
import { CheckinTick, FlagChips, GroupDot, PriorityBadge, RsvpChip, SideTag, sizeText } from './partyBits'
import { noteWithoutPriority } from './guestUx'
import { seatTextOf } from './chairMoves'
import TableButton, { type TableInfo, type TableInfoSet } from './TableButton'

const PAGE = 150
const COLS = 'lg:grid-cols-[2.75rem_minmax(0,2.4fr)_minmax(0,1fr)_5.5rem_minmax(0,1fr)_minmax(10.5rem,1.2fr)]'

export interface GuestListProps {
  rows: readonly SeatParty[]
  /** เปลี่ยนเมื่อเปลี่ยนตัวกรอง/คำค้น/การเรียง → กลับไปแสดงหน้าแรก */
  resetKey: string
  doc: LayoutDoc | null
  groupsById: ReadonlyMap<string, SeatGroup>
  selected: ReadonlySet<string>
  onToggle: (id: string) => void
  onToggleAll: (ids: string[], on: boolean) => void
  onOpen: (p: SeatParty) => void
  onPickTable: (id: string) => void
  pending: ReadonlySet<string>
  /** แขกที่ชื่อซ้ำทุกตัวอักษร → จำนวนรายการที่ใช้ชื่อนี้ */
  dups?: ReadonlyMap<string, number>
  prio: ReadonlyMap<string, string>
  info: TableInfoSet
  locked: boolean
}

export default function GuestList(props: GuestListProps) {
  const { rows, resetKey, selected, onToggleAll } = props
  const [limit, setLimit] = useState(PAGE)
  const sentinel = useRef<HTMLLIElement | null>(null)
  useEffect(() => { setLimit(PAGE) }, [resetKey])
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
        <p className="text-sm text-gray-600">ลองเปลี่ยนตัวกรองหรือคำค้นหา</p>
      </div>
    )
  }

  return (
    <div className="lg:rounded-xl lg:border lg:border-gray-200 lg:bg-white">
      {/* หัวตาราง (จอใหญ่) — ติดบนเวลาเลื่อน */}
      <div className={clsx('sticky top-0 z-10 hidden items-center gap-x-3 rounded-t-xl border-b border-gray-200 bg-gray-50 px-3 py-1.5 text-xs font-semibold text-gray-600 lg:grid', COLS)}>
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
            prio={props.prio.get(p.id)}
            info={p.table_id ? props.info.byId.get(p.table_id) : undefined}
            doc={props.doc}
            locked={props.locked}
            onToggle={props.onToggle}
            onOpen={props.onOpen}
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
  p, group, selected, pending, dup, prio, info, doc, locked, onToggle, onOpen, onPickTable,
}: {
  p: SeatParty
  group: SeatGroup | undefined
  selected: boolean
  pending: boolean
  dup: number | undefined
  prio: string | undefined
  info: TableInfo | undefined
  doc: LayoutDoc | null
  locked: boolean
  onToggle: (id: string) => void
  onOpen: (p: SeatParty) => void
  onPickTable: (id: string) => void
}) {
  const note = noteWithoutPriority(p.note)
  const seat = p.table_id && p.chairs ? seatTextOf(doc, p) : ''
  return (
    <li
      className={clsx(
        'mb-2 grid grid-cols-[2.75rem_minmax(0,1fr)_auto] items-start gap-x-2 gap-y-1.5 rounded-xl border px-1.5 py-2.5 sm:px-2',
        'lg:mb-0 lg:items-center lg:gap-x-3 lg:rounded-none lg:border-0 lg:border-b lg:border-gray-150 lg:px-3 lg:py-2 lg:last:border-b-0',
        COLS,
        selected ? 'border-brand-300 bg-brand-50' : 'border-gray-200 bg-white',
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
        <FlagsLine p={p} dup={dup} />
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
    </li>
  )
})

function FlagsLine({ p, dup }: { p: SeatParty; dup: number | undefined }) {
  const has = (dup && dup > 1) || p.needs_review || p.vip || p.no_pork || p.vegetarian || p.allergy || p.high_chair > 0 || p.wheelchair || p.checked_in_at
  if (!has) return null
  return (
    <div className="flex flex-wrap gap-1 pt-0.5">
      <FlagChips p={p} compact dup={dup} />
      <CheckinTick p={p} />
    </div>
  )
}
