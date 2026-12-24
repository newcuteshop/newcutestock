// ===== ตารางงานของฉัน: ส่งคำสั่งของหน้าจอ (AgendaOp) ไปฐานข้อมูล แล้วแปลผลเป็น AgendaResult (23/12/2569) =====
// - โหมด staff (/agenda ในระบบ)  = เบราว์เซอร์เรียก RPC agd_* ตรงในนามผู้ที่เข้าสู่ระบบ (แบบเดียวกับร้านอื่น)
// - โหมด device (/day เครื่องที่จำไว้) = ส่งไป POST /api/day (เซิร์ฟเวอร์อ่านคุกกี้ nc_day ซึ่ง JavaScript อ่านไม่ได้ แล้วเรียก RPC ให้)
// ส่วนแรก (agendaCall / agendaResult / agendaFail / parse…) เป็นฟังก์ชันล้วน ใช้ร่วมกับฝั่งเซิร์ฟเวอร์ (lib/agendaServer.ts)
// → ผลและข้อความผิดพลาดของทั้งสามทาง (/agenda, /day, ลิงก์เชื่อม widget) มาจากโค้ดชุดเดียว
import { thaiError } from '@/lib/format'
import { isMigrationMissing } from '@/lib/migration'
import { createClient } from '@/lib/supabase/client'
import {
  AGENDA_SQL_FILE, AGENDA_TEAM_SQL_FILE, type AgendaJob, type AgendaOp, type AgendaResult, type AgendaTeam,
} from '@/lib/agenda'

export type AgendaMode = 'staff' | 'device'

export const AGENDA_MISSING_MSG =
  `ฐานข้อมูลยังไม่มีระบบตารางงาน — รันไฟล์ ${AGENDA_SQL_FILE} ใน Supabase SQL Editor ก่อน แล้วโหลดหน้านี้ใหม่`
export const AGENDA_TEAM_MISSING_MSG =
  `ฐานข้อมูลยังใช้ตารางร่วมกันไม่ได้ — รันไฟล์ ${AGENDA_TEAM_SQL_FILE} ใน Supabase SQL Editor ก่อน แล้วโหลดหน้านี้ใหม่ (ตารางงานเดิมใช้ได้ตามปกติ)`
export const AGENDA_OFFLINE_MSG = 'ตอนนี้ไม่มีอินเทอร์เน็ต — ต่อเน็ตแล้วลองอีกครั้ง'
export const AGENDA_SLOW_MSG = 'เซิร์ฟเวอร์ตอบช้าเกินไป — ลองอีกครั้ง'
export const AGENDA_SIGNIN_MSG = 'หมดเวลาเข้าสู่ระบบ — เข้าสู่ระบบใหม่'
export const AGENDA_GENERIC_MSG = 'ทำรายการไม่สำเร็จ — ลองอีกครั้ง'

const TIMEOUT_MS = 20000
const THAI_RE = /[฀-๿]/

/** คำสั่ง → ชื่อฟังก์ชันฐานข้อมูล + พารามิเตอร์ (ไม่รวม p_token — ฝั่งเซิร์ฟเวอร์เติมเอง) */
export function agendaCall(op: AgendaOp): { fn: string; args: Record<string, unknown> } {
  switch (op.op) {
    case 'list': return { fn: 'agd_list', args: { p_from: op.from, p_to: op.to } }
    case 'search': return { fn: 'agd_search', args: { p_q: op.q } }
    case 'save': return { fn: 'agd_save', args: { p_req: op.req, p_job: op.job, p_days: op.days } }
    case 'done': return { fn: 'agd_done', args: { p_id: op.id, p_done: op.done } }
    case 'delete': return { fn: 'agd_delete', args: { p_id: op.id, p_scope: op.scope } }
    case 'restore': return { fn: 'agd_restore', args: { p_ids: op.ids } }
  }
}

function text(v: unknown): string {
  return typeof v === 'string' ? v : ''
}
function time(v: unknown): string | null {
  return typeof v === 'string' && /^\d{2}:\d{2}/.test(v) ? v.slice(0, 5) : null
}

const UUID_RE = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/
/** ส่วนของงาน b.oncloud — ค่าที่จะกลายเป็นลิงก์ต้องเป็นรูปแบบที่ถูกเท่านั้น */
function parseWed(v: unknown): AgendaJob['wed'] {
  if (!v || typeof v !== 'object') return null
  const r = v as Record<string, unknown>
  const map = text(r.map).trim()
  return { booking: UUID_RE.test(text(r.booking)) ? text(r.booking) : null, map: /^https?:\/\/\S+$/i.test(map) ? map : null }
}

function parseJob(v: unknown): AgendaJob | null {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return null
  const r = v as Record<string, unknown>
  const id = text(r.id)
  const day = text(r.day).slice(0, 10)
  if (!id || !/^\d{4}-\d{2}-\d{2}$/.test(day)) return null
  const color = Number(r.color)
  const size = Number(r.group_size)
  const start = time(r.start)
  return {
    id,
    day,
    start,
    end: start ? time(r.end) : null,
    title: text(r.title),
    note: text(r.note),
    place: text(r.place),
    color: Number.isInteger(color) && color >= 0 && color <= 5 ? color : 0,
    done: r.done === true,
    group: text(r.group) || null,
    group_size: Number.isInteger(size) && size > 0 ? size : 1,
    updated_at: text(r.updated_at),
    by: text(r.by) || null,
    wed: parseWed(r.wed),
  }
}

/** ผลของ agd_* (อาร์เรย์ หรืองานเดียว) → AgendaJob[] ; รูปแบบไม่ใช่ที่ตกลงกันไว้ → null */
export function parseAgendaJobs(data: unknown): AgendaJob[] | null {
  const list = Array.isArray(data) ? data : [data]
  const out: AgendaJob[] = []
  for (const v of list) {
    const job = parseJob(v)
    if (!job) return null
    out.push(job)
  }
  return out
}

/** ผลของ agd_team_get (หน้า /agenda/share) ; รูปแบบไม่ใช่ที่ตกลงกันไว้ → null */
export function parseAgendaTeam(data: unknown): AgendaTeam | null {
  const r = data && typeof data === 'object' ? (data as Record<string, unknown>) : null
  const people = (v: unknown) =>
    Array.isArray(v) && v.every(p => p && typeof p === 'object' && text(p.id)) ? (v as Record<string, unknown>[]) : null
  const members = people(r?.members)
  const choices = people(r?.choices)
  if (!r || !members || !choices) return null
  const who = (p: Record<string, unknown>) => ({ id: text(p.id), name: text(p.name) || 'ไม่มีชื่อ' })
  return {
    admin: r.admin === true,
    members: members.map(p => ({ ...who(p), me: p.me === true })),
    choices: choices.map(p => ({ ...who(p), login: text(p.login) })),
  }
}

/** ฐานข้อมูลตอบสำเร็จ → AgendaResult (อ่านไม่ออก = ไม่บอกว่าสำเร็จ) */
export function agendaResult(op: AgendaOp['op'], data: unknown): AgendaResult {
  if (op === 'delete') {
    if (Array.isArray(data) && data.every(v => typeof v === 'string')) return { ok: true, jobs: [], ids: data }
  } else {
    const jobs = parseAgendaJobs(data)
    if (jobs) return { ok: true, jobs, ids: [] }
  }
  return { ok: false, message: AGENDA_GENERIC_MSG }
}

/**
 * ข้อผิดพลาด → AgendaResult ภาษาไทย
 * signin เฉพาะเมื่อ "รู้แน่" ว่าต้องเข้าสู่ระบบใหม่ — ต่อฐานข้อมูลไม่ได้/หมดเวลา ไม่ใช่ signin เด็ดขาด
 *   (ไม่งั้นเน็ตสะดุดครั้งเดียว เครื่องที่จำไว้จะถูกพาไปหน้าเข้าสู่ระบบ)
 * who = 'staff': โทเคน 28000 หรือ session ของผู้ใช้หมดอายุ/หลุด
 * who = 'token' (เซิร์ฟเวอร์เรียกด้วย service role): เฉพาะ 28000 = โทเคนถูกยกเลิก
 *   ส่วน "JWT ใช้ไม่ได้ / permission denied for function" แปลว่าคีย์หรือสิทธิ์ของเซิร์ฟเวอร์ผิด ไม่เกี่ยวกับเครื่องของผู้ใช้
 */
export function agendaFail(err: unknown, who: 'staff' | 'token' = 'staff'): Extract<AgendaResult, { ok: false }> {
  if (isMigrationMissing(err)) return { ok: false, message: AGENDA_MISSING_MSG, missing: true }
  const e = err && typeof err === 'object' ? (err as { code?: unknown; message?: unknown; name?: unknown }) : null
  const code = e?.code === null || e?.code === undefined ? '' : String(e.code)
  const message = e ? text(e.message).trim() : text(err).trim()
  const thai = THAI_RE.test(message)
  if (code === '28000') return { ok: false, message: thai ? message : AGENDA_SIGNIN_MSG, signin: true }
  // คุกกี้ session หาย/หมดอายุ: PostgREST ปฏิเสธ JWT (PGRST301–303) หรือเรียกในฐานะผู้ไม่ได้เข้าระบบ
  if (/^PGRST30[1-3]$/.test(code) || (!thai && /permission denied for function|jwt expired/i.test(message))) {
    return who === 'staff' ? { ok: false, message: AGENDA_SIGNIN_MSG, signin: true } : { ok: false, message: AGENDA_GENERIC_MSG }
  }
  if (thai) return { ok: false, message: message.slice(0, 300) } // ข้อความจากฟังก์ชันของเรา (เช่น ใส่ชื่องานก่อน / ไม่มีสิทธิ์)
  if (/abort|timed? ?out/i.test(`${text(e?.name)} ${message}`)) return { ok: false, message: AGENDA_SLOW_MSG }
  const said = thaiError(err)
  return { ok: false, message: THAI_RE.test(said) ? said : AGENDA_GENERIC_MSG }
}

/** agendaFail ของหน้า "ใช้ร่วมกัน": ไม่มีฟังก์ชัน agd_team_* = ยังไม่ได้รัน fix-35 (คนละไฟล์กับตารางงาน) */
export function agendaTeamFail(err: unknown): Extract<AgendaResult, { ok: false }> {
  const r = agendaFail(err)
  return r.missing ? { ...r, message: AGENDA_TEAM_MISSING_MSG } : r
}

/** คำตอบของ /api/day → AgendaResult (ไม่เชื่อรูปแบบ: คำตอบอาจเป็นหน้า error ของโฮสต์) */
export function readDayReply(op: AgendaOp['op'], status: number, body: unknown): AgendaResult {
  const r = body && typeof body === 'object' ? (body as Record<string, unknown>) : null
  if (status === 200 && r?.ok === true) return agendaResult(op, op === 'delete' ? r.ids : r.jobs)
  const message = r && THAI_RE.test(text(r.message)) ? text(r.message) : ''
  if (status === 401) return { ok: false, message: message || AGENDA_SIGNIN_MSG, signin: true }
  if (r?.missing === true) return { ok: false, message: message || AGENDA_MISSING_MSG, missing: true }
  return { ok: false, message: message || AGENDA_GENERIC_MSG }
}

async function runStaff(op: AgendaOp, signal: AbortSignal): Promise<AgendaResult> {
  const { fn, args } = agendaCall(op)
  const { data, error } = await createClient().rpc(fn, args).abortSignal(signal)
  return error ? agendaFail(error) : agendaResult(op.op, data)
}

async function postDay(path: string, data: unknown, signal: AbortSignal): Promise<{ status: number; body: unknown }> {
  const res = await fetch(path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
    credentials: 'same-origin',
    cache: 'no-store',
    // หน้า /day ตั้ง referrer เป็น no-referrer — Safari จะส่ง Origin: null ไปด้วย แล้วเซิร์ฟเวอร์จะนึกว่ามาจากเว็บอื่น
    referrerPolicy: 'same-origin',
    signal,
  })
  let body: unknown = null
  try { body = await res.json() } catch { /* ไม่ใช่ JSON → ข้อความกลางตามสถานะ */ }
  return { status: res.status, body }
}

async function runDevice(op: AgendaOp, signal: AbortSignal): Promise<AgendaResult> {
  const { status, body } = await postDay('/api/day', op, signal)
  return readDayReply(op.op, status, body)
}

/** แลกกุญแจของ widget เป็นคุกกี้ของเครื่องนี้ (DayDoor) — สำเร็จ = โหลด /day ใหม่แล้วเห็นงาน ; signin = กุญแจถูกยกเลิกแล้ว */
export function openDay(key: string): Promise<AgendaResult> {
  return guarded(async signal => {
    const { status, body } = await postDay('/api/day/open', { key }, signal)
    const r = body && typeof body === 'object' ? (body as Record<string, unknown>) : null
    return status === 200 && r?.ok === true ? { ok: true, jobs: [], ids: [] } : readDayReply('list', status === 200 ? 502 : status, body)
  })
}

/** เครื่องนี้จำอีกบัญชีไว้ แต่แตะมาจาก widget ของ widget (now = null: บัญชีที่จำไว้ใช้ตารางงานไม่ได้แล้ว) */
export type OwnerClash = { widget: string; now: string | null }

/** กุญแจของ widget เป็นของคนเดียวกับที่เครื่องนี้จำไว้ไหม (OwnerSwitch) — คนเดียวกัน/ถามไม่ได้ = null ; ไม่ throw */
export async function checkDay(key: string): Promise<OwnerClash | null> {
  let out: OwnerClash | null = null
  await guarded(async signal => {
    const { status, body } = await postDay('/api/day/open', { key, check: true }, signal)
    const r = body && typeof body === 'object' ? (body as Record<string, unknown>) : null
    if (status === 200 && typeof r?.widget === 'string') out = { widget: r.widget, now: typeof r.now === 'string' ? r.now : null }
    return { ok: true, jobs: [], ids: [] }
  })
  return out
}

/** ส่งคำสั่งของหน้าจอ */
export function runAgenda(mode: AgendaMode, op: AgendaOp): Promise<AgendaResult> {
  return guarded(signal => (mode === 'device' ? runDevice(op, signal) : runStaff(op, signal)))
}

/** ไม่ throw เด็ดขาด ; หมดเวลา 20 วินาที */
async function guarded(run: (signal: AbortSignal) => Promise<AgendaResult>): Promise<AgendaResult> {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return { ok: false, message: AGENDA_OFFLINE_MSG }
  const ctl = new AbortController()
  const timer = setTimeout(() => ctl.abort(), TIMEOUT_MS)
  try {
    return await run(ctl.signal)
  } catch (err) {
    return agendaFail(err)
  } finally {
    clearTimeout(timer)
  }
}
