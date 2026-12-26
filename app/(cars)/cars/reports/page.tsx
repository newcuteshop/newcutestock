import type { Metadata } from 'next'
import { parseMoney, rangeFromQuery } from '@/components/cars/money/moneySum'
import ReportsClient from '@/components/cars/reports/ReportsClient'
import { parseCarReport } from '@/components/cars/reports/reportSum'
import MigrationNotice from '@/components/pos/MigrationNotice'
import { presetRange } from '@/components/wedding/money/reportRange'
import { requireCarManager } from '@/lib/auth/permissions'
import { CARS_MISSING_MSG, parseCarBoot } from '@/lib/cars'
import { carErrorText } from '@/lib/carsRpc'
import { loadCarBrand } from '@/lib/carsServer'
import { bangkokTodayKey } from '@/lib/format'
import { isMigrationMissing } from '@/lib/migration'
import { createClient } from '@/lib/supabase/server'

const TITLE = 'รายงาน'
export const dynamic = 'force-dynamic'
export async function generateMetadata(): Promise<Metadata> {
  const { shopName } = await loadCarBrand(createClient())
  return { title: { absolute: `${TITLE} · ${shopName}` } }
}

// ?from=YYYY-MM-DD&to=YYYY-MM-DD ไม่เกิน 1 ปี (ค่าเสีย = เดือนนี้)
export default async function CarReportsPage({ searchParams }: { searchParams?: Record<string, string | string[] | undefined> }) {
  await requireCarManager()
  const range = rangeFromQuery(searchParams, presetRange('month', bangkokTodayKey()))
  const sb = createClient(), p = { p_from: range.from, p_to: range.to }
  const [boot, report, money] = await Promise.all([sb.rpc('car_boot'), sb.rpc('car_report', p), sb.rpc('car_money', p)])
  if ([boot, report, money].some(x => isMigrationMissing(x.error))) return <MigrationNotice title={TITLE} message={CARS_MISSING_MSG} />
  if (boot.error) throw new Error(carErrorText(boot.error))
  const err = report.error ?? money.error
  return (
    <ReportsClient
      boot={parseCarBoot(boot.data)}
      first={{ ...range, at: Date.now(), data: err ? null : { report: parseCarReport(report.data), money: parseMoney(money.data) }, error: err ? carErrorText(err) : '' }}
    />
  )
}
