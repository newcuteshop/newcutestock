'use client'
// ยอดที่ให้ลูกค้าโอน + QR พร้อมเพย์ใส่ยอดให้แล้ว : เงินจองก่อน แล้วค่าเช่าที่เหลือกับเงินประกันช่วงวันรับรถ
// กล่อง QR คือรูปเดียวกับที่บันทึก (มีชื่อร้าน เลขที่ใบเช่า และยอด) เพราะส่วนใหญ่เปิดหน้านี้บนเครื่องที่ใช้โอนเงิน ต้องบันทึกรูปไปเปิดในแอปธนาคาร
import { useRef, useState, type ReactNode } from 'react'
import { Download, Hourglass, Loader2, MessageCircle, QrCode, ReceiptText } from 'lucide-react'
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
import { payStage, slipWhen, type PayView } from './portalModel'
import { shopContact } from './Shell'
import SlipSend from './SlipSend'
import type { SlipInput } from './api'
import type { MyCarApi } from './useMyCar'

export default function PayCard({ rent: r, now, api, preview }: { rent: MyCar; now: number; api: MyCarApi; preview: boolean }) {
  const [early, setEarly] = useState(false)
  const [again, setAgain] = useState(false)
  const { stage, view: v, slip, waiting, rejected } = payStage(r, now)
  if (stage === 'none') return null
  const line = lineHref(shopContact(r.shop).line_url, shopContact(r.shop).line_id)
  const chat = (text: string) => line && <a href={line} rel="noreferrer" referrerPolicy="no-referrer" className="btn-secondary w-full"><MessageCircle {...ICON_SM} />{text}</a>
  // ส่งแล้วการ์ดสั้นลงมาก : เลื่อนกลับมาให้เห็นว่า "ส่งสลิปแล้ว"
  async function post(p: SlipInput) {
    const fail = await api.slip(p)
    if (!fail) { setAgain(false); setTimeout(() => document.getElementById('pay')?.scrollIntoView({ block: 'start' }), 60) }
    return fail
  }
  const send = (label: string) => slip && <SlipSend slip={stage === 'wait' ? { ...slip, amount: 0 } : slip} ask={stage === 'pay'} label={label} preview={preview} onSend={post} />

  if (stage === 'wait') return (
    <Section id="pay" icon={Hourglass} title="ส่งสลิปแล้ว รอร้านตรวจ">
      <ul className="divide-y divide-gray-100">
        {waiting.map((x, i) => (
          <li key={i} className="py-2 first:pt-0 last:pb-0">
            <p className="text-lg font-semibold text-gray-900">ส่งเมื่อ {slipWhen(x)}</p>
            {x.amount > 0 && <p className="text-base tabular-nums text-gray-700">ยอดที่ขอให้โอน {baht(x.amount)}</p>}
          </li>
        ))}
      </ul>
      <p role="status" className="text-base text-gray-700">เมื่อร้านตรวจว่าเงินเข้าแล้ว ยอดในหน้านี้จะเปลี่ยนให้เอง</p>
      {chat('แจ้งร้านทาง LINE')}
      {again ? <>{v && <><p className="text-base font-semibold text-gray-900">โอนเฉพาะส่วนที่ยังขาด ถ้าโอนครบแล้วไม่ต้องโอนอีก แนบรูปใหม่ได้เลย</p><PayTo rent={r} v={{ ...v, amount: 0 }} /></>}{send('แนบสลิปอีกใบ')}</> : <button type="button" className="btn-ghost w-full" onClick={() => setAgain(true)}>{v ? 'ยังโอนไม่ครบ หรือส่งผิดรูป' : 'ส่งผิดรูป แนบใหม่'}</button>}
    </Section>
  )
  if (stage === 'late' || !v) return (
    <Section id="pay" icon={ReceiptText} title="โอนเงินไปแล้วใช่ไหม">
      {rejected && <Rejected at={slipWhen(rejected)} reason={rejected.reason} />}
      <p className="text-base text-gray-700">เลยเวลาเก็บคิวรถแล้ว ถ้ายังไม่ได้โอน ติดต่อร้านก่อน ถ้าโอนไปแล้ว แนบสลิปให้ร้านตรวจได้ที่นี่</p>
      {send('แนบสลิปที่โอนแล้ว')}
    </Section>
  )
  return (
    <Section id="pay" icon={QrCode} title={v.title}>
      <div className="space-y-1">
        <p className="text-3xl font-extrabold tabular-nums text-gray-900">{baht(v.amount)}</p>
        {v.lines.map(x => <p key={x} className="text-base text-gray-700">{x}</p>)}
      </div>
      {rejected && <Rejected at={slipWhen(rejected)} reason={rejected.reason} />}
      {v.open || early ? (slip ? (
        <>
          <Step n={1} title="โอนเงิน"><PayTo rent={r} v={v} /></Step>
          <Step n={2} title="แนบสลิป">
            <p className="text-base text-gray-700">โอนแล้วกลับมาแนบสลิปที่นี่ ร้านตรวจแล้วยอดในหน้านี้จะเปลี่ยนให้</p>
            {send('เลือกรูปสลิป')}
          </Step>
        </>
      ) : (
        <>
          <PayTo rent={r} v={v} />
          <p className="text-base text-gray-700">โอนแล้วส่งสลิปให้ร้านทาง LINE ร้านตรวจแล้วยอดในหน้านี้จะเปลี่ยนให้</p>
          {chat('เปิด LINE ของร้าน')}
        </>
      )) : (
        <>
          {rejected && send('แนบสลิปใหม่')}
          <button type="button" className="btn-secondary w-full" onClick={() => setEarly(true)}><QrCode {...ICON_SM} />โอนก่อนก็ได้ เปิด QR</button>
        </>
      )}
    </Section>
  )
}

const Rejected = ({ at, reason }: { at: string; reason: string }) => <Message tone="warn">{`สลิปที่ส่งเมื่อ ${at} ไม่ผ่าน${reason ? `: ${reason}` : ''}\nตรวจแล้วแนบสลิปใหม่ หรือติดต่อร้าน`}</Message>

function Step({ n, title, children }: { n: number; title: string; children: ReactNode }) {
  return (
    <div className="space-y-3 border-t border-gray-100 pt-4">
      <h3 className="flex items-center gap-2 text-lg font-semibold text-gray-900"><span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-brand-600 text-base font-bold text-white" aria-hidden="true">{n}</span>{title}</h3>
      {children}
    </div>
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

/** amount 0 = QR ไม่ล็อกยอด (ลูกค้าส่งสลิปไปแล้วแต่ยังโอนไม่ครบ จะได้ไม่โอนเต็มยอดซ้ำ) */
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
          {v.amount > 0 && <p className="text-2xl font-extrabold tabular-nums text-gray-900">{baht(v.amount)}</p>}
          {name && <p className="break-words text-base font-semibold text-gray-900">{name}</p>}
          <p className="text-sm text-gray-600">พร้อมเพย์ <span className="tabular-nums">{formatPromptPayId(id)}</span></p>
        </div>
      </div></div>
      {/* ไอโฟนบันทึกลงรูปภาพได้จากแผ่นแชร์เท่านั้น ; เครื่องอื่นดาวน์โหลดลงเครื่องเลย */}
      <button type="button" className="btn-primary min-h-[52px] w-full" disabled={!ready || exp.busy} onClick={() => void (exp.canShare && isWebKit() ? exp.share() : exp.download())}>{exp.busy ? <Loader2 {...ICON_SM} className="animate-spin" /> : <Download {...ICON_SM} />}บันทึกรูป QR</button>
      <ExportMessageBox message={exp.message} />
      <ExportResultView exp={exp} alt={`QR ${v.label}${v.amount > 0 ? ` ${baht(v.amount)}` : ''}`} />
      <div className="flex items-center justify-between gap-3">
        <p className="min-w-0 text-base text-gray-700">เปิดแอปธนาคาร เลือกสแกน แล้วเลือกรูป QR นี้ {v.amount > 0 ? 'ยอดเงินขึ้นให้เอง' : 'แล้วใส่ยอดเอง'}{name ? ` ตรวจว่าเป็นชื่อ ${name}` : ''}</p>
        <CopyButton text={id} ariaLabel="คัดลอกเลขพร้อมเพย์" className="shrink-0" />
      </div>
    </div>
  )
}
