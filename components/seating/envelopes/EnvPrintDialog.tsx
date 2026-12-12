'use client'
// พิมพ์ "สรุปซองช่วยงาน" ให้บ่าวสาว: เลือกฝ่าย (แยกแผ่นต่อครอบครัวได้) · แสดงซองที่ยกเลิก · เรียงตามเลข/ชื่อ → ตัวอย่าง → พิมพ์ / PDF
// ส่งออก CSV ของรายการชุดเดียวกับที่จะพิมพ์ได้ด้วย (ตัวเลขตรงกันกับเอกสาร — ซองที่ยกเลิกไม่มียอดในคอลัมน์ยอดเงิน, 11/12/2569)
import { useMemo, useState } from 'react'
import { FileSpreadsheet, Printer } from 'lucide-react'
import DialogShell from '@/components/rental/booking/DialogShell'
import { ICON_SM } from '@/components/theme/icons'
import PrintPortal from '@/components/pos/PrintPortal'
import ScaledPreview from '@/components/wedding/docs/ScaledPreview'
import { DEFAULT_SEATING_SHOP_NAME } from '@/lib/seating'
import { thaiCollator } from '@/lib/seatingSearch'
import { useSeatEvent } from '@/components/seating/store/EventStore'
import { SeatPageStyle, frameWidthPx } from '@/components/seating/print/SeatDocKit'
import type { EnvBookState } from './useEnvelopeBook'
import EnvelopeSummaryDoc, { ENV_DOC_SIDE_LABEL, type EnvDocSide } from './EnvelopeSummaryDoc'
import { downloadEnvCsv } from './envCsv'

type Order = 'no' | 'name'
const SIDES: EnvDocSide[] = ['all', 'groom', 'bride', 'both']

export default function EnvPrintDialog({ book, onClose }: { book: EnvBookState; onClose(): void }) {
  const { event, settings } = useSeatEvent()
  const [side, setSide] = useState<EnvDocSide>('all')
  const [showVoid, setShowVoid] = useState(true)
  const [order, setOrder] = useState<Order>('no')
  const [printing, setPrinting] = useState(false)
  const [printedAt, setPrintedAt] = useState(() => new Date())

  const rows = useMemo(() => {
    const list = book.envelopes.filter(e => (side === 'all' || e.side === side) && (showVoid || !e.voided))
    return order === 'name'
      ? list.sort((a, b) => thaiCollator.compare(a.giver_name, b.giver_name) || a.no - b.no)
      : list.sort((a, b) => a.no - b.no)
  }, [book.envelopes, side, showVoid, order])

  if (!event) return null
  const t = book.totals
  const latest = book.counts[0] ?? null
  const stale = !!t && (t.after_count > 0 || t.changed_after_count > 0)
  const shopName = settings?.shop_name || DEFAULT_SEATING_SHOP_NAME
  const voidN = rows.filter(e => e.voided).length
  const doc = (at: Date) => (
    <EnvelopeSummaryDoc event={event} rows={rows} side={side} latestCount={latest} staleAfterCount={stale} shopName={shopName} printedAt={at} />
  )

  return (
    <DialogShell
      title="พิมพ์สรุปซองให้บ่าวสาว"
      subtitle="A4 แนวตั้ง · ยอดรวม + รายการทุกซอง + ช่องลงชื่อ"
      icon={<Printer {...ICON_SM} />}
      wide
      onClose={onClose}
      footer={
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <button type="button" className="btn-secondary" onClick={onClose}>ปิด</button>
          <button type="button" className="btn-secondary" onClick={() => downloadEnvCsv(event, rows)}>
            <FileSpreadsheet {...ICON_SM} />
            ส่งออก CSV ({rows.length - voidN} ซอง{voidN > 0 ? ` + ยกเลิก ${voidN}` : ''})
          </button>
          <button type="button" className="btn-primary" disabled={printing} onClick={() => { setPrintedAt(new Date()); setPrinting(true) }}>
            <Printer {...ICON_SM} />
            พิมพ์ / บันทึกเป็น PDF
          </button>
        </div>
      }
    >
      <div>
        <p className="field-label">ฝ่าย</p>
        <div className="flex flex-wrap gap-1" role="group" aria-label="ฝ่ายที่จะพิมพ์">
          {SIDES.map(s => (
            <button key={s} type="button" className="chip-toggle lift-hover lift-seg" aria-pressed={side === s} onClick={() => setSide(s)}>
              {ENV_DOC_SIDE_LABEL[s]}
            </button>
          ))}
        </div>
      </div>
      <div>
        <p className="field-label">เรียงตาม</p>
        <div className="flex flex-wrap gap-1" role="group" aria-label="เรียงตาม">
          <button type="button" className="chip-toggle lift-hover lift-seg" aria-pressed={order === 'no'} onClick={() => setOrder('no')}>เลขซอง</button>
          <button type="button" className="chip-toggle lift-hover lift-seg" aria-pressed={order === 'name'} onClick={() => setOrder('name')}>ชื่อ ก–ฮ</button>
        </div>
      </div>
      <label className="flex min-h-[44px] items-center gap-3 text-sm text-gray-800">
        <input type="checkbox" className="h-5 w-5 shrink-0" checked={showVoid} onChange={e => setShowVoid(e.target.checked)} />
        <span>แสดงซองที่ยกเลิก (ขีดฆ่า ไม่นับในยอด)</span>
      </label>
      <p className="field-hint">ในหน้าต่างพิมพ์ เลือกเครื่องพิมพ์ หรือ &quot;บันทึกเป็น PDF&quot; · ปิด &quot;หัวกระดาษและท้ายกระดาษ&quot;</p>
      <div className="max-h-[50dvh] overflow-y-auto rounded-lg border border-gray-200 bg-gray-100 p-2">
        <div className="bg-white">
          <ScaledPreview docWidth={frameWidthPx('A4', 'portrait')} label="ตัวอย่างสรุปซองช่วยงาน">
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
