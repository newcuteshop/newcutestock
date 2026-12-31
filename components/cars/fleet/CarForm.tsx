'use client'
// เพิ่ม/แก้ข้อมูลรถ (ผู้จัดการ) — ส่งเฉพาะช่องที่เปลี่ยน ; รหัสรถสร้างครั้งเดียวต่อการเปิดหน้า กดซ้ำไม่เกิดรถซ้ำ
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { useRouter } from 'next/navigation'
import { ArrowLeft, Banknote, CalendarClock, CarFront, CircleDollarSign, FileText, Image as ImageIcon, Info, Loader2, Save, Sparkles, Star, Trash2, Wallet } from 'lucide-react'
import { ICON_SM } from '@/components/theme/icons'
import { baht } from '@/lib/format'
import { newUuid } from '@/lib/products'
import { CAR_FUEL_LABEL, CAR_GEAR_LABEL, CAR_PUBLIC_BUCKET, CAR_STATUS_LABEL, carTitle, type Car, type CarFuel, type CarGear, type CarSettings, type CarStatus } from '@/lib/cars'
import { carRpc } from '@/lib/carsRpc'
import { removeCarFiles } from '@/lib/carsFiles'
import { carPublicUrl } from '@/lib/carsServer'
import { DialogMessage } from '@/components/cars/kit/CarDialog'
import PhotoPicker, { PhotoTile } from '@/components/cars/kit/Photos'
import { Field } from '@/components/cars/kit/ui'
import { dropPage } from '@/components/cars/kit/useBackLayer'
import { useUnsavedGuard } from '@/components/cars/kit/useUnsavedGuard'
import ConfirmDialog from '@/components/cars/kit/ConfirmDialog'
import { DateField, SwitchRow } from '@/components/wedding/booking-form/fields'
import ChipsEditor from './ChipsEditor'
import RatesEditor from './RatesEditor'
import { MAX_PHOTOS, changedOnly, fromDraft, toDraft, type CarDraft } from './fleetModel'

const FEATURES = ['กล้องรอบคัน', 'กล้องหน้ารถ', 'Apple CarPlay', 'Android Auto', 'ระบบช่วยขับ', 'หลังคากระจก', 'เบาะไฟฟ้า', 'ที่ชาร์จมือถือไร้สาย', 'ท้ายไฟฟ้า', 'มีสายชาร์จให้']
type StrKey = { [K in keyof CarDraft]: CarDraft[K] extends string ? K : never }[keyof CarDraft]

function Section({ title, icon, note, children }: { title: string; icon: ReactNode; note?: string; children: ReactNode }) {
  return (
    <section className="card">
      <div className="card-header"><div className="min-w-0"><h2 className="section-title">{icon}{title}</h2>{note && <p className="mt-0.5 text-xs text-gray-500">{note}</p>}</div></div>
      <div className="space-y-4 p-4 sm:p-5">{children}</div>
    </section>
  )
}

/** rented = เคยมีใบเช่า (รวมใบที่ยกเลิก) ฐานข้อมูลไม่ให้ลบรถคันนั้น */
export default function CarForm({ car, settings, rented }: { car: Car | null; settings: CarSettings; rented?: boolean }) {
  const router = useRouter()
  const [id] = useState(() => car?.id ?? newUuid())
  const [d, setD] = useState<CarDraft>(() => toDraft(car, settings))
  const [start] = useState(() => JSON.stringify(d))
  const [tries, setTries] = useState(0)
  const [busy, setBusy] = useState(false)
  const [saved, setSaved] = useState(false)
  const [uploading, setUploading] = useState(false)
  const [error, setError] = useState('')
  const [ask, setAsk] = useState(false)
  const [delError, setDelError] = useState('')
  const busyRef = useRef(false)
  const files = useRef(new Set(car?.photos))          // รูปทุกใบที่เคยอยู่ในฟอร์มนี้ → ลบไฟล์ที่ไม่ใช้แล้วหลังบันทึก
  const root = useRef<HTMLDivElement>(null)
  const { patch, errors } = useMemo(() => fromDraft(d, settings), [d, settings])
  const dirty = JSON.stringify(d) !== start
  const guard = useUnsavedGuard(dirty && !saved, car ? `/cars/fleet/${car.id}` : '/cars/fleet')
  const set = (p: Partial<CarDraft>) => { setD(v => ({ ...v, ...p })); setError('') }
  const bad = Object.keys(errors).length

  useEffect(() => { if (tries > 0) root.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus() }, [tries])

  async function save() {
    if (busyRef.current || uploading) return
    if (bad > 0) { setTries(n => n + 1); return }
    busyRef.current = true
    setBusy(true)
    setError('')
    const res = await carRpc<Car>('car_save_car', { p_id: id, p: changedOnly(patch, car) })
    busyRef.current = false
    setBusy(false)
    if (!res.ok) { setError(res.error); return }
    setSaved(true)
    void removeCarFiles(CAR_PUBLIC_BUCKET, Array.from(files.current).filter(p => !d.photos.includes(p)))
    dropPage(() => { router.replace(`/cars/fleet/${id}`); router.refresh() }) // ปัดกลับแล้วไม่เจอฟอร์มเดิม
  }
  async function remove() {
    if (busyRef.current) return
    busyRef.current = true
    setBusy(true)
    setDelError('')
    const res = await carRpc('car_delete', { p_what: 'car', p_id: id })
    busyRef.current = false
    setBusy(false)
    if (!res.ok) { setDelError(res.error); return }
    setSaved(true)
    dropPage(() => { router.replace('/cars/fleet'); router.refresh() })
  }

  const err = (k: keyof CarDraft) => (tries > 0 ? errors[k] : undefined)
  // ช่องข้อความ/ตัวเลข 1 ช่อง ; num = แป้นตัวเลข ชิดขวา
  const input = (k: StrKey, label: string, o: { hint?: string; placeholder?: string; num?: 'numeric' | 'decimal'; required?: boolean; className?: string; max?: number; mono?: boolean } = {}) => (
    <Field label={label} hint={o.hint} error={err(k)} required={o.required} className={o.className}>
      {p => <input {...p} type="text" autoComplete="off" inputMode={o.num} className={`input${o.num ? ' text-right' : ''}${o.mono ? ' font-mono' : ''}`} value={d[k]} disabled={busy} maxLength={o.max ?? (o.num ? 14 : 100)} placeholder={o.placeholder} spellCheck={o.mono ? false : undefined} onChange={e => set({ [k]: e.target.value })} />}
    </Field>
  )
  const select = <K extends 'fuel' | 'gear'>(k: K, label: string, options: Readonly<Record<string, string>>) => (
    <Field label={label}>{p => <select {...p} className="input" value={d[k]} disabled={busy} onChange={e => set({ [k]: e.target.value as CarFuel | CarGear })}>{Object.entries(options).map(([v, t]) => <option key={v} value={v}>{t}</option>)}</select>}</Field>
  )
  const date = (k: StrKey, label: string) => <DateField id={`car-${k}`} label={label} value={d[k]} onChange={v => set({ [k]: v })} disabled={busy} error={err(k)} />
  const shopMoney = (k: 'deposit' | 'over_km_fee' | 'late_fee_hour' | 'deductible', label: string) => input(k, label, { num: 'decimal', placeholder: `ค่าของร้าน ${baht(settings[k])}` })
  const swap = (i: number, to: number) => { const next = [...d.photos]; const [x] = next.splice(i, 1); next.splice(to, 0, x); set({ photos: next }) }

  return (
    <div ref={root} className="space-y-4 sm:space-y-6">
      <div className="grid gap-4 sm:gap-6 xl:grid-cols-2 xl:items-start">
        <div className="min-w-0 space-y-4 sm:space-y-6">
          <Section title="ข้อมูลรถ" icon={<CarFront {...ICON_SM} />} note="ทะเบียน เลขตัวถัง เลขเครื่อง และขนาดเครื่อง พิมพ์ลงในสัญญาเช่าด้วย">
            <div className="grid gap-4 sm:grid-cols-2">
              {input('brand', 'ยี่ห้อ', { required: true, placeholder: 'เช่น BYD' })}
              {input('model', 'รุ่น', { placeholder: 'เช่น SEALION 7' })}
              {input('plate', 'ทะเบียน', { placeholder: 'เช่น 1กข 1234', max: 20 })}
              {input('province', 'จังหวัดบนป้าย', { placeholder: 'เช่น กรุงเทพมหานคร', max: 40 })}
              {input('year', 'ปีรถ', { num: 'numeric', placeholder: 'เช่น 2026', hint: 'พิมพ์เป็น พ.ศ. ได้ ระบบแปลงเป็น ค.ศ. ให้', max: 4 })}
              {input('color', 'สี', { placeholder: 'เช่น ขาว', max: 40 })}
              {select('fuel', 'พลังงาน', CAR_FUEL_LABEL)}
              {select('gear', 'เกียร์', CAR_GEAR_LABEL)}
              {input('seats', 'จำนวนที่นั่ง', { num: 'numeric', max: 2 })}
              {input('engine_size', 'ขนาดเครื่องยนต์/มอเตอร์', { placeholder: d.fuel === 'ev' ? 'เช่น 230 กิโลวัตต์' : 'เช่น 1500 ซีซี', max: 60 })}
              {input('vin', 'เลขตัวถัง', { mono: true, max: 40 })}
              {input('engine_no', 'เลขเครื่องยนต์/มอเตอร์', { mono: true, max: 60 })}
            </div>
          </Section>

          <Section title="รูปรถ" icon={<ImageIcon {...ICON_SM} />} note={`รูปแรกคือรูปหลัก ใช้ในรายการรถและรูปโฆษณา (ไม่เกิน ${MAX_PHOTOS} รูป)`}>
            {d.photos.length > 0 && (
              <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                {d.photos.map((p, i) => (
                  <li key={p} className="min-w-0">
                    <PhotoTile url={carPublicUrl(p)} alt={`รูปรถ ${i + 1}`} disabled={busy} />
                    <div className="mt-1 flex items-center justify-between">
                      {i === 0 ? <span className="chip-strong">รูปหลัก</span> : <button type="button" className="btn-icon btn-icon-plain" disabled={busy} aria-label={`ใช้รูป ${i + 1} เป็นรูปหลัก`} title="ใช้เป็นรูปหลัก" onClick={() => swap(i, 0)}><Star {...ICON_SM} /></button>}
                      <span className="flex">
                        {i > 1 && <button type="button" className="btn-icon btn-icon-plain" disabled={busy} aria-label={`เลื่อนรูป ${i + 1} ไปก่อนหน้า`} onClick={() => swap(i, i - 1)}><ArrowLeft {...ICON_SM} /></button>}
                        <button type="button" className="btn-icon btn-icon-danger" disabled={busy} aria-label={`เอารูป ${i + 1} ออก`} onClick={() => set({ photos: d.photos.filter(x => x !== p) })}><Trash2 {...ICON_SM} /></button>
                      </span>
                    </div>
                  </li>
                ))}
              </ul>
            )}
            {/* ใช้เป็นช่องเพิ่มอย่างเดียว (รูปที่มีแล้วเรียงลำดับได้ด้านบน) */}
            <PhotoPicker folder="cars" ownerId={id} value={[]} max={MAX_PHOTOS - d.photos.length} alt="รูปรถ" addLabel="เพิ่มรูปรถ" disabled={busy} onBusy={setUploading}
              onChange={next => { next.forEach(p => files.current.add(p)); setD(v => ({ ...v, photos: [...v.photos, ...next.filter(p => !v.photos.includes(p))].slice(0, MAX_PHOTOS) })) }} />
          </Section>

          <Section title="จุดเด่นของรถ" icon={<Sparkles {...ICON_SM} />} note="ใช้ตอบลูกค้าและขึ้นในรูปโฆษณา">
            <ChipsEditor value={d.features} onChange={features => set({ features })} suggestions={FEATURES} placeholder="พิมพ์จุดเด่นเอง" label="เพิ่มจุดเด่น" disabled={busy} />
          </Section>

          <Section title="สถานะและหมายเหตุ" icon={<Info {...ICON_SM} />}>
            <div role="group" aria-label="สถานะรถ" className="grid gap-2 sm:grid-cols-3">
              {(Object.keys(CAR_STATUS_LABEL) as CarStatus[]).map(s => <button key={s} type="button" className="choice" aria-pressed={d.status === s} disabled={busy} onClick={() => set({ status: s })}>{CAR_STATUS_LABEL[s]}</button>)}
            </div>
            <p className="field-hint">ซ่อมแค่บางวันให้กดปุ่ม &quot;งดให้เช่า&quot; ที่หน้ารถแทน ปฏิทินจะบอกวันที่กลับมาว่างให้เอง</p>
            <Field label="หมายเหตุในร้าน" hint="ลูกค้าไม่เห็นข้อความนี้">{p => <textarea {...p} rows={3} maxLength={2000} className="input" value={d.note} disabled={busy} onChange={e => set({ note: e.target.value })} />}</Field>
          </Section>
        </div>

        <div className="min-w-0 space-y-4 sm:space-y-6">
          <Section title="ราคาเช่าต่อวัน" icon={<Banknote {...ICON_SM} />} note={settings.vat ? 'ใส่ราคาที่รวม VAT แล้ว' : 'ระบบเลือกราคาตามจำนวนวันที่เช่าให้เอง'}>
            <RatesEditor rows={d.rates} onChange={rates => set({ rates })} tried={tries > 0} disabled={busy} />
          </Section>

          <Section title="เงื่อนไขของคันนี้" icon={<CircleDollarSign {...ICON_SM} />} note="เว้นว่าง = ใช้ค่าของร้านที่ตั้งไว้">
            <div className="grid gap-4 sm:grid-cols-2">
              {shopMoney('deposit', 'เงินประกัน (บาท)')}
              {shopMoney('late_fee_hour', 'คืนช้าชั่วโมงละ (บาท)')}
              {shopMoney('deductible', 'ค่าเสียหายส่วนแรก (บาท)')}
              {!d.unlimited && shopMoney('over_km_fee', 'กิโลเมตรที่เกิน กม. ละ (บาท)')}
              {!d.unlimited && input('km_per_day', 'ใช้ได้วันละ (กม.)', { num: 'numeric', placeholder: settings.km_per_day ? `ค่าของร้าน ${settings.km_per_day.toLocaleString('en-US')} กม.` : 'เช่น 300' })}
            </div>
            <SwitchRow checked={d.unlimited} onChange={unlimited => set({ unlimited })} disabled={busy} label="ไม่จำกัดระยะทาง" />
          </Section>

          <Section title="ภาษี พ.ร.บ. และประกันภัย" icon={<FileText {...ICON_SM} />} note="ระบบเตือนล่วงหน้า 30 วัน">
            <div className="alert-warn">
              <Info {...ICON_SM} />
              <p className="min-w-0 break-words">รถที่ให้เช่าต้องจดทะเบียนเป็น &quot;รถยนต์บริการให้เช่า&quot; (รย.11) และกรมธรรม์ต้องระบุว่าใช้ให้เช่าได้ ถ้าระบุว่าใช้ส่วนบุคคล ความเสียหายของรถระหว่างให้เช่าจะไม่คุ้มครอง ให้บริษัทประกันยืนยันเป็นหนังสือ และถามเงื่อนไขการจดทะเบียนที่สำนักงานขนส่ง</p>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              {date('tax_due', 'ภาษีรถหมดอายุ')}
              {date('prb_due', 'พ.ร.บ. หมดอายุ')}
              {date('ins_due', 'ประกันภัยหมดอายุ')}
              {input('ins_class', 'ประกันชั้น', { placeholder: 'เช่น 1', max: 20 })}
              {input('ins_company', 'บริษัทประกัน')}
              {input('ins_policy', 'เลขกรมธรรม์', { mono: true })}
            </div>
          </Section>

          <Section title="เลขไมล์และเช็กระยะ" icon={<CalendarClock {...ICON_SM} />} note="เลขไมล์อัปเดตเองทุกครั้งที่ส่งและรับรถ">
            <div className="grid gap-4 sm:grid-cols-2">
              {input('odo', 'เลขไมล์ตอนนี้ (กม.)', { num: 'numeric', placeholder: '0' })}
              {input('service_odo', 'เช็กระยะครั้งต่อไปที่ (กม.)', { num: 'numeric', placeholder: 'เช่น 20000' })}
              {date('service_day', 'หรือไม่เกินวันที่')}
            </div>
          </Section>

          <Section title="เจ้าของและต้นทุน" icon={<Wallet {...ICON_SM} />} note="เห็นเฉพาะผู้จัดการ ใช้คิดว่ารถคืนทุนไปเท่าไร">
            <div className="grid gap-4 sm:grid-cols-2">
              {input('owner_name', 'เจ้าของรถตามเล่ม')}
              {date('buy_day', 'วันที่ซื้อ')}
              {input('buy_price', 'ราคาซื้อ (บาท)', { num: 'decimal' })}
              {input('month_cost', 'ต้นทุนประจำต่อเดือน (บาท)', { num: 'decimal', hint: 'เช่น ค่างวด ค่าที่จอด รวมกัน' })}
            </div>
          </Section>

          {car && rented && d.status !== 'off' && <p className="px-1 text-sm text-gray-600">รถคันนี้เคยมีใบเช่าจึงลบไม่ได้ ถ้าเลิกให้เช่าแล้ว เปลี่ยนสถานะเป็น &quot;เลิกใช้&quot;</p>}
          {car && !rented && (
            <Section title="ลบรถคันนี้" icon={<Trash2 {...ICON_SM} />}>
              <p className="text-sm text-gray-600">ลบได้เฉพาะรถที่ไม่เคยมีใบเช่า ถ้าเคยให้เช่าแล้วให้เปลี่ยนสถานะเป็น &quot;เลิกใช้&quot; ประวัติและรายงานเงินจะได้ครบ</p>
              <button type="button" className="btn-danger-soft" disabled={busy} onClick={() => { setDelError(''); setAsk(true) }}><Trash2 {...ICON_SM} />ลบรถ</button>
            </Section>
          )}
        </div>
      </div>

      <div className="sticky bottom-0 z-20 -mx-3 sm:-mx-4 md:mx-0 bottom-bar px-3 pt-3 pb-3 sm:px-5 after:pointer-events-none after:absolute after:inset-x-0 after:top-full after:h-[env(safe-area-inset-bottom)] after:bg-white">
        {error && <div className="mb-2"><DialogMessage tone="err" text={error} /></div>}
        <div className="flex items-center gap-3">
          <p className="min-w-0 flex-1 text-sm text-gray-600" aria-live="polite">{tries > 0 && bad > 0 ? <span className="font-medium text-red-700">ยังมี {bad} ช่องที่ต้องแก้</span> : uploading ? 'กำลังอัปโหลดรูป' : dirty ? 'ยังไม่ได้บันทึก' : ''}</p>
          <button type="button" className="btn-primary min-h-[48px] shrink-0 px-6" disabled={busy || uploading || saved || (!!car && !dirty)} onClick={() => void save()}>
            {busy ? <Loader2 {...ICON_SM} className="animate-spin" /> : <Save {...ICON_SM} />}{busy ? 'กำลังบันทึก...' : car ? 'บันทึก' : 'เพิ่มรถ'}
          </button>
        </div>
      </div>

      <ConfirmDialog open={guard.leaveTo !== null} title="ยังไม่ได้บันทึก" confirmLabel="ออกโดยไม่บันทึก" tone="danger" onConfirm={guard.leave} onCancel={guard.stay}>ข้อมูลที่เพิ่งแก้จะหายไป</ConfirmDialog>
      <ConfirmDialog open={ask} title="ลบรถคันนี้" confirmLabel="ลบรถ" tone="danger" busy={busy} onConfirm={() => void remove()} onCancel={() => setAsk(false)}>
        <p>{carTitle(car)} จะหายไปจากรายการรถ</p>
        <DialogMessage tone="err" text={delError} />
      </ConfirmDialog>
    </div>
  )
}
