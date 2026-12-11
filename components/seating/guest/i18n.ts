// ===== ร้านผังงานแต่ง: ข้อความทุกคำของหน้าแขก /seat/* — ภาษาไทยเท่านั้น =====
// บอสสั่ง 06/12/2569 "ลิ้งค์หาโต๊ะ คำต่างๆให้มีเฉพาะภาษาไทยเท่านั้น" → ไม่มีปุ่มสลับภาษา ไม่มีข้อความอังกฤษ ไม่ใช้ช่อง *_en ของงาน
// ไฟล์นี้ไม่มี import ตอนรัน (ชุดทดสอบ tools/seat-tests/i18n.test.mjs โหลดตรงด้วย Node) — ห้ามเพิ่ม import ที่ไม่ใช่ import type
// ทุกคีย์ต้องเป็นภาษาไทย ไม่ว่าง และไม่มีคำภาษาอังกฤษ (ยกเว้น Wi-Fi / QR — ชุดทดสอบตรวจ)
// ข้อความในฟอร์มตอบรับแยกไว้ที่ i18nForms.ts (โหลดเฉพาะตอนแสดงฟอร์ม — หน้าแรกเบาตามงบ §13.1)
// เขียนใหม่ทั้งหมด ไม่ลอกถ้อยคำจากผลิตภัณฑ์อื่น

export const GUEST_DICT = {
  // ----- แถบบน / ขนาดตัวอักษร -----
  size_group_aria: 'ขนาดตัวอักษร',
  size_normal_aria: 'ตัวอักษรขนาดปกติ',
  size_large_aria: 'ตัวอักษรขนาดใหญ่',
  starts_at: 'เวลา {time} น.',
  open_map: 'เปิดแผนที่นำทาง',
  announcement: 'ประกาศ',

  // ----- ค้นหา -----
  search_label: 'พิมพ์ชื่อหรือชื่อเล่นของคุณ',
  search_placeholder: 'เช่น นุ่น หรือ สมชาย',
  search_button: 'ค้นหา',
  search_min: 'พิมพ์อย่างน้อย 2 ตัวอักษร',
  searching: 'กำลังค้นหา…',
  results_title: 'แตะชื่อของคุณเพื่อดูโต๊ะ',
  more_results: 'แสดง 8 รายชื่อแรก พิมพ์ชื่อให้ยาวขึ้นเพื่อให้แม่นขึ้น',
  too_many: 'มีชื่อคล้ายกันหลายคน พิมพ์ให้ยาวขึ้นอีกนิด เช่น ชื่อจริง',
  no_match: 'ไม่พบชื่อนี้ ลองพิมพ์ชื่อเล่นหรือชื่อจริง หรือสอบถามที่โต๊ะลงทะเบียน',
  lookup_off: 'เจ้าภาพยังไม่เปิดให้ค้นหาโต๊ะ',
  busy: 'ตอนนี้มีคนค้นหาพร้อมกันมาก ลองพิมพ์ชื่อหรือชื่อเล่นให้เต็มคำ (ค้นได้ทันที) หรือสอบถามที่โต๊ะลงทะเบียน',
  rate_limited: 'ระบบค้นหามีผู้ใช้พร้อมกันมาก กรุณารอสักครู่แล้วลองใหม่ หรือสอบถามที่โต๊ะลงทะเบียน',
  party_for: 'สำหรับ {n} ท่าน',
  party_for_one: 'สำหรับ 1 ท่าน',
  no_table_short: 'ยังไม่มีโต๊ะ',
  table_word: 'โต๊ะ',
  side_groom: 'ฝ่ายเจ้าบ่าว',
  side_bride: 'ฝ่ายเจ้าสาว',
  side_both: 'ทั้งสองฝ่าย',

  // ----- ผลลัพธ์ (โต๊ะของคุณ) -----
  hello: 'สวัสดีคุณ{name}',
  your_table: 'โต๊ะของคุณ',
  free_seats: 'โต๊ะนี้ยังว่างอีก {n} ที่',
  tablemates_title: 'เพื่อนร่วมโต๊ะ ({n})',
  your_seats: 'ที่นั่งของคุณ',
  seat_chart_note: 'เก้าอี้สีแดง = ที่นั่งของคุณ',
  seats_aria: 'ที่นั่ง {seats}',
  tablemates_more: 'และอีก {n} รายชื่อ',
  tablemates_none: 'ยังไม่มีแขกคนอื่นที่โต๊ะนี้',
  no_table: 'ยังไม่ได้จัดโต๊ะ กรุณาติดต่อโต๊ะลงทะเบียน',
  checked_in: 'เช็คอินแล้ว',
  view_all: 'ดูผังทั้งหมด',
  back_to_table: 'กลับไปที่โต๊ะของฉัน',
  share: 'แชร์',
  copied: 'คัดลอกลิงก์แล้ว',
  copy_failed: 'คัดลอกไม่ได้ กดค้างที่แถบที่อยู่เว็บเพื่อคัดลอกเอง',
  refresh: 'รีเฟรช',
  loading: 'กำลังโหลด…',
  updated_at: 'อัปเดตเมื่อ {time}',
  not_me: 'ไม่ใช่ฉัน / ค้นหาใหม่',
  share_title: 'โต๊ะของฉันในงาน {couple}',

  // ----- แผนที่ / อยู่ตรงไหน -----
  where_is: 'อยู่ตรงไหน',
  clear_highlight: 'ปิดไฮไลต์',
  map_label: 'ผังสถานที่จัดงาน',
  map_label_table: 'ผังสถานที่จัดงาน เน้นโต๊ะ {code}',
  zoom_in: 'ซูมเข้า',
  zoom_out: 'ซูมออก',
  map_hint: 'ใช้สองนิ้วซูม ลากเพื่อเลื่อนผัง',
  // ผัง 3 มิติในหน้า (08/12/2569) — ปัดนอกกรอบผัง = เลื่อนหน้าเว็บ
  map_hint_3d: 'นิ้วเดียวลากเลื่อนผัง · สองนิ้วซูมหรือหมุน · ปัดนอกกรอบเพื่อเลื่อนหน้า',
  map_failed: 'เปิดผังไม่ได้ ลองรีเฟรชหน้านี้อีกครั้ง',
  places_of: '{name}: {places}',

  // ----- กำหนดการ / ข้อมูลงาน -----
  schedule: 'กำหนดการ',
  wifi: 'ไวไฟของงาน',
  wifi_pass: 'รหัสผ่าน: {pass}',
  rsvp_open_link: 'ยังไม่มีชื่อ? ตอบรับร่วมงาน',

  // ----- QR โต๊ะ -----
  table_here: 'คุณอยู่ที่โต๊ะ {code}',
  table_here_named: 'คุณอยู่ที่{name}',
  table_not_yours: 'ไม่ใช่โต๊ะของคุณ? ค้นหาชื่อ',
  table_unknown: 'ไม่พบโต๊ะจากคิวอาร์โค้ดนี้ในผังล่าสุด — ค้นหาด้วยชื่อแทน',

  // ----- สถานะของงาน / เน็ต -----
  state_draft: 'ผังงานนี้ยังไม่เปิดให้ดู',
  state_draft_hint: 'ลองเปิดใหม่ใกล้วันงาน หรือสอบถามเจ้าภาพ',
  state_closed: 'งานนี้จบแล้ว ขอบคุณที่มาร่วมงาน',
  state_not_found: 'ไม่พบงานนี้ ตรวจลิงก์หรือสแกนคิวอาร์โค้ดใหม่อีกครั้ง',
  not_ready: 'ระบบหาโต๊ะยังไม่พร้อมใช้งาน กรุณาสอบถามที่โต๊ะลงทะเบียน',
  offline_cached: 'ข้อมูลล่าสุดเมื่อ {time} — สัญญาณอ่อน',
  offline_none: 'เชื่อมต่อไม่ได้ ตรวจสัญญาณแล้วลองใหม่',
  retry: 'ลองใหม่',

  // ----- ลิงก์ส่วนตัว -----
  party_invalid: 'ลิงก์นี้ใช้ไม่ได้แล้ว ลองค้นหาด้วยชื่อแทน',
  go_search: 'ไปหน้าค้นหาโต๊ะ',
  my_qr: 'แสดงคิวอาร์โค้ดให้เจ้าหน้าที่',
  my_qr_hide: 'ซ่อนคิวอาร์โค้ด',
  my_qr_hint: 'ให้เจ้าหน้าที่โต๊ะลงทะเบียนสแกนคิวอาร์โค้ดนี้',
  my_qr_fail: 'สร้างคิวอาร์โค้ดไม่สำเร็จ ลองใหม่อีกครั้ง',
  my_qr_alt: 'คิวอาร์โค้ดส่วนตัวของ {name}',

  // ----- คำตอบรับ (ข้อความในฟอร์มอยู่ใน i18nForms.ts) -----
  rsvp_yes: 'มาแน่นอน',
  rsvp_no: 'ไม่สะดวกมา',
  rsvp_maybe: 'ยังไม่แน่ใจ',
  rsvp_pending: 'ยังไม่ได้ตอบ',
  rsvp_current: 'คำตอบของคุณ: {answer}',
  rsvp_closed: 'ปิดรับคำตอบทางลิงก์แล้ว ติดต่อเจ้าภาพได้โดยตรง',

  open_closed: 'งานนี้ไม่ได้เปิดรับคำตอบแบบนี้ ติดต่อเจ้าภาพได้โดยตรง',
  back_event: 'กลับไปหน้าหาโต๊ะ',
} as const

export type GuestKey = keyof typeof GUEST_DICT

/** ข้อความของคีย์ แทน {ตัวแปร} ด้วยค่าใน vars (ไม่มีค่า = คง {ตัวแปร} ไว้ให้เห็นว่าลืมส่ง) */
export function t(key: GuestKey, vars?: Record<string, string | number>): string {
  const raw: string = GUEST_DICT[key] ?? String(key)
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
export function rsvpWord(status: 'pending' | 'yes' | 'no' | 'maybe'): string {
  if (status === 'yes') return t('rsvp_yes')
  if (status === 'no') return t('rsvp_no')
  if (status === 'maybe') return t('rsvp_maybe')
  return t('rsvp_pending')
}

/** ฝ่ายของแขก */
export function sideWord(side: 'groom' | 'bride' | 'both'): string {
  return t(side === 'groom' ? 'side_groom' : side === 'bride' ? 'side_bride' : 'side_both')
}

/** "สำหรับ N ท่าน" */
export function partyForText(n: number): string {
  return n === 1 ? t('party_for_one') : t('party_for', { n })
}

/** เพื่อนร่วมโต๊ะที่แสดง: รายชื่อเรียงตามชื่อ (ชื่อซ้ำกันได้ — คนละคนชื่อเล่นเดียวกัน) + จำนวนที่เกินจากรายชื่อ ("และอีก N รายชื่อ" — นับเป็นกลุ่มแขก 1 รายชื่อ/กลุ่ม ไม่ใช่จำนวนคน)
 *  total = จำนวนจริงจากฐานข้อมูล (tablemates_total ของ fix-13) ; ไม่มี (ฐานข้อมูลยังไม่รัน fix-13) = จำนวนรายชื่อ */
export function tablematesView(names: readonly string[] | undefined, total?: number | null): { names: string[]; total: number; more: number } {
  const list = (names ?? []).map(x => x.trim()).filter(Boolean).sort((a, b) => a.localeCompare(b, 'th'))
  const all = Math.max(list.length, typeof total === 'number' && Number.isFinite(total) ? Math.trunc(total) : 0)
  return { names: list, total: all, more: all - list.length }
}

// ----- วันเวลา (หน้าแขกไม่ใช้ lib/format ทั้งก้อน — งบขนาดหน้า §13.1 ; ผลตรงกับ formatThaiDate / formatThaiDayLong / formatThaiTime) -----
const TH_DAYS = ['อาทิตย์', 'จันทร์', 'อังคาร', 'พุธ', 'พฤหัสบดี', 'ศุกร์', 'เสาร์']
const TH_MONTHS = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.']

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

/** เวลา 'HH:MM' ตามเวลาไทย (UTC+7 ไม่มีเวลาออมแสง) จากเวลา ISO หรือมิลลิวินาที ; อ่านไม่ได้ → '' */
export function bkkTime(at: string | number | null | undefined): string {
  const ms = typeof at === 'number' ? at : at ? Date.parse(at) : NaN
  if (!Number.isFinite(ms)) return ''
  const d = new Date(ms + 7 * 3600 * 1000)
  return `${p2(d.getUTCHours())}:${p2(d.getUTCMinutes())}`
}
