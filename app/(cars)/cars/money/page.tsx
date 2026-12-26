import type { Metadata } from 'next'
import MoneyClient from '@/components/cars/money/MoneyClient'
import { parseMoney, rangeFromQuery } from '@/components/cars/money/moneySum'
import MigrationNotice from '@/components/pos/MigrationNotice'
import { isCarManager, requireCar } from '@/lib/auth/permissions'
import { CARS_MISSING_MSG, parseCarBoot, type CarReport } from '@/lib/cars'
import { carErrorText } from '@/lib/carsRpc'
import { loadCarBrand } from '@/lib/carsServer'
import { bangkokTodayKey } from '@/lib/format'
import { isMigrationMissing } from '@/lib/migration'
import { createClient } from '@/lib/supabase/server'

const TITLE = 'การเงิน'
export const dynamic = 'force-dynamic'
export async function generateMetadata(): Promise<Metadata> {
  const { shopName } = await loadCarBrand(createClient())
  return { title: { absolute: `${TITLE} · ${shopName}` } }
}

// ?day=YYYY-MM-DD ; ผู้จัดการใช้ ?from=&to= ได้ด้วย (ค่าเสีย/พนักงานขอหลายวัน = วันนี้)
export default async function CarMoneyPage({ searchParams }: { searchParams?: Record<string, string | string[] | undefined> }) {
  const session = await requireCar()
  const manager = isCarManager(session)
  const today = bangkokTodayKey()
  const now = { from: today, to: today }
  const asked = rangeFromQuery(searchParams, now)
  const range = asked.from > today || (!manager && asked.from !== asked.to) ? now : asked
  const sb = createClient()
  const [boot, money, report] = await Promise.all([
    sb.rpc('car_boot'),
    sb.rpc('car_money', { p_from: range.from, p_to: range.to }),
    manager ? sb.rpc('car_report', { p_from: today, p_to: today }) : null, // เอาเฉพาะเงินประกันที่ถืออยู่ตอนนี้
  ])
  if (isMigrationMissing(boot.error) || isMigrationMissing(money.error)) return <MigrationNotice title={TITLE} message={CARS_MISSING_MSG} />
  if (boot.error) throw new Error(carErrorText(boot.error))
  const held = (report?.data as CarReport | null | undefined)?.held_now
  return (
    <MoneyClient
      boot={parseCarBoot(boot.data)}
      me={session.user.id}
      heldNow={typeof held === 'number' ? held : null}
      first={{ ...range, at: Date.now(), data: money.error ? null : parseMoney(money.data), error: money.error ? carErrorText(money.error) : '' }}
    />
  )
}
