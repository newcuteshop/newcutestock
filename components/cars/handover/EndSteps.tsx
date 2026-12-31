'use client'
// สองขั้นท้ายของทั้งส่งและรับ: ลูกค้าเซ็น · ตรวจทานก่อนยืนยัน + หน้าหลังทำเสร็จ
import { useState } from 'react'
import Link from 'next/link'
import clsx from 'clsx'
import { AlertTriangle, ArrowLeft, Check, CheckCircle2, ChevronRight, CircleSlash, Clock, FileCheck2, FileText, KeyRound, Receipt, Wallet } from 'lucide-react'
import { ICON_SM } from '@/components/theme/icons'
import PayDialog from '@/components/cars/kit/PayDialog'
import SignaturePad from '@/components/cars/kit/Signature'
import CarDocDialog, { type CarDocKind } from '@/components/cars/docs/CarDocDialog'
import { ClipCard, ClipsButton, VideoAdder } from '@/components/cars/kit/Videos'
import type { VideoQueue } from '@/components/cars/kit/useVideoQueue'
import { DateField, TimeField } from '@/components/wedding/booking-form/fields'
import { CAR_FUEL_LABEL, CAR_PAY_KIND_LABEL, CAR_PAY_METHOD_LABEL, carTitle, carWhen, scratchRule, toBkkParts, type Car, type CarBoot, type CarPayment, type Rental } from '@/lib/cars'
import { placeName } from '@/lib/carsPlace'
import { carRpc } from '@/lib/carsRpc'
import { baht } from '@/lib/format'
import SlipNotice from './SlipNotice'
import { BigTick, Note, toggle, type StepProps } from './parts'
import { STEPS, energyWord, handAt, infoOf, km, returnMoney, scratchOf, signKey, stepTitle, tellEnergy, tellKeys, type Ctx, type Mode, type Problem, type StepKey } from './model'

/** รายการเงินที่จะเกิดเมื่อยืนยันรับรถคืน */
function MoneyLines({ x }: { x: Ctx }) {
  const m = returnMoney(x.d, x.r, x.car, x.s), { d } = x
  const rows: [string, string][] = [
    ...m.charges.map((c): [string, string] => [c.name, baht(c.amount)]),
    ...(m.days < x.r.days ? [[`คิดค่าเช่า ${m.days} จาก ${x.r.days} วัน`, '']] as [string, string][] : []),
    ...(m.use > 0 ? [['หักจากเงินประกัน', baht(m.use)]] as [string, string][] : []),
    ...(m.more > 0 ? [[d.more.later && d.split === 'use' ? 'ค้างไว้ ยังไม่ได้เก็บ' : `เก็บเพิ่ม (${CAR_PAY_METHOD_LABEL[d.more.method]})`, baht(m.more)]] as [string, string][] : []),
    ...(m.back + m.refund > 0 ? [[d.back.later ? 'ต้องคืนลูกค้า ยังไม่ได้คืน' : `คืนลูกค้า (${CAR_PAY_METHOD_LABEL[d.back.method]})`, baht(m.back + m.refund)]] as [string, string][] : []),
  ]
  return (
    <dl className="panel px-4 py-2 text-gray-800">
      {rows.length === 0 && <p className="py-1.5">ไม่มีเงินต้องเก็บหรือคืน</p>}
      {rows.map(([k, v], i) => <div key={i} className="flex justify-between gap-3 py-1.5"><dt className="min-w-0 break-words">{k}</dt><dd className="money whitespace-nowrap font-semibold text-gray-900">{v}</dd></div>)}
    </dl>
  )
}

export function SignStep({ x, patch, queue }: StepProps) {
  const { mode, d, r, car, s } = x
  // ร่องรอยที่ไม่ได้พิมพ์บอก นับเมื่อรูปถึงร้าน : เซ็นก่อนรูปถึง ลายเซ็นจะใช้ไม่ได้
  const wait = !d.sign && queue.shots.some(q => !q.error && d.marks.some(m => q.to === `mark:${m.key}` && !m.note.trim() && m.photos.length === 0))
  const info = infoOf(x), bad = (info.checks ?? []).filter(c => !c.ok), fee = mode === 'out' ? scratchOf(x) : 0
  const tell: Record<string, { title: string; sub: string }> = {
    scratch: { title: `ค่าซ่อมรอยใหม่ รอยละ ${baht(fee)}`, sub: 'คิดเฉพาะรอยที่ไม่มีตอนส่งรถ ค่าซ่อมจริงถูกกว่านี้คิดตามจริง' },
    use: car.fuel === 'ev' ? { title: 'วิธีใช้รถและวิธีชาร์จ', sub: 'สตาร์ต เปลี่ยนเกียร์ เปิดช่องชาร์จ ใช้สายและตู้ชาร์จ' } : { title: 'วิธีใช้รถและชนิดน้ำมัน', sub: `สตาร์ต เปลี่ยนเกียร์ เปิดฝาถัง ${car.fuel === 'hybrid' ? 'เติมน้ำมันตามที่เขียนไว้ที่ฝาถัง' : `เติม${CAR_FUEL_LABEL[car.fuel]}`}` },
    back: { title: 'กำหนดคืนรถ', sub: [`${carWhen(r.end_at)} ${placeName(r.return_place) || 'ที่ร้าน'}`, r.late_fee_hour > 0 && `คืนช้าคิดชั่วโมงละ ${baht(r.late_fee_hour)}`, tellEnergy(x) && `${energyWord(car.fuel)}: ${tellEnergy(x)}`].filter(Boolean).join(' · ') },
    smoke: { title: 'ห้ามสูบบุหรี่ในรถ', sub: s.smoke_fee > 0 ? `ถ้ามีกลิ่นบุหรี่ คิดค่ากำจัดกลิ่นไม่เกิน ${baht(s.smoke_fee)}` : 'รวมถึงบุหรี่ไฟฟ้า' },
    help: { title: 'เบอร์ฉุกเฉิน', sub: [s.phone ? `ร้าน ${s.phone}` : 'ร้านยังไม่ได้ตั้งเบอร์ บอกเบอร์คุณให้ลูกค้าแทน', car.ins_company && `ประกัน ${car.ins_company}`, 'มีเหตุให้โทรก่อนย้ายรถ'].filter(Boolean).join(' · ') },
  }
  return (
    <div className="space-y-5">
      {mode === 'out' ? (
        <section className="space-y-2">
          <h3 className="section-title">บอกลูกค้าแล้วติ๊กทีละเรื่อง</h3>
          {tellKeys(x).map(k => <BigTick key={k} on={d.told.includes(k)} onToggle={() => patch(v => ({ told: toggle(v.told, k) }))} {...tell[k]} />)}
          {s.scratch_fee > 0 && !x.agreedFee && (d.noFee
            ? <Note tone="warn">ลูกค้าไม่ตกลงอัตราค่ารอย ถ้ามีรอยใหม่ให้คิดตามค่าซ่อมจริงที่มีหลักฐาน<button type="button" className="btn-secondary mt-2 w-full" onClick={() => patch({ noFee: false })}>ลูกค้าตกลงแล้ว</button></Note>
            : <button type="button" className="btn-ghost w-full" onClick={() => patch(v => ({ noFee: true, told: v.told.filter(k => k !== 'scratch') }))}>ลูกค้าไม่ตกลงค่าซ่อมรอยใหม่</button>)}
        </section>
      ) : <MoneyLines x={x} />}
      <section className="space-y-3">
        <div className="panel space-y-1 p-4 text-gray-800">
          <p className="font-semibold text-gray-900">{carTitle(car)}</p>
          <p>เลขไมล์ {info.odo !== undefined ? `${km(info.odo)} กม.` : '-'} · {energyWord(car.fuel)} {info.energy ?? '-'}%</p>
          <p className="break-words">{bad.length > 0 ? `ผิดปกติ: ${bad.map(c => `${c.name}${c.note ? ` (${c.note})` : ''}`).join(', ')}` : 'อุปกรณ์ปกติทุกข้อที่ตรวจ'}</p>
          <p className="break-words">{info.damage ? `${mode === 'out' ? 'ร่องรอยเดิม' : 'เสียหาย'}: ${info.damage}` : mode === 'out' ? 'ไม่ได้จดร่องรอยเดิม' : 'ไม่มีความเสียหายใหม่'}</p>
          {fee > 0 && <p className="break-words border-t border-gray-200 pt-2"><b className="text-gray-900">ข้อตกลงค่าซ่อมรอยใหม่:</b> {scratchRule(fee)}</p>}
        </div>
        {d.sign && !info.sign && <Note tone="warn">ข้อมูลเปลี่ยนหลังจากเซ็น ให้ลูกค้าดูอีกครั้งแล้วเซ็นใหม่</Note>}
        <p className="break-words font-medium text-gray-900">{r.customer.contact_name || r.name} {mode === 'out' ? `ได้รับรถและอุปกรณ์ตามข้อมูลด้านบน${fee > 0 ? ' และตกลงเรื่องค่าซ่อมรอยใหม่' : ''}` : 'รับทราบตามข้อมูลด้านบน'}</p>
        {wait ? <Note tone="warn">รอรูปร่องรอยส่งถึงร้านก่อน แล้วช่องเซ็นจะขึ้นตรงนี้</Note> : <SignaturePad label="ลายเซ็นลูกค้า" value={info.sign ?? ''} onChange={sign => patch(v => ({ sign, signFor: sign ? signKey({ ...x, d: v }) : '' }))} />}
        <p className="text-sm text-gray-600">หันจอให้ลูกค้าเซ็นด้วยนิ้ว ถ้าลูกค้าไม่อยู่หรือไม่ยอมเซ็น ให้โทรหาผู้จัดการ</p>
      </section>
    </div>
  )
}

export function FinishStep({ x, patch, left, go }: StepProps & { left: Problem[]; go(s: StepKey): void }) {
  const { mode, d, r, car } = x
  const [edit, setEdit] = useState(d.day !== '')
  const back = mode === 'done' ? handAt(d, r) : null, old = back !== null && x.now - Date.parse(back) > 3600_000
  return (
    <div className="space-y-5">
      <ul className="divide-y divide-gray-200 rounded-xl border border-gray-200">
        {STEPS[mode].filter(k => k !== 'finish').map(k => {
          const todo = left.filter(p => p.step === k)
          return (
            <li key={k}>
              <button type="button" onClick={() => go(k)} className="flex w-full min-h-[56px] items-center gap-3 px-3 py-2 text-left">
                {todo.length > 0 ? <AlertTriangle size={22} strokeWidth={1.9} aria-hidden="true" className="shrink-0 text-red-700" /> : <CheckCircle2 size={22} strokeWidth={1.9} aria-hidden="true" className="shrink-0 text-green-700" />}
                <span className="min-w-0 flex-1 break-words"><span className="block font-medium text-gray-900">{stepTitle(mode, k, car.fuel)}</span>{todo.map(p => <span key={p.text} className="block text-sm text-red-700">{p.text}</span>)}{todo.length === 0 && <span className="sr-only">เรียบร้อย</span>}</span>
                <ChevronRight {...ICON_SM} className="shrink-0 text-gray-500" />
              </button>
            </li>
          )
        })}
      </ul>
      {left.filter(p => p.step === 'finish').map(p => <Note key={p.text} tone="err">{p.text}</Note>)}
      {mode === 'done' ? <><p className="text-gray-700">เวลาคืน <b className="text-gray-900">{carWhen(handAt(d, r))}</b></p>{old && <Note tone="warn">เวลาคืนที่ใส่ไว้ผ่านมาเกิน 1 ชั่วโมงแล้ว ถ้ารถเพิ่งมาถึง กลับไปแก้ที่ขั้นที่ 1</Note>}<MoneyLines x={x} /></> : (
        <section className="space-y-3">
          <p className="flex flex-wrap items-center justify-between gap-2 text-gray-700"><span>เวลาส่งรถ <b className="text-gray-900">{d.day ? carWhen(handAt(d, r)) : 'ตอนที่กดยืนยัน'}</b></span>
            <button type="button" className="btn-ghost" onClick={() => { const n = toBkkParts(Date.now()); patch(edit ? { day: '', time: '' } : { day: n.day, time: n.time }); setEdit(!edit) }}><Clock {...ICON_SM} />{edit ? 'ใช้เวลาที่กดยืนยัน' : 'แก้เวลา'}</button></p>
          {edit && <div className="grid grid-cols-[minmax(0,3fr)_minmax(0,2fr)] gap-3"><DateField id="ho-out-day" label="วันที่ส่งรถ" value={d.day} onChange={day => patch({ day })} /><TimeField id="ho-out-time" label="เวลา" value={d.time} onChange={time => patch({ time })} /></div>}
          {d.moneyOk !== '' && r.due > 0.005 && <Note tone="warn">ส่งรถทั้งที่ค่าเช่ายังค้าง {baht(r.due)}</Note>}
        </section>
      )}
    </div>
  )
}

/** ทำเสร็จแล้ว หรือเปิดใบที่จบไปแล้ว : ผล เอกสาร และเงินที่ยังไม่ลงตัว */
export function FinishedView({ r, car, boot, staff, just, videos, onRental }: { r: Rental; car: Car; boot: CarBoot; staff: boolean; just: Mode | null; videos: VideoQueue; onRental(r: Rental): void }) {
  const [doc, setDoc] = useState<{ kind: CarDocKind; payment?: CarPayment } | null>(null)
  const [pay, setPay] = useState(false)
  // ปิดหน้าต่างเงินแล้วอ่านยอดใหม่ : เน็ตหลุดหลังบันทึกไปแล้ว จะได้ไม่ลงซ้ำ
  async function closePay() {
    setPay(false)
    const res = await carRpc<Rental>('car_booking', { p_id: r.id })
    if (res.ok) onRental(res.data)
  }
  const off = r.status === 'cancelled', out = just === 'out' || r.status === 'out'
  const info = out ? r.out_info : r.in_info, side: Mode = out ? 'out' : 'done', saved = info?.videos ?? []
  const paid = r.payments.filter(p => !p.void_at && p.kind !== 'deposit_use')
  const btn = (kind: CarDocKind, label: string, main = false) => (
    <button type="button" className={clsx(main ? 'btn-primary' : 'btn-secondary', 'w-full min-h-[56px] text-base')} onClick={() => setDoc({ kind })}>{kind === 'contract' ? <FileText {...ICON_SM} /> : <FileCheck2 {...ICON_SM} />}{label}</button>
  )
  return (
    <div className="mx-auto w-full max-w-2xl space-y-4">
      <section className="card flex flex-col items-center gap-2 p-6 text-center" role="status">
        <span className={clsx('icon-bubble icon-bubble-lg', off ? '' : 'icon-bubble-ok')}>{off ? <CircleSlash size={28} strokeWidth={1.75} aria-hidden="true" /> : <Check size={30} strokeWidth={2.2} aria-hidden="true" />}</span>
        <h2 className="text-xl font-bold text-gray-900">{off ? 'ใบเช่านี้ยกเลิกแล้ว' : out ? 'ส่งรถเรียบร้อย' : 'รับรถคืนเรียบร้อย'}</h2>
        <p className="break-words text-gray-700">{r.name} · {carTitle(car)}</p>
        {off ? r.cancel_reason && <p className="break-words text-gray-600">เหตุผล: {r.cancel_reason}</p> : (
          <p className="text-gray-600">{carWhen(out ? r.out_at : r.in_at)}{info?.odo !== undefined && ` · ${km(info.odo)} กม.`}{info?.energy !== undefined && ` · ${energyWord(car.fuel)} ${info.energy}%`}{info?.by && ` · โดย ${info.by}`}</p>
        )}
        {out && !off && <p className="font-semibold text-gray-900">กำหนดคืน {carWhen(r.end_at)}</p>}
      </section>
      {!off && !out && (r.due > 0.005 || r.due < -0.005 || r.held > 0.005) && (
        <div className="space-y-2">
          <SlipNotice r={r} boot={boot} driver={!staff} onRental={onRental} />
          <Note tone="err">{[r.due > 0.005 && `ลูกค้ายังค้าง ${baht(r.due)}`, r.due < -0.005 && `ต้องคืนค่าเช่า ${baht(-r.due)}`, r.held > 0.005 && `ยังไม่ได้คืนประกัน ${baht(r.held)}`].filter(Boolean).join(' และ')}</Note>
          <button type="button" className="btn-soft w-full min-h-[52px]" onClick={() => setPay(true)}><Wallet {...ICON_SM} />รับหรือคืนเงิน</button>
        </div>
      )}
      {!off && info && (
        <section className="card space-y-3 p-4 sm:p-5">
          <h3 className="section-title">วิดีโอรอบคัน{out ? 'ตอนส่งรถ' : 'ตอนรับคืน'}</h3>
          {videos.clips.length > 0 && <Note tone="warn">วิดีโอยังส่งไม่ถึงร้าน เปิดหน้านี้และเปิดจอค้างไว้จนส่งเสร็จ</Note>}
          {videos.clips.map((c, i) => <ClipCard key={c.key} clip={c} no={i + 1} name={`${r.code}-${c.side === 'out' ? 'send' : 'return'}`} queue={videos} onRemove={c.error ? () => videos.drop(c.key) : undefined} />)}
          {saved.length > 0 ? <ClipsButton videos={saved} label="วิดีโอ" /> : videos.clips.length === 0 && <p className="text-sm text-gray-600">ยังไม่มีวิดีโอ ถ่ายหรือเลือกจากเครื่องแนบได้</p>}
          {!out && <ClipsButton videos={r.out_info?.videos} label="วิดีโอตอนส่งรถ" />}
          <VideoAdder side={side} queue={videos} count={saved.length + videos.clips.length} />
        </section>
      )}
      {!off && !out && r.next && <Note>คิวถัดไปของรถคันนี้: {r.next.name} รับรถ {carWhen(r.next.start_at)}</Note>}
      <section className="card space-y-2 p-4 sm:p-5">
        <h3 className="section-title">เอกสารให้ลูกค้า</h3>
        <p className="text-sm text-gray-600">เปิดแล้วส่งรูปทาง LINE หรือพิมพ์ได้</p>
        {!out && r.in_info && btn('in', 'ใบตรวจรถตอนรับคืน', just === 'done')}
        {r.out_info && btn('out', 'ใบตรวจรถตอนส่ง', just === 'out')}
        {r.contracts.length > 0 && btn('contract', 'สัญญาเช่า')}
        {paid.map(p => <button key={p.id} type="button" className="btn-secondary w-full min-h-[52px] justify-between gap-3" onClick={() => setDoc({ kind: 'receipt', payment: p })}><span className="flex min-w-0 items-center gap-2 text-left"><Receipt {...ICON_SM} className="shrink-0" />ใบรับเงิน: {CAR_PAY_KIND_LABEL[p.kind]}</span><span className="money whitespace-nowrap">{baht(p.amount)}</span></button>)}
        {!r.out_info && r.contracts.length === 0 && paid.length === 0 && <p className="text-gray-600">ใบนี้ไม่มีเอกสาร</p>}
      </section>
      <div className="grid gap-2 sm:grid-cols-2">
        <Link href="/cars/handover" className="btn-secondary min-h-[52px]"><ArrowLeft {...ICON_SM} />กลับไปหน้างานส่ง-รับรถ</Link>
        {staff && <Link href={`/cars/rentals/${r.id}`} className="btn-secondary min-h-[52px]"><KeyRound {...ICON_SM} />เปิดใบเช่า</Link>}
      </div>
      {doc && <CarDocDialog kind={doc.kind} payment={doc.payment} rental={r} car={car} settings={boot.settings} onClose={() => setDoc(null)} />}
      {pay && <PayDialog rental={r} settings={boot.settings} today={boot.today} manager={boot.manager} driver={!staff} onClose={() => void closePay()} onSaved={v => { setPay(false); onRental(v) }} />}
    </div>
  )
}
