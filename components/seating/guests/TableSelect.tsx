'use client'
// ===== ร้านผังงานแต่ง: ช่องเลือกโต๊ะ (รหัสโต๊ะ + ที่ว่าง) — เรียงรหัสแบบมีตัวเลข A1, A2 … A10 =====
import { useMemo } from 'react'
import { fillText, tableCode, tableTitle, tablesOf, type LayoutDoc, type SeatTableFill } from '@/lib/seating'
import { naturalCompare } from './plan'

export interface TableOption { id: string; code: string; title: string; fill: SeatTableFill | undefined }

/** โต๊ะทั้งหมดในผัง เรียงตามรหัส */
export function useTableOptions(doc: LayoutDoc | null | undefined, fills: ReadonlyMap<string, SeatTableFill>): TableOption[] {
  return useMemo(() => tablesOf(doc)
    .map(t => {
      const code = tableCode(t) || '?'
      const title = t.name ? tableTitle(t) : ''
      return { id: t.id, code, title, fill: fills.get(t.id) }
    })
    .sort((a, b) => naturalCompare(a.code, b.code) || (a.id < b.id ? -1 : 1)), [doc, fills])
}

export function optionText(o: TableOption): string {
  const f = o.fill
  const free = f ? (f.state === 'over' ? ` · ${fillText(f)}` : ` · ว่าง ${f.free} (${f.fill}/${f.seats})`) : ''
  return `${o.code}${o.title ? ` ${o.title}` : ''}${free}`
}

export default function TableSelect({
  id, value, onChange, options, disabled, noneLabel = 'ยังไม่มีโต๊ะ',
}: {
  id?: string
  value: string | null
  onChange: (v: string | null) => void
  options: TableOption[]
  disabled?: boolean
  noneLabel?: string
}) {
  return (
    <select
      id={id}
      className="input"
      value={value ?? ''}
      disabled={disabled}
      onChange={e => onChange(e.target.value || null)}
    >
      <option value="">{noneLabel}</option>
      {value && !options.some(o => o.id === value) && <option value={value}>โต๊ะที่ไม่มีในผังแล้ว</option>}
      {options.map(o => <option key={o.id} value={o.id}>{optionText(o)}</option>)}
    </select>
  )
}
