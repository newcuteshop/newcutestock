'use client'
// พื้นที่ของวิดีโอรอบคัน: ผู้จัดการลบคลิปเก่าเองเมื่อพื้นที่ใกล้เต็ม ระบบไม่ลบให้เอง
import { useCallback, useEffect, useRef, useState } from 'react'
import { Loader2, RefreshCw, Trash2 } from 'lucide-react'
import { ICON_SM } from '@/components/theme/icons'
import ConfirmDialog from '@/components/cars/kit/ConfirmDialog'
import GrowBar from '@/components/motion/GrowBar'
import { DialogMessage } from '@/components/cars/kit/CarDialog'
import { carRpc } from '@/lib/carsRpc'
import { removeCarVideos, videoError } from '@/lib/carsVideo'
import { fileSize } from './reportSum'

interface Old { all_n: number; all_size: number; used: number; max: number; old: { path: string; size: number }[] }
const DAYS = [30, 60, 90] as const

export default function VideoStorage() {
  const [days, setDays] = useState<number>(90)
  const [v, setV] = useState<(Old & { days: number }) | null>(null) // days = ช่วงของรายการชุดนี้ : ลบตามชุดที่เห็นเท่านั้น
  const seq = useRef(0)
  const [error, setError] = useState('')
  const [ask, setAsk] = useState(false)
  const [busy, setBusy] = useState(false)
  const [said, setSaid] = useState('')
  const load = useCallback(async (d: number) => {
    const me = ++seq.current
    setError('')
    const res = await carRpc<Old>('car_video_old', { p_days: d })
    if (me !== seq.current) return // เลือกช่วงอื่นไปแล้ว
    setError(res.ok ? '' : videoError(res.error))
    if (res.ok) setV({ ...res.data, days: d })
  }, [])
  useEffect(() => { void load(days) }, [load, days])
  const fresh = v?.days === days
  const size = v?.old.reduce((n, x) => n + x.size, 0) ?? 0, pct = v ? Math.min(100, (v.used / Math.max(1, v.max)) * 100) : 0
  async function remove() {
    if (!v || !fresh) return
    setBusy(true)
    const n = await removeCarVideos(v.old.map(x => x.path))
    setSaid(n === v.old.length ? `ลบแล้ว ${n} คลิป` : `ลบได้ ${n} จาก ${v.old.length} คลิป กดลบอีกครั้งเพื่อทำต่อ`)
    await load(days)
    setBusy(false)
    setAsk(false)
  }
  return (
    <div className="space-y-3 pt-3">
      {error ? (
        <div className="space-y-2"><DialogMessage tone="warn" text={error} /><button type="button" className="btn-secondary" onClick={() => void load(days)}><RefreshCw {...ICON_SM} />ลองใหม่</button></div>
      ) : !v ? <p className="flex items-center gap-2 text-sm text-gray-600" role="status"><Loader2 {...ICON_SM} className="animate-spin" />กำลังนับวิดีโอ</p> : (
        <>
          <div className="space-y-1.5">
            <p className="text-sm text-gray-700">วิดีโอรอบคัน {v.all_n.toLocaleString('en-US')} คลิป {fileSize(v.all_size)} · ทั้งระบบทุกร้านใช้ {fileSize(v.used)} จาก {fileSize(v.max)}</p>
            <GrowBar pct={pct} barClass={pct >= 85 ? 'bg-red-600' : 'bg-brand-600'} label="พื้นที่เก็บไฟล์ที่ใช้ไป" />
            {pct >= 85 && <DialogMessage tone="warn" text="พื้นที่ใกล้เต็ม ถ้าเต็มจะส่งวิดีโอเพิ่มไม่ได้ ลบคลิปเก่าก่อน" />}
          </div>
          {v.all_n > 0 && (
            <div className="space-y-2">
              <div className="flex flex-wrap gap-2" role="group" aria-label="ลบคลิปที่เก่ากว่า">{DAYS.map(d => <button key={d} type="button" className="chip-toggle" aria-pressed={days === d} onClick={() => { setSaid(''); setDays(d) }}>เก่ากว่า {d} วัน</button>)}</div>
              <button type="button" className="btn-secondary w-full" disabled={!fresh || v.old.length === 0} onClick={() => setAsk(true)}>{fresh ? <Trash2 {...ICON_SM} /> : <Loader2 {...ICON_SM} className="animate-spin" />}{!fresh ? 'กำลังนับวิดีโอ' : v.old.length === 0 ? 'ไม่มีวิดีโอที่ลบได้' : `ลบ ${v.old.length.toLocaleString('en-US')} คลิป (${fileSize(size)})`}</button>
              <p className="field-hint">นับเฉพาะใบเช่าที่จบแล้วและเงินลงตัวแล้ว รูปถ่ายและเอกสารไม่ถูกลบ</p>
            </div>
          )}
          {said && <p className="text-sm font-medium text-gray-900" role="status">{said}</p>}
        </>
      )}
      <ConfirmDialog open={ask} title={`ลบวิดีโอ ${v?.old.length ?? 0} คลิป`} confirmLabel="ลบถาวร" tone="danger" busy={busy} requireAck="เข้าใจว่ากู้คืนไม่ได้" onCancel={() => setAsk(false)} onConfirm={() => void remove()}>
        <p>วิดีโอที่เก่ากว่า {v?.days ?? days} วันจะหายถาวร ใบที่ยังมีเรื่องค่าเสียหายกับลูกค้าให้เก็บลงเครื่องก่อนลบ</p>
      </ConfirmDialog>
    </div>
  )
}
