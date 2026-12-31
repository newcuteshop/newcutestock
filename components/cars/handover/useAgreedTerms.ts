'use client'
// ส่งรถ: เกณฑ์แบตที่ต้องคืนและค่าซ่อมรอยใหม่ ยึดตามสัญญาที่ลูกค้าเซ็น ไม่ใช่ค่าในตั้งค่าตอนส่งรถ (ร้านอาจแก้หลังลูกค้าเซ็นผ่านลิงก์)
import { useCallback, useEffect, useState } from 'react'
import type { DocSnap } from '@/components/cars/docs/contractData'
import type { Rental } from '@/lib/cars'
import { carRpc } from '@/lib/carsRpc'
import type { Mode } from './model'

/** ไม่มีค่า = ใช้ค่าในตั้งค่า (ยังไม่เซ็น หรือสัญญาฉบับนั้นไม่ได้ตกลงเรื่องนี้ไว้) */
export interface AgreedTerms { min?: number; fee?: number }
export function useAgreedTerms(mode: Mode, r: Pick<Rental, 'contract_ok' | 'contracts'>) {
  const id = mode === 'out' && r.contract_ok ? r.contracts[0]?.id ?? '' : ''
  const [got, setGot] = useState<{ id: string } & AgreedTerms>({ id: '' })
  const [failed, setFailed] = useState('')
  /** ok = false คืออ่านสัญญาไม่ได้ */
  const read = useCallback(async (): Promise<({ ok: true } & AgreedTerms) | { ok: false; error: string }> => {
    if (!id) return { ok: true }
    if (got.id === id) return { ok: true, min: got.min, fee: got.fee }
    const res = await carRpc<{ snap?: DocSnap } | null>('car_contract', { p_contract: id })
    if (!res.ok) { setFailed(id); return { ok: false, error: res.error } }
    const t = res.data?.snap?.terms
    const now: AgreedTerms = { ...(typeof t?.energy_min === 'number' ? { min: t.energy_min } : {}), ...(typeof t?.scratch_fee === 'number' && t.scratch_fee > 0 ? { fee: t.scratch_fee } : {}) }
    setGot({ id, ...now }) // จอต้องตรงกับที่ใช้บันทึกเสมอ
    return { ok: true, ...now }
  }, [id, got])
  useEffect(() => {
    void read()
  }, [read])
  const mine = got.id === id
  return { min: mine ? got.min : undefined, fee: mine ? got.fee : undefined, ready: !id || mine || failed === id, read } // ready = false : กำลังอ่านสัญญา ข้อความที่ลูกค้าจะเซ็นยังไม่นิ่ง
}
