'use client'
// ===== ร้านผังงานแต่ง: ยืนยันจัดเกินที่นั่ง (seat_assign ตอบ applied:false) — "โต๊ะ A3 จะมี 12 คน (นั่งได้ 10) — จัดเกินไหม?" =====
import { AlertTriangle } from 'lucide-react'
import DialogShell from '@/components/rental/booking/DialogShell'
import { ICON } from '@/components/theme/icons'

export interface OverRow { table_id: string; code: string; seats: number; need: number }

export default function OverCapacityDialog({
  rows, busy, onCancel, onConfirm,
}: {
  rows: OverRow[]
  busy: boolean
  onCancel: () => void
  onConfirm: () => void
}) {
  return (
    <DialogShell
      title="โต๊ะจะเกินที่นั่ง"
      icon={<AlertTriangle {...ICON} />}
      tone="warn"
      busy={busy}
      onClose={onCancel}
      footer={
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <button type="button" className="btn-secondary" onClick={onCancel} disabled={busy}>ยกเลิก</button>
          <button type="button" className="btn-primary" onClick={onConfirm} disabled={busy}>
            {busy ? 'กำลังบันทึก...' : 'จัดเกิน'}
          </button>
        </div>
      }
    >
      <ul className="space-y-2">
        {rows.map(r => (
          <li key={r.table_id} className="alert-warn">
            <p className="min-w-0 break-words">
              โต๊ะ {r.code || '?'} จะมี {r.need} คน (นั่งได้ {r.seats}) — จัดเกินไหม?
            </p>
          </li>
        ))}
      </ul>
      <p className="text-sm text-gray-600">กด &quot;จัดเกิน&quot; เมื่อเตรียมเก้าอี้เสริมไว้แล้ว ระบบจะแสดงโต๊ะนี้ว่า &quot;เกิน&quot; ในผัง</p>
    </DialogShell>
  )
}
