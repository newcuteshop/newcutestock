'use client'
// อ่านลิงก์ลูกค้าของใบเช่า 1 ใบ (car_link) และคอยดูเองว่าลูกค้าเซ็นหรือขยับตำแหน่งแล้วหรือยัง
// - รอลูกค้าเซ็นหรือกรอกข้อมูล = ถามทุก 20 วินาที · อยู่ในช่วงที่แชร์ตำแหน่งได้ = ทุก 60 วินาที (ลูกค้าเพิ่งกดแชร์ก็เห็นเอง) · นอกนั้นไม่ถาม ; จอถูกซ่อน = หยุดถาม
// - ใบเช่าหรือข้อมูลลูกค้าเปลี่ยน (updated_at) = อ่านใหม่ เพราะสัญญาที่ส่งไปอาจใช้ไม่ได้แล้ว และแก้เบอร์โทร = ลูกค้าที่ใส่เบอร์ผิดจนถูกพักลองใหม่ได้
import { useCallback, useEffect, useRef, useState } from 'react'
import type { Rental } from '@/lib/cars'
import { LINK_MISSING_MSG, parseCarLink, type CarLink } from '@/lib/carsLink'
import { carRpc } from '@/lib/carsRpc'
import { isAsking, isWaiting, linkError } from './linkModel'

const WAIT_MS = 20_000
const SHARE_MS = 60_000

export interface CarLinkBox {
  link: CarLink | null                                // null = ยังไม่มีลิงก์ หรือยังอ่านไม่ได้ (ดู status)
  status: 'load' | 'ready' | 'missing' | 'error'      // missing = ยังไม่ได้รันไฟล์ฐานข้อมูล
  error: string
  signed: boolean                                     // ลูกค้าเพิ่งเซ็นจากลิงก์ แต่ใบเช่าบนจอยังเป็นชุดก่อนเซ็น
  load(): Promise<boolean>                            // false = อ่านไม่สำเร็จ (ของเดิมบนจอยังอยู่)
  put(raw: unknown): void                             // คำตอบของ car_link_make / car_link_set
}

export function useCarLink(r: Rental): CarLinkBox {
  const { id, updated_at } = r
  // of = ใบเช่าชุดที่อยู่บนจอตอนอ่าน: กันเอาสถานะเก่ามาเทียบกับใบเช่าที่เพิ่งแก้
  const [got, setGot] = useState<{ link: CarLink | null; of: string } | null>(null)
  const [error, setError] = useState('')
  const seq = useRef(0)
  const readAt = useRef(0)
  const asking = useRef(0) // รอบที่ยังไม่ได้คำตอบ (0 = ไม่มี) : เน็ตช้ากว่า 20 วินาที = รอคำตอบก่อน ไม่ถามทับ
  const stamp = useRef(updated_at)
  stamp.current = updated_at

  const load = useCallback(async () => {
    const mine = ++seq.current, of = stamp.current
    asking.current = mine
    const res = await carRpc('car_link', { p_id: id })
    if (asking.current === mine) asking.current = 0
    if (mine !== seq.current) return true // มีรอบใหม่กว่าหรือออกจากหน้าไปแล้ว
    readAt.current = Date.now()
    setError(res.ok ? '' : linkError(res.error))
    if (res.ok) setGot({ link: parseCarLink(res.data), of })
    return res.ok
  }, [id])
  const put = useCallback((raw: unknown) => {
    seq.current++
    readAt.current = Date.now()
    setError('')
    setGot({ link: parseCarLink(raw), of: stamp.current })
  }, [])

  useEffect(() => {
    void load()
    return () => { seq.current++ }
  }, [load, updated_at, r.customer.updated_at])

  const link = got?.link ?? null
  const open = !!link?.open && !link.over
  const every = isWaiting(link, r) || isAsking(link, r, Date.now()) ? WAIT_MS : open && link?.ready && link.can_share ? SHARE_MS : 0
  useEffect(() => {
    if (!open) return
    const seen = () => document.visibilityState === 'visible' && !asking.current
    const back = () => { if (seen() && Date.now() - readAt.current >= WAIT_MS) void load() } // กลับมาจากแอป LINE
    const timer = every ? setInterval(() => { if (seen()) void load() }, every) : null
    document.addEventListener('visibilitychange', back)
    return () => {
      if (timer) clearInterval(timer)
      document.removeEventListener('visibilitychange', back)
    }
  }, [open, every, load])

  // อ่านรอบหลังพลาด = ใช้ของเดิมต่อ ไม่ขึ้นข้อความผิดพลาดรบกวน
  const status = got ? (link && !link.ready ? 'missing' : 'ready') : error === LINK_MISSING_MSG ? 'missing' : error ? 'error' : 'load'
  return { link, status, error, signed: link?.state === 'signed' && !r.contract_ok && got?.of === updated_at, load, put }
}
