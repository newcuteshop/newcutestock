'use client'
// ===== ป็อปอัปเพิ่ม/แก้ไขแถวในลำดับงานวันจริง =====
// สร้างใหม่ = client_id เดิมจนกว่าจะสำเร็จ · แก้ไข = id + updated_at + เฉพาะช่องที่เปลี่ยน · เวลาจบน้อยกว่าเวลาเริ่มได้ (เลยเที่ยงคืน)
import { useRef, useState } from 'react'
import { Clock, History, Loader2, Trash2 } from 'lucide-react'
import DialogShell from '@/components/rental/booking/DialogShell'
import { ICON_SM } from '@/components/theme/icons'
import { newUuid } from '@/lib/products'
import { PLAN_TEXT_MAX, planAlreadySavedMsg, type PlanRunner, type PlanTimelineRow, type PlanToast } from '../contract'
import { PlanDialogErrorBox, dialogErrorOf, type PlanDialogError } from '../checklist/planBits'
import {
  planPhoneClean, timelineCreateInput, timelineDraft, timelineDraftError, timelineOvernight, timelineUpdateInput,
  type TimelineDraft,
} from './timetableModel'

export default function TimelineDialog({
  eventId, row, locked, run, notify, onClose, onDelete, onHistory,
}: {
  eventId: string
  /** null = เพิ่มแถวใหม่ */
  row: PlanTimelineRow | null
  locked: boolean
  run: PlanRunner
  /** โหลดใหม่ทั้งชุด (แถวถูกลบจากเครื่องอื่น) */
  notify: (t: PlanToast) => void
  onClose: () => void
  onDelete: (row: PlanTimelineRow) => void
  onHistory: (row: PlanTimelineRow) => void
}) {
  const [d, setD] = useState<TimelineDraft>(() => timelineDraft(row))
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<PlanDialogError | null>(null)
  const clientId = useRef(newUuid())
  /** เพิ่มใหม่แล้วได้ "บันทึกไว้แล้วจากครั้งก่อน" แต่ข้อมูลต่างจากที่กรอก → แก้ไขแถวนั้นแทน (ไม่ทิ้งค่าที่แก้เงียบๆ) */
  const [existing, setExisting] = useState<PlanTimelineRow | null>(null)
  const base = row ?? existing
  const set = <K extends keyof TimelineDraft>(k: K, v: TimelineDraft[K]) => {
    setD(prev => ({ ...prev, [k]: v }))
    setError(null)
  }

  async function save() {
    if (busy || locked) return
    const bad = timelineDraftError(d)
    if (bad) { setError({ text: bad, conflict: false }); return }
    const p = base ? timelineUpdateInput(base, d) : timelineCreateInput(d, clientId.current)
    if (!p) { onClose(); return }
    setBusy(true)
    setError(null)
    try {
      const r = await run('wplan_save_timeline', { p_event_id: eventId, p })
      if (!r.ok) {
        if (r.missing) { onClose(); return }
        setError(dialogErrorOf(r))
        return
      }
      if (!base && r.data.already_saved && timelineUpdateInput(r.data.row, d)) {
        setExisting(r.data.row)
        setError({ text: planAlreadySavedMsg(), conflict: false, warn: true })
        return
      }
      notify({ ok: true, text: base ? 'บันทึกการแก้ไขแล้ว' : r.data.already_saved ? 'แถวนี้บันทึกไว้แล้ว' : 'เพิ่มในลำดับงานแล้ว' })
      onClose()
    } finally {
      setBusy(false)
    }
  }

  const overnight = timelineOvernight({ time_at: d.time_at || null, time_end: d.time_end || null })
  return (
    <DialogShell
      title={base ? 'แก้ไขลำดับงาน' : 'เพิ่มลำดับงาน'}
      icon={<Clock {...ICON_SM} />}
      busy={busy}
      onClose={onClose}
      footer={
        <>
          <PlanDialogErrorBox error={error} onClose={onClose} />
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:items-center sm:justify-end">
            {row && (
              <div className="flex gap-2 sm:mr-auto">
                <button type="button" className="btn-ghost" onClick={() => onHistory(row)} disabled={busy}>
                  <History {...ICON_SM} />
                  ประวัติ
                </button>
                <button type="button" className="btn-danger-soft" onClick={() => onDelete(row)} disabled={busy || locked}>
                  <Trash2 {...ICON_SM} />
                  ลบ
                </button>
              </div>
            )}
            <button type="button" className="btn-secondary" onClick={onClose} disabled={busy}>ยกเลิก</button>
            <button type="button" className="btn-primary" onClick={() => void save()} disabled={busy || locked || !!error?.conflict}>
              {busy && <Loader2 {...ICON_SM} className="animate-spin" />}
              {base ? 'บันทึก' : 'เพิ่ม'}
            </button>
          </div>
        </>
      }
    >
      <div className="grid grid-cols-2 gap-3">
        <div>
          <label className="field-label" htmlFor="plan-tl-at">เวลาเริ่ม</label>
          <input id="plan-tl-at" type="time" className="input" value={d.time_at} onChange={e => set('time_at', e.target.value)} disabled={locked} />
        </div>
        <div>
          <label className="field-label" htmlFor="plan-tl-end">ถึงเวลา</label>
          <input id="plan-tl-end" type="time" className="input" value={d.time_end} onChange={e => set('time_end', e.target.value)} disabled={locked} />
        </div>
      </div>
      {overnight && <p className="field-hint -mt-2">เวลาจบน้อยกว่าเวลาเริ่ม = เลยเที่ยงคืนไปวันถัดไป</p>}
      <div>
        <label className="field-label" htmlFor="plan-tl-act">กิจกรรม *</label>
        <input
          id="plan-tl-act"
          className="input"
          value={d.activity}
          maxLength={PLAN_TEXT_MAX.activity + 20}
          onChange={e => set('activity', e.target.value)}
          disabled={locked}
          placeholder="เช่น ตั้งขบวนขันหมาก"
        />
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <label className="field-label" htmlFor="plan-tl-person">ผู้ดูแล / ผู้ติดต่อ</label>
          <input
            id="plan-tl-person"
            className="input"
            value={d.person}
            maxLength={PLAN_TEXT_MAX.person + 10}
            onChange={e => set('person', e.target.value)}
            disabled={locked}
          />
        </div>
        <div>
          <label className="field-label" htmlFor="plan-tl-phone">เบอร์โทร</label>
          <input
            id="plan-tl-phone"
            className="input"
            type="tel"
            inputMode="tel"
            autoComplete="off"
            value={d.phone}
            maxLength={40}
            onChange={e => set('phone', e.target.value)}
            onBlur={() => set('phone', planPhoneClean(d.phone))}
            disabled={locked}
          />
        </div>
      </div>
      <div>
        <label className="field-label" htmlFor="plan-tl-note">หมายเหตุ</label>
        <textarea
          id="plan-tl-note"
          className="input"
          rows={3}
          value={d.note}
          maxLength={PLAN_TEXT_MAX.timelineNote + 50}
          onChange={e => set('note', e.target.value)}
          disabled={locked}
        />
      </div>
    </DialogShell>
  )
}
