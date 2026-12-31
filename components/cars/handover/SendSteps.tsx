'use client'
// ขั้นของงานส่งรถ: ตรวจบัตรตัวจริง · รับเงิน · เซ็นสัญญา
import { useRef, useState } from 'react'
import Link from 'next/link'
import { CheckCircle2, Contact, FileSignature, FileText, Link2, Loader2, Pencil, RotateCcw, Save, Wallet } from 'lucide-react'
import { ICON_SM } from '@/components/theme/icons'
import CarDialog, { DialogMessage } from '@/components/cars/kit/CarDialog'
import ConfirmDialog from '@/components/cars/kit/ConfirmDialog'
import PayDialog from '@/components/cars/kit/PayDialog'
import SlipNotice from './SlipNotice'
import PhotoPicker from '@/components/cars/kit/Photos'
import { Field } from '@/components/cars/kit/ui'
import MakeLinkDialog from '@/components/cars/link/MakeLinkDialog'
import { SIGNED_BY_LINK, SIGN_AGAIN, signedByLink } from '@/components/cars/link/linkModel'
import CarDocDialog from '@/components/cars/docs/CarDocDialog'
import ContractSign from '@/components/cars/docs/ContractSign'
import { LICENSE_KINDS, LIFETIME_LICENSE, idWarning, yearBad } from '@/components/cars/customers/customerModel'
import { DateField } from '@/components/wedding/booking-form/fields'
import { carShopName, carWhen, type CarCustomer, type CarPayKind, type Rental } from '@/lib/cars'
import { carRpc } from '@/lib/carsRpc'
import { baht, formatThaiDate } from '@/lib/format'
import { LinkBox } from './LinkSteps'
import { BigTick, Note, toggle, useBusyAny, type StepProps } from './parts'
import { ID_TICKS, depositShort, licenseAlert, oweKey } from './model'

const Row = ({ label, value }: { label: string; value: string }) => (
  <div className="flex justify-between gap-3 py-1.5"><dt className="shrink-0 text-gray-600">{label}</dt><dd className={value ? 'min-w-0 break-words text-right font-semibold text-gray-900' : 'text-amber-800'}>{value || 'ยังไม่ได้จด'}</dd></div>
)

export function IdStep({ x, patch, boot, onRental, onBusy }: StepProps) {
  const { d, r } = x, c = r.customer
  const [edit, setEdit] = useState(false)
  const [fail, setFail] = useState<{ p: Record<string, string | null>; error: string } | null>(null)
  const [gone, setGone] = useState<'id_photo' | 'license_photo' | null>(null) // รูปที่กำลังถามก่อนเอาออก
  const [saving, setSaving] = useState(0) // จำนวนที่กำลังบันทึก (ถ่ายสองใบติดกันได้)
  const mark = useBusyAny(onBusy)
  const alert = licenseAlert(r, boot.today)
  async function savePhoto(p: Record<string, string | null>) {
    const key = `save-${Object.keys(p).join()}`
    mark(key, true)
    setSaving(n => n + 1)
    setFail(null)
    const res = await carRpc<Rental>('car_customer_docs', { p_id: r.id, p })
    setSaving(n => n - 1)
    mark(key, false)
    if (res.ok) onRental(res.data)
    else setFail({ p, error: res.error }) // รูปขึ้นไปแล้ว เก็บ path ไว้กดบันทึกซ้ำ ไม่ต้องถ่ายใหม่
  }
  const tick = {
    face: { title: 'หน้าตรงกับบัตร', sub: 'ดูบัตรประชาชนหรือพาสปอร์ตตัวจริง ไม่ใช่รูปถ่าย' },
    license: { title: 'เห็นใบขับขี่ตัวจริง และยังไม่หมดอายุ', sub: 'ชื่อและเลขตรงกับข้อมูลด้านบน' },
    drivers: r.drivers.length > 0
      ? { title: `ผู้ขับร่วม ${r.drivers.length} คน มีใบขับขี่ตัวจริง`, sub: r.drivers.map(k => [k.name, k.license_no].filter(Boolean).join(' ')).join(', ') }
      : { title: 'ลูกค้าขับเอง ไม่มีคนอื่นขับ', sub: 'ถ้ามีคนอื่นขับด้วย ให้ร้านเพิ่มชื่อในใบเช่าก่อน' },
  }
  return (
    <div className="space-y-5">
      {alert && <Note tone={alert.tone}>{alert.text}</Note>}
      <section>
        <dl className="panel px-3 py-1.5">
          <Row label={c.kind === 'company' ? 'บริษัท' : 'ชื่อ'} value={c.name} />
          {c.kind === 'company' && <Row label="ผู้ติดต่อ" value={c.contact_name} />}
          <Row label={c.kind === 'company' ? 'เลขผู้เสียภาษี' : 'เลขบัตร'} value={c.id_no} />
          <Row label="เลขใบขับขี่" value={c.license_no} />
          <Row label="ชนิดใบขับขี่" value={c.license_kind} />
          <Row label="ใบขับขี่หมดอายุ" value={c.license_kind === LIFETIME_LICENSE ? 'ตลอดชีพ' : c.license_exp ? formatThaiDate(c.license_exp) : ''} />
        </dl>
        <button type="button" className="btn-secondary mt-2 w-full" onClick={() => setEdit(true)}><Pencil {...ICON_SM} />เติมหรือแก้ข้อมูลจากบัตร</button>
      </section>
      <section className="space-y-3">
        <Note>ก่อนถ่ายบัตร ให้ปิดช่องศาสนาและหมู่เลือดด้วยนิ้วหรือกระดาษ ถ่ายเฉพาะด้านหน้า แล้วคืนบัตรให้ลูกค้าทันที ห้ามเก็บบัตรตัวจริงไว้</Note>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          {([['id_photo', 'รูปบัตรประชาชน/พาสปอร์ต'], ['license_photo', 'รูปใบขับขี่']] as const).map(([k, label]) => (
            <div key={k}>
              <span className="field-label">{label}</span>
              <PhotoPicker folder="cust" ownerId={r.customer_id} max={1} alt={label} addLabel="ถ่ายรูป" value={c[k] ? [c[k]] : []} disabled={saving > 0} onBusy={b => mark(k, b)} onChange={v => (v[0] ? void savePhoto({ [k]: v[0] }) : setGone(k))} />
            </div>
          ))}
        </div>
        {fail && <Note tone="err">{Object.values(fail.p)[0] ? 'รูปยังไม่ถูกบันทึก' : 'ยังเอารูปออกไม่ได้'}: {fail.error}<button type="button" className="btn-secondary mt-2 w-full" onClick={() => void savePhoto(fail.p)}><RotateCcw {...ICON_SM} />{Object.values(fail.p)[0] ? 'บันทึกรูปอีกครั้ง' : 'ลองอีกครั้ง'}</button></Note>}
        <ConfirmDialog open={gone !== null} title={gone === 'license_photo' ? 'เอารูปใบขับขี่ออก' : 'เอารูปบัตรออก'} confirmLabel="เอารูปออก" tone="danger" onCancel={() => setGone(null)} onConfirm={() => { if (gone) void savePhoto({ [gone]: null }); setGone(null) }}>
          <p>รูปจะหายจากข้อมูลลูกค้าด้วย ต้องถ่ายใหม่ก่อนคืนบัตรให้ลูกค้า</p>
        </ConfirmDialog>
      </section>
      <section className="space-y-2">
        <h3 className="section-title">ตรวจแล้วติ๊กทุกข้อ</h3>
        {ID_TICKS.map(k => <BigTick key={k} on={d.idTicks.includes(k)} onToggle={() => patch(v => ({ idTicks: toggle(v.idTicks, k) }))} {...tick[k]} />)}
      </section>
      {edit && <DocsDialog rental={r} driver={x.driver} onClose={() => setEdit(false)} onSaved={v => { setEdit(false); onRental(v) }} />}
    </div>
  )
}

const DOC_KEYS = ['phone', 'contact_name', 'id_no', 'license_no', 'license_kind', 'license_day', 'license_exp', 'address'] as const
type Docs = Record<(typeof DOC_KEYS)[number], string>
const docsOf = (c: CarCustomer): Docs => ({ phone: c.phone, contact_name: c.contact_name, license_day: c.license_day ?? '', id_no: c.id_no, license_no: c.license_no, license_kind: c.license_kind, license_exp: c.license_exp ?? '', address: c.address })

function DocsDialog({ rental, driver, onClose, onSaved }: { rental: Rental; driver?: boolean; onClose(): void; onSaved(r: Rental): void }) {
  const c = rental.customer
  const [first] = useState(() => docsOf(c)) // ใบเช่าถูกอ่านใหม่ระหว่างเปิดหน้านี้ได้ : เทียบกับตอนเปิด ช่องที่ไม่ได้แก้จะไม่ทับค่าที่ร้านเพิ่งบันทึก
  const [f, setF] = useState(first)
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState('')
  const lock = useRef(false)
  const set = (p: Partial<Docs>) => { setF(v => ({ ...v, ...p })); setMsg('') }
  const life = f.license_kind === LIFETIME_LICENSE
  const dayErr = yearBad(f.license_day), expErr = yearBad(f.license_exp), yearErr = dayErr || expErr
  async function save() {
    if (lock.current || yearErr) return
    const p = Object.fromEntries(DOC_KEYS.filter(k => f[k].trim() !== first[k]).map(k => [k, k === 'license_exp' || k === 'license_day' ? f[k] || null : f[k].trim()]))
    if (life && first.license_exp) p.license_exp = null
    if (Object.keys(p).length === 0) { onClose(); return }
    lock.current = true
    setBusy(true)
    const res = await carRpc<Rental>('car_customer_docs', { p_id: rental.id, p })
    lock.current = false
    setBusy(false)
    if (!res.ok) { setMsg(res.error); return }
    const kept = res.data.customer
    if (('phone' in p && kept.phone !== p.phone) || ('contact_name' in p && kept.contact_name !== p.contact_name)) { setMsg('บันทึกแล้ว ยกเว้นเบอร์โทรและชื่อผู้ลงนาม สองช่องนี้ให้ร้านแก้ที่ข้อมูลลูกค้า'); return } // ฐานข้อมูลยังไม่ได้รัน fix-48
    onSaved(res.data)
  }
  return (
    <CarDialog title="ข้อมูลลูกค้า" subtitle={c.name} icon={<Contact {...ICON_SM} />} busy={busy} onClose={onClose} footer={
      <>
        <DialogMessage tone="err" text={msg} />
        <button type="button" className="btn-primary w-full min-h-[52px]" disabled={busy || !!yearErr} onClick={() => void save()}>{busy ? <Loader2 {...ICON_SM} className="animate-spin" /> : <Save {...ICON_SM} />}บันทึก</button>
      </>
    }>
      <Note>
        ชื่อในระบบ <b className="break-words">{c.name}</b><br />
        {driver ? 'ชื่อไม่ตรงกับบัตร โทรให้ร้านแก้ก่อนให้ลูกค้าเซ็น' : <>ชื่อไม่ตรงกับบัตร <Link href={`/cars/customers/${rental.customer_id}`} className="link">แก้ที่ข้อมูลลูกค้า</Link></>}
      </Note>
      <Field label="เบอร์โทร">{p => <input {...p} type="tel" inputMode="tel" className="input" autoComplete="off" maxLength={40} value={f.phone} disabled={busy} onChange={e => set({ phone: e.target.value })} />}</Field>
      {c.kind === 'company' && <Field label="ผู้ลงนามสัญญา">{p => <input {...p} className="input" autoComplete="off" maxLength={120} value={f.contact_name} disabled={busy} onChange={e => set({ contact_name: e.target.value })} />}</Field>}
      <Field label={c.kind === 'company' ? 'เลขผู้เสียภาษี' : 'เลขบัตรประชาชน/พาสปอร์ต'} hint={idWarning({ kind: c.kind, id_no: f.id_no }) || undefined}>
        {p => <input {...p} className="input font-mono tabular-nums" autoCapitalize="characters" autoComplete="off" spellCheck={false} maxLength={30} value={f.id_no} disabled={busy} onChange={e => set({ id_no: e.target.value })} />}
      </Field>
      <Field label="เลขใบขับขี่">{p => <input {...p} className="input font-mono tabular-nums" autoCapitalize="characters" autoComplete="off" spellCheck={false} maxLength={30} value={f.license_no} disabled={busy} onChange={e => set({ license_no: e.target.value })} />}</Field>
      <div>
        <span className="field-label">ชนิดใบขับขี่</span>
        <div className="flex flex-wrap gap-2" role="group" aria-label="ชนิดใบขับขี่">
          {LICENSE_KINDS.map(k => <button key={k} type="button" className="chip-toggle" aria-pressed={f.license_kind === k} disabled={busy} onClick={() => set({ license_kind: k })}>{k}</button>)}
        </div>
      </div>
      <DateField id="ho-license-day" label="วันออกใบขับขี่" value={f.license_day} disabled={busy} error={dayErr || null} onChange={v => set({ license_day: v })} />
      {!life && <DateField id="ho-license-exp" label="ใบขับขี่หมดอายุ" value={f.license_exp} disabled={busy} error={expErr || null} onChange={v => set({ license_exp: v })} />}
      <Field label="ที่อยู่ตามบัตร">{p => <textarea {...p} rows={3} className="input" maxLength={500} value={f.address} disabled={busy} onChange={e => set({ address: e.target.value })} />}</Field>
    </CarDialog>
  )
}

export function PayStep({ x, patch, boot, onRental }: StepProps) {
  const { d, r, s } = x
  const [kind, setKind] = useState<CarPayKind | null>(null)
  const due = Math.max(0, r.due), short = depositShort(r), key = oweKey(r)
  const line = (label: string, amount: number, k: CarPayKind, done: string) => (
    <div className="panel space-y-3 p-4">
      <div className="flex items-baseline justify-between gap-3"><span className="font-medium text-gray-700">{label}</span><span className="money text-2xl font-bold text-gray-900">{baht(amount)}</span></div>
      {amount > 0.005 ? <button type="button" className="btn-soft w-full min-h-[52px] text-base" onClick={() => setKind(k)}><Wallet {...ICON_SM} />รับเงินก้อนนี้</button> : <p className="flex items-center gap-2 font-medium text-green-800"><CheckCircle2 {...ICON_SM} />{done}</p>}
    </div>
  )
  // ปิดหน้าต่างรับเงินตอนเน็ตไม่ดี: เงินอาจลงไปแล้ว → อ่านยอดล่าสุดก่อนให้กดรับอีกครั้ง
  async function closePay() {
    setKind(null)
    const res = await carRpc<Rental>('car_booking', { p_id: r.id })
    if (res.ok) onRental(res.data)
  }
  return (
    <div className="space-y-4">
      <SlipNotice r={r} boot={boot} driver={x.driver} onRental={onRental} />
      {line('ค่าเช่าที่ยังค้าง', due, 'rent', r.total > 0 ? 'รับค่าเช่าครบแล้ว' : 'ไม่มียอดค้าง')}
      {line('เงินประกันที่ต้องเก็บ', short, 'deposit_in', r.held > 0 ? `ถือประกันไว้แล้ว ${baht(r.held)}` : 'ใบนี้ไม่ต้องวางประกัน')}
      {r.due < -0.005 && <Note tone="warn">ลูกค้าจ่ายเกินไว้ {baht(-r.due)} ให้ร้านคืนเงิน หรือหักตอนคืนรถ</Note>}
      {(due > 0.005 || short > 0.005) && (
        <section className="space-y-2">
          <p className="text-sm text-gray-600">ปกติต้องเก็บเงินให้ครบก่อนส่งกุญแจ ถ้าตกลงกับร้านไว้แล้วจึงแตะข้อนี้</p>
          <BigTick on={d.moneyOk === key} onToggle={() => patch({ moneyOk: d.moneyOk === key ? '' : key })} title="ให้รถไปก่อน ทั้งที่ยังเก็บเงินไม่ครบ" sub={[due > 0.005 && `ค่าเช่าค้าง ${baht(due)}`, short > 0.005 && `ประกันขาด ${baht(short)}`].filter(Boolean).join(' · ')} />
        </section>
      )}
      {kind && <PayDialog rental={r} settings={s} today={boot.today} manager={boot.manager} driver={x.driver} initialKind={kind} onClose={() => void closePay()} onSaved={v => { setKind(null); onRental(v) }} />}
    </div>
  )
}

export function ContractStep({ x, boot, live, onRental, onHold }: StepProps) {
  const [send, setSend] = useState(false)
  const { r, car, s } = x
  const [open, setOpen] = useState(false)
  const [edit, setEdit] = useState(false)
  const [again, setAgain] = useState(false) // เซ็นผ่านลิงก์แล้ว แต่ชื่อหรือเลขบัตรไม่ตรงกับบัตรตัวจริง
  if (!r.contract_ok || again) {
    return (
      <div className="space-y-4">
        {again && r.contract_ok && <button type="button" className="btn-secondary" onClick={() => setAgain(false)}><RotateCcw {...ICON_SM} />ใช้สัญญาฉบับเดิม</button>}
        {!again && live.status !== 'missing' && (live.state?.contract === 'wait' && live.state.link === 'open' ? (
          <section className="card space-y-3 p-4 sm:p-5">
            <h3 className="section-title">ลูกค้าเซ็นบนมือถือตัวเองได้เลย</h3>
            <LinkBox live={live} r={r} shop={carShopName(s.shop_name)} say="ให้ลูกค้าสแกนเพื่ออ่านและเซ็นสัญญา" />
            {live.status !== 'error' && <p role="status" className="flex items-center justify-center gap-2 text-gray-700"><Loader2 {...ICON_SM} className="animate-spin" />รอลูกค้าเซ็นสัญญา เซ็นแล้วจะขึ้นที่นี่เอง จากนั้นกดต่อไป</p>}
          </section>
        ) : !x.driver && live.state && live.state.link !== 'off' ? (
          <button type="button" className="btn-soft w-full min-h-[52px]" onClick={() => setSend(true)}><Link2 {...ICON_SM} />{live.state.contract === 'stale' ? 'ส่งสัญญาฉบับใหม่ให้ลูกค้าเซ็นในลิงก์' : 'ส่งสัญญาให้ลูกค้าเซ็นในลิงก์'}</button>
        ) : null)}
        {send && <MakeLinkDialog rental={r} car={car} settings={s} link={live.state?.link === 'open' ? { open: true, state: live.state.contract } : null} manager={boot.manager} onClose={() => setSend(false)} onMade={() => { setSend(false); live.poke() }} onReload={onRental} onCustomer={() => { setSend(false); setEdit(true) }} />}
        <ContractSign rental={r} car={car} settings={s} manager={boot.manager} onSigned={v => { setAgain(false); onRental(v) }} onReload={onRental} driver={x.driver} onCustomer={() => setEdit(true)}
          onInk={on => onHold(on ? 'เซ็นแล้วแต่ยังไม่ได้บันทึก เลื่อนลงไปกด "บันทึกสัญญาที่เซ็นแล้ว" ก่อน ไม่งั้นลายเซ็นจะหาย' : '')} />
        {edit && <DocsDialog rental={r} driver={x.driver} onClose={() => setEdit(false)} onSaved={v => { setEdit(false); onRental(v) }} />}
      </div>
    )
  }
  const k = r.contracts[0]
  return (
    <div className="space-y-3">
      <Note tone="ok"><b>เซ็นสัญญาแล้ว</b>{k && <><br />ฉบับที่ {k.no} เมื่อ {carWhen(k.created_at)} {k.by_name === SIGNED_BY_LINK ? 'ลูกค้าเซ็นเองผ่านลิงก์' : `โดย ${k.by_name}`}</>}</Note>
      <button type="button" className="btn-secondary w-full min-h-[52px]" onClick={() => setOpen(true)}><FileText {...ICON_SM} />เปิดดูสัญญา</button>
      {signedByLink(r) && <><button type="button" className="btn-secondary w-full min-h-[52px]" onClick={() => setAgain(true)}><FileSignature {...ICON_SM} />{SIGN_AGAIN.label}</button><p className="text-sm text-gray-600">{SIGN_AGAIN.why}</p><button type="button" className="btn-secondary w-full" onClick={() => setEdit(true)}><Pencil {...ICON_SM} />แก้ข้อมูลลูกค้า</button></>}
      {edit && <DocsDialog rental={r} driver={x.driver} onClose={() => setEdit(false)} onSaved={v => { setEdit(false); onRental(v) }} />}
      {open && <CarDocDialog kind="contract" rental={r} car={car} settings={s} onClose={() => setOpen(false)} />}
    </div>
  )
}
