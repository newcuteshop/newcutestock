// ===== ร้านผังงานแต่ง: ข้อความของฟอร์มตอบรับในหน้าแขก (ภาษาไทยเท่านั้น — บอสสั่ง 06/12/2569) =====
// แยกจาก i18n.ts เพื่อให้หน้าแขกครั้งแรกเบา (§13.1): ไฟล์นี้ถูกโหลดเฉพาะเมื่อแสดงฟอร์มตอบรับ (RsvpForm / OpenRsvpForm โหลดแยก)
// กติกาเดียวกับ i18n.ts: ไม่มี import ตอนรัน · ทุกคีย์เป็นภาษาไทย ไม่ว่าง ไม่มีคำอังกฤษ (tools/seat-tests/i18n.test.mjs ตรวจ)

export const FORM_DICT = {
  rsvp_title: 'ตอบรับร่วมงาน',
  rsvp_deadline: 'ตอบได้ถึง {date}',
  rsvp_pick: 'กรุณาเลือกว่าจะมาร่วมงานหรือไม่',
  rsvp_saved: 'บันทึกคำตอบแล้ว ขอบคุณค่ะ',
  rsvp_saved_at: 'บันทึกเมื่อ {time}',
  adults: 'ผู้ใหญ่',
  kids: 'เด็ก',
  fewer: 'ลดจำนวน{label}',
  more: 'เพิ่มจำนวน{label}',
  invited_cap: 'เชิญไว้ ผู้ใหญ่ {adults} เด็ก {kids}',
  no_pork: 'ไม่ทานหมู',
  vegetarian: 'มังสวิรัติ',
  allergy: 'แพ้อาหาร (ถ้ามี)',
  message: 'ข้อความถึงเจ้าภาพ (ถ้ามี)',
  need_one: 'กรุณาระบุจำนวนคนที่จะมาอย่างน้อย 1 คน',
  submit: 'ส่งคำตอบ',
  sending: 'กำลังส่ง…',
  unsure: 'ไม่แน่ใจว่าส่งถึงหรือยัง (สัญญาณอ่อน) กดส่งอีกครั้งได้ ระบบไม่นับซ้ำ',
  send_failed: 'ส่งไม่สำเร็จ กรุณาลองใหม่',
  send_rate_limited: 'ส่งบ่อยเกินไป กรุณารอสักครู่แล้วลองใหม่ หรือสอบถามที่โต๊ะลงทะเบียน',
  open_title: 'ตอบรับร่วมงาน',
  open_intro: 'สำหรับแขกที่ยังไม่มีชื่อในรายชื่อ กรอกข้อมูลด้านล่าง เจ้าภาพจะจัดโต๊ะให้',
  name_label: 'ชื่อ (ชื่อที่เจ้าภาพรู้จัก)',
  nickname_label: 'ชื่อเล่น',
  side_label: 'แขกฝ่าย',
  coming_label: 'จะมาร่วมงานไหม',
  open_yes: 'มาร่วมงาน',
  open_no: 'ไม่สะดวกมา',
  phone_label: 'เบอร์โทร (ไม่บังคับ)',
  privacy: 'เราเก็บชื่อ จำนวนผู้มา และเบอร์โทร (ถ้ากรอก) เพื่อจัดที่นั่งงานนี้เท่านั้น และจะลบหลังจบงาน',
  consent: 'ยินยอมให้เก็บเบอร์โทรเพื่อติดต่อเรื่องงานนี้',
  consent_needed: 'กรุณากดยินยอมให้เก็บเบอร์โทรก่อนส่ง',
  name_needed: 'กรุณากรอกชื่ออย่างน้อย 2 ตัวอักษร',
  phone_bad: 'เบอร์โทรใส่ได้เฉพาะตัวเลข + - และเว้นวรรค',
  required: 'จำเป็น',
  open_done: 'ส่งคำตอบแล้ว เจ้าภาพจะจัดโต๊ะให้ เมื่อจัดเสร็จค้นหาชื่อได้ที่หน้าหาโต๊ะ',
  open_done_no: 'ส่งคำตอบแล้ว ขอบคุณที่แจ้งให้ทราบ',
  open_another: 'ตอบรับให้อีกคน',
} as const

export type FormKey = keyof typeof FORM_DICT

/** ข้อความฟอร์ม แทน {ตัวแปร} ด้วย vars (กติกาเดียวกับ t() ใน i18n.ts) */
export function tf(key: FormKey, vars?: Record<string, string | number>): string {
  const raw: string = FORM_DICT[key] ?? String(key)
  if (!vars) return raw
  return raw.replace(/\{(\w+)\}/g, (m, name: string) => (Object.prototype.hasOwnProperty.call(vars, name) ? String(vars[name]) : m))
}
