'use client'
// ===== แท็บ "วางแผนงาน" › รูปสลิป/ใบเสร็จ: ลิงก์ชั่วคราวที่ขอใหม่ให้เองก่อนหมดอายุ =====
// ลิงก์อายุ 10 นาที (PLAN_SIGNED_URL_TTL_SEC) — ขอใหม่ทุก 8 นาที (PLAN_SIGNED_URL_REFRESH_MS) ตราบที่หน้าต่างเปิดอยู่
// - ระหว่างรอลิงก์ใหม่ = ใช้ลิงก์เดิมต่อ (รูปที่เปิดอยู่ไม่หาย แม้หน้าจอเรนเดอร์ใหม่จากรอบโหลดอัตโนมัติ)
// - รอบใหม่ขอไม่สำเร็จแต่ลิงก์เดิมยังไม่หมดอายุ = ใช้ลิงก์เดิมต่อ แล้วลองใหม่ใน 30 วินาที
// - แจ้ง "เปิดรูปไม่ได้" เฉพาะเมื่อไม่มีลิงก์ที่ใช้ได้เลย (รอบล่าสุดได้ url null และไม่มีลิงก์เดิมที่ยังไม่หมดอายุ) — ไม่ลองวนเอง
import { useEffect, useRef, useState } from 'react'
import { PLAN_SIGNED_URL_REFRESH_MS, PLAN_SIGNED_URL_TTL_SEC } from '../contract'
import type { SignedPlanProof } from '../storage'

/** ขอลิงก์รอบใหม่ไม่สำเร็จแต่ยังมีลิงก์เดิมใช้ได้ → ลองใหม่หลังจากนี้ */
export const PLAN_PROOF_RETRY_MS = 30 * 1000
const TTL_MS = PLAN_SIGNED_URL_TTL_SEC * 1000

export type PlanProofMap = Record<string, SignedPlanProof>

/** path ที่ไม่ซ้ำ/ไม่ว่าง เรียงตามตัวอักษร (ใช้เป็นคีย์ของชุดที่ต้องขอลิงก์) */
export function planProofPaths(paths: readonly (string | null | undefined)[]): string[] {
  return Array.from(new Set(paths.filter((p): p is string => typeof p === 'string' && p.trim() !== ''))).sort()
}

/**
 * รวมผลรอบล่าสุดกับของเดิม (เฉพาะ path ที่ขอรอบนี้):
 * ได้ลิงก์ใหม่ = ใช้ใหม่ ; รอบนี้พลาดแต่ลิงก์เดิมยังไม่หมดอายุ = ใช้เดิมต่อ ; ไม่มีลิงก์ใช้ได้ = url null (แสดงข้อผิดพลาด)
 */
export function mergeSignedProofs(prev: PlanProofMap, latest: PlanProofMap, paths: readonly string[], now: number): PlanProofMap {
  const out: PlanProofMap = {}
  for (const p of paths) {
    const n = latest[p]
    const o = prev[p]
    if (n && n.url) out[p] = n
    else if (o && o.url && now - o.at < TTL_MS) out[p] = o
    else out[p] = { url: null, at: n ? n.at : now }
  }
  return out
}

/**
 * รอบถัดไปอีกกี่ ms (null = ไม่ต้องขออีก)
 * - มีลิงก์เดิมที่ใช้แทนอยู่ (รอบล่าสุดพลาด) → ลองใหม่ใน 30 วินาที
 * - มีลิงก์ที่ได้มา → ขอใหม่ก่อนหมดอายุ (8 นาที)
 * - ไม่มีลิงก์ใช้ได้เลย → หยุด (แสดงข้อผิดพลาด — ปิดแล้วเปิดใหม่เพื่อลองอีกครั้ง)
 */
export function planProofNextDelay(latest: PlanProofMap, merged: PlanProofMap, paths: readonly string[]): number | null {
  let fresh = false
  let fallback = false
  for (const p of paths) {
    const m = merged[p]
    if (!m || !m.url) continue
    if (latest[p]?.url) fresh = true
    else fallback = true
  }
  if (fallback) return PLAN_PROOF_RETRY_MS
  if (fresh) return PLAN_SIGNED_URL_REFRESH_MS
  return null
}

/**
 * ลิงก์ชั่วคราวของรูปหลายไฟล์ — ขอครั้งแรกเมื่อชุด path เปลี่ยน แล้วขอใหม่ให้เองตามกติกาด้านบน
 * sign ต้องไม่ throw (signPlanProofs) ; ถ้า throw = นับเป็นขอไม่สำเร็จทุกไฟล์
 * loading = ยังไม่ได้ผลรอบแรกของชุด path ปัจจุบัน
 */
export function useSignedPlanProofs(
  sign: (paths: string[]) => Promise<PlanProofMap>,
  paths: readonly (string | null | undefined)[],
): { proofs: PlanProofMap; loading: boolean } {
  const list = planProofPaths(paths)
  const key = list.join('\n')
  const [proofs, setProofs] = useState<PlanProofMap>({})
  const [loadedKey, setLoadedKey] = useState<string | null>(null)
  const signRef = useRef(sign)
  signRef.current = sign
  const proofsRef = useRef<PlanProofMap>({})

  useEffect(() => {
    const want = key ? key.split('\n') : []
    if (want.length === 0) {
      proofsRef.current = {}
      setProofs({})
      setLoadedKey('')
      return
    }
    let alive = true
    let timer: number | null = null
    const round = () => {
      timer = null
      let p: Promise<PlanProofMap>
      try {
        p = signRef.current(want)
      } catch {
        p = Promise.resolve({})
      }
      void p.catch(() => ({} as PlanProofMap)).then(latest => {
        if (!alive) return
        const merged = mergeSignedProofs(proofsRef.current, latest, want, Date.now())
        proofsRef.current = merged
        setProofs(merged)
        setLoadedKey(key)
        const delay = planProofNextDelay(latest, merged, want)
        if (delay !== null) timer = window.setTimeout(round, delay)
      })
    }
    round()
    return () => {
      alive = false
      if (timer !== null) window.clearTimeout(timer)
    }
  }, [key])

  return { proofs, loading: key !== '' && loadedKey !== key }
}
