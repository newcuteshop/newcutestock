'use client'
// ลูกค้าอ่านสัญญาบนมือถือแล้วเซ็น (หน้าใบเช่าและหน้าส่งรถ)
// กติกา: ลายเซ็นผูกกับข้อความที่อ่าน (key) — ข้อความเปลี่ยน = ต้องอ่านและเซ็นใหม่ ; บันทึกไม่สำเร็จ = ลายเซ็นยังอยู่ กดซ้ำได้ (id เดิม)
import { useEffect, useMemo, useRef, useState } from 'react'
import clsx from 'clsx'
import { BookOpen, Check, ChevronUp, Loader2, PenLine } from 'lucide-react'
import { DialogMessage } from '@/components/cars/kit/CarDialog'
import ContractGate, { useContractGate } from '@/components/cars/kit/ContractGate'
import ShopSign, { useShopSign } from '@/components/cars/kit/ShopSign'
import SignaturePad from '@/components/cars/kit/Signature'
import { Field } from '@/components/cars/kit/ui'
import { ICON_SM } from '@/components/theme/icons'
import { carTitle, carWhen, freshWho, inked, type Car, type CarSettings, type Rental } from '@/lib/cars'
import { contractGaps, type ContractSigns } from '@/lib/carsContract'
import { placeDoc } from '@/lib/carsPlace'
import { carRpc } from '@/lib/carsRpc'
import { baht } from '@/lib/format'
import { newUuid } from '@/lib/products'
import ContractText from './ContractText'
import { makeDocSnap } from './contractData'

type Who = 'customer' | 'witness1' | 'witness2'
const EMPTY: Readonly<Record<Who, string>> = { customer: '', witness1: '', witness2: '' }

export default function ContractSign({ rental: r, car, settings: s, manager, driver, onSigned, onReload, onCustomer, onInk }: {
  rental: Rental
  car: Car
  settings: CarSettings
  manager: boolean                     // จำลายเซ็นร้านไว้ใช้ทุกเอกสารได้
  driver?: boolean
  onCustomer(): void                   // ไปแก้ข้อมูลลูกค้า
  onSigned(r: Rental): void            // เซ็นและบันทึกแล้ว (contract_ok = true)
  onInk?(unsaved: boolean): void       // มีลายเซ็นที่ยังไม่ได้กดบันทึก
  onReload(r: Rental): void            // ข้อมูลใบเช่าเปลี่ยนระหว่างอ่าน: โหลดใหม่แล้ว ต้องอ่านอีกครั้ง
}) {
  const [id] = useState(newUuid)
  const [typedPlace, setPlace] = useState<string | null>(null), place = typedPlace ?? placeDoc(r.pickup_place) // ไม่ได้พิมพ์เอง = ตามใบเช่าล่าสุด
  const snap = useMemo(() => makeDocSnap(r, car, s, place), [r, car, s, place])
  const key = useMemo(() => JSON.stringify(snap), [snap])
  const [reading, setReading] = useState(false)
  const [readKey, setReadKey] = useState('')
  const [ink, setInk] = useState<{ key: string; by: Record<Who, string> }>({ key: '', by: EMPTY })
  const [typed, setNames] = useState<Partial<Record<Who, string>>>({})
  const names: Record<Who, string> = { customer: (r.customer.kind === 'company' && r.customer.contact_name) || r.customer.name, witness1: '', witness2: '', ...typed }
  const shop = useShopSign(r, s, key, manager)
  const [busy, setBusy] = useState(false)
  const lock = useRef(false)
  const [msg, setMsg] = useState<{ tone: 'err' | 'warn'; text: string } | null>(null)
  const textAt = useRef<HTMLDivElement>(null)
  const signAt = useRef<HTMLDivElement>(null)

  const read = readKey === key
  const sign = ink.key === key ? ink.by : EMPTY
  const signedAny = shop.drawn || Object.values(sign).some(Boolean)
  const inkCb = useRef(onInk)
  inkCb.current = onInk
  useEffect(() => { inkCb.current?.(signedAny); return () => inkCb.current?.(false) }, [signedAny])
  const gate = useContractGate(contractGaps(r, car, s), manager)
  const people = Array.from(new Set([r.send_by, s.signer, ...s.staff].map(x => x.trim()).filter(Boolean)))
  const twoWitnesses = (['witness1', 'witness2'] as const).every(w => inked(sign[w]) && names[w].trim())

  const show = (el: HTMLElement | null) => window.setTimeout(() => el?.scrollIntoView({ block: 'start', behavior: 'smooth' }), 50)
  function finishReading() {
    setReadKey(key)
    setReading(false)
    setMsg(null)
    show(signAt.current)
  }

  function problem(): string {
    if (gate.wrong) return gate.wrong
    if (!names.customer.trim()) return 'ใส่ชื่อลูกค้าที่เซ็น'
    if (!inked(sign.customer)) return 'ให้ลูกค้าเซ็นชื่อในช่องลายเซ็นผู้เช่า'
    if (!shop.name) return 'ใส่ชื่อผู้เซ็นฝั่งร้าน'
    if (!inked(shop.ink)) return 'เซ็นชื่อฝั่งร้านในช่องลายเซ็นผู้ให้เช่า'
    for (const [w, n] of [['witness1', 1], ['witness2', 2]] as const) {
      if (sign[w] && !names[w].trim()) return `ใส่ชื่อพยานคนที่ ${n}`
      if (sign[w] && !inked(sign[w])) return `ลายเซ็นพยานคนที่ ${n} สั้นเกินไป ให้เซ็นใหม่`
      if (!sign[w] && names[w].trim()) return `ให้พยานคนที่ ${n} เซ็นชื่อ หรือลบชื่อออก`
    }
    return ''
  }
  async function save() {
    if (lock.current) return
    const wrong = problem()
    if (wrong) { setMsg({ tone: 'err', text: wrong }); return }
    lock.current = true
    setBusy(true)
    setMsg(null)
    const signs: ContractSigns = { ...sign, shop: shop.ink, names: { customer: names.customer.trim(), shop: shop.name, witness1: names.witness1.trim(), witness2: names.witness2.trim() } }
    const kept = await shop.remember()
    if (kept) { lock.current = false; setBusy(false); setMsg({ tone: 'err', text: `${kept}\nลายเซ็นยังอยู่ กดบันทึกอีกครั้งได้` }); return }
    const res = await carRpc<Rental>('car_sign', { p_id: r.id, p_contract: id, p_snap: { ...snap, seen: r.seen }, p_signs: signs, p_seen: r.updated_at })
    const fresh = !res.ok && res.stale ? await carRpc<Rental>('car_booking', { p_id: r.id }) : null
    lock.current = false
    setBusy(false)
    if (res.ok) { onSigned(res.data); return }
    if (!fresh?.ok) { setMsg({ tone: 'err', text: fresh ? fresh.error : `${res.error}\nลายเซ็นยังอยู่ กดบันทึกอีกครั้งได้` }); return }
    // เน็ตหลุดหลังบันทึกแล้ว หรือมีคนเซ็นจากอีกเครื่อง
    if (fresh.data.contract_ok && !r.contract_ok) { onSigned(fresh.data); return }
    const last = freshWho(car, s, fresh.data), same = JSON.stringify(makeDocSnap(fresh.data, last.car, last.settings, typedPlace ?? placeDoc(fresh.data.pickup_place))) === key
    setMsg({ tone: 'warn', text: same ? 'ใบเช่าเพิ่งถูกแก้จากอีกเครื่อง แต่ข้อความในสัญญาเหมือนเดิม ลายเซ็นยังอยู่ กดบันทึกอีกครั้งได้' : 'ใบเช่าเพิ่งถูกแก้จากอีกเครื่อง ข้อความในสัญญาเปลี่ยน ให้ลูกค้าอ่านและเซ็นใหม่' })
    onReload(fresh.data)
  }

  const box = (who: Who, title: string, role: string, required: boolean) => (
    <section className="card p-4 sm:p-5 space-y-3">
      <h3 className="text-base font-semibold text-gray-900">{title}</h3>
      <Field label="ชื่อ-นามสกุล" required={required}>{p => <input {...p} className="input" value={names[who]} maxLength={120} autoComplete="off" disabled={busy} onChange={e => setNames(v => ({ ...v, [who]: e.target.value }))} />}</Field>
      <SignaturePad label={`ลายเซ็น${role}`} value={sign[who]} disabled={busy} onChange={path => { setInk({ key, by: { ...sign, [who]: path } }); setMsg(null) }} />
    </section>
  )

  const terms: [string, string][] = [
    ['ผู้เช่า', r.customer.name], ['รถ', carTitle(car)], ['รับรถ', carWhen(r.start_at)], ['คืนรถ', carWhen(r.end_at)],
    [`ค่าเช่ารวม ${r.days} วัน`, baht(r.total)], ['ค่าเช่าที่เหลือ', baht(Math.max(0, r.due))], ['เงินประกัน', baht(r.deposit)],
    ['ระยะทาง', r.km_per_day ? `วันละ ${r.km_per_day.toLocaleString('en-US')} กม. เกินคิด กม. ละ ${baht(r.over_km_fee)}` : 'ไม่จำกัด'],
    ['คืนช้า', `ชั่วโมงละ ${baht(r.late_fee_hour)} หรือวันละ ${baht(r.day_price)}`], ['ค่าเสียหายส่วนแรก', `ไม่เกิน ${baht(r.deductible)}`],
    ...(snap.terms?.scratch_fee ? [['ค่าซ่อมรอยขีดข่วนใหม่', `รอยละ ${baht(snap.terms.scratch_fee)}`]] as [string, string][] : []),
  ]

  return (
    <div className="space-y-4">
      {(gate.wrong || !(reading || read)) && <ContractGate gate={gate} carId={car.id} rentalId={r.id} driver={driver} disabled={busy} onCustomer={onCustomer} onFresh={v => (v.contract_ok && !r.contract_ok ? onSigned(v) : onReload(v))} />}

      <section className="card p-4 sm:p-5 space-y-3">
        <h2 className="text-lg font-semibold text-gray-900">{snap.title} {r.code}</h2>
        <dl className="divide-y divide-gray-100">
          {terms.map(([k, v]) => <div key={k} className="flex items-baseline justify-between gap-4 py-2"><dt className="shrink-0 text-sm text-gray-600">{k}</dt><dd className="min-w-0 break-words text-right text-lg font-semibold text-gray-900">{v}</dd></div>)}
        </dl>
        <Field label="ทำสัญญาที่" hint={signedAny ? 'เซ็นแล้วแก้ไม่ได้ ถ้าต้องแก้ให้กดเซ็นใหม่ทุกช่องก่อน' : 'พิมพ์ลงในสัญญา'}>{p => <input {...p} className="input" value={place} maxLength={160} disabled={busy || signedAny} onChange={e => setPlace(e.target.value)} />}</Field>
      </section>

      {gate.wrong ? <p className="text-sm text-gray-600">เติมครบแล้ว ปุ่มให้ลูกค้าอ่านและเซ็นสัญญาจะขึ้นตรงนี้</p> : <>
      <div ref={textAt} className="scroll-mt-4">
        {read && !reading ? (
          <div className="alert-ok"><Check {...ICON_SM} /><div className="min-w-0 flex-1"><p>อ่านสัญญาทั้งฉบับแล้ว</p><button type="button" className="link min-h-[44px]" onClick={() => setReading(true)}>เปิดอ่านอีกครั้ง</button></div></div>
        ) : reading ? (
          <section className="card p-4 sm:p-5 space-y-4" aria-label="ข้อความในสัญญา">
            <ContractText snap={snap} />
            <button type="button" className="btn-primary min-h-[52px] w-full" onClick={finishReading}><Check {...ICON_SM} />อ่านจบแล้ว ไปเซ็นชื่อ</button>
            <button type="button" className="btn-ghost w-full" onClick={() => { setReading(false); show(textAt.current) }}><ChevronUp {...ICON_SM} />ปิดข้อความสัญญา</button>
          </section>
        ) : (
          <button type="button" className="btn-primary min-h-[52px] w-full" onClick={() => { setReading(true); setMsg(null); show(textAt.current) }}><BookOpen {...ICON_SM} />ให้ลูกค้าอ่านสัญญาทั้งฉบับ</button>
        )}
      </div>

      <div ref={signAt} className="scroll-mt-4 space-y-4">
        {read ? (
          <>
            {box('customer', 'ผู้เช่า', 'ผู้เช่า', true)}
            <section className="card p-4 sm:p-5 space-y-3">
              <h3 className="text-base font-semibold text-gray-900">ผู้ให้เช่าหรือผู้รับมอบอำนาจ</h3>
              <ShopSign v={shop} people={people} disabled={busy} onTouch={() => setMsg(null)} />
            </section>
            {box('witness1', 'พยานคนที่ 1', 'พยานคนที่ 1', false)}
            {box('witness2', 'พยานคนที่ 2', 'พยานคนที่ 2', false)}
            {!twoWitnesses && <DialogMessage tone="warn" text="แบบสัญญาเช่ารถตามกฎหมายให้มีพยาน 2 คน ยังไม่ครบก็บันทึกได้ แต่ควรให้ครบ" />}
          </>
        ) : <p className="text-sm text-gray-600">ช่องเซ็นชื่อจะเปิดเมื่ออ่านสัญญาจบ</p>}
        {msg && <DialogMessage tone={msg.tone} text={msg.text} />}
        {read && <button type="button" className={clsx('btn-primary min-h-[52px] w-full', busy && 'opacity-70')} disabled={busy} onClick={() => void save()}>{busy ? <Loader2 {...ICON_SM} className="animate-spin" /> : <PenLine {...ICON_SM} />}{busy ? 'กำลังบันทึก' : 'บันทึกสัญญาที่เซ็นแล้ว'}</button>}
      </div>
      </>}
    </div>
  )
}
