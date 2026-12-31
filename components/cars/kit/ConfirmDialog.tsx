'use client'
// กล่องยืนยันของร้านเช่ารถ = ตัวกลางของแอป + ปัดย้อนกลับบนมือถือแล้วปิดกล่อง ไม่หลุดออกจากหน้า
import type { ComponentProps } from 'react'
import Base from '@/components/integrations/ConfirmDialog'
import { useBackLayer } from './useBackLayer'

export default function ConfirmDialog(p: ComponentProps<typeof Base>) {
  useBackLayer(p.open, () => { if (!p.busy) p.onCancel() }, true)
  return <Base {...p} />
}
