'use client'
// ลูกค้าอ่านสัญญาบนมือถือแล้วเซ็น (หน้าใบเช่าและหน้าส่งรถ)
// กติกา: ลายเซ็นผูกกับข้อความที่อ่าน (key) — ข้อความเปลี่ยน = ต้องอ่านและเซ็นใหม่ ; บันทึกไม่สำเร็จ = ลายเซ็นยังอยู่ กดซ้ำได้ (id เดิม)
import { useMemo, useRef, useState } from 'react'
import clsx from 'clsx'
import { BookOpen, Check, ChevronUp, Loader2, PenLine } from 'lucide-react'
import { DialogMessage } from '@/components/cars/kit/CarDialog'
import SignaturePad from '@/components/cars/kit/Signature'
import { Field } from '@/components/cars/kit/ui'
import { ICON_SM } from '@/components/theme/icons'
import { carTitle, carWhen, type Car, type CarSettings, type Rental } from '@/lib/cars'
import { contractGaps, type ContractSigns } from '@/lib/carsContract'
import { carRpc } from '@/lib/carsRpc'
import { baht } from '@/lib/format'
import { newUuid } from '@/lib/products'
import { bahtText } from './carDocKit'
import { makeDocSnap, snapMoney, snapParts, type DocSnap } from './contractData'

type Who = 'customer' | 'shop' | 'witness1' | 'witness2'
const EMPTY: Readonly<Record<Who, string>> = { customer: '', shop: '', witness1: '', witness2: '' }
const FIX_AT = { shop: 'แก้ที่เมนูตั้งค่าร้าน', customer: 'แก้ที่ข้อมูลลูกค้า', car: 'แก้ที่เมนูรถ', rent: 'แก้ที่ใบเช่า' } as const
/** แตะจุดเดียวไม่ใช่ลายเซ็น (ฐานข้อมูลใช้เกณฑ์เดียวกัน) */
const inked = (path: string) => path.length > 20

export default function ContractSign({ rental: r, car, settings: s, onSigned, onReload }: {
  rental: Rental
  car: Car
  settings: CarSettings
  onSigned(r: Rental): void            // เซ็นและบันทึกแล้ว (contract_ok = true)
  onReload(r: Rental): void            // ข้อมูลใบเช่าเปลี่ยนระหว่างอ่าน: โหลดใหม่แล้ว ต้องอ่านอีกครั้ง
}) {
  const [id] = useState(newUuid)
  const [place, setPlace] = useState(r.pickup_place)
  const snap = useMemo(() => makeDocSnap(r, car, s, place), [r, car, s, place])
  const key = useMemo(() => JSON.stringify(snap), [snap])
  const [reading, setReading] = useState(false)
  const [readKey, setReadKey] = useState('')
  const [ink, setInk] = useState<{ key: string; by: Record<Who, string> }>({ key: '', by: EMPTY })
  const [names, setNames] = useState<Record<Who, string>>({ customer: (r.customer.kind === 'company' && r.customer.contact_name) || r.customer.name, shop: r.send_by || s.signer, witness1: '', witness2: '' })
  const [busy, setBusy] = useState(false)
  const lock = useRef(false)
  const [msg, setMsg] = useState<{ tone: 'err' | 'warn'; text: string } | null>(null)
  const textAt = useRef<HTMLDivElement>(null)
  const signAt = useRef<HTMLDivElement>(null)

  const read = readKey === key
  const sign = ink.key === key ? ink.by : EMPTY
  const signedAny = Object.values(sign).some(Boolean)
  const gaps = contractGaps(r, car, s)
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
    if (!names.customer.trim()) return 'ใส่ชื่อลูกค้าที่เซ็น'
    if (!inked(sign.customer)) return 'ให้ลูกค้าเซ็นชื่อในช่องลายเซ็นผู้เช่า'
    if (!names.shop.trim()) return 'ใส่ชื่อผู้เซ็นฝั่งร้าน'
    if (!inked(sign.shop)) return 'เซ็นชื่อฝั่งร้านในช่องลายเซ็นผู้ให้เช่า'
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
    const signs: ContractSigns = { ...sign, names: { customer: names.customer.trim(), shop: names.shop.trim(), witness1: names.witness1.trim(), witness2: names.witness2.trim() } }
    const res = await carRpc<Rental>('car_sign', { p_id: r.id, p_contract: id, p_snap: snap, p_signs: signs, p_seen: r.updated_at })
    const fresh = !res.ok && res.stale ? await carRpc<Rental>('car_booking', { p_id: r.id }) : null
    lock.current = false
    setBusy(false)
    if (res.ok) { onSigned(res.data); return }
    if (!fresh?.ok) { setMsg({ tone: 'err', text: fresh ? fresh.error : `${res.error}\nลายเซ็นยังอยู่ กดบันทึกอีกครั้งได้` }); return }
    // เน็ตหลุดหลังบันทึกแล้ว หรือมีคนเซ็นจากอีกเครื่อง
    if (fresh.data.contract_ok && !r.contract_ok) { onSigned(fresh.data); return }
    const same = JSON.stringify(makeDocSnap(fresh.data, car, s, place)) === key
    setMsg({ tone: 'warn', text: same ? 'ใบเช่าเพิ่งถูกแก้จากอีกเครื่อง แต่ข้อความในสัญญาเหมือนเดิม ลายเซ็นยังอยู่ กดบันทึกอีกครั้งได้' : 'ใบเช่าเพิ่งถูกแก้จากอีกเครื่อง ข้อความในสัญญาเปลี่ยน ให้ลูกค้าอ่านและเซ็นใหม่' })
    onReload(fresh.data)
  }

  const box = (who: Who, title: string, role: string, required: boolean) => (
    <section className="card p-4 sm:p-5 space-y-3">
      <h3 className="text-base font-semibold text-gray-900">{title}</h3>
      <Field label="ชื่อ-นามสกุล" required={required}>{p => <input {...p} className="input" value={names[who]} maxLength={120} autoComplete="off" disabled={busy} onChange={e => setNames(v => ({ ...v, [who]: e.target.value }))} />}</Field>
      {who === 'shop' && people.length > 1 && <div className="flex flex-wrap gap-2" role="group" aria-label="เลือกชื่อผู้เซ็นฝั่งร้าน">{people.map(n => <button key={n} type="button" className="chip-toggle" aria-pressed={names.shop === n} disabled={busy} onClick={() => setNames(v => ({ ...v, shop: n }))}>{n}</button>)}</div>}
      <SignaturePad label={`ลายเซ็น${role}`} value={sign[who]} disabled={busy} onChange={path => { setInk({ key, by: { ...sign, [who]: path } }); setMsg(null) }} />
    </section>
  )

  const terms: [string, string][] = [
    ['ผู้เช่า', r.customer.name], ['รถ', carTitle(car)], ['รับรถ', carWhen(r.start_at)], ['คืนรถ', carWhen(r.end_at)],
    [`ค่าเช่ารวม ${r.days} วัน`, baht(r.total)], ['ค่าเช่าที่เหลือ', baht(Math.max(0, r.due))], ['เงินประกัน', baht(r.deposit)],
    ['ระยะทาง', r.km_per_day ? `วันละ ${r.km_per_day.toLocaleString('en-US')} กม. เกินคิด กม. ละ ${baht(r.over_km_fee)}` : 'ไม่จำกัด'],
    ['คืนช้า', `ชั่วโมงละ ${baht(r.late_fee_hour)} หรือวันละ ${baht(r.day_price)}`], ['ค่าเสียหายส่วนแรก', `ไม่เกิน ${baht(r.deductible)}`],
  ]

  return (
    <div className="space-y-4">
      {gaps.length > 0 && (
        <div className="alert-warn" role="status">
          <PenLine {...ICON_SM} />
          <div className="min-w-0">
            <p className="font-semibold">ข้อมูลในสัญญายังไม่ครบ {gaps.length} อย่าง เซ็นได้ แต่ควรเติมก่อน</p>
            {(['customer', 'rent', 'car', 'shop'] as const).map(w => { const g = gaps.filter(x => x.where === w); return g.length > 0 && <p key={w} className="mt-1">{g.map(x => x.text).join(', ')} <span className="whitespace-nowrap">({FIX_AT[w]})</span></p> })}
          </div>
        </div>
      )}

      <section className="card p-4 sm:p-5 space-y-3">
        <h2 className="text-lg font-semibold text-gray-900">{snap.title} {r.code}</h2>
        <dl className="divide-y divide-gray-100">
          {terms.map(([k, v]) => <div key={k} className="flex items-baseline justify-between gap-4 py-2"><dt className="shrink-0 text-sm text-gray-600">{k}</dt><dd className="min-w-0 break-words text-right text-lg font-semibold text-gray-900">{v}</dd></div>)}
        </dl>
        <Field label="ทำสัญญาที่" hint={signedAny ? 'เซ็นแล้วแก้ไม่ได้ ถ้าต้องแก้ให้กดเซ็นใหม่ทุกช่องก่อน' : 'พิมพ์ลงในสัญญา'}>{p => <input {...p} className="input" value={place} maxLength={160} disabled={busy || signedAny} onChange={e => setPlace(e.target.value)} />}</Field>
      </section>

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
            {box('shop', 'ผู้ให้เช่าหรือผู้รับมอบอำนาจ', 'ผู้ให้เช่า', true)}
            {box('witness1', 'พยานคนที่ 1', 'พยานคนที่ 1', false)}
            {box('witness2', 'พยานคนที่ 2', 'พยานคนที่ 2', false)}
            {!twoWitnesses && <DialogMessage tone="warn" text="แบบสัญญาเช่ารถตามกฎหมายให้มีพยาน 2 คน ยังไม่ครบก็บันทึกได้ แต่ควรให้ครบ" />}
          </>
        ) : <p className="text-sm text-gray-600">ช่องเซ็นชื่อจะเปิดเมื่ออ่านสัญญาจบ</p>}
        {msg && <DialogMessage tone={msg.tone} text={msg.text} />}
        {read && <button type="button" className={clsx('btn-primary min-h-[52px] w-full', busy && 'opacity-70')} disabled={busy} onClick={() => void save()}>{busy ? <Loader2 {...ICON_SM} className="animate-spin" /> : <PenLine {...ICON_SM} />}{busy ? 'กำลังบันทึก' : 'บันทึกสัญญาที่เซ็นแล้ว'}</button>}
      </div>
    </div>
  )
}

/** ข้อความเดียวกับฉบับกระดาษ จัดให้อ่านบนมือถือ */
function ContractText({ snap }: { snap: DocSnap }) {
  return (
    <div className="space-y-5 break-words text-base leading-relaxed text-gray-900">
      <p>สัญญานี้ทำขึ้นระหว่างผู้ให้เช่า (เรียกว่า ร้าน) กับผู้เช่า ตกลงเช่ารถตามรายละเอียดและข้อตกลงต่อไปนี้</p>
      {snapParts(snap).map(p => (
        <section key={p.title}>
          <h3 className="mb-1 font-semibold text-brand-800">{p.title}</h3>
          {p.rows.map((x, i) => <p key={i}><span className="text-gray-600">{x.label}</span> {x.value}</p>)}
        </section>
      ))}
      <section>
        <h3 className="mb-1 font-semibold text-brand-800">ค่าเช่า เงินประกัน และค่าปรับ</h3>
        {snapMoney(snap).map((l, i) => (
          <div key={i} className="border-b border-gray-100 py-1.5">
            <p className={clsx('flex justify-between gap-3', l.strong && 'font-semibold')}><span className="min-w-0">{l.name}</span><span className="shrink-0 tabular-nums">{baht(l.amount)}</span></p>
            <p className="text-sm text-gray-600">{bahtText(l.amount)}</p>
          </div>
        ))}
      </section>
      <section className="space-y-3">
        <h3 className="font-semibold text-brand-800">ข้อตกลงการเช่า</h3>
        {snap.clauses.map((c, i) => <div key={i}><p className="font-semibold">ข้อ {i + 1} {c.title}</p><p className="whitespace-pre-line">{c.body}</p></div>)}
      </section>
      <p>เอกสารแนบท้าย: ใบตรวจสภาพรถตอนส่งมอบและตอนรับคืน เลขที่ {snap.code} พร้อมรูปถ่าย เป็นส่วนหนึ่งของสัญญานี้</p>
    </div>
  )
}
