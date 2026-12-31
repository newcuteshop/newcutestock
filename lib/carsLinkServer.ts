// ===== ร้านเช่ารถ: ฝั่งเซิร์ฟเวอร์ของลิงก์ลูกค้า (หน้า /my-car และ POST /api/my-car) — ห้าม import ในไฟล์ 'use client' =====
// ฟังก์ชัน mycar_* ให้สิทธิ์เฉพาะ service_role (supabase-fix-45) ลูกค้าจึงแตะฐานข้อมูลเองไม่ได้ ทุกอย่างผ่านไฟล์นี้
// ไม่ log โทเคน เบอร์ ตำแหน่ง หรือเนื้อคำขอ — log แค่ชื่อฟังก์ชันกับรหัสข้อผิดพลาด
import { createHash } from 'node:crypto'
import { cache } from 'react'
import type { SupabaseClient } from '@supabase/supabase-js'
import { clientIp, isRateLimited, type RateRule } from '@/app/api/book/_lib/rateLimit'
import { adminOrNull } from '@/components/seating/guest/pubCore'
import { CAR_FILES_BUCKET } from '@/lib/cars'
import { INFO_KEYS, isCarToken, parseMyCar, type InfoPatch, type MyCarView } from '@/lib/carsLink'
import { badIdNo } from '@/lib/carsContract'
import { normalizeIdCard } from '@/components/rental/customers/customerModel'
import { isMigrationMissing } from '@/lib/migration'

export const MY_CAR_MSG = {
  bad: 'ข้อมูลที่ส่งมาไม่ถูกต้อง กรุณาโหลดหน้าใหม่แล้วลองอีกครั้ง',
  missing: 'หน้านี้ยังไม่พร้อมใช้งาน กรุณาติดต่อร้านโดยตรง',
  busy: 'ส่งบ่อยเกินไป กรุณารอสักครู่แล้วลองใหม่',
  image: 'ไฟล์นี้ไม่ใช่รูปภาพที่ระบบอ่านได้ เลือกรูปใหม่',
  idNo: 'เลขบัตรไม่ถูกต้อง ดูที่บัตรอีกครั้ง',
  unsure: 'เชื่อมต่อไม่สำเร็จ กรุณาลองใหม่อีกครั้ง',
} as const

type Fn = 'mycar_open' | 'mycar_sign' | 'mycar_point' | 'mycar_stop' | 'mycar_sweep' | 'mycar_slip' | 'mycar_info' | 'mycar_photo' | 'mycar_live' | 'mycar_receive'
type Call = { ok: true; data: unknown } | { ok: false; kind: 'missing' | 'stale' | 'thai' | 'unsure'; message: string }

export async function callMyCar(admin: SupabaseClient | null, fn: Fn, args: Record<string, unknown> = {}): Promise<Call> {
  if (!admin) return { ok: false, kind: 'missing', message: MY_CAR_MSG.missing }
  let err: unknown
  try {
    const { data, error } = await admin.rpc(fn, args)
    if (!error) return { ok: true, data }
    err = error
  } catch (e) {
    err = e
  }
  const e = (err && typeof err === 'object' ? err : {}) as { code?: unknown; message?: unknown }
  const code = String(e.code ?? ''), message = typeof e.message === 'string' ? e.message : ''
  if (code === 'CR409') return { ok: false, kind: 'stale', message }
  if (code === 'P0001' && /[฀-๿]/.test(message)) return { ok: false, kind: 'thai', message: message.slice(0, 300) }
  console.error(`[my-car] ${fn} failed`, code)
  if (isMigrationMissing(err) || code === '42501') return { ok: false, kind: 'missing', message: MY_CAR_MSG.missing }
  return { ok: false, kind: 'unsure', message: MY_CAR_MSG.unsure }
}

export type MyCarLoad = { ok: true; view: MyCarView } | { ok: false; missing: boolean; message: string }
/** โหลดครั้งแรกในหน้า (ยังไม่มีเบอร์ยืนยัน = ไม่มีข้อมูลส่วนตัว) ; ใช้ร่วมกันทั้งชื่อแท็บและตัวหน้า */
export const loadMyCar = cache(async (token: string): Promise<MyCarLoad> => {
  if (!isCarToken(token)) return { ok: true, view: { state: 'none' } }
  const res = await callMyCar(adminOrNull(), 'mycar_open', { p_token: token })
  return res.ok ? { ok: true, view: parseMyCar(res.data) } : { ok: false, missing: res.kind === 'missing', message: res.message }
})

// ---------- POST /api/my-car ----------
const MAX_BODY = 120_000 // ลายเซ็นเส้น SVG ไม่เกิน 100,000 ตัวอักษร
const RULES: Readonly<Record<string, readonly RateRule[]>> = {
  open: [{ tag: 'm', limit: 150, windowSeconds: 600 }],
  sign: [{ tag: 'm', limit: 30, windowSeconds: 600 }],
  live: [{ tag: 'm', limit: 900, windowSeconds: 600 }], // ทุก 4 วินาทีระหว่างส่ง-รับรถ = 150 ครั้งต่อเครื่อง ; ในร้านใช้ Wi-Fi เดียวกันได้หลายเครื่อง
  receive: [{ tag: 'm', limit: 30, windowSeconds: 600 }],
  shots: [{ tag: 'm', limit: 60, windowSeconds: 600 }],
  point: [{ tag: 'm', limit: 400, windowSeconds: 600 }],
  photos: [{ tag: 'm', limit: 60, windowSeconds: 600 }],
  slip: [{ tag: 'm', limit: 20, windowSeconds: 600 }],
  info: [{ tag: 'm', limit: 30, windowSeconds: 600 }],
  card: [{ tag: 'm', limit: 30, windowSeconds: 600 }],
}

function reply(status: number, body: { ok: true; data: unknown } | { ok: false; message: string; stale?: boolean }): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex', 'X-Content-Type-Options': 'nosniff' },
  })
}
const bad = () => reply(400, { ok: false, message: MY_CAR_MSG.bad })
const text = (v: unknown, max: number) => (typeof v === 'string' && v.length <= max ? v : null)
const isUuid = (v: unknown): v is string => typeof v === 'string' && /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(v)
const within = (v: unknown, max: number): v is number => typeof v === 'number' && Number.isFinite(v) && Math.abs(v) <= max

/** ที่อยู่ไฟล์รูปไม่ส่งให้เบราว์เซอร์ ส่งแค่จำนวน (ลิงก์รูปขอด้วย op 'photos') */
function strip(data: unknown): unknown {
  if (!data || typeof data !== 'object') return data
  const n = (v: unknown) => (Array.isArray(v) ? v.length : 0)
  const { live } = data as { live?: { view?: { photos?: unknown } } | null }
  if (live?.view) return { ...data, live: { ...live, view: { ...live.view, photos: n(live.view.photos) } } }
  const { photos, ...rest } = data as { photos?: { out?: unknown; in?: unknown } }
  return photos ? { ...rest, photos: { out: n(photos.out), in: n(photos.in) } } : rest
}

const INFO_MAX: Readonly<Record<(typeof INFO_KEYS)[number], number>> = { name: 200, id_no: 30, contact_name: 200, address: 500, email: 100, license_no: 30, license_kind: 40, license_day: 10, license_exp: 10, sos_name: 100, sos_phone: 30 }
/** เฉพาะช่องที่รู้จักและยาวไม่เกิน ; ผิดรูป = null */
function infoPatch(v: unknown): InfoPatch | null {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return null
  const out: InfoPatch = {}
  for (const k of INFO_KEYS) {
    const x = (v as Record<string, unknown>)[k], day = k === 'license_day' || k === 'license_exp'
    if (x === undefined) continue
    if (day && (x === null || x === '')) { out[k] = null; continue }
    const s = text(x, INFO_MAX[k])
    if (s === null || (day && !/^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(s))) return null
    out[k] = k === 'id_no' || k === 'license_no' ? normalizeIdCard(s) : s.trim() // เลขบัตรเก็บแบบเดียวกับที่ร้านเก็บ
  }
  return out
}

export async function handleMyCar(req: Request, admin: SupabaseClient | null = adminOrNull()): Promise<Response> {
  const type = (req.headers.get('content-type') ?? '').toLowerCase()
  if (type.startsWith('multipart/form-data')) return handleFile(req, admin)
  if (!type.startsWith('application/json')) return bad()
  if (Number(req.headers.get('content-length')) > MAX_BODY) return bad()
  let b: Record<string, unknown>
  try {
    const raw = await req.text()
    if (raw.length > MAX_BODY) return bad()
    b = JSON.parse(raw) as Record<string, unknown>
  } catch {
    return bad()
  }
  if (!b || typeof b !== 'object' || !isCarToken(b.token)) return bad()
  const p_token = b.token, op = String(b.op)
  const pin = b.pin === undefined || b.pin === '' ? null : text(b.pin, 4)
  if (b.pin && !/^[0-9]{4}$/.test(pin ?? '')) return bad()

  let fn: Fn, args: Record<string, unknown>
  if (op === 'open' || op === 'photos') {
    if (op === 'photos' && !pin) return bad()
    fn = 'mycar_open'
    args = { p_token, p_pin: pin, p_seen: op === 'open' && b.seen === true }
  } else if (op === 'sign') {
    const name = text(b.name, 200), sign = text(b.sign, 100_000), key = text(b.key, 64)
    if (!pin || !isUuid(b.id) || !name || !sign || !key) return bad()
    fn = 'mycar_sign'
    args = { p_token, p_pin: pin, p_contract: b.id, p_key: key, p_name: name, p_sign: sign, p_online: { ip: clientIp(req), ua: (req.headers.get('user-agent') ?? '').slice(0, 300) } }
  } else if (op === 'live' || op === 'shots') {
    if (op === 'shots' && !pin) return bad()
    fn = 'mycar_live'
    args = { p_token, p_pin: pin, p_seen: op === 'live' && b.seen === true }
  } else if (op === 'receive') {
    const name = text(b.name, 200), sign = text(b.sign, 100_000), key = text(b.key, 64)
    if (!pin || !name || !sign || !key) return bad()
    fn = 'mycar_receive'
    args = { p_token, p_pin: pin, p_key: key, p_name: name, p_sign: sign, p_online: { ip: clientIp(req), ua: (req.headers.get('user-agent') ?? '').slice(0, 300) } }
  } else if (op === 'info') {
    const p = infoPatch(b.p)
    if (!pin || !p) return bad()
    if (p.id_no && badIdNo(p.id_no, false)) return reply(409, { ok: false, message: MY_CAR_MSG.idNo })
    fn = 'mycar_info'
    args = { p_token, p_pin: pin, p }
  } else if (op === 'point') {
    if (!within(b.lat, 90) || !within(b.lng, 180)) return bad()
    fn = 'mycar_point'
    args = { p_token, p_lat: b.lat, p_lng: b.lng, p_acc: within(b.acc, 1e7) ? b.acc : 0, p_start: b.start === true }
  } else if (op === 'stop') {
    fn = 'mycar_stop'
    args = { p_token }
  } else return bad()

  // กดหยุดแชร์ต้องได้เสมอ จึงไม่นับจำนวนครั้ง
  const rules = RULES[op]
  if (admin && rules && await isRateLimited(admin, `mycar-${op}`, req, rules)) return reply(429, { ok: false, message: MY_CAR_MSG.busy })
  const res = await callMyCar(admin, fn, args)
  if (!res.ok) return reply(res.kind === 'stale' || res.kind === 'thai' ? 409 : 503, { ok: false, message: res.message, ...(res.kind === 'stale' ? { stale: true } : {}) })
  if (op === 'photos') return photoLinks(admin as SupabaseClient, res.data)
  if (op === 'shots') {
    const d = res.data as { pin?: unknown; live?: { view?: { photos?: unknown } } | null } | null
    return photoLinks(admin as SupabaseClient, { pin: d?.pin, photos: { out: d?.live?.view?.photos } }, true)
  }
  return reply(200, { ok: true, data: strip(res.data) })
}

const MAX_FILE = 4_000_000 // Vercel รับคำขอได้ไม่เกิน 4.5 MB ; หน้าลูกค้าย่อรูปก่อนส่งแล้ว
/** ดูชนิดรูปจากเนื้อไฟล์ ไม่เชื่อชื่อหรือชนิดที่ส่งมา */
function imageKind(b: Buffer): { ext: 'jpg' | 'png' | 'webp'; type: string } | null {
  if (b.length < 100) return null
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return { ext: 'jpg', type: 'image/jpeg' }
  if (b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return { ext: 'png', type: 'image/png' }
  return b.toString('latin1', 0, 4) === 'RIFF' && b.toString('latin1', 8, 12) === 'WEBP' ? { ext: 'webp', type: 'image/webp' } : null
}

/** ลูกค้าส่งรูป (สลิป หรือรูปบัตร): ตรวจกับฐานข้อมูล → เก็บรูปในถังส่วนตัว → บันทึก ; รหัสเดิมส่งซ้ำได้ (เน็ตหลุด) รูปที่เก็บแล้วไม่ถูกเขียนทับ */
async function handleFile(req: Request, admin: SupabaseClient | null): Promise<Response> {
  if (Number(req.headers.get('content-length')) > MAX_FILE + 10_000) return bad()
  let f: FormData
  try { f = await req.formData() } catch { return bad() }
  const token = f.get('token'), id = f.get('id'), pin = f.get('pin') ?? '', file = f.get('file'), card = f.get('card'), kind = f.get('kind'), money = f.get('amount')
  if (!isCarToken(token) || !isUuid(id) || typeof pin !== 'string' || !/^([0-9]{4})?$/.test(pin) || !file || typeof file === 'string' || file.size > MAX_FILE) return bad()
  if (card !== null ? card !== 'id' && card !== 'license' : (kind !== 'book' && kind !== 'rest') || typeof money !== 'string' || !/^[0-9]{1,7}(\.[0-9]{1,2})?$/.test(money)) return bad()
  const body = Buffer.from(await file.arrayBuffer()), img = imageKind(body)
  if (!img) return reply(400, { ok: false, message: MY_CAR_MSG.image })
  const op = card !== null ? 'card' : 'slip'
  if (admin && await isRateLimited(admin, `mycar-${op}`, req, RULES[op])) return reply(429, { ok: false, message: MY_CAR_MSG.busy })
  const base = { p_token: token, p_pin: pin || null, p_id: id.toLowerCase(), p_ext: img.ext }
  const to = card !== null
    ? { fn: 'mycar_photo' as const, folder: 'cust/', args: { ...base, p_what: card } }
    : { fn: 'mycar_slip' as const, folder: 'pay/', args: { ...base, p_sha: createHash('sha256').update(body).digest('hex'), p_kind: kind, p_amount: Number(money) } }
  const step = async (p_save: boolean) => {
    const res = await callMyCar(admin, to.fn, { ...to.args, p_save })
    if (!res.ok) return { fail: reply(res.kind === 'thai' ? 409 : 503, { ok: false, message: res.message }) }
    const d = (res.data ?? {}) as { view?: unknown; path?: unknown }
    return d.view ? { fail: reply(200, { ok: true, data: strip(d.view) }) } : { path: d.path }
  }
  const check = await step(false)
  if (check.fail) return check.fail
  if (typeof check.path !== 'string' || !check.path.startsWith(to.folder)) return reply(503, { ok: false, message: MY_CAR_MSG.unsure })
  try {
    const { error } = await (admin as SupabaseClient).storage.from(CAR_FILES_BUCKET).upload(check.path, body, { contentType: img.type, cacheControl: '31536000', upsert: false })
    const e = error as { statusCode?: unknown; message?: unknown } | null
    if (e && String(e.statusCode) !== '409' && !/already exists|duplicate/i.test(String(e.message))) {
      console.error(`[my-car] ${op} upload failed`, String(e.statusCode ?? ''))
      return reply(503, { ok: false, message: MY_CAR_MSG.unsure })
    }
  } catch {
    return reply(503, { ok: false, message: MY_CAR_MSG.unsure })
  }
  return (await step(true)).fail ?? reply(503, { ok: false, message: MY_CAR_MSG.unsure })
}

/** ลิงก์รูปรับ-คืนรถ (ถังส่วนตัว) อายุ 1 ชม. เฉพาะรูปของใบนี้และเมื่อเบอร์ถูก */
async function photoLinks(admin: SupabaseClient, data: unknown, one = false): Promise<Response> {
  const d = data as { pin?: unknown; photos?: { out?: unknown; in?: unknown } } | null
  if (d?.pin !== 'ok') return bad()
  const list = (v: unknown) => (Array.isArray(v) ? v : []).flatMap((x: { spot?: unknown; path?: unknown }) => (typeof x?.path === 'string' && x.path.startsWith('rent/') ? [{ spot: typeof x.spot === 'string' ? x.spot : '', path: x.path }] : [])).slice(0, 80)
  const sets = { out: list(d.photos?.out), in: list(d.photos?.in) }
  const paths = Array.from(new Set([...sets.out, ...sets.in].map(x => x.path)))
  if (paths.length === 0) return reply(200, { ok: true, data: one ? { list: [] } : { out: [], in: [] } })
  try {
    const { data: urls, error } = await admin.storage.from(CAR_FILES_BUCKET).createSignedUrls(paths, 3600)
    if (error || !urls) return reply(503, { ok: false, message: MY_CAR_MSG.unsure })
    const by = new Map(urls.map(u => [u.path, u.signedUrl]))
    const out = (rows: { spot: string; path: string }[]) => rows.flatMap(x => { const url = by.get(x.path); return url ? [{ spot: x.spot, url }] : [] })
    return reply(200, { ok: true, data: one ? { list: out(sets.out) } : { out: out(sets.out), in: out(sets.in) } })
  } catch {
    return reply(503, { ok: false, message: MY_CAR_MSG.unsure })
  }
}
