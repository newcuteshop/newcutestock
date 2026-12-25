'use client'
// ===== ร้านผังงานแต่ง: กรอบหน้างาน 1 งาน (/seating/events/[id]) — หัวงาน + แท็บ ผัง/แขก/หน้างาน/ซอง/วางแผนงาน/พิมพ์/สรุป =====
// - ข้อมูลทั้งหมดอยู่ใน SeatEventProvider (แท็บอ่านด้วย useSeatEvent())
// - เปลี่ยนแท็บ = เปลี่ยน ?tab= ด้วย router.replace (ไม่เลื่อนหน้า ไม่เพิ่มประวัติ) ; แท็บที่เคยเปิดแล้วยังอยู่ (ซ่อนด้วย hidden)
//   → ตัวแก้ผังไม่เสียประวัติย้อนกลับ/ทำซ้ำเมื่อสลับไปแท็บอื่นแล้วกลับมา
// - ฐานข้อมูลยังไม่มีระบบนี้ → MigrationNotice (FIX12_MISSING_MSG) ; งานถูกลบ → แจ้ง + ลิงก์กลับรายการงาน
import { useCallback, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import clsx from 'clsx'
import {
  AlertTriangle, ArrowLeft, BarChart3, CalendarDays, ClipboardList, Copy, ExternalLink, LayoutGrid, Loader2, Mail, MapPin, Printer, RefreshCw,
  ScanLine, Users,
} from 'lucide-react'
import TabBar, { tabPanelProps, type TabDef } from '@/components/wedding/settings/TabBar'
import MigrationNotice from '@/components/pos/MigrationNotice'
import { ICON_SM } from '@/components/theme/icons'
import { formatThaiDayLong } from '@/lib/format'
import {
  FIX12_MISSING_MSG, STATUS_LABEL, coupleTitle, seatAbsUrl, seatBaseUrl, seatEventPath,
} from '@/lib/seating'
import { copyText } from '@/components/seating/rpc'
import { SeatEventProvider, useSeatEvent } from '@/components/seating/store/EventStore'
import LayoutTab from '@/components/seating/editor/LayoutTab'
import GuestsTab from '@/components/seating/guests/GuestsTab'
import OnsiteTab from '@/components/seating/onsite/OnsiteTab'
import EnvelopesTab from '@/components/seating/envelopes/EnvelopesTab'
import PlanTab from '@/components/seating/plan/PlanTab'
import { PLAN_TAB_LABEL } from '@/components/seating/plan/contract'
import PrintTab from '@/components/seating/print/PrintTab'
import SummaryTab from '@/components/seating/summary/SummaryTab'

// 15/12/2569 +แท็บ "วางแผนงาน" (plan) ต่อจากจัดการซอง — ต้องรัน supabase-fix-33-seating-plan.sql (ยังไม่รัน = แท็บนั้นแจ้งเอง แท็บอื่นใช้ได้ปกติ)
// รายการแท็บชุดเดียวกันอยู่ใน app/(seating)/seating/events/[id]/page.tsx ด้วย (หน้า server import ค่าจากไฟล์ 'use client' นี้ไม่ได้)
export type SeatEventTab = 'layout' | 'guests' | 'onsite' | 'envelopes' | 'plan' | 'print' | 'summary'
export const SEAT_EVENT_TABS: readonly SeatEventTab[] = ['layout', 'guests', 'onsite', 'envelopes', 'plan', 'print', 'summary']

/** ค่า ?tab= → แท็บ (ไม่รู้จัก/ไม่มี = ผัง) */
export function parseSeatEventTab(v: unknown): SeatEventTab {
  return typeof v === 'string' && (SEAT_EVENT_TABS as readonly string[]).includes(v) ? (v as SeatEventTab) : 'layout'
}

// 10/12/2569 ผัง → ผังภาพรวมงาน (ดูแขกตามโต๊ะ ; แก้ผังที่เมนูผังสถานที่)
// 09/12/2569 บอสเปลี่ยนชื่อแท็บ: แขก → จัดการแขก · หน้างาน → จุดต้อนรับ · ซอง → จัดการซอง · พิมพ์/QR → QR รายละเอียดของงานต่างๆ
const TABS: readonly TabDef<SeatEventTab>[] = [
  { key: 'layout', label: 'ผังภาพรวมงาน', icon: LayoutGrid },
  { key: 'guests', label: 'จัดการแขก', icon: Users },
  { key: 'onsite', label: 'จุดต้อนรับ', icon: ScanLine },
  { key: 'envelopes', label: 'จัดการซอง', icon: Mail },
  { key: 'plan', label: PLAN_TAB_LABEL, icon: ClipboardList },
  { key: 'print', label: 'QR รายละเอียดของงานต่างๆ', icon: Printer },
  { key: 'summary', label: 'สรุป & ตั้งค่างาน', icon: BarChart3 },
]

const PANELS: Record<SeatEventTab, (p: { active: boolean }) => JSX.Element> = {
  layout: LayoutTab,
  guests: GuestsTab,
  onsite: OnsiteTab,
  envelopes: EnvelopesTab,
  plan: PlanTab,
  print: PrintTab,
  summary: SummaryTab,
}

const ID_PREFIX = 'seat-event'

export default function EventShell({
  eventId, canManage, initialTab = 'layout',
}: {
  eventId: string
  canManage: boolean
  initialTab?: SeatEventTab
}) {
  return (
    <SeatEventProvider key={eventId} eventId={eventId} canManage={canManage}>
      <ShellInner eventId={eventId} initialTab={initialTab} />
    </SeatEventProvider>
  )
}

function ShellInner({ eventId, initialTab }: { eventId: string; initialTab: SeatEventTab }) {
  const router = useRouter()
  const store = useSeatEvent()
  const [tab, setTab] = useState<SeatEventTab>(initialTab)
  const [visited, setVisited] = useState<ReadonlySet<SeatEventTab>>(() => new Set([initialTab]))
  const [copyMsg, setCopyMsg] = useState<string | null>(null)

  const changeTab = useCallback((next: SeatEventTab) => {
    setTab(next)
    setVisited(cur => (cur.has(next) ? cur : new Set(cur).add(next)))
    router.replace(`/seating/events/${encodeURIComponent(eventId)}?tab=${next}`, { scroll: false })
  }, [router, eventId])

  const { status, event, error, settings, syncError } = store

  if (status === 'loading') return <ShellSkeleton />
  if (status === 'missing') return <MigrationNotice title="งานแต่ง" message={FIX12_MISSING_MSG} />
  if (status === 'gone') {
    return (
      <div className="card p-5 sm:p-6 max-w-lg space-y-3" role="alert">
        <h1 className="page-title">ไม่พบงานนี้</h1>
        <p className="text-gray-600">งานนี้อาจถูกลบไปแล้วจากเครื่องอื่น</p>
        <Link href="/seating" className="btn-secondary w-fit">
          <ArrowLeft {...ICON_SM} />
          กลับไปรายการงาน
        </Link>
      </div>
    )
  }
  if (status === 'error' || !event) {
    return (
      <div className="space-y-3">
        <div role="alert" className="alert-err">
          <AlertTriangle {...ICON_SM} />
          <p className="min-w-0 break-words">{error ?? 'โหลดข้อมูลงานไม่สำเร็จ'}</p>
        </div>
        <button type="button" className="btn-secondary" onClick={() => void store.reload()}>
          <RefreshCw {...ICON_SM} />
          โหลดใหม่
        </button>
      </div>
    )
  }

  const statusText = event.archived ? 'เก็บถาวรแล้ว' : STATUS_LABEL[event.status]
  const canOpenGuest = event.public_state === 'ok' && !!event.slug

  async function copyGuestLink() {
    if (!event) return
    const url = seatAbsUrl(seatBaseUrl(settings), seatEventPath(event.slug))
    const ok = await copyText(url)
    setCopyMsg(ok ? 'คัดลอกลิงก์หน้าแขกแล้ว' : 'คัดลอกไม่สำเร็จ — เปิดแท็บ "สรุป & ตั้งค่างาน" แล้วกดค้างที่ลิงก์เพื่อคัดลอกเอง')
    window.setTimeout(() => setCopyMsg(null), 4000)
  }

  return (
    <div className="space-y-4 sm:space-y-5">
      <div className="page-header">
        <div className="min-w-0 space-y-1">
          <h1 className="page-title break-words">{coupleTitle(event)}</h1>
          <p className="page-subtitle flex flex-wrap items-center gap-x-3 gap-y-1">
            <span className="inline-flex items-center gap-1.5">
              <CalendarDays {...ICON_SM} aria-hidden="true" />
              {formatThaiDayLong(event.event_date)}
              {event.start_time ? ` เวลา ${event.start_time} น.` : ''}
            </span>
            {event.venue_name && (
              <span className="inline-flex min-w-0 items-center gap-1.5">
                <MapPin {...ICON_SM} aria-hidden="true" />
                <span className="min-w-0 break-words">{event.venue_name}</span>
              </span>
            )}
            <span
              className={clsx(
                'chip',
                event.public_state === 'ok' && !event.archived ? 'bg-green-50 text-green-700' : 'bg-gray-100 text-gray-700',
              )}
            >
              {statusText}
            </span>
          </p>
        </div>
        <div className="page-actions">
          {canOpenGuest && (
            <a href={seatEventPath(event.slug)} className="btn-secondary whitespace-nowrap">
              <ExternalLink {...ICON_SM} />
              เปิดหน้าแขก
            </a>
          )}
          <button type="button" className="btn-secondary whitespace-nowrap" onClick={() => void copyGuestLink()} disabled={!event.slug}>
            <Copy {...ICON_SM} />
            คัดลอกลิงก์หน้าแขก
          </button>
        </div>
      </div>

      <p aria-live="polite" className={clsx('text-sm', copyMsg ? 'text-gray-700' : 'sr-only')}>{copyMsg ?? ''}</p>

      {syncError && (
        <button type="button" onClick={() => void store.sync()} className="alert-warn w-full text-left">
          <RefreshCw {...ICON_SM} />
          <span>{syncError}</span>
        </button>
      )}

      <div className="lift-scroll">
        <TabBar tabs={TABS} value={tab} onChange={changeTab} idPrefix={ID_PREFIX} label="ส่วนของงาน" />
      </div>

      {TABS.map(t => {
        if (!visited.has(t.key)) return null
        const Panel = PANELS[t.key]
        const active = t.key === tab
        return (
          <div key={t.key} {...tabPanelProps(ID_PREFIX, t.key)} hidden={!active}>
            <Panel active={active} />
          </div>
        )
      })}
    </div>
  )
}

function ShellSkeleton() {
  return (
    <div className="space-y-4 sm:space-y-5" role="status" aria-busy="true">
      <span className="sr-only">กำลังโหลดข้อมูลงาน...</span>
      <div className="page-header">
        <div className="min-w-0 space-y-2">
          <div className="skeleton h-7 sm:h-8 w-56 max-w-full" />
          <div className="skeleton h-4 w-72 max-w-full" />
        </div>
      </div>
      <div className="flex flex-wrap gap-2">
        {[...Array(7)].map((_, i) => <div key={i} className="skeleton h-11 w-24 rounded-lg" />)}
      </div>
      <div className="card p-4 sm:p-5 flex items-center gap-2 text-gray-600">
        <Loader2 {...ICON_SM} className="animate-spin" />
        กำลังโหลด...
      </div>
    </div>
  )
}
