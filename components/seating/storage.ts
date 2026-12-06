// ===== ร้านผังงานแต่ง: รูปในถังสาธารณะ seating-public (โลโก้ร้าน 'logo/…' · รูปพื้นหลังผัง 'bg/…') =====
// ย่อรูปฝั่งเบราว์เซอร์ → อัปโหลดชื่อใหม่ทุกครั้ง ('<prefix>/<uuid>.<ext>' ห้ามทับไฟล์เดิม) → ลบไฟล์เก่าหลังบันทึกสำเร็จเท่านั้น
// ถังรับ JPG/PNG/WEBP ไม่เกิน 3 MB (ห้าม SVG) ; โลโก้ = ผู้จัดการเท่านั้น, รูปพื้นหลัง = พนักงานได้, ลบไฟล์ = ผู้จัดการ (supabase-fix-12-seating.sql §4.8)
// seatPublicUrl เรียกได้ทั้ง server/client ; ฟังก์ชันอื่นเรียกได้เฉพาะในเบราว์เซอร์ (canvas)
import { isNetworkError, newUuid, storageThaiError, type BrowserSupabase } from '@/lib/products'

export const SEATING_PUBLIC_BUCKET = 'seating-public'
export const SEAT_IMAGE_MAX_BYTES = 3 * 1024 * 1024
/** ขอบยาวสุดที่แนะนำ: โลโก้ 800 px · รูปแปลน/พื้นหลังผัง 2400 px */
export const SEAT_LOGO_MAX_EDGE = 800
export const SEAT_BG_MAX_EDGE = 2400

const PATH_RE = /^(logo|bg)\/[A-Za-z0-9][A-Za-z0-9._-]{0,127}$/
const MAX_SOURCE_BYTES = 30 * 1024 * 1024
const MSG_DECODE = 'เปิดไฟล์รูปนี้ไม่ได้ — ลองเลือกรูปอื่น (รองรับ JPG, PNG, WEBP)'
const MSG_ENCODE = 'ย่อรูปไม่สำเร็จ (หน่วยความจำเครื่องอาจไม่พอ) — ลองใหม่หรือเลือกรูปที่เล็กลง'

export interface SeatImage {
  blob: Blob
  width: number
  height: number
  contentType: string
  ext: 'webp' | 'png' | 'jpg'
}

/**
 * ลิงก์สาธารณะของไฟล์ในถัง seating-public — path = 'logo/<ไฟล์>' / 'bg/<ไฟล์>'
 * ได้ '/storage/v1/object/public/…' (logo_url_path จาก RPC) → ต่อโดเมน Supabase ; path ไม่ถูกรูปแบบ/ว่าง → ''
 */
export function seatPublicUrl(path: string | null | undefined): string {
  const raw = String(path ?? '').trim()
  if (!raw) return ''
  const base = (process.env.NEXT_PUBLIC_SUPABASE_URL ?? '').replace(/\/+$/, '')
  if (raw.startsWith('/storage/v1/object/public/')) return `${base}${raw}`
  const clean = raw.replace(new RegExp(`^/?${SEATING_PUBLIC_BUCKET}/`), '')
  if (!PATH_RE.test(clean)) return ''
  const encoded = clean.split('/').map(part => encodeURIComponent(part)).join('/')
  return `${base}/storage/v1/object/public/${SEATING_PUBLIC_BUCKET}/${encoded}`
}

function loadImage(file: Blob): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file)
    const img = new Image()
    img.onload = () => {
      URL.revokeObjectURL(url)
      resolve(img)
    }
    img.onerror = () => {
      URL.revokeObjectURL(url)
      reject(new Error(MSG_DECODE))
    }
    img.src = url
  })
}

function toBlob(canvas: HTMLCanvasElement, type: string, quality?: number): Promise<Blob> {
  return new Promise((resolve, reject) => {
    try {
      canvas.toBlob(b => (b ? resolve(b) : reject(new Error(MSG_ENCODE))), type, quality)
    } catch {
      reject(new Error(MSG_ENCODE))
    }
  })
}

function extOf(type: string): SeatImage['ext'] | null {
  if (type === 'image/webp') return 'webp'
  if (type === 'image/png') return 'png'
  if (type === 'image/jpeg') return 'jpg'
  return null
}

/**
 * ย่อรูปที่เลือก (เรียกได้เฉพาะในเบราว์เซอร์): ขอบยาวสุด maxEdge (โลโก้ 800 · พื้นหลัง 2400)
 * WebP 0.9 (เก็บพื้นโปร่งใส) → Safari ทำ WebP ไม่ได้ได้ PNG มาแทนก็ใช้ได้ → ยังเกิน 3 MB = JPEG พื้นขาว → ยังเกิน = ย่อขอบลงอีก
 * ไม่ใช่รูป/เปิดไม่ได้/ย่อแล้วยังใหญ่เกิน → throw Error ข้อความไทย
 */
export async function prepareSeatImage(file: Blob, maxEdge: number): Promise<SeatImage> {
  if (file.type && !file.type.startsWith('image/')) throw new Error('ไฟล์นี้ไม่ใช่รูปภาพ')
  if (file.type === 'image/svg+xml') throw new Error('ไม่รองรับไฟล์ SVG — ใช้ JPG, PNG หรือ WEBP')
  if (file.size > MAX_SOURCE_BYTES) throw new Error('ไฟล์รูปใหญ่เกินไป (เกิน 30 MB) — ลองเลือกรูปที่เล็กลง')
  const img = await loadImage(file)
  const srcW = img.naturalWidth
  const srcH = img.naturalHeight
  if (!srcW || !srcH) throw new Error(MSG_DECODE)

  let edge = Math.min(Math.max(64, Math.round(maxEdge)), Math.max(srcW, srcH))
  for (let attempt = 0; attempt < 5; attempt++) {
    const scale = edge / Math.max(srcW, srcH)
    const w = Math.max(1, Math.round(srcW * scale))
    const h = Math.max(1, Math.round(srcH * scale))
    const canvas = document.createElement('canvas')
    canvas.width = w
    canvas.height = h
    const ctx = canvas.getContext('2d')
    if (!ctx) throw new Error(MSG_ENCODE)
    ctx.imageSmoothingEnabled = true
    ctx.imageSmoothingQuality = 'high'
    try {
      ctx.clearRect(0, 0, w, h)
      ctx.drawImage(img, 0, 0, w, h)
      const first = await toBlob(canvas, 'image/webp', 0.9)
      const firstExt = extOf(first.type)
      if (firstExt && first.size <= SEAT_IMAGE_MAX_BYTES) return { blob: first, width: w, height: h, contentType: first.type, ext: firstExt }
      ctx.fillStyle = '#FFFFFF'
      ctx.fillRect(0, 0, w, h)
      ctx.drawImage(img, 0, 0, w, h)
      const jpg = await toBlob(canvas, 'image/jpeg', 0.86)
      if (jpg.type === 'image/jpeg' && jpg.size <= SEAT_IMAGE_MAX_BYTES) return { blob: jpg, width: w, height: h, contentType: 'image/jpeg', ext: 'jpg' }
    } finally {
      // คืนหน่วยความจำ canvas ทันที (iPhone/iPad มีเพดานรวมของ canvas)
      canvas.width = 0
      canvas.height = 0
    }
    edge = Math.max(64, Math.round(edge * 0.75))
  }
  throw new Error('รูปใหญ่เกิน 3 MB — ลองเลือกรูปที่เล็กลง')
}

function storageError(err: unknown, prefix: 'logo' | 'bg'): string {
  const what = prefix === 'logo' ? 'โลโก้' : 'รูปพื้นหลัง'
  return storageThaiError(err)
    .replace('รูปใหญ่เกิน 5 MB', 'รูปใหญ่เกิน 3 MB')
    .replace('ไม่มีสิทธิ์อัปโหลดรูปสินค้า', prefix === 'logo' ? 'ไม่มีสิทธิ์อัปโหลดโลโก้ (เฉพาะผู้จัดการร้าน)' : 'ไม่มีสิทธิ์อัปโหลดรูปพื้นหลัง')
    .replace('อัปโหลดรูปไม่สำเร็จ', `อัปโหลด${what}ไม่สำเร็จ`)
}

function isDuplicate(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false
  const e = err as { statusCode?: unknown; status?: unknown; message?: unknown }
  const status = Number(e.statusCode ?? e.status)
  return status === 409 || /already exists|duplicate/i.test(typeof e.message === 'string' ? e.message : '')
}

/** อัปโหลดรูป (ชื่อใหม่ทุกครั้ง) → path '<prefix>/<uuid>.<ext>' ; ไม่สำเร็จ → throw Error ข้อความไทย */
export async function uploadSeatPublic(sb: BrowserSupabase, prefix: 'logo' | 'bg', img: SeatImage): Promise<string> {
  let lastErr: unknown = null
  for (let attempt = 0; attempt < 2; attempt++) {
    const path = `${prefix}/${newUuid()}.${img.ext}`
    let error: unknown = null
    try {
      const res = await sb.storage.from(SEATING_PUBLIC_BUCKET).upload(path, img.blob, {
        contentType: img.contentType,
        cacheControl: '31536000',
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
  const what = prefix === 'logo' ? 'โลโก้' : 'รูปพื้นหลัง'
  throw new Error(isNetworkError(lastErr) ? `อัปโหลด${what}ไม่สำเร็จ (อินเทอร์เน็ตขัดข้อง) — ลองใหม่อีกครั้ง` : storageError(lastErr, prefix))
}

/**
 * ลบไฟล์ที่ไม่ใช้แล้ว (ผู้จัดการเท่านั้น ; ทำหลังบันทึกสำเร็จเท่านั้น) — ไม่สำเร็จก็แค่เหลือไฟล์ค้าง ไม่ขวางการทำงาน
 * คืน false เมื่อลบไม่สำเร็จ (ผู้เรียกไม่ต้องแจ้งผู้ใช้ ; เขียนเตือนในคอนโซลไว้ให้ตรวจ)
 */
export async function removeSeatPublic(sb: BrowserSupabase, paths: readonly (string | null | undefined)[]): Promise<boolean> {
  const clean = paths.filter((p): p is string => typeof p === 'string' && PATH_RE.test(p))
  if (clean.length === 0) return true
  try {
    const { error } = await sb.storage.from(SEATING_PUBLIC_BUCKET).remove(clean)
    if (error) {
      console.warn('seating-public: ลบไฟล์เก่าไม่สำเร็จ', error)
      return false
    }
    return true
  } catch (err) {
    console.warn('seating-public: ลบไฟล์เก่าไม่สำเร็จ', err)
    return false
  }
}
