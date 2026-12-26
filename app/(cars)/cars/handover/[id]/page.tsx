import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { isCarStaff, requireCarDriver } from '@/lib/auth/permissions'
import { loadCarBrand } from '@/lib/carsServer'
import { isMigrationMissing } from '@/lib/migration'
import { CARS_MISSING_MSG, parseCarBoot, type Rental } from '@/lib/cars'
import { carErrorText } from '@/lib/carsRpc'
import MigrationNotice from '@/components/pos/MigrationNotice'
import HandoverClient from '@/components/cars/handover/HandoverClient'

const TITLE = 'ส่ง-รับรถ'
const UUID_RE = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i
export const dynamic = 'force-dynamic'
export async function generateMetadata(): Promise<Metadata> {
  const { shopName } = await loadCarBrand(createClient())
  return { title: { absolute: `${TITLE} · ${shopName}` } }
}

export default async function CarHandoverJobPage({ params, searchParams }: { params: { id: string }; searchParams: { done?: string } }) {
  const session = await requireCarDriver()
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
  return <HandoverClient key={rental.id} initial={rental} boot={parseCarBoot(boot.data)} staff={isCarStaff(session)} sent={searchParams.done === 'out'} />
}
