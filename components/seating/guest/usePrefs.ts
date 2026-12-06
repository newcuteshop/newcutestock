'use client'
// ===== ร้านผังงานแต่ง: ค่าที่แขกเลือกเอง (ภาษา ไทย/อังกฤษ + ขนาดตัวอักษร A/A+) เก็บใน localStorage 'seat-pref' =====
// - ภาษาอังกฤษใช้ได้เฉพาะงานที่เปิด en (enAllowed=false → ไทยเสมอ แต่ไม่ลบค่าที่เลือกไว้)
// - A+ = ขนาดตัวอักษรรากของหน้า 118% (ทุกอย่างที่ใช้ rem ขยายตาม) ; ออกจากหน้า → คืนค่าเดิม
// - เรนเดอร์แรก (ทั้งเซิร์ฟเวอร์และเบราว์เซอร์) = ไทย/ปกติ แล้วค่อยอ่านค่าที่เก็บไว้ (กัน hydration ไม่ตรง)
import { useCallback, useEffect, useState } from 'react'
import type { GuestLang } from './i18n'

const KEY = 'seat-pref'

export type TextSize = 'normal' | 'large'

function read(): { lang: GuestLang; size: TextSize } {
  try {
    const o = JSON.parse(window.localStorage.getItem(KEY) ?? '{}') as { lang?: unknown; size?: unknown }
    return { lang: o.lang === 'en' ? 'en' : 'th', size: o.size === 'large' ? 'large' : 'normal' }
  } catch {
    return { lang: 'th', size: 'normal' }
  }
}

function write(v: { lang: GuestLang; size: TextSize }) {
  try {
    window.localStorage.setItem(KEY, JSON.stringify(v))
  } catch {
    // โหมดส่วนตัว / พื้นที่เต็ม — ใช้ได้เฉพาะรอบนี้
  }
}

export default function usePrefs(enAllowed: boolean) {
  const [pref, setPref] = useState<{ lang: GuestLang; size: TextSize }>({ lang: 'th', size: 'normal' })

  useEffect(() => {
    setPref(read())
  }, [])

  useEffect(() => {
    const root = document.documentElement
    const before = root.style.fontSize
    root.style.fontSize = pref.size === 'large' ? '118%' : ''
    return () => {
      root.style.fontSize = before
    }
  }, [pref.size])

  const lang: GuestLang = enAllowed && pref.lang === 'en' ? 'en' : 'th'

  const setLang = useCallback((l: GuestLang) => {
    setPref(p => {
      const next = { ...p, lang: l }
      write(next)
      return next
    })
  }, [])

  const setSize = useCallback((s: TextSize) => {
    setPref(p => {
      const next = { ...p, size: s }
      write(next)
      return next
    })
  }, [])

  return { lang, size: pref.size, setLang, setSize }
}
