// ===== ความกว้างชื่อร้านในการ์ดหน้าเลือกร้าน (ฟังก์ชันล้วน) =====
// ชื่อร้านมาจากการตั้งค่าของแต่ละร้าน (ยาวเท่าไรก็ได้) แต่การ์ดต้องอยู่ในจอเดียว และห้ามตัดชื่อกลางคำ
// → ประมาณความกว้างชื่อเป็นหน่วย em ส่งให้ CSS แล้ว select.css คิดขนาดตัวอักษร = ความกว้างที่มี ÷ em
// ความกว้างต่อตัวอักษรวัดจากฟอนต์ Prompt หนา 800 (23/12/2569) ปัดขึ้นเล็กน้อย → ชื่อไม่ล้นการ์ด

const ZERO = /[\u0E31\u0E34-\u0E3A\u0E47-\u0E4E]/ // สระบน/ล่าง วรรณยุกต์ (ซ้อนบนพยัญชนะ)
const NARROW = /[.,:;!'|ijlI ]/
const HALF = /[เโใไะาำๅtfr()[\]{}/"\-1J]/
const WIDE = /[ฌญฒณพฟmwMW%@&]/
const UPPER = /[A-Z]/

/** ความกว้างโดยประมาณของข้อความ (em) */
export function textEm(text: string): number {
  let em = 0
  for (const ch of Array.from(text)) {
    if (ZERO.test(ch)) continue
    em += NARROW.test(ch) ? 0.3 : HALF.test(ch) ? 0.43 : WIDE.test(ch) ? 1 : UPPER.test(ch) ? 0.8 : 0.68
  }
  return em
}

/** ชื่อที่ไม่เกินนี้ = "ชื่อสั้น" ใช้ขนาดเดียวกันทุกใบ (ตามชื่อสั้นที่กว้างที่สุด) — แถวชื่อดูเป็นชุดเดียวกัน */
const SHORT_EM = 8.5
/** ชื่อกลางๆ (ไม่เกินนี้) อยู่บรรทัดเดียว และชื่อสั้นใหญ่กว่าได้ไม่เกิน 1.2 เท่า */
const MID_EM = 10
/** ชื่อสั้นมาก (เช่น 2–3 ตัวอักษร) ไม่ใหญ่เกินการ์ด */
const MIN_EM = 5
/** คำเดียวยาวเกินนี้ (ชื่อไทยยาวไม่เว้นวรรค) ให้เบราว์เซอร์ตัดบรรทัดตามคำไทยได้ ไม่ย่อจนอ่านไม่ออก */
const MAX_WORD_EM = 11

/**
 * ความกว้างของชื่อแต่ละใบ (ลำดับเดียวกับ names):
 *   one = ทั้งชื่อในบรรทัดเดียว ; two = บรรทัดที่กว้างที่สุดเมื่อแบ่งเป็น 2 บรรทัด (อย่างน้อยเท่าคำที่ยาวที่สุด)
 * CSS เลือกแบบที่ได้ตัวอักษรใหญ่กว่า
 */
export function nameFits(names: readonly string[]): { one: number; two: number }[] {
  const raw = names.map(n => {
    const text = n.trim().replace(/\s+/g, ' ')
    const word = Math.min(MAX_WORD_EM, Math.max(0, ...text.split(' ').map(textEm)))
    const one = Math.max(MIN_EM, textEm(text))
    return { one, two: Math.max(MIN_EM, word, one * 0.55) }
  })
  const widest = (limit: number) => Math.max(MIN_EM, ...raw.map(r => r.one).filter(e => e <= limit))
  const short = Math.max(widest(SHORT_EM), widest(MID_EM) / 1.2)
  const round = (n: number) => Math.round(n * 100) / 100
  return raw.map(r => (r.one <= SHORT_EM ? { one: round(short), two: round(short) } : { one: round(r.one), two: round(r.two) }))
}
