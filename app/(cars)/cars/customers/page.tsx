import type { Metadata } from 'next'
import { createClient } from '@/lib/supabase/server'
import { isCarManager, requireCar } from '@/lib/auth/permissions'
import { loadCarBrand } from '@/lib/carsServer'
import { isMigrationMissing } from '@/lib/migration'
import MigrationNotice from '@/components/pos/MigrationNotice'
import { CARS_MISSING_MSG, parseCarBoot } from '@/lib/cars'
import { carErrorText } from '@/lib/carsRpc'
import CustomersClient from '@/components/cars/customers/CustomersClient'
import type { OldData } from '@/components/cars/customers/OldDataTab'

export const dynamic = 'force-dynamic'
export async function generateMetadata(): Promise<Metadata> {
  const { shopName } = await loadCarBrand(createClient())
  return { title: { absolute: `ลูกค้า · ${shopName}` } }
}

// ?tab=ticket (ใครขับวันนั้น) / ?tab=old (ข้อมูลที่ควรลบ) อ่านใน CustomersClient
export default async function CarCustomersPage() {
  const session = await requireCar()
  const manager = isCarManager(session)
  const sb = createClient()
  const [boot, old] = await Promise.all([sb.rpc('car_boot'), manager ? sb.rpc('car_customers', { p_old: true }) : null])
  if (boot.error) {
    if (isMigrationMissing(boot.error)) return <MigrationNotice title="ลูกค้า" message={CARS_MISSING_MSG} />
    throw new Error(carErrorText(boot.error))
  }
  return <CustomersClient boot={parseCarBoot(boot.data)} canManage={manager} initialOld={old && !old.error ? (old.data as OldData) : null} />
}
