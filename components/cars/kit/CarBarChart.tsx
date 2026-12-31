'use client'
// กราฟแท่งรายได้/ค่าใช้จ่าย (Chart.js) — สีอ่านจากตัวแปร CSS ของร้าน เพราะ canvas ใช้คลาส Tailwind ไม่ได้
import { BarElement, CategoryScale, Chart as ChartJS, LinearScale, Tooltip } from 'chart.js'
import { useEffect, useMemo, useRef, useState } from 'react'
import { Bar } from 'react-chartjs-2'
import { barAnimation, barGradient, useChartReplay } from '@/components/motion/chartMotion'
import { baht } from '@/lib/format'
import { num } from '@/lib/money'
import { cssColor } from '@/lib/shopTheme'

ChartJS.register(CategoryScale, LinearScale, BarElement, Tooltip)
export interface CarBar { key: string; label: string; title: string; income: number; expense?: number }

const colors = () => ({
  bar: cssColor('--c-brand-400', '#35C7C0'), edge: cssColor('--c-brand-600', '#0B6B69'), exp: cssColor('--c-gray-350', '#9DB4B3'),
  neg: cssColor('--c-gray-500', '#456163'), grid: cssColor('--c-gray-150', '#E6EFEE'), ink: cssColor('--c-ink', '#0B2F3A'),
})
function fontName(): string {                                    // next/font ตั้งชื่อฟอนต์สุ่ม → อ่านจากตัวแปรบน <body>
  const f = typeof document === 'undefined' ? '' : getComputedStyle(document.body).getPropertyValue('--font-sans').trim()
  return f ? `${f}, Prompt, sans-serif` : 'Prompt, sans-serif'
}

/** ตัวครอบต้องสูงคงที่: <div className="relative h-56 sm:h-72"> และต้องมีตารางตัวเลขชุดเดียวกันใต้กราฟเสมอ */
export default function CarBarChart({ data, ariaLabel }: { data: readonly CarBar[]; ariaLabel: string }) {
  const [C, setC] = useState(colors)
  useEffect(() => setC(colors()), [])                            // เปลี่ยนร้านในแอป: render แรกอาจยังเห็นสีร้านก่อนหน้า
  const ref = useRef<ChartJS<'bar'>>(null)
  useChartReplay(ref)
  const animation = useMemo(() => barAnimation(data.length), [data.length])
  const hasExpense = data.some(d => d.expense !== undefined)
  const font = { family: fontName(), size: 12 }
  return (
    <Bar ref={ref} role="img" aria-label={ariaLabel}
      data={{
        labels: data.map(d => d.label),
        datasets: [
          { label: 'รายได้', data: data.map(d => d.income), backgroundColor: ctx => ((data[ctx.dataIndex]?.income ?? 0) < 0 ? C.neg : barGradient(ctx, C.bar, C.edge)), borderColor: C.edge, borderWidth: 1, borderRadius: 4, borderSkipped: 'start', maxBarThickness: 40 },
          ...(hasExpense ? [{ label: 'ค่าใช้จ่าย', data: data.map(d => d.expense ?? 0), backgroundColor: C.exp, borderColor: C.neg, borderWidth: 1, borderRadius: 4, borderSkipped: 'start' as const, maxBarThickness: 40 }] : []),
        ],
      }}
      options={{
        responsive: true, maintainAspectRatio: false, animation, interaction: { mode: 'index', intersect: false },
        plugins: {
          legend: { display: false },
          tooltip: { backgroundColor: C.ink, titleFont: font, bodyFont: font, padding: 10, cornerRadius: 8, displayColors: false, callbacks: { title: x => data[x[0]?.dataIndex ?? 0]?.title ?? '', label: x => `${x.dataset.label} ${baht(num(x.raw))}` } },
        },
        scales: {
          y: { beginAtZero: true, border: { display: false }, grid: { color: C.grid }, ticks: { color: C.neg, font, maxTicksLimit: 6, callback: v => baht(num(v)) } },
          x: { border: { display: false }, grid: { display: false }, ticks: { color: C.neg, font, maxRotation: 0, autoSkipPadding: 8 } },
        },
      }} />
  )
}
