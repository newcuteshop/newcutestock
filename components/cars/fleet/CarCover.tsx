'use client'
// รูปรถ 1 รูป (ถังสาธารณะ) — ไม่มีรูป/เปิดไม่ได้ = ไอคอนรถ
import { useState } from 'react'
import clsx from 'clsx'
import { CarFront } from 'lucide-react'
import { carPublicUrl } from '@/lib/carsServer'

export default function CarCover({ path, alt, className, iconSize = 48 }: { path?: string; alt: string; className?: string; iconSize?: number }) {
  const [bad, setBad] = useState('')
  const url = carPublicUrl(path)
  return (
    <span className={clsx('flex items-center justify-center overflow-hidden bg-brand-100 text-brand-600', className)}>
      {url && bad !== url
        // eslint-disable-next-line @next/next/no-img-element
        ? <img src={url} alt={alt} loading="lazy" className="h-full w-full object-cover" onError={() => setBad(url)} />
        : <CarFront size={iconSize} strokeWidth={1.4} aria-hidden="true" />}
    </span>
  )
}
