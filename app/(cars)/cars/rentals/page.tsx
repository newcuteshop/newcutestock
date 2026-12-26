import type { Metadata } from 'next'
import Link from 'next/link'
import { Plus } from 'lucide-react'
import MigrationNotice from '@/components/pos/MigrationNotice'
import RentalsClient from '@/components/cars/rentals/RentalsClient'
import { ICON_SM } from '@/components/theme/icons'
import { requireCar } from '@/lib/auth/permissions'
import { CARS_MISSING_MSG, parseCarBoot } from '@/lib/cars'
import { carErrorText } from '@/lib/carsRpc'
import { loadCarBrand } from '@/lib/carsServer'
import { isMigrationMissing } from '@/lib/migration'
import { createClient } from '@/lib/supabase/server'

const TITLE = 'จอง/สัญญาเช่า'
export const dynamic = 'force-dynamic'
export async function generateMetadata(): Promise<Metadata> {
  const { shopName } = await loadCarBrand(createClient())
  return { title: { absolute: `${TITLE} · ${shopName}` } }
}

// รายการใบเช่าทั้งหมด ; ?q= = คำค้นที่ส่งมาจากหน้าอื่น
export default async function CarRentalsPage({ searchParams }: { searchParams: { q?: string | string[] } }) {
  await requireCar()
  const { data, error } = await createClient().rpc('car_boot')
  if (error) {
    if (isMigrationMissing(error)) return <MigrationNotice title={TITLE} message={CARS_MISSING_MSG} />
    throw new Error(carErrorText(error))
  }
  const boot = parseCarBoot(data)
  const q = typeof searchParams.q === 'string' ? searchParams.q.trim().slice(0, 60) : ''
  return (
    <div className="space-y-4 sm:space-y-6">
      <div className="page-header">
        <div className="min-w-0"><h1 className="page-title">{TITLE}</h1><p className="page-subtitle">ค้นหา ดูคิว และเปิดใบเช่าทุกใบ</p></div>
        <div className="page-actions"><Link href="/cars/rentals/new" className="btn-primary"><Plus {...ICON_SM} />จองใหม่</Link></div>
      </div>
      <RentalsClient key={q} cars={boot.cars} serverNow={Date.parse(boot.now) || 0} today={boot.today} manager={boot.manager} initialQ={q} />
    </div>
  )
}
