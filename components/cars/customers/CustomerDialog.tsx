'use client'
// เพิ่ม/แก้ลูกค้า (car_save_customer) — ฟอร์มเดียวใช้ทั้งหน้าลูกค้า ฟอร์มจอง และหน้าใบเช่า
// รหัสลูกค้าสร้างครั้งเดียวต่อการเปิด 1 ครั้ง → เน็ตหลุดแล้วกดบันทึกซ้ำไม่เกิดลูกค้าซ้ำ
// ไม่ใช้ <form>: ป็อปอัปนี้เปิดซ้อนในฟอร์มจองได้
import { Fragment, useEffect, useId, useRef, useState, type InputHTMLAttributes, type ReactNode } from 'react'
import Link from 'next/link'
import { AlertTriangle, Ban, ChevronDown, Info, Loader2, Save, UserPlus, UserRound } from 'lucide-react'
import type { CarCustomer } from '@/lib/cars'
import { hasTail } from '@/components/cars/link/linkModel'
import { carRpc } from '@/lib/carsRpc'
import { openCarFile, removeCarFiles } from '@/lib/carsFiles'
import { bangkokTodayKey } from '@/lib/format'
import { newUuid } from '@/lib/products'
import { ICON_SM } from '@/components/theme/icons'
import CarDialog, { DialogMessage } from '@/components/cars/kit/CarDialog'
import PhotoPicker from '@/components/cars/kit/Photos'
import { Field } from '@/components/cars/kit/ui'
import { useUnsavedGuard } from '@/components/cars/kit/useUnsavedGuard'
import ConfirmDialog from '@/components/cars/kit/ConfirmDialog'
import { DateField, SwitchRow } from '@/components/wedding/booking-form/fields'
import CardScan from './CardScan'
import { CustomerBadges, tripsText } from './CustomerBits'
import {
  LICENSE_KINDS, LIFETIME_LICENSE, cleanPhone, customerErrors, customerPatch, dupKeys, idWarning, licenseNote, sameContact, toForm,
  type CustomerForm, type CustomerKey,
} from './customerModel'

type TextKey = Exclude<CustomerKey, 'kind' | 'black' | 'license_day' | 'license_exp' | 'id_photo' | 'license_photo'>

/** ลูกค้าคนอื่นที่ใช้เบอร์/เลขบัตรเดียวกัน ; อ่านไม่ได้ = ไม่เตือน (ไม่ขวางการบันทึก) */
async function findSame(keys: string[], selfId: string): Promise<CarCustomer[]> {
  const pages = await Promise.all(keys.map(k => carRpc<{ rows: CarCustomer[] }>('car_customers', { p_q: k })))
  const all = pages.flatMap(p => (p.ok ? p.data.rows : [])).filter(c => c.id !== selfId && sameContact(c, keys))
  return all.filter((c, i) => all.findIndex(x => x.id === c.id) === i)
}

const READING_MSG = 'ยังอ่านรูปบัตรไม่เสร็จ รอสักครู่ หรือกดบันทึกอีกครั้งเพื่อบันทึกเลย'

export default function CustomerDialog({ initial, preset, canManage, saveLabel, needPhone, onClose, onSaved }: {
  initial: CarCustomer | null          // null = ลูกค้าใหม่
  preset?: Partial<CarCustomer>        // ค่าที่กรอกให้ก่อน (เช่น ชื่อที่พิมพ์ค้นหา)
  canManage: boolean                   // ผู้จัดการ: ตั้ง/ปลดบัญชีดำได้
  saveLabel?: string                   // ตรวจข้อมูลที่ลูกค้ากรอก: คำบนปุ่ม ; ไม่ได้แก้อะไร = ไปต่อเลย ไม่บันทึกซ้ำ
  needPhone?: boolean                  // ลูกค้าต้องใช้เบอร์ 4 ตัวท้ายเปิดลิงก์: ต้องมีเบอร์ก่อนบันทึก
  onClose(): void
  onSaved(c: CarCustomer): void        // บันทึกแล้ว หรือเลือกใช้ลูกค้าเดิมที่ซ้ำกัน
}) {
  const uid = useId()
  const [id] = useState(() => initial?.id ?? newUuid())
  const [base] = useState(() => toForm(initial ?? {}))
  const [start] = useState(() => toForm({ ...initial, ...preset }))
  const [f, setF] = useState(start)
  const [today] = useState(bangkokTodayKey)
  const [tried, setTried] = useState(0)
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState<{ tone: 'err' | 'warn'; text: string } | null>(null)
  const [loadingId, setLoadingId] = useState(false)
  const [loadingLic, setLoadingLic] = useState(false)
  const [dups, setDups] = useState<{ key: string; rows: CarCustomer[] }>({ key: '', rows: [] })
  const [ask, setAsk] = useState(false)
  const [cardFile, setCardFile] = useState<File | null>(null) // รูปบัตรที่เพิ่งเลือก (ไฟล์เดิม)
  const [scanned, setScanned] = useState(0)
  const [reading, setReading] = useState(false)
  const waited = useRef(false)                                       // เตือนแล้วว่ายังอ่านบัตรไม่เสร็จ
  const fromCard = useRef<Partial<Pick<CustomerForm, 'id_no' | 'address'>>>({}) // ค่าที่เติมจากรูปบัตร
  const busyRef = useRef(false)
  const sent = useRef(new Set<CustomerKey>())
  const looking = useRef<{ key: string; found: Promise<CarCustomer[]> }>({ key: '', found: Promise.resolve([]) })
  const uploaded = useRef<string[]>([])
  const body = useRef<HTMLDivElement>(null)

  const isNew = !initial
  // ลูกค้าใหม่: ร้านใส่แค่ชื่อกับเบอร์ ที่เหลือลูกค้ากรอกเองในลิงก์ (กดเปิดเพื่อกรอกแทนได้)
  const [more, setMore] = useState(!isNew || !!(start.id_no || start.address || start.license_no))
  const company = f.kind === 'company'
  const uploading = loadingId || loadingLic
  const dirty = uploading || JSON.stringify(f) !== JSON.stringify(start)
  const guard = useUnsavedGuard(dirty)
  const errs = customerErrors(f, today, canManage)
  if (needPhone && !errs.phone && !hasTail(f)) errs.phone = 'ใส่เบอร์โทรก่อน ลูกค้าใช้ 4 ตัวท้ายเปิดลิงก์'
  const show = (k: CustomerKey) => (tried ? errs[k] : undefined)
  const warnId = idWarning(f)
  const lic = licenseNote(f, today)

  const set = (p: Partial<CustomerForm>) => { setF(v => ({ ...v, ...p })); setMsg(null) }

  // กดบันทึกแล้วยังไม่ครบ → เลื่อนไปช่องแรกที่ผิด
  useEffect(() => { if (tried) body.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus() }, [tried])
  useEffect(() => { if (msg?.tone === 'warn') document.getElementById(`${uid}-dup`)?.scrollIntoView({ block: 'center' }) }, [msg, uid])

  // เลขบัตรที่อ่านจากรูป: เช็กลูกค้าซ้ำเหมือนพิมพ์เอง
  const find = useRef(lookup)
  find.current = lookup
  useEffect(() => { if (scanned) void find.current() }, [scanned])

  function lookup(): Promise<CarCustomer[]> {
    const keys = dupKeys(f, base), key = keys.join('|')
    if (key !== looking.current.key) {
      const found = findSame(keys, id)
      looking.current = { key, found }
      void found.then(rows => { if (looking.current.key === key) setDups({ key, rows }) })
    }
    return looking.current.found
  }

  async function save() {
    if (busyRef.current || uploading) return
    if (Object.keys(errs).length > 0) {
      setTried(n => n + 1)
      setMsg({ tone: 'err', text: 'แก้ช่องที่ขึ้นสีแดงก่อน' })
      return
    }
    if (reading && !waited.current && !(f.id_no.trim() && f.address.trim())) {
      waited.current = true
      setMsg({ tone: 'warn', text: READING_MSG })
      return
    }
    const seen = dups.key
    busyRef.current = true
    setBusy(true)
    setMsg(null)
    const same = await lookup()
    if (same.length > 0 && looking.current.key !== seen) {
      busyRef.current = false
      setBusy(false)
      setMsg({ tone: 'warn', text: 'มีลูกค้าที่ใช้เบอร์หรือเลขบัตรนี้อยู่แล้ว ถ้าเป็นคนละคน กดบันทึกอีกครั้ง' })
      return
    }
    const p = customerPatch(f, base, { isNew, canManage, sent: sent.current })
    if (saveLabel && initial && Object.keys(p).length === 0) { busyRef.current = false; setBusy(false); onSaved(initial); return }
    for (const k of Object.keys(p) as CustomerKey[]) sent.current.add(k)
    const res = await carRpc<CarCustomer>('car_save_customer', { p_id: id, p })
    busyRef.current = false
    setBusy(false)
    if (res.ok) onSaved(res.data)
    else setMsg({ tone: 'err', text: res.error })
  }

  /** ลูกค้าใหม่ที่ไม่ได้บันทึก = ไม่มีหน้าให้กดลบรูปทีหลัง จึงลบไฟล์ตอนนี้เลย (ฐานข้อมูลให้ลบได้เฉพาะผู้จัดการ) */
  function dropPhotos() {
    if (isNew && canManage && sent.current.size === 0) void removeCarFiles('car-files', uploaded.current)
  }
  const close = () => { if (dirty) setAsk(true); else onClose() }
  /** เลขบัตรและที่อยู่บ้านที่เติมจากรูป ไม่ใช่เลขผู้เสียภาษีและที่อยู่บริษัท */
  function toCompany() {
    const mine = (k: 'id_no' | 'address') => !!f[k] && f[k] === fromCard.current[k]
    if (!company) set({ kind: 'company', ...(mine('id_no') ? { id_no: '' } : {}), ...(mine('address') ? { address: '' } : {}) })
  }

  const text = (k: TextKey, label: string, o: { hint?: ReactNode; required?: boolean; className?: string; input?: InputHTMLAttributes<HTMLInputElement> } = {}) => (
    <Field label={label} hint={o.hint} required={o.required} error={show(k)} className={o.className}>
      {p => <input {...p} className="input" autoComplete="off" maxLength={100} disabled={busy} value={f[k]} onChange={e => set({ [k]: e.target.value })} {...o.input} />}
    </Field>
  )
  const area = (k: 'address' | 'note', label: string, hint?: string) => (
    <Field label={label} hint={hint}>
      {p => <textarea {...p} className="input" rows={2} maxLength={1000} disabled={busy} value={f[k]} onChange={e => set({ [k]: e.target.value })} />}
    </Field>
  )
  const phone = (k: 'phone' | 'phone2' | 'sos_phone'): InputHTMLAttributes<HTMLInputElement> => ({
    type: 'tel', inputMode: 'tel', maxLength: 24, className: 'input tabular-nums',
    onBlur: () => { if (f[k] !== start[k] && !errs[k]) setF(v => ({ ...v, [k]: cleanPhone(v[k]) })); void lookup() },
  })
  const photo = (k: 'id_photo' | 'license_photo', label: string, onBusy: (b: boolean) => void, card = false) => (
    <div>
      <span className="field-label">{label}</span>
      <PhotoPicker folder="cust" ownerId={id} max={1} alt={label} value={f[k] ? [f[k] as string] : []} onChange={v => { if (v[0]) uploaded.current.push(v[0]); if (k === 'id_photo' && !v[0]) setCardFile(null); set({ [k]: v[0] ?? null }) }} disabled={busy} onBusy={onBusy} big={card} onFile={k === 'id_photo' ? setCardFile : undefined} />
    </div>
  )

  // รูปบัตรอยู่เหนือช่องเลขบัตรและที่อยู่: ใส่รูปแล้วระบบเติม 2 ช่องล่างให้ และดูเทียบกันได้
  // key: สลับบุคคล/บริษัทแล้วบล็อกนี้ย้ายที่ รูปที่กำลังอัปโหลดต้องไม่หาย
  const cardPart = (
    <Fragment key="card">
      <div className="alert-info">
        <Info {...ICON_SM} />
        <div className="min-w-0 space-y-1">
          <p>บอกลูกค้าก่อนถ่ายบัตร: ร้านเก็บรูปไว้ทำสัญญาและตรวจคนขับ เก็บไม่เกิน 1 ปีหลังคืนรถครั้งสุดท้ายแล้วลบ ลูกค้าขอดู ขอแก้ หรือขอลบได้</p>
          <p>ถ่ายเฉพาะด้านหน้าให้บัตรเต็มกรอบ ปิดช่องศาสนาและหมู่เลือดก่อนถ่าย และคืนบัตรตัวจริงทันที</p>
        </div>
      </div>
      {photo('id_photo', company ? 'รูปบัตรของผู้ลงนาม' : 'รูปบัตรประชาชน', setLoadingId, !company)}
      {!company && (cardFile || f.id_photo) && <CardScan file={cardFile} stored={f.id_photo ? signal => openCarFile(f.id_photo as string, signal) : null} now={f} disabled={busy} onReading={on => { setReading(on); if (on) waited.current = false; else setMsg(m => (m?.text === READING_MSG ? null : m)) }} onFill={p => { fromCard.current = { ...fromCard.current, ...p }; set(p); if (p.id_no) setScanned(n => n + 1) }} />}
    </Fragment>
  )

  return (
    <>
      <CarDialog
        wide
        title={isNew ? 'เพิ่มลูกค้า' : saveLabel ? 'ตรวจข้อมูลที่ลูกค้ากรอก' : 'แก้ข้อมูลลูกค้า'}
        subtitle={isNew ? 'ใส่แค่ชื่อกับเบอร์ก็พอ ที่เหลือลูกค้ากรอกเองในลิงก์' : initial.name}
        icon={isNew ? <UserPlus {...ICON_SM} /> : <UserRound {...ICON_SM} />}
        busy={busy}
        onClose={close}
        footer={
          <>
            {msg && <DialogMessage tone={msg.tone} text={msg.text} />}
            <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
              <button type="button" onClick={close} disabled={busy} className="btn-secondary w-full sm:w-auto px-5">ยกเลิก</button>
              <button type="button" onClick={() => void save()} disabled={busy || uploading} className="btn-primary w-full sm:w-auto px-6">
                {busy ? <Loader2 {...ICON_SM} className="animate-spin" /> : <Save {...ICON_SM} />}
                {busy ? 'กำลังบันทึก...' : uploading ? 'รอรูปอัปโหลดก่อน' : isNew ? 'บันทึกลูกค้าใหม่' : saveLabel ?? 'บันทึกการแก้ไข'}
              </button>
            </div>
          </>
        }
      >
        <div ref={body} className="space-y-6">
          {needPhone && <DialogMessage tone="info" text="ใส่เบอร์โทรของลูกค้าแล้วบันทึก ลูกค้าต้องใช้ 4 ตัวท้ายเปิดหน้ากรอกข้อมูล จากนั้นระบบเปิดข้อความพร้อมลิงก์ให้ส่ง" />}
          {saveLabel && <DialogMessage tone="info" text="เทียบชื่อ เลขบัตร ที่อยู่ และใบขับขี่กับรูปที่ลูกค้าส่งมา ถ้าผิดแก้ตรงนี้ได้เลย" />}
          <section className="space-y-4">
            <div className="grid grid-cols-2 gap-2" role="group" aria-label="ประเภทลูกค้า">
              <button type="button" className="choice" aria-pressed={!company} disabled={busy} onClick={() => set({ kind: 'person' })}>บุคคลทั่วไป</button>
              <button type="button" className="choice" aria-pressed={company} disabled={busy} onClick={toCompany}>บริษัท / นิติบุคคล</button>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              {text('name', company ? 'ชื่อบริษัท' : 'ชื่อ-นามสกุล', { required: true, className: 'sm:col-span-2', hint: company ? 'ตามหนังสือรับรองบริษัท' : 'ตามบัตร ชื่อนี้จะอยู่ในสัญญา', input: { maxLength: 200 } })}
              {company && text('contact_name', 'ผู้ติดต่อ / ผู้ลงนามสัญญา', { className: 'sm:col-span-2', hint: 'คนเซ็นต้องเป็นกรรมการผู้มีอำนาจตามหนังสือรับรอง ถ้าเป็นคนอื่นให้ขอหนังสือมอบอำนาจ', input: { maxLength: 200 } })}
              {text('phone', 'เบอร์โทร', { required: needPhone, input: { ...phone('phone'), placeholder: 'เช่น 081-234-5678' } })}
              {more && text('phone2', 'เบอร์สำรอง', { input: phone('phone2') })}
              {text('line', 'LINE ID', { input: { autoCapitalize: 'none', spellCheck: false } })}
              {more && text('email', 'อีเมล', { hint: 'แบบสัญญาเช่ารถมีช่องนี้ และใช้ส่งสำเนาสัญญา', input: { type: 'email', inputMode: 'email', autoCapitalize: 'none', spellCheck: false } })}
            </div>
            {dups.rows.length > 0 && (
              <div id={`${uid}-dup`} className="alert-warn" role="status">
                <AlertTriangle {...ICON_SM} />
                <div className="min-w-0 flex-1 space-y-2">
                  <p>เบอร์หรือเลขบัตรนี้มีในระบบแล้ว</p>
                  {dups.rows.map(c => (
                    <div key={c.id} className="flex flex-wrap items-center gap-2">
                      <span className="min-w-0 flex-1 basis-56 break-words"><b>{c.name}</b> <span className="whitespace-nowrap">{c.phone}</span> {tripsText(c)}{c.black && c.black_reason ? ` (${c.black_reason})` : ''}</span>
                      <CustomerBadges c={c} today={today} />
                      {isNew
                        ? <button type="button" className="btn-secondary px-3" disabled={busy || uploading} onClick={() => { dropPhotos(); onSaved(c) }}>ใช้ลูกค้าคนนี้</button>
                        : <Link href={`/cars/customers/${c.id}`} prefetch={false} className="btn-secondary px-3">เปิดดู</Link>}
                    </div>
                  ))}
                </div>
              </div>
            )}
          </section>

          {!more && (
            <div className="space-y-2">
              <p className="text-sm text-gray-700">เลขบัตร ที่อยู่ ใบขับขี่ และรูปบัตร ลูกค้ากรอกเองในลิงก์ที่ร้านส่งให้หลังบันทึกใบเช่า</p>
              <button type="button" className="btn-ghost px-3" disabled={busy} onClick={() => setMore(true)}><ChevronDown {...ICON_SM} />กรอกแทนลูกค้า</button>
            </div>
          )}
          {more && <><section className="space-y-4">
            <h4 className="section-title">{company ? 'ข้อมูลออกเอกสาร' : 'บัตรประชาชน'}</h4>
            {!company && cardPart}
            {text('id_no', company ? 'เลขผู้เสียภาษี' : 'เลขบัตรประชาชน / พาสปอร์ต', {
              hint: warnId ? <span className="font-medium text-amber-800">{warnId}</span> : undefined,
              input: { className: 'input font-mono tabular-nums', maxLength: 30, autoCapitalize: 'characters', spellCheck: false, onBlur: () => void lookup() },
            })}
            {area('address', company ? 'ที่อยู่บริษัท' : 'ที่อยู่', 'ใช้ในสัญญา และในหนังสือแจ้งชื่อผู้ขับเมื่อมีใบสั่ง')}
            {company && cardPart}
          </section>

          {company && !start.license_no && !f.license_no && !f.license_photo ? (
            <p className="text-sm text-gray-600">ใบขับขี่: ใส่ชื่อและใบขับขี่ของคนขับตอนทำใบเช่า</p>
          ) : (
            <section className="space-y-4">
              <h4 className="section-title">ใบขับขี่</h4>
              {text('license_no', 'เลขที่ใบขับขี่', { input: { className: 'input font-mono tabular-nums', maxLength: 30, autoCapitalize: 'characters', spellCheck: false } })}
              <div>
                <span className="field-label">ชนิด</span>
                <div className="flex flex-wrap gap-2" role="group" aria-label="ชนิดใบขับขี่">
                  {[...LICENSE_KINDS, ...(start.license_kind && !(LICENSE_KINDS as readonly string[]).includes(start.license_kind) ? [start.license_kind] : [])].map(k => (
                    <button key={k} type="button" className="chip-toggle" aria-pressed={f.license_kind === k} disabled={busy} onClick={() => set({ license_kind: f.license_kind === k ? '' : k })}>{k}</button>
                  ))}
                </div>
                {f.license_kind === 'สากล' && <p className="field-hint">ลูกค้าต่างชาติ ดูใบขับขี่ของประเทศตัวเองคู่กับใบสากลด้วย</p>}
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                <DateField id={`${uid}-day`} label="วันออกบัตร" max={today} value={f.license_day ?? ''} onChange={v => set({ license_day: v || null })} disabled={busy} error={show('license_day')} />
                {f.license_kind !== LIFETIME_LICENSE && <DateField id={`${uid}-exp`} label="วันหมดอายุ" value={f.license_exp ?? ''} onChange={v => set({ license_exp: v || null })} disabled={busy} error={show('license_exp')} />}
              </div>
              {lic && !errs.license_exp && (
                <div className={lic.late ? 'alert-err' : 'alert-warn'} role="status">
                  <AlertTriangle {...ICON_SM} />
                  <p className="min-w-0 break-words">{lic.text}{lic.late ? ' ให้คนอื่นที่มีใบขับขี่เป็นคนขับ หรือรอลูกค้าต่ออายุก่อน' : ' เช็กว่าไม่หมดก่อนวันคืนรถ'}</p>
                </div>
              )}
              {photo('license_photo', 'รูปใบขับขี่', setLoadingLic)}
            </section>
          )}

          <section className="space-y-4">
            <h4 className="section-title">ติดต่อฉุกเฉินและหมายเหตุ</h4>
            <div className="grid gap-4 sm:grid-cols-2">
              {text('sos_name', 'ชื่อคนที่ติดต่อได้', { hint: 'เช่น สามี ภรรยา เพื่อน' })}
              {text('sos_phone', 'เบอร์ฉุกเฉิน', { input: phone('sos_phone') })}
            </div>
            {area('note', 'หมายเหตุ', 'เห็นเฉพาะพนักงาน')}
          </section>

          {canManage ? (
            <section className="panel space-y-3 p-3">
              <SwitchRow checked={f.black} onChange={v => set({ black: v })} disabled={busy} label="ขึ้นบัญชีดำ" sub="พนักงานจะเห็นคำเตือนทุกครั้งที่เลือกลูกค้าคนนี้" icon={<Ban {...ICON_SM} />} />
              {f.black && text('black_reason', 'เหตุผล', { required: true, input: { maxLength: 300, placeholder: 'เช่น คืนรถช้าหลายครั้งและไม่จ่ายค่าปรับ' } })}
            </section>
          ) : f.black && (
            <div className="alert-err"><Ban {...ICON_SM} /><p className="min-w-0 break-words">ลูกค้าคนนี้ติดบัญชีดำ{f.black_reason ? `: ${f.black_reason}` : ''} (ผู้จัดการเท่านั้นที่แก้ได้)</p></div>
          )}</>}
        </div>
      </CarDialog>
      {(ask || guard.leaveTo !== null) && (
        // ป็อปอัปหลักอยู่ชั้น 60 → ยกกล่องยืนยันขึ้นมาเหนือกว่า
        <div className="relative z-[70] !mt-0">
          <ConfirmDialog open title="ยังไม่ได้บันทึก" confirmLabel="ออกโดยไม่บันทึก" tone="danger"
            onConfirm={() => { dropPhotos(); if (guard.leaveTo !== null) guard.leave(); else onClose() }}
            onCancel={() => { setAsk(false); guard.stay() }}>
            <p>ข้อมูลลูกค้าที่กรอกไว้จะหาย</p>
          </ConfirmDialog>
        </div>
      )}
    </>
  )
}
