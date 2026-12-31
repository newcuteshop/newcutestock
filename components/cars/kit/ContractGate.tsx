'use client'
// ด่านข้อมูลสัญญา: ขาดข้อมูลที่ระบุตัวคู่สัญญา รถ หรือสถานที่ = ส่งและเซ็นไม่ได้ (ใช้ทั้งส่งลิงก์และเซ็นที่ร้าน)
// ผู้จัดการติ๊กยอมให้ขาดได้ (เช่น ลูกค้าต่างชาติไม่มีที่อยู่) ; รายการที่ขาดเปลี่ยน = ต้องติ๊กใหม่
import { useRef, useState } from 'react'
import { Loader2, RefreshCw } from 'lucide-react'
import { SwitchRow } from '@/components/wedding/booking-form/fields'
import { ICON_SM } from '@/components/theme/icons'
import type { Rental } from '@/lib/cars'
import { mustGaps, type ContractGap } from '@/lib/carsContract'
import { carRpc } from '@/lib/carsRpc'
import { DialogMessage } from './CarDialog'
import GapFix from './GapFix'

export function useContractGate(gaps: readonly ContractGap[], manager: boolean) {
  const [allowed, setAllowed] = useState('')
  const must = mustGaps(gaps), list = must.map(g => g.text).join(' · '), pass = manager && allowed === list
  return {
    gaps, must, manager, pass, setPass: (on: boolean) => setAllowed(on ? list : ''),
    /** '' = ส่งหรือเซ็นได้ */
    wrong: must.length > 0 && !pass ? `เติมข้อมูลในสัญญาให้ครบก่อน: ${list}` : '',
  }
}

export default function ContractGate({ gate: g, carId, rentalId, disabled, driver, onCustomer, onAsk, onFresh }: {
  gate: ReturnType<typeof useContractGate>; carId: string; rentalId: string; disabled?: boolean
  driver?: boolean       // คนส่งรถแก้ใบเช่าไม่ได้
  onCustomer?(): void
  onAsk?(): void         // ส่งลิงก์ให้ลูกค้ากรอกเอง
  onFresh(r: Rental): void // ร้านเติมจากอีกเครื่องแล้ว: กดอ่านใหม่ตรงนี้ได้ ไม่ต้องออกจากหน้า
}) {
  const [check, setCheck] = useState<{ busy?: boolean; text: string }>({ text: '' })
  const lock = useRef(false)
  async function recheck() {
    if (lock.current) return
    lock.current = true
    setCheck({ busy: true, text: '' })
    const res = await carRpc<Rental>('car_booking', { p_id: rentalId })
    lock.current = false
    setCheck({ text: res.ok ? 'อ่านข้อมูลล่าสุดแล้ว ยังขาดตามรายการด้านบน' : res.error })
    if (res.ok) onFresh(res.data)
  }
  if (g.gaps.length === 0) return null
  const rest = g.gaps.filter(x => !x.must), fix = { carId, rentalId, manager: g.manager, driver, disabled, onCustomer, onAsk }
  return (
    <div className="space-y-4">
      {g.must.length > 0 && (
        <div className="space-y-2">
          <DialogMessage tone={g.pass ? 'warn' : 'err'} text={g.pass ? `ผู้จัดการให้ใช้ทั้งที่ยังขาด ${g.must.length} อย่าง สัญญาจะพิมพ์ตามข้อมูลที่มีตอนนี้` : `ต้องเติมหรือแก้ ${g.must.length} อย่างนี้ก่อน สัญญาจึงจะถูกต้อง`} />
          <GapFix gaps={g.must} {...fix} />
          {g.wrong && <button type="button" className="btn-ghost px-3" disabled={disabled || check.busy} onClick={() => void recheck()}>{check.busy ? <Loader2 {...ICON_SM} className="animate-spin" /> : <RefreshCw {...ICON_SM} />}เติมแล้ว ตรวจอีกครั้ง</button>}
          {g.wrong && check.text && <p className="text-sm text-gray-600" aria-live="polite">{check.text}</p>}
          {g.manager && <SwitchRow checked={g.pass} onChange={g.setPass} disabled={disabled} label="ใช้สัญญานี้ทั้งที่ยังไม่ครบ" sub="เฉพาะผู้จัดการ ใช้เมื่อหาข้อมูลไม่ได้จริงๆ" />}
        </div>
      )}
      {rest.length > 0 && (
        <div className="space-y-2">
          <DialogMessage tone="warn" text={`ควรเติมอีก ${rest.length} อย่าง แต่ไม่บังคับ`} />
          <GapFix gaps={rest} {...fix} done={g.must.map(x => x.where)} />
        </div>
      )}
    </div>
  )
}
