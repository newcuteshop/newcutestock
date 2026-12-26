'use client'
// รายรับ 30 วันล่าสุด (เฉพาะผู้จัดการ) — กราฟ + ตัวเลขชุดเดียวกันเป็นตาราง
import dynamic from 'next/dynamic'
import { baht, formatThaiDate, formatThaiDayLong } from '@/lib/format'
import { round2 } from '@/lib/money'

const CarBarChart = dynamic(() => import('@/components/cars/kit/CarBarChart'), { ssr: false, loading: () => <div className="skeleton h-full rounded-lg" /> })

export default function IncomeChart({ days }: { days: readonly { day: string; amount: number }[] }) {
  const total = round2(days.reduce((n, d) => n + d.amount, 0))
  return (
    <section className="card overflow-hidden" aria-labelledby="car-income-title">
      <div className="card-header"><h2 id="car-income-title" className="section-title">รายรับ 30 วันล่าสุด</h2><span className="money shrink-0 font-semibold text-gray-900">{baht(total)}</span></div>
      <div className="p-4 sm:p-5">
        {days.some(d => d.amount !== 0)
          ? <div className="relative h-56 sm:h-72"><CarBarChart ariaLabel={`กราฟรายรับ 30 วันล่าสุด รวม ${baht(total)}`} data={days.map(d => ({ key: d.day, label: `${Number(d.day.slice(8))}`, title: formatThaiDayLong(d.day), income: d.amount }))} /></div>
          : <p className="py-6 text-center text-sm text-gray-600">ยังไม่มีรายรับในช่วงนี้ เมื่อรับเงินค่าเช่าแล้วกราฟจะขึ้นที่นี่</p>}
      </div>
      <details className="border-t border-gray-200">
        <summary className="flex min-h-[44px] cursor-pointer items-center px-4 text-sm font-medium text-gray-700 sm:px-5">ดูเป็นตัวเลขรายวัน</summary>
        <div className="table-wrap max-h-80 overflow-y-auto border-t border-gray-200">
          <table className="table-soft">
            <thead><tr><th>วันที่</th><th className="text-right">รายรับ</th></tr></thead>
            <tbody>{[...days].reverse().map(d => <tr key={d.day}><td className="whitespace-nowrap tabular-nums">{formatThaiDate(d.day)}</td><td className="money whitespace-nowrap text-right">{baht(d.amount)}</td></tr>)}</tbody>
          </table>
        </div>
      </details>
    </section>
  )
}
