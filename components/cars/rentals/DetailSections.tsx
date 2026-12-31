'use client'
// ส่วนที่ 2-5 ของฟอร์มจอง: ลูกค้า · สถานที่/ผู้ขับ/พนักงาน · เงิน · วิธีบันทึก
import { ClipboardCheck, MapPin, Plus, StickyNote, Trash2, UserRound, Wallet } from 'lucide-react'
import CustomerPicker from '@/components/cars/customers/CustomerPicker'
import { DialogMessage } from '@/components/cars/kit/CarDialog'
import PhotoPicker from '@/components/cars/kit/Photos'
import { Field, LinesEditor } from '@/components/cars/kit/ui'
import PlaceField from '@/components/cars/place/PlaceField'
import { ICON, ICON_SM } from '@/components/theme/icons'
import { DateField, MoreFields, SwitchRow, TimeField } from '@/components/wedding/booking-form/fields'
import { CAR_PAY_METHOD_LABEL, type CarDriver, type CarPayMethod } from '@/lib/cars'
import { readPlace } from '@/lib/carsPlace'
import { baht, formatThaiDate } from '@/lib/format'
import { num } from '@/lib/money'
import { TERM_KEYS, termDefault } from './bookingModel'
import { ChoiceInput, NumField, Section, type FormBits } from './parts'

export function CustomerSection({ f: { d, boot, busy, set, err, can } }: { f: FormBits }) {
  const c = d.customer
  return (
    <Section icon={<UserRound {...ICON} />} title="ลูกค้า">
      <div {...(err('customer_id') ? { 'data-bad': true, tabIndex: -1 } : {})}>
        <CustomerPicker value={c} onChange={customer => set({ customer })} canManage={boot.manager} disabled={busy || !can('customer_id')} error={err('customer_id') ?? null} />
      </div>
      {/* บัญชีดำและใบขับขี่ที่หมดอายุไปแล้ว CustomerPicker เตือนให้อยู่แล้ว ; ที่นี่เทียบกับวันคืนรถ */}
      {c?.license_exp && c.license_exp >= boot.today && d.endDay && c.license_exp < d.endDay && <DialogMessage tone="warn" text={`ใบขับขี่หมดอายุ ${formatThaiDate(c.license_exp)} ก่อนวันคืนรถ ให้ลูกค้าต่ออายุหรือเปลี่ยนคนขับก่อนส่งรถ`} />}
      {c?.kind === 'company' && <DialogMessage tone="info" text={'ลูกค้าบริษัทหักภาษี ณ ที่จ่าย 5% ของค่าเช่าก่อน VAT ได้ ตอนรับเงินให้ลงยอดที่หักเป็นอีกรายการ เลือกวิธีจ่าย "หัก ณ ที่จ่าย" และขอหนังสือรับรอง 50 ทวิ'} />}
    </Section>
  )
}

export function PlaceSection({ f: { d, w, boot: { settings: s }, busy, set, err, can } }: { f: FormBits }) {
  const setDriver = (i: number, p: Partial<CarDriver>) => set({ drivers: d.drivers.map((x, n) => (n === i ? { ...x, ...p } : x)) })
  const company = d.customer?.kind === 'company'
  const pickupAt = readPlace(d.pickup).at, home = s.places.map(p => readPlace(p).at).find(Boolean) ?? null // เปิดแผนที่ใกล้ร้านก่อน
  const filled = [d.dest, d.sendBy, d.takeBy, d.source].filter(x => x.trim()).length + d.drivers.length
  return (
    <Section icon={<MapPin {...ICON} />} title="รับ-คืนรถ" note="ปักหมุดแล้วคนส่งรถและลูกค้ากดเปิด Google Maps ไปตรงจุดได้เลย">
      <div className="grid gap-4 md:grid-cols-2">
        <PlaceField label="ที่รับรถ" value={d.pickup} choices={s.places} home={home} disabled={busy || !can('pickup_place')} onChange={pickup => set({ pickup })} />
        <PlaceField label="ที่คืนรถ" value={w.back} choices={s.places} home={pickupAt ?? home} disabled={busy || !can('return_place')} same={d.back === null ? 'ที่เดียวกับที่รับรถ' : undefined} onChange={back => set({ back: back === d.pickup ? null : back })} />
      </div>
      <MoreFields label="ผู้ขับเพิ่ม พนักงาน และอื่นๆ (ไม่บังคับ)" contents="ปลายทาง ผู้ขับเพิ่ม คนส่ง-รับรถ รู้จักร้านจากไหน" filled={filled} initialOpen={filled > 0} problem={!!err('drivers')}>
        <Field label="ปลายทาง / พื้นที่ที่จะใช้รถ" hint={s.area ? `ร้านให้ใช้รถได้: ${s.area}` : undefined}>
          {p => <input {...p} className="input" autoComplete="off" maxLength={300} value={d.dest} disabled={busy || !can('dest')} onChange={e => set({ dest: e.target.value })} />}
        </Field>
        <div className="space-y-2" {...(err('drivers') ? { 'data-bad': true, tabIndex: -1 } : {})}>
          <span className="field-label">ผู้ขับเพิ่ม</span>
          {company && d.drivers.length === 0 && <p className="field-hint">ลูกค้าเป็นบริษัท ใส่ชื่อคนขับอย่างน้อย 1 คนไว้ทำสัญญา</p>}
          {d.drivers.map((x, i) => (
            <div key={i} className="panel grid gap-2 p-3 md:grid-cols-3">
              <div className="flex gap-2 md:col-span-3">
                <input className="input min-w-0 flex-1" placeholder="ชื่อ-นามสกุล" aria-label={`ชื่อผู้ขับคนที่ ${i + 1}`} autoComplete="off" maxLength={120} value={x.name} disabled={busy} onChange={e => setDriver(i, { name: e.target.value })} />
                <button type="button" className="btn-icon btn-icon-plain shrink-0" aria-label={`ลบผู้ขับคนที่ ${i + 1}`} disabled={busy} onClick={() => set({ drivers: d.drivers.filter((_, n) => n !== i) })}><Trash2 {...ICON_SM} /></button>
              </div>
              <input type="tel" inputMode="tel" className="input tabular-nums" placeholder="เบอร์โทร" aria-label={`เบอร์โทรผู้ขับคนที่ ${i + 1}`} autoComplete="off" maxLength={24} value={x.phone} disabled={busy} onChange={e => setDriver(i, { phone: e.target.value })} />
              <input className="input tabular-nums md:col-span-2" placeholder="เลขใบขับขี่" aria-label={`เลขใบขับขี่คนที่ ${i + 1}`} autoComplete="off" spellCheck={false} maxLength={30} value={x.license_no} disabled={busy} onChange={e => setDriver(i, { license_no: e.target.value })} />
            </div>
          ))}
          {err('drivers') && <p role="alert" className="text-xs font-medium text-red-700">{err('drivers')}</p>}
          {d.drivers.length < 10 && <button type="button" className="btn-dashed px-3" disabled={busy} onClick={() => set({ drivers: [...d.drivers, { name: '', phone: '', license_no: '' }] })}><Plus {...ICON_SM} />เพิ่มผู้ขับ</button>}
        </div>
        <div className="grid gap-4 md:grid-cols-2">
          <ChoiceInput label="คนส่งรถ" value={d.sendBy} choices={s.staff} disabled={busy || !can('send_by')} onChange={sendBy => set({ sendBy })} />
          <ChoiceInput label="คนรับรถคืน" value={d.takeBy} choices={s.staff} disabled={busy} onChange={takeBy => set({ takeBy })} />
        </div>
        <ChoiceInput label="ลูกค้ารู้จักร้านจาก" value={d.source} choices={s.sources} disabled={busy || !can('source')} onChange={source => set({ source })} />
      </MoreFields>
    </Section>
  )
}

const TERM_LABEL = { deposit: 'เงินประกัน (บาท)', km_per_day: 'ระยะทางต่อวัน (กม.)', over_km_fee: 'เกินระยะ กม. ละ (บาท)', late_fee_hour: 'คืนช้าชั่วโมงละ (บาท)', deductible: 'ค่าเสียหายส่วนแรก (บาท)' } as const
const TERM_HINT = { deposit: 'ไม่ใช่ค่าเช่า ต้องคืนลูกค้า', km_per_day: 'เว้นว่าง = ไม่จำกัด', over_km_fee: undefined, late_fee_hour: undefined, deductible: 'ลูกค้าจ่ายไม่เกินนี้ต่อครั้งเมื่อประกันรับเคลม' } as const

export function MoneySection({ f: { d, w, boot, busy, set, err, can } }: { f: FormBits }) {
  const s = boot.settings
  const term = (k: keyof typeof TERM_LABEL) => (
    <NumField key={k} label={TERM_LABEL[k]} whole={k === 'km_per_day'} value={w.terms[k]} disabled={busy || !can(k)} error={err(k)} hint={TERM_HINT[k]} onChange={v => set({ terms: { ...d.terms, [k]: v } })} />
  )
  const custom = TERM_KEYS.some(k => d.terms[k] !== undefined && num(d.terms[k]) !== num(termDefault(k, w.car, s)))
  const bad = TERM_KEYS.some(k => k !== 'deposit' && err(k))
  return (
    <Section icon={<Wallet {...ICON} />} title="ราคาและเงินประกัน">
      <div>
        <span className="field-label">บริการเสริม</span>
        <LinesEditor lines={d.extras} onChange={extras => set({ extras })} presets={s.extras} addLabel="เพิ่มเอง" disabled={busy || !can('extras')} />
        {err('extras') && <p data-bad tabIndex={-1} role="alert" className="mt-1 text-xs font-medium text-red-700">{err('extras')}</p>}
      </div>
      <div className="grid grid-cols-2 gap-3">
        <NumField label="ส่วนลด (บาท)" value={d.discount} disabled={busy || !can('discount')} error={err('discount')} onChange={discount => set({ discount })} />
        {term('deposit')}
      </div>
      <MoreFields label="เงื่อนไขของรถคันนี้" filled={0} initialOpen={false} problem={bad}
        contents={`${w.terms.km_per_day ? `วันละ ${w.terms.km_per_day} กม. เกินคิด กม. ละ ${baht(num(w.values.over_km_fee))}` : 'ไม่จำกัดระยะทาง'} · คืนช้าชั่วโมงละ ${baht(num(w.values.late_fee_hour))} · ค่าเสียหายส่วนแรก ${baht(num(w.values.deductible))}`}>
        <div className="grid grid-cols-2 gap-3">{TERM_KEYS.filter(k => k !== 'deposit').map(term)}</div>
      </MoreFields>
      {custom && can('deposit') && <button type="button" className="btn-soft px-3" disabled={busy} onClick={() => set({ terms: {} })}>ใช้เงินประกันและเงื่อนไขที่ตั้งไว้ของรถ</button>}
    </Section>
  )
}

export function NoteSection({ f: { d, busy, set } }: { f: FormBits }) {
  return (
    <Section icon={<StickyNote {...ICON} />} title="หมายเหตุ" note="เห็นเฉพาะในร้าน">
      <Field label="ข้อความ">{p => <textarea {...p} className="input" rows={3} maxLength={2000} value={d.note} disabled={busy} onChange={e => set({ note: e.target.value })} />}</Field>
    </Section>
  )
}

const PAY_METHODS: readonly CarPayMethod[] = ['transfer', 'cash', 'card']

/** ใบใหม่: จองเลยหรือล็อกคิวรอมัดจำ + รับเงินพร้อมกัน ; ใบเดิมที่รอมัดจำ: เลื่อนเวลาล็อกคิว */
export function SaveSection({ f: { d, w, rental, busy, set, err }, ownerId, onUploading }: { f: FormBits; ownerId: string; onUploading(b: boolean): void }) {
  const holdFields = (
    <div>
      <div className="grid grid-cols-[minmax(0,3fr)_minmax(0,2fr)] gap-3">
        <DateField id="bk-hold" label="ล็อกคิวถึงวันที่" value={w.holdAt.day} disabled={busy} error={err('hold_until')} onChange={day => set({ holdAt: { ...w.holdAt, day } })} />
        <TimeField id="bk-hold-t" label="เวลา" value={w.holdAt.time} disabled={busy} onChange={time => set({ holdAt: { ...w.holdAt, time } })} />
      </div>
      <p className="field-hint">เลยเวลานี้แล้วยังไม่มัดจำ คิวจะว่างให้คนอื่นจองได้ รับเงินเมื่อไรระบบเปลี่ยนเป็นจองแล้วให้เอง</p>
    </div>
  )
  if (rental) return <Section icon={<ClipboardCheck {...ICON} />} title="ล็อกคิวรอมัดจำ">{holdFields}</Section>
  return (
    <Section icon={<ClipboardCheck {...ICON} />} title="บันทึกแบบไหน">
      <div className="grid grid-cols-2 gap-2">
        <button type="button" className="choice" aria-pressed={!d.hold} disabled={busy} onClick={() => set({ hold: false })}>จองแล้ว<span className="text-xs font-normal text-gray-500">ตกลงแน่นอน</span></button>
        <button type="button" className="choice" aria-pressed={d.hold} disabled={busy} onClick={() => set({ hold: true })}>ล็อกคิวรอมัดจำ<span className="text-xs font-normal text-gray-500">ลูกค้ายังไม่โอน</span></button>
      </div>
      {d.hold ? holdFields : (
        <div className="space-y-4">
          <SwitchRow checked={d.pay.on} disabled={busy} label="รับเงินมัดจำแล้ว" sub="ลงเงินพร้อมบันทึกการจอง เงินประกันรับทีหลังในหน้าใบเช่า" onChange={on => set({ pay: { ...d.pay, on } })} />
          {d.pay.on && (
            <>
              <NumField label="จำนวนเงินที่รับ (บาท)" required value={w.payText} disabled={busy} error={err('pay')} onChange={amount => set({ pay: { ...d.pay, amount } })} />
              <div className="flex flex-wrap gap-2" role="group" aria-label="วิธีจ่าย">
                {PAY_METHODS.map(m => <button key={m} type="button" className="chip-toggle" aria-pressed={d.pay.method === m} disabled={busy} onClick={() => set({ pay: { ...d.pay, method: m } })}>{CAR_PAY_METHOD_LABEL[m]}</button>)}
              </div>
              <div>
                <span className="field-label">สลิป/หลักฐาน</span>
                <PhotoPicker folder="pay" ownerId={ownerId} value={d.pay.slip} onChange={slip => set(x => ({ pay: { ...x.pay, slip } }))} max={1} alt="สลิป" addLabel="แนบสลิป" disabled={busy} onBusy={onUploading} />
              </div>
            </>
          )}
        </div>
      )}
    </Section>
  )
}
