'use client'
// ยอดที่ให้ลูกค้าโอน + QR พร้อมเพย์ใส่ยอดให้แล้ว : เงินจองก่อน แล้วค่าเช่าที่เหลือกับเงินประกันช่วงวันรับรถ
// กล่อง QR คือรูปเดียวกับที่บันทึก (มีชื่อร้าน เลขที่ใบเช่า และยอด) เพราะส่วนใหญ่เปิดหน้านี้บนเครื่องที่ใช้โอนเงิน ต้องบันทึกรูปไปเปิดในแอปธนาคาร
import { useRef, useState } from 'react'
import { Download, Loader2, MessageCircle, QrCode } from 'lucide-react'
import CopyButton from '@/components/book/CopyButton'
import { lineHref } from '@/components/book/links'
import QrImage from '@/components/rental/QrImage'
import { ICON_SM } from '@/components/theme/icons'
import { ExportMessageBox, ExportResultView } from '@/components/wedding/docs/ImageExportBar'
import { useImageExport } from '@/components/wedding/docs/useImageExport'
import { carShopName } from '@/lib/cars'
import type { MyCar } from '@/lib/carsLink'
import { isWebKit } from '@/lib/exportImage'
import { baht } from '@/lib/format'
import { formatPromptPayId, parsePromptPayId, promptPayPayload } from '@/lib/promptpay'
import { Message, Section } from './parts'
import { payView, type PayView } from './portalModel'
import { shopContact } from './Shell'

export default function PayCard({ rent: r, now }: { rent: MyCar; now: number }) {
  const [early, setEarly] = useState(false)
  const v = payView(r, now)
  if (!v) return null
  const line = lineHref(shopContact(r.shop).line_url, shopContact(r.shop).line_id)
  return (
    <Section id="pay" icon={QrCode} title={v.title}>
      <div className="space-y-1">
        <p className="text-3xl font-extrabold tabular-nums text-gray-900">{baht(v.amount)}</p>
        {v.lines.map(x => <p key={x} className="text-base text-gray-700">{x}</p>)}
      </div>
      {v.open || early ? (
        <>
          <PayTo rent={r} v={v} />
          <p className="text-base text-gray-700">โอนแล้วส่งสลิปให้ร้านทาง LINE ร้านตรวจแล้วยอดในหน้านี้จะเปลี่ยนให้</p>
          {line && <a href={line} rel="noreferrer" referrerPolicy="no-referrer" className="btn-secondary w-full"><MessageCircle {...ICON_SM} />เปิด LINE ของร้าน</a>}
        </>
      ) : <button type="button" className="btn-secondary w-full" onClick={() => setEarly(true)}><QrCode {...ICON_SM} />โอนก่อนก็ได้ เปิด QR</button>}
    </Section>
  )
}

function PayTo({ rent: r, v }: { rent: MyCar; v: PayView }) {
  const pp = parsePromptPayId(r.terms.promptpay), banks = r.terms.banks
  if (!pp && banks.length === 0) return <Message tone="info">สอบถามเลขบัญชีจากร้านก่อนโอน</Message>
  return (
    <>
      {pp && <QrBox rent={r} v={v} id={pp.display} />}
      {banks.length > 0 && (
        <div>
          <h3 className="text-base font-semibold text-gray-900">{pp ? 'หรือโอนเข้าบัญชี' : 'โอนเข้าบัญชี'}</h3>
          <ul className="divide-y divide-gray-100">
            {banks.map((b, i) => (
              <li key={i} className="flex items-center justify-between gap-3 py-3">
                <div className="min-w-0">
                  <p className="break-words text-sm text-gray-600">{b.bank}</p>
                  <p className="break-words text-xl font-semibold tabular-nums text-gray-900">{b.no}</p>
                  {b.name && <p className="break-words text-base text-gray-800">{b.name}</p>}
                </div>
                <CopyButton text={b.no.replace(/[^0-9]/g, '') || b.no} ariaLabel={`คัดลอกเลขบัญชี ${b.bank} ${b.no}`} className="shrink-0" />
              </li>
            ))}
          </ul>
        </div>
      )}
    </>
  )
}

function QrBox({ rent: r, v, id }: { rent: MyCar; v: PayView; id: string }) {
  const node = useRef<HTMLDivElement>(null)
  const [drawn, setDrawn] = useState<string | null>(null)
  const payload = promptPayPayload(id, v.amount), name = r.terms.promptpay_name, ready = drawn !== null
  const exp = useImageExport({ getNode: () => node.current, fileBase: `pay-${r.code}`, ready, pixelRatio: 3, again: 'รูปพร้อมแล้ว กด "บันทึกรูป QR" อีกครั้ง', signature: [payload, name, r.code, r.shop.shop_name, ready].join('|') })
  return (
    <div className="space-y-3">
      {/* จัดกลางที่กล่องนอก: ระยะขอบของกล่องที่แปลงเป็นรูปจะติดไปในรูป แล้ว QR ถูกตัด */}
      <div className="mx-auto w-full max-w-xs"><div ref={node} className="w-full space-y-3 rounded-2xl border border-gray-200 bg-white p-4 text-center">
        <div>
          <p className="break-words text-base font-semibold text-gray-900">{carShopName(r.shop.shop_name)}</p>
          <p className="text-sm text-gray-600">{v.label} เลขที่ {r.code}</p>
        </div>
        <QrImage text={payload} size={232} onDataUrl={setDrawn} />
        <div>
          <p className="text-2xl font-extrabold tabular-nums text-gray-900">{baht(v.amount)}</p>
          {name && <p className="break-words text-base font-semibold text-gray-900">{name}</p>}
          <p className="text-sm text-gray-600">พร้อมเพย์ <span className="tabular-nums">{formatPromptPayId(id)}</span></p>
        </div>
      </div></div>
      {/* ไอโฟนบันทึกลงรูปภาพได้จากแผ่นแชร์เท่านั้น ; เครื่องอื่นดาวน์โหลดลงเครื่องเลย */}
      <button type="button" className="btn-primary min-h-[52px] w-full" disabled={!ready || exp.busy} onClick={() => void (exp.canShare && isWebKit() ? exp.share() : exp.download())}>{exp.busy ? <Loader2 {...ICON_SM} className="animate-spin" /> : <Download {...ICON_SM} />}บันทึกรูป QR</button>
      <ExportMessageBox message={exp.message} />
      <ExportResultView exp={exp} alt={`QR ${v.label} ${baht(v.amount)}`} />
      <div className="flex items-center justify-between gap-3">
        <p className="min-w-0 text-base text-gray-700">เปิดแอปธนาคาร เลือกสแกน แล้วเลือกรูป QR นี้ ยอดเงินขึ้นให้เอง{name ? ` ตรวจว่าเป็นชื่อ ${name}` : ''}</p>
        <CopyButton text={id} ariaLabel="คัดลอกเลขพร้อมเพย์" className="shrink-0" />
      </div>
    </div>
  )
}
