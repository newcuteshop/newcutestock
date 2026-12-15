'use client'
// ===== ป็อปอัปเพิ่ม/แก้ไข "ของที่ต้องเตรียม" =====
// สร้างใหม่ = client_id เดิมจนกว่าจะสำเร็จ · แก้ไข = id + updated_at + เฉพาะช่องที่เปลี่ยน
import { useRef, useState } from 'react'
import { Backpack, History, Loader2, Trash2 } from 'lucide-react'
import DialogShell from '@/components/rental/booking/DialogShell'
import { ICON_SM } from '@/components/theme/icons'
import { newUuid } from '@/lib/products'
import {
  PLAN_KIT_GROUPS, PLAN_KIT_GROUP_LABEL, PLAN_MAX_QTY, PLAN_TEXT_MAX, planAlreadySavedMsg,
  type PlanKitGroup, type PlanKitItem, type PlanRunner, type PlanToast,
} from '../contract'
import { PlanDialogErrorBox, PlanSwitch, dialogErrorOf, type PlanDialogError } from '../checklist/planBits'
import { kitCreateInput, kitDraft, kitDraftError, kitUpdateInput, type KitDraft } from './kitModel'

export default function KitDialog({
  eventId, item, grp, locked, run, notify, onClose, onDelete, onHistory,
}: {
  eventId: string
  /** null = เพิ่มรายการใหม่ */
  item: PlanKitItem | null
  /** กลุ่มตั้งต้นของรายการใหม่ */
  grp: PlanKitGroup
  locked: boolean
  run: PlanRunner
  /** โหลดใหม่ทั้งชุด (แถวถูกลบจากเครื่องอื่น) */
  notify: (t: PlanToast) => void
  onClose: () => void
  onDelete: (item: PlanKitItem) => void
  onHistory: (item: PlanKitItem) => void
}) {
  const [d, setD] = useState<KitDraft>(() => kitDraft(item, grp))
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<PlanDialogError | null>(null)
  const clientId = useRef(newUuid())
  /** เพิ่มใหม่แล้วได้ "บันทึกไว้แล้วจากครั้งก่อน" แต่ข้อมูลต่างจากที่กรอก → แก้ไขแถวนั้นแทน (ไม่ทิ้งค่าที่แก้เงียบๆ) */
  const [existing, setExisting] = useState<PlanKitItem | null>(null)
  const base = item ?? existing
  const set = <K extends keyof KitDraft>(k: K, v: KitDraft[K]) => {
    setD(prev => ({ ...prev, [k]: v }))
    setError(null)
  }

  async function save() {
    if (busy || locked) return
    const bad = kitDraftError(d)
    if (bad) { setError({ text: bad, conflict: false }); return }
    const p = base ? kitUpdateInput(base, d) : kitCreateInput(d, clientId.current)
    if (!p) { onClose(); return }
    setBusy(true)
    setError(null)
    try {
      const r = await run('wplan_save_kit_item', { p_event_id: eventId, p })
      if (!r.ok) {
        if (r.missing) { onClose(); return }
        setError(dialogErrorOf(r))
        return
      }
      if (!base && r.data.already_saved && kitUpdateInput(r.data.row, d)) {
        setExisting(r.data.row)
        setError({ text: planAlreadySavedMsg(), conflict: false, warn: true })
        return
      }
      notify({ ok: true, text: base ? 'บันทึกการแก้ไขแล้ว' : r.data.already_saved ? 'รายการนี้บันทึกไว้แล้ว' : `เพิ่ม "${r.data.row.name}" แล้ว` })
      onClose()
    } finally {
      setBusy(false)
    }
  }

  return (
    <DialogShell
      title={base ? 'แก้ไขของที่ต้องเตรียม' : 'เพิ่มของที่ต้องเตรียม'}
      icon={<Backpack {...ICON_SM} />}
      busy={busy}
      onClose={onClose}
      footer={
        <>
          <PlanDialogErrorBox error={error} onClose={onClose} />
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:items-center sm:justify-end">
            {item && (
              <div className="flex gap-2 sm:mr-auto">
                <button type="button" className="btn-ghost" onClick={() => onHistory(item)} disabled={busy}>
                  <History {...ICON_SM} />
                  ประวัติ
                </button>
                <button type="button" className="btn-danger-soft" onClick={() => onDelete(item)} disabled={busy || locked}>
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
      <div>
        <label className="field-label" htmlFor="plan-kit-grp">กลุ่ม</label>
        <select id="plan-kit-grp" className="input" value={d.grp} onChange={e => set('grp', e.target.value as PlanKitGroup)} disabled={locked}>
          {PLAN_KIT_GROUPS.map(g => <option key={g} value={g}>{PLAN_KIT_GROUP_LABEL[g]}</option>)}
        </select>
      </div>
      <div>
        <label className="field-label" htmlFor="plan-kit-name">ของที่ต้องเตรียม *</label>
        <input
          id="plan-kit-name"
          className="input"
          value={d.name}
          maxLength={PLAN_TEXT_MAX.kitName + 20}
          onChange={e => set('name', e.target.value)}
          disabled={locked}
          placeholder="เช่น ผ้าเช็ดหน้า"
        />
      </div>
      <div>
        <label className="field-label" htmlFor="plan-kit-qty">จำนวน</label>
        <input
          id="plan-kit-qty"
          className="input w-32"
          inputMode="numeric"
          value={d.qty}
          maxLength={6}
          onChange={e => set('qty', e.target.value)}
          disabled={locked}
          placeholder="ไม่ระบุ"
        />
        <p className="field-hint">เว้นว่างได้ · 1 ถึง {PLAN_MAX_QTY.toLocaleString('en-US')}</p>
      </div>
      <PlanSwitch label="เตรียมแล้ว" on={d.prepared} onToggle={() => set('prepared', !d.prepared)} disabled={locked} />
      <div>
        <label className="field-label" htmlFor="plan-kit-note">หมายเหตุ</label>
        <textarea
          id="plan-kit-note"
          className="input"
          rows={2}
          value={d.note}
          maxLength={PLAN_TEXT_MAX.kitNote + 30}
          onChange={e => set('note', e.target.value)}
          disabled={locked}
          placeholder="เช่น ฝากไว้กับเพื่อนเจ้าสาว"
        />
      </div>
    </DialogShell>
  )
}
