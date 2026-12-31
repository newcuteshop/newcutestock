'use client'
// ช่องสถานที่รับ-คืนรถ: พิมพ์ชื่อ แตะจุดที่ร้านตั้งไว้ วางลิงก์ Google Maps หรือปักหมุดบนแผนที่
import { useEffect, useRef, useState } from 'react'
import dynamic from 'next/dynamic'
import { ExternalLink, Loader2, MapPin, MapPinned, X } from 'lucide-react'
import { Field } from '@/components/cars/kit/ui'
import { ICON_SM, ICON_XS } from '@/components/theme/icons'
import { isShopPlace, isShortMapLink, joinPlace, placeEmbed, placeFromUrl, placeName, readPlace, sameSpotName, type LatLng, type Place } from '@/lib/carsPlace'
import { resolveLink } from './resolveLink'

export const PlacePicker = dynamic(() => import('./PlacePicker'), { ssr: false })

/** พิมพ์ชื่อโดยไม่เห็นลิงก์ที่พ่วงอยู่ ; วางลิงก์ = แยกชื่อกับหมุดให้ ; presets = ชื่อที่แตะเลือกไว้ ไม่ใช่ชื่อของลิงก์ที่วางทับ (null = ทุกชื่อในช่องเป็นชื่อที่ตั้งเอง) */
export function usePlaceText(value: string, onChange: (v: string) => void, presets: readonly string[] | null): { p: Place; text: string; onText(v: string): void; reading: boolean; lost: string; restore(): void } {
  const p = readPlace(value)
  const mine = useRef(value), pinName = useRef(p.name) // ชื่อตอนปักหมุด ใช้ดูว่ายังเป็นที่เดิม
  if (value !== mine.current) { mine.current = value; pinName.current = p.name }
  const [gone, setGone] = useState({ url: '', for: '' }) // หมุดที่หลุดเพราะเปลี่ยนชื่อ
  const [typed, setTyped] = useState('') // เว้นวรรคท้ายคำระหว่างพิมพ์
  const [reading, setReading] = useState(0)
  const now = useRef({ value, onChange, live: true })
  now.current.value = value
  now.current.onChange = onChange
  useEffect(() => { const me = now.current; me.live = true; return () => { me.live = false } }, [])
  const tidy = (s: string) => s.replace(/\s+/g, ' ').trim()

  function onText(v: string) {
    setTyped(v)
    const x = readPlace(v)
    if (x.url) {
      const left = presets && (isShopPlace(x.name) || presets.some(c => placeName(c) === x.name) || (!!p.url && p.url !== x.url && x.name === p.name)) // ชื่อของที่เดิมที่ค้างในช่อง
      const name = left ? '' : x.name
      if (!isShortMapLink(x.url)) { onChange(placeFromUrl(name, x.url)); return }
      const raw = joinPlace(name, x.url)
      onChange(raw)
      setReading(n => n + 1)
      void resolveLink(name, x.url).then(out => {
        if (!now.current.live) return
        setReading(n => n - 1)
        const cur = readPlace(now.current.value), o = readPlace(out)
        if (cur.url === x.url) now.current.onChange(joinPlace(cur.name || o.name, o.url)) // เปลี่ยนไปที่อื่นแล้วระหว่างรอ = ไม่ทับ
      })
      return
    }
    const next = p.url && sameSpotName(pinName.current, v) ? joinPlace(v, p.url) : v
    if (p.url && next === v) setGone({ url: p.url, for: v })
    else if (gone.url) setGone(g => ({ ...g, for: v }))
    if (next !== value) mine.current = next
    onChange(next)
  }
  return { p, text: p.url ? (tidy(typed) === p.name ? typed : p.name) : value, onText, reading: reading > 0, lost: !p.url && gone.url && tidy(gone.for) && value === gone.for ? gone.url : '', restore: () => onChange(joinPlace(value, gone.url)) }
}

export default function PlaceField({ label, value, onChange, choices, same, home, disabled }: {
  label: string; value: string; onChange(v: string): void; choices: readonly string[]
  /** ใช้ที่เดียวกับช่องก่อนหน้า: บอกสั้นๆ ไม่วาดแผนที่ซ้ำ */
  same?: string
  home: LatLng | null; disabled?: boolean
}) {
  const [open, setOpen] = useState(false)
  const { p, text, onText, reading, lost, restore } = usePlaceText(value, onChange, same ? [...choices, value] : choices)
  const now = value.trim(), embed = placeEmbed(p), pinned = !!p.at || !!p.cid
  return (
    <div className="min-w-0">
      <Field label={label} hint={same}>
        {x => (
          <>
            <input {...x} className="input" autoComplete="off" maxLength={2000} placeholder="ชื่อสถานที่ หรือวางลิงก์ Google Maps" value={text} disabled={disabled} onChange={e => onText(e.target.value)} />
            {choices.length > 0 && (
              <div className="mt-2 flex flex-wrap gap-2" role="group" aria-label={`ตัวเลือก${label}`}>
                {choices.map(c => <button key={c} type="button" className="chip-toggle min-w-0 max-w-full" aria-pressed={now === c.trim()} disabled={disabled} onClick={() => onChange(now === c.trim() ? '' : c)}>{readPlace(c).url && <MapPin {...ICON_XS} className="shrink-0" />}<span className="truncate">{placeName(c)}</span></button>)}
              </div>
            )}
          </>
        )}
      </Field>
      {reading && <p role="status" className="mt-2 flex items-center gap-2 text-sm text-gray-700"><Loader2 {...ICON_SM} className="animate-spin" />กำลังอ่านลิงก์แผนที่</p>}
      {lost && !disabled && <button type="button" className="link mt-2 min-h-[36px] text-left text-sm" onClick={restore}><MapPin {...ICON_XS} className="shrink-0" />เปลี่ยนแค่ชื่อ ใช้หมุดเดิม</button>}
      {p.url && !same ? (
        <div className="mt-2 overflow-hidden rounded-xl border border-gray-200">
          {embed ? (
            <div className="relative h-44 bg-gray-100">
              {/* key = สร้างกรอบใหม่เมื่อย้ายหมุด : เปลี่ยน src เฉยๆ จะเพิ่มประวัติ ปุ่มย้อนกลับของมือถือจะไปย้อนแผนที่แทน */}
              <iframe key={embed} title={`แผนที่${label}`} src={embed} loading="lazy" tabIndex={-1} referrerPolicy="no-referrer" className="pointer-events-none absolute inset-0 h-full w-full" />
              {!disabled && <button type="button" className="absolute inset-0" aria-label={`ย้ายหมุด${label}`} onClick={() => setOpen(true)} />}
            </div>
          ) : <p className="px-3 pt-3 text-sm text-gray-700">ใช้ลิงก์แผนที่ที่วางไว้ เปิดแล้วไปตรงที่นั้น</p>}
          <div className="flex flex-wrap items-center gap-2 p-2">
            {!disabled && <button type="button" className="btn-secondary px-3" onClick={() => setOpen(true)}><MapPinned {...ICON_SM} />{pinned ? 'ย้ายหมุด' : 'ปักหมุดเอง'}</button>}
            <a href={p.url} target="_blank" rel="noopener noreferrer" className="btn-secondary px-3"><ExternalLink {...ICON_SM} />Google Maps</a>
            {!disabled && <button type="button" className="btn-icon btn-icon-plain ml-auto" aria-label={`เอาหมุด${label}ออก`} onClick={() => onChange(p.name)}><X {...ICON_SM} /></button>}
          </div>
        </div>
      ) : !disabled && <button type="button" className="btn-secondary mt-2 w-full px-3 sm:w-auto" onClick={() => setOpen(true)}><MapPinned {...ICON_SM} />{same ? 'ปักหมุดที่อื่น' : 'ปักหมุดบนแผนที่'}</button>}
      {open && <PlacePicker title={`ปักหมุด${label}`} value={value} own={!same && !choices.some(c => placeName(c) === p.name)} home={home} onClose={() => setOpen(false)} onPick={v => { setOpen(false); onChange(v) }} />}
    </div>
  )
}
