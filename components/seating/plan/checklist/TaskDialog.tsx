'use client'
// ===== ป็อปอัปเพิ่ม/แก้ไขงานในเช็คลิสต์ =====
// สร้างใหม่ = client_id เดิมทุกครั้งที่กดบันทึกซ้ำจนกว่าจะสำเร็จ (เน็ตหลุดแล้วกดซ้ำ ไม่เกิดงานซ้ำ)
// แก้ไข = ส่ง id + updated_at + เฉพาะช่องที่เปลี่ยน ; เครื่องอื่นแก้ไปแล้ว → แจ้ง + ปุ่มโหลดข้อมูลล่าสุด
import { useMemo, useRef, useState } from 'react'
import { History, ListChecks, Loader2, Tags, Trash2 } from 'lucide-react'
import DialogShell from '@/components/rental/booking/DialogShell'
import { ICON_SM } from '@/components/theme/icons'
import { formatThaiDate } from '@/lib/format'
import { newUuid } from '@/lib/products'
import {
  PLAN_OWNERS, PLAN_OWNER_LABEL, PLAN_PERIODS, PLAN_TASK_STATUSES, PLAN_TASK_STATUS_LABEL, PLAN_TEXT_MAX,
  planAlreadySavedMsg, planCategoryOptions, planPeriodDue,
  type PlanCategory, type PlanPeriod, type PlanRunner, type PlanTask, type PlanToast,
} from '../contract'
import { taskCreateInput, taskDraft, taskDraftError, taskUpdateInput, type TaskDraft } from './checklistModel'
import { PlanDialogErrorBox, PlanSeg, PlanSwitch, dialogErrorOf, type PlanDialogError } from './planBits'

const OWNER_OPTIONS = PLAN_OWNERS.map(v => ({ v, t: PLAN_OWNER_LABEL[v] }))
const STATUS_OPTIONS = PLAN_TASK_STATUSES.map(v => ({ v, t: PLAN_TASK_STATUS_LABEL[v] }))

export default function TaskDialog({
  eventId, eventDate, task, period, categoryId, categories, locked, run, notify, onClose, onDelete, onHistory, openCategories,
}: {
  eventId: string
  eventDate: string
  /** null = เพิ่มงานใหม่ */
  task: PlanTask | null
  /** ช่วงเวลาตั้งต้นของงานใหม่ */
  period: PlanPeriod
  /** หมวดตั้งต้นของงานใหม่ (ตามตัวกรองที่เลือกอยู่) */
  categoryId: string | null
  categories: readonly PlanCategory[]
  locked: boolean
  run: PlanRunner
  /** โหลดใหม่ทั้งชุด (แถวถูกลบจากเครื่องอื่น) */
  notify: (t: PlanToast) => void
  onClose: () => void
  onDelete: (task: PlanTask) => void
  onHistory: (task: PlanTask) => void
  openCategories: () => void
}) {
  const [d, setD] = useState<TaskDraft>(() => taskDraft(task, period, categoryId))
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<PlanDialogError | null>(null)
  const clientId = useRef(newUuid())
  /** เพิ่มใหม่แล้วได้ "บันทึกไว้แล้วจากครั้งก่อน" แต่ข้อมูลต่างจากที่กรอก → แก้ไขแถวนั้นแทน (ไม่ทิ้งค่าที่แก้เงียบๆ) */
  const [existing, setExisting] = useState<PlanTask | null>(null)
  const base = task ?? existing
  const options = useMemo(() => planCategoryOptions(categories, d.category_id), [categories, d.category_id])
  const autoDue = planPeriodDue(eventDate, d.period)
  const set = <K extends keyof TaskDraft>(k: K, v: TaskDraft[K]) => {
    setD(prev => ({ ...prev, [k]: v }))
    setError(null)
  }

  async function save() {
    if (busy || locked) return
    const bad = taskDraftError(d)
    if (bad) { setError({ text: bad, conflict: false }); return }
    const p = base ? taskUpdateInput(base, d) : taskCreateInput(d, clientId.current)
    if (!p) { onClose(); return }
    setBusy(true)
    setError(null)
    try {
      const r = await run('wplan_save_task', { p_event_id: eventId, p })
      if (!r.ok) {
        if (r.missing) { onClose(); return }
        setError(dialogErrorOf(r))
        return
      }
      if (!base && r.data.already_saved && taskUpdateInput(r.data.row, d)) {
        setExisting(r.data.row)
        setError({ text: planAlreadySavedMsg(), conflict: false, warn: true })
        return
      }
      notify({ ok: true, text: base ? 'บันทึกการแก้ไขแล้ว' : r.data.already_saved ? 'งานนี้บันทึกไว้แล้ว' : 'เพิ่มงานในเช็คลิสต์แล้ว' })
      onClose()
    } finally {
      setBusy(false)
    }
  }

  const titleLen = Array.from(d.title.trim()).length
  return (
    <DialogShell
      title={base ? 'แก้ไขงาน' : 'เพิ่มงานในเช็คลิสต์'}
      subtitle={task?.updated_by_name ? `แก้ไขล่าสุดโดย ${task.updated_by_name}` : undefined}
      icon={<ListChecks {...ICON_SM} />}
      busy={busy}
      onClose={onClose}
      footer={
        <>
          <PlanDialogErrorBox error={error} onClose={onClose} />
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:items-center sm:justify-end">
            {task && (
              <div className="flex gap-2 sm:mr-auto">
                <button type="button" className="btn-ghost" onClick={() => onHistory(task)} disabled={busy}>
                  <History {...ICON_SM} />
                  ประวัติ
                </button>
                <button type="button" className="btn-danger-soft" onClick={() => onDelete(task)} disabled={busy || locked}>
                  <Trash2 {...ICON_SM} />
                  ลบ
                </button>
              </div>
            )}
            <button type="button" className="btn-secondary" onClick={onClose} disabled={busy}>ยกเลิก</button>
            <button type="button" className="btn-primary" onClick={() => void save()} disabled={busy || locked || !!error?.conflict}>
              {busy && <Loader2 {...ICON_SM} className="animate-spin" />}
              {base ? 'บันทึก' : 'เพิ่มงาน'}
            </button>
          </div>
        </>
      }
    >
      <div>
        <label className="field-label" htmlFor="plan-task-title">สิ่งที่ต้องทำ *</label>
        <textarea
          id="plan-task-title"
          className="input"
          rows={2}
          value={d.title}
          maxLength={PLAN_TEXT_MAX.taskTitle + 20}
          onChange={e => set('title', e.target.value)}
          disabled={locked}
          placeholder="เช่น นัดคุยเมนูอาหารกับสถานที่"
        />
        <p className="field-hint">{titleLen}/{PLAN_TEXT_MAX.taskTitle} ตัวอักษร</p>
      </div>

      <div>
        <label className="field-label" htmlFor="plan-task-period">ช่วงเวลา</label>
        <select
          id="plan-task-period"
          className="input"
          value={d.period}
          onChange={e => set('period', e.target.value as PlanPeriod)}
          disabled={locked}
        >
          {PLAN_PERIODS.map(p => <option key={p.key} value={p.key}>{p.label}</option>)}
        </select>
      </div>

      <div>
        <div className="flex items-end justify-between gap-2">
          <label className="field-label" htmlFor="plan-task-cat">หมวด</label>
          <button type="button" className="btn-ghost -mr-2 mb-1 min-h-[44px] text-sm" onClick={openCategories}>
            <Tags {...ICON_SM} />
            จัดการหมวด
          </button>
        </div>
        <select
          id="plan-task-cat"
          className="input"
          value={d.category_id ?? ''}
          onChange={e => set('category_id', e.target.value || null)}
          disabled={locked}
        >
          <option value="">ไม่ระบุหมวด</option>
          {options.map(c => <option key={c.id} value={c.id}>{c.name}{c.hidden ? ' (ซ่อน)' : ''}</option>)}
          {d.category_id && !options.some(c => c.id === d.category_id) && <option value={d.category_id}>หมวดที่ถูกลบ</option>}
        </select>
      </div>

      <div className="space-y-2">
        <PlanSeg label="ผู้รับผิดชอบ" value={d.owner} options={OWNER_OPTIONS} onChange={v => set('owner', v)} disabled={locked} />
        {d.owner === 'other' && (
          <div>
            <label className="sr-only" htmlFor="plan-task-owner-other">ชื่อผู้รับผิดชอบ</label>
            <input
              id="plan-task-owner-other"
              className="input"
              value={d.owner_other}
              maxLength={PLAN_TEXT_MAX.ownerOther + 10}
              onChange={e => set('owner_other', e.target.value)}
              disabled={locked}
              placeholder="ชื่อผู้รับผิดชอบ เช่น คุณแม่เจ้าสาว"
            />
          </div>
        )}
      </div>

      <div className="space-y-1">
        <PlanSwitch
          label={autoDue ? `ใช้วันครบกำหนดอัตโนมัติ (${formatThaiDate(autoDue)})` : 'ใช้วันครบกำหนดอัตโนมัติ'}
          on={d.auto_due}
          onToggle={() => setD(prev => ({ ...prev, auto_due: !prev.auto_due, due_date: prev.due_date || autoDue }))}
          disabled={locked}
          note="วันอัตโนมัติ = วันงานลบด้วยระยะของช่วงเวลา (เปลี่ยนวันงาน วันครบกำหนดเลื่อนตามเอง)"
        />
        {!d.auto_due && (
          <div>
            <label className="field-label" htmlFor="plan-task-due">วันครบกำหนด</label>
            <input
              id="plan-task-due"
              type="date"
              className="input"
              value={d.due_date}
              onChange={e => set('due_date', e.target.value)}
              disabled={locked}
            />
          </div>
        )}
      </div>

      <PlanSeg label="สถานะ" value={d.status} options={STATUS_OPTIONS} onChange={v => set('status', v)} disabled={locked} />

      <div>
        <label className="field-label" htmlFor="plan-task-note">หมายเหตุ</label>
        <textarea
          id="plan-task-note"
          className="input"
          rows={3}
          value={d.note}
          maxLength={PLAN_TEXT_MAX.taskNote + 50}
          onChange={e => set('note', e.target.value)}
          disabled={locked}
        />
      </div>
    </DialogShell>
  )
}
