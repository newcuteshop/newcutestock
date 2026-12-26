'use client'
// โหลดรูปของเอกสารเป็น data URL ก่อนวาด (ลิงก์ตรงๆ ทำให้รูปหายตอนแปลงเป็น PNG และลิงก์ชั่วคราวหมดอายุตอนพิมพ์)
import { useEffect, useState } from 'react'
import { carFileUrls } from '@/lib/carsFiles'
import { carPublicUrl } from '@/lib/carsServer'
import { imageUrlToDataUrl } from '@/lib/exportImage'

const EDGE = 900
/** ใบตรวจรถมีได้ 40 รูป: ย่อก่อนวาด มือถือไม่ค้าง */
async function shrink(src: string): Promise<string | null> {
  const img = new Image()
  img.src = src
  try { await img.decode() } catch { return null }
  const k = Math.min(1, EDGE / Math.max(img.naturalWidth, img.naturalHeight, 1))
  const c = document.createElement('canvas')
  c.width = Math.max(1, Math.round(img.naturalWidth * k))
  c.height = Math.max(1, Math.round(img.naturalHeight * k))
  c.getContext('2d')?.drawImage(img, 0, 0, c.width, c.height)
  return c.toDataURL('image/jpeg', 0.75)
}

/** pub = รูปในถังสาธารณะ (โลโก้ รูปรถ) ; files = รูปส่วนตัว (รูปรับ-คืนรถ) ; src[path] = null คือโหลดไม่ได้ */
export function useDocImages(pub: readonly string[], files: readonly string[] = []) {
  const [src, setSrc] = useState<Record<string, string | null>>({})
  const [round, setRound] = useState(0)
  const pubKey = pub.filter(Boolean).join('|'), fileKey = files.join('|')
  useEffect(() => {
    let alive = true
    const open = pubKey.split('|').filter(Boolean), own = fileKey.split('|').filter(Boolean)
    void (async () => {
      const urls = await carFileUrls(own)
      const queue = [...open, ...own]
      const work = async () => {
        for (let p = queue.shift(); p && alive; p = queue.shift()) {
          const path = p
          const raw = await imageUrlToDataUrl(open.includes(path) ? carPublicUrl(path) : urls[path], 5 * 1024 * 1024)
          // โลโก้ไม่ย่อ: พื้นใสกลายเป็นสีดำถ้าแปลงเป็น JPEG
          const out = raw && !path.startsWith('logo/') ? await shrink(raw) : raw
          if (alive) setSrc(v => ({ ...v, [path]: out }))
        }
      }
      await Promise.all([work(), work(), work(), work()])
    })()
    return () => { alive = false }
  }, [pubKey, fileKey, round])
  const need = [...pub.filter(Boolean), ...files]
  const failed = need.filter(p => src[p] === null).length
  return {
    src, failed, total: need.length, done: need.filter(p => src[p] !== undefined).length,
    ready: need.every(p => src[p] !== undefined),
    retry() { setSrc(v => Object.fromEntries(Object.entries(v).filter(([, x]) => x !== null))); setRound(n => n + 1) },
  }
}
