// ===== ร้านผังงานแต่ง: ข้อความของฟอร์มตอบรับในหน้าแขก (ไทย + อังกฤษ) =====
// แยกจาก i18n.ts เพื่อให้หน้าแขกครั้งแรกเบา (§13.1): ไฟล์นี้ถูกโหลดเฉพาะเมื่อแสดงฟอร์มตอบรับ (RsvpForm / OpenRsvpForm โหลดแยก)
// กติกาเดียวกับ i18n.ts: ไม่มี import ตอนรัน · ทุกคีย์มี th/en ไม่ว่าง · ตัวแปร {x} ตรงกัน (tools/seat-tests/i18n.test.mjs ตรวจ)

export const FORM_DICT = {
  rsvp_title: { th: 'ตอบรับร่วมงาน', en: 'Reply to the invitation' },
  rsvp_deadline: { th: 'ตอบได้ถึง {date}', en: 'Please reply by {date}' },
  rsvp_pick: { th: 'กรุณาเลือกว่าจะมาร่วมงานหรือไม่', en: 'Please choose whether you will attend.' },
  rsvp_saved: { th: 'บันทึกคำตอบแล้ว ขอบคุณค่ะ', en: 'Your reply is saved. Thank you!' },
  rsvp_saved_at: { th: 'บันทึกเมื่อ {time}', en: 'Saved {time}' },
  adults: { th: 'ผู้ใหญ่', en: 'Adults' },
  kids: { th: 'เด็ก', en: 'Children' },
  fewer: { th: 'ลดจำนวน{label}', en: 'Fewer {label}' },
  more: { th: 'เพิ่มจำนวน{label}', en: 'More {label}' },
  invited_cap: { th: 'เชิญไว้ ผู้ใหญ่ {adults} เด็ก {kids}', en: 'Invited: {adults} adults, {kids} children' },
  no_pork: { th: 'ไม่ทานหมู', en: 'No pork' },
  vegetarian: { th: 'มังสวิรัติ', en: 'Vegetarian' },
  allergy: { th: 'แพ้อาหาร (ถ้ามี)', en: 'Food allergies (if any)' },
  message: { th: 'ข้อความถึงเจ้าภาพ (ถ้ามี)', en: 'Message to the hosts (optional)' },
  need_one: { th: 'กรุณาระบุจำนวนคนที่จะมาอย่างน้อย 1 คน', en: 'Please enter at least 1 guest.' },
  submit: { th: 'ส่งคำตอบ', en: 'Send reply' },
  sending: { th: 'กำลังส่ง…', en: 'Sending…' },
  unsure: { th: 'ไม่แน่ใจว่าส่งถึงหรือยัง (สัญญาณอ่อน) กดส่งอีกครั้งได้ ระบบไม่นับซ้ำ', en: 'Not sure it was sent (weak signal). You can press send again; it will not be counted twice.' },
  send_failed: { th: 'ส่งไม่สำเร็จ กรุณาลองใหม่', en: "Couldn't send. Please try again." },
  send_rate_limited: { th: 'ส่งบ่อยเกินไป กรุณารอสักครู่แล้วลองใหม่', en: 'Too many attempts. Please wait a moment and try again.' },
  open_title: { th: 'ตอบรับร่วมงาน', en: 'Reply to the invitation' },
  open_intro: { th: 'สำหรับแขกที่ยังไม่มีชื่อในรายชื่อ กรอกข้อมูลด้านล่าง เจ้าภาพจะจัดโต๊ะให้', en: 'For guests not yet on the list. Fill in the form and the hosts will assign your table.' },
  name_label: { th: 'ชื่อ (ชื่อที่เจ้าภาพรู้จัก)', en: 'Your name (as the hosts know you)' },
  nickname_label: { th: 'ชื่อเล่น', en: 'Nickname' },
  side_label: { th: 'แขกฝ่าย', en: 'Guest of' },
  coming_label: { th: 'จะมาร่วมงานไหม', en: 'Will you attend?' },
  open_yes: { th: 'มาร่วมงาน', en: 'Yes, I will attend' },
  open_no: { th: 'ไม่สะดวกมา', en: "Sorry, I can't attend" },
  phone_label: { th: 'เบอร์โทร (ไม่บังคับ)', en: 'Phone (optional)' },
  privacy: { th: 'เราเก็บชื่อ จำนวนผู้มา และเบอร์โทร (ถ้ากรอก) เพื่อจัดที่นั่งงานนี้เท่านั้น และจะลบหลังจบงาน', en: 'We keep your name, number of guests and phone (if given) only to arrange seating for this event, and delete them after the event.' },
  consent: { th: 'ยินยอมให้เก็บเบอร์โทรเพื่อติดต่อเรื่องงานนี้', en: 'I agree that my phone number may be kept to contact me about this event' },
  consent_needed: { th: 'กรุณากดยินยอมให้เก็บเบอร์โทรก่อนส่ง', en: 'Please tick the consent box to share your phone number.' },
  name_needed: { th: 'กรุณากรอกชื่ออย่างน้อย 2 ตัวอักษร', en: 'Please enter your name (at least 2 letters).' },
  phone_bad: { th: 'เบอร์โทรใส่ได้เฉพาะตัวเลข + - และเว้นวรรค', en: 'Phone may contain only digits, +, - and spaces.' },
  required: { th: 'จำเป็น', en: 'required' },
  open_done: { th: 'ส่งคำตอบแล้ว เจ้าภาพจะจัดโต๊ะให้ เมื่อจัดเสร็จค้นหาชื่อได้ที่หน้าหาโต๊ะ', en: 'Reply sent. The hosts will assign your table; once done, search your name on the table search page.' },
  open_another: { th: 'ตอบรับให้อีกคน', en: 'Reply for someone else' },
} as const

export type FormKey = keyof typeof FORM_DICT

/** ข้อความฟอร์มในภาษาที่เลือก แทน {ตัวแปร} ด้วย vars (กติกาเดียวกับ t() ใน i18n.ts) */
export function tf(key: FormKey, lang: 'th' | 'en', vars?: Record<string, string | number>): string {
  const entry = FORM_DICT[key]
  const raw: string = entry ? (lang === 'en' ? entry.en : entry.th) : String(key)
  if (!vars) return raw
  return raw.replace(/\{(\w+)\}/g, (m, name: string) => (Object.prototype.hasOwnProperty.call(vars, name) ? String(vars[name]) : m))
}
