import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { isCarManager, requireCar } from '@/lib/auth/permissions'
import { loadCarBrand } from '@/lib/carsServer'
import { isMigrationMissing } from '@/lib/migration'
import MigrationNotice from '@/components/pos/MigrationNotice'
import { CARS_MISSING_MSG, parseCarBoot, type Rental } from '@/lib/cars'
import { carErrorText } from '@/lib/carsRpc'
import RentalDetailClient from '@/components/cars/detail/RentalDetailClient'

const TITLE = 'ใบเช่า'
const UUID_RE = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i

export const dynamic = 'force-dynamic'
export async function generateMetadata(): Promise<Metadata> {
  const { shopName } = await loadCarBrand(createClient())
  return { title: { absolute: `${TITLE} · ${shopName}` } }
}

// ใบเช่า 1 ใบ: ทุกอย่างของการเช่าครั้งนี้ดูและทำจากหน้านี้
export default async function CarRentalPage({ params }: { params: { id: string } }) {
  const session = await requireCar()
  if (!UUID_RE.test(params.id)) notFound()
  const sb = createClient()
  const [boot, booking] = await Promise.all([sb.rpc('car_boot'), sb.rpc('car_booking', { p_id: params.id.toLowerCase() })])
  const err = boot.error ?? booking.error
  if (err) {
    if (isMigrationMissing(err)) return <MigrationNotice title={TITLE} message={CARS_MISSING_MSG} />
    if (err.code === 'P0002') notFound()
    throw new Error(carErrorText(err))
  }
  const rental = booking.data as Rental
  // key = เปลี่ยนใบแล้วเริ่ม state ใหม่
  return <RentalDetailClient key={rental.id} boot={parseCarBoot(boot.data)} initial={rental} canManage={isCarManager(session)} me={session.user.id} />
}
