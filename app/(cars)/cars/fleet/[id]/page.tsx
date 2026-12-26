import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { ArrowLeft, Pencil } from 'lucide-react'
import { createClient } from '@/lib/supabase/server'
import { requireCar } from '@/lib/auth/permissions'
import { loadCarBrand } from '@/lib/carsServer'
import { isMigrationMissing } from '@/lib/migration'
import { addDaysToKey, bangkokTodayKey } from '@/lib/format'
import { ICON_SM } from '@/components/theme/icons'
import MigrationNotice from '@/components/pos/MigrationNotice'
import { CARS_MISSING_MSG, carName, parseCarBoot } from '@/lib/cars'
import { carErrorText } from '@/lib/carsRpc'
import CarDetailClient, { type CarHistory } from '@/components/cars/fleet/CarDetailClient'
import { AHEAD_DAYS, type CarCalendar } from '@/components/cars/fleet/fleetModel'

const TITLE = 'รถ'
export const dynamic = 'force-dynamic'
export async function generateMetadata(): Promise<Metadata> {
  const { shopName } = await loadCarBrand(createClient())
  return { title: { absolute: `${TITLE} · ${shopName}` } }
}

export default async function CarDetailPage({ params }: { params: { id: string } }) {
  await requireCar()
  const id = params.id.toLowerCase()
  if (!/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(id)) notFound()
  const sb = createClient(), today = bangkokTodayKey()
  const [boot, history, cal] = await Promise.all([
    sb.rpc('car_boot'), sb.rpc('car_history', { p_car: id }), sb.rpc('car_calendar', { p_from: today, p_to: addDaysToKey(today, AHEAD_DAYS) }),
  ])
  const err = boot.error ?? history.error ?? cal.error
  if (err) {
    if (isMigrationMissing(err)) return <MigrationNotice title={TITLE} message={CARS_MISSING_MSG} />
    throw new Error(carErrorText(err))
  }
  const data = parseCarBoot(boot.data), car = data.cars.find(c => c.id === id)
  if (!car) notFound()
  return (
    <div className="space-y-4 sm:space-y-6">
      <div className="page-header">
        <div className="min-w-0"><h1 className="page-title break-words">{carName(car)}</h1><p className="page-subtitle">{[car.plate, car.province].filter(Boolean).join(' ') || 'ยังไม่ได้ใส่ทะเบียน'}</p></div>
        <div className="page-actions">
          <Link href="/cars/fleet" className="btn-secondary"><ArrowLeft {...ICON_SM} />รายการรถ</Link>
          {data.manager && <Link href={`/cars/fleet/${id}/edit`} className="btn-secondary"><Pencil {...ICON_SM} />แก้ข้อมูล</Link>}
        </div>
      </div>
      <CarDetailClient key={id} boot={data} car={car} history={history.data as CarHistory} cal={cal.data as CarCalendar} />
    </div>
  )
}
