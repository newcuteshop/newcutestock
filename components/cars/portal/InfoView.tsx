'use client'
// หน้าย่อยให้ลูกค้ากรอกข้อมูลผู้เช่าเอง: ใส่เบอร์ → รูปบัตร (อ่านเลขและที่อยู่ให้ในเครื่อง) → ใบขับขี่ → ส่งให้ร้าน (โหลดเมื่อเปิดครั้งแรก)
// ส่งเฉพาะช่องที่ลูกค้าแก้ ; ร่างจำไว้ในแท็บนี้จนส่งเสร็จ กดกลับหรือโหลดใหม่ไม่ต้องพิมพ์ซ้ำ ; ส่งไม่สำเร็จ = ทุกช่องยังอยู่
import { useEffect, useId, useRef, useState, type InputHTMLAttributes } from 'react'
import { ChevronLeft, Loader2, Send } from 'lucide-react'
import CardScan from '@/components/cars/customers/CardScan'
import { LICENSE_KINDS, LIFETIME_LICENSE, cleanPhone } from '@/components/cars/customers/customerModel'
import { ICON_SM } from '@/components/theme/icons'
import { DateField, Field, fieldAria } from '@/components/wedding/booking-form/fields'
import { toBkkParts } from '@/lib/cars'
import type { InfoKey, InfoPatch, MyCar } from '@/lib/carsLink'
import { readInfoDraft, writeInfoDraft } from './api'
import CardPhoto, { type PhotoState } from './CardPhoto'
import { infoErrors, infoForm, infoPatch, licenseLate, licenseOn } from './infoModel'
import { Message } from './parts'
import PinStep from './PinStep'
import type { MyCarApi } from './useMyCar'

export default function InfoView({ token, rent: r, api, preview, onBack, onSent }: {
  token: string; rent: MyCar; api: Pick<MyCarApi, 'checkPin' | 'info' | 'card'>; preview: boolean; onBack(): void; onSent(): void
}) {
  const title = useRef<HTMLHeadingElement>(null)
  useEffect(() => { title.current?.focus({ preventScroll: true }) }, [])
  return (
    <div className="space-y-4">
      <div>
        <button type="button" className="btn-ghost -ml-2 px-2" onClick={onBack}><ChevronLeft {...ICON_SM} />กลับ</button>
        <h1 ref={title} tabIndex={-1} className="break-words text-2xl font-extrabold leading-tight text-gray-900 outline-none">ข้อมูลผู้เช่า</h1>
        <p className="text-base text-gray-600">เลขที่ {r.code}</p>
      </div>
      {!r.info ? <Message tone="info">แก้ข้อมูลจากหน้านี้ไม่ได้แล้ว ถ้าต้องแก้ แจ้งร้าน</Message>
        : r.pin !== 'ok' ? <section className="card p-4 sm:p-5"><PinStep locked={r.pin === 'locked'} onCheck={api.checkPin} /></section>
          : !r.me ? <Message tone="err">เปิดข้อมูลไม่ได้ โหลดหน้านี้ใหม่ หรือติดต่อร้าน</Message>
            : <InfoForm token={token} rent={r} me={r.me} info={r.info} api={api} preview={preview} onBack={onBack} onSent={onSent} />}
    </div>
  )
}

type TextKey = Exclude<InfoKey, 'license_day' | 'license_exp' | 'license_kind'>
const READING = 'กำลังอ่านรูปบัตรอยู่ รอสักครู่ หรือพิมพ์เองได้เลย'

function InfoForm({ token, rent: r, me, info, api, preview, onBack, onSent }: {
  token: string; rent: MyCar; me: NonNullable<MyCar['me']>; info: NonNullable<MyCar['info']>; api: Pick<MyCarApi, 'info' | 'card'>; preview: boolean; onBack(): void; onSent(): void
}) {
  const uid = useId()
  const [touched, setTouched] = useState<InfoPatch>(() => readInfoDraft(token, me))
  const [tried, setTried] = useState(0)
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState('')
  const [photos, setPhotos] = useState<Record<'id' | 'license', PhotoState>>({ id: '', license: '' })
  const warned = useRef(false) // บอกแล้วว่ารูปยังไม่ถึงร้าน กดส่งอีกครั้ง = ส่งโดยไม่มีรูป
  const [cardFile, setCardFile] = useState<File | null>(null)
  const [reading, setReading] = useState(false)
  const lock = useRef(false)
  const alive = useRef(true)
  const body = useRef<HTMLDivElement>(null)
  useEffect(() => { alive.current = true; return () => { alive.current = false } }, [])
  // ร้านแก้ช่องไหนระหว่างที่ลูกค้าเปิดหน้านี้อยู่ = ใช้ค่าของร้าน ไม่เขียนทับ
  const base = useRef(me)
  useEffect(() => {
    const old = base.current
    base.current = me
    const lost = (Object.keys(touched) as InfoKey[]).filter(k => old[k] !== me[k])
    if (lost.length === 0) return
    setTouched(v => Object.fromEntries(Object.entries(v).filter(([k]) => !lost.includes(k as InfoKey))))
    if (lost.some(k => touched[k] !== me[k])) setMsg('ร้านเพิ่งแก้ข้อมูลบางช่อง ตรวจอีกครั้งก่อนส่ง')
  }, [me, touched])
  useEffect(() => { writeInfoDraft(token, touched, base.current) }, [token, touched])
  // กดส่งแล้วยังไม่ครบ → ไปช่องแรกที่ต้องแก้
  useEffect(() => { if (tried) { const el = body.current?.querySelector<HTMLElement>('[aria-invalid="true"]'); el?.focus({ preventScroll: true }); el?.scrollIntoView({ block: 'center' }) } }, [tried])

  const f = infoForm(me, touched), company = f.kind === 'company', today = toBkkParts(r.now).day
  const lic = licenseOn(f, info.lic), errs = infoErrors(f, info.lic, today), late = lic ? licenseLate(f, toBkkParts(r.end_at).day) : ''
  const show = (k: InfoKey) => (tried ? errs[k] : undefined)
  const set = (p: InfoPatch) => { setTouched(v => ({ ...v, ...p })); setMsg('') }

  async function submit() {
    if (lock.current) return
    if (preview) { setMsg('หน้าตัวอย่างของร้าน ส่งข้อมูลแทนลูกค้าไม่ได้'); return }
    if (photos.id === 'busy' || photos.license === 'busy') { setMsg('รอรูปส่งเสร็จก่อน แล้วกดอีกครั้ง'); return }
    if (Object.keys(errs).length > 0) {
      setTried(n => n + 1)
      setMsg(reading && (errs.id_no || errs.address) ? READING : 'ยังมีช่องที่ต้องแก้ ดูข้อความสีแดงในฟอร์ม')
      return
    }
    const stuck = photos.id === 'fail' ? 'id' : photos.license === 'fail' ? 'license' : null
    if (stuck && !warned.current) {
      warned.current = true
      setMsg('รูปที่เลือกยังไม่ถึงร้าน กดส่งรูปอีกครั้ง หรือกดปุ่มนี้อีกครั้งถ้าจะส่งโดยไม่มีรูป')
      body.current?.querySelector(`[data-photo="${stuck}"]`)?.scrollIntoView({ block: 'center' })
      return
    }
    const p = infoPatch(f, me)
    if (Object.keys(p).length === 0 && (info.at || r.contract.state === 'wait')) { writeInfoDraft(token, {}); onBack(); return } // ไม่ได้แก้อะไร
    lock.current = true
    setBusy(true)
    setMsg('')
    const fail = await api.info(p)
    lock.current = false
    if (!fail) writeInfoDraft(token, {})
    if (!alive.current) return
    setBusy(false)
    if (fail) setMsg(fail)
    else onSent()
  }

  const text = (k: TextKey, label: string, o: { hint?: string; must?: boolean; input?: InputHTMLAttributes<HTMLInputElement> } = {}) => (
    <Field id={`${uid}-${k}`} label={must(label, o.must)} hint={o.hint} error={show(k)}>
      <input {...fieldAria(`${uid}-${k}`, show(k), !!o.hint)} id={`${uid}-${k}`} className="input" autoComplete="off" maxLength={100} disabled={busy} value={f[k]} onChange={e => set({ [k]: e.target.value })} {...o.input} />
    </Field>
  )
  const code: InputHTMLAttributes<HTMLInputElement> = { className: 'input font-mono tabular-nums', maxLength: 30, autoCapitalize: 'characters', spellCheck: false }
  const photo = (card: 'id' | 'license', label: string) => preview
    ? <p className="text-base text-gray-700">{label}: หน้าตัวอย่างของร้าน ส่งรูปแทนลูกค้าไม่ได้</p>
    : me[`${card}_photo`] && (r.contract.state === 'wait' || r.status === 'out') ? <p className="text-base text-gray-700">{label}: ร้านมีรูปแล้ว ถ้าต้องเปลี่ยนรูป แจ้งร้าน</p>
    : <CardPhoto card={card} label={label} sent={card === 'id' ? me.id_photo : me.license_photo} disabled={busy} onFile={card === 'id' && !company ? setCardFile : undefined} onSend={api.card} onState={s => { if (s !== 'fail') warned.current = false; setPhotos(v => (v[card] === s ? v : { ...v, [card]: s })) }} />
  const kindErr = show('license_kind')

  return (
    <div ref={body} className="space-y-4">
      {r.contract.state === 'wait' && <Message tone="warn">ร้านส่งสัญญามาให้เซ็นแล้ว ถ้าแก้ข้อมูลตรงนี้ ร้านต้องส่งสัญญาฉบับใหม่ก่อน คุณจึงจะเซ็นได้</Message>}

      <section className="card space-y-4 p-4 sm:p-5">
        <h2 className="section-title text-lg">{company ? 'ข้อมูลบริษัท' : 'บัตรประชาชน'}</h2>
        <Message tone="info">{'ร้านเก็บข้อมูลและรูปไว้ทำสัญญาเช่าและตรวจผู้ขับเท่านั้น รูปบัตรลบภายใน 1 ปีหลังคืนรถครั้งสุดท้าย ขอดู ขอแก้ หรือขอลบได้ที่ร้าน\nก่อนถ่าย ใช้กระดาษปิดช่องศาสนาและหมู่เลือด ถ่ายเฉพาะด้านหน้า'}</Message>
        {photo('id', company ? 'รูปบัตรของผู้ลงนาม' : 'รูปบัตรประชาชนหรือพาสปอร์ต')}
        {!company && cardFile && <CardScan file={cardFile} now={f} disabled={busy} onReading={setReading} onFill={set} />}
        {text('name', company ? 'ชื่อบริษัท' : 'ชื่อ-นามสกุล ตามบัตร', { must: true, input: { maxLength: 200, autoComplete: company ? 'organization' : 'name' } })}
        {company && text('contact_name', 'ชื่อผู้ลงนาม', { must: true, hint: 'กรรมการผู้มีอำนาจ หรือผู้ที่มีหนังสือมอบอำนาจ', input: { maxLength: 200 } })}
        {text('id_no', company ? 'เลขผู้เสียภาษี' : 'เลขบัตรประชาชน หรือเลขพาสปอร์ต', { must: true, input: code })}
        <Field id={`${uid}-address`} label={must(company ? 'ที่อยู่บริษัท' : 'ที่อยู่ตามบัตร', true)} error={show('address')}>
          <textarea {...fieldAria(`${uid}-address`, show('address'))} id={`${uid}-address`} className="input" rows={3} maxLength={500} autoComplete="off" disabled={busy} value={f.address} onChange={e => set({ address: e.target.value })} />
        </Field>
      </section>

      {!company || lic || me.license_no !== '' ? (
        <section className="card space-y-4 p-4 sm:p-5">
          <h2 className="section-title text-lg">ใบขับขี่</h2>
          {!company && <p className="text-base text-gray-700">{info.lic ? 'ถ้าคุณไม่ได้ขับเอง แจ้งชื่อและเลขใบขับขี่ของผู้ขับให้ร้านก่อน แล้วส่วนนี้ไม่ต้องกรอก' : 'ถ้าคุณไม่ได้ขับเอง เว้นส่วนนี้ไว้ได้'}</p>}
          {photo('license', 'รูปใบขับขี่')}
          {text('license_no', 'เลขที่ใบขับขี่', { must: lic, input: code })}
          <div>
            <span id={`${uid}-kind`} className="field-label">{must('ชนิด', lic)}</span>
            <div className="flex flex-wrap gap-2" role="group" aria-labelledby={`${uid}-kind`}>
              {Array.from(new Set([...LICENSE_KINDS, f.license_kind].filter(Boolean))).map((k, i) => (
                <button key={k} type="button" className="chip-toggle" aria-pressed={f.license_kind === k} aria-invalid={kindErr && i === 0 ? true : undefined} disabled={busy} onClick={() => set({ license_kind: k, ...(k === LIFETIME_LICENSE ? { license_exp: null } : {}) })}>{k}</button>
              ))}
            </div>
            {kindErr && <p role="alert" className="mt-1 text-sm font-medium text-red-700">{kindErr}</p>}
          </div>
          <DateField id={`${uid}-day`} label={must('วันออกใบขับขี่', lic)} max={today} value={f.license_day ?? ''} disabled={busy} error={show('license_day')} onChange={v => set({ license_day: v || null })} />
          {f.license_kind !== LIFETIME_LICENSE && <DateField id={`${uid}-exp`} label={must('วันหมดอายุ', lic)} value={f.license_exp ?? ''} disabled={busy} error={show('license_exp')} onChange={v => set({ license_exp: v || null })} />}
          {late && !show('license_exp') && <Message tone="warn">{late}</Message>}
        </section>
      ) : null}

      <section className="card space-y-4 p-4 sm:p-5">
        <h2 className="section-title text-lg">การติดต่อ</h2>
        <p className="text-base text-gray-700">ไม่บังคับ แต่ช่วยให้ร้านติดต่อได้ถ้ารถมีปัญหา ถ้าจะเปลี่ยนเบอร์โทรของคุณ แจ้งร้าน</p>
        {text('sos_name', 'ชื่อคนที่ติดต่อได้ยามฉุกเฉิน', { hint: 'เช่น สามี ภรรยา เพื่อน' })}
        {text('sos_phone', 'เบอร์โทรของคนนั้น', { input: { type: 'tel', inputMode: 'tel', maxLength: 24, className: 'input tabular-nums', onBlur: () => { if (touched.sos_phone && !errs.sos_phone) set({ sos_phone: cleanPhone(touched.sos_phone) }) } } })}
        {text('email', 'อีเมลของคุณ', { input: { type: 'email', inputMode: 'email', autoCapitalize: 'none', autoComplete: 'email', spellCheck: false } })}
      </section>

      {msg && <Message tone="err">{msg}</Message>}
      <button type="button" className="btn-primary min-h-[52px] w-full text-base" disabled={busy} onClick={() => void submit()}>{busy ? <Loader2 {...ICON_SM} className="animate-spin" /> : <Send {...ICON_SM} />}{busy ? 'กำลังส่ง' : 'ส่งข้อมูลให้ร้าน'}</button>
    </div>
  )
}

const must = (label: string, on?: boolean) => <>{label}{on && <span className="text-red-700"> *</span>}</>
