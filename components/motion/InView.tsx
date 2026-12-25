'use client'
// กล่องที่ให้แถบกราฟข้างใน (class "grow-x" / "grow-y" / "rise-in") เริ่มวิ่งตอนเลื่อนมาเห็น
// ปกติ (ไม่มีสคริปต์/เบราว์เซอร์เก่า/ลดการเคลื่อนไหว/พิมพ์) = เห็นแถบเต็มตามจริงเสมอ
import { createElement, useEffect, useLayoutEffect, useRef, type HTMLAttributes, type ReactNode } from 'react'
import { inViewport, motionAllowed, whenSeen } from './motionCore'

const useIsoLayoutEffect = typeof window === 'undefined' ? useEffect : useLayoutEffect

export default function InView({ as = 'div', children, ...rest }: {
  as?: 'div' | 'section' | 'ul' | 'span' | 'tbody'
  children: ReactNode
} & HTMLAttributes<HTMLElement>) {
  const ref = useRef<HTMLElement>(null)
  useIsoLayoutEffect(() => {
    const el = ref.current
    if (!el || !motionAllowed() || inViewport(el) || typeof IntersectionObserver === 'undefined') return
    el.setAttribute('data-wait', '')
    const show = () => el.removeAttribute('data-wait')
    const stop = whenSeen(el, show)
    window.addEventListener('beforeprint', show)
    return () => { stop(); show(); window.removeEventListener('beforeprint', show) }
  }, [])
  return createElement(as, { ...rest, ref }, children)
}
