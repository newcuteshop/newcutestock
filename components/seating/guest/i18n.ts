// ===== ร้านผังงานแต่ง: ข้อความทุกคำของหน้าแขก /seat/* (ไทย + อังกฤษ) =====
// ไฟล์นี้ไม่มี import ตอนรัน (ชุดทดสอบ tools/seat-tests/i18n.test.mjs โหลดตรงด้วย Node) — ห้ามเพิ่ม import ที่ไม่ใช่ import type
// ทุกคีย์ต้องมีทั้ง th และ en ไม่ว่าง และตัวแปร {ชื่อ} ในสองภาษาต้องตรงกัน (ชุดทดสอบตรวจ)
// ข้อความในฟอร์มตอบรับแยกไว้ที่ i18nForms.ts (โหลดเฉพาะตอนแสดงฟอร์ม — หน้าแรกเบาตามงบ §13.1)
// เขียนใหม่ทั้งหมด ไม่ลอกถ้อยคำจากผลิตภัณฑ์อื่น

export type GuestLang = 'th' | 'en'

export const GUEST_DICT = {
  // ----- แถบบน / ภาษา / ขนาดตัวอักษร -----
  lang_button: { th: 'English', en: 'ภาษาไทย' },
  lang_aria: { th: 'เปลี่ยนเป็นภาษาอังกฤษ', en: 'Switch to Thai' },
  size_normal_aria: { th: 'ตัวอักษรขนาดปกติ', en: 'Normal text size' },
  size_large_aria: { th: 'ตัวอักษรขนาดใหญ่', en: 'Large text size' },
  starts_at: { th: 'เวลา {time} น.', en: 'at {time}' },
  open_map: { th: 'เปิดแผนที่นำทาง', en: 'Open directions' },
  announcement: { th: 'ประกาศ', en: 'Announcement' },

  // ----- ค้นหา -----
  search_label: { th: 'พิมพ์ชื่อหรือชื่อเล่นของคุณ', en: 'Type your name or nickname' },
  search_placeholder: { th: 'เช่น นุ่น หรือ สมชาย', en: 'e.g. Noon or Somchai' },
  search_button: { th: 'ค้นหา', en: 'Search' },
  search_min: { th: 'พิมพ์อย่างน้อย 2 ตัวอักษร', en: 'Type at least 2 letters' },
  searching: { th: 'กำลังค้นหา…', en: 'Searching…' },
  results_title: { th: 'แตะชื่อของคุณเพื่อดูโต๊ะ', en: 'Tap your name to see your table' },
  more_results: { th: 'แสดง 8 รายชื่อแรก พิมพ์ชื่อให้ยาวขึ้นเพื่อให้แม่นขึ้น', en: 'Showing the first 8 names. Type more to narrow it down.' },
  too_many: { th: 'มีชื่อคล้ายกันหลายคน พิมพ์ให้ยาวขึ้นอีกนิด เช่น ชื่อจริง', en: 'Many similar names. Please type a little more, such as your first name.' },
  no_match: { th: 'ไม่พบชื่อนี้ ลองพิมพ์ชื่อเล่นหรือชื่อจริง หรือสอบถามที่โต๊ะลงทะเบียน', en: 'Name not found. Try your nickname or first name, or ask at the registration desk.' },
  lookup_off: { th: 'เจ้าภาพยังไม่เปิดให้ค้นหาโต๊ะ', en: 'The hosts have not opened table search yet.' },
  busy: { th: 'ตอนนี้มีคนค้นหาพร้อมกันมาก ลองพิมพ์ชื่อหรือชื่อเล่นให้เต็มคำ (ค้นได้ทันที) หรือสอบถามที่โต๊ะลงทะเบียน', en: 'Too many searches right now. Type your full first name or nickname (this always works), or ask at the registration desk.' },
  rate_limited: { th: 'ค้นหาบ่อยเกินไป กรุณารอสักครู่แล้วลองใหม่', en: 'Too many searches. Please wait a moment and try again.' },
  party_for: { th: 'สำหรับ {n} ท่าน', en: 'For {n} guests' },
  party_for_one: { th: 'สำหรับ 1 ท่าน', en: 'For 1 guest' },
  no_table_short: { th: 'ยังไม่มีโต๊ะ', en: 'No table yet' },
  table_word: { th: 'โต๊ะ', en: 'Table' },
  side_groom: { th: 'ฝ่ายเจ้าบ่าว', en: "Groom's side" },
  side_bride: { th: 'ฝ่ายเจ้าสาว', en: "Bride's side" },
  side_both: { th: 'ทั้งสองฝ่าย', en: 'Both sides' },

  // ----- ผลลัพธ์ (โต๊ะของคุณ) -----
  hello: { th: 'สวัสดีคุณ{name}', en: 'Hello, {name}' },
  your_table: { th: 'โต๊ะของคุณ', en: 'Your table' },
  free_seats: { th: 'โต๊ะนี้ยังว่างอีก {n} ที่', en: '{n} seats still free at this table' },
  sit_with: { th: 'นั่งกับ: {names}', en: 'Sitting with: {names}' },
  no_table: { th: 'ยังไม่ได้จัดโต๊ะ กรุณาติดต่อโต๊ะลงทะเบียน', en: 'Your table is not assigned yet. Please ask at the registration desk.' },
  checked_in: { th: 'เช็คอินแล้ว', en: 'Checked in' },
  view_all: { th: 'ดูผังทั้งหมด', en: 'Whole map' },
  back_to_table: { th: 'กลับไปที่โต๊ะของฉัน', en: 'Back to my table' },
  share: { th: 'แชร์', en: 'Share' },
  copied: { th: 'คัดลอกลิงก์แล้ว', en: 'Link copied' },
  copy_failed: { th: 'คัดลอกไม่ได้ กดค้างที่แถบที่อยู่เว็บเพื่อคัดลอกเอง', en: "Couldn't copy. Long-press the address bar to copy the link." },
  refresh: { th: 'รีเฟรช', en: 'Refresh' },
  loading: { th: 'กำลังโหลด…', en: 'Loading…' },
  updated_at: { th: 'อัปเดตเมื่อ {time}', en: 'Updated {time}' },
  not_me: { th: 'ไม่ใช่ฉัน / ค้นหาใหม่', en: 'Not me / search again' },
  share_title: { th: 'โต๊ะของฉันในงาน {couple}', en: 'My table at {couple}' },

  // ----- แผนที่ / อยู่ตรงไหน -----
  where_is: { th: 'อยู่ตรงไหน', en: 'Where is' },
  clear_highlight: { th: 'ปิดไฮไลต์', en: 'Clear' },
  map_label: { th: 'ผังสถานที่จัดงาน', en: 'Venue map' },
  map_label_table: { th: 'ผังสถานที่จัดงาน เน้นโต๊ะ {code}', en: 'Venue map with table {code} highlighted' },
  zoom_in: { th: 'ซูมเข้า', en: 'Zoom in' },
  zoom_out: { th: 'ซูมออก', en: 'Zoom out' },
  map_hint: { th: 'ใช้สองนิ้วซูม ลากเพื่อเลื่อนผัง', en: 'Pinch to zoom, drag to move' },
  places_of: { th: '{name}: {places}', en: '{name}: {places}' },

  // ----- กำหนดการ / ข้อมูลงาน -----
  schedule: { th: 'กำหนดการ', en: 'Schedule' },
  wifi: { th: 'Wi-Fi ของงาน', en: 'Event Wi-Fi' },
  wifi_pass: { th: 'รหัสผ่าน: {pass}', en: 'Password: {pass}' },
  rsvp_open_link: { th: 'ยังไม่มีชื่อ? ตอบรับร่วมงาน', en: 'Not on the list? Reply here' },

  // ----- QR โต๊ะ -----
  table_here: { th: 'คุณอยู่ที่โต๊ะ {code}', en: 'You are at table {code}' },
  table_here_named: { th: 'คุณอยู่ที่{name}', en: 'You are at {name}' },
  table_not_yours: { th: 'ไม่ใช่โต๊ะของคุณ? ค้นหาชื่อ', en: 'Not your table? Search your name' },
  table_unknown: { th: 'ไม่พบโต๊ะจาก QR นี้ในผังล่าสุด — ค้นหาด้วยชื่อแทน', en: 'This table QR is not on the current map. Please search by name.' },

  // ----- สถานะของงาน / เน็ต -----
  state_draft: { th: 'ผังงานนี้ยังไม่เปิดให้ดู', en: 'This seating plan is not open yet.' },
  state_draft_hint: { th: 'ลองเปิดใหม่ใกล้วันงาน หรือสอบถามเจ้าภาพ', en: 'Please try again closer to the day, or ask the hosts.' },
  state_closed: { th: 'งานนี้จบแล้ว ขอบคุณที่มาร่วมงาน', en: 'This event has ended. Thank you for coming.' },
  state_not_found: { th: 'ไม่พบงานนี้ ตรวจลิงก์หรือสแกน QR ใหม่อีกครั้ง', en: 'Event not found. Check the link or scan the QR code again.' },
  not_ready: { th: 'ระบบหาโต๊ะยังไม่พร้อมใช้งาน กรุณาสอบถามที่โต๊ะลงทะเบียน', en: 'Table search is not available yet. Please ask at the registration desk.' },
  offline_cached: { th: 'ข้อมูลล่าสุดเมื่อ {time} — สัญญาณอ่อน', en: 'Last updated {time} — weak signal' },
  offline_none: { th: 'เชื่อมต่อไม่ได้ ตรวจสัญญาณแล้วลองใหม่', en: "Can't connect. Check your signal and try again." },
  retry: { th: 'ลองใหม่', en: 'Try again' },

  // ----- ลิงก์ส่วนตัว -----
  party_invalid: { th: 'ลิงก์นี้ใช้ไม่ได้แล้ว ลองค้นหาด้วยชื่อแทน', en: 'This link no longer works. Please search by name instead.' },
  go_search: { th: 'ไปหน้าค้นหาโต๊ะ', en: 'Go to table search' },
  my_qr: { th: 'แสดง QR ให้เจ้าหน้าที่', en: 'Show QR to staff' },
  my_qr_hide: { th: 'ซ่อน QR', en: 'Hide QR' },
  my_qr_hint: { th: 'ให้เจ้าหน้าที่โต๊ะลงทะเบียนสแกน QR นี้', en: 'Let the registration staff scan this code' },
  my_qr_fail: { th: 'สร้าง QR ไม่สำเร็จ ลองใหม่อีกครั้ง', en: "Couldn't create the QR code. Please try again." },
  my_qr_alt: { th: 'QR ส่วนตัวของ {name}', en: 'Personal QR code for {name}' },

  // ----- คำตอบรับ (ข้อความในฟอร์มอยู่ใน i18nForms.ts) -----
  rsvp_yes: { th: 'มาแน่นอน', en: 'Will attend' },
  rsvp_no: { th: 'ไม่สะดวกมา', en: "Can't attend" },
  rsvp_maybe: { th: 'ยังไม่แน่ใจ', en: 'Not sure yet' },
  rsvp_pending: { th: 'ยังไม่ได้ตอบ', en: 'Not answered yet' },
  rsvp_current: { th: 'คำตอบของคุณ: {answer}', en: 'Your reply: {answer}' },
  rsvp_closed: { th: 'ปิดรับคำตอบทางลิงก์แล้ว ติดต่อเจ้าภาพได้โดยตรง', en: 'Online replies are closed. Please contact the hosts directly.' },
  server_msg: { th: '{message}', en: 'The system replied: {message}' },

  open_closed: { th: 'งานนี้ไม่ได้เปิดรับคำตอบแบบนี้ ติดต่อเจ้าภาพได้โดยตรง', en: 'This reply form is not open. Please contact the hosts directly.' },
  back_event: { th: 'กลับไปหน้าหาโต๊ะ', en: 'Back to table search' },
} as const

export type GuestKey = keyof typeof GUEST_DICT

/** ข้อความของคีย์ในภาษาที่เลือก แทน {ตัวแปร} ด้วยค่าใน vars (ไม่มีค่า = คง {ตัวแปร} ไว้ให้เห็นว่าลืมส่ง) */
export function t(key: GuestKey, lang: GuestLang, vars?: Record<string, string | number>): string {
  const entry = GUEST_DICT[key]
  const raw: string = entry ? (lang === 'en' ? entry.en : entry.th) : String(key)
  if (!vars) return raw
  return raw.replace(/\{(\w+)\}/g, (m, name: string) => (Object.prototype.hasOwnProperty.call(vars, name) ? String(vars[name]) : m))
}

/** ชื่อตัวแปร {x} ทั้งหมดในข้อความ (เรียงตามตัวอักษร ไม่ซ้ำ) — ใช้ในชุดทดสอบ */
export function placeholdersOf(text: string): string[] {
  const out: string[] = []
  const re = /\{(\w+)\}/g
  let m: RegExpExecArray | null
  while ((m = re.exec(text)) !== null) if (!out.includes(m[1])) out.push(m[1])
  return out.sort()
}

/** คำตอบรับเป็นข้อความ */
export function rsvpWord(status: 'pending' | 'yes' | 'no' | 'maybe', lang: GuestLang): string {
  if (status === 'yes') return t('rsvp_yes', lang)
  if (status === 'no') return t('rsvp_no', lang)
  if (status === 'maybe') return t('rsvp_maybe', lang)
  return t('rsvp_pending', lang)
}

/** ฝ่ายของแขก */
export function sideWord(side: 'groom' | 'bride' | 'both', lang: GuestLang): string {
  return t(side === 'groom' ? 'side_groom' : side === 'bride' ? 'side_bride' : 'side_both', lang)
}

/** "สำหรับ N ท่าน" (1 ท่านแยกคำในภาษาอังกฤษ) */
export function partyForText(n: number, lang: GuestLang): string {
  return n === 1 ? t('party_for_one', lang) : t('party_for', lang, { n })
}

// ----- วันเวลา (หน้าแขกไม่ใช้ lib/format ทั้งก้อน — งบขนาดหน้า §13.1 ; ผลตรงกับ formatThaiDate / formatThaiDayLong / formatThaiTime) -----
const TH_DAYS = ['อาทิตย์', 'จันทร์', 'อังคาร', 'พุธ', 'พฤหัสบดี', 'ศุกร์', 'เสาร์']
const TH_MONTHS = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.']
const EN_DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']
const EN_MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']

function ymd(key: string | null | undefined): { y: number; m: number; d: number; wd: number } | null {
  const x = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(key ?? ''))
  if (!x) return null
  const y = Number(x[1])
  const m = Number(x[2])
  const d = Number(x[3])
  if (m < 1 || m > 12 || d < 1 || d > 31) return null
  return { y, m, d, wd: new Date(Date.UTC(y, m - 1, d)).getUTCDay() }
}
const p2 = (n: number) => (n < 10 ? '0' : '') + n

/** 'YYYY-MM-DD' → 'dd/mm/yyyy' ปี พ.ศ. ; อ่านไม่ได้ → '' */
export function thaiDate(key: string | null | undefined): string {
  const v = ymd(key)
  return v ? `${p2(v.d)}/${p2(v.m)}/${v.y + 543}` : ''
}

/** 'YYYY-MM-DD' → 'วันเสาร์ที่ 12 ธ.ค. 2569' ; อ่านไม่ได้ → '' */
export function thaiDayLong(key: string | null | undefined): string {
  const v = ymd(key)
  return v ? `วัน${TH_DAYS[v.wd]}ที่ ${v.d} ${TH_MONTHS[v.m - 1]} ${v.y + 543}` : ''
}

/** วันที่ภาษาอังกฤษแบบคริสต์ศักราช จาก 'YYYY-MM-DD' เช่น 'Saturday 12 December 2026' ; อ่านไม่ได้ → '' */
export function englishDate(key: string | null | undefined, withWeekday = true): string {
  const v = ymd(key)
  return v ? `${withWeekday ? EN_DAYS[v.wd] + ' ' : ''}${v.d} ${EN_MONTHS[v.m - 1]} ${v.y}` : ''
}

/** เวลา 'HH:MM' ตามเวลาไทย (UTC+7 ไม่มีเวลาออมแสง) จากเวลา ISO หรือมิลลิวินาที ; อ่านไม่ได้ → '' */
export function bkkTime(at: string | number | null | undefined): string {
  const ms = typeof at === 'number' ? at : at ? Date.parse(at) : NaN
  if (!Number.isFinite(ms)) return ''
  const d = new Date(ms + 7 * 3600 * 1000)
  return `${p2(d.getUTCHours())}:${p2(d.getUTCMinutes())}`
}
