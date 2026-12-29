'use client'
// ยืนยันด้วยเบอร์โทร 4 ตัวท้าย ก่อนเห็นสัญญาและรูปรถ (จำนวนครั้งที่ผิดฐานข้อมูลเป็นคนนับ)
import { useEffect, useId, useRef, useState, type FormEvent } from 'react'
import { Loader2, LockKeyhole } from 'lucide-react'
import { ICON_SM } from '@/components/theme/icons'
import { Message } from './parts'
import type { PinResult } from './useMyCar'

const WRONG = 'เบอร์ไม่ตรง ลองอีกครั้ง หรือติดต่อร้าน'
const LOCKED = 'ใส่ผิดหลายครั้ง ลองใหม่ได้ในอีก 1 ชั่วโมง หรือติดต่อร้าน'

export default function PinStep({ locked, onCheck }: { locked: boolean; onCheck(pin: string): Promise<PinResult> }) {
  const id = useId()
  const [value, setValue] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const lock = useRef(false)
  const alive = useRef(true)
  const box = useRef<HTMLInputElement>(null)
  useEffect(() => { alive.current = true; return () => { alive.current = false } }, [])

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (lock.current) return
    if (!/^[0-9]{4}$/.test(value)) { setError('ใส่ตัวเลข 4 ตัว'); box.current?.focus(); return }
    lock.current = true
    setBusy(true)
    setError('')
    const res = await onCheck(value)
    lock.current = false
    if (!alive.current) return
    setBusy(false)
    if ('error' in res) setError(res.error)
    else if (res.pin === 'wrong') { setError(WRONG); box.current?.select() }
    else if (res.pin === 'locked') setError(LOCKED)
  }
  const note = error || (locked ? LOCKED : '')
  return (
    <form className="space-y-3" onSubmit={e => void submit(e)} noValidate>
      <div>
        <label htmlFor={id} className="block text-lg font-semibold text-gray-900">เบอร์โทรของคุณ 4 ตัวท้าย</label>
        <p id={`${id}-n`} className="mt-1 text-base text-gray-700">ใช้เบอร์ที่ให้ไว้กับร้าน เพื่อไม่ให้คนอื่นเห็นเลขบัตรประชาชนของคุณ</p>
      </div>
      <input
        ref={box} id={id} className="input h-14 max-w-[12rem] text-center text-2xl font-semibold tracking-[0.3em] md:text-2xl" type="text" inputMode="numeric" autoComplete="off" maxLength={4}
        value={value} readOnly={busy} aria-describedby={`${id}-n`} aria-invalid={error ? true : undefined}
        onChange={e => { setValue(e.target.value.replace(/[^0-9]/g, '')); setError('') }}
      />
      {note && <Message tone="err">{note}</Message>}
      <button type="submit" className="btn-primary min-h-[52px] w-full" disabled={busy}>{busy ? <Loader2 {...ICON_SM} className="animate-spin" /> : <LockKeyhole {...ICON_SM} />}{busy ? 'กำลังตรวจ' : 'เปิดดู'}</button>
    </form>
  )
}
