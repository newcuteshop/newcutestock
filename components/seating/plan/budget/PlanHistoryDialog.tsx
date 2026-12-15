'use client'
// ===== แท็บ "วางแผนงาน": ประวัติการแก้ไข (wplan_history) — ใหม่สุดก่อน ไม่เกิน 300 รายการ =====
// - เปิดจากแถว (entityId) = ประวัติของรายการนั้น ; เปิดทั้งชนิด (entityId = null) เลือกดู "ทุกอย่างในงานนี้" ได้
// - แถวเรื่องเงิน (money) เห็นเฉพาะผู้มีสิทธิ์ยอดเงิน — เซิร์ฟเวอร์กรองให้ ; เปิดประวัติรายการจ่ายโดยไม่มีสิทธิ์ = ข้อความปฏิเสธ
import { useCallback, useEffect, useRef, useState } from 'react'
import { History, Loader2, RefreshCw } from 'lucide-react'
import DialogShell, { DialogMessage } from '@/components/rental/booking/DialogShell'
import { ICON_SM } from '@/components/theme/icons'
import { formatThaiDate, formatThaiDateTime } from '@/lib/format'
import {
  PLAN_BUDGET_MODE_LABEL, PLAN_IMPORT_KIND_LABEL, PLAN_KIT_GROUP_LABEL, PLAN_LIMITS, PLAN_LOG_ACTION_LABEL, PLAN_OWNER_LABEL,
  PLAN_PAY_METHOD_LABEL, PLAN_PERIOD_LABEL, PLAN_TASK_STATUS_LABEL, PLAN_VENDOR_STATUS_LABEL, planCategoryName, planIsDayKey, planMoney,
  type PlanBundle, type PlanHistoryDialogProps, type PlanLogEntity, type PlanLogRow,
} from '../contract'

const ENTITY_LABEL: Readonly<Record<PlanLogEntity, string>> = {
  book: 'งบ/โควตา',
  category: 'หมวด',
  task: 'เช็คลิสต์',
  vendor: 'เวนเดอร์',
  payment: 'รายการจ่าย',
  timeline: 'ลำดับงาน',
  kit: 'ของที่ต้องเตรียม',
  import: 'นำเข้า',
}

/** ชื่อช่องในรายละเอียดประวัติ (ช่องที่ไม่รู้จักแสดงชื่อเดิม) */
const FIELD_LABEL: Readonly<Record<string, string>> = {
  title: 'ชื่อ', name: 'ชื่อ', period: 'ช่วงเวลา', category_id: 'หมวด', owner: 'ผู้รับผิดชอบ', owner_other: 'ผู้รับผิดชอบ (อื่นๆ)',
  due_date: 'วันครบกำหนด', status: 'สถานะ', note: 'หมายเหตุ', contact_name: 'ผู้ติดต่อ', address: 'ที่อยู่', phone: 'เบอร์โทร',
  website: 'เว็บไซต์', line_id: 'LINE', capacity: 'รับแขกได้', price: 'ราคาที่เสนอ', vendor_id: 'เวนเดอร์', amount: 'ยอดเงิน',
  paid_date: 'วันที่จ่าย', paid_method: 'วิธีจ่าย', paid: 'จ่ายแล้ว', time_at: 'เวลา', time_end: 'ถึงเวลา', activity: 'กิจกรรม',
  person: 'ผู้ดูแล', grp: 'กลุ่ม', qty: 'จำนวน', prepared: 'เตรียมแล้ว', hidden: 'ซ่อน', reason: 'เหตุผล', old_reason: 'เหตุผลเดิม',
  quota_groom: 'โควตาฝ่ายเจ้าบ่าว', quota_bride: 'โควตาฝ่ายเจ้าสาว', quota_both: 'โควตาทั้งสองฝ่าย', budget_total: 'งบประมาณตั้งต้น',
  mode: 'ตั้งงบแบบ', percent: 'สัดส่วน (%)', slot: 'รูป', set: 'แนบรูป', count: 'จำนวน', kind: 'ชนิด', created: 'เพิ่ม',
  duplicates: 'ซ้ำ (ข้าม)', categories_created: 'หมวดใหม่', vendors_created: 'เวนเดอร์ใหม่',
}
const MONEY_FIELDS = new Set(['amount', 'price', 'budget_total'])
const SKIP_FIELDS = new Set(['changes'])

/** ค่าในรายละเอียดประวัติ → ข้อความไทยสั้น */
export function historyValue(field: string, v: unknown, data: Pick<PlanBundle, 'categories' | 'vendors'>): string {
  if (v === null || v === undefined || v === '') return 'ว่าง'
  if (typeof v === 'boolean') return v ? 'ใช่' : 'ไม่'
  if (MONEY_FIELDS.has(field)) {
    const n = typeof v === 'number' ? v : typeof v === 'string' && /^-?\d+(\.\d+)?$/.test(v) ? Number(v) : NaN
    return Number.isFinite(n) ? planMoney(n) : String(v)
  }
  if (typeof v === 'string') {
    if (field === 'category_id') return planCategoryName(data.categories, v)
    if (field === 'vendor_id') return data.vendors.find(x => x.id === v)?.name ?? 'เวนเดอร์ที่ถูกลบ'
    if (field === 'period' && v in PLAN_PERIOD_LABEL) return PLAN_PERIOD_LABEL[v as keyof typeof PLAN_PERIOD_LABEL]
    if (field === 'owner' && v in PLAN_OWNER_LABEL) return PLAN_OWNER_LABEL[v as keyof typeof PLAN_OWNER_LABEL]
    if (field === 'status' && v in PLAN_TASK_STATUS_LABEL) return PLAN_TASK_STATUS_LABEL[v as keyof typeof PLAN_TASK_STATUS_LABEL]
    if (field === 'status' && v in PLAN_VENDOR_STATUS_LABEL) return PLAN_VENDOR_STATUS_LABEL[v as keyof typeof PLAN_VENDOR_STATUS_LABEL]
    if (field === 'paid_method' && v in PLAN_PAY_METHOD_LABEL) return PLAN_PAY_METHOD_LABEL[v as keyof typeof PLAN_PAY_METHOD_LABEL]
    if (field === 'grp' && v in PLAN_KIT_GROUP_LABEL) return PLAN_KIT_GROUP_LABEL[v as keyof typeof PLAN_KIT_GROUP_LABEL]
    if (field === 'mode' && v in PLAN_BUDGET_MODE_LABEL) return PLAN_BUDGET_MODE_LABEL[v as keyof typeof PLAN_BUDGET_MODE_LABEL]
    if (field === 'kind' && v in PLAN_IMPORT_KIND_LABEL) return PLAN_IMPORT_KIND_LABEL[v as keyof typeof PLAN_IMPORT_KIND_LABEL]
    if (field === 'slot') return v === 'slip' ? 'สลิป' : v === 'receipt' ? 'ใบเสร็จ' : v
    const text: string = v
    // (ส่งเป็น unknown — ตัวตรวจแบบ type guard จะไม่ตัดชนิดของ text ทิ้งในทางที่ไม่ใช่วันที่)
    if (planIsDayKey(text as unknown)) return formatThaiDate(text)
    return text.length > 80 ? `${text.slice(0, 80)}…` : text
  }
  if (typeof v === 'number') return Number.isFinite(v) ? v.toLocaleString('en-US') : '—'
  if (Array.isArray(v)) return v.map(x => historyValue(field, x, data)).join(' → ')
  if (typeof v === 'object') {
    const o = v as Record<string, unknown>
    // งบรายหมวด {mode, percent, amount}
    if ('mode' in o) {
      const mode = typeof o.mode === 'string' && o.mode in PLAN_BUDGET_MODE_LABEL ? o.mode as keyof typeof PLAN_BUDGET_MODE_LABEL : null
      if (mode === 'percent') return `${String(o.percent ?? '')}%`
      if (mode === 'amount') return historyValue('amount', o.amount, data)
      return 'ยังไม่ตั้ง'
    }
    return Object.entries(o).map(([k, x]) => `${FIELD_LABEL[k] ?? k} ${historyValue(k, x, data)}`).join(' · ')
  }
  return String(v)
}

/** รายละเอียดของแถวประวัติ → บรรทัดภาษาไทย (ช่องที่เปลี่ยน [เดิม, ใหม่] → "ช่อง: เดิม → ใหม่") */
export function historyLines(row: Pick<PlanLogRow, 'detail'>, data: Pick<PlanBundle, 'categories' | 'vendors'>): string[] {
  const d = row.detail
  const lines: string[] = []
  const src = d && typeof d.changes === 'object' && d.changes !== null && !Array.isArray(d.changes) ? { ...d, ...(d.changes as Record<string, unknown>) } : d
  for (const [k, v] of Object.entries(src ?? {})) {
    if (SKIP_FIELDS.has(k)) continue
    const label = FIELD_LABEL[k] ?? k
    if (k === 'old' || k === 'new') continue
    if (Array.isArray(v) && v.length === 2) lines.push(`${label}: ${historyValue(k, v[0], data)} → ${historyValue(k, v[1], data)}`)
    else lines.push(`${label}: ${historyValue(k, v, data)}`)
  }
  if (src && ('old' in src || 'new' in src)) {
    const field = 'budget_total' in src || typeof src.old === 'number' || typeof src.new === 'number' ? 'budget_total' : 'mode'
    lines.push(`${field === 'budget_total' ? 'งบ' : 'ตั้งงบ'}: ${historyValue(field, src.old, data)} → ${historyValue(field, src.new, data)}`)
  }
  return lines
}

type Scope = 'given' | 'all'

export default function PlanHistoryDialog({ eventId, entity, entityId, title, data, run, onClose }: PlanHistoryDialogProps) {
  const [scope, setScope] = useState<Scope>('given')
  const [rows, setRows] = useState<PlanLogRow[] | null>(null)
  const [more, setMore] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)
  const seq = useRef(0)

  const load = useCallback(async () => {
    const my = ++seq.current
    setLoading(true)
    setError(null)
    const res = await run('wplan_history', {
      p_event_id: eventId,
      p_entity: scope === 'all' ? null : entity,
      p_entity_id: scope === 'all' ? null : entityId,
    })
    if (my !== seq.current) return
    setLoading(false)
    if (!res.ok) { setError(res.error); return }
    setRows(res.data.rows)
    setMore(res.data.more)
  }, [run, eventId, entity, entityId, scope])

  useEffect(() => { void load() }, [load])

  return (
    <DialogShell
      title={`ประวัติ: ${title}`}
      subtitle={scope === 'all' ? 'ทุกอย่างในแท็บวางแผนงานของงานนี้' : ENTITY_LABEL[entity]}
      icon={<History {...ICON_SM} />}
      wide
      onClose={onClose}
      footer={
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <button type="button" className="btn-secondary" onClick={onClose}>ปิด</button>
          <button type="button" className="btn-secondary" disabled={loading} onClick={() => void load()}>
            <RefreshCw {...ICON_SM} />
            โหลดใหม่
          </button>
        </div>
      }
    >
      {entityId === null && (
        <div role="group" aria-label="ขอบเขตประวัติ" className="grid grid-cols-2 gap-1 rounded-xl border border-gray-200 bg-white p-1">
          <button type="button" className="chip-toggle lift-hover lift-seg min-h-[44px]" aria-pressed={scope === 'given'} onClick={() => setScope('given')}>
            {ENTITY_LABEL[entity]}
          </button>
          <button type="button" className="chip-toggle lift-hover lift-seg min-h-[44px]" aria-pressed={scope === 'all'} onClick={() => setScope('all')}>
            ทุกอย่างในงานนี้
          </button>
        </div>
      )}
      {loading && rows === null && (
        <p className="flex items-center gap-2 text-gray-600" role="status"><Loader2 {...ICON_SM} className="animate-spin" />กำลังโหลดประวัติ...</p>
      )}
      {error && <DialogMessage tone="err" text={error} />}
      {rows !== null && rows.length === 0 && !error && <p className="empty-state">ยังไม่มีประวัติ</p>}
      {rows !== null && rows.length > 0 && (
        <ol className="space-y-2">
          {rows.map(r => {
            const lines = historyLines(r, data)
            return (
              <li key={r.id} className="card space-y-1 p-3 text-sm">
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                  <span className="chip">{PLAN_LOG_ACTION_LABEL[r.action]}</span>
                  {scope === 'all' && <span className="chip">{ENTITY_LABEL[r.entity]}</span>}
                  <span className="font-medium text-gray-900">{r.actor_name ?? 'ไม่ทราบชื่อ'}</span>
                  <span className="text-gray-600">{formatThaiDateTime(r.at)}</span>
                </div>
                {lines.length > 0 && (
                  <ul className="space-y-0.5 text-gray-700">
                    {lines.map((l, i) => <li key={i} className="break-words">{l}</li>)}
                  </ul>
                )}
              </li>
            )
          })}
        </ol>
      )}
      {more && <p className="field-hint">แสดง {PLAN_LIMITS.historyRows} รายการล่าสุด</p>}
    </DialogShell>
  )
}
