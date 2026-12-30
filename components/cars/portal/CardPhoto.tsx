'use client'
// รูปบัตร 1 ช่อง: เลือกรูปแล้วส่งเข้าที่เก็บส่วนตัวของร้านทันที (กรอกช่องอื่นต่อได้ระหว่างส่ง)
// รหัสสร้างตอนเลือกรูป ส่งซ้ำตอนเน็ตหลุดใช้รหัสเดิม จึงไม่เกิดรูปซ้ำ
import { useEffect, useRef, useState } from 'react'
import clsx from 'clsx'
import { Camera, CheckCircle2, Loader2, RotateCcw } from 'lucide-react'
import { ICON_SM } from '@/components/theme/icons'
import { compressImage, newUuid } from '@/lib/products'
import { Message } from './parts'
import type { CardInput } from './api'

/** busy = กำลังส่ง ; fail = รูปที่เลือกยังไม่ถึงร้าน */
export type PhotoState = '' | 'busy' | 'fail'
const SIZE = { edge: 1600, quality: 0.75 } // ตัวหนังสือบนบัตรต้องอ่านออก

export default function CardPhoto({ card, label, sent, disabled, onFile, onSend, onState }: {
  card: CardInput['card']; label: string
  sent: boolean                       // ร้านมีรูปนี้แล้ว
  disabled: boolean
  onFile?(f: File): void              // รูปเดิมที่ยังไม่ย่อ (ใช้อ่านเลขบัตร)
  onSend(p: CardInput): Promise<string>
  onState(s: PhotoState): void
}) {
  const [url, setUrl] = useState('')
  const [at, setAt] = useState<'idle' | 'read' | 'send' | 'ok'>('idle')
  const [error, setError] = useState('')
  const last = useRef<CardInput | null>(null)
  const alive = useRef(true)
  const shown = useRef('')
  const busy = at === 'read' || at === 'send'
  const tell = useRef(onState)
  tell.current = onState
  useEffect(() => { alive.current = true; return () => { alive.current = false; tell.current(''); if (shown.current) URL.revokeObjectURL(shown.current) } }, [])
  const state: PhotoState = busy ? 'busy' : error ? 'fail' : ''
  useEffect(() => { tell.current(state) }, [state])

  async function send() {
    if (!last.current) return
    setAt('send')
    setError('')
    const fail = await onSend(last.current)
    if (!alive.current) return
    setAt(fail ? 'idle' : 'ok')
    setError(fail)
    if (!fail) last.current = null
  }
  async function choose(file: File | undefined) {
    if (!file || busy) return
    setAt('read')
    setError('')
    try {
      const { blob } = await compressImage(file, SIZE)
      if (!alive.current) return
      if (shown.current) URL.revokeObjectURL(shown.current)
      shown.current = URL.createObjectURL(blob)
      setUrl(shown.current)
      last.current = { id: newUuid(), blob, card }
    } catch (e) {
      if (alive.current) { setAt('idle'); setError(e instanceof Error && /[ก-๙]/.test(e.message) ? e.message : 'เปิดรูปนี้ไม่ได้ เลือกรูปใหม่') }
      return
    }
    onFile?.(file)
    await send()
  }

  const has = !!url || sent
  return (
    <div className="space-y-2" data-photo={card}>
      <span className="field-label">{label}</span>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {url && <img src={url} alt={label} className="max-h-64 max-w-full rounded-xl border border-gray-200 object-contain" />}
      {at === 'ok' || (sent && !busy && !error) ? <p role="status" className="flex items-center gap-2 text-base font-medium text-green-800"><CheckCircle2 {...ICON_SM} />ส่งรูปให้ร้านแล้ว</p> : null}
      {at === 'send' && <p role="status" className="flex items-center gap-2 text-base text-gray-700"><Loader2 {...ICON_SM} className="animate-spin" />กำลังส่งรูป กรอกช่องอื่นต่อได้เลย</p>}
      {error && <Message tone="err">{error}</Message>}
      {error && last.current && <button type="button" className="btn-secondary w-full" disabled={disabled} onClick={() => void send()}><RotateCcw {...ICON_SM} />ส่งรูปอีกครั้ง</button>}
      <label className={clsx(has ? 'btn-ghost' : 'btn-dashed min-h-[64px] text-base', 'w-full cursor-pointer focus-within:ring-2 focus-within:ring-brand-500', (busy || disabled) && 'pointer-events-none opacity-60')}>
        {at === 'read' ? <Loader2 {...ICON_SM} className="animate-spin" /> : <Camera {...ICON_SM} />}{at === 'read' ? 'กำลังเปิดรูป' : has ? 'เปลี่ยนรูป' : 'ถ่ายหรือเลือกรูป'}
        <input type="file" accept="image/*" className="sr-only" aria-label={`${has ? 'เปลี่ยน' : 'ถ่ายหรือเลือก'}${label}`} disabled={busy || disabled} onChange={e => { const f = e.target.files?.[0]; e.target.value = ''; void choose(f) }} />
      </label>
    </div>
  )
}
