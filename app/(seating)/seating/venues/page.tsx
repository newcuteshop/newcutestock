import type { Metadata } from 'next'
import { createClient } from '@/lib/supabase/server'
import { requireSeatingManager } from '@/lib/auth/permissions'
import { FIX12_MISSING_MSG, parseSeatList, parseSeatVenue } from '@/lib/seating'
import { loadSeatingBrand } from '@/lib/seatingServer'
import MigrationNotice from '@/components/pos/MigrationNotice'
import { seatErrorText, seatMissing } from '@/components/seating/rpc'
import VenuesClient from '@/components/seating/venues/VenuesClient'

// ผังสถานที่ต้นแบบ (/seating/venues) — เฉพาะผู้จัดการ (seating_manage) และแอดมิน
// อ่านผ่าน seat_list_venues (รวมที่เก็บแล้ว — หน้าเลือกแสดง/ซ่อนเอง) ; เขียนผ่าน RPC ในหน้าเท่านั้น
export const dynamic = 'force-dynamic'

const TITLE = 'ผังสถานที่'

export async function generateMetadata(): Promise<Metadata> {
  const brand = await loadSeatingBrand(createClient())
  return { title: { absolute: `${TITLE} · ${brand.shopName}` } }
}

export default async function SeatVenuesPage() {
  await requireSeatingManager()
  const supabase = createClient()
  const { data, error } = await supabase.rpc('seat_list_venues', { p_include_archived: true })
  if (error) {
    if (seatMissing(error)) return <MigrationNotice title={TITLE} message={FIX12_MISSING_MSG} />
    // อ่านไม่ได้ = ห้ามแสดงรายการว่าง (จะดูเหมือนผังหาย) → หน้าข้อผิดพลาดพร้อมปุ่มลองใหม่
    throw new Error(seatErrorText(error))
  }
  return <VenuesClient venues={parseSeatList(data, parseSeatVenue)} />
}
