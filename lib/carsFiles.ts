// ===== ร้านเช่ารถ: ย่อ อัปโหลด เปิดดู และลบรูป (เบราว์เซอร์เท่านั้น) =====
// car-files (ส่วนตัว): cust/<ลูกค้า>/ รูปบัตร · rent/<ใบเช่า>/ รูปรับ-คืนรถ · pay/<ใบเช่า>/ สลิป · exp/<รายจ่าย>/ บิล — เปิดด้วยลิงก์ชั่วคราว
// car-public: cars/<รถ>/ รูปรถ · logo/<uuid>/ โลโก้ (อัปโหลดได้เฉพาะผู้จัดการ) — ลิงก์จาก carPublicUrl ใน lib/carsServer.ts
import { createClient } from '@/lib/supabase/client'
import { compressImage, newUuid, storageThaiError } from '@/lib/products'
import { CAR_FILES_BUCKET, CAR_PUBLIC_BUCKET } from '@/lib/cars'

export type CarFileFolder = 'cust' | 'rent' | 'pay' | 'exp' | 'cars' | 'logo'
// รูปรับ-คืนรถมีเยอะ (10+ รูปต่อครั้ง) จึงย่อมากกว่ารูปอื่น — ยังเห็นรอยขีดข่วนชัด
const SIZE: Readonly<Record<CarFileFolder, { edge: number; quality: number }>> = {
  cust: { edge: 1400, quality: 0.7 }, rent: { edge: 1280, quality: 0.62 }, pay: { edge: 1280, quality: 0.65 },
  exp: { edge: 1280, quality: 0.65 }, cars: { edge: 1600, quality: 0.8 }, logo: { edge: 800, quality: 0.9 },
}

/** สัญญาณอ่อนแล้วคำขอค้าง: รอไม่เกินเท่านี้ แล้วให้กดส่งใหม่ (path สุ่มทุกครั้ง ส่งซ้ำไม่ทับกัน) */
export const UPLOAD_LIMIT_MS = 60_000
/** ย่อแล้วอัปโหลด → path ที่เก็บลงฐานข้อมูล ; ไม่สำเร็จ = throw Error ข้อความไทยพร้อมแสดง */
export async function uploadCarFile(folder: CarFileFolder, ownerId: string, file: Blob): Promise<string> {
  const img = await compressImage(file, SIZE[folder])
  const path = `${folder}/${ownerId.toLowerCase()}/${newUuid()}.${img.ext}`
  const bucket = folder === 'cars' || folder === 'logo' ? CAR_PUBLIC_BUCKET : CAR_FILES_BUCKET
  let error: unknown, slow = false, timer: ReturnType<typeof setTimeout> | undefined
  const late = new Promise<'late'>(done => { timer = setTimeout(() => done('late'), UPLOAD_LIMIT_MS) })
  try {
    const res = await Promise.race([createClient().storage.from(bucket).upload(path, img.blob, { contentType: img.contentType, cacheControl: '31536000', upsert: false }), late])
    if (res === 'late') slow = true
    else error = res.error
  } catch (e) {
    error = e
  } finally {
    clearTimeout(timer)
  }
  if (slow) throw new Error('สัญญาณอ่อน รูปยังส่งไม่ถึงร้าน กดส่งอีกครั้ง')
  if (error) throw new Error(storageThaiError(error))
  return path
}

const TTL_S = 3600
const cache = new Map<string, { url: string; until: number }>()
/** ลิงก์ชั่วคราวของรูปส่วนตัวหลายรูปในคำขอเดียว (จำไว้ใช้ซ้ำ 50 นาที) ; รูปที่เปิดไม่ได้ไม่มีคีย์ในผลลัพธ์ */
export async function carFileUrls(paths: readonly string[]): Promise<Record<string, string>> {
  const now = Date.now()
  const need = Array.from(new Set(paths)).filter(p => p && !((cache.get(p)?.until ?? 0) > now))
  if (need.length > 0) {
    try {
      const { data } = await createClient().storage.from(CAR_FILES_BUCKET).createSignedUrls(need, TTL_S)
      for (const x of data ?? []) if (x.path && x.signedUrl && !x.error) cache.set(x.path, { url: x.signedUrl, until: now + (TTL_S - 600) * 1000 })
    } catch { /* เน็ตหลุด: หน้าจอแสดงช่องรูปว่าง กดโหลดใหม่ได้ */ }
  }
  const out: Record<string, string> = {}
  for (const p of paths) { const c = cache.get(p); if (c) out[p] = c.url }
  return out
}

/** เปิดรูปส่วนตัวที่เก็บไว้ 1 รูปเป็นไฟล์ (ใช้อ่านเลขบัตรซ้ำ) */
export async function openCarFile(path: string, signal: AbortSignal): Promise<Blob> {
  const url = (await carFileUrls([path]))[path], res = url ? await fetch(url, { signal }).catch(() => null) : null
  if (!res?.ok) throw new Error('เปิดรูปบัตรไม่ได้ เช็กอินเทอร์เน็ตแล้วกดอีกครั้ง')
  return res.blob()
}

/** ลบไฟล์ (ผู้จัดการเท่านั้น) → true = ลบครบ */
export async function removeCarFiles(bucket: 'car-files' | 'car-public', paths: readonly string[]): Promise<boolean> {
  if (paths.length === 0) return true
  try {
    const { error } = await createClient().storage.from(bucket).remove([...paths])
    for (const p of paths) cache.delete(p)
    return !error
  } catch {
    return false
  }
}
