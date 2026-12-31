// ข้อมูลที่สัญญายังขาด + ปุ่มไปเติมตรงที่ (ใช้ในหน้าใบเช่าและกล่องส่งลิงก์ให้ลูกค้า)
import Link from 'next/link'
import { CarFront, Contact, Link2, Pencil, Store } from 'lucide-react'
import { ICON_SM } from '@/components/theme/icons'
import type { ContractGap as Gap } from '@/lib/carsContract'

const NAME = { customer: 'ลูกค้า', car: 'รถ', shop: 'ร้าน', rent: 'ใบเช่า' } as const

export default function GapFix({ gaps, carId, rentalId, manager, driver, disabled, done = [], onCustomer, onAsk }: {
  gaps: readonly Gap[]; carId: string; rentalId: string
  manager: boolean          // ข้อมูลรถและร้านแก้ได้เฉพาะผู้จัดการ
  driver?: boolean          // คนส่งรถแก้ใบเช่าไม่ได้
  disabled?: boolean
  done?: readonly Gap['where'][] // เรื่องที่มีปุ่มให้แล้วด้านบน
  onCustomer?(): void       // ไม่ส่งมา = ไม่มีปุ่มข้อมูลลูกค้า
  onAsk?(): void            // ส่งลิงก์ให้ลูกค้ากรอกเอง
}) {
  const of = (w: Gap['where']) => gaps.filter(g => g.where === w), has = (w: Gap['where']) => of(w).length > 0
  const go = (w: Gap['where']) => has(w) && !done.includes(w)
  if (gaps.length === 0) return null
  return (
    <div className="space-y-2">
      <div className="space-y-1 text-sm leading-relaxed text-gray-700">
        {(['shop', 'customer', 'car', 'rent'] as const).filter(has).map(w => <p key={w} className="break-words"><b className="font-semibold text-gray-900">{NAME[w]}:</b> {of(w).map(g => g.text).join(' · ')}</p>)}
      </div>
      <div className="flex flex-wrap gap-2 empty:hidden">
        {go('shop') && manager && <Link href="/cars/settings#shop" prefetch={false} className="btn-secondary"><Store {...ICON_SM} />เติมข้อมูลร้าน</Link>}
        {go('customer') && onAsk && <button type="button" className="btn-secondary" disabled={disabled} onClick={onAsk}><Link2 {...ICON_SM} />ให้ลูกค้ากรอกเองในลิงก์</button>}
        {go('customer') && onCustomer && <button type="button" className="btn-secondary" disabled={disabled} onClick={onCustomer}><Contact {...ICON_SM} />เติมข้อมูลลูกค้า</button>}
        {go('car') && manager && <Link href={`/cars/fleet/${carId}/edit`} prefetch={false} className="btn-secondary"><CarFront {...ICON_SM} />เติมข้อมูลรถ</Link>}
        {go('rent') && !driver && <Link href={`/cars/rentals/${rentalId}/edit`} prefetch={false} className="btn-secondary"><Pencil {...ICON_SM} />แก้ใบเช่า</Link>}
      </div>
      {!manager && (go('shop') || go('car')) && <p className="text-xs text-gray-600">ข้อมูลร้านและรถ ให้ผู้จัดการเติม</p>}
      {driver && go('rent') && <p className="text-xs text-gray-600">ใบเช่า ให้ร้านแก้</p>}
    </div>
  )
}
