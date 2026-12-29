'use client'
// ส่งรถไฟฟ้า: เกณฑ์แบตที่ต้องคืนยึดตามสัญญาที่ลูกค้าเซ็น ไม่ใช่ค่าในตั้งค่าตอนส่งรถ (ร้านอาจแก้หลังลูกค้าเซ็นผ่านลิงก์)
import { useCallback, useEffect, useState } from 'react'
import type { DocSnap } from '@/components/cars/docs/contractData'
import type { Car, Rental } from '@/lib/cars'
import { carRpc } from '@/lib/carsRpc'
import type { Mode } from './model'

export function useAgreedEnergy(mode: Mode, r: Pick<Rental, 'contract_ok' | 'contracts'>, car: Pick<Car, 'fuel'>) {
  const id = mode === 'out' && car.fuel === 'ev' && r.contract_ok ? r.contracts[0]?.id ?? '' : ''
  const [got, setGot] = useState<{ id: string; min?: number }>({ id: '' })
  /** ok = false คืออ่านสัญญาไม่ได้ ; ไม่มี min = ใช้ค่าในตั้งค่า (ยังไม่เซ็น หรือสัญญาเก่าที่ไม่ได้เก็บเกณฑ์ไว้) */
  const read = useCallback(async (): Promise<{ ok: true; min?: number } | { ok: false; error: string }> => {
    if (!id) return { ok: true }
    if (got.id === id) return { ok: true, min: got.min }
    const res = await carRpc<{ snap?: DocSnap } | null>('car_contract', { p_contract: id })
    if (!res.ok) return { ok: false, error: res.error }
    const min = res.data?.snap?.terms?.energy_min
    return { ok: true, ...(typeof min === 'number' ? { min } : {}) }
  }, [id, got])
  useEffect(() => {
    if (!id || got.id === id) return
    let alive = true
    void read().then(x => { if (alive && x.ok) setGot({ id, min: x.min }) })
    return () => { alive = false }
  }, [id, got, read])
  return { min: got.id === id ? got.min : undefined, read }
}
