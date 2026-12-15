// ===== แท็บ "วางแผนงาน": รูปสลิป/ใบเสร็จของรายการจ่ายเงิน (ถังส่วนตัว wplan-files — supabase-fix-33 §6) =====
// แบบเดียวกับสลิปของ b.oncloud (components/wedding/booking/slipUrls.ts):
//   อัปโหลด: รับเฉพาะรูป JPG/PNG/WEBP → ย่อรูปฝั่งเครื่อง (compressImage) → '<event_id>/<uuid>.<ext>' ไฟล์ใหม่ทุกครั้ง (ห้ามทับ)
//            แล้วค่อยส่ง path ให้ wplan_set_payment_file (ฐานข้อมูลตรวจว่ามีไฟล์จริง + เป็นของงานเดียวกัน)
//   ดู: ขอลิงก์ชั่วคราวทีละหลายไฟล์ (อายุ 10 นาที ขอใหม่เมื่อเกิน 8 นาที) — สิทธิ์อ่าน = ผู้มีสิทธิ์ยอดเงินของงานนั้น (นโยบาย storage)
// ไม่มีนโยบายลบ/ทับไฟล์: เปลี่ยนรูป = ไฟล์ใหม่ ; ไฟล์เดิมค้างในถัง (ล้างภายหลัง — เรื่องที่ต้องทำต่อ)
import { compressImage, newUuid, storageThaiError, type BrowserSupabase } from '@/lib/products'
import {
  PLAN_FILES_BUCKET, PLAN_FILE_EXT_RE, PLAN_FILE_MIME, PLAN_FILE_PATH_RE, PLAN_SIGNED_URL_REFRESH_MS, PLAN_SIGNED_URL_TTL_SEC,
} from './contract'

export const PLAN_FILE_TYPE_MSG = 'แนบได้เฉพาะรูป JPG PNG หรือ WEBP'
/** ค่า accept ของ <input type="file"> */
export const PLAN_FILE_ACCEPT = PLAN_FILE_MIME.join(',')

export interface SignedPlanProof {
  /** null = ขอลิงก์ไม่สำเร็จ (ไฟล์หาย/สิทธิ์ไม่พอ/เน็ตหลุด) */
  url: string | null
  at: number
}

/** ไฟล์ที่เลือกเป็นรูปที่รับได้ไหม (ดูชนิดไฟล์ก่อน ; บางเครื่องไม่บอกชนิด → ดูนามสกุลแทน) */
export function planProofTypeOk(file: { type?: string | null; name?: string | null }): boolean {
  const type = typeof file.type === 'string' ? file.type.trim().toLowerCase() : ''
  if (type) return (PLAN_FILE_MIME as readonly string[]).includes(type)
  const name = typeof file.name === 'string' ? file.name : ''
  return PLAN_FILE_EXT_RE.test(name)
}

/** path ของไฟล์หลักฐานถูกรูปแบบของงานนี้ ('<event_id>/<ไฟล์>.jpg|png|webp') */
export function isPlanProofPath(path: string | null | undefined, eventId?: string): boolean {
  if (typeof path !== 'string' || !PLAN_FILE_PATH_RE.test(path) || !PLAN_FILE_EXT_RE.test(path)) return false
  return !eventId || path.slice(0, 36) === eventId.toLowerCase()
}

/** ลิงก์ที่ขอไว้ยังใช้ได้ (มีลิงก์ + อายุไม่เกิน 8 นาที) */
export function isFreshPlanProof(s: SignedPlanProof | undefined, now = Date.now()): boolean {
  return !!s && !!s.url && now - s.at < PLAN_SIGNED_URL_REFRESH_MS
}

function isDuplicate(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false
  const e = err as { statusCode?: unknown; status?: unknown; message?: unknown }
  const status = Number(e.statusCode ?? e.status)
  return status === 409 || (typeof e.message === 'string' && /already exists|duplicate/i.test(e.message))
}

/**
 * ย่อรูปแล้วอัปโหลดเข้าถัง wplan-files → path '<event_id>/<uuid>.<ext>'
 * ไม่ใช่ JPG/PNG/WEBP / ย่อไม่ได้ / อัปโหลดไม่ผ่าน → throw Error ข้อความไทย (ผู้เรียกแสดงในป็อปอัป)
 */
export async function uploadPlanProof(sb: BrowserSupabase, eventId: string, file: Blob & { name?: string }): Promise<string> {
  if (!planProofTypeOk(file)) throw new Error(PLAN_FILE_TYPE_MSG)
  const img = await compressImage(file)
  const eid = eventId.toLowerCase()
  let lastErr: unknown = null
  for (let attempt = 0; attempt < 2; attempt++) {
    const path = `${eid}/${newUuid().toLowerCase()}.${img.ext}`
    let error: unknown = null
    try {
      const res = await sb.storage.from(PLAN_FILES_BUCKET).upload(path, img.blob, {
        contentType: img.contentType,
        cacheControl: '3600',
        upsert: false,
      })
      error = res.error
    } catch (e) {
      error = e
    }
    if (!error) return path
    lastErr = error
    if (!isDuplicate(error)) break
  }
  throw new Error(storageThaiError(lastErr))
}

/** ขอลิงก์ชั่วคราวของหลายไฟล์ในครั้งเดียว → { path: {url, at} } (ไม่ throw ; ขอไม่ได้ = url null) */
export async function signPlanProofs(sb: BrowserSupabase, paths: readonly (string | null | undefined)[]): Promise<Record<string, SignedPlanProof>> {
  const unique = Array.from(new Set(paths.filter((p): p is string => typeof p === 'string' && p.trim() !== '')))
  const out: Record<string, SignedPlanProof> = {}
  if (unique.length === 0) return out
  const at = Date.now()
  for (const p of unique) out[p] = { url: null, at }
  try {
    const { data, error } = await sb.storage.from(PLAN_FILES_BUCKET).createSignedUrls(unique, PLAN_SIGNED_URL_TTL_SEC)
    if (error || !Array.isArray(data)) return out
    for (const item of data) {
      if (item && typeof item.path === 'string' && typeof item.signedUrl === 'string' && item.signedUrl && !item.error) {
        out[item.path] = { url: item.signedUrl, at }
      }
    }
    return out
  } catch {
    return out
  }
}
