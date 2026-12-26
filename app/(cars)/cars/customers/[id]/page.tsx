import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { isCarManager, requireCar } from '@/lib/auth/permissions'
import { loadCarBrand } from '@/lib/carsServer'
import { isMigrationMissing } from '@/lib/migration'
import MigrationNotice from '@/components/pos/MigrationNotice'
import { CARS_MISSING_MSG, parseCarBoot, type CarCustomer, type CarLog, type RentalRow } from '@/lib/cars'
import { carErrorText } from '@/lib/carsRpc'
import CustomerDetailClient from '@/components/cars/customers/CustomerDetailClient'

const UUID_RE = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i
export const dynamic = 'force-dynamic'
export async function generateMetadata(): Promise<Metadata> {
  const { shopName } = await loadCarBrand(createClient())
  return { title: { absolute: `ข้อมูลลูกค้า · ${shopName}` } }
}

export default async function CarCustomerPage({ params }: { params: { id: string } }) {
  const session = await requireCar()
  if (!UUID_RE.test(params.id)) notFound()
  const sb = createClient()
  const [boot, history] = await Promise.all([sb.rpc('car_boot'), sb.rpc('car_history', { p_customer: params.id.toLowerCase() })])
  const err = boot.error ?? history.error
  if (err) {
    if (isMigrationMissing(err)) return <MigrationNotice title="ข้อมูลลูกค้า" message={CARS_MISSING_MSG} />
    throw new Error(carErrorText(err))
  }
  const h = history.data as { customer: CarCustomer | null; rows: RentalRow[]; logs: CarLog[] }
  if (!h.customer) notFound()
  return <CustomerDetailClient key={h.customer.id} boot={parseCarBoot(boot.data)} initial={h.customer} rows={h.rows} logs={h.logs} canManage={isCarManager(session)} />
}
