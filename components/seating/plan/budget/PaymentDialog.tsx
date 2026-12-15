'use client'
// ===== แท็บ "วางแผนงาน" › รายการจ่ายเงิน: เพิ่ม / แก้ไข (เฉพาะผู้มีสิทธิ์ยอดเงิน — เซิร์ฟเวอร์ตรวจซ้ำ) =====
// - เพิ่มใหม่: client_id สุ่มครั้งเดียว ส่งเดิมทุกครั้งที่ลองซ้ำจนสำเร็จ (กดซ้ำ/เน็ตหลุด ไม่เกิดรายการซ้ำ)
//   ลองซ้ำแล้วได้ "บันทึกไว้แล้ว" แต่ข้อมูลต่างจากที่กรอก (แก้ยอดหลังเน็ตหลุด) = เตือน + กลายเป็นแก้ไขรายการเดิม (ไม่ทิ้งค่าที่แก้เงียบๆ)
// - แก้ไข: ส่งเฉพาะช่องที่เปลี่ยน + updated_at ที่โหลดมา (เครื่องอื่นแก้ก่อน = เตือน + โหลดใหม่ ไม่ทับเงียบๆ)
// - รูปสลิป/ใบเสร็จ: บันทึกรายการก่อน → อัปโหลดรูป (ถังส่วนตัว) → wplan_set_payment_file ;
//   รูปไม่สำเร็จ = รายการยังอยู่ (แจ้ง "แนบใหม่จากเมนูของรายการ")
// - จ่ายแล้ว: วันที่จ่ายเริ่มที่วันนี้ เลือกย้อนหลังได้ ห้ามเกินวันนี้ ; วิธีจ่ายไม่บังคับ
import { useMemo, useRef, useState } from 'react'
import clsx from 'clsx'
import { ImagePlus, Loader2, Receipt, Save } from 'lucide-react'
import DialogShell from '@/components/rental/booking/DialogShell'
import { ICON_SM } from '@/components/theme/icons'
import { createClient } from '@/lib/supabase/client'
import { newUuid } from '@/lib/products'
import { formatThaiDate } from '@/lib/format'
import {
  PLAN_PAY_METHODS, PLAN_PAY_METHOD_LABEL, PLAN_PROOF_SLOT_LABEL, PLAN_TEXT_MAX, planAlreadySavedMsg, planCategoryOptions, planIsDayKey, planMoney,
  planTodayKey,
  type PlanBundle, type PlanEventInfo, type PlanPayMethod, type PlanPayment, type PlanPaymentInput, type PlanProofSlot, type PlanRunner,
  type PlanToast,
} from '../contract'
import { PLAN_FILE_ACCEPT, PLAN_FILE_TYPE_MSG, planProofTypeOk, signPlanProofs, uploadPlanProof } from '../storage'
import { DialogError, MoneyField, SwitchRow, dialogErr, type DialogErr } from './budgetBits'
import { cleanText, moneyInputText, readPlanMoney, vendorChoices } from './budgetUi'
import { useSignedPlanProofs } from './useSignedProofs'

export const PROOF_FAIL_MSG = 'บันทึกรายการแล้ว แต่แนบรูปไม่สำเร็จ — แนบใหม่จากเมนูของรายการ'

export interface PaymentForm {
  title: string
  vendorId: string
  categoryId: string
  amount: string
  dueDate: string
  paid: boolean
  paidDate: string
  method: PlanPayMethod | null
  note: string
}

export function paymentFormOf(p: PlanPayment | null, today: string): PaymentForm {
  if (!p) {
    return { title: '', vendorId: '', categoryId: '', amount: '', dueDate: '', paid: false, paidDate: today, method: null, note: '' }
  }
  return {
    title: p.title,
    vendorId: p.vendor_id ?? '',
    categoryId: p.category_id ?? '',
    amount: moneyInputText(p.amount),
    dueDate: p.due_date ?? '',
    paid: p.paid,
    paidDate: p.paid_date ?? today,
    method: p.paid_method,
    note: p.note ?? '',
  }
}

/**
 * ฟอร์ม → ข้อมูลที่จะส่ง (สร้างใหม่ = ทุกช่อง ; แก้ไข = เฉพาะช่องที่เปลี่ยน) หรือข้อผิดพลาดข้อแรก
 * ไม่มีอะไรเปลี่ยน (แก้ไข) → patch = null
 */
export function paymentPatch(
  form: PaymentForm,
  orig: PlanPayment | null,
  today: string,
): { error: string } | { patch: Omit<PlanPaymentInput, 'client_id' | 'id' | 'updated_at'> | null } {
  const title = form.title.trim()
  if (!title) return { error: 'กรุณาใส่ชื่อรายการ' }
  if (title.length > PLAN_TEXT_MAX.paymentTitle) return { error: `ชื่อรายการยาวได้ไม่เกิน ${PLAN_TEXT_MAX.paymentTitle} ตัวอักษร` }
  const a = readPlanMoney(form.amount, { label: 'ยอดเงิน', zero: 'deny' })
  if (a.error) return { error: a.error }
  if (a.value === null) return { error: 'กรุณาใส่ยอดเงิน' }
  const due = form.dueDate.trim()
  if (due && !planIsDayKey(due)) return { error: 'วันครบกำหนดไม่ถูกต้อง' }
  const note = cleanText(form.note)
  if (note && note.length > PLAN_TEXT_MAX.paymentNote) return { error: `หมายเหตุยาวได้ไม่เกิน ${PLAN_TEXT_MAX.paymentNote} ตัวอักษร` }
  let paidDate: string | null = null
  if (form.paid) {
    paidDate = form.paidDate.trim() || today
    if (!planIsDayKey(paidDate)) return { error: 'วันที่จ่ายไม่ถูกต้อง' }
    if (paidDate > today) return { error: 'วันที่จ่ายต้องไม่เลยวันนี้' }
  }
  const vendorId = form.vendorId || null
  const categoryId = form.categoryId || null
  const method = form.paid ? form.method : null

  if (!orig) {
    const patch: Omit<PlanPaymentInput, 'client_id' | 'id' | 'updated_at'> = {
      title, vendor_id: vendorId, category_id: categoryId, amount: a.value, due_date: due || null, note, paid: form.paid,
    }
    if (form.paid) {
      patch.paid_date = paidDate
      patch.paid_method = method
    }
    return { patch }
  }

  const patch: Omit<PlanPaymentInput, 'client_id' | 'id' | 'updated_at'> = {}
  if (title !== orig.title) patch.title = title
  if (vendorId !== orig.vendor_id) patch.vendor_id = vendorId
  if (categoryId !== orig.category_id) patch.category_id = categoryId
  if (a.value !== orig.amount) patch.amount = a.value
  if ((due || null) !== orig.due_date) patch.due_date = due || null
  if (note !== orig.note) patch.note = note
  if (form.paid !== orig.paid) {
    patch.paid = form.paid
    if (form.paid) {
      patch.paid_date = paidDate
      patch.paid_method = method
    }
  } else if (form.paid && (paidDate !== orig.paid_date || method !== orig.paid_method)) {
    patch.paid = true
    if (paidDate !== orig.paid_date) patch.paid_date = paidDate
    if (method !== orig.paid_method) patch.paid_method = method
  }
  return { patch: Object.keys(patch).length > 0 ? patch : null }
}

type Files = Partial<Record<PlanProofSlot, File>>
const SLOTS: readonly PlanProofSlot[] = ['slip', 'receipt']

export default function PaymentDialog({
  event, data, payment, locked, run, notify, onClose,
}: {
  event: PlanEventInfo
  data: PlanBundle
  /** null = เพิ่มรายการใหม่ */
  payment: PlanPayment | null
  locked: boolean
  run: PlanRunner
  notify: (t: PlanToast) => void
  onClose: () => void
}) {
  const sb = useMemo(() => createClient(), [])
  const today = planIsDayKey(data.today) ? data.today : planTodayKey()
  const [form, setForm] = useState<PaymentForm>(() => paymentFormOf(payment, today))
  const [catTouched, setCatTouched] = useState(payment !== null)
  const [files, setFiles] = useState<Files>({})
  const [busy, setBusy] = useState<string | null>(null)
  const [err, setErr] = useState<DialogErr | null>(null)
  const busyRef = useRef(false)
  const clientId = useRef<string | null>(null)
  /** เพิ่มรายการสำเร็จแล้วแต่รูปยังไม่ครบ → กดอีกครั้งแนบรูปต่อ (ไม่สร้างรายการซ้ำ) */
  const savedRow = useRef<PlanPayment | null>(null)
  /**
   * เพิ่มใหม่แล้วเซิร์ฟเวอร์ตอบ "บันทึกไว้แล้วจากครั้งก่อน" แต่ข้อมูลต่างจากที่กรอกตอนนี้ (เช่นแก้ยอดหลังเน็ตหลุด)
   * → หน้าต่างกลายเป็นแก้ไขแถวนั้น (ส่ง id + updated_at + ช่องที่ต่าง) — ไม่ทิ้งค่าที่แก้เงียบๆ
   */
  const [existing, setExisting] = useState<PlanPayment | null>(null)
  const base = payment ?? existing

  const { booked, others } = vendorChoices(data.vendors, form.vendorId || null)
  const categories = planCategoryOptions(data.categories, form.categoryId || null)
  const ro = locked || !data.access.can_money

  // รูปเดิมของรายการ (แก้ไข) — ลิงก์ชั่วคราว ขอใหม่ให้เองก่อนหมดอายุตราบที่หน้าต่างเปิดอยู่ (ระหว่างรอใช้ลิงก์เดิมต่อ)
  const slipPath = payment?.slip_path ?? null
  const receiptPath = payment?.receipt_path ?? null
  const { proofs } = useSignedPlanProofs(paths => signPlanProofs(sb, paths), [slipPath, receiptPath])

  function set<K extends keyof PaymentForm>(k: K, v: PaymentForm[K]) {
    setForm(f => ({ ...f, [k]: v }))
    setErr(null)
  }

  function pickVendor(id: string) {
    setForm(f => {
      const next = { ...f, vendorId: id }
      if (!catTouched && id) {
        const v = data.vendors.find(x => x.id === id)
        if (v?.category_id && categories.some(c => c.id === v.category_id)) next.categoryId = v.category_id
      }
      return next
    })
    setErr(null)
  }

  function pickFile(slot: PlanProofSlot, f: File | null) {
    if (f && !planProofTypeOk(f)) { setErr({ text: PLAN_FILE_TYPE_MSG, warn: false, conflict: false }); return }
    setFiles(cur => {
      const next = { ...cur }
      if (f) next[slot] = f
      else delete next[slot]
      return next
    })
    setErr(null)
  }

  async function attachAll(row: PlanPayment): Promise<{ ok: boolean; row: PlanPayment; text?: string }> {
    let cur = row
    for (const slot of SLOTS) {
      const f = files[slot]
      if (!f) continue
      setBusy(`upload:${slot}`)
      let path: string
      try {
        path = await uploadPlanProof(sb, event.id, f)
      } catch (e) {
        return { ok: false, row: cur, text: e instanceof Error ? e.message : PROOF_FAIL_MSG }
      }
      const res = await run('wplan_set_payment_file', { p_id: cur.id, p_slot: slot, p_path: path, p_updated_at: cur.updated_at })
      if (!res.ok) return { ok: false, row: cur, text: res.error }
      cur = res.data.row
      setFiles(x => {
        const next = { ...x }
        delete next[slot]
        return next
      })
    }
    return { ok: true, row: cur }
  }

  async function save() {
    if (busyRef.current || ro) return
    const out = paymentPatch(form, base, today)
    if ('error' in out) { setErr({ text: out.error, warn: false, conflict: false }); return }
    busyRef.current = true
    setBusy('save')
    setErr(null)
    try {
      let row: PlanPayment | null = savedRow.current
      if (!row) {
        if (base) {
          if (out.patch) {
            const res = await run('wplan_save_payment', { p_event_id: event.id, p: { id: base.id, updated_at: base.updated_at, ...out.patch } })
            if (!res.ok) { setErr(dialogErr(res)); return }
            row = res.data.row
          } else {
            row = base
          }
        } else {
          if (!clientId.current) clientId.current = newUuid()
          const res = await run('wplan_save_payment', { p_event_id: event.id, p: { client_id: clientId.current, ...(out.patch ?? {}) } })
          if (!res.ok) { setErr(dialogErr(res)); return }
          row = res.data.row
          if (res.data.already_saved) {
            const diff = paymentPatch(form, row, today)
            if (!('error' in diff) && diff.patch) {
              setExisting(row)
              setErr({ text: planAlreadySavedMsg(`ยอด ${planMoney(row.amount)}`), warn: true, conflict: false })
              return
            }
          }
        }
        savedRow.current = row
      }
      if (Object.keys(files).length > 0) {
        const r = await attachAll(row)
        savedRow.current = r.row
        if (!r.ok) {
          notify({ ok: false, text: `${PROOF_FAIL_MSG}${r.text ? ` (${r.text})` : ''}` })
          onClose()
          return
        }
      }
      notify({ ok: true, text: base ? `บันทึก "${row.title}" แล้ว` : `เพิ่ม "${row.title}" ${planMoney(row.amount)} แล้ว` })
      onClose()
    } finally {
      busyRef.current = false
      setBusy(null)
    }
  }

  const amountHint = form.paid ? 'จ่ายแล้ว' : 'ยังไม่จ่าย'

  return (
    <DialogShell
      title={base ? 'แก้ไขรายการจ่ายเงิน' : 'เพิ่มรายการจ่ายเงิน'}
      subtitle={base ? base.title : 'เช่น มัดจำสถานที่ · ค่าช่างภาพงวดสุดท้าย'}
      icon={<Receipt {...ICON_SM} />}
      wide
      busy={busy !== null}
      onClose={onClose}
      footer={
        <div className="space-y-2">
          <DialogError err={err} onReload={onClose} />
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <button type="button" className="btn-secondary" onClick={onClose} disabled={busy !== null}>ยกเลิก</button>
            <button type="button" className="btn-primary" onClick={() => void save()} disabled={busy !== null || ro}>
              {busy ? <Loader2 {...ICON_SM} className="animate-spin" /> : <Save {...ICON_SM} />}
              {busy?.startsWith('upload') ? 'กำลังแนบรูป...' : 'บันทึก'}
            </button>
          </div>
        </div>
      }
    >
      <div>
        <label htmlFor="plan-pay-title" className="field-label">ชื่อรายการ *</label>
        <input
          id="plan-pay-title"
          className="input text-base"
          value={form.title}
          maxLength={PLAN_TEXT_MAX.paymentTitle}
          placeholder="เช่น มัดจำสถานที่"
          disabled={ro}
          onChange={e => set('title', e.target.value)}
        />
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="plan-pay-vendor" className="field-label">เวนเดอร์</label>
          <select id="plan-pay-vendor" className="input text-base" value={form.vendorId} disabled={ro} onChange={e => pickVendor(e.target.value)}>
            <option value="">ไม่ระบุ</option>
            {booked.length > 0 && (
              <optgroup label="จองแล้ว">
                {booked.map(v => <option key={v.id} value={v.id}>{v.name}</option>)}
              </optgroup>
            )}
            {others.length > 0 && (
              <optgroup label="เวนเดอร์อื่น">
                {others.map(v => <option key={v.id} value={v.id}>{v.name}</option>)}
              </optgroup>
            )}
          </select>
        </div>
        <div>
          <label htmlFor="plan-pay-cat" className="field-label">หมวด</label>
          <select
            id="plan-pay-cat"
            className="input text-base"
            value={form.categoryId}
            disabled={ro}
            onChange={e => { setCatTouched(true); set('categoryId', e.target.value) }}
          >
            <option value="">ไม่ระบุหมวด</option>
            {categories.map(c => <option key={c.id} value={c.id}>{c.name}{c.hidden ? ' (ซ่อน)' : ''}</option>)}
          </select>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <MoneyField id="plan-pay-amount" label="ยอดเงิน *" value={form.amount} onChange={v => set('amount', v)} disabled={ro} zero="deny" blankText="กรุณาใส่ยอดเงิน" required />
        <div>
          <label htmlFor="plan-pay-due" className="field-label">ครบกำหนด</label>
          <input id="plan-pay-due" type="date" className="input text-base" value={form.dueDate} disabled={ro} onChange={e => set('dueDate', e.target.value)} />
          <p className="mt-1 text-sm text-gray-600">{form.dueDate ? formatThaiDate(form.dueDate) : 'ไม่ระบุวันครบกำหนด'}</p>
        </div>
      </div>

      <div className="rounded-xl border border-gray-200 p-3 space-y-3">
        <SwitchRow on={form.paid} onToggle={() => set('paid', !form.paid)} disabled={ro}>
          จ่ายแล้ว <span className="font-normal text-gray-600">({amountHint})</span>
        </SwitchRow>
        {form.paid && (
          <>
            <div>
              <label htmlFor="plan-pay-paid" className="field-label">วันที่จ่าย</label>
              <input
                id="plan-pay-paid"
                type="date"
                className="input text-base"
                value={form.paidDate}
                max={today}
                disabled={ro}
                onChange={e => set('paidDate', e.target.value)}
              />
            </div>
            <div>
              <p className="field-label">วิธีจ่าย (ไม่บังคับ — แตะซ้ำเพื่อเอาออก)</p>
              <div role="group" aria-label="วิธีจ่าย" className="grid grid-cols-2 gap-1 rounded-xl border border-gray-200 bg-white p-1 sm:grid-cols-4">
                {PLAN_PAY_METHODS.map(m => (
                  <button
                    key={m}
                    type="button"
                    className="chip-toggle lift-hover lift-seg min-h-[44px]"
                    aria-pressed={form.method === m}
                    disabled={ro}
                    onClick={() => set('method', form.method === m ? null : m)}
                  >
                    {PLAN_PAY_METHOD_LABEL[m]}
                  </button>
                ))}
              </div>
            </div>
          </>
        )}
      </div>

      <div>
        <label htmlFor="plan-pay-note" className="field-label">หมายเหตุ</label>
        <textarea
          id="plan-pay-note"
          className="input text-base"
          rows={2}
          value={form.note}
          maxLength={PLAN_TEXT_MAX.paymentNote}
          disabled={ro}
          onChange={e => set('note', e.target.value)}
        />
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        {SLOTS.map(slot => {
          const current = payment ? (slot === 'slip' ? payment.slip_path : payment.receipt_path) : null
          const signed = current ? proofs[current] : undefined
          const f = files[slot]
          const inputId = `plan-pay-file-${slot}`
          return (
            <div key={slot} className="rounded-xl border border-gray-200 p-3 space-y-2">
              <p className="field-label !mb-0">รูป{PLAN_PROOF_SLOT_LABEL[slot]}</p>
              {current && !f && (
                signed?.url ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={signed.url} alt={`รูป${PLAN_PROOF_SLOT_LABEL[slot]}ที่แนบไว้`} className="h-28 w-full rounded-lg border border-gray-200 object-contain bg-gray-50" />
                ) : (
                  <p className="text-sm text-gray-600">{signed ? 'เปิดรูปเดิมไม่ได้' : 'มีรูปแนบไว้แล้ว'}</p>
                )
              )}
              {f && <p className="break-words text-sm text-gray-800">เลือกแล้ว: {f.name}</p>}
              <label
                htmlFor={inputId}
                className={clsx('btn-secondary w-full cursor-pointer', ro && 'pointer-events-none opacity-60')}
              >
                <ImagePlus {...ICON_SM} />
                {f ? 'เลือกรูปอื่น' : current ? `เปลี่ยนรูป${PLAN_PROOF_SLOT_LABEL[slot]}` : `แนบรูป${PLAN_PROOF_SLOT_LABEL[slot]}`}
              </label>
              <input
                id={inputId}
                type="file"
                accept={PLAN_FILE_ACCEPT}
                className="sr-only"
                disabled={ro}
                onChange={e => { pickFile(slot, e.target.files?.[0] ?? null); e.target.value = '' }}
              />
              {f && (
                <button type="button" className="btn-ghost w-full" onClick={() => pickFile(slot, null)}>ไม่แนบรูปนี้</button>
              )}
            </div>
          )
        })}
      </div>
      <p className="field-hint">รูป JPG PNG หรือ WEBP — ระบบย่อรูปให้ก่อนอัปโหลด · เห็นได้เฉพาะผู้มีสิทธิ์ดูยอดเงินของงานนี้</p>
    </DialogShell>
  )
}
