'use client'
// ===== แท็บ "วางแผนงาน" (วางแผนงานแต่งทั้งงาน) — โครงแท็บ + ส่วนย่อย =====
// - ส่วนย่อย: ภาพรวม · เช็คลิสต์ · เวนเดอร์ · งบ & การจ่ายเงิน · ลำดับงานวันจริง · ของที่ต้องเตรียม
//   เปิดส่วนไหนครั้งแรกค่อยสร้าง แล้วเก็บไว้ (ซ่อนด้วย hidden) — สลับกลับไม่โหลด/ไม่ล้างสิ่งที่พิมพ์ค้าง
//   ส่วนที่เลือกล่าสุดจำไว้ต่องาน (sessionStorage) ; ส่วนไหนพัง แสดงข้อความเฉพาะส่วนนั้น ส่วนอื่นใช้ต่อได้
// - ข้อมูลทั้งหมดมาจาก usePlan (wplan_get ชุดเดียว) ; ผู้ไม่มีสิทธิ์ยอดเงินได้ข้อมูลที่ตัดยอดเงินออกจากเซิร์ฟเวอร์แล้ว
// - สถานะ: กำลังโหลด / ยังไม่รัน fix-33 / ไม่มีสิทธิ์ / โหลดไม่สำเร็จ ; งานเก็บถาวร/ลบข้อมูลส่วนตัว = ดูได้อย่างเดียว
// - ปุ่ม "นำเข้าจากชีต" ปุ่มเดียว — เลือกชนิดให้ตามส่วนที่เปิดอยู่ (เปลี่ยนได้ในหน้าต่างนำเข้า)
// - หน้าต่างที่ใช้ร่วม: จัดการหมวด · ประวัติ · นำเข้าจากชีต (แท็บนี้เป็นเจ้าของ เพื่อให้ทุกส่วนเปิดได้)
import { Component, useCallback, useEffect, useState, type ReactNode } from 'react'
import { Backpack, Clock, FileSpreadsheet, LayoutDashboard, ListChecks, RefreshCw, Store, Wallet } from 'lucide-react'
import TabBar, { tabPanelProps, type TabDef } from '@/components/wedding/settings/TabBar'
import PageToast, { useToast } from '@/components/wedding/settings/PageToast'
import MigrationNotice from '@/components/pos/MigrationNotice'
import { ICON_SM } from '@/components/theme/icons'
import { useSeatEvent } from '@/components/seating/store/EventStore'
import {
  FIX33_MISSING_MSG, PLAN_LOCKED_ARCHIVED_MSG, PLAN_LOCKED_PURGED_MSG, PLAN_SUB_TABS, PLAN_SUB_TAB_LABEL, PLAN_SYNC_ERROR_MSG,
  parsePlanSubTab,
  type PlanBundle, type PlanEventInfo, type PlanImportKind, type PlanImportResult, type PlanLogEntity, type PlanPanelProps,
  type PlanSubTab, type PlanToast,
} from './contract'
import { usePlan } from './usePlan'
import OverviewPanel from './overview/OverviewPanel'
import ChecklistPanel from './checklist/ChecklistPanel'
import VendorsPanel from './vendors/VendorsPanel'
import BudgetPanel from './budget/BudgetPanel'
import TimetablePanel from './timetable/TimetablePanel'
import KitPanel from './kit/KitPanel'
import CategoryManagerDialog from './budget/CategoryManagerDialog'
import PlanHistoryDialog from './budget/PlanHistoryDialog'
import PlanImportDialog from './import/PlanImportDialog'

const ID_PREFIX = 'seat-plan'
export const PLAN_DENIED_MSG = 'บัญชีนี้ยังไม่มีสิทธิ์ใช้แท็บวางแผนงาน — ติดต่อผู้จัดการร้าน'

const SUB_ICON = {
  overview: LayoutDashboard,
  checklist: ListChecks,
  vendors: Store,
  budget: Wallet,
  timetable: Clock,
  kit: Backpack,
} as const

type ImportKind = Exclude<PlanImportKind, 'categories'>

/** ชนิดที่เลือกไว้ให้ในหน้าต่างนำเข้า ตามส่วนที่เปิดอยู่ (งบ: ไม่มีสิทธิ์ยอดเงิน → เช็คลิสต์) */
export function importKindFor(sub: PlanSubTab, canMoney: boolean): ImportKind {
  switch (sub) {
    case 'vendors': return 'vendors'
    case 'budget': return canMoney ? 'payments' : 'tasks'
    case 'timetable': return 'timeline'
    case 'kit': return 'kit'
    default: return 'tasks'
  }
}

/** ป้ายจุดเตือนบนแท็บย่อย: เช็คลิสต์มีงานเลยกำหนด / มีรายการจ่ายเลยกำหนด */
export function planSubDots(data: Pick<PlanBundle, 'summary'> | null): Partial<Record<PlanSubTab, boolean>> {
  if (!data) return {}
  return {
    checklist: data.summary.tasks.overdue > 0,
    budget: (data.summary.money?.overdue_count ?? 0) > 0,
  }
}

/** ข้อความโทสต์หลังนำเข้า */
export function importDoneText(r: Pick<PlanImportResult, 'created' | 'counts' | 'already_imported'>): string {
  if (r.already_imported) return `นำเข้าชุดนี้ไปแล้ว (${r.created.toLocaleString('en-US')} รายการ)`
  return `นำเข้า ${r.created.toLocaleString('en-US')} รายการ (ข้าม ${r.counts.duplicate.toLocaleString('en-US')} รายการที่ซ้ำ)`
}

function storageKey(eventId: string): string {
  return `seat-plan-sub:${eventId}`
}

function readSub(eventId: string): PlanSubTab {
  if (!eventId || typeof window === 'undefined') return 'overview'
  try {
    return parsePlanSubTab(window.sessionStorage.getItem(storageKey(eventId)))
  } catch {
    return 'overview'
  }
}

/** กันส่วนย่อยที่พังไม่ให้ทั้งแท็บพัง */
class PanelGuard extends Component<{ name: string; children: ReactNode }, { failed: boolean }> {
  state = { failed: false }
  static getDerivedStateFromError(): { failed: boolean } { return { failed: true } }
  componentDidCatch(): void { /* ข้อความแสดงในส่วนนั้นแทน */ }
  render(): ReactNode {
    if (!this.state.failed) return this.props.children
    return (
      <div className="alert-err" role="alert">
        <div className="min-w-0 space-y-2">
          <p>ส่วน &quot;{this.props.name}&quot; แสดงผลไม่ได้ — ส่วนอื่นยังใช้ได้ตามปกติ</p>
          <button type="button" className="btn-secondary" onClick={() => this.setState({ failed: false })}>ลองใหม่</button>
        </div>
      </div>
    )
  }
}

type HistoryReq = { entity: PlanLogEntity; entityId: string | null; title: string }

export default function PlanTab({ active }: { active: boolean }): JSX.Element {
  const { event, parties } = useSeatEvent()
  const eventId = event?.id ?? ''
  const plan = usePlan(eventId, active)
  const [sub, setSub] = useState<PlanSubTab>('overview')
  const [visited, setVisited] = useState<ReadonlySet<PlanSubTab>>(() => new Set<PlanSubTab>(['overview']))
  const [catsOpen, setCatsOpen] = useState(false)
  const [history, setHistory] = useState<HistoryReq | null>(null)
  const [importKind, setImportKind] = useState<ImportKind | null>(null)
  const [toast, setToast] = useToast()

  // ส่วนที่เลือกล่าสุดของงานนี้ (อ่านหลังแสดงผลครั้งแรก — server/client ตรงกัน)
  useEffect(() => {
    if (!eventId) return
    const s = readSub(eventId)
    setSub(s)
    setVisited(new Set<PlanSubTab>([s]))
    setCatsOpen(false)
    setHistory(null)
    setImportKind(null)
  }, [eventId])

  const go = useCallback((s: PlanSubTab) => {
    setSub(s)
    setVisited(cur => (cur.has(s) ? cur : new Set<PlanSubTab>([...Array.from(cur), s])))
    if (eventId) {
      try { window.sessionStorage.setItem(storageKey(eventId), s) } catch { /* โหมดส่วนตัว — ไม่จำก็ได้ */ }
    }
  }, [eventId])

  const notify = useCallback((t: PlanToast) => setToast(t), [setToast])
  const openCategories = useCallback(() => setCatsOpen(true), [])
  const openImport = useCallback((k: ImportKind) => setImportKind(k), [])
  const openHistory = useCallback((entity: PlanLogEntity, entityId: string | null, title: string) => setHistory({ entity, entityId, title }), [])

  if (!event) return <div className="empty-state">กำลังโหลด...</div>

  const data = plan.data
  const eventInfo: PlanEventInfo = event

  if (plan.status === 'missing') {
    return <MigrationNotice title="ยังใช้แท็บวางแผนงานไม่ได้" message={FIX33_MISSING_MSG} />
  }
  if (plan.status === 'denied') {
    return (
      <div className="card empty-state">
        <p className="empty-state-title">ยังใช้แท็บวางแผนงานไม่ได้</p>
        <p>{PLAN_DENIED_MSG}</p>
      </div>
    )
  }
  if (!data) {
    if (plan.status === 'error') {
      return (
        <div className="alert-err" role="alert">
          <div className="min-w-0 space-y-2">
            <p className="break-words">{plan.error ?? 'โหลดข้อมูลไม่สำเร็จ'}</p>
            <button type="button" className="btn-secondary" onClick={() => void plan.reload()}>
              <RefreshCw {...ICON_SM} />
              ลองใหม่
            </button>
          </div>
        </div>
      )
    }
    return (
      <div className="space-y-3" role="status" aria-label="กำลังโหลดแท็บวางแผนงาน">
        <div className="card skeleton h-24" />
        <div className="card skeleton h-24" />
        <div className="card skeleton h-24" />
      </div>
    )
  }

  const locked = data.access.locked || event.archived || !!event.purged_at
  const lockMsg = event.purged_at || data.access.lock_reason === 'purged'
    ? PLAN_LOCKED_PURGED_MSG
    : locked
      ? PLAN_LOCKED_ARCHIVED_MSG
      : null
  const dots = planSubDots(data)
  const tabs: TabDef<PlanSubTab>[] = PLAN_SUB_TABS.map(k => ({ key: k, label: PLAN_SUB_TAB_LABEL[k], icon: SUB_ICON[k], dot: !!dots[k], dotLabel: "มีรายการเลยกำหนด" }))
  const panelProps: PlanPanelProps = {
    event: eventInfo,
    data,
    locked,
    run: plan.run,
    reload: plan.reload,
    notify,
    openCategories,
    openImport,
    openHistory,
  }
  const synced = plan.lastSyncAt ? new Date(plan.lastSyncAt) : null

  function panel(k: PlanSubTab): ReactNode {
    switch (k) {
      case 'overview': return <OverviewPanel {...panelProps} parties={parties} onGo={go} />
      case 'checklist': return <ChecklistPanel {...panelProps} />
      case 'vendors': return <VendorsPanel {...panelProps} />
      case 'budget': return <BudgetPanel {...panelProps} />
      case 'timetable': return <TimetablePanel {...panelProps} />
      case 'kit': return <KitPanel {...panelProps} />
    }
  }

  return (
    <div className="space-y-4">
      <div className="lift-scroll">
        <TabBar tabs={tabs} value={sub} onChange={go} idPrefix={ID_PREFIX} label="ส่วนของแท็บวางแผนงาน" />
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex min-w-0 flex-wrap items-center gap-2">
          {plan.syncError ? (
            <button type="button" className="chip border bg-amber-50 text-amber-800 border-amber-200 min-h-[44px]" onClick={() => void plan.reload()}>
              <RefreshCw {...ICON_SM} />
              {PLAN_SYNC_ERROR_MSG}
            </button>
          ) : synced ? (
            <span className="hidden text-xs text-gray-600 sm:inline">
              อัปเดต {String(synced.getHours()).padStart(2, '0')}:{String(synced.getMinutes()).padStart(2, '0')}
            </span>
          ) : null}
        </div>
        <button
          type="button"
          className="btn-secondary"
          disabled={locked}
          onClick={() => openImport(importKindFor(sub, data.access.can_money))}
        >
          <FileSpreadsheet {...ICON_SM} />
          นำเข้าจากชีต
        </button>
      </div>

      {lockMsg && <p className="alert-warn" role="status">{lockMsg}</p>}

      {PLAN_SUB_TABS.map(k => (
        <div key={k} {...tabPanelProps(ID_PREFIX, k)} hidden={k !== sub}>
          {visited.has(k) && <PanelGuard name={PLAN_SUB_TAB_LABEL[k]}>{panel(k)}</PanelGuard>}
        </div>
      ))}

      {catsOpen && (
        <CategoryManagerDialog event={eventInfo} data={data} locked={locked} run={plan.run} notify={notify} onClose={() => setCatsOpen(false)} />
      )}
      {history && (
        <PlanHistoryDialog
          eventId={event.id}
          entity={history.entity}
          entityId={history.entityId}
          title={history.title}
          data={data}
          run={plan.run}
          onClose={() => setHistory(null)}
        />
      )}
      {importKind && (
        <PlanImportDialog
          event={eventInfo}
          data={data}
          locked={locked}
          initialKind={importKind}
          run={plan.run}
          onClose={() => setImportKind(null)}
          onDone={(r: PlanImportResult) => {
            setImportKind(null)
            notify({ ok: true, text: importDoneText(r) })
          }}
        />
      )}

      <PageToast toast={toast} onClose={() => setToast(null)} />
    </div>
  )
}
