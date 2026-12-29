'use client'
// สถานะตอนนี้ + รถคันไหน (อยู่บนสุดเสมอ)
import clsx from 'clsx'
import { AlertTriangle, LifeBuoy } from 'lucide-react'
import ContactButtons from '@/components/book/ContactButtons'
import CarCover from '@/components/cars/fleet/CarCover'
import { ICON, ICON_SM } from '@/components/theme/icons'
import { coverPath } from '@/lib/carModelPhotos'
import { carName } from '@/lib/cars'
import type { MyCar } from '@/lib/carsLink'
import { headline } from './portalModel'
import { shopContact } from './Shell'

export default function StatusCard({ rent: r, now, onHelp }: { rent: MyCar; now: number; onHelp?(): void }) {
  const h = headline(r, now), name = carName(r.car), late = h.tone === 'late'
  return (
    <section className={clsx('card space-y-4 p-4 sm:p-5', late && 'border-red-300')} aria-labelledby="my-car-status">
      <div className="space-y-1">
        <h1 id="my-car-status" className={clsx('flex items-start gap-2 text-2xl font-extrabold leading-tight', late ? 'text-red-800' : 'text-gray-900')}>
          {late && <AlertTriangle {...ICON} size={24} className="mt-1 shrink-0" />}<span className="min-w-0">{h.title}</span>
        </h1>
        {h.sub && <p className="text-lg font-semibold text-gray-900">{h.sub}</p>}
        {h.lines.map(x => <p key={x} className={clsx('text-base', late ? 'font-medium text-red-800' : h.tone === 'warn' ? 'font-medium text-amber-900' : 'text-gray-700')}>{x}</p>)}
      </div>
      {(late || h.tone === 'warn') && <ContactButtons contact={shopContact(r.shop)} />}
      <div className="flex items-center gap-3 border-t border-gray-100 pt-4">
        <CarCover path={coverPath(r.car)} alt={`รูปรถ ${name}`} className="aspect-[4/3] w-28 shrink-0 rounded-lg sm:w-40" iconSize={40} />
        <div className="min-w-0">
          <p className="break-words text-lg font-semibold leading-snug text-gray-900">{name}</p>
          <p className="break-words text-base text-gray-900">{`${r.car.plate} ${r.car.province}`.trim()}</p>
          <p className="break-words text-sm text-gray-600">{[r.car.color.trim() && `สี${r.car.color.trim().replace(/^สี/, '')}`, `เลขที่ ${r.code}`].filter(Boolean).join(' · ')}</p>
        </div>
      </div>
      {onHelp && <button type="button" className="btn-secondary w-full" onClick={onHelp}><LifeBuoy {...ICON_SM} />เกิดอุบัติเหตุหรือรถเสีย</button>}
    </section>
  )
}
