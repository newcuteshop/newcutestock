'use client'
// ===== ร้านผังงานแต่ง: การ์ดโต๊ะทั้งหมด (หน้าจัดที่นั่ง) — รหัส · ชื่อ · ความเต็ม "8/10" + ข้อความ · ชิปแขกในโต๊ะ =====
// แตะหัวการ์ดเมื่อเลือกแขกไว้ = จัดลงโต๊ะนี้ ; ยังไม่ได้เลือก = เปิดหน้าต่างโต๊ะ (ดูคนที่นั่ง + ติ๊กเลือกแขกลงโต๊ะ) ; ลากชิปมาวางที่การ์ด = จัด/ย้าย ; × ที่ชิป = เอาออกจากโต๊ะ
// fix-14: โต๊ะที่มีเลขที่นั่ง → "เลขที่นั่ง 1–18 · เลือกแล้ว 8/18" + ปุ่ม "ผังที่นั่ง" ; ชิปแขกแสดง "ที่ 5–8"
// 08/12/2569 สีชุดเดียวกับผัง: ขอบบน + แถบความเต็มสีสถานะโต๊ะ (STATE_STYLE ว่าง/ใกล้เต็ม/เต็ม/เกิน) · รหัสโต๊ะสีโซน (สีเก้าอี้)
//            เลือกแขกไว้ = บอกบนการ์ดว่าที่พอไหม ("แตะเพื่อจัด…" / "ที่ไม่พอ ขาด N ที่")
import { memo } from 'react'
import clsx from 'clsx'
import { AlertTriangle, Armchair, MoveDown, UserPlus } from 'lucide-react'
import { ICON_XS } from '@/components/theme/icons'
import { TABLE_ROLE_LABEL } from '@/lib/seatingItems'
import { partyNeed, type LayoutItem, type SeatGroup, type SeatParty, type SeatTableRole } from '@/lib/seating'
import { chairsText, formatSeatLabels, hasSeatNumbers, heldChairs } from '@/lib/seatingChairs'
import { STATE_STYLE } from '@/lib/seatingTheme'
import { FillChip } from './partyBits'
import { fillPct } from './guestUx'
import type { TableOption } from './TableSelect'
import { ZoneCode, type TableInfo } from './TableButton'
import PartyChip, { type DragBind } from './PartyChip'

export interface TableCardData extends TableOption {
  role: SeatTableRole | undefined
  parties: SeatParty[]
  item: LayoutItem | null
  /** สีโซน/รหัส (useTableInfo) */
  zone?: TableInfo
}
export type SeatNoteFn = (p: SeatParty) => { text: string; tone: 'muted' | 'warn' } | null

export default function TableCards({
  tables, selectedCount, selectedNeed = 0, selected, pending, over, groupsById, onTableTap, onChipTap, onRemove, dragBind, locked, onSeatChart, seatNote, kts,
}: {
  /** งานนี้นับเด็กเป็นที่นั่ง (เก้าอี้ที่ใช้อยู่จริง = heldChairs) */
  kts: boolean
  onSeatChart?: (tableId: string) => void
  seatNote?: SeatNoteFn
  tables: TableCardData[]
  selectedCount: number
  /** ที่นั่งที่แขกที่เลือกไว้ต้องใช้ (บอก "ที่ไม่พอ" บนการ์ด) */
  selectedNeed?: number
  selected: ReadonlySet<string>
  pending: ReadonlySet<string>
  over: string | null
  groupsById: ReadonlyMap<string, SeatGroup>
  onTableTap: (tableId: string) => void
  onChipTap: (id: string) => void
  onRemove: (p: SeatParty) => void
  dragBind: (id: string) => DragBind
  locked: boolean
}) {
  if (tables.length === 0) {
    return (
      <div className="empty-state">
        <p className="empty-state-title">ยังไม่มีโต๊ะในผัง</p>
        <p>เพิ่มโต๊ะที่เมนู &quot;ผังสถานที่&quot; ก่อน แล้วกลับมาจัดที่นั่ง</p>
      </div>
    )
  }
  return (
    <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2 2xl:grid-cols-3">
      {tables.map(t => (
        <TableCard
          key={t.id}
          t={t}
          selectedCount={selectedCount}
          selectedNeed={selectedNeed}
          selected={selected}
          pending={pending}
          isOver={over === t.id}
          groupsById={groupsById}
          onTableTap={onTableTap}
          onChipTap={onChipTap}
          onRemove={onRemove}
          dragBind={dragBind}
          locked={locked}
          onSeatChart={onSeatChart}
          seatNote={seatNote}
          kts={kts}
        />
      ))}
    </ul>
  )
}

const TableCard = memo(function TableCard({
  t, selectedCount, selectedNeed, selected, pending, isOver, groupsById, onTableTap, onChipTap, onRemove, dragBind, locked, onSeatChart, seatNote, kts,
}: {
  kts: boolean
  onSeatChart?: (tableId: string) => void
  seatNote?: SeatNoteFn
  t: TableCardData
  selectedCount: number
  selectedNeed: number
  selected: ReadonlySet<string>
  pending: ReadonlySet<string>
  isOver: boolean
  groupsById: ReadonlyMap<string, SeatGroup>
  onTableTap: (tableId: string) => void
  onChipTap: (id: string) => void
  onRemove: (p: SeatParty) => void
  dragBind: (id: string) => DragBind
  locked: boolean
}) {
  const role = t.role && t.role !== 'guest' ? TABLE_ROLE_LABEL[t.role] : null
  const numbered = !!t.item && hasSeatNumbers(t.item)
  const seatCount = numbered && t.item?.seatno ? Object.keys(t.item.seatno.labels).length : 0
  // 09/12/2569 นับเฉพาะเก้าอี้ที่ใช้อยู่จริง (ตอบไม่มา/ตัวที่เกินจำนวนคน = ว่างให้คนอื่น เหมือนในผัง)
  const held = (p: SeatParty): string[] => heldChairs(t.item, p.chairs, partyNeed(p, kts))
  const picked = numbered ? t.parties.reduce((s, p) => s + (partyNeed(p, kts) > 0 ? held(p).length : 0), 0) : 0
  const st = t.fill ? STATE_STYLE[t.fill.state] : null
  // แขกที่เลือกไว้ซึ่งนั่งโต๊ะนี้อยู่แล้วไม่ต้องใช้ที่เพิ่ม — ประมาณจากที่ว่าง (เกินจริงเซิร์ฟเวอร์ถามอีกครั้งก่อนบันทึก)
  const short = selectedCount > 0 && t.fill ? Math.max(0, selectedNeed - t.fill.free) : 0
  return (
    <li
      data-table-id={t.id}
      className={clsx('card p-3 space-y-2', isOver && 'border-brand-600 bg-brand-50 ring-2 ring-brand-600')}
      style={st && !isOver ? { borderTopWidth: 4, borderTopColor: st.rim } : undefined}
    >
      <button
        type="button"
        onClick={() => onTableTap(t.id)}
        aria-label={selectedCount > 0 && !locked
          ? `จัดแขกที่เลือก ${selectedCount} กลุ่มลงโต๊ะ ${t.code}`
          : locked ? `ดูรายชื่อโต๊ะ ${t.code}` : `เปิดโต๊ะ ${t.code} เพื่อเลือกแขกลงโต๊ะ`}
        className="flex w-full min-h-[44px] items-center justify-between gap-2 rounded-lg text-left"
      >
        <span className="min-w-0">
          {t.zone
            ? <ZoneCode info={t.zone} className="text-xl font-extrabold leading-tight" />
            : <span className="block text-xl font-extrabold leading-tight text-gray-900">{t.code}</span>}
          {(t.title || role) && <span className="block truncate text-xs text-gray-600">{[t.title, role].filter(Boolean).join(' · ')}</span>}
        </span>
        <span className="flex shrink-0 flex-col items-end gap-1">
          <FillChip fill={t.fill} />
          {selectedCount > 0 && !locked ? (
            short > 0 ? (
              <span className="inline-flex items-center gap-1 text-xs font-semibold text-red-700">
                <AlertTriangle {...ICON_XS} />
                ที่ไม่พอ ขาด {short} ที่
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 text-xs font-semibold text-brand-700">
                <MoveDown {...ICON_XS} />
                แตะเพื่อจัดลงโต๊ะนี้
              </span>
            )
          ) : !locked && (
            <span className="inline-flex items-center gap-1 text-xs font-medium text-gray-600">
              <UserPlus {...ICON_XS} />
              แตะเพื่อเพิ่มแขก
            </span>
          )}
        </span>
      </button>
      {t.fill && st && t.fill.seats > 0 && (
        <div aria-hidden="true" className="h-2 overflow-hidden rounded-full bg-gray-100">
          <div className="grow-x h-full rounded-full" style={{ width: `${fillPct(t.fill.fill, t.fill.seats)}%`, backgroundColor: st.rim }} />
        </div>
      )}
      {numbered && t.item?.seatno && (
        <div className="flex flex-wrap items-center gap-2">
          <p className="min-w-0 flex-1 text-xs text-gray-700">
            เลขที่นั่ง {formatSeatLabels(Object.values(t.item.seatno.labels))} · เลือกแล้ว {picked}/{seatCount}
          </p>
          {onSeatChart && (
            <button type="button" className="btn-secondary min-h-[44px]" onClick={() => onSeatChart(t.id)}>
              <Armchair {...ICON_XS} />
              ผังที่นั่ง
            </button>
          )}
        </div>
      )}
      {t.parties.length === 0 ? (
        <p className="rounded-lg border border-dashed border-gray-300 px-3 py-2 text-sm text-gray-500">ว่าง — ลากชื่อมาวางที่นี่</p>
      ) : (
        <ul className="space-y-1.5">
          {t.parties.map(p => (
            <li key={p.id}>
              <PartyChip
                p={p}
                selected={selected.has(p.id)}
                pending={pending.has(p.id)}
                onClick={() => onChipTap(p.id)}
                drag={dragBind(p.id)}
                onRemove={() => onRemove(p)}
                groupColor={p.group_id ? groupsById.get(p.group_id)?.color : undefined}
                disabled={locked}
                seatText={numbered ? chairsText(t.item, held(p)) : undefined}
                seatNote={numbered && seatNote ? seatNote(p) : null}
              />
            </li>
          ))}
        </ul>
      )}
    </li>
  )
})
