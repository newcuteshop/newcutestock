'use client'
// จุดส่ง-รับที่ร้านตั้งไว้ 1 บรรทัด: ชื่อ + หมุดบนแผนที่
import { useState } from 'react'
import { ExternalLink, MapPinned } from 'lucide-react'
import { ICON_XS } from '@/components/theme/icons'
import { PlacePicker, usePlaceText } from '@/components/cars/place/PlaceField'
import type { LatLng } from '@/lib/carsPlace'
import type { CellProps } from './parts'

export default function PlaceCell({ id, text: value, label, placeholder, bad, onText, onEnter, home }: CellProps & { home: LatLng | null }) {
  const [open, setOpen] = useState(false)
  const { p, text, onText: type, reading, lost, restore } = usePlaceText(value, onText, null)
  return (
    <div className="min-w-0 flex-1">
      <input id={id} className="input w-full" autoComplete="off" maxLength={2000} value={text} placeholder={placeholder} aria-label={label} aria-invalid={bad ? true : undefined} onChange={e => type(e.target.value)}
        onKeyDown={e => { if (e.key === 'Enter' && !e.nativeEvent.isComposing) { e.preventDefault(); onEnter() } }} />
      <p className="flex flex-wrap items-center gap-x-4 text-sm">
        <button type="button" className="link" aria-label={`${p.url ? 'ย้ายหมุด' : 'ปักหมุด'}ของ${label}`} onClick={() => setOpen(true)}><MapPinned {...ICON_XS} className="shrink-0" />{p.url ? 'ย้ายหมุด' : 'ปักหมุดบนแผนที่'}</button>
        {p.url && <a href={p.url} target="_blank" rel="noopener noreferrer" className="link"><ExternalLink {...ICON_XS} className="shrink-0" />Google Maps</a>}
        {p.url && <button type="button" className="link" aria-label={`เอาหมุดของ${label}ออก`} onClick={() => onText(p.name)}>เอาหมุดออก</button>}
        {reading && <span role="status" className="text-gray-700">กำลังอ่านลิงก์แผนที่</span>}
      </p>
      {lost && <button type="button" className="link mt-1 min-h-[36px] text-left text-sm" onClick={restore}>เปลี่ยนแค่ชื่อ ใช้หมุดเดิม</button>}
      {open && <PlacePicker title={p.name ? `ปักหมุด ${p.name}` : 'ปักหมุดจุดส่ง-รับ'} value={value} own home={home} onClose={() => setOpen(false)} onPick={v => { setOpen(false); onText(v) }} />}
    </div>
  )
}
