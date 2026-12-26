import type { Metadata } from 'next'
import Link from 'next/link'
import { ArrowLeft, Car, Plus } from 'lucide-react'
import MigrationNotice from '@/components/pos/MigrationNotice'
import BookingForm from '@/components/cars/rentals/BookingForm'
import { ICON_SM } from '@/components/theme/icons'
import { requireCar } from '@/lib/auth/permissions'
import { CARS_MISSING_MSG, parseCarBoot, type CarCustomer } from '@/lib/cars'
import { carErrorText } from '@/lib/carsRpc'
import { loadCarBrand } from '@/lib/carsServer'
import { isDayKey } from '@/lib/format'
import { isMigrationMissing } from '@/lib/migration'
import { createClient } from '@/lib/supabase/server'

const TITLE = 'จองใหม่'
const UUID_RE = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i
export const dynamic = 'force-dynamic'
export async function generateMetadata(): Promise<Metadata> {
  const { shopName } = await loadCarBrand(createClient())
  return { title: { absolute: `${TITLE} · ${shopName}` } }
}

type Query = { [key: string]: string | string[] | undefined }
// ลิงก์จากหน้าอื่นเติมค่าให้ได้: ?car= ?from= ?to= ?from_time= ?to_time= ?customer= (ค่าที่ผิดรูปข้ามเงียบๆ)
export default async function NewCarRentalPage({ searchParams }: { searchParams: Query }) {
  await requireCar()
  const get = (k: string, ok: (v: string) => boolean) => { const v = searchParams[k]; return typeof v === 'string' && ok(v.trim()) ? v.trim().toLowerCase() : undefined }
  const isUuid = (v: string) => UUID_RE.test(v)
  const car = get('car', isUuid), customerId = get('customer', isUuid), from = get('from', isDayKey), to = get('to', isDayKey)
  const isTime = (v: string) => /^([01]\d|2[0-3]):[0-5]\d$/.test(v), fromTime = get('from_time', isTime), toTime = get('to_time', isTime)
  const sb = createClient()
  const [res, hist] = await Promise.all([sb.rpc('car_boot'), customerId ? sb.rpc('car_history', { p_car: null, p_customer: customerId }) : null])
  if (res.error) {
    if (isMigrationMissing(res.error)) return <MigrationNotice title={TITLE} message={CARS_MISSING_MSG} />
    throw new Error(carErrorText(res.error))
  }
  const boot = parseCarBoot(res.data)
  const customer = (hist?.data as { customer?: CarCustomer | null } | null | undefined)?.customer ?? null
  return (
    <div className="space-y-4 sm:space-y-6">
      <div className="page-header">
        <div className="min-w-0"><h1 className="page-title">{TITLE}</h1><p className="page-subtitle">เลือกรถกับวัน ระบบเช็กคิวและคิดราคาให้ทันที</p></div>
        <div className="page-actions"><Link href="/cars/rentals" className="btn-secondary"><ArrowLeft {...ICON_SM} />จอง/สัญญาเช่า</Link></div>
      </div>
      {boot.cars.some(c => c.status !== 'off') ? <BookingForm boot={boot} initial={null} preset={{ car, from, to, fromTime, toTime, customer }} /> : (
        <div className="card empty-state">
          <span className="icon-bubble icon-bubble-lg"><Car size={28} strokeWidth={1.75} aria-hidden="true" /></span>
          <p className="empty-state-title">ยังไม่มีรถให้จอง</p>
          {boot.manager ? <Link href="/cars/fleet/new" className="btn-primary"><Plus {...ICON_SM} />เพิ่มรถคันแรก</Link> : <p>ให้ผู้จัดการเพิ่มรถที่เมนู รถ ก่อน</p>}
        </div>
      )}
    </div>
  )
}
