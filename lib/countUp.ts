// ===== ตัวเลขวิ่ง: ส่วนคำนวณล้วน (ไม่แตะหน้าจอ — ทดสอบได้ตรงๆ) =====
// รับ "ข้อความที่จัดรูปแบบเสร็จแล้ว" เช่น '฿52,000.75' แล้วสร้างข้อความระหว่างทางให้หน้าตาเหมือนกัน
// → ข้อความสุดท้ายคือข้อความเดิมของหน้านั้นทุกตัวอักษรเสมอ (ไม่คำนวณยอดเงินใหม่ จึงไม่มีทางปัดเศษเพี้ยน)

export interface CountText {
  prefix: string
  suffix: string
  value: number
  decimals: number
  grouped: boolean
}

/**
 * อ่านตัวเลขจากข้อความ — มีตัวเลขได้ชุดเดียวเท่านั้น
 * '3 จาก 10', '26/12/2569', '10:30', '08-1234', '-' → null (ไม่ใช่ตัวเลขที่ควรวิ่ง แสดงนิ่งตามเดิม)
 */
export function parseCountText(text: string): CountText | null {
  const found = text.match(/\d[\d,]*(?:\.\d+)?/g)
  if (!found || found.length !== 1) return null
  const token = found[0]
  const at = text.indexOf(token)
  const [whole, frac = ''] = token.split('.')
  // ต้องเป็นรูปแบบตัวเลขจริง: คั่นหลักพันถูกตำแหน่ง ไม่ขึ้นต้นด้วยศูนย์ (รหัส/เบอร์โทร)
  if (whole.includes(',') ? !/^\d{1,3}(,\d{3})+$/.test(whole) : /^0\d/.test(whole)) return null
  const value = Number(token.replace(/,/g, ''))
  if (!Number.isFinite(value) || value > Number.MAX_SAFE_INTEGER) return null
  return {
    prefix: text.slice(0, at),
    suffix: text.slice(at + token.length),
    value,
    decimals: frac.length,
    // 1000 ขึ้นไปที่ไม่มีจุลภาค (เช่น ปี/รหัส) ต้องไม่เติมจุลภาคให้เอง
    grouped: whole.includes(',') || value < 1000,
  }
}

/** ข้อความของค่าระหว่างทาง (รูปแบบเดียวกับข้อความเดิม) */
export function countTextAt(p: CountText, value: number): string {
  const text = value.toLocaleString('en-US', {
    minimumFractionDigits: p.decimals, maximumFractionDigits: p.decimals, useGrouping: p.grouped,
  })
  return p.prefix + text + p.suffix
}

/** ออกตัวเร็วแล้วค่อยๆ หยุด (t = 0..1) */
export function easeOut(t: number): number {
  const x = Math.min(1, Math.max(0, t))
  return 1 - Math.pow(1 - x, 4)
}
