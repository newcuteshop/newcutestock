// ข้อมูลผู้เช่าที่ลูกค้ากรอกเองในลิงก์ (ฟังก์ชันล้วน ทดสอบได้) — ช่องที่ต้องมีตรงกับ car__cus_miss ในฐานข้อมูล และ customerGaps ใน lib/carsContract.ts
import { LIFETIME_LICENSE, cleanForm, customerErrors, idWarning, toForm, type CustomerForm } from '@/components/cars/customers/customerModel'
import { badIdNo } from '@/lib/carsContract'
import { INFO_KEYS, type InfoKey, type InfoPatch, type MyCarMe } from '@/lib/carsLink'
import { formatThaiDate } from '@/lib/format'

/** ค่าในฟอร์ม = ที่ร้านมี + ช่องที่ลูกค้าแก้ในรอบนี้ */
export const infoForm = (me: MyCarMe, touched: InfoPatch): CustomerForm => ({ ...toForm({ ...me, id_photo: null, license_photo: null }), ...touched }) as CustomerForm

/** ต้องกรอกใบขับขี่ไหม: ร้านบอกว่าต้อง หรือใส่เลขใบขับขี่มาแล้ว (ต้องครบทั้งชุด) */
export const licenseOn = (f: Pick<CustomerForm, 'license_no'>, lic: boolean) => lic || f.license_no.trim() !== ''

export function infoErrors(f: CustomerForm, lic: boolean, today: string): Partial<Record<InfoKey, string>> {
  const company = f.kind === 'company', all = customerErrors({ ...f, phone: '0000000000' }, today, false), out: Partial<Record<InfoKey, string>> = {}
  const must: Partial<Record<InfoKey, string>> = {
    name: company ? 'ใส่ชื่อบริษัท' : 'ใส่ชื่อ-นามสกุล', id_no: company ? 'ใส่เลขผู้เสียภาษี' : 'ใส่เลขบัตรประชาชน หรือเลขพาสปอร์ต', address: company ? 'ใส่ที่อยู่บริษัท' : 'ใส่ที่อยู่ตามบัตร',
    ...(company ? { contact_name: 'ใส่ชื่อผู้ลงนาม' } : {}),
    ...(licenseOn(f, lic) ? { license_no: 'ใส่เลขที่ใบขับขี่', license_kind: 'เลือกชนิดใบขับขี่', license_day: 'ใส่วันออกใบขับขี่', ...(f.license_kind === LIFETIME_LICENSE ? {} : { license_exp: 'ใส่วันหมดอายุใบขับขี่' }) } : {}),
  }
  for (const k of INFO_KEYS) {
    const text = all[k] || (must[k] && !(f[k] ?? '').trim() ? must[k] : '') || (k === 'id_no' && badIdNo(f.id_no, company) ? idWarning(f) || 'เลขนี้ไม่ถูกต้อง ดูที่บัตรอีกครั้ง' : '')
    if (text) out[k] = text
  }
  return out
}

/** ช่องที่ต้องส่ง = เฉพาะที่ต่างจากที่ร้านมี */
export function infoPatch(f: CustomerForm, me: MyCarMe): InfoPatch {
  const now = cleanForm(f), out: InfoPatch = {}
  for (const k of INFO_KEYS) if (now[k] !== me[k] && (k !== 'contact_name' || f.kind === 'company')) out[k] = now[k]
  return out
}

/** ใบขับขี่หมดอายุก่อนวันคืนรถ = รับรถเองไม่ได้ (ไม่ห้ามส่งข้อมูล ร้านจะคุยเรื่องคนขับ) */
export const licenseLate = (f: Pick<CustomerForm, 'license_exp' | 'license_kind'>, back: string) =>
  f.license_exp && f.license_kind !== LIFETIME_LICENSE && f.license_exp < back ? `ใบขับขี่หมดอายุ ${formatThaiDate(f.license_exp)} ซึ่งก่อนวันคืนรถ ต่ออายุก่อนรับรถ หรือแจ้งร้านถ้าจะให้คนอื่นขับ` : ''
