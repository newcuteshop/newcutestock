'use client'
// ===== ร้านผังงานแต่ง: จำข้อมูลล่าสุดของหน้าแขกไว้ในเครื่อง (localStorage 'seat:<slug>') สำหรับตอนสัญญาณอ่อน =====
// - เก็บ: ข้อมูลงานล่าสุด (ไม่เกิน 60 KB) + ผลโต๊ะล่าสุดของแขก (ไม่มีโทเคน/รหัสใดๆ) + เวลาที่ได้มา
// - ใช้เฉพาะตอนเน็ตล้มเหลวเท่านั้น (ปกติหน้าใช้ข้อมูลสดจากเซิร์ฟเวอร์เสมอ)
// - งานไม่อยู่ในสถานะเปิด (ร่าง/จบแล้ว/ไม่พบ) → ลบทิ้ง
import { useCallback } from 'react'
import type { SeatPublicEvent } from '@/lib/seating'
import { parsePubEvent, type GuestResult } from './parse'

const MAX_EVENT_CHARS = 60 * 1024

export interface GuestCacheData {
  event: SeatPublicEvent | null
  eventAt: number | null
  result: GuestResult | null
  resultAt: number | null
}

function keyOf(slug: string) {
  return `seat:${slug}`
}

function readRaw(slug: string): Partial<GuestCacheData> {
  try {
    const raw = window.localStorage.getItem(keyOf(slug))
    if (!raw) return {}
    const o = JSON.parse(raw) as Record<string, unknown>
    return o && typeof o === 'object' ? (o as Partial<GuestCacheData>) : {}
  } catch {
    return {}
  }
}

function writeRaw(slug: string, v: Partial<GuestCacheData>) {
  try {
    window.localStorage.setItem(keyOf(slug), JSON.stringify(v))
  } catch {
    // พื้นที่เต็ม/โหมดส่วนตัว — ไม่มีข้อมูลสำรองรอบนี้ ไม่กระทบการใช้งาน
  }
}

export default function useGuestCache(slug: string) {
  const load = useCallback((): GuestCacheData => {
    const o = readRaw(slug)
    const ev = o.event ? parsePubEvent(o.event) : null
    return {
      event: ev && ev.state === 'ok' ? ev : null,
      eventAt: typeof o.eventAt === 'number' ? o.eventAt : null,
      result: o.result && typeof o.result === 'object' && typeof o.result.name === 'string' ? o.result : null,
      resultAt: typeof o.resultAt === 'number' ? o.resultAt : null,
    }
  }, [slug])

  const saveEvent = useCallback((ev: SeatPublicEvent) => {
    if (ev.state !== 'ok') {
      try { window.localStorage.removeItem(keyOf(slug)) } catch { /* ไม่มีอะไรให้ลบ */ }
      return
    }
    const text = JSON.stringify(ev)
    const cur = readRaw(slug)
    if (text.length > MAX_EVENT_CHARS) {
      writeRaw(slug, { result: cur.result ?? null, resultAt: cur.resultAt ?? null })
      return
    }
    writeRaw(slug, { ...cur, event: ev, eventAt: Date.now() })
  }, [slug])

  const saveResult = useCallback((r: GuestResult | null) => {
    const cur = readRaw(slug)
    // เก็บเฉพาะช่องที่หน้าจอใช้ (ผลจากฐานข้อมูลไม่มีโทเคนอยู่แล้ว)
    const clean: GuestResult | null = r
      ? { name: r.name, nickname: r.nickname, side: r.side, group: r.group, size: r.size, table: r.table, tablemates: r.tablemates, checked_in: r.checked_in }
      : null
    writeRaw(slug, { ...cur, result: clean, resultAt: clean ? Date.now() : null })
  }, [slug])

  return { load, saveEvent, saveResult }
}
