'use client'
// ===== ร้านผังงานแต่ง: ค่าที่แขกเลือกเอง (ขนาดตัวอักษร A/A+) เก็บใน localStorage 'seat-pref' =====
// - หน้าแขกเป็นภาษาไทยเท่านั้น (บอสสั่ง 06/12/2569) — ค่า lang ที่เคยเก็บไว้ในเครื่องแขกถูกเมิน และเขียนทับเมื่อเปลี่ยนขนาดตัวอักษร
// - A+ = ขนาดตัวอักษรรากของหน้า 118% (ทุกอย่างที่ใช้ rem ขยายตาม) ; ออกจากหน้า → คืนค่าเดิม
// - เรนเดอร์แรก (ทั้งเซิร์ฟเวอร์และเบราว์เซอร์) = ปกติ แล้วค่อยอ่านค่าที่เก็บไว้ (กัน hydration ไม่ตรง)
import { useCallback, useEffect, useState } from 'react'

const KEY = 'seat-pref'

export type TextSize = 'normal' | 'large'

function read(): TextSize {
  try {
    const o = JSON.parse(window.localStorage.getItem(KEY) ?? '{}') as { size?: unknown }
    return o.size === 'large' ? 'large' : 'normal'
  } catch {
    return 'normal'
  }
}

function write(size: TextSize) {
  try {
    window.localStorage.setItem(KEY, JSON.stringify({ size }))
  } catch {
    // โหมดส่วนตัว / พื้นที่เต็ม — ใช้ได้เฉพาะรอบนี้
  }
}

export default function usePrefs() {
  const [size, setSizeState] = useState<TextSize>('normal')

  useEffect(() => {
    setSizeState(read())
  }, [])

  useEffect(() => {
    const root = document.documentElement
    const before = root.style.fontSize
    root.style.fontSize = size === 'large' ? '118%' : ''
    return () => {
      root.style.fontSize = before
    }
  }, [size])

  const setSize = useCallback((s: TextSize) => {
    setSizeState(s)
    write(s)
  }, [])

  return { size, setSize }
}
