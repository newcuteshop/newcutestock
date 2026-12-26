'use client'
// โหลดข้อมูลตามช่วงวันของหน้าการเงิน/รายงาน: คำตอบที่มาช้าถูกทิ้ง · ระหว่างโหลดยังเห็นของเดิม · จำช่วงไว้ในลิงก์
import { useCallback, useEffect, useRef, useState } from 'react'
import type { CarResult } from '@/lib/carsRpc'
import { bangkokTodayKey } from '@/lib/format'

export interface RangeFirst<T> { from: string; to: string; at: number; data: T | null; error: string }

/** get ต้องอยู่นอก component (ไม่งั้นสร้างฟังก์ชันใหม่ทุกครั้งที่วาด) */
export function useRangeData<T>(get: (from: string, to: string) => Promise<CarResult<T>>, first: RangeFirst<T>) {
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
    window.history.replaceState(null, '', `${window.location.pathname}?${from === to ? `day=${from}` : `from=${from}&to=${to}`}`)
    const res = await get(from, to)
    if (me !== seq.current) return
    setLoading(false)
    if (res.ok) setView({ from, to, at: Date.now(), data: res.data })
    else setError(res.error)
  }, [get])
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
