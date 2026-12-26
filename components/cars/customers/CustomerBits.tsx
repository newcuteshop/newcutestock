// ป้ายกำกับลูกค้า ใช้ร่วมกันในรายชื่อ ตัวเลือกลูกค้า และหน้าลูกค้า
import { Ban, Building2, Contact2 } from 'lucide-react'
import type { CarCustomer } from '@/lib/cars'
import { licenseNote } from './customerModel'

export function CustomerBadges({ c, today }: { c: CarCustomer; today: string }) {
  const lic = licenseNote(c, today)
  return (
    <>
      {c.black && <span className="badge-out"><Ban size={12} strokeWidth={1.9} aria-hidden="true" />บัญชีดำ</span>}
      {c.kind === 'company' && <span className="chip"><Building2 size={12} strokeWidth={1.9} aria-hidden="true" />บริษัท</span>}
      {lic && <span className={lic.late ? 'badge-out' : 'badge-return'}><Contact2 size={12} strokeWidth={1.9} aria-hidden="true" />{lic.late ? 'ใบขับขี่หมดอายุ' : 'ใบขับขี่ใกล้หมดอายุ'}</span>}
    </>
  )
}

/** 'เช่า 3 ครั้ง' ; ไม่มีตัวเลข (แถวที่เพิ่งบันทึก) = ไม่แสดง */
export function tripsText(c: CarCustomer): string {
  return c.trips === undefined ? '' : c.trips > 0 ? `เช่า ${c.trips.toLocaleString('en-US')} ครั้ง` : 'ยังไม่เคยเช่า'
}
