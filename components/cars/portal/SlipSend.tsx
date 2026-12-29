'use client'
// แนบสลิป: เลือกรูป → ดูก่อนว่าใช่ใบที่โอน → ส่ง (รูปในเครื่องเลือกผิดได้ง่าย จึงไม่ส่งทันทีที่เลือก)
// id สร้างตอนเลือกรูป ส่งซ้ำตอนเน็ตหลุดใช้ id เดิม จึงไม่เกิดรายการซ้ำ
import { useEffect, useRef, useState } from 'react'
import clsx from 'clsx'
import { ImagePlus, Loader2, Send } from 'lucide-react'
import { ICON_SM } from '@/components/theme/icons'
import { baht } from '@/lib/format'
import { Message } from './parts'
import type { SlipInput } from './api'

type Pick = { id: string; blob: Blob; url: string }
const SLIP_SIZE = { edge: 1600, quality: 0.72 } // สลิปเป็นรูปแนวตั้งยาว ตัวเลขต้องอ่านออก

export default function SlipSend({ slip, ask, label, preview, onSend }: {
  slip: { kind: 'book' | 'rest'; amount: number }; ask: boolean; label: string; // ask = บอกยอดที่ต้องโอนให้เทียบกับสลิป
  preview: boolean; onSend(p: SlipInput): Promise<string>
}) {
  const [pick, setPick] = useState<Pick | null>(null)
  const [busy, setBusy] = useState<'' | 'read' | 'send'>('')
  const [error, setError] = useState('')
  const alive = useRef(true)
  const url = useRef('')
  useEffect(() => { alive.current = true; return () => { alive.current = false; if (url.current) URL.revokeObjectURL(url.current) } }, [])
  useEffect(() => { if (!preview) import('@/lib/products').catch(() => {}) }, [preview]) // โหลดตัวย่อรูปไว้ก่อน เผื่อกลับจากแอปธนาคารแล้วเน็ตไม่ดี
  const put = (p: Pick | null) => {
    if (url.current) URL.revokeObjectURL(url.current)
    url.current = p?.url ?? ''
    setPick(p)
  }

  async function choose(file: File | undefined) {
    if (!file || busy) return
    setBusy('read')
    setError('')
    try {
      const { compressImage, newUuid } = await import('@/lib/products')
      const { blob } = await compressImage(file, SLIP_SIZE)
      if (alive.current) put({ id: newUuid(), blob, url: URL.createObjectURL(blob) })
    } catch (e) {
      if (alive.current) setError(e instanceof Error && /[ก-๙]/.test(e.message) ? e.message : 'เชื่อมต่อไม่ได้ ตรวจอินเทอร์เน็ต หรือโหลดหน้านี้ใหม่แล้วลองอีกครั้ง')
    }
    if (alive.current) setBusy('')
  }
  async function send() {
    if (!pick || busy) return
    setBusy('send')
    setError('')
    const fail = await onSend({ id: pick.id, blob: pick.blob, ...slip })
    if (!alive.current) return
    setBusy('')
    if (fail) setError(fail)
    else put(null)
  }

  if (preview) return <p className="text-base text-gray-700">หน้าตัวอย่างของร้าน แนบสลิปแทนลูกค้าไม่ได้</p>
  const input = (text: string, className: string) => (
    <label className={clsx(className, 'w-full cursor-pointer focus-within:ring-2 focus-within:ring-brand-500', busy && 'pointer-events-none opacity-60')}>
      {busy === 'read' ? <Loader2 {...ICON_SM} className="animate-spin" /> : <ImagePlus {...ICON_SM} />}{busy === 'read' ? 'กำลังเปิดรูป' : text}
      <input type="file" accept="image/*" className="sr-only" disabled={busy !== ''} onChange={e => { const f = e.target.files?.[0]; e.target.value = ''; void choose(f) }} />
    </label>
  )
  return (
    <div className="space-y-3">
      {pick ? (
        <>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={pick.url} alt="สลิปที่เลือก" className="mx-auto max-h-80 max-w-full rounded-xl border border-gray-200 object-contain" />
          <p className="text-center text-base text-gray-700">{ask && slip.amount > 0 ? `ตรวจว่าเป็นสลิปโอน ${baht(slip.amount)}` : 'ตรวจว่าเป็นสลิปของใบเช่านี้'}</p>
          <button type="button" className="btn-primary min-h-[52px] w-full" disabled={busy !== ''} onClick={() => void send()}>{busy === 'send' ? <Loader2 {...ICON_SM} className="animate-spin" /> : <Send {...ICON_SM} />}{busy === 'send' ? 'กำลังส่ง' : 'ส่งสลิปให้ร้าน'}</button>
          {input('เลือกรูปใหม่', 'btn-ghost')}
        </>
      ) : input(label, 'btn-dashed min-h-[64px] text-base')}
      {error && <Message tone="err">{error}</Message>}
    </div>
  )
}
