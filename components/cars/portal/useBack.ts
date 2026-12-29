'use client'
// ปุ่มย้อนกลับของมือถือ = ปิดหน้าย่อย/รูปที่เปิดอยู่ ไม่ใช่ออกจากหน้านี้
import { useEffect, useRef } from 'react'

/** หน้านี้จัดตำแหน่งเลื่อนเอง: เบราว์เซอร์จำตำแหน่งตอนเปิดหน้าย่อยผิดได้ แล้วเด้งขึ้นบนสุดตอนย้อนกลับ */
export function useOwnScroll(): void {
  useEffect(() => {
    const was = window.history.scrollRestoration
    window.history.scrollRestoration = 'manual'
    return () => { window.history.scrollRestoration = was }
  }, [])
}

const markOf = () => { try { return (window.history.state as { myCar?: string } | null)?.myCar } catch { return undefined } }

/** เรียกจากคอมโพเนนต์ที่อยู่ตลอด (open เริ่มที่ false) */
export function useBackClose(open: boolean, onClose: () => void): void {
  const close = useRef(onClose)
  close.current = onClose
  useEffect(() => {
    if (!open) return
    const mark = `${Date.now()}.${Math.random()}`
    try { window.history.pushState({ myCar: mark }, '') } catch { return }
    const onPop = () => { if (markOf() !== mark) close.current() }
    window.addEventListener('popstate', onPop)
    return () => {
      window.removeEventListener('popstate', onPop)
      if (markOf() === mark) window.history.back()
    }
  }, [open])
}
