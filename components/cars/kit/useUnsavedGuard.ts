'use client'
// กันข้อมูลที่ยังไม่บันทึกหาย: ปิด/รีเฟรชแท็บ = เบราว์เซอร์ถาม · กดลิงก์ในแอป = หยุดไว้ แล้วให้หน้าถามเอง
import { useCallback, useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { dropPage, useBackLayer } from './useBackLayer'

/** backTo = กันปุ่มย้อนกลับของมือถือด้วย (งานที่ออกแล้วหายจริง) ยืนยันออก = ไปหน้านี้ */
export function useUnsavedGuard(dirty: boolean, backTo = ''): { leaveTo: string | null; stay(): void; leave(): void } {
  const router = useRouter()
  const [leaveTo, setLeaveTo] = useState<string | null>(null)
  useEffect(() => {
    if (!dirty) return
    const onBeforeUnload = (e: BeforeUnloadEvent) => { e.preventDefault(); e.returnValue = '' }
    // capture: true = ทำงานก่อน next/link
    const onClick = (e: MouseEvent) => {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return
      const t = e.target as Element | null
      const a = t && typeof t.closest === 'function' ? (t.closest('a[href]') as HTMLAnchorElement | null) : null
      if (!a || a.hasAttribute('download') || (a.target && a.target !== '_self')) return
      let url: URL
      try { url = new URL(a.href, window.location.href) } catch { return }
      if (url.origin !== window.location.origin || url.pathname === window.location.pathname) return
      e.preventDefault()
      e.stopPropagation()
      setLeaveTo(url.pathname + url.search + url.hash)
    }
    window.addEventListener('beforeunload', onBeforeUnload)
    document.addEventListener('click', onClick, true)
    return () => {
      window.removeEventListener('beforeunload', onBeforeUnload)
      document.removeEventListener('click', onClick, true)
    }
  }, [dirty])
  useBackLayer(dirty && backTo !== '', () => setLeaveTo(backTo))
  useEffect(() => { if (!dirty) setLeaveTo(null) }, [dirty]) // ส่งหรือบันทึกเสร็จระหว่างที่ถามอยู่ = ไม่มีอะไรหายแล้ว
  const stay = useCallback(() => setLeaveTo(null), [])
  const leave = useCallback(() => { if (leaveTo) { setLeaveTo(null); dropPage(() => (leaveTo === backTo ? router.replace(leaveTo) : router.push(leaveTo))) } }, [leaveTo, backTo, router])
  return { leaveTo, stay, leave }
}
