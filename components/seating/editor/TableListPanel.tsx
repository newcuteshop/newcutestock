'use client'
// ===== ตัวแก้ผัง: มุมมองรายการโต๊ะ (แทนผืนผ้าใบ) — "A1 · โต๊ะแขก · เหลี่ยม · นั่งรอบโต๊ะ · 10 ที่ · 8/10" เรียงตามรหัสแบบธรรมชาติ ; แตะ = เลือก + ไปที่โต๊ะบนผัง =====
import { useMemo } from 'react'
import clsx from 'clsx'
import { tableCode, tableTitle, type LayoutDoc, type SeatTableFill } from '@/lib/seating'
import { TABLE_ROLE_LABEL, TABLE_SHAPE_LABEL } from '@/lib/seatingItems'
import { compareCodes } from './ops'
import { FillChip } from './PropertiesPanel'

export default function TableListPanel({
  doc, sel, fills, onPick,
}: {
  doc: LayoutDoc
  sel: string[]
  fills: ReadonlyMap<string, SeatTableFill> | null
  onPick: (id: string) => void
}) {
  const rows = useMemo(
    () => doc.items.filter(i => i.type === 'table').map(t => ({ t, code: tableCode(t) })).sort((a, b) => compareCodes(a.code, b.code)),
    [doc.items],
  )
  if (rows.length === 0) return <div className="empty-state">ยังไม่มีโต๊ะในผัง — กด &quot;เพิ่ม&quot; แล้วเลือกโต๊ะ</div>
  return (
    <ul className="divide-y divide-gray-150" aria-label="รายการโต๊ะ">
      {rows.map(({ t, code }) => {
        const f = fills?.get(t.id) ?? null
        const named = (t.name ?? '').trim()
        return (
          <li key={t.id}>
            <button
              type="button"
              onClick={() => onPick(t.id)}
              aria-current={sel.includes(t.id) ? 'true' : undefined}
              className={clsx(
                'flex min-h-[52px] w-full flex-wrap items-center gap-x-3 gap-y-1 px-3 py-2 text-left hover:bg-gray-50',
                sel.includes(t.id) && 'bg-brand-50',
              )}
            >
              <span className="min-w-[3rem] text-base font-bold text-gray-900">{code || '—'}</span>
              <span className="min-w-0 flex-1 break-words text-sm text-gray-700">
                {named ? `${tableTitle(t)} · ` : ''}
                {`${TABLE_ROLE_LABEL[t.role ?? 'guest']} · ${TABLE_SHAPE_LABEL[t.shape ?? 'round']} · ${t.seats ?? 0} ที่`}
                {t.stoves ? ` · เตา ${t.stoves}` : ''}
              </span>
              {f && <FillChip f={f} />}
            </button>
          </li>
        )
      })}
    </ul>
  )
}
