import type { Metadata } from 'next'
import Link from 'next/link'
import { ArrowLeft } from 'lucide-react'
import { createClient } from '@/lib/supabase/server'
import { isSeatingManager, requireSeating } from '@/lib/auth/permissions'
import { bangkokTodayKey } from '@/lib/format'
import { isMigrationMissing } from '@/lib/migration'
import { FIX12_MISSING_MSG, parseSeatEventSummary, parseSeatList, parseSeatVenue } from '@/lib/seating'
import { loadSeatingBrand } from '@/lib/seatingServer'
import { ICON_SM } from '@/components/theme/icons'
import MigrationNotice from '@/components/pos/MigrationNotice'
import { seatErrorText } from '@/components/seating/rpc'
import NewEventForm from '@/components/seating/events/NewEventForm'

export const dynamic = 'force-dynamic'

const TITLE = 'สร้างงานใหม่'
const SUBTITLE = 'ชื่อบ่าวสาว → วันเวลา → เริ่มจากผังสถานที่ / ห้องเปล่า / คัดลอกงานเดิม'
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export async function generateMetadata(): Promise<Metadata> {
  const brand = await loadSeatingBrand(createClient())
  return { title: { absolute: `${TITLE} · ${brand.shopName}` } }
}

// /seating/events/new[?copy=<id งานต้นแบบ>] — ผังร้าน (seat_list_venues, ผังตั้งต้นของร้านเลือกไว้ก่อน) + งานเดิม (สำหรับคัดลอก)
export default async function NewSeatEventPage({
  searchParams,
}: {
  searchParams: { [key: string]: string | string[] | undefined }
}) {
  const session = await requireSeating()
  const sb = createClient()
  const rawCopy = Array.isArray(searchParams.copy) ? searchParams.copy[0] : searchParams.copy
  const copyId = rawCopy && UUID_RE.test(rawCopy) ? rawCopy.toLowerCase() : null

  const [vRes, eRes] = await Promise.all([
    Promise.resolve(sb.rpc('seat_list_venues', { p_include_archived: false })).catch(err => ({ data: null, error: err })),
    Promise.resolve(sb.rpc('seat_list_events', { p_include_archived: false })).catch(err => ({ data: null, error: err })),
  ])
  if ((vRes.error && isMigrationMissing(vRes.error)) || (eRes.error && isMigrationMissing(eRes.error))) {
    return <MigrationNotice title={TITLE} subtitle={SUBTITLE} message={FIX12_MISSING_MSG} />
  }
  const venues = vRes.error ? [] : parseSeatList(vRes.data, parseSeatVenue)
  const events = eRes.error ? [] : parseSeatList(eRes.data, parseSeatEventSummary)
  const loadError = vRes.error ? seatErrorText(vRes.error) : eRes.error ? seatErrorText(eRes.error) : null

  return (
    <div className="space-y-4 sm:space-y-6">
      <div className="page-header">
        <div className="min-w-0">
          <h1 className="page-title">{TITLE}</h1>
          <p className="page-subtitle">{SUBTITLE}</p>
        </div>
        <div className="page-actions">
          <Link href="/seating" className="btn-secondary">
            <ArrowLeft {...ICON_SM} />
            งานทั้งหมด
          </Link>
        </div>
      </div>
      <NewEventForm venues={venues} events={events} copyId={copyId} today={bangkokTodayKey()} loadError={loadError} canManage={isSeatingManager(session)} />
    </div>
  )
}
