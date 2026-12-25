// แถบสัดส่วนแนวนอนที่วิ่งจากซ้ายไปถึงค่าจริง (ใช้ได้ทั้งหน้าเซิร์ฟเวอร์และเบราว์เซอร์ — CSS ล้วน)
// index = ลำดับแถว (ไล่ทีละแถวเหมือนคลื่น) ; ค่าเปลี่ยน = เลื่อนจากค่าเดิมไปค่าใหม่
// ตัวเลขจริงต้องอยู่ข้างแถบเสมอ (ไม่พึ่งความยาว/สีอย่างเดียว) — แถบจึงเป็น aria-hidden เว้นแต่ส่ง label มา
import type { CSSProperties } from 'react'

export default function GrowBar({ pct, index = 0, trackClass = 'h-2 bg-gray-150', barClass = 'bg-brand-400', barStyle, label }: {
  pct: number
  index?: number
  trackClass?: string
  barClass?: string
  barStyle?: CSSProperties
  /** มีป้าย = ให้โปรแกรมอ่านหน้าจออ่านเป็นแถบความคืบหน้า */
  label?: string
}) {
  const w = Math.max(0, Math.min(100, Number.isFinite(pct) ? pct : 0))
  const a11y = label
    ? { role: 'progressbar', 'aria-label': label, 'aria-valuenow': Math.round(w), 'aria-valuemin': 0, 'aria-valuemax': 100 }
    : { 'aria-hidden': true as const }
  return (
    <span className={`block w-full overflow-hidden rounded-full ${trackClass}`} {...a11y}>
      <span
        className={`grow-x block h-full rounded-full ${barClass}`}
        style={{ ...barStyle, width: `${w}%`, '--i': Math.min(Math.max(0, index), 12) } as CSSProperties}
      />
    </span>
  )
}
