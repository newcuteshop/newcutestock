// เตือนผู้จัดการล่วงหน้า: ข้อมูลร้านและรถที่สัญญายังขาด เติมไว้ก่อนมีลูกค้าคนต่อไป
import Link from 'next/link'
import { ChevronRight, FileSignature } from 'lucide-react'
import { ICON, ICON_SM } from '@/components/theme/icons'
import { carTitle, type CarBoot } from '@/lib/cars'
import { carGaps, mustGaps, shopGaps, type ContractGap } from '@/lib/carsContract'

export interface InfoRow { key: string; name: string; href: string; must: string; more: string }
/** ร้านก่อน แล้วรถทีละคัน (ไม่นับรถที่เลิกใช้) ; ครบแล้ว = ไม่มีแถว */
export function contractInfo(boot: Pick<CarBoot, 'settings' | 'cars'>): InfoRow[] {
  const row = (key: string, name: string, href: string, gaps: ContractGap[]): InfoRow =>
    ({ key, name, href, must: mustGaps(gaps).map(g => g.text).join(' · '), more: gaps.filter(g => !g.must).map(g => g.text).join(' · ') })
  return [row('shop', 'ข้อมูลร้าน', '/cars/settings#shop', shopGaps(boot.settings)), ...boot.cars.filter(c => c.status !== 'off').map(c => row(c.id, carTitle(c), `/cars/fleet/${c.id}/edit`, carGaps(c)))].filter(x => x.must || x.more)
}

/** must = การ์ดบนสุดของหน้า เฉพาะช่องที่ขาดแล้วส่งสัญญาไม่ได้ ; ไม่มี must = ช่องที่ควรเติม อยู่ล่างๆ */
export default function ContractInfo({ rows: all, must }: { rows: readonly InfoRow[]; must?: boolean }) {
  const rows = all.filter(x => (must ? x.must : x.more)), id = must ? 'car-contract-must' : 'car-contract-more'
  if (rows.length === 0) return null
  return (
    <section className="card overflow-hidden" aria-labelledby={id}>
      <div className="card-header"><h2 id={id} className="section-title min-w-0"><FileSignature {...ICON} /><span className="min-w-0">{must ? 'ต้องเติมก่อนส่งสัญญา' : 'ข้อมูลรถที่สัญญายังขาด'}</span></h2></div>
      {must && <p className="px-4 pt-3 text-sm text-gray-700 sm:px-5">{rows[0].key === 'shop' ? 'ยังส่งสัญญาให้ลูกค้าคนต่อไปไม่ได้ จนกว่าจะเติมช่องเหล่านี้' : 'รถเหล่านี้ยังส่งสัญญาไม่ได้ จนกว่าจะเติมช่องที่ขาด'}</p>}
      <ul className="divide-y divide-gray-200">
        {rows.map(x => (
          <li key={x.key}>
            <Link href={x.href} prefetch={false} className="flex min-h-[56px] items-center gap-3 px-4 py-2.5 active:bg-gray-100 sm:px-5 [@media(hover:hover)]:hover:bg-gray-50">
              <span className="min-w-0 flex-1 break-words text-sm">
                <span className="block font-medium text-gray-900">{x.name}</span>
                <span className={must ? 'block text-red-700' : 'block text-gray-600'}>{must ? x.must : x.more}</span>
              </span>
              <ChevronRight {...ICON_SM} className="shrink-0 text-gray-500" />
            </Link>
          </li>
        ))}
      </ul>
    </section>
  )
}
