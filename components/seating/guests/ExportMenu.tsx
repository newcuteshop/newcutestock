'use client'
// ===== ร้านผังงานแต่ง: เมนูส่งออก — รายชื่อแขก CSV (เปิดด้วย Excel ได้) / ลิงก์ส่วนตัว =====
import { useEffect, useRef, useState } from 'react'
import { ChevronDown, Download, FileSpreadsheet, Link2 } from 'lucide-react'
import { ICON_SM } from '@/components/theme/icons'
import { downloadCsv, excelTextCell, type CsvRow } from '@/lib/csvCore'
import { formatThaiDateTime } from '@/lib/format'
import { RSVP_LABEL, SIDE_LABEL, type SeatEvent, type SeatGroup, type SeatParty } from '@/lib/seating'
import { thaiCollator } from '@/lib/seatingSearch'
import { seatTextOf } from './chairMoves'

const yes = (b: boolean) => (b ? 'ใช่' : '')

/** ตารางรายชื่อแขกสำหรับ CSV (หัว + แถว เรียง ก–ฮ) */
export function guestCsvRows(
  parties: readonly SeatParty[], groupsById: ReadonlyMap<string, SeatGroup>, codes: ReadonlyMap<string, string>,
  seatOf: (p: SeatParty) => string = () => '',
): CsvRow[] {
  const head: CsvRow = [
    'ชื่อ', 'ชื่อเล่น', 'ฝ่าย', 'กลุ่ม', 'ผู้ใหญ่', 'เด็ก', 'ตอบรับ', 'ผู้ใหญ่(ตอบ)', 'เด็ก(ตอบ)', 'โต๊ะ', 'ที่นั่ง', 'ไม่ทานหมู', 'มังสวิรัติ',
    'แพ้อาหาร', 'เก้าอี้เด็ก', 'VIP', 'เช็คอิน', 'ผู้ใหญ่(มาจริง)', 'เด็ก(มาจริง)', 'เบอร์โทร', 'หมายเหตุ',
  ]
  const rows = parties.slice().sort((a, b) => thaiCollator.compare(a.name, b.name))
  return [head, ...rows.map((p): CsvRow => [
    p.name, p.nickname ?? '', SIDE_LABEL[p.side], p.group_id ? groupsById.get(p.group_id)?.name ?? '' : '',
    p.adults, p.kids, p.needs_review ? `${RSVP_LABEL[p.rsvp]} (รอตรวจ)` : RSVP_LABEL[p.rsvp], p.rsvp_adults ?? '', p.rsvp_kids ?? '',
    p.table_id ? excelTextCell(codes.get(p.table_id) ?? '') : '', seatOf(p) ? excelTextCell(seatOf(p)) : '', yes(p.no_pork), yes(p.vegetarian), p.allergy ?? '',
    p.high_chair || '', yes(p.vip), p.checked_in_at ? formatThaiDateTime(p.checked_in_at) : '', p.arrived_adults ?? '', p.arrived_kids ?? '',
    p.phone ? excelTextCell(p.phone) : '', p.note ?? '',
  ])]
}

export function csvBase(e: Pick<SeatEvent, 'event_date'>, what: string): string {
  return `seating-${what}-${e.event_date.replace(/-/g, '')}.csv`
}

export default function ExportMenu({
  event, parties, filtered, groupsById, codes, onLinks,
}: {
  event: SeatEvent
  parties: readonly SeatParty[]
  /** รายการที่กรอง/ค้นหาอยู่ (null = ไม่ได้กรอง) */
  filtered: readonly SeatParty[] | null
  groupsById: ReadonlyMap<string, SeatGroup>
  codes: ReadonlyMap<string, string>
  onLinks: () => void
}) {
  const [open, setOpen] = useState(false)
  const [alignRight, setAlignRight] = useState(true)
  const box = useRef<HTMLDivElement>(null)

  // เปิดเมนู: ชิดขวาของปุ่มถ้าทางซ้ายมีที่พอ ไม่งั้นชิดซ้าย (มือถือ 375px ไม่ล้นจอ)
  function toggle() {
    const r = box.current?.getBoundingClientRect()
    if (r) setAlignRight(r.right - 288 >= 8)
    setOpen(o => !o)
  }

  useEffect(() => {
    if (!open) return
    const onDown = (e: PointerEvent) => { if (box.current && !box.current.contains(e.target as Node)) setOpen(false) }
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false) }
    window.addEventListener('pointerdown', onDown)
    window.addEventListener('keydown', onKey)
    return () => {
      window.removeEventListener('pointerdown', onDown)
      window.removeEventListener('keydown', onKey)
    }
  }, [open])

  function exportCsv(list: readonly SeatParty[]) {
    downloadCsv(csvBase(event, 'guests'), guestCsvRows(list, groupsById, codes, p => seatTextOf(event.layout, p)))
    setOpen(false)
  }

  return (
    <div ref={box} className="relative">
      <button type="button" className="btn-secondary" aria-haspopup="menu" aria-expanded={open} onClick={toggle}>
        <Download {...ICON_SM} />
        ส่งออก
        <ChevronDown {...ICON_SM} />
      </button>
      {open && (
        <div role="menu" className={`absolute z-30 mt-1 w-72 max-w-[calc(100vw-1.5rem)] rounded-xl border border-gray-200 bg-white p-1 ${alignRight ? 'right-0' : 'left-0'}`}>
          <button type="button" role="menuitem" className="btn-ghost w-full justify-start text-left" onClick={() => exportCsv(parties)}>
            <FileSpreadsheet {...ICON_SM} />
            รายชื่อทั้งหมด (CSV) — {parties.length} รายการ
          </button>
          {filtered && (
            <button type="button" role="menuitem" className="btn-ghost w-full justify-start text-left" onClick={() => exportCsv(filtered)}>
              <FileSpreadsheet {...ICON_SM} />
              เฉพาะที่แสดงอยู่ (CSV) — {filtered.length} รายการ
            </button>
          )}
          <button type="button" role="menuitem" className="btn-ghost w-full justify-start text-left" onClick={() => { setOpen(false); onLinks() }}>
            <Link2 {...ICON_SM} />
            ลิงก์ส่วนตัวของแขก…
          </button>
        </div>
      )}
    </div>
  )
}
