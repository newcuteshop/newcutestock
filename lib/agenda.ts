// ===== ร้านที่ 5 "ตารางงานของฉัน" — ชนิดข้อมูล + ฟังก์ชันล้วน (23/12/2569) =====
// บอสสั่ง: ระบบตารางงานประจำตัวในหลังบ้าน + กด widget บนไอโฟนแล้วเด้งเข้ามาพิมพ์รายละเอียดงานได้ทันที
// - ตารางงานเป็น "ของแต่ละคน": เห็น/แก้ได้เฉพาะงานของตัวเอง (แอดมินก็ไม่เห็นของคนอื่น) — บังคับที่ฐานข้อมูล (supabase-fix-34-agenda.sql)
// - ใช้ร่วมกัน (24/12/2569): คนที่แอดมินจับกลุ่มไว้ที่ /agenda/share เห็นและแก้งานกันได้ทุกงาน มีชื่อคนลงงาน (supabase-fix-35-agenda-team.sql)
// - งานของ b.oncloud (24/12/2569): ลูกค้ายืนยันและมัดจำครบ = ขึ้นในตารางเอง ดึงสดจาก b.oncloud ไม่คัดลอก (supabase-fix-36-agenda-wedding.sql)
// - ทางเข้า 3 ทาง ใช้ฟังก์ชันฐานข้อมูลชุดเดียวกัน:
//     /agenda  = ในระบบ (เข้าสู่ระบบ + สิทธิ์ agenda)
//     /day     = เครื่องที่กด "จำเครื่องนี้" (คุกกี้ HttpOnly) — widget เปิดหน้านี้ ไม่ต้องใส่รหัสทุกครั้ง เห็นเฉพาะตารางงาน
//     /api/mcp/agenda/<โทเคน> = ให้ widget บนไอโฟนอ่านงาน/ติ๊กเสร็จ ผ่านตัวเชื่อมของแอป Claude
// ไฟล์นี้ห้าม import ของจริง (tools/seat-tests โหลดตรง) และห้ามมีโค้ดเฉพาะเบราว์เซอร์/เซิร์ฟเวอร์

export const AGENDA_SHOP_NAME = 'ตารางงานของฉัน'
export const AGENDA_SHOP_KIND = 'ตารางงานประจำตัว'
export const AGENDA_SQL_FILE = 'supabase-fix-34-agenda.sql'
export const AGENDA_TEAM_SQL_FILE = 'supabase-fix-35-agenda-team.sql'

/** สีของงาน 6 สี (เก็บเป็นเลข 0–5) — ชุดเดียวกับ widget บนไอโฟน */
export const AGENDA_COLORS = [
  { name: 'ฟ้า', soft: '#D6ECFF', line: '#7FC6FF', deep: '#135FA6' },
  { name: 'ส้ม', soft: '#FFE3DA', line: '#FFB09A', deep: '#A63C22' },
  { name: 'เขียวน้ำ', soft: '#D3F8F1', line: '#74E0CC', deep: '#0A6B5F' },
  { name: 'เหลือง', soft: '#FFF1CC', line: '#FFD56E', deep: '#7D4F00' },
  { name: 'เขียว', soft: '#DDF8DC', line: '#A2EDA0', deep: '#22692F' },
  { name: 'ม่วง', soft: '#E6E5FF', line: '#BDBBFF', deep: '#4A48B5' },
] as const

export const AGENDA_TITLE_MAX = 200
export const AGENDA_NOTE_MAX = 4000
export const AGENDA_PLACE_MAX = 200
/** เพิ่มงานครั้งเดียวได้ไม่เกินกี่วัน */
export const AGENDA_DAYS_MAX = 62
/** ดึงงานครั้งเดียวได้ช่วงไม่เกินกี่วัน (agd_list) */
export const AGENDA_RANGE_MAX = 100

export type AgendaJob = {
  id: string
  day: string            // 'YYYY-MM-DD' (ค.ศ. ตามเวลาไทย)
  start: string | null   // 'HH:MM' ; null = ทั้งวัน/ไม่ระบุเวลา
  end: string | null     // 'HH:MM' ; มีได้เฉพาะเมื่อมี start ; น้อยกว่า start = ข้ามไปวันถัดไป
  title: string
  note: string
  place: string
  color: number          // 0–5 (AGENDA_COLORS)
  done: boolean
  group: string | null   // งานที่เพิ่มพร้อมกันหลายวัน = group เดียวกัน
  group_size: number     // จำนวนวันที่ยังเหลือใน group (งานเดี่ยว = 1)
  updated_at: string
  by: string | null      // ชื่อคนลงงาน ; null = ไม่ได้ใช้ร่วมกับใคร (หรือยังไม่ได้รัน fix-35)
  /** งานที่ดึงสดจากร้าน b.oncloud (id = เลขคิวงาน แก้/ลบที่นี่ไม่ได้ ติ๊กเสร็จได้) ; null = งานที่ลงในตารางนี้เอง */
  wed: { booking: string | null; map: string | null } | null // booking มีเฉพาะคนที่เปิด b.oncloud ได้
}

export type AgendaDraft = {
  id?: string            // ไม่มี = งานใหม่
  title: string
  start: string | null
  end: string | null
  note: string
  place: string
  color: number
  scope?: 'one' | 'group' // แก้งานเดิม: เฉพาะวันนี้ / ทุกวันในชุด (แบบ group ไม่เปลี่ยนวัน และไม่ใช้ days)
  was?: AgendaWas        // แก้งานเดิม: ค่าที่หน้าจอเห็นตอนเปิดแก้ → ฐานข้อมูลเขียนเฉพาะช่องที่เปลี่ยนจริง
}

/** ค่าก่อนแก้ (นาทีของวัน) — กันทับช่องที่แก้จากอีกเครื่อง หรือรายละเอียดของวันอื่นในชุด */
export type AgendaWas = Pick<AgendaJob, 'title' | 'note' | 'place' | 'color'> & {
  start_min: number | null
  end_min: number | null
  day?: string // วันที่เห็นตอนเปิดแก้: ไม่ได้ย้ายวันเอง = ไม่ดึงงานที่อีกคนย้ายแล้วกลับวันเดิม
}

/**
 * คำสั่งของหน้าจอ (ทั้ง /agenda และ /day ใช้ชุดเดียวกัน)
 * save: งานใหม่ = สร้างให้ทุกวันใน days ; แก้งานเดิม (job.id) = ย้ายไปวัน days[0] และถ้ามีวันเกิน = เพิ่มสำเนาให้วันที่เหลือ
 *   req = uuid ต่อการกดบันทึก 1 ครั้ง (ส่งซ้ำเพราะเน็ตหลุด = ไม่เพิ่มซ้ำ)
 */
export type AgendaOp =
  | { op: 'list'; from: string; to: string }
  | { op: 'search'; q: string }
  | { op: 'save'; req: string; job: AgendaDraft; days: string[] }
  | { op: 'done'; id: string; done: boolean }
  | { op: 'delete'; id: string; scope: 'one' | 'group' }
  | { op: 'restore'; ids: string[] }

/**
 * ผลของคำสั่ง — list/search/save/done/restore คืน jobs (งานที่เกี่ยวข้อง) ; delete คืน ids ที่ลบ
 * missing = ฐานข้อมูลยังไม่ได้รันไฟล์ SQL ; signin = ต้องเข้าสู่ระบบใหม่ / เครื่องนี้ถูกยกเลิกการจำแล้ว
 */
export type AgendaResult =
  | { ok: true; jobs: AgendaJob[]; ids: string[] }
  | { ok: false; message: string; missing?: boolean; signin?: boolean }

export type AgendaLink = {
  id: string
  kind: 'device' | 'widget'
  label: string
  created_at: string
  last_used_at: string | null
}

/** ผลของ agd_team_get — members ว่าง = ยังไม่ได้ใช้ร่วมกับใคร ; choices = คนที่เพิ่มได้ (แอดมินเท่านั้น คนอื่นได้ว่าง) */
export type AgendaTeam = {
  admin: boolean
  members: { id: string; name: string; me: boolean }[]
  choices: { id: string; name: string; login: string }[]
}

/** โทเคนของเครื่องที่จำไว้ (d_…) / ลิงก์เชื่อม widget (w_…) */
export const DEVICE_TOKEN_RE = /^d_[0-9a-f]{64}$/
export const WIDGET_TOKEN_RE = /^w_[0-9a-f]{64}$/
/** ค่าของคุกกี้ nc_day ที่เปิด /day ได้: เครื่องที่กดจำไว้ (d_…) หรือเครื่องที่มี widget ของ Scriptable (w_… — เข้าจากการแตะ widget) */
export const DAY_TOKEN_RE = /^[dw]_[0-9a-f]{64}$/
/** กุญแจที่ widget แนบมาหลัง # ของ /day (ส่วนนี้เบราว์เซอร์ไม่ส่งให้เซิร์ฟเวอร์ จึงไม่ติด log) ; ไม่มี/ผิดรูปแบบ → '' */
export function dayKeyOf(hash: string): string {
  const key = new URLSearchParams(hash.replace(/^#/, '')).get('k') ?? ''
  return WIDGET_TOKEN_RE.test(key) ? key : ''
}

const DAY_RE = /^(\d{4})-(\d{2})-(\d{2})$/
const TIME_RE = /^([01]\d|2[0-3]):([0-5]\d)$/

/** เป็นวันที่มีจริงรูปแบบ 'YYYY-MM-DD' ปี ค.ศ. 2000–2100 */
export function isAgendaDay(v: unknown): v is string {
  if (typeof v !== 'string') return false
  const m = DAY_RE.exec(v)
  if (!m) return false
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])]
  if (y < 2000 || y > 2100) return false
  const t = new Date(Date.UTC(y, mo - 1, d))
  return t.getUTCFullYear() === y && t.getUTCMonth() === mo - 1 && t.getUTCDate() === d
}

export function isAgendaTime(v: unknown): v is string {
  return typeof v === 'string' && TIME_RE.test(v)
}

/** 'HH:MM' → นาทีของวัน ; ไม่ถูกต้อง → null */
export function minutesOf(t: string | null | undefined): number | null {
  const m = typeof t === 'string' ? TIME_RE.exec(t) : null
  return m ? Number(m[1]) * 60 + Number(m[2]) : null
}

/** นาทีของวัน → 'HH:MM' (วนรอบ 24 ชม.) */
export function timeOf(min: number): string {
  const m = ((Math.trunc(min) % 1440) + 1440) % 1440
  return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`
}

/** เรียงงาน: วัน → ทั้งวันก่อน → เวลาเริ่ม → ชื่อ (ลำดับเดียวกับฐานข้อมูล) */
export function compareJobs(a: AgendaJob, b: AgendaJob): number {
  if (a.day !== b.day) return a.day < b.day ? -1 : 1
  const x = minutesOf(a.start) ?? -1
  const y = minutesOf(b.start) ?? -1
  if (x !== y) return x - y
  return a.title.localeCompare(b.title, 'th') || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0)
}

/** ข้อความเวลา: 'ทั้งวัน' / '10:00' / '10:00–11:30' / '22:00–01:00 (วันถัดไป)' */
export function timeLabel(j: Pick<AgendaJob, 'start' | 'end'>): string {
  if (!j.start) return 'ทั้งวัน'
  if (!j.end) return j.start
  const over = (minutesOf(j.end) ?? 0) <= (minutesOf(j.start) ?? 0)
  return `${j.start}–${j.end}${over ? ' (วันถัดไป)' : ''}`
}

/** ที่อยู่หลังเข้าสู่ระบบที่อนุญาต (?next=) — เฉพาะหน้าตารางงานในระบบ และหน้างาน b.oncloud ที่กดเปิดจากตารางงาน กันพาไปเว็บอื่น ; ไม่ถูกต้อง → null */
export function safeAgendaNext(v: unknown): string | null {
  if (typeof v !== 'string' || v.length > 200) return null
  return /^(?:\/agenda(?:\/connect|\?[A-Za-z0-9=&_-]*)?|\/wedding\/bookings\/[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12})$/.test(v) ? v : null
}
