// ===== ตารางงานของฉัน: ฝั่งเซิร์ฟเวอร์ของเครื่องที่จำไว้ (/day, /api/day) และ widget (/api/day/widget, /api/mcp/agenda/<โทเคน>) =====
// ⚠️ SERVER-ONLY — เรียกฐานข้อมูลด้วย service role + โทเคนของเครื่อง/ลิงก์ (ห้าม import ในไฟล์ 'use client')
// - ฐานข้อมูลเป็นคนตัดสินว่าโทเคนใช้ได้ไหมและเป็นงานของใคร (agd__owner ใน supabase-fix-34-agenda.sql) — ที่นี่ตรวจแค่รูปแบบ
// - ตัวจัดการรับ "ตัวเรียกฐานข้อมูล" (AgendaDb) จากผู้เรียก → ชุดทดสอบใส่ของปลอมได้ (tools/seat-tests/agenda-entry.test.mjs)
// - ไม่ log เนื้อคำขอ ชื่องาน หรือโทเคน
import { adminOrNull } from '@/components/seating/guest/pubCore'
import { isRateLimited, type RateRule } from '@/app/api/book/_lib/rateLimit'
import { DAY_COOKIE, dayCookieOptions } from '@/lib/auth/entry-gate'
import { addDaysToKey, bangkokTodayKey, daysBetweenKeys, isDayKey } from '@/lib/format'
import { monthGridRange, monthOfDay } from '@/components/rental/calendar/dates'
import {
  AGENDA_COLORS, AGENDA_DAYS_MAX, AGENDA_NOTE_MAX, AGENDA_PLACE_MAX, AGENDA_RANGE_MAX, AGENDA_TITLE_MAX,
  DAY_TOKEN_RE, WIDGET_TOKEN_RE, compareJobs, isAgendaDay, isAgendaTime,
  type AgendaDraft, type AgendaJob, type AgendaLink, type AgendaOp, type AgendaResult, type AgendaWas,
} from '@/lib/agenda'
import { AGENDA_GENERIC_MSG, AGENDA_SIGNIN_MSG, agendaCall, agendaFail, agendaResult } from '@/lib/agendaClient'

// ---------------------------------------------------------------------------
// เรียกฐานข้อมูล
// ---------------------------------------------------------------------------
export type AgendaDb = (fn: string, args: Record<string, unknown>) => Promise<{ data: unknown; error: unknown }>

/** ตัวเรียก RPC ด้วย service role (ไม่แคช · หมดเวลา 15 วินาที — ตัวเดียวกับหน้าแขกของร้านผังงานแต่ง) ; ไม่ throw */
export const agendaDb: AgendaDb = async (fn, args) => {
  const admin = adminOrNull()
  if (!admin) {
    return { data: null, error: { message: 'ยังไม่ได้ตั้งค่า SUPABASE_SERVICE_ROLE_KEY บน Vercel (Settings → Environment Variables)' } }
  }
  try {
    const { data, error } = await admin.rpc(fn, args)
    return { data, error }
  } catch (error) {
    return { data: null, error: error ?? { message: 'fetch failed' } }
  }
}

/** คำสั่ง → ผล + สถานะ HTTP ที่เข้ากัน (401 โทเคนถูกยกเลิก · 403 ไม่มีสิทธิ์ · 422 ฐานข้อมูลไม่รับค่า · 503 ระบบ/ฐานข้อมูลไม่พร้อม) */
async function askDb(db: AgendaDb, op: AgendaOp, token: string): Promise<{ result: AgendaResult; status: number }> {
  const { fn, args } = agendaCall(op)
  const { data, error } = await db(fn, { ...args, p_token: token })
  if (!error) {
    const result = agendaResult(op.op, data)
    return { result, status: result.ok ? 200 : 502 }
  }
  const result = agendaFail(error, 'token')
  if (result.signin) return { result, status: 401 }
  const code = String((error as { code?: unknown }).code ?? '')
  if (code === 'P0001') return { result, status: 422 }
  if (code === '42501' && result.message !== AGENDA_GENERIC_MSG) return { result, status: 403 }
  // ระบบขัดข้อง: log แค่ชื่อฟังก์ชัน + รหัส (ไม่มีชื่องาน/โทเคน)
  console.error(`[agenda] ${fn} failed`, code)
  return { result, status: 503 }
}

/** ทำคำสั่งของหน้าจอในนามเจ้าของโทเคน — ไม่ throw ; signin = โทเคนถูกยกเลิก/ผิด เท่านั้น (ฐานข้อมูลล่มไม่ใช่ signin) */
export async function runAgendaOp(db: AgendaDb, op: AgendaOp, token: string): Promise<AgendaResult> {
  return (await askDb(db, op, token)).result
}

/** นับจำนวนครั้งต่อ IP (ตัวนับเดิมของหน้าจองออนไลน์) — ตัวนับเสีย = ปล่อยผ่าน ด่านจริงคือโทเคน 64 ตัวซึ่งเดาไม่ได้ */
export type Limiter = (req: Request) => Promise<boolean>
const limiter = (gate: string, rules: readonly RateRule[]): Limiter => async req => {
  const admin = adminOrNull()
  return admin ? isRateLimited(admin, gate, req, rules) : false
}
// เครื่องที่จำไว้: พิมพ์/เลื่อนดูงานปกติไม่มีทางถึง · ลิงก์เชื่อม: คำขอมาจากเครื่องของแอป Claude (หลายคนใช้ IP เดียวกันได้) จึงเผื่อไว้กว้างกว่า
export const dayLimiter = limiter('agenda-day', [{ tag: 'm', limit: 600, windowSeconds: 600 }])
export const mcpLimiter = limiter('agenda-mcp', [{ tag: 'm', limit: 1500, windowSeconds: 600 }])
// widget บนไอโฟน: ไอโฟนขอเองราว 15 นาทีต่อครั้งต่อ widget (เน็ตมือถือหลายเครื่องใช้ IP เดียวกันได้)
export const widgetLimiter = limiter('agenda-widget', [{ tag: 'm', limit: 600, windowSeconds: 600 }])
const MSG_RATE = 'ส่งคำสั่งถี่เกินไป — รอสักครู่แล้วลองใหม่'

// ---------------------------------------------------------------------------
// ที่อยู่ / ป้ายชื่อเครื่อง / รายการเครื่องและลิงก์
// ---------------------------------------------------------------------------

/** เครื่องที่ยังไม่ได้จำไว้ → เข้าสู่ระบบก่อน แล้วกลับมาวันเดิม (หน้านั้นถามว่าจะจำเครื่องนี้ไหม) */
export function dayLoginUrl(day: string, add: boolean): string {
  return `/login?next=${encodeURIComponent(`/agenda?d=${day}&remember=1${add ? '&add=1' : ''}`)}`
}

/**
 * คุกกี้คู่กับ nc_day: เลขที่ของเครื่องนี้ในรายการ (ไม่ใช่กุญแจ เปิดอะไรไม่ได้) — ฐานข้อมูลเก็บแค่ sha256 ของโทเคน
 * จึงต้องจำเลขที่ไว้ เพื่อบอกว่าแถวไหนคือ "เครื่องนี้" และปิดของเก่าเมื่อกดจำซ้ำ · ใช้เฉพาะหน้า /agenda/*
 */
export const DAY_ID_COOKIE = 'nc_day_id'

/** ชื่อเครื่องแบบคำง่ายๆ จาก user agent เช่น 'ไอโฟน · Safari' ; touch = จอสัมผัส (iPad บอกตัวเองว่าเป็น Mac) */
export function deviceLabel(userAgent: string | null | undefined, touch = false): string {
  const ua = String(userAgent ?? '')
  const device = /iPhone|iPod/.test(ua) ? 'ไอโฟน'
    : /iPad/.test(ua) || (touch && /Macintosh/.test(ua)) ? 'ไอแพด'
      : /Android/.test(ua) ? (/Mobile/.test(ua) ? 'มือถือแอนดรอยด์' : 'แท็บเล็ตแอนดรอยด์')
        : /Windows|Macintosh|CrOS|Linux/.test(ua) ? 'คอมพิวเตอร์' : 'เครื่องไม่ทราบชนิด'
  const browser = /\bLine\//.test(ua) ? 'เปิดในแอป LINE'
    : /FBAN|FBAV/.test(ua) ? 'เปิดในแอป Facebook'
      : /Edg(?:e|A|iOS)?\//.test(ua) ? 'Edge'
        : /OPR\/|OPiOS\//.test(ua) ? 'Opera'
          : /SamsungBrowser\//.test(ua) ? 'Samsung Internet'
            : /Firefox\/|FxiOS\//.test(ua) ? 'Firefox'
              : /Chrome\/|CriOS\//.test(ua) ? 'Chrome'
                : /Safari\//.test(ua) ? 'Safari' : ''
  return browser ? `${device} · ${browser}` : device
}

/** ผลของ agd_links ; รูปแบบไม่ใช่ที่ตกลงกันไว้ → null */
export function parseAgendaLinks(data: unknown): AgendaLink[] | null {
  if (!Array.isArray(data)) return null
  const out: AgendaLink[] = []
  for (const v of data) {
    const r = v && typeof v === 'object' ? (v as Record<string, unknown>) : null
    if (!r || typeof r.id !== 'string' || (r.kind !== 'device' && r.kind !== 'widget')) return null
    out.push({
      id: r.id,
      kind: r.kind,
      label: typeof r.label === 'string' ? r.label : '',
      created_at: typeof r.created_at === 'string' ? r.created_at : '',
      last_used_at: typeof r.last_used_at === 'string' ? r.last_used_at : null,
    })
  }
  return out
}

// ---------------------------------------------------------------------------
// ตรวจคำสั่งก่อนแตะฐานข้อมูล (ฐานข้อมูลตรวจซ้ำอีกชั้น)
// ---------------------------------------------------------------------------
export const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const isUuid = (v: unknown): v is string => typeof v === 'string' && UUID_RE.test(v)

const MSG_BAD = 'ข้อมูลที่ส่งมาไม่ถูกต้อง — โหลดหน้าใหม่แล้วลองอีกครั้ง'
const MSG_DAY = 'วันที่ไม่ถูกต้อง (ใช้แบบ 2026-12-31 ปี ค.ศ.)'
const MSG_RANGE = `ช่วงวันที่ไม่ถูกต้อง (ดูได้ครั้งละไม่เกิน ${AGENDA_RANGE_MAX} วัน)`

type Parsed<T> = { ok: true; value: T } | { ok: false; message: string }
const no = (message: string) => ({ ok: false as const, message })

/** ข้อความ: นับเป็นตัวอักษรจริงแบบเดียวกับ char_length ของฐานข้อมูล ; ไม่ส่งมา = '' ; ชนิดผิด/ยาวเกิน = null */
function textOf(v: unknown, max: number): string | null {
  if (v === undefined || v === null) return ''
  if (typeof v !== 'string') return null
  const s = v.replace(/\u0000/g, '') // Postgres เก็บอักขระ NUL ไม่ได้
  return Array.from(s).length > max ? null : s
}

/** งาน 1 ชิ้นจากหน้าจอหรือ widget (ช่องที่ไม่รู้จักถูกทิ้ง) */
/** ค่าก่อนแก้ (AgendaDraft.was) — ใช้เทียบอย่างเดียว ไม่ได้บันทึก ; ผิดรูปแบบ = null */
function parseWas(v: unknown): AgendaWas | null {
  if (typeof v !== 'object' || v === null || Array.isArray(v)) return null
  const w = v as Record<string, unknown>
  const minute = (x: unknown): x is number | null => x === null || (typeof x === 'number' && Number.isInteger(x) && x >= 0 && x < 1440)
  if (typeof w.title !== 'string' || typeof w.note !== 'string' || typeof w.place !== 'string') return null
  if (typeof w.color !== 'number' || !Number.isInteger(w.color) || w.color < 0 || w.color >= AGENDA_COLORS.length) return null
  if (!minute(w.start_min) || !minute(w.end_min)) return null
  if (w.day !== undefined && !isAgendaDay(w.day)) return null
  return {
    title: w.title, note: w.note, place: w.place, color: w.color, start_min: w.start_min, end_min: w.end_min,
    ...(w.day === undefined ? {} : { day: w.day }),
  }
}

function parseDraft(v: unknown): Parsed<AgendaDraft> {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return no(MSG_BAD)
  const r = v as Record<string, unknown>
  if (r.id !== undefined && r.id !== null && !isUuid(r.id)) return no(MSG_BAD)
  if (r.scope !== undefined && r.scope !== null && r.scope !== 'one' && r.scope !== 'group') return no(MSG_BAD)
  const title = typeof r.title === 'string' ? textOf(r.title.trim(), AGENDA_TITLE_MAX) : ''
  if (title === '') return no('ใส่ชื่องานก่อน')
  if (title === null) return no(`ชื่องานยาวเกิน ${AGENDA_TITLE_MAX} ตัวอักษร`)
  const note = textOf(r.note, AGENDA_NOTE_MAX)
  if (note === null) return no(`รายละเอียดยาวเกิน ${AGENDA_NOTE_MAX.toLocaleString('en-US')} ตัวอักษร`)
  const place = textOf(r.place, AGENDA_PLACE_MAX)
  if (place === null) return no(`สถานที่ยาวเกิน ${AGENDA_PLACE_MAX} ตัวอักษร`)
  const start = r.start === undefined || r.start === null || r.start === '' ? null : r.start
  const end = r.end === undefined || r.end === null || r.end === '' ? null : r.end
  if ((start !== null && !isAgendaTime(start)) || (end !== null && !isAgendaTime(end))) return no('เวลาไม่ถูกต้อง (ใช้แบบ 09:30)')
  if (end !== null && start === null) return no('ใส่เวลาเริ่มก่อนเวลาเลิก')
  if (end !== null && end === start) return no('เวลาเริ่มกับเวลาเลิกต้องไม่เท่ากัน')
  const color = r.color === undefined || r.color === null ? 0 : r.color
  if (typeof color !== 'number' || !Number.isInteger(color) || color < 0 || color >= AGENDA_COLORS.length) return no('สีของงานไม่ถูกต้อง')
  const job: AgendaDraft = { title, start, end, note, place: place.trim(), color }
  if (r.id) job.id = r.id as string
  if (r.scope) job.scope = r.scope as 'one' | 'group'
  if (r.was !== undefined && r.was !== null) {
    const was = job.id ? parseWas(r.was) : null
    if (!was) return no(MSG_BAD)
    job.was = was
  }
  return { ok: true, value: job }
}

/** ตรวจคำสั่งจากภายนอก → AgendaOp ที่สะอาด หรือข้อความไทย */
export function parseAgendaOp(body: unknown): Parsed<AgendaOp> {
  if (!body || typeof body !== 'object' || Array.isArray(body)) return no(MSG_BAD)
  const r = body as Record<string, unknown>
  switch (r.op) {
    case 'list': {
      // isDayKey ไม่จำกัดปี: ตารางเดือนแรก/สุดท้ายของปฏิทินมีวันของปีข้างเคียงติดมา (ฐานข้อมูลก็รับ)
      if (!isDayKey(r.from) || !isDayKey(r.to)) return no(MSG_DAY)
      const n = daysBetweenKeys(r.from, r.to)
      if (!(n >= 0 && n <= AGENDA_RANGE_MAX)) return no(MSG_RANGE)
      return { ok: true, value: { op: 'list', from: r.from, to: r.to } }
    }
    case 'search': {
      const q = textOf(r.q, AGENDA_TITLE_MAX)
      return typeof r.q === 'string' && q !== null ? { ok: true, value: { op: 'search', q } } : no('คำค้นยาวเกินไป')
    }
    case 'save': {
      if (!isUuid(r.req)) return no(MSG_BAD)
      const job = parseDraft(r.job)
      if (!job.ok) return job
      const group = !!job.value.id && job.value.scope === 'group' // แก้ทั้งชุด = ไม่เปลี่ยนวัน (ไม่ใช้ days)
      const days = r.days === undefined && group ? [] : r.days
      if (!Array.isArray(days) || days.length > AGENDA_DAYS_MAX || (days.length === 0 && !group)) {
        return no(`เลือกได้ครั้งละ 1–${AGENDA_DAYS_MAX} วัน`)
      }
      if (!days.every(isAgendaDay)) return no(MSG_DAY)
      return { ok: true, value: { op: 'save', req: r.req, job: job.value, days: Array.from(new Set(days)) } }
    }
    case 'done':
      if (!isUuid(r.id) || typeof r.done !== 'boolean') return no(MSG_BAD)
      return { ok: true, value: { op: 'done', id: r.id, done: r.done } }
    case 'delete':
      if (!isUuid(r.id) || (r.scope !== 'one' && r.scope !== 'group')) return no(MSG_BAD)
      return { ok: true, value: { op: 'delete', id: r.id, scope: r.scope } }
    case 'restore':
      // ลบทั้งชุดแล้วกดเลิกทำ = ids ทั้งชุด (งานชุดหนึ่งโตเกิน 62 วันได้ถ้าเพิ่มวันหลายรอบ จึงเผื่อไว้)
      if (!Array.isArray(r.ids) || r.ids.length === 0 || r.ids.length > 500 || !r.ids.every(isUuid)) return no(MSG_BAD)
      return { ok: true, value: { op: 'restore', ids: r.ids } }
    default:
      return no(MSG_BAD)
  }
}

// ---------------------------------------------------------------------------
// POST /api/day — คำสั่งของเครื่องที่จำไว้
// ---------------------------------------------------------------------------
export const DAY_BODY_MAX = 32 * 1024
const PLAIN_HEADERS = { 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex', 'X-Content-Type-Options': 'nosniff' }

function json(status: number, body: unknown, extra?: Record<string, string>): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', ...PLAIN_HEADERS, ...extra },
  })
}

/** อ่านคุกกี้ตัวเดียวจากหัวคำขอ (ค่าของเราเป็น a-z0-9_ ล้วน ไม่ต้องถอดรหัส) */
export function readCookie(req: Request, name: string): string {
  for (const part of (req.headers.get('cookie') ?? '').split(';')) {
    const eq = part.indexOf('=')
    if (eq > 0 && part.slice(0, eq).trim() === name) return part.slice(eq + 1).trim()
  }
  return ''
}

/**
 * คำขอมาจากหน้าเว็บของเราเองหรือไม่ (กันเว็บอื่นยิงคำสั่งโดยอาศัยคุกกี้ในเครื่อง — ซ้อนกับ SameSite=Lax)
 * เบราว์เซอร์รุ่นใหม่บอกตรงๆ ใน Sec-Fetch-Site ; iOS ก่อน 16.4 ไม่มี → เทียบ Origin กับชื่อเว็บ ; ไม่มีทั้งคู่ = ไม่ใช่เบราว์เซอร์ → ปฏิเสธ
 */
export function isSameOrigin(req: Request): boolean {
  const site = req.headers.get('sec-fetch-site')
  if (site !== null) return site === 'same-origin'
  const origin = req.headers.get('origin')
  if (!origin) return false
  try {
    const host = new URL(origin).host.toLowerCase()
    return ['x-forwarded-host', 'host'].some(h => (req.headers.get(h) ?? '').trim().toLowerCase() === host)
  } catch {
    return false // เช่น Origin: null
  }
}

/** อ่านตัวคำขอเป็นข้อความ ≤ max ไบต์ (หยุดอ่านทันทีที่เกิน) ; เกิน/อ่านไม่ได้ → null */
async function readText(req: Request, max: number): Promise<string | null> {
  if (Number(req.headers.get('content-length')) > max) return null
  if (!req.body) return ''
  const reader = req.body.getReader()
  const dec = new TextDecoder()
  let size = 0
  let out = ''
  try {
    for (;;) {
      const { done, value } = await reader.read()
      if (done) return out + dec.decode()
      size += value.byteLength
      if (size > max) {
        await reader.cancel().catch(() => undefined)
        return null
      }
      out += dec.decode(value, { stream: true })
    }
  } catch {
    return null
  }
}

/** POST /api/day : AgendaOp → AgendaResult */
export async function handleDayRequest(req: Request, db: AgendaDb, limited: Limiter): Promise<Response> {
  const fail = (status: number, message: string) => json(status, { ok: false, message } satisfies AgendaResult)
  if (!isSameOrigin(req)) return fail(403, 'คำขอนี้ไม่ได้มาจากหน้าตารางงาน')
  if (!(req.headers.get('content-type') ?? '').toLowerCase().startsWith('application/json')) return fail(415, MSG_BAD)
  const token = readCookie(req, DAY_COOKIE)
  if (!DAY_TOKEN_RE.test(token)) return json(401, { ok: false, message: AGENDA_SIGNIN_MSG, signin: true } satisfies AgendaResult)
  const raw = await readText(req, DAY_BODY_MAX)
  if (raw === null) return fail(413, 'ข้อมูลที่ส่งมายาวเกินไป')
  let body: unknown
  try { body = JSON.parse(raw) } catch { return fail(400, MSG_BAD) }
  const op = parseAgendaOp(body)
  if (!op.ok) return fail(400, op.message)
  if (await limited(req)) return fail(429, MSG_RATE)
  const { result, status } = await askDb(db, op.value, token)
  // โทเคนถูกยกเลิกแล้วแน่นอน (28000) → ลบคุกกี้ทิ้งเลย ครั้งหน้า /day พาไปหน้าเข้าสู่ระบบโดยไม่ต้องถามฐานข้อมูล
  if (!result.ok && result.signin) return json(401, result, { 'Set-Cookie': dayCookie('', 0) })
  return json(status, result)
}

function dayCookie(value: string, maxAge?: number): string {
  const o = dayCookieOptions(maxAge)
  return `${DAY_COOKIE}=${value}; Path=${o.path}; Max-Age=${o.maxAge}; HttpOnly; SameSite=Lax${o.secure ? '; Secure' : ''}`
}

/**
 * POST /api/day/open { key: 'w_…' } — แตะ widget แล้วเข้าตารางงานเลย: แลกกุญแจของ widget เป็นคุกกี้ของเครื่องนี้ (components/agenda/DayDoor.tsx)
 * ใครมีกุญแจนี้ = เปิดตารางงานของเจ้าของได้เต็ม (อ่านรายละเอียด เพิ่ม แก้ ลบ) — หน้าสร้างโค้ดเตือนไว้แล้ว ; คุกกี้เปิดได้แค่ /day
 * ยกเลิก widget ที่ /agenda/connect = เข้าไม่ได้ทันที ; เครื่องที่กด "จำเครื่องนี้" ไว้ด้วย ต้องยกเลิกแยกอีกรายการ
 *
 * + check: true = ไม่ตั้งคุกกี้ แค่ตอบว่าเครื่องนี้จำอีกบัญชีไว้ไหม (components/agenda/OwnerSwitch.tsx)
 *   ไม่สลับให้เอง: ลิงก์ที่คนอื่นส่งมาต้องเปลี่ยนเจ้าของเครื่องเงียบๆ ไม่ได้
 */
export async function handleDayOpen(req: Request, db: AgendaDb, limited: Limiter): Promise<Response> {
  const fail = (status: number, message: string) => json(status, { ok: false, message } satisfies AgendaResult)
  if (!isSameOrigin(req)) return fail(403, 'คำขอนี้ไม่ได้มาจากหน้าตารางงาน')
  if (!(req.headers.get('content-type') ?? '').toLowerCase().startsWith('application/json')) return fail(415, MSG_BAD)
  let body: unknown
  try { body = JSON.parse((await readText(req, 1024)) ?? '') } catch { return fail(400, MSG_BAD) }
  const key = body && typeof body === 'object' ? (body as { key?: unknown }).key : null
  if (typeof key !== 'string' || !WIDGET_TOKEN_RE.test(key)) return fail(400, MSG_BAD)
  if (await limited(req)) return fail(429, MSG_RATE)
  if ((body as { check?: unknown }).check === true) {
    const now = readCookie(req, DAY_COOKIE)
    if (now === key || !DAY_TOKEN_RE.test(now)) return json(200, { ok: true })
    const [w, n] = await Promise.all([ownerName(db, key), ownerName(db, now)])
    return json(200, w && n !== undefined && w !== n ? { ok: true, widget: w, now: n } : { ok: true })
  }
  const { result, status } = await askDb(db, { op: 'list', from: bangkokTodayKey(), to: bangkokTodayKey() }, key)
  return result.ok ? json(200, { ok: true }, { 'Set-Cookie': dayCookie(key) }) : json(status, result)
}

/** ชื่อเจ้าของโทเคน ; null = บัญชีนั้นไม่มีสิทธิ์ใช้ตารางงานแล้ว ; undefined = ถามไม่ได้/โทเคนถูกยกเลิก */
async function ownerName(db: AgendaDb, token: string): Promise<string | null | undefined> {
  const { data, error } = await db('agd_ping', { p_token: token })
  if (error) return (error as { code?: unknown }).code === '42501' && agendaFail(error, 'token').message !== AGENDA_GENERIC_MSG ? null : undefined
  if (!data || typeof data !== 'object') return undefined
  const name = (data as { name?: unknown }).name
  return typeof name === 'string' && name.trim() ? name.trim() : 'บัญชีที่ไม่มีชื่อ'
}

// ---------------------------------------------------------------------------
// /api/day/widget — widget ของแอป Scriptable บนไอโฟน (public/widget/agenda.js) : GET = รายการงาน · POST = ติ๊กเสร็จ/เอาติ๊กออก แล้วตอบรายการล่าสุด
// กุญแจ = Authorization: Bearer w_… (ไม่อยู่ในที่อยู่เว็บ จึงไม่ติดไปกับประวัติ/log) ; ไม่ส่งรายละเอียดงาน
// ---------------------------------------------------------------------------
export const WIDGET_JOBS_MAX = 300
const WIDGET_AHEAD = 30
const MSG_WIDGET_OFF = 'โค้ดของ widget นี้ถูกยกเลิกแล้ว — สร้างโค้ดใหม่ที่หน้าเชื่อม widget ไอโฟน'

export type WidgetJob = Pick<AgendaJob, 'id' | 'day' | 'start' | 'end' | 'title' | 'place' | 'color' | 'done' | 'by'> & { age?: number }

/** ช่วงที่ widget ใช้: ทั้งตารางของเดือนนี้ (เริ่มวันอาทิตย์) และอย่างน้อยอีก 30 วัน — ยาวสุด 67 วัน */
export function widgetRange(today: string): { from: string; to: string } {
  const grid = monthGridRange(monthOfDay(today))
  const ahead = addDaysToKey(today, WIDGET_AHEAD)
  return { from: grid.from, to: ahead > grid.to ? ahead : grid.to }
}

/** ลายเซ็นของ public/widget/agenda.js ชุดที่ขึ้นระบบอยู่ (next.config.js คิดตอน build) : widget รู้ว่าต้องโหลดโค้ดใหม่ไหมโดยไม่ต้องโหลดมาเทียบ */
const WIDGET_CODE = process.env.WIDGET_CODE ?? ''

/** รายการของ widget: { ok, today, from, to, code?, jobs, more? } */
async function widgetJobs(db: AgendaDb, token: string, today: string): Promise<{ body: Record<string, unknown> } | { status: number; message: string }> {
  const range = widgetRange(today)
  const { result, status } = await askDb(db, { op: 'list', ...range }, token)
  if (!result.ok) return { status, message: status === 401 ? MSG_WIDGET_OFF : result.message }

  const all = [...result.jobs].sort(compareJobs)
  // เกินเพดาน: ตัดวันที่ผ่านไปแล้วทิ้งก่อน (widget ใช้วันนี้เป็นต้นไปเป็นหลัก)
  const now = all.findIndex(j => j.day >= today)
  const start = Math.min(now < 0 ? all.length : now, Math.max(0, all.length - WIDGET_JOBS_MAX))
  // age = งานนี้ถูกแก้ล่าสุดกี่มิลลิวินาทีก่อน : widget ที่ค้างส่งติ๊กไว้ใช้ดูว่ามีคนแก้ทีหลังไหม (ส่งเป็นอายุ นาฬิกาเครื่องเพี้ยนก็ไม่ผิด) ; งาน b.oncloud ไม่มี — updated_at เป็นเวลาของใบจอง ไม่ขยับตามติ๊ก
  const age = (j: AgendaJob) => { const ms = j.by === 'b.oncloud' ? NaN : Date.now() - Date.parse(j.updated_at); return Number.isFinite(ms) ? { age: Math.max(0, ms) } : {} }
  const jobs = all.slice(start, start + WIDGET_JOBS_MAX).map((j): WidgetJob => ({
    id: j.id, day: j.day, start: j.start, end: j.end, title: j.title, place: j.place, color: j.color, done: j.done, by: j.by, ...age(j),
  }))
  return { body: { ok: true, today, ...range, ...(WIDGET_CODE ? { code: WIDGET_CODE } : {}), jobs, ...(all.length > jobs.length ? { more: true } : {}) } }
}

/**
 * GET = รายการงาน · POST { id, done } = ติ๊กเสร็จ/เอาติ๊กออก (เท่ากับกดในหน้าตารางงาน) ตอบ { ok: true } ทันทีที่บันทึก
 *
 * สถานะ HTTP บอก widget ว่าเกิดอะไร: 401 = กุญแจถูกยกเลิก (เลิกโชว์งาน) · 403 = บัญชีไม่มีสิทธิ์แล้ว
 * · 429/502/503 = ชั่วคราว (widget โชว์งานชุดล่าสุดที่จำไว้) — ฐานข้อมูลเป็นคนตัดสิน 401/403 เหมือนทางอื่น
 * POST ที่ฐานข้อมูลไม่รับ (งานถูกลบไปแล้ว ฯลฯ) = 200 + note บอกเหตุ พร้อมรายการล่าสุด (ดึงรายการไม่ได้ = ไม่มี jobs)
 */
export async function handleWidgetRequest(req: Request, db: AgendaDb, limited: Limiter, today: string = bangkokTodayKey()): Promise<Response> {
  const fail = (status: number, message: string, extra?: Record<string, string>) => json(status, { ok: false, message }, { 'X-Widget-Code': WIDGET_CODE, ...extra })
  const token = /^Bearer +(\S+)$/i.exec(req.headers.get('authorization') ?? '')?.[1] ?? ''
  if (!WIDGET_TOKEN_RE.test(token)) return fail(401, MSG_WIDGET_OFF)
  let tick: AgendaOp | null = null
  if (req.method === 'POST') {
    let body: unknown
    try { body = JSON.parse((await readText(req, 1024)) ?? '') } catch { return fail(400, MSG_BAD) }
    const b = body && typeof body === 'object' ? (body as { id?: unknown; done?: unknown }) : {}
    const op = parseAgendaOp({ op: 'done', id: b.id, done: b.done })
    if (!op.ok) return fail(400, op.message)
    tick = op.value
  }
  const busy = () => fail(429, MSG_RATE, { 'Retry-After': '60' })
  let note = ''
  if (tick) {
    if (await limited(req)) return busy()
    const { result, status } = await askDb(db, tick, token)
    if (!result.ok && status !== 422) return fail(status, status === 401 ? MSG_WIDGET_OFF : result.message)
    if (result.ok) return json(200, { ok: true }) // มีคนรอดูผลบนจอ: ไม่ต้องรอรายการ widget มีอยู่แล้ว
    note = result.message
  }
  // นับจำนวนครั้งกับอ่านรายการไปพร้อมกัน (อ่านอย่างเดียว ไม่มีผลข้างเคียง) = เร็วขึ้น 1 รอบฐานข้อมูล
  const [over, list] = await Promise.all([tick ? false : limited(req), widgetJobs(db, token, today)])
  if (over) return busy()
  if ('body' in list) return json(200, note ? { ...list.body, note } : list.body)
  return note ? json(200, { ok: true, note }) : fail(list.status, list.message)
}

// ---------------------------------------------------------------------------
// /api/mcp/agenda/<โทเคน> — ให้ widget บนไอโฟนอ่านงาน/ติ๊กเสร็จ/เพิ่มงาน ผ่านตัวเชื่อม (connector) ของแอป Claude
// MCP แบบ Streamable HTTP ไม่เก็บสถานะ ตอบ JSON ธรรมดาทุกครั้ง (ไม่ใช้ SSE ไม่มี session id)
// ---------------------------------------------------------------------------
const MCP_VERSIONS = ['2025-06-18', '2025-03-26', '2024-11-05'] // ตัวแรก = ค่าที่ตอบเมื่อแอปขอรุ่นที่ไม่รู้จัก
export const MCP_BODY_MAX = 64 * 1024
const MCP_BATCH_MAX = 20
/** list_jobs: วันนี้ + 41 วัน (6 สัปดาห์ = ตารางเดือน 1 หน้าจอ) · ขอเองได้ไม่เกิน 62 วัน · ส่งกลับไม่เกิน 200 งาน */
const LIST_AHEAD = 41
const LIST_DAYS_MAX = 62
const LIST_JOBS_MAX = 200

export type McpContext = { db: AgendaDb; token: string; today: string }
type BriefJob = Pick<AgendaJob, 'id' | 'day' | 'start' | 'end' | 'title' | 'place' | 'color' | 'done'> & { has_note: boolean }

function brief(j: AgendaJob): BriefJob {
  return {
    id: j.id, day: j.day, start: j.start, end: j.end, title: j.title, place: j.place,
    color: j.color, done: j.done, has_note: j.note.trim() !== '',
  }
}

const COLOR_HELP = AGENDA_COLORS.map((c, i) => `${i} ${c.name}`).join(', ')
const S_DAY = { type: 'string', pattern: '^\\d{4}-\\d{2}-\\d{2}$' }
const S_TIME = { type: ['string', 'null'], description: 'HH:MM เวลาไทย ; null = ไม่ระบุ' }
const S_JOB = {
  type: 'object',
  properties: {
    id: { type: 'string' },
    day: { ...S_DAY, description: 'วันของงาน (ค.ศ. เวลาไทย)' },
    start: S_TIME,
    end: { ...S_TIME, description: 'HH:MM ; น้อยกว่า start = เลิกวันถัดไป' },
    title: { type: 'string' },
    place: { type: 'string' },
    color: { type: 'integer', minimum: 0, maximum: AGENDA_COLORS.length - 1, description: COLOR_HELP },
    done: { type: 'boolean' },
    has_note: { type: 'boolean', description: 'งานนี้มีรายละเอียดเพิ่ม (เปิดดูในระบบ)' },
  },
  required: ['id', 'day', 'start', 'end', 'title', 'place', 'color', 'done', 'has_note'],
}
const S_JOBS = { type: 'array', items: S_JOB }

export const MCP_TOOLS = [
  {
    name: 'list_jobs',
    title: 'ดูตารางงาน',
    description:
      `อ่านงานในตารางงานส่วนตัวของเจ้าของลิงก์ เรียงตามวันและเวลา ไม่ส่งวันที่ = วันนี้ถึงอีก ${LIST_AHEAD} วัน (ขอได้ครั้งละไม่เกิน ${LIST_DAYS_MAX} วัน) `
      + `ได้ไม่เกิน ${LIST_JOBS_MAX} งาน ถ้ามี more: true แปลว่ายังมีงานอีก ให้ขอช่วงวันที่สั้นลง`,
    inputSchema: {
      type: 'object',
      properties: {
        from: { ...S_DAY, description: 'วันแรก YYYY-MM-DD (ค.ศ. เวลาไทย) ไม่ส่ง = วันนี้' },
        to: { ...S_DAY, description: `วันสุดท้าย YYYY-MM-DD ไม่ส่ง = วันแรก + ${LIST_AHEAD} วัน` },
      },
      additionalProperties: false,
    },
    outputSchema: {
      type: 'object',
      properties: {
        today: { ...S_DAY, description: 'วันนี้ตามเวลาไทย' }, from: S_DAY, to: S_DAY, jobs: S_JOBS,
        more: { type: 'boolean', description: 'true = ยังมีงานในช่วงนี้อีกที่ไม่ได้ส่งมา' },
      },
      required: ['today', 'from', 'to', 'jobs'],
    },
    annotations: { title: 'ดูตารางงาน', readOnlyHint: true, openWorldHint: false },
  },
  {
    name: 'set_done',
    title: 'ติ๊กงานเสร็จ',
    description: 'ติ๊กว่างานเสร็จแล้ว (done: true) หรือเอาติ๊กออก (done: false) — id ได้จาก list_jobs',
    inputSchema: {
      type: 'object',
      properties: { id: { type: 'string', format: 'uuid' }, done: { type: 'boolean' } },
      required: ['id', 'done'],
      additionalProperties: false,
    },
    outputSchema: { type: 'object', properties: { job: S_JOB }, required: ['job'] },
    annotations: { title: 'ติ๊กงานเสร็จ', readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false },
  },
  {
    name: 'add_job',
    title: 'เพิ่มงาน',
    description: 'เพิ่มงานใหม่ในตารางงาน ใส่ได้หลายวันพร้อมกัน (ได้งานวันละ 1 งาน) — เรียกซ้ำ = เพิ่มซ้ำ',
    inputSchema: {
      type: 'object',
      properties: {
        title: { type: 'string', minLength: 1, maxLength: AGENDA_TITLE_MAX, description: 'ชื่องาน' },
        days: { type: 'array', items: S_DAY, minItems: 1, maxItems: AGENDA_DAYS_MAX, description: 'วันที่ YYYY-MM-DD (ค.ศ. เวลาไทย)' },
        start: { type: 'string', description: 'เวลาเริ่ม HH:MM ไม่ส่ง = ทั้งวัน' },
        end: { type: 'string', description: 'เวลาเลิก HH:MM (ต้องมี start)' },
        note: { type: 'string', maxLength: AGENDA_NOTE_MAX, description: 'รายละเอียด' },
        color: { type: 'integer', minimum: 0, maximum: AGENDA_COLORS.length - 1, description: COLOR_HELP },
      },
      required: ['title', 'days'],
      additionalProperties: false,
    },
    outputSchema: { type: 'object', properties: { jobs: S_JOBS }, required: ['jobs'] },
    annotations: { title: 'เพิ่มงาน', readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false },
  },
]

type ToolOut = Parsed<Record<string, unknown>>

async function runTool(name: string, a: Record<string, unknown>, ctx: McpContext): Promise<ToolOut> {
  const ask = async (body: unknown): Promise<Parsed<AgendaJob[]>> => {
    const op = parseAgendaOp(body)
    if (!op.ok) return op
    const r = await runAgendaOp(ctx.db, op.value, ctx.token)
    return r.ok ? { ok: true, value: r.jobs } : no(r.message)
  }

  if (name === 'list_jobs') {
    if ((a.from !== undefined && !isAgendaDay(a.from)) || (a.to !== undefined && !isAgendaDay(a.to))) return no(MSG_DAY)
    const to0 = a.to as string | undefined
    // ส่งมาแค่วันสุดท้ายที่ผ่านไปแล้ว → ย้อนหลังจากวันนั้น (ไม่งั้นช่วงกลับหัว)
    const from = (a.from as string | undefined) ?? (to0 && to0 < ctx.today ? addDaysToKey(to0, -LIST_AHEAD) : ctx.today)
    const to = to0 ?? addDaysToKey(from, LIST_AHEAD)
    const n = daysBetweenKeys(from, to) + 1
    if (!(n >= 1 && n <= LIST_DAYS_MAX)) return no(`ช่วงวันที่ไม่ถูกต้อง (ดูได้ครั้งละไม่เกิน ${LIST_DAYS_MAX} วัน)`)
    const r = await ask({ op: 'list', from, to })
    if (!r.ok) return r
    const jobs = [...r.value].sort(compareJobs).slice(0, LIST_JOBS_MAX).map(brief) // ลำดับเดียวกับหน้าจอ
    return { ok: true, value: { today: ctx.today, from, to, jobs, ...(r.value.length > jobs.length ? { more: true } : {}) } }
  }
  if (name === 'set_done') {
    if (!isUuid(a.id) || typeof a.done !== 'boolean') return no('ต้องส่ง id ของงาน (จาก list_jobs) และ done เป็น true หรือ false')
    const r = await ask({ op: 'done', id: a.id, done: a.done })
    return r.ok ? { ok: true, value: { job: brief(r.value[0]) } } : r
  }
  // add_job
  const { title, start, end, note, color } = a
  const r = await ask({ op: 'save', req: crypto.randomUUID(), job: { title, start, end, note, color }, days: a.days })
  return r.ok ? { ok: true, value: { jobs: r.value.map(brief) } } : r
}

type RpcId = string | number
const rpcError = (id: RpcId | null, code: number, message: string) => ({ jsonrpc: '2.0' as const, id, error: { code, message } })

/** ข้อความ JSON-RPC 1 ข้อความ → คำตอบ ; ไม่ต้องตอบ (notification / คำตอบจากแอป) → null */
export async function handleMcpMessage(msg: unknown, ctx: McpContext): Promise<Record<string, unknown> | null> {
  const m = msg && typeof msg === 'object' && !Array.isArray(msg) ? (msg as Record<string, unknown>) : null
  if (!m || m.jsonrpc !== '2.0') return rpcError(null, -32600, 'Invalid Request')
  if (typeof m.method !== 'string') {
    return 'result' in m || 'error' in m ? null : rpcError(null, -32600, 'Invalid Request')
  }
  if (!('id' in m)) return null
  if (typeof m.id !== 'string' && typeof m.id !== 'number') return rpcError(null, -32600, 'Invalid Request')
  const id: RpcId = m.id
  const params = m.params && typeof m.params === 'object' && !Array.isArray(m.params) ? (m.params as Record<string, unknown>) : {}
  const done = (result: unknown) => ({ jsonrpc: '2.0' as const, id, result })

  switch (m.method) {
    case 'initialize':
      return done({
        protocolVersion: MCP_VERSIONS.includes(params.protocolVersion as string) ? params.protocolVersion : MCP_VERSIONS[0],
        capabilities: { tools: { listChanged: false } },
        serverInfo: { name: 'newcute-agenda', title: 'Newcute Agenda', version: '1.0.0' },
        instructions: 'ตารางงานส่วนตัวของผู้ใช้ — วันที่ทุกช่องเป็นปี ค.ศ. แบบ YYYY-MM-DD ตามเวลาไทย (แสดงให้ผู้ใช้เป็นปี พ.ศ. = ค.ศ. + 543)',
      })
    case 'ping':
      return done({})
    case 'tools/list':
      return done({ tools: MCP_TOOLS })
    case 'tools/call': {
      const name = params.name
      if (typeof name !== 'string' || !MCP_TOOLS.some(t => t.name === name)) return rpcError(id, -32602, 'Unknown tool')
      const args = params.arguments && typeof params.arguments === 'object' && !Array.isArray(params.arguments)
        ? (params.arguments as Record<string, unknown>) : {}
      let out: ToolOut
      try { out = await runTool(name, args, ctx) } catch { out = no(AGENDA_GENERIC_MSG) }
      return done(out.ok
        ? { content: [{ type: 'text', text: JSON.stringify(out.value) }], structuredContent: out.value, isError: false }
        : { content: [{ type: 'text', text: out.message }], isError: true })
    }
    default:
      return rpcError(id, -32601, 'Method not found')
  }
}

const notFound = () => new Response('not found', { status: 404, headers: { 'Content-Type': 'text/plain; charset=utf-8', ...PLAIN_HEADERS } })

/**
 * คำขอ HTTP ของลิงก์เชื่อม (ทุก method) — โทเคนผิด/ถูกยกเลิก = 404 เสมอ (ไม่บอกว่ามีอะไรอยู่ที่นี่)
 * ฐานข้อมูลล่ม = 503 (ไม่ใช่ 404 — แอปจะได้ลองใหม่ ไม่ใช่เลิกใช้ลิงก์)
 * ไม่ตรวจ Origin / MCP-Protocol-Version: คำขอมาจากเซิร์ฟเวอร์ของแอป Claude ไม่ใช่เบราว์เซอร์ และเราไม่ส่งหัว CORS เว็บอื่นจึงอ่านคำตอบไม่ได้
 */
export async function handleMcpRequest(req: Request, token: string, db: AgendaDb, limited: Limiter): Promise<Response> {
  if (!WIDGET_TOKEN_RE.test(token)) return notFound()
  const [tooMany, ping] = await Promise.all([limited(req), db('agd_ping', { p_token: token })])
  if (tooMany) return json(429, rpcError(null, -32000, MSG_RATE), { 'Retry-After': '60' })
  if (ping.error) {
    const fail = agendaFail(ping.error, 'token')
    // 28000 = โทเคนถูกยกเลิก · 42501 ข้อความไทย = เจ้าของลิงก์ไม่มีสิทธิ์ตารางงานแล้ว
    const denied = (ping.error as { code?: unknown }).code === '42501' && fail.message !== AGENDA_GENERIC_MSG
    if (fail.signin || denied) return notFound()
    return json(503, rpcError(null, -32000, fail.message), { 'Retry-After': '30' })
  }
  if (req.method !== 'POST') {
    return new Response(null, { status: 405, headers: { Allow: 'POST', ...PLAIN_HEADERS } })
  }
  const raw = await readText(req, MCP_BODY_MAX)
  if (raw === null) return json(413, rpcError(null, -32600, 'Request too large'))
  let body: unknown
  try { body = JSON.parse(raw) } catch { return json(400, rpcError(null, -32700, 'Parse error')) }

  const said = (ping.data as { today?: unknown } | null)?.today
  const ctx: McpContext = { db, token, today: isAgendaDay(said) ? said : bangkokTodayKey() }
  const accepted = () => new Response(null, { status: 202, headers: PLAIN_HEADERS })

  // ส่งหลายข้อความพร้อมกัน (batch) — มีในรุ่น 2025-03-26 ลงไป รุ่นใหม่เลิกแล้วแต่รับไว้ได้ไม่เสียหาย
  if (Array.isArray(body)) {
    if (body.length === 0 || body.length > MCP_BATCH_MAX) return json(400, rpcError(null, -32600, 'Invalid Request'))
    const out: Record<string, unknown>[] = []
    for (const m of body) {
      const r = await handleMcpMessage(m, ctx)
      if (r) out.push(r)
    }
    return out.length ? json(200, out) : accepted()
  }
  const r = await handleMcpMessage(body, ctx)
  if (!r) return accepted()
  return json('error' in r && r.id === null ? 400 : 200, r)
}
