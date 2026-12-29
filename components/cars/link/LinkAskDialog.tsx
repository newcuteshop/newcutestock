'use client'
// ยืนยันก่อน เปลี่ยน / ปิด / เปิดลิงก์ลูกค้าใหม่ และลบตำแหน่ง (car_link_set)
import { useEffect, useRef, useState } from 'react'
import ConfirmDialog from '@/components/integrations/ConfirmDialog'
import { DialogMessage } from '@/components/cars/kit/CarDialog'
import { carRpc } from '@/lib/carsRpc'
import { linkError } from './linkModel'

/** open = เปิดลิงก์ที่ปิดไปแล้ว (ฐานข้อมูลออกที่อยู่ใหม่ให้ = คำสั่งเดียวกับ new) */
export type LinkAsk = 'new' | 'open' | 'close' | 'forget'
const ASK: Readonly<Record<LinkAsk, { title: string; ok: string; done: string; text: string[]; danger?: boolean }>> = {
  new: { title: 'เปลี่ยนลิงก์ลูกค้า', ok: 'เปลี่ยนลิงก์', done: 'เปลี่ยนลิงก์แล้ว ส่งลิงก์ใหม่ให้ลูกค้าด้วย', text: ['ลิงก์เดิมจะเปิดไม่ได้ทันที ต้องส่งลิงก์ใหม่ให้ลูกค้า', 'ใช้เมื่อส่งผิดคน หรือมีคนอื่นได้ลิงก์ไป ถ้าลูกค้าแชร์ตำแหน่งอยู่ ต้องให้กดแชร์ใหม่'] },
  open: { title: 'เปิดลิงก์ใหม่ให้ลูกค้า', ok: 'เปิดลิงก์ใหม่', done: 'เปิดลิงก์ใหม่แล้ว ส่งให้ลูกค้าด้วย', text: ['ลิงก์เดิมที่ปิดไปยังใช้ไม่ได้ ต้องส่งลิงก์ใหม่ให้ลูกค้า'] },
  close: { title: 'ปิดลิงก์ลูกค้า', ok: 'ปิดลิงก์', done: 'ปิดลิงก์แล้ว', text: ['ลูกค้าจะเปิดดูรายละเอียด เซ็นสัญญา และแชร์ตำแหน่งจากลิงก์นี้ไม่ได้', 'สัญญาที่เซ็นแล้วยังอยู่ในใบเช่า และเปิดลิงก์ใหม่ได้ทุกเมื่อ'] },
  forget: { title: 'ลบตำแหน่งของลูกค้า', ok: 'ลบตำแหน่ง', done: 'ลบตำแหน่งแล้ว', text: ['ลบทุกจุดที่ลูกค้าแชร์ไว้ในใบเช่านี้ ลบแล้วเรียกคืนไม่ได้', 'ถ้าลูกค้ายังแชร์อยู่ จุดใหม่จะเข้ามาอีก'], danger: true },
}

export default function LinkAskDialog({ what, rentalId, onClose, onDone, onFail }: {
  what: LinkAsk; rentalId: string; onClose(): void; onDone(raw: unknown, text: string): void
  onFail(): void // ไม่ได้คำตอบ แต่ฐานข้อมูลอาจบันทึกไปแล้ว: ให้หน้าแม่อ่านลิงก์ใหม่ ไม่ให้ส่งลิงก์เก่าที่ใช้ไม่ได้
}) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const lock = useRef(false)
  const alive = useRef(true)
  useEffect(() => { alive.current = true; return () => { alive.current = false } }, [])
  const a = ASK[what]
  async function go() {
    if (lock.current) return
    lock.current = true
    setBusy(true)
    setError('')
    const res = await carRpc('car_link_set', { p_id: rentalId, p_what: what === 'open' ? 'new' : what })
    lock.current = false
    if (!alive.current) return
    setBusy(false)
    if (res.ok) onDone(res.data, a.done)
    else { setError(linkError(res.error)); onFail() }
  }
  return (
    <ConfirmDialog open title={a.title} confirmLabel={a.ok} tone={a.danger ? 'danger' : 'primary'} busy={busy} onCancel={onClose} onConfirm={() => void go()}>
      {a.text.map(t => <p key={t}>{t}</p>)}
      <DialogMessage tone="err" text={error} />
    </ConfirmDialog>
  )
}
