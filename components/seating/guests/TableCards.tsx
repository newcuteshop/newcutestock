'use client'
// ===== ร้านผังงานแต่ง: การ์ดโต๊ะทั้งหมด (หน้าจัดที่นั่ง) — รหัส · ชื่อ · ความเต็ม "8/10" + ข้อความ · ชิปแขกในโต๊ะ =====
// แตะหัวการ์ดเมื่อเลือกแขกไว้ = จัดลงโต๊ะนี้ ; ลากชิปมาวางที่การ์ด = จัด/ย้าย ; × ที่ชิป = เอาออกจากโต๊ะ
import { memo } from 'react'
import clsx from 'clsx'
import { MoveDown } from 'lucide-react'
import { ICON_XS } from '@/components/theme/icons'
import { TABLE_ROLE_LABEL } from '@/lib/seatingItems'
import type { SeatGroup, SeatParty, SeatTableRole } from '@/lib/seating'
import { FillChip } from './partyBits'
import type { TableOption } from './TableSelect'
import PartyChip, { type DragBind } from './PartyChip'

export interface TableCardData extends TableOption { role: SeatTableRole | undefined; parties: SeatParty[] }

export default function TableCards({
  tables, selectedCount, selected, pending, over, groupsById, onTableTap, onChipTap, onRemove, dragBind, locked,
}: {
  tables: TableCardData[]
  selectedCount: number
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
        <p>เพิ่มโต๊ะในแท็บ &quot;ผัง&quot; ก่อน แล้วกลับมาจัดที่นั่ง</p>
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
          selected={selected}
          pending={pending}
          isOver={over === t.id}
          groupsById={groupsById}
          onTableTap={onTableTap}
          onChipTap={onChipTap}
          onRemove={onRemove}
          dragBind={dragBind}
          locked={locked}
        />
      ))}
    </ul>
  )
}

const TableCard = memo(function TableCard({
  t, selectedCount, selected, pending, isOver, groupsById, onTableTap, onChipTap, onRemove, dragBind, locked,
}: {
  t: TableCardData
  selectedCount: number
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
  return (
    <li
      data-table-id={t.id}
      className={clsx('card p-3 space-y-2', isOver && 'border-brand-600 bg-brand-50 ring-2 ring-brand-600')}
    >
      <button
        type="button"
        onClick={() => onTableTap(t.id)}
        disabled={locked || selectedCount === 0}
        aria-label={selectedCount > 0 ? `จัดแขกที่เลือก ${selectedCount} กลุ่มลงโต๊ะ ${t.code}` : `โต๊ะ ${t.code}`}
        className="flex w-full min-h-[44px] items-center justify-between gap-2 rounded-lg text-left disabled:cursor-default"
      >
        <span className="min-w-0">
          <span className="block text-xl font-extrabold leading-tight text-gray-900">{t.code}</span>
          {(t.title || role) && <span className="block truncate text-xs text-gray-600">{[t.title, role].filter(Boolean).join(' · ')}</span>}
        </span>
        <span className="flex shrink-0 flex-col items-end gap-1">
          <FillChip fill={t.fill} />
          {selectedCount > 0 && !locked && (
            <span className="inline-flex items-center gap-1 text-xs font-semibold text-brand-700">
              <MoveDown {...ICON_XS} />
              แตะเพื่อจัดลงโต๊ะนี้
            </span>
          )}
        </span>
      </button>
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
              />
            </li>
          ))}
        </ul>
      )}
    </li>
  )
})
