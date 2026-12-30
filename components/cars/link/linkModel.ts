// ลิงก์ลูกค้าในหน้าใบเช่า: ข้อความสถานะ (ไม่แตะฐานข้อมูลและหน้าจอ)
import { CARS_MISSING_MSG, carWhen, type CarCustomer, type Rental } from '@/lib/cars'
import { customerGaps, mustGaps } from '@/lib/carsContract'
import { LINK_MISSING_MSG, agoText, customerLink, isSharing, type CarLink, type CarPoint, type CarWhere } from '@/lib/carsLink'

/** ชื่อผู้บันทึกของสัญญาที่ลูกค้าเซ็นเอง (ฐานข้อมูลใส่ให้ใน mycar_sign) */
export const SIGNED_BY_LINK = 'ลูกค้าเซ็นผ่านลิงก์'
/** ข้อความของ carRpc เมื่อฐานข้อมูลยังไม่มีฟังก์ชัน → บอกไฟล์ที่ต้องรันของเรื่องนี้ */
export const linkError = (error: string) => (error === CARS_MISSING_MSG ? LINK_MISSING_MSG : error)
export const isLive = (r: Pick<Rental, 'status'>) => r.status === 'hold' || r.status === 'booked' || r.status === 'out'
/** ลูกค้าต้องมีเบอร์ที่ใช้ 4 ตัวท้ายได้ (เกณฑ์เดียวกับฐานข้อมูล) */
export const hasTail = (c: Pick<CarCustomer, 'phone' | 'phone2'>) => [c.phone, c.phone2].some(v => (v ?? '').replace(/\D/g, '').length >= 4)
/** ลิงก์เต็มที่ส่งให้ลูกค้า (ลิงก์โหลดบนเครื่องคนใช้เท่านั้น เซิร์ฟเวอร์ไม่รู้โดเมนจริง) */
export const linkUrl = (link: Pick<CarLink, 'token'>) => customerLink(typeof window === 'undefined' ? '' : window.location.origin, link.token)
/** รอลูกค้าเซ็นอยู่จริง: ลูกค้าเปิดลิงก์ได้และใบเช่ายังไม่จบ */
export const isWaiting = (link: CarLink | null, r: Pick<Rental, 'status'>) => !!link && link.open && link.ready && !link.over && link.state === 'wait' && isLive(r)
/** ล็อกคิวหมดเวลา: ลูกค้ากรอกข้อมูลไม่ได้จนกว่าร้านจะล็อกคิวต่อหรือยืนยัน */
const holdOver = (r: Pick<Rental, 'status' | 'hold_until'>, now: number) => r.status === 'hold' && !!r.hold_until && Date.parse(r.hold_until) <= now
/** ลูกค้ายังให้ข้อมูลที่สัญญาต้องใช้ไม่ครบ (เบอร์โทรร้านใส่เอง ไม่นับ) */
export const lacksInfo = (r: Pick<Rental, 'status' | 'contract_ok' | 'customer' | 'drivers' | 'hold_until'>, now: number) =>
  isLive(r) && !holdOver(r, now) && !r.contract_ok && mustGaps(customerGaps({ customer: { ...r.customer, phone: '-' }, drivers: r.drivers })).length > 0
/** รอลูกค้ากรอกข้อมูลเองในลิงก์ */
export const isAsking = (link: CarLink | null, r: Parameters<typeof lacksInfo>[0], now: number) => !!link && link.asks && link.open && !link.over && link.state !== 'wait' && !link.info && lacksInfo(r, now)
/** ลิงก์ที่ใส่ในข้อความ LINE : ในลิงก์มีอะไรให้ลูกค้าทำ */
export const lineLink = (link: CarLink, r: Rental, now: number) => ({ url: linkUrl(link), sign: isWaiting(link, r), fill: isAsking(link, r, now) })
export const ASK_MISSING_MSG = 'ให้ลูกค้ากรอกข้อมูลเองยังใช้ไม่ได้ ต้องรันไฟล์ supabase-fix-49 ก่อน'
/** มีรายการเงินที่ลงหรือยกเลิกหลังส่งสัญญา: ยอดในสัญญาที่รอเซ็นเป็นยอดก่อนหน้านั้น */
export const paidAfterSend = (link: Pick<CarLink, 'made_at'>, r: Pick<Rental, 'payments'>): boolean => {
  const sent = Date.parse(link.made_at)
  return r.payments.some(p => (Date.parse(p.created_at) > sent) !== (!!p.void_at && Date.parse(p.void_at) > sent))
}
/** ฉบับที่ใช้อยู่ลูกค้าเซ็นเองผ่านลิงก์: ชื่อหรือเลขบัตรไม่ตรงกับตัวจริง = ให้เซ็นใหม่ต่อหน้าได้ */
export const signedByLink = (r: Pick<Rental, 'contract_ok' | 'contracts'>) => r.contract_ok && r.contracts[0]?.by_name === SIGNED_BY_LINK
export const SIGN_AGAIN = { label: 'ให้ลูกค้าเซ็นใหม่ที่ร้าน', why: 'ใช้เมื่อชื่อหรือเลขบัตรในสัญญาไม่ถูก แก้ข้อมูลลูกค้าก่อนแล้วค่อยเซ็น' } as const

/** สถานะสัญญาเป็นคำ ; send = ปุ่มส่งสัญญา (ไม่มี = ไม่ต้องส่ง) ; justSigned = เซ็นแล้วแต่ใบเช่าบนจอยังไม่ได้โหลดใหม่ ; holdOver = ล็อกคิวหมดเวลา ฐานข้อมูลไม่รับลายเซ็น */
export function contractView(link: Pick<CarLink, 'state' | 'open' | 'over'>, r: Pick<Rental, 'status' | 'contract_ok' | 'contracts'>, justSigned = false, holdOver = false): { tone: 'ok' | 'warn' | 'info'; text: string; send?: string } {
  const opens = link.open && !link.over
  if (r.contract_ok || justSigned) return { tone: 'ok', text: 'ลูกค้าเซ็นสัญญาแล้ว' }
  if (!isLive(r)) return { tone: 'info', text: r.status === 'cancelled' ? `ใบเช่านี้ยกเลิกแล้ว${opens ? ' ลูกค้าเปิดลิงก์จะเห็นว่ายกเลิก' : ''}` : 'จบการเช่าแล้ว โดยลูกค้าไม่ได้เซ็นสัญญาฉบับล่าสุด' }
  if (link.state === 'wait' && opens && holdOver) return { tone: 'warn', text: 'ล็อกคิวหมดเวลาแล้ว ลูกค้ายังเซ็นสัญญาไม่ได้\nต่อเวลาล็อกคิวที่ปุ่ม "แก้ใบเช่า" หรือยืนยันการจองก่อน แล้วลูกค้าเซ็นจากลิงก์เดิมได้เลย' }
  if (link.state === 'wait') return { tone: 'info', text: opens ? 'ส่งสัญญาแล้ว รอลูกค้าเซ็น' : 'ลูกค้ายังไม่ได้เซ็นสัญญา' }
  if (link.state === 'stale') return { tone: 'warn', text: 'ข้อมูลเปลี่ยนหลังส่งสัญญา ลูกค้าเซ็นฉบับเดิมไม่ได้แล้ว ต้องส่งฉบับใหม่', send: 'ส่งสัญญาฉบับใหม่' }
  return r.contracts.length > 0 ? { tone: 'warn', text: 'ฉบับที่เซ็นไว้ใช้ไม่ได้แล้ว ต้องส่งฉบับใหม่ให้เซ็นอีกครั้ง', send: 'ส่งสัญญาฉบับใหม่' } : { tone: 'info', text: 'ยังไม่ได้ส่งสัญญาให้ลูกค้าเซ็น', send: 'ส่งสัญญาให้ลูกค้าเซ็น' }
}

/** ไม่มีจุดใหม่นานเท่านี้ = ลูกค้าน่าจะปิดหน้าไปแล้ว (ปกติส่งทุก 1 นาที) */
const QUIET_MS = 5 * 60_000
/** สถานะสั้นในหน้าภาพรวม (เกณฑ์เดียวกับหน้าใบเช่า) */
export const whereShort = (w: Pick<CarWhere, 'on' | 'at'>, now: number): { kind: 'on' | 'quiet' | 'off'; text: string } =>
  !w.on ? { kind: 'off', text: 'หยุดแชร์แล้ว' } : now - Date.parse(w.at) < QUIET_MS ? { kind: 'on', text: 'กำลังแชร์' } : { kind: 'quiet', text: 'ไม่มีตำแหน่งใหม่เข้ามา' }
/** on = ตำแหน่งยังเข้ามาอยู่ ; quiet = กดแชร์ไว้แต่เงียบไป ; off = หยุดแล้ว ; never = ไม่เคยแชร์ */
export function whereView(link: CarLink, now: number): { kind: 'on' | 'quiet' | 'off' | 'never'; text: string } {
  const last = link.points[0]
  if (isSharing(link)) return last && now - Date.parse(last.at) < QUIET_MS ? { kind: 'on', text: 'กำลังแชร์ตำแหน่ง' } : { kind: 'quiet', text: 'ลูกค้ากดแชร์ไว้ แต่ไม่มีตำแหน่งใหม่เข้ามา' }
  if (link.share_at) return { kind: 'off', text: `หยุดแชร์แล้ว${link.share_off ? ` ${carWhen(link.share_off, true)}` : ''}` }
  return { kind: 'never', text: 'ลูกค้ายังไม่ได้แชร์ตำแหน่ง' }
}
export const pointWhen = (p: Pick<CarPoint, 'at'>, now: number) => `${carWhen(p.at, true)} (${agoText(p.at, now)})`
/** ขยับเกิน 50 เมตร = เลื่อนแผนที่ตาม (ขยับน้อยกว่านี้คือความคลาดเคลื่อน ไม่ต้องโหลดแผนที่ใหม่ทุกนาที) */
export function movedFar(a: CarPoint, b: CarPoint): boolean {
  const m = 111_000
  return Math.hypot((a.lat - b.lat) * m, (a.lng - b.lng) * m * Math.cos((a.lat * Math.PI) / 180)) > 50
}
