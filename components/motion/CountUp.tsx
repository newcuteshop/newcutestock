'use client'
// ตัวเลขวิ่งจาก 0 ขึ้นไปหาค่าจริง (ค่าเปลี่ยน = วิ่งจากค่าเดิมไปค่าใหม่) — ใช้กับตัวเลขสรุป/รายงาน
//   <CountUp text={baht(total)} />
// - ข้อความจริงอยู่ในหน้าเสมอ (มาจากเซิร์ฟเวอร์) การวิ่งแค่เปลี่ยนตัวอักษรชั่วคราว แล้วคืนข้อความเดิมทุกตัวอักษร
// - อยู่นอกจอ: รอจนเลื่อนมาเห็นค่อยวิ่ง (ระหว่างรอเป็นตัวเลขจริง)
// - ไม่วิ่งเมื่อ: เครื่องตั้ง "ลดการเคลื่อนไหว", แท็บถูกซ่อน, กำลังพิมพ์, ข้อความไม่ใช่ตัวเลขชุดเดียว
// - ห้ามใช้ในเอกสาร/ใบเสร็จ/รูปที่บันทึกออก และในช่องที่ประกาศให้โปรแกรมอ่านหน้าจอ (aria-live)
import { useEffect, useLayoutEffect, useRef } from 'react'
import { countTextAt, easeOut, parseCountText } from '@/lib/countUp'
import { finishOnPrintOrHide, inViewport, motionAllowed, whenSeen } from './motionCore'

const useIsoLayoutEffect = typeof window === 'undefined' ? useEffect : useLayoutEffect

export default function CountUp({ text, className, ms = 950 }: { text: string; className?: string; ms?: number }) {
  const ref = useRef<HTMLSpanElement>(null)
  // ค่าที่แสดงอยู่ตอนนี้ (null = ยังไม่เคยแสดงให้เห็น → เริ่มจาก 0)
  const shown = useRef<number | null>(null)

  useIsoLayoutEffect(() => {
    const el = ref.current
    const node = el?.firstChild
    if (!el || !node) return
    // หน้าที่โหลดเต็ม (F5): CSS ซ่อนตัวเลขไว้สั้นๆ ระหว่างรอสคริปต์ — ถ้าโผล่ให้เห็นไปแล้วไม่ต้องย้อนกลับไปเริ่มจาก 0
    const seenAlready = shown.current === null && getComputedStyle(el).opacity !== '0'
    el.setAttribute('data-cu', 'on')
    if (node.nodeValue !== text) node.nodeValue = text
    const p = parseCountText(text)
    if (!p || !motionAllowed()) { shown.current = p ? p.value : null; return }

    let raf = 0
    let timer = 0
    let off: (() => void) | null = null
    const target = p
    function done() {
      cancelAnimationFrame(raf)
      window.clearTimeout(timer)
      off?.()
      off = null
      if (node && node.nodeValue !== text) node.nodeValue = text
      if (el) { el.style.minWidth = ''; el.style.display = '' }
      shown.current = target.value
    }
    function run() {
      if (!el || !node) return
      const from = shown.current ?? 0
      if (from === target.value || !motionAllowed()) { shown.current = target.value; return }
      shown.current = from
      // กันกล่องขยับระหว่างวิ่ง: จองความกว้างเท่าตัวเลขจริงไว้ก่อน
      const width = el.offsetWidth
      el.style.display = 'inline-block'
      el.style.minWidth = `${width}px`
      off = finishOnPrintOrHide(done)
      // เบราว์เซอร์หยุดเฟรม (สลับแอป/แบตต่ำ) ก็ต้องจบที่ตัวเลขจริงแน่นอน
      timer = window.setTimeout(done, ms + 500)
      let start = 0
      const tick = (now: number) => {
        if (!start) start = now
        const t = (now - start) / ms
        if (t >= 1) { done(); return }
        const v = from + (target.value - from) * easeOut(t)
        shown.current = v
        node.nodeValue = countTextAt(target, v)
        raf = requestAnimationFrame(tick)
      }
      node.nodeValue = countTextAt(target, from)
      raf = requestAnimationFrame(tick)
    }

    let stopWatch: (() => void) | null = null
    if (shown.current !== null) run()
    else if (inViewport(el)) { if (!seenAlready) run(); else shown.current = target.value }
    else stopWatch = whenSeen(el, run)
    return () => {
      stopWatch?.()
      cancelAnimationFrame(raf)
      window.clearTimeout(timer)
      off?.()
      el.style.minWidth = ''
      el.style.display = ''
    }
  }, [text, ms])

  return <span ref={ref} data-cu="" className={className ? `cu ${className}` : 'cu'}>{text}</span>
}
