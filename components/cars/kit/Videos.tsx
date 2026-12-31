'use client'
// วิดีโอรอบคัน: ปุ่มถ่าย/เลือกจากเครื่อง คลิปที่กำลังส่ง และเปิดดูคลิปที่เก็บไว้ (ขอลิงก์เมื่อกดดู ไม่โหลดเองเพราะไฟล์ใหญ่)
import { useCallback, useEffect, useId, useRef, useState } from 'react'
import clsx from 'clsx'
import { Download, FolderOpen, Loader2, Play, RotateCcw, Trash2, Video } from 'lucide-react'
import { ICON, ICON_SM } from '@/components/theme/icons'
import GrowBar from '@/components/motion/GrowBar'
import { carWhen, type CarVideo } from '@/lib/cars'
import { carVideoUrls, clock, recordKind } from '@/lib/carsVideo'
import VideoRecorder from './VideoRecorder'
import { useBackLayer } from './useBackLayer'
import { MAX_CLIPS, type Clip, type Side, type VideoQueue } from './useVideoQueue'

const mb = (n: number) => `${(n / 1048576).toFixed(n < 10_485_760 ? 1 : 0)} MB`

/** onFail คืน true = กำลังขอลิงก์ใหม่ ยังไม่ต้องบอกว่าเปิดไม่ได้ */
function Player({ src, label, onFail }: { src: string; label: string; onFail?(): boolean }) {
  const [bad, setBad] = useState(false)
  if (bad) return <p className="rounded-xl border border-gray-200 bg-gray-50 p-3 text-sm text-gray-700">เครื่องนี้เปิดคลิปนี้ไม่ได้ ลองเปิดในเครื่องอื่น หรือ <a className="link" href={src} target="_blank" rel="noopener noreferrer">เปิดไฟล์วิดีโอ</a></p>
  return <video className="aspect-[4/3] w-full rounded-xl bg-black object-contain" src={`${src}#t=0.1`} aria-label={label} controls muted playsInline preload="metadata" onError={() => { if (!onFail?.()) setBad(true) }} />
}

/** คลิปที่เก็บไว้ในใบเช่า */
export function SavedClips({ videos, label, onRemove }: { videos: readonly CarVideo[]; label: string; onRemove?(path: string): void }) {
  const key = videos.map(v => v.path).join('|')
  const [urls, setUrls] = useState<Record<string, string> | null>(null)
  const again = useRef(new Set<string>()), live = useRef(0)
  const load = useCallback((fresh = false) => {
    const me = ++live.current
    again.current.clear()
    setUrls(null)
    if (key) void carVideoUrls(key.split('|'), fresh).then(u => { if (me === live.current) setUrls(u) })
    return () => { live.current++ }
  }, [key])
  // เปิดหน้าค้างไว้จนลิงก์หมดอายุ: ขอใหม่ให้ครั้งเดียว
  const renew = (path: string) => {
    if (again.current.has(path)) return false
    again.current.add(path)
    const me = live.current
    void carVideoUrls([path], true).then(u => { if (me === live.current) setUrls(v => { const next = { ...v }; delete next[path]; return { ...next, ...u } }) })
    return true
  }
  useEffect(() => load(), [load])
  return (
    <ul className="space-y-3">
      {videos.map((v, i) => {
        const url = urls?.[v.path]
        return (
          <li key={v.path} className="min-w-0 space-y-1">
            {!urls ? <p className="grid aspect-[4/3] place-items-center rounded-xl bg-gray-100 text-gray-600" role="status"><Loader2 {...ICON} className="animate-spin" /><span className="sr-only">กำลังเปิดวิดีโอ</span></p>
              : url === undefined ? <button type="button" className="btn-secondary w-full" onClick={() => load(true)}><RotateCcw {...ICON_SM} />เปิดวิดีโอไม่ได้ ลองใหม่</button>
              : url === '' ? <p className="rounded-xl border border-dashed border-gray-300 p-3 text-center text-sm text-gray-600">ไฟล์วิดีโอนี้ถูกลบแล้ว</p>
              : <Player key={url} src={url} label={`${label} คลิป ${i + 1}`} onFail={() => renew(v.path)} />}
            <p className="flex items-center justify-between gap-2 text-xs text-gray-600">
              <span className="min-w-0 break-words">คลิป {i + 1}{v.sec ? ` · ${clock(v.sec)} นาที` : ''}{v.late && v.at ? ` · แนบเมื่อ ${carWhen(v.at, true)}${v.by ? ` โดย ${v.by}` : ''}` : ''}</span>
              {onRemove && <button type="button" className="btn-icon btn-icon-plain shrink-0" aria-label={`ลบคลิป ${i + 1}`} onClick={() => onRemove(v.path)}><Trash2 {...ICON_SM} /></button>}
            </p>
          </li>
        )
      })}
    </ul>
  )
}

/** ปุ่มเปิดดูคลิปที่เก็บไว้ */
export function ClipsButton({ videos, label, className }: { videos: readonly CarVideo[] | undefined; label: string; className?: string }) {
  const [open, setOpen] = useState(false)
  if (!videos?.length) return null
  return (
    <div className={clsx('space-y-2', className)}>
      <button type="button" className="btn-secondary w-full" aria-expanded={open} onClick={() => setOpen(v => !v)}><Play {...ICON_SM} />{open ? `ซ่อน${label}` : `ดู${label} (${videos.length} คลิป)`}</button>
      {open && <SavedClips videos={videos} label={label} />}
    </div>
  )
}

/** คลิปในเครื่องนี้: ดูได้ทันที เห็นว่าส่งถึงร้านหรือยัง */
export function ClipCard({ clip: c, no, name, queue, onRemove }: { clip: Clip; no: number; name: string; queue: VideoQueue; onRemove?(): void }) {
  return (
    <div className="panel min-w-0 space-y-2 p-3">
      <Player src={c.url} label={`คลิป ${no}`} />
      <div className="flex items-center justify-between gap-2">
        <p className="min-w-0 text-sm text-gray-700" role="status">คลิป {no}{c.sec > 0 && ` · ${clock(c.sec)} นาที`} · {c.error ? 'ยังส่งไม่ถึงร้าน' : c.stage === 'sent' ? 'ส่งถึงร้านแล้ว' : c.stage === 'shrink' ? `กำลังย่อ ${c.pct}%` : c.pct > 0 ? `กำลังส่ง ${c.pct}% ของ ${mb(c.size)}` : 'รอส่ง'}</p>
        {onRemove && <button type="button" className="btn-icon btn-icon-plain shrink-0" aria-label={`ลบคลิป ${no}`} onClick={onRemove}><Trash2 {...ICON_SM} /></button>}
      </div>
      {c.stage !== 'sent' && !c.error && <GrowBar pct={c.pct} barClass="bg-brand-600" label={`ส่งวิดีโอ คลิป ${no}`} />}
      {c.error && (
        <div role="alert" className="space-y-2">
          <p className="break-words text-sm font-medium text-red-700">{c.error}</p>
          {!c.dead && <button type="button" className="btn-soft" onClick={() => queue.retry(c.key)}><RotateCcw {...ICON_SM} />ส่งต่อ</button>}
        </div>
      )}
      {c.stage === 'send' && <a className="btn-secondary w-full" href={c.url} download={`${name}-${no}`}><Download {...ICON_SM} />เก็บลงเครื่อง</a>}
    </div>
  )
}

/** ปุ่มถ่ายและเลือกไฟล์ ; count = คลิปที่มีแล้ว ; keep = คลิปที่บันทึกแล้วลบจากหน้านี้ไม่ได้ */
export function VideoAdder({ side, queue, count, big, keep }: { side: Side; queue: VideoQueue; count: number; big?: boolean; keep?: boolean }) {
  const id = useId()
  const [open, setOpen] = useState(false)
  const [can, setCan] = useState(true)
  const quit = useRef<(() => void) | null>(null)
  useBackLayer(open, () => quit.current?.(), true)
  useEffect(() => setCan(recordKind() !== ''), []) // เซิร์ฟเวอร์ไม่รู้ว่าเครื่องถ่ายได้ไหม
  if (count >= MAX_CLIPS) return <p className="text-sm text-gray-600">ครบ {MAX_CLIPS} คลิปแล้ว{keep ? '' : ' ลบคลิปที่ไม่ใช้ก่อนถ้าจะถ่ายใหม่'}</p>
  const file = (
    <label htmlFor={id} className={clsx(can ? 'btn-secondary' : 'btn-primary', 'w-full cursor-pointer focus-within:ring-2 focus-within:ring-brand-600', big && 'min-h-[52px]')}>
      <FolderOpen {...ICON_SM} />เลือกวิดีโอจากเครื่อง
      <input id={id} type="file" accept="video/*" className="sr-only" onChange={e => { const f = e.target.files?.[0]; e.target.value = ''; if (f) queue.add(side, f, 0, true) }} />
    </label>
  )
  return (
    <div className="space-y-2">
      {can && <button type="button" className={clsx(count > 0 ? 'btn-soft' : 'btn-primary', 'w-full', big && 'min-h-[60px] text-base')} onClick={() => setOpen(true)}><Video {...ICON} />{count > 0 ? 'ถ่ายเพิ่มอีกคลิป' : 'ถ่ายวิดีโอ'}</button>}
      {file}
      {!can && <p className="text-sm text-gray-600">เบราว์เซอร์นี้ถ่ายในหน้านี้ไม่ได้ เปิดด้วย Safari หรือ Chrome หรือถ่ายด้วยแอปกล้องแล้วเลือกคลิปมา</p>}
      {open && <VideoRecorder quit={quit} hint={side === 'out' ? 'เดินช้าๆ รอบรถ ห่างราว 1 เมตร หยุดที่รอยเดิมให้เห็นชัด' : 'เดินรอบรถแบบเดียวกับตอนส่ง หยุดที่รอยใหม่ให้เห็นชัด'} onClip={(b, sec) => queue.add(side, b, sec)} onClose={() => setOpen(false)} />}
    </div>
  )
}
