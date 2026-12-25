'use client'
// ตัวเลขสดหน้างาน — คิดจากรายการแขกชุดเดียวกับที่หน้านี้แสดง (ผลรวมทุกโต๊ะลงทะเบียน = ตัวเลขนี้)
import { SIDE_LABEL, type SeatSide } from '@/lib/seating'
import type { OnsiteCounts } from './onsiteModel'
import CountUp from '@/components/motion/CountUp'
import GrowBar from '@/components/motion/GrowBar'

const SIDES: SeatSide[] = ['groom', 'bride', 'both']

export default function Counters({ c }: { c: OnsiteCounts }) {
  const pct = c.expectedPeople > 0 ? Math.round((c.arrivedPeople / c.expectedPeople) * 100) : 0
  return (
    <section aria-label="ตัวเลขหน้างาน" className="grid grid-cols-2 gap-2 sm:gap-3 lg:grid-cols-4">
      <div className="stat-card col-span-2 p-3 sm:p-4 lg:col-span-4">
        <p className="text-sm text-gray-600">มาแล้ว / คาดว่ามา</p>
        <p className="text-3xl font-extrabold leading-tight text-gray-900 sm:text-4xl">
          <CountUp text={c.arrivedPeople.toLocaleString('en-US')} ms={600} />
          <span className="text-xl font-semibold text-gray-500"> / {c.expectedPeople.toLocaleString('en-US')} คน</span>
        </p>
        <span className="sr-only" aria-live="polite">มาแล้ว {c.arrivedPeople.toLocaleString('en-US')} คน</span>
        <div className="my-1.5"><GrowBar pct={pct} trackClass="h-2 bg-gray-150" barClass={pct >= 100 ? 'bg-green-500' : 'bg-brand-500'} /></div>
        <p className="text-sm text-gray-600">
          {pct}% · ผู้ใหญ่ {c.arrivedAdults} · เด็ก {c.arrivedKids} · มาแล้ว {c.arrivedParties}/{c.expectedParties} กลุ่ม
        </p>
      </div>
      {SIDES.map(s => (
        <div key={s} className="stat-card p-3 sm:p-4">
          <p className="text-sm text-gray-600">{SIDE_LABEL[s]}</p>
          <p className="text-xl font-bold text-gray-900">
            <CountUp text={c.sides[s].arrived.toLocaleString('en-US')} ms={600} />
            <span className="text-base font-medium text-gray-500"> / {c.sides[s].expected} คน</span>
          </p>
        </div>
      ))}
      <div className="stat-card p-3 sm:p-4">
        <p className="text-sm text-gray-600">ไม่มีชื่อในรายการ (walk-in)</p>
        <p className="text-xl font-bold text-gray-900">
          <CountUp text={c.walkinParties.toLocaleString('en-US')} ms={600} />
          <span className="text-base font-medium text-gray-500"> กลุ่ม · {c.walkinPeople} คน</span>
        </p>
      </div>
    </section>
  )
}
