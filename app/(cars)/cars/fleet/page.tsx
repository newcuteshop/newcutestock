import type { Metadata } from 'next'
import Link from 'next/link'
import { Plus } from 'lucide-react'
import { createClient } from '@/lib/supabase/server'
import { isCarManager, requireCar } from '@/lib/auth/permissions'
import { loadCarBrand } from '@/lib/carsServer'
import { isMigrationMissing } from '@/lib/migration'
import { addDaysToKey, bangkokTodayKey } from '@/lib/format'
import { ICON_SM } from '@/components/theme/icons'
import MigrationNotice from '@/components/pos/MigrationNotice'
import { CARS_MISSING_MSG, parseCarBoot } from '@/lib/cars'
import { carErrorText } from '@/lib/carsRpc'
import FleetClient from '@/components/cars/fleet/FleetClient'
import { AHEAD_DAYS, type CarCalendar } from '@/components/cars/fleet/fleetModel'

const TITLE = 'รถ'
export const dynamic = 'force-dynamic'
export async function generateMetadata(): Promise<Metadata> {
  const { shopName } = await loadCarBrand(createClient())
  return { title: { absolute: `${TITLE} · ${shopName}` } }
}

export default async function CarFleetPage() {
  const session = await requireCar()
  const sb = createClient(), today = bangkokTodayKey()
  const [boot, cal] = await Promise.all([sb.rpc('car_boot'), sb.rpc('car_calendar', { p_from: today, p_to: addDaysToKey(today, AHEAD_DAYS) })])
  const err = boot.error ?? cal.error
  if (err) {
    if (isMigrationMissing(err)) return <MigrationNotice title={TITLE} message={CARS_MISSING_MSG} />
    throw new Error(carErrorText(err))
  }
  const data = parseCarBoot(boot.data)
  return (
    <div className="space-y-4 sm:space-y-6">
      <div className="page-header">
        <div className="min-w-0"><h1 className="page-title">{TITLE}</h1><p className="page-subtitle">สถานะ ราคา เอกสาร และรูปโฆษณาของรถแต่ละคัน</p></div>
        {isCarManager(session) && data.cars.length > 0 && <div className="page-actions"><Link href="/cars/fleet/new" className="btn-primary"><Plus {...ICON_SM} />เพิ่มรถ</Link></div>}
      </div>
      <FleetClient boot={data} cal={cal.data as CarCalendar} />
    </div>
  )
}
