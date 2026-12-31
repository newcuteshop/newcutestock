'use client'
// หน้าต่างปักหมุด: ค้นชื่อสถานที่ วางลิงก์ Google Maps หรือเลื่อนแผนที่ให้หมุดอยู่ตรงจุด
import { useEffect, useRef, useState, type FormEvent } from 'react'
import { ExternalLink, Loader2, MapPin, MapPinned, Search } from 'lucide-react'
import DialogShell, { DialogMessage } from '@/components/rental/booking/DialogShell'
import { useBackLayer } from '@/components/cars/kit/useBackLayer'
import { ICON, ICON_SM } from '@/components/theme/icons'
import { isShopPlace, metersApart, parsePair, pinPlace, pinUrl, placeHref, readPlace, type LatLng } from '@/lib/carsPlace'
import { searchSpots, searchable, spotAt, squash, sureSpot, type Spot } from '@/lib/placeSearch'
import PinMap, { type PinMapApi } from './PinMap'
import { resolveLink } from './resolveLink'

const BANGKOK: LatLng = { lat: 13.7563, lng: 100.5018 }
const CLOSE_ZOOM = 17
/** เลื่อนไปไกลกว่านี้ = คนละที่กับชื่อเดิม */
const SAME_M = 300

export interface PickerProps {
  title: string
  value: string
  /** ชื่อในช่องเป็นชื่อที่คนตั้งเอง ห้ามเปลี่ยนให้ (false = ชื่อที่ร้านตั้งไว้ให้เลือก เช่น ที่ร้าน) */
  own: boolean
  home: LatLng | null // เปิดมาที่ไหนเมื่อยังไม่มีหมุด
  onPick(text: string): void
  onClose(): void
}

export default function PlacePicker({ title, value, own, home, onPick, onClose }: PickerProps) {
  const [old] = useState(() => readPlace(value))
  const [q, setQ] = useState(() => (own && !old.at && !isShopPlace(old.name) ? searchable(old.name) : ''))
  const [at, setAt] = useState(old.at)
  const [near, setNear] = useState<Spot | null>(null)
  const [name, setName] = useState({ text: own || old.at ? old.name : '', kept: own && !!old.name, from: old.at })
  const [spots, setSpots] = useState<Spot[] | null>(null)
  const [busy, setBusy] = useState(false)
  const [picking, setPicking] = useState(false)
  const [locating, setLocating] = useState(false)
  const [note, setNote] = useState('')
  const [link, setLink] = useState('') // ลิงก์ที่เปิดได้แต่ไม่บอกพิกัด
  const map = useRef<PinMapApi>(null), alive = useRef<AbortController | null>(null), job = useRef(0)
  const wait = useRef<Promise<Spot | null>>(Promise.resolve(null)), timer = useRef<ReturnType<typeof setTimeout>>()

  useBackLayer(true, onClose, true)
  useEffect(() => {
    const ctl = new AbortController()
    alive.current = ctl
    if (q && q === old.name && !q.includes('คุณ')) void search(q, true) // มีเบอร์หรือชื่อลูกค้าปนอยู่ = รอให้กดค้นหาเอง
    return () => { ctl.abort(); clearTimeout(timer.current) }
    // เปิดหน้าต่าง = ค้นชื่อที่พิมพ์ไว้ในฟอร์มให้เลย ครั้งเดียว
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  /** เริ่มเรื่องใหม่: คำตอบที่ยังรออยู่ (ค้นหา/หาตำแหน่ง) ห้ามมาทับจุดที่เพิ่งเลือก */
  function fresh(): number {
    setBusy(false)
    setLocating(false)
    return ++job.current
  }
  /** ปักที่จุดนี้แล้วถามชื่อถนน/ย่านใกล้ๆ เมื่อหยุดเลื่อน */
  function put(p: LatLng) {
    setAt(p)
    setNear(null)
    setSpots(null)
    setNote('')
    setLink('')
    clearTimeout(timer.current)
    const signal = alive.current?.signal
    if (!signal) return
    const ask = new Promise<Spot | null>(done => { timer.current = setTimeout(() => done(spotAt(p, signal)), 700) })
    wait.current = ask
    void ask.then(s => { if (wait.current === ask && !signal.aborted) setNear(s) })
  }
  function choose(s: { name: string } & LatLng) {
    fresh()
    put({ lat: s.lat, lng: s.lng })
    // ชื่อที่ตั้งเองละเอียดกว่าชื่อบนแผนที่ (เช่น มีเลขอาคารต่อท้าย) = ใช้ชื่อที่ตั้งเอง
    if (s.name) setName(n => (n.kept && squash(n.text).includes(squash(s.name)) ? { ...n, from: s } : { text: s.name, kept: false, from: s }))
    map.current?.go(s, CLOSE_ZOOM)
  }

  async function search(text: string, opening = false) {
    const signal = alive.current?.signal
    if (!signal || !text.trim()) return
    const me = fresh()
    setNote('')
    setLink('')
    setSpots(null)
    const pair = parsePair(text), pasted = readPlace(text)
    if (pair) { choose({ ...pair, name: '' }); return }
    setBusy(true)
    try {
      if (pasted.url) {
        const out = await resolveLink(pasted.name, pasted.url), p = readPlace(out)
        if (signal.aborted || me !== job.current) return
        if (p.at) choose({ ...p.at, name: p.name })
        else setLink(out)
        return
      }
      const list = await searchSpots(text.trim(), at ?? home, signal)
      if (signal.aborted || me !== job.current) return
      const sure = opening ? sureSpot(text, list) : null
      if (sure) choose(sure)
      else setSpots(list)
    } catch {
      if (!signal.aborted && me === job.current) setNote('ค้นหาไม่ได้ตอนนี้ ตรวจอินเทอร์เน็ตแล้วลองอีกครั้ง หรือเลื่อนแผนที่ไปปักเองได้')
    } finally {
      if (!signal.aborted && me === job.current) setBusy(false)
    }
  }
  function submit(e: FormEvent) {
    e.preventDefault()
    ;(document.activeElement as HTMLElement | null)?.blur() // ปิดแป้นพิมพ์ ให้เห็นแผนที่
    void search(q)
  }

  function locate() {
    if (!navigator.geolocation) { setNote('เครื่องนี้บอกตำแหน่งไม่ได้ ค้นชื่อสถานที่หรือเลื่อนแผนที่แทน'); return }
    const me = fresh()
    setLocating(true)
    navigator.geolocation.getCurrentPosition(
      p => {
        if (alive.current?.signal.aborted || me !== job.current) return
        setLocating(false)
        const here = { lat: p.coords.latitude, lng: p.coords.longitude }
        put(here)
        map.current?.go(here, CLOSE_ZOOM)
      },
      e => { if (alive.current?.signal.aborted || me !== job.current) return; setLocating(false); setNote(e.code === 1 ? 'เบราว์เซอร์ไม่ได้รับอนุญาตให้ใช้ตำแหน่ง ค้นชื่อสถานที่หรือเลื่อนแผนที่แทนได้' : 'หาตำแหน่งตอนนี้ไม่ได้ ลองอีกครั้ง หรือเลื่อนแผนที่แทน') },
      { enableHighAccuracy: true, timeout: 12_000, maximumAge: 30_000 },
    )
  }

  const far = !!at && !!name.from && metersApart(at, name.from) > SAME_M
  const shown = name.text && (name.kept || !far) ? name.text : '' // ชื่อที่ได้จากการค้น ใช้เฉพาะแถวนั้น
  const rename = !!shown && name.kept && far && near ? near : null
  async function use() {
    if (!at || picking) return
    let text = shown
    if (!text) {
      setPicking(true)
      const s = near ?? await Promise.race([wait.current, new Promise<null>(done => setTimeout(() => done(null), 2_500))])
      if (alive.current?.signal.aborted) return
      text = s?.name ?? ''
    }
    onPick(pinPlace(text, at))
  }

  const start = old.at ?? home ?? BANGKOK
  return (
    <DialogShell full title={title} icon={<MapPinned {...ICON} />} onClose={onClose} footer={
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <div className="min-w-0 flex-1 basis-56" aria-live="polite">
          <p className="break-words font-semibold text-gray-900">{!at ? 'ยังไม่ได้ปักหมุด' : shown || near?.name || 'กำลังอ่านชื่อจุดนี้'}</p>
          <p className="break-words text-xs leading-relaxed text-gray-600">{!at ? 'ค้นชื่อสถานที่ แตะบนแผนที่ หรือเลื่อนแผนที่ให้หมุดอยู่ตรงจุด' : near?.detail || 'เลื่อนแผนที่ให้หมุดอยู่ตรงจุดที่นัด'}</p>
          {rename && <button type="button" className="link mt-1 min-h-[32px] text-left text-sm" onClick={() => setName({ text: rename.name, kept: false, from: at })}>เปลี่ยนชื่อเป็น {rename.name}</button>}
        </div>
        <div className="flex w-full gap-2 sm:w-auto">
          {at && <a href={pinUrl(at)} target="_blank" rel="noopener noreferrer" className="btn-secondary px-3" aria-label="เปิดจุดนี้ใน Google Maps"><ExternalLink {...ICON_SM} />Google Maps</a>}
          <button type="button" className="btn-primary min-h-[48px] flex-1 px-6" disabled={!at || picking} onClick={() => void use()}>{picking ? <Loader2 {...ICON_SM} className="animate-spin" /> : <MapPin {...ICON_SM} />}ใช้จุดนี้</button>
        </div>
      </div>
    }>
      <div className="flex h-full min-h-[20rem] flex-col gap-3">
        <form role="search" className="flex shrink-0 gap-2" onSubmit={submit}>
          <input type="search" enterKeyHint="search" className="input min-w-0 flex-1" aria-label="ค้นหาสถานที่ หรือวางลิงก์ Google Maps" placeholder="ชื่อสถานที่ หรือวางลิงก์ Google Maps" autoComplete="off" maxLength={2000} value={q} onChange={e => setQ(e.target.value)} />
          <button type="submit" className="btn-primary shrink-0 px-4" disabled={busy || !q.trim()}>{busy ? <Loader2 {...ICON_SM} className="animate-spin" /> : <Search {...ICON_SM} />}ค้นหา</button>
        </form>
        {note && <DialogMessage tone="warn" text={note} />}
        {link && (
          <div className="alert-info flex-wrap items-center">
            <MapPin {...ICON_SM} />
            <p className="min-w-0 flex-1 basis-52 break-words">ลิงก์นี้เปิดใน Google Maps ได้ตรงที่{readPlace(link).name && ` (${readPlace(link).name})`} แต่ไม่บอกพิกัด ใช้ลิงก์นี้เลย หรือเลื่อนแผนที่ไปปักเองก็ได้</p>
            <button type="button" className="btn-primary px-4" onClick={() => onPick(link)}>ใช้ลิงก์นี้</button>
          </div>
        )}
        <div className="relative min-h-0 flex-1">
          <PinMap ref={map} start={start} zoom={old.at ? CLOSE_ZOOM : home ? 14 : 11} locating={locating} onMove={p => { fresh(); put(p) }} onLocate={locate} />
          {spots && (
            <div className="absolute inset-x-2 top-2 z-10 mx-auto max-h-[70%] max-w-xl overflow-y-auto overscroll-contain rounded-xl border border-gray-200 bg-white shadow-lg">
              {spots.length === 0 && <p role="status" className="px-4 pt-3 text-sm text-gray-800">ไม่เจอ &quot;{q.trim()}&quot; บนแผนที่นี้</p>}
              <ul className="divide-y divide-gray-100" aria-label="ผลค้นหา">
                {spots.map(s => (
                  <li key={`${s.lat},${s.lng},${s.name}`}>
                    <button type="button" className="flex min-h-[52px] w-full items-start gap-3 px-4 py-2.5 text-left hover:bg-gray-50 active:bg-gray-100" onClick={() => choose(s)}>
                      <MapPin {...ICON_SM} className="mt-0.5 shrink-0 text-red-600" />
                      <span className="min-w-0"><span className="block break-words font-medium text-gray-900">{s.name}</span>{s.detail && <span className="block break-words text-xs text-gray-600">{s.detail}</span>}</span>
                    </button>
                  </li>
                ))}
              </ul>
              <div className="border-t border-gray-100 px-4 py-2.5 text-sm text-gray-700">
                <a href={placeHref(q)} target="_blank" rel="noopener noreferrer" className="link"><ExternalLink {...ICON_SM} className="shrink-0" />{spots.length ? 'ไม่ใช่ที่เหล่านี้ ค้นใน Google Maps' : 'ค้นใน Google Maps'}</a>
                <p className="mt-0.5 text-xs text-gray-600">เจอแล้วกดแชร์ คัดลอกลิงก์ กลับมาวางในช่องค้นหานี้</p>
              </div>
            </div>
          )}
        </div>
      </div>
    </DialogShell>
  )
}
