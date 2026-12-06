import type { Metadata } from 'next'
import Link from 'next/link'
import { PlusCircle } from 'lucide-react'
import { createClient } from '@/lib/supabase/server'
import { isSeatingManager, requireSeating } from '@/lib/auth/permissions'
import { bangkokTodayKey } from '@/lib/format'
import { isMigrationMissing } from '@/lib/migration'
import { FIX12_MISSING_MSG, parseSeatEventSummary, parseSeatList } from '@/lib/seating'
import { loadSeatingBrand } from '@/lib/seatingServer'
import { ICON_SM } from '@/components/theme/icons'
import MigrationNotice from '@/components/pos/MigrationNotice'
import { seatErrorText } from '@/components/seating/rpc'
import EventsClient from '@/components/seating/events/EventsClient'

export const dynamic = 'force-dynamic'

const TITLE = 'งานทั้งหมด'
const SUBTITLE = 'งานแต่งที่จัดผังที่นั่ง — ใหม่ล่าสุดอยู่บน'

export async function generateMetadata(): Promise<Metadata> {
  const brand = await loadSeatingBrand(createClient())
  return { title: { absolute: `${TITLE} · ${brand.shopName}` } }
}

// /seating — รายการงาน (seat_list_events: วันงานล่าสุดก่อน) · ผู้จัดการเห็นงานที่เก็บถาวรด้วย
// ยังไม่ได้รัน supabase-fix-12-seating.sql → แจ้งให้รันไฟล์แทนหน้าพัง ; อ่านไม่ได้ด้วยเหตุอื่น → ข้อความ + ปุ่มลองใหม่
export default async function SeatingEventsPage() {
  const session = await requireSeating()
  const manager = isSeatingManager(session)
  const sb = createClient()
  let raw: unknown = null
  let error: unknown = null
  try {
    const res = await sb.rpc('seat_list_events', { p_include_archived: manager })
    raw = res.data
    error = res.error
  } catch (err) {
    error = err
  }
  if (error && isMigrationMissing(error)) {
    return <MigrationNotice title={TITLE} subtitle={SUBTITLE} message={FIX12_MISSING_MSG} />
  }
  const events = error ? [] : parseSeatList(raw, parseSeatEventSummary)

  return (
    <div className="space-y-4 sm:space-y-6">
      <div className="page-header">
        <div className="min-w-0">
          <h1 className="page-title">{TITLE}</h1>
          <p className="page-subtitle">{SUBTITLE}</p>
        </div>
        <div className="page-actions">
          <Link href="/seating/events/new" className="btn-primary">
            <PlusCircle {...ICON_SM} />
            สร้างงานใหม่
          </Link>
        </div>
      </div>
      <EventsClient events={events} manager={manager} today={bangkokTodayKey()} error={error ? seatErrorText(error) : null} />
    </div>
  )
}
