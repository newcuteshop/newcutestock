import type { Metadata } from 'next'
import { createClient } from '@/lib/supabase/server'
import { requireSeatingManager } from '@/lib/auth/permissions'
import { FIX12_MISSING_MSG } from '@/lib/seating'
import { loadSeatingBrand, loadSeatingSettings } from '@/lib/seatingServer'
import MigrationNotice from '@/components/pos/MigrationNotice'
import { seatErrorText } from '@/components/seating/rpc'
import SettingsClient from '@/components/seating/settings/SettingsClient'

export const dynamic = 'force-dynamic'

const TITLE = 'ตั้งค่าร้าน'
const SUBTITLE = 'ชื่อร้าน โลโก้ ช่องทางติดต่อ ที่อยู่เว็บสำหรับ QR ของแขก และค่าเริ่มต้นของงานใหม่'

export async function generateMetadata(): Promise<Metadata> {
  const brand = await loadSeatingBrand(createClient())
  return { title: { absolute: `${TITLE} · ${brand.shopName}` } }
}

// ตั้งค่าร้านผังงานแต่ง — เฉพาะผู้จัดการ (seating_manage) และแอดมิน (พนักงานถูกพากลับ /seating)
// อ่านตั้งค่าไม่ได้ = ห้ามเปิดฟอร์มด้วยค่าเริ่มต้น (กดบันทึกแล้วจะทับค่าจริง) → หน้าข้อผิดพลาดพร้อมปุ่มลองใหม่
export default async function SeatingSettingsPage() {
  await requireSeatingManager()
  const { settings, missing, error } = await loadSeatingSettings(createClient())
  if (missing) return <MigrationNotice title={TITLE} subtitle={SUBTITLE} message={FIX12_MISSING_MSG} />
  if (error) throw new Error(seatErrorText(error))
  return (
    <div className="space-y-4 sm:space-y-6">
      <div className="page-header">
        <div className="min-w-0">
          <h1 className="page-title">{TITLE}</h1>
          <p className="page-subtitle">{SUBTITLE}</p>
        </div>
      </div>
      <SettingsClient initial={settings} />
    </div>
  )
}
