import type { Metadata } from 'next'
import Link from 'next/link'
import { ArrowLeft } from 'lucide-react'
import { createClient } from '@/lib/supabase/server'
import { requireCarManager } from '@/lib/auth/permissions'
import { loadCarBrand } from '@/lib/carsServer'
import { isMigrationMissing } from '@/lib/migration'
import { ICON_SM } from '@/components/theme/icons'
import MigrationNotice from '@/components/pos/MigrationNotice'
import { CARS_MISSING_MSG, parseCarBoot } from '@/lib/cars'
import { carErrorText } from '@/lib/carsRpc'
import CarForm from '@/components/cars/fleet/CarForm'

const TITLE = 'เพิ่มรถ'
export const dynamic = 'force-dynamic'
export async function generateMetadata(): Promise<Metadata> {
  const { shopName } = await loadCarBrand(createClient())
  return { title: { absolute: `${TITLE} · ${shopName}` } }
}

export default async function CarNewPage() {
  await requireCarManager()
  const { data, error } = await createClient().rpc('car_boot')
  if (error) {
    if (isMigrationMissing(error)) return <MigrationNotice title={TITLE} message={CARS_MISSING_MSG} />
    throw new Error(carErrorText(error)) // เปิดฟอร์มโดยไม่รู้ค่าของร้านไม่ได้ (ช่องว่าง = ค่าของร้าน)
  }
  return (
    <div className="space-y-4 sm:space-y-6">
      <div className="page-header">
        <div className="min-w-0"><h1 className="page-title">{TITLE}</h1><p className="page-subtitle">ใส่แค่ยี่ห้อ รุ่น และราคาก่อนก็ได้ ที่เหลือกลับมาเติมทีหลัง</p></div>
        <div className="page-actions"><Link href="/cars/fleet" className="btn-secondary"><ArrowLeft {...ICON_SM} />รายการรถ</Link></div>
      </div>
      <CarForm car={null} settings={parseCarBoot(data).settings} />
    </div>
  )
}
