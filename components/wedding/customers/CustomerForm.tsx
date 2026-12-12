'use client'
// ฟอร์มเพิ่ม/แก้ไขลูกค้าร้าน b.oncloud (wed_save_customer) — กลไกเดียวกับฟอร์มลูกค้าร้านเช่า
// - เพิ่มใหม่: client_id สร้างครั้งเดียวต่อฟอร์ม ใช้ซ้ำทุกครั้งที่กดบันทึก → เน็ตหลุดแล้วกดใหม่ ระบบไม่สร้างลูกค้าซ้ำ
//   ไม่รู้ผล → ตรวจในฐานข้อมูลก่อนว่ามีลูกค้ารหัสคำขอนี้แล้วหรือยัง (มีแล้ว = บันทึกสำเร็จ) แล้วจึงให้กดซ้ำ
// - แก้ไข: ส่ง updated_at ไปกันเขียนทับข้อมูลที่เครื่องอื่นเพิ่งแก้ ; ไม่รู้ผล → โหลดลูกค้าใหม่มาเทียบก่อน
// - เบอร์ซ้ำไม่ห้าม (พ่อแม่/ญาติติดต่อแทนได้หลายงาน) แต่เตือนให้เห็นว่ามีในระบบแล้ว
//   12/12/2569 เทียบทั้งเบอร์หลักและเบอร์สำรอง (ของที่กรอก × ของลูกค้าในระบบ) — กติกาเดียวกับฟอร์มงาน (customersByPhone)
//   คำเตือนขึ้นใต้ช่องที่ซ้ำจริง (เบอร์หลัก / เบอร์สำรอง) และผูก aria-describedby กับช่องนั้น
// - 12/12/2569 เพิ่มใหม่บันทึกสำเร็จ → ล็อกฟอร์มไว้จนเปลี่ยนหน้า (ไม่ล้างรหัสคำขอ) — กดซ้ำระหว่างรอเปิดหน้าลูกค้าไม่สร้างลูกค้าซ้ำ
// - 12/12/2569 ได้ลูกค้าที่บันทึกไว้จากการกดครั้งก่อนคืนมา แต่ค่าบนจอถูกแก้หลังจากนั้น (เช่น แก้เบอร์หลังเน็ตหลุด)
//   → ไม่ไปหน้าลูกค้าเงียบๆ ด้วยค่าเก่า: ฟอร์มเปลี่ยนเป็นแก้ไขลูกค้าคนนั้น (ค่าบนจอคงไว้) แล้วบอกให้กดบันทึกอีกครั้ง
import { useId, useMemo, useRef, useState, type FormEvent, type ReactNode } from 'react'
import Link from 'next/link'
import { AlertTriangle, CheckCircle2, Info, Loader2, RefreshCw, Save, X, XCircle } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import { ICON_SM, ICON_XS } from '@/components/theme/icons'
import { newUuid } from '@/lib/products'
import { WED_SOURCES, WED_SOURCE_LABELS, parseWedCustomer, type WedCustomer } from '@/lib/wedding'
import { WRITE_TIMEOUT_MS, rpcWithTimeout, serverAnswered, wedCustomerHref, wedErrorText } from '@/components/wedding/money/wedRpc'
import { customersByPhone } from '@/components/wedding/booking-form/search'
import {
  ALREADY_DIFFERENT_MSG, LIMITS, NO_DUP_HITS, buildPayload, dupHitsByField, dupPhoneChecks, emptyFields, fieldsFromCustomer,
  matchesPayload, validateFields,
  type CustomerFieldKey, type CustomerFields, type DupHitsByField, type DupPhoneField,
} from './customerModel'

const UNSURE_MSG = 'ไม่แน่ใจว่าบันทึกแล้วหรือยัง (เน็ตหลุด/เซิร์ฟเวอร์ตอบช้า) — กดบันทึกอีกครั้งได้ ระบบจะไม่สร้างซ้ำ'
const CONFLICT_RE = /ถูกแก้ไขจากเครื่องอื่น/
// 12/12/2569 คำเตือนเบอร์ซ้ำแยกตามช่อง (ขึ้นใต้ช่องที่ซ้ำจริง)
const DUP_LEAD: Record<DupPhoneField, string> = {
  phone: 'เบอร์นี้มีในระบบแล้ว',
  phone2: 'เบอร์สำรองนี้มีในระบบแล้ว',
}

export default function CustomerForm({
  mode,
  initial = null,
  onSaved,
  onCancel,
}: {
  mode: 'new' | 'edit'
  initial?: WedCustomer | null
  /** บันทึกสำเร็จ (already_saved = ข้อมูลนี้ถูกบันทึกไว้ก่อนแล้วจากการกดครั้งก่อน) */
  onSaved: (c: WedCustomer, info: { already_saved: boolean }) => void
  onCancel?: () => void
}) {
  const supabase = useMemo(() => createClient(), [])
  const uid = useId()
  const [f, setF] = useState<CustomerFields>(() => (initial ? fieldsFromCustomer(initial) : emptyFields()))
  const [baseUpdatedAt, setBaseUpdatedAt] = useState(initial?.updated_at ?? '')
  const [tried, setTried] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [conflict, setConflict] = useState(false)
  const [info, setInfo] = useState('')
  const [warn, setWarn] = useState('')
  // 12/12/2569 แยกตามช่อง (เดิมรวมเป็นรายการเดียวใต้เบอร์หลัก — ซ้ำที่เบอร์สำรองก็ขึ้นว่าเบอร์หลักซ้ำ)
  const [dups, setDups] = useState<DupHitsByField>(NO_DUP_HITS)
  // 12/12/2569 เพิ่มใหม่: ลูกค้าที่ถูกบันทึกไว้แล้วจากการกดครั้งก่อน (ค่าไม่ตรงกับบนจอ) → บันทึกครั้งถัดไป = แก้ไขลูกค้าคนนี้
  const [adopted, setAdopted] = useState<WedCustomer | null>(null)
  // 12/12/2569 เพิ่มใหม่บันทึกสำเร็จแล้ว (รอเปิดหน้าลูกค้า) → ล็อกฟอร์ม
  const [done, setDone] = useState<WedCustomer | null>(null)
  const busyRef = useRef(false)
  const doneRef = useRef(false)
  const adoptedRef = useRef<WedCustomer | null>(null)
  const clientIdRef = useRef('')
  const dupReqRef = useRef(0)
  // ค่าบนจอล่าสุด (ผลตรวจเบอร์ซ้ำที่มาช้า เทียบกับค่านี้)
  const fRef = useRef(f)
  fRef.current = f

  const errors = validateFields(f)
  const shownErrors = tried ? errors : {}
  // ลูกค้าที่กำลังแก้: แก้ไข = ลูกค้าที่เปิดมา · เพิ่มใหม่ที่ได้ลูกค้าจากการกดครั้งก่อน = ลูกค้าคนนั้น
  const target = mode === 'edit' ? initial : adopted

  // เปลี่ยนค่า → ล้างข้อความผลการบันทึกเดิม
  function set<K extends CustomerFieldKey>(key: K, value: CustomerFields[K]) {
    if (busyRef.current || doneRef.current) return
    setF(prev => ({ ...prev, [key]: value }))
    setInfo('')
    if (!conflict) setError('')
  }

  // ตรวจเบอร์ซ้ำ (เตือนเท่านั้น) — หลังออกจากช่องเบอร์หลัก/เบอร์สำรอง
  //   12/12/2569 เทียบทั้งเบอร์หลักและเบอร์สำรองของลูกค้าในระบบ (customersByPhone) กับทั้ง 2 เบอร์ที่กรอก
  //   ผลแยกตามช่องที่กรอก → คำเตือนขึ้นใต้ช่องที่ซ้ำจริง
  async function checkDuplicatePhone() {
    const checks = dupPhoneChecks(f, mode === 'edit' ? initial : null)
    const req = ++dupReqRef.current
    if (checks.length === 0) {
      setDups(NO_DUP_HITS)
      return
    }
    try {
      const lists = await Promise.all(checks.map(c => customersByPhone(supabase, c.digits, 5)))
      if (req !== dupReqRef.current) return
      // ช่องที่ถูกแก้ระหว่างรอผล → ไม่เตือนจากค่าเก่า (อีกช่องยังเตือนได้)
      setDups(dupHitsByField(checks, lists, [initial?.id, adoptedRef.current?.id], fRef.current))
    } catch {
      // ตรวจไม่ได้ (เน็ตหลุด) — ไม่เป็นไร แค่ไม่เตือน
    }
  }

  // แก้เบอร์ในช่องไหน → ล้างคำเตือนของช่องนั้น (คำเตือนของอีกช่องคงไว้) — ออกจากช่องแล้วตรวจใหม่
  function clearDup(field: DupPhoneField) {
    setDups(prev => (prev[field].length > 0 ? { ...prev, [field]: [] } : prev))
  }

  // คำเตือนเบอร์ซ้ำใต้ช่อง (เตือนเท่านั้น บันทึกได้)
  const dupId = (field: DupPhoneField) => `${uid}-${field}-dups`
  function dupWarning(field: DupPhoneField) {
    const hits = dups[field]
    if (hits.length === 0) return null
    return (
      <div id={dupId(field)} className="alert-warn mt-2" role="status">
        <Info {...ICON_SM} />
        <div className="min-w-0">
          <p>{DUP_LEAD[field]} (เป็นเบอร์หลักหรือเบอร์สำรองของลูกค้าด้านล่าง — บันทึกซ้ำได้ถ้าเป็นคนละคน):</p>
          <ul className="mt-1 space-y-0.5">
            {hits.map(d => (
              <li key={d.id}>
                <Link href={wedCustomerHref(d.id)} className="font-medium text-brand-700 underline underline-offset-4 break-words">
                  {d.name || 'ลูกค้า'}
                </Link>
              </li>
            ))}
          </ul>
        </div>
      </div>
    )
  }

  // โหลดข้อมูลล่าสุดของลูกค้า (ใช้ตอนชนกับเครื่องอื่น / ไม่รู้ผลการแก้ไข)
  async function fetchLatest(id: string): Promise<WedCustomer | null> {
    const res = await rpcWithTimeout(supabase, 'wed_get_customer', { p_id: id })
    if (res.error) return null
    return parseWedCustomer(res.data)
  }

  // บันทึกสำเร็จ → แจ้งหน้าแม่ ; เพิ่มใหม่ = ล็อกฟอร์มไว้ (ไม่ล้างรหัสคำขอ — กดซ้ำได้ลูกค้าคนเดิมคืน ไม่สร้างซ้ำ)
  function finish(c: WedCustomer, info: { already_saved: boolean }) {
    if (mode === 'new') {
      doneRef.current = true
      setDone(c)
    }
    onSaved(c, info)
  }

  // ได้ลูกค้าจากการกดครั้งก่อน แต่ค่าไม่ตรงกับบนจอ → เปลี่ยนเป็นแก้ไขลูกค้าคนนั้น (ค่าบนจอคงไว้) ให้กดบันทึกอีกครั้ง
  function adopt(c: WedCustomer) {
    adoptedRef.current = c
    setAdopted(c)
    setBaseUpdatedAt(c.updated_at ?? '')
    setConflict(false)
    setError('')
    setWarn(ALREADY_DIFFERENT_MSG)
  }

  async function reloadLatest() {
    if (!target || busyRef.current) return
    busyRef.current = true
    setBusy(true)
    const latest = await fetchLatest(target.id)
    busyRef.current = false
    setBusy(false)
    if (!latest) {
      setError('โหลดข้อมูลล่าสุดไม่สำเร็จ — ตรวจสอบอินเทอร์เน็ตแล้วลองใหม่')
      return
    }
    setF(fieldsFromCustomer(latest))
    setBaseUpdatedAt(latest.updated_at ?? '')
    setConflict(false)
    setError('')
    setWarn('')
    setTried(false)
    setInfo('โหลดข้อมูลล่าสุดแล้ว — แก้ไขอีกครั้งแล้วกดบันทึก')
  }

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    if (busyRef.current || doneRef.current) return
    setTried(true)
    if (Object.keys(errors).length > 0) {
      setError('กรุณาแก้ช่องที่มีข้อความสีแดงก่อนบันทึก')
      const first = (Object.keys(errors) as CustomerFieldKey[])[0]
      document.getElementById(`${uid}-${first}`)?.focus()
      return
    }
    // เพิ่มใหม่ที่ได้ลูกค้าจากการกดครั้งก่อนแล้ว (adopted) = แก้ไขลูกค้าคนนั้น (ส่ง id + updated_at กันเขียนทับ)
    const editTarget = mode === 'edit' ? initial : adoptedRef.current
    const writeMode: 'new' | 'edit' = editTarget ? 'edit' : 'new'
    if (writeMode === 'new' && !clientIdRef.current) clientIdRef.current = newUuid()
    const payload = buildPayload(f, {
      mode: writeMode,
      clientId: clientIdRef.current,
      id: editTarget?.id,
      updatedAt: baseUpdatedAt || undefined,
    })
    busyRef.current = true
    setBusy(true)
    setError('')
    setInfo('')
    setWarn('')
    try {
      const res = await rpcWithTimeout(supabase, 'wed_save_customer', { p_customer: payload }, WRITE_TIMEOUT_MS)
      if (!res.error) {
        const saved = parseWedCustomer(res.data)
        if (!saved) {
          setError('ระบบตอบกลับไม่ครบ — กดบันทึกอีกครั้งเพื่อตรวจสอบ (ระบบจะไม่สร้างซ้ำ)')
          return
        }
        const already = !!(res.data && typeof res.data === 'object' && (res.data as { already_saved?: unknown }).already_saved === true)
        setBaseUpdatedAt(saved.updated_at ?? '')
        setConflict(false)
        // 12/12/2569 ลูกค้าที่บันทึกไว้จากการกดครั้งก่อน (ค่าตามครั้งนั้น) ไม่ตรงกับค่าบนจอ → ให้กดบันทึกทับ (ไม่ทิ้งค่าที่แก้เงียบๆ)
        if (writeMode === 'new' && already && !matchesPayload(saved, payload)) {
          adopt(saved)
          return
        }
        finish(saved, { already_saved: already })
        return
      }
      if (!res.timedOut && serverAnswered(res.error)) {
        const msg = wedErrorText(res.error)
        setConflict(CONFLICT_RE.test(msg))
        setError(msg)
        return
      }
      // ===== ไม่รู้ผล (เน็ตหลุด/หมดเวลา) → ตรวจในฐานข้อมูลก่อนให้กดซ้ำ =====
      if (writeMode === 'new') {
        const cid = clientIdRef.current
        const { data, error: qe } = await supabase.from('wed_customers').select('id').eq('client_id', cid).maybeSingle()
        const foundId = !qe && data && typeof (data as { id?: unknown }).id === 'string' ? (data as { id: string }).id : ''
        if (foundId) {
          const latest = await fetchLatest(foundId)
          if (latest) {
            setBaseUpdatedAt(latest.updated_at ?? '')
            if (matchesPayload(latest, payload)) finish(latest, { already_saved: true })
            else adopt(latest)
            return
          }
        }
        setError(UNSURE_MSG)
        return
      }
      if (editTarget) {
        const latest = await fetchLatest(editTarget.id)
        if (latest && matchesPayload(latest, payload)) {
          setBaseUpdatedAt(latest.updated_at ?? '')
          finish(latest, { already_saved: mode === 'edit' })
          return
        }
        if (latest && (latest.updated_at ?? '') !== baseUpdatedAt) {
          // มีคนอื่นแก้หลังจากเราเปิดฟอร์ม (และไม่ใช่ค่าของเรา) → ห้ามเขียนทับเงียบๆ
          setConflict(true)
          setError('ข้อมูลลูกค้านี้ถูกแก้ไขจากเครื่องอื่นระหว่างบันทึก — โหลดข้อมูลล่าสุดก่อน แล้วแก้ไขอีกครั้ง')
          return
        }
        setError(latest ? 'ยังไม่ได้บันทึก (เน็ตหลุด/เซิร์ฟเวอร์ตอบช้า) — กดบันทึกอีกครั้ง' : 'ไม่แน่ใจว่าบันทึกแล้วหรือยัง (เน็ตหลุด) — ตรวจสอบอินเทอร์เน็ตแล้วกดบันทึกอีกครั้ง')
      }
    } catch (err) {
      setError(wedErrorText(err))
    } finally {
      busyRef.current = false
      setBusy(false)
    }
  }

  const fid = (k: CustomerFieldKey) => `${uid}-${k}`
  const errId = (k: CustomerFieldKey) => `${uid}-${k}-err`
  const fieldError = (k: CustomerFieldKey) => shownErrors[k]
    ? <p id={errId(k)} className="mt-1 text-xs font-medium text-red-700">{shownErrors[k]}</p>
    : null
  const describe = (k: CustomerFieldKey, hint?: string) => [shownErrors[k] ? errId(k) : '', hint ?? ''].filter(Boolean).join(' ') || undefined

  // ช่องข้อความบรรทัดเดียว (ใช้ซ้ำหลายช่อง)
  function TextField({ k, label, required, placeholder, max, inputMode, type, autoCapitalize, className, onEdit, onBlur, hint, after }: {
    k: CustomerFieldKey
    label: string
    required?: boolean
    placeholder?: string
    max: number
    inputMode?: 'text' | 'tel' | 'email' | 'url'
    type?: 'text' | 'tel' | 'email'
    autoCapitalize?: 'none' | 'sentences'
    className?: string
    /** หลังเปลี่ยนค่า (เช่น ล้างคำเตือนเบอร์ซ้ำ) */
    onEdit?: () => void
    onBlur?: () => void
    /** id ข้อความใต้ช่องเพิ่มเติม (aria-describedby) เช่น คำเตือนเบอร์ซ้ำ */
    hint?: string
    /** แสดงใต้ช่อง (หลังข้อความผิดพลาด) */
    after?: ReactNode
  }) {
    return (
      <div className={className}>
        <label htmlFor={fid(k)} className="field-label">
          {label}{required && <span className="text-red-700"> *</span>}
        </label>
        <input
          id={fid(k)}
          className={type === 'tel' ? 'input tabular-nums' : 'input'}
          type={type ?? 'text'}
          inputMode={inputMode}
          value={String(f[k])}
          onChange={e => { set(k, e.target.value as CustomerFields[typeof k]); onEdit?.() }}
          onBlur={onBlur}
          maxLength={max}
          autoComplete="off"
          autoCapitalize={autoCapitalize}
          spellCheck={autoCapitalize === 'none' ? false : undefined}
          placeholder={placeholder}
          aria-invalid={!!shownErrors[k]}
          aria-describedby={describe(k, hint)}
          required={required}
        />
        {fieldError(k)}
        {after}
      </div>
    )
  }

  return (
    <form onSubmit={handleSubmit} noValidate className="space-y-4" aria-busy={busy}>
      {/* ===== ผู้ติดต่อ / คู่บ่าวสาว ===== */}
      <section className="card p-4 sm:p-5 space-y-4" aria-labelledby={`${uid}-who`}>
        <div>
          <h2 id={`${uid}-who`} className="section-title">ผู้ติดต่อและคู่บ่าวสาว</h2>
          <p className="field-hint">ชื่อบนเอกสารการจอง (เช่น คุณมิว &amp; คุณเจ) ตั้งได้ที่ตัวงานแต่ละงาน</p>
        </div>
        <div className="grid gap-4 md:grid-cols-2">
          {TextField({ k: 'name', label: 'ชื่อผู้ติดต่อหลัก', required: true, max: LIMITS.name + 20, placeholder: 'เช่น คุณมิว' })}
          {TextField({ k: 'partner_name', label: 'ชื่อคู่ (เจ้าบ่าว/เจ้าสาว)', max: LIMITS.partner_name + 20, placeholder: 'เช่น คุณเจ' })}
        </div>
      </section>

      {/* ===== ช่องทางติดต่อ ===== */}
      <section className="card p-4 sm:p-5 space-y-4" aria-labelledby={`${uid}-contact`}>
        <h2 id={`${uid}-contact`} className="section-title">ช่องทางติดต่อ</h2>
        <div className="grid gap-4 md:grid-cols-2">
          <div>
            <label htmlFor={fid('phone')} className="field-label">เบอร์โทร <span className="text-red-700">*</span></label>
            <input
              id={fid('phone')}
              className="input tabular-nums"
              type="tel"
              inputMode="tel"
              value={f.phone}
              onChange={e => { set('phone', e.target.value); clearDup('phone') }}
              onBlur={() => void checkDuplicatePhone()}
              maxLength={24}
              autoComplete="off"
              placeholder="เช่น 0812345678"
              aria-invalid={!!shownErrors.phone}
              aria-describedby={describe('phone', dups.phone.length > 0 ? dupId('phone') : undefined)}
              required
            />
            {fieldError('phone')}
            {dupWarning('phone')}
          </div>
          {TextField({
            k: 'phone2', label: 'เบอร์โทรสำรอง', max: 24, type: 'tel', inputMode: 'tel',
            onEdit: () => clearDup('phone2'), onBlur: () => void checkDuplicatePhone(),
            hint: dups.phone2.length > 0 ? dupId('phone2') : undefined,
            after: dupWarning('phone2'),
          })}
          {TextField({ k: 'line_id', label: 'LINE ID', max: LIMITS.line_id + 10, autoCapitalize: 'none' })}
          {TextField({ k: 'instagram', label: 'Instagram', max: LIMITS.instagram + 10, autoCapitalize: 'none', placeholder: 'ชื่อบัญชี หรือลิงก์โปรไฟล์' })}
          {TextField({ k: 'facebook', label: 'Facebook', max: LIMITS.facebook + 10, autoCapitalize: 'none', placeholder: 'ชื่อเพจ/บัญชี หรือลิงก์' })}
          {TextField({ k: 'email', label: 'อีเมล', max: LIMITS.email + 10, type: 'email', inputMode: 'email', autoCapitalize: 'none' })}
          <div className="md:col-span-2">
            <label htmlFor={fid('address')} className="field-label">ที่อยู่ (สำหรับออกเอกสาร)</label>
            <textarea
              id={fid('address')}
              className="input"
              rows={3}
              value={f.address}
              onChange={e => set('address', e.target.value)}
              maxLength={LIMITS.address + 20}
              aria-invalid={!!shownErrors.address}
              aria-describedby={describe('address')}
            />
            {fieldError('address')}
          </div>
        </div>
      </section>

      {/* ===== ช่องทางที่รู้จักร้าน + หมายเหตุ ===== */}
      <section className="card p-4 sm:p-5 space-y-4" aria-labelledby={`${uid}-other`}>
        <h2 id={`${uid}-other`} className="section-title">อื่นๆ</h2>
        <fieldset>
          <legend className="field-label">ลูกค้ารู้จักร้าน / ติดต่อมาทาง</legend>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {WED_SOURCES.map(s => (
              <button
                key={s}
                type="button"
                className="choice"
                aria-pressed={f.source === s}
                onClick={() => set('source', s)}
              >
                {WED_SOURCE_LABELS[s]}
              </button>
            ))}
          </div>
          <p className="field-hint mt-1.5">ใช้ดูในรายงานว่าลูกค้ามาจากช่องทางไหนมากที่สุด</p>
        </fieldset>
        <div>
          <label htmlFor={fid('note')} className="field-label">หมายเหตุ (เห็นเฉพาะทีมงาน)</label>
          <textarea
            id={fid('note')}
            className="input"
            rows={3}
            value={f.note}
            onChange={e => set('note', e.target.value)}
            maxLength={LIMITS.note + 20}
            placeholder="เช่น ชอบโทนภาพแบบไหน ข้อควรระวัง ใครเป็นคนตัดสินใจ"
            aria-invalid={!!shownErrors.note}
            aria-describedby={describe('note')}
          />
          {fieldError('note')}
        </div>
      </section>

      {/* ===== ผล + ปุ่ม ===== */}
      <div aria-live="polite" className="space-y-2">
        {error && (
          <div role="alert" className={conflict ? 'alert-warn' : 'alert-err'}>
            {conflict ? <AlertTriangle {...ICON_SM} /> : <XCircle {...ICON_SM} />}
            <div className="min-w-0 space-y-2">
              <p className="break-words">{error}</p>
              {conflict && target && (
                <button type="button" onClick={() => void reloadLatest()} disabled={busy} className="btn-secondary px-4 text-sm">
                  <RefreshCw {...ICON_SM} />
                  โหลดข้อมูลล่าสุด (ค่าที่แก้ไว้จะหาย)
                </button>
              )}
            </div>
          </div>
        )}
        {warn && (
          <div role="alert" className="alert-warn">
            <AlertTriangle {...ICON_SM} />
            <p className="min-w-0 break-words">{warn}</p>
          </div>
        )}
        {info && (
          <p className="alert-ok"><CheckCircle2 {...ICON_SM} /><span className="min-w-0">{info}</span></p>
        )}
        {/* 12/12/2569 เพิ่มใหม่บันทึกแล้ว: ฟอร์มล็อกไว้ระหว่างเปิดหน้าลูกค้า (ลิงก์สำรองถ้าหน้าไม่เปลี่ยน) */}
        {done && (
          <p className="alert-ok">
            <CheckCircle2 {...ICON_SM} />
            <span className="min-w-0">
              บันทึกลูกค้าแล้ว — กำลังเปิดหน้าลูกค้า{' '}
              <Link href={wedCustomerHref(done.id)} className="font-medium underline underline-offset-4">เปิดหน้าลูกค้า</Link>
            </span>
          </p>
        )}
      </div>

      <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        {onCancel && (
          <button type="button" onClick={onCancel} disabled={busy} className="btn-secondary w-full sm:w-auto px-5">
            <X {...ICON_XS} />
            ยกเลิก
          </button>
        )}
        <button type="submit" disabled={busy || !!done} className="btn-primary w-full sm:w-auto px-6">
          {busy ? <Loader2 {...ICON_SM} className="animate-spin" /> : done ? <CheckCircle2 {...ICON_SM} /> : <Save {...ICON_SM} />}
          {busy ? 'กำลังบันทึก...' : done ? 'บันทึกแล้ว' : mode === 'new' && !adopted ? 'บันทึกลูกค้าใหม่' : 'บันทึกการแก้ไข'}
        </button>
      </div>
    </form>
  )
}
