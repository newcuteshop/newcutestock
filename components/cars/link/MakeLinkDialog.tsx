'use client'
// สร้างลิงก์ลูกค้า / ส่งสัญญาฉบับใหม่เข้าลิงก์เดิม (car_link_make)
// กติกาเดียวกับหน้าเซ็นที่ร้าน (ContractSign): ลายเซ็นร้านผูกกับข้อความสัญญา ข้อความเปลี่ยน = เซ็นใหม่ ; ส่งไม่สำเร็จ = ลายเซ็นยังอยู่
import { useEffect, useMemo, useRef, useState } from 'react'
import { ChevronDown, Link2, Loader2, Pencil } from 'lucide-react'
import ContractText from '@/components/cars/docs/ContractText'
import { makeDocSnap } from '@/components/cars/docs/contractData'
import CarDialog, { DialogMessage } from '@/components/cars/kit/CarDialog'
import ContractGate, { useContractGate } from '@/components/cars/kit/ContractGate'
import ShopSign, { useShopSign } from '@/components/cars/kit/ShopSign'
import { Field } from '@/components/cars/kit/ui'
import { ICON_SM } from '@/components/theme/icons'
import { carTitle, carWhen, freshWho, inked, type Car, type CarSettings, type Rental } from '@/lib/cars'
import { contractGaps } from '@/lib/carsContract'
import type { CarLink } from '@/lib/carsLink'
import { placeDoc } from '@/lib/carsPlace'
import { carRpc } from '@/lib/carsRpc'
import { baht, formatThaiDate } from '@/lib/format'
import { hasTail, linkError } from './linkModel'

export default function MakeLinkDialog({ rental: r, car, settings: s, link, manager, onClose, onMade, onReload, onCustomer, onAsk }: {
  rental: Rental; car: Car; settings: CarSettings
  link: Pick<CarLink, 'open' | 'state'> | null                 // มีลิงก์อยู่แล้ว = ส่งสัญญาฉบับใหม่เข้าลิงก์เดิม
  manager: boolean                     // จำลายเซ็นร้านไว้ใช้ทุกเอกสารได้
  onClose(): void
  onMade(raw: unknown, text: string): void
  onReload(r: Rental): void            // ใบเช่าหรือข้อมูลลูกค้าเปลี่ยนระหว่างทำ: ส่งชุดล่าสุดให้หน้าแม่
  onCustomer(): void                   // ไปแก้ข้อมูลลูกค้า
  onAsk?(): void                       // ส่งลิงก์ให้ลูกค้ากรอกข้อมูลเองก่อน
}) {
  const [typedPlace, setPlace] = useState<string | null>(null), place = typedPlace ?? placeDoc(r.pickup_place) // ไม่ได้พิมพ์เอง = ตามใบเช่าล่าสุด
  const [asOf] = useState(() => formatThaiDate(new Date())) // วันที่ของยอดเงินในสัญญา = วันที่เปิดหน้านี้ ข้ามเที่ยงคืนลายเซ็นไม่หาย
  const snap = useMemo(() => makeDocSnap(r, car, s, place, asOf), [r, car, s, place, asOf])
  const key = useMemo(() => JSON.stringify(snap), [snap])
  const shop = useShopSign(r, s, key, manager)
  const [reading, setReading] = useState(false)
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState<{ tone: 'err' | 'warn'; text: string } | null>(null)
  const lock = useRef(false)
  const alive = useRef(true)
  useEffect(() => { alive.current = true; return () => { alive.current = false } }, [])

  const signed = r.contract_ok // ลูกค้าเซ็นแล้ว: ลิงก์ใช้ดูรายละเอียดอย่างเดียว ร้านไม่ต้องเซ็นอีก
  const gate = useContractGate(signed ? [] : contractGaps(r, car, s), manager)
  const people = Array.from(new Set([r.send_by, s.signer, ...s.staff].map(x => x.trim()).filter(Boolean)))
  const phoneOk = hasTail(r.customer), reuse = !!link?.open
  const label = signed ? 'สร้างลิงก์' : reuse ? 'ส่งสัญญาเข้าลิงก์เดิม' : 'สร้างลิงก์พร้อมสัญญา'

  async function save() {
    if (lock.current) return
    const wrong = !phoneOk ? 'ใส่เบอร์โทรลูกค้าก่อน' : signed ? '' : gate.wrong || (!shop.name ? 'ใส่ชื่อผู้เซ็นฝั่งร้าน' : !inked(shop.ink) ? 'เซ็นชื่อฝั่งร้านในช่องลายเซ็นก่อน' : '')
    if (wrong) { setMsg({ tone: 'err', text: wrong }); return }
    lock.current = true
    setBusy(true)
    setMsg(null)
    const kept = signed ? '' : await shop.remember()
    if (kept) { lock.current = false; if (alive.current) { setBusy(false); setMsg({ tone: 'err', text: kept }) } return }
    const res = await carRpc('car_link_make', { p_id: r.id, p_snap: signed ? null : { ...snap, seen: r.seen }, p_shop: signed ? null : { name: shop.name, sign: shop.ink, cus_at: r.customer.updated_at }, p_seen: r.updated_at })
    const fresh = !res.ok && res.stale ? await carRpc<Rental>('car_booking', { p_id: r.id }) : null
    lock.current = false
    if (!alive.current) return
    setBusy(false)
    if (res.ok) { onMade(res.data, signed ? 'สร้างลิงก์แล้ว ส่งให้ลูกค้าได้เลย' : 'สัญญาพร้อมให้ลูกค้าเซ็นแล้ว ส่งลิงก์ให้ลูกค้าได้เลย'); return }
    if (!fresh?.ok) { setMsg({ tone: 'err', text: fresh ? fresh.error : `${linkError(res.error)}${shop.drawn ? '\nลายเซ็นยังอยู่ กดอีกครั้งได้' : ''}` }); return }
    const last = freshWho(car, s, fresh.data), same = JSON.stringify(makeDocSnap(fresh.data, last.car, last.settings, typedPlace ?? placeDoc(fresh.data.pickup_place), asOf)) === key
    setMsg({ tone: 'warn', text: fresh.data.contract_ok ? 'ลูกค้าเพิ่งเซ็นสัญญาแล้ว ร้านไม่ต้องเซ็นอีก กดสร้างลิงก์ได้เลย' : same ? 'ข้อมูลเพิ่งถูกแก้จากอีกเครื่อง แต่ข้อความในสัญญาเหมือนเดิม กดส่งอีกครั้งได้' : `ข้อมูลเพิ่งถูกแก้จากอีกเครื่อง ข้อความในสัญญาเปลี่ยน ${shop.live ? 'ตรวจแล้วเซ็นชื่อฝั่งร้านใหม่' : 'ตรวจอีกครั้งแล้วกดส่ง'}` })
    onReload(fresh.data)
  }

  const terms: [string, string][] = [
    ['ผู้เช่า', r.customer.name], ['รถ', carTitle(car)], ['รับรถ', carWhen(r.start_at)], ['คืนรถ', carWhen(r.end_at)],
    ...(signed ? [] : [[`ค่าเช่ารวม ${r.days} วัน`, baht(r.total)], ['เงินประกัน', baht(r.deposit)]] as [string, string][]),
  ]
  return (
    <CarDialog title={!reuse || signed ? 'สร้างลิงก์ให้ลูกค้า' : link?.state === 'none' ? 'ส่งสัญญาให้ลูกค้าเซ็น' : 'ส่งสัญญาฉบับใหม่ให้ลูกค้า'} subtitle={`${r.code} · ${r.name}`} icon={<Link2 {...ICON_SM} />} busy={busy} onClose={onClose}
      footer={
        <>
          {msg && <DialogMessage tone={msg.tone} text={msg.text} />}
          <button type="button" className="btn-primary min-h-[48px] w-full" disabled={busy} onClick={() => void save()}>{busy ? <Loader2 {...ICON_SM} className="animate-spin" /> : <Link2 {...ICON_SM} />}{busy ? 'กำลังบันทึก' : label}</button>
        </>
      }>
      {!phoneOk && (
        <div className="space-y-2">
          <DialogMessage tone="warn" text="ยังไม่มีเบอร์โทรลูกค้า ลูกค้าต้องใส่เบอร์ 4 ตัวท้ายก่อนเปิดอ่านและเซ็นสัญญา" />
          <button type="button" className="btn-secondary w-full" disabled={busy} onClick={onCustomer}><Pencil {...ICON_SM} />ใส่เบอร์โทรลูกค้า</button>
        </div>
      )}
      <p className="text-sm leading-relaxed text-gray-700">{signed ? 'ลูกค้าเซ็นสัญญาแล้ว ลิงก์นี้ใช้ดูรายละเอียดการเช่าและสัญญา และแชร์ตำแหน่งให้ร้าน' : `ร้านเซ็นชื่อที่นี่ก่อน แล้วลูกค้าเปิดลิงก์อ่านและเซ็นบนมือถือของตัวเอง${reuse ? ' ลูกค้าใช้ลิงก์เดิมได้' : ''}`}</p>
      <dl className="divide-y divide-gray-100 border-y border-gray-100">
        {terms.map(([k, v]) => <div key={k} className="flex items-baseline justify-between gap-4 py-2 text-sm"><dt className="shrink-0 text-gray-600">{k}</dt><dd className="min-w-0 break-words text-right font-semibold text-gray-900">{v}</dd></div>)}
      </dl>
      {!signed && (
        <>
          <ContractGate gate={gate} carId={car.id} rentalId={r.id} disabled={busy} onCustomer={phoneOk ? onCustomer : undefined} onAsk={phoneOk ? onAsk : undefined} onFresh={onReload} />
          <Field label="ทำสัญญาที่" hint={shop.drawn ? 'เซ็นแล้วแก้ไม่ได้ ถ้าต้องแก้ให้กดเซ็นใหม่ก่อน' : 'พิมพ์ลงในสัญญา'}>{p => <input {...p} className="input" value={place} maxLength={160} disabled={busy || shop.drawn} onChange={e => setPlace(e.target.value)} />}</Field>
          <button type="button" className="btn-secondary w-full" aria-expanded={reading} onClick={() => setReading(v => !v)}><ChevronDown {...ICON_SM} className={reading ? 'rotate-180' : undefined} />{reading ? 'ปิดข้อความสัญญา' : 'อ่านสัญญาทั้งฉบับ'}</button>
          {reading && <ContractText snap={snap} />}
          {!gate.wrong && <div className="border-t border-gray-200 pt-4">
            <ShopSign v={shop} people={people} disabled={busy} onTouch={() => setMsg(null)} />
          </div>}
          <DialogMessage tone="info" text="เซ็นผ่านลิงก์จะไม่มีพยาน แบบสัญญาเช่ารถตามกฎหมายมีช่องพยาน 2 คน ถ้าต้องการพยานให้เซ็นต่อหน้ากันตอนรับรถแทน" />
        </>
      )}
    </CarDialog>
  )
}
