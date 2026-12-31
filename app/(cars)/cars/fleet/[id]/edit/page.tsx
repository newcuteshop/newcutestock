import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { ArrowLeft } from 'lucide-react'
import { createClient } from '@/lib/supabase/server'
import { requireCarManager } from '@/lib/auth/permissions'
import { loadCarBrand } from '@/lib/carsServer'
import { isMigrationMissing } from '@/lib/migration'
import { ICON_SM } from '@/components/theme/icons'
import MigrationNotice from '@/components/pos/MigrationNotice'
import { CARS_MISSING_MSG, carTitle, parseCarBoot } from '@/lib/cars'
import { carErrorText } from '@/lib/carsRpc'
import CarForm from '@/components/cars/fleet/CarForm'

const TITLE = 'แก้ข้อมูลรถ'
export const dynamic = 'force-dynamic'
export async function generateMetadata(): Promise<Metadata> {
  const { shopName } = await loadCarBrand(createClient())
  return { title: { absolute: `${TITLE} · ${shopName}` } }
}

export default async function CarEditPage({ params }: { params: { id: string } }) {
  await requireCarManager()
  const sb = createClient(), id = params.id.toLowerCase()
  const [{ data, error }, past] = await Promise.all([sb.rpc('car_boot'), sb.rpc('car_history', { p_car: id })])
  if (error) {
    if (isMigrationMissing(error)) return <MigrationNotice title={TITLE} message={CARS_MISSING_MSG} />
    throw new Error(carErrorText(error))
  }
  const boot = parseCarBoot(data), car = boot.cars.find(c => c.id === id)
  if (!car) notFound()
  const rows = (past.data as { rows?: unknown } | null)?.rows // อ่านประวัติไม่ได้ = แสดงปุ่มลบตามเดิม ฐานข้อมูลตรวจซ้ำให้
  return (
    <div className="space-y-4 sm:space-y-6">
      <div className="page-header">
        <div className="min-w-0"><h1 className="page-title">{TITLE}</h1><p className="page-subtitle break-words">{carTitle(car)}</p></div>
        <div className="page-actions"><Link href={`/cars/fleet/${car.id}`} className="btn-secondary"><ArrowLeft {...ICON_SM} />กลับหน้ารถ</Link></div>
      </div>
      <CarForm key={car.id} car={car} settings={boot.settings} rented={Array.isArray(rows) && rows.length > 0} />
    </div>
  )
}
