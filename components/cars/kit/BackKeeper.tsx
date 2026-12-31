'use client'
// อยู่ใน layout ของร้านเช่ารถตลอด: ป็อปอัปปิดไปแล้ว ปัดย้อนกลับครั้งเดียวต้องออกจากหน้าได้เลย
import { useEffect } from 'react'
import { usePathname } from 'next/navigation'
import { syncPage, useBackLayer } from './useBackLayer'

export default function BackKeeper() {
  usePathname() // เปลี่ยนหน้าแล้ววาดใหม่ (layout เองไม่วาดใหม่)
  useBackLayer(false, () => {})
  useEffect(syncPage)
  return null
}
