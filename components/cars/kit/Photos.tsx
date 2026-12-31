'use client'
// รูปของร้านเช่ารถ: แสดง (ส่วนตัว/สาธารณะ) + เลือก/ถ่ายแล้วอัปโหลดทันที
import { useEffect, useId, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import clsx from 'clsx'
import { Camera, ImageOff, Loader2, RotateCcw, X } from 'lucide-react'
import { ICON, ICON_SM } from '@/components/theme/icons'
import { carPublicUrl } from '@/lib/carsServer'
import { carFileUrls, uploadCarFile, type CarFileFolder } from '@/lib/carsFiles'
import { useBackLayer } from './useBackLayer'

const retries = new Set<() => void>()
/** รูปที่เปิดไม่ได้ ลองใหม่พร้อมกันทุกช่องในหน้า (ส่วนใหญ่เน็ตหลุดทั้งชุด) */
const retryPhotos = () => retries.forEach(f => f())

/** path → ลิงก์ (รูปส่วนตัวขอลิงก์ชั่วคราวให้) ; undefined = กำลังโหลด, '' = เปิดไม่ได้ */
export function useCarUrls(paths: readonly string[], isPublic = false): Record<string, string | undefined> {
  const key = paths.join('|')
  const [urls, setUrls] = useState<Record<string, string | undefined>>({})
  const now = useRef(urls)
  now.current = urls
  useEffect(() => {
    if (isPublic || !key) return
    let alive = true
    const list = key.split('|')
    void carFileUrls(list).then(u => { if (alive) setUrls(Object.fromEntries(list.map(p => [p, u[p] ?? '']))) })
    const again = () => {
      const bad = list.filter(p => now.current[p] === '')
      if (bad.length === 0) return
      setUrls(v => ({ ...v, ...Object.fromEntries(bad.map(p => [p, undefined])) }))
      void carFileUrls(bad).then(u => { if (alive) setUrls(v => ({ ...v, ...Object.fromEntries(bad.map(p => [p, u[p] ?? ''])) })) })
    }
    retries.add(again)
    return () => { alive = false; retries.delete(again) }
  }, [key, isPublic])
  return isPublic ? Object.fromEntries(paths.map(p => [p, carPublicUrl(p)])) : urls
}

/** รูปเต็มจอ (แตะพื้นหลัง/Esc = ปิด) */
export function PhotoViewer({ url, alt, onClose }: { url: string; alt: string; onClose(): void }) {
  useBackLayer(true, onClose, true)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopPropagation(); onClose() } }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [onClose])
  return createPortal(
    <div className="fixed inset-0 z-[90] flex items-center justify-center bg-black/85 p-3" role="dialog" aria-modal="true" aria-label={alt} onClick={onClose}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={url} alt={alt} className="max-h-full max-w-full rounded-lg object-contain" />
      <button type="button" autoFocus onClick={onClose} aria-label="ปิดรูป" className="btn-icon absolute right-3 top-3 bg-white" style={{ marginTop: 'env(safe-area-inset-top)' }}><X {...ICON} /></button>
    </div>,
    document.body,
  )
}

export function PhotoTile({ url, alt, onRemove, disabled, whole, className }: { url: string | undefined; alt: string; onRemove?(): void; disabled?: boolean; whole?: boolean; className?: string }) {
  const [open, setOpen] = useState(false)
  return (
    <div className={clsx('relative aspect-[4/3] overflow-hidden rounded-xl border border-gray-200 bg-gray-50', className)}>
      {url === undefined ? (
        <span className="flex h-full items-center justify-center text-gray-500"><Loader2 {...ICON} className="animate-spin" /></span>
      ) : url === '' ? (
        <button type="button" className="flex h-full w-full flex-col items-center justify-center gap-1 p-1 text-xs text-gray-700" onClick={retryPhotos} aria-label={`${alt} เปิดรูปไม่ได้ แตะเพื่อโหลดใหม่`}><ImageOff {...ICON} />เปิดรูปไม่ได้<span className="font-semibold text-brand-700">แตะโหลดใหม่</span></button>
      ) : (
        <button type="button" className="block h-full w-full" onClick={() => setOpen(true)} aria-label={`ดู${alt}`}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={url} alt={alt} loading="lazy" className={clsx('h-full w-full', whole ? 'object-contain' : 'object-cover')} />
        </button>
      )}
      {onRemove && (
        <button type="button" disabled={disabled} onClick={onRemove} aria-label={`เอา${alt}ออก`} className="absolute right-0 top-0 flex h-11 w-11 items-center justify-center text-gray-800"><span className="grid h-8 w-8 place-items-center rounded-full bg-white/95 shadow-sm"><X {...ICON_SM} /></span></button>
      )}
      {open && url && <PhotoViewer url={url} alt={alt} onClose={() => setOpen(false)} />}
    </div>
  )
}

/** ชุดรูปอ่านอย่างเดียว */
export function PhotoGrid({ paths, isPublic, alt = 'รูป', className }: { paths: readonly string[]; isPublic?: boolean; alt?: string; className?: string }) {
  const urls = useCarUrls(paths, isPublic)
  if (paths.length === 0) return null
  return <div className={clsx('grid grid-cols-3 gap-2 sm:grid-cols-4', className)}>{paths.map((p, i) => <PhotoTile key={p} url={urls[p]} alt={`${alt} ${i + 1}`} />)}</div>
}

type Job = { key: string; file: File; error: string }
/**
 * เลือก/ถ่ายรูปแล้วอัปโหลดทันที — onChange ได้ path ที่อัปโหลดสำเร็จ ; รูปที่ไม่สำเร็จค้างให้กดลองใหม่
 * onBusy(true) ระหว่างมีรูปกำลังอัปโหลด → หน้าที่ใช้ต้องปิดปุ่มบันทึกไว้ก่อน
 */
export default function PhotoPicker({ folder, ownerId, value, onChange, max = 20, alt = 'รูป', addLabel = 'ถ่าย/เลือกรูป', disabled, onBusy, onFile, big, className }: {
  folder: CarFileFolder
  ownerId: string
  value: string[]
  onChange(next: string[]): void
  max?: number
  alt?: string
  addLabel?: string
  disabled?: boolean
  onBusy?(busy: boolean): void
  onFile?(file: File | null): void // ไฟล์เดิมที่เพิ่งเลือก (ยังไม่ย่อ) เช่น เอาไปอ่านตัวหนังสือ ; null = อัปโหลดไม่ผ่านแล้วเอาออก
  big?: boolean             // รูปเดียวขนาดใหญ่ เห็นทั้งรูป (บัตรที่ต้องอ่านเทียบ)
  className?: string
}) {
  const id = useId()
  const urls = useCarUrls(value, folder === 'cars' || folder === 'logo')
  const [jobs, setJobs] = useState<Job[]>([])
  const valueRef = useRef(value)
  valueRef.current = value
  const changeRef = useRef(onChange) // อัปโหลดเสร็จทีหลัง: ใช้ onChange ล่าสุดเสมอ ไม่ทับข้อความที่พิมพ์ระหว่างรอ
  changeRef.current = onChange
  const alive = useRef(true)
  useEffect(() => { alive.current = true; return () => { alive.current = false } }, [])
  const busy = jobs.some(j => !j.error)
  const busyCb = useRef(onBusy)
  busyCb.current = onBusy
  useEffect(() => { busyCb.current?.(busy); return () => busyCb.current?.(false) }, [busy]) // ช่องรูปถูกซ่อนกลางการอัปโหลด: ปุ่มบันทึกต้องไม่ค้าง

  async function run(job: Job) {
    try {
      const path = await uploadCarFile(folder, ownerId, job.file)
      if (!alive.current) return
      valueRef.current = [...valueRef.current, path]
      changeRef.current(valueRef.current)
      setJobs(js => js.filter(j => j.key !== job.key))
    } catch (e) {
      if (alive.current) setJobs(js => js.map(j => (j.key === job.key ? { ...j, error: e instanceof Error ? e.message : 'อัปโหลดไม่สำเร็จ' } : j)))
    }
  }
  async function add(files: File[]) {
    const room = max - valueRef.current.length - jobs.length
    const next = files.slice(0, Math.max(0, room)).map((file, i) => ({ key: `${Date.now()}-${i}`, file, error: '' }))
    if (next.length === 0) return
    setJobs(js => [...js, ...next])
    if (onFile) for (const j of next) onFile(j.file)
    for (const j of next) await run(j) // ทีละรูป: มือถือหน่วยความจำไม่พอถ้าย่อพร้อมกัน
  }
  const full = value.length + jobs.length >= max

  return (
    <div className={className}>
      <div className={big ? 'grid max-w-sm gap-2' : 'grid grid-cols-3 gap-2 sm:grid-cols-4'}>
        {value.map((p, i) => <PhotoTile key={p} whole={big} url={urls[p]} alt={`${alt} ${i + 1}`} disabled={disabled} onRemove={disabled ? undefined : () => onChange(value.filter(x => x !== p))} />)}
        {jobs.map(j => (
          <div key={j.key} className="relative flex aspect-[4/3] flex-col items-center justify-center gap-1 rounded-xl border border-gray-200 bg-gray-50 p-1 text-center text-xs text-gray-600">
            {j.error ? (
              <>
                <span className="line-clamp-2 text-red-700">{j.error}</span>
                <button type="button" className="btn-ghost px-2" onClick={() => { setJobs(js => js.map(x => (x.key === j.key ? { ...x, error: '' } : x))); void run(j) }}><RotateCcw {...ICON_SM} />ลองใหม่</button>
                <button type="button" aria-label="เอารูปนี้ออก" className="absolute right-0 top-0 flex h-11 w-11 items-center justify-center rounded-full bg-white" onClick={() => { setJobs(js => js.filter(x => x.key !== j.key)); onFile?.(null) }}><X {...ICON_SM} /></button>
              </>
            ) : <><Loader2 {...ICON} className="animate-spin" />กำลังอัปโหลด</>}
          </div>
        ))}
        {!full && (
          <label htmlFor={id} className={clsx('flex aspect-[4/3] cursor-pointer flex-col items-center justify-center gap-1 rounded-xl border-2 border-dashed border-brand-500 bg-white p-1 text-center text-xs font-medium text-brand-700 focus-within:ring-2 focus-within:ring-brand-600', disabled && 'pointer-events-none opacity-50')}>
            <Camera {...ICON} />{addLabel}
            <input id={id} type="file" accept="image/*" multiple={max > 1} disabled={disabled} className="sr-only" onChange={e => { const f = Array.from(e.target.files ?? []); e.target.value = ''; void add(f) }} />
          </label>
        )}
      </div>
    </div>
  )
}
