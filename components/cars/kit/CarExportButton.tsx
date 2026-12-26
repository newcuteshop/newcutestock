'use client'
// ปุ่มส่งออก CSV (เปิดด้วย Excel) — RPC ของร้านนี้คืน jsonb ก้อนเดียว (ไม่ติดเพดาน 1,000 แถว) จึงไม่ต้องใช้ fetchAllRows
import { useRef, useState } from 'react'
import { Download, Loader2 } from 'lucide-react'
import { ICON_SM } from '@/components/theme/icons'
import { downloadCsv, toCsv, type CsvCell } from '@/lib/csvCore'
import { carErrorText } from '@/lib/carsRpc'

export interface Col<T> { header: string; cell(r: T): CsvCell }
/** เลขที่/เบอร์/ทะเบียน = excelTextCell(v) · วัน = formatThaiDate(v) · เงิน = ตัวเลขล้วน · เพิ่มคอลัมน์ใหม่ต่อท้ายเท่านั้น
    load: แถวที่หน้ามีอยู่แล้ว หรือดึงใหม่ (throw error ดิบได้) */
export default function CarExportButton<T>({ label, filename, cols, load, disabled = false, onResult }: {
  label: string; filename: string; cols: readonly Col<T>[]; load(): Promise<T[]> | T[]; disabled?: boolean; onResult(r: { ok: boolean; text: string }): void
}) {
  const [busy, setBusy] = useState(false)
  const lock = useRef(false)
  async function run() {
    if (lock.current) return
    lock.current = true
    setBusy(true)
    try {
      const rows = await load()
      if (rows.length === 0) { onResult({ ok: false, text: 'ไม่มีข้อมูลในช่วงที่เลือก' }); return }
      downloadCsv(filename, toCsv([cols.map(c => c.header), ...rows.map(r => cols.map(c => c.cell(r)))], { bom: true }))
      onResult({ ok: true, text: `ดาวน์โหลดแล้ว ${rows.length.toLocaleString('en-US')} แถว` })
    } catch (e) {
      onResult({ ok: false, text: carErrorText(e) })
    } finally { lock.current = false; setBusy(false) }
  }
  return (
    <button type="button" onClick={() => void run()} disabled={disabled || busy} className="btn-secondary w-full sm:w-auto">
      {busy ? <Loader2 {...ICON_SM} className="animate-spin" /> : <Download {...ICON_SM} />}
      {busy ? 'กำลังดึงข้อมูล...' : label}
    </button>
  )
}
