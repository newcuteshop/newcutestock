import type { Metadata } from 'next'
import { createClient } from '@/lib/supabase/server'
import { requireCarManager } from '@/lib/auth/permissions'
import { loadCarBrand } from '@/lib/carsServer'
import { isMigrationMissing } from '@/lib/migration'
import MigrationNotice from '@/components/pos/MigrationNotice'
import { CARS_MISSING_MSG, parseCarBoot } from '@/lib/cars'
import { carErrorText } from '@/lib/carsRpc'
import SettingsClient from '@/components/cars/settings/SettingsClient'

const TITLE = 'ตั้งค่าร้าน'
export const dynamic = 'force-dynamic'
export async function generateMetadata(): Promise<Metadata> {
  const { shopName } = await loadCarBrand(createClient())
  return { title: { absolute: `${TITLE} · ${shopName}` } }
}

export default async function CarSettingsPage() {
  const session = await requireCarManager()
  const { data, error } = await createClient().rpc('car_boot')
  if (error && isMigrationMissing(error)) return <MigrationNotice title={TITLE} message={CARS_MISSING_MSG} />
  // อ่านตั้งค่าไม่ได้ = ห้ามเปิดฟอร์มด้วยค่าเริ่มต้น (กดบันทึกแล้วจะทับค่าจริงของร้าน)
  if (error) throw new Error(carErrorText(error))
  const raw = (data as { settings?: unknown } | null)?.settings
  if (!raw || typeof raw !== 'object') throw new Error('อ่านการตั้งค่าร้านไม่ได้ ลองโหลดหน้าใหม่')
  return (
    <div className="space-y-4 sm:space-y-6">
      <div className="page-header">
        <div className="min-w-0"><h1 className="page-title">{TITLE}</h1><p className="page-subtitle">ข้อมูลร้าน เงิน กติกาเช่า งานส่ง-รับรถ และข้อสัญญา</p></div>
      </div>
      <SettingsClient boot={parseCarBoot(data)} canUsers={session.role === 'admin' || session.permissions.users === true} />
    </div>
  )
}
