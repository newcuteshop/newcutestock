// ข้อมูลหน้าสัญญา: ชุดเดียวใช้ทั้งกระดาษ (ContractDoc) และจอมือถือที่ลูกค้าอ่านก่อนเซ็น (ContractSign) → สองที่ตรงกันเสมอ
import { CAR_PAY_METHOD_LABEL, agreedRule, energyRule, scratchRule, type Car, type CarPayKind, type CarSettings, type Rental } from '@/lib/cars'
import { buildContractSnap, type ContractSnap, type SnapRow } from '@/lib/carsContract'
import { baht } from '@/lib/format'
import { formatPromptPayId, isValidPromptPayId } from '@/lib/promptpay'

/** สัญญา + สิ่งที่แบบสัญญา สคบ. ให้มีเพิ่ม: สถานที่ทำสัญญา และวิธีชำระเงิน (สัญญาเก่าที่ไม่มีสองช่องนี้ยังเปิดได้) */
/** terms = ค่าที่ใช้คิดเงินตามสัญญาฉบับนี้: ร้านแก้ตั้งค่าทีหลัง หน้าลูกค้าและการคิดเงินตอนคืนรถยังใช้ตามที่เซ็น (fix-44 car__rule_keep, fix-45 mycar_open) */
const TERMS = ['grace_hours', 'late_day_after', 'clean_fee', 'smoke_fee', 'scratch_fee', 'energy_fee', 'energy_min', 'energy_rule', 'area'] as const
export interface DocSnap extends ContractSnap { place?: string; pay?: SnapRow[]; terms?: Pick<CarSettings, typeof TERMS[number]> & { pay_to?: { id: string; name: string } } } // pay_to = ชื่อบัญชีพร้อมเพย์ให้หน้าลูกค้า (ใช้เมื่อเลขยังตรงกับที่ร้านตั้งอยู่)

/** asOf = วันที่ร้านส่งสัญญาเข้าลิงก์: ลูกค้าอาจเซ็นทีหลังและโอนเงินเพิ่มระหว่างนั้น ยอดในสัญญาจึงบอกว่าเป็นยอดของวันไหน */
export function makeDocSnap(r: Rental, car: Car, now: CarSettings, place = '', asOf = ''): DocSnap {
  // ส่งรถไปแล้ว: ฉบับใหม่ใช้กติกาชุดที่ใช้คิดเงินตอนคืนรถ ไม่ใช่ตั้งค่าที่ร้านแก้ทีหลัง
  const min = r.out_info?.energy_min ?? now.energy_min, s = r.out_info ? { ...agreedRule(r, now), energy_min: Math.min(min, r.out_info.energy ?? min), scratch_fee: r.out_info.scratch_fee ?? 0 } : now
  const on = asOf && ` (ณ ${asOf})`
  const how = (kind: CarPayKind) => Array.from(new Set(r.payments.filter(p => p.kind === kind && !p.void_at).map(p => CAR_PAY_METHOD_LABEL[p.method]))).join(', ')
  const got = (n: number, kind: CarPayKind) => `${baht(n)}${how(kind) && ` (${how(kind)})`}`
  const any = 'ชำระด้วยเงินสด เงินโอน หรือบัตรเครดิต'
  const pay: SnapRow[] = [
    { label: `ค่าเช่าที่ชำระแล้ว${on}`, value: r.paid > 0 ? got(r.paid, 'rent') : 'ยังไม่ได้ชำระ' },
    { label: `ค่าเช่าที่เหลือ${on}`, value: r.due > 0.005 ? `${baht(r.due)} ${any}` : 'ไม่มี' },
    { label: `การวางเงินประกัน${on}`, value: r.deposit <= 0 ? 'ไม่เรียกเงินประกัน' : r.held > 0 ? `รับแล้ว ${got(r.held, 'deposit_in')}${r.held < r.deposit ? ` เหลือ ${baht(r.deposit - r.held)}` : ''}` : any },
  ]
  const bank = s.banks.filter(b => b.no.trim()).map(b => `${b.bank} ${b.no} ${b.name}`.trim())
  if (isValidPromptPayId(s.promptpay)) bank.push(`พร้อมเพย์ ${formatPromptPayId(s.promptpay)} ${s.promptpay_name}`.trim())
  if (bank.length > 0) pay.push({ label: 'บัญชีรับโอน', value: bank.join(' / ') })
  // ลูกค้าตกลงค่ารอยในสัญญาเฉพาะเมื่อมีข้อความนั้นอยู่จริง (ร้านแก้หรือเอาข้อนั้นออกได้) ไม่มี = ถามตอนส่งรถ
  const snap = buildContractSnap(r, car, s), scratch = scratchRule(s.scratch_fee), scratch_fee = scratch && snap.clauses.some(c => c.body.includes(scratch)) ? s.scratch_fee : 0
  return { ...snap, place: place.trim(), pay, terms: { ...(Object.fromEntries(TERMS.map(k => [k, s[k]])) as unknown as NonNullable<DocSnap['terms']>), scratch_fee, energy_min: car.fuel === 'ev' ? s.energy_min : 0, energy_rule: energyRule(s, car.fuel), ...(s.promptpay && s.promptpay_name ? { pay_to: { id: s.promptpay, name: s.promptpay_name } } : {}) } }
}

export function snapParts(s: DocSnap): { title: string; rows: SnapRow[] }[] {
  const drivers = s.drivers.map((d, i) => ({ label: `คนที่ ${i + 1}`, value: [d.name, d.phone && `โทร ${d.phone}`, d.license_no && `ใบขับขี่เลขที่ ${d.license_no}`].filter(Boolean).join(' · ') }))
  return [
    { title: 'ผู้ให้เช่า', rows: [{ label: 'ชื่อ', value: s.shop.name }, ...s.shop.rows] },
    { title: 'ผู้เช่า', rows: [{ label: 'ชื่อ', value: s.customer.name }, ...s.customer.rows] },
    ...(drivers.length > 0 ? [{ title: 'ผู้ขับที่ระบุชื่อเพิ่ม', rows: drivers }] : []),
    { title: 'รถที่เช่า', rows: [{ label: 'ยี่ห้อ รุ่น', value: s.car.name }, ...s.car.rows] },
    { title: 'วันเวลาและสถานที่', rows: s.rent },
    ...(s.pay?.length ? [{ title: 'วิธีชำระเงิน', rows: s.pay }] : []),
  ]
}

export function snapMoney(s: DocSnap): { name: string; amount: number; strong?: boolean }[] {
  const m = s.money
  return [
    ...m.rows,
    ...(m.vat ? [{ name: 'มูลค่าก่อนภาษี', amount: m.vat.base }, { name: 'ภาษีมูลค่าเพิ่ม 7%', amount: m.vat.vat }] : []),
    { name: m.vat ? 'รวมค่าเช่าทั้งสิ้น (รวมภาษีแล้ว)' : 'รวมค่าเช่าทั้งสิ้น', amount: m.total, strong: true },
    { name: 'เงินประกัน (ไม่ใช่ค่าเช่า ได้คืนเมื่อคืนรถ)', amount: m.deposit, strong: true },
    { name: 'ค่าปรับคืนรถช้า ชั่วโมงละ', amount: m.late_hour },
    { name: 'ค่าปรับคืนรถช้า วันละ', amount: m.late_day },
  ]
}
