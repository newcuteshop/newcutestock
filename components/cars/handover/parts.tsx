'use client'
// ชิ้นส่วนของงานส่ง-รับรถ: ปุ่มติ๊กใหญ่ ช่องถ่ายรูปตามมุม และรายการร่องรอย/ความเสียหาย
import ConfirmDialog from '@/components/cars/kit/ConfirmDialog'
import { useCallback, useId, useRef, type ReactNode, useState } from 'react'
import clsx from 'clsx'
import { AlertTriangle, Camera, Check, Info, Loader2, Plus, RotateCcw, Trash2, X, XCircle } from 'lucide-react'
import { ICON, ICON_LG, ICON_SM } from '@/components/theme/icons'
import { PhotoTile, useCarUrls } from '@/components/cars/kit/Photos'
import { ContactButtons, Field } from '@/components/cars/kit/ui'
import type { VideoQueue } from '@/components/cars/kit/useVideoQueue'
import { PlaceButtons } from '@/components/cars/place/PlaceText'
import type { CarBoot, Rental } from '@/lib/cars'
import { baht } from '@/lib/format'
import { scratchOf, type Ctx, type Draft, type Mark } from './model'
import type { LiveLink } from './useLiveLink'
import type { PhotoQueue, Shot } from './usePhotoQueue'

export type Patch = (p: Partial<Draft> | ((d: Draft) => Partial<Draft>)) => void
/** onBusy = มีรูปบัตร/สลิปกำลังอัปโหลด (ยังเปลี่ยนขั้นไม่ได้) ; onHold = มีงานที่เปลี่ยนขั้นแล้วจะหาย ('' = ไม่มี) */
export interface StepProps { x: Ctx; patch: Patch; queue: PhotoQueue; videos: VideoQueue; boot: CarBoot; live: LiveLink; onRental(r: Rental): void; onBusy(b: boolean): void; onHold(why: string): void }

/** หลายช่องอัปโหลดในขั้นเดียว: ว่างเมื่อทุกช่องเสร็จ ไม่ใช่ช่องแรกที่เสร็จ */
export function useBusyAny(onBusy: (b: boolean) => void): (key: string, busy: boolean) => void {
  const on = useRef(new Set<string>()), tell = useRef(onBusy)
  tell.current = onBusy
  return useCallback((key, busy) => {
    if (busy) on.current.add(key)
    else on.current.delete(key)
    tell.current(on.current.size > 0)
  }, [])
}

export const toggle = (list: readonly string[], v: string): string[] => (list.includes(v) ? list.filter(k => k !== v) : [...list, v])

export function Note({ tone = 'info', children }: { tone?: 'info' | 'warn' | 'err' | 'ok'; children: ReactNode }) {
  const Icon = tone === 'err' ? XCircle : tone === 'warn' ? AlertTriangle : tone === 'ok' ? Check : Info
  return (
    <div role={tone === 'err' ? 'alert' : undefined} className={tone === 'err' ? 'alert-err' : tone === 'warn' ? 'alert-warn' : tone === 'ok' ? 'alert-ok' : 'alert-info'}>
      <Icon {...ICON_SM} /><div className="min-w-0 break-words">{children}</div>
    </div>
  )
}

/** โทร / LINE / แผนที่ / นำทาง (แผนที่มีเมื่อสถานที่เป็นลิงก์หรือที่อยู่ นำทางมีเมื่อปักหมุดไว้) */
export function ContactRow({ phone, line, place }: { phone: string; line: string; place: string }) {
  return (
    <div className="flex flex-wrap gap-2">
      <ContactButtons phone={phone} line={line} />
      <PlaceButtons place={place} />
    </div>
  )
}

/** ช่องติ๊กเต็มแถว แตะด้วยนิ้วโป้งได้ */
export function BigTick({ on, onToggle, title, sub }: { on: boolean; onToggle(): void; title: string; sub?: ReactNode }) {
  return (
    <button type="button" role="checkbox" aria-checked={on} onClick={onToggle}
      className={clsx('flex w-full min-h-[64px] items-center gap-3 rounded-xl border p-3 text-left', on ? 'border-brand-600 bg-brand-50' : 'border-gray-300 bg-white')}>
      <span aria-hidden="true" className={clsx('grid h-8 w-8 shrink-0 place-items-center rounded-lg border-2', on ? 'border-brand-600 bg-brand-600 text-white' : 'border-gray-400 bg-white')}>{on && <Check size={20} strokeWidth={2.6} />}</span>
      <span className="min-w-0 break-words">
        <span className="block text-base font-semibold text-gray-900">{title}</span>
        {sub && <span className="block text-sm text-gray-600">{sub}</span>}
      </span>
    </button>
  )
}

/** ปุ่มถ่ายรูป : ไม่ล็อกให้เปิดกล้องอย่างเดียว เพราะในแอป LINE บางเครื่องจะเปิดไม่ได้ */
function CameraInput({ label, multiple, className, children, onFiles }: { label: string; multiple?: boolean; className: string; children: ReactNode; onFiles(f: File[]): void }) {
  const id = useId()
  return (
    <label htmlFor={id} className={clsx('cursor-pointer focus-within:ring-2 focus-within:ring-brand-600', className)}>
      {children}
      <input id={id} type="file" accept="image/*" multiple={multiple} aria-label={label} className="sr-only"
        onChange={e => { const f = Array.from(e.target.files ?? []); e.target.value = ''; if (f.length > 0) onFiles(f) }} />
    </label>
  )
}

/** รูปที่กำลังอัปโหลด/อัปโหลดไม่สำเร็จ */
function ShotBox({ shot, queue }: { shot: Shot; queue: PhotoQueue }) {
  return (
    <div className="relative aspect-[4/3] overflow-hidden rounded-xl border border-gray-200 bg-gray-50">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={shot.url} alt="" className="h-full w-full object-cover opacity-40" />
      <div className="absolute inset-0 flex flex-col items-center justify-center gap-1 p-1 text-center text-xs font-medium text-gray-900" aria-live="polite">
        {shot.error ? (
          <>
            <span className="absolute left-1 right-11 top-1 line-clamp-2 rounded bg-white px-1 text-left text-red-700">{shot.error}</span>
            <button type="button" className="btn-secondary mt-8 px-3" onClick={() => queue.retry(shot.key)}><RotateCcw {...ICON_SM} />ส่งใหม่</button>
          </>
        ) : <><Loader2 {...ICON} className="animate-spin" />กำลังส่งรูป</>}
      </div>
      {shot.error && <button type="button" aria-label="เอารูปนี้ออก" className="absolute right-0 top-0 flex h-11 w-11 items-center justify-center rounded-bl-xl bg-white text-gray-800" onClick={() => queue.drop(shot.key)}><X {...ICON_SM} /></button>}
    </div>
  )
}

/** 1 มุมถ่ายรูป : ยังไม่ถ่าย / กำลังส่ง / ถ่ายแล้ว (ถ่ายใหม่ได้) */
export function SpotTile({ no, spot, path, url, next, queue }: { no: number; spot: string; path?: string; url?: string; next?: boolean; queue: PhotoQueue }) {
  const to = `spot:${spot}`, shot = queue.shots.find(s => s.to === to)
  const take = (f: File[]) => { queue.shots.filter(s => s.to === to).forEach(s => queue.drop(s.key)); queue.add(to, f.slice(0, 1)) }
  if (shot) return <ShotBox shot={shot} queue={queue} />
  if (path) return (
    <div className="space-y-1.5">
      <PhotoTile url={url} alt={`รูป${spot}`} />
      <CameraInput label={`ถ่ายใหม่ ${spot}`} className="btn-ghost w-full" onFiles={take}><Camera {...ICON_SM} />ถ่ายใหม่</CameraInput>
    </div>
  )
  return (
    <CameraInput label={`ถ่ายรูปที่ ${no} ${spot}`} onFiles={take}
      className={clsx('flex aspect-[4/3] flex-col items-center justify-center gap-1 rounded-xl border-2 border-dashed p-2 text-center text-sm font-semibold', next ? 'border-brand-600 bg-brand-50 text-brand-800' : 'border-gray-300 bg-white text-gray-700')}>
      <Camera {...ICON_LG} />{next ? 'แตะเพื่อถ่าย' : 'ถ่ายรูป'}
    </CameraInput>
  )
}

/** ร่องรอยเดิม (ตอนส่ง) หรือความเสียหายใหม่ (ตอนรับคืน มีช่องจำนวนเงิน) */
export function MarkList({ x, patch, queue }: Pick<StepProps, 'x' | 'patch' | 'queue'>) {
  const { d, mode } = x
  const urls = useCarUrls(d.marks.flatMap(m => m.photos))
  const set = (key: string, p: (m: Mark) => Partial<Mark>) => patch(v => ({ marks: v.marks.map(m => (m.key === key ? { ...m, ...p(m) } : m)) }))
  const fee = scratchOf(x) // อัตราต่อรอยที่ลูกค้าเซ็นตกลงตอนรับรถ (0 = ไม่มี)
  const [gone, setGone] = useState<string | null>(null) // รอยที่กำลังถามก่อนลบ
  const remove = (key: string) => { queue.shots.filter(s => s.to === `mark:${key}`).forEach(s => queue.drop(s.key)); patch(v => ({ marks: v.marks.filter(k => k.key !== key) })) }
  return (
    <div className="space-y-3">
      {d.marks.map((m, i) => {
        const to = `mark:${m.key}`, what = mode === 'out' ? 'ร่องรอย' : m.scratch ? 'รอยใหม่' : 'รายการเสียหาย'
        return (
          <div key={m.key} className="panel space-y-3 p-3">
            <div className="flex items-center justify-between gap-2">
              <p className="font-semibold text-gray-900">{what}ที่ {i + 1}</p>
              <button type="button" className="btn-icon btn-icon-plain" aria-label={`ลบ${what}ที่ ${i + 1}`} onClick={() => (m.note.trim() || m.photos.length > 0 || queue.shots.some(s => s.to === to) ? setGone(m.key) : remove(m.key))}><Trash2 {...ICON_SM} /></button>
            </div>
            <Field label={mode === 'out' ? 'เป็นรอยอะไร ตรงไหน' : m.scratch ? 'รอยอยู่ตรงไหน' : 'เสียหายอะไร ตรงไหน'}>
              {p => <input {...p} className="input" maxLength={200} placeholder="เช่น รอยขีดประตูหน้าซ้าย ยาว 5 ซม." value={m.note} onChange={e => { const note = e.target.value; set(m.key, () => ({ note })) }} />}
            </Field>
            <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
              {m.photos.map((path, n) => <PhotoTile key={path} url={urls[path]} alt={`รูป${what}ที่ ${i + 1} (${n + 1})`} onRemove={() => set(m.key, k => ({ photos: k.photos.filter(q => q !== path) }))} />)}
              {queue.shots.filter(s => s.to === to).map(s => <ShotBox key={s.key} shot={s} queue={queue} />)}
              <CameraInput label={`ถ่ายรูป${what}ที่ ${i + 1}`} multiple onFiles={f => queue.add(to, f)} className="flex aspect-[4/3] flex-col items-center justify-center gap-1 rounded-xl border-2 border-dashed border-brand-600 bg-white p-1 text-center text-xs font-semibold text-brand-700"><Camera {...ICON} />ถ่ายใกล้ๆ</CameraInput>
            </div>
            {mode === 'done' && (
              <Field label="เรียกเก็บลูกค้า (บาท)" hint={m.scratch ? `ตกลงไว้รอยละ ${baht(fee)} ค่าซ่อมจริงถูกกว่านี้ให้แก้เป็นเท่าที่จ่ายจริง` : 'ยังไม่รู้ราคาให้เว้นว่าง เพิ่มทีหลังได้เมื่อมีใบเสนอราคาหรือบิล'}>
                {p => <input {...p} className="input text-right text-lg font-semibold tabular-nums" inputMode="decimal" maxLength={12} placeholder="0" value={m.amount} onChange={e => { const amount = e.target.value; set(m.key, () => ({ amount })) }} />}
              </Field>
            )}
          </div>
        )
      })}
      {mode === 'done' && fee > 0 && <button type="button" className="btn-soft w-full min-h-[52px]" onClick={() => patch(v => ({ marks: [...v.marks, newScratch(fee)], noDamage: false }))}><Plus {...ICON_SM} />เพิ่มรอยใหม่ ({baht(fee)})</button>}
      <button type="button" className="btn-dashed w-full min-h-[52px]" onClick={() => patch(v => ({ marks: [...v.marks, newMark()], noDamage: false }))}><Plus {...ICON_SM} />{mode === 'out' ? 'เพิ่มร่องรอย' : fee > 0 ? 'เพิ่มความเสียหายอื่น' : 'เพิ่มรายการเสียหาย'}</button>
      <ConfirmDialog open={gone !== null} title="ลบรายการนี้" confirmLabel="ลบ" tone="danger" onCancel={() => setGone(null)} onConfirm={() => { if (gone) remove(gone); setGone(null) }}>
        <p>รูปและข้อความของรายการนี้จะหาย</p>
      </ConfirmDialog>
    </div>
  )
}
let seq = 0
// เวลาในรหัสกันซ้ำกับร่างที่เปิดกลับมาทำต่อ
export const newMark = (note = '', from = ''): Mark => ({ key: `m${Date.now()}-${++seq}`, note, photos: [], amount: '', ...(from ? { from } : {}) })
export const newScratch = (fee: number): Mark => ({ ...newMark(), amount: String(fee), scratch: true })
