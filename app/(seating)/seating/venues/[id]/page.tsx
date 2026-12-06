import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { requireSeatingManager } from '@/lib/auth/permissions'
import { FIX12_MISSING_MSG, parseSeatVenue } from '@/lib/seating'
import { loadSeatingBrand } from '@/lib/seatingServer'
import MigrationNotice from '@/components/pos/MigrationNotice'
import { seatErrorText, seatMissing } from '@/components/seating/rpc'
import VenueEditorClient from '@/components/seating/venues/VenueEditorClient'

// แก้ผังสถานที่ต้นแบบ 1 ผัง (/seating/venues/<id>) — เฉพาะผู้จัดการ
// id ไม่ใช่ uuid / ไม่พบผัง → not-found.tsx (ในกรอบหลังร้าน)
export const dynamic = 'force-dynamic'

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export async function generateMetadata(): Promise<Metadata> {
  const brand = await loadSeatingBrand(createClient())
  return { title: { absolute: `แก้ผังสถานที่ · ${brand.shopName}` } }
}

export default async function SeatVenueEditPage({ params }: { params: { id: string } }) {
  await requireSeatingManager()
  const id = String(params.id ?? '').toLowerCase()
  if (!UUID_RE.test(id)) notFound()
  const supabase = createClient()
  const { data, error } = await supabase.rpc('seat_get_venue', { p_id: id })
  if (error) {
    if (seatMissing(error)) return <MigrationNotice title="แก้ผังสถานที่" message={FIX12_MISSING_MSG} />
    const msg = seatErrorText(error)
    if (/ไม่พบผังสถานที่/.test(msg)) notFound()
    throw new Error(msg)
  }
  const venue = parseSeatVenue(data)
  if (!venue) notFound()
  return <VenueEditorClient key={venue.id} venue={venue} />
}
