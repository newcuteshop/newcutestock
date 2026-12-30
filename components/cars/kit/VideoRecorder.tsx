'use client'
// ถ่ายวิดีโอในหน้าเว็บเต็มจอ: กล้องหลัง ไม่มีเสียง หยุดเองเมื่อครบเวลาหรือขนาด ; ถูกขัดจังหวะ = เก็บส่วนที่ถ่ายแล้วไว้ ถ่ายต่อเป็นอีกคลิปได้
import { useEffect, useRef, useState, type MutableRefObject } from 'react'
import { createPortal } from 'react-dom'
import { Loader2, RotateCcw, X } from 'lucide-react'
import { ICON, ICON_LG, ICON_SM } from '@/components/theme/icons'
import { CAMERA, VIDEO_BITS, VIDEO_MAX_SEC, VIDEO_STOP_BYTES, cameraError, clock, recordKind } from '@/lib/carsVideo'

type Why = 'user' | 'time' | 'cut' | 'turn' | 'back' | 'gone'
const NO_REC = 'เครื่องนี้ถ่ายในหน้านี้ไม่ได้ ถ่ายด้วยแอปกล้อง แล้วกดเลือกวิดีโอจากเครื่อง'
const dead = new Set<string>() // ชนิดไฟล์ที่เครื่องนี้บอกว่าทำได้แต่ไม่ได้ภาพ
/** quit = ปุ่มย้อนกลับ: กำลังถ่ายอยู่ = หยุดและเก็บคลิป แล้วปิดกล้อง */
export default function VideoRecorder({ hint, quit, onClip, onClose }: { hint: string; quit: MutableRefObject<(() => void) | null>; onClip(blob: Blob, sec: number): void; onClose(): void }) {
  const view = useRef<HTMLVideoElement>(null)
  const stream = useRef<MediaStream | null>(null)
  const stop = useRef<((why: Why) => void) | null>(null)
  const [state, setState] = useState<'open' | 'ready' | 'rec' | 'err'>('open')
  const [tries, setTries] = useState(0)
  const [sec, setSec] = useState(0)
  const [msg, setMsg] = useState('')
  const on = useRef({ onClip, onClose })
  on.current = { onClip, onClose }
  quit.current = () => { if (stop.current) stop.current('back'); else on.current.onClose() }

  useEffect(() => {
    let alive = true
    const off = (s: MediaStream | null) => s?.getTracks().forEach(t => t.stop())
    setState('open')
    void (async () => {
      try {
        const s = await navigator.mediaDevices.getUserMedia(CAMERA)
        if (!alive || !view.current) { off(s); return }
        stream.current = s
        view.current.srcObject = s
        await view.current.play().catch(() => {})
        if (alive) setState('ready')
      } catch (e) {
        if (alive) { setMsg(cameraError(e)); setState('err') }
      }
    })()
    // กลับมาจากแอปอื่น: iPhone ปิดกล้องไปแล้ว ต้องเปิดใหม่
    const back = () => { if (!document.hidden && !stop.current && stream.current?.getVideoTracks()[0]?.readyState !== 'live') setTries(n => n + 1) }
    document.addEventListener('visibilitychange', back)
    return () => { alive = false; document.removeEventListener('visibilitychange', back); stop.current?.('gone'); off(stream.current); stream.current = null }
  }, [tries])
  useEffect(() => {
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopPropagation(); if (!stop.current) on.current.onClose() } }
    window.addEventListener('keydown', esc, true)
    return () => window.removeEventListener('keydown', esc, true)
  }, [])

  function start() {
    const s = stream.current, track = s?.getVideoTracks()[0], kind = recordKind(dead)
    if (!s || !track || stop.current) return
    if (!kind) { setMsg(NO_REC); setState('err'); return }
    if (track.readyState !== 'live') { setTries(n => n + 1); return }
    let m: MediaRecorder
    try { m = new MediaRecorder(s, { mimeType: kind, videoBitsPerSecond: VIDEO_BITS }); m.start(1000) } catch { setMsg(NO_REC); setState('err'); return }
    const parts: Blob[] = [], t0 = performance.now(), turn = window.matchMedia('(orientation: portrait)')
    let bytes = 0, broken = false, why: Why | '' = '', at = 0, muted: ReturnType<typeof setTimeout> | undefined, lock: { release(): Promise<void> } | null = null
    const end = (w: Why) => { if (why) return; why = w; at = performance.now(); if (m.state !== 'inactive') m.stop() }
    const hidden = () => { if (document.hidden) end('cut') }
    const cut = () => end('cut'), turned = () => end('turn')
    const mute = () => { clearTimeout(muted); muted = setTimeout(() => { if (track.muted) end('cut') }, 1000) }
    const tick = setInterval(() => { const n = (performance.now() - t0) / 1000; setSec(n); if (n >= VIDEO_MAX_SEC) end('time') }, 250)
    let closed = false
    const done = () => {
      if (closed) return
      closed = true
      clearInterval(tick)
      clearTimeout(muted)
      document.removeEventListener('visibilitychange', hidden)
      turn.removeEventListener('change', turned)
      track.removeEventListener('ended', cut)
      track.removeEventListener('mute', mute)
      void lock?.release().catch(() => {})
      stop.current = null
      if (why === 'gone') return
      const long = ((at || performance.now()) - t0) / 1000, ok = bytes > 0 && long >= 1
      if (ok) on.current.onClip(new Blob(parts, { type: kind.split(';')[0] }), Math.round(long))
      if (why === 'back' || (ok && why === 'user')) { on.current.onClose(); return }
      if (bytes === 0 && (broken || long >= 2)) { // ถ่ายแล้วไม่ได้ภาพ : รอบหน้าลองชนิดอื่น
        dead.add(kind)
        const more = recordKind(dead) !== ''
        setMsg(more ? 'รอบนี้กล้องไม่ได้บันทึกภาพ กดถ่ายใหม่อีกครั้ง' : NO_REC)
        setState(more ? 'ready' : 'err')
        return
      }
      setState('ready')
      setMsg(!ok ? 'ถ่ายสั้นเกินไป กดถ่ายใหม่' : why === 'time' ? `ครบ ${clock(VIDEO_MAX_SEC)} นาที เก็บคลิปให้แล้ว ยังไม่รอบคันกดถ่ายต่อ` : `${why === 'turn' ? 'จอหมุนระหว่างถ่าย' : 'การถ่ายถูกขัดจังหวะ'} เก็บคลิปไว้ให้แล้ว ${clock(long)} นาที กดถ่ายต่อได้เลย`)
      if (track.readyState !== 'live' && !document.hidden) setTries(n => n + 1)
    }
    m.ondataavailable = e => { if (e.data.size > 0) { parts.push(e.data); bytes += e.data.size; if (bytes > VIDEO_STOP_BYTES) end('time') } }
    m.onstop = done
    m.onerror = () => { broken = true; why ||= 'cut'; setTimeout(done, 1500) } // ปกติ onstop ตามมาเอง
    document.addEventListener('visibilitychange', hidden)
    turn.addEventListener('change', turned) // หมุนจอกลางคลิป: ไฟล์เสียในแอนดรอยด์ ภาพล้มใน iPhone
    track.addEventListener('ended', cut)
    track.addEventListener('mute', mute)
    navigator.wakeLock?.request('screen').then(l => { lock = l; if (closed) void l.release().catch(() => {}) }).catch(() => {})
    stop.current = end
    setMsg('')
    setSec(0)
    setState('rec')
  }

  const rec = state === 'rec'
  return createPortal(
    <div className="fixed inset-0 z-[95] flex flex-col bg-black text-white" role="dialog" aria-modal="true" aria-label="ถ่ายวิดีโอรอบคัน">
      <video ref={view} className="absolute inset-0 h-full w-full object-contain" muted playsInline autoPlay aria-hidden="true" />
      <div className="relative flex items-start justify-between gap-3 bg-black/55 p-3 pt-[calc(0.75rem_+_env(safe-area-inset-top))]">
        <p className="min-w-0 text-base font-medium leading-snug" aria-live="polite">{msg || hint}</p>
        {!rec && <button type="button" onClick={onClose} aria-label="ปิดกล้อง" className="btn-icon shrink-0 bg-white text-gray-900"><X {...ICON} /></button>}
      </div>
      <div className="relative flex-1">{state === 'open' && <p className="flex h-full items-center justify-center gap-2" role="status"><Loader2 {...ICON} className="animate-spin" />กำลังเปิดกล้อง</p>}</div>
      <div className="relative flex flex-col items-center gap-2 bg-black/55 p-4 pb-[calc(1rem_+_env(safe-area-inset-bottom))]">
        {rec && <p className="flex items-center gap-2 text-lg font-bold tabular-nums" role="timer"><span className="h-3 w-3 rounded-full bg-red-600" aria-hidden="true" />{clock(sec)} / {clock(VIDEO_MAX_SEC)}</p>}
        {state === 'err' ? <button type="button" className="btn-secondary min-h-[52px]" onClick={() => { setMsg(''); setTries(n => n + 1) }}><RotateCcw {...ICON_SM} />ลองเปิดกล้องใหม่</button> : (
          <button type="button" autoFocus disabled={state === 'open'} onClick={() => (rec ? stop.current?.('user') : start())} className="flex min-h-[64px] items-center gap-3 rounded-full bg-white py-2 pl-3 pr-6 text-lg font-bold text-gray-900 disabled:opacity-50">
            <span className="grid h-12 w-12 place-items-center rounded-full border-4 border-gray-300" aria-hidden="true">{state === 'open' ? <Loader2 {...ICON_LG} className="animate-spin" /> : <span className={rec ? 'h-5 w-5 rounded bg-red-600' : 'h-8 w-8 rounded-full bg-red-600'} />}</span>{rec ? 'หยุดและเก็บ' : 'เริ่มถ่าย'}
          </button>
        )}
      </div>
    </div>,
    document.body,
  )
}
