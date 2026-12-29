'use client'
// เปิดดู พิมพ์ และส่งเอกสารของใบเช่า 1 ใบ
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { FileText, Loader2, Printer, RotateCcw } from 'lucide-react'
import PrintPortal from '@/components/pos/PrintPortal'
import CarDialog, { DialogMessage } from '@/components/cars/kit/CarDialog'
import { Field } from '@/components/cars/kit/ui'
import { makeQrDataUrl } from '@/components/rental/QrImage'
import { ICON_SM } from '@/components/theme/icons'
import { DateField, TimeField } from '@/components/wedding/booking-form/fields'
import { WedA4PageStyle, type DocMode } from '@/components/wedding/docs/docKit'
import ImageExportBar, { ExportMessageBox, ExportResultView } from '@/components/wedding/docs/ImageExportBar'
import ScaledPreview from '@/components/wedding/docs/ScaledPreview'
import { useImageExport, type ImageExport } from '@/components/wedding/docs/useImageExport'
import { CAR_PAY_KIND_LABEL, fromBkkParts, shopSign, type Car, type CarPayment, type CarSettings, type Rental } from '@/lib/cars'
import { contractGaps, type SignedContract } from '@/lib/carsContract'
import { carRpc } from '@/lib/carsRpc'
import { addDaysToKey, baht, bangkokTodayKey, formatThaiDate, formatThaiDateTime, formatThaiDayLong } from '@/lib/format'
import { isValidPromptPayId, promptPayPayload } from '@/lib/promptpay'
import ConfirmDoc, { payChoices } from './ConfirmDoc'
import ContractDoc, { COPIES } from './ContractDoc'
import { makeDocSnap } from './contractData'
import { useDocImages } from './docImages'
import InspectDoc, { inspectPhotos } from './InspectDoc'
import NoticeDoc, { type NoticeForm } from './NoticeDoc'
import ReceiptDoc, { receiptNo } from './ReceiptDoc'

/** confirm = ใบยืนยันการจอง · contract = สัญญา · out/in = ใบตรวจรถตอนส่ง/รับคืน · receipt = ใบรับเงิน · notice = หนังสือแจ้งชื่อผู้ขับ (ใบสั่ง) */
export type CarDocKind = 'confirm' | 'contract' | 'out' | 'in' | 'receipt' | 'notice'
interface BodyProps { rental: Rental; car: Car; settings: CarSettings; onClose(): void }

export default function CarDocDialog({ kind, payment, ticket, ...p }: BodyProps & {
  kind: CarDocKind
  payment?: CarPayment // เฉพาะ receipt: รายการเงินที่ออกใบรับ
  ticket?: Partial<Pick<NoticeForm, 'day' | 'time' | 'got'>> // เฉพาะ notice: วันเวลาในใบสั่งที่กรอกไว้แล้ว
}) {
  if (kind === 'contract') return <ContractBody {...p} />
  if (kind === 'out' || kind === 'in') return <InspectBody kind={kind} {...p} />
  if (kind === 'receipt') return <ReceiptBody payment={payment} {...p} />
  if (kind === 'notice') return <NoticeBody ticket={ticket} {...p} />
  return <ConfirmBody {...p} />
}

type Images = ReturnType<typeof useDocImages>

/** โครงเดียวกันทุกเอกสาร: ตัวเลือก → ตัวอย่าง → ปุ่มส่งรูป/พิมพ์ */
function Shell({ title, subtitle, exp, images, ready = true, width, top, preview, print, printLabel = 'พิมพ์ A4', onClose }: {
  title: string; subtitle: string; exp?: ImageExport; images?: Images; ready?: boolean; width: number
  top?: ReactNode; preview: ReactNode; print: ReactNode; printLabel?: string; onClose(): void
}) {
  const [printing, setPrinting] = useState(false)
  const off = !ready || (images ? !images.ready : false)
  return (
    <CarDialog wide title={title} subtitle={subtitle} icon={<FileText {...ICON_SM} />} busy={exp?.busy} onClose={onClose} footer={
      <>
        {exp && <><ExportMessageBox message={exp.message} /><ImageExportBar exp={exp} disabled={off} /></>}
        <button type="button" className={exp ? 'btn-secondary w-full' : 'btn-primary w-full'} disabled={off || printing} onClick={() => setPrinting(true)}><Printer {...ICON_SM} />{printLabel}</button>
      </>
    }>
      {top}
      {images && !images.ready && <p role="status" className="flex items-center gap-2 text-sm text-gray-600"><Loader2 {...ICON_SM} className="animate-spin" />กำลังโหลดรูป {images.done}/{images.total}</p>}
      {images?.ready && images.failed > 0 && <div className="space-y-2"><DialogMessage tone="warn" text={`โหลดรูปไม่ได้ ${images.failed} รูป เอกสารจะไม่มีรูปนั้น`} /><button type="button" className="btn-secondary w-full" onClick={images.retry}><RotateCcw {...ICON_SM} />โหลดรูปอีกครั้ง</button></div>}
      {exp && <ExportResultView exp={exp} alt={`รูป${title} ${subtitle}`} />}
      {ready && <ScaledPreview docWidth={width} className="rounded-lg border border-gray-200 bg-white" label={`ตัวอย่าง${title}`}>{preview}</ScaledPreview>}
      <PrintPortal open={printing} paper="a4" onDone={() => setPrinting(false)}>{print}</PrintPortal>
    </CarDialog>
  )
}

function Chips<T extends string>({ label, value, options, onChange }: { label: string; value: T; options: readonly { key: T; label: string }[]; onChange(v: T): void }) {
  return (
    <div role="group" aria-label={label}>
      <p className="field-label">{label}</p>
      <div className="flex flex-wrap gap-2">{options.map(o => <button key={o.key} type="button" className="chip-toggle" aria-pressed={o.key === value} onClick={() => onChange(o.key)}>{o.label}</button>)}</div>
    </div>
  )
}

function ConfirmBody({ rental: r, car, settings: s, onClose }: BodyProps) {
  const node = useRef<HTMLDivElement>(null)
  const choices = payChoices(r, s)
  const [pick, setPick] = useState(() => (r.status === 'hold' ? choices[0] : choices[choices.length - 1])?.label ?? '')
  const pay = choices.find(c => c.label === pick) ?? null
  const images = useDocImages([s.logo_path, car.photos[0] ?? ''])
  const payload = pay && isValidPromptPayId(s.promptpay) ? promptPayPayload(s.promptpay, pay.amount) : ''
  const [qr, setQr] = useState<{ of: string; src: string | null }>({ of: '', src: null })
  useEffect(() => {
    let alive = true
    if (payload) makeQrDataUrl(payload, 360).then(src => { if (alive) setQr({ of: payload, src }) }, () => { if (alive) setQr({ of: payload, src: null }) })
    return () => { alive = false }
  }, [payload])
  const ready = images.ready && qr.of === payload
  const exp = useImageExport({ getNode: () => node.current, fileBase: `rental-${r.code}`, ready, signature: [r.updated_at, r.paid, r.held, pick, payload, images.failed].join('|') })
  const doc = (mode: DocMode) => <ConfirmDoc ref={mode === 'image' ? node : undefined} mode={mode} rental={r} car={car} settings={s} pay={pay} logoSrc={images.src[s.logo_path] ?? null} carSrc={images.src[car.photos[0]] ?? null} qrSrc={payload ? qr.src : null} />
  return (
    <Shell title="ใบยืนยันการจอง" subtitle={r.code} exp={exp} images={images} width={1080} onClose={onClose} preview={doc('image')} print={<div data-shop="car"><WedA4PageStyle />{doc('print')}</div>} top={
      <>
        {choices.length > 0 && <Chips label="ยอดที่ให้ลูกค้าจ่ายตอนนี้" value={pick} onChange={setPick} options={[...choices.map(c => ({ key: c.label, label: `${c.label} ${baht(c.amount)}` })), { key: '', label: 'ไม่แสดงยอด' }]} />}
        {pay && !isValidPromptPayId(s.promptpay) && s.banks.length === 0 && <DialogMessage tone="warn" text="ยังไม่มีพร้อมเพย์หรือบัญชีของร้าน ลูกค้าจะไม่เห็นว่าต้องโอนไปที่ไหน เพิ่มได้ที่เมนูตั้งค่าร้าน" />}
      </>
    } />
  )
}

function ReceiptBody({ rental: r, car, settings: s, payment, onClose }: BodyProps & { payment?: CarPayment }) {
  const node = useRef<HTMLDivElement>(null)
  const [id, setId] = useState(payment?.id ?? r.payments.find(p => !p.void_at)?.id ?? '')
  const [now] = useState(() => new Date().toISOString())
  const p = r.payments.find(x => x.id === id) ?? payment
  const images = useDocImages([s.logo_path])
  const exp = useImageExport({ getNode: () => node.current, fileBase: `receipt-${p ? receiptNo(r, p) : r.code}`, ready: images.ready && !!p, signature: [r.updated_at, r.paid, r.held, id, p?.void_at, images.failed].join('|') })
  if (!p) return <CarDialog title="ใบรับเงิน" subtitle={r.code} icon={<FileText {...ICON_SM} />} onClose={onClose}><p className="text-sm text-gray-600">ใบเช่านี้ยังไม่มีการรับเงิน บันทึกรับเงินก่อน แล้วออกใบรับเงินได้ที่นี่</p></CarDialog>
  const doc = (mode: DocMode) => <ReceiptDoc ref={mode === 'image' ? node : undefined} mode={mode} rental={r} car={car} settings={s} payment={p} logoSrc={images.src[s.logo_path] ?? null} now={now} />
  return (
    <Shell title="ใบรับเงิน" subtitle={receiptNo(r, p)} exp={exp} images={images} width={1080} onClose={onClose} preview={doc('image')} print={<div data-shop="car"><WedA4PageStyle />{doc('print')}</div>} top={!payment && r.payments.length > 1 && (
      <Field label="รายการเงิน">{f => <select {...f} className="input" value={id} onChange={e => setId(e.target.value)}>{r.payments.map(x => <option key={x.id} value={x.id}>{formatThaiDate(x.paid_on)} {CAR_PAY_KIND_LABEL[x.kind]} {baht(x.amount)}{x.void_at ? ' (ยกเลิกแล้ว)' : ''}</option>)}</select>}</Field>
    )} />
  )
}

function InspectBody({ kind, rental: r, car, settings: s, onClose }: BodyProps & { kind: 'out' | 'in' }) {
  const node = useRef<HTMLDivElement>(null)
  const [cuts, setCuts] = useState<number[] | null>(null)
  const info = kind === 'in' ? r.in_info : r.out_info
  const photos = useMemo(() => Array.from(new Set(inspectPhotos(info).map(p => p.path))), [info])
  const images = useDocImages([s.logo_path], photos)
  const exp = useImageExport({ getNode: () => node.current, fileBase: `inspection-${kind}-${r.code}`, ready: images.ready && cuts !== null, autoPrepare: false, pixelRatio: 2, signature: [r.updated_at, kind, images.failed, cuts?.join()].join('|') })
  const doc = { kind, rental: r, car, settings: s, photos: images.src, logoSrc: images.src[s.logo_path], cuts }
  return (
    <Shell
      title={kind === 'in' ? 'ใบตรวจรถตอนรับคืน' : 'ใบตรวจรถตอนส่งมอบ'} subtitle={r.code} exp={info ? exp : undefined} images={images} width={794} onClose={onClose}
      top={!info && <DialogMessage tone="info" text={`ยังไม่ได้บันทึก${kind === 'in' ? 'รับคืนรถ' : 'ส่งมอบรถ'} นี่คือแบบฟอร์มว่าง พิมพ์ไปเขียนด้วยปากกาได้`} />}
      preview={<InspectDoc ref={node} mode="view" onCuts={setCuts} {...doc} />} print={<InspectDoc mode="print" {...doc} />}
    />
  )
}

function NoticeBody({ rental: r, car, settings: s, ticket, onClose }: BodyProps & { ticket?: Partial<NoticeForm> }) {
  const [cuts, setCuts] = useState<number[] | null>(null)
  const [today] = useState(bangkokTodayKey)
  const [f, setF] = useState<NoticeForm>({ day: '', time: '', got: '', no: '', place: '', unit: '', offence: '', who: r.customer.kind === 'company' && r.drivers.length > 0 ? 0 : -1, ...ticket })
  const set = (p: Partial<NoticeForm>) => setF(v => ({ ...v, ...p }))
  const at = fromBkkParts(f.day, f.time)
  const outside = at !== null && (Date.parse(at) < Date.parse(r.out_at ?? r.start_at) || (r.in_at !== null && Date.parse(at) > Date.parse(r.in_at)))
  const doc = { rental: r, car, settings: s, form: f, today, cuts }
  const text = (k: 'no' | 'place' | 'unit' | 'offence', label: string, hint?: string) => <Field label={label} hint={hint}>{p => <input {...p} className="input" value={f[k]} maxLength={200} onChange={e => set({ [k]: e.target.value })} />}</Field>
  return (
    <Shell title="หนังสือแจ้งชื่อผู้ขับ" subtitle={r.code} width={794} onClose={onClose} preview={<NoticeDoc mode="view" onCuts={setCuts} {...doc} />} print={<NoticeDoc mode="print" {...doc} />} top={
      <div className="space-y-4">
        <p className="text-sm text-gray-600">กรอกตามใบสั่ง ช่องที่เว้นไว้จะเป็นเส้นให้เขียนเอง ส่งหนังสือนี้พร้อมสำเนาสัญญาภายใน 30 วันนับจากวันที่ได้รับใบสั่ง</p>
        <div className="grid gap-4 sm:grid-cols-2">
          <DateField id="notice-day" label="วันที่ในใบสั่ง" value={f.day} max={today} onChange={day => set({ day })} />
          <TimeField id="notice-time" label="เวลาในใบสั่ง" value={f.time} onChange={time => set({ time })} />
          {text('no', 'เลขที่ใบสั่ง')}
          {text('unit', 'หน่วยงานที่ออกใบสั่ง', 'ชื่อสถานีหรือกองบังคับการ ตามหัวใบสั่ง')}
          {text('place', 'สถานที่')}
          {text('offence', 'ข้อหา')}
          <DateField id="notice-got" label="วันที่ได้รับใบสั่ง" value={f.got} max={today} onChange={got => set({ got })} />
        </div>
        {f.got && <DialogMessage tone={addDaysToKey(f.got, 30) < today ? 'err' : 'info'} text={`ต้องแจ้งภายใน ${formatThaiDayLong(addDaysToKey(f.got, 30))}${addDaysToKey(f.got, 30) < today ? ' ซึ่งเลยมาแล้ว รีบติดต่อหน่วยงานที่ออกใบสั่ง' : ''}`} />}
        {outside && <DialogMessage tone="warn" text="เวลาในใบสั่งไม่อยู่ในช่วงที่ลูกค้ารายนี้ใช้รถ ตรวจวันเวลาอีกครั้งก่อนส่ง" />}
        {r.drivers.length > 0 && <Chips label="ใครเป็นผู้ขับ" value={String(f.who)} onChange={v => set({ who: Number(v) })} options={[{ key: '-1', label: r.customer.kind === 'company' ? 'คนอื่น (เว้นไว้เขียนเอง)' : r.customer.name }, ...r.drivers.map((d, i) => ({ key: String(i), label: d.name }))]} />}
      </div>
    } />
  )
}

const DRAFT = 'draft'
function ContractBody({ rental: r, car, settings: s, onClose }: BodyProps) {
  const node = useRef<HTMLDivElement>(null)
  // สัญญาที่เซ็นแล้วเปิดจากชุดที่เก็บไว้เท่านั้น ; ฉบับปัจจุบันที่ยังไม่เซ็นมีให้เลือกเมื่อข้อมูลเปลี่ยนหลังเซ็น/ยังไม่เคยเซ็น
  const closed = r.status === 'done' || r.status === 'cancelled'
  const options = [...(r.contract_ok || (closed && r.contracts.length > 0) ? [] : [{ key: DRAFT, label: 'ยังไม่เซ็น' }]), ...r.contracts.map(c => ({ key: c.id, label: `เซ็นครั้งที่ ${c.no}` }))]
  const [pick, setPick] = useState(options[0]?.key ?? DRAFT)
  const [got, setGot] = useState<Record<string, SignedContract>>({})
  const [error, setError] = useState('')
  const [round, setRound] = useState(0)
  const [cuts, setCuts] = useState<number[] | null>(null)
  const draft = pick === DRAFT, signed = got[pick], waiting = !draft && !signed
  useEffect(() => {
    if (!waiting) return
    let alive = true
    setError('')
    void carRpc<SignedContract>('car_contract', { p_contract: pick }).then(res => {
      if (!alive) return
      if (res.ok && res.data) setGot(v => ({ ...v, [pick]: res.data }))
      else setError(res.ok ? 'ไม่พบสัญญาฉบับนี้' : res.error)
    })
    return () => { alive = false }
  }, [pick, waiting, round])

  const snap = useMemo(() => signed?.snap ?? makeDocSnap(r, car, s), [signed, r, car, s])
  const images = useDocImages(waiting ? [] : [snap.shop.logo_path])
  const gaps = draft ? contractGaps(r, car, s) : []
  const shop = shopSign(s), unsigned = shop && !waiting ? { customer: '', shop: shop.ink, names: { customer: r.customer.kind === 'company' ? r.customer.contact_name : r.customer.name, shop: shop.name } } : null // ฉบับที่ยังไม่เซ็น: ร้านลงชื่อไว้ให้ ลูกค้าเซ็นด้วยปากกาได้
  const doc = { snap, signs: signed?.signs ?? unsigned, meta: signed ? { no: signed.no, sha: signed.sha, at: signed.created_at, by: signed.by_name } : null, logoSrc: images.src[snap.shop.logo_path] ?? null, cuts }
  const exp = useImageExport({ getNode: () => node.current, fileBase: `contract-${r.code}`, ready: !!signed && images.ready && cuts !== null, autoPrepare: false, pixelRatio: 2, signature: [pick, images.failed, cuts?.join()].join('|') })
  return (
    <Shell
      title={snap.title} subtitle={r.code} exp={signed ? exp : undefined} images={images} ready={!waiting} width={794} onClose={onClose} printLabel="พิมพ์ 2 ฉบับ (ร้านและลูกค้า)"
      preview={<ContractDoc key={pick} ref={node} mode="view" copies={[COPIES[1]]} onCuts={setCuts} {...doc} />} print={<ContractDoc mode="print" {...doc} />}
      top={
        <>
          {options.length > 1 && <Chips label="เลือกฉบับ" value={pick} options={options} onChange={v => { setPick(v); setCuts(null) }} />}
          {draft && <DialogMessage tone="warn" text={r.contracts.length > 0 ? 'ข้อมูลสำคัญเปลี่ยนหลังเซ็น ฉบับนี้ต้องให้ลูกค้าเซ็นใหม่' : 'ฉบับนี้ลูกค้ายังไม่ได้เซ็น'} />}
          {gaps.length > 0 && <DialogMessage tone="warn" text={`ข้อมูลที่ยังขาดในสัญญา เพิ่มก่อนพิมพ์จะดีที่สุด\n${gaps.map(g => g.text).join(', ')}`} />}
          {signed && <p className="text-sm text-gray-600">เซ็นเมื่อ {formatThaiDateTime(signed.created_at)} น. ส่งรูปหรือพิมพ์ให้ลูกค้าเก็บไว้ 1 ฉบับ</p>}
          {waiting && !error && <p role="status" className="flex items-center gap-2 text-sm text-gray-600"><Loader2 {...ICON_SM} className="animate-spin" />กำลังเปิดสัญญา</p>}
          {waiting && error && <div className="space-y-2"><DialogMessage tone="err" text={error} /><button type="button" className="btn-secondary w-full" onClick={() => setRound(n => n + 1)}><RotateCcw {...ICON_SM} />เปิดอีกครั้ง</button></div>}
        </>
      }
    />
  )
}
