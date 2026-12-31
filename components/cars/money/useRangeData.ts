'use client'
// โหลดข้อมูลตามช่วงวันของหน้าการเงิน/รายงาน: คำตอบที่มาช้าถูกทิ้ง · ระหว่างโหลดยังเห็นของเดิม · จำช่วงไว้ในลิงก์
import { useCallback, useEffect, useRef, useState } from 'react'
import type { CarResult } from '@/lib/carsRpc'
import { bangkokTodayKey } from '@/lib/format'
import { setPageUrl } from '@/components/cars/kit/useBackLayer'
import type { DayRange } from './moneySum'

export interface RangeFirst<T> { from: string; to: string; at: number; data: T | null; error: string }

/** เปลี่ยนค่าในลิงก์ของหน้านี้ ค่าอื่นคงไว้ ; '' = เอาออก */
export function setQuery(p: Record<string, string>): void {
  const q = new URLSearchParams(window.location.search)
  for (const [k, v] of Object.entries(p)) { if (v) q.set(k, v); else q.delete(k) }
  const s = q.toString()
  setPageUrl(window.location.pathname + (s && `?${s}`))
}

/** get ต้องอยู่นอก component (ไม่งั้นสร้างฟังก์ชันใหม่ทุกครั้งที่วาด) ; read = ช่วงที่ลิงก์ขอ (กติกาเดียวกับเซิร์ฟเวอร์) */
export function useRangeData<T>(get: (from: string, to: string) => Promise<CarResult<T>>, first: RangeFirst<T>, read: (q: Record<string, string>) => DayRange) {
  const [want, setWant] = useState({ from: first.from, to: first.to })
  const [view, setView] = useState<{ from: string; to: string; at: number; data: T } | null>(first.data === null ? null : { from: first.from, to: first.to, at: first.at, data: first.data })
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState(first.error)
  const seq = useRef(0)
  const load = useCallback(async (from: string, to: string) => {
    const me = ++seq.current
    setWant({ from, to })
    setLoading(true)
    setError('')
    setQuery(from === to ? { day: from, from: '', to: '' } : { day: '', from, to })
    const res = await get(from, to)
    if (me !== seq.current) return
    setLoading(false)
    if (res.ok) setView({ from, to, at: Date.now(), data: res.data })
    else setError(res.error)
  }, [get])
  // ย้อนกลับมาจากหน้าอื่น: Next เปิดหน้านี้ด้วยข้อมูลชุดแรก แต่ลิงก์ยังเป็นช่วงที่ดูค้างไว้ → โหลดช่วงนั้น
  const opened = useRef(false), reader = useRef(read)
  reader.current = read
  useEffect(() => {
    if (opened.current) return
    opened.current = true
    const r = reader.current(Object.fromEntries(new URLSearchParams(window.location.search)))
    if (r.from !== first.from || r.to !== first.to) void load(r.from, r.to)
  }, [first, load])
  return { want, view, loading, error, load }
}

/** "วันนี้" ที่เลื่อนตามเมื่อเปิดหน้าค้างข้ามเที่ยงคืน */
export function useToday(first: string): string {
  const [today, setToday] = useState(first)
  useEffect(() => {
    const check = () => { if (document.visibilityState === 'visible') setToday(bangkokTodayKey()) }
    document.addEventListener('visibilitychange', check)
    return () => document.removeEventListener('visibilitychange', check)
  }, [])
  return today
}
