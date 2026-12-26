import type { Metadata } from 'next'
import { createClient } from '@/lib/supabase/server'
import { requireCar } from '@/lib/auth/permissions'
import { loadCarBrand } from '@/lib/carsServer'
import { isMigrationMissing } from '@/lib/migration'
import { CARS_MISSING_MSG, parseCarBoot } from '@/lib/cars'
import { carErrorText } from '@/lib/carsRpc'
import MigrationNotice from '@/components/pos/MigrationNotice'
import HomeClient from '@/components/cars/home/HomeClient'
import { parseHome } from '@/components/cars/home/homeModel'

const TITLE = 'ภาพรวมวันนี้'
export const dynamic = 'force-dynamic'
export async function generateMetadata(): Promise<Metadata> {
  const { shopName } = await loadCarBrand(createClient())
  return { title: { absolute: `${TITLE} · ${shopName}` } }
}

export default async function CarsHomePage() {
  await requireCar()
  const sb = createClient()
  const [boot, home] = await Promise.all([sb.rpc('car_boot'), sb.rpc('car_home')])
  const err = boot.error ?? home.error
  if (err) {
    if (isMigrationMissing(err)) return <MigrationNotice title={TITLE} message={CARS_MISSING_MSG} />
    throw new Error(carErrorText(err))
  }
  return <HomeClient boot={parseCarBoot(boot.data)} home={parseHome(home.data)} />
}
