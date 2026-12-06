// ===== ร้านผังงานแต่ง: เรียก /api/seat/* จากเบราว์เซอร์ของแขก (หมดเวลา 15 วินาที ไม่ throw) =====
// ผล: { ok: true, data } | { ok: false, message (ไทยจากเซิร์ฟเวอร์ หรือ ''), network (ไม่ได้คำตอบ), rateLimited, unsure, missing }
// network/unsure = อาจไปถึงเซิร์ฟเวอร์แล้วก็ได้ → หน้าจอใช้ข้อมูลเดิม/บอก "สัญญาณอ่อน" และให้กดซ้ำได้ (ทุกคำขอส่งซ้ำได้ปลอดภัย)
import type { SeatPublicEvent, SeatPublicParty, SeatPublicSearch } from '@/lib/seating'
import { parsePubEvent, parsePubPartyResult, parsePubSearch } from './parse'

export type ApiFail = { ok: false; message: string; network: boolean; rateLimited: boolean; unsure: boolean; missing: boolean }
export type ApiResult<T> = { ok: true; data: T } | ApiFail

const TIMEOUT_MS = 15000

function fail(p: Partial<ApiFail>): ApiFail {
  return { ok: false, message: '', network: false, rateLimited: false, unsure: false, missing: false, ...p }
}

async function call<T>(url: string, body: unknown | undefined, parse: (raw: unknown) => T | null): Promise<ApiResult<T>> {
  const ctl = typeof AbortController !== 'undefined' ? new AbortController() : null
  const timer = ctl ? setTimeout(() => ctl.abort(), TIMEOUT_MS) : null
  let res: Response
  try {
    res = await fetch(url, {
      method: body === undefined ? 'GET' : 'POST',
      headers: body === undefined ? undefined : { 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
      cache: 'no-store',
      credentials: 'omit',
      referrerPolicy: 'no-referrer',
      signal: ctl?.signal,
    })
  } catch {
    if (timer) clearTimeout(timer)
    return fail({ network: true })
  }
  let json: unknown = null
  try {
    json = await res.json()
  } catch {
    json = null
  } finally {
    if (timer) clearTimeout(timer)
  }
  const o = json && typeof json === 'object' ? (json as { ok?: unknown; data?: unknown; message?: unknown; rate_limited?: unknown; unsure?: unknown; missing?: unknown }) : null
  if (!o) return fail({ network: res.status >= 500 || res.status === 0, unsure: true })
  if (o.ok === true) {
    const data = parse(o.data)
    return data === null ? fail({ unsure: true }) : { ok: true, data }
  }
  return fail({
    message: typeof o.message === 'string' ? o.message : '',
    rateLimited: o.rate_limited === true || res.status === 429,
    unsure: o.unsure === true,
    missing: o.missing === true,
  })
}

export function fetchPubEvent(slug: string): Promise<ApiResult<SeatPublicEvent>> {
  return call(`/api/seat/event?slug=${encodeURIComponent(slug)}`, undefined, parsePubEvent)
}

export function searchPub(slug: string, q: string): Promise<ApiResult<SeatPublicSearch>> {
  return call('/api/seat/search', { slug, q }, parsePubSearch)
}

export function fetchPubParty(slug: string, token: string): Promise<ApiResult<{ state: SeatPublicEvent['state']; party: SeatPublicParty | null }>> {
  return call('/api/seat/party', { slug, token }, parsePubPartyResult)
}

export interface RsvpAnswer {
  status: 'yes' | 'no' | 'maybe'
  adults: number
  kids: number
  no_pork: boolean
  vegetarian: boolean
  allergy: string
  message: string
}

export function sendRsvp(slug: string, token: string, answer: RsvpAnswer): Promise<ApiResult<{ state: SeatPublicEvent['state']; party: SeatPublicParty | null }>> {
  return call('/api/seat/rsvp', { slug, token, answer }, parsePubPartyResult)
}

export interface OpenRsvpForm {
  client_id: string
  name: string
  nickname: string
  phone: string
  side: 'groom' | 'bride' | 'both'
  status: 'yes' | 'no'
  adults: number
  kids: number
  no_pork: boolean
  vegetarian: boolean
  allergy: string
  message: string
  consent: boolean
}

function parseReceived(raw: unknown): { state: string; received: boolean } | null {
  if (!raw || typeof raw !== 'object') return null
  const o = raw as { state?: unknown; received?: unknown }
  return { state: typeof o.state === 'string' ? o.state : 'not_found', received: o.received === true }
}

export function sendOpenRsvp(slug: string, form: OpenRsvpForm): Promise<ApiResult<{ state: string; received: boolean }>> {
  return call('/api/seat/rsvp-open', { slug, form }, parseReceived)
}

/** รหัสสุ่ม uuid v4 (crypto.randomUUID ถ้ามี) */
export function guestUuid(): string {
  const c = typeof crypto !== 'undefined' ? crypto : null
  if (c && typeof c.randomUUID === 'function') return c.randomUUID()
  const b = new Uint8Array(16)
  if (c && typeof c.getRandomValues === 'function') c.getRandomValues(b)
  else for (let i = 0; i < 16; i++) b[i] = Math.floor(Math.random() * 256)
  b[6] = (b[6] & 0x0f) | 0x40
  b[8] = (b[8] & 0x3f) | 0x80
  const h = Array.from(b, x => x.toString(16).padStart(2, '0')).join('')
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`
}

/** คัดลอกข้อความ (Clipboard API → textarea สำรอง) ; ไม่สำเร็จ → false */
export async function copyGuestText(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text)
      return true
    }
  } catch {
    // ลองวิธีสำรอง
  }
  try {
    const ta = document.createElement('textarea')
    ta.value = text
    ta.setAttribute('readonly', '')
    ta.style.position = 'fixed'
    ta.style.top = '-1000px'
    document.body.appendChild(ta)
    ta.select()
    const ok = document.execCommand('copy')
    document.body.removeChild(ta)
    return ok
  } catch {
    return false
  }
}
