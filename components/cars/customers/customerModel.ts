// ===== ลูกค้าร้านเช่ารถ: ค่าในฟอร์ม ↔ car_save_customer + การเทียบคนซ้ำ + คำเตือนใบขับขี่ (ไม่มี hook) =====
import type { CarCustomer } from '@/lib/cars'
import type { CardRead } from '@/lib/idCard'
import { daysBetweenKeys, formatThaiDate } from '@/lib/format'
import { formatPhone, phoneDigits, rentalPhoneKey } from '@/lib/rental'
import { normalizeIdCard, thaiIdChecksumOk } from '@/components/rental/customers/customerModel'

export const LIFETIME_LICENSE = 'ตลอดชีพ'
export const LICENSE_KINDS = ['ส่วนบุคคลชั่วคราว', 'ส่วนบุคคล', LIFETIME_LICENSE, 'สาธารณะ', 'สากล'] as const

export type CustomerForm = Omit<CarCustomer, 'id' | 'created_at' | 'updated_at' | 'trips' | 'last_at'>
export type CustomerKey = keyof CustomerForm
const BLANK: CustomerForm = {
  kind: 'person', name: '', id_no: '', contact_name: '', phone: '', phone2: '', line: '', email: '', address: '',
  license_no: '', license_kind: '', license_day: null, license_exp: null, sos_name: '', sos_phone: '',
  id_photo: null, license_photo: null, black: false, black_reason: '', note: '',
}
export const CUSTOMER_KEYS = Object.keys(BLANK) as CustomerKey[]

export function toForm(c: Partial<CarCustomer>): CustomerForm {
  return Object.fromEntries(CUSTOMER_KEYS.map(k => [k, c[k] ?? BLANK[k]])) as unknown as CustomerForm
}

/** เบอร์ที่เก็บ = แบบอ่านง่าย (หน้าอื่นแสดงตามที่เก็บ) ; +66 → 0 ; เบอร์ต่างประเทศคง + ไว้ให้กดโทรได้ */
export function cleanPhone(v: string): string {
  const key = rentalPhoneKey(v)
  return v.trim().startsWith('+') && key === phoneDigits(v) ? (key ? `+${key}` : '') : formatPhone(key)
}

/** ค่าที่ส่งบันทึกจริง */
export function cleanForm(f: CustomerForm): CustomerForm {
  const out = Object.fromEntries(CUSTOMER_KEYS.map(k => [k, typeof f[k] === 'string' ? (f[k] as string).trim() : f[k]])) as unknown as CustomerForm
  return {
    ...out, id_no: normalizeIdCard(f.id_no), license_no: normalizeIdCard(f.license_no),
    phone: cleanPhone(f.phone), phone2: cleanPhone(f.phone2), sos_phone: cleanPhone(f.sos_phone),
    contact_name: f.kind === 'company' ? out.contact_name : '',
    license_exp: f.license_kind === LIFETIME_LICENSE ? null : f.license_exp,
    black_reason: f.black ? out.black_reason : '',
  }
}

const phoneBad = (v: string) => {
  const n = phoneDigits(v).length
  return v.trim() !== '' && (!/^[0-9๐-๙ ()+.-]+$/.test(v.trim()) || n < 9 || n > 15) ? 'ใส่เบอร์เดียว ตัวเลข 9-15 หลัก' : ''
}
/** ช่องวันของเบราว์เซอร์เป็น ค.ศ. — พิมพ์ 2569 ลงไปจะกลายเป็นอีก 543 ปีข้างหน้า */
export const yearBad = (day: string | null) => {
  const y = day ? Number(day.slice(0, 4)) : 2000 // ว่าง = ยังไม่ใส่ ไม่ใช่ปีผิด
  return y < 1950 || y > 2200 ? 'ช่องนี้ใช้ปี ค.ศ. เช่น 2026 (พ.ศ. 2569)' : ''
}

/** {ช่อง: ข้อความ} ; ว่าง = บันทึกได้ */
export function customerErrors(f: CustomerForm, today: string, canManage: boolean): Partial<Record<CustomerKey, string>> {
  const all: Partial<Record<CustomerKey, string>> = {
    name: f.name.trim() ? '' : f.kind === 'company' ? 'ใส่ชื่อบริษัท' : 'ใส่ชื่อลูกค้า',
    phone: phoneBad(f.phone) || (f.phone.trim() || f.line.trim() ? '' : 'ใส่เบอร์โทรหรือ LINE อย่างน้อย 1 อย่าง'),
    phone2: phoneBad(f.phone2),
    email: f.email.trim() && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(f.email.trim()) ? 'อีเมลไม่ถูกต้อง' : '',
    id_no: /^[A-Z0-9]*$/.test(normalizeIdCard(f.id_no)) ? '' : 'ใส่ได้เฉพาะตัวเลขกับตัวอักษรอังกฤษ',
    license_day: yearBad(f.license_day) || (f.license_day && f.license_day > today ? 'วันออกบัตรเป็นวันในอนาคต' : ''),
    license_exp: f.license_kind === LIFETIME_LICENSE ? '' : yearBad(f.license_exp) || (f.license_day && f.license_exp && f.license_exp <= f.license_day ? 'วันหมดอายุต้องหลังวันออกบัตร' : ''),
    sos_phone: phoneBad(f.sos_phone),
    black_reason: canManage && f.black && !f.black_reason.trim() ? 'ใส่เหตุผล พนักงานคนอื่นจะได้รู้' : '',
  }
  return Object.fromEntries(Object.entries(all).filter(([, v]) => v))
}

/** เตือนเลขบัตรที่น่าจะพิมพ์ผิด (ไม่ห้ามบันทึก: ต่างชาติใช้พาสปอร์ต) */
export function idWarning(f: Pick<CustomerForm, 'kind' | 'id_no'>): string {
  const id = normalizeIdCard(f.id_no)
  if (!/^\d+$/.test(id)) return ''
  const what = f.kind === 'company' ? 'เลขผู้เสียภาษี' : 'เลขบัตรประชาชน'
  const tail = f.kind === 'company' || id.length > 9 ? '' : ' ถ้าเป็นพาสปอร์ตบันทึกได้เลย'
  if (id.length !== 13) return `${what}ต้องมี 13 หลัก ตอนนี้ ${id.length} หลัก${tail}`
  return thaiIdChecksumOk(id) ? '' : `เลขนี้ไม่ตรงกับ${what}จริง ดูที่บัตรอีกครั้ง`
}

// ---------- เติมจากรูปบัตร ----------
type CardKey = 'id_no' | 'address'
export interface CardFill { put: Partial<Record<CardKey, string>>; clash: { k: CardKey; got: string }[]; same: CardKey[]; doubt: CardKey[]; miss: CardKey[] }
/** ช่องว่าง = เติม ; มีค่าอยู่แล้วแต่ไม่ตรง = ให้คนเลือก (ไม่ทับ) ; เทียบโดยไม่สนเว้นวรรค
 *  same = อ่านชัดและตรงกับที่กรอก ; doubt = อ่านไม่ชัด (อ่านซ้ำแล้วตรงกับที่ตัวเองเติมไว้ก็ยังไม่ชัด) ; miss = อ่านไม่ออก แม้ช่องนั้นมีค่าอยู่แล้ว */
export function cardFill(now: Pick<CustomerForm, CardKey>, read: CardRead): CardFill {
  const out: CardFill = { put: {}, clash: [], same: [], doubt: [], miss: [] }
  for (const [k, got, sure] of [['id_no', read.idNo, 'id'], ['address', read.address, 'address']] as const) {
    const has = k === 'id_no' ? normalizeIdCard(now.id_no) : now.address.replace(/\s+/g, '')
    if (!got) { out.miss.push(k); continue }
    const unsure = read.doubt.includes(sure)
    if (unsure) out.doubt.push(k)
    if (has === got.replace(/\s+/g, '')) { if (!unsure) out.same.push(k) } else if (has) out.clash.push({ k, got }); else out.put[k] = got
  }
  return out
}

export function licenseNote(c: Pick<CarCustomer, 'license_exp' | 'license_kind'>, today: string): { late: boolean; text: string } | null {
  if (!c.license_exp || c.license_kind === LIFETIME_LICENSE) return null
  const left = daysBetweenKeys(today, c.license_exp)
  if (left < 0) return { late: true, text: `ใบขับขี่หมดอายุแล้ว ${formatThaiDate(c.license_exp)}` }
  return left <= 30 ? { late: false, text: `ใบขับขี่จะหมดอายุ ${formatThaiDate(c.license_exp)}` } : null
}

/** ข้อมูลของลูกค้าที่สัญญาต้องมีแต่ยังว่าง (ส่วนของลูกค้าใน contractGaps) */
export function missingForContract(c: CarCustomer): string[] {
  const list: [unknown, string][] = [[c.id_no, c.kind === 'company' ? 'เลขผู้เสียภาษี' : 'เลขบัตร/พาสปอร์ต'], [c.address, 'ที่อยู่'], [c.phone, 'เบอร์โทร']]
  if (c.kind === 'company') list.push([c.contact_name, 'ผู้ลงนาม'])
  else list.push([c.license_no, 'เลขใบขับขี่'], [c.license_kind, 'ชนิดใบขับขี่'], [c.license_day, 'วันออกใบขับขี่'], [c.license_exp || c.license_kind === LIFETIME_LICENSE, 'วันหมดอายุใบขับขี่'])
  return list.filter(([v]) => !v).map(([, name]) => name)
}

/** คำค้นที่ส่งให้ car_customers : พิมพ์เป็นเบอร์แบบ +66 / มีขีด / เลขไทย ก็เจอ */
export function searchTerm(raw: string): string {
  const t = raw.trim().replace(/\s+/g, ' ')
  return isPhoneLike(t) ? rentalPhoneKey(t) : t
}
function isPhoneLike(t: string): boolean {
  return /^[0-9๐-๙+() .-]+$/.test(t.trim()) && phoneDigits(t).length >= 4
}

/** คำที่พิมพ์ค้นหาแล้วไม่เจอ → เติมให้ในฟอร์มลูกค้าใหม่ (ชื่อ เบอร์ หรือเลขบัตร 13 หลัก) */
export function presetFrom(raw: string): Partial<CarCustomer> | undefined {
  const t = raw.trim()
  if (!t) return undefined
  if (!isPhoneLike(t)) return { name: t }
  return phoneDigits(t).length === 13 ? { id_no: phoneDigits(t) } : { phone: cleanPhone(t) }
}

/** เบอร์/เลขบัตรในฟอร์มที่ต้องเช็กซ้ำ (ไม่รวมค่าเดิมของคนนี้เอง) */
export function dupKeys(f: CustomerForm, base: CustomerForm): string[] {
  const keys = (x: CustomerForm) => [rentalPhoneKey(x.phone), rentalPhoneKey(x.phone2), normalizeIdCard(x.id_no)].filter(v => v.length >= 6)
  const old = keys(base)
  return Array.from(new Set(keys(f))).filter(v => !old.includes(v))
}
export function sameContact(c: CarCustomer, keys: readonly string[]): boolean {
  return [rentalPhoneKey(c.phone), rentalPhoneKey(c.phone2), normalizeIdCard(c.id_no)].some(v => v !== '' && keys.includes(v))
}

/** คีย์ที่ส่งบันทึก: คนใหม่ = ทุกช่อง (กดซ้ำหลังแก้ก็ตรงกับที่เห็น) ; แก้ไข = เฉพาะที่เปลี่ยน + ที่เคยส่งไปแล้วแต่ไม่รู้ผล */
export function customerPatch(f: CustomerForm, base: CustomerForm, opts: { isNew: boolean; canManage: boolean; sent?: ReadonlySet<CustomerKey> }): Partial<CustomerForm> {
  const now = cleanForm(f)
  const keys = CUSTOMER_KEYS.filter(k => (opts.canManage || (k !== 'black' && k !== 'black_reason')) && (opts.isNew || opts.sent?.has(k) || now[k] !== base[k]))
  return Object.fromEntries(keys.map(k => [k, now[k]]))
}
