'use client'
// งานส่งรถ / รับรถคืน 1 ใบ: ทีละขั้น ปุ่มใหญ่ล่างจอ จำร่างไว้ในเครื่อง แล้วบันทึกทั้งหมดในคำสั่งเดียว (car_move)
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import Link from 'next/link'
import clsx from 'clsx'
import { ArrowLeft, ArrowRight, CalendarClock, Car as CarIcon, Check, ChevronDown, FileCheck2, FileText, Loader2, MapPin, RotateCcw, SkipForward } from 'lucide-react'
import { ICON, ICON_SM } from '@/components/theme/icons'
import ConfirmDialog from '@/components/cars/kit/ConfirmDialog'
import ReasonDialog from '@/components/cars/kit/ReasonDialog'
import { useUnsavedGuard } from '@/components/cars/kit/useUnsavedGuard'
import { setPageUrl, useLateRefresh } from '@/components/cars/kit/useBackLayer'
import { useAttachVideos, useVideoQueue, withVideos, type VideoQueue } from '@/components/cars/kit/useVideoQueue'
import { ClipCard } from '@/components/cars/kit/Videos'
import CarDocDialog, { type CarDocKind } from '@/components/cars/docs/CarDocDialog'
import { carShopName, carTitle, carWhen, freshBoot, toBkkParts, type Car, type CarBoot, type Rental } from '@/lib/cars'
import { isFresh } from '@/lib/carsLive'
import { carRpc } from '@/lib/carsRpc'
import { ChecksStep, MeterStep, PhotosStep } from './CarSteps'
import { FinishStep, FinishedView, SignStep } from './EndSteps'
import { LinkBar, WhereStep } from './LinkSteps'
import { ChargeStep, DamageStep } from './ReturnSteps'
import { ContractStep, IdStep, PayStep } from './SendSteps'
import VideoStep from './VideoStep'
import { ContactRow, Note, type Patch, type StepProps } from './parts'
import { STEPS, deviceStore, draftKey, dropDrafts, infoOf, liveOf, loadDraft, modeOf, moveArgs, newDraft, placeLink, problems, saveDraft, shotWait, stepTitle, syncLines, takeSign, type Ctx, type Draft, type Mode, type Problem, type StepKey } from './model'
import { useAgreedTerms } from './useAgreedTerms'
import { useLiveLink, type LiveLink } from './useLiveLink'
import { usePhotoQueue } from './usePhotoQueue'

/** ใบอื่นของรถคันนี้ที่ยังไม่ได้รับคืน : ฐานข้อมูลไม่ให้ส่งรถซ้อน */
export type Before = Pick<Rental, 'id' | 'code' | 'name'>

/** sent = เปิดจากรายการ "ส่งรถเสร็จแล้ววันนี้" → โชว์ผลและเอกสารของการส่ง ไม่ใช่หน้ารับคืน */
export default function HandoverClient({ initial, boot: opened, staff, sent = false, before = null }: { initial: Rental; boot: CarBoot; staff: boolean; sent?: boolean; before?: Before | null }) {
  const [rental, setRental] = useState(initial)
  const [just, setJust] = useState<Mode | null>(sent && initial.status === 'out' ? 'out' : null)
  const [note, setNote] = useState('')
  const mode = just ? null : modeOf(rental.status)
  const boot = useMemo(() => freshBoot(opened, rental), [opened, rental]) // ข้อมูลรถและร้านชุดที่มากับใบเช่า ใหม่กว่าตอนเปิดหน้า
  const car = boot.cars.find(c => c.id === rental.car_id)
  const videos = useVideoQueue(rental.id)
  useAttachVideos(videos, rental, x => setRental(v => withVideos(v, x)), mode)
  const guard = useUnsavedGuard(!mode && videos.clips.length > 0, '/cars/handover') // ระหว่างทำงานส่ง-รับ Wizard ถามเอง
  const refresh = useLateRefresh(videos.clips.length > 0)
  const others = mode ? videos.clips.filter(c => c.side !== mode) : [] // เครื่องอื่นปิดงานไปก่อน คลิปของขั้นก่อนยังส่งอยู่

  const onRental = useCallback((r: Rental) => {
    if (modeOf(r.status) !== mode) {
      dropDrafts(deviceStore(), r.id)
      setNote('ใบเช่านี้ถูกบันทึกจากเครื่องอื่นไปแล้ว หน้านี้แสดงข้อมูลล่าสุด')
      if (mode === 'out' && r.status === 'out') { setJust('out'); setPageUrl('?done=out') } // เพิ่งส่งรถ ไม่ใช่เวลารับคืน
    }
    setRental(r)
  }, [mode])
  const onFinish = useCallback((r: Rental, m: Mode, mine: boolean) => {
    setNote(mine ? '' : 'มีคนบันทึกใบนี้จากเครื่องอื่นไปก่อนแล้ว ข้อมูลที่กรอกในเครื่องนี้ไม่ได้ถูกใช้')
    setRental(r)
    setJust(m)
    if (m === 'out') setPageUrl('?done=out') // หน้าถูกโหลดใหม่ = กลับมาหน้าผลการส่ง ไม่ใช่หน้ารับคืน
    refresh() // ตัวเลขงานบนเมนู
  }, [refresh])

  return (
    <div className="space-y-4">
      <div className="mx-auto flex w-full max-w-2xl items-center justify-between gap-3">
        <div className="min-w-0"><h1 className="page-title">{mode === 'out' ? 'ส่งรถ' : mode === 'done' ? 'รับรถคืน' : 'ส่ง-รับรถ'}</h1><p className="page-subtitle break-words">{rental.code} · {rental.name}</p></div>
        {mode && <Link href="/cars/handover" className="btn-secondary shrink-0"><ArrowLeft {...ICON_SM} />งานทั้งหมด</Link>}
      </div>
      {note && <div className="mx-auto max-w-2xl"><Note tone="warn">{note}</Note></div>}
      {mode === 'out' && before && (
        <div className="mx-auto max-w-2xl"><Note tone="err">รถคันนี้ยังไม่ได้รับคืนจาก {before.code} {before.name} ต้องรับคืนใบนั้นก่อน จึงจะยืนยันส่งใบนี้ได้<Link href={`/cars/handover/${before.id}`} className="btn-secondary mt-2 w-full">ไปรับรถคืนใบ {before.code}</Link></Note></div>
      )}
      {others.length > 0 && <div className="mx-auto max-w-2xl space-y-3"><Note tone="warn">กำลังส่งวิดีโอตอนส่งรถอีก {others.length} คลิป อย่าเพิ่งปิดหน้านี้</Note>{others.filter(c => c.error).map((c, i) => <ClipCard key={c.key} clip={c} no={i + 1} name={`${rental.code}-send`} queue={videos} onRemove={() => videos.drop(c.key)} />)}</div>}
      {!car ? <Note tone="err">ไม่พบรถของใบเช่านี้ โทรแจ้งร้านก่อนทำต่อ</Note>
        : mode ? <Wizard key={mode} mode={mode} rental={rental} car={car} boot={boot} staff={staff} videos={videos} onRental={onRental} onFinish={onFinish} />
        : <FinishedView r={rental} car={car} boot={boot} staff={staff} just={just} videos={videos} onRental={setRental} />}
      <ConfirmDialog open={guard.leaveTo !== null} title="วิดีโอยังส่งไม่ถึงร้าน" confirmLabel="ออกโดยไม่เก็บวิดีโอ" tone="danger" onConfirm={guard.leave} onCancel={guard.stay}>
        <p>ถ้าออกตอนนี้ วิดีโอ {videos.clips.length} คลิปจะหาย รอให้ส่งเสร็จก่อน หรือกดเก็บลงเครื่องแล้วค่อยแนบทีหลัง</p>
      </ConfirmDialog>
    </div>
  )
}

const VIEWS: Readonly<Record<Exclude<StepKey, 'finish'>, (p: StepProps) => JSX.Element>> = {
  id: IdStep, video: VideoStep, photos: PhotosStep, meter: MeterStep, checks: ChecksStep, damage: DamageStep, money: PayStep, contract: ContractStep, where: WhereStep, sign: SignStep,
}
/** ขั้นที่รอลูกค้าทำบนมือถือ : ในขั้นมี QR ของตัวเองแล้ว */
const WAITS: readonly StepKey[] = ['contract', 'where', 'sign']

function Wizard({ mode, rental: r, car, boot, staff, videos, onRental, onFinish }: {
  mode: Mode; rental: Rental; car: Car; boot: CarBoot; staff: boolean; videos: VideoQueue; onRental(r: Rental): void; onFinish(r: Rental, m: Mode, mine: boolean): void
}) {
  const steps = STEPS[mode], id = r.id
  const [d, setD] = useState<Draft>(() => newDraft(mode, r, boot.now))
  const [dirty, setDirty] = useState(false)
  const [touched, setTouched] = useState(false) // พนักงานกดอะไรบนเครื่องนี้แล้ว ; แค่เปิดร่างเก่าหรือเปลี่ยนขั้นดู ไม่นับ
  const [resumed, setResumed] = useState(0)
  const [clock, setClock] = useState(() => Date.parse(boot.now))
  const [nag, setNag] = useState<StepKey | null>(null)
  const [ask, setAsk] = useState<'skip' | 'reset' | null>(null)
  const [uploading, setUploading] = useState(false)
  const [hold, setHold] = useState('') // ลายเซ็นสัญญาที่ยังไม่ได้บันทึก: เปลี่ยนขั้นแล้วหาย
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const lock = useRef(false)
  const top = useRef<HTMLDivElement>(null)
  const jump = useRef(false)

  // ยังไม่ได้แตะฟอร์ม = เวลาคืนเดินตามนาฬิกา (ต้องอยู่ก่อน effect อ่านร่าง ไม่งั้นทับเวลาในร่าง)
  useEffect(() => {
    if (mode !== 'done' || dirty) return
    const n = toBkkParts(clock)
    setD(v => (v.day === n.day && v.time === n.time ? v : { ...v, day: n.day, time: n.time }))
  }, [mode, dirty, clock])
  // อ่านร่างหลังหน้าขึ้นแล้ว (เซิร์ฟเวอร์ไม่รู้จักที่เก็บในเครื่อง)
  useEffect(() => {
    const saved = loadDraft(deviceStore(), mode, r)
    if (saved) { setD(saved); setResumed(saved.savedAt); setDirty(true) }
    // มือถือหยุดนาฬิกาเมื่อพับจอ : กลับมาเปิดแล้วตั้งใหม่ทันที
    const tick = () => setClock(Date.now()), t = setInterval(tick, 30_000)
    tick()
    document.addEventListener('visibilitychange', tick)
    return () => { clearInterval(t); document.removeEventListener('visibilitychange', tick) }
    // เปิดหน้าครั้งเดียว : ใบเช่าที่เปลี่ยนระหว่างทำไม่ต้องอ่านร่างใหม่
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  // ต้องอยู่หลัง effect อ่านร่าง : ร่างเก่าอาจไม่มีค่าใช้จ่ายที่ร้านเพิ่งเพิ่ม
  useEffect(() => { if (mode === 'done') setD(v => syncLines(v, r)) }, [mode, r])
  useEffect(() => { if (dirty) saveDraft(deviceStore(), id, mode, d) }, [dirty, d, id, mode])

  const soft: Patch = useCallback(p => { setDirty(true); setError(''); setD(v => ({ ...v, ...(typeof p === 'function' ? p(v) : p) })) }, [])
  const patch: Patch = useCallback(p => { setTouched(true); soft(p) }, [soft])
  const queue = usePhotoQueue(id, (to, path) => patch(v => to.startsWith('spot:')
    ? { photos: [...v.photos.filter(p => p.spot !== to.slice(5)), { spot: to.slice(5), path }] }
    : { marks: v.marks.map(m => (`mark:${m.key}` === to ? { ...m, photos: [...m.photos, path] } : m)) }))

  // ส่งถึงร้านแล้ว = เก็บในร่าง : ปิดหน้าแล้วกลับมาทำต่อ คลิปยังอยู่
  const clips = videos.clips.filter(c => c.side === mode)
  useEffect(() => {
    const sent = videos.clips.filter(c => c.side === mode && c.stage === 'sent' && !d.videos.some(v => v.path === c.path))
    if (sent.length === 0) return
    setTouched(true)
    setDirty(true) // ไม่ใช้ patch : ข้อความที่บอกว่ายืนยันไม่ผ่านต้องยังอยู่
    setD(v => ({ ...v, videos: [...v.videos, ...sent.filter(c => !v.videos.some(q => q.path === c.path)).map(c => ({ path: c.path, ...(c.sec ? { sec: c.sec } : {}) }))] }))
  }, [videos.clips, mode, d.videos])
  const usable = clips.filter(c => !(c.error && c.stage === 'shrink')).length // ไฟล์ที่เปิดหรือย่อไม่ได้ = ยังไม่มีวิดีโอ

  const agreed = useAgreedTerms(mode, r)
  const [canShare, setCanShare] = useState(false)
  const x: Ctx = useMemo(() => ({ mode, d, r, car, s: boot.settings, now: clock, driver: !staff, agreedMin: agreed.min, agreedFee: agreed.fee, clips: usable, canShare }), [mode, d, r, car, boot.settings, clock, staff, agreed.min, agreed.fee, usable, canShare])
  const left = useMemo(() => problems(x), [x])

  // ลิงก์ลูกค้าตามทุกขั้น : แค่เปิดหน้าดู (ยังไม่แตะ) ไม่ทับงานที่อีกเครื่องกำลังทำ ; รออ่านข้อตกลงในสัญญาก่อน ข้อความที่ให้เซ็นจะได้ไม่เปลี่ยนไปมา
  const signed = !!infoOf(x).sign, photoWait = shotWait(d, queue.shots)
  const body = useMemo(() => ((dirty || touched) && agreed.ready ? liveOf(x, left, photoWait) : null), [dirty, touched, agreed.ready, x, left, photoWait])
  const link = useLiveLink(id, body, { draft: draftKey(d), touched, fast: WAITS.includes(d.step) || d.step === 'finish', got: signed && d.signBy ? d.signBy.at : null })
  // อีกเครื่องทำต่อแล้ว = เครื่องนี้หยุดส่งเอง จนกว่าพนักงานจะกดอะไรบนเครื่องนี้อีก (ใบเช่าถูกอ่านใหม่หรือลูกค้าแชร์ตำแหน่ง ไม่นับ)
  useEffect(() => { if (link.other) setTouched(false) }, [link.other])
  const { claim } = link, live: LiveLink = { ...link, claim: claim && (() => { setTouched(true); claim() }) }
  const now = live.state
  useEffect(() => { setCanShare(!!now && now.can && now.link !== 'off') }, [now])
  useEffect(() => {
    const got = takeSign(x, now?.sign ?? null)
    if (got) soft(got)
  }, [now, x, soft])
  useEffect(() => { if (mode === 'out' && dirty && now && isFresh(now) && d.share !== 'on') soft({ share: 'on' }) }, [mode, dirty, now, d.share, soft])
  // ใบเช่าเปลี่ยน (ลูกค้าเซ็นสัญญา ส่งสลิป หรือร้านแก้) = อ่านใหม่ 1 ครั้งต่อการเปลี่ยน ; ระหว่างกดยืนยัน save() อ่านผลเอง
  const fresh = useRef(''), alive = useRef(true), tried = useRef(false), inkNow = useRef('')
  inkNow.current = infoOf(x).sign ?? ''
  /** กดยืนยันแล้วเน็ตหลุด แต่บันทึกถึงร้านแล้ว = งานนี้เสร็จจากเครื่องนี้ ไม่ใช่เครื่องอื่น */
  const take = useCallback((n: Rental): boolean => {
    if (!tried.current || n.status !== mode) { onRental(n); return false }
    dropDrafts(deviceStore(), id)
    setDirty(false)
    onFinish(n, mode, ((mode === 'out' ? n.out_info : n.in_info)?.sign ?? '') === inkNow.current)
    return true
  }, [id, mode, onFinish, onRental])
  useEffect(() => { alive.current = true; return () => { alive.current = false } }, [])
  useEffect(() => {
    if (!now?.ver || now.ver === r.updated_at || now.ver === fresh.current || lock.current) return
    const ver = now.ver
    fresh.current = ver
    void carRpc<Rental>('car_booking', { p_id: id }).then(res => {
      if (!alive.current) return
      if (res.ok && !lock.current) take(res.data)
      else if (fresh.current === ver) fresh.current = '' // ยังไม่ได้ใช้ = อ่านใหม่รอบหน้า
    })
  }, [now, r.updated_at, id, take])
  useEffect(() => { if (r.contract_ok) setHold('') }, [r.contract_ok]) // ลูกค้าเซ็นในลิงก์ก่อน ลายเซ็นที่ค้างบนเครื่องนี้ไม่ต้องใช้แล้ว
  const step = d.step, at = steps.indexOf(step), here: Problem[] = hold ? [{ step, text: hold }] : left.filter(p => p.step === step)

  const go = useCallback((to: StepKey, why: StepKey | null = null) => {
    setUploading(false)
    setNag(why)
    jump.current = true
    soft({ step: to })
  }, [soft])
  const leave = (to: StepKey) => { if (hold && to !== step) setNag(step); else go(to) }
  // เลื่อนหลังหน้าขั้นใหม่ขึ้นแล้ว (ความสูงด้านบนเปลี่ยน)
  useEffect(() => {
    if (!jump.current) return
    jump.current = false
    top.current?.scrollIntoView({ block: 'start' })
    top.current?.focus({ preventScroll: true })
  }, [step])
  // ก่อนคิดเงินและก่อนตรวจทาน อ่านใบเช่าล่าสุด : ร้านอาจเพิ่งแก้ยอดหรือรับเงิน ลูกค้าอาจเพิ่งส่งสลิป
  useEffect(() => {
    if (step !== 'finish' && step !== 'money' && step !== 'contract') return
    let alive = true
    void carRpc<Rental>('car_booking', { p_id: id }).then(res => { if (alive && res.ok && !lock.current) take(res.data) })
    return () => { alive = false }
  }, [step, id, take])

  // อ่านสัญญาไม่ได้ตอนเปิดหน้า: ลองใหม่ก่อนถึงขั้นที่ใช้
  const { read } = agreed
  useEffect(() => { if (step === 'sign' || step === 'finish') void read() }, [step, read])

  // รูปที่ส่งไม่สำเร็จ ; ตอบว่าไม่มีความเสียหาย = รูปของรายการนั้นไม่ได้ใช้และมองไม่เห็น
  const broken = queue.shots.filter(s => s.error && !(mode === 'done' && d.noDamage && s.to.startsWith('mark:')))
  const away = broken.map((s): StepKey => (mode === 'done' && s.to.startsWith('mark:') ? 'damage' : 'photos')).find(k => k !== step)
  /** null = เสร็จ ; ข้อความ = ยังไม่สำเร็จ */
  async function save(skip = ''): Promise<string | null> {
    if (lock.current) return 'กำลังบันทึก รอสักครู่'
    if (queue.waiting > 0) return `รอส่งรูปอีก ${queue.waiting} รูปก่อน`
    if (broken.length > 0) return 'มีรูปส่งไม่สำเร็จ กลับไปกดส่งใหม่ หรือกดกากบาทเอารูปออกก่อน'
    lock.current = true
    setBusy(true)
    setError('')
    const rule = await agreed.read()
    if (!rule.ok) { lock.current = false; setBusy(false); return `อ่านข้อตกลงในสัญญาไม่สำเร็จ ${rule.error}` }
    const y = { ...x, agreedMin: rule.min, agreedFee: rule.fee }
    if (infoOf(x).sign && !infoOf(y).sign) { // เพิ่งรู้ข้อตกลงในสัญญา ซึ่งไม่ตรงกับที่ลูกค้าเห็นตอนเซ็น
      lock.current = false
      setBusy(false)
      setAsk(null)
      go('sign', 'sign')
      return 'ข้อตกลงในสัญญาไม่ตรงกับที่ขึ้นบนจอตอนเซ็น ให้ลูกค้าดูและเซ็นใหม่'
    }
    tried.current = true
    const res = await carRpc<Rental>('car_move', { p_id: id, p_to: mode, p: moveArgs(y, skip) })
    // เน็ตหลุดหลังบันทึก: ดูสถานะจริงก่อนบอกว่าไม่สำเร็จ
    const now = res.ok ? res : await carRpc<Rental>('car_booking', { p_id: id })
    lock.current = false
    setBusy(false)
    if (now.ok && take(now.data)) return null
    return res.ok ? 'สถานะใบเช่าไม่เปลี่ยน ลองกดอีกครั้ง' : res.error
  }
  async function confirm() {
    if (left.length > 0) { go(left[0].step, left[0].step); return }
    const e = await save()
    if (e) setError(e)
  }

  const unsent = videos.clips.filter(c => c.side !== mode || c.stage !== 'sent').length, lost = unsent > 0 || queue.shots.length > 0 || !!hold
  const guard = useUnsavedGuard(dirty || lost, lost ? '/cars/handover' : '')
  const last = step === 'finish'
  const View = last ? null : mode === 'done' && step === 'money' ? ChargeStep : VIEWS[step]
  const props: StepProps = { x, patch, queue, videos, boot, live, onRental, onBusy: setUploading, onHold: setHold }
  const going = clips.filter(c => c.stage !== 'sent'), stuck = going.filter(c => c.error).length

  return (
    <div className="mx-auto w-full max-w-2xl space-y-4 pb-40">
      <JobInfo key={at === 0 ? 'open' : 'fold'} mode={mode} r={r} car={car} boot={boot} open={at === 0} now={clock} />
      {!WAITS.includes(step) && <LinkBar live={live} r={r} shop={carShopName(boot.settings.shop_name)} />}
      {resumed > 0 && <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-brand-200 bg-brand-50 px-3 py-1 text-sm text-gray-800"><span className="min-w-0">ทำต่อจากที่ค้างไว้เมื่อ {carWhen(new Date(resumed).toISOString(), true)}</span><button type="button" className="btn-ghost" onClick={() => setAsk('reset')}><RotateCcw {...ICON_SM} />เริ่มใหม่</button></div>}

      <div ref={top} tabIndex={-1} className="scroll-mt-4 outline-none">
        <p className="font-semibold text-brand-700" aria-live="polite">ขั้นที่ {at + 1} จาก {steps.length}</p>
        <h2 className="text-xl font-bold leading-snug text-gray-900">{stepTitle(mode, step, car.fuel)}</h2>
        <nav aria-label="ขั้นตอน" className="mt-2 flex">
          {steps.map((k, i) => {
            const bad = k === 'finish' ? left.length > 0 : left.some(p => p.step === k)
            return (
              <button key={k} type="button" disabled={busy || uploading} onClick={() => leave(k)} aria-current={k === step ? 'step' : undefined} aria-label={`ขั้นที่ ${i + 1} ${stepTitle(mode, k, car.fuel)}${bad ? '' : ' เรียบร้อย'}`} className="flex min-h-[44px] min-w-0 flex-1 items-center justify-center">
                <span className={clsx('grid h-8 w-8 place-items-center rounded-full border text-sm font-bold tabular-nums', k === step ? 'border-brand-700 bg-brand-700 text-white' : !bad ? 'border-green-600 bg-green-50 text-green-800' : 'border-gray-300 bg-white text-gray-600')}>{!bad && k !== step ? <Check size={16} strokeWidth={2.6} aria-hidden="true" /> : i + 1}</span>
              </button>
            )
          })}
        </nav>
      </div>

      {/* หน้าเซ็นสัญญามีการ์ดของตัวเอง */}
      <section className={step === 'contract' && !r.contract_ok ? undefined : 'card p-4 sm:p-5'} aria-label={stepTitle(mode, step, car.fuel)}>
        <fieldset disabled={busy} className="min-w-0">
          {View ? <View key={step} {...props} /> : <FinishStep {...props} left={left} go={k => go(k, k)} />}
        </fieldset>
      </section>
      {last && boot.manager && left.length > 0 && !left.some(p => p.hard) && <button type="button" className="btn-secondary w-full min-h-[52px]" disabled={busy} onClick={() => setAsk('skip')}><SkipForward {...ICON_SM} />ข้ามขั้นที่ขาด (ผู้จัดการ)</button>}

      <div className="fixed inset-x-0 bottom-0 z-20 md:left-[var(--nav-w)] bottom-bar">
        <div className="mx-auto max-w-2xl space-y-2 px-3 pt-3 pb-[calc(0.75rem_+_env(safe-area-inset-bottom))]">
          {error && <Note tone="err">{error}</Note>}
          {queue.waiting > 0 && !error && <p className="flex items-center gap-2 text-sm text-gray-700" role="status"><Loader2 {...ICON_SM} className="animate-spin" />{last ? `รอส่งรูปอีก ${queue.waiting} รูป เสร็จแล้วกดยืนยันได้` : `กำลังส่งรูปอีก ${queue.waiting} รูป ทำขั้นต่อไปได้เลย`}</p>}
          {going.length > stuck && step !== 'video' && !error && <p className="flex items-center gap-2 text-sm text-gray-700" role="status"><Loader2 {...ICON_SM} className="animate-spin" />กำลังส่งวิดีโอ {going.find(c => !c.error)?.pct}% ทำขั้นต่อไปได้เลย อย่าปิดหน้านี้</p>}
          {stuck > 0 && step !== 'video' && <button type="button" className="alert-warn w-full text-left" onClick={() => leave('video')}>วิดีโอส่งไม่สำเร็จ {stuck} คลิป แตะเพื่อกลับไปส่งต่อ</button>}
          {away && <button type="button" className="alert-warn w-full text-left" onClick={() => leave(away)}>มีรูปส่งไม่สำเร็จ {broken.length} รูป แตะเพื่อกลับไปส่งใหม่</button>}
          {nag === step && here.length > 0 && <Todo list={here} onLater={last || hold ? undefined : () => go(steps[at + 1])} />}
          <div className="flex gap-2">
            {at > 0 && <button type="button" className="btn-secondary min-h-[56px] shrink-0 px-4" disabled={busy || uploading} onClick={() => leave(steps[at - 1])}><ArrowLeft {...ICON} />กลับ</button>}
            {last ? (
              <button type="button" className="btn-primary min-h-[56px] min-w-0 flex-1 text-base" disabled={busy || queue.waiting > 0} onClick={() => void confirm()}>
                {busy ? <Loader2 {...ICON} className="animate-spin" /> : <Check {...ICON} />}{busy ? 'กำลังบันทึก...' : left.length > 0 ? 'ไปทำขั้นที่ขาด' : mode === 'out' ? 'ยืนยันส่งรถ' : 'ยืนยันรับรถคืน'}
              </button>
            ) : (
              <button type="button" className="btn-primary min-h-[56px] min-w-0 flex-1 text-base" disabled={uploading} onClick={() => (here.length > 0 ? setNag(step) : go(steps[at + 1]))}>
                {uploading ? 'รอรูปอัปโหลดก่อน' : <span className="min-w-0 leading-tight"><span className="block text-lg">ต่อไป</span><span className="block truncate text-xs font-normal">{stepTitle(mode, steps[at + 1], car.fuel)}</span></span>}<ArrowRight {...ICON} className="shrink-0" />
              </button>
            )}
          </div>
        </div>
      </div>

      {ask === 'skip' && (
        <ReasonDialog title="ข้ามขั้นที่ขาด" tone="primary" icon={<SkipForward {...ICON_SM} />} label="เหตุผลที่ข้าม" confirmLabel={mode === 'out' ? 'ยืนยันส่งรถ' : 'ยืนยันรับรถคืน'} onClose={() => setAsk(null)}
          quickReasons={['ลูกค้าไม่อยู่', 'ลูกค้าเก่า รู้จักกัน', 'ทำบนกระดาษแล้ว']} onSubmit={async reason => { const e = await save(reason); return e ? { error: e } : null }}>
          <p>ยังขาด</p><ul className="list-disc pl-5">{left.map(p => <li key={p.step + p.text}>{p.text}</li>)}</ul>
          {mode === 'done' && left.some(p => p.step === 'money') && <p>เงินที่ยังไม่ได้ติ๊กยืนยันจะไม่ถูกบันทึก รับหรือคืนต่อได้หลังรับรถเสร็จ</p>}
        </ReasonDialog>
      )}
      <ConfirmDialog open={ask === 'reset'} title="เริ่มใหม่ทั้งหมด" confirmLabel="ล้างแล้วเริ่มใหม่" tone="danger" onCancel={() => setAsk(null)}
        onConfirm={() => { queue.shots.forEach(s => queue.drop(s.key)); clips.forEach(c => videos.drop(c.key)); dropDrafts(deviceStore(), id); setD(newDraft(mode, r, Date.now())); setDirty(false); setTouched(true); /* ลูกค้าต้องไม่เห็นชุดที่ทิ้งแล้ว */ setResumed(0); setNag(null); setAsk(null) }}>
        <p>รูป วิดีโอ เลขไมล์ รายการตรวจ และลายเซ็นที่ทำค้างไว้จะหาย เงินที่รับแล้วและสัญญาที่เซ็นแล้วยังอยู่</p>
      </ConfirmDialog>
      <ConfirmDialog open={guard.leaveTo !== null} title={mode === 'out' ? 'ยังส่งรถไม่เสร็จ' : 'ยังรับรถคืนไม่เสร็จ'} confirmLabel="ออกไปก่อน" onConfirm={guard.leave} onCancel={guard.stay}>
        <p>ที่ทำไว้เก็บอยู่ในเครื่องนี้ กลับมากด &quot;ทำต่อ&quot; ได้{queue.shots.length > 0 ? ` แต่รูปที่ยังส่งไม่เสร็จ ${queue.shots.length} รูปจะหาย ต้องถ่ายใหม่` : ''}{unsent > 0 ? ` วิดีโอที่ยังส่งไม่เสร็จ ${unsent} คลิปจะหาย` : ''}</p>
      </ConfirmDialog>
    </div>
  )
}

function Todo({ list, onLater }: { list: Problem[]; onLater?(): void }) {
  return (
    <div role="alert" className="alert-warn items-center justify-between">
      <ul className="min-w-0 font-medium">{list.map(p => <li key={p.text} className="break-words">{p.text}</li>)}</ul>
      {onLater && <button type="button" className="btn-secondary shrink-0 px-3" onClick={onLater}>ทำทีหลัง</button>}
    </div>
  )
}

/** ใคร รถคันไหน ที่ไหน เมื่อไร : เปิดเองในขั้นแรก ขั้นอื่นแตะดูได้ */
function JobInfo({ mode, r, car, boot, open, now }: { mode: Mode; r: Rental; car: Car; boot: CarBoot; open: boolean; now: number }) {
  const [show, setShow] = useState(open)
  const [doc, setDoc] = useState<CarDocKind | null>(null)
  const at = mode === 'out' ? r.start_at : r.end_at, place = mode === 'out' ? r.pickup_place : r.return_place
  const wrongDay = mode === 'out' && toBkkParts(at).day !== toBkkParts(now).day
  return (
    <section className="card" aria-label="ข้อมูลงาน">
      <button type="button" className="flex w-full min-h-[52px] items-center gap-3 px-4 py-2 text-left" aria-expanded={show} onClick={() => setShow(v => !v)}>
        <CarIcon {...ICON} className="shrink-0 text-brand-700" /><span className="min-w-0 flex-1 break-words font-semibold text-gray-900">{carTitle(car)}</span>
        <ChevronDown {...ICON} className={clsx('shrink-0 text-gray-500 transition-transform', show && 'rotate-180')} />
      </button>
      {show && (
        <div className="space-y-3 border-t border-gray-200 p-4 text-gray-800">
          <p className="flex items-start gap-2"><CalendarClock {...ICON_SM} className="mt-0.5 shrink-0" /><span className="min-w-0">{mode === 'out' ? 'นัดส่ง' : 'กำหนดคืน'} <b className="text-gray-900">{carWhen(at)}</b>{mode === 'out' && <><br />คืน {carWhen(r.end_at)} ({r.days} วัน)</>}</span></p>
          <p className="flex items-start gap-2"><MapPin {...ICON_SM} className="mt-0.5 shrink-0" /><span className="min-w-0 break-words">{placeLink(place).text}</span></p>
          <ContactRow phone={r.phone} line={r.line} place={place} />
          {r.note && <p className="break-words text-sm">หมายเหตุ: {r.note}</p>}
          {mode === 'done' && (r.out_info || r.contracts.length > 0) && <div className="grid grid-cols-2 gap-2">{r.out_info && <button type="button" className="btn-secondary px-2" onClick={() => setDoc('out')}><FileCheck2 {...ICON_SM} />ใบตรวจตอนส่ง</button>}{r.contracts.length > 0 && <button type="button" className="btn-secondary px-2" onClick={() => setDoc('contract')}><FileText {...ICON_SM} />สัญญา</button>}</div>}
        </div>
      )}
      {(r.black || wrongDay || (mode === 'out' && car.status !== 'ready')) && (
        <div className="space-y-2 border-t border-gray-200 p-3">
          {r.black && <Note tone="err">ลูกค้าอยู่ในบัญชีดำ{r.customer.black_reason ? `: ${r.customer.black_reason}` : ''} โทรหาผู้จัดการก่อน</Note>}
          {mode === 'out' && car.status !== 'ready' && <Note tone="err">รถคันนี้ตั้งสถานะไว้ว่าซ่อมหรือเลิกใช้ ยังส่งไม่ได้ ให้ร้านแก้ที่เมนูรถก่อน</Note>}
          {wrongDay && <Note tone="warn">ใบนี้ไม่ได้นัดส่งวันนี้ ดูว่าเปิดถูกใบหรือไม่</Note>}
        </div>
      )}
      {doc && <CarDocDialog kind={doc} rental={r} car={car} settings={boot.settings} onClose={() => setDoc(null)} />}
    </section>
  )
}
