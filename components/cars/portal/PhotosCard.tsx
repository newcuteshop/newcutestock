'use client'
// รูปและสภาพรถตอนรับ-คืน: โหลดเมื่อกดเปิด (ต้องใส่เบอร์ก่อน) ; ลิงก์รูปอายุ 1 ชม. หมดแล้วขอใหม่ให้เอง 1 ครั้ง
import { useCallback, useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Camera, ImageOff, Loader2, RotateCcw, X } from 'lucide-react'
import { ICON, ICON_SM } from '@/components/theme/icons'
import type { MyCar, MyCarCondition } from '@/lib/carsLink'
import { Message, Section } from './parts'
import PinStep from './PinStep'
import { energyWord } from './portalModel'
import { useBackClose } from './useBack'
import type { MyCarApi } from './useMyCar'

export interface Photo { spot: string; url: string }
interface Sets { out: Photo[]; in: Photo[] }
export const listOf = (v: unknown): Photo[] => (Array.isArray(v) ? v : []).flatMap((x: { spot?: unknown; url?: unknown } | null) => (typeof x?.url === 'string' && x.url ? [{ spot: typeof x.spot === 'string' ? x.spot : '', url: x.url }] : []))

export default function PhotosCard({ rent: r, api }: { rent: MyCar; api: Pick<MyCarApi, 'checkPin' | 'photos'> }) {
  const [open, setOpen] = useState(false)
  const [sets, setSets] = useState<Sets | null>(null)
  const [error, setError] = useState('')
  const [big, setBig] = useState<{ alt: string; url: string } | null>(null)
  const alive = useRef(true)
  const seq = useRef(0)
  const again = useRef(false) // ขอลิงก์ใหม่ให้แล้วรอบนี้
  const at = useRef(0)
  useEffect(() => { alive.current = true; return () => { alive.current = false } }, [])
  const closeBig = useCallback(() => setBig(null), [])
  useBackClose(big !== null, closeBig)

  const { photos } = api
  const load = useCallback(async () => {
    const my = ++seq.current
    at.current = Date.now()
    setError('')
    const res = await photos()
    if (!alive.current || my !== seq.current) return
    if (!res.ok) { setError(res.message); return }
    const d = (res.data ?? {}) as { out?: unknown; in?: unknown }
    setSets({ out: listOf(d.out), in: listOf(d.in) })
  }, [photos])

  const ready = open && r.pin === 'ok', count = `${r.photos.out}-${r.photos.in}`
  useEffect(() => { // เปิดครั้งแรก หรือร้านเพิ่งเพิ่มรูป (คืนรถแล้ว)
    if (!ready) return
    again.current = false
    if (count !== '0-0') void load()
  }, [ready, count, load])
  const broken = () => { if (!again.current || Date.now() - at.current > 60_000) { again.current = true; void load() } }

  const total = r.photos.out + r.photos.in
  const side = (title: string, info: MyCarCondition | null, list: Photo[]) => info && (
    <div className="space-y-3 border-t border-gray-200 pt-4">
      <h3 className="text-base font-semibold text-gray-900">{title}</h3>
      <div className="text-base text-gray-900">
        {info.odo !== null && <p>เลขไมล์ {info.odo.toLocaleString('en-US')} กม.</p>}
        {info.energy !== null && <p>{energyWord(r)} {info.energy.toLocaleString('en-US')}%</p>}
        {info.damage.trim() && <p className="whitespace-pre-line break-words">ร่องรอยที่จดไว้: {info.damage.trim()}</p>}
      </div>
      {list.length > 0 && (
        <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3">
          {list.map((p, i) => <li key={p.url} className="min-w-0"><Tile photo={p} alt={`${title} ${p.spot || `รูปที่ ${i + 1}`}`} onOpen={setBig} onBroken={broken} /></li>)}
        </ul>
      )}
    </div>
  )

  return (
    <Section icon={Camera} title="รูปและสภาพรถ">
      {!open ? (
        <button type="button" className="btn-secondary w-full" onClick={() => setOpen(true)}><Camera {...ICON_SM} />{r.in ? 'ดูตอนรับรถและตอนคืนรถ' : 'ดูตอนรับรถ'}</button>
      ) : r.pin !== 'ok' ? <PinStep locked={r.pin === 'locked'} onCheck={api.checkPin} /> : (
        <>
          {error && <><Message tone="err">{error}</Message><button type="button" className="btn-secondary w-full" onClick={() => void load()}><RotateCcw {...ICON_SM} />โหลดรูปอีกครั้ง</button></>}
          {!error && total > 0 && !sets && <p role="status" className="flex items-center gap-2 text-base text-gray-700"><Loader2 {...ICON_SM} className="animate-spin" />กำลังโหลดรูป</p>}
          {total === 0 && <p className="text-base text-gray-700">ไม่มีรูปในใบเช่านี้</p>}
          {side('ตอนรับรถ', r.out, sets?.out ?? [])}
          {side('ตอนคืนรถ', r.in, sets?.in ?? [])}
        </>
      )}
      {big && <BigPhoto {...big} onClose={closeBig} />}
    </Section>
  )
}

export function Tile({ photo, alt, onOpen, onBroken }: { photo: Photo; alt: string; onOpen(v: { alt: string; url: string }): void; onBroken(): void }) {
  const [bad, setBad] = useState(false)
  return (
    <button type="button" className="block w-full text-left" disabled={bad} onClick={() => onOpen({ alt, url: photo.url })} aria-label={bad ? `${alt} เปิดไม่ได้` : `ดู${alt}`}>
      <span className="flex aspect-[4/3] items-center justify-center overflow-hidden rounded-lg bg-gray-100 text-gray-600">
        {bad ? <ImageOff {...ICON} /> : (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={photo.url} alt="" loading="lazy" className="h-full w-full object-cover" onError={() => { setBad(true); onBroken() }} />
        )}
      </span>
      {photo.spot && <span className="mt-1 block break-words text-sm text-gray-700">{photo.spot}</span>}
    </button>
  )
}

export function BigPhoto({ url, alt, onClose }: { url: string; alt: string; onClose(): void }) {
  useEffect(() => {
    const back = document.activeElement, html = document.documentElement, was = html.style.overflow
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }
    html.style.overflow = 'hidden'
    window.addEventListener('keydown', onKey)
    return () => {
      html.style.overflow = was
      window.removeEventListener('keydown', onKey)
      if (back instanceof HTMLElement && back.isConnected) back.focus({ preventScroll: true })
    }
  }, [onClose])
  return createPortal(
    <div data-shop="car" className="fixed inset-0 z-[90] flex flex-col items-center justify-center gap-3 bg-black/90 p-3" role="dialog" aria-modal="true" aria-label={alt} onClick={onClose}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={url} alt={alt} className="min-h-0 max-w-full rounded-lg object-contain text-white" />
      <p className="max-w-full break-words text-center text-base text-white">{alt}</p>
      <button type="button" autoFocus className="btn-secondary mb-[env(safe-area-inset-bottom)] shrink-0" onClick={onClose}><X {...ICON_SM} />ปิดรูป</button>
    </div>,
    document.body,
  )
}
