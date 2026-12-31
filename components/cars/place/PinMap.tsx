'use client'
// แผนที่ลากได้ หมุดอยู่กลางจอเสมอ: เลื่อนแผนที่หรือแตะจุดที่ต้องการ (โหลดเมื่อเปิดหน้าต่างปักหมุดเท่านั้น)
import 'leaflet/dist/leaflet.css'
import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react'
import L from 'leaflet'
import clsx from 'clsx'
import { LocateFixed, Loader2, Minus, Plus } from 'lucide-react'
import { ICON } from '@/components/theme/icons'
import { metersApart, type LatLng } from '@/lib/carsPlace'

export interface PinMapApi { go(p: LatLng, zoom?: number): void }
/** 2 พิกเซลบนแผนที่เป็นกี่เมตร : น้อยกว่านี้ = ปัดเศษตอนวาด ไม่ใช่คนเลื่อน */
const slack = (lat: number, zoom: number) => (2 * 40_075_016 * Math.cos((lat * Math.PI) / 180)) / 2 ** (zoom + 8)
const ROUND = 'grid h-11 w-11 place-items-center rounded-full border border-gray-200 bg-white text-gray-800 shadow-md disabled:text-gray-400'

const PinMap = forwardRef<PinMapApi, { start: LatLng; zoom: number; locating: boolean; onMove(p: LatLng): void; onLocate(): void }>(function PinMap({ start, zoom, locating, onMove, onLocate }, ref) {
  const box = useRef<HTMLDivElement>(null), map = useRef<L.Map | null>(null)
  const first = useRef({ at: start, zoom }), at = useRef(start), tell = useRef(onMove)
  tell.current = onMove
  const [lift, setLift] = useState(false)
  const [dead, setDead] = useState(false)

  useEffect(() => {
    const el = box.current
    if (!el) return
    const { at: a, zoom: z } = first.current
    // 'center' = ซูมแล้วจุดใต้หมุดไม่ขยับ
    const m = L.map(el, { center: [a.lat, a.lng], zoom: z, minZoom: 5, maxZoom: 19, zoomControl: false, attributionControl: false, touchZoom: 'center', scrollWheelZoom: 'center', doubleClickZoom: 'center' })
    map.current = m
    let seen = false
    L.control.attribution({ position: 'bottomleft', prefix: false }).addTo(m)
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a>' })
      .on('tileload', () => { if (!seen) { seen = true; setDead(false) } })
      .on('tileerror', () => { if (!seen) setDead(true) })
      .addTo(m)
    m.on('click', e => m.panTo(e.latlng))
    m.on('dragstart', () => setLift(true))
    m.on('moveend', () => {
      const c = m.getCenter().wrap(), p = { lat: c.lat, lng: c.lng }, moved = metersApart(at.current, p) > slack(p.lat, m.getZoom())
      setLift(false)
      if (!moved) return
      at.current = p
      tell.current(p)
    })
    const watch = new ResizeObserver(() => m.invalidateSize({ animate: false }))
    watch.observe(el)
    return () => { watch.disconnect(); m.remove(); map.current = null }
  }, [])

  useImperativeHandle(ref, () => ({
    go(p, z) { at.current = p; map.current?.setView([p.lat, p.lng], z ?? map.current.getZoom()) },
  }), [])

  return (
    <div className="relative isolate h-full w-full overflow-hidden rounded-xl border border-gray-200 bg-gray-100">
      {/* ภาพแผนที่ใหญ่กว่าช่องครึ่งพิกเซล = ไม่เห็นเส้นขาวระหว่างแผ่น */}
      <div ref={box} className="absolute inset-0 !z-0 !font-[inherit] [&_.leaflet-tile]:!h-[256.5px] [&_.leaflet-tile]:!w-[256.5px] [&_.leaflet-tile]:!mix-blend-normal" role="application" aria-label="แผนที่ เลื่อนให้หมุดอยู่ตรงจุดที่ต้องการ" />
      <div aria-hidden="true" className="pointer-events-none absolute left-1/2 top-1/2 z-10">
        <span className="absolute -left-1.5 -top-1 h-2 w-3 rounded-[50%] bg-black/35 blur-[1px]" />
        <svg width="40" height="52" viewBox="0 0 40 52" className={clsx('absolute -left-5 bottom-0 max-w-none drop-shadow transition-transform duration-150 motion-reduce:transition-none', lift && '-translate-y-2.5')}>
          <path d="M20 51C17 41 3 33 3 19a17 17 0 1 1 34 0c0 14-14 22-17 32Z" fill="#DC2626" stroke="#fff" strokeWidth="2" />
          <circle cx="20" cy="19" r="6.5" fill="#fff" />
        </svg>
      </div>
      <div className="absolute bottom-3 right-3 z-10 grid gap-2">
        <button type="button" className={ROUND} aria-label="ไปตำแหน่งที่ฉันอยู่ตอนนี้" disabled={locating} onClick={onLocate}>{locating ? <Loader2 {...ICON} className="animate-spin" /> : <LocateFixed {...ICON} />}</button>
        <button type="button" className={ROUND} aria-label="ซูมเข้า" onClick={() => map.current?.zoomIn()}><Plus {...ICON} /></button>
        <button type="button" className={ROUND} aria-label="ซูมออก" onClick={() => map.current?.zoomOut()}><Minus {...ICON} /></button>
      </div>
      {dead && <p role="alert" className="absolute inset-x-3 bottom-3 z-10 mr-14 rounded-lg border border-amber-300 bg-amber-50 p-2.5 text-sm text-amber-900">โหลดภาพแผนที่ไม่ได้ ตรวจอินเทอร์เน็ต หรือปิดหน้านี้แล้ววางลิงก์ Google Maps แทนได้</p>}
    </div>
  )
})
export default PinMap
