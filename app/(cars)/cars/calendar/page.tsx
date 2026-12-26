import type { Metadata } from 'next'
import { createClient } from '@/lib/supabase/server'
import { requireCar } from '@/lib/auth/permissions'
import { loadCarBrand } from '@/lib/carsServer'
import { isMigrationMissing } from '@/lib/migration'
import { CARS_MISSING_MSG, parseCarBoot } from '@/lib/cars'
import { carErrorText } from '@/lib/carsRpc'
import { bangkokTodayKey } from '@/lib/format'
import MigrationNotice from '@/components/pos/MigrationNotice'
import CalendarClient from '@/components/cars/calendar/CalendarClient'
import { parseCal } from '@/components/cars/calendar/calendarModel'
import { isMonthKey, monthGridRange, monthOfDay } from '@/components/rental/calendar/dates'

const TITLE = 'ปฏิทินรถ'
export const dynamic = 'force-dynamic'
export async function generateMetadata(): Promise<Metadata> {
  const { shopName } = await loadCarBrand(createClient())
  return { title: { absolute: `${TITLE} · ${shopName}` } }
}

// ?month=YYYY-MM = เดือนที่แสดง ; ?car=<รหัสรถ> = ดูคันเดียว ; ค่าที่ใช้ไม่ได้ = เดือนนี้/รถทุกคัน
export default async function CarCalendarPage({ searchParams }: { searchParams?: { month?: string | string[]; car?: string | string[] } }) {
  await requireCar()
  const asked = typeof searchParams?.month === 'string' ? searchParams.month.trim() : ''
  const month = isMonthKey(asked) ? asked : monthOfDay(bangkokTodayKey())
  const range = monthGridRange(month)
  const sb = createClient()
  const [boot, cal] = await Promise.all([sb.rpc('car_boot'), sb.rpc('car_calendar', { p_from: range.from, p_to: range.to })])
  const err = boot.error ?? cal.error
  if (err) {
    if (isMigrationMissing(err)) return <MigrationNotice title={TITLE} message={CARS_MISSING_MSG} />
    throw new Error(carErrorText(err))
  }
  const data = parseCarBoot(boot.data)
  const car = data.cars.some(c => c.id === searchParams?.car) ? String(searchParams?.car) : ''
  return <CalendarClient boot={data} initialMonth={month} initialCar={car} initial={parseCal(cal.data)} />
}
