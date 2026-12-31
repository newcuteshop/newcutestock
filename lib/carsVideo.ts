// ===== ร้านเช่ารถ: ส่ง เปิดดู และลบวิดีโอรอบคัน (เบราว์เซอร์เท่านั้น) — ถัง car-video (supabase-fix-50) =====
// วิดีโอใหญ่กว่ารูปหลายสิบเท่า จึงส่งทีละท่อน 6 MB แบบต่อจากที่ค้างได้ (โปรโตคอล TUS ของ Supabase) เน็ตหลุดกลางทางไม่ต้องเริ่มใหม่
import { createClient } from '@/lib/supabase/client'
import { CARS_MISSING_MSG, CAR_VIDEO_BUCKET } from '@/lib/cars'
import { newUuid } from '@/lib/products'

const MB = 1024 * 1024
/** ต่ำกว่าเพดานของถัง (50 MB) เล็กน้อย */
export const VIDEO_MAX_BYTES = 48 * MB
const CHUNK = 6 * MB // เซิร์ฟเวอร์กำหนดให้ท่อนละ 6 MB พอดี (ท่อนสุดท้ายเล็กกว่าได้)
const WAITS = [0, 3000, 5000, 10_000, 20_000]
export const VIDEO_STALL_MS = 45_000

export interface Reply { status: number; header(name: string): string | null; text: string }
/** 1 คำขอ ; status 0 = เน็ตหลุดหรือค้าง (ไม่ throw) */
export type Http = (method: string, url: string, headers: Record<string, string>, body: Blob | null, onSent: (bytes: number) => void, signal: AbortSignal) => Promise<Reply>

const xhr: Http = (method, url, headers, body, onSent, signal) => new Promise(done => {
  const x = new XMLHttpRequest()
  let timer: ReturnType<typeof setTimeout>
  const stop = () => x.abort()
  // ตัดเมื่อไม่มีความคืบหน้า ไม่ใช่เมื่อช้า : เน็ต 1 Mbps ใช้เกือบนาทีต่อท่อน
  const alive = () => { clearTimeout(timer); timer = setTimeout(stop, VIDEO_STALL_MS) }
  const end = (status: number) => { clearTimeout(timer); signal.removeEventListener('abort', stop); done({ status, header: n => x.getResponseHeader(n), text: status ? x.responseText : '' }) }
  x.open(method, url)
  for (const [k, v] of Object.entries(headers)) x.setRequestHeader(k, v)
  x.upload.onprogress = e => { alive(); onSent(e.loaded) }
  x.onload = () => end(x.status)
  x.onerror = x.onabort = () => end(0)
  signal.addEventListener('abort', stop, { once: true })
  alive()
  x.send(body)
})

const b64 = (s: string) => btoa(s) // ชื่อถัง ที่อยู่ไฟล์ และชนิดไฟล์เป็นอังกฤษล้วน
const cut = () => new DOMException('cancelled', 'AbortError')
const nap = (ms: number, signal: AbortSignal) => new Promise<void>(done => {
  if (ms <= 0 || signal.aborted) { done(); return }
  const end = () => { clearTimeout(t); signal.removeEventListener('abort', end); window.removeEventListener('online', end); done() }
  const t = setTimeout(end, ms)
  signal.addEventListener('abort', end, { once: true })
  window.addEventListener('online', end, { once: true }) // เน็ตกลับมาแล้วไม่ต้องรอครบเวลา
})

export const VIDEO_WEAK = 'สัญญาณอ่อน วิดีโอยังส่งไม่ถึงร้าน กดส่งต่อ'
export const VIDEO_FULL = 'พื้นที่เก็บไฟล์ของระบบใกล้เต็ม ให้ผู้จัดการลบวิดีโอเก่าที่เมนูรายงานก่อน แล้วกดส่งต่อ'
function refuse(r: Reply): string {
  if (/bucket not found/i.test(r.text)) return 'ที่เก็บวิดีโอยังไม่เปิดใช้ แจ้งผู้ดูแลระบบให้รันไฟล์ supabase-fix-50'
  if (r.status === 413 || /maximum allowed size|too large/i.test(r.text)) return 'วิดีโอใหญ่เกิน 50 MB ถ่ายใหม่ให้สั้นลง'
  if (r.status === 415 || /mime type/i.test(r.text)) return 'ไฟล์นี้ไม่ใช่วิดีโอที่ระบบรับ ใช้ปุ่มถ่ายวิดีโอในหน้านี้แทน'
  return 'ส่งวิดีโอไม่สำเร็จ ออกจากระบบแล้วเข้าใหม่ ถ้ายังไม่ได้ให้แจ้งผู้จัดการ'
}

/** งานส่ง 1 คลิป ; url = จุดที่ส่งค้างไว้ในเซิร์ฟเวอร์ (กดส่งต่อแล้วไม่เริ่มใหม่) */
export interface VideoJob { path: string; blob: Blob; type: string; url: string; sent: number }
export function videoJob(rentalId: string, blob: Blob): VideoJob {
  const type = (blob.type.split(';')[0] || 'video/mp4').toLowerCase()
  return { path: `rent/${rentalId.toLowerCase()}/${newUuid()}.${type === 'video/webm' ? 'webm' : type === 'video/quicktime' ? 'mov' : 'mp4'}`, blob, type, url: '', sent: 0 }
}
export interface SendDeps { http: Http; token(fresh: boolean): Promise<string>; room(): Promise<boolean>; wait(ms: number, signal: AbortSignal): Promise<void>; base: string; key: string }
const live = (): SendDeps => ({
  http: xhr, wait: nap, base: `${process.env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/upload/resumable`, key: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? '',
  token: async fresh => { const a = createClient().auth, { data } = fresh ? await a.refreshSession() : await a.getSession(); return data.session?.access_token ?? '' },
  room: async () => { const { data } = await createClient().rpc('car_video_room'); return data !== false },
})

/** ส่งจนครบ ; ไม่สำเร็จ = throw Error ข้อความไทยพร้อมแสดง (เรียกซ้ำด้วย job เดิม = ส่งต่อ) ; ยกเลิก = AbortError */
export async function sendVideo(job: VideoJob, onSent: (bytes: number) => void, signal: AbortSignal, d: SendDeps = live()): Promise<void> {
  const size = job.blob.size
  let synced = false, fresh = false, renewed = false, taken = false, fails = 0, again = 0
  for (;;) {
    if (signal.aborted) throw cut()
    // เน็ตหลุดระหว่างต่ออายุการเข้าสู่ระบบ = ลองใหม่เหมือนเน็ตหลุดทั่วไป
    const token = await d.token(fresh).catch(() => '')
    fresh = false
    const call = (method: string, url: string, headers: Record<string, string>, body: Blob | null = null, on: (n: number) => void = () => {}) =>
      d.http(method, url, { 'Tus-Resumable': '1.0.0', Authorization: `Bearer ${token}`, apikey: d.key, ...headers }, body, on, signal)
    let r: Reply
    if (!token) r = { status: 0, header: () => null, text: '' }
    else if (!job.url) {
      const meta = { bucketName: CAR_VIDEO_BUCKET, objectName: job.path, contentType: job.type, cacheControl: '31536000' }
      r = await call('POST', d.base, { 'Upload-Length': String(size), 'Upload-Metadata': Object.entries(meta).map(([k, v]) => `${k} ${b64(v)}`).join(',') })
      const id = r.status === 201 ? new URL(r.header('Location') ?? '', d.base).pathname.split('/').pop() : ''
      if (id && id !== 'resumable') { job.url = `${d.base}/${id}`; job.sent = 0; synced = true; continue }
    } else if (!synced) {
      r = await call('HEAD', job.url, {})
      const at = Number(r.header('Upload-Offset') ?? NaN)
      if (r.status === 200 && Number.isInteger(at) && at >= 0) {
        synced = true
        job.sent = at
        onSent(at)
        if (at >= size) return
        if (taken) throw new Error(refuse(r))
        continue
      }
    } else {
      const from = job.sent
      r = await call('PATCH', job.url, { 'Upload-Offset': String(from), 'Content-Type': 'application/offset+octet-stream' }, job.blob.slice(from, from + CHUNK), n => onSent(Math.min(size, from + n)))
      const at = Number(r.header('Upload-Offset') ?? NaN)
      if (r.status === 204 && Number.isInteger(at) && at > from) {
        job.sent = at
        fails = again = 0
        renewed = false
        onSent(at)
        if (at >= size) return
        continue
      }
    }
    if (signal.aborted) throw cut()
    synced = false // พลาดแล้วถามเซิร์ฟเวอร์ก่อนว่าได้ถึงไหน ไม่เดาเอง
    if ((r.status === 404 || r.status === 410) && job.url && again++ < 2) { job.url = ''; continue } // จุดค้างหมดอายุ
    if (r.status === 409 && /already exists/i.test(r.text) && job.url) { taken = true; continue } // ส่งครบไปแล้วแต่คำตอบหาย : HEAD บอกได้
    // บัตรผ่านหมดอายุมาเป็น 400/403 ไม่ใช่ 401
    const denied = [400, 401, 403].includes(r.status)
    if (denied && !renewed && !/bucket not found/i.test(r.text)) { fresh = renewed = true; continue }
    if (r.status === 403 && !(await d.room().catch(() => true))) throw new Error(VIDEO_FULL)
    const retry = r.status < 400 || r.status === 408 || r.status === 409 || r.status === 423 || r.status === 429 || r.status >= 500
    if (!retry) throw new Error(refuse(r))
    if (++fails > 8) throw new Error(VIDEO_WEAK)
    await d.wait(WAITS[Math.min(fails - 1, WAITS.length - 1)], signal)
  }
}

/** ฟังก์ชันวิดีโอยังไม่มีในฐานข้อมูล: บอกไฟล์เดียวที่ขาด (รันไฟล์เก่าซ้ำทับของใหม่ได้) */
export const videoError = (error: string): string => (error === CARS_MISSING_MSG ? 'ที่เก็บวิดีโอยังไม่เปิดใช้ รันไฟล์ supabase-fix-50-cars-video.sql ไฟล์เดียว' : error)

const TTL_S = 3600
const cache = new Map<string, { url: string; until: number }>()
/** ลิงก์ชั่วคราวของวิดีโอ ; '' = ไม่มีไฟล์แล้ว ; ไม่มีคีย์ = ถามไม่ได้ (เน็ตหลุด) */
export async function carVideoUrls(paths: readonly string[], fresh = false): Promise<Record<string, string>> {
  if (fresh) paths.forEach(p => cache.delete(p)) // ลิงก์หมดอายุระหว่างเปิดหน้าค้างไว้
  const now = Date.now(), out: Record<string, string> = {}
  const need = Array.from(new Set(paths)).filter(p => p && !((cache.get(p)?.until ?? 0) > now))
  if (need.length > 0) {
    try {
      const { data } = await createClient().storage.from(CAR_VIDEO_BUCKET).createSignedUrls(need, TTL_S)
      for (const x of data ?? []) {
        if (x.path && x.signedUrl && !x.error) cache.set(x.path, { url: x.signedUrl, until: now + (TTL_S - 900) * 1000 })
        else if (x.path && x.error) out[x.path] = ''
      }
    } catch { /* ถามใหม่เมื่อกดโหลดอีกครั้ง */ }
  }
  for (const p of paths) { const c = cache.get(p); if (c) out[p] = c.url }
  return out
}

/** ลบวิดีโอ (ผู้จัดการเท่านั้น) ทีละ 50 ไฟล์ → จำนวนที่ลบสำเร็จ */
export async function removeCarVideos(paths: readonly string[]): Promise<number> {
  let n = 0
  for (let i = 0; i < paths.length; i += 50) {
    try {
      const { data, error } = await createClient().storage.from(CAR_VIDEO_BUCKET).remove(paths.slice(i, i + 50))
      if (error) break
      n += data?.length ?? 0
    } catch { break }
  }
  for (const p of paths) cache.delete(p)
  return n
}

// ---------- ถ่ายในหน้าเว็บ ----------
// ไม่ใช้กล้องที่เด้งจากช่องแนบไฟล์ : บน iPhone ได้ภาพราว 480x360 มองรอยไม่เห็น และหน้าเว็บสั่งให้ชัดขึ้นไม่ได้
export const VIDEO_MAX_SEC = 90
export const VIDEO_BITS = 3_500_000 // 1080p ราว 26 MB ต่อนาที ; 90 วินาทียังไม่เกินเพดาน
export const VIDEO_STOP_BYTES = 46_000_000
// ขอแนวนอนเสมอ (iOS บางรุ่นภาพล้มข้างเมื่อขอแนวตั้ง) ; ไม่บันทึกเสียง = ไม่ถามสิทธิ์ไมค์ ไม่เก็บบทสนทนาของลูกค้า
export const CAMERA: MediaStreamConstraints = { audio: false, video: { facingMode: { ideal: 'environment' }, width: { ideal: 1920 }, height: { ideal: 1080 }, frameRate: { ideal: 30, max: 30 } } }
// mp4 ก่อน : เปิดได้ทุกเครื่อง ; webm เฉพาะแอนดรอยด์รุ่นเก่า (vp8 เปิดบน iPhone ได้กว้างกว่า vp9)
const KINDS = ['video/mp4;codecs=avc1.640028', 'video/mp4;codecs=avc1.4d0028', 'video/mp4;codecs=avc1.42e028', 'video/mp4', 'video/webm;codecs=vp8', 'video/webm;codecs=vp9', 'video/webm'] as const
/** ชนิดไฟล์ที่เครื่องนี้บันทึกได้ ; '' = ถ่ายในหน้านี้ไม่ได้ (ใช้กล้องของเครื่องแทน) ; dead = ชนิดที่ลองแล้วไม่ได้ภาพ */
export function recordKind(dead?: ReadonlySet<string>): string {
  if (typeof MediaRecorder === 'undefined' || typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) return ''
  return KINDS.find(k => !dead?.has(k) && MediaRecorder.isTypeSupported(k)) ?? ''
}
/** ข้อความเมื่อเปิดกล้องไม่ได้ */
export function cameraError(e: unknown): string {
  const n = (e as { name?: string } | null)?.name
  if (n === 'NotAllowedError' || n === 'SecurityError') return 'เครื่องยังไม่อนุญาตให้ใช้กล้อง กดลองใหม่แล้วกดอนุญาต ถ้าไม่มีหน้าต่างให้กด ให้ถ่ายด้วยแอปกล้องแล้วกดเลือกวิดีโอจากเครื่อง'
  if (n === 'NotFoundError' || n === 'OverconstrainedError') return 'ไม่พบกล้องในเครื่องนี้ ใช้ปุ่มเลือกวิดีโอจากเครื่องแทน'
  if (n === 'NotReadableError' || n === 'AbortError') return 'กล้องถูกแอปอื่นใช้อยู่ ปิดแอปนั้นแล้วลองใหม่'
  return 'เปิดกล้องไม่ได้ ใช้ปุ่มเลือกวิดีโอจากเครื่องแทน'
}
export const clock = (sec: number): string => `${Math.floor(sec / 60)}:${String(Math.floor(sec % 60)).padStart(2, '0')}`

// ---------- เลือกจากเครื่อง ----------
export const PICK_MAX_SEC = 180
/** ไฟล์ที่เลือกใช้ไม่ได้แน่นอน ลองซ้ำก็ไม่ผ่าน */
export class BadVideo extends Error {}
const TYPES = ['video/mp4', 'video/webm', 'video/quicktime']
/** ย่อคลิปที่เลือกจากเครื่องให้ส่งได้ ; ย่อไม่ได้แต่ไฟล์ไม่ใหญ่ = ส่งไฟล์เดิม ; ไม่สำเร็จ = throw Error ข้อความไทย */
export async function prepareVideo(file: Blob, onProgress: (ratio: number) => void, signal: AbortSignal): Promise<{ blob: Blob; sec: number }> {
  if (file.type && !file.type.startsWith('video/')) throw new BadVideo('ไฟล์นี้ไม่ใช่วิดีโอ เลือกใหม่')
  let why = ''
  try {
    const { videoToMp4 } = await import('@/lib/videoToMp4')
    const r = await videoToMp4(file, { bits: VIDEO_BITS, maxSec: PICK_MAX_SEC, maxBytes: VIDEO_MAX_BYTES, onProgress, signal })
    if (r.blob.size <= VIDEO_MAX_BYTES) return r
  } catch (e) {
    if (signal.aborted) throw cut()
    why = (e as { why?: string }).why ?? ''
  }
  if (why === 'too-long') throw new BadVideo(`คลิปยาวเกิน ${PICK_MAX_SEC / 60} นาที เลือกคลิปที่สั้นกว่านี้`)
  if (file.size <= VIDEO_MAX_BYTES && TYPES.includes(file.type.split(';')[0])) return { blob: file, sec: 0 }
  if (why === 'unreadable' || why === 'no-video') throw new BadVideo('เปิดไฟล์นี้ไม่ได้ เลือกไฟล์วิดีโอ mp4 หรือ mov')
  throw new Error('เครื่องนี้ย่อวิดีโอไม่ได้ และไฟล์ใหญ่เกิน 48 MB ใช้ปุ่มถ่ายวิดีโอในหน้านี้แทน')
}
