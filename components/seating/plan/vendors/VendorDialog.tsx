'use client'
// ===== แท็บวางแผนงาน › เวนเดอร์: หน้าต่างเพิ่ม/แก้ไขเวนเดอร์ =====
// สร้างใหม่ = client_id เดิมจนบันทึกสำเร็จ (กดซ้ำ/เน็ตหลุดไม่สร้างซ้ำ) ; แก้ไข = ส่งเฉพาะช่องที่เปลี่ยน + updated_at ตอนเปิด
// เครื่องอื่นแก้ไปก่อน → ฐานข้อมูลปฏิเสธ (runner โหลดใหม่ให้แล้ว) → เตือน + ปุ่ม "โหลดข้อมูลล่าสุด" (ปิดหน้าต่าง)
// ราคาที่เสนอ: แสดงและส่งเฉพาะผู้มีสิทธิ์ยอดเงิน (กติกาเดียวกับยอดเงินในแท็บจัดการซอง)
import { useMemo, useRef, useState, type InputHTMLAttributes, type ReactNode } from 'react'
import { RefreshCw, Save, Store } from 'lucide-react'
import DialogShell, { DialogMessage } from '@/components/rental/booking/DialogShell'
import { ICON, ICON_SM } from '@/components/theme/icons'
import { newUuid } from '@/lib/products'
import {
  PLAN_NO_MONEY_MSG, PLAN_TEXT_MAX, PLAN_VENDOR_STATUSES, PLAN_VENDOR_STATUS_LABEL, planAlreadySavedMsg, planCategoryOptions, planMoney,
  type PlanBundle, type PlanRunner, type PlanVendor, type PlanVendorInput,
} from '../contract'
import { validateVendorDraft, vendorDraftFrom, vendorPatch, type VendorDraft, type VendorErrors, type VendorField } from './vendorUi'

export interface VendorDialogProps {
  eventId: string
  data: PlanBundle
  locked: boolean
  run: PlanRunner
  /** null = เพิ่มใหม่ */
  vendor: PlanVendor | null
  /** ค่าเริ่มต้นตอนเพิ่มใหม่ (เช่น หมวดที่กรองอยู่) */
  defaults?: Partial<VendorDraft>
  onClose: () => void
  onSaved: (text: string) => void
}

type Msg = { tone: 'err' | 'warn' | 'info'; text: string } | null

export default function VendorDialog({ eventId, data, locked, run, vendor, defaults, onClose, onSaved }: VendorDialogProps) {
  const canMoney = data.access.can_money
  const [draft, setDraft] = useState<VendorDraft>(() => vendorDraftFrom(vendor, defaults))
  const [errors, setErrors] = useState<VendorErrors>({})
  const [msg, setMsg] = useState<Msg>(null)
  const [conflict, setConflict] = useState(false)
  const [busy, setBusy] = useState(false)
  const busyRef = useRef(false)
  const clientId = useRef(newUuid())
  /** เพิ่มใหม่แล้วได้ "บันทึกไว้แล้วจากครั้งก่อน" แต่ข้อมูลต่างจากที่กรอก → แก้ไขแถวนั้นแทน (ไม่ทิ้งค่าที่แก้เงียบๆ) */
  const [existing, setExisting] = useState<PlanVendor | null>(null)
  const base = vendor ?? existing
  const categories = useMemo(() => planCategoryOptions(data.categories, vendor?.category_id ?? null), [data.categories, vendor])

  function set<K extends VendorField>(k: K, v: VendorDraft[K]) {
    setDraft(d => ({ ...d, [k]: v }))
    if (errors[k]) setErrors(e => ({ ...e, [k]: undefined }))
  }

  async function save() {
    if (busyRef.current || locked || conflict) return
    const { values, errors: errs } = validateVendorDraft(draft, canMoney)
    setErrors(errs)
    if (Object.values(errs).some(Boolean)) {
      setMsg({ tone: 'err', text: 'กรุณาแก้ช่องที่มีข้อความสีแดง' })
      return
    }
    const patch = vendorPatch(base, values)
    if (base && Object.keys(patch).length === 0) {
      if (existing && !vendor) onSaved(`บันทึกเวนเดอร์ "${existing.name}" แล้ว`)
      else onClose()
      return
    }
    const p: PlanVendorInput = base
      ? { id: base.id, updated_at: base.updated_at, ...patch }
      : { client_id: clientId.current, ...patch }
    busyRef.current = true
    setBusy(true)
    setMsg(null)
    try {
      const res = await run('wplan_save_vendor', { p_event_id: eventId, p })
      if (res.ok) {
        if (!base && res.data.already_saved && Object.keys(vendorPatch(res.data.row, values)).length > 0) {
          setExisting(res.data.row)
          setMsg({ tone: 'warn', text: planAlreadySavedMsg(canMoney && res.data.row.price !== null ? `ราคา ${planMoney(res.data.row.price)}` : null) })
          return
        }
        onSaved(base ? `บันทึกเวนเดอร์ "${res.data.row.name}" แล้ว` : `เพิ่มเวนเดอร์ "${res.data.row.name}" แล้ว`)
        return
      }
      if (res.conflict) {
        setConflict(true)
        setMsg({ tone: 'warn', text: res.error })
      } else {
        setMsg({ tone: res.answered ? 'err' : 'warn', text: res.error })
      }
    } finally {
      busyRef.current = false
      setBusy(false)
    }
  }

  const field = (k: VendorField, label: string, input: ReactNode, hint?: string) => (
    <div className="min-w-0">
      <label className="field-label" htmlFor={`plan-vendor-${k}`}>{label}</label>
      {input}
      {errors[k] ? <p className="mt-1 text-xs text-red-700" role="alert">{errors[k]}</p> : hint ? <p className="field-hint">{hint}</p> : null}
    </div>
  )
  const text = (k: VendorField, max: number, extra: Partial<InputHTMLAttributes<HTMLInputElement>> = {}) => (
    <input
      id={`plan-vendor-${k}`}
      className="input"
      value={draft[k]}
      maxLength={max}
      aria-invalid={errors[k] ? true : undefined}
      disabled={locked || busy}
      onChange={e => set(k, e.target.value as VendorDraft[typeof k])}
      {...extra}
    />
  )

  return (
    <DialogShell
      title={base ? 'แก้ไขเวนเดอร์' : 'เพิ่มเวนเดอร์'}
      subtitle={base ? base.name : 'ร้าน/ทีมที่ติดต่อไว้สำหรับงานนี้'}
      icon={<Store {...ICON} />}
      busy={busy}
      wide
      onClose={onClose}
      footer={
        <>
          {msg && <DialogMessage tone={msg.tone} text={msg.text} />}
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <button type="button" className="btn-secondary" onClick={onClose} disabled={busy}>
              {conflict ? 'ปิด' : 'ยกเลิก'}
            </button>
            {conflict ? (
              <button type="button" className="btn-primary" onClick={onClose}>
                <RefreshCw {...ICON_SM} />
                โหลดข้อมูลล่าสุด
              </button>
            ) : (
              <button type="button" className="btn-primary" onClick={() => void save()} disabled={busy || locked}>
                <Save {...ICON_SM} />
                {busy ? 'กำลังบันทึก...' : 'บันทึก'}
              </button>
            )}
          </div>
        </>
      }
    >
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        {field('name', 'ชื่อเวนเดอร์ *', text('name', PLAN_TEXT_MAX.vendorName, { autoComplete: 'off', placeholder: 'เช่น ร้านดอกไม้สมมุติ' }))}
        {field('category_id', 'หมวด', (
          <select
            id="plan-vendor-category_id"
            className="input"
            value={draft.category_id}
            disabled={locked || busy}
            onChange={e => set('category_id', e.target.value)}
          >
            <option value="">ไม่ระบุหมวด</option>
            {categories.map(c => <option key={c.id} value={c.id}>{c.name}{c.hidden ? ' (ซ่อน)' : ''}</option>)}
          </select>
        ), data.categories.length === 0 ? 'ยังไม่มีหมวด — เพิ่มได้ที่ปุ่ม "จัดการหมวด"' : undefined)}
      </div>

      <fieldset className="space-y-1.5">
        <legend className="field-label">สถานะ</legend>
        <div className="flex flex-wrap gap-1.5">
          {PLAN_VENDOR_STATUSES.map(s => (
            <button
              key={s}
              type="button"
              className="chip-toggle lift-hover lift-seg min-h-[44px]"
              aria-pressed={draft.status === s}
              disabled={locked || busy}
              onClick={() => set('status', s)}
            >
              {PLAN_VENDOR_STATUS_LABEL[s]}
            </button>
          ))}
        </div>
      </fieldset>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        {field('contact_name', 'ผู้ติดต่อ', text('contact_name', PLAN_TEXT_MAX.contactName, { autoComplete: 'off' }))}
        {field('phone', 'เบอร์โทร', text('phone', 30, { type: 'tel', inputMode: 'tel', autoComplete: 'off', placeholder: '08x-xxx-xxxx' }))}
        {field('line_id', 'LINE', text('line_id', PLAN_TEXT_MAX.lineId, { autoComplete: 'off', placeholder: 'ไอดีไลน์ หรือ @ร้าน' }))}
        {field('website', 'เว็บไซต์ / เพจ', text('website', PLAN_TEXT_MAX.website, {
          inputMode: 'url', autoComplete: 'off', placeholder: 'เช่น www.example.com',
        }), 'ไม่ต้องพิมพ์ https:// ระบบเติมให้')}
        {field('capacity', 'รับแขกได้ (คน)', text('capacity', 7, { inputMode: 'numeric', autoComplete: 'off' }))}
        {canMoney
          ? field('price', 'ราคาที่เสนอ (บาท)', text('price', 20, { inputMode: 'decimal', autoComplete: 'off', placeholder: 'เช่น 45,000' }))
          : (
            <div className="min-w-0">
              <p className="field-label">ราคาที่เสนอ</p>
              <p className="alert-info">{PLAN_NO_MONEY_MSG}</p>
            </div>
          )}
      </div>

      {field('address', 'ที่อยู่', (
        <textarea
          id="plan-vendor-address"
          className="input min-h-[72px]"
          rows={2}
          value={draft.address}
          maxLength={PLAN_TEXT_MAX.address}
          aria-invalid={errors.address ? true : undefined}
          disabled={locked || busy}
          onChange={e => set('address', e.target.value)}
        />
      ))}
      {field('note', 'หมายเหตุ', (
        <textarea
          id="plan-vendor-note"
          className="input min-h-[88px]"
          rows={3}
          value={draft.note}
          maxLength={PLAN_TEXT_MAX.vendorNote}
          aria-invalid={errors.note ? true : undefined}
          disabled={locked || busy}
          onChange={e => set('note', e.target.value)}
        />
      ))}
    </DialogShell>
  )
}
