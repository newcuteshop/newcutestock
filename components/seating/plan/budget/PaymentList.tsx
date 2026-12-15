'use client'
// ===== แท็บ "วางแผนงาน" › งบ & การจ่ายเงิน: รายการจ่ายเงิน (เฉพาะผู้มีสิทธิ์ยอดเงิน) =====
// - ตัวกรอง ทั้งหมด / ยังไม่จ่าย / ค้างจ่าย / จ่ายแล้ว / ยกเลิก (ตามสถานะที่เซิร์ฟเวอร์คำนวณ) + หมวด + ค้นหา (ชื่อ/เวนเดอร์/หมายเหตุ)
// - ติ๊ก "จ่ายแล้ว" = บันทึกวันที่จ่ายวันนี้ทันที ; เอาติ๊กออก = ถามยืนยันก่อน
// - เมนูของแถว: แก้ไข · แนบสลิป · แนบใบเสร็จ · ดูรูป · เอารูปออก · ประวัติ · ยกเลิกรายการ (ใส่เหตุผล) · กู้คืน (ผู้จัดการ)
//   รายการที่ยกเลิก = เก็บไว้ (ขีดฆ่า) ไม่นับในยอด แก้ไม่ได้จนกว่าจะกู้คืน — ไม่มีการลบรายการเงิน
import { useMemo, useRef, useState, type RefObject } from 'react'
import clsx from 'clsx'
import {
  Ban, Eye, History, ImageOff, ImagePlus, Loader2, MoreHorizontal, Paperclip, Pencil, Plus, Receipt, RotateCcw, Search,
} from 'lucide-react'
import DialogShell, { DialogMessage } from '@/components/rental/booking/DialogShell'
import { ICON_SM, ICON_XS } from '@/components/theme/icons'
import { createClient } from '@/lib/supabase/client'
import { formatThaiDate, formatThaiDateTime } from '@/lib/format'
import {
  PLAN_LIMITS, PLAN_LOCKED_ARCHIVED_MSG, PLAN_LOCKED_PURGED_MSG, PLAN_PAY_METHOD_LABEL, PLAN_PAY_STATE_LABEL, PLAN_PROOF_SLOT_LABEL, PLAN_TEXT_MAX, planCategoryName, planCategoryOptions,
  planDueText, planMoney,
  type PlanBundle, type PlanEventInfo, type PlanLogEntity, type PlanPayment, type PlanProofSlot, type PlanRunner, type PlanToast,
} from '../contract'
import { PLAN_FILE_ACCEPT, PLAN_FILE_TYPE_MSG, planProofTypeOk, signPlanProofs, uploadPlanProof, type SignedPlanProof } from '../storage'
import { DialogError, dialogErr, type DialogErr } from './budgetBits'
import { PAY_FILTERS, PAY_FILTER_LABEL, filterPayments, payFilterCounts, payStateChip, type PayCategoryFilter, type PayFilter } from './budgetUi'
import PaymentDialog from './PaymentDialog'
import { useSignedPlanProofs } from './useSignedProofs'

// base = แถวตอนเปิดหน้าต่าง — บันทึกด้วย updated_at ของแถวนี้ (เครื่องอื่นแก้ระหว่างนั้น = เตือน ไม่ทับเงียบๆ แม้รอบอัปเดตอัตโนมัติจะมาก่อน)
type Sheet =
  | { kind: 'actions'; id: string }
  | { kind: 'edit'; id: string | null; base: PlanPayment | null }
  | { kind: 'cancel'; id: string; restore: boolean; base: PlanPayment }
  | { kind: 'unpay'; id: string; base: PlanPayment }
  | { kind: 'view'; id: string; slot: PlanProofSlot }
  | { kind: 'unattach'; id: string; slot: PlanProofSlot; base: PlanPayment }

function pathOf(p: PlanPayment, slot: PlanProofSlot): string | null {
  return slot === 'slip' ? p.slip_path : p.receipt_path
}

/** แนบรูประหว่างที่อีกรายการกำลังบันทึก — แจ้งให้แนบใหม่ (ไม่ทิ้งรูปที่เลือกไว้เงียบๆ) */
export const ROW_BUSY_ATTACH_MSG = 'รอให้รายการก่อนหน้าบันทึกเสร็จก่อน แล้วแนบรูปอีกครั้ง'

/**
 * งานของแถวรายการจ่าย ทีละงาน (ติ๊กจ่ายแล้ว / แนบรูป) — มีงานค้างอยู่ = ไม่ทำ แล้วเรียก onBusy (ผู้เรียกแจ้งผู้ใช้)
 * คืน true เมื่อได้ทำงานนี้ ; fn throw = ปลดล็อกแล้วโยนต่อ
 */
export async function planRowTask(
  gate: { current: boolean }, fn: () => Promise<void>, onBusy?: () => void, onState?: (busy: boolean) => void,
): Promise<boolean> {
  if (gate.current) { onBusy?.(); return false }
  gate.current = true
  onState?.(true)
  try {
    await fn()
    return true
  } finally {
    gate.current = false
    onState?.(false)
  }
}

export default function PaymentList({
  event, data, locked, run, notify, openHistory,
}: {
  event: PlanEventInfo
  data: PlanBundle
  locked: boolean
  run: PlanRunner
  notify: (t: PlanToast) => void
  openHistory: (entity: PlanLogEntity, entityId: string | null, title: string) => void
}) {
  const sb = useMemo(() => createClient(), [])
  const [filter, setFilter] = useState<PayFilter>('all')
  const [category, setCategory] = useState<PayCategoryFilter>('all')
  const [q, setQ] = useState('')
  const [sheet, setSheet] = useState<Sheet | null>(null)
  const [rowBusy, setRowBusy] = useState<string | null>(null)
  const busyRef = useRef(false)

  const payments = data.payments
  const counts = useMemo(() => payFilterCounts(payments), [payments])
  const shown = useMemo(() => filterPayments(payments, { filter, category, q }), [payments, filter, category, q])
  const byId = (id: string) => payments.find(p => p.id === id) ?? null
  const full = payments.length >= PLAN_LIMITS.payments
  const catOptions = planCategoryOptions(data.categories)
  const hasNoCat = payments.some(p => p.category_id === null)

  async function rowTask(id: string, fn: () => Promise<void>, onBusy?: () => void) {
    if (locked) return
    await planRowTask(busyRef, fn, onBusy, on => setRowBusy(on ? id : null))
  }

  function markPaid(p: PlanPayment) {
    void rowTask(p.id, async () => {
      const res = await run('wplan_save_payment', { p_event_id: event.id, p: { id: p.id, updated_at: p.updated_at, paid: true } })
      if (!res.ok) { notify({ ok: false, text: res.error }); return }
      notify({ ok: true, text: `บันทึก "${p.title}" จ่ายแล้ว (${formatThaiDate(res.data.row.paid_date ?? data.today)})` })
    })
  }

  async function attach(p: PlanPayment, slot: PlanProofSlot, file: File) {
    if (!planProofTypeOk(file)) { notify({ ok: false, text: PLAN_FILE_TYPE_MSG }); return }
    if (locked) { notify({ ok: false, text: data.access.lock_reason === 'purged' ? PLAN_LOCKED_PURGED_MSG : PLAN_LOCKED_ARCHIVED_MSG }); return }
    await rowTask(p.id, async () => {
      let path: string
      try {
        path = await uploadPlanProof(sb, event.id, file)
      } catch (e) {
        notify({ ok: false, text: e instanceof Error ? e.message : 'อัปโหลดรูปไม่สำเร็จ' })
        return
      }
      const fresh = byId(p.id) ?? p
      const res = await run('wplan_set_payment_file', { p_id: p.id, p_slot: slot, p_path: path, p_updated_at: fresh.updated_at })
      if (!res.ok) { notify({ ok: false, text: res.error }); return }
      notify({ ok: true, text: `แนบรูป${PLAN_PROOF_SLOT_LABEL[slot]}ของ "${p.title}" แล้ว` })
    }, () => notify({ ok: false, text: ROW_BUSY_ATTACH_MSG }))
  }

  const current = sheet && 'id' in sheet && sheet.id ? byId(sheet.id) : null

  return (
    <section className="space-y-3" aria-label="รายการจ่ายเงิน">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="section-title">รายการจ่ายเงิน</h3>
        <button type="button" className="btn-primary" disabled={locked || full} onClick={() => setSheet({ kind: 'edit', id: null, base: null })}>
          <Plus {...ICON_SM} />
          เพิ่มรายการจ่าย
        </button>
      </div>
      {full && <p className="field-hint">งานหนึ่งมีรายการจ่ายเงินได้ไม่เกิน {PLAN_LIMITS.payments.toLocaleString('en-US')} รายการ (รวมที่ยกเลิก)</p>}

      <div className="lift-scroll">
        <div role="group" aria-label="กรองรายการจ่ายเงิน" className="flex flex-wrap gap-2">
          {PAY_FILTERS.map(f => (
            <button
              key={f}
              type="button"
              className="chip-toggle lift-hover lift-tab min-h-[44px]"
              aria-pressed={filter === f}
              onClick={() => setFilter(f)}
            >
              {PAY_FILTER_LABEL[f]}
              <span className="tabular-nums">({counts[f].toLocaleString('en-US')})</span>
            </button>
          ))}
        </div>
      </div>
      <div className="grid gap-2 sm:grid-cols-2">
        <div>
          <label htmlFor="plan-pay-filter-cat" className="sr-only">กรองตามหมวด</label>
          <select id="plan-pay-filter-cat" className="input text-base" value={category} onChange={e => setCategory(e.target.value)}>
            <option value="all">ทุกหมวด</option>
            {catOptions.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
            {data.categories.filter(c => c.hidden).map(c => <option key={c.id} value={c.id}>{c.name} (ซ่อน)</option>)}
            {hasNoCat && <option value="none">ไม่ระบุหมวด</option>}
          </select>
        </div>
        <div className="relative">
          <label htmlFor="plan-pay-q" className="sr-only">ค้นหารายการจ่าย</label>
          <Search {...ICON_SM} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-gray-500" />
          <input
            id="plan-pay-q"
            type="search"
            className="input pl-10 text-base"
            placeholder="ค้นหาชื่อรายการ เวนเดอร์ หมายเหตุ"
            value={q}
            onChange={e => setQ(e.target.value)}
          />
        </div>
      </div>

      {payments.length === 0 ? (
        <div className="card empty-state">
          <p className="empty-state-title">ยังไม่มีรายการจ่ายเงิน</p>
          <p>เพิ่มมัดจำ/งวดจ่ายของแต่ละเวนเดอร์ แล้วติ๊กเมื่อจ่ายแล้ว — ระบบรวมยอดตามหมวดและเตือนรายการที่เลยกำหนดให้</p>
        </div>
      ) : shown.length === 0 ? (
        <p className="empty-state">ไม่มีรายการที่ตรงกับตัวกรอง</p>
      ) : (
        <ul className="space-y-2">
          {shown.map(p => {
            const busy = rowBusy === p.id
            const unpaid = p.state === 'due' || p.state === 'nodue' || p.state === 'overdue'
            return (
              <li key={p.id} className={clsx('card p-3', p.cancelled && 'bg-gray-50')}>
                <div className="flex items-start gap-2">
                  <label
                    className={clsx('-m-1 flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center', (locked || p.cancelled) && 'opacity-50')}
                    title={p.cancelled ? 'รายการที่ยกเลิก' : p.paid ? 'จ่ายแล้ว — เอาติ๊กออกเพื่อกลับเป็นยังไม่จ่าย' : 'ติ๊กเมื่อจ่ายแล้ว'}
                  >
                    <span className="sr-only">{p.paid ? `จ่ายแล้ว: ${p.title}` : `ยังไม่จ่าย: ${p.title}`}</span>
                    {busy ? (
                      <Loader2 {...ICON_SM} className="animate-spin" />
                    ) : (
                      <input
                        type="checkbox"
                        className="h-6 w-6"
                        checked={p.paid}
                        disabled={locked || p.cancelled || rowBusy !== null}
                        onChange={e => {
                          if (e.target.checked) markPaid(p)
                          else setSheet({ kind: 'unpay', id: p.id, base: p })
                        }}
                      />
                    )}
                  </label>
                  <div className="min-w-0 flex-1 lg:grid lg:grid-cols-12 lg:items-start lg:gap-3">
                    <div className="min-w-0 lg:col-span-5">
                      <p className={clsx('break-words font-medium', p.cancelled ? 'text-gray-500 line-through' : 'text-gray-900')}>{p.title}</p>
                      <p className="break-words text-sm text-gray-600">
                        {p.vendor_name ?? 'ไม่ระบุเวนเดอร์'} · {planCategoryName(data.categories, p.category_id)}
                      </p>
                      {p.note && <p className="break-words text-sm text-gray-600">{p.note}</p>}
                      {p.cancelled && (
                        <p className="break-words text-xs text-gray-600">
                          ยกเลิกโดย {p.cancelled_by_name ?? '-'} {p.cancelled_at ? formatThaiDateTime(p.cancelled_at) : ''} · {p.cancel_reason ?? ''}
                        </p>
                      )}
                    </div>
                    <div className="mt-1 text-sm lg:col-span-3 lg:mt-0">
                      <p className="text-gray-700">{p.due_date ? `ครบกำหนด ${formatThaiDate(p.due_date)}` : 'ไม่ระบุวันครบกำหนด'}</p>
                      {unpaid && p.due_date && (
                        <p className={clsx('text-sm', p.state === 'overdue' ? 'font-medium text-red-700' : 'text-gray-600')}>{planDueText(p.due_date, data.today)}</p>
                      )}
                      {p.paid && p.paid_date && (
                        <p className="text-sm text-green-800">
                          จ่าย {formatThaiDate(p.paid_date)}{p.paid_method ? ` · ${PLAN_PAY_METHOD_LABEL[p.paid_method]}` : ''}
                        </p>
                      )}
                    </div>
                    <div className="mt-1 flex flex-wrap items-center gap-1 lg:col-span-2 lg:mt-0">
                      <span className={clsx('chip border', payStateChip(p.state), p.cancelled && 'line-through')}>{PLAN_PAY_STATE_LABEL[p.state]}</span>
                      {(p.slip_path || p.receipt_path) && (
                        <span className="chip inline-flex items-center gap-1">
                          <Paperclip {...ICON_XS} />
                          {[p.slip_path && 'สลิป', p.receipt_path && 'ใบเสร็จ'].filter(Boolean).join(' · ')}
                        </span>
                      )}
                    </div>
                    <p className={clsx(
                      'mt-1 text-right text-base font-semibold tabular-nums whitespace-nowrap lg:col-span-2 lg:mt-0',
                      p.cancelled ? 'text-gray-500 line-through' : 'text-gray-900',
                    )}>
                      {planMoney(p.amount)}
                    </p>
                  </div>
                  <button
                    type="button"
                    className="btn-icon btn-icon-plain shrink-0"
                    aria-label={`จัดการรายการ ${p.title}`}
                    onClick={() => setSheet({ kind: 'actions', id: p.id })}
                  >
                    <MoreHorizontal {...ICON_SM} />
                  </button>
                </div>
              </li>
            )
          })}
        </ul>
      )}

      {sheet?.kind === 'actions' && current && (
        <ActionsSheet
          p={current}
          locked={locked}
          rowBusy={rowBusy !== null}
          isManager={data.access.is_manager}
          onClose={() => setSheet(null)}
          onEdit={() => setSheet({ kind: 'edit', id: current.id, base: current })}
          onAttach={(slot, file) => { setSheet(null); void attach(current, slot, file) }}
          onView={slot => setSheet({ kind: 'view', id: current.id, slot })}
          onUnattach={slot => setSheet({ kind: 'unattach', id: current.id, slot, base: current })}
          onHistory={() => { setSheet(null); openHistory('payment', current.id, current.title) }}
          onCancel={restore => setSheet({ kind: 'cancel', id: current.id, restore, base: current })}
          onBadFile={() => notify({ ok: false, text: PLAN_FILE_TYPE_MSG })}
        />
      )}
      {sheet?.kind === 'edit' && (sheet.id === null || current) && (
        <PaymentDialog
          event={event}
          data={data}
          payment={sheet.base}
          locked={locked}
          run={run}
          notify={notify}
          onClose={() => setSheet(null)}
        />
      )}
      {sheet?.kind === 'cancel' && current && (
        <CancelDialog p={sheet.base} restore={sheet.restore} run={run} notify={notify} onClose={() => setSheet(null)} />
      )}
      {sheet?.kind === 'unpay' && current && (() => {
        const base = sheet.base
        return (
        <ConfirmDialog
          title={'ยกเลิกสถานะ "จ่ายแล้ว" ของรายการนี้?'}
          subtitle={`${base.title} · ${planMoney(base.amount)}`}
          body={`วันที่จ่าย${base.paid_date ? ` ${formatThaiDate(base.paid_date)}` : ''} และวิธีจ่ายจะถูกล้าง — รายการกลับเป็น "ยังไม่จ่าย"`}
          confirmText="กลับเป็นยังไม่จ่าย"
          onClose={() => setSheet(null)}
          onConfirm={async () => {
            const res = await run('wplan_save_payment', { p_event_id: event.id, p: { id: base.id, updated_at: base.updated_at, paid: false } })
            if (!res.ok) return dialogErr(res)
            notify({ ok: true, text: `"${base.title}" กลับเป็นยังไม่จ่ายแล้ว` })
            return null
          }}
        />
      )
      })()}
      {sheet?.kind === 'unattach' && current && (() => {
        const slot = sheet.slot
        const base = sheet.base
        return (
        <ConfirmDialog
          title={`เอารูป${PLAN_PROOF_SLOT_LABEL[slot]}ออก?`}
          subtitle={base.title}
          body="รายการจะไม่มีรูปนี้แล้ว — แนบรูปใหม่ได้ภายหลังจากเมนูของรายการ"
          confirmText="เอารูปออก"
          onClose={() => setSheet(null)}
          onConfirm={async () => {
            const res = await run('wplan_set_payment_file', { p_id: base.id, p_slot: slot, p_path: null, p_updated_at: base.updated_at })
            if (!res.ok) return dialogErr(res)
            notify({ ok: true, text: `เอารูป${PLAN_PROOF_SLOT_LABEL[slot]}ออกแล้ว` })
            return null
          }}
        />
        )
      })()}
      {sheet?.kind === 'view' && current && (
        <ProofViewer sbPath={pathOf(current, sheet.slot)} title={`${PLAN_PROOF_SLOT_LABEL[sheet.slot]}: ${current.title}`} sign={paths => signPlanProofs(sb, paths)} onClose={() => setSheet(null)} />
      )}
    </section>
  )
}

function ActionsSheet({
  p, locked, rowBusy, isManager, onClose, onEdit, onAttach, onView, onUnattach, onHistory, onCancel, onBadFile,
}: {
  p: PlanPayment
  locked: boolean
  /** มีรายการกำลังบันทึก (ติ๊กจ่ายแล้ว / แนบรูป) — ปุ่มแนบรูปกดไม่ได้จนกว่าจะเสร็จ */
  rowBusy: boolean
  isManager: boolean
  onClose: () => void
  onEdit: () => void
  onAttach: (slot: PlanProofSlot, file: File) => void
  onView: (slot: PlanProofSlot) => void
  onUnattach: (slot: PlanProofSlot) => void
  onHistory: () => void
  onCancel: (restore: boolean) => void
  onBadFile: () => void
}) {
  const slipRef = useRef<HTMLInputElement>(null)
  const receiptRef = useRef<HTMLInputElement>(null)
  const canEdit = !locked && !p.cancelled
  const slots: { slot: PlanProofSlot; ref: RefObject<HTMLInputElement> }[] = [
    { slot: 'slip', ref: slipRef },
    { slot: 'receipt', ref: receiptRef },
  ]
  return (
    <DialogShell
      title={p.title}
      subtitle={`${planMoney(p.amount)} · ${PLAN_PAY_STATE_LABEL[p.state]}`}
      icon={<Receipt {...ICON_SM} />}
      onClose={onClose}
    >
      <div className="grid gap-2">
        <button type="button" className="btn-secondary justify-start" disabled={!canEdit} onClick={onEdit}>
          <Pencil {...ICON_SM} />แก้ไข
        </button>
        {slots.map(({ slot, ref }) => {
          const path = pathOf(p, slot)
          return (
            <div key={slot} className="grid gap-2">
              <button type="button" className="btn-secondary justify-start" disabled={!canEdit || rowBusy} onClick={() => ref.current?.click()}>
                <ImagePlus {...ICON_SM} />
                {path ? `เปลี่ยนรูป${PLAN_PROOF_SLOT_LABEL[slot]}` : `แนบ${PLAN_PROOF_SLOT_LABEL[slot]}`}
              </button>
              <input
                ref={ref}
                type="file"
                accept={PLAN_FILE_ACCEPT}
                className="sr-only"
                tabIndex={-1}
                aria-hidden="true"
                onChange={e => {
                  const f = e.target.files?.[0] ?? null
                  e.target.value = ''
                  if (!f) return
                  if (!planProofTypeOk(f)) { onBadFile(); return }
                  onAttach(slot, f)
                }}
              />
              {path && (
                <div className="grid grid-cols-2 gap-2">
                  <button type="button" className="btn-ghost justify-start" onClick={() => onView(slot)}>
                    <Eye {...ICON_SM} />ดูรูป{PLAN_PROOF_SLOT_LABEL[slot]}
                  </button>
                  <button type="button" className="btn-ghost justify-start text-red-700" disabled={!canEdit} onClick={() => onUnattach(slot)}>
                    <ImageOff {...ICON_SM} />เอารูปออก
                  </button>
                </div>
              )}
            </div>
          )
        })}
        <button type="button" className="btn-secondary justify-start" onClick={onHistory}>
          <History {...ICON_SM} />ประวัติ
        </button>
        {!p.cancelled && (
          <button type="button" className="btn-danger-soft justify-start" disabled={locked} onClick={() => onCancel(false)}>
            <Ban {...ICON_SM} />ยกเลิกรายการ
          </button>
        )}
        {p.cancelled && isManager && (
          <button type="button" className="btn-secondary justify-start" disabled={locked} onClick={() => onCancel(true)}>
            <RotateCcw {...ICON_SM} />กู้คืนรายการ
          </button>
        )}
        {p.cancelled && !isManager && <p className="field-hint">กู้คืนรายการที่ยกเลิกได้เฉพาะผู้จัดการ</p>}
        {canEdit && rowBusy && <p className="field-hint" role="status">กำลังบันทึกรายการก่อนหน้า — แนบรูปได้เมื่อบันทึกเสร็จ</p>}
      </div>
    </DialogShell>
  )
}

/** ยกเลิก / กู้คืนรายการ — ต้องใส่เหตุผล 2–300 ตัวอักษร */
function CancelDialog({
  p, restore, run, notify, onClose,
}: {
  p: PlanPayment
  restore: boolean
  run: PlanRunner
  notify: (t: PlanToast) => void
  onClose: () => void
}) {
  const [reason, setReason] = useState('')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<DialogErr | null>(null)
  const busyRef = useRef(false)
  const r = reason.trim()

  async function submit() {
    if (busyRef.current) return
    if (r.length < 2) { setErr({ text: restore ? 'กรุณาใส่เหตุผลที่กู้คืนรายการ' : 'กรุณาใส่เหตุผลที่ยกเลิกรายการ', warn: false, conflict: false }); return }
    busyRef.current = true
    setBusy(true)
    setErr(null)
    try {
      const res = await run('wplan_set_payment_cancelled', { p_id: p.id, p_cancelled: !restore, p_reason: r, p_updated_at: p.updated_at })
      if (!res.ok) { setErr(dialogErr(res)); return }
      notify({ ok: true, text: restore ? `กู้คืน "${p.title}" แล้ว` : `ยกเลิก "${p.title}" แล้ว — ไม่นับในยอด` })
      onClose()
    } finally {
      busyRef.current = false
      setBusy(false)
    }
  }

  return (
    <DialogShell
      title={restore ? 'กู้คืนรายการนี้?' : 'ยกเลิกรายการนี้?'}
      subtitle={`${p.title} · ${planMoney(p.amount)}`}
      tone={restore ? 'brand' : 'err'}
      icon={restore ? <RotateCcw {...ICON_SM} /> : <Ban {...ICON_SM} />}
      busy={busy}
      onClose={onClose}
      footer={
        <div className="space-y-2">
          <DialogError err={err} onReload={onClose} />
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <button type="button" className="btn-secondary" onClick={onClose} disabled={busy}>ไม่ทำ</button>
            <button type="button" className={restore ? 'btn-primary' : 'btn-danger'} onClick={() => void submit()} disabled={busy}>
              {busy ? <Loader2 {...ICON_SM} className="animate-spin" /> : restore ? <RotateCcw {...ICON_SM} /> : <Ban {...ICON_SM} />}
              {restore ? 'กู้คืนรายการ' : 'ยกเลิกรายการ'}
            </button>
          </div>
        </div>
      }
    >
      <p className="text-sm text-gray-700">
        {restore
          ? 'รายการจะกลับมานับในยอดอีกครั้ง'
          : 'รายการจะยังอยู่ (ขีดฆ่า) แต่ไม่นับในยอด — กู้คืนได้เฉพาะผู้จัดการ'}
      </p>
      <div>
        <label htmlFor="plan-pay-reason" className="field-label">{restore ? 'เหตุผลที่กู้คืน *' : 'เหตุผลที่ยกเลิก *'}</label>
        <textarea
          id="plan-pay-reason"
          className="input text-base"
          rows={2}
          value={reason}
          maxLength={PLAN_TEXT_MAX.reason}
          placeholder={restore ? 'เช่น ยกเลิกผิดรายการ' : 'เช่น บันทึกซ้ำ / เปลี่ยนเวนเดอร์'}
          onChange={e => { setReason(e.target.value); setErr(null) }}
        />
      </div>
    </DialogShell>
  )
}

/** ยืนยันการกระทำ (onConfirm คืนข้อผิดพลาด หรือ null = สำเร็จแล้วปิด) */
function ConfirmDialog({
  title, subtitle, body, confirmText, onClose, onConfirm,
}: {
  title: string
  subtitle: string
  body: string
  confirmText: string
  onClose: () => void
  onConfirm: () => Promise<DialogErr | null>
}) {
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<DialogErr | null>(null)
  const busyRef = useRef(false)
  async function go() {
    if (busyRef.current) return
    busyRef.current = true
    setBusy(true)
    setErr(null)
    try {
      const e = await onConfirm()
      if (e) setErr(e)
      else onClose()
    } finally {
      busyRef.current = false
      setBusy(false)
    }
  }
  return (
    <DialogShell
      title={title}
      subtitle={subtitle}
      tone="warn"
      busy={busy}
      onClose={onClose}
      footer={
        <div className="space-y-2">
          <DialogError err={err} onReload={onClose} />
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <button type="button" className="btn-secondary" onClick={onClose} disabled={busy}>ไม่ทำ</button>
            <button type="button" className="btn-primary" onClick={() => void go()} disabled={busy}>
              {busy && <Loader2 {...ICON_SM} className="animate-spin" />}
              {confirmText}
            </button>
          </div>
        </div>
      }
    >
      <p className="text-sm text-gray-700">{body}</p>
    </DialogShell>
  )
}

export const PROOF_OPEN_FAIL_MSG = 'เปิดรูปไม่ได้ — ตรวจอินเทอร์เน็ต หรือสิทธิ์ดูยอดเงินของงานนี้'

/**
 * ดูรูปสลิป/ใบเสร็จเต็มจอในป็อปอัป — ลิงก์ชั่วคราว 10 นาที ขอใหม่ให้เองทุก 8 นาทีตราบที่เปิดอยู่ (useSignedPlanProofs)
 * ระหว่างรอลิงก์ใหม่ใช้ลิงก์เดิมต่อ ; แจ้งเปิดไม่ได้เฉพาะเมื่อไม่มีลิงก์ที่ใช้ได้
 */
export function ProofViewer({
  sbPath, title, sign, onClose,
}: {
  sbPath: string | null
  title: string
  sign: (paths: string[]) => Promise<Record<string, SignedPlanProof>>
  onClose: () => void
}) {
  const { proofs, loading } = useSignedPlanProofs(sign, [sbPath])
  const signed = sbPath ? proofs[sbPath] : undefined

  return (
    <DialogShell title={title} icon={<Eye {...ICON_SM} />} wide onClose={onClose}>
      {!sbPath && <DialogMessage tone="info" text="รายการนี้ไม่มีรูปแล้ว" />}
      {loading && !signed?.url && <p className="flex items-center gap-2 text-gray-600" role="status"><Loader2 {...ICON_SM} className="animate-spin" />กำลังเปิดรูป...</p>}
      {!loading && sbPath && signed && !signed.url && <DialogMessage tone="err" text={PROOF_OPEN_FAIL_MSG} />}
      {sbPath && signed?.url && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={signed.url} alt={title} className="mx-auto h-auto w-full rounded-lg border border-gray-200 bg-gray-50 object-contain" />
      )}
    </DialogShell>
  )
}
