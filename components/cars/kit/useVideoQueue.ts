'use client'
// คิวส่งวิดีโอรอบคัน: ส่งทีละคลิป อยู่กับหน้าหลักจึงส่งต่อได้แม้กดยืนยันส่งรถไปแล้ว ; ส่งถึงแล้วแนบเข้าใบเช่าให้เอง
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { Rental } from '@/lib/cars'
import { carRpc } from '@/lib/carsRpc'
import { BadVideo, prepareVideo, sendVideo, videoError, videoJob, type VideoJob } from '@/lib/carsVideo'

/** out = ตอนส่งรถ · done = ตอนรับคืน */
export type Side = 'out' | 'done'
/** จำนวนคลิปต่อครั้ง (ฐานข้อมูลรับได้ 6 เผื่อแนบเพิ่มทีหลัง) */
export const MAX_CLIPS = 4
export interface Clip { key: string; side: Side; url: string; sec: number; size: number; path: string; stage: 'shrink' | 'send' | 'sent'; pct: number; error: string; dead?: boolean } // dead = ไฟล์ใช้ไม่ได้ ส่งซ้ำก็ไม่ผ่าน
export interface VideoQueue {
  clips: Clip[]
  /** raw = ไฟล์จากเครื่อง ต้องย่อก่อน */
  add(side: Side, blob: Blob, sec: number, raw?: boolean): void
  retry(key: string): void
  drop(key: string): void
  fail(key: string, error: string): void
}
interface Held { blob: Blob; url: string; raw: boolean; job: VideoJob | null; stop: AbortController }

/** เปิดจอค้างไว้ระหว่างส่ง : จอดับแล้ว iPhone หยุดส่ง */
function useAwake(on: boolean): void {
  useEffect(() => {
    if (!on) return
    let alive = true, lock: { release(): Promise<void> } | null = null
    const ask = () => { if (!document.hidden) navigator.wakeLock?.request('screen').then(l => { if (alive) lock = l; else void l.release().catch(() => {}) }).catch(() => {}) }
    ask()
    document.addEventListener('visibilitychange', ask)
    return () => { alive = false; document.removeEventListener('visibilitychange', ask); void lock?.release().catch(() => {}) }
  }, [on])
}

let seq = 0
export function useVideoQueue(rentalId: string): VideoQueue {
  const [clips, setClips] = useState<Clip[]>([])
  const held = useRef(new Map<string, Held>())
  const line = useRef(Promise.resolve())
  useAwake(clips.some(c => c.stage !== 'sent' && !c.error))
  const set = useCallback((key: string, p: Partial<Clip>) => setClips(v => v.map(c => (c.key === key ? { ...c, ...p } : c))), [])

  const run = useCallback((key: string) => {
    line.current = line.current.then(async () => {
      const h = held.current.get(key)
      if (!h) return // เอาออกไประหว่างรอคิว
      let shown = -1
      const pct = (part: number) => { const n = Math.min(99, Math.floor(part * 100)); if (n !== shown) { shown = n; set(key, { pct: n }) } }
      try {
        if (h.raw) {
          set(key, { stage: 'shrink', pct: 0 })
          const { blob, sec } = await prepareVideo(h.blob, pct, h.stop.signal)
          h.blob = blob
          h.raw = false
          set(key, { size: blob.size, ...(sec ? { sec: Math.round(sec) } : {}) })
        }
        const job = h.job ??= videoJob(rentalId, h.blob)
        set(key, { stage: 'send', path: job.path })
        pct(job.sent / job.blob.size)
        await sendVideo(job, n => pct(n / job.blob.size), h.stop.signal)
        set(key, { stage: 'sent', pct: 100 })
      } catch (e) {
        if (held.current.has(key)) set(key, { dead: e instanceof BadVideo, error: e instanceof Error && e.message ? e.message : 'ส่งวิดีโอไม่สำเร็จ กดส่งต่อ' })
      }
    })
  }, [rentalId, set])

  const add = useCallback((side: Side, blob: Blob, sec: number, raw = false) => {
    const key = `v${++seq}`, url = URL.createObjectURL(blob)
    held.current.set(key, { blob, url, raw, job: null, stop: new AbortController() })
    setClips(v => [...v, { key, side, url, sec, size: blob.size, path: '', stage: raw ? 'shrink' : 'send', pct: 0, error: '' }])
    run(key)
  }, [run])
  const drop = useCallback((key: string) => {
    const h = held.current.get(key)
    if (h) { h.stop.abort(); URL.revokeObjectURL(h.url) }
    held.current.delete(key)
    setClips(v => v.filter(c => c.key !== key))
  }, [])
  const retry = useCallback((key: string) => {
    const c = clips.find(x => x.key === key)
    if (!c?.error) return
    set(key, { error: '' })
    if (c.stage !== 'sent') run(key) // ส่งถึงแล้วแต่แนบไม่ผ่าน: useAttachVideos ลองแนบใหม่เอง
  }, [clips, run, set])
  const fail = useCallback((key: string, error: string) => set(key, { error }), [set])

  useEffect(() => {
    const all = held.current
    return () => { all.forEach(h => { h.stop.abort(); URL.revokeObjectURL(h.url) }); all.clear() }
  }, [])
  return useMemo(() => ({ clips, add, retry, drop, fail }), [clips, add, retry, drop, fail])
}

/** เติมเฉพาะวิดีโอชุดใหม่ : ที่เหลือคงเดิม (ฟอร์มที่เปิดอยู่ยังรู้ว่ามีคนแก้ไปก่อน) */
export function withVideos(r: Rental, x: Rental): Rental {
  const side = (a: Rental['out_info'], b: Rental['out_info']) => (a && b?.videos && b.videos.length > (a.videos?.length ?? 0) ? { ...a, videos: b.videos } : a)
  return { ...r, out_info: side(r.out_info, x.out_info), in_info: side(r.in_info, x.in_info) }
}
/** แนบคลิปที่ส่งถึงหลังกดยืนยันแล้ว ; working = ขั้นที่ยังทำอยู่ (คลิปของขั้นนั้นไปพร้อมกับการยืนยัน) */
export function useAttachVideos(q: VideoQueue, r: Rental, onRental: (r: Rental) => void, working: Side | null = null): void {
  const busy = useRef(new Set<string>())
  const tell = useRef(onRental)
  tell.current = onRental
  useEffect(() => {
    for (const c of q.clips) {
      const info = c.side === 'out' ? r.out_info : r.in_info
      if (c.side === working || c.stage !== 'sent' || c.error || !info || busy.current.has(c.key)) continue
      if (info.videos?.some(v => v.path === c.path)) { q.drop(c.key); continue }
      busy.current.add(c.key)
      void carRpc<Rental>('car_video_add', { p_id: r.id, p_to: c.side, p: { path: c.path, ...(c.sec ? { sec: c.sec } : {}) } }).then(res => {
        busy.current.delete(c.key)
        if (res.ok) { q.drop(c.key); tell.current(res.data) } else q.fail(c.key, videoError(res.error))
      })
    }
  }, [q, r, working])
}
