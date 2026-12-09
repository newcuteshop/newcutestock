'use client'
// ===== ร้านผังงานแต่ง (แท็บแขก): ปุ่มโต๊ะในแถวรายชื่อ — 08/12/2569 บอส "การจัดแขกลงโต๊ะต้องง่ายและสะดวก" =====
// - ยังไม่มีโต๊ะ = ปุ่มส้ม "+ เลือกโต๊ะ" (ต้องทำ) ; ไม่มา/รอตรวจ = ปุ่มเทา (ไม่จำเป็น)
// - มีโต๊ะ = ป้ายรหัสโต๊ะสีโซน (สีเดียวกับเก้าอี้ของโซนในผัง: mapPlan → SCREEN_THEME.chair) + ที่นั่ง ("· ที่นั่ง 5–6" — 09/12/2569 บอสถาม "ที่ แล้วตามด้วยตัวเลข หมายถึงอะไร" → เขียนเต็มคำ)
// - แตะได้ทั้งสองแบบ → หน้าต่างเลือกโต๊ะ (TablePicker) ; ระหว่างบันทึก = วงหมุนในปุ่ม
// useTableInfo: ข้อมูลโต๊ะทุกตัว (รหัส/ชื่อ/ที่นั่ง/โซน/สี/มีเลขที่นั่งไหม) จำไว้ต่อผัง
import { memo, useMemo } from 'react'
import clsx from 'clsx'
import { ChevronDown, Loader2, Plus } from 'lucide-react'
import { tableCode, tableTitle, tablesOf, type LayoutDoc, type SeatParty, type SeatTableRole } from '@/lib/seating'
import { hasSeatNumbers } from '@/lib/seatingChairs'
import { SCREEN_THEME, type AccentKey } from '@/lib/seatingTheme'
import { mapPlan } from '@/components/seating/map/mapPlan'
import { naturalCompare } from './plan'
import { TONE, isUnseated, zoneChipColors } from './guestUx'

export interface TableInfo {
  id: string
  code: string
  /** ชื่อโต๊ะ (ไม่มีชื่อ = '') */
  title: string
  seats: number
  zone: AccentKey
  order: number
  role: SeatTableRole | undefined
  numbered: boolean
  colors: { bg: string; border: string; text: string; swatch: string }
}

export interface TableInfoSet {
  list: TableInfo[]
  byId: Map<string, TableInfo>
  /** โซน → ชื่อจริงจากรหัสโต๊ะ (A, VIP …) */
  zoneNames: ReadonlyMap<string, readonly string[]>
}

export function tableInfoOf(doc: LayoutDoc | null | undefined): TableInfoSet {
  const items = doc?.items ?? []
  const plan = mapPlan(items)
  const list = tablesOf(doc)
    .map(t => {
      const code = tableCode(t) || '?'
      const zone: AccentKey = plan.byId.get(t.id)?.accent ?? 'none'
      const [chair, rim] = SCREEN_THEME.chair[zone]
      return {
        id: t.id, code, title: t.name ? tableTitle(t) : '', seats: t.seats ?? 0, zone, order: 0, role: t.role,
        numbered: hasSeatNumbers(t), colors: zoneChipColors(chair, rim),
      }
    })
    .sort((a, b) => naturalCompare(a.code, b.code) || (a.id < b.id ? -1 : 1))
  list.forEach((t, i) => { t.order = i })
  return { list, byId: new Map(list.map(t => [t.id, t])), zoneNames: plan.letterNames }
}

export function useTableInfo(doc: LayoutDoc | null | undefined): TableInfoSet {
  return useMemo(() => tableInfoOf(doc), [doc])
}

/** ป้ายรหัสโต๊ะสีโซน (ไม่ใช่ปุ่ม) — ใช้ในการ์ดโต๊ะ/หน้าจัดที่นั่ง */
export function ZoneCode({ info, className }: { info: TableInfo | undefined; className?: string }) {
  if (!info) return <span className={clsx('font-bold text-gray-700', className)}>?</span>
  return (
    <span className={clsx('inline-flex items-center gap-1.5 font-bold', className)} style={{ color: info.colors.text }}>
      <span aria-hidden="true" className="inline-block h-3 w-3 shrink-0 rounded-sm" style={{ backgroundColor: info.colors.swatch }} />
      {info.code}
    </span>
  )
}

const TableButton = memo(function TableButton({
  p, info, seatText, pending, onPick, disabled,
}: {
  p: Pick<SeatParty, 'id' | 'name' | 'table_id' | 'needs_review' | 'rsvp'>
  info: TableInfo | undefined
  seatText: string
  pending: boolean
  onPick: (id: string) => void
  disabled: boolean
}) {
  const base = 'inline-flex min-h-[44px] w-full items-center gap-1.5 rounded-lg border px-2.5 text-sm text-left transition-colors disabled:cursor-not-allowed disabled:opacity-60'
  if (!p.table_id) {
    const need = isUnseated(p)
    return (
      <button
        type="button"
        disabled={disabled}
        onClick={() => onPick(p.id)}
        aria-label={`เลือกโต๊ะให้ ${p.name}`}
        className={clsx(base, 'font-semibold', need
          ? `${TONE.unseated.chip} [@media(hover:hover)]:hover:bg-orange-100 active:bg-orange-100`
          : 'border-gray-300 bg-white text-gray-600 [@media(hover:hover)]:hover:bg-gray-50 active:bg-gray-100')}
      >
        {pending ? <Loader2 size={16} aria-hidden="true" className="shrink-0 animate-spin" /> : <Plus size={16} strokeWidth={2.4} aria-hidden="true" className="shrink-0" />}
        <span className="min-w-0 flex-1 truncate">{pending ? 'กำลังบันทึก…' : 'เลือกโต๊ะ'}</span>
      </button>
    )
  }
  const c = info?.colors
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={() => onPick(p.id)}
      aria-label={`${p.name} อยู่โต๊ะ ${info?.code ?? 'ที่ไม่มีในผังแล้ว'}${seatText ? ` ที่นั่ง ${seatText}` : ''} — แตะเพื่อย้ายโต๊ะ`}
      className={clsx(base, 'font-semibold [@media(hover:hover)]:hover:brightness-[0.97] active:brightness-95', !c && 'border-gray-300 bg-gray-100 text-gray-700')}
      style={c ? { backgroundColor: c.bg, borderColor: c.border, color: c.text } : undefined}
    >
      {pending
        ? <Loader2 size={16} aria-hidden="true" className="shrink-0 animate-spin" />
        : <span aria-hidden="true" className="inline-block h-3 w-3 shrink-0 rounded-sm" style={{ backgroundColor: c?.swatch ?? '#9A8F84' }} />}
      <span className="min-w-0 flex-1 truncate">
        {info ? `โต๊ะ ${info.code}` : 'โต๊ะที่ไม่มีในผัง'}
        {seatText && <span className="font-medium"> · ที่นั่ง {seatText}</span>}
      </span>
      <ChevronDown size={15} strokeWidth={2.2} aria-hidden="true" className="shrink-0 opacity-70" />
    </button>
  )
})

export default TableButton
