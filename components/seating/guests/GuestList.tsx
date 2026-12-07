'use client'
// ===== ร้านผังงานแต่ง: รายชื่อแขก — ตาราง (จอ ≥ md) / การ์ด (มือถือ) =====
// - เลือกหลายรายการ: ช่องติ๊กหน้าแถว ; มือถือกดค้างที่การ์ด = เข้าโหมดเลือก (แตะการ์ดถัดไป = เลือก/เลิกเลือก)
// - แสดงทีละ 200 รายการ (กด "แสดงเพิ่ม") ให้มือถือไม่หน่วงเมื่อแขกหลักพัน
import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react'
import clsx from 'clsx'
import { Check } from 'lucide-react'
import type { SeatGroup, SeatParty } from '@/lib/seating'
import { SIDE_LABEL } from '@/lib/seating'
import { CheckinTick, FlagChips, GroupDot, RsvpChip, sizeText } from './partyBits'
import { useSeatEvent } from '@/components/seating/store/EventStore'
import { seatTextOf } from './chairMoves'

const PAGE = 200

export interface GuestListProps {
  rows: readonly SeatParty[]
  groupsById: ReadonlyMap<string, SeatGroup>
  codes: ReadonlyMap<string, string>
  selected: ReadonlySet<string>
  selectMode: boolean
  onToggle: (id: string) => void
  onToggleAll: (ids: string[], on: boolean) => void
  onSelectMode: (on: boolean) => void
  onOpen: (p: SeatParty) => void
  pending: ReadonlySet<string>
  /** แขกที่ชื่อซ้ำทุกตัวอักษร → จำนวนรายการที่ใช้ชื่อนี้ */
  dups?: ReadonlyMap<string, number>
}

function TableText({ p, codes }: { p: SeatParty; codes: ReadonlyMap<string, string> }) {
  const { event } = useSeatEvent()
  if (!p.table_id) return <span className="text-gray-500">ยังไม่มีโต๊ะ</span>
  const seat = p.chairs ? seatTextOf(event?.layout, p) : ''
  return <span className="font-semibold text-gray-900">โต๊ะ {codes.get(p.table_id) ?? '?'}{seat ? ` · ${seat}` : ''}</span>
}

export default function GuestList(props: GuestListProps) {
  const { rows, groupsById, codes, selected, selectMode, onToggle, onToggleAll, onOpen, pending } = props
  const [limit, setLimit] = useState(PAGE)
  const sig = rows.length
  useEffect(() => { setLimit(PAGE) }, [sig])
  const shown = rows.slice(0, limit)
  const allOn = shown.length > 0 && shown.every(p => selected.has(p.id))

  if (rows.length === 0) {
    return (
      <div className="empty-state">
        <p className="empty-state-title">ไม่พบแขกตามที่เลือก</p>
        <p className="text-sm text-gray-600">ลองเปลี่ยนตัวกรองหรือคำค้นหา</p>
      </div>
    )
  }

  return (
    <div className="space-y-3">
      {/* จอใหญ่: ตาราง */}
      <div className="table-wrap hidden md:block">
        <table className="table-soft w-full text-sm">
          <thead>
            <tr>
              <th className="w-12">
                <input type="checkbox" className="h-5 w-5 align-middle" aria-label="เลือกทั้งหมดที่แสดง" checked={allOn}
                  onChange={e => onToggleAll(shown.map(p => p.id), e.target.checked)} />
              </th>
              <th>ชื่อ</th>
              <th>ฝ่าย / กลุ่ม</th>
              <th>จำนวน</th>
              <th>ตอบรับ</th>
              <th>โต๊ะ</th>
              <th>ป้าย</th>
            </tr>
          </thead>
          <tbody>
            {shown.map(p => (
              <tr key={p.id} className={clsx(selected.has(p.id) && 'bg-brand-50')}>
                <td>
                  <input type="checkbox" className="h-5 w-5 align-middle" aria-label={`เลือก ${p.name}`} checked={selected.has(p.id)} onChange={() => onToggle(p.id)} />
                </td>
                <td className="min-w-[12rem]">
                  <button type="button" className="link text-left font-semibold break-words" onClick={() => onOpen(p)}>{p.name}</button>
                  {p.nickname && <span className="text-gray-600"> ({p.nickname})</span>}
                  {p.note && <div className="max-w-[20rem] truncate text-xs text-gray-600" title={p.note}>{p.note}</div>}
                  <div className="text-xs"><CheckinTick p={p} /></div>
                </td>
                <td>
                  <div>{SIDE_LABEL[p.side]}</div>
                  <div className="text-xs text-gray-600"><GroupDot group={p.group_id ? groupsById.get(p.group_id) : undefined} /></div>
                </td>
                <td className="whitespace-nowrap">{sizeText(p)}</td>
                <td><RsvpChip p={p} /></td>
                <td className="whitespace-nowrap">
                  {pending.has(p.id) ? <span className="text-gray-500">กำลังย้าย...</span> : <TableText p={p} codes={codes} />}
                </td>
                <td><div className="flex flex-wrap gap-1"><FlagChips p={p} dup={props.dups?.get(p.id)} /></div></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* มือถือ: การ์ด */}
      <ul className="space-y-2 md:hidden">
        {shown.map(p => (
          <GuestCard key={p.id} p={p} {...props} />
        ))}
      </ul>

      {rows.length > limit && (
        <button type="button" className="btn-secondary w-full" onClick={() => setLimit(l => l + PAGE)}>
          แสดงเพิ่ม ({rows.length - limit} รายการ)
        </button>
      )}
      {selectMode && (
        <p className="text-xs text-gray-600 md:hidden">โหมดเลือก: แตะการ์ดเพื่อเลือก/เลิกเลือก — กด &quot;เลิกเลือก&quot; ที่แถบล่างเพื่อออก</p>
      )}
      {!selectMode && (
        <p className="text-xs text-gray-500 md:hidden">กดค้างที่การ์ดเพื่อเลือกหลายรายการ</p>
      )}
      <span className="sr-only" aria-live="polite">{selected.size > 0 ? `เลือกแล้ว ${selected.size} รายการ` : ''}</span>
    </div>
  )
}

function GuestCard({ p, groupsById, codes, selected, selectMode, onToggle, onSelectMode, onOpen, pending, dups }: GuestListProps & { p: SeatParty }) {
  const timer = useRef<number | null>(null)
  const start = useRef<{ x: number; y: number } | null>(null)
  const longPressed = useRef(false)
  const on = selected.has(p.id)

  const clear = () => {
    if (timer.current !== null) window.clearTimeout(timer.current)
    timer.current = null
  }
  function down(e: ReactPointerEvent<HTMLDivElement>) {
    longPressed.current = false
    start.current = { x: e.clientX, y: e.clientY }
    clear()
    timer.current = window.setTimeout(() => {
      longPressed.current = true
      onSelectMode(true)
      if (!selected.has(p.id)) onToggle(p.id)
    }, 500)
  }
  function move(e: ReactPointerEvent<HTMLDivElement>) {
    if (!start.current) return
    if (Math.abs(e.clientX - start.current.x) > 8 || Math.abs(e.clientY - start.current.y) > 8) clear()
  }
  function click() {
    if (longPressed.current) { longPressed.current = false; return }
    if (selectMode) onToggle(p.id)
    else onOpen(p)
  }

  return (
    <li>
      <div
        role="button"
        tabIndex={0}
        aria-pressed={selectMode ? on : undefined}
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={clear}
        onPointerCancel={clear}
        onContextMenu={e => { if (timer.current !== null || longPressed.current) e.preventDefault() }}
        onClick={click}
        onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); click() } }}
        className={clsx('card block w-full select-none p-3 text-left', on && 'border-brand-600 bg-brand-50')}
      >
        <div className="flex items-start gap-3">
          {selectMode && (
            <span aria-hidden="true" className={clsx('mt-0.5 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded border', on ? 'border-brand-600 bg-brand-600 text-white' : 'border-gray-400 bg-white')}>
              {on && <Check size={14} strokeWidth={2.5} aria-hidden="true" />}
            </span>
          )}
          <div className="min-w-0 flex-1 space-y-1">
            <div className="flex items-start justify-between gap-2">
              <p className="min-w-0 font-semibold text-gray-900 break-words">
                {p.name}
                {p.nickname && <span className="font-normal text-gray-600"> ({p.nickname})</span>}
              </p>
              <span className="shrink-0 text-sm">
                {pending.has(p.id) ? <span className="text-gray-500">กำลังย้าย...</span> : <TableText p={p} codes={codes} />}
              </span>
            </div>
            <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-gray-600">
              <span>{SIDE_LABEL[p.side]}</span>
              <GroupDot group={p.group_id ? groupsById.get(p.group_id) : undefined} />
              <span>{sizeText(p)} คน</span>
              <RsvpChip p={p} />
            </p>
            {p.note && <p className="line-clamp-2 break-words text-xs text-gray-600">{p.note}</p>}
            <div className="flex flex-wrap gap-1"><FlagChips p={p} compact dup={dups?.get(p.id)} /></div>
            <div className="text-xs"><CheckinTick p={p} /></div>
          </div>
        </div>
      </div>
    </li>
  )
}
