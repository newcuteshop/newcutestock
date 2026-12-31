'use client'
// ฟอร์มจองรถ (ใบใหม่ + แก้ใบเดิม) — ส่ง car_save_booking ครั้งเดียว: ใบเช่า + เงินมัดจำที่รับพร้อมกัน
// รหัสใบสร้างครั้งเดียวต่อการเปิดฟอร์ม → เน็ตหลุดแล้วกดซ้ำไม่เกิดใบซ้ำ ; ใบเดิมส่งเฉพาะช่องที่เปลี่ยน
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { FileSignature, History, Loader2, ReceiptText, RefreshCw, Save } from 'lucide-react'
import ConfirmDialog from '@/components/cars/kit/ConfirmDialog'
import { DialogMessage } from '@/components/cars/kit/CarDialog'
import { StatusBadge, newLine } from '@/components/cars/kit/ui'
import { dropPage } from '@/components/cars/kit/useBackLayer'
import { useUnsavedGuard } from '@/components/cars/kit/useUnsavedGuard'
import { useNow } from '@/components/rental/calendar/useNow'
import { ICON, ICON_SM, ICON_XS } from '@/components/theme/icons'
import { RENTAL_STATUS_LABEL, carTitle, carWhen, findClash, toBkkParts, vatOn, vatParts, type CarBoot, type CarCustomer, type Rental } from '@/lib/cars'
import { carRpc } from '@/lib/carsRpc'
import { baht, formatThaiDateTime } from '@/lib/format'
import { num, round2 } from '@/lib/money'
import { newUuid } from '@/lib/products'
import CarTimeSection, { useQueue } from './CarTimeSection'
import { CustomerSection, MoneySection, NoteSection, PlaceSection, SaveSection } from './DetailSections'
import { blankDraft, breaksContract, changeTexts, changesOf, draftOf, editableKeys, workOut, type BookingDraft, type Worked } from './bookingModel'
import { submitBooking } from './submitBooking'
import type { FormBits } from './parts'

// ฟอร์มที่กรอกค้าง (เฉพาะแท็บนี้): LINE/iPhone ปิดหน้าเองตอนสลับแอปบ่อย — ไม่เก็บข้อมูลลูกค้า เก็บแค่รหัสไว้โหลดใหม่
const KEEP_KEY = 'cars-booking-draft'
interface Kept { v: 1; at: string; customerId: string; name: string; d: BookingDraft }
function readKept(): Kept | null {
  try {
    const k = JSON.parse(window.sessionStorage.getItem(KEEP_KEY) ?? 'null') as Kept | null
    return k?.v === 1 && k.d && Date.now() - Date.parse(k.at) < 24 * 3600_000 ? k : null
  } catch { return null }
}
function writeKept(k: Kept | null) {
  try { if (k) window.sessionStorage.setItem(KEEP_KEY, JSON.stringify(k)); else window.sessionStorage.removeItem(KEEP_KEY) } catch { /* เครื่องปิดที่เก็บข้อมูลไว้ */ }
}

export default function BookingForm({ boot, initial, preset }: {
  boot: CarBoot
  initial: Rental | null
  preset?: { car?: string; from?: string; to?: string; fromTime?: string; toTime?: string; customer?: CarCustomer | null }
}) {
  const router = useRouter()
  const { cars, settings } = boot
  const [id] = useState(() => initial?.id ?? newUuid())
  const [payId] = useState(newUuid)
  const [rental, setRental] = useState(initial)
  const [d, setD] = useState<BookingDraft>(() => (initial ? draftOf(initial, cars, settings) : blankDraft(cars, settings, preset)))
  const first = useRef(d)
  const [gen, setGen] = useState(0) // เปลี่ยนทั้งฟอร์ม (กรอกต่อ/โหลดใหม่) → กล่องพับประเมินใหม่
  const [kept, setKept] = useState<Kept | null>(null)
  const [tried, setTried] = useState(false)
  const [busy, setBusy] = useState(false)
  const [uploading, setUploading] = useState(false)
  const [done, setDone] = useState(false)
  const [fail, setFail] = useState<{ text: string; stale: boolean } | null>(null)
  const [differs, setDiffers] = useState<Rental | null>(null)
  const busyRef = useRef(false)
  const root = useRef<HTMLDivElement>(null)

  const now = useNow(60_000) ?? (Date.parse(boot.now) || 0)
  const w = useMemo(() => workOut(d, { cars, settings, now, rental }), [d, cars, settings, now, rental])
  const patch = useMemo(() => (rental ? changesOf(w.values, rental) : {}), [w, rental])
  const queue = useQueue(d.startDay, d.endDay)
  const clash = queue.state === 'ready' && w.start && w.end ? findClash(d.car_id, Date.parse(w.start), Date.parse(w.end), queue.rows, queue.blocks, now, rental?.id) : null

  const changed = rental ? Object.keys(patch).length > 0 : d !== first.current
  const guard = useUnsavedGuard(changed && !done, rental ? `/cars/rentals/${rental.id}` : '') // ใบใหม่มีของที่กรอกค้างเก็บไว้ให้แล้ว
  const set = useCallback((p: Partial<BookingDraft> | ((x: BookingDraft) => Partial<BookingDraft>)) => { setD(v => ({ ...v, ...(typeof p === 'function' ? p(v) : p) })); setFail(null) }, [])
  const can = useMemo(() => { const keys = editableKeys(rental?.status ?? null); return (k: Parameters<FormBits['can']>[0]) => keys.includes(k) }, [rental])
  const f: FormBits = { d, w, boot, rental, now, busy: busy || done, set, err: k => (tried ? w.errors[k] : undefined), can }

  useEffect(() => { if (!initial) setKept(readKept()) }, [initial])
  useEffect(() => {
    if (initial || done || d === first.current) return
    writeKept({ v: 1, at: new Date().toISOString(), customerId: d.customer?.id ?? '', name: d.customer?.name ?? '', d: { ...d, customer: null } })
  }, [d, done, initial])

  async function resume(k: Kept) {
    setBusy(true)
    const res = k.customerId ? await carRpc<{ customer: CarCustomer | null }>('car_history', { p_car: null, p_customer: k.customerId }) : null
    setBusy(false)
    setD({ ...first.current, ...k.d, extras: k.d.extras.map(l => ({ ...newLine(), name: l.name, amount: l.amount })), customer: res?.ok ? res.data.customer : null })
    setGen(g => g + 1)
  }

  function showProblem(selector: string) {
    requestAnimationFrame(() => {
      const el = root.current?.querySelector<HTMLElement>(selector)
      el?.scrollIntoView({ block: 'center' })
      el?.focus({ preventScroll: true })
    })
  }

  async function save() {
    if (busyRef.current || done) return
    setTried(true)
    if (Object.keys(w.errors).length > 0) { showProblem('[aria-invalid="true"],[data-bad]'); return }
    // ฐานข้อมูลตรวจคิวเฉพาะตอนเปลี่ยนรถ/เวลา ; ต่อเวลาล็อกที่หมดไปแล้วต้องกันเองไม่ให้ทับคิวใหม่
    if (rental?.status === 'hold' && 'hold_until' in patch && clash) { setFail({ text: 'ต่อเวลาล็อกคิวไม่ได้ เพราะช่วงนี้มีคิวอื่นแล้ว เปลี่ยนวันหรือเปลี่ยนรถก่อน', stale: false }); return }
    busyRef.current = true
    setBusy(true)
    setFail(null)
    const pay = w.pay > 0 ? { id: payId, amount: w.pay, method: d.pay.method, slip: d.pay.slip[0] ?? null } : null
    const { res, differs: odd } = await submitBooking({ id, rental, values: w.values, patch, hold: d.hold, pay })
    busyRef.current = false
    setBusy(false)
    if (!res.ok) {
      setFail({ text: res.error, stale: res.stale })
      if (res.clash) { queue.reload(); showProblem('#bk-start, #bk-end') }
      return
    }
    writeKept(null)
    setDone(true)
    if (odd) { setDiffers(res.data); return }
    openRental()
  }
  /** แทนที่หน้าฟอร์มในประวัติ: ปัดกลับจากใบเช่าแล้วไม่เจอฟอร์มที่บันทึกไปแล้ว */
  function openRental() { dropPage(() => { router.replace(`/cars/rentals/${id}`); router.refresh() }) }

  async function reload() {
    setBusy(true)
    const res = await carRpc<Rental>('car_booking', { p_id: id })
    setBusy(false)
    if (!res.ok) { setFail({ text: res.error, stale: true }); return }
    setRental(res.data)
    setD(draftOf(res.data, cars, settings))
    setGen(g => g + 1)
    setTried(false)
    setFail(null)
    queue.reload()
  }

  const closed = rental?.status === 'done' || rental?.status === 'cancelled'
  const label = rental ? 'บันทึกการแก้ไข' : d.hold ? 'ล็อกคิว' : w.pay > 0 ? `จองและรับ ${baht(w.pay)}` : 'บันทึกการจอง'
  const problems = tried ? Array.from(new Set(Object.values(w.errors))) : []
  const summary = <Summary f={f} patch={patch} />

  return (
    <div ref={root} className="space-y-4">
      {kept && !changed && (
        <div className="alert-info flex-wrap items-center">
          <History {...ICON_SM} />
          <p className="min-w-0 flex-1 basis-52 break-words">มีใบจองที่กรอกค้างไว้{kept.name ? ` ของ ${kept.name}` : ''} เมื่อ {formatThaiDateTime(kept.at)}</p>
          <div className="flex gap-2">
            <button type="button" className="btn-secondary px-3" disabled={busy} onClick={() => { writeKept(null); setKept(null) }}>ทิ้ง</button>
            <button type="button" className="btn-primary px-4" disabled={busy} onClick={() => void resume(kept)}>กรอกต่อ</button>
          </div>
        </div>
      )}
      {rental?.status === 'out' && <DialogMessage tone="info" text="รถอยู่กับลูกค้าแล้ว แก้ได้เฉพาะวันคืน ราคา บริการเสริม ที่คืนรถ ผู้ขับ คนรับรถ และหมายเหตุ" />}
      {closed && <DialogMessage tone="info" text={`ใบนี้${RENTAL_STATUS_LABEL[rental.status]}แล้ว แก้ได้เฉพาะหมายเหตุ`} />}

      <div className="lg:grid lg:grid-cols-[minmax(0,1fr)_20rem] lg:items-start lg:gap-6">
        <div key={gen} className="min-w-0 space-y-4">
          {!closed && (
            <>
              <CarTimeSection f={f} queue={queue} />
              <CustomerSection f={f} />
              <PlaceSection f={f} />
              <MoneySection f={f} />
            </>
          )}
          <NoteSection f={f} />
          {(!rental || rental.status === 'hold') && <SaveSection f={f} ownerId={id} onUploading={setUploading} />}
          <div className="lg:hidden">{summary}</div>
        </div>
        <aside className="hidden lg:block lg:sticky lg:top-6 lg:max-h-[calc(100dvh-9rem)] lg:overflow-y-auto overscroll-contain" aria-label="สรุปใบเช่า">{summary}</aside>
      </div>

      <div className="sticky bottom-0 z-20 -mx-3 sm:-mx-4 md:mx-0 bottom-bar px-3 pt-3 pb-3 sm:px-5 after:pointer-events-none after:absolute after:inset-x-0 after:top-full after:h-[env(safe-area-inset-bottom)] after:bg-white">
        {fail && (
          <div className="mb-2 max-h-[40dvh] space-y-2 overflow-y-auto">
            <DialogMessage tone="err" text={fail.text} />
            {fail.stale && <button type="button" className="btn-secondary w-full sm:w-auto" disabled={busy} onClick={() => void reload()}><RefreshCw {...ICON_SM} />โหลดข้อมูลล่าสุด (ที่แก้ไว้จะหายไป)</button>}
          </div>
        )}
        {!fail && problems.length > 0 && <p role="status" className="mb-2 text-xs font-medium text-red-700">ยังกรอกไม่ครบ: {problems.join(' · ')}</p>}
        {!fail && problems.length === 0 && breaksContract(rental, patch) && <p className="mb-2 flex items-start gap-1.5 text-xs font-medium text-amber-900 lg:hidden"><FileSignature {...ICON_XS} className="mt-px shrink-0" />บันทึกแล้วต้องให้ลูกค้าเซ็นสัญญาใหม่</p>}
        <div className="flex items-center gap-2 sm:gap-3">
          <div className="min-w-0 flex-1" aria-live="polite">
            <p className="truncate text-xs text-gray-600">{w.days ? `${w.days} วัน · ประกัน ${baht(num(w.values.deposit))}` : 'ยอดรวม'}</p>
            <p className="money text-lg font-semibold text-gray-900">{baht(w.total)}</p>
          </div>
          <button type="button" className="btn-primary min-h-[48px] shrink-0 px-4 sm:px-6" disabled={busy || done || uploading || (!!rental && !changed)} onClick={() => void save()}>
            {busy || done ? <Loader2 {...ICON_SM} className="animate-spin" /> : <Save {...ICON_SM} />}
            {uploading ? 'รอรูปอัปโหลดก่อน' : busy ? 'กำลังบันทึก...' : done ? 'บันทึกแล้ว' : rental && !changed ? 'ยังไม่ได้แก้' : label}
          </button>
        </div>
      </div>

      {/* ทับหน้าต่างลูกค้า (z-60) ได้ : กดลิงก์ในหน้าต่างนั้นแล้วคำเตือนต้องอยู่บนสุด */}
      <div className="relative z-[70] !mt-0">
        <ConfirmDialog open={guard.leaveTo !== null} title="ยังไม่ได้บันทึก" confirmLabel="ออกโดยไม่บันทึก" tone="danger" onConfirm={guard.leave} onCancel={guard.stay}>
          <p>{rental ? 'สิ่งที่แก้ไว้จะหายไป' : 'ข้อมูลที่กรอกไว้ยังเก็บอยู่ในหน้าต่างนี้ กลับมาหน้าจองใหม่แล้วกด "กรอกต่อ" ได้'}</p>
        </ConfirmDialog>
      </div>
      <ConfirmDialog open={differs !== null} title="บันทึกแล้ว แต่ตรวจเงินอีกครั้ง" confirmLabel="ไปหน้าใบเช่า" onConfirm={openRental} onCancel={openRental}>
        {differs && <p>ใบ {differs.code} ถูกบันทึกไว้ตั้งแต่กดครั้งแรก สถานะตอนนี้คือ {RENTAL_STATUS_LABEL[differs.status]} รับเงินแล้ว {baht(differs.paid)} ถ้าไม่ตรงกับที่ตั้งใจ แก้ต่อในหน้าใบเช่า</p>}
      </ConfirmDialog>
    </div>
  )
}

function Row({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return <div className={strong ? 'flex items-baseline justify-between gap-3 border-t border-gray-200 pt-2 text-base font-semibold text-gray-900' : 'flex items-baseline justify-between gap-3 text-gray-700'}><dt className="min-w-0 break-words">{label}</dt><dd className="money shrink-0">{value}</dd></div>
}

/** สรุปยอด + สิ่งที่จะเปลี่ยน (ใบเดิม) — จอกว้างอยู่ข้างฟอร์ม จอเล็กอยู่ท้ายฟอร์ม */
function Summary({ f: { d, w, boot, rental }, patch }: { f: FormBits; patch: Worked['values'] }) {
  const vat = vatOn(boot.settings, w.start ? toBkkParts(w.start).day : boot.today) && w.total > 0 ? vatParts(w.total) : null
  const texts = rental ? changeTexts(patch, rental, boot.cars) : []
  const left = rental ? round2(w.total - rental.paid) : 0
  return (
    <div className="card space-y-4 p-4 sm:p-5">
      <h2 className="section-title"><ReceiptText {...ICON} />สรุป{rental && <StatusBadge status={rental.status} />}</h2>
      <div className="space-y-0.5 text-sm text-gray-700">
        <p className="break-words font-semibold text-gray-900">{w.car ? carTitle(w.car) : 'ยังไม่ได้เลือกรถ'}</p>
        <p>{w.start ? carWhen(w.start) : 'ยังไม่เลือกวันรับ'} ถึง {w.end ? carWhen(w.end) : 'ยังไม่เลือกวันคืน'}</p>
        <p className="break-words">{d.customer ? d.customer.name : 'ยังไม่ได้เลือกลูกค้า'}{d.customer?.black && <span className="badge-out ml-2">บัญชีดำ</span>}</p>
      </div>
      <dl className="space-y-2 text-sm">
        <Row label={`ค่าเช่า ${w.days || '-'} วัน x ${baht(w.price)}`} value={baht(w.rent)} />
        {w.extras.map((l, i) => <Row key={i} label={l.name} value={baht(l.amount)} />)}
        {w.discount > 0 && <Row label="ส่วนลด" value={baht(-w.discount)} />}
        {rental?.charges.map((l, i) => <Row key={`c${i}`} label={l.name} value={baht(l.amount)} />)}
        <Row strong label="รวม" value={baht(w.total)} />
        {vat && <><Row label="ก่อน VAT" value={baht(vat.base)} /><Row label="VAT 7%" value={baht(vat.vat)} /></>}
        {rental && rental.paid > 0 && <><Row label="รับแล้ว" value={baht(rental.paid)} /><Row label={left < 0 ? 'ต้องคืนลูกค้า' : 'เหลือเก็บ'} value={baht(Math.abs(left))} /></>}
        <Row label="เงินประกัน (คืนลูกค้า)" value={baht(num(w.values.deposit))} />
      </dl>
      {texts.length > 0 && (
        <div className="panel p-3 text-sm">
          <p className="font-semibold text-gray-900">สิ่งที่จะเปลี่ยน</p>
          <ul className="mt-1 list-disc space-y-0.5 pl-5 text-gray-700">{texts.map(t => <li key={t} className="break-words">{t}</li>)}</ul>
        </div>
      )}
      {breaksContract(rental, patch) && (
        <div role="alert" className="alert-warn"><FileSignature {...ICON_SM} /><p className="min-w-0 break-words">ใบนี้เซ็นสัญญาแล้ว บันทึกแล้วต้องให้ลูกค้าเซ็นใหม่ เพราะข้อมูลในสัญญาเปลี่ยน</p></div>
      )}
    </div>
  )
}
