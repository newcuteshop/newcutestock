'use client'
// พิมพ์ "สรุปงบประมาณงานแต่ง" A4 แนวตั้ง: ตัวเลือก (รวมรายการจ่ายทั้งหมด / ยอดซองเทียบค่าใช้จ่าย) → ตัวอย่าง → พิมพ์ / PDF
// แบบเดียวกับหน้าต่างพิมพ์สรุปซอง (EnvPrintDialog) — ตัวเลขในเอกสารมาจาก summary ของเซิร์ฟเวอร์
import { useState } from 'react'
import { Printer } from 'lucide-react'
import DialogShell from '@/components/rental/booking/DialogShell'
import PrintPortal from '@/components/pos/PrintPortal'
import ScaledPreview from '@/components/wedding/docs/ScaledPreview'
import { ICON_SM } from '@/components/theme/icons'
import { SeatPageStyle, frameWidthPx } from '@/components/seating/print/SeatDocKit'
import type { PlanBundle, PlanEventInfo } from '../contract'
import BudgetSummaryDoc from './BudgetSummaryDoc'

export default function BudgetPrintDialog({ event, data, onClose }: { event: PlanEventInfo; data: PlanBundle; onClose(): void }) {
  const [includePayments, setIncludePayments] = useState(false)
  const [showEnvelope, setShowEnvelope] = useState(false)
  const [printing, setPrinting] = useState(false)
  const [printedAt, setPrintedAt] = useState(() => new Date())

  const doc = (at: Date) => (
    <BudgetSummaryDoc
      event={event}
      money={data.summary.money}
      categories={data.categories}
      payments={data.payments}
      today={data.today}
      includePayments={includePayments}
      showEnvelope={showEnvelope}
      printedAt={at}
    />
  )

  return (
    <DialogShell
      title="พิมพ์สรุปงบ (A4)"
      subtitle="A4 แนวตั้ง · ยอดรวม + งบตามหมวด + รายการค้างจ่าย"
      icon={<Printer {...ICON_SM} />}
      wide
      onClose={onClose}
      footer={
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <button type="button" className="btn-secondary" onClick={onClose}>ปิด</button>
          <button
            type="button"
            className="btn-primary"
            disabled={printing || !data.summary.money}
            onClick={() => { setPrintedAt(new Date()); setPrinting(true) }}
          >
            <Printer {...ICON_SM} />
            พิมพ์ / บันทึกเป็น PDF
          </button>
        </div>
      }
    >
      <label className="flex min-h-[44px] items-center gap-3 text-sm text-gray-800">
        <input type="checkbox" className="h-5 w-5 shrink-0" checked={includePayments} onChange={e => setIncludePayments(e.target.checked)} />
        <span>รวมรายการจ่ายทั้งหมด</span>
      </label>
      <label className="flex min-h-[44px] items-center gap-3 text-sm text-gray-800">
        <input type="checkbox" className="h-5 w-5 shrink-0" checked={showEnvelope} onChange={e => setShowEnvelope(e.target.checked)} />
        <span>แสดงยอดซองเทียบค่าใช้จ่าย</span>
      </label>
      <p className="field-hint">ในหน้าต่างพิมพ์ เลือกเครื่องพิมพ์ หรือ &quot;บันทึกเป็น PDF&quot; · ปิด &quot;หัวกระดาษและท้ายกระดาษ&quot;</p>
      <div className="h-[50dvh] overflow-y-auto rounded-lg border border-gray-200 bg-gray-100 p-2">
        <div className="bg-white">
          <ScaledPreview docWidth={frameWidthPx('A4', 'portrait')} label="ตัวอย่างสรุปงบประมาณ">
            {doc(printedAt)}
          </ScaledPreview>
        </div>
      </div>

      <PrintPortal open={printing} paper="a4" onDone={() => setPrinting(false)}>
        <div data-shop="seating">
          <SeatPageStyle paper="A4" orientation="portrait" />
          {printing ? doc(printedAt) : null}
        </div>
      </PrintPortal>
    </DialogShell>
  )
}
