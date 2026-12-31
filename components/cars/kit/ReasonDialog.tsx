'use client'
// ป็อปอัปใส่เหตุผลของร้านเช่ารถ = ตัวเดียวกับร้านเช่าชุด + ปัดย้อนกลับบนมือถือแล้วปิดป็อปอัป ไม่หลุดออกจากหน้า
import { useRef, type ComponentProps } from 'react'
import Base from '@/components/rental/booking/ReasonDialog'
import { useBackLayer } from './useBackLayer'

export default function ReasonDialog(p: ComponentProps<typeof Base>) {
  const busy = useRef(false)
  useBackLayer(true, () => { if (!busy.current) p.onClose() }, true)
  const submit: typeof p.onSubmit = async reason => {
    busy.current = true
    try { return await p.onSubmit(reason) } finally { busy.current = false }
  }
  return <Base {...p} onSubmit={submit} />
}
