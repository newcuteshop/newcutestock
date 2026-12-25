'use client'
// การเคลื่อนไหวของกราฟ Chart.js (ใช้ร่วมกันทุกร้าน): แท่งขึ้นทีละแท่งจากซ้ายไปขวา / โดนัทหมุนคลี่ออก
// - ลดการเคลื่อนไหว / แท็บถูกซ่อน = วาดเต็มทันที ; พิมพ์ระหว่างวิ่ง = จบทันที
// - กราฟอยู่นอกจอตอนเปิดหน้า: วาดเต็มไว้ก่อน แล้วเล่นใหม่ครั้งเดียวตอนเลื่อนมาเห็น
import { useEffect, type RefObject } from 'react'
import type { Chart, ChartArea, ScriptableContext } from 'chart.js'
import { finishOnPrintOrHide, inViewport, motionAllowed, whenSeen } from './motionCore'

const RUN = 850
const SPREAD = 550

/** options.animation ของกราฟแท่ง: ไล่ทีละแท่ง รวมไม่เกิน ~1.4 วินาที ไม่ว่ากี่แท่ง */
export function barAnimation(count: number) {
  if (!motionAllowed()) return false as const
  const step = SPREAD / Math.max(1, count)
  return {
    duration: RUN,
    easing: 'easeOutQuart' as const,
    delay: (ctx: { type: string; mode: string; dataIndex: number }) =>
      ctx.type === 'data' && ctx.mode === 'default' ? ctx.dataIndex * step : 0,
  }
}

export function doughnutAnimation() {
  if (!motionAllowed()) return false as const
  return { duration: 1100, easing: 'easeOutQuart' as const, animateRotate: true, animateScale: true }
}

/** สีแท่งไล่จากสีหลัก (ฐาน) เข้มขึ้นตามความสูง (แท่งยิ่งสูงปลายยิ่งเข้ม) — ก่อนรู้ขนาดกราฟใช้สีหลักทึบ */
export function barGradient(ctx: ScriptableContext<'bar'>, base: string, strong: string): CanvasGradient | string {
  const { chart } = ctx
  const area: ChartArea | undefined = chart.chartArea
  if (!area || area.bottom <= area.top) return base
  // จุดเริ่มสีเข้มอยู่เหนือกราฟ → ขอบบนสุดของกราฟเข้มประมาณครึ่งทาง (โทนยังสว่าง)
  const g = chart.ctx.createLinearGradient(0, area.top - (area.bottom - area.top) * 0.8, 0, area.bottom)
  g.addColorStop(0, strong)
  g.addColorStop(1, base)
  return g
}

/** เล่นใหม่ตอนเลื่อนมาเห็นครั้งแรก + จบทันทีเมื่อสั่งพิมพ์ */
export function useChartReplay(ref: RefObject<Chart<any, any, any> | null | undefined>) {
  useEffect(() => {
    const canvas = ref.current?.canvas
    if (!canvas || !motionAllowed()) return
    const finish = () => { const c = ref.current; if (c) { c.stop(); c.update('none') } }
    let off = finishOnPrintOrHide(finish)
    // ต้องเห็นกราฟเกือบครึ่งก่อนค่อยเล่น (โผล่มาแค่ขอบแล้วเล่นจบไปก่อน = คนไม่ทันเห็น)
    const stop = inViewport(canvas, 0.4) ? null : whenSeen(canvas, () => {
      const c = ref.current
      if (!c || !motionAllowed()) return
      off()
      off = finishOnPrintOrHide(finish)
      c.reset()
      c.update()
    }, 0.4)
    return () => { stop?.(); off() }
  }, [ref])
}
