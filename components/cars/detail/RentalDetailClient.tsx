'use client'
// ใบเช่า 1 ใบ: ดูและทำทุกอย่างจากหน้านี้
// - ทุกการบันทึกได้ใบเช่าชุดใหม่กลับมาแทนทั้งก้อน แล้ว router.refresh() ให้เมนูและหน้าอื่นเห็นตาม
// - มือถือ: การ์ดเรียงตามลำดับงาน (order) · จอใหญ่: 2 คอลัมน์
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import Link from 'next/link'
import clsx from 'clsx'
import { ArrowLeft, Ban, CalendarClock, CarFront, CheckCircle2, ClipboardCheck, ClipboardPen, FileSignature, KeyRound, Link2, Loader2, MessageCircle, Pencil, ReceiptText, RefreshCw, Satellite, Undo2, Wallet } from 'lucide-react'
import { ICON, ICON_SM } from '@/components/theme/icons'
import { baht } from '@/lib/format'
import { CARS_MISSING_MSG, CAR_PAY_KIND_LABEL, carTitle, carWhen, freshBoot, rentalFlag, toBkkParts, vatOn, waitingSlips, type CarBoot, type CarPayKind, type CarPayment, type CarSlip, type Rental } from '@/lib/cars'
import { carRpc, type CarResult } from '@/lib/carsRpc'
import ConfirmDialog from '@/components/cars/kit/ConfirmDialog'
import ReasonDialog from '@/components/cars/kit/ReasonDialog'
import { useNow } from '@/components/rental/calendar/useNow'
import PageToast, { useToast } from '@/components/wedding/settings/PageToast'
import CustomerDialog from '@/components/cars/customers/CustomerDialog'
import CarDocDialog, { type CarDocKind } from '@/components/cars/docs/CarDocDialog'
import ContractSign from '@/components/cars/docs/ContractSign'
import CarGps from '@/components/cars/fleet/CarGps'
import { DialogMessage } from '@/components/cars/kit/CarDialog'
import PayDialog from '@/components/cars/kit/PayDialog'
import { useLateRefresh } from '@/components/cars/kit/useBackLayer'
import { useUnsavedGuard } from '@/components/cars/kit/useUnsavedGuard'
import { useAttachVideos, useVideoQueue, withVideos } from '@/components/cars/kit/useVideoQueue'
import SlipDialog from '@/components/cars/kit/SlipDialog'
import { ContactButtons, RentalAlerts, StatusBadge } from '@/components/cars/kit/ui'
import LinkAskDialog, { type LinkAsk } from '@/components/cars/link/LinkAskDialog'
import LinkBlock from '@/components/cars/link/LinkBlock'
import MakeLinkDialog from '@/components/cars/link/MakeLinkDialog'
import { parseCarLink } from '@/lib/carsLink'
import { ASK_MISSING_MSG, hasTail, isAsking, lacksInfo } from '@/components/cars/link/linkModel'
import { useCarLink } from '@/components/cars/link/useCarLink'
import { AssignDialog, ChargesDialog, NoteDialog } from './EditDialogs'
import { Block } from './parts'
import ExtendDialog from './ExtendDialog'
import HandoverBlock from './HandoverBlock'
import { CustomerBlock, DocsBlock, HistoryBlock, TimeBlock } from './InfoBlocks'
import LineDialog from './LineDialog'
import { lineKinds, type LineKind } from './lineText'
import { editRental, nextStep, type NextStep } from './logic'
import { MoneyBlock, PaymentsBlock } from './MoneyBlocks'

/** เปิดข้อมูลลูกค้ามาจากไหน บันทึกแล้วไปทำต่อ: ส่งสัญญา / เซ็นที่ร้าน / ส่งลิงก์ให้กรอก / ตรวจข้อมูลที่ลูกค้ากรอก */
type Back = 'link' | 'sign' | 'ask' | 'check'
type Open =
  | { k: 'extend' | 'assign' | 'note' | 'charges' | 'cancel' | 'undo' | 'confirm' | 'sign' | 'link' | 'resign' }
  | { k: 'line'; first?: LineKind }
  | { k: 'customer'; back?: Back; at?: string | null } // at = เวลาที่ลูกค้าส่งข้อมูลชุดที่กำลังตรวจ
  | { k: 'ask'; what: LinkAsk }
  | { k: 'pay'; kind?: CarPayKind }
  | { k: 'void'; pay: CarPayment }
  | { k: 'slip'; slip: CarSlip }
  | { k: 'doc'; doc: CarDocKind; pay?: CarPayment }

/** ขั้นตอนที่ผู้จัดการย้อนได้ */
const UNDO: Partial<Record<Rental['status'], { to: 'out' | 'booked'; label: string; text: string }>> = {
  out: { to: 'booked', label: 'ย้อนเป็น "จองแล้ว"', text: 'เลขไมล์ รูป ผลตรวจรถ และลายเซ็นตอนส่งรถจะหายไปจากใบนี้ และต้องทำขั้นตอนส่งรถใหม่ทั้งหมด รายการเงินที่ลงไว้ยังอยู่' },
  done: { to: 'out', label: 'ย้อนเป็น "กำลังเช่า"', text: 'เลขไมล์ รูป ผลตรวจรถ และลายเซ็นตอนรับคืนจะหายไปจากใบนี้ ค่าใช้จ่ายเพิ่ม จำนวนวัน และรายการเงินที่ลงตอนรับคืนยังอยู่ ให้ตรวจและแก้เองหลังย้อน' },
  cancelled: { to: 'booked', label: 'กู้คืนใบที่ยกเลิก', text: 'ใบนี้จะกลับเป็น "จองแล้ว" ถ้ารถยังว่างในช่วงเดิม' },
}
const CANCEL_REASONS = ['ลูกค้าขอยกเลิก', 'ลูกค้าไม่มารับรถ', 'ไม่โอนมัดจำตามเวลา', 'รถมีปัญหา ร้านขอยกเลิก', 'ลงข้อมูลผิด']
const HOLD_MORE_FALLBACK = 24

export default function RentalDetailClient({ boot, initial, canManage, me }: { boot: CarBoot; initial: Rental; canManage: boolean; me: string }) {
  const [r, setR] = useState(initial)
  const [open, setOpen] = useState<Open | null>(null)
  const [busy, setBusy] = useState<'load' | 'act' | null>(null)
  const [actError, setActError] = useState('')
  const [toast, setToast] = useToast()
  const lock = useRef(false)
  const seq = useRef(0)
  const top = useRef<HTMLDivElement>(null)
  const linkAt = useRef<HTMLDivElement>(null)
  const box = useCarLink(r)
  const videos = useVideoQueue(r.id)
  useAttachVideos(videos, r, x => setR(v => withVideos(v, x)))
  const [ink, setInk] = useState(false) // มีลายเซ็นบนจอเซ็นสัญญาที่ยังไม่ได้บันทึก
  const [askInk, setAskInk] = useState(false)
  const guard = useUnsavedGuard(videos.clips.length > 0 || ink, '/cars/rentals')
  const refresh = useLateRefresh(videos.clips.length > 0)
  const now = useNow() ?? Date.parse(boot.now)
  const { settings, cars } = useMemo(() => freshBoot(boot, r), [boot, r]) // ข้อมูลรถและร้านชุดที่มากับใบเช่า ใหม่กว่าตอนเปิดหน้า
  const car = cars.find(c => c.id === r.car_id)
  const signing = open?.k === 'sign'
  const close = useCallback(() => { setOpen(null); setActError('') }, [])

  const done = useCallback((next: Rental, text: string) => {
    seq.current++ // คำตอบของการอ่านที่ค้างอยู่เก่ากว่านี้ = ทิ้ง
    setR(next)
    setOpen(null)
    setActError('')
    setToast({ ok: true, text })
    refresh()
  }, [refresh, setToast])

  // มีป็อปอัปเปิดอยู่ = ไม่เปลี่ยนข้อมูลใต้ฟอร์มหรือใต้สัญญาที่ลูกค้ากำลังอ่าน
  const idle = useRef(true)
  idle.current = open === null
  /** text = กดเอง (มีวงหมุนและข้อความ) ; ไม่มี = อ่านเงียบๆ */
  const reload = useCallback(async (text?: string) => {
    const me = ++seq.current
    if (text) setBusy('load')
    const res = await carRpc<Rental>('car_booking', { p_id: initial.id })
    if (text) setBusy(null)
    if (me !== seq.current || !idle.current) return
    if (res.ok) setR(res.data)
    if (text) setToast(res.ok ? { ok: true, text } : { ok: false, text: res.error })
  }, [initial.id, setToast])

  /** ก่อนส่งหรือเซ็นสัญญา: อ่านใบเช่า ลูกค้า รถ และร้านชุดล่าสุดเสมอ */
  const openKind = useRef<string>()
  openKind.current = open?.k
  function openContract(k: 'sign' | 'link') {
    const mine = ++seq.current, was = r.contract_ok
    setOpen({ k })
    void carRpc<Rental>('car_booking', { p_id: r.id }).then(res => {
      if (!res.ok || mine !== seq.current || openKind.current !== k) return // อ่านไม่ได้ = ฐานข้อมูลตรวจซ้ำตอนบันทึกอยู่แล้ว
      setR(res.data)
      if (res.data.contract_ok && !was) { close(); setToast({ ok: true, text: 'ลูกค้าเซ็นสัญญาแล้ว' }) }
    })
  }
  /** แก้ข้อมูลลูกค้าแล้ว: อ่านใบเช่าใหม่ทั้งใบ (รหัสข้อมูลที่ใช้ส่งสัญญาเปลี่ยนตาม) */
  function customerSaved(c: Rental['customer'], back?: Back, at?: string | null) {
    done({ ...r, customer: c, name: c.name, phone: c.phone, line: c.line, black: c.black }, 'บันทึกข้อมูลลูกค้าแล้ว')
    if (back === 'ask') void askInfo(c)
    else if (back === 'check') void checked(at ?? null)
    else if (back) openContract(back)
    else void reload()
  }

  /** ส่งลิงก์ให้ลูกค้ากรอกข้อมูลเอง: มีลิงก์อยู่แล้วใช้อันเดิม ไม่มีก็สร้าง (ร้านยังไม่ต้องเซ็นอะไร) แล้วเปิดข้อความพร้อมส่ง LINE */
  async function askInfo(c = r.customer) {
    if (lock.current) return
    if (!hasTail(c)) {
      setOpen({ k: 'customer', back: 'ask' })
      return
    }
    close()
    if (box.status !== 'ready' || !box.link?.open || box.link.over) {
      lock.current = true
      setBusy('act')
      const res = await carRpc('car_link_ask', { p_id: r.id })
      lock.current = false
      setBusy(null)
      if (!res.ok) { setToast({ ok: false, text: res.error === CARS_MISSING_MSG ? ASK_MISSING_MSG : res.error }); return }
      box.put(res.data)
      if (openKind.current !== undefined) return // เปิดหน้าอื่นไปแล้วระหว่างรอ
    }
    setOpen({ k: 'line', first: 'link' })
  }
  /** ตรวจข้อมูลที่ลูกค้ากรอก: อ่านชุดล่าสุดก่อนเปิดเสมอ (อ่านเวลาส่งก่อนข้อมูล จะไม่มีทางตรวจผ่านชุดที่ยังไม่ได้เห็น) */
  async function openCheck() {
    if (lock.current) return
    lock.current = true
    setBusy('act')
    const sent = await carRpc('car_link', { p_id: r.id }), at = sent.ok ? parseCarLink(sent.data)?.info_at : null
    const mine = ++seq.current, res = sent.ok ? await carRpc<Rental>('car_booking', { p_id: r.id }) : sent
    lock.current = false
    setBusy(null)
    if (!res.ok) { setToast({ ok: false, text: res.error }); return }
    if (openKind.current !== undefined) return // เปิดหน้าอื่นไปแล้วระหว่างรอ
    if (mine === seq.current) setR(res.data as Rental)
    setOpen({ k: 'customer', back: 'check', at })
  }
  /** ข้อมูลถูกต้องแล้ว → ไปส่งสัญญาต่อ (ยังไม่ยืนยันการจอง = รับมัดจำก่อน) */
  async function checked(at: string | null) {
    if (lock.current) return
    lock.current = true
    setBusy('act')
    const res = await carRpc('car_info_ok', { p_id: r.id, p_at: at })
    lock.current = false
    setBusy(null)
    if (!res.ok) { setToast({ ok: false, text: res.error }); void reload(); return }
    box.put(res.data)
    if (parseCarLink(res.data)?.info) { setToast({ ok: false, text: 'ลูกค้าเพิ่งส่งข้อมูลใหม่ ตรวจอีกครั้ง' }); void openCheck(); return }
    setR(v => ({ ...v, info: false }))
    if (r.status === 'hold' || openKind.current !== undefined) { setToast({ ok: true, text: 'ตรวจข้อมูลลูกค้าแล้ว' }); void reload() } else openContract('link')
  }

  // กลับมาจากหน้าส่ง-รับรถ (หน้าจากแคชของเบราว์เซอร์) หรือสลับแอปกลับมา = อ่านใหม่
  const readAt = useRef(Date.parse(boot.now))
  useEffect(() => {
    const check = () => {
      if (document.visibilityState !== 'visible' || !idle.current || Date.now() - readAt.current < 20_000) return
      readAt.current = Date.now()
      void reload()
    }
    check()
    document.addEventListener('visibilitychange', check)
    return () => document.removeEventListener('visibilitychange', check)
  }, [reload])
  useEffect(() => { if (signing) top.current?.scrollIntoView({ block: 'start' }) }, [signing])

  // ลูกค้าเพิ่งเซ็นจากมือถือ: โหลดใบเช่าใหม่ให้เห็นทันที (มีป็อปอัปเปิดอยู่ = รอปิดก่อน)
  const freshSign = box.signed && open === null
  useEffect(() => {
    if (!freshSign) return
    void reload('ลูกค้าเซ็นสัญญาแล้ว') // อาจเซ็นที่ร้านจากอีกเครื่อง
    refresh()
  }, [freshSign, reload, refresh])
  // ลูกค้าเพิ่งส่งข้อมูลจากลิงก์: โหลดใบเช่าใหม่ให้เห็นข้อมูลที่กรอกมา
  const freshInfo = !!box.link?.info && !r.info && !r.contract_ok && open === null
  useEffect(() => {
    if (!freshInfo) return
    void reload('ลูกค้าส่งข้อมูลผู้เช่าแล้ว')
    refresh()
  }, [freshInfo, reload, refresh])
  const showLink = () => window.setTimeout(() => linkAt.current?.scrollIntoView({ block: 'start', behavior: 'smooth' }), 50)
  /** ลิงก์เปลี่ยนแล้ว (สร้าง ปิด ลบตำแหน่ง) → แสดงผลทันที แล้วอ่านใบเช่าใหม่เงียบๆ ให้ประวัติตรง */
  function linkDone(raw: unknown, text: string) {
    box.put(raw)
    close()
    setToast({ ok: true, text })
    void reload()
  }

  /** ปุ่มที่ทำทันที (ไม่มีฟอร์ม) */
  async function act(call: () => Promise<CarResult<Rental>>, text: string) {
    if (lock.current) return
    lock.current = true
    setBusy('act')
    setActError('')
    const res = await call()
    lock.current = false
    setBusy(null)
    if (res.ok) done(res.data, text)
    else if (open) setActError(res.error)
    else { setToast({ ok: false, text: res.error }); if (res.stale) void reload() }
  }
  const reopenSlip = (s: CarSlip) => void act(() => carRpc('car_slip_set', { p_id: s.id, p_what: 'wait', p: {} }), 'เปิดสลิปให้ตรวจใหม่แล้ว')
  const move = (to: string, reason?: string) => carRpc<Rental>('car_move', { p_id: r.id, p_to: to, p: reason ? { reason } : {} })
  const holdHours = settings.hold_hours || HOLD_MORE_FALLBACK
  const holdLeft = r.status === 'hold' && !!r.hold_until && Date.parse(r.hold_until) > now
  const keepHold = () => act(() => editRental(r, { hold_until: new Date(Date.parse(r.hold_until as string) + holdHours * 3600_000).toISOString() }), `ล็อกคิวต่ออีก ${holdHours} ชม. แล้ว`)
  const afterStale = () => { close(); void reload('โหลดข้อมูลล่าสุดแล้ว เปิดแก้ใหม่ได้เลย') }

  // ลิงก์ที่ใช้คิดขั้นต่อไป: ยังโหลดอยู่ = ถือว่ายังไม่มี ; ใช้ไม่ได้ หรือยังไม่รัน fix-49 (ไม่มี info) = ไม่เสนอให้ลูกค้ากรอกเอง
  const guest = r.info === undefined ? undefined : box.status === 'ready' ? box.link : box.status === 'load' ? null : undefined, canAsk = guest !== undefined && !(guest && (!guest.asks || guest.over)) && lacksInfo(r, now)
  const step = nextStep(r, now, guest)
  const late = rentalFlag(r, now) === 'overdue'
  const undo = canManage ? UNDO[r.status] : undefined
  const live = r.status === 'hold' || r.status === 'booked' || r.status === 'out'
  const cancellable = r.status === 'hold' || r.status === 'booked'
  const sendable = box.status === 'ready' ? box.link : null // หน้าลูกค้ายังใช้ไม่ได้ = ไม่มีข้อความแบบแนบลิงก์

  const clips = videos.clips.length
  const ask = (
    <ConfirmDialog open={guard.leaveTo !== null} title={ink ? 'ลายเซ็นยังไม่ได้บันทึก' : 'วิดีโอยังส่งไม่ถึงร้าน'} confirmLabel={ink ? 'ออกโดยไม่บันทึก' : 'ออกโดยไม่เก็บวิดีโอ'} tone="danger" onConfirm={guard.leave} onCancel={guard.stay}>
      {ink && <p>ถ้าออกตอนนี้ ลายเซ็นที่เซ็นไว้จะหาย ต้องให้ลูกค้าเซ็นใหม่</p>}
      {clips > 0 && <p>ถ้าออกตอนนี้ วิดีโอที่กำลังส่ง {clips} คลิปจะหาย</p>}
    </ConfirmDialog>
  )

  // ลูกค้าอ่านและเซ็นบนจอนี้: ซ่อนส่วนอื่นของใบเช่า (ประวัติ โน้ต บัญชีดำ) ไว้ก่อน
  if (signing && car) {
    return (
      <div ref={top} className="scroll-mt-4 space-y-4 sm:space-y-5">
        <button type="button" className="btn-secondary" onClick={() => (ink ? setAskInk(true) : close())}><ArrowLeft {...ICON_SM} />กลับไปใบเช่า</button>
        {ask}
        <ConfirmDialog open={askInk && ink} title="ลายเซ็นยังไม่ได้บันทึก" confirmLabel="ออกโดยไม่บันทึก" tone="danger" onConfirm={() => { setAskInk(false); close() }} onCancel={() => setAskInk(false)}>
          <p>ถ้ากลับตอนนี้ ลายเซ็นที่เซ็นไว้จะหาย ต้องให้ลูกค้าเซ็นใหม่</p>
        </ConfirmDialog>
        <ContractSign rental={r} car={car} settings={settings} manager={canManage} onInk={setInk} onSigned={x => done(x, 'บันทึกสัญญาที่เซ็นแล้ว')} onReload={x => { seq.current++; setR(x) }} onCustomer={() => setOpen({ k: 'customer', back: 'sign' })} />
      </div>
    )
  }

  return (
    <div className="space-y-4 sm:space-y-5">
      {ask}
      <div className="space-y-2">
        <Link href="/cars/rentals" className="link text-sm"><ArrowLeft {...ICON_SM} />จอง/สัญญาเช่า</Link>
        <div className="page-header">
          <div className="min-w-0 space-y-1.5">
            <div className="flex flex-wrap items-center gap-2"><h1 className="page-title">{r.code}</h1><StatusBadge status={r.status} /></div>
            <p className="page-subtitle break-words">{r.name} · {carTitle(car)}</p>
            <RentalAlerts row={r} now={now} />
          </div>
          <div className="page-actions sm:shrink-0">
            <button type="button" className="btn-icon" aria-label="โหลดใหม่" title="โหลดใหม่" disabled={busy !== null} onClick={() => { void box.load(); void reload('โหลดข้อมูลล่าสุดแล้ว') }}><RefreshCw {...ICON_SM} className={busy === 'load' ? 'animate-spin' : ''} /></button>
            {lineKinds(r, sendable).length > 0 && <button type="button" className="btn-secondary" onClick={() => setOpen({ k: 'line' })}><MessageCircle {...ICON_SM} />ข้อความ LINE</button>}
            {live && <Link href={`/cars/rentals/${r.id}/edit`} className="btn-secondary"><Pencil {...ICON_SM} />แก้ใบเช่า</Link>}
          </div>
        </div>
      </div>
      {r.status === 'cancelled' && r.cancel_reason && <DialogMessage tone="info" text={`ยกเลิกเพราะ: ${r.cancel_reason}`} />}

      <div className="flex flex-col gap-4 lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,22rem)] lg:items-start lg:gap-5 xl:grid-cols-[minmax(0,1fr)_minmax(0,26rem)]">
        <div className="contents min-w-0 lg:block lg:space-y-5">
          <NextCard step={step} href={`/cars/handover/${r.id}`} busy={busy === 'act'} onAct={() => step.act === 'sign' ? openContract('sign') : step.act === 'ask' ? void askInfo() : step.act === 'check' ? void openCheck() : setOpen(step.act === 'slip' ? { k: 'slip', slip: waitingSlips(r)[0] } : { k: 'pay', kind: step.kind })}>
            {(step.act === 'slip' || step.act === 'check') && (r.status === 'booked' || r.status === 'out') && <Link href={`/cars/handover/${r.id}`} className="btn-secondary"><KeyRound {...ICON_SM} />{r.status === 'out' ? 'รับรถคืน' : 'ไปส่งรถ'}</Link>}
            {r.status === 'hold' && <button type="button" className="btn-secondary" disabled={busy !== null} onClick={() => setOpen({ k: 'confirm' })}><CheckCircle2 {...ICON_SM} />ยืนยันโดยไม่รับมัดจำ</button>}
            {holdLeft && <button type="button" className="btn-secondary" disabled={busy !== null} onClick={() => void keepHold()}>{busy === 'act' && <Loader2 {...ICON_SM} className="animate-spin" />}ล็อกคิวต่ออีก {holdHours} ชม.</button>}
            {step.act === 'check' && r.status === 'hold' && <button type="button" className="btn-secondary" disabled={busy !== null} onClick={() => setOpen({ k: 'pay' })}><Wallet {...ICON_SM} />รับมัดจำ</button>}
            {step.act === 'pay' && r.status === 'hold' && canAsk && <button type="button" className="btn-secondary" disabled={busy !== null} onClick={() => void askInfo()}><Link2 {...ICON_SM} />{isAsking(box.link, r, now) ? 'ส่งลิงก์กรอกข้อมูลอีกครั้ง' : 'ส่งลิงก์ให้ลูกค้ากรอกข้อมูล'}</button>}
            {step.act === 'ask' && <button type="button" className="btn-secondary" onClick={() => setOpen({ k: 'customer' })}><ClipboardPen {...ICON_SM} />กรอกแทนลูกค้า</button>}
            {step.act === 'ask' && car && canManage && <button type="button" className="btn-secondary" onClick={() => openContract('sign')}><FileSignature {...ICON_SM} />เซ็นที่ร้าน</button>}
            {(step.act === 'sign' || step.act === 'ask') && <Link href={`/cars/handover/${r.id}`} className="btn-secondary"><KeyRound {...ICON_SM} />ไปส่งรถเลย (เซ็นตอนส่ง)</Link>}
            {late && <ContactButtons phone={r.phone} line={r.line} />}
            {late && <button type="button" className="btn-secondary" onClick={() => setOpen({ k: 'extend' })}><CalendarClock {...ICON_SM} />ลูกค้าขอใช้ต่อ</button>}
          </NextCard>
          <LinkBlock box={box} r={r} car={car} settings={settings} now={now} anchor={linkAt} above={step.act === 'check' ? 'check' : step.act === 'ask' || (step.act === 'pay' && r.status === 'hold' && canAsk) ? 'ask' : undefined} onMake={() => openContract('link')} onFill={() => void askInfo()} onCheck={() => void openCheck()} onLine={first => setOpen({ k: 'line', first })} onAsk={what => setOpen({ k: 'ask', what })} />
          <TimeBlock className="order-2" r={r} car={car} now={now} settings={settings} onExtend={() => setOpen({ k: 'extend' })} onAssign={() => setOpen({ k: 'assign' })} onNote={() => setOpen({ k: 'note' })} />
          <DocsBlock className="order-6" r={r} car={car} settings={settings} manager={canManage} onCustomer={() => setOpen({ k: 'customer' })} onAsk={canAsk ? () => void askInfo() : undefined} onSign={() => openContract('sign')} onResign={() => setOpen({ k: 'resign' })} onDoc={doc => setOpen({ k: 'doc', doc })} />
          {r.status === 'out' && car && <Block className="order-2" title="GPS ของรถ" icon={Satellite}><CarGps key={car.id} car={car} manager={canManage} /></Block>}
          <HandoverBlock className="order-7" r={r} settings={settings} videos={videos} />
          <HistoryBlock className="order-8" r={r} cars={cars} />
        </div>
        <div className="contents min-w-0 lg:block lg:space-y-5">
          <MoneyBlock className="order-3" r={r} vat={vatOn(settings, toBkkParts(r.start_at).day)} onPay={() => setOpen({ k: 'pay' })} onCharges={() => setOpen({ k: 'charges' })} />
          <PaymentsBlock className="order-4" r={r} today={boot.today} manager={canManage} me={me} busy={busy !== null} onSlip={slip => setOpen({ k: 'slip', slip })} onReopen={reopenSlip} onVoid={pay => setOpen({ k: 'void', pay })} onReceipt={car && (pay => setOpen({ k: 'doc', doc: 'receipt', pay }))} />
          <CustomerBlock className="order-5" r={r} onEdit={() => setOpen({ k: 'customer' })} />
          {(cancellable || undo) && (
            <div className="order-9 flex flex-col gap-2">
              {cancellable && <button type="button" className="btn-danger-soft w-full" onClick={() => setOpen({ k: 'cancel' })}><Ban {...ICON_SM} />ยกเลิกใบเช่า</button>}
              {undo && <button type="button" className="btn-secondary w-full" onClick={() => setOpen({ k: 'undo' })}><Undo2 {...ICON_SM} />{undo.label}</button>}
              {undo && <p className="text-center text-xs text-gray-600">เฉพาะผู้จัดการ ใช้เมื่อกดผิดเท่านั้น</p>}
            </div>
          )}
        </div>
      </div>

      {open?.k === 'pay' && <PayDialog rental={r} settings={settings} today={boot.today} manager={canManage} initialKind={open.kind} onClose={() => { close(); void reload() }} onSaved={x => done(x, 'บันทึกรายการเงินแล้ว')} />}
      {open?.k === 'slip' && <SlipDialog rental={r} slip={open.slip} today={boot.today} manager={canManage} onClose={() => { close(); void reload() }} onReload={afterStale} onSaved={done} />}
      {open?.k === 'extend' && <ExtendDialog rental={r} car={car} settings={settings} now={now} onClose={close} onReload={afterStale} onSaved={x => done(x, `เปลี่ยนเวลาคืนเป็น ${carWhen(x.end_at, true)} แล้ว${x.due > 0 ? ` ค้างชำระ ${baht(x.due)}` : ''}`)} />}
      {open?.k === 'assign' && <AssignDialog rental={r} staff={settings.staff} onClose={close} onReload={afterStale} onSaved={x => done(x, 'บันทึกพนักงานแล้ว')} />}
      {open?.k === 'note' && <NoteDialog rental={r} onClose={close} onReload={afterStale} onSaved={x => done(x, 'บันทึกโน้ตแล้ว')} />}
      {open?.k === 'charges' && <ChargesDialog rental={r} settings={settings} onClose={close} onReload={afterStale} onSaved={x => done(x, `บันทึกค่าใช้จ่ายแล้ว${x.due > 0 ? ` ค้างชำระ ${baht(x.due)}` : ''}`)} />}
      {open?.k === 'line' && <LineDialog rental={r} car={car} settings={settings} link={sendable} first={open.first} onClose={() => { close(); if (open.first) void reload() }} />}
      {open?.k === 'link' && car && <MakeLinkDialog rental={r} car={car} settings={settings} link={box.link} manager={canManage} onClose={close} onMade={(raw, text) => { linkDone(raw, text); showLink(); refresh() }} onReload={x => { seq.current++; setR(x) }} onCustomer={() => setOpen({ k: 'customer', back: 'link' })} onAsk={canAsk ? () => void askInfo() : undefined} />}
      {open?.k === 'ask' && <LinkAskDialog what={open.what} rentalId={r.id} onClose={close} onDone={linkDone} onFail={() => void box.load()} />}
      {open?.k === 'customer' && <CustomerDialog initial={r.customer} canManage={canManage} saveLabel={open.back !== 'check' ? undefined : r.status === 'hold' ? 'ข้อมูลถูกต้อง' : 'ข้อมูลถูกต้อง ไปส่งสัญญา'} needPhone={open.back === 'ask'} onClose={close} onSaved={c => customerSaved(c, open.back, open.at)} />}
      {open?.k === 'doc' && car && <CarDocDialog kind={open.doc} rental={r} car={car} settings={settings} payment={open.pay} onClose={close} />}
      {open?.k === 'cancel' && (
        <ReasonDialog
          title="ยกเลิกใบเช่า" subtitle={`${r.code} · ${r.name}`} icon={<Ban {...ICON_SM} />} label="เหตุผลที่ยกเลิก" quickReasons={CANCEL_REASONS} confirmLabel="ยืนยันยกเลิกใบเช่า" onClose={close}
          onSubmit={async reason => {
            const res = await move('cancelled', reason)
            if (!res.ok) return { error: res.error }
            done(res.data, 'ยกเลิกใบเช่าแล้ว')
            // ระบบไม่คืนเงินให้เอง: เปิดหน้าคืนเงินต่อทันที ไม่คืนก็ปิดได้
            if (res.data.held > 0 || res.data.paid > 0) setOpen({ k: 'pay', kind: res.data.held > 0 ? 'deposit_out' : 'refund' })
            return null
          }}
        >
          <p>รถจะว่างให้คนอื่นจองได้ทันที</p>
          {waitingSlips(r).length > 0 && <DialogMessage tone="warn" text="ลูกค้าส่งสลิปมาแล้วแต่ยังไม่ได้ตรวจ ตรวจสลิปก่อนยกเลิก" />}
          {(r.paid > 0 || r.held > 0) && (
            <DialogMessage tone="warn" text={[
              r.paid > 0 ? `รับค่าเช่า/มัดจำไว้แล้ว ${baht(r.paid)}` : '', r.held > 0 ? `ถือเงินประกันอยู่ ${baht(r.held)} ต้องคืนลูกค้า` : '',
              'ระบบไม่คืนเงินให้เอง หลังยกเลิกจะเปิดหน้าคืนเงินให้', 'ร้านเป็นฝ่ายยกเลิก ต้องคืนทั้งหมด ลูกค้ายกเลิกเอง หักได้เฉพาะค่าเสียหายที่เกิดจริง',
            ].filter(Boolean).join('\n')} />
          )}
        </ReasonDialog>
      )}
      {open?.k === 'resign' && (
        <ReasonDialog
          title="ให้ลูกค้าเซ็นสัญญาใหม่" subtitle={`${r.code} · ${r.name}`} icon={<FileSignature {...ICON_SM} />} tone="primary" label="สัญญาเดิมผิดตรงไหน" quickReasons={['ข้อมูลลูกค้าผิด', 'ข้อมูลรถผิด', 'ข้อมูลร้านผิด']} confirmLabel="เปิดให้เซ็นใหม่" keep="บันทึกไว้ในประวัติใบเช่า" onClose={close}
          onSubmit={async reason => {
            const res = await carRpc<Rental>('car_resign', { p_id: r.id, p_reason: reason, p_seen: r.updated_at })
            if (!res.ok) return { error: res.error }
            done(res.data, 'เปิดให้เซ็นใหม่แล้ว ส่งฉบับใหม่ทางลิงก์ หรือให้เซ็นที่ร้านก็ได้')
            void box.load()
            return null
          }}
        >
          <p>แก้ข้อมูลลูกค้า รถ หรือร้านให้ถูกก่อน ฉบับใหม่จะใช้ข้อมูลล่าสุด</p>
          <p>ฉบับเดิมยังเก็บไว้ครบ แต่ใบเช่านี้จะนับว่ายังไม่ได้เซ็นสัญญา จนกว่าลูกค้าจะเซ็นฉบับใหม่</p>
        </ReasonDialog>
      )}
      {open?.k === 'undo' && undo && (
        <ReasonDialog
          title={undo.label} subtitle={`${r.code} · ${r.name}`} icon={<Undo2 {...ICON_SM} />} label="เหตุผลที่ย้อน" quickReasons={['กดผิด', 'ลูกค้าเปลี่ยนใจ', 'ลงข้อมูลผิด']} confirmLabel="ยืนยันย้อนขั้นตอน" onClose={close}
          onSubmit={async reason => {
            const res = await move(undo.to, reason)
            if (!res.ok) return { error: res.error }
            done(res.data, 'ย้อนขั้นตอนแล้ว')
            return null
          }}
        >
          <p>{undo.text}</p>
        </ReasonDialog>
      )}
      {open?.k === 'void' && (
        <ReasonDialog
          title="ยกเลิกรายการเงิน" subtitle={`${CAR_PAY_KIND_LABEL[open.pay.kind]} ${baht(open.pay.amount)}`} icon={<Ban {...ICON_SM} />} label="เหตุผลที่ยกเลิก" quickReasons={['ลงซ้ำ', 'ยอดผิด', 'เงินไม่เข้า']} confirmLabel="ยืนยันยกเลิกรายการ" onClose={close}
          onSubmit={async reason => {
            const res = await carRpc<Rental>('car_void_payment', { p_pay: open.pay.id, p_reason: reason })
            if (!res.ok) return { error: res.error }
            done(res.data, 'ยกเลิกรายการเงินแล้ว')
            return null
          }}
        >
          <p>รายการยังอยู่ให้ดูย้อนหลัง แต่ไม่นับในยอดเงินอีก</p>
          {!canManage && <p>พนักงานยกเลิกได้เฉพาะรายการที่ตัวเองลงวันนี้</p>}
        </ReasonDialog>
      )}
      <ConfirmDialog open={open?.k === 'confirm'} title="ยืนยันการจองโดยไม่รับมัดจำ" confirmLabel="ยืนยันการจอง" busy={busy === 'act'} onCancel={close} onConfirm={() => void act(() => move('booked'), 'ยืนยันการจองแล้ว')}>
        <p>{r.code} ของ {r.name} จะเป็น &quot;จองแล้ว&quot; และคิวนี้จะไม่หมดเวลาอีก แม้ยังไม่ได้รับเงิน</p>
        <DialogMessage tone="err" text={actError} />
      </ConfirmDialog>
      <PageToast toast={toast} onClose={() => setToast(null)} />
    </div>
  )
}

const TONE = {
  info: ['border-brand-300 bg-brand-50', 'icon-bubble-strong'], ok: ['border-green-200 bg-green-50', 'icon-bubble-ok'],
  warn: ['border-amber-300 bg-amber-50', 'icon-bubble-warn'], err: ['border-red-300 bg-red-50', 'icon-bubble-err'],
} as const
function NextCard({ step, href, busy, onAct, children }: { step: NextStep; href: string; busy: boolean; onAct(): void; children?: ReactNode }) {
  const Icon = step.act === 'slip' ? ReceiptText : step.act === 'pay' ? Wallet : step.act === 'sign' ? FileSignature : step.act === 'ask' ? Link2 : step.act === 'check' ? ClipboardCheck : step.act === 'handover' ? CarFront : CheckCircle2
  const main = 'btn-primary w-full min-h-[48px] sm:w-auto sm:min-w-[10rem] sm:shrink-0'
  return (
    <section className={clsx('order-1 space-y-3 rounded-xl border p-4 sm:p-5', TONE[step.tone][0])} aria-label="ขั้นต่อไป">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <div className="flex min-w-0 flex-1 items-start gap-3">
          <span className={clsx('icon-bubble shrink-0', TONE[step.tone][1])}><Icon {...ICON} /></span>
          <div className="min-w-0">
            <p className="section-kicker">ขั้นต่อไป</p>
            <h2 className="break-words text-lg font-semibold text-gray-900">{step.title}</h2>
            <p className="break-words text-sm text-gray-700">{step.text}</p>
          </div>
        </div>
        {step.act === 'handover' ? <Link href={href} className={main}>{step.label}</Link> : step.label && <button type="button" className={main} disabled={busy} onClick={onAct}>{step.label}</button>}
      </div>
      <div className="flex flex-wrap gap-2 empty:hidden">{children}</div>
    </section>
  )
}
