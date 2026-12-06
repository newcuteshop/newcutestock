'use client'
// ===== ร้านผังงานแต่ง: ลิงก์ส่วนตัวของแขกทั้งหมด — CSV (ชื่อ ชื่อเล่น ฝ่าย กลุ่ม โต๊ะ ลิงก์) / คัดลอกข้อความเชิญทั้งหมด =====
// ลิงก์ใช้ "ที่อยู่เว็บหลัก" ของร้าน (seatBaseUrl) — ถ้าเป็นที่อยู่ชั่วคราว เตือนก่อน (QR/ลิงก์ที่ส่งไปจะเปิดไม่ได้ภายหลัง)
import { useMemo, useState } from 'react'
import { Copy, FileSpreadsheet, Link2 } from 'lucide-react'
import DialogShell, { DialogMessage } from '@/components/rental/booking/DialogShell'
import { ICON, ICON_SM } from '@/components/theme/icons'
import { downloadCsv, type CsvRow } from '@/lib/csvCore'
import { SIDE_LABEL, seatAbsUrl, seatBaseUrl, seatBaseUrlWarning, seatPartyPath, type SeatParty } from '@/lib/seating'
import { thaiCollator } from '@/lib/seatingSearch'
import { copyText } from '@/components/seating/rpc'
import { useSeatEvent } from '@/components/seating/store/EventStore'
import { csvBase } from './ExportMenu'
import { invitationText } from './partyBits'

export default function LinksDialog({
  parties, filteredCount, codes, onClose,
}: {
  /** แขกที่จะทำลิงก์ (ทั้งหมด หรือที่กรองอยู่) */
  parties: readonly SeatParty[]
  filteredCount: number | null
  codes: ReadonlyMap<string, string>
  onClose: () => void
}) {
  const { event, settings, groups } = useSeatEvent()
  const [msg, setMsg] = useState<{ tone: 'ok' | 'err'; text: string } | null>(null)
  const base = seatBaseUrl(settings)
  const warn = seatBaseUrlWarning(base, settings?.public_base_url ?? null)
  const groupsById = useMemo(() => new Map(groups.map(g => [g.id, g])), [groups])
  const list = useMemo(
    () => parties.filter(p => !p.needs_review && p.token).slice().sort((a, b) => thaiCollator.compare(a.name, b.name)),
    [parties],
  )
  if (!event) return null
  const linkOf = (p: SeatParty) => seatAbsUrl(base, seatPartyPath(event.slug, p.token))

  function csv() {
    if (!event) return
    const rows: CsvRow[] = [['ชื่อ', 'ชื่อเล่น', 'ฝ่าย', 'กลุ่ม', 'โต๊ะ', 'ลิงก์']]
    for (const p of list) {
      rows.push([
        p.name, p.nickname ?? '', SIDE_LABEL[p.side], p.group_id ? groupsById.get(p.group_id)?.name ?? '' : '',
        p.table_id ? codes.get(p.table_id) ?? '' : '', linkOf(p),
      ])
    }
    downloadCsv(csvBase(event, 'links'), rows)
  }

  async function copyAll() {
    if (!event) return
    const ev = event
    const text = list.map(p => invitationText(ev, p, linkOf(p))).join('\n\n')
    const ok = await copyText(text)
    setMsg(ok ? { tone: 'ok', text: `คัดลอกข้อความเชิญ ${list.length} รายการแล้ว` } : { tone: 'err', text: 'คัดลอกไม่สำเร็จ — ลองดาวน์โหลด CSV แทน' })
  }

  const sample = list[0]

  return (
    <DialogShell
      title="ลิงก์ส่วนตัวของแขก"
      subtitle={filteredCount !== null ? `เฉพาะที่แสดงอยู่ ${list.length} รายการ` : `ทั้งหมด ${list.length} รายการ (ไม่รวมที่รอตรวจ)`}
      icon={<Link2 {...ICON} />}
      wide
      onClose={onClose}
      footer={
        <>
          {msg && <DialogMessage tone={msg.tone} text={msg.text} />}
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <button type="button" className="btn-secondary" onClick={onClose}>ปิด</button>
            <button type="button" className="btn-secondary" onClick={csv} disabled={list.length === 0}>
              <FileSpreadsheet {...ICON_SM} />
              ดาวน์โหลด CSV
            </button>
            <button type="button" className="btn-primary" onClick={() => void copyAll()} disabled={list.length === 0}>
              <Copy {...ICON_SM} />
              คัดลอกข้อความทั้งหมด
            </button>
          </div>
        </>
      }
    >
      {warn && <DialogMessage tone="err" text={warn} />}
      <p className="text-sm text-gray-700">
        แต่ละลิงก์เปิดแล้วเห็นโต๊ะของแขกคนนั้นทันทีและตอบรับได้ — ข้อความทั้งหมดคั่นด้วยบรรทัดว่าง วางใน LINE แล้วส่งทีละคนได้
      </p>
      {sample ? (
        <div>
          <p className="field-label">ตัวอย่างข้อความ</p>
          <p className="rounded-lg border border-gray-200 bg-gray-50 p-3 text-sm text-gray-800 whitespace-pre-line break-words">
            {invitationText(event, sample, linkOf(sample))}
          </p>
        </div>
      ) : (
        <p className="empty-state">ยังไม่มีแขก</p>
      )}
    </DialogShell>
  )
}
