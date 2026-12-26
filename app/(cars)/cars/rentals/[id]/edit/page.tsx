import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { ArrowLeft } from 'lucide-react'
import MigrationNotice from '@/components/pos/MigrationNotice'
import BookingForm from '@/components/cars/rentals/BookingForm'
import { ICON_SM } from '@/components/theme/icons'
import { requireCar } from '@/lib/auth/permissions'
import { CARS_MISSING_MSG, parseCarBoot, type Rental } from '@/lib/cars'
import { carErrorText } from '@/lib/carsRpc'
import { loadCarBrand } from '@/lib/carsServer'
import { isMigrationMissing } from '@/lib/migration'
import { createClient } from '@/lib/supabase/server'

const TITLE = 'แก้ใบเช่า'
const UUID_RE = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i
export const dynamic = 'force-dynamic'
export async function generateMetadata(): Promise<Metadata> {
  const { shopName } = await loadCarBrand(createClient())
  return { title: { absolute: `${TITLE} · ${shopName}` } }
}

export default async function EditCarRentalPage({ params }: { params: { id: string } }) {
  await requireCar()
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
  return (
    <div className="space-y-4 sm:space-y-6">
      <div className="page-header">
        <div className="min-w-0"><h1 className="page-title">{TITLE}</h1><p className="page-subtitle break-words">{rental.code} · {rental.name}</p></div>
        <div className="page-actions"><Link href={`/cars/rentals/${rental.id}`} className="btn-secondary"><ArrowLeft {...ICON_SM} />กลับใบเช่า</Link></div>
      </div>
      <BookingForm key={rental.id} boot={parseCarBoot(boot.data)} initial={rental} />
    </div>
  )
}
