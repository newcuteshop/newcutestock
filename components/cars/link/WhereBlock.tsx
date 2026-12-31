'use client'
// ตำแหน่งที่ลูกค้ากดแชร์จากหน้าลิงก์ (อยู่ในบล็อก "ลิงก์ลูกค้า")
// แผนที่โหลดเมื่อกดดูเท่านั้น: ไม่ส่งพิกัดลูกค้าให้ Google ถ้าไม่มีใครขอดู
import { useRef, useState } from 'react'
import clsx from 'clsx'
import { ChevronDown, ExternalLink, Map as MapIcon, MapPin, MapPinOff, MessageCircle, RefreshCw, Trash2 } from 'lucide-react'
import { ICON_SM, ICON_XS } from '@/components/theme/icons'
import { SHARE_KEEP_DAYS, accText, mapEmbed, mapHref, type CarLink } from '@/lib/carsLink'
import { movedFar, pointWhen, whereView } from './linkModel'

export default function WhereBlock({ link, now, canAsk, onAsk, onForget, onRefresh }: {
  link: CarLink; now: number
  canAsk: boolean              // ขอให้ลูกค้าแชร์ได้ (ลิงก์เปิดอยู่และอยู่ในช่วงเช่า)
  onAsk(): void; onForget(): void; onRefresh(): Promise<boolean>
}) {
  const [map, setMap] = useState(false)
  const [older, setOlder] = useState(false)
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState(false)
  const last = link.points[0]
  const pin = useRef(last) // จุดที่แผนที่แสดงอยู่ เลื่อนตามเมื่อรถขยับจริง
  if (!pin.current || !last || movedFar(pin.current, last)) pin.current = last
  const v = whereView(link, now), sharing = v.kind === 'on' || v.kind === 'quiet'
  const Icon = sharing ? MapPin : MapPinOff
  async function refresh() {
    setBusy(true)
    const ok = await onRefresh()
    setBusy(false)
    setFailed(!ok)
  }

  return (
    <section className="space-y-3 border-t border-gray-200 pt-4" aria-label="ตำแหน่งที่ลูกค้าแชร์">
      <div>
        <h3 className="section-kicker">ตำแหน่งที่ลูกค้าแชร์</h3>
        <p className={clsx('mt-1 flex items-start gap-2 font-semibold', v.kind === 'on' ? 'text-emerald-800' : v.kind === 'quiet' ? 'text-amber-900' : 'text-gray-900')}><Icon {...ICON_SM} className="mt-0.5 shrink-0" /><span className="min-w-0 break-words">{v.text}</span></p>
        {last && <p className="break-words text-sm text-gray-700">จุดล่าสุด {pointWhen(last, now)}{accText(last.acc) && ` · ${accText(last.acc)}`}</p>}
        <p className="mt-1 text-xs leading-relaxed text-gray-600">{[(canAsk || sharing) && 'ตำแหน่งอัปเดตเฉพาะตอนที่ลูกค้าเปิดหน้าลิงก์ค้างไว้', last && `ระบบลบตำแหน่งให้เองหลังจบการเช่า ${SHARE_KEEP_DAYS} วัน`].filter(Boolean).join(' ')}</p>
      </div>
      <div className="flex flex-wrap gap-2">
        {last && <button type="button" className="btn-secondary px-3" aria-expanded={map} onClick={() => setMap(x => !x)}><MapIcon {...ICON_SM} />{map ? 'ปิดแผนที่' : 'ดูแผนที่'}</button>}
        {last && <a href={mapHref(last)} target="_blank" rel="noopener noreferrer" className="btn-secondary px-3"><ExternalLink {...ICON_SM} />เปิดใน Google Maps</a>}
        {(sharing || canAsk) && <button type="button" className="btn-secondary px-3" disabled={busy} onClick={() => void refresh()}><RefreshCw {...ICON_SM} className={busy ? 'animate-spin' : undefined} />ดูจุดล่าสุด</button>}
        {canAsk && v.kind !== 'on' && <button type="button" className="btn-secondary px-3" onClick={onAsk}><MessageCircle {...ICON_SM} />ขอตำแหน่ง</button>}
      </div>
      {failed && <p role="alert" className="text-sm text-red-700">โหลดจุดล่าสุดไม่ได้ ตรวจอินเทอร์เน็ตแล้วกดอีกครั้ง</p>}
      {map && pin.current && <iframe title="แผนที่ตำแหน่งล่าสุดของลูกค้า" src={mapEmbed(pin.current)} loading="lazy" referrerPolicy="no-referrer" className="block aspect-[4/3] w-full rounded-lg border border-gray-200 sm:aspect-[16/9]" />}
      {link.points.length > 0 && (
        <div className="flex flex-wrap gap-x-2">
          {link.points.length > 1 && <button type="button" className="btn-ghost px-3" aria-expanded={older} onClick={() => setOlder(x => !x)}><ChevronDown {...ICON_SM} className={older ? 'rotate-180' : undefined} />{older ? 'ซ่อนจุดก่อนหน้า' : 'จุดก่อนหน้า'}</button>}
          <button type="button" className="btn-ghost px-3" onClick={onForget}><Trash2 {...ICON_SM} />ลบตำแหน่ง</button>
        </div>
      )}
      {older && link.points.length > 1 && (
        <ul className="max-h-80 divide-y divide-gray-200 overflow-y-auto overscroll-contain border-t border-gray-200">
          {link.points.slice(1).map((p, i) => (
            <li key={`${p.at}-${i}`} className="flex items-center justify-between gap-3">
              <span className="min-w-0 py-2 text-sm text-gray-700">{pointWhen(p, now)}{accText(p.acc) && <span className="block text-xs text-gray-600">{accText(p.acc)}</span>}</span>
              <a href={mapHref(p)} target="_blank" rel="noopener noreferrer" className="link shrink-0 text-sm"><MapPin {...ICON_XS} />แผนที่</a>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
