'use client'
// หลังวันงาน: ดาวน์โหลดรายชื่อผู้มาร่วมงาน (CSV) และรายชื่อที่ไม่มา (ตอบมา/ยังไม่ตอบ แต่ไม่ได้เช็คอิน)
// ไฟล์ CSV มี BOM (Excel อ่านไทยถูก) · ชื่อไฟล์เป็นตัวอักษรละติน (lib/csvCore)
import { Download, FileDown } from 'lucide-react'
import { ICON_SM } from '@/components/theme/icons'
import { formatThaiDateTime } from '@/lib/format'
import { csvFilename, downloadCsv, type CsvRow } from '@/lib/csvCore'
import { RSVP_LABEL, SIDE_LABEL, tableCode, type SeatEvent, type SeatGroup, type SeatParty } from '@/lib/seating'
import { thaiCollator } from '@/lib/seatingSearch'
import { expectedCounts } from '@/components/seating/onsite/onsiteModel'

function lookups(event: SeatEvent, groups: readonly SeatGroup[]) {
  const codes = new Map(event.layout.items.filter(i => i.type === 'table').map(t => [t.id, tableCode(t)]))
  const gnames = new Map(groups.map(g => [g.id, g.name]))
  return {
    code: (p: SeatParty) => (p.table_id ? codes.get(p.table_id) ?? '' : ''),
    group: (p: SeatParty) => (p.group_id ? gnames.get(p.group_id) ?? '' : ''),
  }
}

const byName = (a: SeatParty, b: SeatParty) => thaiCollator.compare(a.name, b.name)

/** รายชื่อผู้มาร่วมงาน (ทุกกลุ่มที่เช็คอินแล้ว) */
export function downloadAttendanceCsv(event: SeatEvent, parties: readonly SeatParty[], groups: readonly SeatGroup[]): number {
  const L = lookups(event, groups)
  const rows: CsvRow[] = [[
    'ชื่อ', 'ชื่อเล่น', 'ฝ่าย', 'กลุ่ม', 'โต๊ะ', 'เชิญ ผู้ใหญ่', 'เชิญ เด็ก', 'ตอบรับ', 'มาจริง ผู้ใหญ่', 'มาจริง เด็ก',
    'เวลาเช็คอิน', 'จุดลงทะเบียน', 'เช็คอินโดย', 'ไม่มีชื่อในรายการ',
  ]]
  const list = parties.filter(p => p.checked_in_at).sort(byName)
  for (const p of list) {
    rows.push([
      p.name, p.nickname ?? '', SIDE_LABEL[p.side], L.group(p), L.code(p), p.adults, p.kids, RSVP_LABEL[p.rsvp],
      p.arrived_adults ?? 0, p.arrived_kids ?? 0, formatThaiDateTime(p.checked_in_at), p.checkin_desk ?? '',
      p.checked_in_by_name ?? '', p.source === 'walkin' ? 'ใช่' : '',
    ])
  }
  downloadCsv(csvFilename('seating-attendance', event.event_date), rows)
  return list.length
}

/** รายชื่อที่ไม่มา: ตอบมา/ยังไม่ตอบ/ยังไม่แน่ใจ แต่ไม่ได้เช็คอิน (ไม่รวมรอตรวจ) */
export function downloadNoShowCsv(event: SeatEvent, parties: readonly SeatParty[], groups: readonly SeatGroup[]): number {
  const L = lookups(event, groups)
  const rows: CsvRow[] = [['ชื่อ', 'ชื่อเล่น', 'ฝ่าย', 'กลุ่ม', 'โต๊ะ', 'ตอบรับ', 'จำนวนที่คาด', 'เบอร์โทร', 'หมายเหตุ']]
  const list = parties.filter(p => !p.checked_in_at && !p.needs_review && p.rsvp !== 'no').sort(byName)
  for (const p of list) {
    const e = expectedCounts(p)
    rows.push([p.name, p.nickname ?? '', SIDE_LABEL[p.side], L.group(p), L.code(p), RSVP_LABEL[p.rsvp], e.adults + e.kids, p.phone ?? '', p.note ?? ''])
  }
  downloadCsv(csvFilename('seating-noshow', event.event_date), rows)
  return list.length
}

export default function PostEvent({
  event, parties, groups, onDone,
}: {
  event: SeatEvent
  parties: readonly SeatParty[]
  groups: readonly SeatGroup[]
  onDone(text: string): void
}) {
  const checked = parties.filter(p => p.checked_in_at).length
  const noShow = parties.filter(p => !p.checked_in_at && !p.needs_review && p.rsvp !== 'no').length
  return (
    <section className="card space-y-3 p-4 sm:p-5" aria-labelledby="seat-post-h">
      <h2 id="seat-post-h" className="section-title">
        <FileDown {...ICON_SM} />
        หลังจบงาน
      </h2>
      <p className="text-sm text-gray-700">มาร่วมงาน {checked} กลุ่ม · ไม่ได้เช็คอิน {noShow} กลุ่ม (ตอบมา/ยังไม่ตอบ)</p>
      <div className="flex flex-col gap-2 sm:flex-row">
        <button type="button" className="btn-secondary" onClick={() => onDone(`ดาวน์โหลดรายชื่อผู้มาร่วมงาน ${downloadAttendanceCsv(event, parties, groups)} กลุ่มแล้ว`)}>
          <Download {...ICON_SM} />
          รายชื่อผู้มาร่วมงาน (CSV)
        </button>
        <button type="button" className="btn-secondary" onClick={() => onDone(`ดาวน์โหลดรายชื่อที่ไม่มา ${downloadNoShowCsv(event, parties, groups)} กลุ่มแล้ว`)}>
          <Download {...ICON_SM} />
          รายชื่อที่ไม่มา (CSV)
        </button>
      </div>
    </section>
  )
}
