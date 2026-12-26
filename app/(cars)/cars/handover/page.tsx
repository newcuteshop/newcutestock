import type { Metadata } from 'next'
import { createClient } from '@/lib/supabase/server'
import { isCarStaff, requireCarDriver } from '@/lib/auth/permissions'
import { loadCarBrand } from '@/lib/carsServer'
import { isMigrationMissing } from '@/lib/migration'
import { addDaysToKey, bangkokTodayKey } from '@/lib/format'
import { CARS_MISSING_MSG, parseCarBoot } from '@/lib/cars'
import { carErrorText } from '@/lib/carsRpc'
import MigrationNotice from '@/components/pos/MigrationNotice'
import HandoverList from '@/components/cars/handover/HandoverList'
import { LIST_AHEAD, LIST_BACK, type JobRows } from '@/components/cars/handover/model'

const TITLE = 'ส่ง-รับรถ'
export const dynamic = 'force-dynamic'
export async function generateMetadata(): Promise<Metadata> {
  const { shopName } = await loadCarBrand(createClient())
  return { title: { absolute: `${TITLE} · ${shopName}` } }
}

export default async function CarHandoverPage() {
  const session = await requireCarDriver()
  const sb = createClient(), today = bangkokTodayKey()
  const [boot, jobs] = await Promise.all([sb.rpc('car_boot'), sb.rpc('car_calendar', { p_from: addDaysToKey(today, -LIST_BACK), p_to: addDaysToKey(today, LIST_AHEAD) })])
  const err = boot.error ?? jobs.error
  if (err) {
    if (isMigrationMissing(err)) return <MigrationNotice title={TITLE} message={CARS_MISSING_MSG} />
    throw new Error(carErrorText(err))
  }
  return (
    <div className="space-y-4 sm:space-y-6">
      <div className="min-w-0"><h1 className="page-title">{TITLE}</h1><p className="page-subtitle">แตะงานแล้วทำตามทีละขั้น ระบบจำที่ทำค้างไว้ให้</p></div>
      <HandoverList boot={parseCarBoot(boot.data)} initial={jobs.data as JobRows} staff={isCarStaff(session)} />
    </div>
  )
}
