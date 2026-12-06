// ===== บันทึกซองช่วยงาน → CSV (เปิดด้วย Excel ได้) — ผู้จัดการ / พนักงานที่ผู้จัดการเปิดให้เห็นยอดทั้งหมด =====
// เรียงเลขซองน้อยไปมาก ; ยอดเงินเป็นตัวเลข (ว่าง = ไม่ระบุยอด) ; ชื่อไฟล์ seating-envelopes-YYYYMMDD.csv (BOM + กันสูตร Excel ใน toCsv)
import { downloadCsv, type CsvRow } from '@/lib/csvCore'
import { formatThaiDate, formatThaiTime } from '@/lib/format'
import { SIDE_LABEL, type SeatEvent } from '@/lib/seating'
import { ENV_METHOD_LABEL, type SeatEnvelope } from '@/lib/seatingEnvelopes'
import { csvBase } from '@/components/seating/guests/ExportMenu'

export const ENV_CSV_HEAD: CsvRow = [
  'เลขที่', 'วันที่รับ', 'เวลา', 'ผู้ให้ซอง', 'อยู่ในรายชื่อแขก', 'ฝ่าย', 'วิธีรับ', 'ยอดเงิน (บาท)', 'หมายเหตุ', 'จุดรับซอง',
  'ผู้บันทึก', 'สถานะ', 'เหตุผลที่ยกเลิก', 'แก้ไข (ครั้ง)',
]

export function envCsvRows(rows: readonly SeatEnvelope[]): CsvRow[] {
  const list = rows.slice().sort((a, b) => a.no - b.no)
  return [ENV_CSV_HEAD, ...list.map((e): CsvRow => [
    e.no, formatThaiDate(e.received_at), formatThaiTime(e.received_at), e.giver_name, e.party_id ? 'ใช่' : '',
    SIDE_LABEL[e.side], ENV_METHOD_LABEL[e.method], e.amount ?? '', e.note ?? '', e.desk ?? '', e.recorded_by_name ?? '',
    e.voided ? 'ยกเลิก' : 'ปกติ', e.void_reason ?? '', e.edit_count || '',
  ])]
}

export function downloadEnvCsv(event: Pick<SeatEvent, 'event_date'>, rows: readonly SeatEnvelope[]): void {
  downloadCsv(csvBase(event, 'envelopes'), envCsvRows(rows))
}
