'use client'
// โครงป็อปอัปของร้านเช่ารถ = ตัวเดียวกับร้านเช่าชุด (หัว/เนื้อหาเลื่อน/ท้ายอยู่กับที่ เว้นขอบล่าง iPhone Esc ปิด ล็อกตอน busy)
// + ปัดย้อนกลับบนมือถือ = ปิดป็อปอัปบนสุด ไม่หลุดออกจากหน้า
import type { ComponentProps } from 'react'
import DialogShell from '@/components/rental/booking/DialogShell'
import { useBackLayer } from './useBackLayer'

export { DialogMessage } from '@/components/rental/booking/DialogShell'
export default function CarDialog(p: ComponentProps<typeof DialogShell>) {
  useBackLayer(true, () => { if (!p.busy) p.onClose() }, true)
  return <DialogShell {...p} />
}
