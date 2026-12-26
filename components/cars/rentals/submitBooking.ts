// บันทึกใบเช่า 1 ครั้งของการกดปุ่ม — กดซ้ำด้วยรหัสเดิมได้เสมอ ไม่เกิดใบซ้ำหรือเงินซ้ำ
import type { CarPayInput, Rental } from '@/lib/cars'
import { carRpc, type CarResult } from '@/lib/carsRpc'
import { sameMoney } from '@/lib/money'
import { changesOf, type Values } from './bookingModel'

/** differs = ใบถูกบันทึกไว้ตั้งแต่กดครั้งก่อน แต่สถานะ/เงินที่รับไม่ตรงกับในฟอร์มตอนนี้ (ให้พนักงานไปตรวจในหน้าใบเช่า) */
export async function submitBooking({ id, rental, values, patch, hold, pay }: {
  id: string; rental: Rental | null; values: Values; patch: Values; hold: boolean; pay: Pick<CarPayInput, 'id' | 'amount' | 'method' | 'slip'> | null
}): Promise<{ res: CarResult<Rental>; differs: boolean }> {
  const save = (p: Record<string, unknown>, seen?: string) => carRpc<Rental>('car_save_booking', { p_id: id, p, ...(seen ? { p_seen: seen } : {}) })
  const status = hold ? 'hold' : 'booked'
  let res = rental ? await save(patch, rental.updated_at) : await save({ ...values, status, ...(pay ? { pay: [{ ...pay, kind: 'rent' }] } : {}) })
  if (!res.ok && !res.clash) {
    // เน็ตหลุดหลังกด = ไม่รู้ผล → อ่านใบนี้ดูว่าบันทึกไปแล้วหรือยัง
    const cur = await carRpc<Rental>('car_booking', { p_id: id })
    if (cur.ok && (!rental || (cur.data.updated_at !== rental.updated_at && Object.keys(changesOf(values, cur.data)).length === 0))) res = cur
  }
  if (res.ok && !rental) {
    // กดครั้งแรกบันทึกไปแล้ว แต่แก้ฟอร์มก่อนกดซ้ำ → ส่งส่วนที่แก้ตามไป
    const rest = changesOf(values, res.data)
    if (Object.keys(rest).length > 0) res = await save(rest, res.data.updated_at)
  }
  return { res, differs: res.ok && !rental && (res.data.status !== status || !sameMoney(res.data.paid, pay?.amount ?? 0)) }
}
